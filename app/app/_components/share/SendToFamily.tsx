"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/design/Button";
import { BUTTON_BASE, BUTTON_VARIANTS } from "@/components/design/button-styles";
import { ChoiceChips } from "@/components/design/ChoiceChips";
import { Icon } from "@/components/design/Icon";
import { DOWNLOAD, SEND_PLANE } from "@/components/design/icons";
import { classNames } from "@/lib/design/class-names";
import type { Language, Medicine } from "@/lib/records";
import { buildFamilyIntro } from "@/lib/share/intro";
import { TEXT } from "@/lib/text";
import type { AudioClip, FamilyAudio } from "./family-audio";
import { FamilyPlayer } from "./FamilyPlayer";
import { PERSON_PRESETS, whatsAppUrl, type FamilyShare } from "./use-family-share";

const words = TEXT.share;

const PEOPLE = PERSON_PRESETS.map((value) => ({
  value,
  label: words.people[value.toLowerCase() as keyof typeof words.people],
}));

const LINK_BUTTON = classNames(BUTTON_BASE, BUTTON_VARIANTS.text, "text-body min-h-13 gap-2 px-6 py-2");

/** An address for a file already on the phone, so that saving it needs no request. */
function useBlobUrl(blob: Blob | undefined) {
  const [held, setHeld] = useState<{ blob: Blob; url: string }>();

  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address lives as long as the effect
    setHeld({ blob, url });
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  return held && held.blob === blob ? held.url : null;
}

function SaveLink({ clip, filename, label }: { clip?: AudioClip; filename: string; label: string }) {
  const url = useBlobUrl(clip?.blob);
  const content = (
    <>
      <Icon d={DOWNLOAD} />
      {label}
    </>
  );

  if (!url) return <Button variant="text" disabled>{content}</Button>;
  return (
    <a href={url} download={filename} className={LINK_BUTTON}>
      {content}
    </a>
  );
}

const extension = (blob: Blob) => (blob.type === "audio/mp4" ? "m4a" : "wav");

/** One joined file to save, or each clip when they could not be joined (R7.14, R7.15). */
function Downloads({ audio }: { audio: FamilyAudio | null }) {
  if (!audio || audio.combined) {
    const clip = audio?.clips[0];
    const filename = `nuskha-prescription.${clip ? extension(clip.blob) : "m4a"}`;
    return <SaveLink clip={clip} filename={filename} label={words.download} />;
  }
  return (
    <div className="flex flex-col">
      <p className="text-label">{words.separate}</p>
      {audio.clips.map((clip, i) => (
        <SaveLink
          key={`${clip.label}-${i}`}
          clip={clip}
          filename={`nuskha-clip-${i + 1}.${extension(clip.blob)}`}
          label={words.downloadClip(clip.label)}
        />
      ))}
    </div>
  );
}

/** The link once sent: to copy, or to send by WhatsApp where there is no share sheet (R7.13). */
function SentLink({ path }: { path: string }) {
  const url = `${window.location.origin}${path}`;

  return (
    <div className="text-label wrap-anywhere">
      <p>
        {words.linkReady}{" "}
        <a href={path} target="_blank" rel="noreferrer" className="underline">
          {url}
        </a>
      </p>
      <a href={whatsAppUrl(url)} target="_blank" rel="noreferrer" className="font-semibold underline">
        {words.openWhatsApp}
      </a>
    </div>
  );
}

type SendToFamilyProps = {
  share: FamilyShare;
  medicines: readonly Medicine[];
  language: Language;
};

/** What goes in the "Send to family" sheet: whose, listen first, then send or save. */
export function SendToFamily({ share, medicines, language }: SendToFamilyProps) {
  // The words the audio begins with (S5).
  const spoken = [
    buildFamilyIntro(share.person || null, medicines.length, language),
    ...medicines.map(({ spokenSentence }) => spokenSentence).filter(Boolean),
  ].join(" ");
  const canUseShareSheet = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const sendLabel = share.canSend ? (canUseShareSheet ? words.sendAny : words.send) : words.updating;

  return (
    <div className="flex flex-col gap-3">
      <ChoiceChips label={words.whose} options={PEOPLE} value={share.preset} onChange={share.selectPreset} />
      {share.preset === "Other" && (
        <input
          type="text"
          aria-label={words.customName}
          placeholder={words.namePlaceholder}
          maxLength={40}
          value={share.customName}
          onChange={(event) => share.typeName(event.target.value)}
          className="text-body rounded-2xl border border-hairline bg-card px-4 py-3"
        />
      )}
      <FamilyPlayer audio={share.audio} />
      <p lang={language.slice(0, 2)} className="line-clamp-3 wrap-anywhere">
        {words.quote(spoken)}
      </p>
      <p className="text-label text-ink-secondary">{words.privacy}</p>
      {share.failed && (
        <>
          <p role="status" className="text-label">{words.failed}</p>
          <Button variant="white" onClick={share.retry}>{words.retry}</Button>
        </>
      )}
      <Button disabled={!share.canSend} onClick={share.send}>
        <Icon d={SEND_PLANE} />
        {share.failed ? words.send : sendLabel}
      </Button>
      <Downloads audio={share.audio} />
      {share.sentUrl && <SentLink path={share.sentUrl} />}
    </div>
  );
}
