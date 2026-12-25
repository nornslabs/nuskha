import type { ComponentProps } from "react";
import { classNames } from "@/lib/design/class-names";
import { BUTTON_BASE, BUTTON_VARIANTS, type ButtonVariant } from "./button-styles";

export type IconButtonProps = Omit<ComponentProps<"button">, "aria-label"> & {
  /** What the button does, read out by screen readers. */
  label: string;
  variant?: ButtonVariant;
};

/** A round button holding only an icon (`aria-hidden`). */
export function IconButton({ label, variant = "black", type = "button", className, ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={classNames(BUTTON_BASE, BUTTON_VARIANTS[variant], "size-12 shrink-0", className)}
      {...props}
    />
  );
}
