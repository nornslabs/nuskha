import { expect, test, type Page } from "@playwright/test";
import { expectReadableOverHaze } from "./contrast";
import { checking, fakeScan, scan, sendPhoto } from "./helpers";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const HOME = "Your prescription, explained";
const status = (page: Page, change: object) =>
  page.route(`**/api/scan/${scan.id}`, (route) => route.fulfill({ json: { ...checking, ...change } }));

/** A stand-in for Audio that notes what it was asked to play. */
async function fakeAudio(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, "Audio", {
      configurable: true,
      value: class extends EventTarget {
        set src(url: string) {
          void fetch(url)
            .then((response) => response.blob())
            .then((blob) => {
              document.documentElement.dataset.played = String(blob.size);
            });
        }
        setAttribute() {}
        pause() {}
        play() {
          return Promise.resolve();
        }
      },
    });
  });
}

test("a failed upload has its own screen, and Try again sends the same photo", async ({ page }) => {
  await fakeScan(page);
  let attempts = 0;
  await page.route("**/api/scan", (route) => {
    attempts += 1;
    return attempts === 1 ? route.fulfill({ status: 500, json: { error: "nope" } }) : route.fulfill({ json: scan });
  });
  await page.goto("/app");
  await sendPhoto(page);

  await expect(title(page)).toHaveText("Your photo was not sent");
  await expect(page.getByText("Check your internet connection, then try again.")).toBeVisible();
  await button(page, "Try again").click();

  await expect(title(page)).toHaveText("Reading your prescription");
  expect(attempts).toBe(2);
});

test("Back from a failed upload goes Home", async ({ page }) => {
  await page.route("**/api/scan", (route) => route.abort());
  await page.goto("/app");
  await sendPhoto(page);
  await expect(title(page)).toHaveText("Your photo was not sent");

  await page.goBack();

  await expect(title(page)).toHaveText(HOME);
});

test("a reading that takes too long has its own screen, and Try again asks for a retry", async ({ page }) => {
  await fakeScan(page);
  const retries: unknown[] = [];
  await page.route(`**/api/scan/${scan.id}`, (route) => {
    if (route.request().method() === "POST") retries.push(route.request().postDataJSON());
    return route.fulfill({ json: { ...checking, timedOut: retries.length === 0 } });
  });
  await page.goto("/app");
  await sendPhoto(page);

  await expect(title(page)).toHaveText("Reading is taking too long");
  await button(page, "Try again").click();

  await expect(title(page)).toHaveText("Reading your prescription");
  expect(retries).toEqual([{ retry: true }]);
});

test("a reading that failed shows Something went wrong, with a way to start over", async ({ page }) => {
  await fakeScan(page);
  await status(page, { status: "failed" });
  await page.goto("/app");
  await sendPhoto(page);

  await expect(title(page)).toHaveText("Something went wrong");
  await button(page, "Take another photo").click();

  await expect(title(page)).toHaveText(HOME);
  await page.reload();
  await expect(title(page)).toHaveText(HOME);
});

test("when the prescription cannot be reached, Try again picks up where it was", async ({ page }) => {
  await fakeScan(page);
  let reachable = false;
  await page.route(`**/api/scan/${scan.id}`, (route) =>
    reachable ? route.fulfill({ json: checking }) : route.fulfill({ status: 500, json: {} }),
  );
  await page.goto("/app");
  await sendPhoto(page);
  await expect(title(page)).toHaveText("Something went wrong");

  reachable = true;
  await button(page, "Try again").click();

  await expect(title(page)).toHaveText("Reading your prescription");
});

test("an explanation that fails shows Something went wrong, and Try again asks again", async ({ page }) => {
  await fakeScan(page);
  await status(page, { status: "ready" });
  let asked = 0;
  await page.route(`**/api/scan/${scan.id}/explain`, (route) => {
    asked += 1;
    return route.fulfill({ status: asked === 1 ? 500 : 202, json: {} });
  });
  await page.goto("/app");
  await sendPhoto(page);
  await expect(title(page)).toHaveText("Something went wrong");

  await button(page, "Try again").click();

  await expect.poll(() => asked).toBeGreaterThan(1);
  await expect(title(page)).toHaveText("Reading your prescription");
});

test("Listen plays the chosen language's recording, even with the connection gone", async ({ page, context }) => {
  await fakeAudio(page);
  await page.addInitScript(() => localStorage.setItem("nuskha.language.v1", "hi-IN"));
  const spoken: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/speech")) spoken.push(request.url());
  });
  const kept = page.waitForResponse("**/audio/errors/upload-failed.hi-IN.mp3");
  await page.route("**/api/scan", (route) => route.abort());
  await page.goto("/app");
  await (await kept).finished();
  await sendPhoto(page);
  await expect(title(page)).toHaveText("Your photo was not sent");

  await context.setOffline(true);
  // The Offline screen comes first; Back returns, still offline.
  await expect(title(page)).toHaveText("You are offline");
  await button(page, "Back").click();
  await expect(title(page)).toHaveText("Your photo was not sent");
  await expect(page.locator("html")).not.toHaveAttribute("data-played");
  await button(page, "Listen").click();

  await expect(page.locator("html")).toHaveAttribute("data-played", /^\d{4,}$/);
  await expect(button(page, "Stop")).toBeVisible();
  await button(page, "Stop").click();
  await expect(button(page, "Listen")).toBeVisible();
  expect(spoken).toEqual([]);
});

test("a recording that did not load says so, and Listen tries again", async ({ page }) => {
  await fakeAudio(page);
  let reachable = false;
  await page.route("**/audio/errors/**", (route) => (reachable ? route.continue() : route.abort()));
  await page.route("**/api/scan", (route) => route.abort());
  await page.goto("/app");
  await sendPhoto(page);

  await button(page, "Listen").click();
  await expect(page.getByText("Audio did not load. Try again.")).toBeVisible();
  reachable = true;
  await button(page, "Listen").click();

  await expect(page.locator("html")).toHaveAttribute("data-played", /^\d{4,}$/);
  await expect(page.getByText("Audio did not load. Try again.")).toHaveCount(0);
});

test("the three error screens open from the test menu, each with Listen", async ({ page }) => {
  await page.goto("/app/test");
  for (const [entry, headline] of [
    ["Upload failed", "Your photo was not sent"],
    ["Reading took too long", "Reading is taking too long"],
    ["Something went wrong", "Something went wrong"],
  ]) {
    await button(page, entry).click();
    await expect(title(page)).toHaveText(headline);
    await expect(button(page, "Listen")).toBeVisible();
    await button(page, "Try again").click();
    await expect(title(page)).toHaveText("Test menu");
  }
});

for (const entry of ["Upload failed", "Reading took too long", "Something went wrong"]) {
  test(`${entry} fits and stays readable on a 360-wide phone at Large text`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("nuskha.text-size.v1", "large"));
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/app/test");
    await button(page, entry).click();
    await expect(button(page, "Listen")).toBeVisible();
    await page.waitForFunction(() =>
      document.getAnimations().every((a) => a.effect?.getTiming().iterations !== 1 || a.playState === "finished"),
    );

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await expectReadableOverHaze(page.locator("[data-haze]").locator(".."), entry);
  });
}
