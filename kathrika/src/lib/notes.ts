/** What went wrong lately, and how the last films went. The list stays on the phone: "Report a problem" shows it, and only the person can pass it on. */

export type NoteKind = 'fault' | 'film' | 'start';
export interface Note { at: number; kind: NoteKind; text: string; /** How often it has happened. */ n: number }
const KEY = 'kathrika.notes', MOST: Record<NoteKind, number> = { fault: 14, film: 6, start: 6 };

let list: Note[] = (() => {
  try { const l: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(l) ? l.filter((x: Partial<Note> | null) => typeof x?.at === 'number' && typeof x.text === 'string' && x.kind! in MOST) : []; } catch { return []; }
})();
let written = 0, timer: ReturnType<typeof setTimeout> | undefined;
const write = () => { clearTimeout(timer); timer = undefined; written = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* only until the app is closed, then */ } };

/** The notes of one kind, the oldest first. */
export const notes = (kind: NoteKind): readonly Note[] => list.filter((x) => x.kind === kind);

/** Written down at once, because the app may be gone in a moment. A fault that comes with every picture of a video is counted, and written once a second. */
export function note(kind: NoteKind, text: string) {
  text = text.replace(/\s+/g, ' ').trim().slice(0, 420);
  const same = kind === 'fault' ? list.find((x) => x.kind === kind && x.text === text) : undefined, now = Date.now();
  list = [...list.filter((x) => x !== same), { at: now, kind, text, n: (same?.n ?? 0) + 1 }];
  for (let over = list.filter((x) => x.kind === kind).length - MOST[kind]; over > 0; over--) list.splice(list.findIndex((x) => x.kind === kind), 1);
  if (now - written > 1000) write(); else timer ??= setTimeout(write, 1000);
}

/** The first few places in the code that a fault came through, without the address of the page. */
const place = (e: Error) => {
  const l = (e.stack ?? '').split('\n').filter((s) => /:\d+:\d+/.test(s)).slice(0, 3).map((s) => s.trim().replace(/^at /, '').replace(/[\w-]+:\/\/[^/\s)]*\//g, '').replace(/[()]/g, ''));
  return l.length ? ` [${l.join(' < ')}]` : '';
};
/** In one line, whatever was thrown or written to the console. */
export const wordsOf = (parts: readonly unknown[]): string => parts.map((x) => {
  if (x instanceof Error) return `${x.name}: ${x.message}${place(x)}`;
  if (typeof x !== 'object' || !x) return String(x);
  try { return JSON.stringify(x).slice(0, 160); } catch { return Object.prototype.toString.call(x); }
}).join(' ');

/** From now on every fault is written down: what nobody has caught, and what the app and its libraries say on the console. */
export function listen() {
  for (const k of ['error', 'warn'] as const) {
    const say = console[k].bind(console);
    console[k] = (...a: unknown[]) => { say(...a); note('fault', wordsOf(a)); };
  }
  addEventListener('error', (e) => { if (e.error || e.message) note('fault', wordsOf([e.error ?? e.message])); });
  addEventListener('unhandledrejection', (e) => note('fault', wordsOf([e.reason])));
}
