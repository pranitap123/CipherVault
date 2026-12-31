import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        include: ["tests/**/*.test.ts"],
        globalSetup: "tests/helpers/globalSetup.ts",
        env: {
            NODE_ENV: "test",
            LOG_LEVEL: "silent",
            DATABASE_URL:
                process.env.TEST_DATABASE_URL ??
                "postgresql://ciphervault:ciphervault@localhost:5432/ciphervault_test",
            // Blank, so a developer's .env can't leak in. queue.test.ts opts in to Redis.
            REDIS_URL: "",
            SMTP_URL: "",
            STORAGE_DRIVER: "local",
            UPLOAD_DIR: "/tmp/ciphervault-test-uploads",
            JWT_SECRET: "test-secret-that-is-at-least-32-characters",
            MASTER_KEY: "a".repeat(64),
            MASTER_KEY_PREVIOUS: "",
            FRONTEND_URL: "http://localhost:5173",
            RATE_LIMIT_GLOBAL_MAX: "100000",
            RATE_LIMIT_AUTH_MAX: "100000",
        },
        coverage: {
            include: ["src/**/*.ts"],
            exclude: ["src/server.ts", "src/worker.ts", "src/shutdown.ts", "src/instrumentation.ts", "src/scripts/**"],
            thresholds: { lines: 85, functions: 85, statements: 85, branches: 75 },
        },
    },
});
