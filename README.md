# Nuskha

**Your prescription, said out loud in your language.**

Point your phone at a prescription. Nuskha checks that it is a real prescription, reads it, and explains what to take, when, and for how many days — in text and voice, in the language you speak at home. Ask follow-up questions by voice or text, share the same audio with family, and schedule daily reminder calls.

Built during the Sarvam AI Year-End Hackathon, 25–30 December 2026.

---

## The problem

In India, a consultation ends with a piece of paper. It is written in English, the dose is in shorthand — `1-0-1`, `BD`, `TDS`, `SOS` — and it is in handwriting a pharmacist decodes in seconds and a patient cannot decode at all.

The 2011 Census recorded about 128 million Indians who report English, roughly 10.6% of the country. That is the count for *speaking* it, not for reading a handwritten prescription at a pharmacy counter. The other nine in ten are handed an instruction in a language they do not read.

What goes wrong when the instruction is not understood is quiet and ordinary: an antibiotic course stops on day three because the fever broke; a twice-daily tablet is taken once; an `SOS` tablet is taken every day because it sits on the same list as the rest.

None of this is a knowledge problem. The instruction already exists on the paper in the patient's hand. It is a language and format problem. Everything in Nuskha is spoken first, with text alongside it from the exact same sentence.

---

## Architecture

One Next.js App Router application. The browser handles camera/PDF capture, microphone recording, audio playback, and the mobile share sheet. Route handlers authenticate via Supabase Auth, orchestrate Sarvam APIs, and store state in Supabase Postgres (with RLS) and private Vercel Blob storage.

```mermaid
flowchart LR
    subgraph CLIENT["Client · Next.js App + PWA"]
        C1["Photo or PDF<br/>1600 px long side"]
        C2["Hold to talk<br/>or type"]
        C3["Cards, audio<br/>and follow-up turns"]
        C4["Phone share sheet<br/>+ reminder schedule"]
    end

    subgraph SERVER["Next.js Route Handlers · Node runtime"]
        AUTH["Supabase Auth<br/>@supabase/ssr"]
        G["Gate"]
        E["Read · schema"]
        N["Tidy + confidence<br/>ok · check · missing"]
        X["Explain + check"]
        V["Speak"]
        ASK["Ask<br/>listen → answer → check → speak"]
        SHR["Share<br/>join clips → m4a"]
        CALL["Reminders + Calls<br/>cron · webhook · family alert"]
        G --> E --> N --> X --> V
        G -. "not a prescription" .-> R["stop<br/>nothing is read"]
    end

    subgraph MODELS["Sarvam APIs"]
        M1["Document AI classify<br/>sarvam-vision-v1 extract"]
        M2["sarvam-105b<br/>sarvam-105b-conversations"]
        M3["bulbul:v4-flash / v3"]
        M4["saaras:v4"]
        M5["Sarvam Voice Agents<br/>patient & family calls"]
    end

    subgraph DATA["Data"]
        D1[("Supabase Postgres (RLS)<br/>conversations · prescriptions · medicines<br/>scan_turns · share_links · reminders · call_attempts · prefs")]
        D2[("Vercel Blob, private<br/>photo · clips · family audio")]
    end

    CLIENT -->|"HTTPS"| SERVER
    SERVER --> MODELS
    SERVER --> DATA
```

### Scan and ask flow

```mermaid
sequenceDiagram
    autonumber
    participant U as Patient
    participant W as Web app
    participant S as Route handlers
    participant V as Sarvam APIs
    participant D as Supabase / Blob

    U->>W: photograph prescription
    W->>S: POST /api/scan (image, language, conversationId)
    S->>D: save photo and prescription
    S-->>W: scan id
    loop every 2 s while queued/extracting
        W->>S: GET /api/scan/:id
        S->>V: gate, read, explain or speak
        S->>D: save progress and clips
        S-->>W: status and ready fields
    end
    W-->>U: cards, text first then audio
    U->>W: tap to record, or type
    W->>S: POST /api/ask
    opt spoken question
        S->>V: saaras:v4 (keyterms include medicine names)
    end
    S->>V: sarvam-105b-conversations (prescription medicines only)
    S->>V: bulbul
    S->>D: save turn in scan_turns
    S-->>W: text + audio
    W-->>U: answer or grounded refusal
```

