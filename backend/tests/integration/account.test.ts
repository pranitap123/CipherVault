import { beforeEach, describe, expect, it } from "vitest";
import { currentStep, totpCode } from "../../src/utils/totp.js";
import { openSecret } from "../../src/services/encryption.service.js";
import { api, captureMail, PASSWORD, prisma, signUp, upload, type TestUser } from "../helpers/app.js";

beforeEach(() => void captureMail());

const as = (user: { bearer: string }, method: "get" | "post" | "patch" | "delete", path: string) =>
    api()[method](path).set("Authorization", user.bearer);
const login = (email: string, password = PASSWORD) => api().post("/auth/login").send({ email, password });

describe("profile and password", () => {
    it("updates the name", async () => {
        const user = await signUp();
        const res = await as(user, "patch", "/account").send({ name: "New Name" });
        expect(res.body.user.name).toBe("New Name");
    });

    it("changing the password signs out other devices but not this one", async () => {
        const user = await signUp();
        const other = await login(user.email);
        const change = (currentPassword: string) =>
            as(user, "post", "/account/password").send({ currentPassword, newPassword: "Another-Pass-3" });

        expect((await change("wrong")).status).toBe(400);
        expect((await change(PASSWORD)).status).toBe(200);
        expect((await as(user, "get", "/auth/me")).status).toBe(200);
        expect((await as({ bearer: `Bearer ${other.body.tokens.accessToken}` }, "get", "/auth/me")).status).toBe(401);
    });
});

describe("sessions", () => {
    it("lists devices and revokes one immediately", async () => {
        const user = await signUp();
        const other = { bearer: `Bearer ${(await login(user.email)).body.tokens.accessToken}` };
        const { sessions } = (await as(user, "get", "/account/sessions")).body;
        expect(sessions).toHaveLength(2);
        const target = sessions.find((s: { current: boolean }) => !s.current);
        expect((await as(user, "delete", `/account/sessions/${target.id}`)).status).toBe(204);
        expect((await as(other, "get", "/auth/me")).status).toBe(401);
    });

    it("can't revoke someone else's session", async () => {
        const [user, victim] = [await signUp(), await signUp()];
        const session = await prisma.session.findFirstOrThrow({ where: { userId: victim.id } });
        expect((await as(user, "delete", `/account/sessions/${session.id}`)).status).toBe(404);
        expect((await as(victim, "get", "/auth/me")).status).toBe(200);
    });
});

describe("two-factor authentication", () => {
    async function codeFor(user: TestUser, offset = 0) {
        const { mfaSecret } = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
        return totpCode(openSecret(Buffer.from(mfaSecret!)), currentStep() + offset);
    }
    async function withMfa() {
        const user = await signUp();
        const setup = await as(user, "post", "/account/mfa/setup");
        expect(setup.body.otpauthUri).toContain("otpauth://totp/");
        // Uses the previous step, so the current code stays free for the test.
        const enabled = await as(user, "post", "/account/mfa/enable").send({ code: await codeFor(user, -1) });
        expect(enabled.status).toBe(200);
        return { user, recoveryCodes: enabled.body.recoveryCodes as string[] };
    }
    const finish = (mfaToken: string, code: string) => api().post("/auth/login/mfa").send({ mfaToken, code });

    it("stays off until a code proves the app is set up", async () => {
        const user = await signUp();
        await as(user, "post", "/account/mfa/setup");
        expect((await as(user, "post", "/account/mfa/enable").send({ code: "000000" })).status).toBe(400);
        expect((await login(user.email)).body.tokens).toBeDefined();
    });

    it("withholds the session until the second factor, and refuses a replayed code", async () => {
        const { user } = await withMfa();
        const { body } = await login(user.email);
        expect(body.tokens).toBeUndefined();
        expect((await as({ bearer: `Bearer ${body.mfaToken}` }, "get", "/auth/me")).status).toBe(401);

        const code = await codeFor(user);
        const results = await Promise.all([finish(body.mfaToken, code), finish(body.mfaToken, code)]);
        expect(results.map((res) => res.status).sort()).toEqual([200, 400]);
    });

    it("accepts each recovery code once", async () => {
        const { user, recoveryCodes } = await withMfa();
        expect(new Set(recoveryCodes).size).toBe(10);
        const { mfaToken } = (await login(user.email)).body;
        expect((await finish(mfaToken, recoveryCodes[0])).status).toBe(200);
        expect((await finish(mfaToken, recoveryCodes[0])).status).toBe(400);
    });

    it("needs both the password and a code to turn off", async () => {
        const { user, recoveryCodes } = await withMfa();
        const disable = (password: string, code: string) =>
            as(user, "post", "/account/mfa/disable").send({ password, code });
        expect((await disable("wrong", recoveryCodes[0])).status).toBe(400);
        expect((await disable(PASSWORD, "000000")).status).toBe(400);
        expect((await disable(PASSWORD, recoveryCodes[0])).status).toBe(204);
        expect((await login(user.email)).body.tokens).toBeDefined();
    });

    it("stores the secret encrypted", async () => {
        const { user } = await withMfa();
        const { mfaSecret } = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
        expect(mfaSecret!.length).toBe(12 + 16 + 20);
    });
});

