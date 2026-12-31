import crypto from "node:crypto";
import type { File, Prisma } from "@prisma/client";
import prisma from "../config/prisma.js";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { integrityFailures } from "../config/metrics.js";
import { ApiError } from "../errors/ApiError.js";
import { enqueue } from "../queue/queue.js";
import {
    decryptLegacyV1,
    decryptWithKey,
    encryptWithKey,
    generateDataKey,
    unwrapKey,
    wrapKey,
} from "../services/encryption.service.js";
import { storage } from "../storage/storage.js";
import { containsText } from "../utils/like.js";
import { lockUser } from "../utils/locks.js";
import { keyset } from "../utils/pagination.js";
import { detectMimeType, sanitiseFilename, type ListFilesQuery } from "./files.validation.js";

export const fileFields = {
    id: true,
    ownerId: true,
    folderId: true,
    filename: true,
    originalFilename: true,
    mimeType: true,
    sizeBytes: true,
    favorite: true,
    authTag: true,
    deletedAt: true,
    createdAt: true,
    updatedAt: true,
} as const;

type FileMetadata = Prisma.FileGetPayload<{ select: typeof fileFields }>;

/** The GCM tag in hex. It isn't secret: without the key it can't be used to forge or read anything. */
export const sealOf = (authTag: Uint8Array | null) => (authTag ? Buffer.from(authTag).toString("hex") : null);

/** BigInt has no JSON representation, so sizes travel as strings. */
export const presentFile = ({ authTag, ...file }: FileMetadata) => ({
    ...file,
    sizeBytes: file.sizeBytes.toString(),
    seal: sealOf(authTag),
});

async function assertFolderOwned(tx: Prisma.TransactionClient, ownerId: string, folderId: string) {
    if (!(await tx.folder.findFirst({ where: { id: folderId, ownerId } }))) throw ApiError.notFound("Folder");
}

export async function storeFile(ownerId: string, upload: { name: string; data: Buffer; folderId?: string }) {
    const mimeType = detectMimeType(upload.data);
    if (!mimeType) {
        throw new ApiError(415, "unsupported_type", "Unsupported file type. Upload a PDF, PNG or JPEG.");
    }

    // Envelope encryption: a fresh key per file, itself wrapped by the master key.
    const dataKey = generateDataKey();
    const { encrypted, iv, authTag } = encryptWithKey(upload.data, dataKey);
    const { wrappedKey, keyIv, keyAuthTag } = wrapKey(dataKey);
    dataKey.fill(0); // the raw key is never needed again

    // Blob first, row second: a failure in between leaves an unreadable orphan
    // blob, never a listed file whose content is missing.
    const key = crypto.randomUUID();
    await storage.put(key, encrypted);
    try {
        return await prisma.$transaction(async (tx) => {
            // Without the lock, parallel uploads could each pass the quota check.
            await lockUser(tx, ownerId);
            const { _sum } = await tx.file.aggregate({ where: { ownerId }, _sum: { sizeBytes: true } });
            if (Number(_sum.sizeBytes ?? 0) + upload.data.length > env.STORAGE_QUOTA_BYTES) {
                throw new ApiError(413, "quota_exceeded", "Not enough storage left. Empty the trash to free up space.");
            }
            if (upload.folderId) await assertFolderOwned(tx, ownerId, upload.folderId);
            return tx.file.create({
                data: {
                    ownerId,
                    folderId: upload.folderId,
                    iv: new Uint8Array(iv),
                    authTag: new Uint8Array(authTag),
                    wrappedKey: new Uint8Array(wrappedKey),
                    keyIv: new Uint8Array(keyIv),
                    keyAuthTag: new Uint8Array(keyAuthTag),
                    encVersion: 2,
                    filename: key,
                    storagePath: key,
                    originalFilename: sanitiseFilename(upload.name),
                    mimeType,
                    sizeBytes: BigInt(upload.data.length),
                },
                select: fileFields,
            });
        });
    } catch (error) {
        await enqueue("blob.delete", { key });
        throw error;
    }
}

/** Loads and decrypts a file. The caller must have checked access already. */
export async function readFile(file: File): Promise<Buffer> {
    const encrypted = await storage.get(file.storagePath);
    try {
        if (file.encVersion === 1) return decryptLegacyV1(encrypted, Buffer.from(file.iv));
        if (!file.authTag || !file.wrappedKey || !file.keyIv || !file.keyAuthTag) {
            throw new Error("File is marked as v2 but is missing envelope-encryption fields");
        }
        const dataKey = unwrapKey(
            Buffer.from(file.wrappedKey),
            Buffer.from(file.keyIv),
            Buffer.from(file.keyAuthTag)
        );
        const data = decryptWithKey(encrypted, dataKey, Buffer.from(file.iv), Buffer.from(file.authTag));
        dataKey.fill(0);
        return data;
    } catch (error) {
        // GCM throws if the ciphertext, IV or tag was altered.
        integrityFailures.inc();
        logger.error({ err: error, fileId: file.id }, "Decryption failed: corrupted, tampered with, or wrong key");
        throw new ApiError(
            500,
            "integrity_check_failed",
            "File integrity check failed — this file may be corrupted or tampered with."
        );
    }
}

/**
 * Someone else's file is reported as missing rather than forbidden, so ids
 * can't be probed to learn which ones exist.
 */
export async function getOwnedFile(ownerId: string, id: string, { trashed = false } = {}): Promise<File> {
    const file = await prisma.file.findFirst({
        where: { id, ownerId, deletedAt: trashed ? { not: null } : null },
    });
    if (!file) throw ApiError.notFound("File");
    return file;
}

export async function listFiles(where: Prisma.FileWhereInput, query: ListFilesQuery) {
    const paging = keyset(query.limit, query.cursor);
    const files = await prisma.file.findMany({
        where: {
            AND: [
                where,
                paging.where,
                {
                    deletedAt: query.trashed ? { not: null } : null,
                    favorite: query.favorite,
                    folderId: query.folderId === "root" ? null : query.folderId,
                    originalFilename: query.search ? containsText(query.search) : undefined,
                },
            ],
        },
        select: fileFields,
        orderBy: paging.orderBy,
        take: paging.take,
    });
    const { items, nextCursor } = paging.page(files);
    return { files: items.map(presentFile), nextCursor };
}

export async function updateFile(
    ownerId: string,
    id: string,
    patch: { favorite?: boolean; folderId?: string | null; originalFilename?: string }
) {
    return prisma.$transaction(async (tx) => {
        await lockUser(tx, ownerId);
        if (patch.folderId) await assertFolderOwned(tx, ownerId, patch.folderId);
        const { count } = await tx.file.updateMany({ where: { id, ownerId, deletedAt: null }, data: patch });
        if (!count) throw ApiError.notFound("File");
        return tx.file.findUniqueOrThrow({ where: { id }, select: fileFields });
    });
}

export async function storageStats(ownerId: string) {
    const { _sum, _count } = await prisma.file.aggregate({
        where: { ownerId },
        _sum: { sizeBytes: true },
        _count: true,
    });
    const trashedCount = await prisma.file.count({ where: { ownerId, deletedAt: { not: null } } });
    return {
        usedBytes: Number(_sum.sizeBytes ?? 0),
        quotaBytes: env.STORAGE_QUOTA_BYTES,
        fileCount: _count - trashedCount,
        trashedCount,
    };
}
