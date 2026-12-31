import type { NextFunction, Request, Response } from "express";
import type { Role } from "@prisma/client";
import prisma from "../config/prisma.js";
import { ApiError } from "../errors/ApiError.js";
import { ACCESS_TOKEN_PREFIX, type Scope } from "../account/scopes.js";
import { verifyAccessToken } from "../auth/jwt.js";
import { hashToken } from "../utils/tokens.js";

export interface AuthContext {
    userId: string;
    role: Role;
    isDemo: boolean;
    emailVerified: boolean;
    /** Null when the caller used a personal access token. */
    sessionId: string | null;
}

const invalidToken = () => ApiError.unauthorized("Invalid or expired token", "invalid_token");

const userFields = { id: true, role: true, isDemo: true, emailVerifiedAt: true } as const;

function toContext(
    user: { id: string; role: Role; isDemo: boolean; emailVerifiedAt: Date | null },
    sessionId: string | null
): AuthContext {
    return {
        userId: user.id,
        role: user.role,
        isDemo: user.isDemo,
        emailVerified: user.emailVerifiedAt !== null,
        sessionId,
    };
}

// The session and role are read from the database on every request rather than
// trusted from the JWT, so signing out, revoking a device or changing a role
// takes effect immediately. That costs one primary-key lookup.
async function fromSession(token: string): Promise<AuthContext> {
    const claims = verifyAccessToken(token);
    if (!claims) throw invalidToken();
    const session = await prisma.session.findUnique({
        where: { id: claims.sessionId },
        select: { revokedAt: true, expiresAt: true, user: { select: userFields } },
    });
    if (!session || session.revokedAt || session.expiresAt <= new Date()) throw invalidToken();
    return toContext(session.user, claims.sessionId);
}

async function fromPersonalAccessToken(token: string, required: Scope): Promise<AuthContext> {
    const record = await prisma.personalAccessToken.findUnique({
        where: { tokenHash: hashToken(token) },
        include: { user: { select: userFields } },
    });
    if (!record || record.expiresAt <= new Date()) throw invalidToken();
    if (!record.scopes.includes(required)) {
        throw ApiError.forbidden(`This token is missing the ${required} scope`, "insufficient_scope");
    }
    // Once a minute is precise enough, and spares a write on every request.
    if (!record.lastUsedAt || Date.now() - record.lastUsedAt.getTime() > 60_000) {
        await prisma.personalAccessToken.updateMany({ where: { id: record.id }, data: { lastUsedAt: new Date() } });
    }
    return toContext(record.user, null);
}

/**
 * Identifies the caller. Personal access tokens are rejected unless the route
 * names the scope it needs, so a new route is session-only by default.
 */
export function authenticate(scope?: Scope) {
    return async (req: Request, _res: Response, next: NextFunction) => {
        const [scheme, token] = (req.headers.authorization ?? "").split(" ");
        if (scheme !== "Bearer" || !token) throw ApiError.unauthorized();

        if (token.startsWith(ACCESS_TOKEN_PREFIX)) {
            if (!scope) {
                throw ApiError.forbidden("Personal access tokens can't be used here", "session_required");
            }
            req.auth = await fromPersonalAccessToken(token, scope);
        } else {
            req.auth = await fromSession(token);
        }
        next();
    };
}

export function authOf(req: Request): AuthContext {
    if (!req.auth) throw ApiError.unauthorized();
    return req.auth;
}
