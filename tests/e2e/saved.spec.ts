import { expect, test, type Page } from "@playwright/test";
import { savedSample } from "../../app/app/_sample/prescriptions";
import { expectReadableOverHaze } from "./contrast";

// 9:12 pm on 25 December in India, as in the phone picture.
test.use({ timezoneId: "Asia/Kolkata" });
const NOW = new Date("2026-12-25T21:12:00+05:30");

// What the phone holds: the pictured list, in the shape phase 7 saves it.
const ON_PHONE = savedSample(NOW).map(({ id, createdAt, person, language, medicines, safetyLine }) => ({
  id, createdAt, person, language, medicines, safetyLine,
  secret: `secret-${id}`, summary: "Your prescription.", clips: {}, messages: [],
}));

let deletedOnServer: string[] = [];

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  deletedOnServer = [];
  await page.route("**/api/scan/*", (route) => {
    const request = route.request();
    if (request.method() !== "DELETE") return route.fallback();
    deletedOnServer.push(`${new URL(request.url()).pathname} ${request.headers()["x-prescription-secret"]}`);
    return route.fulfill({ json: { deleted: true } });
  });
  await page.addInitScript((saved) => {
    // Once only, so that a reload shows what deleting left behind.
    if (window.sessionStorage.getItem("saved-seeded")) return;
    window.sessionStorage.setItem("saved-seeded", "yes");
    window.localStorage.setItem("nuskha:saved-prescriptions:v1", JSON.stringify(saved));
  }, ON_PHONE);
});

const erased = (id: string) => `/api/scan/${id} secret-${id}`;

async function openFromHome(page: Page) {
  await page.goto("/app");
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your prescriptions");
}

const group = (page: Page, name: "Today" | "Earlier") => page.getByRole("list", { name });
const items = (page: Page) => page.getByRole("button", { name: /^(Mom|Dad|Me) / });

test("the menu button opens saved prescriptions, newest first, with what needs confirming", async ({ page }) => {
  await openFromHome(page);

  await expect(group(page, "Today").getByRole("button", { name: /^Mom/ })).toHaveText("MMom3 medicines, 1 to confirm9:12 PM");
  await expect(group(page, "Earlier").getByRole("button", { name: /^(Dad|Me)/ })).toHaveText([
    "DDad2 medicinesYesterday",
    "MeMe1 medicine18 Dec",
  ]);
});

