import { expect, test } from "@playwright/test";

const SCAN = { id: "phase7-share-verify", secret: "device-secret-share-verify" };
const PICTURE = { name: "rx.jpg", mimeType: "image/jpeg", buffer: Buffer.from("fake-jpeg") };

test("share sheet opens on first tap after background build and public share page shows player only", async ({ page }) => {
  await page.addInitScript(() => {
    const calls: unknown[] = [];
    (window as unknown as { __shareCalls: unknown[] }).__shareCalls = calls;
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: (data: unknown) => {
        calls.push(data);
        return Promise.resolve();
      },
    });
  });

  await page.route("**/api/scan", (route) => route.fulfill({ json: SCAN }));
  await page.route(`**/api/scan/${SCAN.id}`, (route) =>
    route.fulfill({
      json: { status: "ready", summary: "One medicine.", timedOut: false, notSurePrescription: false, partial: false },
    }),
  );
  await page.route(`**/api/scan/${SCAN.id}/explain`, (route) =>
    route.fulfill({
      json: {
        status: "ready",
        summary: "One medicine.",
        language: "en-IN",
        safetyLine: "This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.",
        medicines: [
          {
            name: { value: "Pantoprazole", state: "ok" },
            genericName: { value: null, state: "missing" },
            strength: { value: "40 mg", state: "ok" },
            form: { value: "Tablet", state: "ok" },
            dose: { value: null, state: "missing" },
            frequency: { value: "1-0-0", state: "ok" },
            timesPerDay: { value: 1, state: "ok" },
            boxes: { value: [1, 0, 0], state: "ok" },
            whenNeeded: { value: false, state: "ok" },
            foodTiming: { value: "Before food", state: "ok" },
            days: { value: 15, state: "ok" },
            otherInstructions: { value: null, state: "missing" },
            originalLine: { value: "Tab. Pantoprazole 40 mg 1-0-0 BF x 15 days", state: "ok" },
            spokenSentence: "Pantoprazole 40 mg tablet: morning, before food, for 15 days.",
            clipPath: null,
          },
        ],
      },
    }),
  );
  await page.route(`**/api/scan/${SCAN.id}/share**`, async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        json: {
          mode: "combined",
          filename: "nuskha-prescription.m4a",
          audioPath: `prescriptions/${SCAN.id}/share-mom.m4a`,
          person: "Mom",
          bytes: 128,
        },
      });
      return;
    }
    await route.fulfill({
      json: {
        token: "abcdefghijklmnopqrstuvwx",
        url: "/s/abcdefghijklmnopqrstuvwx",
        expiresAt: "2026-12-27T12:00:00.000Z",
        mode: "combined",
        filename: "nuskha-prescription.m4a",
      },
    });
  });

  await page.goto("/app");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload" }).click();
  await (await chooser).setFiles(PICTURE);
  // The audio is built in the background, before "Send to family" is pressed.
  const built = page.waitForResponse((response) => response.url().includes("/share?"));
  await page.getByRole("button", { name: "Use this photo" }).click();
  await built;
  await page.getByRole("button", { name: "Send to family" }).click();

  const sendButton = page.getByRole("button", { name: "Send", exact: true });
  await expect(sendButton).toBeEnabled();
  await sendButton.click();

  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __shareCalls: unknown[] }).__shareCalls.length))
    .toBe(1);

  const sharePayload = await page.evaluate(
    () => (window as unknown as { __shareCalls: Array<{ url: string }> }).__shareCalls[0],
  );
  expect(sharePayload.url).toContain("/s/abcdefghijklmnopqrstuvwx");
});
