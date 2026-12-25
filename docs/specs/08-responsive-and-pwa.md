# 8. All screens and install

**Issue:** [#9](https://github.com/nornslabs/nuskha/issues/9)  
**Needs:** phases 3, 7  
**See:** `docs/design/tablet`, `docs/design/large-screen`

## Problem Statement

The app must feel right on phone, tablet and computer, be installable and work offline.

## Solution

One adaptive app with tablet and large layouts, installable as a PWA, opening saved prescriptions offline.

## User Stories

1. As a tablet user, I want a side menu with New prescription, saved items, Settings and Privacy, so that I move quickly.
2. As a computer user, I want the chat and a prescription panel side by side, so that I see both.
3. As a computer user, I want the panel to show "Every day" morning, noon and night, so that I see the routine.
4. As a patient, I want medicines without written times listed under "Other", so that no time is invented.
5. As a patient, I want "Photo deleted for your privacy" after 24 hours, so that I know why it is gone.
6. As a computer user, I want to drop a photo or PDF on Home, so that uploading is easy.
7. As a computer user, I want Take photo to use my webcam, or only Upload if there is none, so that I am not offered what cannot work.
8. As a patient, I want rotating or resizing to keep my recording, typed message and open prescription, so that nothing is lost.
9. As a patient, I want to install after my first result and "Not now" respected for 30 days, so that I am not nagged.
10. As an iPhone user, I want the Share then Add to Home Screen steps, so that I can install.
11. As an offline patient, I want the app to open and play saved prescriptions, so that I have my instructions anywhere.
12. As an offline patient, I want my typed question kept on the offline screen, so that I need not retype it.
13. As a patient, I want Delete to really delete, so that no browser cache keeps my results.
14. As a patient, I want updates to load on the next open, so that nothing changes mid-use.

## Implementation Decisions

| Width | Layout |
|---|---|
| Under 720 | Phone, one column; saved prescriptions on own screen |
| 720-1099 | Tablet: side menu 236 and main area |
| 1100+ | Large: side menu 272, chat, prescription panel 336 |

- **R8.1** one adaptive app. **R8.2** side menu contents. **R8.3** right panel: photo and "Every day". **R8.4** only written times; others under "Other". **R8.5** chat column max 680. **R8.6** sheets slide up on phone, centred larger. **R8.7** drag and drop on large. **R8.8** webcam or Upload only. **R8.9** text on the clean side of the haze, picture on the glow. **R8.10** resize loses nothing.
- **R8.11** installable on Android, iPhone, computers; full screen at `/app`. **R8.12** dotted capsule icon on black, all sizes including maskable. **R8.13** offer after first finished prescription; "Not now" hides 30 days. **R8.14** iPhone steps.
- **R8.15** opens offline. **R8.16** saved items open and play. **R8.17** reading/asking show offline screen, keeping the question. **R8.18** server results never enter the general browser cache; only app storage holds prescriptions. **R8.19** new version loads on next open.

Match the tablet and large-screen design screenshots.

## Testing Decisions

Tests check what a user or caller can observe, never internal functions or model prompts.

- **Server API seam (main):** call the app's route handlers as the client does, with Sarvam, the database and file storage replaced by fakes.
- **Browser seam:** the running app with the same fakes, only for what the API cannot show (screens, playback, offline, install).
- Real Sarvam accuracy is measured by the evaluation script (Quality and launch), not by these tests.

This phase is tested at the browser seam.

Done when:
- [ ] All 14 tablet and 14 large-screen pictures match.
- [ ] No sideways scrolling from 360 to 1920.
- [ ] Installed on a real Android phone, iPhone and computer.
- [ ] In flight mode a saved prescription opens and plays.
- [ ] The whole app works by keyboard on a computer.

## Out of Scope

Native apps.

## Further Notes

Suggested day: Dec 28.
