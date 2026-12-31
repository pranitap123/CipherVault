import { logger } from "./config/logger.js";
import prisma from "./config/prisma.js";
import { redis } from "./config/redis.js";
import { drainInProcessJobs, queue } from "./queue/queue.js";
import { stopTelemetry } from "./instrumentation.js";

const TIMEOUT_MS = 25_000;

/** On SIGTERM: stop taking work, finish what's in progress, then close connections. */
export function onShutdown(stopAccepting: () => Promise<void>) {
    let stopping = false;
    const shutdown = async (signal: string) => {
        if (stopping) return;
        stopping = true;
        logger.info({ signal }, "Shutting down");
        setTimeout(() => {
            logger.error("Shutdown timed out");
            process.exit(1);
        }, TIMEOUT_MS).unref();
        try {
            await stopAccepting();
            await drainInProcessJobs();
            await queue?.close();
            await redis?.quit().catch(() => redis?.disconnect());
            await prisma.$disconnect();
            await stopTelemetry();
            process.exit(0);
        } catch (error) {
            logger.error({ err: error }, "Shutdown failed");
            process.exit(1);
        }
    };
    process.on("SIGTERM", () => void shutdown("SIGTERM"));
    process.on("SIGINT", () => void shutdown("SIGINT"));
}
