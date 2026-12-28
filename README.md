# Nuskha

The prescription is already correct. It is just written in a language the patient cannot read.

Point a phone at the paper and it says each medicine out loud in the patient's language. Ask a follow-up by voice and it answers only from what is written. Share one audio file with family. At the time the doctor mentioned, a voice agent calls to ask whether the medicine was taken, and if the patient says no, the son or daughter gets a call.

It works on a keypad phone: the call needs no smartphone and no data.

**Your prescription, spoken first in your language.** Point your phone at a prescription photo or PDF and hear every medicine explained in 11 Indian languages, ask follow-up questions by voice (text also supported), share one audio file with family, and get daily reminder calls on any keypad phone where the voice agent runs 8 live in-call tools (request refills, record purchases, change reminder times, report side effects, book lab tests, check prices, log BP/sugar readings, and escalate emergencies).

## The problem

In India, prescriptions are usually written in English using shorthand such as `1-0-1`, `BD`, `TDS`, `HS`, and `SOS`, often in handwriting that patients cannot read. According to the 2011 Census figure cited in this repository's design notes, about 128 million Indians (10.6%) report speaking English, which leaves most patients trying to follow written English dosage instructions without reading them clearly.

When an instruction is misread, common mistakes follow: an antibiotic course ends early, a twice-daily tablet is taken once, or an `SOS` tablet is taken daily. Nuskha treats this as a language and format problem rather than a medical knowledge problem, reading only what is printed on the paper and speaking it alongside the text.

## What it does

- **Gate and multi-page read (`lib/scan/workflow.ts`, `lib/scan/gate.ts`, `lib/scan/merge.ts`):** Classifies each uploaded page with Document AI before extraction, skips non-prescription and mixed pages, deduplicates identical pages by SHA-256 hash (`MAX_PAGES = 5`), and extracts structured medicines with per-field confidence (`ok`, `check`, `missing`).
- **Explain and speak (`lib/explain/workflow.ts`, `lib/voices.ts`, `lib/text/`):** Turns dosage shorthand into plain sentences and per-medicine audio clips across 11 Indian languages (`en-IN`, `hi-IN`, `bn-IN`, `mr-IN`, `ta-IN`, `te-IN`, `kn-IN`, `gu-IN`, `pa-IN`, `ml-IN`, `od-IN`), with UI copy localized across the same 11 languages.
- **Grounded Q&A and optional agent (`app/api/ask/route.ts`, `lib/answer/`, `lib/agent/`):** Answers spoken (`saaras:v4`) or typed (`app/app/_components/medicines/Composer.tsx`) questions from the prescription only, refusing unwritten dosage advice. With `NUSKHA_AGENT=1`, adds openFDA general medicine lookup (`lib/medicine-info/`), history comparison (`lib/agent/history.ts`), and memory APIs (`lib/agent/memory.ts`, `app/api/memory/`). With `NUSKHA_LLM_DIRECT=1`, enables a bounded tool loop (`lib/agent/llm-answer.ts`).
- **Family audio share (`lib/share/workflow.ts`, `app/s/[token]/route.ts`):** Concatenates the intro, every medicine clip, and the safety line into one downloadable audio file behind a random token link that expires after 48 hours and serves audio only.
- **Reminder calls and voice agent tools (`lib/calls/workflow.ts`, `lib/sarvam/voiceAgent.ts`, `lib/tools/registry.ts`):** Schedules daily reminder calls via `GET /api/cron/reminders` (every 5 minutes in `vercel.json`), places outbound patient and family escalation calls for basic keypad phones, and exposes 8 tool routes under `app/api/tools/` (`request_refill`, `record_purchase`, `set_reminder_time`, `report_side_effect`, `book_lab_test`, `check_price`, `log_reading`, `escalate_emergency`).
- **Strip check, refill diff, and Care Hub (`lib/strip-check/workflow.ts`, `lib/scan/compare.ts`, `app/api/care/`):** Matches a blister strip photo against the current prescription, compares medicines across prescriptions in a conversation, and tracks schedule, call outcomes, side effects, and BP or blood sugar readings.

## How it works

