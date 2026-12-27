/**
 * Photographs the landing page's hero for shared links (R11.25).
 * Run again when the hero changes, with the app running:
 * pnpm landing:picture http://localhost:3000
 */
import { chromium } from "@playwright/test";

const SIZE = { width: 1200, height: 630 };
const PICTURE = "public/landing-share.jpg";

async function main() {
  const [address = "http://localhost:3000"] = process.argv.slice(2);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: SIZE, reducedMotion: "reduce" });
    await page.goto(address, { waitUntil: "networkidle" });
    // A picture cannot be tapped, so what only leads elsewhere is left out.
    await page.addStyleTag({ content: "header nav, header a[href='/login'] { opacity: 0 }" });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: PICTURE, type: "jpeg", quality: 88 });
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
