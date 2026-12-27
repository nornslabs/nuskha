import { expect, test } from "@playwright/test";

const SCAN = { id: "phase7-browser-test", secret: "device-secret-phase7-test" };
const PICTURE = { name: "rx.jpg", mimeType: "image/jpeg", buffer: Buffer.from("fake-jpeg") };

test("saves explained prescription on device, opens offline, and deletes after confirmation", async ({ page }) => {
  let serverDeleted = false;
  let shareOffline = false;

  await page.route("**/api/scan", (route) => route.fulfill({ json: SCAN }));
  await page.route(`**/api/scan/${SCAN.id}`, async (route) => {
    if (route.request().method() === "DELETE") {
      serverDeleted = true;
      await route.fulfill({ json: { deleted: true } });
      return;
    }
    if (shareOffline) {
      await route.abort();
      return;
    }
    await route.fulfill({
      json: { status: "ready", summary: "One medicine.", timedOut: false, notSurePrescription: false, partial: false },
    });
  });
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
  await page.route(`**/api/scan/${SCAN.id}/share**`, (route) =>
    route.request().method() === "GET" ? route.fulfill({ contentType: "audio/mp4", body: "m4a" }) : route.fulfill({
      json: {
        mode: "combined",
        filename: "nuskha-prescription.m4a",
        audioPath: `prescriptions/${SCAN.id}/share-mom.m4a`,
        person: "Mom",
        bytes: 128,
        token: "abcdefghijklmnopqrstuvwx",
        url: "/s/abcdefghijklmnopqrstuvwx",
        expiresAt: "2026-12-27T12:00:00.000Z",
      },
    }),
  );

  await page.goto("/app");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload" }).click();
  await (await chooser).setFiles(PICTURE);
  await page.getByRole("button", { name: "Use this photo" }).click();

  await page.getByRole("button", { name: "Send to family" }).click();
  await expect(page.getByRole("heading", { name: "Send to family" })).toBeVisible();
  await expect(page.getByText("Only the audio is sent.")).toBeVisible();
  await page.getByRole("button", { name: "Send on WhatsApp" }).click();
  await expect(page.getByRole("link", { name: "Download audio" })).toBeVisible();

  // Leave it and verify the saved prescription appears in the device list
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "New prescription" }).click();
  await page.getByRole("button", { name: "Menu" }).click();
  const saved = page.getByRole("main");
  const rows = saved.getByRole("listitem");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("1 medicine");
  await expect(saved).toContainText("Prescriptions stay in your account until you delete them.");

  // Open the saved prescription even when the scan endpoint is offline
  shareOffline = true;
  await rows.getByRole("button", { name: /1 medicine/ }).click();
  await expect(page.getByRole("heading", { name: "Pantoprazole 40 mg" })).toBeVisible();

  // Return to the list and confirm deletion
  await page.goBack();
  await rows.getByRole("button", { name: /^Delete / }).click();
  expect(serverDeleted).toBe(false);
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(rows).toHaveCount(0);
  await expect(page.getByText("No saved prescriptions yet", { exact: true })).toBeVisible();
  await expect.poll(() => serverDeleted).toBe(true);
});
