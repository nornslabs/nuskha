import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET as getScan, POST as confirmScan } from "@/app/api/scan/[id]/route";
import { GET as getFile } from "@/app/api/scan/[id]/files/[name]/route";
import { POST as createScan } from "@/app/api/scan/route";
import { fakes } from "@/lib/fakes";
import { state } from "@/lib/fakes/state";
import { runRetentionCleanup } from "@/lib/retention/workflow";
import { TEXT } from "@/lib/text";

const url = "http://localhost/api/scan";

function uploadRequest(file: File, fields: Record<string, string> = {}) {
  const form = new FormData();
  form.set("file", file);
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return new Request(url, { method: "POST", body: form, headers: { "x-real-ip": "203.0.113.71" } });
}

async function upload(file: File, fields: Record<string, string> = {}) {
  const response = await createScan(uploadRequest(file, fields));
  return { response, body: await response.json() };
}

function poll(id: string, secret: string) {
  return getScan(new Request(`${url}/${id}`, {
    headers: { "x-real-ip": "203.0.113.71", "x-prescription-secret": secret },
  }), { params: Promise.resolve({ id }) });
}

function fileRequest(id: string, secret: string, name: string) {
  return getFile(new Request(`${url}/${id}/files/${name}`, {
    headers: { "x-real-ip": "203.0.113.71", "x-prescription-secret": secret },
  }), { params: Promise.resolve({ id, name }) });
}

async function jpeg(width = 120, height = 80, orientation?: number): Promise<File> {
  let image = sharp({
    create: { width, height, channels: 3, background: { r: 245, g: 245, b: 245 } },
  });
  if (orientation) image = image.withMetadata({ orientation });
  const bytes = await image.jpeg().toBuffer();
  const fileBytes = new Uint8Array(bytes.byteLength);
  fileBytes.set(bytes);
  return new File([fileBytes], "patient-prescription.jpg", { type: "image/jpeg" });
}

async function pdf(pageCount = 2): Promise<File> {
  const document = await PDFDocument.create();
  for (let i = 0; i < pageCount; i += 1) document.addPage([595, 842]);
  document.setTitle("private title to strip");
  const bytes = await document.save();
  const fileBytes = new Uint8Array(bytes.byteLength);
  fileBytes.set(bytes);
  return new File([fileBytes], "private-name.pdf", { type: "application/pdf" });
}

async function uploadedScan(width = 120, height = 80) {
  const { response, body } = await upload(await jpeg(width, height));
  expect(response.status).toBe(201);
  return body as { id: string; secret: string; status: string };
}

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("DEMO_MODE", "0");
  fakes.reset();
});

afterEach(() => {
  vi.useRealTimers();
});

test("rejects unsupported and oversized uploads before any service job", async () => {
  const unsupported = new File(["not a document"], "wrong.txt", { type: "text/plain" });
  const unsupportedResponse = await createScan(uploadRequest(unsupported));
  expect(unsupportedResponse.status).toBe(400);
  expect(await unsupportedResponse.json()).toEqual({ error: "unsupported_file" });

  const tooLarge = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "large.jpg", { type: "image/jpeg" });
  const tooLargeResponse = await createScan(uploadRequest(tooLarge));
  expect(tooLargeResponse.status).toBe(413);
  expect(await tooLargeResponse.json()).toEqual({ error: "file_too_large" });
  expect(fakes.sarvamCalls()).toEqual([]);
});

test("resizes and auto-orients photos, stripping image metadata", async () => {
  const { body } = await upload(await jpeg(2100, 900, 6));
  const response = await fileRequest(body.id, body.secret, "photo.jpg");
  expect(response.status).toBe(200);

  const bytes = Buffer.from(await response.arrayBuffer());
  const metadata = await sharp(bytes).metadata();
  expect(Math.max(metadata.width ?? 0, metadata.height ?? 0)).toBeLessThanOrEqual(1600);
  expect(metadata.exif).toBeUndefined();
  expect(metadata.orientation).toBeUndefined();
});