describe("personal access tokens", () => {
    async function withToken(scopes: string[]) {
        const user = await signUp();
        const res = await as(user, "post", "/account/tokens").send({ name: "ci", scopes });
        expect(res.status).toBe(201);
        return { user, id: res.body.token.id, pat: { bearer: `Bearer ${res.body.value}` } };
    }

    it("works within its scopes and nowhere else", async () => {
        const { user, pat } = await withToken(["files:read"]);
        const { id } = (await upload(user)).body.file;
        expect((await as(pat, "get", "/files")).body.files).toHaveLength(1);
        expect((await upload(pat)).body.code).toBe("insufficient_scope");
        expect((await as(pat, "delete", `/files/${id}`)).status).toBe(403);
        for (const path of ["/account/tokens", "/auth/me", "/admin/users", "/shares"]) {
            expect((await as(pat, "get", path)).body.code).toBe("session_required");
        }
        expect((await as(pat, "post", `/files/${id}/shares`).send({})).body.code).toBe("session_required");
    });

    it("stops working when revoked or expired", async () => {
        const revoked = await withToken(["files:read"]);
        await as(revoked.user, "delete", `/account/tokens/${revoked.id}`);
        expect((await as(revoked.pat, "get", "/files")).status).toBe(401);

        const expired = await withToken(["files:read"]);
        await prisma.personalAccessToken.update({ where: { id: expired.id }, data: { expiresAt: new Date(0) } });
        expect((await as(expired.pat, "get", "/files")).status).toBe(401);
    });

    it("is shown once and never listed again", async () => {
        const { user, pat } = await withToken(["files:read"]);
        const list = await as(user, "get", "/account/tokens");
        expect(list.body.tokens).toHaveLength(1);
        expect(list.text).not.toContain(pat.bearer.replace("Bearer ", ""));
        expect(list.text).not.toContain("tokenHash");
    });
});

describe("demo accounts", () => {
    it("can't change their shared credentials", async () => {
        const demo = await signUp({ isDemo: true });
        const change = { currentPassword: PASSWORD, newPassword: "Another-Pass-3" };
        for (const res of [
            await as(demo, "post", "/account/password").send(change),
            await as(demo, "post", "/account/mfa/setup"),
            await as(demo, "delete", "/account/sessions"),
            await as(demo, "post", "/account/tokens").send({ name: "x", scopes: ["files:read"] }),
        ]) {
            expect(res.body.code).toBe("demo_account");
        }
        const mail = captureMail();
        await api().post("/auth/forgot-password").send({ email: demo.email });
        expect(await mail.tokenFor(demo.email, /reset/i)).toBeUndefined();
    });
});
