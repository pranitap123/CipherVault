import crypto from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";

const keys = vi.hoisted(() => {
    const [oldHex, newHex] = ["b".repeat(64), "c".repeat(64)];
    process.env.MASTER_KEY = newHex;
    process.env.MASTER_KEY_PREVIOUS = oldHex;
    // Rotation covers the whole database, so keep other suites' files out of it.
    process.env.DATABASE_URL = `${process.env.DATABASE_URL}?schema=rotation`;
    return { oldHex, newHex };
});
const { execFileSync } = await import("node:child_process");
execFileSync("npx", ["prisma", "migrate", "deploy"], { stdio: "pipe" });

const { api, captureMail, PDF, prisma, signUp, upload } = await import("../helpers/app.js");
const { rotateMasterKey } = await import("../../src/services/keyRotation.js");
const { openSecret, sealSecret, unwrapKey, wrapKeyWithMaster } = await import("../../src/services/encryption.service.js");
const { storage } = await import("../../src/storage/storage.js");

const oldKey = Buffer.from(keys.oldHex, "hex");
const newKey = Buffer.from(keys.newHex, "hex");
const bytes = (buffer: Buffer) => new Uint8Array(buffer);

beforeAll(async () => {
    // Its own schema, so nothing here belongs to another suite.
    await prisma.file.deleteMany();
    await prisma.user.deleteMany();
});

describe("master key rotation", () => {
    it("keeps every file readable before, during and after, including v1 files", async () => {
        captureMail();
        const user = await signUp();
        const download = (id: string) =>
            api().get(`/files/${id}`).set("Authorization", user.bearer).responseType("blob");

        // A v2 file still wrapped under the old key.
        const v2 = (await upload(user)).body.file;
        const row = await prisma.file.findUniqueOrThrow({ where: { id: v2.id } });
        const dek = unwrapKey(Buffer.from(row.wrappedKey!), Buffer.from(row.keyIv!), Buffer.from(row.keyAuthTag!));
        const wrapped = wrapKeyWithMaster(dek, oldKey);
        await prisma.file.update({
            where: { id: v2.id },
            data: {
                wrappedKey: bytes(wrapped.wrappedKey),
                keyIv: bytes(wrapped.keyIv),
                keyAuthTag: bytes(wrapped.keyAuthTag),
            },
        });

        // A v1 file, encrypted with the old master key directly.
        const iv = crypto.randomBytes(16);
        const cipher = crypto.createCipheriv("aes-256-cbc", oldKey, iv);
        const legacyKey = crypto.randomUUID();
        await storage.put(legacyKey, Buffer.concat([cipher.update(PDF), cipher.final()]));
        const v1 = await prisma.file.create({
            data: {
                ownerId: user.id,
                iv: bytes(iv),
                filename: legacyKey,
                storagePath: `/app/uploads/${legacyKey}`,
                originalFilename: "legacy.pdf",
                mimeType: "application/pdf",
                sizeBytes: BigInt(PDF.length),
            },
        });
        await prisma.user.update({
            where: { id: user.id },
            data: { mfaSecret: bytes(sealSecret(Buffer.from("totp-seed"), oldKey)) },
        });

        for (const id of [v1.id, v2.id]) expect((await download(id)).body.equals(PDF)).toBe(true);

        expect(await rotateMasterKey(oldKey, newKey)).toEqual({ rotated: 3, alreadyCurrent: 0, failed: 0 });
        expect(await rotateMasterKey(oldKey, newKey)).toEqual({ rotated: 0, alreadyCurrent: 3, failed: 0 });

        for (const id of [v1.id, v2.id]) {
            expect((await download(id)).body.equals(PDF)).toBe(true);
            // Readable with the new key alone, so the old one can be retired.
            const file = await prisma.file.findUniqueOrThrow({ where: { id } });
            expect(file.encVersion).toBe(2);
            unwrapKey(Buffer.from(file.wrappedKey!), Buffer.from(file.keyIv!), Buffer.from(file.keyAuthTag!), newKey);
        }
        const { mfaSecret } = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
        expect(openSecret(Buffer.from(mfaSecret!), newKey).toString()).toBe("totp-seed");
        await expect(storage.get(legacyKey)).rejects.toThrow();
    });

    it("reports files it can't rotate instead of claiming success", async () => {
        const user = await signUp();
        const { id } = (await upload(user)).body.file;
        await prisma.file.update({ where: { id }, data: { wrappedKey: bytes(crypto.randomBytes(32)) } });
        expect((await rotateMasterKey(oldKey, newKey)).failed).toBe(1);
        await prisma.file.delete({ where: { id } });
    });
});
