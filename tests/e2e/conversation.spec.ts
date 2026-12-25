import { expect, test, type Locator, type Page } from "@playwright/test";
import { setHidden } from "./page-hidden";

// Expected values are copied from the design spec, never read back from the app.
const ANSWER = "Yes. One tablet every morning, before food.";

test.beforeEach(async ({ page }) => {
  await page.goto("/parts");
});

const animations = (element: Locator) =>
  element.evaluate((node) =>
    node.getAnimations({ subtree: true }).map((animation) => {
      const effect = animation.effect as KeyframeEffect;
      const meta = ["offset", "computedOffset", "easing", "composite"];
      return {
        state: animation.playState,
        delay: effect.getTiming().delay as number,
        duration: effect.getTiming().duration as number,
        loops: effect.getTiming().iterations,
        properties: effect.getKeyframes().flatMap((frame) => Object.keys(frame).filter((k) => !meta.includes(k))),
      };
    }),
  );

const playStates = async (element: Locator) => [...new Set((await animations(element)).map((a) => a.state))];

test("your message is tinted on the right, Nuskha's is on the left without a bubble", async ({ page }) => {
  const mine = page.getByTestId("message-patient").getByRole("paragraph");
  const theirs = page.getByTestId("message-nuskha").getByRole("paragraph");

  await expect(mine).toHaveCSS("background-color", "rgb(253, 227, 217)");
  await expect(theirs).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

  const column = (await page.getByTestId("message-patient").boundingBox())!;
  const right = (await mine.boundingBox())!;
  const left = (await theirs.boundingBox())!;
  expect(right.x + right.width).toBeCloseTo(column.x + column.width, 0);
  expect(right.x).toBeGreaterThan(column.x);
  expect(left.x).toBeCloseTo(column.x, 0);
  // Who is speaking is said, not only shown by side and colour.
  await expect(page.getByTestId("message-patient")).toContainText("You:");
  await expect(page.getByTestId("message-nuskha")).toContainText("Nuskha:");
});

test("an answer appears word by word, 0.07 s apart", async ({ page }) => {
  // Held still, so no word has finished before it is read.
  await setHidden(page, true);
  await page.getByRole("button", { name: "Show the answer again" }).click();

  const words = await animations(page.getByTestId("message-appear"));
  // The bubble itself rises first, with no delay; then its words.
  const [bubble, ...appearing] = words;
  expect(bubble.delay).toBe(0);
  expect(appearing.map((w) => Math.round(w.delay))).toEqual([100, 170, 240, 310, 380, 450, 520]);
  for (const word of appearing) expect(new Set(word.properties)).toEqual(new Set(["opacity"]));
});

test("a screen reader gets the whole answer once", async ({ page }) => {
  const tree = await page.getByTestId("message-appear").ariaSnapshot();

  expect(tree.split(ANSWER)).toHaveLength(2);
  expect(tree.match(/tablet/g)).toHaveLength(1);
});

test("words wait while the page is hidden", async ({ page }) => {
  await page.getByRole("button", { name: "Show the answer again" }).click();
  await setHidden(page, true);

  await expect.poll(() => playStates(page.getByTestId("message-appear"))).toEqual(["paused"]);
});

test("with reduced motion the whole answer shows at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();

  const answer = page.getByTestId("message-appear");
  await expect.poll(async () => (await playStates(answer)).filter((s) => s === "running")).toEqual([]);
  for (const word of await answer.locator("[data-word]").all()) await expect(word).toHaveCSS("opacity", "1");
});

const ORIGINAL = "1-0-0 BF x 15 d";

const row = (page: Page) => page.getByTestId("audio-row");
const wave = (page: Page) => row(page).locator("[data-wave]");

test("shows play, a coral wave and the original line in the paper font", async ({ page }) => {
  await expect(row(page).getByRole("button", { name: "Play" })).toBeVisible();
  await expect(wave(page)).toBeVisible();
  await expect(wave(page).locator("> *").first()).toHaveCSS("background-color", "rgb(220, 84, 38)");
  await expect(row(page).getByText(ORIGINAL)).toHaveCSS("font-family", /Kalam/);
});

test("play moves the wave and stop stills it", async ({ page }) => {
  expect(await animations(wave(page))).toEqual([]);

  await row(page).getByRole("button", { name: "Play" }).click();

  await expect.poll(() => playStates(wave(page))).toEqual(["running"]);
  for (const bar of await animations(wave(page))) {
    expect(bar.loops).toBe(Infinity);
    expect(new Set(bar.properties)).toEqual(new Set(["scale"]));
  }

  await setHidden(page, true);
  await expect.poll(() => playStates(wave(page))).toEqual(["paused"]);
  await setHidden(page, false);

  await row(page).getByRole("button", { name: "Stop" }).click();

  await expect.poll(() => animations(wave(page))).toEqual([]);
  await expect(row(page).getByRole("button", { name: "Play" })).toBeVisible();
});

test("with reduced motion a playing wave is still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await row(page).getByRole("button", { name: "Play" }).click();

  await expect.poll(async () => (await playStates(wave(page))).filter((s) => s === "running")).toEqual([]);
  await expect(wave(page).locator("> *").first()).toHaveCSS("scale", "none");
});

