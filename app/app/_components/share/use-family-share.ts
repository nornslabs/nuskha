// Family audio for one prescription: built in the background, then shared (phase 7).
import { useEffect, useMemo, useState } from "react";
import { TEXT } from "@/lib/text";
import { silentWav } from "../../_audio/silent-clip";
import type { Scan } from "../scan-api";
import { buildAudio, familyFile, sampleAudio, type FamilyAudio } from "./family-audio";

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

type Choice = { preset: string; customName: string };

/** `typing` while a name is being typed, so that it is not sent letter by letter. */
type OnPerson = (id: string, person: string, typing: boolean) => void;

const isPreset = (name: string) => PERSON_PRESETS.some((preset) => preset === name);

const choiceOf = (name: string): Choice =>
  !name || isPreset(name) ? { preset: name, customName: "" } : { preset: "Other", customName: name };

/**
 * The chosen person, or "" before the user has chosen: it is never guessed.
 * Until something is chosen here it follows `saved`, which may arrive late.
 */
function usePerson(id: string | undefined, saved: string | null, onPerson: OnPerson) {
  const [chosen, setChosen] = useState<Choice | null>(null);
  const { preset, customName } = chosen ?? choiceOf(saved ?? "");
  const person = preset === "Other" ? customName.trim() || "Other" : preset;

  return {
    preset,
    customName,
    person,
    selectPreset(next: string) {
      setChosen({ preset: next, customName });
      if (id) onPerson(id, next === "Other" ? customName.trim() || "Other" : next, false);
    },
    typeName(name: string) {
      setChosen({ preset, customName: name });
      if (id) onPerson(id, name.trim() || "Other", true);
    },
  };
}

type Asked = {
  scan: Scan | null;
  person: string;
  /** Names one try for one person, so that a failure shows for that try only. */
  request: string;
  onFail: (request: string) => void;
  /** The person once typing has paused. */
  wanted: string;
};

/** Builds the audio once `wanted` has caught up with the chosen person. */
function useBuiltAudio({ scan, person, request, onFail, wanted }: Asked) {
  const id = scan?.id;
  const secret = scan?.secret;
  const [audio, setAudio] = useState(() => (id ? built.get(id) : undefined));

  useEffect(() => {
    if (!id || wanted !== person || audio?.person === wanted) return;
    let active = true;
    buildOnce({ id, secret: secret ?? "" }, wanted).then(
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

/** Hands the audio file itself to the share sheet, or says why it cannot. */
function useSend(audio: FamilyAudio | null) {
  // Said about one recording, so it goes when the person changes.
  const [notice, setNotice] = useState<{ audio: FamilyAudio; text: string }>();
  const file = useMemo(() => (audio ? familyFile(audio) : null), [audio]);

  /** Nothing is awaited before the share sheet, or the phone would block it. */
  function send() {
    if (!audio) return;
    setNotice(undefined);
    if (typeof navigator.share !== "function") return setNotice({ audio, text: TEXT.share.needsHttps });
    const refuse = () => setNotice({ audio, text: TEXT.share.refused });
    if (!file) return refuse();
    navigator.share({ files: [file], title: TEXT.share.sheetTitle }).catch((error: unknown) => {
      const cancelled = error instanceof DOMException && error.name === "AbortError";
      if (!cancelled) refuse();
    });
  }

  return {
    canSend: audio !== null,
    notice: notice && notice.audio === audio ? notice.text : null,
    send,
  };
}

/**
 * The audio is made before Send is tapped, so that the tap opens the share sheet
 * at once with the file itself (R7.9, R7.11). No link is made.
 * `scan` is null for sample data, which has sample audio. `saved` is who it is
 * already for.
 */
export function useFamilyShare(
  scan: Scan | null,
  saved: string | null,
  onPerson: OnPerson,
) {
  const choice = usePerson(scan?.id, saved, onPerson);
  const { person } = choice;
  const wanted = useSettled(person, choice.preset === "Other" ? TYPING_PAUSE_MS : 0);
  const [attempt, setAttempt] = useState(0);
  const [failedRequest, setFailedRequest] = useState<string>();
  const request = `${person}\n${attempt}`;

  const audio = useBuiltAudio({ scan, person, request, onFail: setFailedRequest, wanted });
  const example = useMemo(() => (scan ? null : sampleAudio(silentWav())), [scan]);
  const ready = example ?? (audio?.person === person ? audio : null);
  const sending = useSend(ready);

  return {
    ...choice,
    ...sending,
    audio: ready,
    failed: failedRequest === request,
    retry: () => setAttempt((count) => count + 1),
  };
}

export type FamilyShare = ReturnType<typeof useFamilyShare>;
