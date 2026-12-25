import { getServices } from "@/lib/services";
import { resolveShareLink, SHARE_FILENAME } from "@/lib/share/workflow";

type RouteContext = { params: Promise<{ token: string }> };

const NOINDEX_HEADERS = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
} as const;

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function htmlPage(title: string, body: string, status: number): Response {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #fbf7f4; color: #1f1a17; margin: 0; padding: 24px; }
    main { max-width: 480px; margin: 32px auto; background: #fff; border: 1px solid #eadfd8; border-radius: 16px; padding: 24px; }
    audio { width: 100%; margin: 16px 0; }
    .meta { color: #6b5e57; font-size: 14px; line-height: 1.5; }
    .safety { margin-top: 16px; font-size: 14px; line-height: 1.5; }
  </style>
</head>
<body>
  <main>${body}</main>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      ...NOINDEX_HEADERS,
    },
  });
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  const { token } = await context.params;
  const resolved = await resolveShareLink(token);

  if (resolved.status === "missing") {
    return htmlPage("Not found", "<h1>Not found</h1>", 404);
  }
  if (resolved.status === "expired") {
    return htmlPage("This link has expired", "<h1>This link has expired</h1>", 410);
  }

  const url = new URL(request.url);
  if (url.searchParams.get("audio") === "1") {
    const file = await getServices().storage.read(resolved.audioPath);
    if (!file) {
      return htmlPage("Not found", "<h1>Not found</h1>", 404);
    }
    return new Response(file.body, {
      status: 200,
      headers: {
        "Content-Type": file.contentType || "audio/mp4",
        "Content-Disposition": `inline; filename="${SHARE_FILENAME}"`,
        ...NOINDEX_HEADERS,
      },
    });
  }

  const expiresUtc = new Date(resolved.expiresAt).toUTCString();
  const audioSrc = `/s/${encodeURIComponent(token)}?audio=1`;
  const body = [
    "<h1>Nuskha audio</h1>",
    `<audio controls preload="metadata" src="${escapeHtml(audioSrc)}"></audio>`,
    `<p class="safety">${escapeHtml(resolved.safetyLine)}</p>`,
    `<p class="meta">Expires: ${escapeHtml(expiresUtc)}</p>`,
  ].join("");

  return htmlPage("Nuskha audio", body, 200);
}
