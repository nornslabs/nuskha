import { Icon } from "@/components/design/Icon";
import { CHEVRON_RIGHT } from "@/components/design/icons";
import { classNames } from "@/lib/design/class-names";
import { TEXT } from "@/lib/text";
import styles from "./Hero.module.css";
import { HeroCard } from "./HeroCard";
import { InstallButton } from "./InstallButton";
import page from "./Page.module.css";

const words = TEXT.landing.hero;

export function Hero() {
  return (
    <section className={classNames(page.wrap, styles.hero)}>
      <div className={styles.copy}>
        <h1 className={styles.headline}>{words.headline}</h1>
        <p className={styles.text}>{words.text}</p>
        <div className={styles.actions}>
          <InstallButton />
          <a href="#example" className={styles.seeExample}>
            {words.seeExample}
            <Icon d={CHEVRON_RIGHT} className="size-[15px] fill-none stroke-current stroke-2" />
          </a>
        </div>
        <p className={styles.note}>{words.note}</p>
      </div>
      <div className={styles.stage}>
        <HeroCard />
      </div>
    </section>
  );
}
