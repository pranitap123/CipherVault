import type { Request, Response } from "express";
import type { File } from "@prisma/client";
import prisma from "../config/prisma.js";
import { env } from "../config/env.js";
import { ApiError } from "../errors/ApiError.js";
import { auditService } from "../audit/auditService.js";
import { AuditAction } from "../audit/audit.types.js";
import { authOf } from "../middlewares/authenticate.js";
import { listFilesSchema, uploadFieldsSchema } from "./files.validation.js";
import * as filesService from "./filesService.js";
import { purgeFiles } from "./purge.js";

const idOf = (req: Request) => req.params.id as string;

export function sendFile(res: Response, file: File, data: Buffer) {
    // attachment() encodes the name safely; concatenating it into the header
    // would let a filename inject header parameters.
    res.attachment(file.originalFilename);
    res.type(file.mimeType);
    res.setHeader("Cache-Control", "private, no-store");
    res.send(data);
}

export async function uploadFile(req: Request, res: Response) {
    const { userId, emailVerified } = authOf(req);
    if (env.REQUIRE_EMAIL_VERIFICATION && !emailVerified) {
        throw ApiError.forbidden("Verify your email address before uploading files", "email_not_verified");
    }
    if (!req.file) throw ApiError.badRequest("File is required", "file_required");
    const { folderId } = uploadFieldsSchema.parse(req.body ?? {});
    const file = await filesService.storeFile(userId, {
        name: req.file.originalname,
        data: req.file.buffer,
        folderId,
    });
    await auditService.log({ userId, action: AuditAction.FILE_UPLOAD, resource: file.originalFilename });
    res.status(201).json({ message: "File uploaded successfully", file: filesService.presentFile(file) });
}

export async function downloadFile(req: Request, res: Response) {
    const { userId } = authOf(req);
    const file = await filesService.getOwnedFile(userId, idOf(req));
    const data = await filesService.readFile(file);
    await auditService.log({ userId, action: AuditAction.FILE_DOWNLOAD, resource: file.originalFilename });
    sendFile(res, file, data);
}

export async function listFiles(req: Request, res: Response) {
    res.json(await filesService.listFiles({ ownerId: authOf(req).userId }, listFilesSchema.parse(req.query)));
}

export async function storageStats(req: Request, res: Response) {
    res.json(await filesService.storageStats(authOf(req).userId));
}

export async function updateFile(req: Request, res: Response) {
    const file = await filesService.updateFile(authOf(req).userId, idOf(req), req.body);
    res.json({ file: filesService.presentFile(file) });
}

/** Moves the file to the trash. A second delete removes it for good. */
export async function deleteFile(req: Request, res: Response) {
    const { userId } = authOf(req);
    const file = await prisma.file.findFirst({ where: { id: idOf(req), ownerId: userId } });
    if (!file) throw ApiError.notFound("File");
    if (file.deletedAt) {
        await purgeFiles({ id: file.id, ownerId: userId, deletedAt: { not: null } });
        await auditService.log({ userId, action: AuditAction.FILE_PURGE, resource: file.originalFilename });
        res.json({ message: "File permanently deleted" });
        return;
    }
    await prisma.file.updateMany({ where: { id: file.id, deletedAt: null }, data: { deletedAt: new Date() } });
    await auditService.log({ userId, action: AuditAction.FILE_DELETE, resource: file.originalFilename });
    res.json({ message: "File moved to trash" });
}

export async function restoreFile(req: Request, res: Response) {
    const { userId } = authOf(req);
    const { id, originalFilename } = await filesService.getOwnedFile(userId, idOf(req), { trashed: true });
    const { count } = await prisma.file.updateMany({
        where: { id, deletedAt: { not: null } },
        data: { deletedAt: null },
    });
    if (!count) throw ApiError.notFound("File");
    await auditService.log({ userId, action: AuditAction.FILE_RESTORE, resource: originalFilename });
    res.json({ message: "File restored" });
}

export async function emptyTrash(req: Request, res: Response) {
    const { userId } = authOf(req);
    const deleted = await purgeFiles({ ownerId: userId, deletedAt: { not: null } });
    if (deleted) {
        await auditService.log({ userId, action: AuditAction.FILE_PURGE, resource: `${deleted} file(s) in trash` });
    }
    res.json({ deleted });
}