test("opening a saved prescription shows its medicines, with Back returning", async ({ page }) => {
  await openFromHome(page);
  await items(page).filter({ hasText: "Dad" }).click();

  await expect(page.getByRole("heading", { name: "Metformin 500 mg" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pantoprazole 40 mg" })).toBeVisible();

  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your prescriptions");
});

test("Settings, Privacy and New prescription are one tap away", async ({ page }) => {
  await openFromHome(page);
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Settings");
  await page.goBack();

  await page.getByRole("button", { name: "Privacy", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What happens to your prescription");
  await page.goBack();

  await page.getByRole("button", { name: "New prescription" }).click();
  await expect(page.getByRole("button", { name: "Take photo" })).toBeVisible();
});

const confirm = (page: Page) => page.getByRole("dialog");
const noneSaved = (page: Page) => page.getByText("No saved prescriptions yet", { exact: true });

async function openFromMenu(page: Page, entry: string) {
  await page.goto("/app/test");
  await page.getByRole("button", { name: entry, exact: true }).click();
}

test("a prescription is deleted only after confirming, and stays deleted", async ({ page }) => {
  await openFromHome(page);
  const remove = page.getByRole("button", { name: "Delete Dad, Yesterday" });

  await remove.click();
  await expect(confirm(page).getByRole("heading")).toHaveText("Delete this prescription?");
  await confirm(page).getByRole("button", { name: "Keep it" }).click();
  await expect(confirm(page)).toBeHidden();
  await expect(items(page)).toHaveCount(3);

  // Back is a way out of the confirm step too.
  await remove.click();
  await expect(confirm(page)).toBeVisible();
  await page.goBack();
  await expect(confirm(page)).toBeHidden();
  await expect(items(page)).toHaveCount(3);

  await remove.click();
  await confirm(page).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(items(page)).toHaveText([/^MMom/, /^MeMe/]);
  await expect.poll(() => deletedOnServer).toEqual([erased("sample-one")]);

  await page.reload();
  await expect(items(page)).toHaveText([/^MMom/, /^MeMe/]);
});

test("deleting the last one leaves the empty state", async ({ page }) => {
  await openFromHome(page);
  for (const name of [/^Delete Mom/, /^Delete Dad/, /^Delete Me,/]) {
    await page.getByRole("button", { name }).click();
    await confirm(page).getByRole("button", { name: "Delete", exact: true }).click();
    await expect(confirm(page)).toBeHidden();
  }

  await expect(noneSaved(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "New prescription" })).toBeVisible();
});

for (const [entry, button] of [
  ["Settings", "Delete everything"],
  ["Privacy and safety", "Delete all my prescriptions"],
] as const) {
  test(`"${button}" asks first, then deletes all, the one being read included`, async ({ page }) => {
    await page.addInitScript(() => {
      // Once only, so that a reload shows what deleting left behind.
      if (window.sessionStorage.getItem("seeded")) return;
      window.sessionStorage.setItem("seeded", "yes");
      window.localStorage.setItem("nuskha.active-scan.v1", JSON.stringify({ id: "rx", secret: "device-secret" }));
    });
    await page.route("**/api/scan/rx", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ json: { status: "checking", summary: null, timedOut: false } })
        : route.fallback(),
    );
    const activeScan = () => page.evaluate(() => window.localStorage.getItem("nuskha.active-scan.v1"));
    await openFromMenu(page, entry);

    await page.getByRole("button", { name: button }).click();
    await expect(confirm(page).getByRole("heading")).toHaveText("Delete all your prescriptions?");
    await confirm(page).getByRole("button", { name: "Keep them" }).click();
    await expect(confirm(page)).toBeHidden();
    expect(await activeScan()).not.toBeNull();

    await page.getByRole("button", { name: button }).click();
    await confirm(page).getByRole("button", { name: "Delete", exact: true }).click();

    await expect(noneSaved(page)).toBeVisible();
    await expect(confirm(page)).toBeHidden();
    expect(await activeScan()).toBeNull();
    // Every saved one, and the one being read.
    await expect.poll(() => [...deletedOnServer].sort()).toEqual(
      ["/api/scan/rx device-secret", ...ON_PHONE.map(({ id }) => erased(id))].sort(),
    );

    await page.goBack();
    await expect(page.getByRole("button", { name: button })).toBeVisible();
    await page.goto("/app");
    await page.getByRole("button", { name: "Menu" }).click();
    await expect(noneSaved(page)).toBeVisible();
  });
}

test("the empty state and the confirm step open from the test menu", async ({ page }) => {
  await openFromMenu(page, "Saved prescriptions: none");
  await expect(noneSaved(page)).toBeVisible();

  await page.goBack();
  await page.getByRole("button", { name: "Saved prescriptions: confirm delete", exact: true }).click();
  await expect(confirm(page).getByRole("heading")).toHaveText("Delete this prescription?");
  await expect(confirm(page)).toContainText("Mom, 3 medicines, 1 to confirm.");
});

for (const [size, width] of [["medium", 390], ["large", 360]] as const) {
  test(`the list fits and stays readable over the haze at ${size} text, ${width} wide`, async ({ page }) => {
    await page.addInitScript((value) => window.localStorage.setItem("nuskha.text-size.v1", value), size);
    await page.setViewportSize({ width, height: 844 });
    await openFromHome(page);

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    // The headline has finished rising.
    await page.waitForFunction(() =>
      document.getAnimations().every((a) => a.effect?.getTiming().iterations !== 1 || a.playState === "finished"),
    );
    await expectReadableOverHaze(page.locator("[data-haze]").locator(".."), "Saved prescriptions");
  });
}

test("deleting everything forgets the questions asked too", async ({ page }) => {
  await openFromMenu(page, "Medicines");
  await page.getByRole("textbox").fill("Is this my own question?");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Is this my own question?")).toBeVisible();

  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Delete everything" }).click();
  await confirm(page).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(noneSaved(page)).toBeVisible();

  // Back to the answers, without reloading the app.
  await page.goBack();
  await page.goBack();
  await page.goBack();
  await expect(page.getByText("Can I take two tablets?")).toBeVisible();
  await expect(page.getByText("Is this my own question?")).toBeHidden();
});

test("a deletion made offline is done on the server once back online", async ({ page }) => {
  await openFromHome(page);
  let online = false;
  await page.route("**/api/scan/sample-one", (route) => (online ? route.fallback() : route.abort()));

  await page.getByRole("button", { name: "Delete Dad, Yesterday" }).click();
  await confirm(page).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(items(page)).toHaveCount(2);
  expect(deletedOnServer).toEqual([]);

  online = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => deletedOnServer).toEqual([erased("sample-one")]);
});

test("a test-menu state shows sample data, and touches nothing saved", async ({ page }) => {
  await openFromMenu(page, "Saved prescriptions");
  await page.getByRole("button", { name: /^Delete Dad/ }).click();
  await confirm(page).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(items(page)).toHaveCount(2);

  await page.goto("/app");
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(items(page)).toHaveCount(3);
  expect(deletedOnServer).toEqual([]);
});

test("a name chosen when sharing is the one the list shows", async ({ page }) => {
  await page.route("**/api/scan/sample-three/share**", (route) => route.fulfill({ status: 503, json: {} }));
  await openFromHome(page);
  await items(page).filter({ hasText: "Mom" }).click();
  await page.getByRole("button", { name: "Send to family" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Dad", exact: true }).click();
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Menu" }).click();
  await expect(items(page).filter({ hasText: "Dad" })).toHaveCount(2);
});
