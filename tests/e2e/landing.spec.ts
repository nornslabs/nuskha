import { expect, test, type Page } from "@playwright/test";

const SAFETY_LINE =
  "This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.";

const example = (page: Page) => page.getByRole("region", { name: "Three lines of handwriting. Thirty days of medicine." });
const words = (page: Page) => page.getByRole("region", { name: "Touch a word. See what it means." });
/** A medicine's row on the 30-day board. */
const boardRow = (page: Page, medicine: string) => example(page).getByRole("listitem").filter({ hasText: medicine });

for (const signedIn of [true, false]) {
  test(`/ shows the page to a ${signedIn ? "signed-in" : "signed-out"} visitor`, async ({ page, baseURL }) => {
    if (!signedIn) await page.context().addCookies([{ name: "nuskha_test_signed_out", value: "1", url: baseURL! }]);

    await page.goto("/");

    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your prescription, in plain words");
  });
}

test.describe("with scripts off", () => {
  test.use({ javaScriptEnabled: false });

  test("every section, word and button is in the page (R11.24)", async ({ page }) => {
    await page.goto("/");

    const main = page.getByRole("main");
    for (const text of [
      "Take a photo. Nuskha explains every medicine in your language, and reads it to you.",
      "For phone and computer. No app store needed.",
      "What those lines ask you to take, one dot for each tablet. When something isn't clear, Nuskha tells you. It never guesses.",
      "Pick anything on the paper and Nuskha shows you the plain version. If it can't read something, it says so.",
      "It installs from this page and opens like any other app. It works on your computer too.",
    ]) {
      await expect(main.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(page.getByRole("list", { name: "Languages" }).getByRole("listitem")).toHaveText([
      "English", "Hindi", "Bengali", "Marathi", "Tamil", "Telugu", "Kannada", "Malayalam", "Gujarati", "Punjabi", "Odia",
    ]);
    await expect(words(page).getByRole("button")).toHaveText([
      "Pantoprazole 40", "1-0-0", "BF", "× 15 d",
      "Metformin 500", "1-0-1", "PC", "× 30 d",
      "Telmisartan 40", "1-0-0", "× ~~",
    ]);
    const facts = page.getByRole("region", { name: "Keep Nuskha on your phone" });
    await expect(facts.getByRole("term")).toHaveText(["24 hours", "No password", "Offline", "Family"]);
    await expect(facts.getByRole("definition")).toHaveText([
      "Then your photo is deleted",
      "Sign in with your email",
      "Saved prescriptions still open and play",
      "Send the audio to someone at home",
    ]);
  });

  test("the hero card shows its last stage", async ({ page }) => {
    await page.goto("/");

    const card = page.getByRole("group", { name: "Example: one line of a prescription, explained" });
    await expect(card).toContainText("Metformin 500 1-0-1 PC × 30 d");
    await expect(card).toContainText("After food, 30 days");
    await expect(card).toContainText("Take one tablet in the morning and one at night, after food, for 30 days.");
    await expect(card).toContainText("How many days?");
    await expect(card.getByText("30 days.", { exact: true })).toBeVisible();
    await expect(card.getByRole("img")).toHaveCount(3);
    await expect(card.getByRole("img", { name: "Morning, 1 tablet" })).toBeVisible();
    await expect(card.getByRole("img", { name: "Noon, none" })).toBeVisible();
    await expect(card.getByRole("img", { name: "Night, 1 tablet" })).toBeVisible();
  });

  test("Metformin's 1-0-1 is the chosen word, with its meaning", async ({ page }) => {
    await page.goto("/");

    await expect(words(page).getByRole("button", { pressed: true })).toHaveText(["1-0-1"]);
    await expect(words(page).getByText("One in the morning, one at night", { exact: true })).toBeVisible();
  });
});

test("the header leads to the sections and to sign-in", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const header = page.getByRole("banner");

  for (const [link, section] of [
    ["Example", example(page)],
    ["How it works", words(page)],
    ["Privacy", page.getByRole("region", { name: "Keep Nuskha on your phone" })],
  ] as const) {
    await header.getByRole("link", { name: link }).click();
    await expect(section).toBeInViewport();
    await expect(section).toHaveId(new URL(page.url()).hash.slice(1));
  }

  await header.getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/login");
});

test("on a phone the header keeps only the logo and Sign in", async ({ page }) => {
  await page.setViewportSize({ width: 719, height: 900 });
  await page.goto("/");

  await expect(page.getByRole("banner").getByRole("link")).toHaveText(["Nuskha", "Sign in"]);
});

test("both Install buttons open the app", async ({ page }) => {
  for (const place of [0, 1]) {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Install app" })).toHaveCount(2);
    await page.getByRole("link", { name: "Install app" }).nth(place).click();
    await expect(page).toHaveURL("/app");
  }
});

test("the board fills only the days the paper is clear about (R11.14)", async ({ page }) => {
  await page.goto("/");
  const dots = (medicine: string, kind: string) => boardRow(page, medicine).locator(`[data-dot="${kind}"]`);

  await expect(dots("Pantoprazole", "filled")).toHaveCount(15);
  await expect(dots("Pantoprazole", "after")).toHaveCount(15);
  await expect(dots("Metformin", "filled")).toHaveCount(60);
  await expect(dots("Telmisartan", "filled")).toHaveCount(0);
  await expect(dots("Telmisartan", "unclear")).toHaveCount(30);
  await expect(boardRow(page, "Telmisartan")).toContainText("Days not clear. Ask your pharmacist.");
});

test("Telmisartan's food box is empty, and its food timing is not mentioned (S1)", async ({ page }) => {
  await page.goto("/");
  const foodBox = (medicine: string) =>
    words(page).getByRole("listitem").filter({ hasText: medicine }).locator('[data-box="food"]');

  await expect(foodBox("Pantoprazole 40 mg")).toHaveText("Before food");
  await expect(foodBox("Metformin 500 mg")).toHaveText("After food");
  await expect(foodBox("Telmisartan 40 mg")).toBeAttached();
  await expect(foodBox("Telmisartan 40 mg")).toHaveText("");
  await expect(page.locator("body")).not.toContainText(/food (is )?not|no food/i);
});

test("the safety line is shown word for word (S6)", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("contentinfo").getByText(SAFETY_LINE, { exact: true })).toBeVisible();
});

