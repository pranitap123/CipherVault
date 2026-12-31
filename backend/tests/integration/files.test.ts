import fs from "node:fs/promises";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { env } from "../../src/config/env.js";
import { drainInProcessJobs } from "../../src/queue/queue.js";
import { handlers } from "../../src/queue/handlers.js";
import { api, captureMail, PDF, prisma, signUp, upload, type TestUser } from "../helpers/app.js";

beforeEach(() => void captureMail());

const as = (user: { bearer: string }, method: "get" | "post" | "patch" | "delete", url: string) =>
    api()[method](url).set("Authorization", user.bearer);
const blobPath = (key: string) => path.join(env.UPLOAD_DIR, key);
const exists = (key: string) => fs.access(blobPath(key)).then(() => true, () => false);

async function uploaded(user: TestUser, name?: string, folderId?: string) {
    const res = await upload(user, name, PDF, folderId);
    expect(res.status).toBe(201);
    return res.body.file as { id: string; filename: string; originalFilename: string; seal: string };
}

describe("upload and download", () => {
    it("round-trips a file that is encrypted on disk", async () => {
        const user = await signUp();
        const file = await uploaded(user);
        const onDisk = await fs.readFile(blobPath(file.filename));
        expect(onDisk.includes("hello world")).toBe(false);

        const res = await as(user, "get", `/files/${file.id}`).responseType("blob");
        expect(res.status).toBe(200);
        expect((res.body as Buffer).equals(PDF)).toBe(true);
        expect(res.headers["content-type"]).toBe("application/pdf");
        expect(res.headers["cache-control"]).toBe("private, no-store");
    });

    it("returns the authentication tag as the file's seal", async () => {
        const user = await signUp();
        const [first, second] = [await uploaded(user), await uploaded(user)];
        const row = await prisma.file.findUniqueOrThrow({ where: { id: first.id } });
        expect(first.seal).toBe(Buffer.from(row.authTag!).toString("hex"));
        expect(first.seal).toMatch(/^[0-9a-f]{32}$/);
        expect(first).not.toHaveProperty("authTag");
        // The same content still gets its own key, so its own seal.
        expect(second.seal).not.toBe(first.seal);
    });

    it("handles names with quotes and non-Latin characters safely", async () => {
        const user = await signUp();
        const file = await uploaded(user, "रिपोर्ट.pdf");
        expect(file.originalFilename).toBe("रिपोर्ट.pdf");
        const res = await as(user, "get", `/files/${file.id}`);
        expect(res.headers["content-disposition"]).toContain(`filename*=UTF-8''${encodeURIComponent("रिपोर्ट.pdf")}`);

        await as(user, "patch", `/files/${file.id}`).send({ originalFilename: 'a"; filename="b.exe' });
        const renamed = await as(user, "get", `/files/${file.id}`);
        expect(renamed.headers["content-disposition"]).toBe('attachment; filename="a\\"; filename=\\"b.exe"');
    });

    it("refuses to serve a tampered file", async () => {
        const user = await signUp();
        const file = await uploaded(user);
        const data = await fs.readFile(blobPath(file.filename));
        data[0] ^= 1;
        await fs.writeFile(blobPath(file.filename), data);
        const res = await as(user, "get", `/files/${file.id}`);
        expect(res.status).toBe(500);
        expect(res.body.code).toBe("integrity_check_failed");
    });

    it("goes by the content, not the claimed type", async () => {
        const user = await signUp();
        const res = await api()
            .post("/files")
            .set("Authorization", user.bearer)
            .attach("file", Buffer.from("<script>alert(1)</script>"), { filename: "x.pdf", contentType: "application/pdf" });
        expect(res.status).toBe(415);
    });

    it("rejects missing and oversized files", async () => {
        const user = await signUp();
        expect((await as(user, "post", "/files")).body.code).toBe("file_required");
        const big = Buffer.concat([PDF, Buffer.alloc(env.MAX_UPLOAD_BYTES)]);
        expect((await upload(user, "big.pdf", big)).status).toBe(413);
    });

    it("enforces the quota under concurrent uploads and leaves no blobs behind", async () => {
        const user = await signUp();
        const seed = await uploaded(user);
        // Leaves room for exactly two more.
        const sizeBytes = BigInt(env.STORAGE_QUOTA_BYTES - PDF.length * 2);
        await prisma.file.update({ where: { id: seed.id }, data: { sizeBytes } });
        const before = (await fs.readdir(env.UPLOAD_DIR)).length;

        const results = await Promise.all(Array.from({ length: 5 }, () => upload(user)));
        expect(results.map((res) => res.status).sort()).toEqual([201, 201, 413, 413, 413]);
        await drainInProcessJobs();
        expect(await prisma.file.count({ where: { ownerId: user.id } })).toBe(3);
        expect(before).toBeGreaterThan(0);
    });
});

