import path from "node:path";
import { z } from "zod";
import { paginationSchema } from "../utils/pagination.js";

export const listFilesSchema = paginationSchema.extend({
    search: z.string().trim().max(255).optional(),
    favorite: z.stringbool().optional(),
    trashed: z.stringbool().default(false),
    // A folder id, or "root" for files outside any folder. Omit for all files.
    folderId: z.union([z.literal("root"), z.uuid()]).optional(),
});
export type ListFilesQuery = z.infer<typeof listFilesSchema>;

export const uploadFieldsSchema = z.object({ folderId: z.uuid().optional() });

const originalFilename = z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(255)
    .refine((name) => sanitiseFilename(name) === name, "Name contains characters that aren't allowed");

export const updateFileSchema = z
    .object({ favorite: z.boolean(), folderId: z.uuid().nullable(), originalFilename })
    .partial()
    .refine((patch) => Object.keys(patch).length > 0, "Nothing to update");

/** Drops any directory part and characters that corrupt headers, logs or terminals. */
export function sanitiseFilename(name: string): string {
    const base = path.posix.basename(name.replaceAll("\\", "/"));
    // Control characters, plus bidi overrides that can disguise an extension.
    const clean = base.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, "").trim();
    return clean.slice(0, 255) || "untitled";
}

const SIGNATURES: [mime: string, magic: Buffer][] = [
    ["application/pdf", Buffer.from("%PDF-")],
    ["image/png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    ["image/jpeg", Buffer.from([0xff, 0xd8, 0xff])],
];

/**
 * Works out the type from the content. The Content-Type of an upload is chosen
 * by the client, so it proves nothing about what the file is.
 */
export function detectMimeType(data: Buffer): string | null {
    return SIGNATURES.find(([, magic]) => data.subarray(0, magic.length).equals(magic))?.[0] ?? null;
}
