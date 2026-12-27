// A saved prescription and a question about it, asked as the phone does.
import { expect } from "vitest";
import { POST as askRoute } from "@/app/api/ask/route";
import { hashSecret } from "@/lib/access";
import { fakeServices } from "@/lib/fakes";
import type { Language, Medicine, Prescription } from "@/lib/records";
import { aMedicine, aPrescription } from "../contract/records";

export const USER = "00000000-0000-4000-8000-000000000001";
export const SECRET = "patient-device-secret";
export const ok = <T>(value: T) => ({ value, state: "ok" as const });
export const absent = { value: null, state: "missing" as const };

export function medicine(name: string, boxes: [number, number, number] | null, food: string | null, days: number, more: Partial<Medicine> = {}): Medicine {
  const written = boxes ? boxes.join("-") : "BD";
  return {
    ...aMedicine(name),
    strength: ok("500 mg"),
    dose: absent,
    frequency: ok(written),
    timesPerDay: ok(boxes ? boxes.reduce((sum, amount) => sum + amount, 0) : 2),
    boxes: boxes ? ok(boxes) : absent,
    foodTiming: food ? ok(food) : absent,
    days: ok(days),
    originalLine: ok(`${name} 500 mg ${written}${food ? ` ${food} food` : ""} x ${days} days`),
    ...more,
  };
}

export const METFORMIN = medicine("Metformin", [1, 0, 1], "After", 30);
export const PANTOPRAZOLE = medicine("Pantoprazole", [1, 0, 0], "Before", 15);
/** What the app says of them, in English. */
export const METFORMIN_SAID = "Metformin, 500 mg, tablet. Take 2 times a day (morning, night), after food. 30 days.";
export const PANTOPRAZOLE_SAID = "Pantoprazole, 500 mg, tablet. Take once a day (morning), before food. 15 days.";

export async function seed(changes: Partial<Prescription> = {}): Promise<string> {
  const prescription = aPrescription({
    secretHash: hashSecret(SECRET), language: "en-IN", userId: USER, medicines: [METFORMIN, PANTOPRAZOLE], ...changes,
  });
  await fakeServices.database.savePrescription(prescription);
  return prescription.id;
}

let ip = 0;
async function post(id: string, question: string, more: object = {}) {
  ip = (ip % 60_000) + 1;
  return askRoute(new Request("http://localhost/api/ask", {
    method: "POST",
    headers: { "x-real-ip": `203.0.${ip >> 8}.${ip & 255}`, "x-prescription-secret": SECRET, "content-type": "application/json" },
    body: JSON.stringify({ id, question, ...more }),
  }));
}

export async function ask(id: string, question: string, more: object = {}) {
  const response = await post(id, question, more);
  expect(response.status).toBe(200);
  return response.json();
}

/** Sends a recording, as the voice screen does before it asks. */
export async function hear(id: string): Promise<{ transcript: string; detectedLanguage: Language }> {
  const form = new FormData();
  form.set("id", id);
  form.set("audio", new Blob(["fake-recording"], { type: "audio/webm" }), "question-audio.webm");
  ip = (ip % 60_000) + 1;
  const response = await askRoute(new Request("http://localhost/api/ask", {
    method: "POST", headers: { "x-real-ip": `203.0.${ip >> 8}.${ip & 255}`, "x-prescription-secret": SECRET }, body: form,
  }));
  expect(response.status).toBe(200);
  return response.json();
}

export const line = ({ name, originalLine }: Medicine) => ({ medicine: name.value, originalLine: originalLine.value });
