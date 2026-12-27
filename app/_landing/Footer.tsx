import { TEXT } from "@/lib/text";
import styles from "./Footer.module.css";
import page from "./Page.module.css";

export function Footer() {
  return (
    <footer className={page.wrap}>
      <div className={styles.footer}>
        <p>{TEXT.safetyLine}</p>
        <p>{TEXT.appName}</p>
      </div>
    </footer>
  );
}
