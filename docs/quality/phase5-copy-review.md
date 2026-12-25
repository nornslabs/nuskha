# Phase 5 fixed explanation copy review

Review target: the fixed fallback sentences and safety line used when the explanation model response fails validation.

Generate the current text for reviewers with `pnpm phase5:copy-review`. The packet is assembled from the runtime fallback code so it cannot silently drift from the text patients hear and read. Keep reviewer decisions in the ledger below.

## Review criteria

For each language, ask a native speaker to read the summary, safety line, and fallback for a medicine with checked, unclear, and missing fields. Confirm that the wording:

- sounds natural when read aloud and is easy to understand;
- keeps the medicine name and checked instructions intact;
- says unclear or missing details need confirmation without presenting them as facts;
- does not state what a medicine is for or add medical advice.

Record the reviewer's approval or exact corrections below. `Pending` means the wording has not been approved by a native speaker.

## Review ledger

| Language | Code | Reviewer | Reviewed on | Decision | Corrections or notes |
| --- | --- | --- | --- | --- | --- |
| English | `en-IN` | Pending | Pending | Pending | |
| Hindi | `hi-IN` | Pending | Pending | Pending | |
| Bengali | `bn-IN` | Pending | Pending | Pending | |
| Marathi | `mr-IN` | Pending | Pending | Pending | |
| Tamil | `ta-IN` | Pending | Pending | Pending | |
| Telugu | `te-IN` | Pending | Pending | Pending | |
| Kannada | `kn-IN` | Pending | Pending | Pending | |
| Gujarati | `gu-IN` | Pending | Pending | Pending | |
| Punjabi | `pa-IN` | Pending | Pending | Pending | |
| Malayalam | `ml-IN` | Pending | Pending | Pending | |
| Odia | `od-IN` | Pending | Pending | Pending | |

Do not mark a language approved until its reviewer has checked the actual fixed copy shown by the app. Keep the reviewer's corrections here and apply them to the product copy before approval.
