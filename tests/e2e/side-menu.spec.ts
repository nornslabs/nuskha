import { expect, test, type Page } from "@playwright/test";
import { savedSample } from "../../app/app/_sample/prescriptions";
import { TEXT } from "../../lib/text";

// The tablet picture's size.
const TABLET = { width: 834, height: 1112 };
test.use({ viewport: TABLET });

const ON_PHONE = savedSample(new Date("2026-12-25T21:12:00+05:30")).map(
  ({ id, createdAt, person, language, medicines, safetyLine }) => ({
    id, createdAt, person, language, medicines, safetyLine,
    secret: `secret-${id}`, summary: "Your prescription.", clips: {}, messages: [],
  }),
);

test.beforeEach(async ({ page }) => {
  await page.addInitScript((saved) => {
    window.localStorage.setItem("nuskha:saved-prescriptions:v1", JSON.stringify(saved));
  }, ON_PHONE);
});

const menu = (page: Page) => page.getByRole("navigation", { name: "Menu" });
const saved = (page: Page, name: string) => menu(page).getByRole("button", { name: new RegExp(`^${name} `) });
const noSidewaysScroll = async (page: Page, width: number) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

test("the side menu lists saved prescriptions, opens them and marks the open one", async ({ page }) => {
  await page.goto("/app");

  await expect(menu(page).getByRole("listitem")).toHaveText(["MMom3 medicines", "DDad2 medicines", "MeMe1 medicine"]);
  await expect(menu(page).locator("[aria-current]")).toHaveCount(0);

  await saved(page, "Dad").click();
  await expect(page.getByRole("heading", { name: "Metformin 500 mg" })).toBeVisible();
  await expect(saved(page, "Dad")).toHaveAttribute("aria-current", "page");

  await saved(page, "Mom").click();
  await expect(page.getByRole("heading", { name: "Telmisartan 40 mg" })).toBeVisible();
  await expect(saved(page, "Mom")).toHaveAttribute("aria-current", "page");
  await expect(menu(page).locator("[aria-current]")).toHaveCount(1);
  await noSidewaysScroll(page, TABLET.width);

  // Changing from one to another adds no step for Back.
  await page.goBack();
  await expect(page.getByRole("button", { name: "Take photo" })).toBeVisible();
});

test("Settings, Privacy and New prescription are in the side menu", async ({ page }) => {
  await page.goto("/app");

  await menu(page).getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Settings");
  await expect(menu(page).getByRole("button", { name: "Settings" })).toHaveAttribute("aria-current", "page");

  await menu(page).getByRole("button", { name: "Privacy and safety" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What happens to your prescription");

  await menu(page).getByRole("button", { name: "New prescription" }).click();
  await expect(page.getByRole("button", { name: "Take photo" })).toBeVisible();
});

const box = async (page: Page, name: "safety" | "message" | "headline" | "capsule" | "takePhoto") => {
  const found = {
    safety: page.getByText(TEXT.safetyLine),
    message: page.getByRole("textbox"),
    headline: page.getByRole("heading", { level: 1 }),
    capsule: page.getByRole("button", { name: TEXT.home.capsule }),
    takePhoto: page.getByRole("button", { name: "Take photo" }),
  }[name];
  return (await found.boundingBox())!;
};

test("Home on a tablet has the capsule over the words, and the safety line under the message box", async ({ page }) => {
  await page.goto("/app");

  await expect(menu(page)).toBeVisible();
  // The side menu has what the phone's header buttons do.
  await expect(page.getByRole("button", { name: "Menu" })).toBeHidden();
  await expect(page.getByRole("button", { name: "New prescription" })).toHaveCount(1);
  await expect(page.getByText("Nuskha", { exact: true }).filter({ visible: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Language: English" })).toBeVisible();
  await expect(page.getByText(TEXT.home.sentence)).toBeHidden();

  expect((await box(page, "safety")).y).toBeGreaterThan((await box(page, "message")).y);
  const capsule = await box(page, "capsule");
  expect(capsule.y + capsule.height).toBeLessThanOrEqual((await box(page, "headline")).y);
  await noSidewaysScroll(page, TABLET.width);
});

test("Home on a large screen has the words on the left and the capsule on the right", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/app");

  await expect(page.getByText(TEXT.home.sentence)).toBeVisible();
  const headline = await box(page, "headline");
  expect((await box(page, "capsule")).x).toBeGreaterThanOrEqual(headline.x + headline.width);
  await noSidewaysScroll(page, 1440);
});

for (const width of [720, 1100, 1920]) {
  test(`Home does not scroll sideways at ${width} wide with large text`, async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("nuskha.text-size.v1", "large"));
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/app");

    await expect(menu(page)).toBeVisible();
    await noSidewaysScroll(page, width);
  });
}

test("under 720 there is no side menu, and Home is the phone's", async ({ page }) => {
  await page.setViewportSize({ width: 719, height: 1000 });
  await page.goto("/app");

  // Not in the page at all, so a phone is as it was.
  await expect(menu(page)).toHaveCount(0);
  await expect(page.getByText("Your prescriptions")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Menu" })).toBeVisible();
  await expect(page.getByRole("button", { name: "New prescription" })).toBeVisible();
  expect((await box(page, "safety")).y).toBeLessThan((await box(page, "message")).y);
  await noSidewaysScroll(page, 719);
});

test("rotating across 720 keeps the open prescription and the typed message", async ({ page }) => {
  await page.goto("/app");
  await saved(page, "Dad").click();
  await page.getByRole("textbox").fill("Is this before food?");

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(menu(page)).toBeHidden();
  await expect(page.getByRole("textbox")).toHaveValue("Is this before food?");
  await expect(page.getByRole("heading", { name: "Metformin 500 mg" })).toBeVisible();

  await page.setViewportSize(TABLET);
  await expect(page.getByRole("textbox")).toHaveValue("Is this before food?");
  await expect(saved(page, "Dad")).toHaveAttribute("aria-current", "page");
});

test("the side menu works by keyboard, with visible focus", async ({ page }) => {
  await page.goto("/app");
  await expect(saved(page, "Me")).toBeVisible();

  const reached = [
    menu(page).getByRole("button", { name: "New prescription" }),
    saved(page, "Mom"),
    saved(page, "Dad"),
    saved(page, "Me"),
    menu(page).getByRole("button", { name: "Settings" }),
    menu(page).getByRole("button", { name: "Privacy and safety" }),
  ];
  for (const button of reached) {
    await page.keyboard.press("Tab");
    await expect(button).toBeFocused();
    await expect(button).toHaveCSS("outline-style", "solid");
  }

  await saved(page, "Dad").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Metformin 500 mg" })).toBeVisible();
});

test.describe("a first visit", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("has only the language to choose, and the side menu after it", async ({ page }) => {
    await page.goto("/app");
    await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
    await expect(menu(page)).toBeHidden();

    await page.getByRole("button", { name: "Continue" }).click();
    await expect(menu(page)).toBeVisible();
  });
});
