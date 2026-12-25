import { APP_ICON } from "@/lib/design/dots/app-icon";

export function AppIcon() {
  return (
    <span aria-hidden="true" className="flex size-36 items-center justify-center rounded-4xl bg-ink tablet:size-50 tablet:rounded-[3rem]">
      <svg viewBox={`0 0 ${APP_ICON.width} ${APP_ICON.height}`} className="size-22 tablet:size-30">
        {APP_ICON.dots.map(({ x, y, radius, white }) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={radius} className={white ? "fill-card" : "fill-coral"} />
        ))}
      </svg>
    </span>
  );
}