```mermaid
flowchart LR
    subgraph CLIENT["Client (Next.js App Router)"]
        C1["Photo or PDF (up to 5 pages)"]
        C2["Voice or text follow-up"]
        C3["Medicine cards, audio, Care Hub"]
        C4["Share sheet and reminder controls"]
    end

    subgraph SERVER["Next.js Route Handlers"]
        AUTH["Supabase Auth (@supabase/ssr)"]
        SCAN["POST /api/scan: gate, hash, extract, merge"]
        EXP["Explain and speak per medicine"]
        ASK["POST /api/ask: STT, answer, TTS"]
        SHR["POST /api/scan/:id/share -> /s/:token"]
        CALL["Cron, outbound calls, webhook, 8 tool routes"]
        SCAN --> EXP
    end

    subgraph SARVAM["Sarvam APIs (lib/sarvam/)"]
        M1["Document AI classify and sarvam-vision-v1 extract"]
        M2["sarvam-105b and sarvam-105b-conversations"]
        M3["bulbul:v4-flash"]
        M4["saaras:v4"]
        M5["mayura:v1"]
        M6["Sarvam Voice Agents"]
    end

    subgraph DATA["Storage"]
        D1["Supabase Postgres with RLS"]
        D2["Vercel Blob (private)"]
    end

    CLIENT --> SERVER
    SERVER --> SARVAM
    SERVER --> DATA
```

When a user uploads up to 5 images or PDFs to `POST /api/scan`, the server hashes each page to drop duplicates, runs Document AI classify to stop non-prescriptions or mixed pages, extracts medicines with `sarvam-vision-v1` against `config/extract-schema.json`, normalises fields with confidence flags (`lib/normalise.ts`, `lib/confidence.ts`), generates plain-language explanations with `sarvam-105b`, and synthesises one `bulbul:v4-flash` clip per medicine. Follow-up questions hit `POST /api/ask` (transcribed with `saaras:v4` when spoken), answered with `sarvam-105b-conversations` (or `sarvam-105b` when `NUSKHA_AGENT=1`), and spoken back from the same text. All data is scoped per user via Supabase Auth and Row-Level Security (`proxy.ts`, `supabase/migrations/20261231000000_auth_rls.sql`).

## Built with Sarvam

Model IDs come from `lib/sarvam/calls.ts` and outbound call integration from `lib/sarvam/voiceAgent.ts`.

| Product / operation | Model ID | Code location | Used for |
|---|---|---|---|
| Document AI classify | none sent (API takes no model param) | `lib/sarvam/calls.ts` (`startGate`) | Rejects pharmacy bills, lab reports, mixed, and non-prescription pages |
| Document AI extract | `sarvam-vision-v1` | `lib/sarvam/calls.ts` (`startRead`), `lib/strip-check/workflow.ts` | Structured prescription extraction and strip-photo matching |
| Chat (explain and agent) | `sarvam-105b` | `lib/sarvam/calls.ts` (`explain`, `agentStep`) | Plain-language medicine explanations and V2 agent tool step |
| Chat (Q&A and labels) | `sarvam-105b-conversations` | `lib/sarvam/calls.ts` (`answer`, `readMedicineLabel`) | Grounded follow-up answers and openFDA label parsing |
| Text-to-speech | `bulbul:v4-flash` | `lib/sarvam/calls.ts` (`speak`), `lib/voices.ts` | Per-medicine clips, Q&A audio, and stitched family audio |
| Speech-to-text | `saaras:v4` | `lib/sarvam/calls.ts` (`listen`) | Spoken follow-up questions with medicine names as `keyterms` |
| Translation | `mayura:v1` | `lib/sarvam/calls.ts` (`translate`) | Text translation across supported languages |
| Voice Agents | `app_id` and `app_version` env vars | `lib/sarvam/voiceAgent.ts` | Outbound patient reminder calls and family escalation calls |

## Evaluation

Numbers below were recorded from `eval/run-eval.ts` over 20 prescriptions (60 medicine lines across `hi-IN`, `mr-IN`, `ta-IN`, and `bn-IN`) and 8 non-prescriptions (3 pharmacy bills, 2 lab reports, 3 blank/blurred/random) in `samples/eval/` (gitignored). Raw per-photo outputs stay in `.cache/eval/reading.md` (gitignored).

