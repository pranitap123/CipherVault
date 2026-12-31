import type { Router } from "express";
import { describe, expect, it } from "vitest";
import accountRouter from "../../src/account/accountRouter.js";
import adminRouter from "../../src/admin/adminRouter.js";
import authRouter from "../../src/auth/authRouter.js";
import { openApiDocument } from "../../src/config/openapi.js";
import filesRouter from "../../src/files/filesRouter.js";
import foldersRouter from "../../src/folders/foldersRouter.js";
import healthRouter from "../../src/routes/health.route.js";
import { publicSharesRouter, sharesRouter } from "../../src/shares/sharesRouter.js";
import { api } from "../helpers/app.js";

describe("operations", () => {
    it("reports liveness and readiness", async () => {
        expect((await api().get("/health")).body).toEqual({ status: "ok" });
        expect((await api().get("/health/ready")).body).toEqual({
            status: "ok",
            checks: { database: "ok", storage: "ok" },
        });
    });

    it("exposes metrics labelled by route pattern, not URL", async () => {
        await api().get("/files/123e4567-e89b-42d3-a456-426614174000");
        const { text } = await api().get("/metrics");
        expect(text).toContain('http_request_duration_seconds_count{method="GET",route="/files/:id",status="401"}');
        expect(text).not.toContain("123e4567");
    });

    it("returns consistent errors with a traceable request id", async () => {
        const missing = await api().get("/nope").set("X-Request-Id", "client-id-123");
        expect(missing.status).toBe(404);
        expect(missing.body).toEqual({ code: "not_found", message: "Route not found", requestId: "client-id-123" });
        expect(missing.headers["x-request-id"]).toBe("client-id-123");

        const unsafe = await api().get("/nope").set("X-Request-Id", "bad id {}");
        expect(unsafe.body.requestId).toMatch(/^[0-9a-f-]{36}$/);

        const malformed = await api().post("/auth/login").type("json").send("{oops");
        expect(malformed.status).toBe(400);
        expect(malformed.text).not.toContain("SyntaxError");
    });

    it("allows the web app's origin and no other", async () => {
        const origin = async (value: string) =>
            (await api().get("/health").set("Origin", value)).headers["access-control-allow-origin"];
        expect(await origin("http://localhost:5173")).toBe("http://localhost:5173");
        expect(await origin("https://evil.example")).toBeUndefined();
    });
});

describe("API documentation", () => {
    it("covers exactly the routes that exist", () => {
        const routesOf = (prefix: string, router: Router) =>
            router.stack.flatMap(({ route }) =>
                route
                    ? route.stack
                          .map(({ method }) => method)
                          .filter((method, i, all) => all.indexOf(method) === i)
                          .map((method) => {
                              const path = `${prefix}${route.path === "/" ? "" : route.path}`;
                              return `${method} ${path.replace(/:(\w+)/g, "{$1}")}`;
                          })
                    : []
            );
        const actual = [
            ...routesOf("/auth", authRouter),
            ...routesOf("/account", accountRouter),
            ...routesOf("/files", filesRouter),
            ...routesOf("/folders", foldersRouter),
            ...routesOf("/shares", sharesRouter),
            ...routesOf("/public/shares", publicSharesRouter),
            ...routesOf("/admin", adminRouter),
            ...routesOf("/health", healthRouter),
        ];
        const documented = Object.entries(openApiDocument.paths).flatMap(([path, methods]) =>
            Object.keys(methods).map((method) => `${method} ${path}`)
        );
        expect(documented.sort()).toEqual(actual.sort());
    });
});
