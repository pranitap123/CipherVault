import { expect, test } from "@playwright/test";
import { register } from "./helpers";

test("the demo admin sees demo data only", async ({ page, browser }) => {
  const visitor = await (await browser.newContext()).newPage();
  const privateEmail = await register(visitor);

  await page.goto("/");
  await page.getByRole("button", { name: "Open as admin" }).click();
  await page.getByRole("link", { name: "Admin", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Members" })).toBeVisible();
  await expect(page.getByText("demo@ciphervault.dev").first()).toBeVisible();
  await expect(page.getByText(privateEmail)).toHaveCount(0);

  await page.getByLabel("Action").selectOption({ label: "Viewed the audit log" });
  await expect(page.getByRole("listitem").filter({ hasText: "Viewed the audit log" }).first()).toBeVisible();
});

test("a member can't open the admin page", async ({ page }) => {
  await register(page);
  await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
  await page.goto("/app/admin");
  await expect(page).toHaveURL(/\/app$/);
});

test("the landing page shows that an altered byte is refused", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Type something private").fill("my secret");
  await expect(page.getByText("my secret", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^Byte 3:/ }).click();
  await expect(page.getByText(/^Refused/)).toBeVisible();
  await page.getByRole("button", { name: "Put it back" }).click();
  await expect(page.getByText("my secret", { exact: true })).toBeVisible();
});

test("a demo member can open a sample document", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open as member" }).click();
  await page.getByRole("link", { name: /Rental agreement/ }).click();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.getByRole("img", { name: "Rental agreement.pdf, page 1" })).toBeVisible();
});
