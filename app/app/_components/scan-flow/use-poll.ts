// Asks the server how the reading is going, until there is an answer.
import { useEffect } from "react";
import { getSavedPrescription } from "@/lib/saved/device-store";
import { TEXT } from "@/lib/text";
import * as api from "../scan-api";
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
};

/** After a reload the server may be out of reach: the phone's copy stands in, as from the saved list. */
function openKeptCopy({ id }: api.Scan, cause: unknown, { show, fallBack }: Pick<Poll, "show" | "fallBack">) {
  const kept = getSavedPrescription(id);
  if (kept) show({ offlineOpened: true, status: "ready", summary: kept.summary });
  fallBack(kept, cause, TEXT.app.scanUnavailable);
}

export function useScanPoll({ scan, offlineOpened, restart, show, explain, fallBack }: Poll) {
  useEffect(() => {
    if (!scan || offlineOpened) return;
    const current = scan;
    let active = true;

    async function run() {
      while (active) {
        try {
          const result = await api.fetchScan(current);
          if (!active) return;
          const { status, summary, timedOut } = result;
          show({ status, summary, timedOut });

          if (status === "ready") return void (await explain(current));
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
  }, [scan, offlineOpened, restart, show, explain, fallBack]);
}
