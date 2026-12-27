# 7. Save, share and delete

**Issue:** [#8](https://github.com/nornslabs/nuskha/issues/8)\
**Needs:** phases 5\
**See:** `docs/design/phone/10-send-to-family.jpg`, `11-saved-prescriptions.jpg`, `13-privacy.jpg`

## Problem Statement

Prescriptions must be there next time, family should hear the same explanation, and the user must be able to erase everything.

## Solution

Save on the device, send one audio file to family through the phone's share sheet with an expiring link, and delete completely.

## User Stories

1. As a patient, I want finished prescriptions saved on my phone, so that I can open them tomorrow without internet.
2. As a patient, I want to label one Mom, Dad, Me or Other (renameable), so that I can tell them apart.
3. As a patient, I want the list to show person, medicine count, details to confirm and date, so that I can pick one.
4. As a patient, I want to be told how long my prescriptions are kept, so that I am not surprised.
5. As a patient, I want one audio file with intro, every medicine and the safety line, so that family hears it all.
6. As a patient, I want the file ready when I tap Send, so that sharing opens on the first tap.
7. As a patient, I want to share to WhatsApp from my phone's share sheet, so that it is familiar.
8. As a computer user, I want Download and a WhatsApp message with the link, so that I can still send it.
9. As a patient, I want separate clips if joining fails, so that I can still share.
10. As a family member, I want a small page with a player, safety line and expiry time, so that I can listen without an app.
11. As a patient, I want the link to expire in 48 hours and never show photo, text or names, so that my privacy holds.
12. As a patient, I want to delete one or all prescriptions after confirming, so that nothing remains.
13. As an offline patient, I want the device copy deleted now and the server copy on reconnect, so that I know what happened.
14. As a patient, I want my photo gone within 24 hours, so that it does not linger.
15. As a patient, I want to ask a question when the server no longer has its copy, so that the saved prescription still works.

## Implementation Decisions

**Save:** **R7.1** device holds medicines, explanation, chat, clips. **R7.2** photo not kept past 24 h on device or server. **R7.3** person labels, saved on the server as soon as one is chosen, and on reconnect, for the account that chose it, if it could not be reached (R12.45). The newest choice from any device is kept. **R7.4** list contents. **R7.5** the list and the privacy screen say that prescriptions stay in the account until deleted; clearing the phone's storage does not remove them.

**Server retention:** photo within 24 h, for every page; shared audio 48 h; medicine list, explanation, chat and clips until the patient deletes them (R12.44). Scans refused, failed, never finished or with no owner are deleted whole after 24 h. Reminder calls stop after the days on the paper, or 24 h after the scan if it gives none. **R7.6** if the server no longer has the prescription, a new question sends the saved medicine list from the device; the server validates its shape and does not trust it blindly.

**Send:** **R7.7** intro, medicines in order, safety line, all from existing clips except intro. **R7.8** intro says whose and how many; no numbering for one. **R7.9** build in background when clips are ready. **R7.10** changing person rebuilds the intro with a short wait on the button. **R7.11** phone share sheet. **R7.12** label "Send" if only the general sheet is possible, else "Send on WhatsApp". **R7.13** computer: Download plus WhatsApp link message. **R7.14** m4a, mono, 64 kbps, under 3 MB for five medicines, named `nuskha-prescription.m4a`. **R7.15** fall back to separate clips.

**Link:** **R7.16** random, 22+ characters, no name. **R7.17** player, safety line, expiry only. **R7.18** after 48 h "This link has expired" and the file is gone. **R7.19** no indexing.

**Delete:** **R7.20** one or all, confirmed. **R7.21** removes device copy, server copy, photo, clips and links together. Deleting all removes every prescription the user has on the server, in any status and on any device, with its conversations (R12.46). **R7.22** offline handling. A delete that is waiting, of one or of everything, survives a reload and runs only for the account that asked. "Delete everything" keeps what was added after it, and covers an upload still being stored. Until it is done, the list says that some are still on the server. A scan being deleted is in no list and its paper counts as new, even while a file is left. **R7.23** hourly cleanup job. A photo's file is deleted at 22 h, so that it is gone within 24 h even if one run fails, and it is never shown once 24 h old. What could not be deleted is tried again on the next run.

Access to read or delete needs the id and the device secret (P3).

## Testing Decisions

Tests check what a user or caller can observe, never internal functions or model prompts.

- **Server API seam (main):** call the app's route handlers as the client does, with Sarvam, the database and file storage replaced by fakes.
- **Browser seam:** the running app with the same fakes, only for what the API cannot show (screens, playback, offline, install).
- Real Sarvam accuracy is measured by the evaluation script (Quality and launch), not by these tests.

Done when:
- [ ] A prescription opens and plays next day with no internet.
- [ ] The family file arrives in WhatsApp and plays on iPhone and Android.
- [ ] The share sheet opens on the first tap, on a slow connection.
- [ ] A deleted prescription's link stops working at once.
- [ ] A shortened-time test proves the 24 h and 48 h limits, and that the prescription outlives its photo.
- [ ] Changing one character of an id or link shows nothing.

## Out of Scope

Payments, provider-managed multi-clinic sync.

## Planned updates: Auth and DB-backed state

Two follow-up specs replace browser-session storage and `localStorage`:

### Supabase Auth: email OTP, user-owned conversations, RLS ([#156](https://github.com/nornslabs/nuskha/issues/156))
- Install `@supabase/ssr`. Add a browser client, a cookie-based App Router server client, and middleware to refresh the session.
- Single `/login` page for email one-time code (no password): enter email, then enter the 6-digit code.
- Route handlers and server components read the user from the server client and return `401` when signed out. `/scan`, `/conversations`, and `/api/*` sit behind auth; signed-out visits to `/scan` and `/conversations` redirect to `/login`.
- Add `user_id uuid references auth.users(id)` on `conversations` (and migrate/backfill or delete unowned rows). Enable RLS on `conversations`, `scans` (currently `prescriptions` in `supabase/migrations/`), `scan_turns`, `call_attempts`, and `prefs` with `select`, `insert`, `update`, and `delete` policies restricted to `auth.uid() = user_id`.
- Create conversations with the current user's id and filter the conversations list by the session user.
- **Done when:** signed-out `/scan` and `/conversations` redirect to `/login`; two accounts see only their own conversations; sessions survive refresh and a new tab; `pnpm build` and `pnpm lint` pass.

### Remove `localStorage`, keep state in the database ([#157](https://github.com/nornslabs/nuskha/issues/157))
- Remove every `localStorage` call across `app`, `components`, and `lib` (conversation id, language, answer mode, and any remaining keys).
- Read `conversation_id` from the URL and the server response.
- Store language and answer mode in a `prefs` row in Supabase keyed by `user_id`, read on the server and written on change.
- Keep routes, components, voice flow, and the rest of the schema unchanged.
- **Done when:** `grep -rn "localStorage" app components lib` returns nothing; clearing site data and reloading keeps language and answer mode intact and opens the conversation from the URL; `pnpm build` and `pnpm lint` pass.

## Further Notes

Suggested day: Dec 27. Audio joining depends on the Foundation check.
