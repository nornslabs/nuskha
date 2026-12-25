export type ConfidenceState = 'ok' | 'check' | 'missing';

// TODO: Apply thresholds: >=0.6 ok, 0.4 up to 0.6 check, below 0.4 or empty missing.
export function confidenceState(_confidence: number): ConfidenceState {
  throw new Error('TODO: implement confidence state');
}
