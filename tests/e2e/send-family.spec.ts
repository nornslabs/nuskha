import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { explanation, id, secret } from "./explained";

const LINK = "/s/abcdefghijklmnopqrstuvwx";
const AUDIO = "family-audio-bytes";

type Calls = { shared: { url: string }[]; opened: string[] };

/**
 * The phone's share sheet and new windows, recorded. `share: false` is a computer
 * without one. `files` is a phone that says it shares files, then turns them down.
 */
async function fakeSharing(page: Page, { share = true, files = false } = {}) {
  await page.addInitScript(({ share, files }) => {
    const calls = { shared: [] as unknown[], opened: [] as string[] };
    Object.assign(window, { calls });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => files });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: share
        ? async (data: { files?: File[] }) => {
            if (data.files) throw new DOMException("refused", "NotAllowedError");
            calls.shared.push(data);
          }
        : undefined,
    });
    window.open = (url) => (calls.opened.push(String(url)), null);
  }, { share, files });
}

const calls = (page: Page) => page.evaluate(() => (window as unknown as { calls: Calls }).calls);

/** A real, explained prescription whose share API refuses whoever lacks the secret, as the server does. */
async function openReal(page: Page, { failFirst = false } = {}) {
  const requests: { method: string; person: string | null }[] = [];
  let failed = false;
  await page.addInitScript(
    (value) => window.localStorage.setItem("nuskha.active-scan.v1", value),
    JSON.stringify({ id, secret }),
  );
  await page.route(`**/api/scan/${id}`, (route) =>
    route.fulfill({ json: { status: "ready", summary: null, timedOut: false, notSurePrescription: false, partial: false } }),
  );
  await page.route(`**/api/scan/${id}/explain`, (route) => route.fulfill({ json: explanation }));
  await page.route(`**/api/scan/${id}/speech`, (route) => route.fulfill({ contentType: "audio/wav", body: "fake-wav" }));
  await page.route(`**/api/scan/${id}/share**`, async (route) => {
    const request = route.request();
    if (request.headers()["x-prescription-secret"] !== secret) return route.fulfill({ status: 404, json: {} });
    const method = request.method();
    const person = method === "POST" ? request.postDataJSON().person : new URL(request.url()).searchParams.get("person");
    requests.push({ method, person });
    if (failFirst && !failed) {
      failed = true;
      return route.fulfill({ status: 503, json: { error: "unavailable" } });
    }
    if (method === "POST") return route.fulfill({ json: { url: LINK, mode: "combined" } });
    return route.fulfill({ contentType: "audio/mp4", body: AUDIO });
  });
  await page.goto("/app");
  await page.getByRole("button", { name: "Send to family" }).click();
  return requests;
}

async function openSample(page: Page) {
  await page.goto("/app/test");
  await page.getByRole("button", { name: "Send to family", exact: true }).click();
}

