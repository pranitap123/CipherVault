// Must stay first: it patches http, express and friends as they are loaded.
import "./instrumentation.js";
import type { Server } from "node:http";
import app from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { queue, startWorker } from "./queue/queue.js";
import { onShutdown } from "./shutdown.js";

async function main() {
    // With no Redis there is nothing for a separate worker to consume.
    const stopWorker = env.WORKER_INLINE || !queue ? await startWorker() : async () => {};

    const server: Server = app.listen(env.PORT, (error) => {
        if (error) throw error;
        logger.info({ port: env.PORT }, "API listening");
    });

    onShutdown(async () => {
        await new Promise<void>((resolve) => {
            server.close(() => resolve());
            server.closeIdleConnections();
        });
        await stopWorker();
    });
}

main().catch((error) => {
    logger.fatal({ err: error }, "Failed to start");
    process.exit(1);
});
