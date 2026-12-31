import { Router, type Request, type Response } from "express";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma.js";
import { ApiError } from "../errors/ApiError.js";
import { authenticate, authOf } from "../middlewares/authenticate.js";
import { idParams, validate, validateParams } from "../middlewares/validation.js";
import { lockUser } from "../utils/locks.js";

const MAX_FOLDERS_PER_USER = 1000;

const name = z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(100)
    .regex(/^[^/\\\p{Cc}]+$/u, "Name contains characters that aren't allowed");
export const createFolderSchema = z.object({ name, parentId: z.uuid().nullable().default(null) });
export const updateFolderSchema = z
    .object({ name, parentId: z.uuid().nullable() })
    .partial()
    .refine((patch) => Object.keys(patch).length > 0, "Nothing to update");

const folderFields = { id: true, name: true, parentId: true, createdAt: true, updatedAt: true } as const;

/** Must hold the user's lock, or a concurrent request could take the same name. */
async function assertNameFree(
    tx: Prisma.TransactionClient,
    ownerId: string,
    folder: { id?: string; name: string; parentId: string | null }
) {
    const clash = await tx.folder.findFirst({
        where: { ownerId, parentId: folder.parentId, name: folder.name, id: folder.id && { not: folder.id } },
    });
    if (clash) throw ApiError.conflict("A folder with this name already exists here", "name_taken");
}

/** The whole tree as a flat list; clients assemble it from parentId. */
async function listFolders(req: Request, res: Response) {
    const folders = await prisma.folder.findMany({
        where: { ownerId: authOf(req).userId },
        select: folderFields,
        orderBy: { name: "asc" },
    });
    res.json({ folders });
}

async function createFolder(req: Request, res: Response) {
    const ownerId = authOf(req).userId;
    const input = req.body as z.infer<typeof createFolderSchema>;
    const folder = await prisma.$transaction(async (tx) => {
        await lockUser(tx, ownerId);
        if ((await tx.folder.count({ where: { ownerId } })) >= MAX_FOLDERS_PER_USER) {
            throw ApiError.conflict(`You can have at most ${MAX_FOLDERS_PER_USER} folders`, "too_many_folders");
        }
        if (input.parentId && !(await tx.folder.findFirst({ where: { id: input.parentId, ownerId } }))) {
            throw ApiError.notFound("Parent folder");
        }
        await assertNameFree(tx, ownerId, input);
        return tx.folder.create({ data: { ...input, ownerId }, select: folderFields });
    });
    res.status(201).json({ folder });
}

async function updateFolder(req: Request, res: Response) {
    const ownerId = authOf(req).userId;
    const patch = req.body as z.infer<typeof updateFolderSchema>;
    const folder = await prisma.$transaction(async (tx) => {
        await lockUser(tx, ownerId);
        const folders = await tx.folder.findMany({ where: { ownerId } });
        const byId = new Map(folders.map((item) => [item.id, item]));
        const current = byId.get(req.params.id as string);
        if (!current) throw ApiError.notFound("Folder");

        const next = { id: current.id, name: patch.name ?? current.name, parentId: current.parentId };
        if (patch.parentId !== undefined) {
            if (patch.parentId && !byId.has(patch.parentId)) throw ApiError.notFound("Parent folder");
            // Moving a folder inside itself would detach the whole subtree.
            for (let id = patch.parentId; id; id = byId.get(id)?.parentId ?? null) {
                if (id === current.id) {
                    throw ApiError.badRequest("A folder can't be moved into itself", "folder_cycle");
                }
            }
            next.parentId = patch.parentId;
        }
        await assertNameFree(tx, ownerId, next);
        return tx.folder.update({
            where: { id: current.id },
            data: { name: next.name, parentId: next.parentId },
            select: folderFields,
        });
    });
    res.json({ folder });
}

async function deleteFolder(req: Request, res: Response) {
    const ownerId = authOf(req).userId;
    const id = req.params.id as string;
    await prisma.$transaction(async (tx) => {
        await lockUser(tx, ownerId);
        if (!(await tx.folder.findFirst({ where: { id, ownerId } }))) throw ApiError.notFound("Folder");
        // Trashed files don't count; restoring one later puts it at the top level.
        const contents =
            (await tx.folder.count({ where: { parentId: id } })) +
            (await tx.file.count({ where: { folderId: id, deletedAt: null } }));
        if (contents) throw ApiError.conflict("Empty this folder before deleting it", "folder_not_empty");
        await tx.folder.delete({ where: { id } });
    });
    res.status(204).end();
}

const router = Router();
const hasId = validateParams(idParams);

router.get("/", authenticate("files:read"), listFolders);
router.post("/", authenticate("files:write"), validate(createFolderSchema), createFolder);
router.patch("/:id", authenticate("files:write"), hasId, validate(updateFolderSchema), updateFolder);
router.delete("/:id", authenticate("files:write"), hasId, deleteFolder);

export default router;
