/** Between the sound of a clip and its captions: the sound as the models want it, where to cut it, and how recognised words become lines. */
import { spoken } from '../audio/match';
import type { Cue } from '@/lib/cues';

export const RATE = 16000;

/**
 * Mono sound at 16,000 samples a second, as speech models take it, from `from` to `to` seconds of what was decoded. What lies above half of that rate is
 * filtered out first, or it would come back as noise.
 */
export function to16k(ch: readonly Int16Array[], sr: number, from: number, to: number, gain = 1): Float32Array {
  const a = Math.max(0, Math.floor(from * sr)), b = Math.min(ch[0].length, Math.ceil(to * sr)), n = Math.max(0, Math.floor(((b - a) / sr) * RATE)), out = new Float32Array(n);
  const step = sr / RATE, cut = Math.min(1, RATE / sr) * 0.92, HALF = Math.ceil(12 / Math.min(1, RATE / sr)), k = gain / 32768 / ch.length;
  for (let i = 0; i < n; i++) {
    const x = a + i * step, at = Math.floor(x), f = x - at;
    let sum = 0, all = 0;
    for (let j = -HALF + 1; j <= HALF; j++) {
      const p = at + j;
      if (p < a || p >= b) continue;
      const d = j - f, w = (d === 0 ? 1 : Math.sin(Math.PI * d * cut) / (Math.PI * d * cut)) * (0.5 + 0.5 * Math.cos((Math.PI * d) / HALF));
      let v = 0;
      for (const c of ch) v += c[p];
      sum += v * w; all += w;
    }
    out[i] = all ? (sum / all) * k : 0;
  }
  return out;
}

/** A stretch of speech, in seconds. */
export type Piece = [from: number, to: number];
/**
 * Where to cut the speech of a clip for the recogniser: at pauses, and never longer than `most` seconds, because the memory a model needs grows with
 * the length of what it hears at once. `db` is the loudness of every `step` seconds, as `levels` gives it. Where somebody talks on without a pause, the
 * cut falls on the quietest moment of the second half. A few words in a clip that is silent otherwise are pieces as well. A sound that is equally
 * loud all the way is none: that is a tone or a hum, and a model that is made to listen to it writes words that nobody said.
 */
export function pieces(db: ArrayLike<number>, step: number, most = 8): Piece[] {
  const out: Piece[] = [], sorted = Float32Array.from(db).sort();
  // speech goes up and down with every syllable and has its pauses; here the loudest moment is hardly louder than what all but a moment stays above
  if (sorted.length && sorted[sorted.length - 1] - sorted[Math.floor((sorted.length - 1) * 0.02)] < 3) return out;
  for (const [a, b] of spoken(db, step, { level: 0.25, min: 0.28, pad: 0.12, few: true })) {
    let from = a;
    while (b - from > most) {
      let at = from + most, low = Infinity;
      for (let t = from + most / 2; t <= from + most; t += step) { const v = db[Math.min(db.length - 1, Math.round(t / step))]; if (v < low) { low = v; at = t; } }
      out.push([from, at]); from = at;
    }
    if (b - from > 0.25) out.push([from, b]);
  }
  // short ones that follow each other closely are heard better together
  const joined: Piece[] = [];
  for (const p of out) { const last = joined.at(-1); if (last && p[0] - last[1] < 0.45 && p[1] - last[0] <= most) last[1] = p[1]; else joined.push([...p]); }
  return joined;
}

/** A word, when it is spoken, and how sure the model was of it (0..1; 1 where a model does not say). */
export interface Word { text: string; from: number; to: number; sure: number }

/** The words of a model that writes pieces of words, each with the moment it begins: a piece that begins with "▁" begins a word. `end` is where the speech ends. */
export function wordsOf(tokens: readonly string[], at: readonly number[], sure: readonly number[], end: number): Word[] {
  const out: Word[] = [];
  tokens.forEach((p, i) => {
    const fresh = p.startsWith('▁') || !out.length, text = p.replaceAll('▁', '');
    if (fresh && text) out.push({ text, from: at[i], to: at[i], sure: sure[i] });
    else if (fresh) out.push({ text: '', from: at[i], to: at[i], sure: 1 });
    else { const w = out[out.length - 1]; w.text += text; w.sure = Math.min(w.sure, sure[i]); }
    out[out.length - 1].to = Math.min(end, (at[i + 1] ?? end));
  });
  return out.filter((w) => w.text);
}

/** The words of a model that only writes text: spread over the stretch by their length, as people speak. */
export function spread(text: string, from: number, to: number): Word[] {
  const l = text.split(/\s+/).filter(Boolean), all = l.reduce((n, w) => n + w.length + 1, 0);
  let at = from;
  return l.map((w) => { const d = ((w.length + 1) / all) * (to - from), x = { text: w, from: at, to: at + d, sure: 1 }; at += d; return x; });
}

/**
 * How many of `l` stay when the round at their end is taken down to one: up to `most` of them that come again and again, at least `least` times and
 * to the very end, where the last one may be cut short. All of them when there is no such round.
 */
function once(l: readonly string[], least: number, most = 8): number {
  for (let s = 0; s < l.length; s++) for (let k = 1; k <= most && (l.length - s) / k >= least - 0.5; k++) {
    let same = true;
    for (let i = s + k; i < l.length && same; i++) same = l[i] === l[i - k] || (i === l.length - 1 && l[i - k].startsWith(l[i]));
    if (same) return s + k;
  }
  return l.length;
}
/**
 * What a model wrote, without the round it got stuck in. Music and other sounds that are not speech make the small model write the same few words, or
 * the same few letters as one endless word, until it has no room left, which can be in the middle of a letter. Such a round of `least` turns or more
 * is taken down to one. Words that somebody says three times stay, and so does all that follows them: only what goes round to the very end is the
 * model's own doing.
 */
export function unstuck(text: string, least = 4): string {
  const w = text.replace(/\uFFFD+$/, '').split(/\s+/).filter(Boolean), words = w.slice(0, once(w, least)), last = [...(words.pop() ?? '')];
  return [...words, last.slice(0, once(last, least, 32)).join('')].join(' '); // a round inside one word is a word of the round, which has more letters than a round has words
}

const count = (s: string) => [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].length;
/**
 * Lines for the screen: not longer than `most` letters, a new one after a pause and after the end of a sentence. A line stays until the next one comes,
 * but not longer than a second after its last word.
 */
export function linesOf(words: readonly Word[], most = 30, pause = 0.55): Cue[] {
  const lines: Word[][] = [];
  let n = 0;
  for (const w of words) {
    const line = lines.at(-1), last = line?.at(-1), len = count(w.text);
    if (!line || !last || n + 1 + len > most || w.from - last.to > pause || (/[.?!।]$/.test(last.text) && n >= 10)) { lines.push([w]); n = len; } else { line.push(w); n += 1 + len; }
  }
  return lines.map((l, i) => ({ start: l[0].from, end: Math.max(l[0].from + 0.4, Math.min(lines[i + 1]?.[0].from ?? Infinity, l.at(-1)!.to + 1)), text: l.map((w) => w.text).join(' ') }));
}
