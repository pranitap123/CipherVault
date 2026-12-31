// Creates the accounts behind the landing page's one-click demo. Their
// passwords are public, so both are marked isDemo, which confines them to demo
// data and stops visitors changing their credentials.
//
// Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD to create a real admin as well.
import dotenv from "dotenv";
import prisma from "../config/prisma.js";
import { hashPassword } from "../auth/password.js";

dotenv.config({ quiet: true });

const DEMO_ACCOUNTS = [
    { email: "admin@ciphervault.dev", password: "ChangeMe123!", role: "ADMIN", name: "Demo Admin" },
    { email: "demo@ciphervault.dev", password: "DemoPass123!", role: "USER", name: "Demo Member" },
] as const;

async function main() {
    const adminEmail = process.env.SEED_ADMIN_EMAIL?.toLowerCase();
    const adminPassword = process.env.SEED_ADMIN_PASSWORD;
    if (Boolean(adminEmail) !== Boolean(adminPassword)) {
        throw new Error("Set both SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD, or neither.");
    }

    const now = new Date();
    for (const { email, password, role, name } of DEMO_ACCOUNTS) {
        const account = { role, name, isDemo: true, password: await hashPassword(password), emailVerifiedAt: now };
        await prisma.user.upsert({ where: { email }, update: account, create: { email, ...account } });
        console.log(`Demo account ready: ${email} (${role})`);
    }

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
    .finally(() => prisma.$disconnect());
