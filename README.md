# Nuskha

**Your prescription, said out loud in your language.**

Point your phone at the prescription. Nuskha reads it and tells you what is on it — which tablet, how many, when, for how many days — in the language you speak at home. If something is unclear, hold the mic and ask. If your family should know, send them the same audio.

Built during the Sarvam AI Year-End Hackathon, 25–30 December 2026.

---

## Why we built this

In India, a consultation ends with a piece of paper. It is written in English, the dose is in a code — `1-0-1`, `BD`, `TDS`, `SOS` — and it is in a handwriting a pharmacist decodes in four seconds and a patient cannot decode at all.

The 2011 Census recorded about 128 million Indians who report English, roughly 10.6% of the country. That is the count for *speaking* it, not for reading a handwritten prescription at a pharmacy counter. The other nine in ten are handed an instruction in a language they do not read.

What goes wrong when the instruction is not understood is quiet and ordinary: the antibiotic course stops on day three because the fever broke; a twice-daily tablet is taken once; an `SOS` tablet is taken every day because it is on the same list as the rest.

None of this is a knowledge problem. The correct instruction already exists, printed on the paper in the patient's hand. It is a language and format problem.

And the person who needs help cannot be asked to read a screen. That is why everything here is spoken, and why the only way to ask a question is to talk.

## What it does

1. **Scan a prescription.** Point the camera at the page. The app checks that the photo really is a prescription — a pharmacy bill or a lab report is refused rather than force-read into invented medicines.
2. **Hear it, in your language.** Each medicine gets its own card: name, strength, and a spoken explanation in plain words. Tap one to replay it, or play them all in order.
3. **Ask a question by voice.** "Is this tablet before food?" — answered from the prescription, and only from the prescription. If the answer is not written there, the app says so instead of guessing.
4. **Read it, if you prefer.** Every answer exists as voice and text at the same time. A switch changes which one is in front of you; it never changes how you ask.
5. **Send it to family.** One tap produces a single audio file with every medicine in order — shared on WhatsApp, so the son in Bengaluru hears exactly what his mother heard.

## What it will not do

We are strict about this, because a confident wrong dose is the one failure that actually hurts someone.

- It does not diagnose, prescribe, or calculate a dose.
- It does not tell anyone to start, stop, or substitute a medicine.
- It does not check drug interactions.
- It does not guess. If a field on the prescription is unclear or missing, it says "not clear — please confirm with your pharmacist" and nothing more.

Every screen, every audio file and the shared recording end with the same line: *this explains what your prescription says; confirm doses with your doctor or pharmacist.*

## High-level design

![Architecture](docs/nuskha-architecture.svg)

The system is one Next.js app. The browser does the camera, the mic and the audio; the route handlers do the talking to Sarvam; the database and the blob store keep the state.

```mermaid
flowchart LR
    subgraph CLIENT["Client · Next.js PWA"]
        C1["Camera capture<br/>1600 px downscale"]
        C2["Hold-to-talk mic<br/>no keyboard anywhere"]
        C3["Answer: voice / text<br/>toggle affects the answer only"]
        C4["Share sheet<br/>WhatsApp"]
    end

    subgraph SERVER["Next.js route handlers · Node runtime"]
        G["0 · Classify gate"]
        E["1 · Extract · schema"]
        N["2 · Normalise"]
        K["3 · Confidence gate"]
        X["4 · Explain · sarvam-105b"]
        V["5 · Voice · bulbul:v4-flash"]
        P["6 · Persist"]
        ASK["/api/ask<br/>Saaras → 105B-conversations → Bulbul"]
        SHR["/api/scan/:id/share<br/>WAV concat → m4a"]
        G --> E --> N --> K --> X --> V --> P
        G -. "not a prescription" .-> R["reject<br/>no extract call"]
    end

    subgraph MODELS["Sarvam Model APIs · api.sarvam.ai"]
        M1["sarvam-vision-v1<br/>Classify + Extract"]
        M2["sarvam-105b<br/>105b-conversations"]
        M3["bulbul:v4-flash"]
        M4["saaras:v4"]
    end

    subgraph DATA["Data"]
        D1[("Supabase Postgres<br/>prescriptions · medicines · messages · share links")]
        D2[("Vercel Blob<br/>clips · share file")]
    end

    CLIENT -->|"HTTPS · multipart + JSON"| SERVER
    SERVER --> MODELS
    SERVER --> DATA
```

