import { expect, test, type Locator, type Page } from "@playwright/test";
import { TEXT } from "../../lib/text";
import { expectReadableOverHaze } from "./contrast";
import { explanation, id, openExplanation } from "./explained";
import { fakeMicrophone } from "./microphone";

// The sizes of the tablet and large-screen pictures.
const TABLET = { width: 834, height: 1112 };
const LARGE = { width: 1440, height: 900 };

/** A test menu entry, with what is its picture and what heads its words. */
type Screen = { entry: string; headline: string; picture: (page: Page) => Locator };

const statusPicture = (page: Page) => page.locator("[data-status-picture] > *");

const SCREENS: Screen[] = [
  { entry: "Language", headline: TEXT.language.question, picture: (p) => p.getByRole("button", { name: TEXT.home.capsule }) },
  { entry: "Check the photo", headline: TEXT.checkPhoto.question, picture: (p) => p.locator("[data-photo]") },
  { entry: "Reading", headline: TEXT.reading.title, picture: (p) => p.locator("[data-reading-photo]") },
  { entry: "Camera refused", headline: TEXT.checkPhoto.cameraOff.headline, picture: statusPicture },
  { entry: "Not a prescription", headline: "This looks like a pharmacy bill", picture: statusPicture },
  { entry: "Microphone off", headline: TEXT.status.micOff.headline, picture: statusPicture },
  { entry: "Offline", headline: TEXT.status.offline.headline, picture: statusPicture },
  { entry: "Install", headline: "Keep Nuskha on this", picture: statusPicture },
  { entry: "Upload failed", headline: TEXT.errors.screens["upload-failed"].headline, picture: statusPicture },
  { entry: "Reading took too long", headline: TEXT.errors.screens["slow-reading"].headline, picture: statusPicture },
  { entry: "Something went wrong", headline: TEXT.errors.screens["went-wrong"].headline, picture: statusPicture },
];

async function openState(page: Page, entry: string) {
  // Away first: going to the address it is already at keeps the screen that was open.
  await page.goto("about:blank");
  await page.goto("/app/test");
  // The side menu has buttons of the same names.
  await page.getByRole("main").getByRole("button", { name: entry, exact: true }).click();
}

const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const box = async (found: Locator) => (await found.boundingBox())!;
const language = (page: Page) => page.getByRole("button", { name: "Language: English" });
const noSidewaysScroll = async (page: Page, width: number) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

/** What every wider screen has in place of the phone's app name and Back. */
async function expectWideHeader(page: Page, width: number) {
  await expect(language(page)).toBeVisible();
  const corner = await box(language(page));
  expect(width - (corner.x + corner.width)).toBeLessThanOrEqual(32);
  expect(corner.y).toBeLessThanOrEqual(32);
  await expect(page.getByRole("button", { name: "Back" })).toBeHidden();
  await expect(page.getByText(TEXT.appName, { exact: true }).filter({ visible: true })).toHaveCount(1);
  await noSidewaysScroll(page, width);
}

for (const screen of SCREENS) {
  test(`${screen.entry}: picture over the words on a tablet, words on the left when large`, async ({ page }) => {
    await page.setViewportSize(TABLET);
    await openState(page, screen.entry);
    const title = heading(page, screen.headline).or(page.getByRole("heading", { level: 1 })).first();
    await expect(title).toContainText(screen.headline);
    await expectWideHeader(page, TABLET.width);

    const tabletPicture = await box(screen.picture(page));
    const tabletTitle = await box(title);
    expect(tabletPicture.y + tabletPicture.height).toBeLessThanOrEqual(tabletTitle.y);
    // The words keep to a column in the middle of what the side menu leaves.
    const menu = 236;
    expect(tabletTitle.width).toBeLessThanOrEqual(440);
    expect(Math.abs(tabletTitle.x + tabletTitle.width / 2 - (menu + TABLET.width) / 2)).toBeLessThanOrEqual(2);
    // Picture and words are in the middle of the height together, not spread over it.
    expect(tabletTitle.y - (tabletPicture.y + tabletPicture.height)).toBeLessThanOrEqual(96);

    await page.setViewportSize(LARGE);
    await expectWideHeader(page, LARGE.width);
    const largeTitle = await box(title);
    expect((await box(screen.picture(page))).x).toBeGreaterThanOrEqual(largeTitle.x + largeTitle.width);
  });
}

