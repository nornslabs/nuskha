"use client";

import { Button } from "@/components/design/Button";
import { Haze } from "@/components/design/Haze";
import { Icon } from "@/components/design/Icon";
import { CROSS, LOCK, SEND_PLANE, TICK } from "@/components/design/icons";
import { TEXT } from "@/lib/text";
import { BackHeader } from "../_components/BackHeader";
import { useDeleteEverything } from "../_components/use-delete-everything";

const words = TEXT.privacy;

const PROMISES = [
  { icon: LOCK, ...words.promises.photo },
  { icon: SEND_PLANE, ...words.promises.audio },
  { icon: TICK, ...words.promises.written },
  { icon: CROSS, ...words.promises.dose },
];

export default function Privacy() {
  const deleteEverything = useDeleteEverything();

  return (
    <>
      <Haze size="strip" />
      <BackHeader />
      <main className="flex flex-1 flex-col gap-4 px-5 pt-2 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <h1 className="animate-rise text-screen text-balance">{words.headline}</h1>
        <ul className="divide-y divide-hairline border-t border-hairline">
          {PROMISES.map(({ icon, title, detail }) => (
            <li key={title} className="flex gap-3 py-4">
              <Icon d={icon} className="mt-0.5 size-5 fill-none stroke-coral stroke-2" />
              <div className="min-w-0">
                <p className="text-medicine">{title}</p>
                <p className="text-body text-ink-secondary">{detail}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="flex-1" />
        <p className="rounded-3xl border border-hairline bg-card p-4 text-body">{TEXT.safetyLine}</p>
        <Button variant="tint" onClick={deleteEverything.ask}>{words.deleteAll}</Button>
      </main>
      {deleteEverything.confirm}
    </>
  );
}
