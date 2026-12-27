import { expect, test, type Locator, type Page } from "@playwright/test";
import { expectReadableOnLanding } from "./contrast";

/** NEXT_PUBLIC_APP_URL in playwright.config.ts: not the address the tests open. */
const SITE = "https://nuskha.example";

const SAFETY_LINE =
  "This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.";

const example = (page: Page) => page.getByRole("region", { name: "Three lines of handwriting. Thirty days of medicine." });
const words = (page: Page) => page.getByRole("region", { name: "Touch a word. See what it means." });
const heroCard = (page: Page) => page.getByRole("group", { name: "Example: one line of a prescription, explained" });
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

    const card = heroCard(page);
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

test("the whole of / is prerendered, so it never waits for the sign-in check (R11.7)", async ({ request }) => {
  const prerendered = async (path: string) => {
    const headers = (await request.get(path)).headers();
    if (!("x-nextjs-prerender" in headers)) return "no";
    return "x-nextjs-postponed" in headers ? "in part" : "whole";
  };

  expect(await prerendered("/")).toBe("whole");
  // The app's page reads the request, so the headers do tell the two apart.
  expect(await prerendered("/app")).toBe("in part");
});

test("under 720 wide the header keeps only the logo and Sign in", async ({ page }) => {
  await page.setViewportSize({ width: 719, height: 900 });
  await page.goto("/");

  await expect(page.getByRole("banner").getByRole("link")).toHaveText(["Nuskha", "Sign in"]);

  await page.setViewportSize({ width: 720, height: 900 });
  await expect(page.getByRole("banner").getByRole("link")).toHaveText([
    "Nuskha", "Example", "How it works", "Privacy", "Sign in",
  ]);
});

test("under 960 wide the card goes below the headline, and the meaning below the paper without its line (R11.20)", async ({ page }) => {
  await page.goto("/");
  const line = words(page).locator("[data-wire] > span").first();
  const box = async (part: Locator) => (await part.boundingBox())!;
  const layout = async (width: number) => {
    await page.setViewportSize({ width, height: 900 });
    const [headline, card, paper, meanings] = await Promise.all([
      box(page.getByRole("heading", { level: 1 })),
      box(heroCard(page)),
      box(words(page).getByRole("group", { name: "The prescription, as written" })),
      box(words(page).getByRole("list")),
    ]);
    return {
      card: card.y >= headline.y + headline.height ? "below" : card.x >= headline.x + headline.width ? "beside" : "over",
      meanings: meanings.y >= paper.y + paper.height ? "below" : meanings.x >= paper.x + paper.width ? "beside" : "over",
      line: await line.isVisible(),
    };
  };

  expect(await layout(959)).toEqual({ card: "below", meanings: "below", line: false });
  expect(await layout(960)).toEqual({ card: "beside", meanings: "beside", line: true });
});

test("the handwriting fits inside the hero card, whichever medicine it shows", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  // Each line of the sample paper, as the card writes it.
  const written = await words(page).getByRole("button").allTextContents();
  const starts = written.flatMap((word, i) => (/^[A-Z][a-z]/.test(word) ? [i] : []));
  const lines = starts.map((start, i) => written.slice(start, starts[i + 1]).join(" "));
  expect(lines).toHaveLength(3);
  const handwriting = await heroCard(page).getByText("Metformin 500 1-0-1 PC × 30 d", { exact: true }).elementHandle();

  for (const width of [360, 375, 390, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const line of lines) {
      const { past, size } = await handwriting!.evaluate((element, text) => {
        element.textContent = text;
        const range = document.createRange();
        range.selectNodeContents(element);
        const paper = element.parentElement!;
        const { paddingLeft, paddingRight } = getComputedStyle(paper);
        const [ink, card] = [range.getBoundingClientRect(), paper.getBoundingClientRect()];
        return {
          past: Math.max(card.left + parseFloat(paddingLeft) - ink.left, ink.right - (card.right - parseFloat(paddingRight))),
          size: getComputedStyle(element).fontSize,
        };
      }, line);
      // The approved size from 390 up. There the longest line may use half of the 20 px of padding.
      const allowed = width === 390 ? 11 : 0.5;
      expect.soft(past, `"${line}" at ${width} wide: pixels past the padding`).toBeLessThanOrEqual(allowed);
      if (width >= 390) expect.soft(size, `${width} wide`).toBe("23px");
    }
  }
});

for (const width of [390, 820, 1440]) {
  test(`every line of text is readable over the glow, ${width} wide (R2.5)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);

    await expectReadableOnLanding(page.locator("body"), `${width} wide`);
  });
}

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
  // Neither is it anywhere else that speaks of Telmisartan alone, in words or in a label.
  const about = await page.evaluate(() =>
    [...document.body.querySelectorAll<HTMLElement>("*")]
      .filter(({ textContent: text }) => text.includes("Telmisartan") && !/Pantoprazole|Metformin/.test(text))
      .map((element) =>
        [element, ...element.querySelectorAll("*")]
          .flatMap((part) => ["aria-label", "aria-description", "title", "alt"].map((name) => part.getAttribute(name) ?? ""))
          .concat(element.innerText)
          .join(" "),
      ),
  );
  expect(about.filter((text) => text.includes("Days not clear")).length).toBeGreaterThan(0);
  expect(about.filter((text) => text.includes("× ~~")).length).toBeGreaterThan(0);
  for (const text of about) expect(text).not.toMatch(/food|meal|eat|stomach|\b(AC|PC|BF|AF)\b/i);
  // Nor does any sentence say that a food timing is missing, whatever it is about.
  const sentences = await page.getByText(/food/i).allInnerTexts();
  expect(sentences).toContain("Before food");
  for (const text of sentences) expect(text).not.toMatch(/\b(not|no|without|unclear|missing|unknown)\b/i);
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
  expect(picture).toBe(`${SITE}/landing-share.jpg`);
  expect(new URL((await content('property="og:url"'))!).href).toBe(`${SITE}/`);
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
