import { Button } from "@/components/design/Button";
import { Haze } from "@/components/design/Haze";
import { ReadingPhoto } from "@/components/design/ReadingPhoto";
import { StepList, type Step } from "@/components/design/StepList";
import { WIDE } from "@/components/design/wide-layout";
import { classNames } from "@/lib/design/class-names";
import { TEXT } from "@/lib/text";
import { AppNameHeader } from "./AppNameHeader";
import { PhotoPreview } from "./PhotoPreview";
import type { ScanFlow } from "./use-scan-flow";

/** The four steps. The one under way comes from what the server has done so far. */
function readingSteps({ status, recording, explanation }: ScanFlow): Step[] {
  const { gate, read, write, record } = TEXT.reading.steps;
  const written = status === "ready" || status === ("explaining" as string);
  const now = explanation ? 4 : recording ? 3 : written ? 2 : status === "reading" ? 1 : 0;
  return [gate, read, write, record].map((label, index) => ({
    label,
    state: index < now ? "done" : index === now ? "now" : "waiting",
  }));
}

type ReadingViewProps = { flow: ScanFlow; sample: boolean; onCancel: () => void };

/** The photo being read, with how far the reading has got. */
export function ReadingView({ flow, sample, onCancel }: ReadingViewProps) {
  return (
    <main className={classNames("flex min-h-dvh flex-col", WIDE.screen)}>
      {/* The haze ends where the words begin, at any text size (R2.5). */}
      <div className={classNames("relative isolate flex flex-1 flex-col", WIDE.picture)}>
        <Haze size="fill" />
        <AppNameHeader className={classNames("pb-1", WIDE.header)} />
        <div className="px-14 py-5 tablet:px-5">
          <ReadingPhoto className="rounded-2xl border border-hairline bg-card shadow-lg tablet:mx-auto tablet:max-w-82.5">
            <PhotoPreview file={flow.photo?.file ?? null} sample={sample} />
          </ReadingPhoto>
        </div>
      </div>
      <div
        className={classNames(
          "flex flex-col gap-3 px-5 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.875rem)] wrap-break-word",
          WIDE.words,
        )}
      >
        <h1 className={classNames("text-screen", WIDE.headline)}>{TEXT.reading.title}</h1>
        {flow.pages.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {flow.pages.map((page) => {
              const dotColor =
                page.status === "extracted"
                  ? "bg-emerald-600"
                  : page.status === "skipped"
                    ? "bg-ink-faded"
                    : page.status === "failed"
                      ? "bg-warning"
                      : "bg-coral";
              return (
                <span
                  key={page.page_index}
                  className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-card px-2.5 py-1 text-label"
                >
                  <span aria-hidden className={`size-2 rounded-full ${dotColor}`} />
                  {TEXT.scan.pageLabel(page.page_index + 1)}
                </span>
              );
            })}
          </div>
        )}
        {flow.summary && <p className="text-body">{flow.summary}</p>}
        <div aria-live="polite">
          <StepList steps={readingSteps(flow)} />
        </div>
        <Button variant="text" onClick={onCancel}>{TEXT.reading.cancel}</Button>
      </div>
    </main>
  );
}
