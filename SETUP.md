# Setup

Step-by-step instructions to run Nuskha from a clean clone. One command per step.

## Prerequisites

- Node.js 22.12 or newer
- `pnpm` 12.23.0 (`package.json` `packageManager`)
- Docker (only needed for `pnpm test:db`)
- Accounts for live mode: Supabase, Vercel Blob (private store), and Sarvam AI

## 1. Clone and install

```bash
git clone https://github.com/nornslabs/nuskha.git
```

```bash
cd nuskha && pnpm install
```

```bash
cp .env.example .env.local
```

## 2. Offline dev mode (no keys required)

To run locally against in-memory fakes for Sarvam, Supabase, and Blob storage (refused on Vercel deployments by `proxy.ts`):

```bash
echo "NUSKHA_FAKES=1" >> .env.local
```

```bash
pnpm dev
```

Open `http://localhost:3000`.

## 3. Supabase project and migrations

Create a Supabase project, enable email/OTP Auth in the dashboard, and copy these values into `.env.local`:

- `SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_DB_URL` (Connect -> Session pooler, with your database password)

Preview pending migrations (`scripts/db-migrate.sh`):

```bash
pnpm db:migrate --dry-run
```

Apply all migrations in `supabase/migrations/`:

```bash
pnpm db:migrate
```

## 4. Vercel Blob

Create a **private** Vercel Blob store in the Vercel dashboard and copy its read/write token to `BLOB_READ_WRITE_TOKEN` in `.env.local`.

## 5. Environment variables

Copy `.env.example` to `.env.local` and set the values you need. Server-only variables never use the `NEXT_PUBLIC_` prefix.

| Variable | Required for | Notes |
|---|---|---|
| `SARVAM_API_KEY` | Live mode | Used by `lib/sarvam/calls.ts` for Classify, Extract, Chat, TTS, STT, Translate |
| `SUPABASE_URL` | Live mode | Supabase project URL (server) |
| `NEXT_PUBLIC_SUPABASE_URL` | Live mode | Supabase project URL (browser) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Live mode | Supabase anon key (`proxy.ts` also checks `SUPABASE_ANON_KEY`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Live mode | Server-only service role key |
| `SUPABASE_DB_URL` | `pnpm db:migrate` | Postgres connection string |
| `BLOB_READ_WRITE_TOKEN` | Live mode | Private Vercel Blob token |
| `NEXT_PUBLIC_APP_URL` | Live mode | Public base URL (needed for calling webhooks) |
| `DEMO_MODE` | Optional | Set to `1` to enable ready-made demo results on Home |
| `NUSKHA_FAKES` | Local offline dev | Set to `1` for in-memory fakes; refused on Vercel |
| `NUSKHA_AGENT` | Optional | Set to `1` to enable V2 agent Q&A (`lib/agent/answer.ts`) |
| `NUSKHA_LLM_DIRECT` | Optional | Set to `1` to enable direct bounded tool loop (`lib/agent/llm-answer.ts`) |
| `OPENFDA_API_KEY` | Optional | Higher rate limits for openFDA lookup (`lib/medicine-info/`) |
| `TOOL_SECRET` | Voice agent tools | Shared secret checked by `lib/tools/auth.ts` |
| `CRON_SECRET` | Vercel crons | Checked by `/api/cleanup`, `/api/calls/schedule`, `/api/cron/reminders` |
| `SARVAM_VOICE_AGENTS_API_KEY` | Outbound calls | Voice Agents API key (`lib/sarvam/voiceAgent.ts`) |
| `SARVAM_ORG_ID` | Outbound calls | Sarvam Voice Agents organization ID |
| `SARVAM_WORKSPACE_ID` | Outbound calls | Sarvam Voice Agents workspace ID |
| `SARVAM_VOICE_AGENT_APP_ID` | Outbound calls | Patient reminder agent app ID |
| `SARVAM_VOICE_AGENT_APP_VERSION` | Outbound calls | Patient reminder agent version (defaults to `1`) |
| `SARVAM_FAMILY_VOICE_AGENT_APP_ID` | Family calls | Family escalation agent app ID |
| `SARVAM_FAMILY_VOICE_AGENT_APP_VERSION` | Family calls | Family escalation agent version (defaults to `1`) |
| `SARVAM_TELEPHONY_CONNECTION_ID` | Outbound calls | Telephony connection ID |
| `SARVAM_AGENT_PHONE_NUMBER` | Outbound calls | Caller ID phone number |
| `DEMO_PHONE` | Optional | Default patient phone for call testing |
| `FAMILY_PHONE` | Optional | Default family phone for escalation testing |
| `FFMPEG_PATH` | Optional | Custom ffmpeg binary path for audio stitching |
| `CALLING_ENABLED` | Optional | Runtime toggle read by calling code |
| `CALLING_ENCRYPTION_KEY` | Optional | Encrypts stored phone numbers (`lib/calls/crypto.ts`; falls back to `SUPABASE_SERVICE_ROLE_KEY`) |
| `SARVAM_WEBHOOK_SECRET` | Optional | Webhook verification secret (`lib/calls/workflow.ts`; preferred over `CALLING_WEBHOOK_SECRET`) |
| `CALLING_WEBHOOK_SECRET` | Optional | Fallback webhook verification secret |

Note: `lib/sarvam/voice-agents.ts` is unused by any importer and references older env names (`SARVAM_VOICE_ORG_ID`, etc.). Use the `SARVAM_*` names above, which match `lib/sarvam/voiceAgent.ts` and `.env.example`.

## 6. Run locally

```bash
pnpm dev
```

## 7. Verify

```bash
pnpm typecheck
```

```bash
pnpm lint
```

```bash
pnpm test
```

```bash
pnpm safety
```

## 8. Deploy to Vercel

Install or link the project in Vercel, configure all required env vars from section 5 in the Vercel project settings (leave `NUSKHA_FAKES` unset), and deploy. `vercel.json` registers two cron routes:

- `/api/cleanup` (`0 * * * *`)
- `/api/cron/reminders` (`*/5 * * * *`)

```bash
npx vercel --prod
```

## Disclaimer

> This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.
