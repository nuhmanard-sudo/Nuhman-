/** How far apart two pictures are that looks.ts has drawn: 5 × 8 fields of red, green and blue, in base64. */

const colours = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const spread = (l: Uint8Array) => { let n = 0; for (let c = 0; c < 3; c++) { let lo = 255, hi = 0; for (let i = c; i < l.length; i += 3) { lo = Math.min(lo, l[i]); hi = Math.max(hi, l[i]); } n = Math.max(n, hi - lo); } return n; };

/** One look beside how it should be. */
export interface Seen {
  id: string;
  /** How far apart on the whole, 0..255, and in the field where it is worst. */
  apart: number; most: number;
  /** One has become a single colour, and the other has not. */
  flat: boolean;
  /** It could not be drawn at all, and why. */
  fault?: string;
  /** In words. */
  why: string;
}

function compare(id: string, want: string | undefined, got: string): Seen {
  if (got[0] === '!' || !want) return { id, apart: 255, most: 255, flat: false, fault: want ? got.slice(1) : 'nobody knows how it should be', why: want ? got.slice(1) : 'nobody knows how it should be' };
  const x = colours(want), y = colours(got);
  let all = 0, most = -1, at = 0;
  for (let i = 0; i < x.length; i += 3) { const d = (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2])) / 3; all += d; if (d > most) { most = d; at = i; } }
  const tone = (l: Uint8Array) => '#' + [...l.subarray(at, at + 3)].map((v) => v.toString(16).padStart(2, '0')).join(''), apart = (all * 3) / x.length, flat = spread(y) < 3 && spread(x) > 12;
  return { id, apart, most, flat, why: `${flat ? 'only one colour, ' : ''}${apart.toFixed(1)} apart, ${most.toFixed(0)} where it is worst: ${tone(y)} instead of ${tone(x)} in field ${((at / 3) % 5) + 1} of row ${Math.floor(at / 15) + 1}` };
}

/** Everything that was drawn beside how it should be, the worst first. */
export const measure = (want: Record<string, string>, got: Record<string, string>): Seen[] => Object.entries(got).map(([id, b]) => compare(id, want[id], b)).sort((a, b) => b.apart - a.apart || b.most - a.most);
/** Whether that is too far: `far` on the whole, `most` in one place. */
export const tooFar = (far: number, most: number) => (s: Seen) => !!s.fault || s.flat || s.apart > far || s.most > most;
/**
 * Whether it is wrong, and not only what another graphics chip or other emoji make of it. Words have to do with neither: they are 2 apart at most, and 10 in one place, on all phones that draw them
 * rightly. An iPhone on which they lost their colours was not even 6 apart. In one place more is allowed, because two titles have an emoji.
 */
export const wrong = (s: Seen) => (/^(?:moving )?words |^title /.test(s.id) ? tooFar(3, 40) : tooFar(8, 60))(s);
