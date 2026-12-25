import { expect, test } from "@playwright/test";
import { fakeScan, sendPhoto } from "./helpers";

// A first visit: nothing saved on the phone.
test.use({ storageState: { cookies: [], origins: [] } });

// Each language in English and in its own script, copied from the spec and product rules.
const LANGUAGES = [
  "English",
  "Hindi हिन्दी",
  "Bengali বাংলা",
  "Marathi मराठी",
  "Tamil தமிழ்",
  "Telugu తెలుగు",
  "Kannada ಕನ್ನಡ",
  "Gujarati ગુજરાતી",
  "Punjabi ਪੰਜਾਬੀ",
  "Malayalam മലയാളം",
  "Odia ଓଡ଼ିଆ",
];

const question = "Which language do you understand best?";

test("a first visit asks for the language, with English preselected", async ({ page }) => {
  await page.goto("/app");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(question);
  await expect(page.getByText("Answers are written and spoken in it.")).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(LANGUAGES.length);
  for (const name of LANGUAGES) {
    await expect(page.getByRole("radio", { name, exact: true })).toBeVisible();
  }
  await expect(page.getByRole("radio", { name: "English", exact: true })).toBeChecked();
});

test("the chosen language is remembered and the screen is not shown again", async ({ page }) => {
  const uploads = await fakeScan(page);
  await page.goto("/app");
  await page.getByRole("radio", { name: "Tamil தமிழ்" }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your prescription, explained");
  await expect(page.getByRole("button", { name: "Language: தமிழ்" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: "Language: தமிழ்" })).toBeVisible();
  await expect(page.getByRole("heading", { name: question })).toHaveCount(0);

  await sendPhoto(page);
  await expect.poll(() => uploads.length).toBe(1);
  expect(uploads[0]).toContain("ta-IN");
});

test("a language chosen in an earlier version is not asked for again", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("nuskha:language:v1", "ta-IN"));
  await page.goto("/app");
  await expect(page.getByRole("button", { name: "Language: தமிழ்" })).toBeVisible();
  await expect(page.getByRole("heading", { name: question })).toHaveCount(0);

  // A new choice wins over the old one from then on.
  await page.getByRole("button", { name: "Language: தமிழ்" }).click();
  await page.getByRole("radio", { name: "हिन्दी" }).check();
  await page.reload();
  await expect(page.getByRole("button", { name: "Language: हिन्दी" })).toBeVisible();
});

test("the chips fit a 360-wide phone at Large text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/app");
  await expect(page.getByRole("radio")).toHaveCount(LANGUAGES.length);
  await page.evaluate(() => (document.documentElement.dataset.textSize = "large"));

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your prescription, explained");
});
