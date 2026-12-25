import { Suspense } from "react";
import { Haze } from "@/components/design/Haze";
import { App } from "@/app/app/_components/App";

type Props = { params: Promise<{ id: string }> };

async function ConversationContent({ params }: Props) {
  const { id } = await params;
  return <App start="medicines" conversationId={id} />;
}

export default function ConversationPage({ params }: Props) {
  return (
    <Suspense fallback={<Haze />}>
      <ConversationContent params={params} />
    </Suspense>
  );
}
