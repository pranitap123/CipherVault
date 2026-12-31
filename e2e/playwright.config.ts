import { defineConfig } from "@playwright/test";

// Runs against the docker compose stack, seeded with the demo accounts.
export default defineConfig({
  testDir: "tests",
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:5173",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
});
