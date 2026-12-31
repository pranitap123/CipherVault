import type { Request, Response } from "express";
import type { User } from "@prisma/client";
import prisma from "../config/prisma.js";
import { env } from "../config/env.js";
import { ApiError } from "../errors/ApiError.js";
import { authOf } from "../middlewares/authenticate.js";
import { enqueue } from "../queue/queue.js";
import * as authService from "./authService.js";
import { endSession, rotateRefreshToken, type Client } from "./sessionService.js";

const REFRESH_COOKIE = "cv_refresh";
// Scoped to /auth, so the refresh token isn't sent with every API call.
const cookieOptions = {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: "/auth",
} as const;

const clientOf = (req: Request): Client => ({ ip: req.ip, userAgent: req.get("user-agent") });

function sendSession(
    res: Response,
    status: number,
    session: { user: User; accessToken: string; refreshToken: string; expiresAt: Date }
) {
    res.cookie(REFRESH_COOKIE, session.refreshToken, { ...cookieOptions, expires: session.expiresAt });
    res.status(status).json({
        user: authService.presentUser(session.user),
        tokens: { accessToken: session.accessToken, expiresIn: env.ACCESS_TOKEN_TTL_SECONDS },
    });
}

export async function register(req: Request, res: Response) {
    sendSession(res, 201, await authService.registerUser(req.body, clientOf(req)));
}

export async function login(req: Request, res: Response) {
    const result = await authService.loginUser(req.body.email, req.body.password, clientOf(req));
    if ("mfaToken" in result) {
        res.json({ mfaRequired: true, mfaToken: result.mfaToken });
        return;
    }
    sendSession(res, 200, result);
}

export async function loginMfa(req: Request, res: Response) {
    sendSession(res, 200, await authService.completeMfaLogin(req.body.mfaToken, req.body.code, clientOf(req)));
}

export async function refresh(req: Request, res: Response) {
    const token = req.cookies[REFRESH_COOKIE];
    if (typeof token !== "string") throw ApiError.unauthorized("Not signed in", "no_session");
    try {
        sendSession(res, 200, await rotateRefreshToken(token, clientOf(req)));
    } catch (error) {
        if (error instanceof ApiError) res.clearCookie(REFRESH_COOKIE, cookieOptions);
        throw error;
    }
}

export async function logout(req: Request, res: Response) {
    const token = req.cookies[REFRESH_COOKIE];
    if (typeof token === "string") await endSession(token);
    res.clearCookie(REFRESH_COOKIE, cookieOptions);
    res.status(204).end();
}

export async function me(req: Request, res: Response) {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: authOf(req).userId } });
    res.json({ user: authService.presentUser(user) });
}

export async function verifyEmail(req: Request, res: Response) {
    await authService.verifyEmail(req.body.token);
    res.json({ message: "Email verified" });
}

export async function resendVerification(req: Request, res: Response) {
    const { userId, emailVerified } = authOf(req);
    if (!emailVerified) await enqueue("email.verify", { userId });
    res.status(202).json({ message: "Verification email sent" });
}

export async function forgotPassword(req: Request, res: Response) {
    await authService.requestPasswordReset(req.body.email);
    res.status(202).json({ message: "If that account exists, a reset link is on its way" });
}

export async function resetPassword(req: Request, res: Response) {
    await authService.resetPassword(req.body.token, req.body.password);
    res.json({ message: "Password updated" });
}
