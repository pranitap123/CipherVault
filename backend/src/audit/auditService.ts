import type { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma.js";
import { logger } from "../config/logger.js";
import { getRequestContext } from "../utils/requestContext.js";
import { keyset, paginationSchema } from "../utils/pagination.js";
import { AuditAction, type CreateAuditLogInput } from "./audit.types.js";

export const auditQuerySchema = paginationSchema
    .extend({
        action: z.enum(AuditAction).optional(),
        userId: z.uuid().optional(),
        from: z.iso.datetime({ offset: true }).optional(),
        to: z.iso.datetime({ offset: true }).optional(),
    })
    .refine((q) => !q.from || !q.to || new Date(q.from) <= new Date(q.to), {
        message: "'from' must not be after 'to'",
        path: ["from"],
    });
export type AuditQuery = z.infer<typeof auditQuerySchema>;

class AuditService {
    /** Never throws: an audit failure must not undo work that already happened. */
    async log({ userId, action, resource }: CreateAuditLogInput): Promise<void> {
        const request = getRequestContext();
        try {
            await prisma.auditLog.create({
                data: { userId, action, resource, ip: request?.ip, requestId: request?.requestId },
            });
        } catch (error) {
            logger.error({ err: error, userId, action, resource }, "Failed to write audit log");
        }
    }

    async query({ limit, cursor, action, userId, from, to }: AuditQuery, scope: Prisma.AuditLogWhereInput) {
        const paging = keyset(limit, cursor);
        const rows = await prisma.auditLog.findMany({
            where: {
                AND: [
                    scope,
                    paging.where,
                    { action, userId, createdAt: { gte: from && new Date(from), lte: to && new Date(to) } },
                ],
            },
            orderBy: paging.orderBy,
            take: paging.take,
            include: { user: { select: { email: true } } },
        });
        const { items, nextCursor } = paging.page(rows);
        return { logs: items.map(({ user, ...log }) => ({ ...log, userEmail: user?.email ?? null })), nextCursor };
    }
}

export const auditService = new AuditService();
