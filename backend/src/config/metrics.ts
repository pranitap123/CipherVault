import { Counter, Histogram, Registry, collectDefaultMetrics } from "prom-client";

export const registry = new Registry();
collectDefaultMetrics({ register: registry });

export const httpDuration = new Histogram({
    name: "http_request_duration_seconds",
    help: "HTTP request duration by route",
    labelNames: ["method", "route", "status"] as const,
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [registry],
});

export const jobDuration = new Histogram({
    name: "job_duration_seconds",
    help: "Background job duration by name and outcome",
    labelNames: ["name", "outcome"] as const,
    registers: [registry],
});

export const mailAttempts = new Counter({
    name: "mail_send_attempts_total",
    help: "Email send attempts by provider and outcome",
    labelNames: ["provider", "outcome"] as const,
    registers: [registry],
});

export const integrityFailures = new Counter({
    name: "file_integrity_failures_total",
    help: "Files that failed authenticated decryption",
    registers: [registry],
});
