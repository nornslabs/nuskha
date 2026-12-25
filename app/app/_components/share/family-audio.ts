// The share API as the phone calls it. Every call carries the device secret.
import type { Scan } from "../scan-api";

export type AudioClip = { label: string; blob: Blob };

export type FamilyAudio = {
  person: string;
  /** One joined file, or, when joining failed, the clips one by one (R7.15). */
  clips: readonly AudioClip[];
  combined: boolean;
};

/** Sample data has a link that leads nowhere. */
export const SAMPLE_LINK = "/s/sample-audio-link-for-test-menu";

export const sampleAudio = (blob: Blob): FamilyAudio => ({
  person: "",
  clips: [{ label: "Sample", blob }],
  combined: true,
});

type SeparateResponse = { clips?: Array<{ label: string; audioBase64: string; contentType: string }> };

async function share(scan: Scan, query: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(`/api/scan/${scan.id}/share${query}`, {
    ...init,
    headers: { ...init.headers, "x-prescription-secret": scan.secret },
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
  const params = new URLSearchParams({ person, download: "1" });
  const response = await share(scan, `?${params.toString()}`);
  if (response.headers.get("content-type")?.startsWith("audio/")) {
    return { person, clips: [{ label: "Prescription", blob: await response.blob() }], combined: true };
  }
  const { clips = [] } = (await response.json()) as SeparateResponse;
  if (!clips.length) throw new Error("share_failed");
  return { person, clips: clips.map(decode), combined: false };
}

/** The joined M4A itself, where the phone's share sheet takes files (R7.11). */
export function shareableFile({ combined, clips }: FamilyAudio): File | null {
  const blob = clips[0]?.blob;
  if (!combined || blob?.type !== "audio/mp4") return null;
  if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return null;
  const file = new File([blob], "nuskha-prescription.m4a", { type: blob.type });
  return navigator.canShare({ files: [file] }) ? file : null;
}

/** A link to the audio that closes after 48 hours (R7.16). */
export async function createLink(scan: Scan, person: string): Promise<string> {
  const response = await share(scan, "", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ person: person || null }),
  });
  return ((await response.json()) as { url: string }).url;
}
