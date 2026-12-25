import type { Metadata } from "next";
import type { ComponentType } from "react";

// Internal: every part in every state. Reachable by address, not linked.
const TITLE = "Parts";

export const metadata: Metadata = { title: TITLE, robots: { index: false, follow: false } };

// Every file in _sections is a section. Adding one needs no change here.
const sections = import.meta.glob<{ default: ComponentType }>("./_sections/*.tsx", { eager: true });

export default function PartsPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-10 p-5">
      <h1 className="text-screen">{TITLE}</h1>
      {Object.keys(sections)
        .sort()
        .map((file) => {
          const PartSection = sections[file].default;
          return <PartSection key={file} />;
        })}
    </main>
  );
}