test("stores only the first PDF page and reports that fact", async () => {
  const { response, body } = await upload(await pdf());
  expect(response.status).toBe(201);
  expect(body.firstPageOnly).toBe(true);
  const stored = await fileRequest(body.id, body.secret, "source.pdf");
  expect(stored.status).toBe(200);
  const copy = await PDFDocument.load(await stored.arrayBuffer());
  expect(copy.getPageCount()).toBe(1);
  expect(copy.getTitle()).not.toBe("private title to strip");
});

test("advances one scan step per poll and completes the gated read", async () => {
  const { id, secret } = await uploadedScan();

  let response = await poll(id, secret);
  expect(response.status).toBe(202);
  expect((await response.json()).status).toBe("checking");
  expect(fakes.sarvamCalls().map(({ operation }) => operation)).toEqual(["classify"]);

  response = await poll(id, secret);
  expect((await response.json()).status).toBe("reading");
  expect(fakes.sarvamCalls().map(({ operation }) => operation)).toEqual(["classify", "jobStatus", "jobResults"]);

  response = await poll(id, secret);
  expect((await response.json()).status).toBe("reading");
  expect(fakes.sarvamCalls().map(({ operation }) => operation)).toContain("extract");

  response = await poll(id, secret);
  const result = await response.json();
  expect(response.status).toBe(200);
  expect(result).toMatchObject({ status: "ready", medicines: [], summary: TEXT.scan.noMedicines });
  expect(fakes.sarvamCalls().filter(({ operation }) => operation === "classify")).toHaveLength(1);
});

test("does not start a second gate when polls arrive at the same time", async () => {
  const { id, secret } = await uploadedScan();
  const responses = await Promise.all([poll(id, secret), poll(id, secret)]);
  expect(responses.every((response) => response.status === 202)).toBe(true);
  expect(fakes.sarvamCalls().filter(({ operation }) => operation === "classify")).toHaveLength(1);
});

test.each([
  ["pharmacy_bill", "matched", 0.99, TEXT.scan.wrongDocument("a pharmacy bill")],
  ["lab_report", "matched", 0.9, TEXT.scan.wrongDocument("a lab report")],
  ["discharge_summary", "matched", 0.9, TEXT.scan.wrongDocument("a discharge summary")],
  ["other", "matched", 0.9, TEXT.scan.wrongDocument("another kind of document")],
  [null, "unknown", null, TEXT.scan.notPrescription],
  [null, "mixed", null, TEXT.scan.mixedDocument],
  ["prescription", "matched", 0.49, TEXT.scan.notSureEnough],
] as const)("stops a %s gate result before extraction", async (category, classification, confidence, expected) => {
  const { id, secret } = await uploadedScan();
  await poll(id, secret);
  fakes.sarvamJobResult("fake-gate-job", {
    job_id: "fake-gate-job",
    result: { type: category, classification_status: classification, confidence },
  });
  const response = await poll(id, secret);
  const result = await response.json();

  expect(result).toMatchObject({ status: "rejected", summary: expected });
  expect(fakes.sarvamCalls().some(({ operation }) => operation === "extract")).toBe(false);
  expect((await fileRequest(id, secret, "photo.jpg")).status).toBe(200);
});

test("continues with a warning at the uncertain threshold and for missing gate scores", async () => {
  const { id, secret } = await uploadedScan();
  await poll(id, secret);
  fakes.sarvamJobResult("fake-gate-job", {
    result: { type: "prescription", classification_status: "matched", confidence: 0.6 },
  });
  const uncertain = await poll(id, secret);
  expect(await uncertain.json()).toMatchObject({ status: "reading", notSurePrescription: true });

  const second = await uploadedScan(121, 80);
  await poll(second.id, second.secret);
  fakes.sarvamJobResult("fake-gate-job", {
    result: { type: "prescription", classification_status: "matched", confidence: null },
  });
  expect(await (await poll(second.id, second.secret)).json()).toMatchObject({
    status: "reading",
    notSurePrescription: true,
  });
});

