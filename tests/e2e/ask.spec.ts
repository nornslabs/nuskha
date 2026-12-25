import { expect, test } from "@playwright/test";

const SCAN = { id: "ask-browser-test", secret: "device-secret-ask-test" };
const PICTURE = { name: "rx.jpg", mimeType: "image/jpeg", buffer: Buffer.from("fake-jpeg") };

test("a refused microphone opens Microphone is off and never blocks typing a question", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: () => Promise.reject(new DOMException("Permission denied", "NotAllowedError")),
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
  await page.route("**/api/ask", (route) =>
    route.fulfill({
      json: {
        kind: "answer",
        text: "Yes, Pantoprazole is taken before food.",
        sources: [{ medicine: "Pantoprazole", originalLine: "Tab. Pantoprazole 40 mg 1-0-0 BF x 15 days" }],
        language: "en-IN",
        audio: null,
      },
    }),
  );

  await page.goto("/app");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload" }).click();
  await (await chooser).setFiles(PICTURE);

  await expect(page.getByRole("heading", { name: "Ask about this prescription" })).toBeVisible();

  await page.getByRole("button", { name: "Speak" }).click();
  const micDialog = page.getByRole("alertdialog", { name: "Microphone is off" });
  await expect(micDialog).toBeVisible();
  await micDialog.getByRole("button", { name: "Close" }).click();

  await page.getByPlaceholder("Ask about your prescription").fill("Is Pantoprazole before food?");
  await page.getByRole("button", { name: "Send", exact: true }).click();

  await expect(page.getByText("Yes, Pantoprazole is taken before food.")).toBeVisible();
  await expect(page.getByText("Tab. Pantoprazole 40 mg 1-0-0 BF x 15 days")).toBeVisible();
});
