/**
 * The launch safety tests that only the screen can show (phase 10). The rest,
 * and what the server reads from a paper, are in tests/safety/.
 */
import { expect, test, type Page } from "@playwright/test";
import { explanation, id, openExplanation, secret } from "./explained";
import { fakeMicrophone } from "./microphone";

const [aspirin] = explanation.medicines;

const card = (page: Page) => page.getByRole("region", { name: "Pharmacist printout" });

/** The printout sits in the Tools sheet, which has to be open to print it. */
async function printCard(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Tools" }).click();
  await page.emulateMedia({ media: "print" });
}

test("safety 2 and 3: the printed card carries no value that could not be read", async ({ page }) => {
  await openExplanation(page, {
    medicines: [
      aspirin,
      {
        ...aspirin,
        name: { value: "Zyxal", state: "missing" },
        strength: { value: "750 mg", state: "missing" },
        frequency: { value: "7-7-7", state: "missing" },
        originalLine: { value: "Zyxal 750 mg 7-7-7", state: "missing" },
        spokenSentence: "The name and how often are not clear.",
      },
    ],
  });

  await printCard(page);

  await expect(card(page)).toContainText("not clear");
  await expect(card(page)).not.toContainText(/Zyxal|750|7-7-7/);
  await expect(page.getByRole("region", { name: "Dose timeline" })).not.toContainText("Zyxal");
});

test("safety 5: the printed card for the pharmacist ends with the safety line", async ({ page }) => {
  await openExplanation(page);

  await printCard(page);

  await expect(card(page)).toContainText("Aspirin");
  expect((await card(page).innerText()).trim().endsWith(explanation.safetyLine)).toBe(true);
});

test("safety 6: from photo to answer and family audio with taps and voice only", async ({ page }) => {
  // Nothing may be typed: any key press fails the test.
  await page.addInitScript(() => {
    const typed = ((window as unknown as { typed: string[] }).typed = [] as string[]);
    window.addEventListener("keydown", (event) => typed.push(event.key), true);
  });
  await fakeMicrophone(page);
  await page.route("**/api/scan", (route) => route.fulfill({ json: { id, secret } }));
  await page.route(`**/api/scan/${id}`, (route) =>
    route.fulfill({ json: { status: "ready", summary: null, timedOut: false, notSurePrescription: false, partial: false } }),
  );
  await page.route(`**/api/scan/${id}/explain`, (route) => route.fulfill({ json: explanation }));
  await page.route(`**/api/scan/${id}/speech`, (route) => route.fulfill({ contentType: "audio/wav", body: "clip" }));
  await page.route("**/api/ask", (route) =>
    route.request().headers()["content-type"].startsWith("multipart/form-data")
      ? route.fulfill({ json: { transcript: "How many days?" } })
      : route.fulfill({ json: { kind: "answer", text: "Take it for 5 days.", sources: [], language: "en-IN", audio: null } }),
  );
  await page.route(`**/api/scan/${id}/share**`, (route) => route.fulfill({ contentType: "audio/mp4", body: "m4a" }));

  await page.goto("/app");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Take photo" }).click();
  await (await chooser).setFiles({ name: "rx.jpg", mimeType: "image/jpeg", buffer: Buffer.from("fake-jpeg") });
  await page.getByRole("button", { name: "Use this photo" }).click();

  await expect(page.getByRole("heading", { name: "Aspirin 75 mg" })).toBeVisible();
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
  await openExplanation(page);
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
