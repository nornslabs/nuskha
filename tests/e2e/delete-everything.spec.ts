import { randomUUID } from "node:crypto";
import { expect, test as base, type APIRequestContext, type Browser, type BrowserContext, type Page, type Route } from "@playwright/test";
import sharp from "sharp";
import { explanation } from "./explained";

// The app's own server, on its fakes. Each test signs in as a user of its own, so
// that deleting everything touches no other test, whichever runs beside it.

const signedInAs = (user: string) => ({ "x-test-user-id": user, "x-real-ip": `test-${user}` });

const test = base.extend<{ user: string }>({
  user: async ({}, provide) => provide(randomUUID()),
  extraHTTPHeaders: async ({ user }, provide) => provide(signedInAs(user)),
  // A worker makes its own requests, without the header that says who is signed in.
  serviceWorkers: "block",
});

async function send(api: APIRequestContext): Promise<{ id: string; secret: string }> {
  // Each photo differs, as the server recognises one it has already read.
  const [r, g, b] = [0, 1, 2].map(() => Math.floor(Math.random() * 256));
  const buffer = await sharp({ create: { width: 64, height: 64, channels: 3, background: { r, g, b } } }).jpeg().toBuffer();
  const sent = await api.post("/api/scan", {
    multipart: { file: { name: "rx.jpg", mimeType: "image/jpeg", buffer }, language: "en-IN" },
  });
  expect(sent.ok()).toBe(true);
  return sent.json();
}

/** Puts a prescription on the server, read and explained, without this device opening it. */
async function addPrescription(api: APIRequestContext) {
  const { id, secret } = await send(api);
  const headers = { "x-prescription-secret": secret };
  await expect
    .poll(async () => (await (await api.get(`/api/scan/${id}`, { headers })).json()).status, { intervals: [50] })
    .toMatch(/explaining|ready/);
  await expect
    .poll(async () => (await (await api.post(`/api/scan/${id}/explain`, { headers, data: { language: "en-IN" } })).json()).status)
    .toBe("ready");
  return id;
}

const onServer = async (api: APIRequestContext): Promise<string[]> =>
  (await (await api.get("/api/conversations")).json()).prescriptions.map(({ id }: { id: string }) => id);

const rows = (page: Page) => page.getByRole("main").getByRole("listitem");
const noneSaved = (page: Page) => page.getByRole("main").getByText("No saved prescriptions yet", { exact: true });
const notFinished = (page: Page) => page.getByText("Some prescriptions are still on our server");
const cameOnline = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event("online")));

const title = (page: Page) => page.getByRole("heading", { level: 1 });

/** Until the server's list has arrived, an empty one proves nothing. */
const serverList = (page: Page) =>
  page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/conversations" && response.request().method() === "GET");

async function openList(page: Page) {
  // The language is the user's, kept on the server; without one the app asks for it first.
  await page.request.put("/api/prefs", { data: { language: "en-IN" } });
  const listed = serverList(page);
  await page.goto("/app");
  await listed;
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(title(page)).toHaveText("Your prescriptions");
}

/** From the list, which a reload leaves on screen. */
async function reloadList(page: Page) {
  const listed = serverList(page);
  await page.reload();
  await listed;
  await expect(title(page)).toHaveText("Your prescriptions");
}

async function deleteEverything(page: Page) {
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Delete everything" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
}

async function onAnotherDevice(browser: Browser, user: string, look: (page: Page) => Promise<void>) {
  const device: BrowserContext = await browser.newContext({ extraHTTPHeaders: signedInAs(user), serviceWorkers: "block" });
  await look(await device.newPage());
  await device.close();
}

/** The server is out of reach for deleting, until `restore`. */
async function deletingFails(page: Page) {
  const refuse = (route: Route) =>
    route.request().method() === "DELETE" ? route.abort("internetdisconnected") : route.fallback();
  await page.route("**/api/conversations", refuse);
  return () => page.unroute("**/api/conversations", refuse);
}

test("Delete everything removes prescriptions this device never opened, here and on other devices", async ({ page, browser, user }) => {
  await addPrescription(page.request);
  await addPrescription(page.request);
  const unfinished = await send(page.request);
  await openList(page);
  await expect(rows(page)).toHaveCount(2);

  await deleteEverything(page);

  await expect(noneSaved(page)).toBeVisible();
  await expect.poll(() => onServer(page.request)).toEqual([]);
  const gone = await page.request.get(`/api/scan/${unfinished.id}`, { headers: { "x-prescription-secret": unfinished.secret } });
  expect(gone.status()).toBe(404);
  await expect(notFinished(page)).toBeHidden();

  await reloadList(page);
  await expect(noneSaved(page)).toBeVisible();
  await onAnotherDevice(browser, user, async (other) => {
    await openList(other);
    await expect(noneSaved(other)).toBeVisible();
  });
});

test("with no connection the list empties now, says what is left, and the server follows on reconnect", async ({ page }) => {
  const id = await addPrescription(page.request);
  await openList(page);
  const restore = await deletingFails(page);

  await deleteEverything(page);

  await expect(noneSaved(page)).toBeVisible();
  await expect(notFinished(page)).toBeVisible();
  expect(await onServer(page.request)).toEqual([id]);

  // Still waiting after a reload, and not shown as if nothing had been asked.
  await reloadList(page);
  await expect(notFinished(page)).toBeVisible();
  await expect(noneSaved(page)).toBeVisible();

  await restore();
  await cameOnline(page);
  await expect(notFinished(page)).toBeHidden();
  expect(await onServer(page.request)).toEqual([]);
});

