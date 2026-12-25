import { writeFileSync } from "node:fs";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { fakeScan } from "./helpers";

// R8.7. The drag is the browser's own, so an unguarded drop really does open the file.
test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

const DROP_WORDS = "or drop a photo or PDF here";

/**
 * Drags a real file from outside the browser and lets go at this point. The point
 * is blank space: a drop on something still rising into place arrives as a dragleave.
 */
async function dropFile(page: Page, testInfo: TestInfo, name = "rx.jpg", size = 9, at = { x: 700, y: 600 }) {
  const path = testInfo.outputPath(name);
  writeFileSync(path, Buffer.alloc(size, "x"));
  const session = await page.context().newCDPSession(page);
  const data = { items: [], files: [path], dragOperationsMask: 1 };
  for (const type of ["dragEnter", "dragOver", "drop"] as const) {
    await session.send("Input.dispatchDragEvent", { type, ...at, data });
  }
  await session.detach();
}

const question = (page: Page) => page.getByRole("heading", { name: "Can you read every word?" });

test("Home shows where to drop, and a dropped photo goes to Check the photo", async ({ page }, testInfo) => {
  const uploads = await fakeScan(page);
  await page.goto("/app");
  await expect(page.getByRole("button", { name: DROP_WORDS })).toBeVisible();

  await dropFile(page, testInfo);

  await expect(question(page)).toBeVisible();
  await expect(page.getByRole("img", { name: "Your prescription photo" })).toBeVisible();
  await page.getByRole("button", { name: "Use this photo" }).click();
  await expect.poll(() => uploads.length).toBe(1);
  expect(uploads[0]).toContain('filename="rx.jpg"');
});

test("a dropped file of the wrong type or size is refused like an upload", async ({ page }, testInfo) => {
  await page.goto("/app");
  const alert = page.getByRole("main").getByRole("alert");
  await expect(page.getByRole("button", { name: DROP_WORDS })).toBeVisible();

  await dropFile(page, testInfo, "notes.txt");
  await expect(alert).toHaveText("Choose a JPG, PNG, WebP or PDF file.");
  await dropFile(page, testInfo, "huge.jpg", 10 * 1024 * 1024 + 1);
  await expect(alert).toHaveText("This file is larger than 10 MB. Choose a smaller file.");
  await expect(question(page)).toHaveCount(0);

  await dropFile(page, testInfo, "rx.pdf");
  await expect(question(page)).toBeVisible();
});

/** The file was not opened: the browser does that here or in a new tab, and either loses the app. */
async function expectStillHere(page: Page) {
  // Long enough for the file to have been opened.
  await page.waitForTimeout(500);
  expect(page.context().pages()).toHaveLength(1);
  expect(await page.evaluate(() => (window as { kept?: boolean }).kept)).toBe(true);
}

const keep = (page: Page) => page.evaluate(() => void ((window as { kept?: boolean }).kept = true));

test("a file dropped on another screen or an open sheet changes nothing", async ({ page }, testInfo) => {
  await page.goto("/app");
  await keep(page);

  await page.getByRole("button", { name: "Language: English" }).click();
  await dropFile(page, testInfo);
  await expectStillHere(page);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await dropFile(page, testInfo);
  await expectStillHere(page);
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(question(page)).toHaveCount(0);
});

test("below 1100 wide there is no drop area, and a dropped file changes nothing", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1099, height: 800 });
  await page.goto("/app");
  await keep(page);
  await expect(page.getByRole("button", { name: "Upload" })).toBeVisible();
  await expect(page.getByRole("button", { name: DROP_WORDS })).toBeHidden();

  await dropFile(page, testInfo);
  await expectStillHere(page);
  await expect(question(page)).toHaveCount(0);
});

test("the drop area is reached by keyboard, shows its focus and chooses a file", async ({ page }) => {
  await page.goto("/app");
  // Asked for early: a key press would otherwise beat the watch for the chooser.
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload" }).focus();
  await page.keyboard.press("Tab");

  const area = page.getByRole("button", { name: DROP_WORDS });
  await expect(area).toBeFocused();
  await expect(area).toHaveCSS("outline-style", "solid");
  await expect(area).toHaveCSS("outline-width", "3px");

  await page.keyboard.press("Enter");
  await (await chooser).setFiles({ name: "rx.jpg", mimeType: "image/jpeg", buffer: Buffer.from("x") });
  await expect(question(page)).toBeVisible();
});
