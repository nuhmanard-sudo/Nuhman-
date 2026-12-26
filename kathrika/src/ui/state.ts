/** What the app is showing and the project being edited. */
import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import { db } from '@/lib/db';
import { covers, duration, every, seenAt, uid, type AnyItem, type Id, type Project, type TextItem } from '@/engine/model';
import { lookAlike } from '@/engine/captions';
import { mended, torn } from '@/engine/check';
import { tidy } from '@/engine/collage';
import { find, type Copied } from '@/engine/ops';
import { Player, type Quality } from '@/engine/player';
import { hold } from '@/engine/audio/pcm';
import { absent, assetOf, keepStrips } from '@/engine/media/assets';
import { native, stayAwake, type SaveResult } from '@/platform';
import { t, type Str } from './i18n';
import type { OwnLang } from './langs';
import { isOpen } from './left';

export type Screen = 'settings' | 'home' | 'templates' | 'fonts' | 'langs' | 'fml' | 'edit';
export const screen = signal<Screen>('home');
export const project = signal<Project | null>(null);
export const sel = signal<Id | null>(null);
/** Several items chosen together. While `adding` is on, each tap takes one in or leaves it out. */
export const multi = signal<ReadonlySet<Id> | null>(null);
export const adding = signal(false);
/** Whatever is chosen, one item or many. */
export const chosenIds = (): Id[] => (multi.peek() ? [...multi.peek()!] : sel.peek() ? [sel.peek()!] : []);
/** Choosing one item ends choosing several. */
effect(() => { if (sel.value) { multi.value = null; adding.value = false; } });
export function chooseMany(ids: Iterable<Id> | null) {
  const s = ids && new Set(ids);
  if (s?.size === 1 && !adding.peek()) { sel.value = [...s][0]; return; }
  sel.value = null; multi.value = s && (s.size || adding.peek()) ? s : null;
}
/** Nothing chosen any more. */
export function chooseNone() { sel.value = null; multi.value = null; adding.value = false; }
/** Open panel, with an optional starting tab. With `all` it is there for the look of all captions, and what is done to one of them is done to the others as well. */
export const panel = signal<{ id: string; tab?: string; all?: boolean } | null>(null);
export const alike = (p: Project, id: Id): Project => (panel.peek()?.all ? lookAlike(p, id, project.peek()) : p);
/** A tap on words that are chosen already opens their panel. One that is open stays as it is: it may be the one for all lines. */
export const openText = () => { if (panel.peek()?.id !== 'text') panel.value = { id: 'text' }; };
/** Pixels per second on the timeline. */
export const pps = signal(60);
/** Colour picker waiting for a touch on the picture. */
export const pick = signal<{ give(c: string): void; keep?: boolean; raw?: boolean } | null>(null);
/** Shown instead of the project while a tool needs a different view of it, such as the whole frame while cropping. */
export const view = signal<Project | null>(null);
/** Off while a handle is dragged, so the timeline does not chase the preview. */
export const follow = signal(true);
/** Only the picture on the screen, to look at. */
export const full = signal(false);

export const selected = computed<AnyItem | null>(() => (project.value ? find(project.value, sel.value)?.item ?? null : null));
export const onMain = computed(() => !!project.value?.main.some((m) => m.id === sel.value));

/* ------------------------------------------------------------------ habits of this person */

export interface Prefs {
  /** Edges pull at each other while dragging. */
  snap: boolean;
  guide: 'off' | 'thirds' | 'grid' | 'safe';
  /** Seconds a photo gets when it is added. */
  photo: number;
  /** Small copies of heavy videos for the preview. */
  light: boolean;
  /** How sharp the preview is. */
  preview: Quality;
  /** Languages whose fonts stand beside Malayalam, English and Arabic, and those the person described. */
  langs: string[]; ownLangs: OwnLang[];
  /** The name under the person's own templates. */
  maker: string;
  /** Where the Android app looks for photos and videos: in its own gallery, in the one that came with the phone, or in Android's own picker. */
  from: 'app' | 'gallery' | 'android';
}
const PREFS: Prefs = { snap: true, guide: 'off', photo: 3, light: true, preview: 'auto', langs: [], ownLangs: [], maker: '', from: 'app' };
/** Before the app had a gallery of its own, the choice was between the other two and called `pick`. Only Android's picker was ever chosen on purpose: the phone's gallery was what everybody had. */
const known = ({ pick, ...p }: Partial<Prefs> & { pick?: string }): Prefs => ({ ...PREFS, ...(pick === 'android' && { from: 'android' as const }), ...p });
export const prefs = signal<Prefs>((() => { try { return known(JSON.parse(localStorage.getItem('kathrika.prefs') ?? '{}')); } catch { return PREFS; } })());
export function setPref(d: Partial<Prefs>) { prefs.value = { ...prefs.peek(), ...d }; try { localStorage.setItem('kathrika.prefs', JSON.stringify(prefs.peek())); } catch { /* only for now, then */ } }

