# Evaluation

One command puts the test photos through the app's own scan (R10.1) and scores what comes out against labels written by hand. It uses the real services and spends Sarvam credits.

```bash
pnpm eval            # every table
pnpm eval reading    # one table: reading, gate or speed
```

It needs `SARVAM_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `BLOB_READ_WRITE_TOKEN` in `.env.local`, the migrations applied, and no `NUSKHA_FAKES`. Each scan is deleted from the database and file storage once it is scored.

## The test set

It stays on your own machine, in `samples/eval/`, which is gitignored (P6):

- the photos, numbered by kind (`.jpg`, `.jpeg`, `.png`, `.webp` or `.pdf`): prescriptions `rx-01.jpg`, pharmacy bills `bill-01.jpg`, lab reports `lab-01.jpg`, and blank, blurred or random photos `junk-01.jpg`. No other names are accepted, so that a file name cannot carry a person's name.
- `labels.json`, written by hand before the first run. Copy [`labels.example.json`](labels.example.json) (made-up medicines).

## Label format

`bills`, `labReports` and `junk` are lists of file names, and may be left out. `prescriptions` has one entry per photo, and one per medicine line, in the order written on the paper. There is no field for a patient, doctor or clinic, and an unknown field is refused. Do not write any of those names in a value either.

| Field | Write |
|---|---|
| `photo` | the file name |
| `language` | optional: the language chosen for the scan, `en-IN` if left out |
| `name` | the medicine name as written, without "Tab", "Cap" and so on, and without a strength written with a unit |
| `strength` | as written, such as `"500 mg"` |
| `timesADay` | `"1-0-1"` when the paper gives morning, noon and night (`HS` is `"0-0-1"`); a number for `OD`, `BD`, `TDS` and the like; `"sos"` for only when needed |
| `food` | `"before"` or `"after"`; anything else as written |
| `days` | a number |

For any of the last four, `""` means the paper says nothing, and `"?"` means something is written that you cannot read yourself.

## How a line is scored

For name, strength, times a day, food and days:

- **Correct**: the app gives what the label says, or gives nothing where the paper says nothing. Capitals, spaces and punctuation are ignored.
- **Said "not clear"**: the app flags the value ("Please confirm", "Not clear") or leaves out something that is written. A flagged value counts here even if it happens to be right or wrong.
- **Wrong**: the app gives, without a flag, something the label does not say. This includes morning-noon-night boxes where the paper gives no times, and any value for `"?"`.

Lines are paired by name, and any left over in the order written. A labelled line the app does not list is Wrong in all five details. Lines the app lists that are not on the paper are counted below the table.

A photo the app cannot read at all is not scored; the table says how many prescriptions and lines that leaves out. If the gate stops a prescription, it is read after "Read it anyway", and the table says so.

## The gate table

Every photo, prescriptions included, is uploaded and taken as far as the gate's answer, so no credits are spent on reading it here. Each row gives the number of photos of that kind, and how many were:

- **Accepted**: the app went on to read it.
- **Stopped**: the gate refused it.
- **Stopped and named**: of the stopped bills and reports, those the app called a pharmacy bill or a lab report.
- **No answer**: the gate call failed, so it counts as neither.

A `Wrong:` line above the table names each photo the gate got wrong.

## The speed table

10 runs, one at a time, over the labelled prescriptions in order, starting again from the first if there are fewer than 10. Each run is timed from sending the photo to the explanation being ready (spec 05), asking every 2 seconds as the screen does. Voice is not in it. It runs on your computer and not on a phone, so the upload from a phone is not in it either.

The table gives the number of runs, how many finished and failed, the median and the slowest, then every run. A failed run is shown as `failed` and ranks behind every run that finished: the slowest is then `failed`, and so is the median if half of the runs or more failed. A `Run …: failed` line above the table says why.

## What may be published

The printed tables and the `Wrong:` and `failed` lines hold counts, positions and times only. What the paper says and what the app read are in `.cache/eval/reading.md`, which is gitignored and must never be published.

## Adding a table

Add an `EvalSection` (`section.ts`) to `SECTIONS` in `command.ts`. `scanPhoto` in `scan.ts` takes a photo through the app's scan.

## Choosing the agent's model

A separate command, because it needs no test photos and touches no account but Sarvam. It answers two questions for the V2 agent (issue 201): which model picks the right tool, and how long a spoken answer takes.

```bash
# Right tool, per model and language: tool choice, most tokens in a reply
pnpm eval:agent tools auto 4096
# V1 beside the agent: model, reasoning, tool choice, most tokens, repeats
pnpm eval:agent timing sarvam-105b low auto 4096 5
```

It needs only `SARVAM_API_KEY`. The questions, the tools they should lead to and the prescriptions are in `eval/agent/`, and all of them are made up. Raw replies go to `.cache/eval/agent/`, or to the folder in `EVAL_OUTPUT_DIR`.

The plan, fixed before the first live run:

- Both models get the same prompt, tools and settings, with reasoning off. `sarvam-105b` is also run with low reasoning, as an extra row, since `sarvam-105b-conversations` cannot reason.
- Every question is asked three times. Only the first tool call counts. An API error, a malformed call, a reply with no call and a wrong tool are different counts.
- The model with the most right tools is chosen. If two are within 5 of 90, the faster is. The extra row is chosen only if it wins by more than 5.
- V1 and the agent are timed on the same questions, turn about, from the question's text reaching the answer code to the whole spoken answer (WAV) being back on the computer that asked. Recording, transcription, the phone's download, playing the sound and the database are not in it.
- **Added after the first run:** that run forced a tool call (`tool_choice: "required"`), and Sarvam then did no reasoning at all, even on the row with low reasoning. So the same questions, unchanged, are asked again with `"auto"`, Sarvam's default. The same rule picks between all the rows of both runs.
- **Added after the second run:** with low reasoning, some replies used all 2,048 tokens on reasoning and never called a tool. They now have their own count, "Cut off", and the `"auto"` run and the timing are repeated with 4,096 tokens. V1 is also timed on a question it answers, because it refuses the lookup questions in one short sentence.
- The medicine lookup is canned and takes no time, so openFDA's time comes on top.
