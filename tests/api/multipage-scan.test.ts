import sharp from "sharp";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET as getPageImage } from "@/app/api/scan/[id]/pages/[index]/image/route";
import { GET as getScan } from "@/app/api/scan/[id]/route";
import { POST as createScan } from "@/app/api/scan/route";
import { fixedExplanation } from "@/lib/explain/fallback";
import { fakes } from "@/lib/fakes";
import { state } from "@/lib/fakes/state";
import { TEXT } from "@/lib/text";

const url = "http://localhost/api/scan";

async function makeJpeg(width: number, height: number, name = "page.jpg"): Promise<File> {
  const bytes = await sharp({
    create: { width, height, channels: 3, background: { r: 240, g: 242, b: 245 } },
  })
    .jpeg()
    .toBuffer();
  const arr = new Uint8Array(bytes.byteLength);
  arr.set(bytes);
  return new File([arr], name, { type: "image/jpeg" });
}

function uploadMulti(files: File[], userId?: string) {
  const form = new FormData();
  for (const file of files) form.append("images[]", file);
  const headers: Record<string, string> = { "x-real-ip": "203.0.113.88" };
  if (userId) headers["x-test-user-id"] = userId;
  return createScan(new Request(url, { method: "POST", body: form, headers }));
}

function poll(id: string, secret: string, userId?: string) {
  const headers: Record<string, string> = {
    "x-real-ip": "203.0.113.88",
    "x-prescription-secret": secret,
  };
  if (userId) headers["x-test-user-id"] = userId;
  return getScan(new Request(`${url}/${id}`, { headers }), { params: Promise.resolve({ id }) });
}

async function runUntilTerminal(id: string, secret: string, maxPolls = 12) {
  for (let i = 0; i < maxPolls; i += 1) {
    const res = await poll(id, secret);
    const body = await res.json();
    if (res.status === 200) return { res, body };
  }
  throw new Error("scan did not reach terminal state");
}

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("DEMO_MODE", "0");
  fakes.reset();
});

afterEach(() => {
  vi.useRealTimers();
});

test("6.13: refuses a 6th page with 400 and a clear message", async () => {
  const files = await Promise.all([
    makeJpeg(100, 100, "p1.jpg"),
    makeJpeg(101, 100, "p2.jpg"),
    makeJpeg(102, 100, "p3.jpg"),
    makeJpeg(103, 100, "p4.jpg"),
    makeJpeg(104, 100, "p5.jpg"),
    makeJpeg(105, 100, "p6.jpg"),
  ]);
  const res = await uploadMulti(files);
  expect(res.status).toBe(400);
  const body = await res.json();
  expect(body.error).toBe("too_many_pages");
  expect(body.message).toBe(TEXT.scan.tooManyPages);
});

