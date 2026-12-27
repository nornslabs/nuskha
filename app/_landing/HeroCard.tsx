import { classNames } from "@/lib/design/class-names";
import { DOSE_TIMES } from "@/lib/design/medicine-lines";
import { TEXT } from "@/lib/text";
import styles from "./HeroCard.module.css";
import { daysText, METFORMIN, wordsOnPaper } from "./sample";

const words = TEXT.landing.hero;
const { times, shortTimes, units, dot, noDose } = TEXT.medicine;

/** One handwritten line with everything Nuskha says about it: the card's last stage. */
export function HeroCard() {
  const { name, strength, food, doses } = METFORMIN;

  return (
    <div role="group" aria-label={words.card} className={styles.card}>
      <div className={styles.paper}>
        <p className={styles.onPaper}>{words.onPaper}</p>
        <p className={styles.handwriting}>
          {wordsOnPaper(METFORMIN).map(({ written }) => written).join(" ")}
        </p>
      </div>
      <div className={classNames(styles.part, styles.meaning)}>
        <div>
          <p className={styles.name}>
            {name} <span className={styles.strength}>{strength}</span>
          </p>
          <p className={styles.how}>
            {food && words.food(food)}{" "}
            <span className={styles.days}>{daysText(METFORMIN)}</span>
          </p>
        </div>
        <div className={styles.times}>
          {DOSE_TIMES.map((time) => (
            <span
              key={time}
              role="img"
              aria-label={doses[time] ? dot(times[time], String(doses[time]), units.tablet, false) : noDose(times[time])}
              className={styles.time}
            >
              <span data-dot={doses[time] ? "filled" : "empty"} className={styles.dot} />
              {shortTimes[time]}
            </span>
          ))}
        </div>
      </div>
      <div className={styles.part}>
        <div className={styles.wave} />
        <p className={styles.spoken}>{words.spoken}</p>
      </div>
      <div className={classNames(styles.part, styles.ask)}>
        <p className={styles.question}>{words.question}</p>
        <p className={styles.answer}>{words.answer}</p>
      </div>
    </div>
  );
}