test("Settings has its heading and one card in the middle", async ({ page }) => {
  for (const size of [TABLET, LARGE]) {
    await page.setViewportSize(size);
    await openState(page, "Settings");
    const title = heading(page, TEXT.settings.title);
    await expect(title).toBeInViewport();
    expect((await box(title)).height).toBeGreaterThan(30);
    await expectWideHeader(page, size.width);

    const card = page.locator("[data-card]");
    const found = await box(card);
    const menu = size === TABLET ? 236 : 272;
    expect(found.width).toBeLessThanOrEqual(562);
    expect(Math.abs(found.x + found.width / 2 - (menu + size.width) / 2)).toBeLessThanOrEqual(2);
    await expect(card.getByRole("button", { name: TEXT.settings.deleteEverything })).toBeVisible();
  }
});

test("Privacy keeps the promises and Delete all in a card, with the safety line under it", async ({ page }) => {
  for (const size of [TABLET, LARGE]) {
    await page.setViewportSize(size);
    await openState(page, "Privacy and safety");
    await expectWideHeader(page, size.width);

    const card = page.locator("[data-card]");
    await expect(card.getByRole("listitem")).toHaveCount(4);
    await expect(card.getByRole("button", { name: TEXT.privacy.deleteAll })).toBeVisible();
    const found = await box(card);
    expect(found.width).toBeLessThanOrEqual(562);
    expect((await box(page.getByText(TEXT.safetyLine))).y).toBeGreaterThanOrEqual(found.y + found.height);
  }
});

test("Ask by voice has its words and controls in the middle", async ({ page }) => {
  await fakeMicrophone(page);
  for (const size of [TABLET, LARGE]) {
    await page.setViewportSize(size);
    await openState(page, "Ask by voice");
    const title = heading(page, "Listening in English");
    await expect(title).toBeVisible();
    await expectWideHeader(page, size.width);

    const menu = size === TABLET ? 236 : 272;
    const middle = (menu + size.width) / 2;
    expect((await box(title)).height).toBeLessThan(80);
    for (const part of [page.getByRole("status"), page.getByRole("timer"), page.getByRole("img", { name: TEXT.voice.level })]) {
      const found = await box(part);
      expect(Math.abs(found.x + found.width / 2 - middle)).toBeLessThanOrEqual(2);
    }
    const cancel = await box(page.getByRole("button", { name: TEXT.voice.cancel }));
    const send = await box(page.getByRole("button", { name: TEXT.conversation.send }));
    expect(send.x + send.width - cancel.x).toBeLessThanOrEqual(345);
  }
});

test("Send to family and the read-anyway sheet open from the test menu at any width", async ({ page }) => {
  for (const size of [TABLET, LARGE]) {
    await page.setViewportSize(size);
    await openState(page, "Send to family");
    await expect(page.getByRole("dialog")).toBeVisible();
    await openState(page, "Not a prescription: read anyway");
    await expect(page.getByRole("button", { name: TEXT.app.confirmAndRead })).toBeVisible();
  }
});

test("the install offer names the device", async ({ page }) => {
  await page.setViewportSize(TABLET);
  await openState(page, "Install");
  await expect(heading(page, "Keep Nuskha on this tablet")).toBeVisible();
  await expect(page.getByText("It opens in its own window, and your saved prescriptions play without internet.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Install", exact: true })).toBeVisible();

  await page.setViewportSize(LARGE);
  await expect(heading(page, "Keep Nuskha on this computer")).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(heading(page, "Keep Nuskha on your phone")).toBeVisible();
});

