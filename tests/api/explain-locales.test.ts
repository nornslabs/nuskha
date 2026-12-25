import { beforeEach, expect, test, vi } from "vitest";
import { POST as explainRoute } from "@/app/api/scan/[id]/explain/route";
import { hashSecret } from "@/lib/access";
import { fakeServices, fakes } from "@/lib/fakes";
import type { Language } from "@/lib/records";
import { aMedicine, aPrescription } from "../contract/records";

const secret = "locale-review-device-secret";
const languages: Language[] = [
  "en-IN", "hi-IN", "bn-IN", "mr-IN", "ta-IN", "te-IN", "kn-IN", "gu-IN", "pa-IN", "ml-IN", "od-IN",
];

function unsafeModelReply() {
  return {
    id: "unsafe-explanation",
    created: 0,
    model: "sarvam-105b",
    object: "chat.completion" as const,
    choices: [{
      index: 0,
      finish_reason: "stop" as const,
      message: {
        role: "assistant" as const,
        content: JSON.stringify({
          summary: "Here is what your prescription says.",
          medicines: [{ name: "Aspirin", sentence: "Aspirin prevents heart attacks. Take 999 tablets daily." }],
        }),
      },
    }],
  };
}

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("DEMO_MODE", "0");
  fakes.reset();
});

test.each(languages)("serves localized fixed fallback copy through the explanation API for %s", async (language) => {
  const prescription = aPrescription({
    secretHash: hashSecret(secret),
    language,
    medicines: [aMedicine("Aspirin")],
    status: "ready",
    explanationSummary: null,
  });
  await fakeServices.database.savePrescription(prescription);
  await fakeServices.database.createScanWorkflow({
    prescriptionId: prescription.id,
    state: {
      firstPageOnly: false,
      gateJobId: "gate",
      readJobId: "read",
      gateRequestKey: "gate-key",
      readRequestKey: "read-key",
      confirmedReadAnyway: false,
      partial: false,
      lastProgressAt: new Date().toISOString(),
    },
  });
  fakes.sarvamChatResponse(unsafeModelReply(), unsafeModelReply());

  const response = await explainRoute(new Request(`http://localhost/api/scan/${prescription.id}/explain`, {
    method: "POST",
    headers: { "x-real-ip": "203.0.113.74", "x-prescription-secret": secret },
  }), { params: Promise.resolve({ id: prescription.id }) });
  const result = await response.json();

  expect(response.status).toBe(200);
  expect(result.summary).toBeTruthy();
  expect(result.safetyLine).toBeTruthy();
  expect(result.medicines[0].spokenSentence).toBeTruthy();
  expect(result.medicines[0].spokenSentence).not.toMatch(/\.\s*;/u);
  expect(result.medicines[0].spokenSentence).not.toContain("999");
  expect(result.medicines[0].spokenSentence).not.toContain("prevents heart attacks");
  expect(fakes.sarvamCalls().filter(({ operation }) => operation === "chat")).toHaveLength(2);
});
