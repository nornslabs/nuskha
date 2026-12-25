# 11. Landing page

**Issue:** [#12](https://github.com/nornslabs/nuskha/issues/12)  
**Needs:** phases 2, 10

## Problem Statement

A visitor has no way to understand Nuskha before opening the app.

## Solution

A page at `/` that explains Nuskha in ten seconds, shows it working and opens the app.

## User Stories

1. As a son or daughter, I want to see how it helps with a parent's medicines, so that I can decide to use it.
2. As a judge, I want to see the product working, so that I can assess it quickly.
3. As a patient sent a link, I want one button to open the app, so that I start easily.
4. As a visitor, I want to see that it refuses to guess and is not medical advice, so that I trust it.
5. As a visitor, I want to hear a sample voice per language, so that I know mine works.
6. As an installed user, I want to go straight to the app, so that I skip the page.

## Implementation Decisions

- **R11.1** lives at `/`; app stays at `/app`. **R11.2** Coral haze, English, phone to large. **R11.3** one main button. **R11.4** show photo, explanation, voice. **R11.5** show the refusal to guess. **R11.6** say it is not medical advice. **R11.7** no invented reviews, counts or logos; only measured results with sample sizes. **R11.8** installed users go to `/app`.

Suggested sections: headline with dotted capsule and button; how it works (photograph, listen, ask); send to family; what it will not do; languages with voice samples; privacy promises; accuracy results; button and safety line.

## Testing Decisions

Tests check what a user or caller can observe, never internal functions or model prompts.

- **Server API seam (main):** call the app's route handlers as the client does, with Sarvam, the database and file storage replaced by fakes.
- **Browser seam:** the running app with the same fakes, only for what the API cannot show (screens, playback, offline, install).
- Real Sarvam accuracy is measured by the evaluation script (Quality and launch), not by these tests.

Tested at the browser seam: the button opens the app, installed users are redirected, the layout fits all widths.

## Out of Scope

Marketing sites beyond this one page.

## Further Notes

**Information needed before this is ready for an agent:** an approved design; whether visitors can try a sample on the page; whether the demo video is on the page.
