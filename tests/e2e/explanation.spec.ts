import { expect, test, type Page } from "@playwright/test";

const id = "prescription-for-browser-test";
const secret = "device-secret-for-browser-test";

const explanation = {
  id,
  status: "ready",
  summary: "Here is what your prescription says.",
  safetyLine: "This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.",
  notSurePrescription: false,
  partial: false,
  cached: false,
  medicines: [{
    name: { value: "Aspirin", state: "ok" },
    genericName: { value: null, state: "missing" },
    strength: { value: "75 mg", state: "ok" },
    form: { value: "tablet", state: "ok" },
    dose: { value: "1", state: "ok" },
    frequency: { value: "BD", state: "ok" },
    timesPerDay: { value: 2, state: "ok" },
    boxes: { value: null, state: "missing" },
    whenNeeded: { value: false, state: "ok" },
    foodTiming: { value: null, state: "missing" },
    days: { value: 5, state: "ok" },
    otherInstructions: { value: null, state: "missing" },
    originalLine: { value: "Aspirin 75 mg BD x 5 days", state: "ok" },
    spokenSentence: "Aspirin 75 mg. Take one tablet twice a day for 5 days.",
    clipPath: null,
  }],
};

async function openExplanation(page: Page) {
  await page.addInitScript(({ storageKey, value }) => {
    window.localStorage.setItem(storageKey, JSON.stringify(value));
    class MockAudio extends EventTarget {
      playbackRate = 1;
      setAttribute() {}
      play() {
        window.dispatchEvent(new Event("nuskha:audio-play"));
        window.setTimeout(() => this.dispatchEvent(new Event("ended")), 0);
        return Promise.resolve();
      }
      pause() {}
    }
    Object.defineProperty(window, "Audio", { configurable: true, value: MockAudio });
    URL.createObjectURL = () => "blob:mock-audio";
    URL.revokeObjectURL = () => {};
  }, { storageKey: "nuskha.active-scan.v1", value: { id, secret } });

  await page.route(`**/api/scan/${id}`, async (route) => {
    await route.fulfill({ json: { status: "ready", summary: null, timedOut: false, notSurePrescription: false, partial: false } });
  });
  await page.route(`**/api/scan/${id}/explain`, async (route) => {
    await route.fulfill({ json: explanation });
  });

  const speechRequests: Array<{ clip: unknown; pace: number }> = [];
  await page.route(`**/api/scan/${id}/speech`, async (route) => {
    speechRequests.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: "audio/wav", body: "fake-wav" });
  });

  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Aspirin" })).toBeVisible();
  // The reading ends by having the summary recorded. Tests look at what Play asks for.
  speechRequests.length = 0;
  return speechRequests;
}

test("shows explanation text without playing or requesting any medicine audio", async ({ page }) => {
  const speechRequests = await openExplanation(page);

  await expect(page.getByText(explanation.medicines[0].spokenSentence)).toBeVisible();
  await expect(page.getByText(explanation.summary)).toBeVisible();
  expect(speechRequests).toEqual([]);
});

test("plays summary, medicines, and safety in order at the selected pace", async ({ page }) => {
  const speechRequests = await openExplanation(page);
  await page.getByLabel("Speaking speed").selectOption("1.25");
  await page.getByRole("button", { name: "Play all" }).click();

  await expect.poll(() => speechRequests.length).toBe(3);
  expect(speechRequests).toEqual([
    { clip: "summary", pace: 1.25 },
    { clip: { kind: "medicine", index: 0 }, pace: 1.25 },
    { clip: "safety", pace: 1.25 },
  ]);
});

test("keeps explanation text visible and offers a retry when speech fails", async ({ page }) => {
  await openExplanation(page);
  let attempts = 0;
  await page.unroute(`**/api/scan/${id}/speech`);
  await page.route(`**/api/scan/${id}/speech`, async (route) => {
    attempts += 1;
    await route.fulfill({ status: attempts === 1 ? 503 : 200, contentType: "audio/wav", body: "fake-wav" });
  });
  await page.getByRole("button", { name: "Play Aspirin" }).click();

  await expect(page.getByText(explanation.medicines[0].spokenSentence)).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry audio" })).toBeVisible();
  await page.getByRole("button", { name: "Retry audio" }).click();
  await expect.poll(() => attempts).toBe(2);
});
