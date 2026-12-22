/**
 * Lets the web version of Kathrika open without a network after the first visit. (The Android and iOS apps carry their files with them.)
 * - The page comes from the network whenever there is one, so nobody is left on an old version.
 * - The scripts of a build are fetched together, as one set. A new set takes over when no window with the old one is open.
 * - Fonts, recorded sounds, word lists, icons and what cuts out people and things are kept from their first use on.
 */
const BUILD = 'kathrika-build', FILES = 'kathrika-files', SCRIPTS = [], KEPT = []; // vite.config.ts fills this in for every build

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const page = await fetch('./', { cache: 'reload' }), html = await page.text();
  const named = Array.from(html.matchAll(/["'(]\.\/([\w./-]+)["')]/g), (m) => m[1]), scripts = named.filter((f) => f.startsWith('assets/'));
  // While a new version is being put online, the page and this file can be from different builds. The next visit tries again.
  if (!page.ok || !scripts.length || !scripts.every((f) => SCRIPTS.includes(f))) throw new Error('The page does not belong to this sw.js');
  const build = await caches.open(BUILD), files = await caches.open(FILES), first = !self.registration.active;
  await build.addAll(SCRIPTS);
  await Promise.all(KEPT.map(async (f) => {
    if (await files.match(f)) return;
    if (named.includes(f)) await files.add(new Request(f, { cache: 'no-cache' }));
    // The very first visit begins without this worker: what it has fetched by now is taken from the browser's own cache, not the network.
    else if (first) await fetch(f, { cache: 'only-if-cached', mode: 'same-origin' }).then((r) => (r.ok ? files.put(f, r) : 0)).catch(() => {});
  }));
  await build.put('./', new Response(html, page));
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const c of await caches.keys()) if (/^kathrika-(build|files)/.test(c) && c !== BUILD && c !== FILES) await caches.delete(c);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const r = e.request, home = self.registration.scope;
  // Not for this worker: sending, other sites, blob: links, and media that is read piece by piece.
  if (r.method !== 'GET' || !r.url.startsWith(home) || r.headers.has('range')) return;
  const path = new URL(r.url).pathname.slice(new URL(home).pathname.length);
  if (r.mode === 'navigate') { if (path === '' || path === 'index.html') e.respondWith(page(r)); }
  else if (path.startsWith('assets/')) e.respondWith(caches.match(r, { ignoreVary: true }).then((kept) => kept ?? fetch(r)));
  else if (KEPT.includes(path)) e.respondWith(file(e, r));
});

async function page(r) {
  try {
    // A network that needs more than 8 seconds for this small page counts as none.
    const fresh = await Promise.race([fetch(r, { cache: 'no-cache' }), new Promise((_, stop) => setTimeout(stop, 8000))]);
    if (fresh.status < 500) return fresh;
  } catch { /* no network, or no answer from the server */ }
  return (await (await caches.open(BUILD)).match('./', { ignoreVary: true })) ?? fetch(r);
}

async function file(e, r) {
  const files = await caches.open(FILES), kept = await files.match(r, { ignoreVary: true });
  if (kept) return kept;
  const fresh = await fetch(r, { cache: 'no-cache' });
  if (fresh.ok) e.waitUntil(files.put(r, fresh.clone()).catch(() => {})); // a full phone still gets its font
  return fresh;
}
