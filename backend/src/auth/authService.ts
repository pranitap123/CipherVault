import { Prisma, TokenPurpose, type User } from "@prisma/client";
import prisma from "../config/prisma.js";
import { ApiError } from "../errors/ApiError.js";
import { auditService } from "../audit/auditService.js";
import { AuditAction } from "../audit/audit.types.js";
import { enqueue } from "../queue/queue.js";
import { hashToken } from "../utils/tokens.js";
import { signMfaChallenge, verifyMfaChallenge } from "./jwt.js";
import { assertSecondFactor } from "./mfaService.js";
import { hashPassword, needsRehash, verifyPassword } from "./password.js";
import { createSession, revokeSessions, type Client } from "./sessionService.js";

export function presentUser(user: User) {
    return {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        emailVerified: user.emailVerifiedAt !== null,
        mfaEnabled: user.mfaEnabledAt !== null,
        isDemo: user.isDemo,
        createdAt: user.createdAt.toISOString(),
    };
}

/** Exact match first: the migration left addresses that differ only by case as they were. */
async function findByEmail(email: string) {
    return (
        (await prisma.user.findUnique({ where: { email } })) ??
        (await prisma.user.findUnique({ where: { email: email.toLowerCase() } }))
    );
}

export async function registerUser(input: { email: string; password: string; name: string }, client: Client) {
    let user: User;
    try {
        user = await prisma.user.create({
            data: { email: input.email.toLowerCase(), name: input.name, password: await hashPassword(input.password) },
        });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            throw ApiError.conflict("An account with this email already exists", "email_taken");
        }
        throw error;
    }
    await auditService.log({ userId: user.id, action: AuditAction.USER_REGISTER });
    await enqueue("email.verify", { userId: user.id });
    return { user, ...(await createSession(user.id, client)) };
}

async function startSession(user: User, client: Client) {
    await auditService.log({ userId: user.id, action: AuditAction.USER_LOGIN });
    return { user, ...(await createSession(user.id, client)) };
}

export async function loginUser(email: string, password: string, client: Client) {
    const user = await findByEmail(email);
    if (!(await verifyPassword(password, user?.password)) || !user) {
        if (user) await auditService.log({ userId: user.id, action: AuditAction.USER_LOGIN_FAILED });
        throw ApiError.unauthorized("Invalid email or password", "invalid_credentials");
    }
    // The only time the plain password is available to upgrade an older hash.
    if (needsRehash(user.password)) {
        await prisma.user.update({ where: { id: user.id }, data: { password: await hashPassword(password) } });
    }
    if (user.mfaEnabledAt) return { mfaToken: signMfaChallenge(user.id) };
    return startSession(user, client);
}

export async function completeMfaLogin(mfaToken: string, code: string, client: Client) {
    const userId = verifyMfaChallenge(mfaToken);
    const user = userId ? await prisma.user.findUnique({ where: { id: userId } }) : null;
    if (!user?.mfaEnabledAt) {
        throw ApiError.unauthorized("This sign-in has expired. Please start again.", "mfa_challenge_expired");
    }
    try {
        await assertSecondFactor(user, code);
    } catch (error) {
        await auditService.log({ userId: user.id, action: AuditAction.USER_LOGIN_FAILED, resource: "mfa" });
        throw error;
    }
    return startSession(user, client);
}

async function consumeOneTimeToken(tx: Prisma.TransactionClient, token: string, purpose: TokenPurpose) {
    const where = { tokenHash: hashToken(token), purpose, expiresAt: { gt: new Date() } };
    const record = await tx.oneTimeToken.findFirst({ where });
    // The delete decides who wins if the same link is opened twice at once.
    const { count } = await tx.oneTimeToken.deleteMany({ where });
    if (!record || count === 0) throw ApiError.badRequest("This link is invalid or has expired", "invalid_token");
    return record.userId;
}

export async function verifyEmail(token: string) {
    const userId = await prisma.$transaction(async (tx) => {
        const id = await consumeOneTimeToken(tx, token, TokenPurpose.EMAIL_VERIFY);
        await tx.user.update({ where: { id }, data: { emailVerifiedAt: new Date() } });
        return id;
    });
    await auditService.log({ userId, action: AuditAction.EMAIL_VERIFIED });
}

/** Behaves the same whether or not the account exists. */
export async function requestPasswordReset(email: string) {
    const user = await findByEmail(email);
    if (user && !user.isDemo) await enqueue("email.password-reset", { userId: user.id });
}

export async function resetPassword(token: string, password: string) {
    const hashed = await hashPassword(password);
    const userId = await prisma.$transaction(async (tx) => {
        const id = await consumeOneTimeToken(tx, token, TokenPurpose.PASSWORD_RESET);
        const user = await tx.user.findUniqueOrThrow({ where: { id } });
        await tx.user.update({
            where: { id },
            // Receiving the link also proves the address is theirs.
            data: { password: hashed, emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
        });
        // A reset often follows a compromise, so cut off every existing credential.
        await tx.personalAccessToken.deleteMany({ where: { userId: id } });
        await revokeSessions({ userId: id }, "password_reset", tx);
        return id;
    });
    await auditService.log({ userId, action: AuditAction.PASSWORD_RESET });
}
