// Creates the accounts behind the landing page's one-click demo. Their
// passwords are public, so both are marked isDemo, which confines them to demo
// data and stops visitors changing their credentials. Also gives them sample
// documents, so run it with the same storage settings and MASTER_KEY as the API.
//
// Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD to create a real admin as well.
import prisma from "../config/prisma.js";
import { hashPassword } from "../auth/password.js";
import { queue } from "../queue/queue.js";
import { redis } from "../config/redis.js";
import { addDemoContent } from "./demoContent.js";

const DEMO_ACCOUNTS = [
    { email: "admin@ciphervault.dev", password: "ChangeMe123!", role: "ADMIN", name: "Sam Okafor" },
    { email: "demo@ciphervault.dev", password: "DemoPass123!", role: "USER", name: "Riley Marsh" },
] as const;

async function main() {
    const adminEmail = process.env.SEED_ADMIN_EMAIL?.toLowerCase();
    const adminPassword = process.env.SEED_ADMIN_PASSWORD;
    if (Boolean(adminEmail) !== Boolean(adminPassword)) {
        throw new Error("Set both SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD, or neither.");
    }

    const now = new Date();
    const demoIds: string[] = [];
    for (const { email, password, role, name } of DEMO_ACCOUNTS) {
        const account = { role, name, isDemo: true, password: await hashPassword(password), emailVerifiedAt: now };
        const { id } = await prisma.user.upsert({ where: { email }, update: account, create: { email, ...account } });
        demoIds.push(id);
        console.log(`Demo account ready: ${email} (${role})`);
    }

    const [adminId, memberId] = demoIds;
    console.log(`Sample documents added: ${await addDemoContent(memberId, adminId)}`);

    if (adminEmail && adminPassword) {
        if (DEMO_ACCOUNTS.some(({ email }) => email === adminEmail)) {
            throw new Error("SEED_ADMIN_EMAIL must not be one of the demo accounts.");
        }
        if (adminPassword.length < 12) throw new Error("SEED_ADMIN_PASSWORD must be at least 12 characters.");
        await prisma.user.upsert({
            where: { email: adminEmail },
            // Never overwrite the password of an account someone already uses.
            update: { role: "ADMIN" },
            create: {
                email: adminEmail,
                role: "ADMIN",
                password: await hashPassword(adminPassword),
                emailVerifiedAt: now,
            },
        });
        console.log(`Admin ready: ${adminEmail}`);
    }
}

main()
    .catch((error) => {
        console.error("Seed failed:", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await queue?.close();
        redis?.disconnect();
        await prisma.$disconnect();
    });
