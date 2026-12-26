# 9. Calling (stretch)

**Issue:** [#10](https://github.com/nornslabs/nuskha/issues/10)\
**Needs:** phases 5, 7

## Problem Statement

A patient may forget a dose, and family far away does not know.

## Solution

Nuskha calls the patient, reads the medicines, asks whether they were taken and tells family if something is wrong. Step 9A: patient taps "Call me", then family alert. Step 9B: daily calls at set times (cut first).

## User Stories

1. As a patient, I want to tap "Call me" and hear my medicines, so that I need not use the screen.
2. As a patient, I want the caller to check it is me before sharing anything, so that others hear nothing.
3. As a patient, I want to say whether I took today's medicines, so that it is recorded.
4. As a patient, I want to be told before family is informed, so that there are no surprises.
5. As a patient, I want to give and withdraw consent on the call or in the app, so that I stay in control.
6. As a patient, I want calls only between 8 AM and 9 PM my time, so that I am not disturbed.
7. As a family member, I want to consent before being called, so that I am not surprised.
8. As a family member, I want a short factual report, so that I can phone them.
9. As a family member who misses the call, I want a message with the audio link, so that I still learn of it.
10. As a patient, I want at most one family alert per medicine per day, so that they are not spammed.
11. As a patient, I want my numbers encrypted and deleted with the prescription, so that they are safe.
12. As an operator, I want one switch to turn off all calling, so that I can stop it at once.

## Implementation Decisions

### Calling platform: Sarvam only
Calls use Sarvam Voice Agents with a number rented from Sarvam. No external telephony account (Twilio, Exotel or similar) is used.

- **Place a call:** [instant outbound](https://docs.sarvam.ai/api-reference/instant-outbound/create): `POST https://apps.sarvam.ai/api/outbounds/v1/orgs/{org_id}/workspaces/{workspace_id}/outbounds` with the `X-API-Key` header (the workspace key, separate from the model API key). It returns an `attempt_id`.
- **Request:** `app_config` takes `app_id`, `app_version`, `connection_config` (`connection_id`, `agent_phone_number`), `agent_variables` and `app_overrides`; `user_config` takes `user_phone_number`; `webhook_config` takes `url` and `metadata`.
- **Medicines:** send the explanation sentences in `agent_variables`. Set the language with `app_overrides.initial_language_name`.
- **Result:** [webhook payload](https://docs.sarvam.ai/api-reference/instant-outbound/webhook-payload) with `attempt_id`, `status` (`connected`, `no_answer`, `busy`, `failed`), `failure_reason`, `final_agent_variables` and `interaction_transcript`.
- **Number:** [rent from Sarvam](https://docs.sarvam.ai/voice-agents/deploy/telephony/rent-from-sarvam) (KYC required first).
- **Result handling:** `no_answer` and `busy` follow the "No answer" row. `failed` is shown to the user with no family alert. Do not store the transcript.
- **Verification:** the instant outbound docs describe no signature, so put a long random secret in the webhook URL and accept only an `attempt_id` we started. Use `attempt_id` to ignore duplicates.
- **Daily calls (9B):** instant outbound calls at once, so our own scheduler triggers it at the set times.
- **Cost:** [pricing](https://docs.sarvam.ai/voice-agents/pricing) on pay as you go is ₹3.50 per agent minute, plus ₹0.20 per 30 s of telephony and ₹59 per number per 30 days, before GST. Only connected calls are charged.

**Call (about 60 s, one language):** say who and why, confirm the person (else end, share nothing); read each medicine using the explanation sentences, never new ones; "Have you taken today's medicines?"; if no, "Not yet, or have you stopped?"; say if family will be told; safety line. Write scripts fresh in one language and have a speaker check them.

| Answer | Action |
|---|---|
| Yes | Record |
| Not yet | Check back once later that day, then alert family |
| Stopped | Alert family |
| Side effect | Tell patient to call their doctor; alert family |
| Not understood | Ask once more; never alert on this |
| No answer | Retry once, then send family the audio |

**Family call (about 20 s):** e.g. "Your mother said she has not taken Telmisartan today. You can call her now."

- **R9.1** only what was said: no reasons or guesses, never "she is otherwise fine". **R9.2** medicine name as written, never "her BP tablet". **R9.3** unanswered: message with audio link. **R9.4** recorded patient consent, withdrawable. **R9.5** separate family consent. **R9.6** 8 AM-9 PM. **R9.7** one alert per medicine per day. **R9.8** duplicate results never place a second call. **R9.9** instant calls: read `final_agent_variables` (campaigns differ). **R9.10** collect taken (`yes`, `not_yet`, `stopped`, `unknown`), medicine, side effect, wants call back. **R9.11** no dose changes or advice. **R9.12** encrypt numbers; delete with prescription; never store call transcripts. **R9.13** kill switch.

## Testing Decisions

Tests check what a user or caller can observe, never internal functions or model prompts.

- **Server API seam (main):** call the app's route handlers as the client does, with Sarvam, the database and file storage replaced by fakes.
- **Browser seam:** the running app with the same fakes, only for what the API cannot show (screens, playback, offline, install).
- Real Sarvam accuracy is measured by the evaluation script (Quality and launch), not by these tests.

Done when:
- [ ] A real phone rings, reads the sample and asks the question.
- [ ] Each answer leads to the right action.
- [ ] "Stopped" makes a second phone ring.
- [ ] The same result twice places one call.
- [ ] A fake result is refused.
- [ ] A recording of a working call is saved as demo backup.

## Out of Scope

Anything needed for the core app. The app is complete without calling.

## Planned updates: Scheduled reminders and family call webhook

### Scheduled reminder calls (replaces manual "Call me" as primary UX) ([#154](https://github.com/nornslabs/nuskha/issues/154))
- Add a `reminders` table: `id`, `user_id`, `scan_id`, `time_of_day` (`'HH:MM'`), `timezone` (default `'Asia/Kolkata'`), `enabled`, `created_at`. Enable RLS with policy `auth.uid() = user_id`. _(Note: the current schema uses `prescriptions` as the scan table name; align FK naming during migration.)_
- Replace the primary "Call me" button with "Set reminder": pick a time, save, show e.g. "reminder set for 8:00 pm", edit or turn it off. Keep a small "Call now" link for testing.
- Add `GET /api/cron/reminders`, protected by a `CRON_SECRET` header check. Find enabled reminders whose local time is within 5 minutes of `time_of_day`, skip any scan already called today (`call_attempts`), and place the patient call via `placeOutboundCall`.
- Schedule the cron every 5 minutes in `vercel.json` (or via Supabase `pg_cron` + `pg_net` if the Vercel plan blocks 5-minute crons).
- Confirm the webhook still escalates to the family call when the answer is `no`, `no_not_yet`, `no_stopped`, `stopped`, or a side effect is mentioned.
- **Done when:** a reminder set 2 minutes ahead places the patient call with no tap; saying no places the family call once; the same reminder never calls twice in one day; turning the reminder off stops future calls; `pnpm build` and `pnpm lint` pass.

### Family call webhook and no-answer fallback ([#155](https://github.com/nornslabs/nuskha/issues/155))
- Ensure `placeFamilyCall` (`lib/calls/workflow.ts`, delegating to `placeOutboundCall` in `lib/sarvam/voiceAgent.ts`) always sends `webhook_config.url = ${NEXT_PUBLIC_APP_URL}/api/calls/webhook` (note: current `placeOutboundCall` attaches `webhook_config` only when `baseUrl` starts with `https://`, and verify whether the family agent in the Sarvam dashboard defines its own webhook setting).
- In the webhook handler (`app/api/calls/webhook/route.ts` / `processCallWebhook`), look up `attempt_id` in `call_attempts` and branch on `kind`:
  - `patient`: keep existing logic (store variables, escalate on no or side effect).
  - `family`: store `status`, `duration`, `transcript`, and `family_acknowledged`. Never escalate from a family webhook. _(Note: this updates the earlier "do not store transcripts" note above for family call records.)_
- If the family call ends in `no_answer`, `busy`, or `failed`, send the share audio to WhatsApp with one line naming the missed medicine; while no WhatsApp integration exists, set a `needs_whatsapp` flag on the row and log it.
- **Done when:** a family attempt is updated in `call_attempts` with status and `family_acknowledged`; a `no_answer` family call sets the fallback flag; a family webhook never triggers another family call.

## Further Notes

Suggested day: Dec 28. Start only when phases 4-7 pass.

**Information needed before this is ready for an agent:**
1. KYC approved and a number rented from Sarvam. Start early, because approval can take time.
2. The voice agent built in the Sarvam dashboard, giving `app_id`, `app_version` and the input and output variables.
3. One test call confirming the rented connection works with instant outbound.
4. Indian call rules (DLT, do-not-disturb) checked; use your own numbers.
5. Designs for: "Call me", numbers and consent, call in progress and result, daily times, what family was told.
