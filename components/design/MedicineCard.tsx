import type { CSSProperties, ReactNode } from "react";
import { classNames } from "@/lib/design/class-names";
import { DOSE_TIMES, doseUnit, medicineLines, shownBoxes, type CardLine } from "@/lib/design/medicine-lines";
import type { Medicine } from "@/lib/records";
import styles from "./Medicine.module.css";
import { TabletDot } from "./TabletDot";

export type MedicineCardProps = {
  medicine: Medicine;
  /** Place in the list, so cards rise in turn. */
  index?: number;
  /** While this medicine's audio plays, its dots pulse. */
  playing?: boolean;
  /** Makes the whole card open the medicine. */
  onOpen?: () => void;
  /** Optional page badge (e.g. "Page 1") for multi-page prescriptions. */
  pageLabel?: string;
  /** Said about this medicine, across the foot of the card. */
  children?: ReactNode;
};

const tone = ({ warning }: CardLine, calm: string) => (warning ? "text-warning font-semibold" : calm);

export function MedicineCard({ medicine, index = 0, playing = false, onOpen, pageLabel, children }: MedicineCardProps) {
  const { name, strength, food, days, frequency } = medicineLines(medicine);
  const boxes = shownBoxes(medicine);
  const unit = doseUnit(medicine);
  const title = (
    <>
      {name.text}
      {strength && !strength.warning && <span className="font-normal whitespace-nowrap text-ink-secondary"> {strength.text}</span>}
    </>
  );

  return (
    <article
      data-playing={playing || undefined}
      className={classNames(
        "relative flex flex-wrap items-center gap-3 rounded-3xl border border-hairline bg-card p-4 wrap-anywhere",
        styles.card,
      )}
      style={{ "--card-index": index } as CSSProperties}
    >
      <div className="min-w-36 flex-1">
        <h3 className={classNames("text-medicine", tone(name, ""))}>
          {onOpen ? (
            // Stretched over the card, so a tap anywhere on it opens the medicine.
            <button
              type="button"
              onClick={onOpen}
              className="cursor-pointer text-left after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ink"
            >
              {title}
            </button>
          ) : (
            title
          )}
        </h3>
        {strength?.warning && <p className={classNames("text-label", tone(strength, ""))}>{strength.text}</p>}
        {food && <p className={classNames("text-label", tone(food, "text-ink-secondary"))}>{food.text}</p>}
        <p className={classNames("text-label", tone(days, "font-semibold"))}>{days.text}</p>
        {frequency && <p className={classNames("text-body", tone(frequency, "font-semibold"))}>{frequency.text}</p>}
        {pageLabel && (
          <span className="mt-1 inline-flex w-fit items-center rounded-full border border-hairline bg-page px-2 py-0.5 text-label text-ink-secondary">
            {pageLabel}
          </span>
        )}
      </div>
      {boxes && (
        <div className="flex items-start gap-1">
          {DOSE_TIMES.map((time, i) => (
            <TabletDot key={time} index={i} time={time} amount={boxes[i]} unit={unit} pulsing={playing} />
          ))}
        </div>
      )}
      {children && <div className="w-full border-t border-hairline pt-3">{children}</div>}
    </article>
  );
}
