// Lets the app open with no connection (R8.15). It keeps the app's own page and
// build files, and nothing else: no API response, photo, audio or share page is
// ever put in the browser cache (R8.18). It never reloads an open app; the page
// is asked of the server first, so a new version is there on the next open (R8.19).
const CACHE = "nuskha-app-v1";
const PAGE = "/app";
const BUILD = "/_next/static/";

/** The build files named in a page or a style sheet, as paths. */
function namedIn(text, base) {
  const found = text.match(/\/_next\/static\/[^"'`\\\s)<>]+|(?<=url\(["']?)\.\.\/[^"')]+/g) ?? [];
  return [...new Set(found.map((path) => new URL(path, base).href))];
}

async function keep(cache, url) {
  const kept = await cache.match(url);
  if (kept) return kept;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  await cache.put(url, response.clone());
  return response;
}

/**
 * Keeps one version of the app. The page goes in last, so that the page on the
 * device always has its files; then the last version's files are dropped.
 */
async function keepApp(response) {
  const cache = await caches.open(CACHE);
  const page = new URL(PAGE, self.location.origin).href;
  const html = await response.text();
  const files = namedIn(html, page);
  const styles = files.filter((url) => new URL(url).pathname.endsWith(".css"));
  // The fonts are named only by the style sheets.
  for (const url of styles) {
    const sheet = await (await keep(cache, url)).text();
    files.push(...namedIn(sheet, url));
  }
  await Promise.all(files.map((url) => keep(cache, url)));
  await cache.put(page, new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } }));

  const wanted = new Set([page, ...files]);
  const stale = (await cache.keys()).filter(({ url }) => !wanted.has(url));
  await Promise.all(stale.map((request) => cache.delete(request)));
}

const isWholePage = (response) => response.ok && !response.redirected;

self.addEventListener("install", (event) => {
  event.waitUntil(
    fetch(PAGE, { cache: "reload" }).then((response) => {
      if (!isWholePage(response)) throw new Error("app_unavailable");
      return keepApp(response);
    }),
  );
});

/** From the server when it can be reached, else the version on the device. */
async function openApp(event) {
  try {
    const response = await fetch(event.request);
    if (isWholePage(response)) {
      // A version that cannot be kept whole leaves the last one in place.
      event.waitUntil(keepApp(response.clone()).catch((error) => console.warn("App not kept:", error)));
    }
    return response;
  } catch (error) {
    const kept = await caches.match(PAGE, { cacheName: CACHE });
    if (kept) return kept;
    throw error;
  }
}

/** A build file's name changes with its content, so the kept one is always right. */
async function buildFile(request) {
  const kept = await caches.match(request, { cacheName: CACHE });
  return kept ?? fetch(request);
}

// Every request not answered here goes to the network as if there were no worker.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate" && url.pathname === PAGE) event.respondWith(openApp(event));
  else if (url.pathname.startsWith(BUILD)) event.respondWith(buildFile(request));
});
