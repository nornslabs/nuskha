"use client";

import { Button } from "@/components/design/Button";
import { Haze } from "@/components/design/Haze";
import { Icon } from "@/components/design/Icon";
import { CROSS, LOCK, SEND_PLANE, TICK, TRASH } from "@/components/design/icons";
import { BackHeader } from "../_components/BackHeader";
import { useDeleteEverything } from "../_components/use-delete-everything";
import { useText } from "../_components/use-text";

export default function Privacy() {
  const t = useText();
  const words = t.privacy;
  const promises = [
    { icon: LOCK, ...words.promises.photo },
    { icon: TRASH, ...words.promises.kept },
    { icon: SEND_PLANE, ...words.promises.audio },
    { icon: TICK, ...words.promises.written },
    { icon: CROSS, ...words.promises.dose },
    { icon: LOCK, ...words.promises.memory },
  ];
  const deleteEverything = useDeleteEverything();

  return (
    <>
      <Haze size="strip" />
      <BackHeader />
      <main className="flex flex-1 flex-col gap-4 px-5 pt-2 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] tablet:mx-auto tablet:w-full tablet:max-w-150">
        <h1 className="animate-rise text-screen text-balance tablet:text-[calc(42px*var(--text-scale))]">{words.headline}</h1>
        {/* A wider screen has the promises and Delete all in one card. A phone ends with the button. */}
        <div data-card className="contents tablet:flex tablet:flex-col tablet:rounded-3xl tablet:border tablet:border-hairline tablet:bg-card tablet:px-5 tablet:pt-1 tablet:pb-5">
          <ul className="divide-y divide-hairline border-t border-hairline tablet:border-t-0">
            {promises.map(({ icon, title, detail }) => (
              <li key={title} className="flex gap-3 py-4">
                <Icon d={icon} className="mt-0.5 size-5 fill-none stroke-coral stroke-2" />
                <div className="min-w-0">
                  <p className="text-medicine">{title}</p>
                  <p className="text-body text-ink-secondary">{detail}</p>
                </div>
              </li>
            ))}
          </ul>
          <Button variant="tint" className="order-last tablet:order-none" onClick={deleteEverything.ask}>
            {words.deleteAll}
          </Button>
        </div>
        <div className="flex-1 tablet:hidden" />
        <p className="rounded-3xl border border-hairline bg-card p-4 text-body tablet:border-0 tablet:bg-transparent tablet:px-1 tablet:py-0 tablet:text-label tablet:text-ink-secondary">
          {t.safetyLine}
        </p>
      </main>
      {deleteEverything.confirm}
    </>
  );
}
