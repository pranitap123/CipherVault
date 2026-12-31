import { Redis, type RedisOptions } from "ioredis";
import { env } from "./env.js";
import { logger } from "./logger.js";

function connect(url: string, options: RedisOptions) {
    const client = new Redis(url, options);
    client.on("error", (error: Error) => logger.warn({ err: error }, "Redis connection error"));
    return client;
}

/** Fails fast, so a Redis outage degrades requests instead of hanging them. */
export const redis = env.REDIS_URL
    ? connect(env.REDIS_URL, { maxRetriesPerRequest: 1, commandTimeout: 1000 })
    : null;

/** BullMQ workers block on Redis and need unlimited retries. */
export function createWorkerConnection() {
    if (!env.REDIS_URL) throw new Error("REDIS_URL is required to run a worker");
    return connect(env.REDIS_URL, { maxRetriesPerRequest: null });
}
