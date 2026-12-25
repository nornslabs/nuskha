import { expect, test } from "@playwright/test";
import { fakeMicrophone } from "./microphone";

// The screens that exist, and what shows that each one opened with its sample data.
const ENTRIES = [
  { entry: "Language", shows: "Which language do you understand best?" },
  { entry: "Home", shows: "Take photo" },
  { entry: "Home: language sheet", shows: "Choose explanation language" },
  { entry: "Reading", shows: "Reading your prescription" },
  { entry: "Check the photo", shows: "Can you read every word?" },
  { entry: "Camera refused", shows: "The camera is off" },
  { entry: "Not a prescription", shows: "This looks like a pharmacy bill" },
  { entry: "Not a prescription: read anyway", shows: "Confirm and read" },
  { entry: "Medicines", shows: "For Mom" },
  { entry: "Medicines: please confirm", shows: "30 days, please confirm" },
  { entry: "Medicines: no boxes", shows: "Only when needed" },
  { entry: "Medicines: none", shows: "No medicines were found." },
  { entry: "Medicines: one", shows: "1 medicine" },
  { entry: "Medicines: 15", shows: "15 medicines" },
  { entry: "Medicines: Hindi", shows: "Metformin 500 mg की एक गोली सुबह और रात को, खाने के बाद, 30 दिन तक लें।" },
  { entry: "Medicines: audio loading", shows: "Loading audio…" },
  { entry: "Medicines: audio failed", shows: "Audio did not load. Try again." },
  { entry: "Medicines: not sure", shows: "We are not fully sure this is a prescription. Please check the result." },
  { entry: "One medicine", shows: "Hear this medicine" },
  { entry: "One medicine: unclear days", shows: "Days unclear, ask" },
  { entry: "One medicine: no boxes", shows: "Hear this medicine" },
  { entry: "Settings", shows: "Speaking speed" },
  { entry: "Privacy and safety", shows: "What happens to your prescription" },
  { entry: "Answers", shows: "Can I take two tablets?" },
  { entry: "Answers: Hindi", shows: "आपके पर्चे में यह जानकारी नहीं है। कृपया अपने फार्मासिस्ट से पूछें।" },
  { entry: "Home: question before a prescription", shows: "Please add your prescription first." },
  { entry: "Answers: S7 refusal (off-paper question)", shows: "Can I take this with alcohol?" },
  { entry: "Ask by voice", shows: "Listening" },
  { entry: "Microphone off", shows: "Your microphone is off" },
  { entry: "Send to family", shows: "Only the audio is sent. Your photo is never sent." },
  { entry: "Saved prescriptions", shows: "Your prescriptions" },
  { entry: "Saved prescriptions: none", shows: "No saved prescriptions yet" },
  { entry: "Saved prescriptions: confirm delete", shows: "Delete this prescription?" },
  { entry: "Offline", shows: "You are offline" },
  { entry: "Install", shows: "Keep Nuskha on your phone" },
  { entry: "Upload failed", shows: "Your photo was not sent" },
  { entry: "Reading took too long", shows: "Reading is taking too long" },
  { entry: "Something went wrong", shows: "Something went wrong" },
];

test("the test menu lists the screens that exist and opens each one, with Back returning", async ({ page }) => {
  await fakeMicrophone(page);
  await page.goto("/app/test");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Test menu");
  await expect(page.getByRole("listitem")).toHaveText(ENTRIES.map(({ entry }) => entry));

  for (const { entry, shows } of ENTRIES) {
    await page.getByRole("button", { name: entry, exact: true }).click();
    await expect(page.getByText(shows, { exact: true }).first()).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Test menu");
  }
});

test("a screen opens from the test menu before any language is chosen", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto("/app/test");
  await page.getByRole("button", { name: "Medicines", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Pantoprazole 40 mg" })).toBeVisible();
  await context.close();
});
