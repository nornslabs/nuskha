import { expect, test, type Locator, type Page } from "@playwright/test";
import { setHidden } from "./page-hidden";

// What is drawn is read back from the pixels. The clock is paused, so frames
// only happen when a test runs it forward.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      this.canvas.dataset.frames = String(Number(this.canvas.dataset.frames ?? 0) + 1);
      clear.apply(this, args);
    };
  });
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
});

const capsuleButton = (page: Page) => page.getByRole("button", { name: "Spin the capsule" });
const capsuleCanvas = (page: Page) => capsuleButton(page).locator("canvas");
const waveCanvas = (page: Page) => page.getByRole("img", { name: "Voice wave" });

const frames = (canvas: Locator) => canvas.evaluate((element) => Number(element.dataset.frames ?? 0));
const picture = (canvas: Locator) => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());

async function open(page: Page, canvas: (page: Page) => Locator) {
  await page.goto("/parts");
  await drawn(page, canvas);
}

async function drawn(page: Page, canvas: (page: Page) => Locator) {
  await canvas(page).scrollIntoViewIfNeeded();
  // Visibility is reported by the browser in real time, not by the paused clock,
  // so step the clock until the first frames are in.
  await expect
    .poll(async () => {
      await page.clock.runFor(16);
      return frames(canvas(page));
    })
    .toBeGreaterThanOrEqual(2);
}

/** The direction from the black half to the white half, in degrees; -45 is up and right. */
function capsuleAngle(canvas: Locator) {
  return canvas.evaluate((element: HTMLCanvasElement) => {
    const { width, height } = element;
    const { data } = element.getContext("2d")!.getImageData(0, 0, width, height);
    const black = { x: 0, y: 0, n: 0 };
    const white = { x: 0, y: 0, n: 0 };
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 250) continue; // the faint grid and dot edges
      const half = data[i] < 60 ? black : data[i] > 240 && data[i + 1] > 240 ? white : null;
      if (!half) continue;
      half.x += (i / 4) % width;
      half.y += Math.floor(i / 4 / width);
      half.n += 1;
    }
    return (Math.atan2(white.y / white.n - black.y / black.n, white.x / white.n - black.x / black.n) * 180) / Math.PI;
  });
}

/** Solid black pixels, as positions in the canvas. */
function blackPixels(canvas: Locator) {
  return canvas.evaluate((element: HTMLCanvasElement) => {
    const { data } = element.getContext("2d")!.getImageData(0, 0, element.width, element.height);
    const found: number[] = [];
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 250 && data[i] < 60) found.push(i / 4);
    return found;
  });
}

const turnFrom = (degrees: number, from: number) => Math.abs(((degrees - from + 540) % 360) - 180);
const REST_ANGLE = -45;
const SPIN_HALF_MS = 450;
const SPIN_SETTLE_MS = 5000;

test("the capsule's dots appear within 1.6 s", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, capsuleCanvas);
  const finished = (await blackPixels(capsuleCanvas(page))).length;
  const shown = async () => (await blackPixels(capsuleCanvas(page))).length / finished;

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  await drawn(page, capsuleCanvas);
  expect(await shown()).toBeLessThan(0.5);

  await page.clock.runFor(1600);
  expect(await shown()).toBeGreaterThan(0.8);
});

test("the gathered capsule floats and tilts", async ({ page }) => {
  await open(page, capsuleCanvas);
  await page.clock.runFor(1700);
  const seen = new Set<string>();
  const angles: number[] = [];

  for (let i = 0; i < 6; i += 1) {
    await page.clock.runFor(700);
    seen.add(await picture(capsuleCanvas(page)));
    angles.push(await capsuleAngle(capsuleCanvas(page)));
  }

  expect(seen.size).toBe(6);
  expect(Math.max(...angles) - Math.min(...angles)).toBeGreaterThan(2);
  for (const angle of angles) expect(turnFrom(angle, REST_ANGLE)).toBeLessThan(14);
});

