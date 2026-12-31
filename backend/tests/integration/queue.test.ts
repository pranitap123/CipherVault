import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
    process.env.REDIS_URL = process.env.TEST_REDIS_URL ?? "redis://localhost:6379/15";
});
const { api, captureMail, prisma, signUp, uniqueEmail, PASSWORD } = await import("../helpers/app.js");
const { queue, startWorker } = await import("../../src/queue/queue.js");
const { redis } = await import("../../src/config/redis.js");
const { mailer } = await import("../../src/mail/mailer.js");

let stop: () => Promise<void>;
beforeAll(async () => {
    await redis!.flushdb();
});
afterAll(async () => {
    await stop?.();
    await queue!.close();
    redis!.disconnect();
});

describe("queue on Redis", () => {
    it("queues the email job without putting a token in Redis, then a worker sends it", async () => {
        const mail = captureMail();
        const user = await signUp();
        const [job] = await queue!.getWaiting();
        expect(job.name).toBe("email.verify");
        expect(job.data.payload).toEqual({ userId: user.id });
        expect(mail.sent).toHaveLength(0);

        stop = await startWorker();
        await vi.waitFor(() => expect(mail.sent.map((m) => m.to)).toContain(user.email), { timeout: 5000 });
        const token = await mail.tokenFor(user.email, /verify/i);
        expect((await api().post("/auth/verify-email").send({ token })).status).toBe(200);
    });

    it("retries a failed job", async () => {
        const send = vi.spyOn(mailer, "send").mockRejectedValueOnce(new Error("SMTP down")).mockResolvedValue();
        await signUp();
        await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2), { timeout: 8000, interval: 100 });
    }, 10_000);

    it("schedules one cleanup however many workers start", async () => {
        const stopSecond = await startWorker();
        await stopSecond();
        expect(await queue!.getJobSchedulersCount()).toBe(1);
    });

    it("shares rate limits through Redis and reports it as ready", async () => {
        await api().get("/files");
        expect((await redis!.keys("rate-limit:global:*")).length).toBeGreaterThan(0);
        expect((await api().get("/health/ready")).body.checks.redis).toBe("ok");
    });

    it("keeps working when Redis goes away", async () => {
        const mail = captureMail();
        redis!.disconnect();
        const email = uniqueEmail();
        const res = await api().post("/auth/register").send({ email, password: PASSWORD });
        expect(res.status).toBe(201);
        expect(await mail.tokenFor(email, /verify/i)).toBeDefined();
        const ready = await api().get("/health/ready");
        expect([ready.status, ready.body.status]).toEqual([200, "degraded"]);
        expect(await prisma.user.count({ where: { email } })).toBe(1);
    });
});
