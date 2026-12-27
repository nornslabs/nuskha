import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { App } from "@/app/app/_components/App";
import { isAgentEnabled } from "@/lib/agent/answer";
import { getSessionUser } from "@/lib/auth/session";
import { loadConversationForUser } from "@/lib/conversations/load";
import { getServices } from "@/lib/services";

type PageProps = { params: Promise<{ id: string }> };

async function ConversationView({ params }: PageProps) {
  await connection();
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/conversations/${id}`)}`);

  const [prefs, conversation] = await Promise.all([
    getServices().database.getPrefs(user.id),
    loadConversationForUser(id, user.id),
  ]);

  if (!conversation) notFound();

  const newest = conversation.scans[0];
  const start = newest ? "medicines" : "home";

  return (
    <App
      start={start}
      account={user.id}
      initialLanguage={prefs?.language ?? newest?.language ?? "en-IN"}
      initialAnswerMode={prefs?.answerMode ?? "voice"}
      agentEnabled={isAgentEnabled()}
      initialConversation={conversation}
    />
  );
}

export default function ConversationPage({ params }: PageProps) {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-page" />}>
      <ConversationView params={params} />
    </Suspense>
  );
}
