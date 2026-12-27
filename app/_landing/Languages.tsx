import type { Language } from "@/lib/records";
import { classNames } from "@/lib/design/class-names";
import { TEXT } from "@/lib/text";
import styles from "./Languages.module.css";
import page from "./Page.module.css";

/** In the order of the approved design. */
const SHOWN: readonly Language[] = [
  "en-IN", "hi-IN", "bn-IN", "mr-IN", "ta-IN", "te-IN", "kn-IN", "ml-IN", "gu-IN", "pa-IN", "od-IN",
];

export function Languages() {
  return (
    <ul aria-label={TEXT.landing.languages} className={classNames(page.wrap, styles.languages)}>
      {SHOWN.map((code) => (
        <li key={code}>{TEXT.language.englishNames[code]}</li>
      ))}
    </ul>
  );
}
