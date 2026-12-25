/**
 * Backgrounds are taken away quietly, one clip after the other, while the editing goes on. What somebody has just asked for comes first; it goes into the
 * project as soon as something is found, so a clip in which nothing stands out stays as it was.
 */
import { effect, signal } from '@preact/signals';
import { cutClip, cutClips, cutKey, cutKeys, lacksCut, needIs, NOTHING_THERE } from '@/engine/cut/cut';
import { covers, every, seenAt, srcTime, type Cut, type Id, type MediaItem } from '@/engine/model';
import { find, patch } from '@/engine/ops';
import { Cancelled } from '@/engine/stop';
import { t } from './i18n';
import { edit, keepSoon, levels, lit, now, panel, project, say, sel, whole } from './state';

/** The clip whose turn it is, how much of it is done, and the seconds it will still take. */
export const cutting = signal<{ id: Id; share: number; left?: number } | null>(null);
/** What was just chosen for clips and is still being looked for, in the order it was asked for. */
export const asked = signal<ReadonlyMap<Id, Cut> | null>(null);
/** Taps on the picture that are still being looked at, in points of the project. */
export interface Spot { id: Id; x: number; y: number; stop: AbortController }
export const spots = signal<readonly Spot[]>([]);
export const dropSpots = (l: readonly Spot[]) => { for (const s of l) s.stop.abort(); spots.value = spots.peek().filter((s) => !l.includes(s)); };
/** What somebody stopped. It goes on when they want it to, and before a film is made. */
export const paused = signal<ReadonlySet<string>>(new Set());
/** While this is on, a touch on the picture says what should stay. */
export const tapping = signal(false);

/** 'wait' while something plays, 'stop' when the phone is needed for something else. */
let duty: () => 'wait' | 'stop' | '' = () => '';
let touched = -1e9, changed = -1e9, working = false, timer: ReturnType<typeof setTimeout> | undefined;
let run: { stop: AbortController; id: Id; key: string; wish: Cut | null } | null = null;
/** What cannot be done on this device. */
const hopeless = new Set<string>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Nobody has chosen something else for the clip meanwhile. */
const wished = (id: Id, c: Cut | null) => !!c && asked.peek()?.get(id) === c;
/** The clip, if it can be changed now: while a combined clip is open, those outside of it cannot, and what was chosen for them waits. */
const within = (id: Id): MediaItem | undefined => { const p = project.peek(), i = p && find(p, id)?.item; return i?.kind === 'media' ? i : undefined; };
const pressing = () => [...(asked.peek()?.keys() ?? [])].some(within);
/** What was just asked for comes first. What is done of the other work by then is kept, and it goes on afterwards. */
const wanted = () => !!run && (wished(run.id, run.wish) || (!pressing() && !!whole() && cutClips(whole()!).some((m) => cutKey(m) === run!.key)));

/** Looks for people or things in a clip. The kind that it has already only takes back another one that was just chosen. */
export function askCut(i: MediaItem, what: 'auto' | 'people' | 'thing') {
  const cut: Cut = { ...i.cut, what, at: undefined };
  takeBack(i.id);
  if (i.cut?.what === what && !paused.peek().has(cutKey(i))) return;
  goOn({ ...i, cut });
  asked.value = new Map(asked.peek() ?? []).set(i.id, cut);
}
/** Something else was chosen for a clip: what is still being looked for in it is not wanted any more. */
export function takeBack(id: Id) {
  dropSpots(spots.peek().filter((s) => s.id === id));
  const l = new Map(asked.peek() ?? []);
  if (l.delete(id)) asked.value = l.size ? l : null;
}
export function goOn(i: MediaItem) { const k = cutKey(i); hopeless.delete(k); if (paused.peek().has(k)) paused.value = new Set([...paused.peek()].filter((x) => x !== k)); }
export function stopCutting() {
  if (!run) return;
  if (wished(run.id, run.wish)) takeBack(run.id); else paused.value = new Set([...paused.peek(), run.key]);
  run?.stop.abort();
}

