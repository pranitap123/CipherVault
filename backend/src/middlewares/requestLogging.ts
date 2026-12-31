import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { pinoHttp } from "pino-http";
import { httpDuration } from "../config/metrics.js";
import { logger } from "../config/logger.js";
import { runWithRequestContext } from "../utils/requestContext.js";

const VALID_REQUEST_ID = /^[\w-]{8,64}$/;

export function requestContext(req: Request, res: Response, next: NextFunction) {
    // Reuse a proxy's id so logs line up, but only if it's safe to log.
    const incoming = req.get("x-request-id");
    const requestId = incoming && VALID_REQUEST_ID.test(incoming) ? incoming : crypto.randomUUID();
    res.setHeader("X-Request-Id", requestId);
    runWithRequestContext({ requestId, ip: req.ip }, next);
}

export const requestLogger = pinoHttp({
    logger,
    quietReqLogger: true,
    customLogLevel: (_req, res, error) => (error || res.statusCode >= 500 ? "error" : "info"),
    // Probes and scrapes would otherwise dominate the logs.
    autoLogging: { ignore: (req) => /^\/(health|metrics)/.test(req.url ?? "") },
    serializers: {
        req: (req) => ({ method: req.method, url: req.url }),
        res: (res) => ({ statusCode: res.statusCode }),
    },
});

/**
 * The route pattern ("/files/:id"), never the raw URL: ids would create an
 * unbounded number of metric series. Express clears req.baseUrl by the time an
 * error response finishes, so the mount prefix is recovered from the URL.
 */
function routeLabel(req: Request): string {
    if (!req.route) return "unmatched";
    const segments = (path: string) => path.split("/").filter(Boolean);
    const pattern = segments(req.route.path);
    const url = segments(req.originalUrl.split("?")[0]);
    return `/${[...url.slice(0, url.length - pattern.length), ...pattern].join("/")}`;
}

export function requestMetrics(req: Request, res: Response, next: NextFunction) {
    const stop = httpDuration.startTimer({ method: req.method });
    res.on("finish", () => {
        stop({ route: routeLabel(req), status: String(res.statusCode) });
    });
    next();
}
