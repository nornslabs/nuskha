import { expect, test, type Locator, type Page } from "@playwright/test";
import { expectReadableOverHaze } from "./contrast";

// Expected values are copied from the design spec, never read back from the app.
const SIZES = ["top", "strip", "most"] as const;

test.beforeEach(async ({ page }) => {
  await page.goto("/parts");
});

const haze = (page: Page, size: string) => page.getByTestId(`haze-${size}`).locator("[data-haze]");

async function coverage(page: Page, size: string) {
  const screen = await page.getByTestId(`haze-${size}`).boundingBox();
  const box = await haze(page, size).boundingBox();
  return box!.height / screen!.height;
}

test("shows the haze as the top half, a short strip and most of the screen", async ({ page }) => {
  await expect(haze(page, "top")).toBeVisible();

  // The colour fades out towards the bottom edge, so the box runs a little past the half.
  expect(await coverage(page, "top")).toBeGreaterThan(0.45);
  expect(await coverage(page, "top")).toBeLessThan(0.7);
  expect(await coverage(page, "strip")).toBeLessThan(0.25);
  expect(await coverage(page, "most")).toBeGreaterThan(0.8);
});

test("is four coloured shapes under a grain of about 10%", async ({ page }) => {
  // Pink base, coral glow, orange hot spot, cream corner.
  const colours = ["245, 185, 174", "238, 111, 66", "228, 88, 31", "248, 230, 207"];
  for (const size of SIZES) {
    const layers = haze(page, size).locator("> *");
    await expect(layers, size).toHaveCount(5);
    for (const [i, colour] of colours.entries()) {
      await expect(layers.nth(i), size).toHaveCSS("background-image", new RegExp(colour));
    }
    await expect(layers.nth(4), size).toHaveCSS("background-image", /feTurbulence/);
    await expect(layers.nth(4), size).toHaveCSS("opacity", "0.1");
  }
});

const drifts = (layer: Locator) =>
  layer.evaluate((element) =>
    element.getAnimations({ subtree: true }).map((animation) => {
      const effect = animation.effect as KeyframeEffect;
      const meta = ["offset", "computedOffset", "easing", "composite"];
      return {
        state: animation.playState,
        duration: effect.getTiming().duration as number,
        loops: effect.getTiming().iterations,
        properties: effect.getKeyframes().flatMap((frame) => Object.keys(frame).filter((k) => !meta.includes(k))),
      };
    }),
  );

const states = async (page: Page, size: string) => (await drifts(haze(page, size))).map((d) => d.state);

test("each shape drifts in a 9-13 s loop, changing only position, size and opacity", async ({ page }) => {
  for (const size of SIZES) {
    const found = await drifts(haze(page, size));
    expect(found, size).toHaveLength(4);
    for (const drift of found) {
      expect(drift.state).toBe("running");
      expect(drift.loops).toBe(Infinity);
      expect(drift.duration).toBeGreaterThanOrEqual(9000);
      expect(drift.duration).toBeLessThanOrEqual(13000);
      for (const property of drift.properties) expect(["translate", "scale", "opacity"]).toContain(property);
    }
  }
});

test("with reduced motion the haze is still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });

  for (const size of SIZES) {
    await expect.poll(async () => (await states(page, size)).filter((s) => s === "running"), { message: size }).toEqual([]);
    const shape = haze(page, size).locator("> *").first();
    await expect(shape, size).toHaveCSS("translate", "none");
    await expect(shape, size).toHaveCSS("opacity", "1");
  }
});

// A headless browser never really hides a tab, so report it hidden as the browser would.
const setHidden = (page: Page, hidden: boolean) =>
  page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (value ? "hidden" : "visible") });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);

test("stops drawing while the page is hidden and carries on when it returns", async ({ page }) => {
  await expect.poll(() => states(page, "top")).toEqual(Array(4).fill("running"));

  await setHidden(page, true);
  for (const size of SIZES) await expect.poll(() => states(page, size), { message: size }).toEqual(Array(4).fill("paused"));

  await setHidden(page, false);
  for (const size of SIZES) await expect.poll(() => states(page, size), { message: size }).toEqual(Array(4).fill("running"));
});

test("text stays readable over the drifting haze", async ({ page }) => {
  test.slow();
  for (const size of SIZES) {
    await expectReadableOverHaze(page.getByTestId(`haze-${size}`), size);
  }
});
