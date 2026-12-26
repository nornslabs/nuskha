# Nuskha

**Your prescription, said out loud in your language.**

Point your phone at a prescription. Nuskha checks that it is a real prescription, reads it, and explains what to take, when, and for how many days — in text and voice, in the language you speak at home. Ask follow-up questions by voice or text, share the same audio with family, and schedule daily reminder calls.

Built during the Sarvam AI Year-End Hackathon, 25–30 December 2026.

- **Live App:** `[Add deployed Vercel URL here]` *(tested on mobile & desktop)*
- **90s Demo Video:** `[Add demo video link here (#161)]`
- **Specs:** [docs/specs/README.md](docs/specs/README.md) · **Safety rules:** [00-product-rules.md](docs/specs/00-product-rules.md)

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

## What Nuskha does (Product table)

| Capability | What it does |
|---|---|
| **1. Gate & Read** | Classifies uploads with Document AI; rejects pharmacy bills, lab reports, and non-prescriptions before reading. Extracts medicines against a strict schema with per-field confidence (`ok`, `check`, `missing`). |
| **2. Explain & Speak** | Translates shorthand (`1-0-1`, `BD`, `HS`, `SOS`, `PC`) into plain sentences in 11 Indian languages (English, Hindi, Bengali, Marathi, Tamil, Telugu, Kannada, Gujarati, Punjabi, Malayalam, Odia) with per-medicine and "Play all" audio. |
| **3. Grounded Q&A** | Answers spoken or typed follow-up questions strictly from the prescription. Unwritten questions (e.g. "Can I take two tablets?") are refused clearly; urgent overdose queries return an urgent warning. Turns persist in `scan_turns`. |
| **4. Family Share** | Concatenates the intro, every medicine clip, and the safety line into one downloadable/shareable audio file with a 48-hour expiring `/s/[token]` link (no photo or text exposed). |
| **5. Scheduled Reminder Calls** | Automatically schedules daily reminder calls from prescription timings/days via `GET /api/cron/reminders`, with a "Call now" button for testing. Escalates to a family voice call on negative answers or side effects, and sets a WhatsApp fallback flag (`needs_whatsapp`) + share link when family doesn't answer. |
| **6. Strip Check & Refill Diff** | Checks a blister strip photo against the prescription and compares a refill prescription against an earlier scan. |

### Built with Sarvam

| Model / Product | Used for |
|---|---|
| Document AI classify | The gate (prescription vs bill / lab report / other) |
| `sarvam-vision-v1` | Structured prescription extraction |
| `sarvam-105b` | Plain-language medicine explanations |
| `sarvam-105b-conversations` | Grounded follow-up Q&A |
| `bulbul:v4-flash` / `bulbul:v3` | Text-to-speech clips and stitched family audio |
| `saaras:v4` | Speech-to-text for spoken questions |
| Sarvam Voice Agents | Outbound patient reminder calls and family escalation calls |

All model calls go through `lib/sarvam/calls.ts` (and `lib/sarvam/voiceAgent.ts` for Voice Agents), with retries and per-route rate limits.

---

## Evaluation and safety

