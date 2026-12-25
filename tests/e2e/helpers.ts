import type { Page } from "@playwright/test";

export const scan = { id: "uploaded-in-browser-test", secret: "device-secret-for-upload-test" };
export const picture = { name: "rx.jpg", mimeType: "image/jpeg", buffer: Buffer.from("fake-jpeg") };
export const checking = { status: "checking", summary: null, timedOut: false, notSurePrescription: false, partial: false };

/** Stubs the scan API and records what each upload sent. */
export async function fakeScan(page: Page) {
  const uploads: string[] = [];
  await page.route("**/api/scan", async (route) => {
    uploads.push(route.request().postDataBuffer()?.toString() ?? "");
    await route.fulfill({ json: scan });
  });
  await page.route(`**/api/scan/${scan.id}`, (route) => route.fulfill({ json: checking }));
  return uploads;
}

export async function chooseFrom(page: Page, button: "Take photo" | "Upload") {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: button }).click();
  return chooser;
}

/** Chooses a file and, at Check the photo, sends it. */
export async function sendPhoto(page: Page, from: "Take photo" | "Upload" = "Upload") {
  await (await chooseFrom(page, from)).setFiles(picture);
  await page.getByRole("button", { name: "Use this photo" }).click();
}
