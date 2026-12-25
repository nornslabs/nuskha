// R8.15 to R8.19: opening with no connection, and what the browser cache may hold.
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { savedSample } from "../../app/app/_sample/prescriptions";
import { explanation, heard, id, keptClips, openExplanation } from "./explained";
import { picture, chooseFrom, fakeScan } from "./helpers";

const ON_PHONE = savedSample(new Date()).map(({ id, createdAt, person, language, medicines, safetyLine }) => ({
  id, createdAt, person, language, medicines, safetyLine,
  secret: `secret-${id}`, summary: "Your prescription.", clips: {}, messages: [],
}));

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const box = (page: Page) => page.getByRole("textbox");
const takePhoto = (page: Page) => page.getByRole("button", { name: "Take photo" });

/** Once this resolves, what the app needs to open again is on the device. */
const installed = (page: Page) => page.evaluate(async () => void (await navigator.serviceWorker.ready));

async function visit(page: Page) {
  await page.goto("/app");
  await expect(takePhoto(page)).toBeVisible();
  await installed(page);
}

/** Closes the app, and opens it again with no connection. */
async function coldStart(page: Page, context: BrowserContext) {
  await page.close();
  await context.setOffline(true);
  const next = await context.newPage();
  await next.goto("/app");
  return next;
}

/** Everything in the browser cache: each entry's path and what it holds. */
const cached = (page: Page) =>
  page.evaluate(async () => {
    const entries: Array<{ path: string; body: string }> = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        const response = await cache.match(request);
        entries.push({ path: new URL(request.url).pathname, body: (await response?.text()) ?? "" });
      }
    }
    return entries;
  });

const appFilesOnly = /^\/(app$|_next\/static\/)/;

test("after one visit the app opens from a cold start with no connection", async ({ page, context }) => {
  await visit(page);

  const next = await coldStart(page, context);

  await expect(takePhoto(next)).toBeVisible();
  expect(await next.evaluate(() => navigator.onLine)).toBe(false);
  // Its own fonts, not the phone's.
  await next.evaluate(() => document.fonts.ready);
  expect(await next.evaluate(() => [...document.fonts].filter(({ status }) => status === "error").length)).toBe(0);
});

test("saved prescriptions open from a cold start with no connection", async ({ page, context }) => {
  await page.addInitScript((saved) => {
    window.localStorage.setItem("nuskha:saved-prescriptions:v1", JSON.stringify(saved));
  }, ON_PHONE);
  await visit(page);

  const next = await coldStart(page, context);
  await next.getByRole("button", { name: "Menu" }).click();
  await next.getByRole("button", { name: /^Dad / }).click();

  await expect(next.getByRole("heading", { name: "Metformin 500 mg" })).toBeVisible();
});

test("a question typed on Home is still there after the Offline screen", async ({ page, context }) => {
  await visit(page);
  await box(page).fill("When do I take it?");

  await context.setOffline(true);
  await expect(title(page)).toHaveText("You are offline");
  await page.getByRole("button", { name: "Back" }).click();

  await expect(box(page)).toHaveValue("When do I take it?");
});

test("sending a question offline shows the Offline screen and keeps it", async ({ page, context }) => {
  await visit(page);
  const next = await coldStart(page, context);
  await box(next).fill("When do I take it?");

  await next.getByRole("button", { name: "Send", exact: true }).click();
  await expect(title(next)).toHaveText("You are offline");
  await next.getByRole("button", { name: "Back" }).click();

  await expect(box(next)).toHaveValue("When do I take it?");
});

test("asking about a saved prescription offline keeps the question in its box", async ({ page, context }) => {
  await openExplanation(page);
  await installed(page);
  const next = await coldStart(page, context);
  await expect(next.getByRole("heading", { name: "Aspirin 75 mg" })).toBeVisible();
  await box(next).fill("Can I take it with milk?");

  await next.getByRole("button", { name: "Send", exact: true }).click();
  await expect(title(next)).toHaveText("You are offline");
  await next.getByRole("button", { name: "Back" }).click();

  await expect(box(next)).toHaveValue("Can I take it with milk?");
});

