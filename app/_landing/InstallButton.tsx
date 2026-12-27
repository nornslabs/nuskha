import Link from "next/link";
import { Icon } from "@/components/design/Icon";
import { DOWNLOAD } from "@/components/design/icons";
import { TEXT } from "@/lib/text";
import styles from "./InstallButton.module.css";

/** Opens the app until installing from here is built (#224), so it always does something. */
export function InstallButton() {
  return (
    <Link href="/app" className={styles.button}>
      <Icon d={DOWNLOAD} className="size-[17px] fill-none stroke-current stroke-[1.7]" />
      {TEXT.landing.install}
    </Link>
  );
}
