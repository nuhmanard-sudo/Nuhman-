/**
 * Small copies of heavy videos, for the preview only. Films in 4K, and downloads in which only every few seconds there is a picture that can be jumped to, are
 * slow to search through and to play side by side. A copy has fewer points and such a picture more than twice a second. The finished film always comes from the original.
 */
import { signal } from '@preact/signals';
import { EncodedPacketSink } from 'mediabunny';
import { db, freeBytes, renewed } from '@/lib/db';
import { letGo, stored, unstored } from '../export/filmFile';
import { clamp, every, type Id, type Project } from '../model';
import { Cancelled, onDuty } from '../stop';
import { assets, blobOf, hdrIn, openInput, settled, urlOf, type Asset } from './assets';
import { lightOf, type Light } from './hdr';
import { remake } from './remake';

/** Points on the short side of a copy, and seconds between pictures that can be jumped to. */
const SHORT = 720, EVERY = 0.4;
/** Points a second that a phone can handle several times at once: a little more than 1080p with 30 pictures. */
const EASY = 1920 * 1088 * 40;
/** What has to stay free on the phone next to a copy. */
const SPARE = 1.5e9;
const keyOf = (id: Id) => 'light:' + id;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The video that has just got its copy, or lost it. */
export const lightened = signal<{ id: Id } | null>(null);
/** Which one is being made, and how much of it is there. */
export const lightening = signal<{ id: Id; share: number } | null>(null);

const copies = new Map<Id, Promise<string | null>>();
/** Videos that need no copy, or cannot get one here. */
const without = new Set<Id>();
let on = true, plain = false, full = false;
let touched = -1e9;
for (const e of ['pointerdown', 'pointermove', 'wheel', 'keydown']) globalThis.addEventListener?.(e, () => { touched = performance.now(); }, { capture: true, passive: true });

assets.subscribe((m) => { for (const [id, u] of copies) if (!m.has(id)) { copies.delete(id); void u.then((x) => x && URL.revokeObjectURL(x)); } });
renewed.subscribe((n) => { if (n) for (const [id, u] of copies) { copies.delete(id); void u.then((x) => { if (x) { URL.revokeObjectURL(x); lightened.value = { id }; } }); } });

function copyOf(id: Id): Promise<string | null> {
  let c = copies.get(id);
  // whoever asks for the light of a clip first has a copy taken away that shows it wrongly
  if (!c) copies.set(id, (c = hdrIn(id).then(() => db.get<Blob>('blobs', keyOf(id))).then((b) => (b ? URL.createObjectURL(b) : null), () => null)));
  return c;
}
/** The address the preview plays a video from. `hdr`: it has more light than a screen shows, and how its pictures come then. A copy never does. */
export async function playUrl(id: Id): Promise<{ url: string; light: boolean; hdr?: Light }> {
  const kind = await hdrIn(id), c = on && !plain && assets.peek().has(id) ? await copyOf(id) : null;
  return c ? { url: c, light: true } : { url: await urlOf(id), light: false, hdr: await lightOf(kind) };
}

/** Seconds between two pictures that can be jumped to, in the middle of a file. */
async function stride(a: Asset): Promise<number> {
  const v = await openInput(await blobOf(a.id)).getPrimaryVideoTrack();
  if (!v) return 0;
  const s = new EncodedPacketSink(v), one = await s.getKeyPacket(a.dur / 2, { metadataOnly: true }), next = one && (await s.getNextKeyPacket(one, { metadataOnly: true }));
  return one ? (next?.timestamp ?? a.dur) - one.timestamp : 0;
}
export async function heavy(a: Asset): Promise<boolean> {
  if (a.w * a.h * (a.fps ?? 30) > EASY) return true;
  return a.w * a.h > 800 * 440 && a.dur > 2.5 && (await stride(a).catch(() => 0)) > 2.4;
}

const sizeOf = (a: Asset) => { const k = Math.min(1, SHORT / Math.min(a.w, a.h)), even = (n: number) => Math.max(2, Math.round((n * k) / 2) * 2), w = even(a.w), h = even(a.h), fps = Math.min(120, a.fps ?? 30); return { w, h, fps, bitrate: Math.round(clamp(w * h * fps * 0.14, 1.5e6, 8e6)) }; };

