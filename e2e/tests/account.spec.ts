import { expect, test } from "@playwright/test";
import { linkFromEmail, PASSWORD, register, signIn, totp } from "./helpers";

test("verifies an email address and survives a reload", async ({ page, request }) => {
  const email = await register(page);
  await expect(page.getByText("Verify your email address")).toBeVisible();

  await page.goto(await linkFromEmail(request, email, /verify/i));
  await expect(page.getByText("Your email is verified.")).toBeVisible();
  await page.getByRole("button", { name: "Go to dashboard" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByText("Verify your email address")).toBeHidden();

  // The access token lives only in memory, so this proves the refresh cookie works.
  await page.reload();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByText(email)).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login$/);
});

test("resets a forgotten password", async ({ page, request, browser }) => {
  const email = await register(page);
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto("/forgot-password");
  await visitor.getByLabel("Email").fill(email);
  await visitor.getByRole("button", { name: "Send reset link" }).click();
  await expect(visitor.getByText("a reset link is on its way")).toBeVisible();

  await visitor.goto(await linkFromEmail(request, email, /reset/i));
  await visitor.getByLabel("New password").fill("Another-Horse-2");
  await visitor.getByRole("button", { name: "Update password" }).click();
  await expect(visitor).toHaveURL(/\/login$/);

  // Resetting signs out every existing session.
  await page.reload();
  await expect(page).toHaveURL(/\/login$/);

  await signIn(visitor, email, PASSWORD);
  await expect(visitor.getByText(/invalid/i)).toBeVisible();
  await signIn(visitor, email, "Another-Horse-2");
  await expect(visitor).toHaveURL(/\/app$/);
});

test("sets up two-factor authentication and signs in with it", async ({ page }) => {
  const email = await register(page);
  await page.goto("/app/settings");
  await page.getByRole("button", { name: "Security" }).click();
  await page.getByRole("button", { name: "Set up" }).click();
  await expect(page.getByAltText(/QR code/)).toBeVisible();
  const secret = await page.getByLabel("Or enter this key by hand").inputValue();
  await page.getByLabel("Code", { exact: true }).fill(totp(secret));
  await page.getByRole("button", { name: "Turn on" }).click();
  const [recoveryCode] = (await page.getByLabel("All codes").inputValue()).split(" ");
  await page.getByRole("button", { name: "I've saved them" }).click();
  await expect(page.getByText(/^On\./)).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, email);
  await page.getByLabel("Code").fill("000000");
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByText(/code/i).filter({ hasText: /invalid|incorrect|wrong/i })).toBeVisible();
  // The next step's code, because each code is accepted only once.
  await page.getByLabel("Code").fill(totp(secret, 1));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(/\/app$/);

  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, email);
  await page.getByLabel("Code").fill(recoveryCode!);
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(/\/app$/);
});

test("signs out another device and manages access tokens", async ({ page, browser }) => {
  const email = await register(page);
  const other = await (await browser.newContext()).newPage();
  await signIn(other, email);
  await expect(other).toHaveURL(/\/app$/);

  await page.goto("/app/settings");
  await page.getByRole("button", { name: "Devices" }).click();
  await page.getByRole("button", { name: "Sign out others" }).click();
  await expect(page.getByText("Signed out of other devices.")).toBeVisible();
  await other.reload();
  await expect(other).toHaveURL(/\/login$/);

  await page.getByRole("button", { name: "Access tokens" }).click();
  await page.getByRole("button", { name: "New token" }).click();
  await page.getByLabel("Name").fill("Backup script");
  await page.getByRole("button", { name: "Create token" }).click();
  await expect(page.getByLabel("Token", { exact: true })).toHaveValue(/^cvpat_/);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("Backup script")).toBeVisible();
  await page.getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByText("No access tokens.")).toBeVisible();
});
