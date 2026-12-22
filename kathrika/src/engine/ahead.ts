/** When something new comes on screen, so that it can be made ready before. */
import { shown, transDur, type AnyItem, type Project } from './model';

export interface Moment {
  /** Needed from here on. */
  at: number;
  /** A time at which it can be seen what is needed. */
  look: number;
}

const known = new WeakMap<Project, Moment[]>();

/** In the order in which they are needed. A few looks for each item: its start, its middle and its animations may need different things. */
export function moments(p: Project): Moment[] {
  const hit = known.get(p);
  if (hit) return hit;
  const out: Moment[] = [];
  const put = (at: number, look = at + 1e-3) => out.push({ at, look });
  const one = (i: AnyItem) => {
    if (i.off || i.dur < 2e-3) return;
    const end = i.start + i.dur, anim = 'anim' in i ? i.anim : undefined;
    put(i.start);
    put(i.start, i.start + i.dur / 2);
    if (anim?.in) put(i.start, i.start + Math.min(anim.in.dur, i.dur) / 2);
    if (anim?.out) { const d = Math.min(anim.out.dur, i.dur); put(end - d, end - d / 2); }
    if (i.kind === 'media' && i.sub) {
      // what happens inside a combined clip is found by looking through it in small steps
      let last = '';
      for (let t = i.start; t < end; t += 0.1) { const now = shown(p, t).map((s) => s.m.id).join(); if (now !== last) put(t); last = now; }
    }
  };
  p.main.forEach((c, i) => {
    one(c);
    const d = transDur(c, p.main[i + 1]);
    if (d > 0) { const at = c.start + c.dur - d; put(at, at + d / 2); put(c.start + c.dur); }
  });
  p.layers.forEach(one);
  out.sort((a, b) => a.at - b.at || a.look - b.look);
  known.set(p, out);
  return out;
}

/** Picks the size of the preview while it plays: smaller when the phone cannot keep up, larger again when it has time to spare. */
export class Pace {
  /** Share of the full size. */
  k = 1;
  private sum = 0; private squares = 0; private n = 0;
  /** Milliseconds a picture took before the step down that was just made, and how often such a step was no use. */
  private before = 0; private vain = 0;
  /** Time played, and when it turned out that the size is not what holds things up. */
  private clock = 0; private since = 0;
  /** Rounds that went well, and how many are wanted before the next step up. */
  private good = 0; private want = 3;
  private up = false;

  /** A new start. What was found out about the size stays. */
  begin() { this.sum = this.squares = this.n = this.good = this.before = 0; this.up = false; if (this.vain < 2) this.vain = 0; }

  /** Takes the time since the last picture, in ms. True when the size has changed. */
  add(gap: number): boolean {
    if (gap > 400) return false; // the app was away
    this.sum += gap;
    this.squares += gap * gap;
    this.clock += gap;
    if (this.vain > 1 && this.clock - this.since > 60_000) this.vain = 0;
    if (++this.n < 16 && this.sum < 600) return false;
    const avg = this.sum / this.n, even = this.squares / this.n - avg * avg < 16, { before } = this;
    this.sum = this.squares = this.n = this.before = 0;
    if (avg > 26 && this.vain < 2) {
      this.good = 0;
      if (this.up) { this.want = Math.min(60, this.want * 4); this.up = false; } // that was too much: takes its time before it tries again
      // a screen that only shows 30 pictures a second to save power does not get faster with a smaller picture. Its pictures come very evenly
      if (before && even && avg > before * 0.9) { if (++this.vain === 2) { this.since = this.clock; this.k = Math.min(1, this.k / 0.64); return true; } } else if (before) this.vain = 0;
      if (this.k <= 0.5) return false;
      this.before = avg;
      this.k = Math.max(0.5, this.k * 0.8);
      return true;
    }
    if (avg < 20) {
      if (this.k < 1 && ++this.good >= this.want) { this.good = 0; this.up = true; this.k = Math.min(1, this.k / 0.8); return true; }
    } else this.good = 0;
    return false;
  }
}
