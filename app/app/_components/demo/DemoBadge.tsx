import { classNames } from "@/lib/design/class-names";
import { TEXT } from "@/lib/text";

/** R10.5: marks every screen of a ready-made result. */
export function DemoBadge({ className }: { className?: string }) {
  return (
    <p
      className={classNames(
        "w-fit rounded-full border border-warning bg-tint px-3 py-1 text-label font-semibold text-warning",
        className,
      )}
    >
      {TEXT.demoLabel}
    </p>
  );
}
