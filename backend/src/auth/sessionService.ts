import type { Prisma } from "@prisma/client";
import prisma from "../config/prisma.js";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { ApiError } from "../errors/ApiError.js";
import { auditService } from "../audit/auditService.js";
import { AuditAction } from "../audit/audit.types.js";
import { hashToken, randomToken } from "../utils/tokens.js";
import { signAccessToken } from "./jwt.js";

/**
 * A client can lose the response to a refresh (page reload, dropped network)
 * and legitimately retry with the token it still holds. Within this window a
 * retry is honoured instead of being treated as theft.
 */
const REUSE_GRACE_MS = 10_000;

export interface Client {
    ip?: string;
    userAgent?: string;
}

export async function createSession(userId: string, client: Client) {
    const refreshToken = randomToken();
    const session = await prisma.session.create({
        data: {
            userId,
            ip: client.ip,
            userAgent: client.userAgent?.slice(0, 300),
            expiresAt: new Date(Date.now() + env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000),
            refreshTokens: { create: { tokenHash: hashToken(refreshToken) } },
        },
    });
    return { accessToken: signAccessToken(userId, session.id), refreshToken, expiresAt: session.expiresAt };
}

/**
 * Swaps a refresh token for a new pair. Each token works once: if a spent one
 * shows up again, either the thief or the victim is replaying it, and since we
 * can't tell which, the whole session is revoked.
 */
export async function rotateRefreshToken(presented: string, client: Client) {
    const invalid = () => ApiError.unauthorized("Your session has ended. Please sign in again.", "session_ended");

    const token = await prisma.refreshToken.findUnique({
        where: { tokenHash: hashToken(presented) },
        include: { session: { include: { user: true } } },
    });
    if (!token) throw invalid();
    const { session } = token;
    if (session.revokedAt || session.expiresAt <= new Date()) throw invalid();

    if (token.rotatedAt && Date.now() - token.rotatedAt.getTime() > REUSE_GRACE_MS) {
        await revokeSessions({ id: session.id }, "refresh_token_reuse");
        await auditService.log({
            userId: session.userId,
            action: AuditAction.REFRESH_TOKEN_REUSE,
            resource: `session ${session.id}`,
        });
        logger.warn({ userId: session.userId, sessionId: session.id }, "Refresh token reuse detected");
        throw invalid();
    }

    const refreshToken = randomToken();
    await prisma.$transaction([
        // Only the first use sets rotatedAt, so retries can't extend the window.
        prisma.refreshToken.updateMany({
            where: { id: token.id, rotatedAt: null },
            data: { rotatedAt: new Date() },
        }),
        prisma.refreshToken.create({ data: { sessionId: session.id, tokenHash: hashToken(refreshToken) } }),
        prisma.session.update({
            where: { id: session.id },
            data: { lastUsedAt: new Date(), ip: client.ip },
        }),
    ]);

    return {
        user: session.user,
        accessToken: signAccessToken(session.userId, session.id),
        refreshToken,
        expiresAt: session.expiresAt,
    };
}

export async function revokeSessions(
    where: Prisma.SessionWhereInput,
    reason: string,
    db: Prisma.TransactionClient = prisma
) {
    const { count } = await db.session.updateMany({
        where: { AND: [where, { revokedAt: null }] },
        data: { revokedAt: new Date(), revokedReason: reason },
    });
    return count;
}

/** Signs out whichever session the refresh token belongs to. */
export async function endSession(refreshToken: string) {
    const token = await prisma.refreshToken.findUnique({
        where: { tokenHash: hashToken(refreshToken) },
        include: { session: true },
    });
    if (!token) return;
    if (await revokeSessions({ id: token.sessionId }, "logout")) {
        await auditService.log({ userId: token.session.userId, action: AuditAction.USER_LOGOUT });
    }
}
