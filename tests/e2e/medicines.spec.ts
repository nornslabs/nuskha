import { expect, test, type Page } from "@playwright/test";
import { expectReadableOverHaze } from "./contrast";

// Expected words come from the design and the product rules, never from the app.
const SAFETY_LINE =
  "This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.";

async function openState(page: Page, title: string) {
  await page.goto("/app/test");
  await page.getByRole("button", { name: title, exact: true }).click();
}

const cards = (page: Page) => page.getByRole("main").getByRole("article");

test("shows one card per medicine with its explanation, Play all, Send to family and the safety line", async ({ page }) => {
  await openState(page, "Medicines");

  await expect(page.getByRole("banner")).toContainText("Mom");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("3 medicines");
  await expect(page.getByRole("main")).toContainText("For Mom");
  await expect(cards(page)).toHaveCount(3);
  await expect(cards(page).nth(0)).toContainText("Pantoprazole 40 mg");
  await expect(cards(page).nth(0)).toContainText(
    "Take one Pantoprazole 40 mg tablet in the morning, before food, for 15 days.",
  );
  await expect(cards(page).nth(2)).toContainText("Days unclear, ask");
  for (const name of ["Play all", "Send to family", "Speak"]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await expect(page.getByRole("contentinfo")).toContainText(SAFETY_LINE);
});

test("the message box is the design's height, with 44 px buttons", async ({ page }) => {
  await openState(page, "Medicines");

  const box = await page.locator("form").boundingBox();
  const mic = await page.getByRole("button", { name: "Speak" }).boundingBox();
  expect(box!.height).toBe(54);
  expect(mic!.height).toBe(44);
});

test("says Please confirm on an unclear field (R3.3)", async ({ page }) => {
  await openState(page, "Medicines: please confirm");

  await expect(cards(page).first()).toContainText("30 days, please confirm");
});

test("gives times a day or only when needed, without boxes, and invents nothing (R3.4)", async ({ page }) => {
  await openState(page, "Medicines: no boxes");

  await expect(cards(page).nth(0)).toContainText("2 times a day");
  await expect(cards(page).nth(1)).toContainText("Only when needed");
  await expect(cards(page).getByRole("img")).toHaveCount(0);
});

test("reads well with no medicines (R3.5)", async ({ page }) => {
  await openState(page, "Medicines: none");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("No medicines were found.");
  await expect(cards(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Play all" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send to family" })).toHaveCount(0);
  await page.getByRole("button", { name: "Choose another photo" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Test menu");
});

for (const [title, heading, count] of [["Medicines: one", "1 medicine", 1], ["Medicines: 15", "15 medicines", 15]] as const) {
  test(`reads well with ${heading} at Large text on a 360-wide phone (R3.5)`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openState(page, title);
    await expect(cards(page)).toHaveCount(count);
    await page.evaluate(async () => {
      document.documentElement.dataset.textSize = "large";
      await document.fonts.ready;
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(cards(page)).toHaveCount(count);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    // The last button can be scrolled clear of the footer, which stays on screen.
    const play = page.getByRole("button", { name: "Play all" });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const footer = (await page.getByRole("contentinfo").boundingBox())!;
    const button = (await play.boundingBox())!;
    expect(button.y + button.height).toBeLessThanOrEqual(footer.y);
  });
}

test("shows the explanation in an Indian language under each medicine (R3.12)", async ({ page }) => {
  await openState(page, "Medicines: Hindi");

  const sentence = cards(page).first().getByText("Metformin 500 mg की एक गोली सुबह और रात को, खाने के बाद, 30 दिन तक लें।");
  await expect(sentence).toBeVisible();
  await expect(sentence).toHaveAttribute("lang", "hi");
});

test("shows that audio is loading while the text stays (R3.6)", async ({ page }) => {
  await openState(page, "Medicines: audio loading");

  await expect(page.getByRole("status").filter({ hasText: "Loading audio…" })).toBeVisible();
  await expect(cards(page)).toHaveCount(3);
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByRole("button", { name: "Play all" })).toBeVisible();
});

test("offers a retry when audio fails, while the text stays (R3.6)", async ({ page }) => {
  await openState(page, "Medicines: audio failed");

  await expect(page.getByText("Audio did not load. Try again.")).toBeVisible();
  await expect(cards(page).first()).toContainText("Take one Pantoprazole");
  // The retry is scrolled to, clear of the footer that stays on screen.
  const retry = page.getByRole("button", { name: "Retry audio" });
  await expect(retry).toBeInViewport({ ratio: 1 });
  const footer = (await page.getByRole("contentinfo").boundingBox())!;
  await expect.poll(async () => (await retry.boundingBox())!.y).toBeLessThan(footer.y - 40);
  await retry.click();
  await expect(page.getByText("Audio did not load. Try again.")).toHaveCount(0);
});

test("the header and count stay readable over the haze", async ({ page }) => {
  await openState(page, "Medicines");
  await expect(cards(page)).toHaveCount(3);
  await page.waitForTimeout(1_500);

  await expectReadableOverHaze(page.locator("[data-haze]").locator(".."), "medicines");
});
