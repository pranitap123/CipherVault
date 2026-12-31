import { Router } from "express";
import { authenticate } from "../middlewares/authenticate.js";
import { authRateLimiter, targetRateLimiter } from "../middlewares/rateLimiter.js";
import { idParams, validate, validateParams } from "../middlewares/validation.js";
import { hashToken } from "../utils/tokens.js";
import { openShareSchema } from "./shares.validation.js";
import * as controller from "./sharesController.js";

export const sharesRouter = Router();
sharesRouter.get("/", authenticate(), controller.listShares);
sharesRouter.delete("/:id", authenticate(), validateParams(idParams), controller.revokeShare);

// No account needed. POST, so the token is in the body and not in access logs.
export const publicSharesRouter = Router();
const perShare = targetRateLimiter("share", (req) => hashToken(req.body.token));
const guards = [authRateLimiter, validate(openShareSchema), perShare];
publicSharesRouter.post("/info", ...guards, controller.describeShare);
publicSharesRouter.post("/download", ...guards, controller.downloadShare);
