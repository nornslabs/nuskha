import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test, type Page } from "@playwright/test";
import { ask, openChat, turns } from "./agent-chat";
import { fakeMicrophone } from "./microphone";

// The server with NUSKHA_AGENT on. A stub cannot answer bit by bit, so /api/ask is
// sent on to a small server that can; tests/agent/progress.test.ts covers the real one.
test.use({ baseURL: `http://localhost:${Number(process.env.E2E_PORT ?? 3100) + 1}` });

const DISCLAIMER =
  "General information from US medicine labels. It may differ from your medicine. Ask your doctor or pharmacist before making any change.";
const LABEL = "General information";
const CREDIT = "Data provided by the U.S. Food and Drug Administration (open.fda.gov)";

const ASKED = {
  "en-IN": { question: "What does Aspirin do?", text: "Aspirin is commonly used for headache." },
  "hi-IN": { question: "Aspirin किस लिए है?", text: "Aspirin का इस्तेमाल आम तौर पर इनके लिए होता है: सिरदर्द।" },
  "ta-IN": { question: "Aspirin எதற்காக?", text: "Aspirin பொதுவாக இவற்றுக்குப் பயன்படுத்தப்படுகிறது: தலைவலி." },
} as const;
type Asked = keyof typeof ASKED;

const answerIn = (language: Asked) => {
  const parts = [{ source: "general", text: ASKED[language].text, sources: [] }, { source: null, text: DISCLAIMER, sources: [] }];
  return {
    kind: "answer", text: parts.map(({ text }) => text).join(" "), sources: [], parts, language,
    audio: Buffer.from("fake-wav").toString("base64"),
  };
};

let server: Server;
let reply: ServerResponse | null;
test.beforeEach(async () => {
  reply = null;
  server = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "application/x-ndjson" });
    response.flushHeaders();
    reply = response;
  });
  await new Promise<void>((resolve) => { server.listen(0, "127.0.0.1", resolve); });
});
test.afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => { server.close(resolve); });
});

const tell = (event: object) => reply!.write(`${JSON.stringify(event)}\n`);
const status = (page: Page) => turns(page).getByRole("status");

async function open(page: Page, heard?: Asked) {
  await page.route("**/api/ask", (route) => {
    const isRecording = route.request().headers()["content-type"].startsWith("multipart/form-data");
    if (isRecording) return route.fulfill({ json: { transcript: ASKED[heard!].question, detectedLanguage: heard } });
    return route.continue({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/` });
  });
  await openChat(page);
}

/** The words shown while it waits follow what the server says, and then the answer is there. */
async function followsTheLookup(page: Page, language: Asked) {
  await expect.poll(() => reply !== null).toBe(true);
  await expect(status(page)).toHaveText("Checking your prescription…");
  tell({ progress: "looking_up" });
  await expect(status(page)).toHaveText("Looking it up…");
  tell({ progress: "checking" });
  await expect(status(page)).toHaveText("Checking your prescription…");
  tell({ status: 200, body: answerIn(language) });
  reply!.end();

  await expect(turns(page)).toContainText(ASKED[language].question);
  await expect(turns(page).getByText(ASKED[language].text, { exact: true })).toBeVisible();
  await expect(turns(page).getByText(LABEL, { exact: true })).toHaveCount(1);
  await expect(turns(page).getByText(CREDIT)).toHaveCount(1);
  await expect(turns(page).getByText(DISCLAIMER)).toBeVisible();
  await expect(turns(page).getByText("Looking it up…")).toHaveCount(0);
  // It is not from the paper, and nothing was refused.
  await expect(turns(page).getByText("From your prescription")).toHaveCount(0);
  await expect(turns(page).getByText("Not on your prescription")).toHaveCount(0);
}

for (const language of Object.keys(ASKED) as Asked[]) {
  test(`typed in ${language}: it is looked up, and the answer is labelled and credited`, async ({ page }) => {
    await open(page);
    await ask(page, ASKED[language].question);
    await followsTheLookup(page, language);
  });

  test(`spoken in ${language}: it is looked up, and the answer can be heard`, async ({ page }) => {
    await fakeMicrophone(page);
    await open(page, language);

    await page.getByRole("button", { name: "Speak" }).click();
    await page.getByRole("button", { name: "Send", exact: true }).click();

    await followsTheLookup(page, language);
    await expect(turns(page).getByRole("button", { name: /^(Play|Stop)$/ })).toHaveCount(1);
  });
}

test("a connection that ends while it is looking says that it could not answer", async ({ page }) => {
  await open(page);
  await ask(page, ASKED["en-IN"].question);
  await expect.poll(() => reply !== null).toBe(true);
  tell({ progress: "looking_up" });
  await expect(status(page)).toHaveText("Looking it up…");
  reply!.end();

  await expect(page.getByText("I could not answer just now. Please try again.")).toBeVisible();
  await expect(turns(page).getByText("Looking it up…")).toHaveCount(0);
});
