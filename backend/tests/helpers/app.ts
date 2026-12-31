import crypto from "node:crypto";
import request from "supertest";
import { vi } from "vitest";
import app from "../../src/app.js";
import prisma from "../../src/config/prisma.js";
import { mailer, type MailMessage } from "../../src/mail/mailer.js";
import { drainInProcessJobs } from "../../src/queue/queue.js";

export { app, prisma };
export const api = () => request(app);
export const PASSWORD = "Correct-Horse-1";
export const PDF = Buffer.from("%PDF-1.7\nhello world");

export const uniqueEmail = () => `user-${crypto.randomUUID()}@example.com`;

export const cookieOf = (res: request.Response) =>
    ((res.headers["set-cookie"] as unknown as string[]) ?? []).map((cookie) => cookie.split(";")[0]).join("; ");

export async function signUp(data: { role?: "USER" | "ADMIN"; isDemo?: boolean } = {}) {
    const email = uniqueEmail();
    const res = await api().post("/auth/register").send({ email, password: PASSWORD, name: "Test User" });
    if (res.status !== 201) throw new Error(`Sign-up failed: ${res.text}`);
    const id = res.body.user.id as string;
    if (Object.keys(data).length) await prisma.user.update({ where: { id }, data });
    return { id, email, bearer: `Bearer ${res.body.tokens.accessToken}`, cookie: cookieOf(res) };
}

export type TestUser = Awaited<ReturnType<typeof signUp>>;

export async function upload(user: { bearer: string }, name = "report.pdf", data = PDF, folderId?: string) {
    const req = api().post("/files").set("Authorization", user.bearer).attach("file", data, name);
    if (folderId) req.field("folderId", folderId);
    return req;
}

/** Collects email instead of sending it. */
export function captureMail() {
    const sent: MailMessage[] = [];
    vi.spyOn(mailer, "send").mockImplementation(async (message) => {
        sent.push(message);
    });
    return {
        sent,
        async tokenFor(email: string, subject: RegExp) {
            await drainInProcessJobs();
            const message = sent.findLast((mail) => mail.to === email && subject.test(mail.subject));
            return message?.text.match(/#token=([\w-]+)/)?.[1];
        },
    };
}
