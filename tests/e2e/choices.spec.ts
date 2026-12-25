import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/parts");
});

const GROUPS = [
  { testId: "chips-default", name: "Whose prescription is this?", first: "Mom", second: "Dad" },
  { testId: "switch-default", name: "Speaking speed", first: "Normal", second: "Fast" },
];

const tick = (page: Page, testId: string, value: string) =>
  page.getByTestId(testId).locator("label", { hasText: value }).locator("svg");

for (const { testId, name, first, second } of GROUPS) {
  test(`${testId}: one value is picked by touch, announced and shown by more than colour`, async ({ page }) => {
    const group = page.getByTestId(testId).getByRole("radiogroup", { name });
    await expect(group.getByRole("radio", { name: first })).toBeChecked();
    await expect(tick(page, testId, first)).toBeVisible();
    await expect(tick(page, testId, second)).toBeHidden();

    await group.getByRole("radio", { name: second }).tap();

    await expect(group.getByRole("radio", { name: second })).toBeChecked();
    await expect(group.getByRole("radio", { checked: true })).toHaveCount(1);
    await expect(tick(page, testId, second)).toBeVisible();
    await expect(tick(page, testId, first)).toBeHidden();
  });

  test(`${testId}: arrow keys pick a value and the focus ring follows`, async ({ page }) => {
    const group = page.getByTestId(testId).getByRole("radiogroup", { name });
    await group.getByRole("radio", { name: first }).focus();

    await page.keyboard.press("ArrowRight");

    const picked = group.getByRole("radio", { name: second });
    await expect(picked).toBeFocused();
    await expect(picked).toBeChecked();
    await expect(picked).toHaveCSS("outline-style", "solid");
    await expect(picked).toHaveCSS("outline-width", "3px");
  });
}

const sheet = (page: Page) => page.getByRole("dialog", { name: "Send to family" });
const opener = (page: Page) => page.getByRole("button", { name: "Open sheet" });

async function openSheet(page: Page) {
  await opener(page).focus();
  await page.keyboard.press("Enter");
  await expect(sheet(page)).toBeVisible();
}

test("the sheet holds keyboard focus, closes on Escape and returns focus", async ({ page }) => {
  await openSheet(page);

  // Tabbing may visit the browser's own bar (body), but never the page behind.
  for (let i = 0; i < 10; i += 1) {
    await page.keyboard.press(i < 5 ? "Tab" : "Shift+Tab");
    const outside = await page.evaluate(
      () => document.activeElement !== document.body && !document.activeElement?.closest("dialog"),
    );
    expect(outside).toBe(false);
  }

  await page.keyboard.press("Escape");

  await expect(sheet(page)).toBeHidden();
  await expect(opener(page)).toBeFocused();
});

test("the sheet closes with its button and can be opened again", async ({ page }) => {
  await openSheet(page);
  await sheet(page).getByRole("button", { name: "Close" }).tap();
  await expect(sheet(page)).toBeHidden();
  await expect(opener(page)).toBeFocused();

  await openSheet(page);
});

test("the sheet slides up from the bottom of a phone", async ({ page }) => {
  await openSheet(page);
  await expect(sheet(page)).toHaveCSS("animation-name", /slide/);
  await expect(sheet(page)).toHaveCSS("animation-duration", "0.55s");
  const { width, height } = page.viewportSize()!;
  await expect.poll(async () => {
    const box = (await sheet(page).boundingBox())!;
    return [Math.round(box.x), Math.round(box.width), Math.round(box.y + box.height)];
  }).toEqual([0, width, height]);
});

test("the sheet is centred on larger screens, without sliding", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  await openSheet(page);

  await expect(sheet(page)).toHaveCSS("animation-name", "none");
  const box = (await sheet(page).boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - 500)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.y + box.height / 2 - 400)).toBeLessThanOrEqual(1);
});

test("with reduced motion the sheet appears without sliding", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openSheet(page);

  await expect(sheet(page)).toHaveCSS("animation-name", "none");
  const box = (await sheet(page).boundingBox())!;
  expect(Math.round(box.y + box.height)).toBe(page.viewportSize()!.height);
});

test("chips, switch and sheet fit a 360 wide phone at Large text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.getByRole("button", { name: "Large", exact: true }).click();

  const overflows = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('[role="radiogroup"] label, dialog[open], dialog[open] *')]
        .filter((element) => {
          const box = element.getBoundingClientRect();
          return box.width > 0 && (box.left < 0 || box.right > 360 || element.scrollWidth > element.clientWidth + 1);
        })
        .map((element) => element.textContent),
    );
  expect(await overflows()).toEqual([]);

  await openSheet(page);
  expect(await overflows()).toEqual([]);
  // Taller content scrolls inside the sheet; the last control can still be reached.
  await sheet(page).getByRole("button", { name: "Download audio" }).tap();
});
