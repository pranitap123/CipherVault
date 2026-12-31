import multer from "multer";
import { Router } from "express";
import { env } from "../config/env.js";
import { authenticate } from "../middlewares/authenticate.js";
import { idParams, validate, validateParams } from "../middlewares/validation.js";
import { createShareSchema } from "../shares/shares.validation.js";
import { createShare } from "../shares/sharesController.js";
import { updateFileSchema } from "./files.validation.js";
import * as controller from "./filesController.js";

const upload = multer({
    storage: multer.memoryStorage(),
    // Enforced while streaming, so an oversized upload never fills memory.
    limits: { fileSize: env.MAX_UPLOAD_BYTES, files: 1, fields: 5, fieldSize: 1024 },
    defParamCharset: "utf8",
});

const router = Router();
const read = authenticate("files:read");
const write = authenticate("files:write");
const hasId = validateParams(idParams);

router.post("/", write, upload.single("file"), controller.uploadFile);
router.get("/", read, controller.listFiles);
router.get("/stats", read, controller.storageStats);
router.delete("/trash", write, controller.emptyTrash);

router.get("/:id", read, hasId, controller.downloadFile);
router.patch("/:id", write, hasId, validate(updateFileSchema), controller.updateFile);
router.delete("/:id", write, hasId, controller.deleteFile);
router.post("/:id/restore", write, hasId, controller.restoreFile);

// Session only: a scoped token shouldn't be able to make files public.
router.post("/:id/shares", authenticate(), hasId, validate(createShareSchema), createShare);

export default router;
