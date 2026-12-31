import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { PDF, register } from "./helpers";

async function upload(page: Page) {
  await page.goto("/app/files");
  await page.locator("input[type=file]").setInputFiles(PDF);
  await expect(fileCard(page)).toBeVisible();
}
// Each card also has a "Favorite <name>" button.
const fileCard = (page: Page, name = PDF.name) => page.getByRole("button", { name: new RegExp(`^(?!Favorite).*${name}`) });
async function answerName(page: Page, name: string, submit: string) {
  await page.getByRole("dialog").getByLabel("Name").fill(name);
  await page.getByRole("dialog").getByRole("button", { name: submit }).click();
}

test("uploads, downloads, renames, and trashes a file", async ({ page }) => {
  await register(page);
  await upload(page);

  await fileCard(page).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(PDF.name);
  expect(await readFile(await file.path())).toEqual(PDF.buffer);

  await page.getByRole("button", { name: "Rename" }).click();
  await answerName(page, "renamed.pdf", "Rename");
  await expect(fileCard(page, "renamed.pdf")).toBeVisible();

  await page.getByRole("button", { name: "Add to favorites" }).click();
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await fileCard(page, "renamed.pdf").click();
  await page.getByRole("button", { name: "Move to trash" }).click();
  await expect(page.getByText("No favorites")).toBeVisible();

  await page.getByRole("button", { name: "Trash", exact: true }).click();
  await fileCard(page, "renamed.pdf").click();
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText("The trash is empty")).toBeVisible();

  await page.getByRole("button", { name: "All files" }).click();
  await fileCard(page, "renamed.pdf").click();
  await page.getByRole("button", { name: "Move to trash" }).click();
  await page.getByRole("button", { name: "Trash", exact: true }).click();
  await page.getByRole("button", { name: "Empty trash" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Empty trash" }).click();
  await expect(page.getByText("Trash emptied.")).toBeVisible();
});

test("organizes files in folders", async ({ page }) => {
  await register(page);
  await upload(page);
  await page.getByRole("button", { name: "New folder" }).click();
  await answerName(page, "Taxes", "Create folder");
  const folder = page.getByRole("button", { name: "Taxes" });
  await expect(folder).toBeVisible();

  await fileCard(page).click();
  await page.getByRole("combobox", { name: /^Folder/ }).selectOption({ label: "Taxes" });
  await expect(page.getByText("Nothing here yet")).toBeVisible();
  await folder.click();
  await expect(fileCard(page)).toBeVisible();
});

test("shares a file behind a password, then revokes the link", async ({ page, browser }) => {
  await register(page);
  await upload(page);
  await fileCard(page).click();
  await page.getByRole("button", { name: "Share" }).click();
  await page.getByLabel("Password (optional)").fill("open sesame");
  await page.getByLabel("Download limit (optional)").fill("1");
  await page.getByRole("button", { name: "Create link" }).click();
  const link = await page.getByLabel("Link").inputValue();
  await page.getByRole("button", { name: "Done" }).click();

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(link);
  // The name stays hidden until the password is right.
  await expect(visitor.getByLabel("Password")).toBeVisible();
  await expect(visitor.getByText(PDF.name)).toBeHidden();
  await visitor.getByLabel("Password").fill("wrong");
  await visitor.getByRole("button", { name: "Download" }).click();
  await expect(visitor.getByRole("alert")).toBeVisible();

  await visitor.getByLabel("Password").fill("open sesame");
  const download = visitor.waitForEvent("download");
  await visitor.getByRole("button", { name: "Download" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(PDF.name);
  expect(await readFile(await file.path())).toEqual(PDF.buffer);

  await visitor.getByRole("button", { name: "Download" }).click();
  await expect(visitor.getByRole("alert")).toBeVisible(); // the limit was 1

  await page.getByRole("button", { name: "Share" }).click();
  await page.getByRole("button", { name: "Create link" }).click();
  const second = await page.getByLabel("Link").inputValue();
  await page.getByRole("button", { name: "Done" }).click();
  await page.goto("/app/settings");
  await page.getByRole("button", { name: "Shared links" }).click();
  await expect(page.getByText("1 of 1 downloads")).toBeVisible();
  for (const remaining of [1, 0]) {
    await page.getByRole("button", { name: "Revoke" }).first().click();
    await expect(page.getByRole("button", { name: "Revoke" })).toHaveCount(remaining);
  }
  await expect(page.getByText("No active links")).toBeVisible();
  await visitor.goto("about:blank");
  await visitor.goto(second);
  await expect(visitor.getByRole("alert")).toBeVisible();
});