test("a phone keeps Back and the app name, and has no language button on these screens", async ({ page }) => {
  await openState(page, "Offline");
  await expect(page.getByRole("button", { name: "Back" })).toBeVisible();
  await expect(language(page)).toHaveCount(0);

  await openState(page, "Reading");
  await expect(page.getByText(TEXT.appName, { exact: true })).toBeVisible();
  await expect(language(page)).toHaveCount(0);
});

test("the language button works by keyboard, with visible focus", async ({ page }) => {
  await page.setViewportSize(TABLET);
  await openState(page, "Offline");
  await language(page).focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(language(page)).toBeFocused();
  await expect(language(page)).toHaveCSS("outline-style", "solid");

  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(heading(page, TEXT.status.offline.headline)).toBeVisible();
});

test("on the Language screen the corner button and the chips are one choice", async ({ page }) => {
  await page.setViewportSize(TABLET);
  await openState(page, "Language");
  await page.getByRole("radio", { name: /^Hindi/ }).check();
  await expect(page.getByRole("button", { name: `Language: ${TEXT.app.languages["hi-IN"]}` })).toBeVisible();
});

test("changing the language on a wider screen keeps the screen it was changed on", async ({ page }) => {
  await page.setViewportSize(TABLET);
  await openState(page, "Offline");
  await language(page).click();
  await page.getByRole("dialog").getByRole("radio", { name: TEXT.app.languages["hi-IN"] }).check();
  await page.keyboard.press("Escape");

  await expect(page.getByRole("button", { name: `Language: ${TEXT.app.languages["hi-IN"]}` })).toBeVisible();
  await expect(heading(page, TEXT.status.offline.headline)).toBeVisible();
});

test("changing the language while asking by voice leaves no sheet over the reading", async ({ page }) => {
  await fakeMicrophone(page);
  await page.setViewportSize(TABLET);
  await openExplanation(page);
  // As slow as a real one, so Reading shows while it is written.
  await page.route(`**/api/scan/${id}/explain`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.fulfill({ json: { ...explanation, language: "hi-IN" } });
  });
  await page.getByRole("button", { name: TEXT.conversation.speak }).click();
  await expect(page.getByRole("timer")).toBeVisible();

  await language(page).click();
  await page.getByRole("dialog").getByRole("radio", { name: TEXT.app.languages["hi-IN"] }).click();

  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(heading(page, "Listening in Hindi")).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
});

for (const width of [720, 1100, 1920]) {
  test(`no screen scrolls sideways at ${width} wide with large text`, async ({ page }) => {
    await fakeMicrophone(page);
    await page.addInitScript(() => window.localStorage.setItem("nuskha.text-size.v1", "large"));
    await page.setViewportSize({ width, height: 800 });

    for (const entry of [...SCREENS.map((screen) => screen.entry), "Settings", "Privacy and safety", "Ask by voice"]) {
      await openState(page, entry);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await noSidewaysScroll(page, width);
    }
  });
}

test("the words stay readable over the haze on wider screens", async ({ page }) => {
  test.setTimeout(180_000);
  await fakeMicrophone(page);
  for (const size of [TABLET, LARGE, { width: 1100, height: 800 }]) {
    await page.setViewportSize(size);
    for (const entry of [...SCREENS.map((screen) => screen.entry), "Settings", "Privacy and safety", "Ask by voice"]) {
      await openState(page, entry);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // The area beside the side menu: the screen and the haze behind it.
      await expectReadableOverHaze(page.locator("[data-main]"), `${entry} at ${size.width}`);
    }
  }
});

test("an open language sheet survives narrowing to a phone, and closes cleanly", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.goto("/app");
  await page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: "Settings" }).click();
  await language(page).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();

  await page.setViewportSize({ width: 390, height: 800 });
  // Only once the phone's layout is drawn does the sheet's staying mean anything.
  await expect(page.getByRole("navigation", { name: "Menu" })).toHaveCount(0);

  await expect(sheet).toBeVisible();
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(language(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("button", { name: "Take photo" })).toBeVisible();
});
