"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { TEXT } from "@/lib/text";

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/app";
  return raw;
}

export function LoginForm() {
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));

  const [step, setStep] = useState<"email" | "sent">("email");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSendLink(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setError(TEXT.auth.emailRequired);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const supabase = createBrowserSupabaseClient();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      if (nextPath !== "/app") callbackUrl.searchParams.set("next", nextPath);
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: trimmed,
        options: { shouldCreateUser: true, emailRedirectTo: callbackUrl.toString() },
      });
      if (otpError) {
        setError(otpError.message || TEXT.auth.sendFailed);
        return;
      }
      setEmail(trimmed);
      setStep("sent");
    } catch {
      setError(TEXT.auth.sendFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-dvh bg-page text-ink flex items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-3xl bg-card border border-hairline p-7 shadow-sm">
        <p className="text-label text-coral-text uppercase tracking-wider mb-2">{TEXT.appName}</p>
        <h1 className="text-section text-ink mb-2">
          {step === "email" ? TEXT.auth.signInTitle : TEXT.auth.linkSentTitle}
        </h1>
        <p className="text-body text-ink-secondary mb-6">
          {step === "email" ? TEXT.auth.signInSubtitle : TEXT.auth.linkSentSubtitle(email)}
        </p>

        {error && (
          <p role="alert" className="text-body text-warning bg-tint rounded-xl px-4 py-3 mb-4">
            {error}
          </p>
        )}

        {step === "email" ? (
          <form onSubmit={handleSendLink} className="space-y-4">
            <label className="block">
              <span className="text-label text-ink block mb-1.5">{TEXT.auth.emailLabel}</span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={TEXT.auth.emailPlaceholder}
                className="w-full rounded-2xl border border-hairline bg-page px-4 py-3 text-body text-ink focus:outline-none focus:ring-2 focus:ring-coral"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-2xl bg-ink text-page py-3.5 text-medicine disabled:opacity-50"
            >
              {busy ? TEXT.auth.sendingLink : TEXT.auth.sendLink}
            </button>
          </form>
        ) : (
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStep("email");
                setError(null);
              }}
              className="text-label text-ink-secondary underline"
            >
              {TEXT.auth.differentEmail}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleSendLink}
              className="text-label text-coral-text underline"
            >
              {TEXT.auth.resendLink}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
