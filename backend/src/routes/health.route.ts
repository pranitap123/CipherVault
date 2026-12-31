import { Router } from "express";
import prisma from "../config/prisma.js";
import { logger } from "../config/logger.js";
import { redis } from "../config/redis.js";
import { storage } from "../storage/storage.js";

const router = Router();

/** Liveness: the process is up. Checks nothing else, so a database outage doesn't cause restarts. */
router.get("/", (_req, res) => {
    res.json({ status: "ok" });
});

const probe = async (name: string, check: () => Promise<unknown>) => {
    try {
        await check();
        return [name, "ok"] as const;
    } catch (error) {
        logger.warn({ err: error, dependency: name }, "Readiness check failed");
        return [name, "unavailable"] as const;
    }
};

/** Readiness: can this instance serve traffic? Redis is optional, so its loss only degrades. */
router.get("/ready", async (_req, res) => {
    const checks = Object.fromEntries(
        await Promise.all([
            probe("database", () => prisma.$queryRaw`SELECT 1`),
            probe("storage", () => storage.check()),
            ...(redis ? [probe("redis", () => redis!.ping())] : []),
        ])
    );
    const ready = checks.database === "ok" && checks.storage === "ok";
    const status = !ready ? "unavailable" : checks.redis === "unavailable" ? "degraded" : "ok";
    res.status(ready ? 200 : 503).json({ status, checks });
});

export default router;
