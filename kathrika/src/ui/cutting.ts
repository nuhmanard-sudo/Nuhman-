/**
 * Backgrounds are taken away quietly, one clip after the other, while the editing goes on. What somebody has just asked for comes first; it goes into the
 * project as soon as something is found, so a clip in which nothing stands out stays as it was.
 */
import { effect, signal } from '@preact/signals';
import { cutClip, cutClips, cutKey, lacksCut, NOTHING_THERE } from '@/engine/cut/cut';
import { covers, srcTime, type Cut, type Id, type MediaItem } from '@/engine/model';
import { find, patch } from '@/engine/ops';
import { Cancelled } from '@/engine/stop';
import { t } from './i18n';
import { edit, keepSoon, levels, lit, now, panel, project, say, sel, whole } from './state';

/** The clip whose turn it is, how much of it is done, and the seconds it will still take. */
export const cutting = signal<{ id: Id; share: number; left?: number } | null>(null);
/** What was just chosen and is still being looked for. */
export const asked = signal<{ id: Id; cut: Cut } | null>(null);
/** What somebody stopped. It goes on when they want it to, and before a film is made. */
export const paused = signal<ReadonlySet<string>>(new Set());
/** While this is on, a touch on the picture says what should stay. */
export const tapping = signal(false);

/** 'wait' while something plays, 'stop' when the phone is needed for something else. */
let duty: () => 'wait' | 'stop' | '' = () => '';
let touched = -1e9, changed = -1e9, working = false, timer: ReturnType<typeof setTimeout> | undefined;
let run: { stop: AbortController; key: string; wish: { id: Id; cut: Cut } | null } | null = null;
/** What cannot be done on this device. */
const hopeless = new Set<string>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const wanted = () => !!run && ((!!run.wish && asked.peek() === run.wish) || (!!whole() && cutClips(whole()!).some((m) => cutKey(m) === run!.key)));

/** Looks for people or things in a clip. */
export function askCut(i: MediaItem, what: 'auto' | 'people' | 'thing') {
  const cut: Cut = { ...i.cut, what, at: undefined };
  goOn({ ...i, cut });
  asked.value = { id: i.id, cut };
}
export function goOn(i: MediaItem) { const k = cutKey(i); hopeless.delete(k); if (paused.peek().has(k)) paused.value = new Set([...paused.peek()].filter((x) => x !== k)); }
export function stopCutting() {
  if (!run) return;
  if (run.wish && asked.peek() === run.wish) asked.value = null; else paused.value = new Set([...paused.peek(), run.key]);
  run?.stop.abort();
}

async function next(): Promise<MediaItem | null> {
  const a = asked.peek(), p = whole(), here = a && project.peek() && find(project.peek()!, a.id)?.item;
  if (here && here.kind === 'media') return { ...here, cut: a!.cut };
  asked.value = null;
  const l = p ? cutClips(p) : [], at = l.findIndex((m) => m.id === sel.peek());
  if (at > 0) l.unshift(...l.splice(at, 1));
  for (const m of l) { const k = cutKey(m); if (!paused.peek().has(k) && !hopeless.has(k) && (await lacksCut(m))) return m; }
  return null;
}

async function one(m: MediaItem) {
  const stop = new AbortController(), key = cutKey(m), wish = asked.peek()?.cut === m.cut ? asked.peek() : null, mine = (run = { stop, key, wish });
  const from = performance.now(), at = now();
  let idle = 0;
  const on = (share: number) => { const s = (performance.now() - from - idle) / 1000; cutting.value = { id: m.id, share, left: s > 3 && share > 0.04 ? (s / share) * (1 - share) : undefined }; };
  const found = () => { if (!wish || asked.peek() !== wish) return; edit((p) => patch<MediaItem>(p, m.id, (i) => ({ ...i, cut: m.cut }))); asked.value = null; };
  const rest = async () => {
    const t0 = performance.now();
    for (let d = duty(); d || performance.now() - touched < 250; d = duty()) { if (d === 'stop' || !wanted()) return stop.abort(); await sleep(100); }
    idle += performance.now() - t0;
  };
  on(0);
  try {
    const r = await cutClip(m, { on, stop: stop.signal, rest, first: covers(m, at) ? srcTime(m, at - m.start) : undefined, seen: (s) => { if (s > 0.004) found(); } });
    if (wish && asked.peek() === wish) {
      if (r.share > NOTHING_THERE) found();
      else { asked.value = null; say(wish.cut.what === 'people' ? 'cut_none_p' : 'cut_none', panel.peek()?.id === 'cutout' ? { label: t('cut_tap_go'), run: () => { tapping.value = true; } } : undefined, 6000); }
    }
    keepSoon(); // its picture on the home screen has the background still
  } catch (e) {
    if (e instanceof Cancelled) return;
    console.error(e);
    hopeless.add(key);
    if (wish && asked.peek() === wish) asked.value = null;
    say('cut_fail', undefined, 6000);
  } finally { if (run === mine) run = null; cutting.value = null; }
}

async function work() {
  if (working) return;
  working = true;
  try {
    for (;;) {
      // several taps in a row are waited for
      while (duty() || (!asked.peek() && performance.now() - changed < 700)) await sleep(120);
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
  const touch = (e: Event) => { if (e.type !== 'pointermove' || (e as PointerEvent).buttons) touched = performance.now(); };
  for (const e of ['pointerdown', 'pointermove', 'wheel', 'keydown']) addEventListener(e, touch, { capture: true, passive: true });
  effect(() => {
    void project.value; void levels.value; void paused.value;
    changed = performance.now();
    const now = !!asked.value;
    if (run && !wanted()) run.stop.abort();
    clearTimeout(timer);
    timer = setTimeout(() => void work(), now ? 0 : 750);
  });
}
