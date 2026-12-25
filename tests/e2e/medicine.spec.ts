import { expect, test, type Locator, type Page } from "@playwright/test";

// Expected values are copied from the design spec, never read back from the app.
test.beforeEach(async ({ page }) => {
  await page.goto("/parts");
});

const card = (page: Page, id: string) => page.getByTestId(`card-${id}`).getByRole("article");

test("shows a card with boxes, with a sentence, and with unclear fields in warning text", async ({ page }) => {
  for (const name of ["Morning, 1 tablet", "Noon, none", "Night, none"]) {
    await expect(card(page, "boxes").getByRole("img", { name })).toBeVisible();
  }
  await expect(card(page, "sentence").getByText("2 times a day")).toBeVisible();
  await expect(card(page, "sentence").getByRole("img")).toHaveCount(0);
  for (const text of ["Days not written, ask", "After food, please confirm"]) {
    await expect(card(page, "unclear").getByText(text)).toHaveCSS("color", "rgb(165, 48, 12)");
  }
});

test("shows dots filled, empty and pulsing, each with a label", async ({ page }) => {
  const dot = (id: string) => page.getByTestId(`dot-${id}`).getByRole("img").locator("[data-dot]");

  await expect(dot("filled")).toHaveCSS("background-color", "rgb(220, 84, 38)");
  await expect(dot("empty")).toHaveCSS("background-color", "rgb(236, 237, 240)");
  await expect(dot("filled")).toHaveCSS("animation-name", "none");
  await expect(dot("pulsing")).toHaveCSS("animation-iteration-count", "infinite");
  await expect(page.getByTestId("dot-pulsing").getByRole("img", { name: "Morning, 1 tablet" })).toBeVisible();
});

test("shows a card while its audio plays, with its dots pulsing", async ({ page }) => {
  const morning = card(page, "playing").getByRole("img", { name: "Morning, 1 tablet" }).locator("[data-dot]");

  await expect(morning).toHaveCSS("animation-iteration-count", "infinite");
  await expect(card(page, "boxes").locator("[data-dot]").first()).toHaveCSS("animation-name", "none");
});

const timing = (element: Locator) =>
  element.evaluate((node) => {
    const style = getComputedStyle(node);
    return [style.animationDuration, style.animationDelay];
  });

test("cards rise 0.13 s apart, then their dots pop", async ({ page }) => {
  expect(await timing(card(page, "boxes"))).toEqual(["0.6s", "0.1s"]);
  expect(await timing(card(page, "unclear"))).toEqual(["0.6s", "0.23s"]);
  expect(await timing(card(page, "sentence"))).toEqual(["0.6s", "0.36s"]);
  const pop = card(page, "unclear").getByRole("img").first().locator(":scope > span").first();
  expect(await timing(pop)).toEqual(["0.5s", "0.56s"]);

  // Each really runs, moving only position, size and opacity (R2.1).
  const properties = await card(page, "unclear").evaluate((element) =>
    element.getAnimations({ subtree: true }).flatMap((animation) =>
      (animation.effect as KeyframeEffect).getKeyframes().flatMap((frame) =>
        Object.keys(frame).filter((key) => !["offset", "computedOffset", "easing", "composite"].includes(key)),
      ),
    ),
  );
  expect(new Set(properties)).toEqual(new Set(["translate", "opacity", "scale"]));
});

test("with reduced motion the finished state shows", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();

  for (const element of [card(page, "sentence"), page.getByTestId("dot-pulsing").locator("[data-dot]")]) {
    await expect.poll(() => element.evaluate((node) => node.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length)).toBe(0);
    await expect(element).toHaveCSS("opacity", "1");
    await expect(element).toHaveCSS("scale", "none");
    await expect(element).toHaveCSS("translate", "none");
  }
});

test("cards fit a 360-wide phone at Large text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.getByRole("button", { name: "Large", exact: true }).click();

  for (const id of ["boxes", "unclear", "sentence", "playing"]) {
    const overflow = await card(page, id).evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(overflow, id).toBeLessThanOrEqual(0);
  }
  // The boxes stay beside the words, as in the design.
  const name = await card(page, "boxes").getByRole("heading").boundingBox();
  const night = await card(page, "boxes").getByRole("img", { name: "Night, none" }).boundingBox();
  expect(night!.x).toBeGreaterThan(name!.x + 100);
  expect(night!.y).toBeLessThan(name!.y + 80);
});
