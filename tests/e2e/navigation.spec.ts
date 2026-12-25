import { expect, test, type Page } from "@playwright/test";
import { checking, fakeScan, scan, sendPhoto } from "./helpers";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const HOME = "Your prescription, explained";
const reading = (page: Page) => page.getByRole("heading", { name: "Reading your prescription" });

test("Back closes an open sheet and stays on the screen", async ({ page }) => {
  await page.goto("/health");
  await page.goto("/app");
  await page.getByRole("button", { name: "Language: English" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();

  await page.goBack();

  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(title(page)).toHaveText(HOME);
});

test("closing a sheet with its button leaves Back going where it did", async ({ page }) => {
  await page.goto("/health");
  await page.goto("/app");
  await page.getByRole("button", { name: "Language: English" }).click();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  await page.goBack();

  await expect(page).toHaveURL(/\/health$/);
});

test("Back never leaves the app while a prescription is being read", async ({ page }) => {
  await fakeScan(page);
  await page.goto("/health");
  await page.goto("/app");
  await sendPhoto(page);
  await expect(reading(page)).toBeVisible();

  for (let press = 0; press < 3; press += 1) {
    await page.evaluate(() => window.history.back());
    await page.waitForTimeout(300);
    await expect(page).toHaveURL(/\/app$/);
    await expect(reading(page)).toBeVisible();
  }
});

test("Back never leaves the app while the file is still being sent", async ({ page }) => {
  await fakeScan(page);
  const { promise: held, resolve: release } = Promise.withResolvers<void>();
  await page.route("**/api/scan", async (route) => {
    await held;
    await route.fulfill({ json: scan });
  });
  await page.goto("/health");
  await page.goto("/app");
  await sendPhoto(page);
  await expect(reading(page)).toBeVisible();

  await page.evaluate(() => window.history.back());
  await page.waitForTimeout(300);
  await expect(page).toHaveURL(/\/app$/);

  release();
  await expect(reading(page)).toBeVisible();
});

test("once reading has stopped, Back goes back one screen to Home", async ({ page }) => {
  await fakeScan(page);
  await page.route(`**/api/scan/${scan.id}`, (route) => route.fulfill({ json: { ...checking, status: "failed" } }));
  await page.goto("/app");
  await sendPhoto(page);
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();

  await page.goBack();

  await expect(title(page)).toHaveText(HOME);
});
