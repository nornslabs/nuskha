import { expect, type Locator } from "@playwright/test";
import sharp from "sharp";

// Where each text sits and what colour it is.
const textBoxes = (screen: Locator) =>
  screen.evaluate((element) => {
    const origin = element.getBoundingClientRect();
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const boxes = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      // Text on its own opaque control (white, black or a switch's bar) is not over the haze.
      if (node.parentElement!.closest(".bg-card, .bg-ink, .bg-dot-empty")) continue;
      // Nor is text that is only read out.
      const readOut = node.parentElement!.closest(".sr-only");
      if (readOut && getComputedStyle(readOut).position === "absolute") continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const style = getComputedStyle(node.parentElement!);
      const channels = style.color.match(/[\d.]+/g)!.slice(0, 3).map(Number);
      const size = parseFloat(style.fontSize);
      for (const rect of range.getClientRects()) {
        boxes.push({
          text: node.textContent!,
          // A mixed colour is written from 0 to 1.
          colour: style.color.startsWith("color(srgb ") ? channels.map((c) => c * 255) : channels,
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

type TextBox = Awaited<ReturnType<typeof textBoxes>>[number];

const luminance = (rgb: ArrayLike<number>) =>
  [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
    const c = rgb[i] / 255;
    return sum + weight * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  }, 0);

const contrast = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

/** The text is hidden by now: what is left in the picture is what it was drawn on. */
async function expectReadable(screen: Locator, boxes: TextBox[], describe: (text: string) => string) {
  const picture = await screen.screenshot({ scale: "css", animations: "allow" });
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
    expect(lowest, describe(text)).toBeGreaterThanOrEqual(needed);
  }
}

// Moments across the loops, which have different lengths and so combine every way.
const MOMENTS = [0, 4500, 5500, 6500, 20000, 31000, 47000];

/** R2.5: every line of text in `screen` stays readable while the haze behind it drifts. */
export async function expectReadableOverHaze(screen: Locator, name: string) {
  await screen.scrollIntoViewIfNeeded();
  const boxes = await textBoxes(screen);
  // Only what is painted behind the text is wanted in the pictures.
  await screen.evaluate((element) =>
    element.querySelectorAll<HTMLElement>("h1, h1 span, h2, li, p, span, button").forEach((t) => (t.style.color = "transparent")),
  );

  for (const moment of MOMENTS) {
    await screen.locator("[data-haze]").evaluate((element, time) => {
      for (const animation of element.getAnimations({ subtree: true })) {
        animation.pause();
        animation.currentTime = time;
      }
    }, moment);
    await expectReadable(screen, boxes, (text) => `${name} "${text}" at ${moment} ms`);
  }
}

/** The same for the landing page, whose glow is still and whose text is all on one page. */
export async function expectReadableOnLanding(page: Locator, name: string) {
  // Text with no size of its own, like the space between two blocks, is not drawn.
  const boxes = (await textBoxes(page)).filter(({ text, width }) => text.trim() && width > 0);
  // Hides only the letters. Everything painted behind them stays.
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.textContent = "* { -webkit-text-fill-color: transparent !important }";
    document.head.append(style);
  });
  await expectReadable(page, boxes, (text) => `${name} "${text}"`);
}
