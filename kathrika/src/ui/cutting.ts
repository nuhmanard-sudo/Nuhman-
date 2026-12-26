/**
 * Backgrounds are taken away quietly, one clip after the other, while the editing goes on. What somebody has just asked for comes first; it goes into the
 * project as soon as something is found, so a clip in which nothing stands out stays as it was.
 */
import { effect, signal } from '@preact/signals';
import { cutClip, cutClips, cutKey, cutKeys, lacksCut, needIs, NOTHING_THERE } from '@/engine/cut/cut';
import { covers, every, seenAt, srcTime, type Cut, type Id, type MediaItem, type Project } from '@/engine/model';
import { madeOf, madeSoFar, mapItems } from '@/engine/ops';
import { Cancelled } from '@/engine/stop';
import { t } from './i18n';
import { calm, edit, keepSoon, levels, lit, now, panel, project, say, sel, whole } from './state';

/** The clip whose turn it is, how much of it is done, and the seconds it will still take. */
export const cutting = signal<{ id: Id; share: number; left?: number } | null>(null);
/**
 * Where something is looked for: in the clip `id`, and in all that is made of it before the answer is there, as the parts it is cut into. That is `since` it was asked for: what was made of it
 * before is something else. `not` where something else was chosen by then, nor in what is made of that afterwards. `twins`: it was there more than once, in copies of a combined clip.
 */
export interface Aim { id: Id; since: number; not: Map<Id, number>; twins: boolean }
/** `none`: parts of the clip that were gone through already, and nothing was there. */
export interface Wish extends Aim { what: 'auto' | 'people' | 'thing'; none: Set<Id> }
/** What was just chosen for clips and is still being looked for, in the order it was asked for. */
export const asked = signal<readonly Wish[] | null>(null);
/** Taps on the picture that are still being looked at, in points of the project. */
export interface Spot extends Aim { x: number; y: number; stop: AbortController }
export const spots = signal<readonly Spot[]>([]);
export const dropSpots = (l: readonly Spot[]) => { for (const s of l) s.stop.abort(); spots.value = spots.peek().filter((s) => !l.includes(s)); };
/** What somebody stopped. It goes on when they want it to, and before a film is made. */
export const paused = signal<ReadonlySet<string>>(new Set());
/** While this is on, a touch on the picture says what should stay. */
export const tapping = signal(false);

/** 'wait' while something plays, 'stop' when the phone is needed for something else. */
let duty: () => 'wait' | 'stop' | '' = () => '';
let touched = -1e9, changed = -1e9, working = false, timer: ReturnType<typeof setTimeout> | undefined;
let run: { stop: AbortController; key: string; wish?: Wish } | null = null;
/** What cannot be done on this device. */
const hopeless = new Set<string>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** All clips, also those in combined ones. */
const clipsIn = (p: Project | null): MediaItem[] => [...(p?.main ?? []), ...(p?.layers ?? [])].flatMap((i) => (i.kind !== 'media' ? [] : i.sub ? [i, ...clipsIn(i.sub)] : [i]));
export const aimAt = (id: Id): Aim => { const p = whole(); let n = 0; if (p) every(p, (i) => { if (i.id === id) n++; }); return { id, since: madeSoFar(), not: new Map(), twins: n > 1 }; };
export const meant = (a: Aim, id: Id) => madeOf(id, a.id, a.since, a.not);
/**
 * What it is for among the clips that can be changed: while a combined clip is open, what lies outside of it cannot. Nor can one of several twins, once the combined clip that it was in is
 * closed: nobody knows which one is meant.
 */
const reach = (a: Aim) => { const l = clipsIn(project.peek()).filter((i) => meant(a, i.id)); return a.twins ? l.filter((i) => l.every((x) => x === i || x.id !== i.id)) : l; };
/** The same without those that were given another kind of cut-out from somewhere else. The clip itself comes before what was made of it. */
export const aimed = (a: Aim): MediaItem[] => { const l = reach(a), one = l.find((i) => i.id === a.id) ?? l[0]; return one ? [one, ...l.filter((i) => i !== one && i.cut?.what === one.cut?.what)] : []; };
/** Whether there is still something that it is for, though perhaps out of reach for now, apart from `but`. */
export const waits = (a: Aim, but?: ReadonlySet<Id>) => clipsIn(whole()).some((i) => meant(a, i.id) && !but?.has(i.id));
/** Gives them the cut-out that `f` says, all in one step. What is out of reach has to wait for it: that is what the answer says. */
export function give(a: Aim, f: (i: MediaItem) => Cut | undefined): boolean {
  const all = reach(a), ids = new Set(aimed(a).map((i) => i.id));
  if (ids.size) edit((p) => mapItems(p, (i, heard) => (i.kind === 'media' && !heard && ids.has(i.id) ? { ...i, cut: f(i) } : i)));
  for (const i of all) a.not.set(i.id, madeSoFar());
  return waits(a);
}
/** Nobody has chosen something else meanwhile. */
const wished = (w?: Wish): w is Wish => !!w && !!asked.peek()?.includes(w);
const end = (w: Wish) => { const l = asked.peek()?.filter((x) => x !== w); asked.value = l?.length ? l : null; };
/** The clip in which it is looked for next. */
const turn = (w: Wish) => aimed(w).find((i) => !w.none.has(i.id));
/** Whether there is something that is only out of reach for now. What is within reach is looked at in its turn, or not at all when it was given another kind of cut-out from somewhere else. */
const later = (w: Wish) => waits(w, new Set([...w.none, ...reach(w).map((i) => i.id)]));
const pressing = () => !!asked.peek()?.some(turn);
/** What was just asked for comes first. What is done of the other work by then is kept, and it goes on afterwards. */
const wanted = () => !!run && (wished(run.wish) || (!pressing() && !!whole() && cutClips(whole()!).some((m) => cutKey(m) === run!.key)));

