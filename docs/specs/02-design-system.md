# 2. Design system (Coral haze)

**Issue:** [#3](https://github.com/nornslabs/nuskha/issues/3)  
**Needs:** phases 1  
**See:** `docs/design/phone/02-home.jpg`, `06-medicines.jpg`, `08-voice.jpg`

## Problem Statement

Screens cannot be built quickly or consistently without a shared look, parts and motion.

## Solution

A Coral haze design system: colours, type, reusable parts and motion, shown on one internal page. Design screenshots (phone home, medicines and voice screens) are in the repo's design folder.

## User Stories

1. As a patient, I want large, calm, readable screens, so that I can use the app with weak eyes.
2. As a patient, I want to choose Small, Medium or Large text, so that every screen stays usable.
3. As a patient who reads an Indian script, I want enough line height and a font for my script, so that letters are not clipped.
4. As a patient, I want big buttons, so that I can tap them reliably.
5. As a patient who dislikes movement, I want the app to stay still when my phone asks for less motion, so that I am comfortable.
6. As a patient on a mid-range phone, I want smooth motion that never delays information, so that the app feels quick.
7. As a keyboard user, I want every control reachable with a visible focus ring, so that I can use it without touch.
8. As a colour-blind or screen-reader user, I want meaning never carried by colour alone, so that I understand tablet dots.
9. As a developer, I want one page showing every part in every state, so that screens are quick to build.

## Implementation Decisions

**Colours:** page `#f7f6f4`; text and main buttons `#14151c`; secondary text `#5b5d66`; faded headline word `#7a7c86` (large only); coral `#dc5426` (dots, waves, ticks); coral small text `#b03d0e`; warning text `#a5300c`; your message and selected time `#fde3d9`; empty dot `#ecedf0`; cards white with a 7% black hairline.

**Haze:** four blurred shapes (pink `#f5b9ae` wide base, coral `#ee6f42` main glow, orange `#e4581f` hot spot, cream `#f8e6cf` corner) under a ~10% grain. Top half on home and status screens, a short strip on chat and settings, most of the screen on voice.

**Type:** Inter Tight everywhere; Kalam only for text copied from the paper. Phone sizes/weights: home headline 40/600, screen headline 32-36/600, section title 24/600, medicine name 16/600, body 15/400, label 13/500, safety line 12/400. Headlines: letter spacing about -4.5%, line height 1.03. Indian scripts: line height at least 1.5.

**Parts:** button (black, white, text-only; 52 high, fully rounded); icon button (44+); choice chips; segmented switch; medicine card (name, food, days, and boxes or a frequency sentence); tablet dot (filled, empty, pulsing); message (yours right and tinted, Nuskha's left without bubble); audio row (play, wave, original line); message box (add, text, mic; mic becomes Send while typing); sheet (slides up on phone, centred larger); step list (done, now, waiting); status screen (icon, headline, one sentence, two buttons); dotted capsule; dotted voice wave.

**Motion:** haze drifts in 9-13 s loops; capsule dots gather in 1.2 s then float and tilt, move away from a finger, spin on tap; headlines and buttons rise in turn (0.7 s); medicine cards rise (0.6 s, 0.13 s apart) then dots pop (0.5 s); coral reading line sweeps the photo (1.7 s loop); answers appear word by word (0.07 s); playing moves the wave and pulses dots; mic ring every 2.6 s; press shrinks slightly (0.18 s).

- **R2.1** Animate position, size and opacity only; never blur.
- **R2.2** With reduced motion, show finished states.
- **R2.3** Motion never delays information.
- **R2.4** Stop drawing when hidden.
- **R2.5** Contrast at least 4.5:1 (3:1 large headlines), checked over the haze.
- **R2.6** Full keyboard use with visible focus.
- **R2.7** Colour is never the only signal; dots have labels such as "Morning, 1 tablet".

## Testing Decisions

Tests check what a user or caller can observe, never internal functions or model prompts.

- **Server API seam (main):** call the app's route handlers as the client does, with Sarvam, the database and file storage replaced by fakes.
- **Browser seam:** the running app with the same fakes, only for what the API cannot show (screens, playback, offline, install).
- Real Sarvam accuracy is measured by the evaluation script (Quality and launch), not by these tests.

Done when:
- [ ] One internal page shows every part in every state.
- [ ] The home screen matches the design side by side on a real phone.
- [ ] Motion is smooth on a mid-range Android phone.
- [ ] Every part works at Large text and with reduced motion.

## Out of Scope

Real data, prescription logic, tablet and large-screen layouts.

## Further Notes

Suggested day: Dec 25.
