"use client";

import { Button } from "@/components/design/Button";
import { Haze } from "@/components/design/Haze";
import { TEXT } from "@/lib/text";
import { BackHeader } from "../_components/BackHeader";
import { navigate } from "../_nav/navigation";
import type { TestState } from "../_states/test-state";

// Every file in _states adds entries. Adding one needs no change here.
const files = import.meta.glob<{ default?: readonly TestState[] }>("../_states/*.ts", { eager: true });
const STATES = Object.values(files)
  .flatMap((file) => file.default ?? [])
  .sort((a, b) => a.order - b.order);

function open({ screen, sheet, data }: TestState) {
  // Its own data only: nothing is left over from the entry opened before.
  navigate(screen, { prescription: undefined, saved: undefined, medicine: undefined, variant: undefined, ...data, test: true }, sheet);
}

export default function TestMenu() {
  return (
    <>
      <Haze size="strip" />
      <BackHeader title={TEXT.appName} />
      <main className="flex flex-col gap-4 px-5 pt-2 pb-5 tablet:mx-auto tablet:w-full tablet:max-w-110">
        <h1 className="text-section">{TEXT.testMenu.title}</h1>
        <ul className="flex flex-col gap-2">
          {STATES.map((state) => (
            <li key={state.title}>
              <Button variant="white" className="w-full" onClick={() => open(state)}>
                {state.title}
              </Button>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
