import { expect, test, type Page } from "@playwright/test";
import { chooseFrom, fakeScan, picture } from "./helpers";

const question = (page: Page) => page.getByRole("heading", { level: 1, name: "Can you read every word?" });
const second = { name: "second.jpg", mimeType: "image/jpeg", buffer: Buffer.from("second-jpeg") };

test("a chosen photo is shown large and is sent only when the patient uses it", async ({ page }) => {
  const uploads = await fakeScan(page);
  await page.goto("/app");
  await (await chooseFrom(page, "Take photo")).setFiles(picture);

  await expect(question(page)).toBeVisible();
  await expect(page.getByRole("img", { name: "Your prescription photo" })).toHaveAttribute("src", /^blob:/);
  for (const check of ["The whole page is in view", "The words are sharp", "There is enough light"]) {
    await expect(page.getByRole("listitem").filter({ hasText: check })).toBeVisible();
  }
  expect(uploads).toEqual([]);

  await page.getByRole("button", { name: "Use this photo" }).click();
  await expect.poll(() => uploads.length).toBe(1);
});

test("Take again replaces the photo without ever sending the first one", async ({ page }) => {
  const uploads = await fakeScan(page);
  await page.goto("/app");
  await (await chooseFrom(page, "Take photo")).setFiles(picture);

  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Take again" }).click();
  const again = await chooser;
  expect(await again.element().getAttribute("capture")).toBe("environment");
  await again.setFiles(second);
  await page.getByRole("button", { name: "Use this photo" }).click();

  await expect.poll(() => uploads.length).toBe(1);
  expect(uploads[0]).toContain("second-jpeg");
});

test("Back from the photo returns Home", async ({ page }) => {
  await fakeScan(page);
  await page.goto("/app");
  await (await chooseFrom(page, "Upload")).setFiles(picture);
  await expect(question(page)).toBeVisible();

  await page.getByRole("button", { name: "Back" }).click();

  await expect(page.getByRole("button", { name: "Take photo" })).toBeVisible();
});

test("a PDF is named where the photo would be", async ({ page }) => {
  await page.goto("/app");
  const pdf = { name: "rx.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") };
  await (await chooseFrom(page, "Upload")).setFiles(pdf);

  await expect(page.getByText("rx.pdf")).toBeVisible();
});

/** The browser reports that the camera is blocked for this site. */
function refuseCamera(page: Page) {
  return page.addInitScript(() => {
    const status = Object.assign(new EventTarget(), { state: "denied" });
    navigator.permissions.query = () => Promise.resolve(status as PermissionStatus);
  });
}

const cameraOff = (page: Page) => page.getByRole("heading", { level: 1, name: "The camera is off" });

test("when the camera is refused, Take photo offers Upload", async ({ page }) => {
  await refuseCamera(page);
  const uploads = await fakeScan(page);
  await page.goto("/app");

  await page.getByRole("button", { name: "Take photo" }).click();
  await expect(cameraOff(page)).toBeVisible();

  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload a photo" }).click();
  const files = await chooser;
  expect(await files.element().getAttribute("capture")).toBeNull();
  await files.setFiles(picture);
  await page.getByRole("button", { name: "Use this photo" }).click();
  await expect.poll(() => uploads.length).toBe(1);
});

test("the camera can still be tried again after being refused, and Back returns Home", async ({ page }) => {
  await refuseCamera(page);
  await page.goto("/app");
  await page.getByRole("button", { name: "Take photo" }).click();

  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Try the camera again" }).click();
  expect(await (await chooser).element().getAttribute("capture")).toBe("environment");

  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("button", { name: "Take photo" })).toBeVisible();
});
