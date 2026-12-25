import { expect, test } from "@playwright/test";

test("first-run Language screen offers all 11 languages with English preselected and persists choice", async ({ page }) => {
  await page.goto("/app?onboarding=1");

  await expect(page.getByRole("heading", { name: "Choose your language" })).toBeVisible();
  const radios = page.getByRole("radio");
  await expect(radios).toHaveCount(11);
  await expect(page.getByRole("radio", { name: /English/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /Tamil.*தமிழ்/ })).toBeVisible();

  await page.getByRole("radio", { name: /Tamil.*தமிழ்/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "Your prescription, explained" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Language: தமிழ்" })).toBeVisible();

  // Subsequent visit skips Language screen and remembers Tamil
  await page.goto("/app?onboarding=1");
  await expect(page.getByRole("heading", { name: "Your prescription, explained" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Language: தமிழ்" })).toBeVisible();
});

test("test menu opens sample screens and Back closes sheets then goes back one screen", async ({ page }) => {
  await page.goto("/app");

  await page.getByRole("button", { name: "Menu" }).click();
  const menu = page.getByRole("dialog", { name: "Test menu" });
  await expect(menu).toBeVisible();

  // Back closes open sheet first
  await page.goBack();
  await expect(menu).toBeHidden();
  await expect(page.getByRole("heading", { name: "Your prescription, explained" })).toBeVisible();

  // Open Medicines (sample) from Test menu
  await page.getByRole("button", { name: "Menu" }).click();
  await menu.getByRole("button", { name: /Medicines \(sample\)/ }).click();
  await expect(page.getByRole("heading", { name: "Amoxicillin" })).toBeVisible();

  // Back navigates back one screen to Home
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Your prescription, explained" })).toBeVisible();
});

test("Back never leaves the app mid-reading", async ({ page }) => {
  await page.route("**/api/scan", (route) =>
    route.fulfill({ json: { id: "mid-reading-scan", secret: "mid-reading-secret" } }),
  );
  await page.route("**/api/scan/mid-reading-scan", (route) =>
    route.fulfill({
      json: { status: "checking", summary: null, timedOut: false, notSurePrescription: false, partial: false },
    }),
  );

  await page.goto("/app");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload" }).click();
  await (await chooser).setFiles({ name: "rx.jpg", mimeType: "image/jpeg", buffer: Buffer.from("fake-jpeg") });

  await expect(page.getByRole("heading", { name: "Checking the document…" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/app/);
  await expect(page.getByRole("heading", { name: "Checking the document…" })).toBeVisible();
});
