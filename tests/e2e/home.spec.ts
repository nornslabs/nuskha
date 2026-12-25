import { expect, test, type Page } from "@playwright/test";
import { expectReadableOverHaze } from "./contrast";

// Expected wording and timings are copied from the design and specs, never read back from the app.
test("home shows the header, capsule, headline, buttons and message box", async ({ page }) => {
  await page.goto("/app");

  const header = page.getByRole("banner");
  await expect(header).toContainText("Nuskha");
  for (const name of ["Menu", "Language: English", "New prescription"]) {
    await expect(header.getByRole("button", { name })).toBeVisible();
  }
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your prescription, explained");
  for (const name of ["Spin the capsule", "Take photo", "Upload", "Add", "Speak"]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await expect(page.getByRole("textbox", { name: "Ask about your prescription" })).toBeVisible();
});

test("the message box is the design's height, with 44 px buttons", async ({ page }) => {
  await page.goto("/app");

  const box = await page.locator("form").boundingBox();
  const mic = await page.getByRole("button", { name: "Speak" }).boundingBox();
  expect(box!.height).toBe(54);
  expect(mic!.height).toBe(44);
});

const RISING = ["heading", "Take photo", "Upload"] as const;

const rising = (page: Page, name: (typeof RISING)[number]) =>
  (name === "heading" ? page.getByRole("heading", { level: 1 }) : page.getByRole("button", { name })).evaluate(
    (element) =>
      element
        .getAnimations()
        .filter((animation) => animation instanceof CSSAnimation)
        .map((animation) => {
          const effect = animation.effect as KeyframeEffect;
          const meta = ["offset", "computedOffset", "easing", "composite"];
          return {
            duration: effect.getTiming().duration,
            delay: effect.getTiming().delay as number,
            properties: effect.getKeyframes().flatMap((frame) => Object.keys(frame).filter((k) => !meta.includes(k))),
          };
        }),
  );

test("the headline and buttons rise in turn, ready to use straight away", async ({ page }) => {
  // Hold every animation at its first frame, so none can finish before it is read.
  await page.addInitScript(() =>
    document.addEventListener("animationstart", (event) =>
      (event.target as Element).getAnimations().forEach((animation) => animation.pause()),
    ),
  );
  await page.goto("/app");

  const delays = [];
  for (const name of RISING) {
    const [rise, ...others] = await rising(page, name);
    expect(others, name).toEqual([]);
    expect(rise.duration, name).toBe(700);
    for (const property of rise.properties) expect(["translate", "opacity"], name).toContain(property);
    delays.push(rise.delay);
  }
  expect(delays[0]).toBeLessThan(delays[1]);
  expect(delays[1]).toBeLessThan(delays[2]);
  // R2.3: nobody waits long for the last button.
  expect(delays[2]).toBeLessThanOrEqual(300);
});

test("with reduced motion the headline and buttons are already in place", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/app");

  for (const name of RISING) await expect.poll(() => rising(page, name), { message: name }).toEqual([]);
});

// A mid-range phone with the browser bars showing, and the screen the design was drawn on.
const PHONES = [
  { width: 360, height: 640 },
  { width: 360, height: 780 },
  { width: 390, height: 844 },
];

for (const textSize of ["small", "medium", "large"]) {
  for (const viewport of PHONES) {
    test(`${textSize} text fits and reads at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      test.slow();
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/app");
      // The screen is drawn once the phone is read; measure it after it has risen.
      for (const name of RISING) await expect.poll(() => rising(page, name), { message: name }).toEqual([]);
      await page.evaluate((size) => (document.documentElement.dataset.textSize = size), textSize);
      // Let the new size take: with reduced motion even a transition needs a frame or two.
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        await Promise.all(document.getAnimations().filter((a) => !(a.effect?.getTiming().iterations === Infinity)).map((a) => a.finished));
      });
      // Nothing runs off the side.
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
      // Each part starts below the one before it.
      const inOrder = [
        page.getByRole("banner"),
        page.getByRole("button", { name: "Spin the capsule" }),
        page.getByRole("heading", { level: 1 }),
        page.getByRole("button", { name: "Take photo" }),
        page.getByRole("contentinfo"),
      ];
      let bottom = 0;
      for (const part of inOrder) {
        const box = (await part.boundingBox())!;
        expect(box.y).toBeGreaterThanOrEqual(bottom);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
        bottom = box.y + box.height;
      }
      // R2.5. The buttons and message box have their own solid backgrounds.
      await expectReadableOverHaze(page.locator("[data-haze]").locator(".."), `${textSize} ${viewport.width}`);
    });
  }
}
