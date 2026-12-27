// Asks the server how the reading is going, until there is an answer.
import { useEffect } from "react";
import { getSavedPrescription, type DeviceSavedPrescription } from "@/lib/saved/device-store";
import { TEXT } from "@/lib/text";
import { hydrateTurns } from "../../_store/conversation";
import { savedLanguage } from "../../_store/language";
import * as api from "../scan-api";
import { keepOnDevice } from "./device-copy";
import type { Explain, FallBack } from "./use-explain";
import type { Show } from "./view";

type Poll = {
  scan: api.Scan | null;
  offlineOpened: boolean;
  /** Goes up to ask again after polling stopped. */
  restart: number;
  show: Show;
  explain: Explain;
  fallBack: FallBack;
  onSaved: (items: DeviceSavedPrescription[]) => void;
  onConversationId?: (scanId: string, conversationId: string) => void;
};

/** After a reload the server may be out of reach: the phone's copy stands in, as from the saved list. */
function openKeptCopy({ id }: api.Scan, cause: unknown, { show, fallBack }: Pick<Poll, "show" | "fallBack">) {
  const kept = getSavedPrescription(id);
  if (kept) show({ offlineOpened: true, status: "ready", summary: kept.summary });
  fallBack(kept, cause, TEXT.app.scanUnavailable);
}

export function useScanPoll({ scan, offlineOpened, restart, show, explain, fallBack, onSaved, onConversationId }: Poll) {
  const scanId = scan?.id ?? null;
  const scanSecret = scan?.secret ?? "";
  const scanConversationId = scan?.conversationId ?? null;
  const scanHydrated = Boolean(scan?.hydrated);

  useEffect(() => {
    if (!scanId || offlineOpened || scanHydrated) return;
    const current: api.Scan = { id: scanId, secret: scanSecret, conversationId: scanConversationId };
    let active = true;

    async function run() {
      while (active) {
        try {
          const result = await api.fetchScan(current);
          if (!active) return;
          if (result.conversationId) {
            api.saveConversationId(result.conversationId);
            onConversationId?.(current.id, result.conversationId);
          }
          const { status, summary, timedOut, explanation, turns, pages } = result;

          if (status === "ready") {
            const language = savedLanguage();
            const targetLanguage =
              language === "en-IN" && result.language && result.language !== "en-IN"
                ? result.language
                : language;
            if (turns) {
              hydrateTurns(current.id, turns, explanation?.language ?? targetLanguage ?? "en-IN");
            }
            if (explanation && (!targetLanguage || explanation.language === targetLanguage)) {
              onSaved(keepOnDevice(current, explanation));
              show({ status, summary, timedOut, explanation, pages: pages ?? [], error: null, savedIn: null, recording: false });
              return;
            }
            show({ status, summary, timedOut, pages: pages ?? [] });
            return void (await explain(current, targetLanguage));
          }
          show({ status, summary, timedOut, pages: pages ?? [] });
          if (status === "rejected" || status === "failed" || timedOut) return;
          await api.wait(2_000);
        } catch (cause) {
          if (active) openKeptCopy(current, cause, { show, fallBack });
          return;
        }
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, [scanId, scanSecret, scanHydrated, offlineOpened, restart, show, explain, fallBack, onSaved, onConversationId]);
}
