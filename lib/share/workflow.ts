import { randomBytes } from "node:crypto";
import { isAuthorizedPrescription } from "@/lib/access";
import { stitchWithFormat } from "@/lib/audio/stitch";
import { SAFETY_LINE_BY_LANGUAGE } from "@/lib/explain/copy";
import { EXPRESSIVENESS, speechClipStoragePath, speechText } from "@/lib/explain/speech";
import { sharePaths } from "@/lib/share/cache-paths";
import { buildFamilyIntro } from "@/lib/share/intro";
import type { Language, SavedPrescription } from "@/lib/records";
import { speak } from "@/lib/sarvam/calls";
import { getServices } from "@/lib/services";
import { deleteFiles, listFiles } from "@/lib/services/files";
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
      data?: Uint8Array;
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
    temperature: EXPRESSIVENESS,
    output_audio_codec: "wav",
  });
  const base64 = response.audios[0];
  if (!base64) throw new ShareWorkflowError("no_audio");
  return Buffer.from(base64, "base64");
}

async function authorizedPrescription(id: string, secret: string | null, userId?: string | null): Promise<SavedPrescription | null> {
  const prescription = await getServices().database.findPrescription(id);
  if (!isAuthorizedPrescription(prescription, secret, userId)) return null;
  if (prescription.status !== "ready") throw new ShareWorkflowError("not_ready");
  return prescription;
}

async function cachedWav(
  path: string,
  text: string,
  language: Language,
  fallbackPath?: string,
): Promise<Buffer> {
  const { storage } = getServices();
  const existing = await storage.read(path);
  if (existing) return readStreamBytes(existing.body);
  if (fallbackPath) {
    const cachedSpeech = await storage.read(fallbackPath);
    if (cachedSpeech) return readStreamBytes(cachedSpeech.body);
  }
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
  userId?: string | null,
): Promise<FamilyAudioResult | null> {
  const prescription = await authorizedPrescription(id, secret, userId);
  if (!prescription) return null;

  const { database, storage } = getServices();
  const nextPerson = person === undefined ? prescription.person : person?.trim() || null;
  if (person !== undefined && nextPerson !== prescription.person) {
    await database.savePrescription({ ...prescription, person: nextPerson });
  }

  const paths = sharePaths(prescription, nextPerson);
  const audioPath = paths.audio;

  const existingCombined = await storage.read(audioPath);
  if (existingCombined) {
    const buffer = await readStreamBytes(existingCombined.body);
    const isWav = existingCombined.contentType === "audio/wav";
    return {
      mode: "combined",
      filename: isWav ? "nuskha-prescription.wav" : SHARE_FILENAME,
      contentType: existingCombined.contentType || "audio/mp4",
      audioPath,
      person: nextPerson,
      bytes: buffer.byteLength,
      data: buffer,
    };
  }

  const introText = buildFamilyIntro(nextPerson, prescription.medicines.length, prescription.language);
  const safetyLine = prescription.safetyLine ?? SAFETY_LINE_BY_LANGUAGE[prescription.language];

  const [introWav, medicineWavs, safetyWav] = await Promise.all([
    cachedWav(paths.intro, introText, prescription.language),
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
          paths.medicine(index),
          medicine.spokenSentence,
          prescription.language,
          speechClipStoragePath(medicine.spokenSentence, prescription.language, 1, prescription.id),
        );
        return { label: medicine.name.value ?? "Medicine", wav };
      }),
    ),
    cachedWav(
      paths.safety,
      safetyLine,
      prescription.language,
      speechClipStoragePath(safetyLine, prescription.language, 1, prescription.id),
    ),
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
      data: stitched.data,
    };
  } catch {
    const separateClips: SeparateClip[] = clips.map((c) => ({
      label: c.label,
      audioBase64: c.wav.toString("base64"),
      contentType: "audio/wav",
    }));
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
  userId?: string | null,
): Promise<ShareLinkCreated | null> {
  const prepared = await prepareFamilyAudio(id, secret, person, userId);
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
  const { database } = getServices();
  const link = await database.findShareLink(token);
  if (!link) return { status: "missing" };

  if (new Date(link.expiresAt).getTime() <= now) {
    await deleteFiles([link.audioPath]);
    return { status: "expired" };
  }

  const prescription = await database.findPrescription(link.prescriptionId);
  const language: Language = prescription?.language ?? "en-IN";
  const safetyLine = prescription?.safetyLine ?? SAFETY_LINE_BY_LANGUAGE[language];
  return { status: "active", expiresAt: link.expiresAt, audioPath: link.audioPath, safetyLine };
}

/** Deletes a prescription and all its server artifacts (photo, clips, family audio, share links) (R7.21). */
export async function deletePrescriptionData(id: string, secret: string | null, userId?: string | null): Promise<boolean> {
  const { database } = getServices();
  const prescription = await database.findPrescription(id);
  if (!isAuthorizedPrescription(prescription, secret, userId)) return false;

  const paths = new Set<string>();
  if (prescription.photoPath) paths.add(prescription.photoPath);
  for (const medicine of prescription.medicines) {
    if (medicine.clipPath) paths.add(medicine.clipPath);
  }
  for (const message of prescription.messages) {
    if (message.clipPath) paths.add(message.clipPath);
  }
  // Everything in its folder, such as family audio for other people and languages.
  for (const path of await listFiles(`prescriptions/${id}/`)) paths.add(path);

  await deleteFiles(paths);
  await database.deletePrescription(id);
  return true;
}

/** Daily retention cleanup: purges expired 24h prescriptions/photos and 48h share links (R7.23). */
export async function runRetentionCleanup(now = new Date()): Promise<{
  deletedPrescriptions: number;
  deletedShareLinks: number;
  deletedFiles: number;
}> {
  const result = await getServices().database.purgeExpired(now);
  await deleteFiles(result.storagePaths);
  return {
    deletedPrescriptions: result.deletedPrescriptions,
    deletedShareLinks: result.deletedShareLinks,
    deletedFiles: result.storagePaths.length,
  };
}
