/** What is open. A phone may close the app at any time without a word to it, so this is written down while people work and read at the next start. */
import { signal } from '@preact/signals';
import type { Id } from '@/engine/model';
import { note } from '@/lib/notes';

/** A film that was being made, and how much of it was done. */
export interface Film { short: number; fps: number; done: number }
export interface Left { id: Id; name: string; /** Where the playhead stood. */ at: number; film?: Film }
const KEY = 'kathrika.open';

/** What was written down, if it still makes sense. */
export function readLeft(s: string | null): Left | null {
  try {
    const l = JSON.parse(s ?? 'null') as Left | null, f = l?.film;
    if (typeof l?.id !== 'string') return null;
    return { id: l.id, name: typeof l.name === 'string' ? l.name : '', at: l.at > 0 ? l.at : 0, ...(f && f.short > 0 && f.fps > 0 && { film: { short: f.short, fps: f.fps, done: Math.min(1, Math.max(0, f.done || 0)) } }) };
  } catch { return null; }
}

/** What was open when the app was closed the last time, until something is opened again or the person puts it away. */
export const left = signal<Left | null>((() => { try { return readLeft(localStorage.getItem(KEY)); } catch { return null; } })());
if (left.peek()) note('start', left.peek()!.film ? `the app had been closed at ${Math.round(left.peek()!.film!.done * 100)} % of a film, ${left.peek()!.film!.short}p ${left.peek()!.film!.fps}` : 'the app had been closed with a project open');

let open: Left | null = null, film: Film | undefined;
const write = () => { try { if (open) localStorage.setItem(KEY, JSON.stringify({ ...open, film })); else localStorage.removeItem(KEY); } catch { /* the next start knows nothing of it, then */ } };
/** This is open now, or nothing any more. */
export function isOpen(l: Omit<Left, 'film'> | null) {
  if (!l && !open && !left.peek()) return;
  open = l; left.value = null;
  write();
}
/** A film is being made of what is open, this much of it is done, or it is over. */
export function making(f?: Film) { film = f; if (open) write(); }
/** A film that the app was closed over, for the export screen to begin with. */
export const cutShort = signal<Film | null>(null);
