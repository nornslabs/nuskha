import { expect, test, type Page } from "@playwright/test";
import { explanation, id, openExplanation, secret, sounding } from "./explained";
import { fakeMicrophone } from "./microphone";

const answer = {
  kind: "answer",
  text: "Take it for 5 days.",
  sources: [{ medicine: "Aspirin", originalLine: "Aspirin 75 mg BD x 5 days" }],
  language: "en-IN",
  audio: Buffer.from("fake-wav").toString("base64"),
};

const field = (page: Page) => page.getByRole("textbox", { name: "Ask about your prescription" });
const turns = (page: Page) => page.getByRole("region", { name: "Prescription questions" });

test("a typed question opens Answers, with the reply, Play and its paper line together", async ({ page }) => {
  await openExplanation(page, { clipMs: null });
  const asked: unknown[] = [];
  await page.route("**/api/ask", async (route) => {
    asked.push([route.request().headers()["x-prescription-secret"], route.request().postDataJSON()]);
    await route.fulfill({ json: answer });
  });

  await field(page).fill("How many days?");
  await page.getByRole("button", { name: "Send", exact: true }).click();

  await expect(turns(page)).toContainText("How many days?");
  await expect(turns(page)).toContainText(answer.text);
  await expect(turns(page)).toContainText(answer.sources[0].originalLine);
  // The phone's copy goes along, in case the server's has expired (R7.6).
  const { language, medicines } = explanation;
  expect(asked).toEqual([[secret, { id, question: "How many days?", language, medicines }]]);
  await expect.poll(() => sounding(page)).toBe(1);
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect.poll(() => sounding(page)).toBe(0);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(() => sounding(page)).toBe(1);

  // Back returns to the medicines, silent, with the conversation still under them.
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Aspirin 75 mg" })).toBeVisible();
  await expect.poll(() => sounding(page)).toBe(0);
  await expect(turns(page)).toContainText(answer.text);
  // The answer's audio is not the prescription's: Play all takes over from it.
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Play all" }).click();
  await expect.poll(() => sounding(page)).toBe(1);
});

test("says so when a question cannot be answered just now", async ({ page }) => {
  await openExplanation(page);
  await page.route("**/api/ask", (route) => route.fulfill({ status: 503, json: { error: "unavailable" } }));

  await field(page).fill("How many days?");
  await page.getByRole("button", { name: "Send", exact: true }).click();

  await expect(page.getByText("I could not answer just now. Please try again.")).toBeVisible();
  await expect(turns(page)).toContainText("How many days?");
});

test("a refused microphone opens Microphone is off and never blocks typing a question", async ({ page }) => {
  await fakeMicrophone(page, { refused: true });
  await openExplanation(page);
  await page.route("**/api/ask", (route) => route.fulfill({ json: answer }));

  await page.getByRole("button", { name: "Speak" }).click();
  await expect(page.getByRole("heading", { name: "Your microphone is off" })).toBeVisible();
  await page.getByRole("button", { name: "Type instead" }).click();

  await field(page).fill("How many days?");
  await page.getByRole("button", { name: "Send", exact: true }).click();

  await expect(turns(page)).toContainText(answer.text);
  await expect(turns(page)).toContainText(answer.sources[0].originalLine);
});
