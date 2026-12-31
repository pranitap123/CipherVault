import pino from "pino";
import { env } from "./env.js";
import { getRequestContext } from "../utils/requestContext.js";

export const logger = pino({
    level: env.LOG_LEVEL,
    // Attach the request id to every line logged while handling a request.
    mixin: () => {
        const requestId = getRequestContext()?.requestId;
        return requestId ? { requestId } : {};
    },
    redact: ["req.headers.authorization", "req.headers.cookie", 'res.headers["set-cookie"]'],
    transport: env.NODE_ENV === "development" ? { target: "pino-pretty" } : undefined,
});
