import type { ComponentProps } from "react";
import { classNames } from "@/lib/design/class-names";
import { BUTTON_BASE, BUTTON_VARIANTS, type ButtonVariant } from "./button-styles";

export type ButtonProps = ComponentProps<"button"> & { variant?: ButtonVariant };

export function Button({ variant = "black", type = "button", className, ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={classNames(BUTTON_BASE, BUTTON_VARIANTS[variant], "text-body min-h-13 gap-2 px-6 py-2", className)}
      {...props}
    />
  );
}
