import { expect, test, type Page } from "@playwright/test";
import { explanation } from "./explained";
import { sendPhoto } from "./helpers";

const DELETED = "Photo deleted for your privacy";
const CONVERSATION = "conversation-for-browser-test";
const OPEN = { id: "open-prescription", secret: "device-secret-for-browser-test", conversationId: CONVERSATION };
const EARLIER = "earlier-prescription";

const pages = (photosDeleted: boolean) =>
  [0, 1].map((index) => ({
    page_index: index,
    status: "extracted",
    doc_type: "Prescription",
    error: null,
    ...(photosDeleted ? { photo_deleted: true } : {}),
  }));

const entry = (id: string) => ({
  ...explanation,
  id,
  createdAt: "2026-12-01T10:00:00.000Z",
  person: null,
  explanationSummary: explanation.summary,
  pages: pages(true),
  turns: [],
});

/** Opens a prescription in a conversation with an earlier one, whose photos have gone. */
async function open(page: Page, openPhotosDeleted: boolean) {
  const asked: string[] = [];
  await page.route("**/api/scan/*/pages/*/image", (route) => {
    asked.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 404, json: { error: "not_found" } });
  });
  await page.route("**/api/scan", (route) => route.fulfill({ json: OPEN }));
  await page.route(`**/api/scan/${OPEN.id}`, (route) =>
    route.fulfill({
      json: {
        status: "ready", summary: null, timedOut: false, notSurePrescription: false, partial: false,
        conversationId: CONVERSATION, explanation, pages: pages(openPhotosDeleted),
      },
    }),
  );
  await page.route(`**/api/conversations/${CONVERSATION}`, (route) =>
    route.fulfill({
      json: { id: CONVERSATION, createdAt: "2026-12-01T10:00:00.000Z", scans: [entry(OPEN.id), entry(EARLIER)], comparison: null },
    }),
  );
  // Not a first visit, which asks for a language.
  await page.request.put("/api/prefs", { data: { language: "en-IN" } });
  await page.goto("/app");
  // The fake picture cannot be drawn, so this device holds no copy of its own.
  await sendPhoto(page);
  await expect(page.getByRole("heading", { name: "Aspirin 75 mg" })).toHaveCount(2);
  return asked;
}

/** Pictures the browser tried to show and could not. */
const broken = (page: Page) =>
  page.locator("img").evaluateAll((all) =>
    (all as HTMLImageElement[]).filter((img) => img.complete && img.naturalWidth === 0).length,
  );

test("a prescription whose photos have gone says so, on its own and as an earlier one", async ({ page }) => {
  const asked = await open(page, true);

  await expect(page.getByRole("main").getByText(DELETED)).toHaveCount(2);
  expect(await broken(page)).toBe(0);
  expect(asked).toEqual([]);
});

test("a photo that does not load leaves no broken picture, and is not said to be deleted", async ({ page }) => {
  const asked = await open(page, false);

  await expect.poll(() => asked.length).toBe(2);
  await expect.poll(() => broken(page)).toBe(0);
  await expect(page.getByRole("button", { name: "Page 1" })).toBeVisible();
  // Only the earlier prescription's.
  await expect(page.getByRole("main").getByText(DELETED)).toHaveCount(1);
});
