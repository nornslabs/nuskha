import { expect, test, type Page } from "@playwright/test";
import { PDFDocument, rgb } from "pdf-lib";
import { TEXT } from "../../lib/text";
import { id, openExplanation, secret } from "./explained";
import { chooseFrom } from "./helpers";

const LARGE = { width: 1440, height: 900 };
const HOUR = 60 * 60 * 1000;
test.use({ viewport: LARGE });

const panel = (page: Page) => page.getByRole("complementary", { name: "Prescription" });
const photo = (page: Page) => panel(page).getByRole("img", { name: TEXT.checkPhoto.photo });
const deleted = (page: Page) => panel(page).getByText("Photo deleted for your privacy");
const naturalSize = (page: Page) =>
  photo(page).evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]);

/** A real photograph, larger than the copy that is kept. */
async function bigPhoto(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 3000, height: 2000 });
    canvas.getContext("2d")!.fillRect(100, 100, 500, 500);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  return { name: "rx.png", mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}

/** Two pages, so that the first can be told from the second by its shape. */
async function twoPagePdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([200, 400]).drawRectangle({ x: 20, y: 20, width: 100, height: 100, color: rgb(0, 0, 0) });
  pdf.addPage([400, 200]);
  return { name: "rx.pdf", mimeType: "application/pdf", buffer: Buffer.from(await pdf.save()) };
}

/** Sends a file as a new prescription, which the server explains as usual. */
async function read(page: Page, file?: Awaited<ReturnType<typeof twoPagePdf>>) {
  await openExplanation(page);
  await page.route("**/api/scan", (route) => route.fulfill({ json: { id, secret } }));
  const chosen = file ?? (await bigPhoto(page));
  await page.getByRole("button", { name: "New prescription" }).first().click();
  await (await chooseFrom(page, "Upload")).setFiles(chosen);
  await page.getByRole("button", { name: "Use this photo" }).click();
  await expect(page.getByRole("heading", { name: "Aspirin 75 mg" })).toBeVisible();
}

/** What the app's storage holds: each kept picture's type and longer side, or null once removed. */
const kept = (page: Page) =>
  page.evaluate(async () => {
    const done = <T,>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    if (!(await indexedDB.databases()).some(({ name }) => name === "nuskha-photos")) return [];
    const db = await done(indexedDB.open("nuskha-photos"));
    const values = await done(db.transaction("photos").objectStore("photos").getAll());
    db.close();
    return Promise.all(
      (values as { image: Blob | null }[]).map(async ({ image }) => {
        if (!image) return null;
        const bitmap = await createImageBitmap(image);
        return `${image.type} ${Math.max(bitmap.width, bitmap.height)}`;
      }),
    );
  });

async function laterBy(page: Page, hours: number) {
  await page.clock.install({ time: Date.now() + hours * HOUR });
  await page.reload();
}

test("the panel shows a shrunk copy of the photo, after reading and after reopening", async ({ page }) => {
  await read(page);

  await expect(photo(page)).toBeVisible();
  expect(await naturalSize(page)).toEqual([1280, 853]);
  expect(await kept(page)).toEqual(["image/jpeg 1280"]);
  await expect(page.getByRole("figure", { name: TEXT.medicines.paper })).toBeHidden();

  await page.reload();
  await expect(photo(page)).toBeVisible();

  await page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: /medicine/ }).click();
  await expect(photo(page)).toBeVisible();
});

test("a PDF is shown as its first page", async ({ page }) => {
  await read(page, await twoPagePdf());

  await expect(photo(page)).toBeVisible();
  const [width, height] = await naturalSize(page);
  expect(height).toBe(1280);
  expect(width).toBe(640);
});

test("after 24 hours the copy is removed when the app is next opened, and the panel says why", async ({ page }) => {
  await read(page);
  await expect(photo(page)).toBeVisible();

  await laterBy(page, 23);
  await expect(photo(page)).toBeVisible();

  // At phone width there is no panel to ask for the photo, and it still goes.
  await page.setViewportSize({ width: 390, height: 800 });
  await laterBy(page, 25);
  await expect.poll(() => kept(page)).toEqual([null]);

  await page.setViewportSize(LARGE);
  await expect(deleted(page)).toBeVisible();
  await expect(photo(page)).toHaveCount(0);
});

test("the copy is removed while the app stays open, once it is 24 hours old", async ({ page }) => {
  await page.clock.install();
  await read(page);
  await expect(photo(page)).toBeVisible();

  await page.clock.fastForward(25 * HOUR);

  await expect(deleted(page)).toBeVisible();
  expect(await kept(page)).toEqual([null]);
});

