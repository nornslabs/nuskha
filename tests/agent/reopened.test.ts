import { beforeEach, expect, test, vi } from "vitest";
import { POST as askRoute } from "@/app/api/ask/route";
import { answerFor } from "@/app/app/_components/medicines/reply";
import type { Shown } from "@/app/app/_components/medicines/shown";
import { turnsFromRecords } from "@/app/app/_store/conversation";
import { fakeServices, fakes } from "@/lib/fakes";
import { METFORMIN, seed, SECRET, USER } from "./asking";
import { fromPaper, general, replying, watchLogs } from "./scripted";

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("NUSKHA_AGENT", "1");
  fakes.reset();
  fakes.setUser({ id: USER });
  watchLogs();
  // The phone's own request, taken by the real route.
  vi.stubGlobal("fetch", (path: string, init: RequestInit) => askRoute(new Request(new URL(path, "http://localhost"), init)));
});

test.each([
  ["off_topic", false, replying("off_topic")],
  ["consult", false, replying("consult")],
  ["consult", true, replying("consult", [fromPaper("As written.", 0)])],
  ["no_info", false, replying("answer", [general()])],
  ["refusal", false, replying("answer", [fromPaper("Take 9.", 0)])],
  ["answer", true, replying("answer", [fromPaper("As written.", 0)])],
  ["clarify", true, replying("clarify")],
])("%s rests on the paper (%s) alike when it arrives and when the chat is reopened", async (kind, grounded, reply) => {
  const id = await seed({ medicines: [METFORMIN] });
  fakes.sarvamChatResponse(reply);

  const live = await answerFor(
    { scan: { id, secret: SECRET }, language: "en-IN", medicines: [METFORMIN] } as unknown as Shown, "Tell me about it",
  );
  const [, reopened] = turnsFromRecords(await fakeServices.database.listScanTurns(id), "en-IN");

  expect(live).toMatchObject({ kind, grounded });
  expect(reopened).toMatchObject({ kind, grounded });
});
