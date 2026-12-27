// Whether an answer rests on the paper: decided here, for a new answer, a saved one and a reopened one.
import type { AnswerKind, AnswerPart } from "@/lib/records";

/** The app's own sentences do not, unless a part before them does. */
const RESTS_ON_ITS_PARTS: readonly AnswerKind[] = ["consult", "no_info", "off_topic"];

const restsOnItsParts = (kind: AnswerKind | undefined) => kind !== undefined && RESTS_ON_ITS_PARTS.includes(kind);

export const isGrounded = ({ kind, parts = [] }: { kind: AnswerKind; parts?: readonly AnswerPart[] }): boolean =>
  restsOnItsParts(kind) ? parts.length > 0 : kind !== "refusal";

/** "Your prescription does not say this". A refusal saved by V1 has no kind of its own. */
export const isRefusal = ({ kind, grounded }: { kind?: AnswerKind; grounded?: boolean }): boolean =>
  grounded === false && !restsOnItsParts(kind);
