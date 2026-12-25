"use client";

import { useState } from "react";
import { Button } from "@/components/design/Button";
import { ChoiceChips } from "@/components/design/ChoiceChips";
import { SegmentedSwitch } from "@/components/design/SegmentedSwitch";
import { Sheet } from "@/components/design/Sheet";
import { TEXT } from "@/lib/text";
import { Section } from "../_components/Section";
import { STATES, stateProps } from "../_components/states";

const { settings, share } = TEXT;

const optionsOf = <Value extends string>(labels: Record<Value, string>) =>
  (Object.entries(labels) as [Value, string][]).map(([value, label]) => ({ value, label }));

const OPEN_SHEET = "Open sheet";
const PEOPLE = optionsOf(share.people);
const SPEEDS = optionsOf(settings.speeds);
const ANSWERS = optionsOf(settings.answerModes);

/** One group with its own choice, so each state can be tried on its own. */
function Sample<Value extends string>({
  Part,
  initial,
  ...props
}: {
  Part: typeof ChoiceChips;
  initial: Value;
  label: string;
  options: { value: Value; label: string }[];
  disabled?: boolean;
  "data-state"?: string;
}) {
  const [value, setValue] = useState(initial);
  return <Part {...props} value={value} onChange={setValue} />;
}

const PARTS = [
  { id: "chips", title: "Choice chips", Part: ChoiceChips, label: share.whose, options: PEOPLE, initial: "mom" },
  { id: "switch", title: "Segmented switch", Part: SegmentedSwitch, label: settings.speed, options: SPEEDS, initial: "normal" },
];

export default function Choices() {
  const [open, setOpen] = useState(false);

  return (
    <>
      {PARTS.map(({ id, title, ...part }) => (
        <Section key={id} title={title}>
          {STATES.map((state) => (
            <div key={state} data-testid={`${id}-${state}`} className="flex min-w-0 flex-col gap-1">
              <span className="text-safety text-ink-secondary">{state}</span>
              <Sample {...part} {...stateProps(state)} />
            </div>
          ))}
          {id === "switch" && <Sample Part={SegmentedSwitch} label={settings.answers} options={ANSWERS} initial="voice" />}
        </Section>
      ))}
      <Section title="Sheet">
        <Button onClick={() => setOpen(true)}>{OPEN_SHEET}</Button>
        <Sheet open={open} onClose={() => setOpen(false)} title={share.title}>
          <Sample Part={ChoiceChips} label={share.whose} options={PEOPLE} initial="mom" />
          <p className="text-label text-ink-secondary">{share.privacy}</p>
          <Button>{share.send}</Button>
          <Button variant="text">{share.download}</Button>
        </Sheet>
      </Section>
    </>
  );
}
