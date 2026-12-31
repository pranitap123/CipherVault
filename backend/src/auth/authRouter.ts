import { Router } from "express";
import { authenticate } from "../middlewares/authenticate.js";
import { requireTrustedOrigin } from "../middlewares/originGuard.js";
import { authRateLimiter, signupRateLimiter, targetRateLimiter } from "../middlewares/rateLimiter.js";
import { validate } from "../middlewares/validation.js";
import * as schemas from "./auth.validation.js";
import * as controller from "./authController.js";
import { verifyMfaChallenge } from "./jwt.js";

const router = Router();

const perAccount = targetRateLimiter("login", (req) => req.body.email.toLowerCase());
const perMfaAccount = targetRateLimiter("mfa", (req) => verifyMfaChallenge(req.body.mfaToken) ?? "invalid");

router.post("/register", signupRateLimiter, validate(schemas.registerSchema), controller.register);
router.post("/login", authRateLimiter, validate(schemas.loginSchema), perAccount, controller.login);
router.post("/login/mfa", authRateLimiter, validate(schemas.mfaLoginSchema), perMfaAccount, controller.loginMfa);

router.post("/refresh", requireTrustedOrigin, controller.refresh);
router.post("/logout", requireTrustedOrigin, controller.logout);
router.get("/me", authenticate(), controller.me);

router.post("/verify-email", authRateLimiter, validate(schemas.tokenSchema), controller.verifyEmail);
router.post("/verify-email/resend", authenticate(), signupRateLimiter, controller.resendVerification);
router.post("/forgot-password", signupRateLimiter, validate(schemas.emailSchema), controller.forgotPassword);
router.post("/reset-password", authRateLimiter, validate(schemas.resetPasswordSchema), controller.resetPassword);

export default router;
