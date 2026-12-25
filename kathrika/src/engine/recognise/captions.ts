/** From the speech in a project to the lines of its captions. */
import { loudest } from '../audio/match';
import { ensurePcm } from '../audio/pcm';
import { assetOf } from '../media/assets';
import { kfValue, QUIET, srcTime, type AudioItem, type Id, type MediaItem, type Project } from '../model';
import { captionsOf, filmEnd, toTheEnd } from '../captions';
import { Cancelled } from '../stop';
import type { Cue } from '@/lib/cues';
import { linesOf, pieces, to16k, type Word } from './hear';
import type { Listener } from './listener';

const STEP = 0.02;
type Speaker = MediaItem | AudioItem;
type Sound = Awaited<ReturnType<typeof ensurePcm>>;
/** One to listen to. `twins` play the same recording, `found` is where something is to be heard in it, and `ps` what of that is written down for this one. */
interface Job { i: Speaker; pcm: Sound; twins: Job[]; found: [number, number][]; ps: [number, number][] }
/**
 * What may hold speech: the sound of clips and of recordings that can be heard. Not the music and the sound effects of the library, nor music from the
 * internet. Nor what the film has no words of: a clip that is too fast to have sound in it, and one that was turned round, which says them backwards.
 */
export const speakers = (p: Project): Speaker[] => [...p.main, ...p.layers.filter((l): l is MediaItem => l.kind === 'media'), ...p.audio]
  .filter((i) => !i.off && !i.muted && !(i.speed > QUIET) && (i.vol > 0 || !!i.kf?.vol?.length) && !/^(music|sfx|scene|color|snap|live):/.test(i.asset) && (i.kind === 'audio' || !!assetOf(i.asset)?.audio) && !assetOf(i.asset)?.credit && !assetOf(i.asset)?.rev);
/** A sound from the phone that was laid under the film and may be a song. Not one that the app's own recorder has made, which goes by such a name, nor one that was taken out of a clip that is still in the film. */
const laid = (i: Speaker, p: Project) => i.kind === 'audio' && !i.sub && !/^(Voice|ശബ്ദം) \d+$/.test(assetOf(i.asset)?.name ?? '') && ![...p.main, ...p.layers].some((m) => m.kind === 'media' && m.asset === i.asset);

/** One that goes down by itself while somebody talks: a song. */
const ducks = (i: Speaker) => i.kind === 'audio' && !!i.duck;
/** Whether two are one recording: a file that was chosen twice is there twice, perhaps by another name. */
const same = (a: Sound, b: Sound) => a === b || (a.sr === b.sr && a.ch.length === b.ch.length && a.ch.every((c, n) => { for (let k = 0; k < c.length; k += 997) if (c[k] !== b.ch[n][k]) return false; return true; }));

/** When in the film a moment of a recording is heard. */
const heardAt = (i: Speaker, s: number) => { let a = 0, b = i.dur; for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (srcTime(i, m) < s) a = m; else b = m; } return i.start + (a + b) / 2; };

/**
 * The sides to listen to: both as one, or the louder one alone where they take each other away. That is one voice whose two sides were recorded the wrong
 * way round to each other: as one it would be silence, although the film plays it.
 */
function sidesOf(ch: readonly Int16Array[], sr: number, from: number, to: number): readonly Int16Array[] {
  if (ch.length < 2) return ch;
  const a = Math.max(0, Math.floor(from * sr)), b = Math.min(ch[0].length, Math.ceil(to * sr)), each = ch.map(() => 0);
  let both = 0;
  for (let p = a; p < b; p += 2) { let v = 0; ch.forEach((c, k) => { v += c[p]; each[k] += c[p] * c[p]; }); both += v * v; }
  const top = each.indexOf(Math.max(...each));
  // one side beside a silent one gives as much as that side alone; less than half of that only where the sides work against each other
  return both < each[top] / 2 ? [ch[top]] : ch;
}

/**
 * Listens to everything that may be speech and writes it down in lines, each at the moment it is said in the film. `on` hears how far it is, and how many
 * lines there are so far. Clips that play faster or slower are understood from their sound as it was recorded.
 *
 * Where somebody talks in the clips, a sound that was laid under them is the song to it, and nobody wants its words between what is said. Where the clips
 * have nothing but noise, or it waits until they are through, it is the voice that tells what is to be seen. With `only`, these are listened to and nothing else.
 */
