"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { DOWNLOAD } from "@/components/design/icons";
import { promptInstall, useInstall } from "@/app/app/_store/install";
import { TEXT } from "@/lib/text";
import styles from "./InstallButton.module.css";

/** Triggers the browser's PWA install prompt directly when available, otherwise opens /app. */
export function InstallButton() {
  const { installed, canPrompt } = useInstall();
  const [busy, setBusy] = useState(false);

  if (canPrompt && !installed) {
    async function handleInstall() {
      setBusy(true);
      try {
        await promptInstall();
      } catch (error) {
        console.warn("Landing install prompt failed:", error);
      } finally {
        setBusy(false);
      }
    }

    return (
      <button type="button" disabled={busy} onClick={() => void handleInstall()} className={styles.button}>
        <Icon d={DOWNLOAD} className="size-[17px] fill-none stroke-current stroke-[1.7]" />
        {TEXT.landing.install}
      </button>
    );
  }

  return (
    <Link href="/app" className={styles.button}>
      <Icon d={DOWNLOAD} className="size-[17px] fill-none stroke-current stroke-[1.7]" />
      {TEXT.landing.install}
    </Link>
  );
}
