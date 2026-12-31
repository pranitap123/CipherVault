import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it } from "vitest";
import { api, captureMail, cookieOf, PASSWORD, prisma, signUp, uniqueEmail } from "../helpers/app.js";

let mail: ReturnType<typeof captureMail>;
beforeEach(() => {
    mail = captureMail();
});

const login = (email: string, password = PASSWORD) => api().post("/auth/login").send({ email, password });
const refresh = (cookie: string) => api().post("/auth/refresh").set("Cookie", cookie);
const me = (bearer: string) => api().get("/auth/me").set("Authorization", bearer);
const expireGrace = () => prisma.refreshToken.updateMany({
    where: { rotatedAt: { not: null } },
    data: { rotatedAt: new Date(Date.now() - 60_000) },
});

describe("registration", () => {
    it("creates an unverified USER and never returns the password", async () => {
        const email = uniqueEmail();
        const res = await api().post("/auth/register").send({ email, password: PASSWORD, name: "Asha", role: "ADMIN" });
        expect(res.status).toBe(201);
        expect(res.body.user).toMatchObject({ email, name: "Asha", role: "USER", emailVerified: false });
        expect(JSON.stringify(res.body)).not.toContain("$2");
    });

    it("rejects a duplicate email, ignoring case, without leaking database details", async () => {
        const { email } = await signUp();
        const res = await api().post("/auth/register").send({ email: email.toUpperCase(), password: PASSWORD });
        expect(res.status).toBe(409);
        expect(res.body.code).toBe("email_taken");
        expect(res.text).not.toMatch(/prisma/i);
    });

    it.each(["short", "é".repeat(40)])("rejects the password %j", async (password) => {
        const res = await api().post("/auth/register").send({ email: uniqueEmail(), password });
        expect(res.status).toBe(400);
        expect(res.body.code).toBe("validation_failed");
    });
});

describe("login", () => {
    it("gives the same answer for a wrong password and an unknown email", async () => {
        const { email } = await signUp();
        const wrong = await login(email, "nope");
        const unknown = await login(uniqueEmail(), "nope");
        expect([wrong.status, unknown.status]).toEqual([401, 401]);
        expect(wrong.body.message).toBe(unknown.body.message);
    });

    it("sets the refresh token as an httpOnly cookie, not in the body", async () => {
        const { email } = await signUp();
        const res = await login(email);
        const [cookie] = res.headers["set-cookie"] as unknown as string[];
        expect(cookie).toMatch(/^cv_refresh=.+; Path=\/auth; .*HttpOnly; SameSite=Lax/);
        expect(Object.keys(res.body.tokens)).toEqual(["accessToken", "expiresIn"]);
    });

    it("upgrades password hashes from the old cost factor", async () => {
        const { id, email } = await signUp();
        await prisma.user.update({ where: { id }, data: { password: await bcrypt.hash(PASSWORD, 10) } });
        expect((await login(email)).status).toBe(200);
        const user = await prisma.user.findUniqueOrThrow({ where: { id } });
        expect(bcrypt.getRounds(user.password)).toBe(12);
        expect((await login(email)).status).toBe(200);
    });
});

describe("access tokens", () => {
    it("rejects forged, unsigned, expired and v1 tokens", async () => {
        const { id } = await signUp();
        const { id: sid } = await prisma.session.findFirstOrThrow({ where: { userId: id } });
        const claims = { sub: id, sid, typ: "access" };
        const secret = process.env.JWT_SECRET!;
        expect((await me(`Bearer ${jwt.sign(claims, secret)}`)).status).toBe(200);
        for (const token of [
            jwt.sign(claims, "another-secret-another-secret-another"),
            jwt.sign(claims, "", { algorithm: "none" }),
            jwt.sign(claims, secret, { expiresIn: -1 }),
            jwt.sign({ ...claims, typ: "mfa" }, secret),
            jwt.sign({ userId: id }, secret),
        ]) {
            expect((await me(`Bearer ${token}`)).status).toBe(401);
        }
    });
});

