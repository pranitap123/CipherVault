import { expect, test } from "@playwright/test";
import { register } from "./helpers";

test("the demo admin sees demo data only", async ({ page, browser }) => {
  const visitor = await (await browser.newContext()).newPage();
  const privateEmail = await register(visitor);

  await page.goto("/");
  await page.getByRole("link", { name: /admin/i }).first().click();
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("link", { name: "Admin" }).click();
  await expect(page.getByRole("heading", { name: "Access control" })).toBeVisible();
  await expect(page.getByText("demo@ciphervault.dev").first()).toBeVisible();
  await expect(page.getByText(privateEmail)).toHaveCount(0);

  await page.getByLabel("Action").selectOption({ label: "Admin view audit log" });
  await expect(page.getByRole("listitem").filter({ hasText: "Admin view audit log" }).first()).toBeVisible();
});

test("a member can't open the admin page", async ({ page }) => {
  await register(page);
  await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
  await page.goto("/app/admin");
  await expect(page).toHaveURL(/\/app$/);
});
