import { context, propagation, SpanStatusCode, trace } from "@opentelemetry/api";
import { Queue, Worker } from "bullmq";
import { logger } from "../config/logger.js";
import { jobDuration } from "../config/metrics.js";
import { createWorkerConnection, redis } from "../config/redis.js";
import type { JobName, JobPayloads } from "./handlers.js";

const QUEUE_NAME = "ciphervault";
const tracer = trace.getTracer("queue");

interface JobEnvelope {
    payload: unknown;
    /** W3C trace context, so the job joins the trace of the request that queued it. */
    trace: Record<string, string>;
}

export const queue = redis
    ? new Queue<JobEnvelope>(QUEUE_NAME, {
          connection: redis,
          defaultJobOptions: {
              attempts: 5,
              backoff: { type: "exponential", delay: 2000 },
              removeOnComplete: { age: 24 * 3600, count: 1000 },
              // Failed jobs stay for inspection.
              removeOnFail: { age: 14 * 24 * 3600 },
          },
      })
    : null;
queue?.on("error", (error) => logger.warn({ err: error }, "Queue error"));

const inFlight = new Set<Promise<void>>();

async function run(name: JobName, { payload, trace: carrier }: JobEnvelope) {
    const parent = propagation.extract(context.active(), carrier);
    await tracer.startActiveSpan(`job ${name}`, {}, parent, async (span) => {
        const stop = jobDuration.startTimer({ name });
        try {
            // Loaded lazily: handlers enqueue follow-up jobs through this module.
            const { handlers } = await import("./handlers.js");
            await (handlers[name] as (payload: unknown) => Promise<void>)(payload);
            stop({ outcome: "ok" });
        } catch (error) {
            stop({ outcome: "error" });
            span.recordException(error as Error);
            span.setStatus({ code: SpanStatusCode.ERROR });
            throw error;
        } finally {
            span.end();
        }
    });
}

/**
 * Never throws: by the time a job is queued, the work the user asked for is
 * already committed. If Redis is missing or down, the job runs in-process once.
 */
export async function enqueue<K extends JobName>(name: K, payload: JobPayloads[K]): Promise<void> {
    const envelope: JobEnvelope = { payload, trace: {} };
    propagation.inject(context.active(), envelope.trace);
    if (queue) {
        try {
            await queue.add(name, envelope);
            return;
        } catch (error) {
            logger.error({ err: error, job: name }, "Could not queue job; running it in-process");
        }
    }
    const task = run(name, envelope)
        .catch((error) => logger.error({ err: error, job: name }, "In-process job failed"))
        .finally(() => inFlight.delete(task));
    inFlight.add(task);
}

/** Waits for in-process jobs. Used by graceful shutdown and tests. */
export const drainInProcessJobs = async () => {
    while (inFlight.size) await Promise.all(inFlight);
};

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

/** Starts consuming jobs and returns a function that stops cleanly. */
export async function startWorker(): Promise<() => Promise<void>> {
    if (!queue) {
        // No Redis: this process does its own hourly cleanup.
        const timer = setInterval(() => void enqueue("maintenance.cleanup", {}), CLEANUP_INTERVAL_MS);
        timer.unref();
        return async () => clearInterval(timer);
    }
    const connection = createWorkerConnection();
    const worker = new Worker<JobEnvelope>(QUEUE_NAME, (job) => run(job.name as JobName, job.data), {
        connection,
        concurrency: 5,
    });
    worker.on("error", (error) => logger.warn({ err: error }, "Worker error"));
    worker.on("failed", (job, error) =>
        logger.error({ err: error, job: job?.name, jobId: job?.id, attempt: job?.attemptsMade }, "Job failed")
    );
    // Keyed by scheduler id, so many workers still produce one job per hour.
    await queue.upsertJobScheduler(
        "hourly-cleanup",
        { every: CLEANUP_INTERVAL_MS },
        { name: "maintenance.cleanup", data: { payload: {}, trace: {} } }
    );
    logger.info("Worker started");
    return async () => {
        await worker.close();
        await connection.quit();
    };
}
