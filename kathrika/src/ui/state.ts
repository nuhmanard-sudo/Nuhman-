/** What the app is showing and the project being edited. */
import { computed, effect, signal } from '@preact/signals';
import { db } from '@/lib/db';
import { covers, duration, type AnyItem, type Id, type Project } from '@/engine/model';
import { find } from '@/engine/ops';
import { Player } from '@/engine/player';
import { t, type Str } from './i18n';

export type Screen = 'home' | 'templates' | 'fonts' | 'fml' | 'edit';
export const screen = signal<Screen>('home');
export const project = signal<Project | null>(null);
export const sel = signal<Id | null>(null);
/** Open panel, with an optional starting tab. */
export const panel = signal<{ id: string; tab?: string } | null>(null);
/** Pixels per second on the timeline. */
export const pps = signal(60);
/** Colour picker waiting for a touch on the picture. */
export const pick = signal<{ give(c: string): void; keep?: boolean; raw?: boolean } | null>(null);
/** Shown instead of the project while a tool needs a different view of it, such as the whole frame while cropping. */
export const view = signal<Project | null>(null);
/** Off while a handle is dragged, so the timeline does not chase the preview. */
export const follow = signal(true);

export const selected = computed<AnyItem | null>(() => (project.value ? find(project.value, sel.value)?.item ?? null : null));
export const onMain = computed(() => !!project.value?.main.some((m) => m.id === sel.value));

/* ------------------------------------------------------------------ player */

let made: Player | null = null;
export const glError = signal(false);
export function thePlayer(): Player | null {
  if (!made && !glError.peek()) {
    try {
      made = new Player(document.createElement('canvas'));
      effect(() => { made!.setProject(view.value ?? project.value); });
    } catch (e) { console.error(e); glError.value = true; }
  }
  return made;
}
export const now = () => made?.time.peek() ?? 0;

/* ------------------------------------------------------------------ edits and undo */

const past: Project[] = [], future: Project[] = [];
export const canUndo = signal(false), canRedo = signal(false);
let tag = '';
const flags = () => { canUndo.value = past.length > 0; canRedo.value = future.length > 0; };

/** Applies an edit. Edits with the same tag in a row count as one step for undo, until `seal`. */
export function edit(f: Project | ((p: Project) => Project), as = '') {
  const p = project.peek();
  if (!p) return;
  const n = typeof f === 'function' ? f(p) : f;
  if (n === p) return;
  if (!as || as !== tag) { past.push(p); if (past.length > 120) past.shift(); }
  future.length = 0;
  tag = as;
  project.value = { ...n, updated: Date.now() };
  flags();
}
export const seal = () => { tag = ''; };
/** Goes back to the state before the running gesture. */
export function revert() { if (tag && past.length) { project.value = past.pop()!; tag = ''; flags(); } }

const step = (from: Project[], to: Project[]) => {
  const p = project.peek(), n = from.pop();
  if (!p || !n) return;
  to.push(p);
  tag = '';
  project.value = n;
  if (!find(n, sel.peek())) sel.value = null;
  flags();
};
export const undo = () => step(past, future);
export const redo = () => step(future, past);

export function openProject(p: Project) {
  past.length = future.length = 0; tag = ''; flags();
  sel.value = null; panel.value = null; view.value = null;
  const end = duration(p);
  // long videos start zoomed out enough to see where things are
  pps.value = Math.max(12, Math.min(80, end > 0 ? Math.max(1400 / end, 40) : 60));
  project.value = p;
  screen.value = 'edit';
  thePlayer()?.seek(0);
}
export async function closeProject() {
  await saveNow();
  thePlayer()?.pause();
  view.value = null; project.value = null; sel.value = null; panel.value = null;
  screen.value = 'home';
}

/** Item to act on when nothing is chosen: the main clip under the playhead. */
export function clipAtHead(): Id | null {
  const p = project.peek();
  const at = Math.min(now(), p ? Math.max(0, duration(p) - 0.01) : 0);
  return p?.main.find((c) => covers(c, at))?.id ?? null;
}

/* ------------------------------------------------------------------ saving */

export interface Draft { id: Id; name: string; updated: number; dur: number; w: number; h: number; thumb?: string }
export const drafts = signal<Draft[]>([]);
let timer = 0, dirty = false;
effect(() => { const p = project.value; if (!p) return; dirty = true; clearTimeout(timer); timer = window.setTimeout(saveNow, 900); });

export async function saveNow(): Promise<void> {
  clearTimeout(timer);
  const p = project.peek();
  if (!p || !dirty) return;
  dirty = false;
  if (!p.main.length && !p.layers.length && !p.audio.length) return;
  try {
    await db.put('projects', p.id, p);
    const thumb = coverOf?.(p);
    if (thumb) await db.put('kv', 'thumb:' + p.id, thumb);
  } catch { dirty = true; }
}
/** Set by the thumbnail renderer. */
export let coverOf: ((p: Project) => string | null) | null = null;
export const setCoverMaker = (f: typeof coverOf) => { coverOf = f; };

export async function loadDrafts() {
  const list = await db.all<Project>('projects').catch(() => []);
  const thumbs = await Promise.all(list.map((p) => db.get<string>('kv', 'thumb:' + p.id).catch(() => undefined)));
  drafts.value = list.map((p, i) => ({ id: p.id, name: p.name, updated: p.updated, dur: duration(p), w: p.w, h: p.h, thumb: thumbs[i] })).sort((a, b) => b.updated - a.updated);
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) void saveNow(); });

/* ------------------------------------------------------------------ messages */

export interface Toast { text: string; action?: { label: string; run(): void } }
export const toast = signal<Toast | null>(null);
let toastTimer = 0;
export function say(k: Str | string, action?: Toast['action'], ms = action ? 6000 : 2400) {
  let text = k as string;
  try { text = t(k as Str); } catch { /* already plain text */ }
  toast.value = { text, action };
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { toast.value = null; }, ms);
}

export interface Ask { title: string; text?: string; input?: { value: string; hint?: string }; ok: string; danger?: boolean; done(v: string | null): void }
export const ask = signal<Ask | null>(null);
export const confirmBox = (title: string, ok: string, danger = false) => new Promise<boolean>((r) => { ask.value = { title, ok, danger, done: (v) => r(v !== null) }; });
export const promptBox = (title: string, value: string, ok = t('ok')) => new Promise<string | null>((r) => { ask.value = { title, ok, input: { value }, done: r }; });

/** Long job with a progress bar over the editor. */
export const busy = signal<{ text: string; done?: number; stop?: () => void } | null>(null);
