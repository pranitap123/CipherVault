import { describe, expect, it, vi } from "vitest";
import { FailoverMailer } from "../../src/mail/mailer.js";

const message = { to: "a@example.com", subject: "Hi", text: "Hello" };
const provider = (name: string, send: () => Promise<void>) => ({ name, send: vi.fn(send) });
const down = async () => {
    throw new Error("connection refused");
};

describe("FailoverMailer", () => {
    it("doesn't touch the fallback while the primary works", async () => {
        const primary = provider("primary", async () => {});
        const fallback = provider("fallback", async () => {});
        await new FailoverMailer([primary, fallback]).send(message);
        expect(primary.send).toHaveBeenCalledOnce();
        expect(fallback.send).not.toHaveBeenCalled();
    });

    it("falls back when the primary fails", async () => {
        const fallback = provider("fallback", async () => {});
        await new FailoverMailer([provider("primary", down), fallback]).send(message);
        expect(fallback.send).toHaveBeenCalledWith(message);
    });

    it("throws when every provider fails, so the job is retried", async () => {
        const mailer = new FailoverMailer([provider("primary", down), provider("fallback", down)]);
        await expect(mailer.send(message)).rejects.toThrow("All email providers failed");
    });
});
