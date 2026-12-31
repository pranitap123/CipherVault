import { z } from "zod";
import { ApiError } from "../errors/ApiError.js";

export const paginationSchema = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    cursor: z.string().max(200).optional(),
});

interface Row {
    id: string;
    createdAt: Date;
}

const encode = (row: Row) => Buffer.from(`${row.createdAt.toISOString()}|${row.id}`).toString("base64url");

/**
 * Keyset pagination over (createdAt desc, id desc). Unlike OFFSET it stays fast
 * on deep pages and never skips or repeats rows when new ones are inserted.
 */
export function keyset(limit: number, cursor?: string) {
    let where = {};
    if (cursor) {
        const [iso, id] = Buffer.from(cursor, "base64url").toString().split("|");
        const createdAt = new Date(iso);
        if (!id || Number.isNaN(createdAt.getTime())) throw ApiError.badRequest("Invalid cursor", "invalid_cursor");
        where = { OR: [{ createdAt: { lt: createdAt } }, { createdAt, id: { lt: id } }] };
    }
    return {
        where,
        orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
        // One extra row tells us whether another page exists.
        take: limit + 1,
        page<T extends Row>(rows: T[]) {
            const items = rows.slice(0, limit);
            return { items, nextCursor: rows.length > limit ? encode(items[items.length - 1]) : null };
        },
    };
}
