import { beforeEach, describe, expect, test, vi } from "vitest";
import { askCopy } from "@/lib/answer/copy";
import { fakeServices, fakes } from "@/lib/fakes";
import type { Language } from "@/lib/records";
import { ask, seed, USER } from "./asking";
import { calling, fromPaper, replying, watchLogs } from "./scripted";

const spoken = () =>
  fakes.sarvamCalls().filter(({ operation }) => operation === "speak").map(({ request }) => request.text);

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("NUSKHA_AGENT", "1");
  fakes.reset();
  fakes.setUser({ id: USER });
  watchLogs();
});

describe("offer_action (#196)", () => {
  test.each<[Language, string]>([
    ["en-IN", "Send this to my son"],
    ["hi-IN", "इसे मेरे बेटे को भेज दो"],
    ["ta-IN", "இதை என் மகனுக்கு அனுப்புங்கள்"],
  ])("offers send_to_family button in %s without sending or calling anything", async (language, question) => {
    const id = await seed({ language });
    fakes.sarvamChatResponse(
      calling(["offer_action", { action: "send_to_family" }]),
      replying("answer", [fromPaper("")]),
    );

    const body = await ask(id, question, { answerLanguage: language });

    expect(body).toMatchObject({
      kind: "answer",
      text: askCopy(language).offerSend,
      offeredAction: "send_to_family",
      language,
    });
    expect(spoken()).toEqual([askCopy(language).offerSend]);
    expect(await fakeServices.database.findCallConsent(id)).toBeNull();
    expect(await fakeServices.database.getRemindersForScan(id, USER)).toEqual([]);
  });

  test.each<[Language, string]>([
    ["en-IN", "Remind me to take it"],
    ["hi-IN", "मुझे दवा लेने की याद दिलाना"],
    ["ta-IN", "மருந்து எடுக்க நினைவூட்டுங்கள்"],
  ])("offers set_reminder button in %s without scheduling anything", async (language, question) => {
    const id = await seed({ language });
    fakes.sarvamChatResponse(
      calling(["offer_action", { action: "set_reminder" }]),
      replying("answer", [fromPaper("")]),
    );

    const body = await ask(id, question, { answerLanguage: language });

    expect(body).toMatchObject({
      kind: "answer",
      text: askCopy(language).offerReminder,
      offeredAction: "set_reminder",
      language,
    });
    expect(spoken()).toEqual([askCopy(language).offerReminder]);
    expect(await fakeServices.database.getRemindersForScan(id, USER)).toEqual([]);
  });
});
