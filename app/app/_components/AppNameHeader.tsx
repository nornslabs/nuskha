"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useContext, type ComponentProps } from "react";
import { classNames } from "@/lib/design/class-names";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { AppContext } from "./app-context";
import { useText } from "./use-text";
import { WideLanguage } from "./WideLanguage";

type AppNameHeaderProps = ComponentProps<typeof WideLanguage> & { className?: string };

/** The app's name on a phone. Wider screens have it in the side menu, and the language here. */
export function AppNameHeader({ className, choice }: AppNameHeaderProps) {
  const ctx = useContext(AppContext);
  const router = useRouter();
  const t = useText();

  async function handleSignOut() {
    try {
      const supabase = createBrowserSupabaseClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore client config errors in fake mode.
    }
    router.refresh();
  }

  return (
    <header
      className={classNames(
        "flex items-center justify-between gap-2 px-5 pt-[calc(env(safe-area-inset-top)+0.75rem)] tablet:justify-end",
        className,
      )}
    >
      <span className="text-medicine tablet:hidden">{t.appName}</span>
      <div className="flex items-center gap-2">
        <WideLanguage choice={choice} />
        {ctx?.isSignedIn ? (
          <button
            type="button"
            onClick={handleSignOut}
            className="rounded-full border border-hairline bg-card px-4 py-1.5 text-label text-ink-secondary cursor-pointer"
          >
            {t.auth.signOut}
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <Link
              href="/login?next=/app"
              className="rounded-full border border-hairline bg-card px-4 py-1.5 text-label text-ink-secondary"
            >
              {t.auth.signIn}
            </Link>
            <Link
              href="/login?next=/app"
              className="rounded-full bg-ink text-page px-4 py-1.5 text-label"
            >
              {t.auth.signUp}
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
