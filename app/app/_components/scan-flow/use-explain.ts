// The explanation of the open prescription, and what stands in when it cannot be had.
import { startTransition, useCallback, useEffect, useRef, type RefObject } from "react";
import type { Language } from "@/lib/records";
import {
  getSavedPrescription,
  markSavedOutdated,
  needsExplaining,
  type DeviceSavedPrescription,
} from "@/lib/saved/device-store";
import { TEXT } from "@/lib/text";
import { keepAudio } from "../../_audio/saved-audio";
import { stoppedOffline } from "../../_nav/navigation";
import { savedLanguage } from "../../_store/language";
import { PACES, savedSpeed } from "../../_store/speed";
import { forgetPrescription } from "../forget-prescription";
import * as api from "../scan-api";
import { explanationOf, keepOnDevice } from "./device-copy";
import type { ScanView, Show } from "./view";

export type FallBack = (kept: DeviceSavedPrescription | null, cause: unknown, message: string) => void;

export type Explain = (
  scan: api.Scan,
  overrideLanguage?: Language,
  options?: { inline?: boolean },
) => Promise<void>;

type Needs = {
  show: Show;
  /** Goes up on "new prescription", so late answers about the old one are dropped. */
  generationRef: RefObject<number>;
  onSaved: (items: DeviceSavedPrescription[]) => void;
};

/** The server did not deliver, so the phone's copy will have to do. */
function useFallBack(show: Show): FallBack {
  return useCallback((kept, cause, message) => {
    // An outdated copy is never shown in the language it was changed from (R3.17).
    if (kept && !needsExplaining(kept, savedLanguage())) show({ explanation: explanationOf(kept) });
    else if (kept && api.isOutOfReach(cause)) show({ savedIn: kept.language });
    else show({ error: message });
  }, [show]);
}

export function useExplain({ show, generationRef, onSaved }: Needs) {
  const fallBack = useFallBack(show);

  const explain: Explain = useCallback(async (current, overrideLanguage, options) => {
    const asked = generationRef.current;
    const wanted = () => generationRef.current === asked;
    const inline = options?.inline === true;
    const language = overrideLanguage ?? savedLanguage();
    if (inline) show({ translatingTo: language, translateError: null, error: null, savedIn: null });
    else show({ error: null, savedIn: null });
    let kept = getSavedPrescription(current.id);
    if (kept && kept.language !== language) {
      // Nothing made in the other language may be shown, played or asked about again (R3.17).
      onSaved(markSavedOutdated(current.id));
      kept = { ...kept, outdated: true };
      forgetPrescription(current.id);
    }
    try {
      const result = await api.fetchExplanation(current, language, wanted);
      if (!result || !wanted()) return;
      onSaved(keepOnDevice(current, result));
      if (!inline) show({ recording: true });
      // The speed chosen now is the one the saved copy plays at without a connection.
      const pace = PACES[savedSpeed()];
      const summary = await api.recordSummary(current, pace, wanted);
      // Not waited for, and not stopped by leaving: it is for the saved copy.
      void keepAudio(current, result, pace, summary, { stopOnFailure: true });
      if (wanted()) {
        show({
          explanation: result,
          recording: false,
          translatingTo: null,
          translateError: null,
        });
      }
    } catch (cause) {
      if (!wanted()) return;
      if (inline) {
        show({
          translatingTo: null,
          translateError: { language, message: TEXT.app.retryExplanation },
        });
      } else {
        fallBack(kept, cause, TEXT.app.retryExplanation);
      }
    }
  }, [show, generationRef, onSaved, fallBack]);

  return { explain, fallBack };
}

type Again = {
  chosenLanguage: Language | null | undefined;
  scan: api.Scan | null;
  view: ScanView;
  show: Show;
  generationRef: RefObject<number>;
  explain: Explain;
};

/** A new language has the open prescription explained again, from what was read (R3.17). */
export function useExplainAgain({ chosenLanguage, scan, view, show, generationRef, explain }: Again) {
  const lastLanguage = useRef(chosenLanguage);
  const { status, explanation } = view;

  useEffect(() => {
    const before = lastLanguage.current;
    lastLanguage.current = chosenLanguage;
    // Undefined while the phone is still being asked, which is not a change.
    if (before === undefined || !chosenLanguage || chosenLanguage === before) return;
    // Still being read: it will be explained in the new language when it gets there.
    if (!scan || status !== "ready" || explanation?.language === chosenLanguage) return;
    generationRef.current += 1;
    // Says so when there is no connection (R8.17). It is still asked for, so
    // that nothing in the old language stays on screen (R3.17).
    stoppedOffline();
    startTransition(() => {
      void explain(scan, chosenLanguage, { inline: true });
    });
  }, [chosenLanguage, scan, status, explanation, show, generationRef, explain]);
}
