/**
 * The app's icon as the design draws it: the dotted capsule, shown on a dark
 * tile. The Install screen and the installed icons (scripts/icons) draw from here.
 */

// W and O are the capsule's white and coral halves, w and o the grid around it.
const ROWS = ["wwwwWWW", "owwWWWW", "owWWWWW", "wOOWWWw", "OOOOWww", "OOOOoww", "OOOooow"];

const PITCH = 10;

export const APP_ICON = {
  width: ROWS[0].length * PITCH,
  height: ROWS.length * PITCH,
  dots: ROWS.flatMap((row, y) =>
    [...row].map((dot, x) => ({
      x: (x + 0.5) * PITCH,
      y: (y + 0.5) * PITCH,
      radius: dot === dot.toUpperCase() ? 3.8 : 1.1,
      white: dot.toLowerCase() === "w",
    })),
  ),
};