export async function hearProject(p: Project, l: Listener, english: boolean, on: (done: number, lines: number) => void, stop: AbortSignal, only?: readonly Id[]): Promise<{ cues: Cue[]; /** Seconds of speech that were listened to. */ secs: number; /** Sounds that were taken for the song to it and left out. */ left: AudioItem[] }> {
  const film = filmEnd(p), jobs: Job[] = [];
  for (const i of speakers(p).filter((i) => !only || only.includes(i.id)).sort((a, b) => +laid(a, p) - +laid(b, p) || +ducks(a) - +ducks(b) || +laid(a, p) * (b.vol - a.vol))) {
    if (i.start >= film) continue;
    const pcm = await ensurePcm(i.asset).catch(() => null);
    if (stop.aborted) throw new Cancelled();
    if (!pcm) continue;
    // the louder side of every moment: somebody whose microphone is on the right side alone is talking too. A recording may go on after the film, where nobody hears it
    // the same sound at the same moment, as when a clip lies over itself for words behind somebody, is one voice and written down once
    const twins = jobs.filter((j) => same(j.pcm, pcm)), again = (s: number) => twins.some((j) => s >= j.i.in - STEP && s <= srcTime(j.i, j.i.dur) + STEP && Math.abs(heardAt(j.i, s) - heardAt(i, s)) < 0.2);
    // what is soft beside the rest of the other one may not have been taken for speech there
    const known = ([a, b]: [number, number]) => twins.some((j) => j.found.some(([x, y]) => j.i.in + x < i.in + b && j.i.in + y > i.in + a));
    const whole = (q: [number, number]) => { if (!known(q)) return false; for (let s = q[0]; s < q[1]; s += 0.25) if (!again(i.in + s)) return false; return again(i.in + q[1]); };
    const found = pieces(loudest(pcm.ch, pcm.sr, i.in, srcTime(i, film - i.start), STEP), STEP);
    const j = { i, pcm, twins, found, ps: found.filter((q) => !whole(q)) };
    for (const x of twins) x.twins = [...x.twins, j];
    jobs.push(j);
  }
  /** How loud a moment of the film has it: as loud as the loudest of those that play the same just then. One that lies over itself was listened to only once. */
  const loud = (j: Job, t: number) => Math.max(...[j, ...j.twins.filter((x) => Math.abs(srcTime(x.i, t - x.i.start) - srcTime(j.i, t - j.i.start)) < 0.2)].map(({ i }) => kfValue(i.kf?.vol, t - i.start, i.vol)));
  const long = (ps: [number, number][]) => ps.reduce((s, [a, b]) => s + b - a, 0), said: Word[][] = [];
  /** When somebody is sure to talk, and the few words that may have been made of a noise. */
  const talk: { j: Job; from: number; to: number }[] = [], odd: { i: Speaker; l: Word[] }[] = [];
  const left: AudioItem[] = [];
  let sum = jobs.reduce((n, j) => n + long(j.ps), 0), done = 0, lines = 0;
  for (const j of jobs) {
    const { i, pcm, ps } = j;
    // when in the film a moment of the recording is heard
    const at = (s: number) => heardAt(i, i.in + s);
    if (!only && laid(i, p)) {
      // how much of it is heard while somebody talks. Whoever is turned down below it then does not count: there it is the voice, and the clips are what lies under
      // it. Not so where it alone goes down by itself when somebody talks
      const own = ps.map(([a, b]): [number, number] => [at(a), at(b)]), over = own.reduce((n, [a, b]) => n + talk.reduce((m, x) => {
        const from = Math.max(a, x.from), to = Math.min(b, x.to);
        if (from >= to) return m;
        const own = loud(j, (from + to) / 2), his = loud(x.j, (from + to) / 2);
        return !(ducks(i) && !ducks(x.j.i)) && (his < own || (laid(x.j.i, p) && his <= own)) ? m : m + to - from;
      }, 0), 0);
      if (over > 0.1 * long(own)) { sum -= long(ps); left.push(i as AudioItem); continue; }
    }
    const words: Word[] = [];
    for (const [a, b] of ps) {
      const heard = await l.hear(to16k(sidesOf(pcm.ch, pcm.sr, i.in + a, i.in + b), pcm.sr, i.in + a, i.in + b, pcm.gain ?? 1), english).catch((e: unknown) => { throw stop.aborted ? new Cancelled() : e; });
      if (stop.aborted) throw new Cancelled();
      // Koyal ends everything it hears with a full stop, also a piece that was cut in the middle of a sentence. A line of captions needs none at its end
      const last = heard.at(-1);
      if (last) last.text = last.text.replace(/[.।]$/, '');
      const got = heard.filter((w) => w.text).map((w) => ({ ...w, from: at(a + w.from), to: at(a + w.to) })), n = new Set(got.map((w) => w.text)).size;
      words.push(...got);
      // A noise gives a word or two, or the same one again and again. Malayalam says in one word what takes English two or three, so a slow speaker needs
      // only one in two seconds; and asked for English, the small model makes whole sentences of a noise, but not many
      if (n < 3) odd.push({ i, l: got }); else if (n >= (english ? 1.2 : 0.5) * (b - a) || (n > 4 && got.length >= 1.5 * (b - a))) talk.push({ j, from: at(a), to: at(b) });
      done += b - a;
      on(done / sum, lines + linesOf(words).length);
    }
    said.push(words); lines += linesOf(words).length;
  }
  // the odd word that was made of a noise does not cut into what somebody else says at that moment. In a dissolve, though, it may well be the first one of the next clip.
  // Where only some are listened to, the captions that are there tell when somebody talks: a song has minutes in which nobody sings
  const main = new Set<Speaker>(p.main), there = only ? captionsOf(p) : [], gone = new Set(odd.flatMap((o) => o.l.filter((w) => there.some((c) => w.from >= c.start && w.from < c.start + c.dur)
    || talk.some((x) => x.j.i !== o.i && !(main.has(x.j.i) && main.has(o.i)) && w.from >= x.from && w.from < x.to))));
  const cues = toTheEnd(said.flatMap((l) => linesOf(l.filter((w) => !gone.has(w)))), p).sort((x, y) => x.start - y.start);
  // where two speak at once, each line makes way for the next
  return { cues: cues.map((c, k) => ({ ...c, end: Math.max(c.start + 0.3, Math.min(c.end, cues[k + 1]?.start ?? Infinity)) })), secs: sum, left };
}
