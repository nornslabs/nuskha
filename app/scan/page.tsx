import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { App } from "@/app/app/_components/App";
import { isAgentEnabled } from "@/lib/agent/answer";
import { getSessionUser } from "@/lib/auth/session";
import { getServices } from "@/lib/services";

async function AuthenticatedScan() {
  await connection();
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/scan");
  const prefs = await getServices().database.getPrefs(user.id);
  return (
    <App
      start="home"
      account={user.id}
      initialLanguage={prefs?.language ?? null}
      initialAnswerMode={prefs?.answerMode ?? "voice"}
      agentEnabled={isAgentEnabled()}
    />
  );
}

export default function ScanPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-page" />}>
      <AuthenticatedScan />
    </Suspense>
  );
}