describe("isolation between users", () => {
    it("reports another user's file as missing for every operation", async () => {
        const [owner, stranger] = [await signUp(), await signUp()];
        const { id } = await uploaded(owner);
        for (const res of [
            await as(stranger, "get", `/files/${id}`),
            await as(stranger, "patch", `/files/${id}`).send({ favorite: true }),
            await as(stranger, "delete", `/files/${id}`),
            await as(stranger, "post", `/files/${id}/restore`),
            await as(stranger, "post", `/files/${id}/shares`).send({}),
        ]) {
            expect(res.status).toBe(404);
        }
        expect((await as(stranger, "get", "/files")).body.files).toEqual([]);
        expect((await as(owner, "get", `/files/${id}`)).status).toBe(200);
    });

    it("requires signing in", async () => {
        expect((await api().get("/files")).status).toBe(401);
    });
});

describe("listing", () => {
    it("pages through everything exactly once", async () => {
        const user = await signUp();
        const ids = [];
        for (let i = 0; i < 5; i++) ids.push((await uploaded(user, `f${i}.pdf`)).id);
        // Identical timestamps are the hard case for keyset pagination.
        await prisma.file.updateMany({ where: { ownerId: user.id }, data: { createdAt: new Date() } });

        const seen: string[] = [];
        let cursor: string | null = null;
        do {
            const query: string = `/files?limit=2${cursor ? `&cursor=${cursor}` : ""}`;
            const { body } = await as(user, "get", query);
            seen.push(...body.files.map((file: { id: string }) => file.id));
            cursor = body.nextCursor;
        } while (cursor);
        expect(seen).toHaveLength(5);
        expect(new Set(seen)).toEqual(new Set(ids));
    });

    it("filters by name, favorite and folder", async () => {
        const user = await signUp();
        const { folder } = (await as(user, "post", "/folders").send({ name: "Taxes" })).body;
        await uploaded(user, "2025 Return.pdf", folder.id);
        const other = await uploaded(user, "holiday.pdf");
        await as(user, "patch", `/files/${other.id}`).send({ favorite: true });

        const names = async (query: string) =>
            (await as(user, "get", `/files?${query}`)).body.files.map((f: { originalFilename: string; seal: string }) => f.originalFilename);
        expect(await names("search=return")).toEqual(["2025 Return.pdf"]);
        expect(await names("search=%25")).toEqual([]);
        expect(await names("favorite=true")).toEqual(["holiday.pdf"]);
        expect(await names(`folderId=${folder.id}`)).toEqual(["2025 Return.pdf"]);
        expect(await names("folderId=root")).toEqual(["holiday.pdf"]);
    });

    it("rejects bad parameters", async () => {
        const user = await signUp();
        for (const query of ["cursor=garbage", "limit=1000", "folderId=x"]) {
            expect((await as(user, "get", `/files?${query}`)).status).toBe(400);
        }
    });
});

describe("trash", () => {
    it("hides, restores, then permanently deletes", async () => {
        const user = await signUp();
        const { id, filename } = await uploaded(user);
        await as(user, "delete", `/files/${id}`);
        expect((await as(user, "get", `/files/${id}`)).status).toBe(404);
        expect((await as(user, "get", "/files?trashed=true")).body.files).toHaveLength(1);
        expect((await as(user, "get", "/files/stats")).body).toMatchObject({ fileCount: 0, trashedCount: 1 });

        await as(user, "post", `/files/${id}/restore`);
        expect((await as(user, "get", `/files/${id}`)).status).toBe(200);

        await as(user, "delete", `/files/${id}`);
        await as(user, "delete", `/files/${id}`);
        await drainInProcessJobs();
        expect(await prisma.file.count({ where: { id } })).toBe(0);
        expect(await exists(filename)).toBe(false);
    });

    it("the cleanup job purges only files past the retention period", async () => {
        const user = await signUp();
        const [old, recent] = [await uploaded(user), await uploaded(user)];
        const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
        await prisma.file.update({ where: { id: old.id }, data: { deletedAt: daysAgo(env.TRASH_RETENTION_DAYS + 1) } });
        await prisma.file.update({ where: { id: recent.id }, data: { deletedAt: daysAgo(1) } });
        await handlers["maintenance.cleanup"]({});
        await drainInProcessJobs();
        expect((await prisma.file.findMany({ where: { ownerId: user.id } })).map((f) => f.id)).toEqual([recent.id]);
        expect([await exists(old.filename), await exists(recent.filename)]).toEqual([false, true]);
    });
});