test("6.13: two-page prescription merges medicines in order, deduplicates, and serves page images to owner only", async () => {
  const p1 = await makeJpeg(110, 100, "p1.jpg");
  const p2 = await makeJpeg(112, 100, "p2.jpg");

  fakes.sarvamJobResult("fake-gate-job#1", {
    result: { type: "prescription", classification_status: "matched", confidence: 0.92 },
  });
  fakes.sarvamJobResult("fake-gate-job#2", {
    result: { type: "prescription", classification_status: "matched", confidence: 0.9 },
  });
  fakes.sarvamJobResult("fake-read-job#1", {
    result: {
      medicines: [
        { name: "Dolo", strength: "650 mg", frequency: "1-0-1", original_line: "Tab Dolo 650 mg 1-0-1" },
        { name: "Pan", strength: "40 mg", frequency: "1-0-0", original_line: "Tab Pan 40 mg 1-0-0" },
      ],
    },
    annotations: {
      medicines: [
        { name: { confidence: 0.9 }, strength: { confidence: 0.9 }, original_line: { confidence: 0.9 } },
        { name: { confidence: 0.9 }, strength: { confidence: 0.9 }, original_line: { confidence: 0.9 } },
      ],
    },
  });
  fakes.sarvamJobResult("fake-read-job#2", {
    result: {
      medicines: [
        // Same medicine as page 1, now with days filled in
        { name: "Dolo", strength: "650 mg", days: "5 days", original_line: "Dolo 650 mg x 5 days" },
        { name: "Azithral", strength: "500 mg", frequency: "OD", days: "3 days", original_line: "Tab Azithral 500 mg OD x 3 days" },
      ],
    },
    annotations: {
      medicines: [
        { name: { confidence: 0.9 }, strength: { confidence: 0.9 }, days: { confidence: 0.85 }, original_line: { confidence: 0.9 } },
        { name: { confidence: 0.9 }, strength: { confidence: 0.9 }, days: { confidence: 0.9 }, original_line: { confidence: 0.9 } },
      ],
    },
  });

  const uploadRes = await uploadMulti([p1, p2]);
  expect(uploadRes.status).toBe(201);
  const created = await uploadRes.json();
  expect(created.duplicate).toBe(false);
  expect(created.pages).toHaveLength(2);

  const { body: final } = await runUntilTerminal(created.id, created.secret);
  expect(final.status).toBe("ready");
  expect(final.medicines).toHaveLength(3);
  expect(final.medicines[0].name.value).toBe("Dolo");
  expect(final.medicines[0].days.value).toBe(5);
  expect(final.medicines[1].name.value).toBe("Pan");
  expect(final.medicines[2].name.value).toBe("Azithral");
  expect(final.pages).toEqual([
    { page_index: 0, status: "extracted", doc_type: "Prescription", error: null },
    { page_index: 1, status: "extracted", doc_type: "Prescription", error: null },
  ]);

  // Owner can fetch page image without secret header (cookie/session auth)
  const imgRes = await getPageImage(
    new Request(`${url}/${created.id}/pages/1/image`),
    { params: Promise.resolve({ id: created.id, index: "1" }) },
  );
  expect(imgRes.status).toBe(200);
  expect(imgRes.headers.get("content-type")).toBe("image/jpeg");

  // Another user gets 404
  const otherUserRes = await getPageImage(
    new Request(`${url}/${created.id}/pages/1/image`, {
      headers: { "x-test-user-id": "00000000-0000-4000-8000-000000000099" },
    }),
    { params: Promise.resolve({ id: created.id, index: "1" }) },
  );
  expect(otherUserRes.status).toBe(404);
});

test("6.13: conflicting strengths across pages keep both entries with conflict: true and pharmacist note", async () => {
  const p1 = await makeJpeg(120, 100, "p1.jpg");
  const p2 = await makeJpeg(122, 100, "p2.jpg");

  fakes.sarvamJobResult("fake-gate-job#1", {
    result: { type: "prescription", classification_status: "matched", confidence: 0.9 },
  });
  fakes.sarvamJobResult("fake-gate-job#2", {
    result: { type: "prescription", classification_status: "matched", confidence: 0.9 },
  });
  fakes.sarvamJobResult("fake-read-job#1", {
    result: { medicines: [{ name: "Telma", strength: "20 mg", frequency: "OD", original_line: "Telma 20 mg OD" }] },
    annotations: { medicines: [{ name: { confidence: 0.9 }, strength: { confidence: 0.9 }, original_line: { confidence: 0.9 } }] },
  });
  fakes.sarvamJobResult("fake-read-job#2", {
    result: { medicines: [{ name: "Telma", strength: "40 mg", frequency: "OD", original_line: "Telma 40 mg OD" }] },
    annotations: { medicines: [{ name: { confidence: 0.9 }, strength: { confidence: 0.9 }, original_line: { confidence: 0.9 } }] },
  });

  const created = await (await uploadMulti([p1, p2])).json();
  const { body: final } = await runUntilTerminal(created.id, created.secret);
  expect(final.status).toBe("ready");
  expect(final.medicines).toHaveLength(2);
  expect(final.medicines[0].conflict).toBe(true);
  expect(final.medicines[1].conflict).toBe(true);

  const explanation = fixedExplanation(final.medicines, "en-IN");
  expect(explanation.medicines[0].sentence).toContain(TEXT.scan.conflictNote);
  expect(explanation.medicines[1].sentence).toContain(TEXT.scan.conflictNote);
});

