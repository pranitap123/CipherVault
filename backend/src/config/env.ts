import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ quiet: true });

const hexKey = (name: string) =>
    z.string().regex(/^[0-9a-f]{64}$/i, `${name} must be exactly 64 hexadecimal characters`);

const positiveInt = z.coerce.number().int().positive();

const envSchema = z
    .object({
        NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
        PORT: z.coerce.number().int().default(3000),
        LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),

        DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
        // Optional. Without it, jobs run in-process and rate limits are per instance.
        REDIS_URL: z.string().optional(),
        // Also consume the queue in the API process, for hosts with no separate worker.
        WORKER_INLINE: z.stringbool().default(false),
        WORKER_PORT: z.coerce.number().int().default(9091),

        JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters long"),
        ACCESS_TOKEN_TTL_SECONDS: positiveInt.default(15 * 60),
        SESSION_TTL_DAYS: positiveInt.default(30),

        // Wraps the per-file data keys; never encrypts file bytes directly
        // (see services/encryption.service.ts).
        MASTER_KEY: hexKey("MASTER_KEY"),
        // Set only while rotating: lets the API read data not yet re-wrapped.
        MASTER_KEY_PREVIOUS: hexKey("MASTER_KEY_PREVIOUS").optional(),

        // Origin of the web app: used in email links and as an allowed CORS origin.
        FRONTEND_URL: z.url().optional(),
        // Extra allowed origins, comma separated.
        CORS_ORIGINS: z.string().default(""),
        COOKIE_SAMESITE: z.enum(["strict", "lax", "none"]).optional(),
        COOKIE_SECURE: z.stringbool().optional(),
        // Number of reverse proxies in front of the API. Required for correct client IPs.
        TRUST_PROXY: z.coerce.number().int().min(0).default(0),

        STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
        UPLOAD_DIR: z.string().default("uploads"),
        S3_BUCKET: z.string().optional(),
        S3_REGION: z.string().default("us-east-1"),
        S3_ENDPOINT: z.string().optional(),
        S3_ACCESS_KEY_ID: z.string().optional(),
        S3_SECRET_ACCESS_KEY: z.string().optional(),
        MAX_UPLOAD_BYTES: positiveInt.default(5 * 1024 * 1024),
        STORAGE_QUOTA_BYTES: positiveInt.default(5 * 1024 * 1024 * 1024),
        TRASH_RETENTION_DAYS: positiveInt.default(30),

        SMTP_URL: z.string().optional(),
        SMTP_FALLBACK_URL: z.string().optional(),
        MAIL_FROM: z.string().default("CipherVault <no-reply@ciphervault.dev>"),
        REQUIRE_EMAIL_VERIFICATION: z.stringbool().default(false),

        METRICS_TOKEN: z.string().min(16).optional(),
        RATE_LIMIT_GLOBAL_MAX: positiveInt.default(600),
        RATE_LIMIT_AUTH_MAX: positiveInt.default(10),
    })
    .superRefine((env, ctx) => {
        const requireVar = (name: "FRONTEND_URL" | "S3_BUCKET" | "SMTP_URL", why: string) => {
            if (!env[name]) {
                ctx.addIssue({ code: "custom", path: [name], message: `${name} is required ${why}` });
            }
        };
        if (env.NODE_ENV === "production") requireVar("FRONTEND_URL", "in production");
        if (env.STORAGE_DRIVER === "s3") requireVar("S3_BUCKET", "when STORAGE_DRIVER=s3");
        if (env.REQUIRE_EMAIL_VERIFICATION) requireVar("SMTP_URL", "when REQUIRE_EMAIL_VERIFICATION=true");
    });

// Docker Compose passes unset variables through as empty strings.
const provided = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== ""));
const parsedEnv = envSchema.safeParse(provided);

if (!parsedEnv.success) {
    console.error("Invalid environment variables:\n" + z.prettifyError(parsedEnv.error));
    process.exit(1);
}

const data = parsedEnv.data;
const isProduction = data.NODE_ENV === "production";
const frontendUrl = (data.FRONTEND_URL ?? "http://localhost:5173").replace(/\/+$/, "");
// In production the SPA and API normally live on different sites (Vercel and
// Render), where only a SameSite=None cookie is sent with API calls.
const cookieSameSite = data.COOKIE_SAMESITE ?? (isProduction ? "none" : "lax");

export const env = {
    ...data,
    isProduction,
    frontendUrl,
    allowedOrigins: [
        frontendUrl,
        ...data.CORS_ORIGINS.split(",").map((origin) => origin.trim().replace(/\/+$/, "")).filter(Boolean),
    ],
    cookieSameSite,
    cookieSecure: data.COOKIE_SECURE ?? (isProduction || cookieSameSite === "none"),
};
