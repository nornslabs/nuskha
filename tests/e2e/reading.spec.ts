import { expect, test, type Page } from "@playwright/test";
import { pantoprazole } from "../../app/app/_sample/medicines";
import { checking, fakeScan, scan, sendPhoto } from "./helpers";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const HOME = "Your prescription, explained";
const LABELS = ["It is a prescription", "Reading the medicines", "Writing in simple words", "Recording the audio"];

/** Each step's state, as a screen reader hears it. */
const steps = (page: Page, states: readonly string[]) =>
  expect(page.getByRole("main").getByRole("listitem")).toHaveText(LABELS.map((label, i) => `${label}, ${states[i]}`));

const explanation = { language: "en-IN", summary: "A summary.", safetyLine: "", medicines: [pantoprazole], notSurePrescription: false, partial: false };

/** A request that stays unanswered until the test answers it. */
function held() {
  const { promise, resolve } = Promise.withResolvers<void>();
  return { promise, release: () => resolve() };
}

test("the four steps follow the real progress of the reading", async ({ page }) => {
  await fakeScan(page);
  let status = "checking";
  await page.route(`**/api/scan/${scan.id}`, (route) => route.fulfill({ json: { ...checking, status } }));
  const explain = held();
  await page.route(`**/api/scan/${scan.id}/explain`, async (route) => {
    await explain.promise;
    await route.fulfill({ json: explanation });
  });
  const record = held();
  const recordings: unknown[] = [];
  await page.route(`**/api/scan/${scan.id}/speech`, async (route) => {
    recordings.push(route.request().postDataJSON());
    await record.promise;
    await route.fulfill({ contentType: "audio/wav", body: "fake-wav" });
  });

  await page.goto("/app");
  await sendPhoto(page);

  await expect(title(page)).toHaveText("Reading your prescription");
  await expect(page.getByRole("img", { name: "Your prescription photo" })).toBeVisible();
  await steps(page, ["in progress", "waiting", "waiting", "waiting"]);

  // Time alone moves nothing.
  await page.waitForTimeout(3_000);
  await steps(page, ["in progress", "waiting", "waiting", "waiting"]);

  status = "reading";
  await steps(page, ["done", "in progress", "waiting", "waiting"]);

  status = "ready";
  await steps(page, ["done", "done", "in progress", "waiting"]);

  explain.release();
  await steps(page, ["done", "done", "done", "in progress"]);
  expect(recordings).toEqual([{ clip: "summary", pace: 1 }]);

  record.release();
  await expect(page.getByText("A summary.")).toBeVisible();
});

test("the explanation is still shown when the recording fails", async ({ page }) => {
  await fakeScan(page);
  await page.route(`**/api/scan/${scan.id}`, (route) => route.fulfill({ json: { ...checking, status: "ready" } }));
  await page.route(`**/api/scan/${scan.id}/explain`, (route) => route.fulfill({ json: explanation }));
  await page.route(`**/api/scan/${scan.id}/speech`, (route) => route.abort());

  await page.goto("/app");
  await sendPhoto(page);

  await expect(page.getByText("A summary.")).toBeVisible();
});

test("Cancel returns Home, stops asking, and forgets the prescription", async ({ page }) => {
  await fakeScan(page);
  let polls = 0;
  await page.route(`**/api/scan/${scan.id}`, (route) => {
    polls += 1;
    return route.fulfill({ json: checking });
  });
  await page.goto("/app");
  await sendPhoto(page);
  await expect.poll(() => polls).toBe(1);

  await page.getByRole("button", { name: "Cancel" }).click();

  await expect(title(page)).toHaveText(HOME);
  await page.waitForTimeout(2_500);
  expect(polls).toBe(1);
  await page.reload();
  await expect(title(page)).toHaveText(HOME);
});

test("an upload that answers after Cancel is ignored", async ({ page }) => {
  await fakeScan(page);
  const upload = held();
  await page.route("**/api/scan", async (route) => {
    await upload.promise;
    await route.fulfill({ json: scan });
  });
  await page.goto("/app");
  await sendPhoto(page);
  await steps(page, ["in progress", "waiting", "waiting", "waiting"]);

  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(title(page)).toHaveText(HOME);
  const late = page.waitForResponse("**/api/scan");
  upload.release();
  await late;
  await page.waitForTimeout(300);

  await expect(title(page)).toHaveText(HOME);
  await page.reload();
  await expect(title(page)).toHaveText(HOME);
});
