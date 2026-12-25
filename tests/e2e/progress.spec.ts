import { expect, test, type Page } from "@playwright/test";

// Expected words and timings are copied from the design spec and pictures.
test.beforeEach(async ({ page }) => {
  await page.goto("/parts");
});

const steps = (page: Page) => page.getByTestId("steps").getByRole("listitem");

test("steps show done, now and waiting by shape and words, not colour alone", async ({ page }) => {
  await expect(steps(page)).toHaveText([
    "It is a prescription, done",
    "Reading the medicines, done",
    "Writing in simple words, in progress",
    "Recording the audio, waiting",
  ]);
  await expect(steps(page).nth(2)).toHaveAttribute("aria-current", "step");

  // A tick, a ringed dot and an empty ring: they differ in grey too (R2.7).
  const marker = (index: number) => steps(page).nth(index).locator("[data-marker]");
  await expect(marker(0).locator("path")).toHaveCount(1);
  await expect(marker(2).locator("path")).toHaveCount(0);
  await expect(marker(2).locator("circle")).toHaveCount(2);
  await expect(marker(3).locator("circle")).toHaveCount(1);
  await expect(steps(page).nth(2).locator("[data-label]")).toHaveCSS("font-weight", "600");
});

const STATUS_SCREENS = [
  {
    id: "not-prescription",
    headline: "This looks like a pharmacy bill.",
    sentence:
      "Nuskha only reads prescriptions, so it never has to guess. Please photograph the page your doctor wrote.",
    buttons: ["Take another photo", "It is a prescription, read it anyway"],
  },
  {
    id: "mic-off",
    headline: "Your microphone is off",
    sentence: "Allow it in your browser settings to ask by voice. You can still type, and hear every answer.",
    buttons: ["Try again", "Type instead"],
  },
  {
    id: "offline",
    headline: "You are offline",
    sentence: "Your saved prescriptions still open and play. Reading a new one needs internet.",
    buttons: ["Open saved prescriptions", "Try again"],
  },
];

const statusScreen = (page: Page, id: string) => page.getByTestId(`status-${id}`);

test("status screens show a picture, a headline, a sentence and two buttons", async ({ page }) => {
  for (const { id, headline, sentence, buttons } of STATUS_SCREENS) {
    const screen = statusScreen(page, id);
    await expect(screen.getByRole("heading")).toHaveText(headline);
    await expect(screen.getByText(sentence, { exact: true })).toBeVisible();
    await expect(screen.getByRole("button")).toHaveText(buttons);
    await expect(screen.locator("[data-status-picture]")).toBeVisible();
    await expect(screen.getByRole("button").first()).toHaveCSS("background-color", "rgb(20, 21, 28)");
    await expect(screen.getByRole("button").last()).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  }
});

/** A 360-wide phone with Large text chosen. */
async function smallPhoneAtLargeText(page: Page) {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.getByRole("button", { name: "Large", exact: true }).click();
}

const overflowing = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((root) =>
    [root, ...root.querySelectorAll("*")]
      .filter((element) => !element.closest("[data-haze]"))
      .filter((element) => {
        const box = element.getBoundingClientRect();
        return box.width > 1 && (box.left < 0 || box.right > 360);
      })
      .map((element) => element.outerHTML.slice(0, 80)),
  );

test("status screens fit at Large text, with the words clear of the haze", async ({ page }) => {
  await smallPhoneAtLargeText(page);

  for (const { id } of STATUS_SCREENS) {
    const screen = statusScreen(page, id);
    expect(await overflowing(page, `status-${id}`), id).toEqual([]);
    // R2.5: secondary text is too faint over the colour.
    const haze = (await screen.locator("[data-haze]").boundingBox())!;
    const headline = (await screen.getByRole("heading").boundingBox())!;
    expect(haze.height, id).toBeGreaterThan(100);
    expect(haze.y + haze.height, id).toBeLessThanOrEqual(headline.y + 1);
  }
});

test("steps fit at Large text", async ({ page }) => {
  await smallPhoneAtLargeText(page);
  expect(await overflowing(page, "steps")).toEqual([]);
});

const reading = (page: Page) => page.getByTestId("reading");
const line = (page: Page) => reading(page).locator("[data-reading-line]");

/** How far down the photo the line is, from 0 (top) to 1 (bottom). */
async function lineDepth(page: Page) {
  const photo = (await reading(page).locator("[data-reading-photo]").boundingBox())!;
  const bar = (await line(page).boundingBox())!;
  return (bar.y + bar.height - photo.y) / photo.height;
}

/** Holds the sweep at a moment of its loop. */
const sweepAt = (page: Page, ms: number) =>
  line(page).evaluate((element, time) => {
    for (const animation of element.parentElement!.getAnimations()) {
      animation.pause();
      animation.currentTime = time;
    }
  }, ms);

test("a coral line sweeps the sample photo from top to bottom every 1.7 s", async ({ page }) => {
  await expect(reading(page).getByText("Sample Clinic, Pune")).toBeVisible();
  await expect(line(page)).toHaveCSS("background-color", "rgb(220, 84, 38)");
  const sweep = line(page).locator("..");
  await expect(sweep).toHaveCSS("animation-duration", "1.7s");
  await expect(sweep).toHaveCSS("animation-iteration-count", "infinite");
  // Position only (R2.1).
  const properties = await sweep.evaluate((element) =>
    (element.getAnimations()[0].effect as KeyframeEffect)
      .getKeyframes()
      .flatMap((frame) => Object.keys(frame))
      .filter((key) => !["offset", "computedOffset", "easing", "composite"].includes(key)),
  );
  expect(new Set(properties)).toEqual(new Set(["translate"]));

  await sweepAt(page, 50);
  expect(await lineDepth(page)).toBeLessThan(0.15);
  await sweepAt(page, 850);
  expect(await lineDepth(page)).toBeGreaterThan(0.35);
  expect(await lineDepth(page)).toBeLessThan(0.65);
  await sweepAt(page, 1650);
  expect(await lineDepth(page)).toBeGreaterThan(0.85);
});

test("the reading line stops while the page is hidden", async ({ page }) => {
  const sweep = line(page).locator("..");
  await expect(sweep).toHaveCSS("animation-play-state", "running");

  for (const [state, playState] of [["hidden", "paused"], ["visible", "running"]]) {
    await page.evaluate((value) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
    await expect(sweep).toHaveCSS("animation-play-state", playState);
  }
});

test("with reduced motion the sweep is finished: the line rests at the foot of the photo", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();

  await expect.poll(() => line(page).evaluate((element) => element.parentElement!.getAnimations().filter((a) => a.playState === "running").length)).toBe(0);
  expect(await lineDepth(page)).toBeCloseTo(1, 1);
});

test("the reading photo fits at Large text", async ({ page }) => {
  await smallPhoneAtLargeText(page);
  expect(await overflowing(page, "reading")).toEqual([]);
});
