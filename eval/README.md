# Evaluation

One command puts the test photos through the app's own scan (R10.1) and scores what comes out against labels written by hand. It uses the real services and spends Sarvam credits.

```bash
pnpm eval            # every table
pnpm eval reading    # one table
```

It needs `SARVAM_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `BLOB_READ_WRITE_TOKEN` in `.env.local`, the migrations applied, and no `NUSKHA_FAKES`. Each scan is deleted from the database and file storage once it is scored.

## The test set

It stays on your own machine, in `samples/eval/`, which is gitignored (P6):

- the photos, named `rx-01.jpg`, `rx-02.jpg` and so on (`.jpg`, `.jpeg`, `.png`, `.webp` or `.pdf`). No other names are accepted, so that a file name cannot carry a person's name.
- `labels.json`, written by hand before the first run. Copy [`labels.example.json`](labels.example.json) (made-up medicines).

## Label format

One entry per photo, and one per medicine line, in the order written on the paper. There is no field for a patient, doctor or clinic, and an unknown field is refused. Do not write any of those names in a value either.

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

## What may be published

The printed table and the `Wrong:` lines hold counts and positions only. What the paper says and what the app read are in `.cache/eval/reading.md`, which is gitignored and must never be published.

## Adding a table

Add an `EvalSection` (`section.ts`) to `SECTIONS` in `command.ts`. `scanPhoto` in `scan.ts` takes a photo through the app's scan.
