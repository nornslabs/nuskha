import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getSessionUser } from "@/lib/auth/session";
import { getServices } from "@/lib/services";
import { TEXT } from "@/lib/text";

async function ConversationsList() {
  await connection();
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/conversations");

  const conversations = await getServices().database.listConversations(user.id);

  return (
    <main className="min-h-dvh bg-page text-ink p-6">
      <div className="mx-auto max-w-xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-section text-ink">{TEXT.auth.conversationsTitle}</h1>
          <Link
            href="/scan"
            className="rounded-2xl bg-ink text-page px-4 py-2.5 text-label"
          >
            {TEXT.auth.newScan}
          </Link>
        </div>

        {conversations.length === 0 ? (
          <div className="rounded-3xl bg-card border border-hairline p-6 text-body text-ink-secondary">
            {TEXT.auth.noConversations}
          </div>
        ) : (
          <ul className="space-y-3">
            {conversations.map((conv) => (
              <li key={conv.id}>
                <Link
                  href={`/app?conversation_id=${encodeURIComponent(conv.id)}`}
                  className="block rounded-2xl bg-card border border-hairline px-5 py-4 hover:border-coral transition-colors"
                >
                  <p className="text-medicine text-ink">{TEXT.auth.conversationLabel}</p>
                  <p className="text-label text-ink-secondary mt-1">
                    {new Date(conv.createdAt).toLocaleString()}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}

export default function ConversationsPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-page" />}>
      <ConversationsList />
    </Suspense>
  );
}
