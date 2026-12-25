import { expect, test, type Page } from "@playwright/test";
import { explanation, id, openExplanation } from "./explained";

// The copy kept on the phone, when the server is out of reach or has let its own go.
const NOT_SURE = "We are not fully sure this is a prescription. Please check the result.";
const PARTIAL = "We could only read part of this prescription. Please check every line.";
const OWN_LANGUAGE = "Choose English to open it, or try again when you are online.";

const medicine = (page: Page) => page.getByRole("heading", { name: "Aspirin 75 mg" });
const wentWrong = (page: Page) => page.getByRole("heading", { name: "Something went wrong" });

async function openFromSaved(page: Page) {
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: /1 medicine/ }).click();
}

const outOfReach = {
  offline: (page: Page) => page.route(`**/api/scan/${id}{,/explain}`, (route) => route.abort()),
  expired: (page: Page) =>
    page.route(`**/api/scan/${id}{,/explain}`, (route) => route.fulfill({ status: 404, json: { error: "not_found" } })),
};

test("a doubtful, partial reading still says so when opened again", async ({ page }) => {
  await openExplanation(page, { notSurePrescription: true, partial: true });
  await outOfReach.offline(page);

  await openFromSaved(page);

  await expect(medicine(page)).toBeVisible();
  await expect(page.getByText(NOT_SURE)).toBeVisible();
  await expect(page.getByText(PARTIAL)).toBeVisible();
});

for (const [name, cutOff] of Object.entries(outOfReach)) {
  test(`after a reload with the server ${name}, the phone's copy is shown`, async ({ page }) => {
    await openExplanation(page);
    await cutOff(page);

    await page.reload();

    await expect(medicine(page)).toBeVisible();
    await expect(wentWrong(page)).toHaveCount(0);
  });

  test(`a copy in another language, with the server ${name}, says how to open it`, async ({ page }) => {
    await openExplanation(page);
    await cutOff(page);
    // Chosen elsewhere in the app, with this prescription closed.
    await page.evaluate(() => window.localStorage.setItem("nuskha.language.v1", "hi-IN"));
    await page.reload();

    await expect(page.getByText(OWN_LANGUAGE)).toBeVisible();
    await expect(page.getByText(explanation.summary)).toHaveCount(0);
    await expect(medicine(page)).toHaveCount(0);
    await expect(wentWrong(page)).toHaveCount(0);

    await page.getByRole("button", { name: "Saved prescriptions" }).click();
    await page.getByRole("button", { name: /1 medicine/ }).click();
    await expect(page.getByText(OWN_LANGUAGE)).toBeVisible();

    // The copy is kept, and opens once its language is chosen again.
    await page.evaluate(() => window.localStorage.setItem("nuskha.language.v1", "en-IN"));
    await page.reload();
    await expect(medicine(page)).toBeVisible();
  });
}
