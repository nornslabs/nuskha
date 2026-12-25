"use client";

import { Button } from "@/components/design/Button";
import { TEXT } from "@/lib/text";
import { PERSON_PRESETS, type FamilyShare } from "./share/use-family-share";

const words = TEXT.share;

/** Phase 7's sharing controls, inside the "Send to family" sheet until #50 designs them. */
export function SendToFamilyPanel({ share }: { share: FamilyShare }) {
  const {
    id, person, customPerson, effectivePerson, preparing, readyMode, separateClips, shareResult, error,
    selectPreset, typePerson, send,
  } = share;

  const canUseShareSheet = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const shareLabel = preparing
    ? words.updating
    : canUseShareSheet
      ? words.sendAny
      : words.send;

  const fullShareUrl = shareResult && typeof window !== "undefined"
    ? `${window.location.origin}${shareResult.url}`
    : "";
  const whatsappUrl = fullShareUrl
    ? `https://wa.me/?text=${encodeURIComponent(`${words.message}: ${fullShareUrl}`)}`
    : "";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={words.whose}>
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
          aria-label={words.customName}
          placeholder={words.namePlaceholder}
          value={customPerson}
          onChange={(event) => typePerson(event.target.value)}
          className="rounded-xl border border-hairline bg-page px-3 py-2 text-body"
        />
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={preparing} onClick={() => void send()}>
          {shareLabel}
        </Button>
        {readyMode === "combined" && (
          <a
            href={`/api/scan/${id}/share?person=${encodeURIComponent(effectivePerson)}&download=1`}
            download="nuskha-prescription.m4a"
            className="inline-flex items-center rounded-xl border border-hairline bg-page px-4 py-2 text-label font-medium"
          >
            {words.download}
          </a>
        )}
      </div>
      {shareResult && (
        <div className="rounded-xl bg-page p-3 text-label">
          <p>
            {words.linkReady}{" "}
            <a href={shareResult.url} target="_blank" rel="noreferrer" className="underline">
              {fullShareUrl}
            </a>
          </p>
          {whatsappUrl && (
            <p className="mt-2">
              <a href={whatsappUrl} target="_blank" rel="noreferrer" className="font-semibold underline">
                {words.openWhatsApp}
              </a>
            </p>
          )}
        </div>
      )}
      {readyMode === "separate" && separateClips.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl bg-page p-3 text-label">
          <p>{words.separate}</p>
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
        {words.note}
      </p>
    </div>
  );
}