> **Note (#160):** Real-prescription accuracy and gate tables below are awaiting a run of `pnpm eval` against a hand-labeled `samples/eval/labels.json` + bills/lab-reports/junk set (see [`eval/README.md`](eval/README.md)). No estimated numbers are included.

### Field accuracy (`pnpm eval reading`)

| Field | Correct | Said "not clear" | Wrong | Sample size |
|---|---|---|---|---|
| Brand / medicine name | *Pending `pnpm eval`* | — | — | — |
| Strength | *Pending `pnpm eval`* | — | — | — |
| Frequency per day | *Pending `pnpm eval`* | — | — | — |
| Timing (food) | *Pending `pnpm eval`* | — | — | — |
| Duration (days) | *Pending `pnpm eval`* | — | — | — |

### Gate accuracy (`pnpm eval gate`)

| Document type | Accepted | Stopped | Stopped and named | Sample size |
|---|---|---|---|---|
| Real prescriptions | *Pending `pnpm eval`* | — | — | — |
| Pharmacy bills | — | *Pending `pnpm eval`* | — | — |
| Lab reports | — | *Pending `pnpm eval`* | — | — |
| Blank / blurred / junk | — | *Pending `pnpm eval`* | — | — |

### Safety suite (`pnpm safety`)

- **API & logic safety suite (`vitest run tests/safety`):** **76 / 76 passed** (covering all 10 safety rules in [`eval/safety-cases.md`](eval/safety-cases.md): bill rejection, blurred photo handling, unreadable dose refusal, EN/HI/TA dosage-change refusal, safety line on shared audio, prompt-injection resistance, `BD` box suppression, urgent overdose response, and post-delete link revocation).
- **Browser safety tests (`tests/e2e/safety.spec.ts`):** *Requires update for Supabase Auth login flow and removed pharmacist card before re-running E2E.*

---

## Privacy

- **Prescription photos never enter git:** `samples/` and `.cache/` are gitignored.
- **24-hour photo deletion:** Uploaded prescription photos are purged within 24 hours (`api/cleanup`).
- **48-hour share links:** `/s/[token]` serves audio only (never the photo or text) and expires after 48 hours.
- **Row-Level Security:** User accounts use Supabase Auth (email/magic-link OTP). Conversations, prescriptions, `scan_turns`, `reminders`, `call_attempts`, and `prefs` are scoped to `auth.uid() = user_id` with RLS enabled.
- **P4-compliant logging:** Server logs record IDs, timings, status codes, and error codes only — never phone numbers, transcripts, or medicine names.
- **Server-side keys:** Sarvam API keys, Supabase service-role key, and Blob tokens stay strictly on the server.

---

## Limitations

- **Legibility depends on the paper:** Heavily smudged or illegible handwriting is marked `check` / `missing` rather than guessed.
- **Purpose is not invented:** Nuskha explains what is written on the prescription; it does not look up or guess what a drug treats unless written on the page.
- **English UI labels:** Explanations, Q&A, and audio run in all 11 Indian languages; app chrome labels are currently English.
- **WhatsApp delivery:** Unanswered family calls set `needs_whatsapp = true`, log the fallback, and generate the share audio link; automated server-side WhatsApp dispatch is not yet wired to a WhatsApp Business provider.
- **Calling prerequisites:** Outbound calls require rented Sarvam telephony numbers, KYC, and configured patient/family voice agent apps.

---

## Disclaimer

> **This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.**

Nuskha does not diagnose, prescribe, calculate doses, check drug interactions, or suggest starting, stopping, doubling, or swapping a medicine.

---

## Setup (one command from a clean clone)

### Prerequisites

- Node.js 22.12+
- `pnpm` (12.23.0 via `corepack enable`)

### Quick start (local in-memory fakes, no external keys required)

```bash
git clone https://github.com/nornslabs/nuskha.git && cd nuskha && cp .env.example .env.local && echo "NUSKHA_FAKES=1" >> .env.local && pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). With `NUSKHA_FAKES=1`, Sarvam, Supabase, and Blob storage run against in-memory fakes.

### Full production / live setup

1. Create a **Supabase** project, copy `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_DB_URL` into `.env.local`, then run:
   ```bash
   pnpm db:migrate
   ```
2. Create a **private Vercel Blob** store and set `BLOB_READ_WRITE_TOKEN`.
3. Set `SARVAM_API_KEY` and `NEXT_PUBLIC_APP_URL` (use an `https://` URL or ngrok tunnel for live calling webhooks).
4. Optional: set `DEMO_MODE=1` for ready-made demo fixtures, and `SARVAM_VOICE_AGENTS_*` env vars (listed in [`.env.example`](.env.example)) for outbound calls.
5. Start the app:
   ```bash
   pnpm dev
   ```

### Commands

```bash
pnpm dev             # start Next.js dev server (installs deps if missing)
pnpm build           # production build
pnpm start           # serve production build
pnpm lint            # ESLint
pnpm typecheck       # next typegen + tsc --noEmit
pnpm test            # Vitest suite (552 tests on fakes)
pnpm safety          # safety unit + Playwright checks
pnpm eval            # real-prescription accuracy, gate & speed eval (requires samples/eval/labels.json)
pnpm db:migrate      # apply pending Supabase migrations
```

## Project layout

```text
app/            Next.js App Router pages (/app, /conversations, /login, /s/[token], /health) and API routes
lib/sarvam/     Sarvam AI clients (gate, extract, explain, ask, TTS, STT, Voice Agents)
lib/services/   Supabase Postgres + Vercel Blob service implementations and types
lib/fakes/      In-memory fakes for tests and local offline development
lib/calls/      Reminder scheduling, outbound calling, and webhook escalation workflow
lib/explain/    Plain-language medicine explanation and safety verification
lib/ask/        Grounded Q&A workflow
lib/share/      Family audio concatenation and 48h share links
supabase/       Database migrations and RLS policies
tests/          Vitest API/contract/safety/eval suites and Playwright E2E specs
eval/           Evaluation runner and label format
docs/           Phase specs, design screenshots, and agent guides
```