test("a delete the server could not finish can be tried again at once", async ({ page }) => {
  await addPrescription(page.request);
  await openList(page);
  const refuse = (route: Route) =>
    route.request().method() === "DELETE" ? route.fulfill({ status: 503, json: { error: "not_finished" } }) : route.fallback();
  await page.route("**/api/conversations", refuse);
  await deleteEverything(page);
  await expect(notFinished(page)).toBeVisible();
  await page.unroute("**/api/conversations", refuse);

  await page.getByRole("button", { name: "Try again" }).click();

  await expect(notFinished(page)).toBeHidden();
  expect(await onServer(page.request)).toEqual([]);
});

test("a delete still waiting never touches another account on the same device", async ({ page, context, user }) => {
  const mine = await addPrescription(page.request);
  await openList(page);
  const restore = await deletingFails(page);
  await deleteEverything(page);
  await expect(notFinished(page)).toBeVisible();
  await restore();

  await context.setExtraHTTPHeaders(signedInAs(randomUUID()));
  await page.request.put("/api/prefs", { data: { language: "en-IN" } });
  const theirs = await addPrescription(page.request);
  const refused = page.waitForResponse((response) => response.request().method() === "DELETE");
  await reloadList(page);
  expect((await refused).status()).toBe(409);
  await expect(rows(page)).toHaveCount(1);
  await expect(notFinished(page)).toBeHidden();
  expect(await onServer(page.request)).toEqual([theirs]);

  // It is done once its own account is back.
  await context.setExtraHTTPHeaders(signedInAs(user));
  expect(await onServer(page.request)).toEqual([mine]);
  await reloadList(page);
  await expect.poll(() => onServer(page.request)).toEqual([]);
  await expect(noneSaved(page)).toBeVisible();
});

test("a photo still being sent when everything is deleted does not stay on the server", async ({ page }) => {
  await openList(page);
  await page.goBack();
  let sent: { id: string; secret: string } | null = null;
  let arrive = () => {};
  const held = new Promise<void>((resolve) => (arrive = resolve));
  await page.route("**/api/scan", async (route) => {
    sent = await send(page.request);
    await held;
    await route.fulfill({ json: sent });
  });
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload" }).click();
  await (await chooser).setFiles({ name: "rx.jpg", mimeType: "image/jpeg", buffer: Buffer.from("fake-jpeg") });
  await page.getByRole("button", { name: "Use this photo" }).click();
  await expect.poll(() => sent).not.toBeNull();
  // The delete reaches the server before the upload is on record there.
  await page.route("**/api/conversations", (route) =>
    route.request().method() === "DELETE" ? route.fulfill({ json: { deleted: true } }) : route.fallback(),
  );
  // A wide screen has Settings beside the reading.
  await page.setViewportSize({ width: 1200, height: 900 });
  await deleteEverything(page);
  await expect(noneSaved(page)).toBeVisible();

  arrive();

  await expect
    .poll(async () => (await page.request.get(`/api/scan/${sent!.id}`, { headers: { "x-prescription-secret": sent!.secret } })).status())
    .toBe(404);
});

test("deleting one prescription leaves the others listed, those only on the server too", async ({ page }) => {
  await addPrescription(page.request);
  await addPrescription(page.request);
  const last = await addPrescription(page.request);
  await openList(page);
  await expect(rows(page)).toHaveCount(3);

  await page.getByRole("button", { name: /^Delete / }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();

  await expect(rows(page)).toHaveCount(2);
  await expect.poll(async () => (await onServer(page.request)).length).toBe(2);
  expect(await onServer(page.request)).not.toContain(last);
  await reloadList(page);
  await expect(rows(page)).toHaveCount(2);
});

test("a name the server was never told is forgotten with everything else", async ({ page }) => {
  await addPrescription(page.request);
  // The fake server reads no medicines, and without any there is nothing to send to family.
  await page.route("**/api/conversations", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const response = await route.fetch();
    const { prescriptions } = await response.json();
    const withMedicines = prescriptions.map((row: object) => ({ ...row, medicines: explanation.medicines }));
    return route.fulfill({ json: { conversations: [], prescriptions: withMedicines } });
  });
  await openList(page);
  const named: string[] = [];
  await page.route("**/api/scan/*/person", (route) => {
    named.push(route.request().postDataJSON().person);
    return route.abort("internetdisconnected");
  });
  await rows(page).getByRole("button", { name: /^(?!Delete)/ }).click();
  await page.getByRole("button", { name: "Send to family" }).click();
  await page.getByRole("dialog", { name: "Send to family" }).getByRole("radio", { name: "Mom" }).check();
  await expect.poll(() => named).toEqual(["Mom"]);
  await page.getByRole("button", { name: "Close" }).click();
  await page.goBack();

  await deleteEverything(page);
  await expect.poll(() => onServer(page.request)).toEqual([]);
  await reloadList(page);
  const caughtUp = page.waitForTimeout(500);
  await cameOnline(page);
  await caughtUp;

  expect(named).toEqual(["Mom"]);
});
