# 12. Agent and memory (V2)

**Issue:** [#189](https://github.com/nornslabs/nuskha/issues/189)

## What it adds

When `NUSKHA_AGENT=1`, the chat runs an agent loop (`lib/agent/`) with a 12-second budget and a code-enforced safety check (`checkReply`) before any text is shown or spoken. When `NUSKHA_AGENT` is off, or when the agent times out or fails, the V1 path (`answerFromPaper`) answers instead.

Explanations, "Play all", family audio, and calls continue to use only the prescription.

## Tools & Sources

- **From your prescription** (`source: "prescription"`): Deterministic wording from the prescription record (`paperParts`).
- **General information** (`source: "general"`): `lookup_medicine` queries openFDA (`/drug/label.json`, cached in `medicine_info`, behind `getServices().medicineInfo`) for medicines on the current prescription only. Dosage, dosage table, and overdose fields never reach the model. Doses and personal diagnosis phrases are rejected.
- **From your history** (`source: "memory"`):
  - `get_prescription` and `compare_prescriptions` compare with an older prescription for the same `(user_id, person)` (asking who it is for if `person` is missing), reporting missing medicines as `"not on the new paper"` (never `"stopped"`) and unclear fields as unclear.
  - Opt-in semantic memory (`memory_facts`, off by default) and episodic memory (`memory_episodes`, idle chats >= 30m) are scoped by `(user_id, person)` with RLS, and can be viewed or deleted in Settings or via `/api/memory`.
- **Action buttons** (`offer_action`): Shows a button for `"send_to_family"` or `"set_reminder"` without sending, calling, or scheduling anything.

## Safety tests

Safety cases 11–18 in `eval/safety-cases.md` and `tests/safety/agent.test.ts` verify dose blocking, substitute refusal, not-found handling, cross-user/cross-person isolation, prompt-injection resistance, allergy phrasing in Hindi/Tamil, and complete deletion.
