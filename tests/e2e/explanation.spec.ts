import { expect, test, type Page } from "@playwright/test";
import { audioOf, explanation, heard, keptClips, openExplanation, sounding } from "./explained";

const card = (page: Page) => page.getByRole("main").getByRole("article");

test("shows the real result on the Medicines screen", async ({ page }) => {
  await openExplanation(page);

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1 medicine");
  await expect(card(page)).toContainText(explanation.medicines[0].spokenSentence);
  await expect(card(page)).toContainText("2 times a day");
  await expect(page.getByText(explanation.summary)).toBeVisible();
});

test("Back leaves Medicines for Home, not for the reading steps", async ({ page }) => {
  await openExplanation(page);

  await page.goBack();

  await expect(page.getByRole("button", { name: "Take photo" })).toBeVisible();
});

test("plays summary, medicines, and safety line in order at the saved speed", async ({ page }) => {
  const speechRequests = await openExplanation(page, { pace: 1.25 });
  await expect.poll(() => keptClips(page)).toHaveLength(3);
  await page.getByRole("button", { name: "Play all" }).click();

  await expect.poll(() => heard(page)).toEqual([
    audioOf("summary", 1.25), audioOf({ index: 0 }, 1.25), audioOf("safety", 1.25),
  ]);
  await expect(page.getByRole("button", { name: "Play all" })).toBeVisible();
  // All of it came from the device.
  expect(speechRequests).toEqual([]);
});

test("only one clip plays at a time, and Stop silences it", async ({ page }) => {
  await openExplanation(page, { clipMs: null });

  await page.getByRole("button", { name: "Play all" }).click();
  await expect.poll(() => sounding(page)).toBe(1);
  await page.getByRole("button", { name: "Stop" }).click();
  await expect.poll(() => sounding(page)).toBe(0);
  await page.getByRole("button", { name: "Play all" }).click();

  await expect.poll(() => sounding(page)).toBe(1);
});

test("picks out the card being heard", async ({ page }) => {
  await openExplanation(page, { clipMs: 700 });
  await page.getByRole("button", { name: "Play all" }).click();

  await expect(card(page)).toHaveAttribute("data-playing", "true");
  await expect(card(page)).not.toHaveAttribute("data-playing");
});

test("audio stops when the screen is left", async ({ page }) => {
  await openExplanation(page, { clipMs: null });
  await page.getByRole("button", { name: "Play all" }).click();
  await expect.poll(() => sounding(page)).toBe(1);

  await page.goBack();

  await expect.poll(() => sounding(page)).toBe(0);
});

test("keeps explanation text visible and retries from the clip that failed", async ({ page }) => {
  // The medicine fails both when it is recorded for the saved copy and when Play asks.
  const server = { speaksMedicine: false };
  const speechRequests = await openExplanation(page, {
    speechFails: (clip) => typeof clip !== "string" && !server.speaksMedicine,
  });
  await expect.poll(() => keptClips(page)).toHaveLength(2);
  await page.getByRole("button", { name: "Play all" }).click();

  await expect(page.getByText("Audio did not load. Try again.")).toBeVisible();
  await expect(card(page)).toContainText(explanation.medicines[0].spokenSentence);
  server.speaksMedicine = true;
  speechRequests.length = 0;
  await page.getByRole("button", { name: "Retry audio" }).click();

  // The summary was heard once and is not replayed; the safety line still ends it (S6).
  await expect.poll(() => heard(page)).toEqual([
    audioOf("summary"), audioOf({ index: 0 }), audioOf("safety"),
  ]);
  expect(speechRequests.map(({ clip }) => clip)).toEqual([{ kind: "medicine", index: 0 }]);
});
