import crypto from "node:crypto";
import type { User } from "@prisma/client";
import prisma from "../config/prisma.js";
import { ApiError } from "../errors/ApiError.js";
import { auditService } from "../audit/auditService.js";
import { AuditAction } from "../audit/audit.types.js";
import { openSecret, sealSecret } from "../services/encryption.service.js";
import { hashToken } from "../utils/tokens.js";
import { base32Encode, generateTotpSecret, otpauthUri, verifyTotp } from "../utils/totp.js";
import { verifyPassword } from "./password.js";

const RECOVERY_CODE_COUNT = 10;
const wrongCode = () => ApiError.badRequest("That code is incorrect or has expired", "invalid_mfa_code");

const normalise = (code: string) => code.replace(/[\s-]/g, "").toLowerCase();

/** Accepts each TOTP code once, even when two requests race with the same one. */
async function consumeTotp(user: User, code: string): Promise<boolean> {
    if (!user.mfaSecret) return false;
    const step = verifyTotp(openSecret(Buffer.from(user.mfaSecret)), normalise(code), user.mfaLastStep);
    if (step === null) return false;
    const { count } = await prisma.user.updateMany({
        where: { id: user.id, OR: [{ mfaLastStep: null }, { mfaLastStep: { lt: step } }] },
        data: { mfaLastStep: step },
    });
    return count === 1;
}

async function consumeRecoveryCode(userId: string, code: string): Promise<boolean> {
    const { count } = await prisma.recoveryCode.deleteMany({
        where: { userId, codeHash: hashToken(normalise(code)) },
    });
    if (count) await auditService.log({ userId, action: AuditAction.MFA_RECOVERY_CODE_USED });
    return count === 1;
}

export async function assertSecondFactor(user: User, code: string) {
    if ((await consumeTotp(user, code)) || (await consumeRecoveryCode(user.id, code))) return;
    throw wrongCode();
}

/** Starts enrolment. MFA stays off until enableMfa() proves the app is set up. */
export async function beginMfaSetup(user: User) {
    if (user.mfaEnabledAt) throw ApiError.conflict("Two-factor authentication is already on", "mfa_enabled");
    const secret = generateTotpSecret();
    await prisma.user.update({
        where: { id: user.id },
        data: { mfaSecret: new Uint8Array(sealSecret(secret)), mfaLastStep: null },
    });
    return { secret: base32Encode(secret), otpauthUri: otpauthUri(secret, user.email) };
}

export async function enableMfa(user: User, code: string) {
    if (user.mfaEnabledAt) throw ApiError.conflict("Two-factor authentication is already on", "mfa_enabled");
    if (!(await consumeTotp(user, code))) throw wrongCode();

    // 80 random bits each, shown once and stored hashed.
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, () => crypto.randomBytes(10).toString("hex"));
    await prisma.$transaction([
        prisma.recoveryCode.deleteMany({ where: { userId: user.id } }),
        prisma.recoveryCode.createMany({
            data: codes.map((value) => ({ userId: user.id, codeHash: hashToken(value) })),
        }),
        prisma.user.update({ where: { id: user.id }, data: { mfaEnabledAt: new Date() } }),
    ]);
    await auditService.log({ userId: user.id, action: AuditAction.MFA_ENABLE });
    return codes.map((value) => value.match(/.{5}/g)!.join("-"));
}

export async function disableMfa(user: User, password: string, code: string) {
    if (!user.mfaEnabledAt) throw ApiError.conflict("Two-factor authentication is already off", "mfa_disabled");
    if (!(await verifyPassword(password, user.password))) {
        throw ApiError.badRequest("Your current password is incorrect", "invalid_password");
    }
    await assertSecondFactor(user, code);
    await prisma.$transaction([
        prisma.recoveryCode.deleteMany({ where: { userId: user.id } }),
        prisma.user.update({
            where: { id: user.id },
            data: { mfaEnabledAt: null, mfaSecret: null, mfaLastStep: null },
        }),
    ]);
    await auditService.log({ userId: user.id, action: AuditAction.MFA_DISABLE });
}
