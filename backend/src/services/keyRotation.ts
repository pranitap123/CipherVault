import crypto from "node:crypto";
import type { File } from "@prisma/client";
import prisma from "../config/prisma.js";
import { logger } from "../config/logger.js";
import { storage } from "../storage/storage.js";
import {
    decryptLegacyV1,
    encryptWithKey,
    generateDataKey,
    openSecret,
    sealSecret,
    unwrapKey,
    wrapKeyWithMaster,
} from "./encryption.service.js";

const BATCH = 200;
const bytes = (buffer: Buffer) => new Uint8Array(buffer);

export interface RotationResult {
    rotated: number;
    alreadyCurrent: number;
    failed: number;
}
type Outcome = keyof RotationResult;

function succeeds(fn: () => unknown) {
    try {
        fn();
        return true;
    } catch {
        return false;
    }
}

/** Re-wraps the file's data key. The encrypted content isn't read or written. */
async function rewrapFile(file: File, oldKey: Buffer, newKey: Buffer): Promise<Outcome> {
    if (!file.wrappedKey || !file.keyIv || !file.keyAuthTag) throw new Error("Envelope fields are missing");
    const wrapped = [file.wrappedKey, file.keyIv, file.keyAuthTag].map((part) => Buffer.from(part)) as [
        Buffer,
        Buffer,
        Buffer,
    ];
    // Makes the script safe to re-run after an interruption.
    if (succeeds(() => unwrapKey(...wrapped, newKey))) return "alreadyCurrent";

    const dataKey = unwrapKey(...wrapped, oldKey);
    const { wrappedKey, keyIv, keyAuthTag } = wrapKeyWithMaster(dataKey, newKey);
    dataKey.fill(0);
    await prisma.file.updateMany({
        where: { id: file.id },
        data: { wrappedKey: bytes(wrappedKey), keyIv: bytes(keyIv), keyAuthTag: bytes(keyAuthTag) },
    });
    return "rotated";
}

/**
 * Legacy v1 files are encrypted with the master key itself, so there is no data
 * key to re-wrap and they would become unreadable once the old key is retired.
 * Rotation re-encrypts each one as v2, under a new blob key so that a crash
 * halfway leaves the original intact.
 */
async function upgradeLegacyFile(file: File, oldKey: Buffer, newKey: Buffer): Promise<Outcome> {
    const data = decryptLegacyV1(await storage.get(file.storagePath), Buffer.from(file.iv), oldKey);
    const dataKey = generateDataKey();
    const { encrypted, iv, authTag } = encryptWithKey(data, dataKey);
    const { wrappedKey, keyIv, keyAuthTag } = wrapKeyWithMaster(dataKey, newKey);
    dataKey.fill(0);

    const key = crypto.randomUUID();
    await storage.put(key, encrypted);
    const { count } = await prisma.file.updateMany({
        where: { id: file.id },
        data: {
            encVersion: 2,
            iv: bytes(iv),
            authTag: bytes(authTag),
            wrappedKey: bytes(wrappedKey),
            keyIv: bytes(keyIv),
            keyAuthTag: bytes(keyAuthTag),
            filename: key,
            storagePath: key,
        },
    });
    // If the file was deleted meanwhile, it's the new blob that is left over.
    await storage.delete(count ? file.storagePath : key);
    return "rotated";
}

async function rewrapMfaSecret(id: string, sealed: Buffer, oldKey: Buffer, newKey: Buffer): Promise<Outcome> {
    if (succeeds(() => openSecret(sealed, newKey))) return "alreadyCurrent";
    const resealed = sealSecret(openSecret(sealed, oldKey), newKey);
    // Matching the old value avoids undoing a change made in the meantime.
    await prisma.user.updateMany({
        where: { id, mfaSecret: bytes(sealed) },
        data: { mfaSecret: bytes(resealed) },
    });
    return "rotated";
}

/** Moves everything protected by oldKey to newKey. Safe to run while serving traffic, and to re-run. */
export async function rotateMasterKey(oldKey: Buffer, newKey: Buffer): Promise<RotationResult> {
    const result: RotationResult = { rotated: 0, alreadyCurrent: 0, failed: 0 };
    const attempt = async (target: object, step: () => Promise<Outcome>) => {
        try {
            result[await step()]++;
        } catch (error) {
            result.failed++;
            logger.error({ err: error, ...target }, "Could not rotate");
        }
    };

    for (let after = ""; ; ) {
        const files = await prisma.file.findMany({ where: { id: { gt: after } }, orderBy: { id: "asc" }, take: BATCH });
        if (!files.length) break;
        for (const file of files) {
            const rotate = file.encVersion === 1 ? upgradeLegacyFile : rewrapFile;
            await attempt({ fileId: file.id }, () => rotate(file, oldKey, newKey));
        }
        after = files[files.length - 1].id;
    }

    for (let after = ""; ; ) {
        const users = await prisma.user.findMany({
            where: { id: { gt: after }, mfaSecret: { not: null } },
            select: { id: true, mfaSecret: true },
            orderBy: { id: "asc" },
            take: BATCH,
        });
        if (!users.length) break;
        for (const { id, mfaSecret } of users) {
            await attempt({ userId: id }, () => rewrapMfaSecret(id, Buffer.from(mfaSecret!), oldKey, newKey));
        }
        after = users[users.length - 1].id;
    }
    return result;
}
