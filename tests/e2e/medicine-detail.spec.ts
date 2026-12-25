import { expect, test, type Page } from "@playwright/test";
import { explanation, openExplanation, sounding } from "./explained";

// Expected words come from the design (07-medicine-detail) and the product rules.

async function openCard(page: Page, state: string, name: string) {
  await page.goto("/app/test");
  await page.getByRole("button", { name: state, exact: true }).click();
  await page.getByRole("button", { name, exact: true }).click();
  return page.getByRole("dialog");
}

/** The words beside one label of the sheet. */
const row = (page: Page, label: string) =>
  page.getByRole("dialog").getByRole("term").filter({ hasText: label }).locator("xpath=following-sibling::dd");

test("a card opens its medicine: times, food, days and the line on the paper; Back closes it", async ({ page }) => {
  const sheet = await openCard(page, "Medicines", "Pantoprazole 40 mg");

  await expect(sheet.getByRole("heading", { name: "Pantoprazole" })).toBeVisible();
  await expect(sheet).toContainText("40 mg tablet");
  await expect(sheet.getByRole("img", { name: "Morning, 1 tablet" })).toContainText("1");
  await expect(sheet.getByRole("img", { name: "Noon, none" })).toContainText("–");
  await expect(sheet.getByRole("img", { name: "Night, none" })).toContainText("Night");
  await expect(row(page, "Food")).toHaveText("Before food");
  await expect(row(page, "How long")).toHaveText("15 days");
  await expect(row(page, "On the paper")).toHaveText("Pantoprazole 40 mg 1-0-0 BF x 15 days");

  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("3 medicines");
});

test("states what is unclear or missing", async ({ page }) => {
  const sheet = await openCard(page, "Medicines", "Telmisartan 40 mg");

  await expect(row(page, "Food")).toHaveText("Food timing not written, ask");
  await expect(row(page, "How long")).toHaveText("Days unclear, ask");
  await expect(row(page, "On the paper")).toHaveText("Telmisartan 40 mg 1-0-0 x ~~, please confirm");
  await expect(sheet).toContainText("40 mg tablet");
});

test("says in words how often a medicine without boxes is taken (R3.4)", async ({ page }) => {
  const sheet = await openCard(page, "Medicines: no boxes", "Amoxicillin 500 mg");

  await expect(sheet).toContainText("2 times a day");
  await expect(sheet).toContainText("500 mg capsule");
  await expect(sheet.getByRole("img")).toHaveCount(0);
});

// A second medicine, so that the clip asked for shows which sheet is open.
const [aspirin] = explanation.medicines;
const two = [aspirin, { ...aspirin, name: { value: "Metformin", state: "ok" }, strength: { value: "500 mg", state: "ok" } }];

test("Hear this medicine plays that medicine's clip, and Back stops it", async ({ page }) => {
  const speech = await openExplanation(page, { medicines: two, clipMs: null });
  await page.getByRole("button", { name: "Metformin 500 mg", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Hear this medicine" }).click();

  await expect.poll(() => sounding(page)).toBe(1);
  expect(speech).toEqual([{ clip: { kind: "medicine", index: 1 }, pace: 1 }]);
  await expect(page.getByRole("dialog").getByRole("button", { name: "Stop" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect.poll(() => sounding(page)).toBe(0);
  await expect(page.getByRole("button", { name: "Play all" })).toBeVisible();
});

test("says so in the sheet when the clip does not load, and offers a retry (R3.6)", async ({ page }) => {
  await openExplanation(page);
  await page.route("**/speech", (route) => route.fulfill({ status: 500, json: { error: "speech_unavailable" } }));
  await page.getByRole("button", { name: "Aspirin 75 mg", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Hear this medicine" }).click();

  await expect(sheet.getByRole("status")).toHaveText("Audio did not load. Try again.");
  await expect(sheet.getByRole("button", { name: "Retry audio" })).toBeInViewport({ ratio: 1 });
});

test("fits a 360-wide phone at Large text, with Hear this medicine in reach", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const sheet = await openCard(page, "Medicines", "Telmisartan 40 mg");
  await page.evaluate(() => (document.documentElement.dataset.textSize = "large"));
  await sheet.getByRole("button", { name: "Hear this medicine" }).scrollIntoViewIfNeeded();

  await expect(sheet.getByRole("button", { name: "Hear this medicine" })).toBeInViewport({ ratio: 1 });
  expect(await sheet.evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth)).toBe(0);
});
