import { expect, test, type Page } from "@playwright/test";
import { explanation } from "./explained";
import { sendPhoto } from "./helpers";

// The server with NUSKHA_AGENT on. Its fake model cannot be scripted from here, so
// what /api/ask sends is stubbed; tests/agent/ covers what it really sends.
test.use({ baseURL: `http://localhost:${Number(process.env.E2E_PORT ?? 3100) + 1}` });

const CONVERSATION = "conversation-for-browser-test";
const OPEN = { id: "open-prescription", secret: "device-secret-for-browser-test", conversationId: CONVERSATION };
const EARLIER = "earlier-prescription";
const CREATED = "2026-12-27T10:00:00.000Z";
const LINE = "Aspirin 75 mg BD x 5 days";
const PAPER = "Aspirin is written 2 times a day for 5 days.";
const CONSULT = "I can't advise on that. Please consult your pharmacist.";
const LABEL = "From your prescription";
const sources = [{ medicine: "Aspirin", originalLine: LINE }];
const parts = [{ source: "prescription", text: PAPER, sources }, { source: null, text: CONSULT, sources: [] }];
const answer = { kind: "consult", text: `${PAPER} ${CONSULT}`, sources, parts, language: "en-IN", audio: Buffer.from("fake-wav").toString("base64") };
const saved = {
  id: "turn-1", scanId: OPEN.id, createdAt: CREATED, questionText: "Can I take two tablets?",
  answerText: answer.text, answerAudioUrl: null, grounded: true, kind: "consult", parts,
};

const turns = (page: Page) => page.getByRole("region", { name: "Prescription questions" });

async function ask(page: Page, question: string) {
  await page.getByRole("textbox", { name: "Ask about your prescription" }).fill(question);
  await page.getByRole("button", { name: "Send", exact: true }).click();
}

type SavedTurn = Partial<typeof saved>;

const entry = (id: string, savedTurns: SavedTurn[]) => ({
  ...explanation, id, createdAt: CREATED, person: null, explanationSummary: explanation.summary, pages: [], turns: savedTurns,
});

/** Opens a prescription, with an earlier one in its chat when that has turns of its own. */
async function openChat(page: Page, savedTurns: SavedTurn[] = [], earlierTurns: SavedTurn[] = []) {
  const scans = [entry(OPEN.id, savedTurns), ...(earlierTurns.length ? [entry(EARLIER, earlierTurns)] : [])];
  await page.route("**/api/scan/*/speech", (route) => route.fulfill({ contentType: "audio/wav", body: "fake-wav" }));
  await page.route("**/api/scan", (route) => route.fulfill({ json: OPEN }));
  await page.route(`**/api/scan/${OPEN.id}`, (route) =>
    route.fulfill({
      json: {
        status: "ready", summary: null, timedOut: false, notSurePrescription: false, partial: false,
        conversationId: CONVERSATION, explanation, pages: [], turns: savedTurns,
      },
    }),
  );
  await page.route(`**/api/conversations/${CONVERSATION}`, (route) =>
    route.fulfill({ json: { id: CONVERSATION, createdAt: CREATED, scans, comparison: null } }),
  );
  // Not a first visit, which asks for a language.
  await page.request.put("/api/prefs", { data: { language: "en-IN" } });
  await page.goto("/app");
  await sendPhoto(page);
  await expect(page.getByRole("heading", { name: "Aspirin 75 mg" })).toHaveCount(scans.length);
}

test("while it waits, the chat says it is checking the prescription", async ({ page }) => {
  await openChat(page);
  let reply = () => {};
  const held = new Promise<void>((resolve) => { reply = resolve; });
  await page.route("**/api/ask", async (route) => {
    await held;
    await route.fulfill({ json: answer });
  });

  await ask(page, saved.questionText);

  await expect(turns(page).getByRole("status")).toHaveText("Checking your prescription…");
  reply();
  await expect(turns(page)).toContainText(CONSULT);
  await expect(turns(page).getByText("Checking your prescription…")).toBeHidden();
});

