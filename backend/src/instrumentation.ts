import dotenv from "dotenv";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { ExpressInstrumentation } from "@opentelemetry/instrumentation-express";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { IORedisInstrumentation } from "@opentelemetry/instrumentation-ioredis";
import { PinoInstrumentation } from "@opentelemetry/instrumentation-pino";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { PrismaInstrumentation } from "@prisma/instrumentation";

dotenv.config({ quiet: true });

// Runs before config/env.ts, so it reads the standard OTEL_* variables itself.
// Without an endpoint nothing is patched and tracing costs nothing.
const sdk = process.env.OTEL_EXPORTER_OTLP_ENDPOINT
    ? new NodeSDK({
          serviceName: process.env.OTEL_SERVICE_NAME ?? "ciphervault",
          traceExporter: new OTLPTraceExporter(),
          instrumentations: [
              new HttpInstrumentation({
                  ignoreIncomingRequestHook: (req) => /^\/(health|metrics)/.test(req.url ?? ""),
              }),
              new ExpressInstrumentation(),
              new IORedisInstrumentation({ requireParentSpan: true }),
              // Adds trace_id to every log line, linking logs to traces.
              new PinoInstrumentation({ disableLogSending: true }),
              new PrismaInstrumentation(),
          ],
      })
    : null;

sdk?.start();

export const stopTelemetry = async () => {
    await sdk?.shutdown();
};
