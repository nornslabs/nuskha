import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { explanation, id, secret } from "./explained";

const AUDIO = "family-audio-bytes";

type SharedFile = { name: string; type: string; keys: string[] };
type Calls = { shared: SharedFile[]; opened: string[] };

/**
 * The phone's share sheet and new windows, recorded. `share: false` is a computer
 * without one. `refuses` is a sheet that turns the file down.
 */
async function fakeSharing(page: Page, { share = true, refuses = false } = {}) {
  await page.addInitScript(({ share, refuses }) => {
    const calls = { shared: [] as unknown[], opened: [] as string[] };
    Object.assign(window, { calls });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: share
        ? async (data: { files: File[] }) => {
            if (refuses) throw new DOMException("refused", "NotAllowedError");
            const [{ name, type }] = data.files;
            calls.shared.push({ name, type, keys: Object.keys(data) });
          }
        : undefined,
    });
    window.open = (url) => (calls.opened.push(String(url)), null);
  }, { share, refuses });
}

const calls = (page: Page) => page.evaluate(() => (window as unknown as { calls: Calls }).calls);

/** A real, explained prescription whose share API refuses whoever lacks the secret, as the server does. */
async function openReal(page: Page, { failFirst = false, type = "audio/mp4" } = {}) {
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
    const person = JSON.parse(decodeURIComponent(request.headers()["x-prescription-person"])) as string;
    requests.push({ method, person });
    if (failFirst && !failed) {
      failed = true;
      return route.fulfill({ status: 503, json: { error: "unavailable" } });
    }
    return route.fulfill({ contentType: type, body: AUDIO });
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
  await expect(sheet(page).getByText("Only the audio is sent. Your photo is never sent.")).toBeVisible();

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

test("nobody is chosen until the user chooses, and the audio file is shared on the first tap", async ({ page }) => {
  await fakeSharing(page);
  const requests = await openReal(page);
  await expect(sheet(page).getByRole("radio", { checked: true })).toHaveCount(0);

  await sheet(page).getByRole("radio", { name: "Dad" }).check();
  await expect(sheet(page).getByText(/^“This is Dad's prescription with one medicine\./)).toBeVisible();
  const send = sheet(page).getByRole("button", { name: "Send", exact: true });
  await expect(send).toBeEnabled();
  expect(requests).toContainEqual({ method: "GET", person: "Dad" });

  const before = requests.length;
  await send.click();

  await expect.poll(async () => (await calls(page)).shared).toEqual([
    { name: "nuskha-prescription.m4a", type: "audio/mp4", keys: ["files", "title"] },
  ]);
  expect(requests).toHaveLength(before);
  expect(requests.map(({ method }) => method)).not.toContain("POST");
});

test("audio joined as WAV is shared and downloaded as WAV", async ({ page }) => {
  await fakeSharing(page);
  await openReal(page, { type: "audio/wav" });

  expect((await downloaded(page)).name).toBe("nuskha-prescription.wav");
  await sheet(page).getByRole("button", { name: "Send", exact: true }).click();

  await expect.poll(async () => (await calls(page)).shared.map(({ name }) => name)).toEqual(["nuskha-prescription.wav"]);
});

test("a share sheet that will not take the file points to the download", async ({ page }) => {
  await fakeSharing(page, { refuses: true });
  const requests = await openReal(page);

  await sheet(page).getByRole("button", { name: "Send", exact: true }).click();

  await expect(
    sheet(page).getByText("Your browser could not share the audio file directly. You can download it below."),
  ).toBeVisible();
  await expect(sheet(page).getByRole("link", { name: "Download audio" })).toBeVisible();
  expect(requests.map(({ method }) => method)).not.toContain("POST");
});

test("a typed name is asked for once it is typed, not letter by letter", async ({ page }) => {
  const requests = await openReal(page);

  await sheet(page).getByRole("radio", { name: "Other" }).check();
  await sheet(page).getByRole("textbox", { name: "Custom person name" }).pressSequentially("Nani", { delay: 50 });

  await expect.poll(() => requests).toContainEqual({ method: "GET", person: "Nani" });
  expect(requests.map(({ person }) => person)).not.toContain("Nan");
});

test("without a share sheet, Send on WhatsApp says to download the audio", async ({ page }) => {
  await fakeSharing(page, { share: false });
  await openReal(page);

  await sheet(page).getByRole("button", { name: "Send on WhatsApp" }).click();

  await expect(
    sheet(page).getByText("Direct sharing requires HTTPS (or localhost). You can download the audio below."),
  ).toBeVisible();
  expect((await calls(page)).opened).toEqual([]);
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
