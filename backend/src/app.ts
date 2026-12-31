import type {} from "./types/express.js";
import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import accountRouter from "./account/accountRouter.js";
import adminRouter from "./admin/adminRouter.js";
import authRouter from "./auth/authRouter.js";
import { env } from "./config/env.js";
import { openApiDocument } from "./config/openapi.js";
import { ApiError } from "./errors/ApiError.js";
import filesRouter from "./files/filesRouter.js";
import foldersRouter from "./folders/foldersRouter.js";
import { errorHandler } from "./middlewares/errorHandler.js";
import { globalRateLimiter } from "./middlewares/rateLimiter.js";
import { requestContext, requestLogger, requestMetrics } from "./middlewares/requestLogging.js";
import healthRouter from "./routes/health.route.js";
import { metricsHandler } from "./routes/metrics.route.js";
import { publicSharesRouter, sharesRouter } from "./shares/sharesRouter.js";

const app = express();

app.set("trust proxy", env.TRUST_PROXY);
app.use(requestContext, requestLogger, requestMetrics);
app.use(helmet());
app.use(
    cors({
        origin: env.allowedOrigins,
        credentials: true,
        exposedHeaders: ["Content-Disposition", "X-Request-Id", "RateLimit", "Retry-After"],
        maxAge: 600,
    })
);
app.use(compression());
app.use(globalRateLimiter);
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

app.get("/openapi.json", (_req, res) => {
    res.json(openApiDocument);
});
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));
app.get("/metrics", metricsHandler);

app.use("/health", healthRouter);
app.use("/auth", authRouter);
app.use("/account", accountRouter);
app.use("/files", filesRouter);
app.use("/folders", foldersRouter);
app.use("/shares", sharesRouter);
app.use("/public/shares", publicSharesRouter);
app.use("/admin", adminRouter);

app.use(() => {
    throw ApiError.notFound("Route");
});
app.use(errorHandler);

export default app;
