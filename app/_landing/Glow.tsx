import { classNames } from "@/lib/design/class-names";
import styles from "./Glow.module.css";

/** The soft colour behind the hero and the word section. `className` places and sizes it. */
export function Glow({ className }: { className: string }) {
  return (
    <div aria-hidden="true" className={classNames(styles.glow, className)}>
      <div className={classNames(styles.shape, styles.pink)} />
      <div className={classNames(styles.shape, styles.coral)} />
      <div className={classNames(styles.shape, styles.cream)} />
    </div>
  );
}
