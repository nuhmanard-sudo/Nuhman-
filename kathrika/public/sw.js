/**
 * Lets the web version of Kathrika open without a network after the first visit. (The Android and iOS apps carry their files with them.)
 * - The page comes from the network whenever there is one that also brings its scripts, so nobody is left on an old version.
 * - The scripts of a build are fetched together, as one set. A new set takes over when no window with the old one is open.
 * - Fonts, recorded sounds, word lists, icons, licences and what cuts out people and things are kept from their first use on, until they change.
 */
const BUILD = 'kathrika-build', SCRIPTS = [], KEPT = {}; // vite.config.ts fills this in for every build. KEPT has a mark of what is in each file
const FILES = 'kathrika-files';
/** Where such a file lies. The old and the new worker use the same place for what has not changed, and do not disturb each other over the rest. */
const place = (f) => new URL(`${f}?${KEPT[f]}`, self.location).href;
/** Whether this is the file that this version means. While the host gets a new one, some files on it can still be those of the old. */
const right = async (f, r) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer())), (x) => x.toString(16).padStart(2, '0')).join('').startsWith(KEPT[f]);
/** The files that a page names itself. */
const named = (html) => Array.from(html.matchAll(/["'(]\.\/([\w./-]+)["')]/g), (m) => m[1]);
let first = false; // nobody has been here before

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const page = await fetch('./', { cache: 'reload' }), html = await page.text(), all = named(html), scripts = all.filter((f) => f.startsWith('assets/'));
  // While a new version is being put online, the page and this file can be from different builds. The next visit tries again.
  if (!page.ok || !scripts.length || !scripts.every((f) => SCRIPTS.includes(f))) throw new Error('The page does not belong to this sw.js');
  const build = await caches.open(BUILD), files = await caches.open(FILES);
  first = !self.registration.active;
  await build.addAll(SCRIPTS);
  await Promise.all(all.map(async (f) => {
    if (!Object.hasOwn(KEPT, f) || (await files.match(place(f)))) return;
    const r = await fetch(f, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${f}: ${r.status}`);
    if (await right(f, r.clone())) await files.put(place(f), r);
  }));
  if (first) await early();
  await build.put('./', new Response(html, page));
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const c of await caches.keys()) if (/^kathrika-(build|files)/.test(c) && c !== BUILD && c !== FILES) await caches.delete(c);
  const files = await caches.open(FILES), places = new Set(Object.keys(KEPT).map(place));
  for (const r of await files.keys()) if (!places.has(r.url)) await files.delete(r);
  await self.clients.claim();
  // What the page asked for while this worker got ready. Nothing waits for it, because the page's requests would have to wait as well.
  if (first) for (const ms of [0, 4000]) setTimeout(() => early().catch(() => {}), ms);
})()));

/** The very first visit begins without this worker: what it has fetched by now is taken from the browser's own cache, not the network. */
async function early() {
  const files = await caches.open(FILES);
  await Promise.all(Object.keys(KEPT).map(async (f) => {
    if (await files.match(place(f))) return;
    const r = await fetch(f, { cache: 'only-if-cached', mode: 'same-origin' }).catch(() => null);
    if (r?.ok && (await right(f, r.clone()))) await files.put(place(f), r).catch(() => {});
  }));
}

self.addEventListener('fetch', (e) => {
  const r = e.request, home = self.registration.scope;
  // Not for this worker: sending, other sites, blob: links, and media that is read piece by piece.
  if (r.method !== 'GET' || !r.url.startsWith(home) || r.headers.has('range')) return;
  const path = new URL(r.url).pathname.slice(new URL(home).pathname.length);
  if (r.mode === 'navigate') { if (path === '' || path === 'index.html') e.respondWith(page(r)); }
  else if (Object.hasOwn(KEPT, path) && !new URL(r.url).search) e.respondWith(file(e, r, path)); // with a ? the page asks for one that is not kept here
  else if (path.startsWith('assets/')) e.respondWith(caches.match(r, { ignoreVary: true }).then((kept) => kept ?? fetch(r)));
});

async function page(r) {
  const kept = await (await caches.open(BUILD)).match('./', { ignoreVary: true });
  try {
    // A network that needs more than 8 seconds for this counts as none.
    const fresh = await Promise.race([kept ? whole(r) : fetch(r, { cache: 'no-cache' }), new Promise((_, stop) => setTimeout(stop, 8000))]);
    if (fresh.status < 500) return fresh;
  } catch { /* no network, or no answer from the server */ }
  return kept ?? fetch(r);
}

/** The page of a new version, once its scripts are here too. Without them it would stay empty, while the version that is kept opens at once. */
async function whole(r) {
  const fresh = await fetch(r, { cache: 'no-cache' });
  if (fresh.ok) await Promise.all(named(await fresh.clone().text()).filter((f) => f.startsWith('assets/') && !SCRIPTS.includes(f)).map(async (f) => {
    const s = await fetch(f);
    if (!s.ok) throw new Error(`${f}: ${s.status}`);
    await s.arrayBuffer(); // the browser has it now, and the page asks for it in a moment
  }));
  return fresh;
}

async function file(e, r, f) {
  const files = await caches.open(FILES), kept = await files.match(place(f), { ignoreVary: true });
  if (kept) return kept;
  const fresh = await fetch(r, { cache: 'no-cache' });
  if (fresh.ok) { const copy = fresh.clone(); e.waitUntil(right(f, fresh.clone()).then((ok) => ok && files.put(place(f), copy)).catch(() => {})); } // a full phone still gets its font
  return fresh;
}
