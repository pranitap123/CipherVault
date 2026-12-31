import { Router } from "express";
import { authenticate, authOf } from "../middlewares/authenticate.js";
import { targetRateLimiter } from "../middlewares/rateLimiter.js";
import { idParams, validate, validateParams } from "../middlewares/validation.js";
import * as schemas from "./account.validation.js";
import * as controller from "./accountController.js";

const router = Router();
router.use(authenticate());

// Someone at an unlocked computer shouldn't be able to guess the password here.
const perUser = targetRateLimiter("account", (req) => authOf(req).userId);
const { forbidDemoAccounts } = controller;

router.patch("/", forbidDemoAccounts, validate(schemas.updateProfileSchema), controller.updateProfile);
router.post(
    "/password",
    forbidDemoAccounts,
    perUser,
    validate(schemas.changePasswordSchema),
    controller.changePassword
);

router.get("/sessions", forbidDemoAccounts, controller.listSessions);
router.delete("/sessions", forbidDemoAccounts, controller.revokeOtherSessions);
router.delete("/sessions/:id", forbidDemoAccounts, validateParams(idParams), controller.revokeSession);

router.post("/mfa/setup", forbidDemoAccounts, controller.setupMfa);
router.post("/mfa/enable", forbidDemoAccounts, perUser, validate(schemas.enableMfaSchema), controller.enableMfa);
router.post("/mfa/disable", forbidDemoAccounts, perUser, validate(schemas.disableMfaSchema), controller.disableMfa);

router.get("/tokens", controller.listTokens);
router.post("/tokens", forbidDemoAccounts, validate(schemas.createTokenSchema), controller.createToken);
router.delete("/tokens/:id", validateParams(idParams), controller.revokeToken);

router.get("/activity", controller.myActivity);

export default router;
