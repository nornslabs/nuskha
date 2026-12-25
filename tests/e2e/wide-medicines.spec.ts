import { expect, test, type Locator, type Page } from "@playwright/test";
import { openExplanation, sounding } from "./explained";
import { fakeMicrophone } from "./microphone";

// The tablet picture's size.
const TABLET = { width: 834, height: 1112 };
test.use({ viewport: TABLET });

const COLUMN = 680;
/** The prescription panel beside the chat, from 1100. */
const panelAt = (width: number) => (width >= 1100 ? 336 : 0);
const boxOf = async (locator: Locator) => (await locator.boundingBox())!;
const menu = (page: Page) => page.getByRole("navigation", { name: "Menu" });

/** The content and the foot with the message box are one column, centred beside the side menu. */
async function expectColumn(page: Page, width: number) {
  // The panel is drawn after the resize, not during it, so wait for it before measuring.
  await expect(page.getByRole("complementary")).toHaveCount(panelAt(width) ? 1 : 0);
  const side = await boxOf(menu(page).locator(".."));
  const area = width - side.width - panelAt(width);
  const main = Math.min(COLUMN, area);
  expect((await boxOf(page.locator("footer"))).width).toBe(area);
  // The foot's band is full width; what is in it keeps to the column, less the padding.
  const parts = [
    { locator: page.getByRole("main"), wide: main },
    { locator: page.locator("footer > div"), wide: main - 24 },
  ];
  for (const { locator, wide } of parts) {
    const column = await boxOf(locator);
    expect(column.width).toBe(wide);
    expect(column.x - side.width).toBeCloseTo(side.width + area - (column.x + column.width), 0);
  }
}

test("the chat column is never wider than 680, on the medicines and on the answers", async ({ page }) => {
  await openExplanation(page);
  await page.route("**/api/ask", (route) =>
    route.fulfill({ json: { kind: "answer", text: "Take it for 5 days.", sources: [], language: "en-IN", audio: null } }),
  );

  for (const width of [834, 1100, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    await expectColumn(page, width);
  }

  await page.getByRole("textbox").fill("How many days?");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Take it for 5 days.")).toBeVisible();
  await expectColumn(page, 1920);
});

const SHEETS = [
  { name: "one medicine", open: (page: Page) => page.getByRole("button", { name: /^Aspirin/ }).click() },
  { name: "send to family", open: (page: Page) => page.getByRole("button", { name: "Send to family" }).click() },
  { name: "language", open: (page: Page) => page.getByRole("button", { name: /^Language:/ }).click() },
];

// Wider than the 28.75rem a centred sheet may be.
const CENTRED = 460;

for (const sheet of SHEETS) {
  test(`the ${sheet.name} sheet slides up under 720 and is centred from 720`, async ({ page }) => {
    await page.setViewportSize({ width: 719, height: 1000 });
    await openExplanation(page);
    await sheet.open(page);
    const dialog = page.getByRole("dialog");

    await expect(dialog).toHaveCSS("animation-name", /slide/);
    await expect.poll(async () => (await boxOf(dialog)).width).toBe(719);
    await expect.poll(async () => { const box = await boxOf(dialog); return box.y + box.height; }).toBe(1000);

    await page.setViewportSize({ width: 720, height: 1000 });
    await expect(dialog).toHaveCSS("animation-name", "none");
    const box = await boxOf(dialog);
    expect(box.width).toBe(CENTRED);
    expect(box.x).toBeCloseTo((720 - CENTRED) / 2, 0);
    expect(box.y).toBeCloseTo((1000 - box.height) / 2, 0);
  });
}

const ROTATED = { width: 1112, height: 834 };
const PHONE = { width: 390, height: 844 };

test("an open sheet and a typed message survive resizing and rotating", async ({ page }) => {
  await openExplanation(page);
  const message = page.locator("footer textarea");
  await message.fill("Is this before food?");
  await page.getByRole("button", { name: /^Aspirin/ }).click();

  for (const size of [PHONE, ROTATED, TABLET]) {
    await page.setViewportSize(size);
    await expect(page.getByRole("dialog").getByRole("button", { name: "Hear this medicine" })).toBeVisible();
    await expect(message).toHaveValue("Is this before food?");
  }

  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("heading", { name: "Aspirin 75 mg" })).toBeVisible();
  await expect(message).toHaveValue("Is this before food?");
});

test("a recording in progress survives resizing and rotating, and is then sent", async ({ page }) => {
  const mic = await fakeMicrophone(page);
  await openExplanation(page);
  await page.route("**/api/ask", (route) =>
    route.fulfill({
      json: route.request().headers()["content-type"].startsWith("multipart/form-data")
        ? { transcript: "How many days?" }
        : { kind: "answer", text: "Take it for 5 days.", sources: [], language: "en-IN", audio: null },
    }),
  );
  await page.clock.install();
  await page.getByRole("button", { name: "Speak" }).click();
  await page.clock.runFor(3_000);

  for (const size of [PHONE, ROTATED, TABLET]) {
    await page.setViewportSize(size);
    await expect(page.getByRole("heading", { level: 1, name: /Listening/ })).toBeVisible();
    expect(await mic.open()).toBe(1);
  }

  // Still the same recording: the timer did not start again.
  await page.clock.runFor(2_000);
  await expect(page.getByRole("timer")).toHaveText("0:05");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Take it for 5 days.")).toBeVisible();
});

test("a medicine opens, plays and closes by keyboard, with visible focus", async ({ page }) => {
  await openExplanation(page, { clipMs: null });
  const card = page.getByRole("button", { name: /^Aspirin/ });
  const dialog = page.getByRole("dialog");

  await card.focus();
  await page.keyboard.press("Enter");
  for (const name of ["Close", "Hear this medicine"]) {
    const button = dialog.getByRole("button", { name });
    if (!(await button.evaluate((node) => node === document.activeElement))) await page.keyboard.press("Tab");
    await expect(button).toBeFocused();
    await expect(button).toHaveCSS("outline-style", "solid");
  }
  await page.keyboard.press("Enter");
  await expect.poll(() => sounding(page)).toBe(1);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(card).toBeFocused();
  await expect.poll(() => sounding(page)).toBe(0);
});

for (const width of [720, 834, 1100, 1920]) {
  test(`medicines and sheets do not scroll sideways at ${width} wide with large text`, async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("nuskha.text-size.v1", "large"));
    await page.setViewportSize({ width, height: 800 });
    await openExplanation(page);
    const sideways = () => page.evaluate(() => document.documentElement.scrollWidth);
    expect(await sideways()).toBe(width);

    for (const sheet of SHEETS) {
      await sheet.open(page);
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      expect(await dialog.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);
      expect(await sideways()).toBe(width);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    }
  });
}
