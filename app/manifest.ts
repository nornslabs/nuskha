import type { MetadataRoute } from "next";
import { PAGE_COLOR } from "@/lib/design/page-color";
import { TEXT } from "@/lib/text";

/** Drawn by scripts/icons, into public/icons. */
function icons(): MetadataRoute.Manifest["icons"] {
  return (["any", "maskable"] as const).flatMap((purpose) =>
    [192, 512].map((size) => ({
      src: `/icons/${purpose}-${size}.png`,
      sizes: `${size}x${size}`,
      type: "image/png",
      purpose,
    })),
  );
}

// R8.11: the installed app opens at /app, in its own window.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app",
    name: TEXT.appName,
    short_name: TEXT.appName,
    description: TEXT.appDescription,
    start_url: "/app",
    // Shared audio links (/s) stay in the browser.
    scope: "/app",
    display: "standalone",
    background_color: PAGE_COLOR,
    theme_color: PAGE_COLOR,
    icons: icons(),
  };
}
