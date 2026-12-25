"use client";

import { useEffect, useRef } from "react";
import { navigate } from "../_nav/navigation";
import { installSnoozed, useInstall } from "../_store/install";

/**
 * Offers to install once a prescription has been finished (R8.13). `ready` says
 * the patient is on Home with one behind them, so the offer never covers a
 * result being read. Once a visit, so that Back does not bring it straight back.
 */
export function useInstallOffer(ready: boolean) {
  const { installed, ios, canPrompt } = useInstall();
  const offered = useRef(false);
  // Only where it can be followed: a prompt to open, or the iPhone's steps.
  const possible = !installed && (ios || canPrompt);

  useEffect(() => {
    if (!ready || !possible || offered.current || installSnoozed()) return;
    offered.current = true;
    navigate("install");
  }, [ready, possible]);
}
