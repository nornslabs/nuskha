"use client";

import { Icon } from "@/components/design/Icon";
import { IconButton } from "@/components/design/IconButton";
import { CHEVRON_LEFT } from "@/components/design/icons";
import { classNames } from "@/lib/design/class-names";
import { goBack } from "../_nav/navigation";
import { useText } from "./use-text";
import { WideLanguage } from "./WideLanguage";

/**
 * Back and, if it has one, the screen's name. Sits on the haze, so ink only.
 * From 720 wide the side menu leads away, so only the language is here.
 */
export function BackHeader({ title, className }: { title?: string; className?: string }) {
  const t = useText();
  return (
    <header
      className={classNames(
        "flex items-center px-2 pt-[calc(env(safe-area-inset-top)+0.25rem)] pb-1 tablet:px-5 tablet:pt-[calc(env(safe-area-inset-top)+0.75rem)]",
        className,
      )}
    >
      <IconButton variant="text" className="tablet:hidden" label={t.back} onClick={goBack}>
        <Icon d={CHEVRON_LEFT} />
      </IconButton>
      <span className="min-w-0 flex-1 truncate text-medicine tablet:invisible">{title}</span>
      <WideLanguage />
    </header>
  );
}
