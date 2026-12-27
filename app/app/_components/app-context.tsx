"use client";

import { createContext, useContext } from "react";
import type { Entry } from "../_nav/screens";
import type { ConversationResponse } from "./scan-api";
import type { ScanFlow } from "./use-scan-flow";

export type AppContextValue = {
  entry: Entry;
  flow: ScanFlow;
  isSignedIn?: boolean;
  initialConversation?: ConversationResponse | null;
  /** Whether the agent answers questions (NUSKHA_AGENT). */
  agentEnabled?: boolean;
};

export const AppContext = createContext<AppContextValue | null>(null);

/** The screen's history entry and the prescription being read. */
export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp is used outside <App>");
  return value;
}
