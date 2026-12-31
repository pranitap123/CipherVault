// Must stay first: it patches libraries as they are loaded.
import "./instrumentation.js";
import http from "node:http";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { registry } from "./config/metrics.js";
import { queue, startWorker } from "./queue/queue.js";
import { onShutdown } from "./shutdown.js";

async function main() {
    if (!queue) throw new Error("The worker needs REDIS_URL");
    const stopWorker = await startWorker();

    // Internal port for probes and scrapes. Not meant to be published.
    const server = http.createServer(async (req, res) => {
        if (req.url === "/metrics") {
            res.setHeader("Content-Type", registry.contentType).end(await registry.metrics());
        } else {
            res.setHeader("Content-Type", "application/json").end('{"status":"ok"}');
        }
    });
    server.listen(env.WORKER_PORT);

    onShutdown(async () => {
        server.close();
        await stopWorker();
    });
}

main().catch((error) => {
    logger.fatal({ err: error }, "Worker failed to start");
    process.exit(1);
});
