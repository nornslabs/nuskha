import { z } from "zod";
import type { DemoSample } from "@/lib/demo-samples";
import { savedPrescriptionSchema, type SavedPrescription } from "@/lib/records";

const demoModeSchema = z.object({ demo: z.boolean() });
const sampleSchema = z.object({
  prescription: savedPrescriptionSchema.omit({ secretHash: true, photoPath: true }),
});

let demoModePromise: Promise<boolean> | null = null;

/** False when demo mode is off, or the server cannot be asked. */
export async function fetchDemoMode(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (demoModePromise) return demoModePromise;
  demoModePromise = (async () => {
    try {
      const response = await fetch("/api/demo", { cache: "no-store" });
      return response.ok && demoModeSchema.parse(await response.json()).demo;
    } catch {
      // Offline, or not the answer expected: Home offers no demo, which needs the server anyway.
      return false;
    }
  })();
  return demoModePromise;
}

/** One ready-made result. It has no secret or photo: nothing of it is on the server. */
export async function fetchDemo(sample: DemoSample): Promise<SavedPrescription> {
  const response = await fetch("/api/scan", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sample }),
  });
  if (!response.ok) throw new Error("demo_unavailable");
  const { prescription } = sampleSchema.parse(await response.json());
  return { ...prescription, secretHash: "", photoPath: null };
}
