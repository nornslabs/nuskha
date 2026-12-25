import { expect, test, type Page } from "@playwright/test";
import { audioOf, explanation, heard, id, keptClips, openExplanation } from "./explained";

const medicine = { index: 0 };
const all = (pace = 1) => [audioOf("summary", pace), audioOf(medicine, pace), audioOf("safety", pace)];
const playAll = (page: Page) => page.getByRole("button", { name: "Play all" });

/** Loses the connection, and comes back to the prescription from the screen that says so. */
async function goOffline(page: Page) {
  // A stubbed route still answers an offline page, so the server is cut off too.
  await page.route("**/api/scan/**", (route) => route.abort("internetdisconnected"));
  await page.context().setOffline(true);
  await expect(page.getByRole("heading", { level: 1, name: /offline|internet|connection/i })).toBeVisible();
  await page.goBack();
  await expect(playAll(page)).toBeVisible();
}

const card = (page: Page) => page.getByRole("main").getByRole("article");
const confirm = (page: Page) => page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true });
const kept = (pace = 1) => [
  `medicine-0: ${audioOf(medicine, pace)}`,
  `safety: ${audioOf("safety", pace)}`,
  `summary: ${audioOf("summary", pace)}`,
];

/** An explained prescription whose audio has all reached the device. */
async function openSavedWithAudio(page: Page) {
  const speech = await openExplanation(page);
  await expect.poll(() => keptClips(page)).toEqual(kept());
  speech.length = 0;
  return speech;
}

async function chooseSpeed(page: Page, speed: "Slow" | "Fast") {
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("radiogroup", { name: "Speaking speed" }).getByRole("radio", { name: speed }).check();
  await page.goBack();
  await page.goBack();
  await expect(playAll(page)).toBeVisible();
}

test("Play all, with the safety line, and each medicine play with no connection", async ({ page }) => {
  await openSavedWithAudio(page);
  await goOffline(page);

  await playAll(page).click();
  await expect.poll(() => heard(page)).toEqual(all());

  await card(page).getByRole("button").first().click();
  await page.getByRole("dialog").getByRole("button", { name: /listen|play|hear/i }).click();
  await expect.poll(() => heard(page)).toEqual([...all(), audioOf(medicine)]);
});

test("plays from the device once the server's copy has expired", async ({ page }) => {
  await openSavedWithAudio(page);
  await page.route("**/api/scan/**", (route) => route.fulfill({ status: 404, json: { error: "not_found" } }));
  await page.reload();

  await playAll(page).click();

  await expect.poll(() => heard(page)).toEqual(all());
});

test("plays the saved speed with no connection after the speed is changed", async ({ page }) => {
  await openSavedWithAudio(page);
  await goOffline(page);
  await chooseSpeed(page, "Slow");

  await playAll(page).click();

  await expect.poll(() => heard(page)).toEqual(all(1));
});

test("speaks at a newly chosen speed while the server can, and keeps the saved one", async ({ page }) => {
  await openSavedWithAudio(page);
  await chooseSpeed(page, "Slow");

  await playAll(page).click();

  await expect.poll(() => heard(page)).toEqual(all(0.75));
  expect(await keptClips(page)).toEqual(kept(1));
});

test("explaining in another language replaces the saved audio", async ({ page }) => {
  await openSavedWithAudio(page);
  const medicines = [{ ...explanation.medicines[0], spokenSentence: "दिन में दो बार।" }];
  await page.route(`**/api/scan/${id}/explain`, (route) =>
    route.fulfill({
      json: { ...explanation, language: "hi-IN", summary: "सारांश।", safetyLine: "सुरक्षा।", medicines },
    }),
  );
  await page.route(`**/api/scan/${id}/speech`, (route) => {
    const { clip } = route.request().postDataJSON();
    return route.fulfill({ contentType: "audio/wav", body: `hindi ${typeof clip === "string" ? clip : "medicine"}` });
  });

  await page.getByRole("button", { name: "Language: English" }).click();
  await page.getByRole("dialog").getByText("हिन्दी", { exact: true }).click();
  await expect.poll(() => keptClips(page)).toEqual([
    "medicine-0: hindi medicine",
    "safety: hindi safety",
    "summary: hindi summary",
  ]);
  await goOffline(page);
  await playAll(page).click();

  await expect.poll(() => heard(page)).toEqual(["hindi summary", "hindi medicine", "hindi safety"]);
});

test("deleting a prescription removes its audio", async ({ page }) => {
  await openSavedWithAudio(page);
  await page.getByRole("button", { name: "Menu" }).click();

  await page.getByRole("button", { name: /^Delete / }).click();
  await confirm(page).click();

  await expect.poll(() => keptClips(page)).toEqual([]);
});

test("deleting everything removes the audio", async ({ page }) => {
  await openSavedWithAudio(page);
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Settings" }).click();

  await page.getByRole("button", { name: "Delete everything" }).click();
  await confirm(page).click();

  await expect.poll(() => keptClips(page)).toEqual([]);
});

test("a full device store does not stop the prescription from being saved", async ({ page }) => {
  await page.addInitScript(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await openExplanation(page);

  await playAll(page).click();
  await expect.poll(() => heard(page)).toEqual(all());
  await page.getByRole("button", { name: "Menu" }).click();

  await expect(page.getByRole("button", { name: /1 medicine/ })).toBeVisible();
});

test("audio that cannot be fetched does not stop the prescription from being saved", async ({ page }) => {
  const server = { down: true };
  await openExplanation(page, { speechFails: () => server.down });

  await expect(card(page)).toContainText(explanation.medicines[0].spokenSentence);
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("button", { name: /1 medicine/ })).toBeVisible();
  await page.goBack();

  // What Play fetches once the server is back is kept after all.
  server.down = false;
  await playAll(page).click();
  await expect.poll(() => keptClips(page)).toEqual(kept());
});