async function next(): Promise<MediaItem | null> {
  const p = whole(), all = new Set<Id>();
  if (p) every(p, (i) => all.add(i.id));
  for (const [id, cut] of asked.peek() ?? []) {
    const here = within(id);
    if (here) return { ...here, cut };
    if (!all.has(id)) takeBack(id); // it was deleted
  }
  const l = p ? cutClips(p) : [], at = l.findIndex((m) => m.id === sel.peek());
  if (at > 0) l.unshift(...l.splice(at, 1));
  for (const m of l) { const k = cutKey(m); if (!paused.peek().has(k) && !hopeless.has(k) && (await lacksCut(m))) return m; }
  return null;
}

async function one(m: MediaItem) {
  const stop = new AbortController(), key = cutKey(m), wish = asked.peek()?.get(m.id) === m.cut ? m.cut! : null, mine = (run = { stop, id: m.id, key, wish });
  const from = performance.now(), at = seenAt(project.peek()!, now());
  let idle = 0;
  const on = (share: number) => { const s = (performance.now() - from - idle) / 1000; cutting.value = { id: m.id, share, left: s > 3 && share > 0.04 ? (s / share) * (1 - share) : undefined }; };
  // whatever else was set meanwhile stays
  const found = () => { if (!wished(m.id, wish) || !within(m.id)) return; edit((p) => patch<MediaItem>(p, m.id, (i) => ({ ...i, cut: { ...i.cut, what: wish!.what, at: undefined } }))); takeBack(m.id); };
  const rest = async () => {
    const t0 = performance.now();
    for (let d = duty(); d || performance.now() - touched < 250; d = duty()) { if (d === 'stop' || !wanted()) return stop.abort(); await sleep(100); }
    idle += performance.now() - t0;
  };
  on(0);
  try {
    const r = await cutClip(m, { on, stop: stop.signal, rest, first: covers(m, at) ? srcTime(m, at - m.start) : undefined, seen: (s) => { if (s > 0.004) found(); } });
    if (wished(m.id, wish)) {
      if (r.share > NOTHING_THERE) found();
      else { takeBack(m.id); say(wish!.what === 'people' ? 'cut_none_p' : 'cut_none', panel.peek()?.id === 'cutout' && sel.peek() === m.id ? { label: t('cut_tap_go'), run: () => { tapping.value = true; } } : undefined, 6000); }
    }
    keepSoon(); // its picture on the home screen has the background still
  } catch (e) {
    if (e instanceof Cancelled) return;
    console.error(e);
    hopeless.add(key);
    if (wished(m.id, wish)) takeBack(m.id);
    say('cut_fail', undefined, 6000);
  } finally { if (run === mine) run = null; cutting.value = null; }
}

async function work() {
  if (working) return;
  working = true;
  try {
    for (;;) {
      // several taps in a row are waited for
      while (duty() || (!pressing() && performance.now() - changed < 700)) await sleep(120);
      const m = await next();
      if (!m) break;
      await one(m);
    }
  } finally { working = false; }
}

/** Starts watching the project. */
export function cutRules(f: typeof duty) {
  duty = f;
  lit(() => !!cutting.value);
  // the project that was just closed still counts: what is stopped by that is stored a moment later
  let last: ReturnType<typeof whole> = null;
  needIs(() => { const l: string[] = []; if (last) every(last, (i) => { if (i.kind === 'media') l.push(...cutKeys(i)); }); return l; });
  const touch = (e: Event) => { if (e.type !== 'pointermove' || (e as PointerEvent).buttons) touched = performance.now(); };
  for (const e of ['pointerdown', 'pointermove', 'wheel', 'keydown']) addEventListener(e, touch, { capture: true, passive: true });
  effect(() => {
    void project.value; void levels.value; void paused.value; void asked.value;
    last = whole() ?? last;
    changed = performance.now();
    if (run && !wanted()) run.stop.abort();
    clearTimeout(timer);
    timer = setTimeout(() => void work(), pressing() ? 0 : 750);
  });
}
