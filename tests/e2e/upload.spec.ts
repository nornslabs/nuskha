import { expect, test, type Page } from "@playwright/test";

const scan = { id: "uploaded-in-browser-test", secret: "device-secret-for-upload-test" };
const picture = { name: "rx.jpg", mimeType: "image/jpeg", buffer: Buffer.from("fake-jpeg") };
const checking = { status: "checking", summary: null, timedOut: false, notSurePrescription: false, partial: false };

/** Stubs the scan API and records what each upload sent. */
async function fakeScan(page: Page) {
  const uploads: string[] = [];
  await page.route("**/api/scan", async (route) => {
    uploads.push(route.request().postDataBuffer()?.toString() ?? "");
    await route.fulfill({ json: scan });
  });
  await page.route(`**/api/scan/${scan.id}`, (route) => route.fulfill({ json: checking }));
  return uploads;
}

async function chooseFrom(page: Page, button: "Take photo" | "Upload") {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: button }).click();
  return chooser;
}

const safetyLine = (page: Page) => page.getByRole("contentinfo").getByText("does not give medical advice");

test("Take photo asks for the camera and uploads the picture", async ({ page }) => {
  const uploads = await fakeScan(page);
  await page.goto("/app");

  const chooser = await chooseFrom(page, "Take photo");
  expect(await chooser.element().getAttribute("capture")).toBe("environment");
  await chooser.setFiles(picture);

  await expect(page.getByRole("heading", { name: "Checking the document…" })).toBeVisible();
  await expect(safetyLine(page)).toBeInViewport();
  expect(uploads).toHaveLength(1);
});

test("Upload sends the language chosen in the header", async ({ page }) => {
  const uploads = await fakeScan(page);
  await page.goto("/app");

  await page.getByRole("button", { name: "Language: English" }).click();
  await page.getByRole("radio", { name: "हिन्दी" }).check();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("button", { name: "Language: हिन्दी" })).toBeVisible();

  const chooser = await chooseFrom(page, "Upload");
  expect(await chooser.element().getAttribute("capture")).toBeNull();
  await chooser.setFiles(picture);

  await expect.poll(() => uploads.length).toBe(1);
  expect(uploads[0]).toContain("hi-IN");
});

test("a file of the wrong type or size is refused, even when picked twice", async ({ page }) => {
  const uploads = await fakeScan(page);
  await page.goto("/app");
  const alert = page.getByRole("main").getByRole("alert");

  await (await chooseFrom(page, "Upload")).setFiles({ name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await expect(alert).toHaveText("Choose a JPG, PNG, WebP or PDF file.");

  const huge = { ...picture, buffer: Buffer.alloc(10 * 1024 * 1024 + 1) };
  await (await chooseFrom(page, "Upload")).setFiles(huge);
  await expect(alert).toHaveText("This file is larger than 10 MB. Choose a smaller file.");

  expect(uploads).toEqual([]);
});

test("New prescription starts over and forgets the scan", async ({ page }) => {
  await fakeScan(page);
  await page.goto("/app");
  await (await chooseFrom(page, "Upload")).setFiles(picture);
  await expect(page.getByRole("heading", { name: "Checking the document…" })).toBeVisible();

  await page.getByRole("button", { name: "New prescription" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your prescription, explained");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your prescription, explained");
});

test("an explanation that arrives after starting over is not shown for the next scan", async ({ page }) => {
  await fakeScan(page);
  await page.route(`**/api/scan/${scan.id}`, (route) => route.fulfill({ json: { ...checking, status: "ready" } }));
  const { promise: held, resolve: release } = Promise.withResolvers<void>();
  let asked = 0;
  await page.route(`**/api/scan/${scan.id}/explain`, async (route) => {
    asked += 1;
    if (asked > 1) return route.fulfill({ status: 202, json: {} });
    await held;
    await route.fulfill({
      json: { summary: "Old summary.", safetyLine: "", medicines: [], notSurePrescription: false, partial: false },
    });
  });
  await page.goto("/app");
  await (await chooseFrom(page, "Upload")).setFiles(picture);
  await expect.poll(() => asked).toBe(1);

  await page.getByRole("button", { name: "New prescription" }).click();
  await (await chooseFrom(page, "Upload")).setFiles(picture);
  await expect.poll(() => asked).toBe(2);
  const late = page.waitForResponse(`**/api/scan/${scan.id}/explain`);
  release();
  await late;
  await page.waitForTimeout(300);

  await expect(page.getByText("Old summary.")).toHaveCount(0);
});

test("speech that arrives after starting over is not played", async ({ page }) => {
  await fakeScan(page);
  await page.addInitScript(() => {
    const play = () => {
      document.documentElement.dataset.played = "yes";
      return Promise.resolve();
    };
    Object.defineProperty(window, "Audio", {
      configurable: true,
      value: class extends EventTarget { setAttribute() {} pause() {} play = play; },
    });
  });
  await page.route(`**/api/scan/${scan.id}`, (route) => route.fulfill({ json: { ...checking, status: "ready" } }));
  await page.route(`**/api/scan/${scan.id}/explain`, (route) =>
    route.fulfill({
      json: { summary: "A summary.", safetyLine: "", medicines: [], notSurePrescription: false, partial: false },
    }),
  );
  const { promise: held, resolve: release } = Promise.withResolvers<void>();
  await page.route(`**/api/scan/${scan.id}/speech`, async (route) => {
    await held;
    await route.fulfill({ contentType: "audio/wav", body: "fake-wav" });
  });
  await page.goto("/app");
  await (await chooseFrom(page, "Upload")).setFiles(picture);
  const asked = page.waitForRequest(`**/api/scan/${scan.id}/speech`);
  await page.getByRole("button", { name: "Play summary" }).click();
  await asked;

  await page.getByRole("button", { name: "New prescription" }).click();
  const late = page.waitForResponse(`**/api/scan/${scan.id}/speech`);
  release();
  await late;
  await page.waitForTimeout(300);

  await expect(page.locator("html")).not.toHaveAttribute("data-played");
});
