# 4. Scan and read

**Issue:** [#5](https://github.com/nornslabs/nuskha/issues/5)\
**Needs:** phases 1\
**See:** `docs/design/phone/03`, `04`, `05`, `06`

## Problem Statement

A photo of a handwritten prescription must become a correct list of medicines, or be clearly refused. Guessing here harms people.

## Solution

The phone shrinks and uploads the photo; the server gates it, reads it, tidies shorthand into plain values, marks each field's confidence and hands over to explanation.

## User Stories

1. As a patient, I want to upload a photo or PDF, so that I can use whatever I have.
2. As a patient with a multi-page PDF, I want to be told only the first page is read, so that I do not assume all of it was.
3. As a patient, I want a too-large or wrong file refused before upload, so that I do not waste data.
4. As a patient, I want my photo turned upright and its location removed, so that it reads well and stays private.
5. As a patient, I want to see progress and a retry after 60 seconds, so that I am not left waiting.
6. As a patient, I want closing the app halfway to resume where it left off, so that I need not start again.
7. As a patient, I want a pharmacy bill, lab report or discharge summary refused and named, so that no medicines are invented.
8. As a patient, I want to override a refusal after confirming, with a warning that stays, so that a real prescription is not blocked.
9. As a patient, I want partial reads shown as partial, so that I do not think the list is complete.
10. As a patient, I want a plain "no medicines found" screen, so that I know it was not an error.
11. As a patient, I want `1-0-1` shown exactly as written, so that I take it at the right times.
12. As a patient, I want `BD` shown as "2 times a day" without boxes, so that times are not invented.
13. As a patient, I want an unreadable dose shown "Not clear", so that I never see a made-up number.
14. As a patient, I want the original line kept for every medicine, so that my pharmacist can check it.
15. As a patient, I want medicine names never "corrected", so that I get the right medicine.

## Implementation Decisions

Flow: shrink to 1600 px long side and upload, gate, read, tidy, confidence, explain.

**Upload:** **R4.1** photos and PDFs, first page only and say so. **R4.2** fix orientation, strip location. **R4.3** reject size/type before upload.

**Progress:** **R4.4** upload returns an id at once; the app polls every 2 s. **R4.5** each poll advances at most one step; concurrent polls never run a step twice. **R4.6** stop after 60 s with retry. **R4.7** statuses: `uploaded`, `checking`, `rejected`, `reading`, `explaining`, `ready`, `failed`.

**Gate:** **R4.8** runs before reading, never alongside. **R4.9** categories: Prescription, Pharmacy bill, Lab report, Discharge summary, Other; write a short description for each. **R4.10** no match means Other.

| Result | Action |
|---|---|
| Prescription >= 0.75, no review flag | Continue |
| Prescription 0.5 up to 0.75, review flag, or no score | Continue with "not fully sure" banner |
| Prescription < 0.5 | Stop: "We could not tell if this is a prescription" |
| Another type | Stop: name it, e.g. "This looks like a pharmacy bill" |
| Unknown | Stop: "This does not look like a prescription" |
| Mixed | Stop: "This photo has more than one document" |

- **R4.11** Past a stop only via "Read it anyway" plus confirm; the banner stays.

**Read:** **R4.12** schema = the Medicine shape in the parent issue, read from the paper only; generic name only if written; also the patient's name and age, the doctor's name and the general advice, kept only when read clearly and used to speak to the patient. **R4.13** default language setting and basic mode; advanced only if accuracy is poor. **R4.14** partial is shown as partial. **R4.15** no medicines is a result, not an error.

**Tidy:** **R4.16** follow the boxes table in the parent. **R4.17** keep the original line. **R4.18** if written pattern and read number disagree, keep the pattern, mark `check`. **R4.19** never change a name.

**Check first:** treat `completed`, `partially_completed`, `failed`, `rejected` and `cancelled` as final for both gate and read. The gate may return no score.

## Testing Decisions

Tests check what a user or caller can observe, never internal functions or model prompts.

- **Server API seam (main):** call the app's route handlers as the client does, with Sarvam, the database and file storage replaced by fakes.
- **Browser seam:** the running app with the same fakes, only for what the API cannot show (screens, playback, offline, install).
- Real Sarvam accuracy is measured by the evaluation script (Quality and launch), not by these tests.

Tidying cases, all must pass:

| Written | Times/day | Boxes | Food | Days |
|---|---|---|---|---|
| `1-0-0 BF x 15 days` | 1 | 1,0,0 | Before | 15 |
| `1-0-1 PC x 30 days` | 2 | 1,0,1 | After | 30 |
| `BD x 5/7` | 2 | None | Not written | 5 |
| `TDS` | 3 | None | Not written | Not written |
| `HS` | 1 | 0,0,1 | Not written | Not written |
| `SOS` | Not set | None | Not written | Not written |
| `1-1-1-1` | 4 | None, `check` | Not written | Not written |
| `1/2-0-1/2` | 2 | ½,0,½ | Not written | Not written |
| `1-0-0 x ~~` | 1 | 1,0,0 | Not written | Not clear |

Done when:
- [ ] A clear prescription becomes a correct list on a real phone.
- [ ] A bill, a lab report and a blurred photo are stopped before reading.
- [ ] An unreadable dose shows "Not clear".
- [ ] Every tidying case passes.
- [ ] Closing halfway and reopening resumes.
- [ ] Gate and total time recorded for 10 runs.

## Out of Scope

Explanation, speech, saving.

## Further Notes

Suggested days: Dec 25-26. Connects to the screens phase.
