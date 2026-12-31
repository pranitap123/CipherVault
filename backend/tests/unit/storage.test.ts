import crypto from "node:crypto";
import fs from "node:fs/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { S3Client } from "@aws-sdk/client-s3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LocalStorage, S3Storage, type BlobStorage } from "../../src/storage/storage.js";

// Enough of the S3 protocol to exercise the real SDK client over HTTP.
const objects = new Map<string, Buffer>();
const fakeS3 = http.createServer(async (req, res) => {
    const key = req.url!.split("?")[0];
    if (req.method === "PUT") {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        objects.set(key, Buffer.concat(chunks));
        res.setHeader("ETag", '"x"').end();
    } else if (req.method === "GET") {
        const data = objects.get(key);
        if (data) res.end(data);
        else res.writeHead(404).end("<Error><Code>NoSuchKey</Code></Error>");
    } else if (req.method === "DELETE") {
        objects.delete(key);
        res.writeHead(204).end();
    } else res.end();
});

let directory: string;
let s3: S3Storage;
beforeAll(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), "storage-"));
    await new Promise<void>((resolve) => fakeS3.listen(0, "127.0.0.1", resolve));
    s3 = new S3Storage(
        new S3Client({
            region: "us-east-1",
            endpoint: `http://127.0.0.1:${(fakeS3.address() as AddressInfo).port}`,
            forcePathStyle: true,
            credentials: { accessKeyId: "test", secretAccessKey: "test" },
        }),
        "vault"
    );
});
afterAll(async () => {
    fakeS3.close();
    await fs.rm(directory, { recursive: true });
});

describe.each<[string, () => BlobStorage]>([
    ["LocalStorage", () => new LocalStorage(directory)],
    ["S3Storage", () => s3],
])("%s", (_name, create) => {
    it("stores, reads and deletes a blob", async () => {
        const storage = create();
        const key = crypto.randomUUID();
        const data = crypto.randomBytes(4096);
        await storage.check();
        await storage.put(key, data);
        expect((await storage.get(key)).equals(data)).toBe(true);
        await storage.delete(key);
        await expect(storage.get(key)).rejects.toThrow();
        await storage.delete(key); // deleting twice is fine
    });
});

describe("LocalStorage", () => {
    it("reads v1 rows that stored an absolute path from another machine", async () => {
        const storage = new LocalStorage(directory);
        await storage.put("old.pdf", Buffer.from("x"));
        expect((await storage.get("/app/uploads/old.pdf")).toString()).toBe("x");
    });

    it("never leaves its directory", async () => {
        await expect(new LocalStorage(directory).get("../../../etc/passwd")).rejects.toThrow("ENOENT");
    });
});