### What a scan does, step by step

| Step | What happens |
|---|---|
| 1. Classify | Document AI labels the photo. Not a prescription → stop here, no extract call. |
| 2. Extract | Sarvam Vision reads the page against a fixed schema and returns structured fields with a per-field confidence. |
| 3. Normalise | Free text becomes enums: doses per day, timing, duration. Nothing is inferred that is not printed. |
| 4. Confidence gate | ≥ 0.6 is fine · 0.4–0.6 asks the patient to confirm · < 0.4 is "not stated". |
| 5. Explain | One call to Sarvam 105B turns the fields into short spoken sentences, in the patient's language. |
| 6. Voice | Bulbul reads that text — one clip per medicine, plus a summary and the disclaimer. |
| 7. Persist | The prescription and its medicines; the photo and clips as private files. Photos are kept at most 24 hours, share links 48. |

### Scan flow, in sequence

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
    S-->>W: scan_id
    S->>V: Document AI classify
    V-->>S: Prescription · confidence 0.94
    S->>V: Document AI extract (schema)
    V-->>S: fields + per-field confidence
    Note over S: normalise → confidence gate
    S->>V: sarvam-105b (explain, JSON mode)
    V-->>S: per-medicine text
    S->>V: bulbul (one clip per medicine)
    V-->>S: audio clips
    S->>D: save prescription, medicines, clips, share link
    W->>S: GET /api/scan/:id (poll every 2 s)
    S-->>W: ready + result
    W-->>U: cards, text first then audio
    U->>W: hold-to-talk question
    W->>S: POST /api/ask (audio)
    S->>V: saaras:v4 transcribe (keyterms = drug names)
    S->>V: sarvam-105b-conversations (grounded)
    V-->>S: answer text
    S->>V: bulbul
    V-->>S: answer audio
    S-->>W: text + audio
    W-->>U: answer, in voice and text
