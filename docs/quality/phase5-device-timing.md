# Phase 5 device and timing validation

This sheet records physical-device checks for playback and the Phase 5 timing targets. Do not fill a row from a desktop browser emulation; the silent-mode check requires a physical device.

## Procedure

1. Use a representative prescription photo and note the selected explanation language.
2. On a physical iPhone, enable Silent mode. On a physical Android phone, set the ring mode to silent. Tap Play and confirm speech is audible.
3. Make speech unavailable for a run. Confirm the full explanation remains readable and the failed clip can be retried after service returns.
4. Record these times from a monotonic clock or browser performance trace:
   - **Photo to finished result:** photo submission to the complete explanation becoming available.
   - **Ready to text:** scan-ready response to all explanation text becoming visible.
   - **Text to first clip:** explanation text visible to the first playable clip being ready.
5. Repeat the end-to-end timing run 100 times under the intended network conditions. Preserve the individual results, not only the average.

## Pass criteria

- Audio plays in silent mode on both iPhone and Android.
- When speech is unavailable, the text remains usable and the user can retry.
- Ready-to-text is under 1 second.
- Text-to-first-clip is under 4 seconds.
- At least 95 of 100 photo-to-finished-result runs complete within 22 seconds.

## Device evidence

| Device and OS | Browser / installed app | Language | Ring mode | Speech failure and retry | Result / notes | Reviewer and date |
| --- | --- | --- | --- | --- | --- | --- |
| Pending | Pending | Pending | Pending | Pending | Pending | Pending |
| Pending | Pending | Pending | Pending | Pending | Pending | Pending |

## Timing evidence

Record each run in milliseconds in a CSV with this exact header, then run `pnpm phase5:timing results.csv`. The report checks that there are exactly 100 runs, every ready-to-text time is under 1 second, every text-to-first-clip time is under 4 seconds, and at least 95 photo-to-finished-result runs are under 22 seconds.

```csv
run,device,network,ready_to_text_ms,text_to_first_clip_ms,photo_to_finished_ms
1,"iPhone model and OS",Wi-Fi,0,0,0
```

Keep the physical-device evidence above separate from timing data; Chromium emulation does not count as iPhone or Android silent-mode evidence.

| Run | Device | Network | Ready to text | Text to first clip | Photo to finished result | Pass under 22 seconds? | Notes |
| --- | --- | --- | ---: | ---: | ---: | --- | --- |
| Pending | Pending | Pending | Pending | Pending | Pending | Pending | |

**Completed runs:** 0 / 100

**Runs within 22 seconds:** 0 / 100

**95 of 100 threshold met:** Pending
