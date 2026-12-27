# 0. Product rules

**Issue:** [#1](https://github.com/nornslabs/nuskha/issues/1)

## Problem Statement

A patient in India is handed a prescription in English shorthand such as `1-0-1 PC x 30 days`. They may be 55 or older, read slowly, use one Indian language and a mid-range Android phone. A family member in another city wants to keep track of the medicines.

## Solution

The patient photographs the prescription. Nuskha says, in their language, what to take, when and for how long. They can ask questions and send the explanation to family. This issue holds the rules every phase follows; if a phase spec disagrees with it, this issue wins.

## User Stories

1. As a patient, I want my prescription explained in my own language, so that I know what to take, when and for how long.
2. As a patient, I want to hear the explanation, so that I do not depend on reading.
3. As a patient, I want to be told when something is unclear, so that I never act on a guess.
4. As a patient, I want only what is on my paper, so that nothing invented reaches me.
5. As a family member, I want to hear exactly what the patient heard, so that I can help them.
6. As a patient, I want my photo and data removed, so that my health stays private.

## Implementation Decisions

### Safety rules
- **S1. Never guess.** An unclear value (written, but not read with confidence) is stated as such. How often and how many days are also stated when not written; any other detail that is not on the paper is left out.
- **S2. Only the paper (or labelled sources in V2 chat).** Explanations, "Play all", family audio, and calls use only the prescription. In chat with `NUSKHA_AGENT=1`, answers may also use openFDA general medicine information (labelled "General information") or the person's own saved history (labelled "From your history").
- **S3. No advice.** Never suggest starting, stopping, doubling or swapping a medicine.
- **S4. No purpose on the paper.** Explanations, "Play all", family audio, and calls do not say what a medicine is for unless the paper says it. With `NUSKHA_AGENT=1`, chat may answer general purpose/side-effect questions from openFDA, labelled "General information" and with no doses.
- **S5. Same words twice.** Text and audio come from one sentence.
- **S6. Safety line.** Shown on home, chat and privacy screens; spoken at the end of "Play all", the family audio and every call:
  > This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.
- **S7. Refuse or consult clearly.** When the answer is not on the paper (V1) or no source supports it, say:
  > Your prescription does not say this. Please ask your pharmacist.
  When the patient asks for advice (changing, stopping, or picking a medicine) in V2 chat, say:
  > I can't advise on that. Please consult your pharmacist.

### Confidence
Scores are not probabilities and are never shown as percentages.

| Confidence | State | On screen | Spoken |
|---|---|---|---|
| 0.6 or more | `ok` | Normal | Normal |
| 0.4 up to 0.6 | `check` | "Please confirm" | "This part is a little unclear. Please confirm with your pharmacist." |
| Below 0.4, or empty | `missing` | "Not clear" / "Not written" | "The prescription does not clearly say this." |

### Morning, noon and night boxes

| Written | Show |
|---|---|
| `1-0-1`, `0-0-1` and similar | Three boxes, filled as written |
| `HS`, bedtime | Night only |
| `OD`, `BD`, `TDS`, "twice daily" | "2 times a day" as text, no boxes (the paper gives no times) |
| `SOS`, "if needed" | "Only when needed", no boxes, no daily count |
| `every 8 hours`, `daily`, `3 times a day` | The count as text, no boxes |
| Four-part patterns, alternate days, anything else | The written text, marked `check` |

### Words we use
- **Prescription:** the paper, and its saved result in the app.
- **Medicine:** one line on the prescription.
- **Clip:** one audio recording, for one medicine or one answer.
- **Gate:** the check that a photo is really a prescription.
- **Grounded:** answered from the prescription.
- **Person:** who it is for (Mom, Dad, Me, Other). Chosen by the user, never read from the paper.

### Data shapes
- **Prescription:** id, created time, person, language, status, medicines, summary, safety line, messages, "not sure this is a prescription" flag.
- **Medicine:** name, generic name, strength, form, dose, frequency as written, times per day, boxes (three numbers or empty), when-needed flag, food timing, days, other instructions, original line, spoken sentence, clip. Every field from the paper has a value and a state.
- **Message:** sender, text, whether spoken, whether grounded, original line, clip.

### Languages
Eleven, because every one must be both readable and hearable: English `en-IN` (`ishita_en_medical`), Hindi `hi-IN` (`ritu_hi_medical`), Bengali `bn-IN` (`roopa_bn_conversational`), Marathi `mr-IN` (`ishita_mr_conversational`), Tamil `ta-IN` (`gokul_ta_narration`), Telugu `te-IN` (`kavitha_te_conversation`), Kannada `kn-IN` (`chaitra_kn_conversation`), Gujarati `gu-IN` (`pooja_gu_conversational`), Punjabi `pa-IN` (`anand_pa_conversation`), Malayalam `ml-IN` and Odia `od-IN` (voice to be checked).

A speaker of each language approves its voice. For Malayalam and Odia, find a v4 Flash voice in Sarvam's catalogue, else use `bulbul:v4-flash`. The three demo languages are English, Hindi and Tamil. App labels are English for now and live in one place for later translation; explanations, answers and audio use the chosen language.

### Privacy
- **P1.** The photo is deleted within 24 hours.
- **P2.** A shared audio link stops working after 48 hours and never shows the photo or text.
- **P3.** Prescription ids are long and random; reading or deleting one also needs a secret kept on that device.
- **P4.** Logs hold ids, timings and error codes only.
- **P5.** The Sarvam key stays on the server.
- **P6.** Real prescriptions never go into the public repo.

### Defaults in force
Language names also show in their own script. The Voice/Text switch lives in Settings only. Saved prescriptions stay until deleted, on the device and the server; only the photo goes after 24 hours. Typing is allowed alongside voice.

### Open spec changes (post-hackathon hardening)
These approved changes update earlier defaults above and are tracked in the owning phase specs and GitHub issues:
- **Accounts and persistence (updates Out of Scope / P3):** Move from anonymous browser sessions and `localStorage` to Supabase Auth (email OTP, no password), cookie-based `@supabase/ssr` sessions, user-owned `conversations` / `prescriptions` / `scan_turns` / `call_attempts` / `prefs` / `reminders` rows protected by RLS (`auth.uid() = user_id`), and DB-backed language / answer-mode preferences (`prefs`).
- **Scheduled reminder calls (updates `09-calling.md`):** Replace the primary manual "Call me" action with a daily `reminders` schedule (`time_of_day`, `timezone`, `enabled`), triggered by `GET /api/cron/reminders` every 5 minutes, keeping a small "Call now" link for testing. Negative answers (`no`, `no_not_yet`, `no_stopped`, `stopped`) or a mentioned side effect escalate to the family call.
- **Family call webhook and fallback (updates `09-calling.md`):** Record family call `status`, `duration`, `transcript`, and `family_acknowledged` via webhook without ever re-escalating, and fall back to WhatsApp share audio (or a `needs_whatsapp` flag + log while WhatsApp is not integrated) on `no_answer`, `busy`, or `failed`.
- **Ops, docs, and launch (`10-quality-and-launch.md`):** Apply pending Supabase migrations (including `20261230000000_conversations.sql`), reconcile `docs/agents/context.md` with the current repo layout, publish measured eval and safety tables, record the 90-second demo video, and ship the final judge-ready README.

## Testing Decisions

Tests check what a user or caller can observe, never internal functions or model prompts.

- **Server API seam (main):** call the app's route handlers as the client does, with Sarvam, the database and file storage replaced by fakes.
- **Browser seam:** the running app with the same fakes, only for what the API cannot show (screens, playback, offline, install).
- Real Sarvam accuracy is measured by the evaluation script (Quality and launch), not by these tests.

## Out of Scope

Payments, a doctor's view, drug interaction checks, dose calculation and medicine substitutes. _(Logins moved into scope under Supabase Auth email OTP — see "Open spec changes" above.)_

## Further Notes

Phases are sub-issues of this one. If time runs short, cut in this order: calling, the install prompt, the large-screen side panel. Never cut the safety tests.
