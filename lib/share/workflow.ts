import { randomBytes } from "node:crypto";
import { secretMatches } from "@/lib/access";
import { stitchWithFormat } from "@/lib/audio/stitch";
import { SAFETY_LINE_BY_LANGUAGE } from "@/lib/explain/copy";
import { speechText } from "@/lib/explain/speech";
import type { Language, SavedPrescription } from "@/lib/records";
import { speak } from "@/lib/sarvam/calls";
import { getServices } from "@/lib/services";
import type { SpeakRequest } from "@/lib/services/types";
import { VOICE_BY_LANGUAGE } from "@/lib/voices";

const SHARE_TTL_MS = 48 * 60 * 60 * 1000;
export const SHARE_FILENAME = "nuskha-prescription.m4a";

export class ShareWorkflowError extends Error {
  constructor(readonly code: "not_ready" | "no_audio") {
    super(code);
    this.name = "ShareWorkflowError";
  }
}

export type SeparateClip = {
  label: string;
  audioBase64: string;
  contentType: "audio/wav";
};

export type FamilyAudioResult =
  | {
      mode: "combined";
      filename: string;
      contentType: string;
      audioPath: string;
      person: string | null;
      bytes: number;
    }
  | {
      mode: "separate";
      filename: typeof SHARE_FILENAME;
      audioPath: string;
      person: string | null;
      clips: SeparateClip[];
    };

export type ShareLinkCreated = {
  token: string;
  url: string;
  expiresAt: string;
  mode: "combined" | "separate";
  filename: typeof SHARE_FILENAME;
  clips?: SeparateClip[];
};

export type ResolvedShare =
  | { status: "missing" }
  | { status: "expired" }
  | { status: "active"; expiresAt: string; audioPath: string; safetyLine: string };

/** Builds the family intro sentence without numbering for a single medicine (R7.8). */
export function buildFamilyIntro(person: string | null, medicineCount: number, language: Language): string {
  const who = person?.trim();
  if (language === "hi-IN") {
    if (medicineCount === 1) {
      return who ? `${who} के पर्चे में एक दवा है।` : "इस पर्चे में एक दवा है।";
    }
    return who
      ? `${who} के पर्चे में ${medicineCount} दवाएँ हैं।`
      : `इस पर्चे में ${medicineCount} दवाएँ हैं।`;
  }
  if (language === "ta-IN") {
    if (medicineCount === 1) {
      return who ? `${who} மருந்துச் சீட்டில் ஒரு மருந்து உள்ளது.` : "இந்த மருந்துச் சீட்டில் ஒரு மருந்து உள்ளது.";
    }
    return who
      ? `${who} மருந்துச் சீட்டில் ${medicineCount} மருந்துகள் உள்ளன.`
      : `இந்த மருந்துச் சீட்டில் ${medicineCount} மருந்துகள் உள்ளன.`;
  }
  if (medicineCount === 1) {
    return who ? `This is ${who}'s prescription with one medicine.` : "This prescription has one medicine.";
  }
  return who
    ? `This is ${who}'s prescription with ${medicineCount} medicines.`
    : `This prescription has ${medicineCount} medicines.`;
}

async function readStreamBytes(stream: ReadableStream<Uint8Array>): Promise<Buffer> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  return Buffer.concat(chunks);
}

async function synthesizeWav(text: string, language: Language): Promise<Buffer> {
  const response = await speak({
    text: speechText(text),
    language_code: language,
    speaker: VOICE_BY_LANGUAGE[language] as SpeakRequest["speaker"],
    pace: 1,
    output_audio_codec: "wav",
  });
  const base64 = response.audios[0];
  if (!base64) throw new ShareWorkflowError("no_audio");
  return Buffer.from(base64, "base64");
}

async function authorizedPrescription(id: string, secret: string | null): Promise<SavedPrescription | null> {
  const prescription = await getServices().database.findPrescription(id);
  if (!prescription || !secret || !secretMatches(secret, prescription.secretHash)) return null;
  if (prescription.status !== "ready") throw new ShareWorkflowError("not_ready");
  return prescription;
}

function personCacheKey(person: string | null): string {
  if (!person?.trim()) return "default";
  return Buffer.from(person.trim().toLowerCase(), "utf8").toString("base64url").slice(0, 24);
}

