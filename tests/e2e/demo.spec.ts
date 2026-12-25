import { expect, test, type Page } from "@playwright/test";
import { explanation, id, secret } from "./explained";
import { fakeScan, sendPhoto } from "./helpers";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const demo = (page: Page) => page.getByRole("region", { name: "Demo" });
// A paragraph, so that Home's "Demo" heading is not taken for the mark on a result.
const badge = (page: Page) => page.getByRole("paragraph").filter({ hasText: /^Demo$/, visible: true });
const open = (page: Page, name: string) => demo(page).getByRole("button", { name }).click();
const playAll = (page: Page) => page.getByRole("button", { name: "Play all" });
const messageBox = (page: Page) => page.getByRole("textbox");

/** Every API request, so that a test can tell that a demo asks for nothing but itself. */
function apiRequests(page: Page) {
  const asked: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/")) asked.push(`${request.method()} ${pathname}`);
  });
  return asked;
}

const onlyDemoRequests = (asked: string[]) =>
  expect(asked.filter((request) => !/^(GET \/api\/demo|POST \/api\/scan)$/.test(request))).toEqual([]);

test("the good prescription opens from Home, marked Demo", async ({ page }) => {
  const asked = apiRequests(page);
  await page.goto("/app");

  await open(page, "Clear one");

  await expect(title(page)).toHaveText("2 medicines");
  await expect(badge(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Amoxicillin 500 mg" })).toBeVisible();
  // It has no sound and takes no questions, as both would need the server's models.
  await expect(playAll(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send to family" })).toHaveCount(0);
  await expect(messageBox(page)).toHaveCount(0);
  // Its dose times are shown, but a made-up medicine goes in nobody's calendar.
  await expect(page.getByRole("region", { name: "Dose timeline" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Google Calendar/ })).toHaveCount(0);
  onlyDemoRequests(asked);

  await page.goBack();
  await expect(demo(page)).toBeVisible();
});

test("the unclear one says which field is not clear, on the list and in the detail", async ({ page }) => {
  const asked = apiRequests(page);
  await page.goto("/app");

  await open(page, "Unclear field");

  await expect(badge(page)).toBeVisible();
  await expect(page.getByText("Days unclear, ask")).toBeVisible();
  await page.getByRole("heading", { name: "Telmisartan 40 mg" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("paragraph").filter({ hasText: /^Demo$/ })).toBeVisible();
  await expect(sheet.getByRole("button", { name: /hear/i })).toHaveCount(0);
  onlyDemoRequests(asked);
});

test("the pharmacy bill is stopped, marked Demo, with no medicines", async ({ page }) => {
  const asked = apiRequests(page);
  await page.goto("/app");

  await open(page, "Pharmacy bill");

  await expect(title(page)).toHaveText("This looks like a pharmacy bill");
  await expect(badge(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "It is a prescription, read it anyway" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Take another photo" })).toBeVisible();
  await page.reload();
  await expect(badge(page)).toBeVisible();
  onlyDemoRequests(asked);
});

test("the visitor's own photo, sent after a demo, is not a demo", async ({ page }) => {
  await page.goto("/app");
  await open(page, "Pharmacy bill");
  await expect(badge(page)).toBeVisible();
  await page.goBack();
  await expect(demo(page)).toBeVisible();
  // Faked from here, as the stand-in for an upload would answer the demo too.
  await fakeScan(page);

  await sendPhoto(page);

  await expect(title(page)).toHaveText("Reading your prescription");
  await expect(badge(page)).toHaveCount(0);
  await expect(page.getByText("Sample Medical Store")).toHaveCount(0);
});

test("a saved prescription opened beside a demo is shown as itself", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  await page.addInitScript((saved) => {
    window.localStorage.setItem("nuskha:saved-prescriptions:v1", JSON.stringify([saved]));
  }, { ...explanation, id, secret, createdAt: "2026-12-20T10:00:00.000Z", person: "Dad", clips: {}, messages: [] });
  await page.route("**/api/scan/*/speech", (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto("/app");
  await open(page, "Clear one");
  await expect(badge(page)).toBeVisible();

  await page.getByRole("list", { name: "Your prescriptions" }).getByRole("button", { name: /Dad/ }).click();

  await expect(page.getByRole("heading", { name: "Aspirin 75 mg" })).toBeVisible();
  await expect(badge(page)).toHaveCount(0);
  await expect(messageBox(page)).toBeVisible();
});

test("Home offers no demo when demo mode is off", async ({ page }) => {
  await page.route("**/api/demo", (route) => route.fulfill({ json: { demo: false } }));
  const answered = page.waitForResponse("**/api/demo");

  await page.goto("/app");
  await answered;

  await expect(demo(page)).toHaveCount(0);
});

test("the demo choices fit a 360-wide phone at Large text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.addInitScript(() => window.localStorage.setItem("nuskha.text-size.v1", "large"));
  await page.goto("/app");
  await expect(demo(page).getByRole("button", { name: "Pharmacy bill" })).toBeVisible();

  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
});

test("with the demo offered, Home still fits one phone screen", async ({ page }) => {
  await page.goto("/app");
  await expect(demo(page).getByRole("button", { name: "Pharmacy bill" })).toBeVisible();

  await expect(page.getByRole("textbox")).toBeInViewport({ ratio: 1 });
});
