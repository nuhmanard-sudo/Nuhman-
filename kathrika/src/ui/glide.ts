/**
 * Taps while something still glides after a flick. Chrome takes such a finger for the one that stops the glide, and never says that it was a tap: after a flick of the timeline "play"
 * had to be tapped twice, and so had every tool. A tap beside what glides is made good here, once it is certain that no word of it comes. On what glides itself it only stops it, as
 * everywhere on a phone, unless it is on something in there that stays where it is. An iPhone tells of every tap by itself, and may take what comes from here for something that nobody has tapped.
 */
import { isIOS } from '@/platform';

/** So long after the finger has gone the page knows of the tap, if it hears of it at all. */
const WORD = 60;
/** On a slow phone some tenths of a second lie between two pictures of a glide. */
const REST = 500;
/** What stays in its place although the page that holds it glides: its head, and the buttons that lie over its end. */
export const STAYS = '.page>.top,.dr-b,.float';

export function tapsBeside(): void {
  if (isIOS) return;
  /** What has moved, and when. The timeline does so all the time while the film plays, also when something else glides. */
  const moved = new Map<EventTarget, number>();
  /** The timers of the taps that a word is waited for, and 0 once the page has made one good itself. Every finger has a number of its own, and the click that the browser sends names it. */
  const taps = new Map<number, number>();
  let down: { e: PointerEvent; path: EventTarget[] } | null = null;
  const hear = <K extends 'scroll' | 'pointerdown' | 'pointerup' | 'pointercancel'>(k: K, f: (e: WindowEventMap[K]) => void) => window.addEventListener(k, f, { capture: true, passive: true });
  hear('scroll', (e) => { moved.set(e.target!, performance.now()); });
  hear('pointerdown', (e) => {
    clearTimeout(taps.get(e.pointerId)); taps.delete(e.pointerId); // a pen keeps its number
    for (const [n, t] of moved) if (performance.now() - t > REST) moved.delete(n);
    const path = e.composedPath(), by = path.findIndex((n) => moved.has(n));
    down = moved.size && e.isPrimary && e.pointerType !== 'mouse' && (by < 0 || path.slice(0, by).some((n) => (n as Element).matches(STAYS))) ? { e, path } : null;
  });
  hear('pointercancel', () => { down = null; });
  hear('pointerup', (e) => {
    const d = down, x = e.clientX, y = e.clientY, id = e.pointerId; down = null;
    // a finger that stays for longer has pressed and held, and one that strays has pulled something
    if (!d || id !== d.e.pointerId || e.timeStamp - d.e.timeStamp > 400 || Math.hypot(x - d.e.clientX, y - d.e.clientY) > 10) return;
    taps.set(id, window.setTimeout(() => {
      // what the finger came down on may have gone since: then it is a tap on whatever holds both that and what lies there now, as the browser has it
      const now = document.elementFromPoint(x, y), on = d.path.find((n) => (n as Node).contains?.(now)) as HTMLElement | undefined;
      if (!on || on.closest(':disabled')) return; // a click that a page makes would reach a button that is switched off
      taps.set(id, 0);
      const tell = (what: string) => on.dispatchEvent(new MouseEvent(what, { bubbles: true, cancelable: true, clientX: x, clientY: y }));
      // a finger goes into a field, or out of the one that is open. Not where it touches something that lets the keyboard stay, which says so to the one or the other of these
      if (!d.e.defaultPrevented && tell('mousedown')) { const f = on.closest<HTMLElement>('input,textarea'); if (f) f.focus(); else (document.activeElement as HTMLElement | null)?.blur(); }
      tell('click');
    }, WORD));
  });
  // where the browser speaks after all, and only late, it speaks of the same tap. On a phone that has too much to do the next finger may have come by then
  window.addEventListener('click', (e) => {
    const { pointerId: id } = e as PointerEvent, t = taps.get(id); taps.delete(id);
    if (t) clearTimeout(t); else if (t === 0) { e.stopPropagation(); e.preventDefault(); }
  }, true);
}