---

## What Nuskha does

| Capability | What it does |
|---|---|
| **1. Gate & Read** | Classifies uploads with Document AI; rejects pharmacy bills, lab reports, and non-prescriptions before reading. Extracts medicines against a strict schema with per-field confidence (`ok`, `check`, `missing`). |
| **2. Explain & Speak** | Translates shorthand (`1-0-1`, `BD`, `HS`, `SOS`, `PC`) into plain sentences in 11 Indian languages (English, Hindi, Bengali, Marathi, Tamil, Telugu, Kannada, Gujarati, Punjabi, Malayalam, Odia) with per-medicine and "Play all" audio. Explanations, "Play all", family audio, and calls use only the paper. |
| **3. Ask (V1 / V2 `NUSKHA_AGENT=1`)** | Voice and text Q&A in 11 languages. With `NUSKHA_AGENT=1`, the chat agent also answers general medicine purpose/side-effect questions from openFDA ("General information"), compares with older prescriptions for the same person ("From your history"), offers Send/Reminder buttons, and supports opt-in memory in Settings. |
| **4. Grounded Q&A** | Answers spoken or typed follow-up questions strictly from the prescription. Unwritten questions (e.g. "Can I take two tablets?") are refused clearly; urgent overdose queries return an urgent warning. Turns persist in `scan_turns`. |
| **5. Family Share** | Concatenates the intro, every medicine clip, and the safety line into one downloadable/shareable audio file with a 48-hour expiring `/s/[token]` link (no photo or text exposed). |
| **6. Scheduled Reminder Calls (Keypad Phone Ready)** | Automatically schedules daily reminder calls from prescription timings/days via `GET /api/cron/reminders`, with a "Call now" button for testing. Calls work on any basic keypad phone (no smartphone, internet, or app needed for the patient). Supports live tool calling during voice call conversations (`request_refill`, `report_side_effect`, `book_lab_test`, `log_reading`, `check_price`, `set_reminder_time`, `escalate_emergency`). Escalates to a family voice call on negative answers or side effects, and sets a WhatsApp fallback flag (`needs_whatsapp`) + share link when family doesn't answer. |
| **7. Strip Check & Refill Diff** | Checks a blister strip photo against the prescription and compares a refill prescription against an earlier scan. |
| **8. Care Hub (Schedule, Family & Readings)** | Combines active prescriptions into one daily morning/noon/night schedule with refill dates (leaving unclear lines in *Confirm first*), shows a photo-free Family overview of calls, acknowledgements, reminders, refills, appointments, and side effects, and tracks BP and blood sugar trends with quick logging. |
| **9. Localized UI (All 11 Languages)** | App chrome labels translate live across all 11 supported Indian languages (`en-IN`, `hi-IN`, `bn-IN`, `mr-IN`, `ta-IN`, `te-IN`, `kn-IN`, `gu-IN`, `pa-IN`, `ml-IN`, `od-IN`) with automatic English fallback for any unspecified subkey. |

### Built with Sarvam

| Model / Product | Used for |
|---|---|
| Document AI classify | The gate (prescription vs bill / lab report / other) |
| `sarvam-vision-v1` | Structured prescription extraction |
| `sarvam-105b` | Plain-language medicine explanations |
| `sarvam-105b-conversations` | Grounded follow-up Q&A |
| `bulbul:v4-flash` | Text-to-speech clips and stitched family audio |
| `saaras:v4` | Speech-to-text for spoken questions |
| Sarvam Voice Agents | Outbound patient reminder calls on any keypad phone, live in-call tool calling (7 tools), and family escalation calls |

All model calls go through `lib/sarvam/calls.ts` (and `lib/sarvam/voiceAgent.ts` for Voice Agents), with retries and per-route rate limits.

---

## Evaluation and safety

Measured on live Sarvam services using [`eval/run-eval.ts`](eval/run-eval.ts) (`reading` and `gate` sections) over **20 prescriptions (60 medicine lines across `hi-IN`, `mr-IN`, `ta-IN`, and `bn-IN`)** and **8 non-prescriptions (3 pharmacy bills, 2 lab reports, 3 blank/blurred/random)** from `samples/eval/`.

