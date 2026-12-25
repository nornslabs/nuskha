# 3. App screens with sample data

**Issue:** [#4](https://github.com/nornslabs/nuskha/issues/4)  
**Needs:** phases 2  
**See:** `docs/design/phone`

## Problem Statement

The patient needs a path they can follow without help, and the screens must be buildable while the logic is still being written.

## Solution

Every phone screen, clickable start to finish on sample data: Language, Home, Check the photo, Reading, Medicines, Ask by voice, Answer, Send to family.

## User Stories

1. As a first-time user, I want to pick my language once with English preselected, so that the app remembers it.
2. As a patient, I want Take photo, Upload and a message box on Home with the safety line, so that I can start at once.
3. As a patient, I want to see my photo large and retake it, so that I send a readable one.
4. As a patient, I want four real reading steps and a working Cancel, so that I know what is happening.
5. As a patient, I want to be told what a non-prescription looks like, with "Take another" or "Read it anyway", so that I can recover.
6. As a patient, I want a confirm step before "Read it anyway", so that I do not do it by accident.
7. As a patient, I want a banner when the app is not sure it is a prescription, so that I check the result.
8. As a patient, I want one card per medicine with Play all and Send to family, so that I see everything.
9. As a patient, I want to open one medicine and see times, food, days, the original line and Play, so that I can check it.
10. As a patient, I want "Please confirm" on an unclear field, so that I ask my pharmacist.
11. As a patient, I want "2 times a day" or "Only when needed" when there are no boxes, so that nothing is invented.
12. As a patient, I want the explanation in my language under each medicine, so that I can read it.
13. As a patient, I want to ask by voice with a live wave, timer, cancel and send, so that I need not type.
14. As a patient, I want my question, the answer, Play and the original line together, so that I can trust it.
15. As a patient, I want to choose whose prescription it is, listen first, then send or download, so that family gets the right one.
16. As a patient, I want saved prescriptions newest first with the number of details to confirm, so that I can find one.
17. As a patient, I want settings for answers, speed, text size, language, install, privacy and delete, so that the app suits me.
18. As a patient, I want plain privacy promises and "Delete everything", so that I stay in control.
19. As a patient with the microphone off, I want to see how to turn it on or type instead, so that I am not stuck.
20. As an offline patient, I want to open saved prescriptions, so that I still have my instructions.
21. As a patient who cannot read, I want a Listen button on error screens, so that I understand what went wrong.
22. As a patient, I want Back to close a sheet, then go back one screen, never leaving mid-reading, so that I do not lose work.
23. As a patient in Text mode, I want nothing to play by itself, so that there is no surprise sound.
24. As a patient in Voice and text mode, I want new answers to play after I have tapped something, so that I hear them.
25. As a patient, I want changing language to explain the open prescription again, so that it matches my choice.
26. As a patient, I want clear screens for upload failure, slow reading, camera refusal, audio loading or failure, no medicines and no saved items, so that I know what to do.
27. As a patient, I want to confirm before anything is deleted, so that I do not lose it by mistake.
28. As a patient who asks before adding a prescription, I want "Please add your prescription first.", so that I know the next step.

## Implementation Decisions

Sixteen screens: Language, Home, Check the photo, Reading, Not a prescription, Medicines, One medicine, Ask by voice, Answers, Send to family, Saved prescriptions, Settings, Privacy and safety, Microphone off, Offline, Install. Match the phone design screenshots.

Built on sample data shaped like the data shapes in the parent issue, so real results drop in.

States the design does not show, built from existing parts (ask for a design if one looks wrong):
- **R3.1** Banner: "We are not fully sure this is a prescription. Please check the result."
- **R3.2** Confirm before "Read it anyway".
- **R3.3** "Please confirm" on one field.
- **R3.4** Medicine without boxes.
- **R3.5** Up to 15 medicines, one, and none.
- **R3.6** Audio loading; audio failed with retry.
- **R3.7** Upload failed, reading took too long, something went wrong.
- **R3.8** Camera refused: offer Upload.
- **R3.9** Confirm before any delete.
- **R3.10** No saved prescriptions yet.
- **R3.11** Question before any prescription.
- **R3.12** Explanation in an Indian language under each medicine.

Behaviour: **R3.13** Back button rule. **R3.14** Text mode never autoplays. **R3.15** Voice mode autoplays only after a tap. **R3.16** Error messages have pre-recorded audio in all 11 languages. **R3.17** Language change re-explains.

## Testing Decisions

Tests check what a user or caller can observe, never internal functions or model prompts.

- **Server API seam (main):** call the app's route handlers as the client does, with Sarvam, the database and file storage replaced by fakes.
- **Browser seam:** the running app with the same fakes, only for what the API cannot show (screens, playback, offline, install).
- Real Sarvam accuracy is measured by the evaluation script (Quality and launch), not by these tests.

This phase is tested at the browser seam.

Done when:
- [ ] A person completes the main path on a phone without help.
- [ ] Every screen and extra state opens from a test menu.
- [ ] All 16 screens match their pictures.
- [ ] The path works by voice and taps alone.
- [ ] Everything fits a 360-wide phone at Large text.

## Out of Scope

Real reading, explaining, speech and storage; tablet and large-screen layouts.

## Further Notes

Suggested days: Dec 25-26. Can run alongside Scan and read. R3.16 and R3.17 are completed once speech and explanation exist.
