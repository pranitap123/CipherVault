import { beforeEach, describe, expect, it } from "vitest";
import { api, captureMail, prisma, signUp, upload } from "../helpers/app.js";

beforeEach(() => void captureMail());

const as = (user: { bearer: string }, method: "get" | "patch" | "delete", url: string) =>
    api()[method](url).set("Authorization", user.bearer);
const setRole = (actor: { bearer: string }, id: string, role: string) =>
    as(actor, "patch", `/admin/users/${id}/role`).send({ role });

describe("RBAC", () => {
    it("rejects members from every admin route", async () => {
        const member = await signUp();
        for (const res of [
            await as(member, "get", "/admin/files"),
            await as(member, "get", "/admin/users"),
            await as(member, "get", "/admin/audit-logs"),
            await as(member, "delete", `/admin/files/${member.id}`),
            await setRole(member, member.id, "ADMIN"),
        ]) {
            expect(res.status).toBe(403);
        }
    });

    it("applies role changes to tokens already issued", async () => {
        const [admin, member] = [await signUp({ role: "ADMIN" }), await signUp()];
        expect((await setRole(admin, member.id, "ADMIN")).status).toBe(200);
        expect((await as(member, "get", "/admin/users")).status).toBe(200);
        await setRole(admin, member.id, "USER");
        expect((await as(member, "get", "/admin/users")).status).toBe(403);
    });

    it("stops admins demoting themselves", async () => {
        const admin = await signUp({ role: "ADMIN" });
        expect((await setRole(admin, admin.id, "USER")).body.code).toBe("self_demotion");
    });

    it("lets an admin delete any file but not read it", async () => {
        const [admin, member] = [await signUp({ role: "ADMIN" }), await signUp()];
        const { id } = (await upload(member)).body.file;
        expect((await as(admin, "get", `/files/${id}`)).status).toBe(404);
        expect((await as(admin, "delete", `/admin/files/${id}`)).status).toBe(200);
        expect(await prisma.file.count({ where: { id } })).toBe(0);
    });

    it("never exposes password hashes or key material", async () => {
        const admin = await signUp({ role: "ADMIN" });
        await upload(admin);
        for (const path of ["/admin/users", "/admin/files"]) {
            expect((await as(admin, "get", path)).text).not.toMatch(/password|wrappedKey|storagePath|mfaSecret/);
        }
    });
});

describe("demo admin", () => {
    it("sees and changes demo data only", async () => {
        const demoAdmin = await signUp({ role: "ADMIN", isDemo: true });
        const demoMember = await signUp({ isDemo: true });
        const real = await signUp();
        const realFile = (await upload(real)).body.file;
        const demoFile = (await upload(demoMember)).body.file;

        const search = async (email: string) =>
            (await as(demoAdmin, "get", `/admin/users?search=${email}`)).body.users.length;
        expect([await search(real.email), await search(demoMember.email)]).toEqual([0, 1]);
        expect((await setRole(demoAdmin, real.id, "ADMIN")).status).toBe(404);
        expect((await as(demoAdmin, "delete", `/admin/files/${realFile.id}`)).status).toBe(404);
        expect((await as(demoAdmin, "delete", `/admin/files/${demoFile.id}`)).status).toBe(200);

        const logs = (await as(demoAdmin, "get", `/admin/audit-logs?userId=${real.id}`)).body.logs;
        expect(logs).toEqual([]);
        const files = (await as(demoAdmin, "get", "/admin/files?limit=100")).body.files;
        expect(files.some((file: { id: string }) => file.id === realFile.id)).toBe(false);
    });
});

describe("audit log search", () => {
    it("filters by user, action and date, with request details", async () => {
        const [admin, member] = [await signUp({ role: "ADMIN" }), await signUp()];
        await upload(member);
        await as(member, "get", "/files");
        const query = async (params: string) =>
            (await as(admin, "get", `/admin/audit-logs?userId=${member.id}&${params}`)).body.logs;

        const all = await query("");
        expect(all.map((log: { action: string }) => log.action)).toEqual(["FILE_UPLOAD", "USER_REGISTER"]);
        expect(all[0]).toMatchObject({ userEmail: member.email, resource: "report.pdf" });
        expect(all[0].ip).toBeTruthy();
        expect(all[0].requestId).toMatch(/^[\w-]{36}$/);
        expect(await query("action=FILE_UPLOAD")).toHaveLength(1);
        expect(await query("from=2999-01-01T00:00:00Z")).toEqual([]);
        expect(await query("to=2000-01-01T00:00:00Z")).toEqual([]);
        expect(await query(`from=2000-01-01T00:00:00Z&to=2999-01-01T00:00:00Z`)).toHaveLength(2);
    });

    it("rejects invalid filters", async () => {
        const admin = await signUp({ role: "ADMIN" });
        for (const query of ["action=NOPE", "from=yesterday", "from=2025-01-02T00:00:00Z&to=2025-01-01T00:00:00Z"]) {
            expect((await as(admin, "get", `/admin/audit-logs?${query}`)).status).toBe(400);
        }
    });

    it("shows members their own activity and nobody else's", async () => {
        const [member, other] = [await signUp(), await signUp()];
        const { logs } = (await as(member, "get", `/account/activity?userId=${other.id}`)).body;
        expect(logs).toEqual([]);
        expect((await as(member, "get", "/account/activity")).body.logs).toHaveLength(1);
    });

    it("outlives the account it describes", async () => {
        const member = await signUp();
        const log = await prisma.auditLog.findFirstOrThrow({ where: { userId: member.id } });
        await prisma.user.delete({ where: { id: member.id } });
        expect(await prisma.auditLog.findUnique({ where: { id: log.id } })).toMatchObject({ userId: null });
    });
});