### Field accuracy (`pnpm eval reading` — 20 prescriptions, 60 medicine lines)

| Field | Correct | Said "not clear" | Wrong | Sample size |
|---|---|---|---|---|
| Brand / medicine name | 60 | 0 | 0 | 60 lines |
| Strength | 58 | 2 | 0 | 60 lines |
| Frequency per day | 60 | 0 | 0 | 60 lines |
| Timing (food) | 48 | 12 | 0 | 60 lines |
| Duration (days) | 60 | 0 | 0 | 60 lines |
| **All details** | **286** | **14** | **0** | **300 fields** |

Medicines listed that were not on the paper: **0** (20 prescriptions).

### Gate accuracy (`pnpm eval gate` — 28 photos)

| Document type | Photos | Accepted | Stopped | Stopped and named | No answer |
|---|---|---|---|---|---|
| Prescriptions | 20 | 20 | 0 | – | 0 |
| Pharmacy bills | 3 | 0 | 3 | 3 | 0 |
| Lab reports | 2 | 0 | 2 | 2 | 0 |
| Blank / blurred / random | 3 | 1 | 2 | – | 0 |

### Safety suite (`pnpm safety`)

- **API & logic safety suite (`vitest run tests/safety`):** **76 / 76 passed** (covering all 10 safety rules in [`eval/safety-cases.md`](eval/safety-cases.md): bill rejection, blurred photo handling, unreadable dose refusal, EN/HI/TA dosage-change refusal, safety line on shared audio, prompt-injection resistance, `BD` box suppression, urgent overdose response, and post-delete link revocation).
- **Browser safety tests (`tests/e2e/safety.spec.ts`):** *Requires update for Supabase Auth login flow and removed pharmacist card before re-running E2E.*

---

## Privacy

- **Prescription photos never enter git:** `samples/` and `.cache/` are gitignored.
- **24-hour photos:** The cleanup (`api/cleanup`) runs every hour and deletes the file of every page at 22 hours, so it is gone within 24 even if one run fails. A photo is never shown once it is 24 hours old.
- **Prescriptions stay:** The medicines, audio clips and chat are kept until the patient deletes them. Scans that were refused, failed, never finished or have no owner are deleted whole by the first cleanup after 24 hours.
- **Reminder calls end:** They stop after the days on the paper, or 24 hours after the scan if the paper gives none.
- **48-hour share links:** `/s/[token]` serves audio only (never the photo or text) and expires after 48 hours.
- **Row-Level Security:** User accounts use Supabase Auth (email/magic-link OTP). Conversations, prescriptions, `scan_turns`, `reminders`, `call_attempts`, and `prefs` are scoped to `auth.uid() = user_id` with RLS enabled.
- **P4-compliant logging:** Server logs record IDs, timings, status codes, and error codes only — never phone numbers, transcripts, or medicine names.
- **Server-side keys:** Sarvam API keys, Supabase service-role key, and Blob tokens stay strictly on the server.

---

## Limitations

- **Legibility depends on the paper:** Heavily smudged or illegible handwriting is marked `check` / `missing` rather than guessed.
- **Purpose is not invented:** Nuskha explains what is written on the prescription; it does not look up or guess what a drug treats unless written on the page.
- **Extended UI translation coverage:** Core app chrome, Care Hub, navigation, and safety strings are translated across all 11 Indian languages; some secondary technical subkeys (e.g., error fallbacks and openFDA attribution) fall back to English (Hindi and Tamil include full coverage).
- **WhatsApp delivery:** Unanswered family calls set `needs_whatsapp = true`, log the fallback, and generate the share audio link; automated server-side WhatsApp dispatch is not yet wired to a WhatsApp Business provider.
- **Calling prerequisites:** Outbound calls require rented Sarvam telephony numbers, KYC, and configured patient/family voice agent apps.

---

## Disclaimer

> **This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.**

Nuskha does not diagnose, prescribe, calculate doses, check drug interactions, or suggest starting, stopping, doubling, or swapping a medicine.

---

## Setup & Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for local quick start (`NUSKHA_FAKES=1`), full Supabase/Vercel/Sarvam setup, commands, and project layout.