/** Copied items. Kept on the phone, so they can be put into another project. */
export const clipboard = signal<Copied | null>(null);
void db.get<Copied>('kv', 'clipboard').then((c) => { if (c && !clipboard.peek()) clipboard.value = c; }).catch(() => {});
export function setClipboard(c: Copied) { clipboard.value = c; void db.spare('kv', 'clipboard', c).catch(() => {}); }
/** The item whose look was copied. */
export const lookFrom = signal<AnyItem | null>(null);

/* ------------------------------------------------------------------ player */

/** The screen stays on for as long as this is so: nobody touches the phone meanwhile, and it would go dark in the middle. */
export const lit = (on: () => boolean) => { const yes = computed(on); effect(() => (yes.value ? stayAwake() : undefined)); };

let made: Player | null = null;
export const glError = signal(false);
export function thePlayer(): Player | null {
  if (!made && !glError.peek()) {
    try {
      made = new Player(document.createElement('canvas'));
      effect(() => { made!.setProject(view.value ?? project.value); });
      lit(() => made!.playing.value);
      const quality = computed(() => prefs.value.preview);
      effect(() => { made!.quality = quality.value; });
      // a slow phone begins at the size that it managed the last time
      try { made.speed = Number(localStorage.getItem('kathrika.speed')); } catch { /* it finds out again */ }
      effect(() => { if (!made!.playing.value) try { localStorage.setItem('kathrika.speed', String(made!.speed)); } catch { /* it finds out again */ } });
    } catch (e) { console.error(e); glError.value = true; }
  }
  return made;
}
export const now = () => made?.time.peek() ?? 0;

/* ------------------------------------------------------------------ edits and undo */

const past: Project[] = [], future: Project[] = [];
export const canUndo = signal(false), canRedo = signal(false);
/** `ahead`: what Redo had before the running gesture. */
let tag = '', ahead: Project[] = [];
const flags = () => { canUndo.value = past.length > 0; canRedo.value = future.length > 0; };

/** Applies an edit. Edits with the same tag in a row count as one step for undo, until `seal`. */
export function edit(f: Project | ((p: Project) => Project), as = '') {
  const p = project.peek();
  if (!p) return;
  const n = tidy(typeof f === 'function' ? f(p) : f);
  if (n === p) return;
  if (!as || as !== tag) { past.push(p); if (past.length > 120) past.shift(); ahead = [...future]; }
  future.length = 0;
  tag = as;
  project.value = { ...n, updated: Date.now() };
  flags();
}
export const seal = () => { tag = ''; };
/** On while a finger drags something in the timeline. */
export const dragging = signal(false);
/** What comes into the film by itself, such as a voice or a cut-out, waits for this: a finger that drags goes by the film as it was when it came down, and its next step would throw that out again. */
export const calm = async () => { while (dragging.peek()) await new Promise((ok) => { setTimeout(ok, 50); }); };
/** Goes back to the state before the running gesture, as if it had never begun. With `p` to that before the last step, as long as nothing was done after it. */
export function revert(p?: Project | null): boolean {
  if (!past.length || (p ? p !== project.peek() : !tag)) return false;
  project.value = past.pop()!; future.push(...ahead); tag = ''; flags();
  return true;
}

/**
 * After a fault on the screen: takes out of the open film what the app cannot deal with, by the rules for a film from somebody else's phone. Otherwise the same fault would come at once
 * and every time the film is opened, with nobody to get at the work in it. A film in which all is right stays as it is, and Undo still has the one before the last step.
 */
export function mend() {
  const p = project.peek(), q = p && mended(p);
  if (q !== p) { console.warn('something in the film could not be shown and was taken out'); project.value = { ...q!, updated: Date.now() }; }
}

/** Whether nothing but texts without words is new in `p`, compared with `n`. `all`: and nothing else is different either, going by what is in it, as every change of a photo makes its layers anew. */
const bare = (p: Project, n: Project, all: boolean) => {
  const rest = p.layers.filter((l) => l.kind !== 'text' || l.text.trim() || find(n, l.id));
  if (rest.length === p.layers.length) return false;
  return all ? JSON.stringify({ ...p, layers: rest, updated: 0 }) === JSON.stringify({ ...n, updated: 0 }) : p.main === n.main && p.audio === n.audio && rest.every((l) => find(n, l.id));
};

