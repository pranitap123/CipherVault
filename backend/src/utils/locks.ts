import type { Prisma } from "@prisma/client";

/**
 * Serialises check-then-write operations for one user (quota, folder names)
 * until the surrounding transaction ends.
 */
export async function lockUser(tx: Prisma.TransactionClient, userId: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`;
}
