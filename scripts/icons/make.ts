/** Draws every installed and browser-tab icon. Run: pnpm icons */
import { writeFile } from "node:fs/promises";
import sharp from "sharp";
import { APP_ICON } from "../../lib/design/dots/app-icon";

// The --color-ink, --color-card and --color-coral tokens in app/globals.css.
const INK = "#14151c";
const WHITE = "#ffffff";
const CORAL = "#dc5426";

type Tile = {
  /** How much of the icon's width the capsule's grid takes. */
  art: number;
  /** Corner radius as a share of the width. */
  corner: number;
};

// As on the Install screen.
const ROUNDED: Tile = { art: 0.62, corner: 0.22 };
// The system cuts its own shape: Android may keep only the middle circle, 80%
// across, and iOS rounds the corners.
const MASKABLE: Tile = { art: 0.54, corner: 0 };
const APPLE: Tile = { art: 0.62, corner: 0 };

function draw(size: number, { art, corner }: Tile): Promise<Buffer> {
  const side = APP_ICON.width / art;
  const margin = (side - APP_ICON.width) / 2;
  const dots = APP_ICON.dots
    .map(({ x, y, radius, white }) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${white ? WHITE : CORAL}"/>`)
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-margin} ${-margin} ${side} ${side}">
    <rect x="${-margin}" y="${-margin}" width="${side}" height="${side}" rx="${side * corner}" fill="${INK}"/>${dots}
  </svg>`;
  return sharp(Buffer.from(svg)).ensureAlpha().png().toBuffer();
}

/** An .ico file holding one PNG per size: a 6 byte header, 16 bytes per picture, then the pictures. */
async function ico(sizes: number[]): Promise<Buffer> {
  const pictures = await Promise.all(sizes.map((size) => draw(size, ROUNDED)));
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2); // an icon, not a cursor
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  pictures.forEach((picture, index) => {
    const entry = 6 + 16 * index;
    header.writeUInt8(sizes[index], entry);
    header.writeUInt8(sizes[index], entry + 1);
    header.writeUInt16LE(1, entry + 4); // colour planes
    header.writeUInt16LE(32, entry + 6); // bits per pixel
    header.writeUInt32LE(picture.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += picture.length;
  });
  return Buffer.concat([header, ...pictures]);
}

async function main() {
  for (const size of [192, 512]) {
    await writeFile(`public/icons/any-${size}.png`, await draw(size, ROUNDED));
    await writeFile(`public/icons/maskable-${size}.png`, await draw(size, MASKABLE));
  }
  await writeFile("app/apple-icon.png", await draw(180, APPLE));
  await writeFile("app/favicon.ico", await ico([16, 32, 48]));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