async function make(a: Asset): Promise<Blob> {
  const stop = new AbortController(), size = sizeOf(a);
  await settled(a.id); // until then its file can go away
  let since = performance.now(), share = 0; // where it has to begin once more, that has a time of its own
  const rest = async () => {
    for (let d = onDuty(); d || performance.now() - touched < 500; d = onDuty()) {
      if (d === 'stop' || !on || !assets.peek().has(a.id)) { stop.abort(); return; }
      const t = performance.now();
      await sleep(150);
      since += performance.now() - t;
    }
    const spent = (performance.now() - since) / 1000;
    if (spent > 10 && spent > 4 * share * a.dur) throw new Error('too slow'); // it would only make the phone hot
  };
  lightening.value = { id: a.id, share: 0 };
  try { return await remake(await blobOf(a.id), { ...size, every: EVERY, asIs: true, rest }, (d) => { if (d <= share) since = performance.now(); share = d; lightening.value = { id: a.id, share: d }; }, stop.signal); } finally { lightening.value = null; }
}

let timer: ReturnType<typeof setTimeout> | undefined, todo: Id[] = [], busy = false;
/** Makes copies of the heavy videos in a project, one after the other, whenever the phone has nothing better to do. */
export function lighten(p: Project | null) {
  clearTimeout(timer);
  todo = [];
  if (!on || full || !p) return;
  timer = setTimeout(() => {
    const ids = new Set<Id>();
    every(p, (i) => { if (i.kind === 'media' && assets.peek().get(i.asset)?.kind === 'video' && !without.has(i.asset)) ids.add(i.asset); });
    todo = [...ids];
    if (!busy) void work();
  }, 1200);
}
async function work() {
  busy = true;
  for (let id = todo.shift(); id; id = todo.shift()) {
    while (onDuty() || performance.now() - touched < 500) await sleep(200);
    const a = assets.peek().get(id);
    if (!a || without.has(id) || (await copyOf(id))) continue;
    let b: Blob | null = null;
    try {
      const { bitrate } = sizeOf(a), need = (a.dur * bitrate) / 8, e = await navigator.storage?.estimate?.().catch(() => undefined);
      if (!(await heavy(a)) || a.dur > 3600 || (e?.quota && e.quota - (e.usage ?? 0) < need * 3 + 200e6) || ((await freeBytes()) ?? Infinity) < need + SPARE) { without.add(id); continue; }
      b = await make(a);
      if (!on || full || !assets.peek().has(id)) continue;
      await db.spare('blobs', keyOf(id), b);
      void stored(b, keyOf(id)); b = null;
      copies.delete(id); // it is played from where it is stored
      lightened.value = { id };
    } catch (e) {
      if (e instanceof Cancelled) { if (on && assets.peek().has(id)) todo.push(id); await sleep(500); } else { console.warn('no small copy of a', a.mime, a.w, a.h, e); without.add(id); }
    } finally { void letGo(b); }
  }
  busy = false;
}

/** Lets the preview play the files themselves for a while, although there are copies. */
export function useFiles(yes: boolean) {
  if (plain === yes) return;
  plain = yes;
  for (const [id, u] of copies) void u.then((x) => { if (x) lightened.value = { id }; });
}
/** Switches the copies on or off. Off takes their space back. */
export async function useLight(yes: boolean) {
  on = yes;
  if (!yes) await clear();
}
/** There is no room left on the phone. All copies go, and no more are made until the app starts anew. Says whether there were any. */
export async function dropCopies(): Promise<boolean> {
  full = true;
  const any = (await db.keys('blobs')).some((k) => k.startsWith('light:'));
  if (any) await clear();
  return any;
}
async function clear() {
  todo = [];
  for (const [id, u] of copies) { copies.delete(id); const x = await u; if (x) { lightened.value = { id }; setTimeout(() => URL.revokeObjectURL(x), 20000); } }
  for (const k of await db.keys('blobs')) if (k.startsWith('light:')) { await db.del('blobs', k); unstored(k); }
}
/** Bytes that all copies take. */
export async function lightSize(): Promise<number> {
  let n = 0;
  for (const k of await db.keys('blobs')) if (k.startsWith('light:')) n += (await db.get<Blob>('blobs', k))?.size ?? 0;
  return n;
}