const step = (from: Project[], to: Project[]) => {
  const p = project.peek(), n = from.pop();
  if (!p || !n) return;
  to.push(p);
  // a text that has no words yet is there only while somebody writes it: Redo goes on to what came after it. The last state goes only when it holds nothing else, so that nothing is lost
  if (to === future) while (future.length && bare(future.at(-1)!, n, future.length === 1)) future.pop();
  tag = '';
  // where another title has come in place of the chosen one, that one is chosen now: the next one from the list goes in its place, too, and not on top of it
  const was = find(p, sel.peek())?.item as TextItem | undefined, title = was?.title && was.group ? n.layers.filter((l) => l.title && l.group === was.group) : [];
  project.value = n;
  if (!find(n, sel.peek())) sel.value = title.some((l) => find(p, l.id)) ? null : (title.find((l) => l.kind === 'text') ?? title[0])?.id ?? null;
  if (multi.peek()) chooseMany([...multi.peek()!].filter((id) => find(n, id)));
  flags();
};
export const undo = () => step(past, future);
export const redo = () => step(future, past);
/** The open project as it is, as it was, and as it may be again by undo and redo. */
export const states = (): Project[] => { const p = project.peek(); return [...(p ? [p] : []), ...past, ...future, ...(tag ? ahead : []), ...levels.peek().flatMap((l) => [l.host, ...l.past, ...l.future])]; };

/* ------------------------------------------------------------------ editing inside something */

/** The video that waits outside while a combined clip or the cover is edited, and how the result goes back into it. */
interface Level { host: Project; what: Str; put(host: Project, inner: Project): Project; past: Project[]; future: Project[]; at: number; sel: Id | null }
export const levels = signal<readonly Level[]>([]);
/** The whole video, also while only a part of it is open. That part may have been changed long before the rest was, and does not make the video older. */
export const whole = (): Project | null => levels.peek().reduceRight<Project | null>((p, l) => (p && p !== l.host ? { ...l.put(l.host, p), updated: Math.max(p.updated, l.host.updated) } : p), project.peek());

export function enter(inner: Project, what: Str, put: Level['put'], at = 0) {
  const host = project.peek();
  if (!host) return;
  levels.value = [...levels.peek(), { host, what, put, past: past.splice(0), future: future.splice(0), at: now(), sel: sel.peek() }];
  tag = ''; flags();
  chooseNone(); panel.value = null; view.value = null;
  project.value = inner;
  thePlayer()?.seek(at);
}
/** Back out by one step. Everything changed inside is one step for undo. */
export function leave() {
  const l = levels.peek().at(-1), inner = project.peek();
  if (!l || !inner) return;
  const changed = past.length > 0;
  levels.value = levels.peek().slice(0, -1);
  past.length = future.length = 0;
  past.push(...l.past); future.push(...l.future);
  tag = '';
  chooseNone(); panel.value = null; view.value = null;
  project.value = l.host;
  if (changed) edit(l.put(l.host, inner)); else flags();
  if (find(project.peek()!, l.sel)) sel.value = l.sel;
  thePlayer()?.seek(l.at);
}

const filesOf = (p: Project) => { const ids = new Set<Id>(); every(p, (i) => { if ('asset' in i) ids.add(i.asset); }); return ids; };
// sounds of the open project stay in memory, also those that are muted now. Those of others make room when it is needed
effect(() => { if (project.value) hold('project', [], filesOf(project.value)); });
export function openProject(p: Project, at = 0) {
  if (torn(p)) p = mended(p);
  keepStrips(filesOf(p));
  levels.value = [];
  past.length = future.length = 0; tag = ''; flags();
  chooseNone(); panel.value = null; view.value = null;
  const end = duration(p);
  // long videos start zoomed out enough to see where things are
  pps.value = Math.max(12, Math.min(80, end > 0 ? Math.max(1400 / end, 40) : 60));
  seen = p.updated; called = p.name;
  project.value = p;
  screen.value = 'edit';
  thePlayer()?.seek(Math.min(at, end));
  keepPlace();
  void absent(filesOf(p)).then((l) => { if (l.length && project.peek()?.id === p.id) say(`${t('missing_files')}: ${[...new Set(l.map((id) => assetOf(id)?.name || t('file_unknown')))].join(', ')}`, undefined, 7000); }, () => {});
}
export async function closeProject() {
  while (levels.peek().length) leave();
  await saveNow(); if (dirty) await saveNow(); // it went wrong the first time
  thePlayer()?.pause();
  view.value = null; project.value = null; chooseNone(); panel.value = null;
  past.length = future.length = 0; tag = ''; flags();
  screen.value = 'home';
  isOpen(null);
}
/** Writes down what is open and where the playhead stands, for the start after the phone has closed the app. */
function keepPlace() {
  const l = levels.peek()[0], p = l?.host ?? project.peek();
  if (p) isOpen({ id: p.id, name: p.name, at: l ? l.at : now() });
}

