import { expect, type Page } from "@playwright/test";

// A real, explained prescription: the scan API stubbed and the phone's audio faked.
export const id = "prescription-for-browser-test";
export const secret = "device-secret-for-browser-test";

export const explanation = {
  id,
  status: "ready",
  language: "en-IN",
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
export async function openExplanation(
  page: Page,
  { clipMs = 0 as number | null, pace = 1, medicines = explanation.medicines, notSurePrescription = false, partial = false } = {},
) {
  await page.addInitScript(({ storageKey, value, clipMs, pace }) => {
    window.localStorage.setItem(storageKey, JSON.stringify(value));
    window.localStorage.setItem("nuskha.speech.pace", String(pace));
    const heard = window as unknown as { sounding: number; rates?: number[] };
    heard.sounding = 0;
    class MockAudio extends EventTarget {
      private on = false;
      playbackRate = 1;
      setAttribute() {}
      play() {
        this.on = true;
        heard.sounding += 1;
        heard.rates = [...(heard.rates ?? []), this.playbackRate];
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
    await route.fulfill({ json: { ...explanation, medicines, notSurePrescription, partial } });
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

/** The speed each clip was played at, in order. */
export const rates = (page: Page) => page.evaluate(() => (window as unknown as { rates?: number[] }).rates ?? []);

export const sounding = (page: Page) => page.evaluate(() => (window as unknown as { sounding: number }).sounding);
