import type { Request, Response } from "express";
import prisma from "../config/prisma.js";
import { env } from "../config/env.js";
import { ApiError } from "../errors/ApiError.js";
import { auditService } from "../audit/auditService.js";
import { AuditAction } from "../audit/audit.types.js";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { sendFile } from "../files/filesController.js";
import { getOwnedFile, readFile, sealOf } from "../files/filesService.js";
import { authOf } from "../middlewares/authenticate.js";
import { hashToken, randomToken } from "../utils/tokens.js";

type ShareRow = {
    id: string;
    fileId: string;
    passwordHash: string | null;
    expiresAt: Date;
    maxDownloads: number | null;
    downloadCount: number;
    createdAt: Date;
};

const presentShare = ({ id, fileId, passwordHash, expiresAt, maxDownloads, downloadCount, createdAt }: ShareRow) => ({
    id,
    fileId,
    hasPassword: passwordHash !== null,
    expiresAt,
    maxDownloads,
    downloadCount,
    createdAt,
});

export async function createShare(req: Request, res: Response) {
    const { userId } = authOf(req);
    const file = await getOwnedFile(userId, req.params.id as string);
    const { expiresInHours, password, maxDownloads } = req.body;
    const token = randomToken();
    const share = await prisma.shareLink.create({
        data: {
            fileId: file.id,
            ownerId: userId,
            tokenHash: hashToken(token),
            passwordHash: password ? await hashPassword(password) : null,
            maxDownloads,
            expiresAt: new Date(Date.now() + expiresInHours * 60 * 60 * 1000),
        },
    });
    await auditService.log({ userId, action: AuditAction.SHARE_CREATE, resource: file.originalFilename });
    // Only the hash is stored, so this is the one chance to copy the link. The
    // token goes in the fragment, which browsers never send to a server.
    res.status(201).json({ share: presentShare(share), url: `${env.frontendUrl}/s#${token}` });
}

export async function listShares(req: Request, res: Response) {
    const shares = await prisma.shareLink.findMany({
        where: { ownerId: authOf(req).userId, revokedAt: null, expiresAt: { gt: new Date() } },
        include: { file: { select: { originalFilename: true, authTag: true } } },
        orderBy: { createdAt: "desc" },
        take: 200,
    });
    res.json({
        shares: shares.map(({ file, ...share }) => ({
            ...presentShare(share),
            originalFilename: file.originalFilename,
            seal: sealOf(file.authTag),
        })),
    });
}

export async function revokeShare(req: Request, res: Response) {
    const { userId } = authOf(req);
    const id = req.params.id as string;
    const { count } = await prisma.shareLink.updateMany({
        where: { id, ownerId: userId, revokedAt: null },
        data: { revokedAt: new Date() },
    });
    if (!count) throw ApiError.notFound("Share link");
    await auditService.log({ userId, action: AuditAction.SHARE_REVOKE, resource: `share ${id}` });
    res.status(204).end();
}

// One message for every reason a link stops working, so it gives nothing away.
const unavailable = () => new ApiError(404, "share_unavailable", "This link is invalid, expired or has been revoked");

async function findActiveShare(token: string) {
    const share = await prisma.shareLink.findUnique({
        where: { tokenHash: hashToken(token) },
        include: { file: true },
    });
    if (!share || share.revokedAt || share.expiresAt <= new Date() || share.file.deletedAt) throw unavailable();
    if (share.maxDownloads !== null && share.downloadCount >= share.maxDownloads) throw unavailable();
    return share;
}

/** What a visitor may know before downloading. Hides the name behind the password. */
export async function describeShare(req: Request, res: Response) {
    const { file, passwordHash, expiresAt } = await findActiveShare(req.body.token);
    res.json(
        passwordHash
            ? { requiresPassword: true, expiresAt }
            : {
                  requiresPassword: false,
                  expiresAt,
                  originalFilename: file.originalFilename,
                  mimeType: file.mimeType,
                  sizeBytes: file.sizeBytes.toString(),
                  seal: sealOf(file.authTag),
              }
    );
}

export async function downloadShare(req: Request, res: Response) {
    const share = await findActiveShare(req.body.token);
    if (share.passwordHash && !(await verifyPassword(req.body.password ?? "", share.passwordHash))) {
        throw ApiError.forbidden("Incorrect password", "invalid_share_password");
    }
    const data = await readFile(share.file);
    // Claimed atomically, so parallel requests can't exceed the limit.
    const { count } = await prisma.shareLink.updateMany({
        where: {
            id: share.id,
            revokedAt: null,
            downloadCount: share.maxDownloads === null ? undefined : { lt: share.maxDownloads },
        },
        data: { downloadCount: { increment: 1 } },
    });
    if (!count) throw unavailable();
    // Attributed to the owner; the visitor is anonymous apart from their IP.
    await auditService.log({
        userId: share.ownerId,
        action: AuditAction.SHARE_DOWNLOAD,
        resource: share.file.originalFilename,
    });
    sendFile(res, share.file, data);
}
