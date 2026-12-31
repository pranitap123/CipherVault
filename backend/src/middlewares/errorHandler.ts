import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { ZodError } from "zod";
import { ApiError } from "../errors/ApiError.js";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { getRequestContext } from "../utils/requestContext.js";

function toApiError(error: unknown): ApiError {
    if (error instanceof ApiError) return error;
    if (error instanceof ZodError) {
        const details = error.issues.map(({ path, message }) => ({ path: path.join("."), message }));
        return new ApiError(400, "validation_failed", details[0]?.message ?? "Validation failed", details);
    }
    if (error instanceof multer.MulterError) {
        return error.code === "LIMIT_FILE_SIZE"
            ? new ApiError(413, "file_too_large", `File must not exceed ${Math.floor(env.MAX_UPLOAD_BYTES / 1024 / 1024)} MB`)
            : ApiError.badRequest(error.message, "invalid_upload");
    }
    // Errors raised by Express and body-parser (malformed JSON, oversized body).
    if (error instanceof Error && "status" in error && typeof error.status === "number" && error.status < 500) {
        return new ApiError(error.status, "bad_request", "The request could not be processed");
    }
    return new ApiError(500, "internal_error", "Internal server error");
}

// Express recognises error handlers by their four parameters.
export function errorHandler(error: unknown, _req: Request, res: Response, next: NextFunction) {
    const apiError = toApiError(error);
    if (apiError.statusCode >= 500) logger.error({ err: error }, "Request failed");
    if (res.headersSent) return next(error);

    res.status(apiError.statusCode).json({
        code: apiError.code,
        message: apiError.message,
        details: apiError.details,
        requestId: getRequestContext()?.requestId,
    });
}
