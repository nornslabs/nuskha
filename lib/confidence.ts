export type ConfidenceGate = 'ok' | 'confirm' | 'not-stated';

// TODO: Apply thresholds: >=0.6 ok, 0.4–0.6 confirm, <0.4 not stated.
export function confidenceGate(_confidence: number): ConfidenceGate {
  throw new Error('TODO: implement confidence gate');
}
