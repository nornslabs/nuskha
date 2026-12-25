import { beforeEach, describe, expect, test, vi } from "vitest";
import { POST as askRoute } from "@/app/api/ask/route";
import { DELETE as deleteScanRoute, GET as getScanRoute } from "@/app/api/scan/[id]/route";
import { hashSecret } from "@/lib/access";
import { fakeServices, fakes } from "@/lib/fakes";
import { aMedicine, aPrescription } from "../contract/records";

const SECRET = "patient-device-secret";

function headers(ip = "203.0.113.80") {
  return {
    "x-real-ip": ip,
    "x-prescription-secret": SECRET,
    "content-type": "application/json",
  };
}

async function seedScan() {
  const rx = aPrescription({
    secretHash: hashSecret(SECRET),
    language: "en-IN",
    status: "ready",
    medicines: [{ ...aMedicine("Metformin"), foodTiming: { value: "After food", state: "ok" } }],
  });
  await fakeServices.database.savePrescription(rx);
  await fakeServices.database.createScanWorkflow({
    prescriptionId: rx.id,
    state: {
      firstPageOnly: false,
      gateJobId: null,
      readJobId: null,
      gateRequestKey: "gate-key",
      readRequestKey: "read-key",
      confirmedReadAnyway: false,
      partial: false,
      lastProgressAt: new Date().toISOString(),
    },
  });
  return rx;
}

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("DEMO_MODE", "0");
  fakes.reset();
});

describe("Persisted scan_turns across POST /api/ask, GET /api/scan/:id, and DELETE /api/scan/:id", () => {
  test("new scan starts with empty turns, persists ask turns in order, and cascades on delete", async () => {
    const rx = await seedScan();

    // New scan starts with no turns
    const initialRes = await getScanRoute(
      new Request(`http://localhost/api/scan/${rx.id}`, { headers: headers("203.0.113.81") }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(initialRes.status).toBe(200);
    expect((await initialRes.json()).turns).toEqual([]);

    // Ask first question -> persisted and returns turnId
    fakes.sarvamChatResponse({
      choices: [
        {
          message: {
            content: JSON.stringify({
              action: "answer",
              answer: "Take Metformin after food.",
              medicineIndexes: [0],
            }),
          },
        },
      ],
    });
    const ask1Res = await askRoute(
      new Request("http://localhost/api/ask", {
        method: "POST",
        headers: headers("203.0.113.82"),
        body: JSON.stringify({ id: rx.id, question: "When do I take Metformin?" }),
      }),
    );
    expect(ask1Res.status).toBe(200);
    const ask1 = await ask1Res.json();
    expect(typeof ask1.turnId).toBe("string");

    // Ask second question (ungrounded refusal) -> persisted with grounded=false
    const ask2Res = await askRoute(
      new Request("http://localhost/api/ask", {
        method: "POST",
        headers: headers("203.0.113.83"),
        body: JSON.stringify({ id: rx.id, question: "Can I drink alcohol?" }),
      }),
    );
    expect(ask2Res.status).toBe(200);
    const ask2 = await ask2Res.json();
    expect(typeof ask2.turnId).toBe("string");

    // GET /api/scan/:id returns turns ordered by created_at ascending
    const afterRes = await getScanRoute(
      new Request(`http://localhost/api/scan/${rx.id}`, { headers: headers("203.0.113.84") }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(afterRes.status).toBe(200);
    const after = await afterRes.json();
    expect(after.turns).toHaveLength(2);
    expect(after.turns[0]).toMatchObject({
      id: ask1.turnId,
      scanId: rx.id,
      questionText: "When do I take Metformin?",
      answerText: "Take Metformin after food.",
      grounded: true,
    });
    expect(after.turns[1]).toMatchObject({
      id: ask2.turnId,
      scanId: rx.id,
      questionText: "Can I drink alcohol?",
      grounded: false,
    });

    // DELETE /api/scan/:id removes turns with the scan
    const delRes = await deleteScanRoute(
      new Request(`http://localhost/api/scan/${rx.id}`, { method: "DELETE", headers: headers("203.0.113.85") }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(delRes.status).toBe(200);
    expect(await fakeServices.database.listScanTurns(rx.id)).toEqual([]);
  });
});
