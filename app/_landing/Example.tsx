import type { CSSProperties } from "react";
import { classNames } from "@/lib/design/class-names";
import { DOSE_TIMES } from "@/lib/design/medicine-lines";
import { TEXT } from "@/lib/text";
import styles from "./Example.module.css";
import page from "./Page.module.css";
import { daysText, SAMPLE_MEDICINES, type SampleMedicine } from "./sample";

const words = TEXT.landing.example;
const BOARD_DAYS = Array.from({ length: 30 }, (_, day) => day);
const LABELLED_DAYS = [1, 5, 10, 15, 20, 25, 30];
const HEADLINE = "example-headline";

/** R11.14: when the days are not clear, no day is ever filled. */
function dayDot(days: number | null, day: number) {
  if (days === null) return "unclear";
  return day < days ? "filled" : "after";
}

function BoardRow({ medicine }: { medicine: SampleMedicine }) {
  const days = daysText(medicine);

  return (
    <li className={styles.medicine}>
      <p>
        <span className={styles.name}>{medicine.name}</span> <span className={styles.strength}>{medicine.strength}</span>
      </p>
      <div className={styles.rows}>
        {DOSE_TIMES.filter((time) => medicine.doses[time] > 0).map((time) => (
          <div key={time} className={styles.row}>
            <span className={styles.time}>{TEXT.medicine.times[time]}</span>
            <div aria-hidden="true" className={styles.days}>
              {BOARD_DAYS.map((day) => (
                <span
                  key={day}
                  data-dot={dayDot(medicine.days, day)}
                  className={styles.dot}
                  style={{ "--day": day } as CSSProperties}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className={classNames(styles.note, days === null && styles.unclear)}>{days ?? words.daysNotClear}</p>
    </li>
  );
}

/** The three lines of the paper as 30 days of tablets. The app has no such board (R11.15). */
export function Example() {
  const [first, second] = words.headline;

  return (
    <section id="example" aria-labelledby={HEADLINE} className={classNames(page.wrap, styles.example)}>
      <div className={classNames(page.intro, styles.intro)}>
        <h2 id={HEADLINE} className={page.headline}>
          {first} <span className={styles.second}>{second}</span>
        </h2>
        <p className={page.text}>{words.text}</p>
      </div>
      <ul>
        {SAMPLE_MEDICINES.map((medicine) => (
          <BoardRow key={medicine.id} medicine={medicine} />
        ))}
      </ul>
      <div aria-hidden="true" className={classNames(styles.medicine, styles.axis)}>
        <div className={styles.row}>
          <span className={styles.time}>{words.day}</span>
          <div className={styles.days}>
            {LABELLED_DAYS.map((day) => (
              <span key={day} style={{ gridColumn: day }}>{day}</span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
