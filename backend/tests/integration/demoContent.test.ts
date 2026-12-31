import { expect, it } from "vitest";
import { addDemoContent } from "../../src/scripts/demoContent.js";
import { api, signUp } from "../helpers/app.js";

it("fills empty demo accounts with documents that open, and only once", async () => {
    const [member, admin] = await Promise.all([signUp(), signUp({ role: "ADMIN" })]);
    expect(await addDemoContent(member.id, admin.id)).toBeGreaterThan(5);
    expect(await addDemoContent(member.id, admin.id)).toBe(0);

    const { body } = await api().get("/files").set("Authorization", member.bearer);
    for (const [name, signature] of [["CV.pdf", "%PDF"], ["Floor plan.png", "PNG"]]) {
        const file = body.files.find((f: { originalFilename: string; seal: string }) => f.originalFilename === name);
        const res = await api().get(`/files/${file.id}`).set("Authorization", member.bearer).buffer().parse((r, done) => {
            const chunks: Buffer[] = [];
            r.on("data", (chunk) => chunks.push(chunk));
            r.on("end", () => done(null, Buffer.concat(chunks)));
        });
        expect(res.status).toBe(200);
        expect((res.body as Buffer).toString("latin1")).toContain(signature);
    }
});
