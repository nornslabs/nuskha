# 11. Landing page

**Issue:** [#12](https://github.com/nornslabs/nuskha/issues/12)\
**Needs:** phases 2 and 8, and the email sign-in\
**Design:** approved. See `docs/design/landing/`\
**Written against:** `main` @ `b6b7021`

## Problem Statement

A visitor has no way to understand Nuskha before opening the app. Today `/` sends everyone straight to `/app`, which can be opened without signing in.

## Solutionr

A page at `/` that explains Nuskha in ten seconds, offers the app to install, and leads to sign-in. After sign-in, the person lands on `/app`.

## User Stories

1. As a son or daughter, I want to see how it helps with a parent's medicines, so that I can decide to use it.
2. As a judge, I want to see the product working, so that I can assess it quickly.
3. As a visitor, I want one clear Install button that always does something.
4. As a visitor, I want to sign in and arrive in the app, so that I can start.
5. As a returning user, I want to skip sign-in if I am already signed in.
6. As a visitor, I want to see that it refuses to guess and is not medical advice, so that I trust it.

## Design files

| File                                        | Shows                                                                     |
| ------------------------------------------- | ------------------------------------------------------------------------- |
| `docs/design/landing/preview/index.html`    | The live design with all motion. Open it in a browser, no internet needed |
| `computer.jpg`, `tablet.jpg`, `phone.jpg`   | The full page at 1440, 820 and 390 wide                                   |
| `hero-1-paper.jpg` to `hero-4-question.jpg` | The four stages of the hero card                                          |
| `word-picked.jpg`, `word-unclear.jpg`       | A chosen word, and one that cannot be read                                |

The preview is a reference, not production code. Do not copy `support.js` into the app. The drawing functions `field` (hero capsule), `flow` (word section) and `wave` (voice) in `index.html` hold the exact maths and can be ported.

---

## Flow

| Visitor                           | Goes                                                                |
| --------------------------------- | ------------------------------------------------------------------- |
| Signed out, taps **Sign in**      | `/login`, then the email link, then `/app`                          |
| Signed in, opens `/`              | Sees the page. **Sign in** becomes **Open app**, straight to `/app` |
| Signed out, opens `/app` directly | `/login`, then back to `/app`                                       |
| Taps **Install app**              | Installs. The app opens at `/app`, so sign-in comes first if needed |
| Opens the installed app           | `/app`. Never sees the landing page                                 |

- **R11.1** The page is at `/`. Remove the `/` to `/app` redirect in `next.config.ts` and rewrite `tests/api/root-redirect.test.ts`.
- **R11.2** Add `/app` to `PROTECTED_PAGE_PREFIXES` in `proxy.ts`. `tests/api/auth.test.ts` now expects signed-out `/app` to be allowed, so change that test.
- **R11.3** After sign-in, go to `/app` unless `next` names another page in the app. `LoginForm` and `app/auth/callback/route.ts` already do this.
- **R11.4** A signed-in person who opens `/login` goes to `/app`. `proxy.ts` already does this.
- **R11.5** With `/app` protected, remove the signed-out notices and sign-up prompts in `HomeScreen.tsx` and `AppNameHeader.tsx`, or they become unreachable code.
- **R11.6** Signing out returns to `/`.
- **R11.7** Do not make the page wait for the sign-in check. Draw it with **Sign in**, then switch to **Open app** once known. Leave `/` out of the `proxy.ts` session lookup.

### Check first: these can break the flow

1. **Email link on an installed iPhone app.** The link opens in Safari, and Safari does not share its sign-in with an app on the Home Screen. The person may be signed in on Safari and still signed out in the app. Test on a real iPhone. If it fails, also put a 6-digit code in the email and add a code box to `LoginForm`, using Supabase `verifyOtp`.
2. **Offline opening.** `public/sw.js` keeps `/app` for use without internet. A signed-out `/app` now redirects, and the worker does not keep redirected pages. Confirm that a signed-in person can still open saved prescriptions in flight mode, and that installing the worker while signed out fails quietly and works after sign-in.
3. **Install from `/`.** The manifest's `scope` is `/app`, and this page is outside it. Test whether Chrome offers the install here on Android and a computer. If not, the button goes to `/app` with the install screen open. Do not widen `scope` to `/`, because shared audio links at `/s` must stay in the browser.

## Install button

Reuse `useInstall` and `promptInstall` from `app/app/_store/install.ts`. Do not write a second version. Move it to `lib/` if both pages need it.

| Situation                          | Tap does                                                 |
| ---------------------------------- | -------------------------------------------------------- |
| Browser has offered an install     | Opens the browser's own prompt                           |
| iPhone or iPad                     | Opens a sheet with the steps in `TEXT.install.iosSteps`  |
| Any other browser, or no offer yet | Opens a sheet with `TEXT.install.howTo`, and **Sign in** |
| Already installed                  | The label is **Open app** and it goes to `/app`          |

- **R11.8** The button is never dead. Chrome may wait until a person has spent about 30 seconds on the page before it offers an install, so an early tap often has no prompt.
- **R11.9** One install button, the same for everyone. No choice of Android, iPhone or computer.
- **R11.10** The preview fakes "Installing" and "Open app" with a timer. In the real page, change the label only on the browser's `appinstalled` event.
- **R11.11** The sheets have no picture yet. Use the existing `Sheet` component.

---

## The page

English only. All words go in a new `lib/text/landing.ts`.

### 1. Header

Logo, then links to Example, How it works and Privacy, then **Sign in**. The links hide under 720 wide.

### 2. Hero

- **Headline:** Your prescription, in plain words
- **Text:** Take a photo. Nuskha explains every medicine in your language, and reads it to you.
- **Main button:** Install app. **Link:** See an example, which scrolls to section 3
- **Note:** For phone and computer. No app store needed.

On the right, one card sits over a dotted capsule and grows through four stages:

| Stage    | Shows                                                | Lasts  |
| -------- | ---------------------------------------------------- | ------ |
| Paper    | One handwritten line with a scan line moving over it | 1.7 s  |
| Meaning  | Name, food, days, and Morn / Noon / Night dots       | 1.9 s  |
| Voice    | A dotted wave, and the sentence word by word         | 3.8 s  |
| Question | A question and its answer                            | 3.6 s  |
| Closing  | Folds back to the paper line                         | 0.85 s |

It then moves to the next medicine: Metformin, Telmisartan, Pantoprazole.

- **R11.12** Change the medicine only after the card has fully closed. Otherwise the new name appears for a moment beside the old medicine's tablets.
- **R11.13** The dots near the pointer grow. The capsule tilts slowly.

Below it, the 11 languages by name.

### 3. Example (`#example`)

- **Headline:** Three lines of handwriting. _Thirty days of medicine._ The second sentence is grey
- **Text:** What those lines ask you to take, one dot for each tablet. When something isn't clear, Nuskha tells you. It never guesses.

A 30-day board. Filled dots are tablets, tiny grey dots are days after the course ends, and hollow fading rings mean the days are not clear.

| Medicine           | Rows                            | Note                                 |
| ------------------ | ------------------------------- | ------------------------------------ |
| Pantoprazole 40 mg | Morning, days 1 to 15           | 15 days                              |
| Metformin 500 mg   | Morning and Night, days 1 to 30 | 30 days                              |
| Telmisartan 40 mg  | Morning, all rings              | Days not clear. Ask your pharmacist. |

- **R11.14** Telmisartan never shows a filled dot. This row proves that Nuskha does not guess.
- **R11.15** The app has no 30-day board. This section explains the paper and must not claim it as a feature.

### 4. Touch a word (`#how`)

- **Headline:** Touch a word. See what it means.
- **Text:** Pick anything on the paper and Nuskha shows you the plain version. If it can't read something, it says so.

The paper is on the left and the meaning on the right. Picking a word turns it coral, draws a line to the matching medicine, tints the matching box and shows the meaning at the top.

| Medicine        | Name                | Times                                    | Food                     | Days                                  |
| --------------- | ------------------- | ---------------------------------------- | ------------------------ | ------------------------------------- |
| Pantoprazole 40 | Pantoprazole, 40 mg | `1-0-0` One tablet in the morning        | `BF` Take it before food | `× 15 d` For 15 days                  |
| Metformin 500   | Metformin, 500 mg   | `1-0-1` One in the morning, one at night | `PC` Take it after food  | `× 30 d` For 30 days                  |
| Telmisartan 40  | Telmisartan, 40 mg  | `1-0-0` One tablet in the morning        | Empty (rule S1)          | `× ~~` Not clear. Ask your pharmacist |

The pictures show "Food not written" for Telmisartan. Leave it out: rule S1 does not mention a missing food timing.

- **R11.16** Words change by hover with a mouse, by tap, and by keyboard. Each is a real button that says whether it is chosen.
- **R11.17** Until someone picks a word, it moves to the next every 2.6 s. The first pick stops that for good.
- **R11.18** No box around the section. One thin line above and one below run the full width of the screen.
- **R11.19** The background has the hero's glow, plus coral and white dots flowing in slow waves. A ring of larger dots spreads from the chosen word. Dots stay small and faint behind text.
- **R11.20** Under 960 wide, the meaning goes below the paper and the joining line is hidden.

### 5. Install again, and facts (`#privacy`)

- **Headline:** Keep Nuskha on your phone
- **Text:** It installs from this page and opens like any other app. It works on your computer too.

| Fact        | Detail                                  | Must be true               |
| ----------- | --------------------------------------- | -------------------------- |
| 24 hours    | Then your photo is deleted              | The daily cleanup job runs |
| No password | Sign in with your email                 | Email sign-in              |
| Offline     | Saved prescriptions still open and play | Check 2 above passes       |
| Family      | Send the audio to someone at home       | Family share               |

- **R11.21** If one of these stops being true, remove it from the page the same day.

### 6. Footer

The safety line from rule S6, word for word.

---

## Look

Use the tokens in `app/globals.css` and the fonts in `app/fonts.ts`. Add no new colours or fonts.

| Item                    | Value                                        |
| ----------------------- | -------------------------------------------- |
| Content width           | 1120, with 32 side space, or 20 on a phone   |
| Headline                | 40 to 58, weight 600, letter spacing -0.05em |
| Section headline        | 27 to 35. "Touch a word" is 32 to 46         |
| Text                    | 15. Hero text 17. Notes 12 to 13             |
| Buttons                 | 46 high, fully round. The main one is ink    |
| Hero card               | 362 wide, corner 18                          |
| Paper and meaning cards | Corners 14 and 22                            |
| Breakpoints             | 960 and 720                                  |

**Glow:** three soft shapes, fainter than in the app: pink `rgb(245 185 174)` at 62%, coral `rgb(238 111 66)` at 42% and cream `rgb(248 230 207)` at 90%, each fading to nothing. They drift over 9 to 14 s. Do not use the app's `Haze`, which is much stronger.

**Dots:** every 13 px in the hero, every 14 px in the word section. The existing `DottedCapsule` has a different shape and larger dots, so this needs its own painter. Reuse the canvas runner in `lib/design/dots/` if it fits.

- **R11.22** Dots draw at about 30 frames a second, and stop when their section is off screen or the tab is hidden.
- **R11.23** With reduced motion on, nothing moves by itself. The card shows its last stage, Metformin's `1-0-1` is chosen, and picking words still works.
- **R11.24** All words and buttons are in the page before any script runs.

## Page details

- **R11.25** Title: "Nuskha: your prescription, in plain words". Add a description and a sharing picture of the hero.
- **R11.26** No invented reviews, user counts or logos. Accuracy numbers may be added later, only from `pnpm eval` and with the sample size.

## Testing Decisions

Tests check what a visitor can observe, at the browser seam with the same fakes.

- [ ] `/` shows the page, signed in or out.
- [ ] Signed out: **Sign in**, then the email link, ends on `/app`.
- [ ] Signed out: opening `/app` goes to `/login`, then back to `/app`.
- [ ] Signed in: the header says **Open app**.
- [ ] The install button does something in all four situations.
- [ ] Picking `× ~~` says "Not clear. Ask your pharmacist".
- [ ] The words can be used with a keyboard only.
- [ ] No sideways scrolling from 360 to 1920 wide.
- [ ] Reduced motion shows a complete, still page.
- [ ] Matches the pictures at 1440, 820 and 390, except Telmisartan's empty food box.
- [ ] The three "Check first" items are tested on real phones, with results written down.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e` and `pnpm safety` pass.

## Out of Scope

Voice samples for each language, a sample prescription visitors can try, the demo video, accuracy results, translations of this page, and Google sign-in. The approved design does not include them.

## Further Notes

Build in this order: the still page with its text, the sign-in flow, the install button, the word section, then the moving dots. If time runs out, the page still works without the dots.
