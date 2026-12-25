import { Icon } from "@/components/design/Icon";
import { IconButton } from "@/components/design/IconButton";
import { TEXT } from "@/lib/text";
import { goBack } from "../_nav/navigation";

const BACK = "M15 5l-7 7 7 7";

/** Back and, if it has one, the screen's name. Sits on the haze, so ink only. */
export function BackHeader({ title }: { title?: string }) {
  return (
    <header className="flex items-center px-2 pt-[calc(env(safe-area-inset-top)+0.25rem)] pb-1">
      <IconButton variant="text" label={TEXT.back} onClick={goBack}>
        <Icon d={BACK} />
      </IconButton>
      <span className="min-w-0 flex-1 truncate text-medicine">{title}</span>
    </header>
  );
}
