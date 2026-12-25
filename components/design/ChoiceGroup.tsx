"use client";

import { useId, type ReactNode } from "react";
import { classNames } from "@/lib/design/class-names";
import { Icon } from "./Icon";
import { TICK } from "./icons";

export type ChoiceGroupProps<Value extends string> = {
  /** The question or setting, shown above and read out with the group. */
  label: string;
  options: readonly { value: Value; label: ReactNode }[];
  value: Value;
  onChange: (value: Value) => void;
  disabled?: boolean;
  /** The label sits on the haze, so it is drawn in ink (R2.5). */
  onHaze?: boolean;
  /** Forces a look, so the parts page can show it. */
  "data-state"?: string;
};

type LookProps = {
  listClassName: string;
  optionClassName: string;
  /** For a screen whose headline already asks the question. */
  hideLabel?: boolean;
};

type ChoiceProps<Value extends string> = Pick<ChoiceGroupProps<Value>, "disabled" | "onChange"> & {
  name: string;
  option: ChoiceGroupProps<Value>["options"][number];
  checked: boolean;
  state?: string;
  className: string;
};

function Choice<Value extends string>({ name, option, checked, disabled, state, onChange, className }: ChoiceProps<Value>) {
  return (
    <label
      className={classNames(
        "group text-body relative flex min-h-12 min-w-0 items-center justify-center gap-1 rounded-full py-2 text-center font-semibold wrap-anywhere",
        className,
      )}
    >
      {/* Covers the whole option, so the touch target and focus ring do too. */}
      <input
        type="radio"
        name={name}
        value={option.value}
        checked={checked}
        disabled={disabled}
        data-state={state}
        onChange={() => onChange(option.value)}
        className="absolute inset-0 cursor-pointer appearance-none rounded-full disabled:cursor-not-allowed"
      />
      <span className="hidden group-has-checked:inline-flex">
        <Icon d={TICK} />
      </span>
      {option.label}
    </label>
  );
}

/**
 * One value out of a few. Native radios, so arrow keys move the choice and screen
 * readers announce it. The picked one also gets a tick, not only a colour (R2.7).
 */
export function ChoiceGroup<Value extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
  "data-state": state,
  listClassName,
  optionClassName,
  hideLabel,
  onHaze,
}: ChoiceGroupProps<Value> & LookProps) {
  const id = useId();

  return (
    <div role="radiogroup" aria-labelledby={id} className="flex min-w-0 flex-col gap-2">
      <span id={id} className={hideLabel ? "sr-only" : classNames("text-label", onHaze ? "text-ink" : "text-ink-secondary")}>
        {label}
      </span>
      <div className={listClassName}>
        {options.map((option) => (
          <Choice
            key={option.value}
            name={id}
            option={option}
            checked={option.value === value}
            disabled={disabled}
            state={state}
            onChange={onChange}
            className={optionClassName}
          />
        ))}
      </div>
    </div>
  );
}
