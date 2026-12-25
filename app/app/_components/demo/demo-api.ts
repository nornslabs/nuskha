import type { DemoSample } from "@/lib/demo-samples";
import type { SavedPrescription } from "@/lib/records";

/** False when demo mode is off, or the server cannot be asked. */
export async function fetchDemoMode(): Promise<boolean> {
  try {
    const response = await fetch("/api/demo", { cache: "no-store" });
    return response.ok && (await response.json()).demo === true;
  } catch {
    return false;
  }
}

/** One ready-made result. It has no secret or photo: nothing of it is on the server. */
export async function fetchDemo(sample: DemoSample): Promise<SavedPrescription> {
  const response = await fetch("/api/scan", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sample }),
  });
  if (!response.ok) throw new Error("demo_unavailable");
  const { prescription } = await response.json();
  return { ...prescription, secretHash: "", photoPath: null };
}