async function cachedWav(
  path: string,
  text: string,
  language: Language,
): Promise<Buffer> {
  const { storage } = getServices();
  const existing = await storage.read(path);
  if (existing) return readStreamBytes(existing.body);
  const wav = await synthesizeWav(text, language);
  await storage.save(path, new Uint8Array(wav), "audio/wav", { ttlDays: 2 }).catch(() => {});
  return wav;
}

/**
 * Prepares the combined family M4A (`intro + medicines + safety line`) in storage (R7.7, R7.9, R7.10, R7.14).
 * Reuses cached M4A / clips so repeat calls or person changes do not re-call Sarvam for unchanged parts.
 * Falls back to separate WAV clips if audio stitching fails (R7.15).
 */
export async function prepareFamilyAudio(
  id: string,
  secret: string | null,
  person?: string | null,
): Promise<FamilyAudioResult | null> {
  const prescription = await authorizedPrescription(id, secret);
  if (!prescription) return null;

  const { database, storage } = getServices();
  const nextPerson = person === undefined ? prescription.person : person?.trim() || null;
  if (person !== undefined && nextPerson !== prescription.person) {
    await database.savePrescription({ ...prescription, person: nextPerson });
  }

  const key = personCacheKey(nextPerson);
  const audioPath = `prescriptions/${id}/share-${key}.m4a`;
  const separateCachePath = `prescriptions/${id}/share-${key}.clips.json`;

  const existingM4a = await storage.read(audioPath);
  if (existingM4a) {
    const bytes = (await readStreamBytes(existingM4a.body)).byteLength;
    const isWav = existingM4a.contentType === "audio/wav";
    return {
      mode: "combined",
      filename: isWav ? "nuskha-prescription.wav" : SHARE_FILENAME,
      contentType: existingM4a.contentType || "audio/mp4",
      audioPath,
      person: nextPerson,
      bytes,
    };
  }

  const existingSeparate = await storage.read(separateCachePath);
  if (existingSeparate) {
    try {
      const clips = JSON.parse((await readStreamBytes(existingSeparate.body)).toString("utf8")) as SeparateClip[];
      return {
        mode: "separate",
        filename: SHARE_FILENAME,
        audioPath,
        person: nextPerson,
        clips,
      };
    } catch {
      // Rebuild if cache entry is unreadable.
    }
  }

  const introText = buildFamilyIntro(nextPerson, prescription.medicines.length, prescription.language);
  const safetyLine = prescription.safetyLine ?? SAFETY_LINE_BY_LANGUAGE[prescription.language];

  const [introWav, medicineWavs, safetyWav] = await Promise.all([
    cachedWav(`prescriptions/${id}/share-intro-${key}.wav`, introText, prescription.language),
    Promise.all(
      prescription.medicines.map(async (medicine, index) => {
        if (medicine.clipPath) {
          const stored = await storage.read(medicine.clipPath);
          if (stored) {
            return { label: medicine.name.value ?? "Medicine", wav: await readStreamBytes(stored.body) };
          }
        }
        if (!medicine.spokenSentence) return null;
        const wav = await cachedWav(
          `prescriptions/${id}/share-med-${index}.wav`,
          medicine.spokenSentence,
          prescription.language,
        );
        return { label: medicine.name.value ?? "Medicine", wav };
      }),
    ),
    cachedWav(`prescriptions/${id}/share-safety.wav`, safetyLine, prescription.language),
  ]);

  const clips: Array<{ label: string; wav: Buffer }> = [
    { label: "Intro", wav: introWav },
    ...medicineWavs.filter((item): item is { label: string; wav: Buffer } => item !== null),
    { label: "Safety line", wav: safetyWav },
  ];

  try {
    const stitched = await stitchWithFormat(clips.map((c) => c.wav));
    await storage.save(audioPath, new Uint8Array(stitched.data), stitched.contentType, { ttlDays: 2 });
    return {
      mode: "combined",
      filename: stitched.filename,
      contentType: stitched.contentType,
      audioPath,
      person: nextPerson,
      bytes: stitched.data.byteLength,
    };
  } catch {
    const separateClips: SeparateClip[] = clips.map((c) => ({
      label: c.label,
      audioBase64: c.wav.toString("base64"),
      contentType: "audio/wav",
    }));
    await storage
      .save(separateCachePath, new Uint8Array(Buffer.from(JSON.stringify(separateClips), "utf8")), "application/json", { ttlDays: 2 })
      .catch(() => {});
    return {
      mode: "separate",
      filename: SHARE_FILENAME,
      audioPath,
      person: nextPerson,
      clips: separateClips,
    };
  }
}