test("a shared link has a title, a description and a picture (R11.25)", async ({ page, request, baseURL }) => {
  await page.goto("/");
  const content = (selector: string) => page.locator(`meta[${selector}]`).getAttribute("content");

  await expect(page).toHaveTitle("Nuskha: your prescription, in plain words");
  const description = "Take a photo. Nuskha explains every medicine in your language, and reads it to you.";
  expect(await content('name="description"')).toBe(description);
  expect(await content('property="og:title"')).toBe("Nuskha: your prescription, in plain words");
  expect(await content('property="og:description"')).toBe(description);

  const picture = await content('property="og:image"');
  expect(picture).toMatch(/^https?:\/\/[^/]+\/.+/);
  const file = await request.get(new URL(new URL(picture!).pathname, baseURL).href);
  expect(file.status()).toBe(200);
  expect(file.headers()["content-type"]).toMatch(/^image\//);
});

test("nothing scrolls sideways from 360 to 1920 wide", async ({ page }) => {
  await page.goto("/");
  for (const width of [360, 390, 600, 719, 720, 820, 959, 960, 1024, 1120, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => {
      const { scrollWidth, clientWidth } = document.documentElement;
      // The page clips its glow, so a block that is too wide would be cut off, not scrolled to.
      const cut = [...document.querySelectorAll("h1, h2, p, a, button, li, dt, dd, [data-box]")]
        .filter((element) => {
          const { left, right, width: size } = element.getBoundingClientRect();
          return size > 0 && (left < 0 || right > clientWidth);
        })
        .map((element) => element.textContent);
      return { sideways: scrollWidth - clientWidth, cut };
    });
    expect(overflow, `${width} wide`).toEqual({ sideways: 0, cut: [] });
  }
});