/** Item to act on when nothing is chosen: the main clip under the playhead. */
export function clipAtHead(): Id | null {
  const p = project.peek();
  return p?.main.find((c) => covers(c, seenAt(p, now())))?.id ?? null;
}

/* ------------------------------------------------------------------ saving */

export interface Draft { id: Id; name: string; updated: number; dur: number; w: number; h: number; thumb?: string; photo?: boolean; trash?: number }
/** Projects on the home screen, and those in the bin. `listed` once they have been read. `unread`: those that cannot be read, or null when that is so for the whole list. */
export const drafts = signal<Draft[]>([]), binned = signal<Draft[]>([]), listed = signal(false), unread = signal<Id[] | null>([]);
let timer = 0, dirty = false, /** When the open project was changed last, and its name, as this window has read or stored them. */ seen = 0, called = '', saving: Promise<void> = Promise.resolve();
/** Something that belongs to the project has changed: it is written down again, with a new picture for the home screen. */
export function keepSoon() { dirty = true; clearTimeout(timer); timer = window.setTimeout(saveNow, 900); }
effect(() => { if (project.value) keepSoon(); });

/** One after the other. It never fails: when something goes wrong, the project counts as changed, and the next one tries again. */
export const saveNow = (): Promise<void> => (saving = saving.then(save));
async function save(): Promise<void> {
  clearTimeout(timer);
  let p = whole();
  if (!p || !dirty) return;
  dirty = false;
  if (!p.main.length && !p.layers.length && !p.audio.length) return;
  try {
    const there = await elsewhere(p);
    if (there && there.updated === seen) { if (p.name === called) { goOnAs(p.id, there.name); p = whole()!; } } // it has only got a new name there
    else if (there && p.updated === seen) return; // nothing was done here: it is only a background that is ready now, or a new small picture
    else if (there) { // nothing of either is lost: what was done here goes on as a project of its own
      const name = `${p.name || t('untitled')} – ${t('copy_word')}`;
      goOnAs(uid('p'), name); p = whole()!;
      say(t('two_windows').replace('{n}', name), undefined, 9000);
    }
    keepPlace();
    await db.put('projects', p.id, p); seen = p.updated; called = p.name; // on a full phone this waits in memory until there is room, and room.tsx says so
  } catch (e) { console.error(e); dirty = true; return; }
  await keepCover(p).catch(() => {});
}
/** The project as another window of the browser has stored it since this one read or wrote it. The phone apps have only one window. */
async function elsewhere(p: Project): Promise<Project | undefined> {
  const there = native() ? undefined : await db.get<Project>('projects', p.id).catch(() => undefined);
  return there && (there.updated !== seen || there.name !== called) ? there : undefined;
}
function goOnAs(id: Id, name: string) {
  const as = (p: Project): Project => ({ ...p, id, name }), l = levels.peek()[0];
  for (const list of l ? [l.past, l.future] : [past, future]) list.forEach((p, i) => { list[i] = as(p); });
  if (l) levels.value = [{ ...l, host: as(l.host) }, ...levels.peek().slice(1)]; else project.value = as(project.peek()!);
}
/** Back in this window: what was changed in another one meanwhile goes on here, when nothing was changed here. `learn` reads the files and fonts that were added there. */
export async function catchUp(learn: (p: Project) => Promise<void>): Promise<void> {
  // a project that was only opened, or whose small picture is new, waits to be written down as well: whether something was done here says its date
  const untouched = () => !dirty || whole()?.updated === seen, p = whole(), there = p && untouched() ? await elsewhere(p) : undefined;
  if (!there || there.trash) return;
  await learn(there);
  if (!untouched() || whole()?.id !== there.id) return;
  openProject(there, levels.peek()[0]?.at ?? now());
  say('newest_here', undefined, 4000);
}
let coverTimer = 0;
/** The small picture for the home screen. While a clip is still being opened this tries again: half a picture must not take the place of a good one. */
async function keepCover(p: Project, tries = 0) {
  clearTimeout(coverTimer);
  const c = coverOf?.(p);
  if (!c) return;
  if (!c.whole && tries < 5) { coverTimer = window.setTimeout(() => { const now = whole(); keepCover(now?.id === p.id ? now : p, tries + 1).catch(() => {}); }, 700); return; }
  await db.spare('kv', 'thumb:' + p.id, c.url);
  if (tries && screen.peek() === 'home') await loadDrafts();
}
/** Set by the thumbnail renderer. `whole` is false while something in the picture is still being opened. */
export let coverOf: ((p: Project) => { url: string; whole: boolean } | null) | null = null;
export const setCoverMaker = (f: typeof coverOf) => { coverOf = f; };

