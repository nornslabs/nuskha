import { expect, test, type Page } from "@playwright/test";
import { pantoprazole } from "../../app/app/_sample/medicines";
import { checking, fakeScan, picture, scan, sendPhoto } from "./helpers";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const HOME = "Your prescription, explained";
const SENTENCE = "Nuskha only reads prescriptions, so it never has to guess. Please photograph the page your doctor wrote.";
const BANNER = "We are not fully sure this is a prescription. Please check the result.";
const takeAnother = (page: Page) => page.getByRole("button", { name: "Take another photo" });
const readAnyway = (page: Page) => page.getByRole("button", { name: "It is a prescription, read it anyway" });

/** A scan the gate refused, until the patient confirms. Records each confirmation. */
async function refused(page: Page, summary = "This looks like a pharmacy bill.") {
  await fakeScan(page);
  const confirmations: unknown[] = [];
  await page.route(`**/api/scan/${scan.id}`, (route) => {
    if (route.request().method() === "POST") {
      confirmations.push(route.request().postDataJSON());
      return route.fulfill({ status: 202, json: {} });
    }
    const status = confirmations.length ? "ready" : "rejected";
    return route.fulfill({ json: { ...checking, status, summary: confirmations.length ? null : summary } });
  });
  await page.route(`**/api/scan/${scan.id}/explain`, (route) =>
    route.fulfill({
      json: { language: "en-IN", summary: "A summary.", safetyLine: "", medicines: [pantoprazole], notSurePrescription: true, partial: false },
    }),
  );
  await page.route(`**/api/scan/${scan.id}/speech`, (route) => route.fulfill({ contentType: "audio/wav", body: "fake-wav" }));
  await page.goto("/app");
  await sendPhoto(page);
  return confirmations;
}

test("a refused photo is named, with the patient's own picture", async ({ page }) => {
  await refused(page);

  await expect(title(page)).toHaveText("This looks like a pharmacy bill");
  await expect(page.getByText(SENTENCE)).toBeVisible();
  await expect(page.getByRole("img", { name: "Your prescription photo" })).toBeVisible();
  await expect(takeAnother(page)).toBeVisible();
  await expect(readAnyway(page)).toBeVisible();

  await page.goBack();
  await expect(title(page)).toHaveText(HOME);
});

test("a note about the file stays out of the headline", async ({ page }) => {
  await refused(page, "Only the first page of this PDF is read. This looks like a lab report.");

  await expect(title(page)).toHaveText("This looks like a lab report");
  await expect(page.getByText(`Only the first page of this PDF is read. ${SENTENCE}`)).toBeVisible();
});

test("nothing is read until it is confirmed, and Back closes the question", async ({ page }) => {
  const confirmations = await refused(page);
  const confirm = page.getByRole("dialog", { name: "Confirm reading" });

  await readAnyway(page).click();
  await expect(confirm).toContainText("Reading this anyway may give an incorrect result.");
  await page.goBack();
  await expect(confirm).toBeHidden();
  await readAnyway(page).click();
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toBeHidden();
  expect(confirmations).toEqual([]);

  await readAnyway(page).click();
  await confirm.getByRole("button", { name: "Confirm and read" }).click();

  await expect(page.getByText(BANNER)).toBeVisible();
  expect(confirmations).toEqual([{ confirmed: true }]);
  await page.goBack();
  await expect(title(page)).toHaveText(HOME);
});

test("a confirmation that fails is said on the screen", async ({ page }) => {
  await refused(page);
  await page.route(`**/api/scan/${scan.id}`, (route) =>
    route.request().method() === "POST" ? route.fulfill({ status: 400, json: {} }) : route.fallback(),
  );

  await readAnyway(page).click();
  await page.getByRole("button", { name: "Confirm and read" }).click();

  await expect(page.getByRole("main").getByRole("alert")).toHaveText("We could not continue reading this photo. Please try again.");
  await expect(title(page)).toHaveText("This looks like a pharmacy bill");
});

test("Take another photo asks for the camera and goes to Check the photo", async ({ page }) => {
  await refused(page);

  const chooser = page.waitForEvent("filechooser");
  await takeAnother(page).click();
  expect(await (await chooser).element().getAttribute("capture")).toBe("environment");
  await (await chooser).setFiles(picture);

  await expect(title(page)).toHaveText("Can you read every word?");
  await page.goBack();
  await expect(title(page)).toHaveText(HOME);
});

test("a refused photo is still refused after a reload", async ({ page }) => {
  await refused(page);
  await expect(title(page)).toHaveText("This looks like a pharmacy bill");

  await page.reload();

  await expect(title(page)).toHaveText("This looks like a pharmacy bill");
  await expect(page.getByRole("img", { name: "Your prescription photo" })).toHaveCount(0);
  await expect(readAnyway(page)).toBeVisible();
});

test("from the test menu the screen and the question open, and Back returns", async ({ page }) => {
  await page.goto("/app/test");

  await page.getByRole("button", { name: "Not a prescription", exact: true }).click();
  await expect(title(page)).toHaveText("This looks like a pharmacy bill");
  await expect(page.getByText("Sample Medical Store")).toBeVisible();
  await page.goBack();
  await expect(title(page)).toHaveText("Test menu");

  await page.getByRole("button", { name: "Not a prescription: read anyway" }).click();
  await page.getByRole("button", { name: "Confirm and read" }).click();
  // The menu opens the question in one step, so closing it returns there.
  await expect(title(page)).toHaveText("Test menu");
});

test("everything fits a 360-wide phone at Large text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.addInitScript(() => window.localStorage.setItem("nuskha.text-size.v1", "large"));
  await page.goto("/app/test");
  await page.getByRole("button", { name: "Not a prescription", exact: true }).click();
  await expect(readAnyway(page)).toBeVisible();

  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
});

test("reading anyway with no connection shows the Offline screen", async ({ page }) => {
  const confirmations = await refused(page);
  await expect(readAnyway(page)).toBeVisible();
  await page.context().setOffline(true);
  await expect(title(page)).toHaveText("You are offline");
  await page.goBack();

  await readAnyway(page).click();
  await page.getByRole("dialog", { name: "Confirm reading" }).getByRole("button", { name: "Confirm and read" }).click();

  await expect(title(page)).toHaveText("You are offline");
  expect(confirmations).toEqual([]);
  await page.goBack();
  await expect(readAnyway(page)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
