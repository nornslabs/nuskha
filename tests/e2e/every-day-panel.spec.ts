import { expect, test, type Locator, type Page } from "@playwright/test";
import { metformin, pantoprazole, paracetamol, telmisartan } from "../../app/app/_sample/medicines";
import { TEXT } from "../../lib/text";
import { explanation, openExplanation } from "./explained";

const LARGE = { width: 1440, height: 900 };
test.use({ viewport: LARGE });

// openExplanation waits for this one: the paper says BD, so it has no times.
const [aspirin] = explanation.medicines;

const menu = (page: Page) => page.getByRole("navigation", { name: "Menu" });
const panel = (page: Page) => page.getByRole("complementary", { name: "Prescription" });
const at = (page: Page, time: string) => panel(page).getByRole("list", { name: time }).getByRole("listitem");
const boxOf = async (locator: Locator) => (await locator.boundingBox())!;

test("from 1100 wide the side menu, the chat and the panel show together", async ({ page }) => {
  await openExplanation(page);

  for (const width of [1100, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const side = await boxOf(menu(page).locator(".."));
    const chat = await boxOf(page.getByRole("main"));
    const right = await boxOf(panel(page));
    expect(side.width).toBe(272);
    expect(right.width).toBe(336);
    expect(right.x + right.width).toBe(width);
    expect(chat.x).toBeGreaterThanOrEqual(side.width);
    expect(chat.x + chat.width).toBeLessThanOrEqual(right.x);
  }

  await page.setViewportSize({ width: 1099, height: 900 });
  await expect(panel(page)).toHaveCount(0);
  await expect(menu(page)).toBeVisible();
});

test("morning, noon and night list what the paper gives those times, and the rest is under Other", async ({ page }) => {
  await openExplanation(page, { medicines: [pantoprazole, metformin, telmisartan, aspirin] as never });

  await expect(panel(page).getByRole("heading", { name: "Every day" })).toBeVisible();
  await expect(at(page, "Morning")).toHaveText(["Pantoprazole, before food", "Metformin, after food", "Telmisartan"]);
  await expect(at(page, "Noon")).toHaveText(["Nothing"]);
  await expect(at(page, "Night")).toHaveText(["Metformin, after food"]);
  await expect(at(page, "Other")).toHaveText(["Aspirin2 times a day"]);
});

test("there is no Other when every medicine has written times", async ({ page }) => {
  // openExplanation waits for the heading "Aspirin 75 mg", so this is it with a time written.
  await openExplanation(page, { medicines: [{ ...aspirin, boxes: { value: [0, 1, 0], state: "ok" } }] as never });

  await expect(at(page, "Noon")).toHaveText(["Aspirin"]);
  await expect(at(page, "Morning")).toHaveText(["Nothing"]);
  await expect(panel(page).getByRole("list", { name: "Other" })).toHaveCount(0);
});

test("unclear values stay marked as unclear, and an amount other than one is written", async ({ page }) => {
  const unsure = {
    ...metformin,
    // How often and the boxes come from the same words, so both are unsure together.
    frequency: { value: "1-0-1", state: "check" },
    boxes: { value: [0.5, 0, 2], state: "check" },
    foodTiming: { value: "After", state: "check" },
  };
  const unread = { ...paracetamol, name: { value: null, state: "check" }, whenNeeded: { value: false, state: "ok" }, frequency: { value: null, state: "check" } };
  await openExplanation(page, { medicines: [unsure, unread, aspirin] as never });

  const warnings = ["After food, please confirm", "1-0-1, please confirm"];
  for (const time of ["Morning", "Night"]) {
    for (const warning of warnings) await expect(at(page, time).getByText(warning)).toHaveCSS("color", "rgb(165, 48, 12)");
  }
  await expect(at(page, "Morning")).toContainText("½ tablet");
  await expect(at(page, "Night")).toContainText("2 tablets");
  await expect(at(page, "Other").first().getByText("Name unclear, ask")).toHaveCSS("color", "rgb(165, 48, 12)");
  await expect(at(page, "Other").first().getByText("How often unclear, ask")).toBeVisible();
});

test("the safety line is at the foot of the panel, and above the message box below 1100", async ({ page }) => {
  await openExplanation(page);
  const safety = page.getByText(TEXT.safetyLine).filter({ visible: true });

  await expect(safety).toHaveCount(1);
  await expect(panel(page).getByText(TEXT.safetyLine)).toBeVisible();
  const foot = await boxOf(panel(page).getByText(TEXT.safetyLine));
  expect(LARGE.height - (foot.y + foot.height)).toBeLessThan(32);

  await page.setViewportSize({ width: 834, height: 1112 });
  await expect(safety).toHaveCount(1);
  expect((await boxOf(safety)).y).toBeLessThan((await boxOf(page.getByRole("textbox"))).y);
});

test("the panel is beside the answers, and not on screens about no prescription", async ({ page }) => {
  await openExplanation(page);
  await page.route("**/api/ask", (route) =>
    route.fulfill({ json: { kind: "answer", text: "Take it for 5 days.", sources: [], language: "en-IN", audio: null } }),
  );
  await page.getByRole("textbox").fill("How many days?");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Take it for 5 days.")).toBeVisible();
  await expect(panel(page)).toBeVisible();

  await menu(page).getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
});

for (const width of [1100, 1440, 1920]) {
  test(`medicines with the panel do not scroll sideways at ${width} wide with large text`, async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("nuskha.text-size.v1", "large"));
    await page.setViewportSize({ width, height: 800 });
    await openExplanation(page, { medicines: [aspirin, metformin, telmisartan] as never });

    await expect(panel(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect(await panel(page).evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);
  });
}
