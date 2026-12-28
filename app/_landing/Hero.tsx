import { Icon } from "@/components/design/Icon";
import { CHEVRON_RIGHT } from "@/components/design/icons";
import { classNames } from "@/lib/design/class-names";
import { TEXT } from "@/lib/text";
import styles from "./Hero.module.css";
import { HeroStage } from "./HeroStage";
import { InstallButton } from "./InstallButton";
import page from "./Page.module.css";

const words = TEXT.landing.hero;

export function Hero() {
  return (
    <section className={classNames(page.wrap, styles.hero)}>
      <div className={styles.copy}>
        <h1 className={classNames(styles.headline, styles.rise)}>{words.headline}</h1>
        <p className={classNames(styles.text, styles.rise)} style={{ animationDelay: "0.08s" }}>{words.text}</p>
        <div className={classNames(styles.actions, styles.rise)} style={{ animationDelay: "0.16s" }}>
          <InstallButton />
          <a href="#example" className={styles.seeExample}>
            {words.seeExample}
            <Icon d={CHEVRON_RIGHT} className="size-[15px] fill-none stroke-current stroke-2" />
          </a>
        </div>
        <p className={classNames(styles.note, styles.rise)} style={{ animationDelay: "0.22s" }}>{words.note}</p>
      </div>
      <HeroStage />
    </section>
  );
}
