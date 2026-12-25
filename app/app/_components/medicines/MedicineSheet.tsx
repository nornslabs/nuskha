import { Button } from "@/components/design/Button";
import { Icon } from "@/components/design/Icon";
import { PLAY, STOP } from "@/components/design/icons";
import { Sheet } from "@/components/design/Sheet";
import { classNames } from "@/lib/design/class-names";
import {
  detailLines,
  DOSE_TIMES,
  doseUnit,
  formatAmount,
  medicineLines,
  shownBoxes,
  type CardLine,
  type DoseUnit,
} from "@/lib/design/medicine-lines";
import type { Medicine } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { useClipPlayer, type Clip } from "../../_audio/use-clip-player";
import { useApp } from "../app-context";
import { DemoBadge } from "../demo/DemoBadge";

/** A value, marked when the patient should check it (S1). */
function Value({ line }: { line: CardLine }) {
  return <span className={classNames(line.warning && "font-semibold text-warning")}>{line.text}</span>;
}

/** Morning, noon and night, each with what to take then. */
function Times({ boxes, unit }: { boxes: readonly number[]; unit: DoseUnit }) {
  const words = TEXT.medicine;

  return (
    <div className="grid grid-cols-3 gap-2">
      {DOSE_TIMES.map((time, i) => {
        const amount = boxes[i];
        const filled = amount > 0;
        return (
          <div
            key={time}
            role="img"
            aria-label={
              filled
                ? words.dot(words.times[time], formatAmount(amount), words.units[unit], amount > 1)
                : words.noDose(words.times[time])
            }
            className={classNames(
              "flex min-w-0 flex-col items-center gap-2 rounded-2xl px-1 py-4 wrap-anywhere",
              filled ? "bg-tint" : "bg-dot-empty",
            )}
          >
            <span
              className={classNames(
                "text-medicine flex size-10 items-center justify-center rounded-full",
                filled ? "bg-coral text-card" : "bg-ink-faded/30 text-ink",
              )}
            >
              {filled ? formatAmount(amount) : TEXT.detail.none}
            </span>
            <span className="text-label">{words.times[time]}</span>
          </div>
        );
      })}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-t border-hairline py-3">
      <dt className="text-body text-ink-secondary">{label}</dt>
      <dd className="text-body ml-auto min-w-0 text-right font-semibold wrap-anywhere">{children}</dd>
    </div>
  );
}

/** Plays one medicine's clip. Closing the sheet stops it. */
function Hear({ clip }: { clip: Clip }) {
  const player = useClipPlayer();
  const words = TEXT.explanation;
  const mine = player.key === clip.key;
  const busy = mine && (player.status === "loading" || player.status === "playing");

  return (
    <div className="flex flex-col gap-2">
      <Button onClick={busy ? player.stop : () => player.play([clip])}>
        <Icon d={busy ? STOP : PLAY} className="size-5 fill-current" />
        {busy ? words.stop : TEXT.detail.hear}
      </Button>
      <p role="status" className="text-label empty:hidden">
        {mine && player.status === "loading" && words.loadingAudio}
        {mine && player.status === "failed" && words.audioFailed}
      </p>
      {mine && player.status === "failed" && (
        <Button variant="white" onClick={player.retry}>{words.retryAudio}</Button>
      )}
    </div>
  );
}

type MedicineSheetProps = {
  medicines: readonly Medicine[];
  /** None for a ready-made result, which has no sound and is marked "Demo". */
  clip?: (index: number) => Clip;
  photoUrl?: string | null;
  open: boolean;
  onClose: () => void;
};

/** One medicine to check: times, food, days and the line on the paper. */
export function MedicineSheet({ medicines, clip, photoUrl, open, onClose }: MedicineSheetProps) {
  const index = useApp().entry.data.medicine ?? 0;
  const medicine = medicines[index];
  if (!medicine) return null;

  const lines = medicineLines(medicine);
  const { form, originalLine } = detailLines(medicine);
  const boxes = shownBoxes(medicine);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={<Value line={lines.name} />}
      subtitle={
        <>
          {lines.strength && <Value line={lines.strength} />}
          {form && (
            <>
              {" "}
              <Value line={form} />
            </>
          )}
        </>
      }
    >
      {!clip && <DemoBadge />}
      {boxes && <Times boxes={boxes} unit={doseUnit(medicine)} />}
      {/* Without boxes, or with unsure ones, how often is said in words (R3.4). */}
      {lines.frequency && (
        <p className="text-medicine">
          <Value line={lines.frequency} />
        </p>
      )}
      <dl>
        {lines.food && (
          <Row label={TEXT.detail.food}>
            <Value line={lines.food} />
          </Row>
        )}
        <Row label={TEXT.detail.howLong}>
          <Value line={lines.days} />
        </Row>
        <Row label={TEXT.detail.onPaper}>
          <span className={classNames("font-paper font-normal", !originalLine.warning && "text-paper")}>
            <Value line={originalLine} />
          </span>
        </Row>
      </dl>
      {photoUrl && medicine.bbox && (
        <figure className="mt-2 flex flex-col gap-1.5">
          <div className="relative overflow-hidden rounded-2xl border border-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoUrl} alt="Prescription evidence" className="block w-full object-contain" />
            <div
              data-testid="evidence-bbox"
              className="pointer-events-none absolute rounded-lg border-2 border-coral bg-coral/15"
              style={{
                left: `${medicine.bbox.x * 100}%`,
                top: `${medicine.bbox.y * 100}%`,
                width: `${medicine.bbox.width * 100}%`,
                height: `${medicine.bbox.height * 100}%`,
              }}
            />
          </div>
          <figcaption className="text-label text-ink-secondary">
            This line is where {lines.name.text} came from.
          </figcaption>
        </figure>
      )}
      {clip && <Hear clip={clip(index)} />}
    </Sheet>
  );
}
