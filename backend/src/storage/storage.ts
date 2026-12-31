import fs from "node:fs/promises";
import path from "node:path";
import {
    DeleteObjectCommand,
    GetObjectCommand,
    HeadBucketCommand,
    PutObjectCommand,
    S3Client,
} from "@aws-sdk/client-s3";
import { env } from "../config/env.js";

/** Holds ciphertext only; encryption happens before put() and after get(). */
export interface BlobStorage {
    put(key: string, data: Buffer): Promise<void>;
    get(key: string): Promise<Buffer>;
    /** Succeeds if the blob is already gone, so retries are safe. */
    delete(key: string): Promise<void>;
    check(): Promise<void>;
}

export class LocalStorage implements BlobStorage {
    constructor(private readonly directory: string) {}

    // Rows from v1 hold an absolute path; newer rows hold just the key. Taking
    // the basename supports both and rules out path traversal.
    private resolve(key: string) {
        return path.join(this.directory, path.basename(key));
    }

    async put(key: string, data: Buffer) {
        await fs.mkdir(this.directory, { recursive: true });
        const target = this.resolve(key);
        const partial = `${target}.partial`;
        // Rename is atomic, so a crash can't leave a truncated blob under the key.
        await fs.writeFile(partial, data, { flush: true });
        await fs.rename(partial, target);
    }

    get(key: string) {
        return fs.readFile(this.resolve(key));
    }

    async delete(key: string) {
        await fs.rm(this.resolve(key), { force: true });
    }

    async check() {
        await fs.mkdir(this.directory, { recursive: true });
        await fs.access(this.directory, fs.constants.W_OK);
    }
}

/** Works with AWS S3 and compatible services (R2, MinIO, Backblaze B2). */
export class S3Storage implements BlobStorage {
    constructor(
        private readonly client: S3Client,
        private readonly bucket: string
    ) {}

    async put(key: string, data: Buffer) {
        await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: data }));
    }

    async get(key: string) {
        const object = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
        if (!object.Body) throw new Error(`Empty S3 response for ${key}`);
        return Buffer.from(await object.Body.transformToByteArray());
    }

    async delete(key: string) {
        await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
    }

    async check() {
        await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    }
}

function createStorage(): BlobStorage {
    if (env.STORAGE_DRIVER === "local") return new LocalStorage(path.resolve(env.UPLOAD_DIR));
    const client = new S3Client({
        region: env.S3_REGION,
        endpoint: env.S3_ENDPOINT,
        // Compatible services rarely support bucket subdomains.
        forcePathStyle: Boolean(env.S3_ENDPOINT),
        credentials:
            env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
                ? { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY }
                : undefined,
    });
    return new S3Storage(client, env.S3_BUCKET!);
}

export const storage = createStorage();