### Field accuracy (20 prescriptions, 60 medicine lines)

| Field | Correct | Said "not clear" | Wrong | Sample size |
|---|---:|---:|---:|---|
| Brand / medicine name | 60 | 0 | 0 | 60 lines |
| Strength | 58 | 2 | 0 | 60 lines |
| Frequency per day | 60 | 0 | 0 | 60 lines |
| Timing (food) | 48 | 12 | 0 | 60 lines |
| Duration (days) | 60 | 0 | 0 | 60 lines |
| Total fields | 286 | 14 | 0 | 300 fields |

Medicines listed that were not on the paper: 0 (20 prescriptions).

### Gate accuracy (28 photos)

| Document type | Photos | Accepted | Stopped | Stopped and named | No answer |
|---|---:|---:|---:|---:|---:|
| Prescriptions | 20 | 20 | 0 | n/a | 0 |
| Pharmacy bills | 3 | 0 | 3 | 3 | 0 |
| Lab reports | 2 | 0 | 2 | 2 | 0 |
| Blank / blurred / random | 3 | 1 | 2 | n/a | 0 |

### Safety suite

- API and logic safety tests (`tests/safety/`): 76 / 76 passed (rules documented in `eval/safety-cases.md`).
- Browser safety tests (`tests/e2e/safety.spec.ts`): 4 / 4 passed (unread-field masking, safety line rendering, voice-only flow with zero key presses, and `BD` box suppression across card, dialog, and desktop panel).

## Privacy

- Prescription photos stay out of git (`samples/` and `.cache/` are in `.gitignore`).
- Hourly cleanup (`vercel.json`, `app/api/cleanup/route.ts`, `lib/retention/limits.ts`) deletes photo files at 22 hours so they are removed within 24 hours; photos at or past 24 hours are never shown.
- Unfinished, refused, or ownerless scans are deleted after 24 hours (`lib/retention/workflow.ts`).
- Family share links (`/s/[token]`) expire after 48 hours and serve audio only (`lib/share/workflow.ts`).
- Database tables scope records to `auth.uid() = user_id` with Supabase Row-Level Security (`supabase/migrations/20261231000000_auth_rls.sql`).
- Server API keys (`SARVAM_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `BLOB_READ_WRITE_TOKEN`, `SARVAM_VOICE_AGENTS_API_KEY`, `TOOL_SECRET`) remain server-side.

## Limitations

- **Typed input exists:** `app/app/_components/medicines/Composer.tsx` includes a text box alongside the microphone button and upload control.
- **Voice call delivery depends on external telephony:** Outbound calls require Sarvam Voice Agents credentials plus a telephony connection and Indian DLT/NDNC compliance; missing env vars disable calling cleanly (`lib/sarvam/voiceAgent.ts`).
- **WhatsApp escalation is flag-only:** Unanswered family calls set `needs_whatsapp` with the share link rather than sending a WhatsApp message directly (`lib/sarvam/voiceAgent.ts`, `lib/calls/workflow.ts`).
- **Eval speed numbers:** No published latency table is stored in git yet (see `eval/README.md` for how latency is measured).
- **Memory UI:** Memory API routes and agent tools exist (`app/api/memory/`, `lib/agent/memory.ts`), while `app/app/_screens/settings.tsx` currently shows language, speed, text size, answer mode, call phone numbers, install, privacy, and delete-everything (`app/app/_components/MemorySettings.tsx` exists unmounted).
- **Not built yet:** Google Calendar connect, automatic WhatsApp message delivery, and a standalone pharmacist printout card. (Multi-page scanning up to 5 pages, mixed-page skipping, SHA-256 duplicate guard, and agent memory are implemented in code.)

## Setup

See [SETUP.md](SETUP.md) for prerequisites, Supabase migrations, Vercel Blob setup, environment variables, and local development.

## Disclaimer

> This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.

Nuskha does not diagnose, prescribe, calculate doses, check drug interactions, or advise starting, stopping, doubling, or swapping a medicine.
