import { expect, test, type Page } from "@playwright/test";
import { openExplanation, rates, sounding } from "./explained";

const REFUSAL = "Your prescription does not say this. Please ask your pharmacist.";
const ADD_FIRST = "Please add your prescription first.";
const SAFETY = "This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.";

const field = (page: Page) => page.getByRole("textbox", { name: "Ask about your prescription" });
const turns = (page: Page) => page.getByRole("region", { name: "Prescription questions" });

async function ask(page: Page, question: string) {
  await field(page).fill(question);
  await page.getByRole("button", { name: "Send", exact: true }).click();
}

async function openState(page: Page, title: string) {
  await page.goto("/app/test");
  await page.getByRole("button", { name: title, exact: true }).click();
}

const answer = {
  kind: "answer",
  text: "Take it for 5 days.",
  sources: [{ medicine: "Aspirin", originalLine: "Aspirin 75 mg BD x 5 days" }],
  language: "en-IN",
  audio: Buffer.from("fake-wav").toString("base64"),
};

async function answered(page: Page, options?: Parameters<typeof openExplanation>[1]) {
  await openExplanation(page, options);
  await page.route("**/api/ask", (route) => route.fulfill({ json: answer }));
}

test("the Answers screen shows each question, its answer, Play and the paper's line, with the safety line", async ({ page }) => {
  await openState(page, "Answers");

  await expect(page.getByRole("banner")).toContainText("Mom");
  await expect(turns(page)).toContainText("Is Pantoprazole before food?");
  await expect(turns(page)).toContainText("Pantoprazole 40 mg 1-0-0 BF x 15 days");
  await expect(turns(page)).toContainText(REFUSAL);
  await expect(turns(page).getByRole("button", { name: "Play", exact: true })).toHaveCount(3);
  await expect(page.getByText(SAFETY)).toBeVisible();
  await expect(field(page)).toBeVisible();
});

test("on sample data a question gets a sample answer, or the refusal when the paper does not say", async ({ page }) => {
  await openState(page, "Answers");

  await ask(page, "How many days for Metformin?");
  await expect(turns(page).getByRole("button", { name: "Play", exact: true })).toHaveCount(4);
  await expect(turns(page).getByText("Metformin 500 mg 1-0-1 PC x 30 days")).toHaveCount(2);

  await ask(page, "What is Metformin for?");
  await expect(turns(page).getByText(REFUSAL, { exact: true })).toHaveCount(2);
});

test("in Text mode a new answer does not play until Play is tapped", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("nuskha.answer-mode.v1", "text"));
  await answered(page, { clipMs: null });

  await ask(page, "How many days?");
  await expect(turns(page)).toContainText(answer.text);
  expect(await sounding(page)).toBe(0);

  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(() => sounding(page)).toBe(1);
});

test("a new answer stays silent when nothing has been tapped", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "userActivation", { value: { hasBeenActive: false } }));
  await answered(page, { clipMs: null });

  await ask(page, "How many days?");
  await expect(turns(page)).toContainText(answer.text);
  expect(await sounding(page)).toBe(0);
});

test("answers play at the speed chosen in Settings", async ({ page }) => {
  await answered(page, { pace: 0.75 });

  await ask(page, "How many days?");

  await expect.poll(() => rates(page)).toEqual([0.75]);
});

test("asking before any prescription says to add one first", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByText(ADD_FIRST)).toBeHidden();

  await ask(page, "How many days?");
  await expect(page.getByText(ADD_FIRST)).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "Speak" }).click();
  await expect(page.getByText(ADD_FIRST)).toBeVisible();
});

test("the question-before-a-prescription state opens from the test menu", async ({ page }) => {
  await openState(page, "Home: question before a prescription");
  await expect(page.getByText(ADD_FIRST)).toBeVisible();
});

test("a question typed on Home after Back is answered from the prescription just read", async ({ page }) => {
  await answered(page);
  await page.goBack();

  await ask(page, "How many days?");

  await expect(turns(page)).toContainText(answer.text);
  await expect(page.getByText(ADD_FIRST)).toBeHidden();
});

test("Answers fits a 360-wide phone at Large text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.addInitScript(() => window.localStorage.setItem("nuskha.text-size.v1", "large"));
  await openState(page, "Answers: Hindi");

  await expect(page.locator("html")).toHaveAttribute("data-text-size", "large");
  await expect(turns(page)).toContainText("क्या मैं दो गोली ले सकता हूँ?");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
