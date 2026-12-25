# Nuskha: phase specs

Nuskha reads a photo of a prescription and explains it, in text and voice, in the patient's own language.

These specs split the original build doc into phases and match them to the approved Coral haze design. Read `00-product-rules.md` first. Every phase depends on it.

## The phases

Each spec mirrors a GitHub issue: phase N is issue #N+1, and the product rules are [#1](https://github.com/nornslabs/nuskha/issues/1). Change both together. The three demo languages are English, Hindi and Tamil.

| # | Spec | What exists at the end | Needs | Suggested day |
|---|---|---|---|---|
| 0 | [Product rules](00-product-rules.md) | Shared rules, words and decisions | – | Read first |
| 1 | [Foundation](01-foundation.md) | An empty app, live on a URL, that can reach Sarvam | 0 | Dec 25 |
| 2 | [Design system](02-design-system.md) | Coral haze colours, type, parts and motion | 1 | Dec 25 |
| 3 | [App screens](03-app-screens.md) | Every phone screen, clickable, with sample data | 2 | Dec 25–26 |
| 4 | [Scan and read](04-scan-and-read.md) | A photo becomes a checked list of medicines | 1 | Dec 25–26 |
| 5 | [Explain and speak](05-explain-and-speak.md) | Each medicine explained in text and voice | 4 | Dec 26 |
| 6 | [Ask](06-ask.md) | Spoken or typed questions, answered from the prescription only | 5 | Dec 27 |
| 7 | [Save, share and delete](07-save-share-delete.md) | Saved prescriptions, family audio, full deletion | 5 | Dec 27 |
| 8 | [All screens and install](08-responsive-and-pwa.md) | Tablet and large-screen layouts, installable, works offline | 3, 7 | Dec 28 |
| 9 | [Calling](09-calling.md) (stretch) | A phone call that reads the medicines and alerts family | 5, 7 | Dec 28 |
| 10 | [Quality and launch](10-quality-and-launch.md) | Measured accuracy, safety tests, demo and submission | 3–7 | Starts Dec 26, ends Dec 30 |
| 11 | [Landing page](11-landing-page.md) | Brief only. The design comes next | 2, 10 | After the product |

**Two people:** one takes 4, 5, 6 and 9. The other takes 2, 3, 7 and 8. Phases 3 and 4 run side by side because phase 3 uses sample data.

**If time runs short, cut in this order:** 9, then the install prompt in 8, then the large-screen side panel in 8. Never cut the safety tests in 10.

## Decide these before you start

Each has a default, so nobody is blocked. The reasons are in `00-product-rules.md`.

| | Question | Default used in these specs |
|---|---|---|
| Q1 | Should language names also show in their own script (Tamil + தமிழ்)? The design shows English only. | Yes, add the script under the English name |
| Q2 | Should the Voice/Text switch also sit on the chat screen? The design has it in Settings, the original doc wants it within thumb reach. | Keep it in Settings, add it to the chat only if testers miss it |
| Q3 | How long do saved prescriptions stay on the phone? | Until the user deletes them. The photo goes after 24 hours |
| Q4 | On a call, does "not yet" alert the family straight away? The original doc says both yes and no. | No. Check back once, then alert |
| Q5 | Is building before Dec 25 allowed by the hackathon? | Assume no until confirmed on Discord |

## What changed from the original doc

| Original | Now | Why |
|---|---|---|
| No keyboard anywhere | Voice first, typing allowed | The approved design has a message box |
| 12 languages | 11 | Sarvam's voices cover 11, so every language can be read and heard |
| Generic name may be "implied by the brand" | Only if written on the paper | Otherwise the app is guessing |
| Explain "what it is" for each medicine | Name, how to take it, how long | The purpose is not on the paper |
| Audio cached on the server's disk | Cached in file storage | Vercel does not keep files on disk between runs |
| Share file built after the tap | Built before the tap | Phones can block the share sheet if the app is still working |
| Reads the whole prescription in one background job | Moves one step each time the app checks progress | Survives short server time limits |
| Call result read from `output_agent_variables` | `final_agent_variables` for instant calls | That is the name in Sarvam's payload docs, checked Dec 24, 2026 |

## Design files

- **Live design with motion:** https://claude.ai/artifact/L5jRPkoH3ecLJU24Tyr8UK (private until you share it with your team)
- **Pictures:** `docs/design/phone` (16), `docs/design/tablet` (14), `docs/design/large-screen` (14)

The pictures show layout. Use the live design to judge motion.

## How to read a spec

- **Must** items are numbered, such as `R4.3`. Use the numbers in commits and tickets.
- **Done when** is the test for the phase. If one line fails, the phase is not done.
- **Check first** marks a fact that nobody has tested yet. Test it before you build on it.