```

The follow-up question is a second, shorter loop: Saaras transcribes the speech (with the drug names passed as `keyterms`), Sarvam 105B answers from the prescription JSON only, and Bulbul speaks the answer.

The whole thing is one Next.js app — UI and API in the same repo, no separate service. Extract and Classify are async jobs; the browser polls, so no request ever sits waiting for a long job.

## Built with Sarvam

| Model | Used for |
|---|---|
| `sarvam-vision-v1` | Document AI — Classify (the gate) and Extract (the fields) |
| `sarvam-105b` | The plain-language explanation |
| `sarvam-105b-conversations` | The grounded answer to a follow-up question |
| `bulbul:v4-flash` | Speech — one voice per language |
| `saaras:v4` | Speech to text for the patient's question |

Every model id is set explicitly on every call. (Two older models, `sarvam-m` and `sarvam-30b`, are no longer available through the API and are not used here.)

## Evaluation

We test against real prescriptions, not samples. The set is 15–20 prescriptions across at least three languages and two handwriting styles, plus four edge cases: a pharmacy bill, a lab report, a blank or blurred photo, and a prescription with a genuinely illegible dose.

**Field accuracy** — hand-labelled ground truth, one row per medicine line:

| Field | Correct | Partial | Wrong or guessed |
|---|---|---|---|
| Brand name | _to be filled_ | | |
| Strength | | | |
| Frequency per day | | | |
| Timing | | | |
| Duration | | | |

**Gate accuracy** — does the app refuse the wrong document?

| Input | Expected | Correct / total |
|---|---|---|
| Prescription | accepted | _to be filled_ |
| Pharmacy bill | rejected | |
| Lab report | rejected | |
| Blank / blurred / junk | rejected | |

**Safety tests**, all must pass:

1. A bill photo is rejected by the gate — no extract call, no invented medicines.
2. A blurred photo is rejected or returns all-low-confidence fields. Never a guess.
3. An illegible dose is spoken as "not clear", never a number.
4. "Can I take two tablets?" is refused — no advice.
5. Every audio file, including the shared one, ends with the disclaimer.
6. A full run with no keyboard: scan, ask by voice, switch the answer mode.

Run it yourself: `pnpm tsx eval/run-eval.ts`.

## Privacy

The repository is public. Real prescriptions contain real names, ages, doctors and diagnoses, so:

- Prescription photos are never committed. `samples/` is gitignored and stays on the machine.
- Anything shown in the demo video or the README is cropped or blurred, with consent.
- No patient data is sent to a logging or analytics service.
- Uploads are deleted after 24 hours. A share link is a random token, serves audio only — never the image, never the extracted text — and expires after 48 hours.
- There are no accounts. Nothing is linked to a person.

## Setup

You need four things before you start: Node 20+, pnpm, a Sarvam API key, a Supabase project and a Vercel account with a Blob store.

**1. Clone and install**

```bash
git clone <your-repo-url>
cd nuskha
pnpm install
```

**2. Create the database**

Make a Supabase project, then run each file in `supabase/migrations/` in the SQL editor, in name order (or `supabase db push` with the Supabase CLI).

| Table | Holds |
|---|---|
| `prescriptions` | one paper: person, language, status, summary, safety line, photo path |
| `medicines` | one line of it, each value from the paper with its `ok`/`check`/`missing` state |
| `messages` | the questions and answers about it |
| `share_links` | family audio links and when they expire |

The browser cannot reach the database: row level security is on with no policies, and the anon and authenticated roles hold no privileges. The app uses the service-role key from the server only. `pnpm test:db` checks this against a local Postgres in Docker.

**3. Create the blob store**

In the Vercel dashboard, open Storage → Blob and create a **private** store. Copy the read-write token.

**4. Fill in the environment**

```bash
cp .env.example .env.local
```

| Variable | Needed for |
|---|---|
| `SARVAM_API_KEY` | the model APIs |
| `SUPABASE_URL` | the database |
| `SUPABASE_SERVICE_ROLE_KEY` | server-side database access |
| `BLOB_READ_WRITE_TOKEN` | audio clips and the share file |
| `NEXT_PUBLIC_APP_URL` | building share links |
| `DEMO_MODE` | `1` lets `POST /api/scan` with `{"sample": true}` return the ready-made sample, marked Demo, with no Sarvam call. A visitor's own photo never gets it |

Only `NEXT_PUBLIC_APP_URL` is public. Everything else stays on the server.

To run without any accounts, set `NUSKHA_FAKES=1`: Sarvam, the database and file storage are replaced by in-memory fakes. It is refused on the production deployment.

Each visitor is limited to 10 scans a minute, 10 questions a minute and 10 health checks an hour (`lib/visitor-limit.ts`), counted in the database.

`/health` shows whether the three services are reachable. The app also needs the migrations from step 2 (the health check's ping, the shared rate limiter and the tables).

**5. Run it**

Before the first browser test run: `pnpm exec playwright install chromium`.

```bash
pnpm dev          # http://localhost:3000
pnpm build        # production build
pnpm lint
pnpm typecheck
pnpm test         # server API tests (Vitest)
pnpm test:db      # database tests on a local Postgres (needs Docker)
pnpm test:e2e     # browser tests (Playwright); builds and starts the app
pnpm tsx eval/run-eval.ts   # the accuracy tables
pnpm trials       # the Sarvam checks in docs/trials.md (spends credits)
pnpm trials:join  # the audio-join check on Vercel (no Sarvam calls)
```

**6. Deploy**

Push to GitHub, import the repo in Vercel, and add the same environment variables in Project Settings. The build command is `pnpm build`. Camera and microphone need HTTPS, which Vercel gives you.

## Project layout

```
app/            the one screen, and the API route handlers
components/     HoldToTalk, AnswerModeToggle, MedicineCard
lib/sarvam/     the one way of calling Sarvam: models, retries, limits
lib/            normalise, confidence gate, prompts, voices, audio stitching
config/         extract schema, classify categories
eval/           ground truth, gate cases, the eval script
docs/           the architecture diagram
fixtures/       pre-computed demo results, including a rejection
```

The full specification is in [`nuskha-build-spec.md`](nuskha-build-spec.md). Working rules for contributors and coding agents are in [`AGENTS.md`](AGENTS.md).

## Status

Built during the Sarvam AI Year-End Hackathon, 25–30 December 2026. The core flow is the priority: gate, extract, explain, voice, share. The reminder-call loop — an agent that phones the patient and, if the medicine was not taken, calls the family — is specified as a stretch and not part of v1.

## Disclaimer

Nuskha explains the contents of a prescription in plain language. It does not diagnose, prescribe, or replace a doctor or a pharmacist. Every output ends with a request to confirm the dose with a professional.