"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { TEXT } from "@/lib/text";
import styles from "./Header.module.css";

/** Shows "Dashboard" (/app) when signed in, otherwise "Sign in" (/login). */
export function AuthButton() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let active = true;
    let subscription: { unsubscribe: () => void } | null = null;
    try {
      const supabase = createBrowserSupabaseClient();
      void supabase.auth.getSession().then(({ data }) => {
        if (active) setSignedIn(Boolean(data.session));
      });
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        if (active) setSignedIn(Boolean(session));
      });
      subscription = data.subscription;
    } catch {
      // Missing Supabase browser config (e.g., fake/test mode) stays on "Sign in".
    }
    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, []);

  return (
    <Link href={signedIn ? "/app" : "/login"} className={styles.signIn}>
      {signedIn ? TEXT.landing.header.dashboard : TEXT.auth.signIn}
    </Link>
  );
}
