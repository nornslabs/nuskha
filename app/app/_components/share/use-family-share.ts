// Family audio for one prescription: built in the background, then shared (phase 7).
import { useEffect, useState } from "react";
import { getSavedPrescription } from "@/lib/saved/device-store";
import { TEXT } from "@/lib/text";
import type { Scan } from "../scan-api";

export type SeparateClip = {
  label: string;
  audioBase64: string;
  contentType: "audio/wav";
};

export type ShareResponse = {
  token: string;
  url: string;
  expiresAt: string;
  mode: "combined" | "separate";
  filename: string;
  clips?: SeparateClip[];
};

export const PERSON_PRESETS = ["Mom", "Dad", "Me", "Other"] as const;

type Built = { person: string; mode: "combined" | "separate"; clips: SeparateClip[] };

// The last build of each prescription, so that coming back to the screen does not build it again.
const built = new Map<string, Built>();

/** Drops the audio held for a deleted prescription, or for all of them. */
export function forgetFamilyAudio(id?: string) {
  if (id === undefined) built.clear();
  else built.delete(id);
}

/** `scan` is null for sample data, which has nothing to build or send. */
export function useFamilyShare(scan: Scan | null, onPerson: (id: string, person: string) => void) {
  const id = scan?.id;
  const secret = scan?.secret;
  const [initialPerson] = useState(() => (id ? (getSavedPrescription(id)?.person ?? null) : null));
  const [person, setPerson] = useState<string>(initialPerson ?? "Mom");
  const [customPerson, setCustomPerson] = useState<string>(
    initialPerson && !["Mom", "Dad", "Me"].includes(initialPerson) ? initialPerson : "",
  );
  const [preparing, setPreparing] = useState(false);
  const [readyMode, setReadyMode] = useState<"combined" | "separate" | null>(
    () => (id ? (built.get(id)?.mode ?? null) : null),
  );
  const [separateClips, setSeparateClips] = useState<SeparateClip[]>(() => (id ? (built.get(id)?.clips ?? []) : []));
  const [shareResult, setShareResult] = useState<ShareResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const effectivePerson = person === "Other" ? customPerson.trim() || "Other" : person;

  useEffect(() => {
    if (!id || !secret || built.get(id)?.person === effectivePerson) return;
    let active = true;
    async function prebuild() {
      setPreparing(true);
      setError(null);
      try {
        const params = new URLSearchParams({ person: effectivePerson });
        const response = await fetch(`/api/scan/${id}/share?${params.toString()}`, {
          headers: { "x-prescription-secret": secret! },
        });
        if (!response.ok || !active) return;
        const data = (await response.json()) as { mode: "combined" | "separate"; clips?: SeparateClip[] };
        if (!active) return;
        built.set(id!, { person: effectivePerson, mode: data.mode, clips: data.clips ?? [] });
        setReadyMode(data.mode);
        setSeparateClips(data.clips ?? []);
      } catch {
        // Keep the Send button usable even if pre-build fails.
      } finally {
        if (active) setPreparing(false);
      }
    }
    void prebuild();
    return () => {
      active = false;
    };
  }, [id, secret, effectivePerson]);

  function choosePerson(label: string) {
    if (id) onPerson(id, label);
    setShareResult(null);
  }

  function selectPreset(next: string) {
    setPerson(next);
    choosePerson(next === "Other" ? customPerson.trim() || "Other" : next);
  }

  function typePerson(name: string) {
    setCustomPerson(name);
    choosePerson(name.trim() || "Other");
  }

  async function send() {
    if (!id || !secret) return;
    setPreparing(true);
    setError(null);
    try {
      const response = await fetch(`/api/scan/${id}/share`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-prescription-secret": secret },
        body: JSON.stringify({ person: effectivePerson }),
      });
      if (!response.ok) throw new Error("share_failed");
      const created = (await response.json()) as ShareResponse;
      setShareResult(created);
      setReadyMode(created.mode);
      if (created.clips) setSeparateClips(created.clips);

      const fullUrl = `${window.location.origin}${created.url}`;
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({
            title: TEXT.share.sheetTitle,
            text: TEXT.share.message,
            url: fullUrl,
          });
          return;
        } catch {
          // User cancelled or share sheet rejected; fall back to inline link/download options.
        }
      }
    } catch {
      setError(TEXT.share.failed);
    } finally {
      setPreparing(false);
    }
  }

  return {
    id, person, customPerson, effectivePerson, preparing, readyMode, separateClips, shareResult, error,
    selectPreset, typePerson, send,
  };
}

export type FamilyShare = ReturnType<typeof useFamilyShare>;
