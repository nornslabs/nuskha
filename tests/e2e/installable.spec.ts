import { chromium, expect, test, type APIRequestContext } from "@playwright/test";
import sharp from "sharp";

type ManifestIcon = { src: string; sizes: string; type: string; purpose?: string };

async function manifestOf(request: APIRequestContext) {
  const response = await request.get("/manifest.webmanifest");
  expect(response.status()).toBe(200);
  return (await response.json()) as { start_url: string; scope: string; display: string; icons: ManifestIcon[] };
}

async function picture(request: APIRequestContext, path: string) {
  const response = await request.get(path);
  expect(response.status(), path).toBe(200);
  return sharp(await response.body());
}

test("the browser reports the app as installable", async ({ baseURL }) => {
  // A test's usual context is private, and a private window is never installable.
  const context = await chromium.launchPersistentContext("", { baseURL });
  try {
    const page = await context.newPage();
    await page.goto("/app");
    const browser = await context.newCDPSession(page);

    const manifest = await browser.send("Page.getAppManifest");
    expect(manifest.url).toBe(`${baseURL}/manifest.webmanifest`);
    expect(manifest.errors).toEqual([]);
    await expect
      .poll(async () => (await browser.send("Page.getInstallabilityErrors")).installabilityErrors)
      .toEqual([]);
  } finally {
    await context.close();
  }
});

test("the installed app starts at /app in its own window", async ({ page, request }) => {
  const manifest = await manifestOf(request);
  expect(manifest).toMatchObject({ start_url: "/app", scope: "/app", display: "standalone" });

  // What iOS reads when the app is added from Safari.
  await page.goto("/app");
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute("content", "yes");
});

test("every manifest icon is a PNG of the size it says, plain and maskable", async ({ request }) => {
  const { icons } = await manifestOf(request);

  expect(icons.map((icon) => `${icon.purpose} ${icon.sizes}`).sort()).toEqual([
    "any 192x192",
    "any 512x512",
    "maskable 192x192",
    "maskable 512x512",
  ]);
  for (const icon of icons) {
    const { format, width, height } = await (await picture(request, icon.src)).metadata();
    expect(`${format} ${width}x${height}`, icon.src).toBe(`png ${icon.sizes}`);
  }
});

test("maskable icons keep the capsule inside the safe circle on a solid ground", async ({ request }) => {
  const { icons } = await manifestOf(request);
  const maskable = icons.filter((icon) => icon.purpose === "maskable");
  expect(maskable.length).toBeGreaterThan(0);

  for (const icon of maskable) {
    const { data, info } = await (await picture(request, icon.src)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const ground = data.subarray(0, 4).toString("hex");
    expect(ground, icon.src).toBe("14151cff");

    // Android may cut away everything outside a circle 80% as wide as the icon.
    let outside = 0;
    for (let at = 0; at < data.length; at += 4) {
      const x = (at / 4) % info.width;
      const y = Math.floor(at / 4 / info.width);
      const distance = Math.hypot(x + 0.5 - info.width / 2, y + 0.5 - info.height / 2);
      if (distance > info.width * 0.4 && data.toString("hex", at, at + 4) !== ground) outside += 1;
    }
    expect(outside, icon.src).toBe(0);
  }
});

test("iPhone gets a solid 180 pixel touch icon", async ({ page, request }) => {
  await page.goto("/app");
  const link = page.locator('link[rel="apple-touch-icon"]');
  await expect(link).toHaveAttribute("sizes", "180x180");

  const icon = await picture(request, (await link.getAttribute("href")) as string);
  const { width, height } = await icon.metadata();
  expect([width, height]).toEqual([180, 180]);
  // iOS paints see-through pixels black, and rounds the corners itself.
  expect((await icon.stats()).isOpaque).toBe(true);
});

test("the browser tab shows the capsule", async ({ request }) => {
  const response = await request.get("/favicon.ico");
  const file = await response.body();
  // The ICO header: how many pictures, then 16 bytes for each, led by its width.
  const widths = Array.from({ length: file.readUInt16LE(4) }, (_, index) => file.readUInt8(6 + index * 16));
  expect(widths).toEqual([16, 32, 48]);
});
