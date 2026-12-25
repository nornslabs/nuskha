import { expect, test, type Page } from "@playwright/test";
import { explanation, id, openExplanation, sounding } from "./explained";

const card = (page: Page) => page.getByRole("main").getByRole("article");

test("shows the real result on the Medicines screen before requesting any audio", async ({ page }) => {
  const speechRequests = await openExplanation(page);

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1 medicine");
  await expect(card(page)).toContainText(explanation.medicines[0].spokenSentence);
  await expect(card(page)).toContainText("2 times a day");
  await expect(page.getByText(explanation.summary)).toBeVisible();
  expect(speechRequests).toEqual([]);
});

test("Back leaves Medicines for Home, not for the reading steps", async ({ page }) => {
  await openExplanation(page);

  await page.goBack();

  await expect(page.getByRole("button", { name: "Take photo" })).toBeVisible();
});

test("plays summary, medicines, and safety line in order at the saved speed", async ({ page }) => {
  const speechRequests = await openExplanation(page, { pace: 1.25 });
  await page.getByRole("button", { name: "Play all" }).click();

  await expect.poll(() => speechRequests.length).toBe(3);
  expect(speechRequests).toEqual([
    { clip: "summary", pace: 1.25 },
    { clip: { kind: "medicine", index: 0 }, pace: 1.25 },
    { clip: "safety", pace: 1.25 },
  ]);
  await expect(page.getByRole("button", { name: "Play all" })).toBeVisible();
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
  await openExplanation(page);
  const clips: unknown[] = [];
  await page.unroute(`**/api/scan/${id}/speech`);
  await page.route(`**/api/scan/${id}/speech`, async (route) => {
    clips.push(route.request().postDataJSON().clip);
    await route.fulfill({ status: clips.length === 2 ? 503 : 200, contentType: "audio/wav", body: "fake-wav" });
  });
  await page.getByRole("button", { name: "Play all" }).click();

  await expect(page.getByText("Audio did not load. Try again.")).toBeVisible();
  await expect(card(page)).toContainText(explanation.medicines[0].spokenSentence);
  await page.getByRole("button", { name: "Retry audio" }).click();

  const medicine = { kind: "medicine", index: 0 };
  await expect.poll(() => clips).toEqual(["summary", medicine, medicine, "safety"]);
});