test("a question the lost connection stopped is back in the box", async ({ page, context }) => {
  await openExplanation(page);
  let lose = () => {};
  const lost = new Promise<void>((resolve) => { lose = resolve; });
  await page.route("**/api/ask", async (route) => {
    await lost;
    await route.abort("internetdisconnected");
  });
  await box(page).fill("Can I take it with milk?");
  await page.getByRole("button", { name: "Send", exact: true }).click();

  await context.setOffline(true);
  await expect(title(page)).toHaveText("You are offline");
  lose();
  await page.getByRole("button", { name: "Back" }).click();

  await expect(box(page)).toHaveValue("Can I take it with milk?");
});

test("asking by voice offline shows the Offline screen", async ({ page, context }) => {
  await openExplanation(page);
  await installed(page);
  const next = await coldStart(page, context);

  await next.getByRole("button", { name: "Speak" }).click();

  await expect(title(next)).toHaveText("You are offline");
});

test("sending a photo offline shows the Offline screen and keeps the photo", async ({ page, context }) => {
  await fakeScan(page);
  await visit(page);
  await (await chooseFrom(page, "Upload")).setFiles(picture);
  await context.setOffline(true);
  await expect(title(page)).toHaveText("You are offline");
  await page.getByRole("button", { name: "Back" }).click();

  await page.getByRole("button", { name: "Use this photo" }).click();
  await expect(title(page)).toHaveText("You are offline");
  await context.setOffline(false);
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByRole("button", { name: "Use this photo" }).click();

  await expect(title(page)).toHaveText("Reading your prescription");
});

test("only the app's own files are stored in the browser cache", async ({ page }) => {
  await visit(page);
  await openExplanation(page);
  await page.getByRole("button", { name: "Play all" }).click();
  await expect.poll(async () => (await heard(page)).length).toBe(3);
  // A share page and a recording, asked for by the app's own page.
  await page.evaluate(() => Promise.all(["/s/no-such-link", "/audio/errors/nothing.mp3"].map((path) => fetch(path))));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Aspirin 75 mg" })).toBeVisible();

  const paths = (await cached(page)).map(({ path }) => path);
  expect(paths).toContain("/app");
  expect(paths.filter((path) => !appFilesOnly.test(path))).toEqual([]);
});

test("after Delete nothing about the prescription is in any cache", async ({ page }) => {
  await visit(page);
  await openExplanation(page);
  await expect.poll(async () => (await keptClips(page)).length).toBe(3);
  await page.reload();
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: /^Delete / }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect.poll(() => keptClips(page)).toEqual([]);

  const entries = await cached(page);

  const private_ = [id, explanation.summary, explanation.medicines[0].spokenSentence];
  expect(entries.filter(({ path, body }) => private_.some((text) => path.includes(text) || body.includes(text)))).toEqual([]);
});

test("a new version leaves the open app alone and is used on the next open", async ({ page, context }) => {
  await visit(page);
  await page.reload();
  await page.evaluate(() => void Object.assign(window, { stillOpen: true }));
  const version = (at: Page) => at.locator('meta[name="version"]');

  await context.route("**/app", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace("<head>", '<head><meta name="version" content="2">');
    await route.fulfill({ response, body });
  });
  const next = await context.newPage();
  await next.goto("/app");
  await expect(version(next)).toHaveAttribute("content", "2");
  await expect(takePhoto(next)).toBeVisible();

  expect(await page.evaluate(() => "stillOpen" in window)).toBe(true);
  await expect(version(page)).toHaveCount(0);

  // The new version is also the one that now opens without a connection.
  await expect
    .poll(async () => (await cached(page)).find(({ path }) => path === "/app")?.body.includes('content="2"'))
    .toBe(true);
});
