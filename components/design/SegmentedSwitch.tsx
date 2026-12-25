"use client";

import { ChoiceGroup, type ChoiceGroupProps } from "./ChoiceGroup";

/** Two or three equal parts of one bar. */
export function SegmentedSwitch<Value extends string>(props: ChoiceGroupProps<Value>) {
  return (
    <ChoiceGroup
      {...props}
      listClassName="grid auto-cols-fr grid-flow-col gap-1 rounded-4xl bg-dot-empty p-1"
      optionClassName={
        "px-1 has-checked:bg-card has-checked:shadow-sm has-disabled:text-ink-secondary " +
        "not-has-checked:not-has-disabled:hover:bg-page " +
        "motion-safe:has-enabled:active:scale-97"
      }
    />
  );
}
