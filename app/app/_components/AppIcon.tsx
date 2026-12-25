// The app's icon as the design draws it: the dotted capsule on a dark tile.
// W and O are the capsule's white and coral halves, w and o the grid around it.
const DOTS = ["wwwwWWW", "owwWWWW", "owWWWWW", "wOOWWWw", "OOOOWww", "OOOOoww", "OOOooow"];

const PITCH = 10;

export function AppIcon() {
  return (
    <span aria-hidden="true" className="flex size-36 items-center justify-center rounded-4xl bg-ink">
      <svg viewBox={`0 0 ${DOTS[0].length * PITCH} ${DOTS.length * PITCH}`} className="size-22">
        {DOTS.flatMap((row, y) =>
          [...row].map((dot, x) => (
            <circle
              key={`${x}-${y}`}
              cx={(x + 0.5) * PITCH}
              cy={(y + 0.5) * PITCH}
              r={dot === dot.toUpperCase() ? 3.8 : 1.1}
              className={dot.toLowerCase() === "w" ? "fill-card" : "fill-coral"}
            />
          )),
        )}
      </svg>
    </span>
  );
}
