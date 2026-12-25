# Check-first trials

The four untested facts of [phase 1](specs/01-foundation.md) ([#19](https://github.com/nornslabs/nuskha/issues/19)). Nothing below has been run yet.

## Before running

- `.env.local` has `SARVAM_API_KEY`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, and no `NUSKHA_FAKES`.
- The migrations in `supabase/migrations/` are applied: gate and read take a slot from the shared rate limiter.
- `samples/` holds exactly one photo (`.jpg`, `.jpeg`, `.png`) and one 5-second recording (`.wav`, `.mp3`, `.m4a`, `.mp4`, `.ogg`, `.webm`).
- For the join trial, `npx vercel@69 login` has been done once.

## Running

| Command | Does | Cost |
|---|---|---|
| `pnpm trials` | the three Sarvam trials | credits |
| `pnpm trials gate-read` (or `speak`, `listen`) | one of them | credits |
| `pnpm trials:join` | the audio join on Vercel | no Sarvam credits |

Full results, audio and transcripts are written to `.cache/trials/`, which is gitignored. Copy into this file only what the terminal prints (timings, statuses, sizes) and what you heard. Never paste anything from the paper or the recording.

`pnpm trials:join` deploys `scripts/trials/vercel-audio/` as its own project (`nuskha-audio-trial`), calls it once and removes the deployment. The app gets no new route. The function answers 404 without a token made for that one run. `KEEP=1 pnpm trials:join` keeps the deployment for its logs.

It tries both ways on synthetic tones: joining two WAV files into an M4A with ffmpeg (`ffmpeg-static`), and putting two MP3 clips end to end with no audio tool. It runs a plain Vercel function, not a Next.js route, so bundling ffmpeg into the app is still to be done when family sharing is built.

## Results

### 1. Gate and read on one photo

Date run: not run yet

| Step | Gate | Read |
|---|---|---|
| Submit (ms) | not run yet | not run yet |
| Processing (ms) | not run yet | not run yet |
| Results (ms) | not run yet | not run yet |
| Total (ms) | not run yet | not run yet |
| Final status | not run yet | not run yet |

Gate decision: not run yet

Were the medicines read correctly (yes, partly, no): not run yet

### 2. One sentence in 11 languages

Date run: not run yet

Listen to `.cache/trials/speak/`. A voice works if audio came back and a speaker of the language accepts it. The translations in `scripts/trials/speak.ts` are unreviewed, so note mistakes in them too.

| Language | Voice | Audio returned (ms) | Sounds right |
|---|---|---|---|
| `en-IN` | `ishita_en_medical` | not run yet | not run yet |
| `hi-IN` | `ritu_hi_medical` | not run yet | not run yet |
| `bn-IN` | `roopa_bn_conversational` | not run yet | not run yet |
| `mr-IN` | `ishita_mr_conversational` | not run yet | not run yet |
| `ta-IN` | `gokul_ta_narration` | not run yet | not run yet |
| `te-IN` | `kavitha_te_conversation` | not run yet | not run yet |
| `kn-IN` | `chaitra_kn_conversation` | not run yet | not run yet |
| `gu-IN` | `pooja_gu_conversational` | not run yet | not run yet |
| `pa-IN` | `anand_pa_conversation` | not run yet | not run yet |
| `ml-IN` (Malayalam) | `sreejith_ml_customer` | not run yet | not run yet |
| `od-IN` (Odia) | `ipsita_or_customer` | not run yet | not run yet |

### 3. A 5-second recording to text

Date run: not run yet

| Time (ms) | Language detected | Transcript matches what was said |
|---|---|---|
| not run yet | not run yet | not run yet |

### 4. Joining two audio files on Vercel

Date run: not run yet

| Way | Ran on Vercel | Time (ms) | Output plays both parts |
|---|---|---|---|
| ffmpeg, WAV to M4A | not run yet | not run yet | not run yet |
| MP3 clips end to end | not run yet | not run yet | not run yet |

Listen to `.cache/trials/join/`, on a phone as well. Each file should be two tones, one second each, the second higher.