test("shows the playing row and the typed message box without any tap", async ({ page }) => {
  const playing = page.getByTestId("audio-row-playing");
  await expect(playing.getByRole("button", { name: "Stop" })).toBeVisible();
  await expect.poll(() => playStates(playing.locator("[data-wave]"))).toEqual(["running"]);

  const typed = page.getByTestId("message-box-typed");
  await expect(typed.getByRole("button", { name: "Send" })).toBeVisible();
  await expect(typed.locator("[data-ring]")).toHaveCount(0);
});

const box = (page: Page) => page.getByTestId("message-box");
const field = (page: Page) => box(page).getByRole("textbox", { name: "Ask about your prescription" });
const action = (page: Page, name: "Speak" | "Send") => box(page).getByRole("button", { name, exact: true });
const ring = (page: Page) => box(page).locator("[data-ring]");
const log = (page: Page) => page.getByTestId("message-box-log");

test("the mic becomes Send while text is typed, and returns when it is cleared", async ({ page }) => {
  await expect(action(page, "Speak")).toBeVisible();
  await expect(action(page, "Send")).toHaveCount(0);

  await field(page).fill("How many days?");
  await expect(action(page, "Send")).toBeVisible();
  await expect(action(page, "Speak")).toHaveCount(0);
  await expect(ring(page)).toHaveCount(0);

  await field(page).fill("");
  await expect(action(page, "Speak")).toBeVisible();
  await expect(action(page, "Send")).toHaveCount(0);

  await field(page).fill("   ");
  await expect(action(page, "Speak")).toBeVisible();
});

test("add, speak and send do their work", async ({ page }) => {
  await box(page).getByRole("button", { name: "Add" }).click();
  await expect(log(page)).toHaveText("Add");
  await action(page, "Speak").click();
  await expect(log(page)).toHaveText("Speak");

  await field(page).fill("  How many days?  ");
  await action(page, "Send").click();
  await expect(log(page)).toHaveText("Sent: How many days?");
  await expect(field(page)).toHaveValue("");
});

test("the whole message box works by keyboard with a visible focus ring", async ({ page }) => {
  const focused = async (element: Locator) => {
    await expect(element).toBeFocused();
    await expect(element).toHaveCSS("outline-style", "solid");
    await expect(element).toHaveCSS("outline-width", "3px");
  };
  await page.getByRole("button", { name: "Show the answer again" }).focus();
  await page.keyboard.press("Tab");
  await focused(row(page).getByRole("button", { name: "Play" }));
  await page.keyboard.press("Enter");
  await expect(row(page).getByRole("button", { name: "Stop" })).toBeFocused();

  await page.keyboard.press("Tab");
  await focused(page.getByTestId("audio-row-playing").getByRole("button", { name: "Stop" }));
  await page.keyboard.press("Tab");
  await focused(box(page).getByRole("button", { name: "Add" }));
  await page.keyboard.press("Enter");
  await expect(log(page)).toHaveText("Add");
  await page.keyboard.press("Tab");
  await focused(field(page));

  // Enter on an empty box does nothing.
  await page.keyboard.press("Enter");
  await expect(log(page)).toHaveText("Add");
  await page.keyboard.type("Before food?");
  await page.keyboard.press("Enter");
  await expect(log(page)).toHaveText("Sent: Before food?");

  await page.keyboard.press("Tab");
  await focused(action(page, "Speak"));
  await page.keyboard.press("Space");
  await expect(log(page)).toHaveText("Speak");
});

test("Enter that only confirms a word being composed does not send", async ({ page }) => {
  await field(page).fill("kitne din");
  await field(page).dispatchEvent("keydown", { key: "Enter", isComposing: true });

  await expect(field(page)).toHaveValue("kitne din");
});

test("the mic has a ring every 2.6 s that stops when hidden or motion is reduced", async ({ page }) => {
  const [loop] = await animations(ring(page));
  expect(loop).toMatchObject({ duration: 2600, loops: Infinity, state: "running" });
  expect(new Set(loop.properties)).toEqual(new Set(["scale", "opacity"]));

  await setHidden(page, true);
  await expect.poll(() => playStates(ring(page))).toEqual(["paused"]);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect.poll(async () => (await playStates(ring(page))).filter((s) => s === "running")).toEqual([]);
  await expect(ring(page)).toHaveCSS("scale", "none");
});

test("everything fits a 360-wide phone at Large text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  // Holds the mic's ring still: it spreads past the box by design, and that would
  // count as overflow at some points of its loop and not at others.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Large", exact: true }).click();
  const fits = async (element: Locator, name: string) =>
    expect(await element.evaluate((node) => node.scrollWidth - node.clientWidth), name).toBeLessThanOrEqual(0);

  for (const id of ["message-patient", "message-nuskha", "message-appear", "audio-row", "audio-row-playing", "message-box", "message-box-typed"]) {
    await fits(page.getByTestId(id), id);
  }
  // The placeholder wraps rather than being cut.
  await fits(field(page), "field");
  expect(await field(page).evaluate((node) => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(0);

  await field(page).fill("Can I take the Pantoprazole tablet after my breakfast instead of before it?");
  await fits(page.getByTestId("message-box"), "typed");
  const send = (await action(page, "Send").boundingBox())!;
  expect(send.width).toBeGreaterThanOrEqual(44);
  expect(send.x + send.width).toBeLessThanOrEqual(360);
});
