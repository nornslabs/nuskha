import { expect, test, type Page } from "@playwright/test";
import { savedSample } from "../../app/app/_sample/prescriptions";
import { explanation, openExplanation } from "./explained";
import { checking, fakeScan, sendPhoto } from "./helpers";

const ON_PHONE = savedSample(new Date()).map(({ id, createdAt, person, language, medicines, safetyLine }) => ({
  id, createdAt, person, language, medicines, safetyLine,
  secret: `secret-${id}`, summary: "Your prescription.", clips: {}, messages: [],
}));

const title = (page: Page) => page.getByRole("heading", { level: 1 });

async function openHome(page: Page) {
  await page.goto("/app");
  await expect(page.getByRole("button", { name: "Take photo" })).toBeVisible();
}

async function loseConnection(page: Page) {
  await page.context().setOffline(true);
  await expect(title(page)).toHaveText("You are offline");
}

test("losing the connection shows the Offline screen, with Back returning", async ({ page }) => {
  await openHome(page);
  await loseConnection(page);
  await expect(page.getByText("Your saved prescriptions still open and play. Reading a new one needs internet.")).toBeVisible();

  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("button", { name: "Take photo" })).toBeVisible();
});

test("saved prescriptions open while offline", async ({ page }) => {
  await page.addInitScript((saved) => {
    window.localStorage.setItem("nuskha:saved-prescriptions:v1", JSON.stringify(saved));
  }, ON_PHONE);
  await openHome(page);
  await loseConnection(page);

  await page.getByRole("button", { name: "Open saved prescriptions" }).click();
  await expect(title(page)).toHaveText("Your prescriptions");
  await page.getByRole("button", { name: /^Dad / }).click();
  await expect(page.getByRole("heading", { name: "Metformin 500 mg" })).toBeVisible();
});

test("Try again says so while still offline, and returns once back online", async ({ page }) => {
  await openHome(page);
  await loseConnection(page);

  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("status")).toHaveText("You are still offline.");

  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("button", { name: "Take photo" })).toBeVisible();
});

test("Try again picks up a reading the lost connection stopped", async ({ page }) => {
  await fakeScan(page);
  let reachable = true;
  await page.route("**/api/scan/uploaded-in-browser-test", (route) => (reachable ? route.fallback() : route.abort()));
  await openHome(page);
  await sendPhoto(page);
  await expect(title(page)).toHaveText("Reading your prescription");
  reachable = false;
  await expect(title(page)).toHaveText("Something went wrong");
  await loseConnection(page);

  reachable = true;
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(title(page)).toHaveText("Reading your prescription");
});

test("retrying a slow reading with no connection shows the Offline screen", async ({ page }) => {
  await fakeScan(page);
  await page.route("**/api/scan/uploaded-in-browser-test", (route) =>
    route.fulfill({ json: { ...checking, status: "reading", timedOut: true } }),
  );
  await openHome(page);
  await sendPhoto(page);
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await loseConnection(page);
  await page.goBack();

  await page.getByRole("button", { name: "Try again" }).click();

  await expect(title(page)).toHaveText("You are offline");
});

test("another language with no connection shows the Offline screen", async ({ page }) => {
  await openExplanation(page);
  await page.route("**/api/scan/**", (route) => route.abort("internetdisconnected"));
  await loseConnection(page);
  await page.goBack();

  await page.getByRole("button", { name: "Language: English" }).click();
  await page.getByRole("dialog").getByText("हिन्दी", { exact: true }).click();

  await expect(title(page)).toHaveText("You are offline");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // Nothing made in English is shown in its place (R3.17).
  await page.goBack();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByText(explanation.summary)).toHaveCount(0);
});

test("Install opens from Settings, and Not now goes back", async ({ page }) => {
  await openHome(page);
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Install the app" }).click();
  await expect(title(page)).toHaveText("Keep Nuskha on your phone");

  await page.getByRole("button", { name: "Add to home screen" }).click();
  await expect(page.getByRole("status")).toHaveText("Open your browser menu, then choose “Add to Home screen”.");

  await page.getByRole("button", { name: "Not now" }).click();
  await expect(title(page)).toHaveText("Settings");
});