test("6.14: mixed scan skips bill/mixed pages with zero extract calls on skipped pages", async () => {
  const p1 = await makeJpeg(130, 100, "rx.jpg");
  const p2 = await makeJpeg(132, 100, "bill.jpg");
  const p3 = await makeJpeg(134, 100, "mixed.jpg");

  fakes.sarvamJobResult("fake-gate-job#1", {
    result: { type: "prescription", classification_status: "matched", confidence: 0.92 },
  });
  fakes.sarvamJobResult("fake-gate-job#2", {
    result: { type: "pharmacy_bill", classification_status: "matched", confidence: 0.95 },
  });
  fakes.sarvamJobResult("fake-gate-job#3", {
    result: { type: null, classification_status: "mixed", confidence: null },
  });
  fakes.sarvamJobResult("fake-read-job#1", {
    result: { medicines: [{ name: "Metformin", strength: "500 mg", frequency: "BD", original_line: "Metformin 500 mg BD" }] },
    annotations: { medicines: [{ name: { confidence: 0.9 }, strength: { confidence: 0.9 }, original_line: { confidence: 0.9 } }] },
  });

  const created = await (await uploadMulti([p1, p2, p3])).json();
  const { body: final } = await runUntilTerminal(created.id, created.secret);

  expect(final.status).toBe("ready");
  expect(final.medicines).toHaveLength(1);
  expect(final.medicines[0].name.value).toBe("Metformin");
  expect(final.pages).toEqual([
    { page_index: 0, status: "extracted", doc_type: "Prescription", error: null },
    {
      page_index: 1,
      status: "skipped",
      doc_type: "a pharmacy bill",
      error: TEXT.scan.pageSkipped(2, "a pharmacy bill"),
    },
    {
      page_index: 2,
      status: "skipped",
      doc_type: "Mixed",
      error: TEXT.scan.pageMixedSkipped,
    },
  ]);
  // Cost guard: only 1 extract call (for page 0), never for skipped pages 1 & 2
  expect(fakes.sarvamCalls().filter((c) => c.operation === "extract")).toHaveLength(1);
});

test("6.14: zero prescription pages rejects the scan with zero extract calls", async () => {
  const p1 = await makeJpeg(140, 100, "bill.jpg");
  fakes.sarvamJobResult("fake-gate-job#1", {
    result: { type: "pharmacy_bill", classification_status: "matched", confidence: 0.96 },
  });

  const created = await (await uploadMulti([p1])).json();
  const { body: final } = await runUntilTerminal(created.id, created.secret);

  expect(final.status).toBe("rejected");
  expect(final.summary).toContain("pharmacy bill");
  expect(fakes.sarvamCalls().filter((c) => c.operation === "extract")).toHaveLength(0);
});

test("6.15: intra-upload deduplication, per-user duplicate guard, and retry after failure", async () => {
  const p1 = await makeJpeg(150, 100, "same.jpg");
  const p1Copy = await makeJpeg(150, 100, "same-copy.jpg");

  // 1. Intra-upload duplicate inside images[]
  const firstRes = await uploadMulti([p1, p1Copy]);
  expect(firstRes.status).toBe(201);
  const first = await firstRes.json();
  expect(first.duplicate).toBe(false);
  expect(first.duplicates_removed).toBe(1);
  expect(first.pages).toHaveLength(1);

  // 2. Re-upload while processing -> 200 duplicate: true, status: processing
  const dupWhileProcessing = await uploadMulti([p1]);
  expect(dupWhileProcessing.status).toBe(200);
  const dupBody1 = await dupWhileProcessing.json();
  expect(dupBody1.duplicate).toBe(true);
  expect(dupBody1.scan_id).toBe(first.id);
  expect(dupBody1.status).toBe("processing");
  expect(fakes.sarvamCalls()).toHaveLength(0);

  // Complete the first scan
  fakes.sarvamJobResult("fake-gate-job#1", {
    result: { type: "prescription", classification_status: "matched", confidence: 0.9 },
  });
  fakes.sarvamJobResult("fake-read-job#1", {
    result: { medicines: [{ name: "Crocin", strength: "500 mg", original_line: "Crocin 500 mg" }] },
    annotations: { medicines: [{ name: { confidence: 0.9 }, original_line: { confidence: 0.9 } }] },
  });
  await runUntilTerminal(first.id, first.secret);

  // 3. Re-upload while ready -> 200 duplicate: true, status: ready, conversation_id
  const dupWhileReady = await uploadMulti([p1]);
  expect(dupWhileReady.status).toBe(200);
  const dupBody2 = await dupWhileReady.json();
  expect(dupBody2.duplicate).toBe(true);
  expect(dupBody2.status).toBe("ready");
  expect(dupBody2.conversation_id).toBe(first.conversation_id);

  // 4. Different user uploading the same image -> separate scan (201, duplicate: false)
  const otherUserRes = await uploadMulti([p1], "00000000-0000-4000-8000-000000000077");
  expect(otherUserRes.status).toBe(201);
  const otherBody = await otherUserRes.json();
  expect(otherBody.duplicate).toBe(false);
  expect(otherBody.id).not.toBe(first.id);

  // 5. Failed scan can be re-uploaded with the same photo
  const rx = state.prescriptions.get(first.id)!;
  state.prescriptions.set(first.id, { ...rx, status: "failed" });
  const retryRes = await uploadMulti([p1]);
  expect(retryRes.status).toBe(201);
  const retryBody = await retryRes.json();
  expect(retryBody.duplicate).toBe(false);
  expect(retryBody.id).not.toBe(first.id);
});

