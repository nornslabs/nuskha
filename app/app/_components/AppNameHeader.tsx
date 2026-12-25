import { classNames } from "@/lib/design/class-names";
import { TEXT } from "@/lib/text";
import { WideLanguage } from "./WideLanguage";
import type { ComponentProps } from "react";

type AppNameHeaderProps = ComponentProps<typeof WideLanguage> & { className?: string };

/** The app's name on a phone. Wider screens have it in the side menu, and the language here. */
export function AppNameHeader({ className, choice }: AppNameHeaderProps) {
  return (
    <header
      className={classNames(
        "flex items-center px-5 pt-[calc(env(safe-area-inset-top)+0.75rem)] tablet:justify-end",
        className,
      )}
    >
      <span className="text-medicine tablet:hidden">{TEXT.appName}</span>
      <WideLanguage choice={choice} />
    </header>
  );
}