test("requires an explicit confirmation before reading a refused document", async () => {
  const { id, secret } = await uploadedScan();
  await poll(id, secret);
  fakes.sarvamJobResult("fake-gate-job", {
    result: { type: "other", classification_status: "matched", confidence: 0.9 },
  });
  expect((await poll(id, secret)).status).toBe(200);

  const missingConfirmation = await confirmScan(
    new Request(`${url}/${id}`, { method: "POST", headers: { "x-prescription-secret": secret, "content-type": "application/json" }, body: JSON.stringify({ confirmed: false }) }),
    { params: Promise.resolve({ id }) },
  );
  expect(missingConfirmation.status).toBe(400);

  const confirmed = await confirmScan(
    new Request(`${url}/${id}`, { method: "POST", headers: { "x-prescription-secret": secret, "content-type": "application/json" }, body: JSON.stringify({ confirmed: true }) }),
    { params: Promise.resolve({ id }) },
  );
  expect(await confirmed.json()).toMatchObject({ status: "reading", notSurePrescription: true });
  expect(fakes.sarvamCalls().filter(({ operation }) => operation === "classify")).toHaveLength(1);
  await poll(id, secret);
  expect(fakes.sarvamCalls().filter(({ operation }) => operation === "extract")).toHaveLength(1);
  expect((await fileRequest(id, secret, "photo.jpg")).status).toBe(200);
});

test("keeps each extracted field state and preserves shorthand without invented times", async () => {
  const { id, secret } = await uploadedScan();
  await poll(id, secret);
  await poll(id, secret);
  await poll(id, secret);
  fakes.sarvamJobResult("fake-read-job", {
    result: {
      medicines: [
        {
          name: "Aspirin", generic_name: "", strength: "75 mg", form: "tablet", dose: "1",
          frequency: "1-0-1", food_timing: "PC", days: "30 days", other_instructions: "", original_line: "Aspirin 75 mg 1-0-1 PC x 30 days",
        },
        {
          name: "Medicine B", generic_name: "", strength: "", form: "", dose: "1",
          frequency: "BD", food_timing: "", days: "5/7", other_instructions: "", original_line: "Medicine B BD x 5/7",
        },
        {
          name: "Medicine C", generic_name: "", strength: "", form: "", dose: "~~",
          frequency: "1-0-0", food_timing: "", days: "", other_instructions: "", original_line: "Medicine C 1-0-0 x ~~",
        },
        {
          name: "Medicine D", generic_name: "", strength: "", form: "", dose: "1",
          frequency: "1-1-1-1", food_timing: "", days: "", other_instructions: "", original_line: "Medicine D 1-1-1-1",
        },
        {
          name: "Medicine E", generic_name: "", strength: "", form: "", dose: "1",
          frequency: "SOS", food_timing: "", days: "", other_instructions: "", original_line: "Medicine E SOS",
        },
      ],
    },
    annotations: {
      medicines: Array.from({ length: 5 }, (_, index) => ({
        name: { confidence: 0.9 }, strength: { confidence: 0.9 }, form: { confidence: 0.9 },
        dose: { confidence: index === 2 ? 0.2 : 0.9 }, frequency: { confidence: 0.9 },
        food_timing: { confidence: 0.9 }, days: { confidence: 0.9 }, original_line: { confidence: 0.9 },
      })),
    },
  });

  const result = await (await poll(id, secret)).json();
  expect(result.status).toBe("ready");
  expect(result.medicines[0]).toMatchObject({
    frequency: { value: "1-0-1", state: "ok" },
    timesPerDay: { value: 2, state: "ok" },
    boxes: { value: [1, 0, 1], state: "ok" },
    foodTiming: { value: "After", state: "ok" },
    days: { value: 30, state: "ok" },
    originalLine: { value: "Aspirin 75 mg 1-0-1 PC x 30 days", state: "ok" },
  });
  expect(result.medicines[1]).toMatchObject({
    timesPerDay: { value: 2, state: "ok" },
    boxes: { value: null, state: "missing" },
    days: { value: 5, state: "ok" },
  });
  expect(result.medicines[2].dose.state).toBe("missing");
  expect(result.medicines[3]).toMatchObject({
    timesPerDay: { value: 4, state: "check" },
    boxes: { value: null, state: "check" },
  });
  expect(result.medicines[4]).toMatchObject({
    timesPerDay: { value: null, state: "missing" },
    boxes: { value: null, state: "missing" },
    whenNeeded: { value: true, state: "ok" },
  });
});

