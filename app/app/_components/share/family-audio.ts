// The share API as the phone calls it. Every call carries the device secret.
import type { Scan } from "../scan-api";

export type AudioClip = { label: string; blob: Blob };

export type FamilyAudio = {
  person: string;
  /** One joined file, or, when joining failed, the clips one by one (R7.15). */
  clips: readonly AudioClip[];
  combined: boolean;
};

export const sampleAudio = (blob: Blob): FamilyAudio => ({
  person: "",
  clips: [{ label: "Sample", blob }],
  combined: true,
});

type SeparateResponse = { clips?: Array<{ label: string; audioBase64: string; contentType: string }> };

async function share(scan: Scan, query: string, init: RequestInit = {}): Promise<Response> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string> | undefined) };
  if (scan.secret) headers["x-prescription-secret"] = scan.secret;
  const response = await fetch(`/api/scan/${scan.id}/share${query}`, {
    ...init,
    headers,
  });
  if (!response.ok) throw new Error("share_failed");
  return response;
}

function decode({ label, audioBase64, contentType }: NonNullable<SeparateResponse["clips"]>[number]): AudioClip {
  const bytes = Uint8Array.from(atob(audioBase64), (character) => character.charCodeAt(0));
  return { label, blob: new Blob([bytes], { type: contentType }) };
}

/** Has the server build the audio, and brings it to the phone. `person` "" is nobody yet. */
export async function buildAudio(scan: Scan, person: string): Promise<FamilyAudio> {
  // In a header, not the address: servers log addresses, and a name must not be in a log (P4).
  const headers = { "x-prescription-person": encodeURIComponent(JSON.stringify(person)) };
  const response = await share(scan, "?download=1", { headers });
  if (response.headers.get("content-type")?.startsWith("audio/")) {
    return { person, clips: [{ label: "Prescription", blob: await response.blob() }], combined: true };
  }
  const { clips = [] } = (await response.json()) as SeparateResponse;
  if (!clips.length) throw new Error("share_failed");
  return { person, clips: clips.map(decode), combined: false };
}

/** M4A, or WAV where the server joined the clips without ffmpeg. */
export const audioFilename = (name: string, blob: Blob) => `${name}.${blob.type === "audio/mp4" ? "m4a" : "wav"}`;

/** The joined audio as a file to hand to the share sheet (R7.11). */
export function familyFile({ combined, clips }: FamilyAudio): File | null {
  const blob = clips[0]?.blob;
  if (!combined || !blob) return null;
  return new File([blob], audioFilename("nuskha-prescription", blob), { type: blob.type });
}