test.describe("with the agent off", () => {
  test.use({ baseURL: `http://localhost:${Number(process.env.E2E_PORT ?? 3100)}` });

  test("waiting says what it said before, and an answer has no label", async ({ page }) => {
    await openChat(page);
    let reply = () => {};
    const held = new Promise<void>((resolve) => { reply = resolve; });
    await page.route("**/api/ask", async (route) => {
      await held;
      await route.fulfill({ json: { ...answer, kind: "answer", text: PAPER, parts: undefined } });
    });

    await ask(page, "How many days?");

    await expect(turns(page).getByRole("status")).toHaveText("Preparing voice answer…");
    reply();
    await expect(turns(page)).toContainText(PAPER);
    await expect(turns(page)).toContainText(LINE);
    await expect(turns(page).getByText(LABEL)).toHaveCount(0);
  });
});

test("each part has its label in words under it, with its line, and the app's own sentence has none", async ({ page }) => {
  await openChat(page);
  await page.route("**/api/ask", (route) => route.fulfill({ json: answer }));

  await ask(page, saved.questionText);

  await expect(turns(page).getByText(LABEL, { exact: true })).toHaveCount(1);
  await expect(turns(page).getByText(LINE)).toHaveCount(1);
  const [paper, label, consult] = await Promise.all(
    [PAPER, LABEL, CONSULT].map(async (text) => (await turns(page).getByText(text, { exact: true }).boundingBox())!.y),
  );
  expect(paper).toBeLessThan(label);
  expect(label).toBeLessThan(consult);
  // One recording for the whole answer.
  await expect(turns(page).getByRole("button", { name: /^(Play|Stop)$/ })).toHaveCount(1);
  // Consulting is not the same as the paper not saying it.
  await expect(turns(page).getByText("Not on your prescription")).toHaveCount(0);
});

test("the labels are still there when the chat is reopened, and a turn V1 saved still opens", async ({ page }) => {
  // Saved by V1: neither a kind nor parts.
  const v1 = {
    id: "turn-0", scanId: OPEN.id, createdAt: "2026-12-26T10:00:00.000Z", questionText: "How many days?",
    answerText: "Take it for 5 days.", answerAudioUrl: null, grounded: true,
  };
  await openChat(page, [v1, saved], [{ ...saved, id: "turn-2", scanId: EARLIER }]);

  await expect(turns(page)).toContainText("Take it for 5 days.");
  await expect(turns(page)).toContainText(PAPER);
  await expect(turns(page)).toContainText(CONSULT);
  await expect(turns(page).getByText(LABEL, { exact: true })).toHaveCount(1);
  await expect(turns(page).getByText(LINE)).toHaveCount(1);
  // And under the earlier prescription of the same chat.
  await expect(page.getByRole("main").getByText(LABEL, { exact: true })).toHaveCount(2);
});

test("an answer from V1, when the agent has none, is shown as V1's are: with its line and no label", async ({ page }) => {
  await openChat(page);
  await page.route("**/api/ask", (route) => route.fulfill({ json: { ...answer, kind: "answer", text: PAPER, parts: undefined } }));

  await ask(page, "How many days?");

  await expect(turns(page)).toContainText(PAPER);
  await expect(turns(page).getByText(LINE)).toHaveCount(1);
  await expect(turns(page).getByText(LABEL)).toHaveCount(0);
});

test("an off-topic answer is not marked as missing from the prescription, new or reopened", async ({ page }) => {
  const text = "I can only help with your medicines.";
  await openChat(page, [{ ...saved, questionText: "Who won?", answerText: text, kind: "off_topic", grounded: false, parts: [] }]);
  await page.route("**/api/ask", (route) => route.fulfill({ json: { ...answer, kind: "off_topic", text, sources: [], parts: [] } }));

  await ask(page, "What is the weather?");

  await expect(turns(page).getByText(text)).toHaveCount(2);
  await expect(turns(page).getByText("Not on your prescription")).toHaveCount(0);
});