/** Looks for people or things in a clip. The kind that it has already only takes back another one that was just chosen. */
export function askCut(i: MediaItem, what: Wish['what']) {
  takeBack(i.id);
  if (i.cut?.what === what && !paused.peek().has(cutKey(i))) return;
  goOn({ ...i, cut: cutAs(i, what) });
  asked.value = [...(asked.peek() ?? []), { ...aimAt(i.id), what, none: new Set() }];
}
/** Whatever else was set stays. */
const cutAs = (i: MediaItem, what: Wish['what']): Cut => ({ ...i.cut, what, at: undefined });
/** Something else was chosen for a clip: what is still being looked for in it is not wanted there any more. It may be in the parts that were cut off it. */
export function takeBack(id: Id) {
  const over = (a: Aim) => { if (!meant(a, id)) return false; a.not.set(id, madeSoFar()); return !waits(a); };
  dropSpots(spots.peek().filter(over));
  const l = asked.peek()?.filter((w) => !over(w));
  asked.value = l?.length ? l : null;
}
/** For a change that can hand the cut-out of a clip on to others, as "Apply to all" and a pasted look do: what is still being looked for in those was chosen before it. */
export function editCuts(q: Project) {
  const had = clipsIn(project.peek()); // a clip may be there more than once, in copies of a combined one, and each of them has its own cut-out
  for (const i of clipsIn(q)) if (!had.some((x) => x.id === i.id && x.cut === i.cut)) takeBack(i.id);
  edit(() => q);
}
export function goOn(i: MediaItem) { const k = cutKey(i); hopeless.delete(k); if (paused.peek().has(k)) paused.value = new Set([...paused.peek()].filter((x) => x !== k)); }
export function stopCutting() {
  if (!run) return;
  if (wished(run.wish)) end(run.wish); else paused.value = new Set([...paused.peek(), run.key]);
  run?.stop.abort();
}

async function next(): Promise<{ m: MediaItem; wish?: Wish } | null> {
  for (const wish of asked.peek() ?? []) {
    const m = turn(wish);
    if (m) return { m: { ...m, cut: cutAs(m, wish.what) }, wish };
    if (!later(wish)) end(wish); // it was deleted
  }
  const p = whole(), l = p ? cutClips(p) : [], at = l.findIndex((m) => m.id === sel.peek());
  if (at > 0) l.unshift(...l.splice(at, 1));
  for (const m of l) { const k = cutKey(m); if (!paused.peek().has(k) && !hopeless.has(k) && (await lacksCut(m))) return { m }; }
  return null;
}

async function one({ m, wish }: { m: MediaItem; wish?: Wish }) {
  const stop = new AbortController(), key = cutKey(m), mine = (run = { stop, key, wish });
  const from = performance.now(), at = seenAt(project.peek()!, now());
  let idle = 0;
  const on = (share: number) => { const s = (performance.now() - from - idle) / 1000; cutting.value = { id: m.id, share, left: s > 3 && share > 0.04 ? (s / share) * (1 - share) : undefined }; };
  const found = async () => { await calm(); if (wished(wish) && !give(wish, (i) => cutAs(i, wish.what))) end(wish); };
  const rest = async () => {
    const t0 = performance.now();
    for (let d = duty(); d || performance.now() - touched < 250; d = duty()) { if (d === 'stop' || !wanted()) return stop.abort(); await sleep(100); }
    idle += performance.now() - t0;
  };
  on(0);
  try {
    const r = await cutClip(m, { on, stop: stop.signal, rest, first: covers(m, at) ? srcTime(m, at - m.start) : undefined, seen: (s) => { if (s > 0.004) void found(); } });
    if (wished(wish)) {
      if (r.share > NOTHING_THERE) await found();
      else if (wish.none.add(m.id), !turn(wish) && !later(wish)) { end(wish); say(wish.what === 'people' ? 'cut_none_p' : 'cut_none', panel.peek()?.id === 'cutout' && wish.none.has(sel.peek()!) ? { label: t('cut_tap_go'), run: () => { tapping.value = true; } } : undefined, 6000); }
    }
    keepSoon(); // its picture on the home screen has the background still
  } catch (e) {
    if (e instanceof Cancelled) return;
    console.error(e);
    hopeless.add(key);
    if (wished(wish)) end(wish);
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