describe("refresh token rotation", () => {
    it("issues a working new pair each time", async () => {
        const { cookie } = await signUp();
        const first = await refresh(cookie);
        expect(first.status).toBe(200);
        expect(cookieOf(first)).not.toBe(cookie);
        const second = await refresh(cookieOf(first));
        expect((await me(`Bearer ${second.body.tokens.accessToken}`)).status).toBe(200);
    });

    it("revokes the whole session when a spent token is replayed", async () => {
        const { id, cookie } = await signUp();
        const rotated = await refresh(cookie);
        await expireGrace();

        expect((await refresh(cookie)).status).toBe(401);
        // The legitimate holder's newer credentials die too.
        expect((await refresh(cookieOf(rotated))).status).toBe(401);
        expect((await me(`Bearer ${rotated.body.tokens.accessToken}`)).status).toBe(401);
        expect(await prisma.auditLog.count({ where: { userId: id, action: "REFRESH_TOKEN_REUSE" } })).toBe(1);
    });

    it("tolerates an immediate retry, as after a lost response", async () => {
        const { cookie } = await signUp();
        const results = await Promise.all([refresh(cookie), refresh(cookie)]);
        expect(results.map((res) => res.status)).toEqual([200, 200]);
    });

    it("refuses a request from an untrusted origin", async () => {
        const { cookie } = await signUp();
        const res = await refresh(cookie).set("Origin", "https://evil.example");
        expect(res.status).toBe(403);
        expect(res.headers["access-control-allow-origin"]).toBeUndefined();
        expect((await refresh(cookie).set("Origin", "http://localhost:5173")).status).toBe(200);
    });

    it("stores only hashes", async () => {
        const { cookie } = await signUp();
        const raw = cookie.split("=")[1];
        expect(await prisma.refreshToken.count({ where: { tokenHash: raw } })).toBe(0);
    });
});

describe("logout", () => {
    it("ends the session at once, including its access token", async () => {
        const { cookie, bearer } = await signUp();
        expect((await api().post("/auth/logout").set("Cookie", cookie)).status).toBe(204);
        expect((await me(bearer)).status).toBe(401);
        expect((await refresh(cookie)).status).toBe(401);
    });
});

describe("email verification", () => {
    it("verifies with the emailed token, once", async () => {
        const user = await signUp();
        const token = await mail.tokenFor(user.email, /verify/i);
        expect((await api().post("/auth/verify-email").send({ token })).status).toBe(200);
        expect((await me(user.bearer)).body.user.emailVerified).toBe(true);
        expect((await api().post("/auth/verify-email").send({ token })).status).toBe(400);
    });

    it("resending voids the earlier link", async () => {
        const user = await signUp();
        const first = await mail.tokenFor(user.email, /verify/i);
        await api().post("/auth/verify-email/resend").set("Authorization", user.bearer);
        const second = await mail.tokenFor(user.email, /verify/i);
        expect(second).not.toBe(first);
        expect((await api().post("/auth/verify-email").send({ token: first })).status).toBe(400);
        expect((await api().post("/auth/verify-email").send({ token: second })).status).toBe(200);
    });
});

describe("password reset", () => {
    it("changes the password and revokes every session and access token", async () => {
        const user = await signUp();
        await api().post("/account/tokens").set("Authorization", user.bearer).send({ name: "ci", scopes: ["files:read"] });
        await api().post("/auth/forgot-password").send({ email: user.email });
        const token = await mail.tokenFor(user.email, /reset/i);

        const reset = await api().post("/auth/reset-password").send({ token, password: "Brand-New-Pass-2" });
        expect(reset.status).toBe(200);
        expect((await me(user.bearer)).status).toBe(401);
        expect((await login(user.email)).status).toBe(401);
        expect((await login(user.email, "Brand-New-Pass-2")).status).toBe(200);
        expect(await prisma.personalAccessToken.count({ where: { userId: user.id } })).toBe(0);
        expect((await api().post("/auth/reset-password").send({ token, password: PASSWORD })).status).toBe(400);
    });

    it("doesn't reveal whether an account exists", async () => {
        const user = await signUp();
        const known = await api().post("/auth/forgot-password").send({ email: user.email });
        const unknown = await api().post("/auth/forgot-password").send({ email: uniqueEmail() });
        expect(known.status).toBe(unknown.status);
        expect(known.body).toEqual(unknown.body);
    });

    it("rejects expired tokens and tokens issued for another purpose", async () => {
        const user = await signUp();
        const verifyToken = await mail.tokenFor(user.email, /verify/i);
        const wrong = await api().post("/auth/reset-password").send({ token: verifyToken, password: PASSWORD });
        expect(wrong.status).toBe(400);

        await api().post("/auth/forgot-password").send({ email: user.email });
        const token = await mail.tokenFor(user.email, /reset/i);
        await prisma.oneTimeToken.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(0) } });
        expect((await api().post("/auth/reset-password").send({ token, password: PASSWORD })).status).toBe(400);
    });
});
