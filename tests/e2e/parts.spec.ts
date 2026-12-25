import { expect, test, type Page } from "@playwright/test";

// Expected values are copied from the design spec, never read back from the app.
test.beforeEach(async ({ page }) => {
  await page.goto("/parts");
});

test("shows every colour", async ({ page }) => {
  const colours = {
    page: "rgb(247, 246, 244)",
    ink: "rgb(20, 21, 28)",
    "ink-secondary": "rgb(91, 93, 102)",
    "ink-faded": "rgb(122, 124, 134)",
    coral: "rgb(220, 84, 38)",
    "coral-text": "rgb(176, 61, 14)",
    warning: "rgb(165, 48, 12)",
    tint: "rgb(253, 227, 217)",
    "dot-empty": "rgb(236, 237, 240)",
    card: "rgb(255, 255, 255)",
    hairline: "rgba(0, 0, 0, 0.07)",
  };
  for (const [name, value] of Object.entries(colours)) {
    await expect(page.getByTestId(`colour-${name}`), name).toHaveCSS("background-color", value);
  }
});

test("shows every type style at its Medium size and weight", async ({ page }) => {
  const styles = [
    ["home", "40px", "600"],
    ["screen", /^(3[2-5](\.\d+)?|36)px$/, "600"], // the spec allows 32 to 36
    ["section", "24px", "600"],
    ["medicine", "16px", "600"],
    ["body", "15px", "400"],
    ["label", "13px", "500"],
    ["safety", "12px", "400"],
  ];
  for (const [name, size, weight] of styles as [string, string | RegExp, string][]) {
    const sample = page.getByTestId(`type-${name}`);
    await expect(sample, name).toHaveCSS("font-size", size);
    await expect(sample, name).toHaveCSS("font-weight", weight);
    await expect(sample, name).toHaveCSS("font-family", /Inter Tight/);
  }
  // Headlines: -4.5% letter spacing, 1.03 line height.
  await expect(page.getByTestId("type-home")).toHaveCSS("letter-spacing", "-1.8px");
  await expect(page.getByTestId("type-home")).toHaveCSS("line-height", "41.2px");
  await expect(page.getByTestId("type-paper")).toHaveCSS("font-family", /Kalam/);
});

test("is reachable by its address but not linked from the app", async ({ page }) => {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Parts");
  await page.goto("/app");
  await expect(page.locator('a[href*="parts"]')).toHaveCount(0);
});

test("Small, Medium and Large text can be chosen and the page stays usable", async ({ page }) => {
  // Body 15px at 0.9x, 1x and 1.2x.
  for (const [choice, size] of [["Small", "13.5px"], ["Large", "18px"], ["Medium", "15px"]]) {
    await page.getByRole("button", { name: choice, exact: true }).click();

    await expect(page.getByRole("button", { name: choice, exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("type-body")).toHaveCSS("font-size", size);
    // Nothing pushes the page sideways, even on a narrow phone.
    await page.setViewportSize({ width: 320, height: 700 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, choice).toBeLessThanOrEqual(0);
  }
});

const SCRIPTS = [
  ["en", /Inter Tight/],
  ["hi", /Noto Sans Devanagari/],
  ["bn", /Noto Sans Bengali/],
  ["mr", /Noto Sans Devanagari/],
  ["ta", /Noto Sans Tamil/],
  ["te", /Noto Sans Telugu/],
  ["kn", /Noto Sans Kannada/],
  ["gu", /Noto Sans Gujarati/],
  ["pa", /Noto Sans Gurmukhi/],
  ["ml", /Noto Sans Malayalam/],
  ["od", /Noto Sans Oriya/],
] as const;

test("each of the eleven languages gets a suitable font and unclipped lines", async ({ page }) => {
  for (const [code, font] of SCRIPTS) {
    const sample = page.getByTestId(`script-${code}`);
    await sample.scrollIntoViewIfNeeded();
    // The font that draws this script has really been downloaded, not just named.
    await expect
      .poll(() => page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family).join()), { message: code })
      .toMatch(font);

    for (const line of await sample.locator("p").all()) {
      const { ratio, clipped } = await line.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          ratio: parseFloat(style.lineHeight) / parseFloat(style.fontSize),
          clipped: style.overflow !== "visible" && element.scrollHeight > element.clientHeight,
        };
      });
      // The English headline keeps its tight 1.03.
      if (code !== "en") expect(ratio, code).toBeGreaterThanOrEqual(1.5);
      expect(clipped, code).toBe(false);
    }
  }
});

const BUTTONS = { black: "Take photo", white: "Upload", text: "Not now" };
const ICON_BUTTONS = { black: "Speak", white: "Add", text: "Close" };

