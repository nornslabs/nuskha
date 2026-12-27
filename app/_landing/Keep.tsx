import { classNames } from "@/lib/design/class-names";
import { TEXT } from "@/lib/text";
import { InstallButton } from "./InstallButton";
import styles from "./Keep.module.css";
import page from "./Page.module.css";

const { keep, facts } = TEXT.landing;
const HEADLINE = "privacy-headline";

/** Install again, and four facts. A fact that stops being true comes off the same day (R11.21). */
export function Keep() {
  return (
    <section id="privacy" aria-labelledby={HEADLINE} className={classNames(page.wrap, styles.keep)}>
      <div className={styles.copy}>
        <h2 id={HEADLINE} className={page.headline}>{keep.headline}</h2>
        <p className={page.text}>{keep.text}</p>
        <InstallButton />
      </div>
      <dl className={styles.facts}>
        {facts.map(({ fact, detail }) => (
          <div key={fact}>
            <dt>{fact}</dt>
            <dd>{detail}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
