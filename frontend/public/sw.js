// Offline shell (M3, docs/visie.md): the app itself - index.html, its JS and CSS, and
// the fonts that CSS loads - is kept so the installed app still opens without
// reception and says so, instead of showing the browser's own error page.
//
// Never cached: anything under /api. No financial data ends up on the device; offline
// the app shows "Geen verbinding" rather than stale figures (a deliberate choice).
//
// No version number is baked in here. Every page load with a connection fetches
// index.html from the network first, and whatever assets that page references become
// the cached set - old ones are deleted in the same step. Vite hashes asset names, so
// a deploy changes the list and the cache follows it without a cache name to bump.
const CACHE = "bt-shell";
const ASSET = /\/assets\/[^"'()\s]+\.(?:js|css|woff2)/g;

async function rememberShell(html) {
  const cache = await caches.open(CACHE);
  const keep = new Set(html.match(ASSET) ?? []);
  for (const css of [...keep].filter((path) => path.endsWith(".css"))) {
    const response = await fetch(css);
    if (!response.ok) return;
    for (const font of (await response.text()).match(ASSET) ?? []) keep.add(font);
  }
  await cache.addAll([...keep]);
  await cache.put("/", new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } }));
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname;
    if (path !== "/" && !keep.has(path)) await cache.delete(request);
  }
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  // Filled right away rather than on the next visit: without this the very first
  // offline open after installing would still find an empty cache.
  event.waitUntil(
    fetch("/")
      .then((response) => (response.ok ? response.text() : null))
      .then((html) => html && rememberShell(html))
      .catch(() => {}),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  // Straight to the network, untouched - the login redirect (/api/auth/oidc/...) included.
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const html = response.ok && (response.headers.get("Content-Type") ?? "").includes("text/html");
          if (html) event.waitUntil(response.clone().text().then(rememberShell).catch(() => {}));
          return response;
        })
        .catch(async () => (await caches.match("/")) ?? Response.error()),
    );
    return;
  }

  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(caches.match(request).then((cached) => cached ?? fetch(request)));
  }
});