test("black, white and text-only buttons are 52 high, fully rounded, in every state", async ({ page }) => {
  for (const variant of Object.keys(BUTTONS)) {
    for (const state of ["default", "pressed", "focus", "disabled"]) {
      const button = page.getByTestId(`button-${variant}-${state}`).getByRole("button");
      const name = `${variant} ${state}`;
      // Layout height, so the shrunken pressed state still counts as 52.
      expect(await button.evaluate((element: HTMLElement) => element.offsetHeight), name).toBe(52);
      expect(await button.evaluate((element) => parseFloat(getComputedStyle(element).borderRadius)), name)
        .toBeGreaterThanOrEqual(26);
      await expect(button, name).toBeEnabled({ enabled: state !== "disabled" });
    }
  }
});

test("icon buttons are at least 44 in every state and have a name", async ({ page }) => {
  for (const [variant, label] of Object.entries(ICON_BUTTONS)) {
    for (const state of ["default", "pressed", "focus", "disabled"]) {
      const button = page.getByTestId(`icon-${variant}-${state}`).getByRole("button", { name: label });
      const box = await button.boundingBox();
      expect(box?.width, `${variant} ${state}`).toBeGreaterThanOrEqual(44);
      expect(box?.height, `${variant} ${state}`).toBeGreaterThanOrEqual(44);
    }
  }
});

test("every control is reachable by keyboard and shows a focus ring", async ({ page }) => {
  // A radio group is one tab stop, its checked radio; arrow keys move within it.
  // Controls in a closed sheet are not there to reach.
  const controls = page.locator(
    "button:enabled, a[href], input:not([type=radio]), input[type=radio]:enabled:checked, select, textarea",
  );
  const count = await controls.count();
  expect(count).toBeGreaterThan(0);

  for (let i = 0; i < count; i += 1) {
    await page.keyboard.press("Tab");
    const control = controls.nth(i);
    await expect(control).toBeFocused();
    await expect(control).toHaveCSS("outline-style", "solid");
    await expect(control).toHaveCSS("outline-width", "3px");
  }
});

async function hold(page: Page, testId: string) {
  const button = page.getByTestId(testId).getByRole("button");
  await button.hover();
  await page.mouse.down();
  return button;
}

test("pressing a button shrinks it slightly over 0.18 s", async ({ page }) => {
  for (const testId of ["button-black-default", "icon-white-default"]) {
    const button = await hold(page, testId);

    await expect(button).toHaveCSS("transition-duration", "0.18s");
    await expect(button).toHaveCSS("scale", "0.93");
    await page.mouse.up();
    await expect(button).toHaveCSS("scale", "none");
  }
});

test("with reduced motion a pressed button does not move", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.getByText("Motion: reduced")).toBeVisible();

  const button = await hold(page, "button-black-default");

  await expect(button).toHaveCSS("scale", "none");
  await page.mouse.up();
});

// WCAG contrast of every piece of text against the first painted background behind it.
function lowContrastText() {
  const parse = (colour: string) => (colour.match(/[\d.]+/g) ?? []).map(Number);
  const luminance = (rgb: number[]) =>
    rgb.slice(0, 3).reduce((sum, value, i) => {
      const c = value / 255;
      return sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    }, 0);
  const behind = (element: Element | null): number[] => {
    if (!element) return [255, 255, 255];
    const colour = parse(getComputedStyle(element).backgroundColor);
    return colour.length === 3 || colour[3] === 1 ? colour : behind(element.parentElement);
  };

  return [...document.querySelectorAll("main *")].flatMap((element) => {
    const text = [...element.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
    if (!text) return [];
    const style = getComputedStyle(element);
    const [light, dark] = [luminance(parse(style.color)), luminance(behind(element))].sort((a, b) => b - a);
    const ratio = (light + 0.05) / (dark + 0.05);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    return ratio >= (large ? 3 : 4.5) ? [] : [`${text}: ${ratio.toFixed(2)}`];
  });
}

test("text contrast is at least 4.5:1, or 3:1 for large headlines, in every state", async ({ page }) => {
  await expect(page.getByTestId("button-black-default")).toBeVisible();
  expect(await page.evaluate(lowContrastText)).toEqual([]);

  // Hover changes colours, so check the real thing as well as the forced state.
  for (const variant of Object.keys(BUTTONS)) {
    await page.getByTestId(`button-${variant}-default`).getByRole("button").hover();
    await page.waitForTimeout(250);
    expect(await page.evaluate(lowContrastText), variant).toEqual([]);
  }
});

test("there is no dark mode", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });

  for (const path of ["/parts", "/app"]) {
    await page.goto(path);
    await expect(page.locator("body"), path).toHaveCSS("background-color", "rgb(247, 246, 244)");
    await expect(page.locator("body"), path).toHaveCSS("color", "rgb(20, 21, 28)");
  }
});

test("hovering a button changes nothing, as in the design", async ({ page }) => {
  for (const testId of ["button-black-default", "button-white-default", "icon-text-default"]) {
    const button = page.getByTestId(testId).getByRole("button");
    const look = () =>
      button.evaluate((node) => {
        const { backgroundColor, color, scale } = getComputedStyle(node);
        return [backgroundColor, color, scale];
      });
    const before = await look();
    await button.hover();
    await page.waitForTimeout(250);
    expect(await look(), testId).toEqual(before);
  }
});