test("dots under the pointer grow and move away, then settle back", async ({ page }) => {
  await open(page, capsuleCanvas);
  await page.clock.runFor(1700);
  const canvas = capsuleCanvas(page);
  const box = (await canvas.boundingBox())!;
  const black = async () => (await blackPixels(canvas)).length;
  const before = await black();

  // Well inside the black half.
  await page.mouse.move(box.x + box.width * 0.34, box.y + box.height * 0.66);
  await page.clock.runFor(100);
  expect(await black()).toBeGreaterThan(before * 1.05);

  await page.mouse.move(0, 0);
  await page.clock.runFor(100);
  expect(await black()).toBeLessThan(before * 1.05);
});

test("a tap spins the capsule once", async ({ page }) => {
  await open(page, capsuleCanvas);
  await page.clock.runFor(1700);

  await capsuleButton(page).click();
  await page.mouse.move(0, 0);
  await page.clock.runFor(SPIN_HALF_MS);
  expect(turnFrom(await capsuleAngle(capsuleCanvas(page)), REST_ANGLE)).toBeGreaterThan(90);

  await page.clock.runFor(SPIN_SETTLE_MS);
  expect(turnFrom(await capsuleAngle(capsuleCanvas(page)), REST_ANGLE)).toBeLessThan(20);
});

test("the capsule can be spun by keyboard, with a focus ring", async ({ page }) => {
  await open(page, capsuleCanvas);
  await page.clock.runFor(1700);
  const button = capsuleButton(page);
  await button.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");

  await expect(button).toBeFocused();
  await expect(button).toHaveCSS("outline-style", "solid");
  await expect(button).toHaveCSS("outline-width", "3px");

  for (const key of ["Enter", "Space"]) {
    await page.keyboard.press(key);
    await page.clock.runFor(SPIN_HALF_MS);
    expect(turnFrom(await capsuleAngle(capsuleCanvas(page)), REST_ANGLE), key).toBeGreaterThan(90);
    await page.clock.runFor(SPIN_SETTLE_MS);
  }
});

test("the voice wave moves", async ({ page }) => {
  await open(page, waveCanvas);
  const seen = new Set<string>();

  for (let i = 0; i < 4; i += 1) {
    await page.clock.runFor(300);
    seen.add(await picture(waveCanvas(page)));
  }

  expect(seen.size).toBe(4);
});

test("with reduced motion the capsule is finished at once and stays still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, capsuleCanvas);
  const finished = await picture(capsuleCanvas(page));
  expect(turnFrom(await capsuleAngle(capsuleCanvas(page)), REST_ANGLE)).toBeLessThan(10);

  await capsuleButton(page).hover();
  await capsuleButton(page).click();
  await page.clock.runFor(2000);

  expect(await picture(capsuleCanvas(page))).toBe(finished);
});

test("with reduced motion the voice wave is drawn and stays still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, waveCanvas);
  const finished = await picture(waveCanvas(page));
  const blank = await waveCanvas(page).evaluate((element: HTMLCanvasElement) => {
    const empty = document.createElement("canvas");
    [empty.width, empty.height] = [element.width, element.height];
    return empty.toDataURL();
  });
  expect(finished).not.toBe(blank);

  await page.clock.runFor(2000);

  expect(await picture(waveCanvas(page))).toBe(finished);
});

for (const [name, canvas] of [["capsule", capsuleCanvas], ["voice wave", waveCanvas]] as const) {
  test(`the ${name} stops drawing while hidden and starts again`, async ({ page }) => {
    await open(page, canvas);
    const drawsWhileRunning = async () => {
      const before = await frames(canvas(page));
      await page.clock.runFor(500);
      return (await frames(canvas(page))) - before;
    };
    expect(await drawsWhileRunning()).toBeGreaterThan(5);

    // The page is in the background.
    await setHidden(page, true);
    expect(await drawsWhileRunning()).toBe(0);
    await setHidden(page, false);
    expect(await drawsWhileRunning()).toBeGreaterThan(5);

    // Scrolled out of sight.
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(drawsWhileRunning).toBe(0);
    await canvas(page).scrollIntoViewIfNeeded();
    await expect.poll(drawsWhileRunning).toBeGreaterThan(5);
  });
}
