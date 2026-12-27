import { expect, type Page } from "@playwright/test";
import type { ScanTurnRecord } from "@/lib/services/types";
import { explanation } from "./explained";
import { sendPhoto } from "./helpers";

// A real prescription opened in the chat, with its API stubbed.
const CONVERSATION = "conversation-for-browser-test";
export const OPEN = { id: "open-prescription", secret: "device-secret-for-browser-test", conversationId: CONVERSATION };
export const EARLIER = "earlier-prescription";
export const CREATED = "2026-12-27T10:00:00.000Z";

export const turns = (page: Page) => page.getByRole("region", { name: "Prescription questions" });

export async function ask(page: Page, question: string) {
  await page.getByRole("textbox", { name: "Ask about your prescription" }).fill(question);
  await page.getByRole("button", { name: "Send", exact: true }).click();
}

type SavedTurn = Partial<Record<keyof ScanTurnRecord, unknown>>;

const entry = (id: string, savedTurns: SavedTurn[]) => ({
  ...explanation, id, createdAt: CREATED, person: null, explanationSummary: explanation.summary, pages: [], turns: savedTurns,
});

/** Opens a prescription, with an earlier one in its chat when that has turns of its own. */
export async function openChat(page: Page, savedTurns: SavedTurn[] = [], earlierTurns: SavedTurn[] = []) {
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
