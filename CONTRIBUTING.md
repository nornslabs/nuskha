# Contributing & Setup

This guide covers local development, live environment setup, database migrations, and testing for Nuskha.

For product rules and phase specifications, see [docs/specs/README.md](docs/specs/README.md) and [docs/specs/00-product-rules.md](docs/specs/00-product-rules.md). Coding conventions for contributors and agents are in [AGENTS.md](AGENTS.md).

## Prerequisites

- Node.js 22.12+
- `pnpm` (12.23.0 via `corepack enable`)
- Docker (only needed for `pnpm test:db`)

## Quick start (in-memory fakes, no keys required)

```bash
git clone https://github.com/nornslabs/nuskha.git && cd nuskha && cp .env.example .env.local && echo "NUSKHA_FAKES=1" >> .env.local && pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). With `NUSKHA_FAKES=1`, Sarvam, Supabase, and Blob storage run against in-memory fakes.

## Full live setup

1. **Supabase:** Create a project, copy `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_DB_URL` into `.env.local`, then apply migrations:
   ```bash
   pnpm db:migrate
   ```
2. **Vercel Blob:** Create a **private** Blob store and set `BLOB_READ_WRITE_TOKEN`.
3. **Sarvam AI:** Set `SARVAM_API_KEY` and `NEXT_PUBLIC_APP_URL` (use an `https://` URL or ngrok tunnel for live calling webhooks).
4. **Optional:** Set `DEMO_MODE=1` for ready-made demo fixtures, and `SARVAM_VOICE_AGENTS_*` variables (see [`.env.example`](.env.example)) for outbound calls.
5. **Run:**
   ```bash
   pnpm dev
   ```

## Commands

```bash
pnpm dev             # start Next.js dev server (installs deps if missing)
pnpm build           # production build
pnpm start           # serve production build
pnpm lint            # ESLint
pnpm typecheck       # next typegen + tsc --noEmit
pnpm test            # Vitest suite (on fakes)
pnpm safety          # safety unit + Playwright checks
pnpm eval            # real-prescription accuracy, gate & speed eval (requires samples/eval/labels.json)
pnpm db:migrate      # apply pending Supabase migrations
```

## Project layout

```text
app/            Next.js App Router pages (/, /app, /conversations, /login, /s/[token], /health) and API routes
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
