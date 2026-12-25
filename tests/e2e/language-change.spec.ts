import { expect, test, type Page } from "@playwright/test";
import { explanation, id, openExplanation, sounding } from "./explained";

const ENGLISH = explanation.summary;
const HINDI = "आपके पर्चे में यह लिखा है।";

/** Stubs the explain route to answer in the language asked for. */
async function answerInLanguage(page: Page, { hindi = "ok" as "ok" | "fails" | Promise<void> } = {}) {
  const asked: string[] = [];
  await page.route(`**/api/scan/${id}/explain`, async (route) => {
    const { language } = route.request().postDataJSON() as { language: string };
    asked.push(language);
    if (language !== "hi-IN") return route.fulfill({ json: explanation });
    if (hindi === "fails") return route.fulfill({ status: 503, json: { error: "unavailable" } });
    await (hindi === "ok" ? null : hindi);
    const medicines = explanation.medicines.map((medicine) => ({ ...medicine, spokenSentence: "दिन में दो बार।" }));
    await route.fulfill({ json: { ...explanation, language, summary: HINDI, medicines } });
  });
  return asked;
}

async function chooseLanguage(page: Page, from: string, to: string) {
  await page.getByRole("button", { name: `Language: ${from}` }).click();
  await page.getByRole("dialog").getByText(to, { exact: true }).click();
}

test("explains the open prescription again, without reading the photo", async ({ page }) => {
  const speech = await openExplanation(page, { clipMs: null });
  let finish = () => {};
  const asked = await answerInLanguage(page, { hindi: new Promise<void>((resolve) => (finish = resolve)) });
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && !/\/(explain|speech)$/.test(request.url())) sent.push(request.url());
  });
  await page.getByRole("button", { name: "Play all" }).click();
  await expect.poll(() => sounding(page)).toBe(1);

  await chooseLanguage(page, "English", "हिन्दी");

  // While it is written, the old words are gone and silent.
  await expect(page.getByRole("heading", { name: "Reading your prescription" })).toBeVisible();
  await expect(page.getByText(ENGLISH)).toHaveCount(0);
  await expect.poll(() => sounding(page)).toBe(0);
  speech.length = 0;
  finish();

  await expect(page.getByText(HINDI)).toBeVisible();
  await expect(page.getByText(ENGLISH)).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Language: हिन्दी" })).toBeVisible();
  expect(asked).toEqual(["hi-IN"]);
  // The audio is recorded afresh, as after a first reading.
  await expect.poll(() => speech.map(({ clip }) => clip)).toEqual(["summary", { kind: "medicine", index: 0 }, "safety"]);
  expect(sent).toEqual([]);
});

test("never brings back the old language's words when the new one fails", async ({ page }) => {
  await openExplanation(page);
  await answerInLanguage(page, { hindi: "fails" });

  await chooseLanguage(page, "English", "हिन्दी");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByText(ENGLISH)).toHaveCount(0);

  // Nor from the copy saved on the phone.
  await page.goBack();
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: /1 medicine/ }).click();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByText(ENGLISH)).toHaveCount(0);

  // Choosing the saved language again brings its copy back.
  await page.goBack();
  await page.goBack();
  await chooseLanguage(page, "हिन्दी", "English");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: /1 medicine/ }).click();
  await expect(page.getByText(ENGLISH)).toBeVisible();
});
