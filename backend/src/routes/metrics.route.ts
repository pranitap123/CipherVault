import crypto from "node:crypto";
import type { Request, Response } from "express";
import { env } from "../config/env.js";
import { registry } from "../config/metrics.js";
import { ApiError } from "../errors/ApiError.js";

const digest = (value: string) => crypto.createHash("sha256").update(value).digest();

/** Prometheus scrape endpoint. In production it doesn't exist unless METRICS_TOKEN is set. */
export async function metricsHandler(req: Request, res: Response) {
    if (env.METRICS_TOKEN) {
        const presented = (req.headers.authorization ?? "").replace(/^Bearer /, "");
        if (!crypto.timingSafeEqual(digest(presented), digest(env.METRICS_TOKEN))) throw ApiError.unauthorized();
    } else if (env.isProduction) {
        throw ApiError.notFound("Route");
    }
    res.type(registry.contentType).send(await registry.metrics());
}