test("6.14: two prescriptions and a lab report merge both prescriptions and skip lab report", async () => {
  const rx1 = await makeJpeg(160, 100, "rx1.jpg");
  const lab = await makeJpeg(161, 100, "lab.jpg");
  const rx2 = await makeJpeg(162, 100, "rx2.jpg");

  fakes.sarvamJobResult("fake-gate-job#1", {
    result: { type: "prescription", classification_status: "matched", confidence: 0.91 },
  });
  fakes.sarvamJobResult("fake-gate-job#2", {
    result: { type: "lab_report", classification_status: "matched", confidence: 0.94 },
  });
  fakes.sarvamJobResult("fake-gate-job#3", {
    result: { type: "prescription", classification_status: "matched", confidence: 0.89 },
  });
  fakes.sarvamJobResult("fake-read-job#1", {
    result: { medicines: [{ name: "Atorva", strength: "10 mg", original_line: "Atorva 10 mg HS" }] },
    annotations: { medicines: [{ name: { confidence: 0.9 }, strength: { confidence: 0.9 }, original_line: { confidence: 0.9 } }] },
  });
  fakes.sarvamJobResult("fake-read-job#2", {
    result: { medicines: [{ name: "Ecosprin", strength: "75 mg", original_line: "Ecosprin 75 mg OD" }] },
    annotations: { medicines: [{ name: { confidence: 0.9 }, strength: { confidence: 0.9 }, original_line: { confidence: 0.9 } }] },
  });

  const created = await (await uploadMulti([rx1, lab, rx2])).json();
  const { body: final } = await runUntilTerminal(created.id, created.secret);

  expect(final.status).toBe("ready");
  expect(final.medicines.map((m: { name: { value: string } }) => m.name.value)).toEqual(["Atorva", "Ecosprin"]);
  expect(final.pages).toEqual([
    { page_index: 0, status: "extracted", doc_type: "Prescription", error: null },
    {
      page_index: 1,
      status: "skipped",
      doc_type: "a lab report",
      error: TEXT.scan.pageSkipped(2, "a lab report"),
    },
    { page_index: 2, status: "extracted", doc_type: "Prescription", error: null },
  ]);
  expect(fakes.sarvamCalls().filter((c) => c.operation === "extract")).toHaveLength(2);
});

test("6.15: concurrent two-tab upload of the same photo creates one scan and returns duplicate: true for the second", async () => {
  const p1 = await makeJpeg(170, 100, "tab1.jpg");
  const p2 = await makeJpeg(170, 100, "tab2.jpg");

  const [r1, r2] = await Promise.all([uploadMulti([p1]), uploadMulti([p2])]);
  const statuses = [r1.status, r2.status].sort();
  expect(statuses).toEqual([200, 201]);

  const [b1, b2] = await Promise.all([r1.json(), r2.json()]);
  const dup = b1.duplicate ? b1 : b2;
  const orig = b1.duplicate ? b2 : b1;
  expect(orig.duplicate).toBe(false);
  expect(dup.duplicate).toBe(true);
  expect(dup.scan_id).toBe(orig.id);
});
