// Family audio for one prescription: built in the background, then shared (phase 7).
import { useEffect, useMemo, useState } from "react";
import { getSavedPrescription } from "@/lib/saved/device-store";
import { TEXT } from "@/lib/text";
import { silentWav } from "../../_audio/silent-clip";
import type { Scan } from "../scan-api";
import {
  buildAudio,
  createLink,
  sampleAudio,
  SAMPLE_LINK,
  shareableFile,
  type FamilyAudio,
} from "./family-audio";

export const PERSON_PRESETS = ["Mom", "Dad", "Me", "Other"] as const;

/** A typed name is asked for once typing pauses, not at every letter. */
const TYPING_PAUSE_MS = 600;

// The last build of each prescription, so that coming back to the screen does not build it again.
const built = new Map<string, FamilyAudio>();

// Builds under way, so that asking again while one runs does not start another.
const building = new Map<string, Promise<FamilyAudio>>();

function buildOnce(scan: Scan, person: string): Promise<FamilyAudio> {
  const key = `${scan.id}\n${person}`;
  const running = building.get(key) ?? buildAudio(scan, person).finally(() => building.delete(key));
  building.set(key, running);
  return running;
}

/** Drops the audio held for a deleted prescription, or for all of them. */
export function forgetFamilyAudio(id?: string) {
  if (id === undefined) built.clear();
  else built.delete(id);
  for (const key of [...building.keys()]) {
    if (id === undefined || key.startsWith(`${id}\n`)) building.delete(key);
  }
}

function useSettled(value: string, pause: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), pause);
    return () => window.clearTimeout(timer);
  }, [value, pause]);
  return settled;
}

/**
 * The chosen person, or "" before the user has chosen: it is never guessed.
 * A sample starts with its own.
 */
function usePerson(id: string | undefined, sample: string | null, onPerson: (id: string, person: string) => void) {
  const [initial] = useState(() => (id ? (getSavedPrescription(id)?.person ?? "") : (sample ?? "")));
  const isPreset = (name: string) => PERSON_PRESETS.some((preset) => preset === name);
  const [preset, setPreset] = useState(initial && !isPreset(initial) ? "Other" : initial);
  const [customName, setCustomName] = useState(isPreset(initial) ? "" : initial);
  const person = preset === "Other" ? customName.trim() || "Other" : preset;

  return {
    preset,
    customName,
    person,
    selectPreset(next: string) {
      setPreset(next);
      if (id) onPerson(id, next === "Other" ? customName.trim() || "Other" : next);
    },
    typeName(name: string) {
      setCustomName(name);
      if (id) onPerson(id, name.trim() || "Other");
    },
  };
}

type Asked = {
  scan: Scan | null;
  person: string;
  /** Names one try for one person, so that a failure shows for that try only. */
  request: string;
  onFail: (request: string) => void;
};

/** Builds the audio once `wanted` has caught up with the chosen person. */
function useBuiltAudio({ scan, person, request, onFail, wanted }: Asked & { wanted: string }) {
  const id = scan?.id;
  const secret = scan?.secret;
  const [audio, setAudio] = useState(() => (id ? built.get(id) : undefined));

  useEffect(() => {
    if (!id || !secret || wanted !== person || audio?.person === wanted) return;
    let active = true;
    buildOnce({ id, secret }, wanted).then(
      (next) => {
        if (!active) return;
        built.set(id, next);
        setAudio(next);
      },
      () => active && onFail(request),
    );
    return () => {
      active = false;
    };
  }, [id, secret, wanted, person, audio, request, onFail]);

  return audio;
}

/** A link for this person, made only while `needed`. */
function useShareLink({ scan, person, request, onFail, needed }: Asked & { needed: boolean }) {
  const id = scan?.id;
  const secret = scan?.secret;
  const [link, setLink] = useState<{ person: string; url: string }>();

  useEffect(() => {
    if (!id || !secret || !needed || link?.person === person) return;
    let active = true;
    createLink({ id, secret }, person).then(
      (next) => active && setLink({ person, url: next }),
      () => active && onFail(request),
    );
    return () => {
      active = false;
    };
  }, [id, secret, needed, person, link, request, onFail]);

  return link?.person === person ? link.url : null;
}

