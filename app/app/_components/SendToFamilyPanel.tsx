"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/design/Button";
import { setSavedPerson } from "@/lib/saved/device-store";

type SeparateClip = {
  label: string;
  audioBase64: string;
  contentType: "audio/wav";
};

type ShareResponse = {
  token: string;
  url: string;
  expiresAt: string;
  mode: "combined" | "separate";
  filename: string;
  clips?: SeparateClip[];
};

const PERSON_PRESETS = ["Mom", "Dad", "Me", "Other"] as const;

type PrebuiltFamilyAudio = {
  mode: "combined" | "separate";
  clips: SeparateClip[];
  file: File | null;
};

// Deduplicate pre-builds across StrictMode remounts and re-renders.
const prebuildCache = new Map<string, Promise<PrebuiltFamilyAudio | null>>();

function loadPrebuiltFamilyAudio(id: string, secret: string, person: string): Promise<PrebuiltFamilyAudio | null> {
  const key = `${id}:${person}`;
  const cached = prebuildCache.get(key);
  if (cached) return cached;

  const task = (async (): Promise<PrebuiltFamilyAudio | null> => {
    const params = new URLSearchParams({ person });
    const response = await fetch(`/api/scan/${id}/share?${params.toString()}`, {
      headers: { "x-prescription-secret": secret },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      mode: "combined" | "separate";
      filename: string;
      contentType?: string;
      clips?: SeparateClip[];
    };
    let file: File | null = null;
    if (data.mode === "combined") {
      const audioRes = await fetch(`/api/scan/${id}/share?${params.toString()}&download=1`, {
        headers: { "x-prescription-secret": secret },
      });
      if (audioRes.ok) {
        const blob = await audioRes.blob();
        const type = data.contentType || audioRes.headers.get("Content-Type") || "audio/mp4";
        file = new File([blob], data.filename || "nuskha-prescription.m4a", { type });
      }
    }
    return { mode: data.mode, clips: data.clips ?? [], file };
  })().catch(() => {
    prebuildCache.delete(key);
    return null;
  });

  prebuildCache.set(key, task);
  return task;
}

export function SendToFamilyPanel({
  id,
  secret,
  initialPerson,
}: {
  id: string;
  secret: string;
  initialPerson: string | null;
}) {
  const [person, setPerson] = useState<string>(initialPerson ?? "Mom");
  const [customPerson, setCustomPerson] = useState<string>(
    initialPerson && !["Mom", "Dad", "Me"].includes(initialPerson) ? initialPerson : "",
  );
  const [preparing, setPreparing] = useState(false);
  const [readyMode, setReadyMode] = useState<"combined" | "separate" | null>(null);
  const [separateClips, setSeparateClips] = useState<SeparateClip[]>([]);
  const [downloadFilename, setDownloadFilename] = useState("nuskha-prescription.m4a");
  const [error, setError] = useState<string | null>(null);
  const readyFileRef = useRef<File | null>(null);

  const effectivePerson = person === "Other" ? customPerson.trim() || "Other" : person;

  useEffect(() => {
    let active = true;
    setError(null);
    readyFileRef.current = null;
    void loadPrebuiltFamilyAudio(id, secret, effectivePerson).then((result) => {
      if (!active || !result) return;
      setReadyMode(result.mode);
      setSeparateClips(result.clips);
      readyFileRef.current = result.file;
      if (result.file) setDownloadFilename(result.file.name);
    });
    return () => {
      active = false;
    };
  }, [id, secret, effectivePerson]);

  function selectPreset(next: string) {
    setPerson(next);
    const label = next === "Other" ? customPerson.trim() || "Other" : next;
    setSavedPerson(id, label);
    readyFileRef.current = null;
    setReadyMode(null);
  }

  async function handleShare() {
    setError(null);
    let file = readyFileRef.current;
    if (file && typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          files: [file],
          title: "Nuskha prescription audio",
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }

    setPreparing(true);
    try {
      if (!file) {
        const prebuilt = await loadPrebuiltFamilyAudio(id, secret, effectivePerson);
        if (prebuilt) {
          setReadyMode(prebuilt.mode);
          setSeparateClips(prebuilt.clips);
          file = prebuilt.file;
          readyFileRef.current = file;
          if (file) setDownloadFilename(file.name);
        }
      }

      if (file && typeof navigator !== "undefined" && typeof navigator.share === "function") {
        try {
          await navigator.share({
            files: [file],
            title: "Nuskha prescription audio",
          });
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return;
        }
      }

      if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
        setError("Direct sharing requires HTTPS (or localhost). You can download the audio below.");
      } else {
        setError("Your browser could not share the audio file directly. You can download it below.");
      }
    } catch {
      setError("Could not prepare family audio right now. Please try again.");
    } finally {
      setPreparing(false);
    }
  }

  const canUseShareSheet = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const shareLabel = preparing
    ? "Updating audio…"
    : canUseShareSheet
      ? "Send"
      : "Send on WhatsApp";

  return (
    <section aria-label="Send to family" className="mt-4 flex flex-col gap-3 rounded-2xl border border-hairline bg-card p-4">
      <h2 className="text-medicine">Send to family</h2>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Whose prescription">
        {PERSON_PRESETS.map((preset) => (
          <Button
            key={preset}
            variant={person === preset ? "black" : "white"}
            onClick={() => selectPreset(preset)}
          >
            {preset}
          </Button>
        ))}
      </div>
      {person === "Other" && (
        <input
          type="text"
          aria-label="Custom person name"
          placeholder="Enter name"
          value={customPerson}
          onChange={(event) => {
            setCustomPerson(event.target.value);
            setSavedPerson(id, event.target.value.trim() || "Other");
            readyFileRef.current = null;
            setReadyMode(null);
          }}
          className="rounded-xl border border-hairline bg-page px-3 py-2 text-body"
        />
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={preparing} onClick={() => void handleShare()}>
          {shareLabel}
        </Button>
        {readyMode === "combined" && (
          <a
            href={`/api/scan/${id}/share?person=${encodeURIComponent(effectivePerson)}&download=1`}
            download={downloadFilename}
            className="inline-flex items-center rounded-xl border border-hairline bg-page px-4 py-2 text-label font-medium"
          >
            Download audio
          </a>
        )}
      </div>
      {readyMode === "separate" && separateClips.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl bg-page p-3 text-label">
          <p>Combined audio is unavailable; play or share separate clips:</p>
          {separateClips.map((clip, index) => (
            <div key={`${clip.label}-${index}`} className="flex flex-col gap-1">
              <span className="font-semibold">{clip.label}</span>
              <audio controls src={`data:${clip.contentType};base64,${clip.audioBase64}`} />
            </div>
          ))}
        </div>
      )}
      {error && <p role="status" className="text-label text-ink-secondary">{error}</p>}
      <p className="text-label text-ink-secondary">
        Only the audio is sent. The link closes after 48 hours and never shows your photo, text, or names.
      </p>
    </section>
  );
}
