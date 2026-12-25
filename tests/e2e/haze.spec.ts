import { expect, test, type Locator, type Page } from "@playwright/test";
import { expectReadableOverHaze } from "./contrast";
import { setHidden } from "./page-hidden";

// Expected values are copied from the design spec, never read back from the app.
const SIZES = ["top", "strip", "most"] as const;
const SHAPES = { top: 4, strip: 3, most: 4 };

test.beforeEach(async ({ page }) => {
  await page.goto("/parts");
});

const haze = (page: Page, size: string) => page.getByTestId(`haze-${size}`).locator("[data-haze]");

test("shows a haze for home, chat and voice screens", async ({ page }) => {
  for (const size of SIZES) await expect(haze(page, size), size).toBeVisible();
});

test("is the design's blurred shapes under a grain of about 10%", async ({ page }) => {
  // Home and voice: base, glow, hot spot, cream corner. Chat and settings have no hot spot.
  const colours = {
    top: ["#f5b9ae", "#ee6f42", "#e4581f", "#f8e6cf"],
    strip: ["#f5b9ae", "#ee6f42", "#f8e6cf"],
    most: ["#f2a08c", "#ec6636", "#dd4f1a", "#f8e0cc"],
  };
  for (const size of SIZES) {
    const shapes = haze(page, size).locator("[data-haze-shape]");
    const fills = await shapes.locator("g > *").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("fill")));
    expect(fills, size).toEqual(colours[size]);
    await expect(shapes.first().locator("feGaussianBlur"), size).toHaveAttribute("stdDeviation", "34");
    const grain = haze(page, size).locator("> *").last();
    await expect(grain, size).toHaveCSS("background-image", /feTurbulence/);
    await expect(grain, size).toHaveCSS("opacity", "0.1");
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
    expect(found, size).toHaveLength(SHAPES[size]);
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

test("stops drawing while the page is hidden and carries on when it returns", async ({ page }) => {
  await expect.poll(() => states(page, "top")).toEqual(Array(4).fill("running"));

  await setHidden(page, true);
  for (const size of SIZES) await expect.poll(() => states(page, size), { message: size }).toEqual(Array(SHAPES[size]).fill("paused"));

  await setHidden(page, false);
  for (const size of SIZES) await expect.poll(() => states(page, size), { message: size }).toEqual(Array(SHAPES[size]).fill("running"));
});

test("text stays readable over the drifting haze", async ({ page }) => {
  test.slow();
  for (const size of SIZES) {
    await expectReadableOverHaze(page.getByTestId(`haze-${size}`), size);
  }
});
