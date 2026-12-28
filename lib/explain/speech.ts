import { createHash, randomUUID } from "node:crypto";
import type { SpeakRequest } from "@/lib/services/types";
import { isAuthorizedPrescription } from "@/lib/access";
import { errorCode } from "@/lib/errors";
import { getServices } from "@/lib/services";
import { saveForPrescription } from "@/lib/services/files";
import { speak, SarvamBusyError, SarvamError } from "@/lib/sarvam/calls";
import { VOICE_BY_LANGUAGE } from "@/lib/voices";

const CACHE_LEASE_SECONDS = 120;
const MODEL = "bulbul:v4-flash";
const MAX_CLIP_CHARACTERS = 2_500;
// Above the default of 0.6: more feeling in the voice, short of the range that adds noise.
export const EXPRESSIVENESS = 0.8;

export type SpeechClip =
  | { kind: "summary" }
  | { kind: "safety" }
  | { kind: "medicine"; index: number };

export class SpeechRequestError extends Error {
  constructor(readonly code: "invalid_clip" | "explanation_not_ready" | "speech_unavailable") {
    super(code);
    this.name = "SpeechRequestError";
  }
}

export function speechText(text: string): string {
  return text
    .replace(/\bmg\b/gi, "milligram")
    .replace(/\bml\b/gi, "millilitre")
    .replace(/[()[\]{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** `owner` keeps a clip with its prescription, so that deleting one deletes the other. */
function cacheIdentity(text: string, language: string, voice: string, pace: number, owner?: string): { key: string; path: string } {
  const key = createHash("sha256")
    .update(JSON.stringify({ model: MODEL, text, language, voice, pace, temperature: EXPRESSIVENESS, owner }))
    .digest("hex");
  return { key, path: owner ? `prescriptions/${owner}/speech-${key}.wav` : `speech-cache/${key}.wav` };
}

/** Computes the speech cache storage path for a prescription clip so share can reuse it. */
export function speechClipStoragePath(rawText: string, language: keyof typeof VOICE_BY_LANGUAGE, pace: number, ownerId: string): string {
  const text = speechText(rawText);
  const voice = VOICE_BY_LANGUAGE[language];
  return cacheIdentity(text, language, voice, pace, ownerId).path;
}

function binary(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const result = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  result.set(bytes);
  return result;
}

function audioResponse(body: ReadableStream<Uint8Array>): Response {
  return new Response(body, {
    headers: {
      "Content-Type": "audio/wav",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function speakPrescriptionClip(input: {
  id: string;
  secret: string | null;
  userId?: string | null;
  clip: SpeechClip;
  pace: number;
}): Promise<Response | null> {
  const services = getServices();
  const prescription = await services.database.findPrescription(input.id);
  if (!isAuthorizedPrescription(prescription, input.secret, input.userId)) return null;

  const rawText = input.clip.kind === "summary"
    ? prescription.explanationSummary
    : input.clip.kind === "safety"
      ? prescription.safetyLine
      : prescription.medicines[input.clip.index]?.spokenSentence ?? null;
  if (!rawText) throw new SpeechRequestError("explanation_not_ready");

  const text = speechText(rawText);
  if (!text || text.length > MAX_CLIP_CHARACTERS) throw new SpeechRequestError("speech_unavailable");
  const voice = VOICE_BY_LANGUAGE[prescription.language];
  // The summary greets the patient by name.
  const owner = input.clip.kind === "summary" ? prescription.id : undefined;
  const { key, path } = cacheIdentity(text, prescription.language, voice, input.pace, owner);
  const cached = await services.storage.read(path);
  if (cached) return audioResponse(cached.body);

  const leaseToken = randomUUID();
  const claim = await services.database.claimSpeechCache({
    key,
    path,
    leaseToken,
    leaseSeconds: CACHE_LEASE_SECONDS,
  });
  if (claim === "pending") {
    return Response.json({ status: "generating" }, {
      status: 202,
      headers: { "Cache-Control": "no-store", "Retry-After": "1" },
    });
  }
  const staleReady = claim === "ready";
  if (staleReady) {
    console.warn("speech: cache row ready but blob missing, regenerating");
  }

  try {
    const output = await speak({
      text,
      language_code: prescription.language,
      speaker: voice as SpeakRequest["speaker"],
      pace: input.pace,
      temperature: EXPRESSIVENESS,
      output_audio_codec: "wav",
    });
    const encoded = output.audios[0];
    if (!encoded) throw new SpeechRequestError("speech_unavailable");
    const bytes = binary(Buffer.from(encoded, "base64"));
    if (owner) await saveForPrescription(owner, path, bytes, "audio/wav");
    else await services.storage.save(path, bytes, "audio/wav");
    if (!staleReady) {
      await services.database.completeSpeechCache(key, leaseToken);
    }
    return audioResponse(new Blob([bytes]).stream());
  } catch (error) {
    if (!staleReady) {
      await services.database.releaseSpeechCache(key, leaseToken).catch(() => {});
    }
    if (error instanceof SpeechRequestError) throw error;
    if (error instanceof SarvamBusyError || error instanceof SarvamError) throw error;
    console.error(`speech: unavailable (${errorCode(error)})`);
    throw new SpeechRequestError("speech_unavailable");
  }
}
