import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { ApiError } from "../errors/ApiError.js";

/**
 * CSRF protection for the routes that authenticate with a cookie. Browsers
 * always send Origin on cross-site POSTs, so an unknown one is refused.
 * Non-browser clients send none, and have no ambient cookies to abuse.
 */
export function requireTrustedOrigin(req: Request, _res: Response, next: NextFunction) {
    const origin = req.get("origin");
    if (origin && !env.allowedOrigins.includes(origin)) {
        throw ApiError.forbidden("Untrusted origin", "untrusted_origin");
    }
    next();
}
