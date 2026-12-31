import type { Prisma } from "@prisma/client";
import prisma from "../config/prisma.js";
import { enqueue } from "../queue/queue.js";

/**
 * Permanently deletes matching files. The rows go first: a leftover blob is
 * unreadable without its wrapped key, whereas a row without a blob is a broken
 * file the user can still see.
 */
export async function purgeFiles(where: Prisma.FileWhereInput): Promise<number> {
    const keys = await prisma.$transaction(async (tx) => {
        const files = await tx.file.findMany({ where, select: { id: true, storagePath: true } });
        const deleted: string[] = [];
        for (const file of files) {
            const { count } = await tx.file.deleteMany({ where: { AND: [where, { id: file.id }] } });
            if (count) deleted.push(file.storagePath);
        }
        return deleted;
    });
    await Promise.all(keys.map((key) => enqueue("blob.delete", { key })));
    return keys.length;
}
