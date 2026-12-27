// C and I are the capsule's coral and ink halves.
const ROWS = ["...CC.", "..CCCC", ".IICCC", "IIIIC.", "IIII..", ".II..."];
const PITCH = 4;

/** The dotted capsule, drawn on the page. The app's icon draws it on a dark tile. */
export function Logo() {
  return (
    <svg aria-hidden="true" width="25" height="25" viewBox="0 0 24 24">
      {ROWS.flatMap((row, y) =>
        [...row].map(
          (dot, x) =>
            dot !== "." && (
              <circle
                key={`${x}-${y}`}
                cx={(x + 0.5) * PITCH}
                cy={(y + 0.5) * PITCH}
                r="1.7"
                className={dot === "C" ? "fill-coral" : "fill-ink"}
              />
            ),
        ),
      )}
    </svg>
  );
}
