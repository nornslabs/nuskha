export type Frequency = string;
export type Timing = string;
export type Duration = string;
export type NormalisedInstruction = { frequency?: Frequency; timing?: Timing; duration?: Duration };

// TODO: Map free text to the supported instruction enums.
export function normalise(_text: string): NormalisedInstruction {
  throw new Error('TODO: implement instruction normalisation');
}
