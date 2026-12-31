import { TokenPurpose } from "@prisma/client";
import prisma from "../config/prisma.js";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { mailer } from "../mail/mailer.js";
import { purgeFiles } from "../files/purge.js";
import { storage } from "../storage/storage.js";
import { hashToken, randomToken } from "../utils/tokens.js";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export interface JobPayloads {
    "email.verify": { userId: string };
    "email.password-reset": { userId: string };
    "blob.delete": { key: string };
    "maintenance.cleanup": Record<string, never>;
}
export type JobName = keyof JobPayloads;

const EMAILS = {
    [TokenPurpose.EMAIL_VERIFY]: {
        path: "verify-email",
        ttl: DAY,
        subject: "Verify your CipherVault email",
        text: (link: string) =>
            `Confirm your email address by opening this link:\n\n${link}\n\nIt expires in 24 hours. If you didn't create a CipherVault account, ignore this email.`,
    },
    [TokenPurpose.PASSWORD_RESET]: {
        path: "reset-password",
        ttl: HOUR,
        subject: "Reset your CipherVault password",
        text: (link: string) =>
            `Choose a new password by opening this link:\n\n${link}\n\nIt expires in 1 hour. If you didn't ask for this, ignore this email; your password hasn't changed.`,
    },
};

/**
 * The token is created here, not by the request that queued the job, so a raw
 * token never sits in Redis. A retry issues a fresh one and voids the last.
 */
async function sendTokenEmail(userId: string, purpose: TokenPurpose) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return;
    const template = EMAILS[purpose];
    const token = randomToken();
    await prisma.$transaction([
        prisma.oneTimeToken.deleteMany({ where: { userId, purpose } }),
        prisma.oneTimeToken.create({
            data: { userId, purpose, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + template.ttl) },
        }),
    ]);
    // In the fragment, so the token stays out of server logs and Referer headers.
    const link = `${env.frontendUrl}/${template.path}#token=${token}`;
    await mailer.send({ to: user.email, subject: template.subject, text: template.text(link) });
}

async function cleanup() {
    const now = new Date();
    const [sessions, tokens, accessTokens] = await prisma.$transaction([
        prisma.session.deleteMany({
            where: { OR: [{ expiresAt: { lt: now } }, { revokedAt: { lt: new Date(now.getTime() - 7 * DAY) } }] },
        }),
        prisma.oneTimeToken.deleteMany({ where: { expiresAt: { lt: now } } }),
        prisma.personalAccessToken.deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - 30 * DAY) } } }),
    ]);

    const deletedAt = { lt: new Date(now.getTime() - env.TRASH_RETENTION_DAYS * DAY) };
    let files = 0;
    for (;;) {
        const batch = await prisma.file.findMany({ where: { deletedAt }, select: { id: true }, take: 100 });
        if (batch.length === 0) break;
        // Re-checks deletedAt, so a file restored meanwhile is kept.
        files += await purgeFiles({ id: { in: batch.map((file) => file.id) }, deletedAt });
    }
    logger.info(
        { sessions: sessions.count, oneTimeTokens: tokens.count, accessTokens: accessTokens.count, files },
        "Cleanup finished"
    );
}

export const handlers: { [K in JobName]: (payload: JobPayloads[K]) => Promise<void> } = {
    "email.verify": ({ userId }) => sendTokenEmail(userId, TokenPurpose.EMAIL_VERIFY),
    "email.password-reset": ({ userId }) => sendTokenEmail(userId, TokenPurpose.PASSWORD_RESET),
    "blob.delete": ({ key }) => storage.delete(key),
    "maintenance.cleanup": cleanup,
};
