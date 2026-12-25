# 1. Foundation

**Issue:** [#2](https://github.com/nornslabs/nuskha/issues/2)

## Problem Statement

The team has stub code and no proof that hosting, storage or Sarvam work together.

## Solution

An empty app, live on a URL, that can reach every service it needs, with a demo mode and a health check. No real screens or prescription logic.

## User Stories

1. As a patient, I want to open a link on my phone and see the app, so that nothing needs installing first.
2. As a developer, I want every push to get a preview link, so that changes can be tried on a real phone.
3. As a developer, I want to start the app with one command from the README, so that a new teammate is productive at once.
4. As an operator, I want a health page showing whether Sarvam, the database and file storage are reachable, so that I can diagnose before a demo without exposing secrets.
5. As an owner, I want secrets to stay on the server, so that nobody can spend my credits.
6. As an owner, I want one visitor's usage limited, so that a public app cannot run up cost.
7. As a judge, I want a demo mode with ready-made results clearly marked "Demo", so that I can try it safely.
8. As a patient, I want demo mode never to show sample medicines for my own photo, so that I am not misled.
9. As a developer, I want a test harness with fake Sarvam, database and storage, so that later phases can be tested at the agreed seams.

## Implementation Decisions

- **R1.1** Next.js with TypeScript on Vercel; every push gets a preview link.
- **R1.2** The product lives at `/app`; `/` redirects there until the landing page exists.
- **R1.3** All screen text sits in one place.
- **R1.4** Supabase Postgres for prescriptions, medicines, messages and share links (replaces the README's older scans/clips/shares outline).
- **R1.5** Vercel Blob for photos and clips; private, served through the app.
- **R1.6** The database refuses direct browser access.
- **R1.7** Secrets (Sarvam key, Supabase URL and service key, Blob token, `DEMO_MODE`; later a separate voice agent key and ids) are server only. An example env file lists names without values.
- **R1.8** Official `sarvamai` package, fixed version.
- **R1.9** Always name the model: Gate and read `sarvam-vision-v1`; Explain `sarvam-105b`; Answer `sarvam-105b-conversations`; Speak `bulbul:v4-flash`; Listen `saaras:v4`.
  - The gate is the exception: Sarvam's classify call has no model parameter (SDK 1.1.25), so none is sent.
- **R1.10** Retry twice, after 2 and 6 seconds, only on server errors and timeouts.
- **R1.11** Stay under 30 reads and 100 gate checks a minute.
  - Server code calls Sarvam only through `lib/sarvam/calls.ts`, which also applies R1.9 and R1.10. Over the limit it throws `SarvamBusyError` with `retryAfterMs` and does not call Sarvam.
- **R1.12** Rate limit per visitor.
- **R1.13** `DEMO_MODE` returns ready-made results with no Sarvam calls and shows "Demo".
- **R1.14** Demo mode only runs on the built-in sample.
- Bring the existing stubs and README in line with these specs: typing is allowed, confidence states are `ok`/`check`/`missing`, and clips are cached in file storage, not on disk.
- Add a test runner and a browser test runner, with fakes for Sarvam, database and storage.

**Check first, and write down each result**
1. Send one real photo through gate and read; time each.
2. Speak one sentence in all 11 languages.
3. Turn a 5-second recording into text.
4. Join two audio files on Vercel (family sharing depends on it). If the audio tool will not run there, try joining MP3 clips directly.

## Testing Decisions

Tests check what a user or caller can observe, never internal functions or model prompts.

- **Server API seam (main):** call the app's route handlers as the client does, with Sarvam, the database and file storage replaced by fakes.
- **Browser seam:** the running app with the same fakes, only for what the API cannot show (screens, playback, offline, install).
- Real Sarvam accuracy is measured by the evaluation script (Quality and launch), not by these tests.

Done when:
- [ ] The live link opens on a phone.
- [ ] The health page reports all three services without showing any secret.
- [ ] Every "Check first" item has a written result.
- [ ] The browser's network log shows no key.
- [ ] A new teammate runs the app from the README with one command.

## Out of Scope

Real screens and prescription logic.

## Further Notes

Suggested day: Dec 25.
