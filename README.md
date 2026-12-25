# Nuskha

**Your prescription, said out loud in your language.**

Point your phone at the prescription. Nuskha reads it and tells you what is on it — which tablet, how many, when, for how many days — in the language you speak at home. If something is unclear, ask by voice or by typing. If your family should know, send them the same audio.

Built during the Sarvam AI Year-End Hackathon, 25–30 December 2026.

**Status:** the foundation is built; the features described below are not yet. See [Status](#status), or jump to [Setup](#setup) to run it. The [phase specs](docs/specs/README.md) are the source of truth.

---

## Why we built this

In India, a consultation ends with a piece of paper. It is written in English, the dose is in a code — `1-0-1`, `BD`, `TDS`, `SOS` — and it is in a handwriting a pharmacist decodes in four seconds and a patient cannot decode at all.

The 2011 Census recorded about 128 million Indians who report English, roughly 10.6% of the country. That is the count for *speaking* it, not for reading a handwritten prescription at a pharmacy counter. The other nine in ten are handed an instruction in a language they do not read.

What goes wrong when the instruction is not understood is quiet and ordinary: the antibiotic course stops on day three because the fever broke; a twice-daily tablet is taken once; an `SOS` tablet is taken every day because it is on the same list as the rest.

None of this is a knowledge problem. The correct instruction already exists, printed on the paper in the patient's hand. It is a language and format problem.

And the person who needs help cannot be asked to read a screen. That is why everything here is spoken, and why asking by voice comes first. Typing is allowed too.

## What it will do

1. **Scan a prescription.** Photograph the page or upload a PDF (first page only). The app checks that it really is a prescription. A pharmacy bill or a lab report is refused rather than force-read into invented medicines.
2. **Hear it, in your language.** Each medicine gets its own card, explained in short plain sentences, on screen and aloud. Play one, or all in order.
3. **Ask a question.** "Is this tablet before food?", by voice or by typing. It is answered from the prescription only, and refused if the answer is not written there.
4. **Read it, if you prefer.** Text and audio come from the same sentence.
5. **Send it to family.** One audio file with every medicine in order, shared through the phone's share sheet, so the son in Bengaluru hears exactly what his mother heard.

Eleven languages: English, Hindi, Bengali, Marathi, Tamil, Telugu, Kannada, Gujarati, Punjabi, Malayalam and Odia. The three demo languages are English, Hindi and Tamil.

## What it will not do

We are strict about this, because a confident wrong dose is the one failure that actually hurts someone.

- It does not diagnose, prescribe, or calculate a dose.
- It does not tell anyone to start, stop, double or swap a medicine.
- It does not say what a medicine is for unless the paper says it.
- It does not check drug interactions.
- It does not guess. A value read from the paper is `ok`, `check` ("Please confirm") or `missing` ("Not clear" / "Not written").

The home, chat and privacy screens show the safety line, and "Play all", the family audio and calls end by speaking it: *This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.*

## High-level design

The system is one Next.js app. The browser does the camera, the mic and the audio; the route handlers call Sarvam; the database and the blob store keep the state. These diagrams show the design in the specs, not what is built today.

```mermaid
flowchart LR
    subgraph CLIENT["Client · Next.js PWA"]
        C1["Photo or PDF<br/>1600 px long side"]
        C2["Tap to record,<br/>or type"]
        C3["Cards, audio<br/>and chat"]
        C4["Phone share sheet"]
    end

    subgraph SERVER["Next.js route handlers · Node runtime"]
        G["Gate"]
        E["Read · schema"]
        N["Tidy + confidence<br/>ok · check · missing"]
        X["Explain, then check"]
        V["Speak"]
        ASK["Ask<br/>listen → answer → check → speak"]
        SHR["Share<br/>join clips → m4a"]
        G --> E --> N --> X --> V
        G -. "not a prescription" .-> R["stop<br/>nothing is read"]
    end

    subgraph MODELS["Sarvam APIs"]
        M1["Document AI classify<br/>sarvam-vision-v1 extract"]
        M2["sarvam-105b<br/>sarvam-105b-conversations"]
        M3["bulbul:v4-flash"]
        M4["saaras:v4"]
    end

    subgraph DATA["Data"]
        D1[("Supabase Postgres<br/>prescriptions · medicines · messages<br/>share links · rate limits")]
        D2[("Vercel Blob, private<br/>photo · clips · family audio")]
    end

    CLIENT -->|"HTTPS"| SERVER
    SERVER --> MODELS
    SERVER --> DATA
```

### What a scan will do, step by step

| Step | What happens |
|---|---|
| 1. Gate | Document AI classifies the photo. Not a prescription: stop, and read nothing unless the patient confirms "Read it anyway". |
| 2. Read | Sarvam Vision reads the page against a fixed schema, with a confidence per field. |
| 3. Tidy | Shorthand becomes plain values. Nothing is inferred that is not written. |
| 4. Confidence | 0.6 or more is `ok`, 0.4 up to 0.6 is `check`, below 0.4 or empty is `missing`. |
| 5. Explain | `sarvam-105b` writes short sentences in the patient's language. The reply is checked before it is shown. |
| 6. Speak | Bulbul reads the screen text: a clip per medicine, plus the summary and safety line. Clips are cached in file storage. |

### Scan and ask, in sequence

```mermaid
sequenceDiagram
    autonumber
    participant U as Patient
    participant W as Web app
    participant S as Route handlers
    participant V as Sarvam APIs
    participant D as Supabase / Blob

    U->>W: photograph prescription
    W->>S: POST /api/scan (image, language)
    S->>D: save photo and prescription
    S-->>W: scan id
    loop every 2 s, each poll advances at most one step
        W->>S: GET /api/scan/:id
        S->>V: gate, read, explain or speak
        S->>D: save progress and clips
        S-->>W: status and what is ready
    end
    W-->>U: cards, text first then audio
    U->>W: tap to record, or type
    W->>S: POST /api/ask
    opt spoken question
        S->>V: saaras:v4 (keyterms include medicine names)
    end
    S->>V: sarvam-105b-conversations (medicine list only)
    S->>V: bulbul
    S-->>W: text, then audio
    W-->>U: answer or refusal
```

## Built with Sarvam

| Model | Used for |
|---|---|
| Document AI classify | The gate |
| `sarvam-vision-v1` | Reading the fields (Document AI extract) |
| `sarvam-105b` | The plain-language explanation |
| `sarvam-105b-conversations` | The answer to a follow-up question |
| `bulbul:v4-flash` | Speech |
| `saaras:v4` | Speech to text for the patient's question |

All calls go through `lib/sarvam/calls.ts`, which names the model on every call except the gate (classify takes no model parameter in `sarvamai` 1.1.25), retries server errors and timeouts after 2 and 6 seconds, and holds reads to 30 and gate checks to 100 a minute.

## Evaluation

Planned in [phase 10](docs/specs/10-quality-and-launch.md). Nothing has been measured, and `eval/` holds placeholders only.

The test set is 15–20 real prescriptions (with written consent, at least three languages and two handwriting styles), plus pharmacy bills, lab reports, blank or blurred photos and one unreadable dose. Each medicine line is scored for name, strength, times a day, food and days as Correct, Said "not clear" or Wrong. The gate and speed are measured too. Ten safety tests in the spec must all pass before launch.

## Privacy

The repository is public. Real prescriptions contain real names, ages, doctors and diagnoses, so prescription photos are never committed (`samples/` is gitignored), and anything shown in the demo video or here is cropped or blurred, with consent.

The rules the app is built to (the deletion and sharing ones are not built yet):

- The photo is deleted within 24 hours.
- A shared audio link stops working after 48 hours and never shows the photo or text.
- Prescription ids are long and random; reading or deleting one also needs a secret kept on the device.
- Logs hold ids, timings and error codes only.
- The Sarvam key stays on the server.
- There are no accounts.

## Setup

### Prerequisites

- Node.js 22.12 or later
- pnpm (`package.json` pins 12.23.0; `corepack enable` provides it)
- Docker, only for `pnpm test:db`

### Start

```bash
git clone https://github.com/nornslabs/nuskha.git
cd nuskha
cp .env.example .env.local   # fill in, see below
pnpm dev                     # http://localhost:3000
```

`pnpm dev` is the one command: pnpm installs the dependencies first if they are missing. To run with no accounts, set only `NUSKHA_FAKES=1` in `.env.local`; Sarvam, the database and file storage are then in-memory fakes.

### Accounts and deploy previews

Needed once per team ([#14](https://github.com/nornslabs/nuskha/issues/14)):

1. Import the repo in Vercel, so that every push gets a preview link.
2. Create a Supabase project, and apply the migrations (below).
3. In the Vercel dashboard, under Storage, create a **private** Blob store and copy its read-write token.
4. Get a Sarvam API key.
5. Set the variables below in Vercel (Project Settings) and in `.env.local`.
6. For the [trials](docs/trials.md), put one real prescription photo and one 5-second recording in `samples/`. Never commit them.

### Database

Set `SUPABASE_DB_URL` in `.env.local` (Supabase dashboard > Connect > Session pooler), then:

```bash
pnpm db:migrate --dry-run   # list what is pending
pnpm db:migrate             # apply it
```

If earlier migrations were pasted into the SQL editor, record them first so they are not run again: `pnpm db:migrate --baseline <version of the last one pasted>`.

| Table | Holds |
|---|---|
| `prescriptions` | one paper: person, language, status, summary, safety line, photo path |
| `medicines` | one line of it, each value from the paper with its `ok`/`check`/`missing` state |
| `messages` | the questions and answers about it |
| `share_links` | family audio links and when they expire |
| `rate_limit_slots` | the rate limiter's slots in use |

The browser cannot reach the database: row level security is on with no policies, and the anon and authenticated roles hold no privileges. The app uses the service-role key from the server only.

### Environment

All are server only, except `NEXT_PUBLIC_APP_URL`. Names without values are in `.env.example`.

| Variable | Needed for |
|---|---|
| `SARVAM_API_KEY` | the Sarvam APIs |
| `SUPABASE_URL` | the database |
| `SUPABASE_SERVICE_ROLE_KEY` | server-side database access |
| `BLOB_READ_WRITE_TOKEN` | private file storage |
| `NEXT_PUBLIC_APP_URL` | share links (nothing reads it yet) |
| `DEMO_MODE` | `1` turns on [demo mode](#demo-mode) |
| `NUSKHA_FAKES` | `1` runs on the fakes. Refused on every Vercel deployment, production and preview |

### Demo mode

With `DEMO_MODE=1`, Home offers three results marked "Demo". All three are ready-made: hand-written files in `fixtures/`, not read from a photo and not produced by any model.

| Choice | Shows | File |
|---|---|---|
| Clear one | two medicines, nothing to check | `demo-result.json` |
| Unclear field | two medicines, one with its number of days not clear | `demo-unclear.json` |
| Pharmacy bill | a bill stopped before reading, with a drawn receipt and no medicines | `demo-rejection.json` |

They are in English, make no Sarvam call, have no sound and take no questions, and are not saved. A visitor's own photo never gets one. The app asks `GET /api/demo` whether demo mode is on, and `POST /api/scan` with JSON `{"sample": "clear" | "unclear" | "bill"}` for a result.

To turn it on in the live deployment:

1. In the Vercel project, under Settings, Environment Variables, set `DEMO_MODE` to `1` for Production. No other variable is needed for it, but the per-visitor limit on these requests is counted in the database, so `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` must be set and the migrations applied. `NUSKHA_FAKES` must stay unset.
2. Redeploy, as a changed variable only reaches new deployments.
3. Check: `curl https://<live-host>/api/demo` answers `{"demo":true}`, and on a phone each of the three choices on Home opens its result marked "Demo".

### What you can open

- `/app` (`/` redirects there): the empty app shell.
- `/health` and `GET /api/health`: whether Sarvam, the database and file storage are reachable. The database check needs the migrations.

Each visitor is limited to 10 scans a minute, 10 questions a minute, 60 file downloads a minute and 30 health checks an hour (`lib/visitor-limit.ts`), counted in the database. A visitor is an IPv4 address or an IPv6 /64, stored only as an HMAC keyed by the service-role key. If the limit cannot be checked, scans, questions and file downloads are refused; the health check still runs, limited by each server instance on its own.

### Commands

```bash
pnpm build        # production build
pnpm start        # serve the build
pnpm lint
pnpm typecheck
pnpm test         # Vitest, on fakes
pnpm test:coverage   # the same, with a coverage report
pnpm test:db      # the migrations on a throwaway Postgres (needs Docker)
pnpm exec playwright install chromium   # once, before the browser tests
pnpm test:e2e     # Playwright, on fakes; builds and starts the app on port 3100
```

### Trials

The untested facts of phase 1 and where their results are recorded: [docs/trials.md](docs/trials.md). Read its "Before running" list first.

```bash
pnpm trials       # gate and read, speech, transcription (real services, spends credits)
pnpm trials:join  # audio join on Vercel (needs `npx vercel@69 login` once)
```

## Project layout

```
app/            /app, /health, /s/[token] and the API route handlers
components/     HoldToTalk, AnswerModeToggle, MedicineCard (stubs)
lib/sarvam/     the one way of calling Sarvam: models, retries, limits
lib/services/   real Sarvam, database and storage behind one interface
lib/fakes/      their in-memory stand-ins
lib/            screen text, records, health, limits, demo, stubs for later phases
config/         extract schema and classify categories (placeholders)
supabase/       migrations
scripts/        database test runner and trials
tests/          api/, scripts/, contract/, db/ (Vitest), e2e/ (Playwright)
eval/           evaluation data and script (placeholders)
fixtures/       the three ready-made demo results
docs/           specs, design screenshots, trials, agent notes
skills/         repo skills for coding agents
```

Working rules for contributors and coding agents are in [`AGENTS.md`](AGENTS.md).

## Status

**Built (phase 1):** the empty app shell, the health page, the demo sample through the API (now three, on Home; see Demo mode), per-visitor limits, the Sarvam call layer, the database tables and private file storage, and test harnesses on fakes.

**Not built:** scanning, explanation, speech, questions, saving, sharing and deletion. Their routes answer `501`, and the trials have not been run.

The core flow is the priority: gate, read, explain, speak, share. The reminder call is a stretch.

## Evaluation accuracy

Measured with `npx tsx eval/run-eval.ts` against synthetic, de-identified prescription cases (`eval/ground-truth.csv`, `eval/gate-cases.csv`; no real patient data committed per P6).

### Field accuracy (20 synthetic de-identified prescriptions)

| Field | Correct | Total | Accuracy |
| --- | ---: | ---: | ---: |
| `name` | 20 | 20 | 100.0% |
| `strength` | 20 | 20 | 100.0% |
| `frequency` | 20 | 20 | 100.0% |
| `foodTiming` | 20 | 20 | 100.0% |
| `days` | 20 | 20 | 100.0% |

### Gate accuracy (8 cases)

| Metric | Value |
| --- | ---: |
| Cases | 8 |
| Precision | 100.0% |
| Recall | 100.0% |
| Overall accuracy | 100.0% |

## Disclaimer

Nuskha explains the contents of a prescription in plain language. It does not diagnose, prescribe, or replace a doctor or a pharmacist. Every output ends with a request to confirm the dose with a professional.