test("marks a partial read and offers a retry indicator after 60 seconds", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-25T12:00:00Z"));
  const { id, secret } = await uploadedScan();
  await poll(id, secret);
  fakes.sarvamJobStatus("fake-gate-job", "running");
  vi.advanceTimersByTime(61_000);
  const waiting = await (await poll(id, secret)).json();
  expect(waiting).toMatchObject({ status: "checking", timedOut: true });

  const retry = await confirmScan(
    new Request(`${url}/${id}`, {
      method: "POST",
      headers: { "x-prescription-secret": secret, "content-type": "application/json" },
      body: JSON.stringify({ retry: true }),
    }),
    { params: Promise.resolve({ id }) },
  );
  expect(retry.status).toBe(202);
  expect(await retry.json()).toMatchObject({ status: "uploaded", timedOut: false });
  await poll(id, secret);
  expect(fakes.sarvamCalls().filter(({ operation }) => operation === "classify")).toHaveLength(2);

  fakes.sarvamJobStatus("fake-gate-job", "partially_completed");
  await poll(id, secret);
  await poll(id, secret);
  fakes.sarvamJobStatus("fake-read-job", "partially_completed");
  const final = await (await poll(id, secret)).json();
  expect(final).toMatchObject({ status: "ready", partial: true });
  expect(final.summary).toContain(TEXT.scan.partialRead);
});

test("hides scan data when the device secret is missing or incorrect", async () => {
  const { id, secret } = await uploadedScan();
  const missing = await getScan(new Request(`${url}/${id}`), { params: Promise.resolve({ id }) });
  const wrong = await poll(id, `${secret}wrong`);
  expect(missing.status).toBe(404);
  expect(wrong.status).toBe(404);
  expect(fakes.sarvamCalls()).toEqual([]);
});

test("links a new conversation to the login session that started it", async () => {
  const sessionId = "00000000-0000-4000-8000-0000000000aa";
  state.authUser.set("current", {
    id: "00000000-0000-4000-8000-000000000001",
    email: null,
    sessionId,
  });

  const { body } = await upload(await jpeg());

  expect(state.conversations.get(body.conversationId)).toMatchObject({ sessionId });
});

test("a refused photo that has been deleted cannot be read after all", async () => {
  const { id, secret } = await uploadedScan();
  await poll(id, secret);
  fakes.sarvamJobResult("fake-gate-job", {
    result: { type: "other", classification_status: "matched", confidence: 0.9 },
  });
  await poll(id, secret);
  await runRetentionCleanup(new Date(Date.now() + 23 * 60 * 60 * 1_000));

  const confirmed = await confirmScan(
    new Request(`${url}/${id}`, { method: "POST", headers: { "x-prescription-secret": secret, "content-type": "application/json" }, body: JSON.stringify({ confirmed: true }) }),
    { params: Promise.resolve({ id }) },
  );

  expect(confirmed.status).toBe(400);
  expect((await (await poll(id, secret)).json()).status).toBe("rejected");
});
