"use client";

import { ChoiceGroup, type ChoiceGroupProps } from "./ChoiceGroup";

/** Separate pills that wrap onto more lines. */
export function ChoiceChips<Value extends string>({
  stretch = true,
  ...props
}: ChoiceGroupProps<Value> & {
  /** Whether the chips widen to fill each line. */
  stretch?: boolean;
}) {
  return (
    <ChoiceGroup
      {...props}
      listClassName="flex flex-wrap gap-2"
      optionClassName={
        (stretch ? "grow " : "") +
        "border border-hairline bg-card px-4 " +
        "has-checked:bg-ink has-checked:text-card has-disabled:bg-dot-empty has-disabled:text-ink-secondary " +
        "not-has-checked:not-has-disabled:hover:bg-dot-empty " +
        "has-data-[state=pressed]:scale-97 motion-safe:has-enabled:active:scale-97"
      }
    />
  );
}
