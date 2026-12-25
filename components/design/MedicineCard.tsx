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
  /** Said about this medicine, across the foot of the card. */
  children?: ReactNode;
};

const tone = ({ warning }: CardLine, calm: string) => (warning ? "text-warning font-semibold" : calm);

export function MedicineCard({ medicine, index = 0, playing = false, children }: MedicineCardProps) {
  const { name, strength, food, days, frequency } = medicineLines(medicine);
  const boxes = shownBoxes(medicine);
  const unit = doseUnit(medicine);

  return (
    <article
      data-playing={playing || undefined}
      className={classNames(
        "flex flex-wrap items-center gap-3 rounded-3xl border border-hairline bg-card p-4 wrap-anywhere",
        styles.card,
      )}
      style={{ "--card-index": index } as CSSProperties}
    >
      <div className="min-w-36 flex-1">
        <h3 className={classNames("text-medicine", tone(name, ""))}>
          {name.text}
          {!strength.warning && <span className="font-normal whitespace-nowrap text-ink-secondary"> {strength.text}</span>}
        </h3>
        {strength.warning && <p className={classNames("text-label", tone(strength, ""))}>{strength.text}</p>}
        <p className={classNames("text-label", tone(food, "text-ink-secondary"))}>{food.text}</p>
        <p className={classNames("text-label", tone(days, "font-semibold"))}>{days.text}</p>
        {frequency && <p className={classNames("text-body", tone(frequency, "font-semibold"))}>{frequency.text}</p>}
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