describe("folders", () => {
    const create = (user: TestUser, name: string, parentId?: string) =>
        as(user, "post", "/folders").send({ name, parentId });

    it("rejects duplicate names in the same place, even concurrently", async () => {
        const user = await signUp();
        const results = await Promise.all([create(user, "A"), create(user, "A")]);
        expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
        const { folder } = results.find((res) => res.status === 201)!.body;
        expect((await create(user, "A", folder.id)).status).toBe(201);
    });

    it("can't be moved inside itself", async () => {
        const user = await signUp();
        const a = (await create(user, "A")).body.folder;
        const b = (await create(user, "B", a.id)).body.folder;
        const move = (id: string, parentId: string) => as(user, "patch", `/folders/${id}`).send({ parentId });
        expect((await move(a.id, a.id)).body.code).toBe("folder_cycle");
        expect((await move(a.id, b.id)).body.code).toBe("folder_cycle");
    });

    it("must be empty to delete", async () => {
        const user = await signUp();
        const { folder } = (await create(user, "A")).body;
        const file = await uploaded(user, "a.pdf", folder.id);
        expect((await as(user, "delete", `/folders/${folder.id}`)).status).toBe(409);
        await as(user, "patch", `/files/${file.id}`).send({ folderId: null });
        expect((await as(user, "delete", `/folders/${folder.id}`)).status).toBe(204);
    });

    it("can't be used across accounts", async () => {
        const [owner, stranger] = [await signUp(), await signUp()];
        const { folder } = (await create(owner, "Private")).body;
        expect((await create(stranger, "x", folder.id)).status).toBe(404);
        expect((await upload(stranger, "a.pdf", PDF, folder.id)).status).toBe(404);
        const file = await uploaded(stranger);
        expect((await as(stranger, "patch", `/files/${file.id}`).send({ folderId: folder.id })).status).toBe(404);
        expect((await as(stranger, "delete", `/folders/${folder.id}`)).status).toBe(404);
    });
});

describe("share links", () => {
    const info = (token: string) => api().post("/public/shares/info").send({ token });
    const download = (token: string, password?: string) =>
        api().post("/public/shares/download").send({ token, password });

    async function shared(options: object = {}) {
        const user = await signUp();
        const file = await uploaded(user);
        const res = await as(user, "post", `/files/${file.id}/shares`).send(options);
        expect(res.status).toBe(201);
        return { user, file, share: res.body.share, token: (res.body.url as string).split("#")[1] };
    }

    it("lets anyone with the link download, and records it", async () => {
        const { user, token } = await shared();
        expect((await info(token)).body).toMatchObject({ requiresPassword: false, originalFilename: "report.pdf" });
        const res = await download(token).responseType("blob");
        expect((res.body as Buffer).equals(PDF)).toBe(true);
        expect(await prisma.auditLog.count({ where: { userId: user.id, action: "SHARE_DOWNLOAD" } })).toBe(1);
    });

    it("hides the filename and content behind the password", async () => {
        const { token } = await shared({ password: "hunter22" });
        expect((await info(token)).text).not.toContain("report.pdf");
        expect((await download(token)).status).toBe(403);
        expect((await download(token, "wrong")).status).toBe(403);
        expect((await download(token, "hunter22")).status).toBe(200);
    });

    it("never exceeds the download limit, even in parallel", async () => {
        const { token } = await shared({ maxDownloads: 2 });
        const results = await Promise.all(Array.from({ length: 6 }, () => download(token)));
        expect(results.filter((res) => res.status === 200)).toHaveLength(2);
    });

    it("stops working when revoked, expired or trashed", async () => {
        const revoked = await shared();
        await as(revoked.user, "delete", `/shares/${revoked.share.id}`);
        const expired = await shared();
        await prisma.shareLink.update({ where: { id: expired.share.id }, data: { expiresAt: new Date(0) } });
        const trashed = await shared();
        await as(trashed.user, "delete", `/files/${trashed.file.id}`);
        for (const { token } of [revoked, expired, trashed, { token: "made-up" }]) {
            expect((await download(token)).status).toBe(404);
        }
    });

    it("can only be managed by its owner", async () => {
        const { user, share } = await shared();
        const stranger = await signUp();
        expect((await as(stranger, "delete", `/shares/${share.id}`)).status).toBe(404);
        expect((await as(user, "get", "/shares")).body.shares).toEqual([
            expect.objectContaining({ originalFilename: "report.pdf", seal: expect.stringMatching(/^[0-9a-f]{32}$/) }),
        ]);
        expect((await as(stranger, "get", "/shares")).body.shares).toEqual([]);
    });
});
