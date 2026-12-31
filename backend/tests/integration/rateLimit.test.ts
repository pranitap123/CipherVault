import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
    process.env.RATE_LIMIT_AUTH_MAX = "3";
    process.env.TRUST_PROXY = "1";
});
const { api, captureMail, PASSWORD, uniqueEmail } = await import("../helpers/app.js");

const login = (email: string, password: string, ip: string) =>
    api().post("/auth/login").set("X-Forwarded-For", ip).send({ email, password });

describe("sign-in throttling", () => {
    it("limits failures per IP without counting successes", async () => {
        captureMail();
        const email = uniqueEmail();
        await api().post("/auth/register").send({ email, password: PASSWORD });
        for (let i = 0; i < 5; i++) expect((await login(email, PASSWORD, "10.0.0.1")).status).toBe(200);
        for (let i = 0; i < 3; i++) expect((await login(email, "wrong", "10.0.0.1")).status).toBe(401);

        const blocked = await login(email, PASSWORD, "10.0.0.1");
        expect(blocked.status).toBe(429);
        expect(blocked.body.code).toBe("rate_limited");
        expect(blocked.headers["retry-after"]).toBeDefined();
        expect((await login(email, PASSWORD, "10.0.0.2")).status).toBe(200);
    });

    it("limits guesses against one account spread over many IPs", async () => {
        const email = uniqueEmail();
        for (let i = 0; i < 6; i++) expect((await login(email, "wrong", `10.1.0.${i}`)).status).toBe(401);
        expect((await login(email, "wrong", "10.1.0.99")).status).toBe(429);
    });
});
