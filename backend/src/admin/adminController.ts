import type { Request, Response } from "express";
import prisma from "../config/prisma.js";
import { ApiError } from "../errors/ApiError.js";
import { auditQuerySchema, auditService } from "../audit/auditService.js";
import { AuditAction } from "../audit/audit.types.js";
import { listFilesSchema } from "../files/files.validation.js";
import { listFiles } from "../files/filesService.js";
import { purgeFiles } from "../files/purge.js";
import { authOf } from "../middlewares/authenticate.js";
import { containsText } from "../utils/like.js";
import { keyset } from "../utils/pagination.js";
import { listUsersSchema } from "./admin.validation.js";

// The demo admin's password is published, so whoever signs in with it gets a
// working admin console over demo accounts only. A real admin sees everyone.
// Out-of-scope records are simply not found.
const userScope = (req: Request) => (authOf(req).isDemo ? { isDemo: true } : {});

export async function listAllFiles(req: Request, res: Response) {
    const result = await listFiles({ owner: userScope(req) }, listFilesSchema.parse(req.query));
    await auditService.log({ userId: authOf(req).userId, action: AuditAction.ADMIN_VIEW_ALL_FILES });
    res.json(result);
}

/** Unlike a user's own delete, this skips the trash. */
export async function adminDeleteFile(req: Request, res: Response) {
    const file = await prisma.file.findFirst({ where: { id: req.params.id as string, owner: userScope(req) } });
    if (!file) throw ApiError.notFound("File");
    await purgeFiles({ id: file.id });
    await auditService.log({
        userId: authOf(req).userId,
        action: AuditAction.ADMIN_FILE_DELETE,
        resource: `${file.originalFilename} (owner: ${file.ownerId})`,
    });
    res.json({ message: "File deleted successfully by admin" });
}

export async function listAllUsers(req: Request, res: Response) {
    const { limit, cursor, search } = listUsersSchema.parse(req.query);
    const paging = keyset(limit, cursor);
    const users = await prisma.user.findMany({
        where: {
            AND: [
                userScope(req),
                paging.where,
                search ? { email: containsText(search) } : {},
            ],
        },
        select: { id: true, email: true, role: true, createdAt: true },
        orderBy: paging.orderBy,
        take: paging.take,
    });
    await auditService.log({ userId: authOf(req).userId, action: AuditAction.ADMIN_VIEW_ALL_USERS });
    const { items, nextCursor } = paging.page(users);
    res.json({ users: items, nextCursor });
}

// The only way a USER becomes an ADMIN: there is deliberately no self-service
// "make me an admin" path anywhere in the public API.
export async function updateUserRole(req: Request, res: Response) {
    const { userId } = authOf(req);
    const id = req.params.id as string;
    // Also guarantees that at least one admin always remains.
    if (id === userId && req.body.role === "USER") {
        throw ApiError.badRequest("You cannot demote your own account", "self_demotion");
    }
    const target = await prisma.user.findFirst({ where: { id, ...userScope(req) } });
    if (!target) throw ApiError.notFound("User");
    const user = await prisma.user.update({
        where: { id },
        data: { role: req.body.role },
        select: { id: true, email: true, role: true, createdAt: true },
    });
    await auditService.log({
        userId,
        action: AuditAction.ADMIN_ROLE_UPDATE,
        resource: `${user.email}: ${target.role} -> ${user.role}`,
    });
    res.json({ user });
}

export async function queryAuditLogs(req: Request, res: Response) {
    const { userId, isDemo } = authOf(req);
    const result = await auditService.query(
        auditQuerySchema.parse(req.query),
        isDemo ? { user: { isDemo: true } } : {}
    );
    await auditService.log({ userId, action: AuditAction.ADMIN_VIEW_AUDIT_LOG });
    res.json(isDemo ? { ...result, logs: result.logs.map((log) => ({ ...log, ip: null })) } : result);
}
