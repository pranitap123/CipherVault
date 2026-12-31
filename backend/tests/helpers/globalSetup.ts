import { execFileSync } from "node:child_process";

export default function setup() {
    const url = process.env.TEST_DATABASE_URL ?? "postgresql://ciphervault:ciphervault@localhost:5432/ciphervault_test";
    // The suite writes freely, so refuse anything that isn't clearly a test database.
    if (!new URL(url).pathname.endsWith("_test")) throw new Error("TEST_DATABASE_URL must name a database ending in _test");
    execFileSync("npx", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}
