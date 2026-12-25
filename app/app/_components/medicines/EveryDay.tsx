import { useId, type ReactNode } from "react";
import { classNames } from "@/lib/design/class-names";
import { DOSE_TIMES, doseUnit, formatAmount, medicineLines, shownBoxes, type CardLine } from "@/lib/design/medicine-lines";
import type { Medicine } from "@/lib/records";
import { TEXT } from "@/lib/text";

const WARNING = "font-semibold text-warning";
const KNOWN_FOOD: readonly string[] = Object.values(TEXT.medicine.food);

/** A line under a medicine's name, when there is something to say. */
function Note({ line }: { line: CardLine | null }) {
  if (!line) return null;
  return <span className={classNames("block text-label", line.warning ? WARNING : "text-ink-secondary")}>{line.text}</span>;
}

/** "Metformin, after food", and under it whatever has to be asked or confirmed. */
function Entry({ medicine, amount }: { medicine: Medicine; amount?: number }) {
  const { name, food, frequency } = medicineLines(medicine);
  // The card's own words run on after the name. Anything else gets its own line.
  const inline = food && !food.warning && KNOWN_FOOD.includes(food.text);
  // As on the card's dots: an amount other than one is written, so a half never looks like a whole.
  const unit = TEXT.medicine.units[doseUnit(medicine)];

  return (
    <li>
      <span className={classNames("text-medicine", name.warning && WARNING)}>{name.text}</span>
      {amount !== undefined && amount !== 1 && (
        <span className="text-medicine">{TEXT.panel.amount(formatAmount(amount), unit, amount > 1)}</span>
      )}
      {inline && <span className="text-medicine">{TEXT.panel.also(food.text)}</span>}
      <Note line={inline ? null : food} />
      <Note line={frequency} />
    </li>
  );
}

function Row({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();

  return (
    <div className="flex gap-3 border-b border-hairline py-3 last:border-b-0">
      <h3 id={id} className="w-16 shrink-0 text-label text-ink-secondary">{title}</h3>
      <ul aria-labelledby={id} className="flex min-w-0 flex-1 flex-col gap-1">{children}</ul>
    </div>
  );
}

/**
 * The medicines at morning, noon and night. Only times written on the paper place
 * a medicine; every other one is listed under Other (R8.4, S1).
 */
export function EveryDay({ medicines }: { medicines: readonly Medicine[] }) {
  // The list never changes order, so a medicine's place in it names it.
  const listed = medicines.map((medicine, key) => ({ medicine, key, boxes: shownBoxes(medicine) }));
  const untimed = listed.filter(({ boxes }) => !boxes?.some((amount) => amount > 0));

  return (
    <section>
      <h2 className="text-section">{TEXT.panel.everyDay}</h2>
      {DOSE_TIMES.map((time, at) => {
        const due = listed.flatMap(({ medicine, key, boxes }) =>
          boxes && boxes[at] > 0 ? [<Entry key={key} medicine={medicine} amount={boxes[at]} />] : [],
        );
        return (
          <Row key={time} title={TEXT.medicine.times[time]}>
            {due.length > 0 ? due : <li className="text-medicine">{TEXT.panel.nothing}</li>}
          </Row>
        );
      })}
      {untimed.length > 0 && (
        <Row title={TEXT.panel.other}>
          {untimed.map(({ medicine, key }) => (
            <Entry key={key} medicine={medicine} />
          ))}
        </Row>
      )}
    </section>
  );
}
