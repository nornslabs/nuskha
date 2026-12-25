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

/**
 * A stand-in for the phone's audio. A clip ends by itself after `clipMs`, or
 * never when null. `window.sounding` counts the clips heard at this moment.
 */
async function openExplanation(page: Page, { clipMs = 0 as number | null, pace = 1 } = {}) {
  await page.addInitScript(({ storageKey, value, clipMs, pace }) => {
    window.localStorage.setItem(storageKey, JSON.stringify(value));
    window.localStorage.setItem("nuskha.speech.pace", String(pace));
    const heard = window as unknown as { sounding: number };
    heard.sounding = 0;
    class MockAudio extends EventTarget {
      private on = false;
      setAttribute() {}
      play() {
        this.on = true;
        heard.sounding += 1;
        if (clipMs !== null) {
          window.setTimeout(() => {
            this.pause();
            this.dispatchEvent(new Event("ended"));
          }, clipMs);
        }
        return Promise.resolve();
      }
      pause() {
        if (this.on) heard.sounding -= 1;
        this.on = false;
      }
    }
    Object.defineProperty(window, "Audio", { configurable: true, value: MockAudio });
    URL.createObjectURL = () => "blob:mock-audio";
    URL.revokeObjectURL = () => {};
  }, { storageKey: "nuskha.active-scan.v1", value: { id, secret }, clipMs, pace });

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
  await expect(page.getByRole("heading", { name: "Aspirin 75 mg" })).toBeVisible();
  // The reading ends by having the summary recorded. Tests look at what Play asks for.
  speechRequests.length = 0;
  return speechRequests;
}

const sounding = (page: Page) => page.evaluate(() => (window as unknown as { sounding: number }).sounding);
const card = (page: Page) => page.getByRole("main").getByRole("article");

test("shows the real result on the Medicines screen before requesting any audio", async ({ page }) => {
  const speechRequests = await openExplanation(page);

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("1 medicine");
  await expect(card(page)).toContainText(explanation.medicines[0].spokenSentence);
  await expect(card(page)).toContainText("2 times a day");
  await expect(page.getByText(explanation.summary)).toBeVisible();
  expect(speechRequests).toEqual([]);
});

test("Back leaves Medicines for Home, not for the reading steps", async ({ page }) => {
  await openExplanation(page);

  await page.goBack();

  await expect(page.getByRole("button", { name: "Take photo" })).toBeVisible();
});

test("plays summary, medicines, and safety line in order at the saved speed", async ({ page }) => {
  const speechRequests = await openExplanation(page, { pace: 1.25 });
  await page.getByRole("button", { name: "Play all" }).click();

  await expect.poll(() => speechRequests.length).toBe(3);
  expect(speechRequests).toEqual([
    { clip: "summary", pace: 1.25 },
    { clip: { kind: "medicine", index: 0 }, pace: 1.25 },
    { clip: "safety", pace: 1.25 },
  ]);
  await expect(page.getByRole("button", { name: "Play all" })).toBeVisible();
});

test("only one clip plays at a time, and Stop silences it", async ({ page }) => {
  await openExplanation(page, { clipMs: null });

  await page.getByRole("button", { name: "Play all" }).click();
  await expect.poll(() => sounding(page)).toBe(1);
  await page.getByRole("button", { name: "Stop" }).click();
  await expect.poll(() => sounding(page)).toBe(0);
  await page.getByRole("button", { name: "Play all" }).click();

  await expect.poll(() => sounding(page)).toBe(1);
});

test("picks out the card being heard", async ({ page }) => {
  await openExplanation(page, { clipMs: 700 });
  await page.getByRole("button", { name: "Play all" }).click();

  await expect(card(page)).toHaveAttribute("data-playing", "true");
  await expect(card(page)).not.toHaveAttribute("data-playing");
});

test("audio stops when the screen is left", async ({ page }) => {
  await openExplanation(page, { clipMs: null });
  await page.getByRole("button", { name: "Play all" }).click();
  await expect.poll(() => sounding(page)).toBe(1);

  await page.goBack();

  await expect.poll(() => sounding(page)).toBe(0);
});

test("keeps explanation text visible and retries from the clip that failed", async ({ page }) => {
  await openExplanation(page);
  const clips: unknown[] = [];
  await page.unroute(`**/api/scan/${id}/speech`);
  await page.route(`**/api/scan/${id}/speech`, async (route) => {
    clips.push(route.request().postDataJSON().clip);
    await route.fulfill({ status: clips.length === 2 ? 503 : 200, contentType: "audio/wav", body: "fake-wav" });
  });
  await page.getByRole("button", { name: "Play all" }).click();

  await expect(page.getByText("Audio did not load. Try again.")).toBeVisible();
  await expect(card(page)).toContainText(explanation.medicines[0].spokenSentence);
  await page.getByRole("button", { name: "Retry audio" }).click();

  const medicine = { kind: "medicine", index: 0 };
  await expect.poll(() => clips).toEqual(["summary", medicine, medicine, "safety"]);
});
