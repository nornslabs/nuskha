import { expect, test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";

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

// Where each text sits and what colour it is.
const textBoxes = (screen: Locator) =>
  screen.evaluate((element) => {
    const origin = element.getBoundingClientRect();
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const boxes = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(node);
      const style = getComputedStyle(node.parentElement!);
      const size = parseFloat(style.fontSize);
      for (const rect of range.getClientRects()) {
        boxes.push({
          text: node.textContent!,
          colour: style.color.match(/[\d.]+/g)!.slice(0, 3).map(Number),
          needed: size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5,
          left: rect.x - origin.x,
          top: rect.y - origin.y,
          width: rect.width,
          height: rect.height,
        });
      }
    }
    return boxes;
  });

const luminance = (rgb: ArrayLike<number>) =>
  [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
    const c = rgb[i] / 255;
    return sum + weight * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  }, 0);

const contrast = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

// Moments across the loops, which have different lengths and so combine every way.
const MOMENTS = [0, 4500, 5500, 6500, 20000, 31000, 47000];

test("text stays readable over the drifting haze", async ({ page }) => {
  test.slow();
  for (const size of SIZES) {
    const screen = page.getByTestId(`haze-${size}`);
    await screen.scrollIntoViewIfNeeded();
    const boxes = await textBoxes(screen);
    // Only what is painted behind the text is wanted in the pictures.
    await screen.evaluate((element) => element.querySelectorAll<HTMLElement>("p, span").forEach((t) => (t.style.color = "transparent")));

    for (const moment of MOMENTS) {
      await haze(page, size).evaluate((element, time) => {
        for (const animation of element.getAnimations({ subtree: true })) {
          animation.pause();
          animation.currentTime = time;
        }
      }, moment);
      const picture = await screen.screenshot({ scale: "css" });
      for (const { text, colour, needed, ...box } of boxes) {
        const region = {
          left: Math.floor(box.left),
          top: Math.floor(box.top),
          width: Math.ceil(box.width),
          height: Math.ceil(box.height),
        };
        const pixels = await sharp(picture).extract(region).removeAlpha().raw().toBuffer();
        let lowest = Infinity;
        for (let i = 0; i < pixels.length; i += 3) lowest = Math.min(lowest, contrast(colour, pixels.subarray(i, i + 3)));
        expect(lowest, `${size} "${text}" at ${moment} ms`).toBeGreaterThanOrEqual(needed);
      }
    }
  }
});
