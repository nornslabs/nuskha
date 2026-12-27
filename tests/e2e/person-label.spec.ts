import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { savedSample } from "../../app/app/_sample/prescriptions";
import { explanation } from "./explained";

const NOW = new Date("2026-12-25T21:12:00+05:30");
const [FIRST, SECOND] = ["sample-three", "sample-one"];

type Account = {
  people: Map<string, string | null>;
  /** Every name the server was sent, in order. */
  sent: string[];
  /** How long the last of them had waited on the device. */
  waitedMs: number;
  /** Every address asked of the app, for looking for a name in one. */
  addresses: string[];
  audioFor: string[];
  accepting: boolean;
};

/** One user's prescriptions on the server. Nothing is on any device yet. */
const anAccount = (first: string | null = null, second: string | null = "Dad"): Account => ({
  people: new Map([[FIRST, first], [SECOND, second]]),
  sent: [],
  waitedMs: 0,
  addresses: [],
  audioFor: [],
  accepting: true,
});

/** Signs a device in to the account. */
async function signIn(device: Page | BrowserContext, account: Account) {
  const rows = () =>
    savedSample(NOW)
      .filter(({ id }) => account.people.has(id))
      .map((row) => ({ ...row, person: account.people.get(row.id) }));
  await device.route("**/api/**", async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    account.addresses.push(decodeURIComponent(request.url()));
    if (pathname === "/api/conversations") return route.fulfill({ json: { conversations: [], prescriptions: rows() } });
    if (pathname === "/api/prefs") return route.fulfill({ json: { language: "en-IN", answerMode: "voice" } });
    const [, id, action] = /^\/api\/scan\/([^/]+)(?:\/(\w+))?/.exec(pathname) ?? [];
    if (action === "person") {
      if (!account.accepting) return route.fulfill({ status: 503, json: { error: "unavailable" } });
      const { person, waitedMs } = request.postDataJSON() as { person: string; waitedMs: number };
      account.waitedMs = waitedMs;
      account.sent.push(person);
      account.people.set(id, person);
      return route.fulfill({ json: { saved: true } });
    }
    if (action === "share") {
      account.audioFor.push(JSON.parse(decodeURIComponent(request.headers()["x-prescription-person"])));
      return route.fulfill({ status: 503, json: { error: "unavailable" } });
    }
    if (action === "explain") return route.fulfill({ json: explanation });
    return route.fulfill({ status: 503, json: { error: "unavailable" } });
  });
}

const list = (page: Page) => page.getByRole("list").getByRole("button", { name: /^(?!Delete)/ });
const sheet = (page: Page) => page.getByRole("dialog", { name: "Send to family" });

async function openList(page: Page) {
  // The language is the user's, kept on the server; without one the app asks for it first.
  await page.request.put("/api/prefs", { data: { language: "en-IN" } });
  await page.goto("/app");
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(list(page)).toHaveCount(2);
}

async function openSheet(page: Page, at = 0) {
  await list(page).nth(at).click();
  await page.getByRole("button", { name: "Send to family" }).click();
}

async function backToList(page: Page) {
  await page.getByRole("button", { name: "Close" }).click();
  await page.goBack();
}

test.beforeEach(({ context }) => context.clock.setFixedTime(NOW));

test("a chosen person is saved at once, and is there on another device", async ({ page, browser }) => {
  const account = anAccount();
  await signIn(page, account);
  await openList(page);
  await openSheet(page);
  await sheet(page).getByRole("radio", { name: "Mom" }).check();

  await expect.poll(() => account.sent).toEqual(["Mom"]);

  await backToList(page);
  // The other one was only on the server, and is still listed.
  await expect(list(page)).toHaveText([/^MMom/, /^DDad/]);

  const other = await browser.newContext();
  await other.clock.setFixedTime(NOW);
  await signIn(other, account);
  const otherPage = await other.newPage();
  await openList(otherPage);
  await expect(list(otherPage)).toHaveText([/^MMom/, /^DDad/]);
  await openSheet(otherPage);
  await expect(sheet(otherPage).getByRole("radio", { name: "Mom" })).toBeChecked();
  // The audio is made for the person shown, never for nobody.
  await expect.poll(() => account.audioFor.at(-1)).toBe("Mom");
  await other.close();
});

test("a name changed on another device replaces the old one when the list loads again", async ({ page }) => {
  const account = anAccount("Mom");
  await signIn(page, account);
  await openList(page);
  await openSheet(page);
  await sheet(page).getByRole("radio", { name: "Me", exact: true }).check();
  await expect.poll(() => account.sent).toEqual(["Me"]);

  account.people.set(FIRST, "Dad");
  await openList(page);

  await expect(list(page)).toHaveText([/^DDad/, /^DDad/]);
});

test("a typed name is sent once it is typed, and no address ever holds it", async ({ page }) => {
  const account = anAccount();
  await signIn(page, account);
  await openList(page);
  await openSheet(page);

  await sheet(page).getByRole("radio", { name: "Other" }).check();
  await sheet(page).getByRole("textbox", { name: "Custom person name" }).pressSequentially("Nani", { delay: 50 });

  await expect.poll(() => account.sent.at(-1)).toBe("Nani");
  expect(account.sent).not.toContain("Nan");
  await expect.poll(() => account.audioFor.at(-1)).toBe("Nani");
  expect(account.addresses.filter((address) => address.includes("Nani"))).toEqual([]);

  await backToList(page);
  await expect(list(page).first()).toHaveText(/^NNani/);
});

test("a choice the server did not take stays, survives a reload and is sent on reconnect", async ({ page, context }) => {
  const account = anAccount("Mom");
  await signIn(page, account);
  await openList(page);
  account.accepting = false;
  await openSheet(page);
  await sheet(page).getByRole("radio", { name: "Me", exact: true }).check();
  await backToList(page);
  await expect(list(page)).toHaveText([/^MeMe/, /^DDad/]);

  // The server still says Mom.
  await openList(page);
  await expect(list(page)).toHaveText([/^MeMe/, /^DDad/]);
  expect(account.people.get(FIRST)).toBe("Mom");

  account.accepting = true;
  await context.clock.setFixedTime(new Date(NOW.getTime() + 3_600_000));
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => account.people.get(FIRST)).toBe("Me");
  expect(account.sent).toEqual(["Me"]);
  // So that the server can tell it from a newer choice.
  expect(account.waitedMs).toBe(3_600_000);
});

test("a choice made offline is sent on reconnect", async ({ page, context }) => {
  const account = anAccount();
  await signIn(page, account);
  await openList(page);
  await page.route("**/person", (route) => route.abort("internetdisconnected"));
  await context.setOffline(true);
  await page.getByRole("button", { name: "Open saved prescriptions" }).click();
  await openSheet(page);
  await sheet(page).getByRole("radio", { name: "Dad" }).check();
  await page.getByRole("button", { name: "Close" }).click();
  expect(account.sent).toEqual([]);

  await page.unroute("**/person");
  await context.setOffline(false);

  await expect.poll(() => account.sent).toEqual(["Dad"]);
});
