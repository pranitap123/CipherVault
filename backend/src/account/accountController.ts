import type { NextFunction, Request, Response } from "express";
import prisma from "../config/prisma.js";
import { ApiError } from "../errors/ApiError.js";
import { auditQuerySchema, auditService } from "../audit/auditService.js";
import { AuditAction } from "../audit/audit.types.js";
import { presentUser } from "../auth/authService.js";
import * as mfa from "../auth/mfaService.js";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { revokeSessions } from "../auth/sessionService.js";
import { authOf } from "../middlewares/authenticate.js";
import { hashToken, randomToken } from "../utils/tokens.js";
import { ACCESS_TOKEN_PREFIX } from "./scopes.js";

const MAX_TOKENS_PER_USER = 50;

const currentUser = (req: Request) => prisma.user.findUniqueOrThrow({ where: { id: authOf(req).userId } });

/** Demo passwords are public; one visitor must not be able to lock out the rest. */
export function forbidDemoAccounts(req: Request, _res: Response, next: NextFunction) {
    if (authOf(req).isDemo) throw ApiError.forbidden("This isn't available on the demo accounts", "demo_account");
    next();
}

export async function updateProfile(req: Request, res: Response) {
    const user = await prisma.user.update({ where: { id: authOf(req).userId }, data: { name: req.body.name } });
    res.json({ user: presentUser(user) });
}

export async function changePassword(req: Request, res: Response) {
    const user = await currentUser(req);
    if (!(await verifyPassword(req.body.currentPassword, user.password))) {
        throw ApiError.badRequest("Your current password is incorrect", "invalid_password");
    }
    const password = await hashPassword(req.body.newPassword);
    await prisma.$transaction(async (tx) => {
        await tx.user.update({ where: { id: user.id }, data: { password } });
        await revokeSessions({ userId: user.id, id: { not: authOf(req).sessionId! } }, "password_change", tx);
    });
    await auditService.log({ userId: user.id, action: AuditAction.PASSWORD_CHANGE });
    res.json({ message: "Password changed. Other devices have been signed out." });
}

export async function listSessions(req: Request, res: Response) {
    const { userId, sessionId } = authOf(req);
    const sessions = await prisma.session.findMany({
        where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true, userAgent: true, ip: true, createdAt: true, lastUsedAt: true },
        orderBy: { lastUsedAt: "desc" },
        take: 100,
    });
    res.json({ sessions: sessions.map((session) => ({ ...session, current: session.id === sessionId })) });
}

export async function revokeSession(req: Request, res: Response) {
    const { userId } = authOf(req);
    const id = req.params.id as string;
    if (!(await revokeSessions({ id, userId }, "revoked_by_user"))) throw ApiError.notFound("Session");
    await auditService.log({ userId, action: AuditAction.SESSION_REVOKE, resource: `session ${id}` });
    res.status(204).end();
}

export async function revokeOtherSessions(req: Request, res: Response) {
    const { userId, sessionId } = authOf(req);
    const revoked = await revokeSessions({ userId, id: { not: sessionId! } }, "revoked_by_user");
    if (revoked) {
        await auditService.log({ userId, action: AuditAction.SESSION_REVOKE, resource: `${revoked} other session(s)` });
    }
    res.json({ revoked });
}

export async function setupMfa(req: Request, res: Response) {
    res.json(await mfa.beginMfaSetup(await currentUser(req)));
}

export async function enableMfa(req: Request, res: Response) {
    res.json({ recoveryCodes: await mfa.enableMfa(await currentUser(req), req.body.code) });
}

export async function disableMfa(req: Request, res: Response) {
    await mfa.disableMfa(await currentUser(req), req.body.password, req.body.code);
    res.status(204).end();
}

const tokenFields = {
    id: true,
    name: true,
    hint: true,
    scopes: true,
    expiresAt: true,
    lastUsedAt: true,
    createdAt: true,
} as const;

export async function listTokens(req: Request, res: Response) {
    const tokens = await prisma.personalAccessToken.findMany({
        where: { userId: authOf(req).userId },
        select: tokenFields,
        orderBy: { createdAt: "desc" },
    });
    res.json({ tokens });
}

export async function createToken(req: Request, res: Response) {
    const { userId } = authOf(req);
    if ((await prisma.personalAccessToken.count({ where: { userId } })) >= MAX_TOKENS_PER_USER) {
        throw ApiError.conflict(`You can have at most ${MAX_TOKENS_PER_USER} access tokens`, "too_many_tokens");
    }
    const value = ACCESS_TOKEN_PREFIX + randomToken();
    const token = await prisma.personalAccessToken.create({
        data: {
            userId,
            name: req.body.name,
            scopes: [...new Set(req.body.scopes as string[])],
            hint: value.slice(0, ACCESS_TOKEN_PREFIX.length + 4),
            tokenHash: hashToken(value),
            expiresAt: new Date(Date.now() + req.body.expiresInDays * 24 * 60 * 60 * 1000),
        },
        select: tokenFields,
    });
    await auditService.log({ userId, action: AuditAction.ACCESS_TOKEN_CREATE, resource: token.name });
    // The only response that ever contains the token itself.
    res.status(201).json({ token, value });
}

export async function revokeToken(req: Request, res: Response) {
    const { userId } = authOf(req);
    const where = { id: req.params.id as string, userId };
    const token = await prisma.personalAccessToken.findFirst({ where });
    if (!token) throw ApiError.notFound("Access token");
    await prisma.personalAccessToken.deleteMany({ where });
    await auditService.log({ userId, action: AuditAction.ACCESS_TOKEN_REVOKE, resource: token.name });
    res.status(204).end();
}

export async function myActivity(req: Request, res: Response) {
    const { userId, isDemo } = authOf(req);
    const result = await auditService.query(auditQuerySchema.parse(req.query), { userId });
    // Demo visitors share an account, so don't show them each other's addresses.
    res.json(isDemo ? { ...result, logs: result.logs.map((log) => ({ ...log, ip: null })) } : result);
}
