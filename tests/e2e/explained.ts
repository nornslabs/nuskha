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

/** What the stubbed server answers for a clip, so that a test can tell what was heard. */
export function audioOf(clip: string | { index: number }, pace = 1) {
  return `${typeof clip === "string" ? clip : `medicine-${clip.index}`} at ${pace}`;
}

/** The audio each played clip held, in order. */
export const heard = (page: Page) =>
  page.evaluate(() => Promise.all((window as unknown as { sounded: Blob[] }).sounded.map((blob) => blob.text())));

/** The audio held on the device, as "clip: what it says", in the order of the clip names. */
export const keptClips = (page: Page) =>
  page.evaluate(async () => {
    const done = <T,>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    if (!(await indexedDB.databases()).some(({ name }) => name === "nuskha-audio")) return [];
    const db = await done(indexedDB.open("nuskha-audio"));
    const store = db.transaction("clips").objectStore("clips");
    const [keys, values] = await Promise.all([done(store.getAllKeys()), done(store.getAll())]);
    db.close();
    return Promise.all(
      (keys as string[][]).map(async ([, name], at) => `${name}: ${await (values[at] as { audio: Blob }).audio.text()}`),
    );
  });

/**
 * A stand-in for the phone's audio. A clip ends by itself after `clipMs`, or
 * never when null. `window.sounding` counts the clips heard at this moment.
 */
export async function openExplanation(
  page: Page,
  { clipMs = 0 as number | null, pace = 1, medicines = explanation.medicines, notSurePrescription = false, partial = false,
    speechFails = (() => false) as (clip: unknown) => boolean,
  } = {},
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
    const sounded = ((window as unknown as { sounded: Blob[] }).sounded = [] as Blob[]);
    const realUrl = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      // Pictures are shown for real; only audio is faked.
      if ((blob as Blob).type.startsWith("image/")) return realUrl(blob);
      sounded.push(blob as Blob);
      return "blob:mock-audio";
    };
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
    const asked = route.request().postDataJSON() as { clip: string | { index: number }; pace: number };
    speechRequests.push(asked);
    if (speechFails(asked.clip)) return route.fulfill({ status: 503, json: { error: "unavailable" } });
    await route.fulfill({ status: 200, contentType: "audio/wav", body: audioOf(asked.clip, asked.pace) });
  });

  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Aspirin 75 mg" })).toBeVisible();
  // The reading ends by having every clip recorded for the saved copy, the safety
  // line last. Tests look at what is asked for after that.
  await expect.poll(() => speechRequests.some(({ clip }) => clip === "safety")).toBe(true);
  speechRequests.length = 0;
  return speechRequests;
}

/** The speed each clip was played at, in order. */
export const rates = (page: Page) => page.evaluate(() => (window as unknown as { rates?: number[] }).rates ?? []);

export const sounding = (page: Page) => page.evaluate(() => (window as unknown as { sounding: number }).sounding);
