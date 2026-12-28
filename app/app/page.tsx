import { connection } from "next/server";
import { Suspense } from "react";
import { isAgentEnabled } from "@/lib/agent/answer";
import { getUserPhoneStatus } from "@/lib/auth/phones";
import { getSessionUser } from "@/lib/auth/session";
import { getServices } from "@/lib/services";
import { App } from "./_components/App";

async function HomeApp() {
  await connection();
  const user = await getSessionUser();
  const [prefs, phoneStatus] = user
    ? await Promise.all([
        getServices().database.getPrefs(user.id),
        getUserPhoneStatus(user.id).catch(() => null),
      ])
    : [null, null];
  return (
    <App
      start="home"
      account={user?.id ?? null}
      initialLanguage={user ? (prefs?.language ?? null) : "en-IN"}
      initialAnswerMode={prefs?.answerMode ?? "voice"}
      initialPhoneStatus={phoneStatus}
      agentEnabled={isAgentEnabled()}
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