async function downloaded(page: Page) {
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download audio" }).click();
  const file = await download;
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

const sheet = (page: Page) => page.getByRole("dialog", { name: "Send to family" });

test("the sheet shows who it is for, a player, the words and the privacy promise", async ({ page }) => {
  await openSample(page);

  await expect(sheet(page).getByRole("radiogroup", { name: "Whose prescription is this?" })).toBeVisible();
  await expect(sheet(page).getByRole("radio")).toHaveCount(4);
  await expect(sheet(page).getByRole("radio", { name: "Mom" })).toBeChecked();
  await expect(sheet(page).getByText("0:01", { exact: true })).toBeVisible();
  await expect(sheet(page).getByText(/^“This is Mom's prescription with 3 medicines\./)).toBeVisible();
  await expect(sheet(page).getByText("Only the audio is sent, never the photo. The link closes after 48 hours.")).toBeVisible();

  await sheet(page).getByRole("button", { name: "Play", exact: true }).click();
  await expect(sheet(page).getByRole("button", { name: "Stop" })).toBeVisible();
});

test("sample audio is downloaded and sent", async ({ page }) => {
  await fakeSharing(page);
  await openSample(page);

  const file = await downloaded(page);
  expect(file.name).toBe("nuskha-prescription.wav");
  expect(file.bytes.subarray(0, 4).toString()).toBe("RIFF");

  await sheet(page).getByRole("button", { name: "Send", exact: true }).click();
  await expect.poll(async () => (await calls(page)).shared.length).toBe(1);
});

test("Download audio fetches the file with the device secret", async ({ page }) => {
  await openReal(page);

  const file = await downloaded(page);

  expect(file.name).toBe("nuskha-prescription.m4a");
  expect(file.bytes.toString()).toBe(AUDIO);
});

test("nobody is chosen until the user chooses, and the share sheet opens on the first tap", async ({ page }) => {
  await fakeSharing(page);
  const requests = await openReal(page);
  await expect(sheet(page).getByRole("radio", { checked: true })).toHaveCount(0);

  await sheet(page).getByRole("radio", { name: "Dad" }).check();
  await expect(sheet(page).getByText(/^“This is Dad's prescription with one medicine\./)).toBeVisible();
  const send = sheet(page).getByRole("button", { name: "Send", exact: true });
  await expect(send).toBeEnabled();
  expect(requests).toContainEqual({ method: "GET", person: "Dad" });
  expect(requests).toContainEqual({ method: "POST", person: "Dad" });

  const before = requests.length;
  await send.click();

  await expect.poll(async () => (await calls(page)).shared.map((data) => data.url)).toEqual([
    expect.stringContaining(LINK),
  ]);
  expect(requests).toHaveLength(before);
});

test("audio the share sheet will not take as a file is sent as a link", async ({ page }) => {
  await fakeSharing(page, { files: true });
  const requests = await openReal(page);
  const send = sheet(page).getByRole("button", { name: "Send", exact: true });
  await expect(send).toBeEnabled();
  expect(requests.map(({ method }) => method)).not.toContain("POST");

  await send.click();
  await expect(sheet(page).getByText("Link ready (expires in 48 hours):")).toBeVisible();
  await send.click();

  await expect.poll(async () => (await calls(page)).shared.map((data) => data.url)).toEqual([
    expect.stringContaining(LINK),
  ]);
});

test("a typed name is asked for once it is typed, not letter by letter", async ({ page }) => {
  const requests = await openReal(page);

  await sheet(page).getByRole("radio", { name: "Other" }).check();
  await sheet(page).getByRole("textbox", { name: "Custom person name" }).pressSequentially("Nani", { delay: 50 });

  await expect.poll(() => requests).toContainEqual({ method: "POST", person: "Nani" });
  expect(requests.map(({ person }) => person)).not.toContain("Nan");
});

test("without a share sheet, Send on WhatsApp opens WhatsApp with the link", async ({ page }) => {
  await fakeSharing(page, { share: false });
  await openReal(page);

  await sheet(page).getByRole("button", { name: "Send on WhatsApp" }).click();

  const { opened } = await calls(page);
  expect(opened).toHaveLength(1);
  expect(opened[0]).toMatch(/^https:\/\/wa\.me\/\?text=/);
  expect(decodeURIComponent(opened[0])).toContain(LINK);
});

test("audio that could not be prepared can be tried again", async ({ page }) => {
  await openReal(page, { failFirst: true });

  await expect(sheet(page).getByText("Could not prepare family audio right now. Please try again.")).toBeVisible();
  await sheet(page).getByRole("button", { name: "Try again" }).click();

  await expect(sheet(page).getByRole("link", { name: "Download audio" })).toBeVisible();
});

test("the sheet fits a 360-wide phone at Large text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.addInitScript(() => window.localStorage.setItem("nuskha.text-size.v1", "large"));
  await openSample(page);
  await expect(sheet(page).getByRole("radio", { name: "Other" })).toBeVisible();

  const overflow = await sheet(page).evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(overflow).toBe(0);
});