/** Creates an expiring 48-hour share link with a 22+ character random token (R7.16, R7.18). */
export async function createShareLink(
  id: string,
  secret: string | null,
  person?: string | null,
): Promise<ShareLinkCreated | null> {
  const prepared = await prepareFamilyAudio(id, secret, person);
  if (!prepared) return null;

  const token = randomBytes(18).toString("base64url");
  const expiresAt = new Date(Date.now() + SHARE_TTL_MS).toISOString();
  await getServices().database.saveShareLink({
    token,
    prescriptionId: id,
    audioPath: prepared.audioPath,
    expiresAt,
  });

  return {
    token,
    url: `/s/${token}`,
    expiresAt,
    mode: prepared.mode,
    filename: SHARE_FILENAME,
    ...(prepared.mode === "separate" ? { clips: prepared.clips } : {}),
  };
}

/** Resolves a share token, enforcing the 48-hour expiry and deleting expired audio (R7.17, R7.18). */
export async function resolveShareLink(token: string, now = Date.now()): Promise<ResolvedShare> {
  if (token.length < 22) return { status: "missing" };
  const { database, storage } = getServices();
  const link = await database.findShareLink(token);
  if (!link) return { status: "missing" };

  if (new Date(link.expiresAt).getTime() <= now) {
    await storage.delete(link.audioPath).catch(() => {});
    return { status: "expired" };
  }

  const prescription = await database.findPrescription(link.prescriptionId);
  const language: Language = prescription?.language ?? "en-IN";
  const safetyLine = prescription?.safetyLine ?? SAFETY_LINE_BY_LANGUAGE[language];
  return { status: "active", expiresAt: link.expiresAt, audioPath: link.audioPath, safetyLine };
}

/** Deletes a prescription and all its server artifacts (photo, clips, family audio, share links) (R7.21). */
export async function deletePrescriptionData(id: string, secret: string | null): Promise<boolean> {
  const { database, storage } = getServices();
  const prescription = await database.findPrescription(id);
  if (!prescription || !secret || !secretMatches(secret, prescription.secretHash)) return false;

  const paths = new Set<string>();
  if (prescription.photoPath) paths.add(prescription.photoPath);
  for (const medicine of prescription.medicines) {
    if (medicine.clipPath) paths.add(medicine.clipPath);
  }
  for (const message of prescription.messages) {
    if (message.clipPath) paths.add(message.clipPath);
  }
  const key = personCacheKey(prescription.person);
  paths.add(`prescriptions/${id}/share-${key}.m4a`);
  paths.add(`prescriptions/${id}/share-${key}.clips.json`);
  paths.add(`prescriptions/${id}/share-intro-${key}.wav`);
  paths.add(`prescriptions/${id}/share-default.m4a`);
  paths.add(`prescriptions/${id}/share-default.clips.json`);
  paths.add(`prescriptions/${id}/share-intro-default.wav`);
  paths.add(`prescriptions/${id}/share-safety.wav`);
  for (let index = 0; index < prescription.medicines.length; index++) {
    paths.add(`prescriptions/${id}/share-med-${index}.wav`);
  }

  await Promise.all([...paths].map((path) => storage.delete(path).catch(() => {})));
  await database.deletePrescription(id);
  return true;
}

/** Daily retention cleanup: purges expired 24h prescriptions/photos and 48h share links (R7.23). */
export async function runRetentionCleanup(now = new Date()): Promise<{
  deletedPrescriptions: number;
  deletedShareLinks: number;
  deletedFiles: number;
}> {
  const { database, storage } = getServices();
  const result = await database.purgeExpired(now);
  await Promise.all(result.storagePaths.map((path) => storage.delete(path).catch(() => {})));
  return {
    deletedPrescriptions: result.deletedPrescriptions,
    deletedShareLinks: result.deletedShareLinks,
    deletedFiles: result.storagePaths.length,
  };
}