/** The share sheet with the link, or WhatsApp where there is no sheet. */
function sendLink(path: string) {
  const fullUrl = `${window.location.origin}${path}`;
  if (typeof navigator.share !== "function") {
    window.open(whatsAppUrl(fullUrl), "_blank", "noopener");
    return;
  }
  // A cancelled or refused share leaves the link on the sheet.
  navigator.share({ title: TEXT.share.sheetTitle, text: TEXT.share.message, url: fullUrl }).catch(() => {});
}

type Sending = {
  file: File | null;
  url: string | null;
  /** The share sheet turned this audio's file down. */
  fileRefused: boolean;
  onRefused: () => void;
};

/** Hands over the file where the phone takes one, else the link. */
function useSend({ file, url, fileRefused, onRefused }: Sending) {
  const [sentUrl, setSentUrl] = useState<string>();

  /** Nothing is awaited before the share sheet, or the phone would block it. */
  function send() {
    if (file) {
      navigator.share({ files: [file], title: TEXT.share.sheetTitle }).catch((error: unknown) => {
        const cancelled = error instanceof DOMException && error.name === "AbortError";
        if (!cancelled) onRefused();
      });
      return;
    }
    if (!url) return;
    setSentUrl(url);
    sendLink(url);
  }

  return {
    canSend: file !== null || url !== null,
    /** The link sent or to be sent for this person, to copy or to send again (R7.13). */
    sentUrl: url && (fileRefused || sentUrl === url) ? url : null,
    send,
  };
}

/**
 * The audio is made before Send is tapped, so that the tap opens the share sheet
 * at once (R7.9, R7.11). A phone that shares files is given the M4A itself; any
 * other gets a link, made once the sheet is open.
 * `scan` is null for sample data, which has sample audio and a sample link.
 */
export function useFamilyShare(
  scan: Scan | null,
  sample: string | null,
  open: boolean,
  onPerson: (id: string, person: string) => void,
) {
  const choice = usePerson(scan?.id, sample, onPerson);
  const { person } = choice;
  const wanted = useSettled(person, choice.preset === "Other" ? TYPING_PAUSE_MS : 0);
  const [attempt, setAttempt] = useState(0);
  const [failedRequest, setFailedRequest] = useState<string>();
  // Audio whose file the share sheet turned down: it goes as a link instead.
  const [refused, setRefused] = useState<FamilyAudio>();
  const asked: Asked = { scan, person, request: `${person}\n${attempt}`, onFail: setFailedRequest };

  const audio = useBuiltAudio({ ...asked, wanted });
  const example = useMemo(() => (scan ? null : sampleAudio(silentWav())), [scan]);
  const ready = example ?? (audio?.person === person ? audio : null);
  const fileRefused = ready !== null && ready === refused;
  const file = useMemo(() => (ready && ready !== refused ? shareableFile(ready) : null), [ready, refused]);
  // A link is needed on an open sheet, once there is audio that cannot go as a file.
  const made = useShareLink({ ...asked, needed: open && ready !== null && !file });
  const url = example ? SAMPLE_LINK : made;
  const sending = useSend({ file, url, fileRefused, onRefused: () => setRefused(ready ?? undefined) });

  return {
    ...choice,
    ...sending,
    audio: ready,
    failed: failedRequest === asked.request,
    retry: () => setAttempt((count) => count + 1),
  };
}

export const whatsAppUrl = (link: string) =>
  `https://wa.me/?text=${encodeURIComponent(`${TEXT.share.message}: ${link}`)}`;

export type FamilyShare = ReturnType<typeof useFamilyShare>;
