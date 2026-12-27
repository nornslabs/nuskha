import { expect, test, type Page } from "@playwright/test";
import { metformin } from "../../app/app/_sample/medicines";
import { expectReadableOverHaze } from "./contrast";

async function openFromMenu(page: Page, entry: "Settings" | "Privacy and safety") {
  await page.goto("/app/test");
  await page.getByRole("button", { name: entry, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

const choice = (page: Page, setting: string, option: string) =>
  page.getByRole("radiogroup", { name: setting }).getByRole("radio", { name: option, exact: true });

test("answers are voice and text until changed, and the choice is remembered", async ({ page }) => {
  await openFromMenu(page, "Settings");
  await expect(choice(page, "Answers", "Voice and text")).toBeChecked();

  await choice(page, "Answers", "Text only").check();
  await page.reload();

  await expect(choice(page, "Answers", "Text only")).toBeChecked();
});

/** A ready prescription on the phone, with silent audio. Returns the speech requests. */
async function readyPrescription(page: Page) {
  const speech: Array<{ pace: number }> = [];
  await page.addInitScript(() => {
    window.localStorage.setItem("nuskha.active-scan.v1", JSON.stringify({ id: "rx", secret: "device-secret" }));
    window.HTMLMediaElement.prototype.play = () => Promise.resolve();
  });
  await page.route("**/api/scan/rx", (route) => route.fulfill({ json: { status: "ready", summary: null, timedOut: false } }));
  await page.route("**/api/scan/rx/explain", (route) =>
    route.fulfill({
      json: { id: "rx", status: "ready", language: "en-IN", summary: "Your prescription.", safetyLine: "Safety.", medicines: [metformin] },
    }),
  );
  await page.route("**/api/scan/rx/speech", (route) => {
    speech.push(route.request().postDataJSON());
    return route.fulfill({ contentType: "audio/wav", body: "fake-wav" });
  });
  return speech;
}

test("the speaking speed is remembered and changes playback", async ({ page }) => {
  const speech = await readyPrescription(page);
  await openFromMenu(page, "Settings");
  await expect(choice(page, "Speaking speed", "Normal")).toBeChecked();
  await choice(page, "Speaking speed", "Slow").check();

  await page.goto("/app");
  await expect(page.getByRole("button", { name: "Play all" })).toBeVisible();
  // The reading records the summary itself. Only what Play asks for counts here.
  speech.length = 0;
  await page.getByRole("button", { name: "Play all" }).click();

  await expect.poll(() => speech[0]?.pace).toBe(0.75);
});

test("the text size changes the whole app and is remembered", async ({ page }) => {
  await openFromMenu(page, "Settings");
  await expect(choice(page, "Text size", "Medium")).toBeChecked();
  await choice(page, "Text size", "Large").check();

  // Body text is 15px at Medium and 1.2x that at Large.
  await page.goto("/app");
  await expect(page.getByRole("button", { name: "Take photo" })).toHaveCSS("font-size", "18px");
});

test("the chosen language is used across the app", async ({ page }) => {
  await openFromMenu(page, "Settings");
  await expect(choice(page, "Language", "English")).toBeChecked();
  await choice(page, "Language", "Hindi हिन्दी").check();

  await page.goto("/app");
  await expect(page.getByRole("button", { name: "Language: हिन्दी" })).toBeVisible();
});

test("Privacy and safety opens from Settings, with Back returning", async ({ page }) => {
  await openFromMenu(page, "Settings");
  await expect(page.getByRole("button", { name: "Install the app" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete everything" })).toBeVisible();

  await page.getByRole("button", { name: "Privacy and safety" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What happens to your prescription");

  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Settings");
});

test("Privacy and safety shows the promises and the safety line", async ({ page }) => {
  await openFromMenu(page, "Privacy and safety");

  await expect(page.getByRole("listitem")).toHaveText([
    "Your photo is deleted in 24 hoursIt is used only to read your medicines.",
    "Your medicines and chat stay until you delete themYour prescription is there when you sign in again. You can delete it at any time.",
    "Family gets only the audioThe photo and the written text are never sent.",
    "Nuskha only says what is writtenIf something is unclear, it tells you to ask your pharmacist.",
    "It never changes a doseIt does not diagnose, or suggest starting or stopping a medicine.",
  ]);
  // S6, word for word from the product rules.
  await expect(
    page.getByText(
      "This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete all my prescriptions" })).toBeVisible();
});

for (const entry of ["Settings", "Privacy and safety"] as const) {
  test(`${entry} fits a 360-wide phone at Large text`, async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("nuskha.text-size.v1", "large"));
    await page.setViewportSize({ width: 360, height: 640 });
    await openFromMenu(page, entry);

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  });
}

for (const entry of ["Settings", "Privacy and safety"] as const) {
  for (const [size, width] of [["medium", 390], ["large", 360]] as const) {
    test(`${entry} stays readable over the haze at ${size} text`, async ({ page }) => {
      await page.addInitScript((value) => window.localStorage.setItem("nuskha.text-size.v1", value), size);
      await page.setViewportSize({ width, height: 844 });
      await openFromMenu(page, entry);
      // The headline has finished rising.
      await page.waitForFunction(() =>
        document.getAnimations().every((a) => a.effect?.getTiming().iterations !== 1 || a.playState === "finished"),
      );

      await expectReadableOverHaze(page.locator("[data-haze]").locator(".."), entry);
    });
  }
}
