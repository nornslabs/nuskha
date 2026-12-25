import { expect, test, type Page } from "@playwright/test";
import { expectReadableOverHaze } from "./contrast";
import { id, openExplanation, secret, sounding } from "./explained";
import { fakeMicrophone } from "./microphone";

const QUESTION = "How many days?";
const answer = {
  kind: "answer",
  text: "Take it for 5 days.",
  sources: [{ medicine: "Aspirin", originalLine: "Aspirin 75 mg BD x 5 days" }],
  language: "en-IN",
  audio: Buffer.from("fake-wav").toString("base64"),
};

const field = (page: Page) => page.getByRole("textbox", { name: "Ask about your prescription" });
const turns = (page: Page) => page.getByRole("region", { name: "Prescription questions" });
const listening = (page: Page) => page.getByRole("heading", { level: 1, name: /Listening/ });
const micOff = (page: Page) => page.getByRole("heading", { name: "Your microphone is off" });
const speak = (page: Page) => page.getByRole("button", { name: "Speak" }).click();
const send = (page: Page) => page.getByRole("button", { name: "Send", exact: true }).click();
const cancel = (page: Page) => page.getByRole("button", { name: "Cancel recording" }).click();

/** Answers both halves of /api/ask and records what was sent. */
async function fakeAsk(page: Page, heard: { status: number; json: object } = { status: 200, json: { transcript: QUESTION } }) {
  const asked: Array<{ secret: string; recording: boolean }> = [];
  await page.route("**/api/ask", async (route) => {
    const request = route.request();
    const recording = request.headers()["content-type"].startsWith("multipart/form-data");
    asked.push({ secret: request.headers()["x-prescription-secret"], recording });
    if (!recording) return route.fulfill({ json: answer });
    expect(request.postData()).toContain(id);
    await route.fulfill(heard);
  });
  return asked;
}

/** How much of the wave's canvas is painted. */
const waveSize = (page: Page) =>
  page.getByRole("img", { name: "Microphone voice level" }).evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    let painted = 0;
    for (let i = 3; i < data.length; i += 4) painted += data[i];
    return painted;
  });

test("the wave follows the microphone and the timer counts", async ({ page }) => {
  const mic = await fakeMicrophone(page);
  await openExplanation(page);
  await page.clock.install();

  await speak(page);

  await expect(listening(page)).toContainText("English");
  await expect(page.getByRole("timer")).toHaveText("0:00");
  await page.clock.runFor(10_000);
  await expect(page.getByRole("timer")).toHaveText("0:10");

  await page.clock.runFor(500);
  const quiet = await waveSize(page);
  await mic.set({ loudness: 1 });
  await page.clock.runFor(500);
  expect(await waveSize(page)).toBeGreaterThan(quiet * 1.5);
});

test("Cancel discards the recording", async ({ page }) => {
  const mic = await fakeMicrophone(page);
  await openExplanation(page);
  const asked = await fakeAsk(page);

  await speak(page);
  await expect.poll(mic.open).toBe(1);
  await cancel(page);

  await expect(page.getByRole("heading", { name: "Aspirin 75 mg" })).toBeVisible();
  await expect.poll(mic.open).toBe(0);
  expect(asked).toEqual([]);
  await expect(turns(page)).toBeHidden();
});

test("Send leads to the spoken question and its answer on Answers", async ({ page }) => {
  const mic = await fakeMicrophone(page);
  await openExplanation(page, { clipMs: null });
  const asked = await fakeAsk(page);

  await speak(page);
  await send(page);

  await expect(turns(page)).toContainText(QUESTION);
  await expect(turns(page)).toContainText(answer.text);
  expect(asked).toEqual([
    { secret, recording: true },
    { secret, recording: false },
  ]);
  await expect.poll(mic.open).toBe(0);
  await expect.poll(() => sounding(page)).toBe(1);

  // Asking again from Answers, then Back once, returns to the medicines.
  await speak(page);
  await expect(listening(page)).toBeVisible();
  await send(page);
  await expect(turns(page).getByText(answer.text)).toHaveCount(2);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Aspirin 75 mg" })).toBeVisible();
});

test("words that were not heard can be recorded again", async ({ page }) => {
  const mic = await fakeMicrophone(page);
  await openExplanation(page);
  await fakeAsk(page, { status: 422, json: { error: "not_heard", message: "I could not hear that. Please try again." } });

  await speak(page);
  await send(page);
  await expect(page.getByText("I could not hear that. Please try again.")).toBeVisible();

  await speak(page);
  await expect.poll(mic.open).toBe(1);
  await expect(page.getByText("I could not hear that. Please try again.")).toBeHidden();
});

test("a refused microphone shows Microphone off, and Try again records once it is allowed", async ({ page }) => {
  const mic = await fakeMicrophone(page, { refused: true });
  await openExplanation(page);

  await speak(page);
  await expect(micOff(page)).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(micOff(page)).toBeVisible();

  await mic.set({ refused: false });
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(listening(page)).toBeVisible();
  await expect.poll(mic.open).toBe(1);

  await page.goBack();
  await expect(page.getByRole("heading", { name: "Aspirin 75 mg" })).toBeVisible();
  await expect.poll(mic.open).toBe(0);
});

test("Type instead returns to the message box, ready to type", async ({ page }) => {
  await fakeMicrophone(page, { refused: true });
  await openExplanation(page);

  await speak(page);
  await page.getByRole("button", { name: "Type instead" }).click();

  await expect(page.getByRole("heading", { name: "Aspirin 75 mg" })).toBeVisible();
  await expect(field(page)).toBeFocused();
});

async function openState(page: Page, title: string) {
  await page.goto("/app/test");
  await page.getByRole("button", { name: title, exact: true }).click();
}

test("Ask by voice from the test menu sends a sample question and gets a sample answer", async ({ page }) => {
  await fakeMicrophone(page);
  const asked = await fakeAsk(page);
  await openState(page, "Ask by voice");

  await expect(page.getByText("Can I take two tablets?")).toBeVisible();
  await send(page);

  await expect(turns(page).getByText("Can I take two tablets?")).toHaveCount(2);
  expect(asked).toEqual([]);
});

test("Type instead works from the test menu too", async ({ page }) => {
  await openState(page, "Microphone off");

  await page.getByRole("button", { name: "Type instead" }).click();

  await expect(field(page)).toBeFocused();
});

for (const [title, shows] of [["Ask by voice", "Can I take two tablets?"], ["Microphone off", "Try again"]]) {
  test(`${title} stays readable and fits a 360-wide phone at Large text`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.addInitScript(() => window.localStorage.setItem("nuskha.text-size.v1", "large"));
    await fakeMicrophone(page);
    await openState(page, title);

    await expect(page.getByText(shows)).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    // Wait for any rise animation before measuring.
    await page.waitForTimeout(1000);
    await expectReadableOverHaze(page.locator("[data-haze]").locator(".."), title);
  });
}
