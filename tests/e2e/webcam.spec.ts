import { expect, test, type Page } from "@playwright/test";
import { fakeScan } from "./helpers";

// A computer with a webcam: a mouse, no touch, and Chromium's stand-in camera.
test.use({
  viewport: { width: 1280, height: 800 },
  hasTouch: false,
  isMobile: false,
  launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
});

type Watched = { tracks: MediaStreamTrack[] };

/** Keeps every camera track that was opened, to see that each one is stopped. */
function watchCamera(page: Page) {
  return page.addInitScript(() => {
    const tracks: MediaStreamTrack[] = [];
    (window as unknown as Watched).tracks = tracks;
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = await open(constraints);
      tracks.push(...stream.getTracks());
      return stream;
    };
  });
}

/** How many camera tracks were opened, and how many are still running. */
const cameras = (page: Page) =>
  page.evaluate(() => {
    const { tracks } = window as unknown as Watched;
    return { opened: tracks.length, live: tracks.filter((track) => track.readyState === "live").length };
  });

const takePhoto = (page: Page) => page.getByRole("button", { name: "Take photo", exact: true });
const view = (page: Page) => page.getByRole("dialog", { name: "Take a photo of the page" });
const shutter = (page: Page) => page.getByRole("button", { name: "Take the photo" });
const question = (page: Page) => page.getByRole("heading", { level: 1, name: "Can you read every word?" });

test("Take photo shows a live view, and the shot goes to Check the photo like an upload", async ({ page }) => {
  await watchCamera(page);
  const uploads = await fakeScan(page);
  await page.goto("/app");

  await takePhoto(page).click();
  await expect(view(page).locator("video")).toBeVisible();
  await shutter(page).click();

  await expect(question(page)).toBeVisible();
  await expect(page.getByRole("img", { name: "Your prescription photo" })).toHaveAttribute("src", /^blob:/);
  await expect(view(page)).toBeHidden();
  expect(await cameras(page)).toEqual({ opened: 1, live: 0 });
  expect(uploads).toEqual([]);

  await page.getByRole("button", { name: "Use this photo" }).click();
  await expect.poll(() => uploads.length).toBe(1);
  expect(uploads[0]).toContain('filename="webcam.jpg"');
  expect(uploads[0]).toContain("Content-Type: image/jpeg");
});

for (const [how, close] of [
  ["the close button", (page: Page) => view(page).getByRole("button", { name: "Close" }).click()],
  ["Escape", (page: Page) => page.keyboard.press("Escape")],
  ["Back", (page: Page) => page.goBack()],
] as const) {
  test(`closing the live view with ${how} stops the camera`, async ({ page }) => {
    await watchCamera(page);
    await page.goto("/app");
    await takePhoto(page).click();
    await expect(shutter(page)).toBeEnabled();

    await close(page);

    await expect(view(page)).toBeHidden();
    await expect.poll(() => cameras(page)).toEqual({ opened: 1, live: 0 });
    await expect(takePhoto(page)).toBeVisible();
  });
}

test("the photo can be taken by keyboard, with visible focus", async ({ page }) => {
  await page.goto("/app");
  // Tabbed to, as a keyboard user would.
  for (let presses = 0; presses < 15; presses += 1) {
    await page.keyboard.press("Tab");
    if (await takePhoto(page).evaluate((button) => button === document.activeElement)) break;
  }
  await expect(takePhoto(page)).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(shutter(page)).toBeFocused();
  await expect(shutter(page)).not.toHaveCSS("outline-style", "none");
  await page.keyboard.press("Enter");

  await expect(question(page)).toBeVisible();
});

test("Take again opens the webcam, and Back still returns Home", async ({ page }) => {
  await page.goto("/app");
  await takePhoto(page).click();
  await shutter(page).click();
  await expect(question(page)).toBeVisible();

  await page.getByRole("button", { name: "Take again" }).click();
  await shutter(page).click();
  await expect(view(page)).toBeHidden();
  await expect(question(page)).toBeVisible();

  await page.goBack();
  await expect(takePhoto(page)).toBeVisible();
  await expect(view(page)).toBeHidden();
});

test("with no webcam only Upload is offered", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.enumerateDevices = () => Promise.resolve([]);
  });
  await page.goto("/app");

  await expect(page.getByRole("button", { name: "Upload" })).toBeVisible();
  await expect(takePhoto(page)).toHaveCount(0);
});

test("a refused camera shows the camera-off state", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("refused", "NotAllowedError"));
  });
  await page.goto("/app");
  await takePhoto(page).click();

  await expect(page.getByRole("heading", { level: 1, name: "The camera is off" })).toBeVisible();
  await expect(view(page)).toBeHidden();
  await page.goBack();
  await expect(takePhoto(page)).toBeVisible();
});

test("a camera that does not start says so", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("busy", "NotReadableError"));
  });
  await page.goto("/app");
  await takePhoto(page).click();

  await expect(view(page).getByRole("alert")).toContainText("The camera did not start.");
});

test("with no webcam, a refused photo is replaced by uploading one", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.enumerateDevices = () => Promise.resolve([]);
  });
  await page.goto("/app/test");
  await page.getByRole("button", { name: "Not a prescription", exact: true }).click();
  await expect(page.getByRole("button", { name: "Take another photo" })).toHaveCount(0);

  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload a photo" }).click();
  expect(await (await chooser).element().getAttribute("capture")).toBeNull();
});

test("a file dropped while the live view is open is not taken", async ({ page }) => {
  await page.goto("/app");
  await takePhoto(page).click();
  await expect(shutter(page)).toBeEnabled();

  const dropped = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(new File(["fake-jpeg"], "rx.jpg", { type: "image/jpeg" }));
    return data;
  });
  await view(page).dispatchEvent("drop", { dataTransfer: dropped });

  await expect(shutter(page)).toBeVisible();
  await expect(question(page)).toHaveCount(0);
});
