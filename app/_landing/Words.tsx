import { classNames } from "@/lib/design/class-names";
import { DOSE_TIMES } from "@/lib/design/medicine-lines";
import { TEXT } from "@/lib/text";
import { Glow } from "./Glow";
import page from "./Page.module.css";
import { daysText, METFORMIN, SAMPLE_MEDICINES, WORD_KINDS, wordsOnPaper, type SampleMedicine, type WordKind } from "./sample";
import styles from "./Words.module.css";

const words = TEXT.landing.how;
const HEADLINE = "how-headline";

/** Metformin's 1-0-1, until picking a word is built (#225). */
const CHOSEN = { medicine: METFORMIN, kind: "times" } as const;
const isChosen = (medicine: SampleMedicine, kind: WordKind) => medicine === CHOSEN.medicine && kind === CHOSEN.kind;

/** What a medicine's box says. The food box stays empty when the paper has no food timing (S1). */
function boxText(medicine: SampleMedicine, kind: WordKind) {
  switch (kind) {
    case "name":
      return `${medicine.name} ${medicine.strength}`;
    case "times":
      return medicine.paper.times.short;
    case "food":
      return medicine.food;
    case "days":
      return daysText(medicine) ?? words.daysNotClear;
  }
}

function Paper() {
  return (
    <div role="group" aria-label={words.paper} className={styles.paper}>
      {SAMPLE_MEDICINES.map((medicine) => (
        <div key={medicine.id} className={styles.line}>
          {wordsOnPaper(medicine).map(({ kind, written }) => (
            <button key={kind} type="button" data-kind={kind} aria-pressed={isChosen(medicine, kind)} className={styles.word}>
              {written}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

function MeaningRow({ medicine }: { medicine: SampleMedicine }) {
  return (
    <li data-chosen={medicine === CHOSEN.medicine || undefined} className={styles.row}>
      {WORD_KINDS.map((kind) => (
        <div
          key={kind}
          data-box={kind}
          data-chosen={isChosen(medicine, kind) || undefined}
          data-unclear={(kind === "days" && medicine.days === null) || undefined}
          className={styles.box}
        >
          {boxText(medicine, kind)}
          {kind === "times" && (
            <span aria-hidden="true" className={styles.dots}>
              {DOSE_TIMES.map((time) => (
                <span key={time} data-dot={medicine.doses[time] ? "filled" : "empty"} />
              ))}
            </span>
          )}
        </div>
      ))}
    </li>
  );
}

function Meanings() {
  const { written, meaning } = CHOSEN.medicine.paper[CHOSEN.kind];

  return (
    <div className={styles.meanings}>
      <div className={styles.chosen}>
        <p className={styles.chosenWord}>{written}</p>
        <p className={styles.chosenMeaning}>{meaning}</p>
      </div>
      <ul>
        {SAMPLE_MEDICINES.map((medicine) => (
          <MeaningRow key={medicine.id} medicine={medicine} />
        ))}
      </ul>
    </div>
  );
}

/** The sample paper, and what the chosen word on it means. */
export function Words() {
  const [first, second] = words.headline;

  return (
    <section id="how" aria-labelledby={HEADLINE} className={styles.section}>
      <Glow className={styles.glow} />
      <div className={classNames(page.wrap, styles.inner)}>
        <div className={classNames(page.intro, styles.intro)}>
          <h2 id={HEADLINE} className={styles.headline}>
            <span>{first}</span> <span>{second}</span>
          </h2>
          <p className={styles.text}>{words.text}</p>
        </div>
        <div className={styles.cards}>
          <Paper />
          <Meanings />
          <div aria-hidden="true" data-wire className={styles.wire}>
            <span />
            <span />
            <span />
          </div>
        </div>
      </div>
    </section>
  );
}
