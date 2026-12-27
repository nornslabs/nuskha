import Link from "next/link";
import { classNames } from "@/lib/design/class-names";
import { TEXT } from "@/lib/text";
import styles from "./Header.module.css";
import { Logo } from "./Logo";
import page from "./Page.module.css";

const words = TEXT.landing.header;

export function Header() {
  return (
    <header className={classNames(page.wrap, styles.header)}>
      <div className={styles.end}>
        <Link href="/" className={styles.logo}>
          <Logo />
          {TEXT.appName}
        </Link>
      </div>
      <nav aria-label={words.links} className={styles.links}>
        <a href="#example" className={styles.link}>{words.example}</a>
        <a href="#how" className={styles.link}>{words.how}</a>
        <a href="#privacy" className={styles.link}>{words.privacy}</a>
      </nav>
      <div className={styles.end}>
        <Link href="/login" className={styles.signIn}>{TEXT.auth.signIn}</Link>
      </div>
    </header>
  );
}
