import type { Request } from "express";
import { rateLimit, type Options } from "express-rate-limit";
import { RedisStore, type RedisReply } from "rate-limit-redis";
import { env } from "../config/env.js";
import { redis } from "../config/redis.js";
import { ApiError } from "../errors/ApiError.js";

const WINDOW_MS = 15 * 60 * 1000;

function limiter(name: string, limit: number, message: string, options: Partial<Options> = {}) {
    return rateLimit({
        windowMs: WINDOW_MS,
        limit,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        // Shared across instances when Redis is configured, per process otherwise.
        store: redis
            ? new RedisStore({
                  prefix: `rate-limit:${name}:`,
                  sendCommand: (command: string, ...args: string[]) =>
                      redis!.call(command, ...args) as Promise<RedisReply>,
              })
            : undefined,
        // Availability over strictness: a Redis outage must not lock everyone out.
        passOnStoreError: true,
        handler: (_req, _res, next) => next(new ApiError(429, "rate_limited", message)),
        ...options,
    });
}

const TRY_LATER = "Too many attempts. Please try again later.";

export const globalRateLimiter = limiter(
    "global",
    env.RATE_LIMIT_GLOBAL_MAX,
    "Too many requests. Please try again later.",
    { skip: (req) => req.path.startsWith("/health") || req.path === "/metrics" }
);

/** Per IP. Counts failures only, so normal sign-ins are never blocked. */
export const authRateLimiter = limiter("auth", env.RATE_LIMIT_AUTH_MAX, TRY_LATER, { skipSuccessfulRequests: true });

/** Per IP. Counts every request: each of these can create an account or send an email. */
export const signupRateLimiter = limiter("signup", env.RATE_LIMIT_AUTH_MAX, TRY_LATER);

/**
 * Per target account or link, so guessing spread over many IPs is still
 * throttled. Looser than the per-IP limit, because a stranger could otherwise
 * cheaply lock someone out.
 */
export const targetRateLimiter = (name: string, keyOf: (req: Request) => string) =>
    limiter(`target-${name}`, env.RATE_LIMIT_AUTH_MAX * 2, TRY_LATER, {
        skipSuccessfulRequests: true,
        keyGenerator: keyOf,
    });