export async function loadDrafts() {
  const got = await db.most<Project>('projects').catch(() => null);
  unread.value = got && got.lost;
  if (!got) { listed.value = true; return; } // what was there before stays on the page
  const list = got.list;
  const thumbs = await Promise.all(list.map((p) => db.get<string>('kv', 'thumb:' + p.id).catch(() => undefined)));
  const every = list.map((p, i): Draft => ({ id: p.id, name: p.name, updated: p.updated, dur: duration(p), w: p.w, h: p.h, thumb: thumbs[i], photo: p.photo, trash: p.trash })).sort((a, b) => b.updated - a.updated);
  drafts.value = every.filter((d) => !d.trash); binned.value = every.filter((d) => d.trash).sort((a, b) => b.trash! - a.trash!); listed.value = true;
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) { keepPlace(); void saveNow(); } });

/* ------------------------------------------------------------------ messages */

export interface Toast { text: string; action?: { label: string; run(): void } }
export const toast = signal<Toast | null>(null);
let toastTimer = 0, said = 0;
/** On to another page: what was said on the last one is gone, but not what was said on the way. */
export function hush() { if (toast.peek() && performance.now() - said > 400) { clearTimeout(toastTimer); toast.value = null; } }
export function say(k: Str | string, action?: Toast['action'], ms = action ? 6000 : 2400) {
  let text = k as string;
  try { text = t(k as Str); } catch { /* already plain text */ }
  toast.value = { text, action };
  said = performance.now();
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { toast.value = null; }, ms);
}

/** Says what came of saving a file. True when it is there now. */
export function sayKept(r: SaveResult, good: Str = 'saved'): boolean {
  const ok = r === 'saved' || r === 'shared';
  if (r !== 'cancelled') say(ok ? good : r === 'failed' ? 'save_failed' : r, undefined, ok ? undefined : 5000);
  return ok;
}

export interface Ask { title: string; text?: string; input?: { value: string; hint?: string }; ok: string; /** In place of "Cancel". */ no?: string; danger?: boolean; /** There is nothing to choose, only to read. */ only?: boolean; done(v: string | null): void }
export const ask = signal<Ask | null>(null);
export const confirmBox = (title: string, ok: string, danger = false, no?: string) => new Promise<boolean>((r) => { ask.value = { title, ok, danger, no, done: (v) => r(v !== null) }; });
export const promptBox = (title: string, value: string, ok = t('ok'), text?: string) => new Promise<string | null>((r) => { ask.value = { title, text, ok, input: { value }, done: r }; });

/** Waits for the answer to the question that has just been asked. It goes away by itself when `known` gives the answer meanwhile. */
export async function unless(yes: Promise<boolean>, known: () => boolean | undefined): Promise<boolean> {
  const mine = ask.peek()!, off = effect(() => { const a = known(); if (a !== undefined) { if (ask.peek() === mine) ask.value = null; mine.done(a ? '' : null); } });
  try { return await yes; } finally { off(); }
}
/** Asks before something is stopped that has been at work for a while. False when it is to go on, or has ended meanwhile. */
export const mayStop = (runs: ReadonlySignal<unknown>) => unless(confirmBox(t('stop_film'), t('stop'), true, t('go_on')), () => (runs.value ? undefined : false));

/** What is at work in the open panel, and would end with it. */
export const atWork = signal<ReadonlySignal<unknown> | null>(null);
export const mayLeave = async () => { const w = atWork.peek(); return !w?.peek() || mayStop(w); };
export async function closePanel() { if (await mayLeave()) panel.value = null; }

/** Something that has to be read, and does not go away by itself. */
export const tellBox = (title: string, text: string) => { ask.value = { title, text, ok: t('ok'), only: true, done: () => {} }; };

/** Long job with a progress bar over the editor. */
export const busy = signal<{ text: string; done?: number; stop?: () => void } | null>(null);
/** A question or a job lies over the screen: nothing behind it can be reached, by keys and by a screen reader either. */
export const covered = computed(() => !!(ask.value || busy.value));
lit(() => !!busy.value);
