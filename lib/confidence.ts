export type ConfidenceState = "ok" | "check" | "missing";

export function confidenceState(confidence: number | null | undefined): ConfidenceState {
  if (confidence === null || confidence === undefined || !Number.isFinite(confidence) || confidence < 0.4) {
    return "missing";
  }
  return confidence >= 0.6 ? "ok" : "check";
}
