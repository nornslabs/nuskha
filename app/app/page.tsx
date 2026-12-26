import { connection } from "next/server";
import { Suspense } from "react";
import { getSessionUser } from "@/lib/auth/session";
import { getServices } from "@/lib/services";
import { App } from "./_components/App";

async function HomeApp() {
  await connection();
  const user = await getSessionUser();
  const prefs = user ? await getServices().database.getPrefs(user.id) : null;
  return (
    <App
      start="home"
      isSignedIn={Boolean(user)}
      initialLanguage={user ? (prefs?.language ?? null) : "en-IN"}
      initialAnswerMode={prefs?.answerMode ?? "voice"}
    />
  );
}

export default function AppPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-page" />}>
      <HomeApp />
    </Suspense>
  );
}
