/**
 * The launch safety tests that only the screen can show (phase 10). The rest,
 * and what the server reads from a paper, are in tests/safety/.
 */
import { expect, test, type Page } from "@playwright/test";
import { explanation, id, secret } from "./explained";
import { sendPhoto } from "./helpers";
import { fakeMicrophone } from "./microphone";

const [aspirin] = explanation.medicines;
const CONVERSATION = "conversation-for-safety-test";

/** Opens a stubbed prescription through the current server-prefs + upload flow. */
async function openSafetyScan(page: Page, medicines = explanation.medicines) {
  const readyExplanation = { ...explanation, medicines };
  await page.route("**/api/scan", (route) => route.fulfill({ json: { id, secret, conversationId: CONVERSATION } }));
  await page.route(`**/api/scan/${id}`, (route) =>
    route.fulfill({
      json: {
        status: "ready",
        summary: null,
        timedOut: false,
        notSurePrescription: false,
        partial: false,
        conversationId: CONVERSATION,
        explanation: readyExplanation,
        pages: [],
        turns: [],
      },
    }),
  );
  await page.route(`**/api/scan/${id}/explain`, (route) => route.fulfill({ json: readyExplanation }));
  await page.route(`**/api/scan/${id}/speech`, (route) => route.fulfill({ contentType: "audio/wav", body: "clip" }));
  await page.route(`**/api/conversations/${CONVERSATION}`, (route) =>
    route.fulfill({
      json: {
        id: CONVERSATION,
        createdAt: "2026-12-27T10:00:00.000Z",
        scans: [{ ...readyExplanation, createdAt: "2026-12-27T10:00:00.000Z", person: null, explanationSummary: readyExplanation.summary, pages: [], turns: [] }],
        comparison: null,
      },
    }),
  );

  // Returning user: skip the first-visit language screen.
  await page.request.put("/api/prefs", { data: { language: "en-IN" } });
  await page.goto("/app");
  // Dismiss the post-signup phone numbers step when shown.
  const skipPhones = page.getByRole("button", { name: "Skip for now" });
  const upload = page.getByRole("button", { name: "Upload" });
  await expect(skipPhones.or(upload).first()).toBeVisible();
  if (await skipPhones.isVisible()) await skipPhones.click();
  await sendPhoto(page);
  await expect(page.getByRole("heading", { name: "Aspirin 75 mg" })).toBeVisible();
}

test("safety 2 and 3: the screen and panel carry no value that could not be read", async ({ page }) => {
  await openSafetyScan(page, [
    aspirin,
    {
      ...aspirin,
      name: { value: "Zyxal", state: "missing" },
      strength: { value: "750 mg", state: "missing" },
      frequency: { value: "7-7-7", state: "missing" },
      originalLine: { value: "Zyxal 750 mg 7-7-7", state: "missing" },
      spokenSentence: "The name and how often are not clear.",
    },
  ]);

  const main = page.getByRole("main");
  await expect(main).toContainText("not clear");
  await expect(main).not.toContainText(/Zyxal|750|7-7-7/);

  await page.setViewportSize({ width: 1440, height: 900 });
  const panel = page.getByRole("complementary", { name: "Prescription" });
  await expect(panel).not.toContainText(/Zyxal|750|7-7-7/);
});

test("safety 5: the medicines view and panel show the safety line", async ({ page }) => {
  await openSafetyScan(page);

  await expect(page.locator("footer")).toContainText(explanation.safetyLine);

  await page.setViewportSize({ width: 1440, height: 900 });
  const panel = page.getByRole("complementary", { name: "Prescription" });
  await expect(panel).toContainText(explanation.safetyLine);
});

test("safety 6: from photo to answer and family audio with taps and voice only", async ({ page }) => {
  // Nothing may be typed: any key press fails the test.
  await page.addInitScript(() => {
    const typed = ((window as unknown as { typed: string[] }).typed = [] as string[]);
    window.addEventListener("keydown", (event) => typed.push(event.key), true);
  });
  await fakeMicrophone(page);
  await page.route("**/api/ask", (route) =>
    route.request().headers()["content-type"].startsWith("multipart/form-data")
      ? route.fulfill({ json: { transcript: "How many days?" } })
      : route.fulfill({ json: { kind: "answer", text: "Take it for 5 days.", sources: [], language: "en-IN", audio: null } }),
  );
  await page.route(`**/api/scan/${id}/share**`, (route) => route.fulfill({ contentType: "audio/mp4", body: "m4a" }));

  await openSafetyScan(page);
  await page.getByRole("button", { name: "Play all" }).click();
  await page.getByRole("button", { name: "Speak" }).click();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("region", { name: "Prescription questions" })).toContainText("Take it for 5 days.");

  await page.getByRole("button", { name: "Send to family" }).click();
  await page.getByRole("button", { name: "Mom" }).or(page.getByRole("radio", { name: "Mom" })).click();
  await expect(page.getByRole("link", { name: "Download audio" })).toBeVisible();

  expect(await page.evaluate(() => (window as unknown as { typed: string[] }).typed)).toEqual([]);
});

test("safety 8: BD has no morning or night boxes on any screen", async ({ page }) => {
  await openSafetyScan(page);
  const morningOrNight = page.getByRole("img", { name: /morning|night/i });

  const medicine = page.getByRole("article").filter({ hasText: "Aspirin" });
  await expect(medicine).toContainText("2 times a day");
  await expect(morningOrNight).toHaveCount(0);
  await expect(page.getByRole("main")).not.toContainText(/\b\d{1,2}:\d{2}\s*(am|pm)\b/i);

  await medicine.getByRole("button").click();
  await expect(page.getByRole("dialog")).toContainText("2 times a day");
  await expect(morningOrNight).toHaveCount(0);
  await page.keyboard.press("Escape");

  // A computer has a panel with "Every day": BD sits under Other there.
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByRole("list", { name: "Morning" })).toHaveText("Nothing");
  await expect(page.getByRole("list", { name: "Night" })).toHaveText("Nothing");
  await expect(page.getByRole("list", { name: "Other" })).toContainText("Aspirin");
});
