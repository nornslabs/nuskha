import { devices, expect, test, type Page } from "@playwright/test";
import { savedSample } from "../../app/app/_sample/prescriptions";
import { openExplanation } from "./explained";

const ON_PHONE = savedSample(new Date()).map(({ id, createdAt, person, language, medicines, safetyLine }) => ({
  id, createdAt, person, language, medicines, safetyLine,
  secret: `secret-${id}`, summary: "Your prescription.", clips: {}, messages: [],
}));

const DAY = 24 * 60 * 60 * 1000;

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const takePhoto = (page: Page) => page.getByRole("button", { name: "Take photo" });
const offer = "Keep Nuskha on your phone";
/** The offer on Home. It waits there, and takes nothing over. */
const card = (page: Page) => page.getByRole("region", { name: offer });
const openOffer = (page: Page) => card(page).getByRole("button", { name: "Install" }).click();

/** A patient who has had a prescription read before. */
async function hasFinishedOne(page: Page) {
  await page.addInitScript((saved) => {
    window.localStorage.setItem("nuskha:saved-prescriptions:v1", JSON.stringify(saved));
  }, ON_PHONE);
}

/** The browser saying it can install the app. The test browser never says so itself. */
async function browserCanInstall(page: Page, outcome: "accepted" | "dismissed" = "accepted") {
  await page.evaluate((outcome) => {
    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => {
        const counted = window as unknown as { prompted?: number };
        counted.prompted = (counted.prompted ?? 0) + 1;
      },
      userChoice: Promise.resolve({ outcome }),
    });
    window.dispatchEvent(event);
  }, outcome);
}

const prompted = (page: Page) => page.evaluate(() => (window as unknown as { prompted?: number }).prompted ?? 0);

async function openHome(page: Page) {
  await page.goto("/app");
  await expect(takePhoto(page)).toBeVisible();
}

async function openInstallFromSettings(page: Page) {
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Install the app" }).click();
}

test("no offer before a prescription has been finished", async ({ page }) => {
  await openHome(page);
  await browserCanInstall(page);

  await expect(takePhoto(page)).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test("after the first finished prescription the offer takes over no tap", async ({ page }) => {
  await openExplanation(page);
  await browserCanInstall(page);
  await expect(page.getByRole("heading", { name: "Aspirin 75 mg" })).toBeVisible();

  await page.getByRole("button", { name: "New prescription" }).click();

  await expect(takePhoto(page)).toBeVisible();
  await expect(card(page)).toBeVisible();
  await expect(title(page)).not.toHaveText(offer);
  await openOffer(page);
  await expect(title(page)).toHaveText(offer);
});

test("Back from the offer does not bring it back, in this visit or the next", async ({ page }) => {
  await hasFinishedOne(page);
  await openHome(page);
  await browserCanInstall(page);
  await openOffer(page);
  await expect(title(page)).toHaveText(offer);

  await page.goBack();

  await expect(takePhoto(page)).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  await openHome(page);
  await browserCanInstall(page);
  await expect(takePhoto(page)).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

for (const [name, leave] of [
  ["Not now", (page: Page) => card(page).getByRole("button", { name: "Not now" }).click()],
  ["An offer left alone", async () => {}],
] as const) {
  test(`${name} is not followed by another offer for 30 days`, async ({ page }) => {
    const start = Date.now();
    await page.clock.setFixedTime(start);
    await hasFinishedOne(page);
    await openHome(page);
    await browserCanInstall(page);
    await expect(card(page)).toBeVisible();
    await leave(page);

    await page.clock.setFixedTime(start + 29 * DAY);
    await openHome(page);
    await browserCanInstall(page);
    await expect(takePhoto(page)).toBeVisible();
    await expect(card(page)).toHaveCount(0);

    await page.clock.setFixedTime(start + 31 * DAY);
    await openHome(page);
    await browserCanInstall(page);
    await expect(card(page)).toBeVisible();
  });
}

for (const outcome of ["accepted", "dismissed"] as const) {
  test(`Install opens the browser's prompt, which is ${outcome}`, async ({ page }) => {
    await hasFinishedOne(page);
    await openHome(page);
    await browserCanInstall(page, outcome);
    await openOffer(page);

    await page.getByRole("button", { name: "Add to home screen" }).click();

    await expect(takePhoto(page)).toBeVisible();
    await expect(card(page)).toHaveCount(0);
    expect(await prompted(page)).toBe(1);
  });
}

test("Install from Settings opens the browser's prompt", async ({ page }) => {
  await openHome(page);
  await browserCanInstall(page);
  await openInstallFromSettings(page);

  await page.getByRole("button", { name: "Add to home screen" }).click();

  await expect(title(page)).toHaveText("Settings");
  expect(await prompted(page)).toBe(1);
});

test.describe("on an iPhone", () => {
  // The browser stays Chromium; the app goes by what the phone says it is.
  test.use({ userAgent: devices["iPhone 13"].userAgent });

  test("the offer gives the Share then Add to Home Screen steps", async ({ page }) => {
    await hasFinishedOne(page);
    await page.goto("/app");
    await openOffer(page);

    await expect(title(page)).toHaveText(offer);
    await expect(page.getByRole("listitem")).toHaveText([
      "Tap the Share button in your browser.",
      "Choose “Add to Home Screen”.",
    ]);
    // There is no prompt to open, so no button that would seem to.
    await expect(page.getByRole("button", { name: "Add to home screen" })).toHaveCount(0);

    await page.getByRole("button", { name: "Not now" }).click();
    await expect(takePhoto(page)).toBeVisible();
  });
});

test.describe("in the installed app", () => {
  test.use({ userAgent: devices["iPhone 13"].userAgent });

  test("there is no offer and no row in Settings", async ({ page }) => {
    // What iOS sets when opened from the home screen.
    await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
    await hasFinishedOne(page);
    await openHome(page);
    await expect(card(page)).toHaveCount(0);

    await page.getByRole("button", { name: "Menu" }).click();
    await page.getByRole("button", { name: "Settings" }).click();

    await expect(page.getByRole("button", { name: "Delete everything" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Install the app" })).toHaveCount(0);
  });
});