for (const [name, remove] of [
  ["one prescription", async (page: Page) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.getByRole("button", { name: TEXT.header.menu }).click();
    await page.getByRole("button", { name: /^Delete/ }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: /^Delete/ }).click();
  }],
  ["everything", async (page: Page) => {
    await page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Delete everything" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /^Delete/ }).click();
  }],
] as const) {
  test(`deleting ${name} removes the photo copy`, async ({ page }) => {
    await read(page);
    await expect(photo(page)).toBeVisible();
    await page.route(`**/api/scan/${id}`, (route) => route.fulfill({ json: {} }));

    await remove(page);

    await expect.poll(() => kept(page)).toEqual([]);
  });
}

test("a full device store does not stop the prescription from being saved", async ({ page }) => {
  await page.addInitScript(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await read(page);

  await expect(page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: /1 medicine/ })).toBeVisible();
  await expect(panel(page).getByRole("heading", { name: "Every day" })).toBeVisible();
  await expect(photo(page)).toHaveCount(0);
  await expect(deleted(page)).toHaveCount(0);
});

/** Sends a photo whose reading stops at `status`, only once the copy has been made. */
async function stopsAt(page: Page, status: "rejected" | "failed" | "checking") {
  await openExplanation(page);
  let again = false;
  let sent = 0;
  // A second sending of the photo is another go at reading it, which succeeds.
  await page.route("**/api/scan", (route) => {
    again ||= ++sent > 1;
    return route.fulfill({ json: { id, secret } });
  });
  let stop = () => {};
  const copied = new Promise<void>((resolve) => (stop = resolve));
  await page.route(`**/api/scan/${id}`, async (route) => {
    if (route.request().method() === "POST") {
      again = true;
      return route.fulfill({ status: 202, json: {} });
    }
    await copied;
    const now = again ? "ready" : status;
    await route.fulfill({ json: { status: now, summary: null, timedOut: false, notSurePrescription: false, partial: false } });
  });
  const chosen = await bigPhoto(page);
  await page.getByRole("button", { name: "New prescription" }).first().click();
  // The one already saved is not the one under test.
  await page.evaluate(() => localStorage.removeItem("nuskha:saved-prescriptions:v1"));
  await (await chooseFrom(page, "Upload")).setFiles(chosen);
  await page.getByRole("button", { name: "Use this photo" }).click();
  await expect.poll(() => kept(page)).toEqual(["image/jpeg 1280"]);
  stop();
}

for (const [status, wayOn] of [
  ["rejected", async (page: Page) => {
    await page.getByRole("button", { name: TEXT.status.notPrescription.secondary }).click();
    await page.getByRole("button", { name: TEXT.app.confirmAndRead }).click();
  }],
  ["failed", async (page: Page) => {
    await page.getByRole("button", { name: "Try again" }).click();
  }],
] as const) {
  test(`a ${status} reading keeps no photo copy, until it is read after all`, async ({ page }) => {
    await stopsAt(page, status);
    await expect.poll(() => kept(page)).toEqual([]);

    await wayOn(page);

    await expect(page.getByRole("heading", { name: "Aspirin 75 mg" })).toBeVisible();
    await expect(photo(page)).toBeVisible();
  });
}

test("an abandoned reading keeps no photo copy", async ({ page }) => {
  await stopsAt(page, "checking");

  await page.getByRole("button", { name: TEXT.reading.cancel }).click();

  await expect.poll(() => kept(page)).toEqual([]);
});

test("a photo copy that could not be deleted is deleted when the app is next opened", async ({ page }) => {
  await read(page);
  await expect(photo(page)).toBeVisible();
  await page.route(`**/api/scan/${id}`, (route) => route.fulfill({ json: {} }));
  await page.evaluate(() => {
    IDBObjectStore.prototype.delete = () => {
      throw new DOMException("broken", "UnknownError");
    };
  });
  await page.setViewportSize({ width: 390, height: 800 });
  await page.getByRole("button", { name: TEXT.header.menu }).click();
  await page.getByRole("button", { name: /^Delete/ }).first().click();
  const failed = page.waitForEvent("console", (message) => message.text().includes("Photo copy not deleted"));
  await page.getByRole("dialog").getByRole("button", { name: /^Delete/ }).click();
  await failed;

  await page.reload();

  await expect.poll(() => kept(page)).toEqual([]);
});
