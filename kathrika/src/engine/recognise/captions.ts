/** From the speech in a project to the lines of its captions. */
import { loudest } from '../audio/match';
import { ensurePcm } from '../audio/pcm';
import { assetOf } from '../media/assets';
import { duration, QUIET, srcTime, type AudioItem, type MediaItem, type Project } from '../model';
import { toTheEnd, withoutCaptions } from '../captions';
import { Cancelled } from '../stop';
import type { Cue } from '@/lib/cues';
import { linesOf, pieces, to16k, type Word } from './hear';
import type { Listener } from './listener';

const STEP = 0.02;
type Speaker = MediaItem | AudioItem;
/**
 * What may hold speech: the sound of clips and of recordings that can be heard. Not the music and the sound effects of the library, nor music from the
 * internet. Nor what the film has no words of: a clip that is too fast to have sound in it, and one that was turned round, which says them backwards.
 */
export const speakers = (p: Project): Speaker[] => [...p.main, ...p.layers.filter((l): l is MediaItem => l.kind === 'media'), ...p.audio]
  .filter((i) => !i.off && !i.muted && !(i.speed > QUIET) && (i.vol > 0 || !!i.kf?.vol?.length) && !/^(music|sfx|scene|color|snap|live):/.test(i.asset) && (i.kind === 'audio' || !!assetOf(i.asset)?.audio) && !assetOf(i.asset)?.credit && !assetOf(i.asset)?.rev);
/** A sound from the phone that was laid under the film and may be a song. Not one that the app's own recorder has made, which goes by such a name, nor one that was taken out of a clip. */
const laid = (i: Speaker, p: Project) => i.kind === 'audio' && !i.sub && !/^(Voice|ശബ്ദം) \d+$/.test(assetOf(i.asset)?.name ?? '') && ![...p.main, ...p.layers].some((m) => m.kind === 'media' && m.asset === i.asset);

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
 * have nothing but noise, it is the voice that tells what is to be seen.
 */
export async function hearProject(p: Project, l: Listener, english: boolean, on: (done: number, lines: number) => void, stop: AbortSignal): Promise<{ cues: Cue[]; /** Seconds of speech that were listened to. */ secs: number }> {
  const film = duration(withoutCaptions(p)), jobs: { i: Speaker; pcm: Awaited<ReturnType<typeof ensurePcm>>; ps: [number, number][] }[] = [];
  for (const i of speakers(p).sort((a, b) => +laid(a, p) - +laid(b, p))) {
    if (i.start >= film) continue;
    const pcm = await ensurePcm(i.asset).catch(() => null);
    if (stop.aborted) throw new Cancelled();
    if (!pcm) continue;
    // the louder side of every moment: somebody whose microphone is on the right side alone is talking too. A recording may go on after the film, where nobody hears it
    jobs.push({ i, pcm, ps: pieces(loudest(pcm.ch, pcm.sr, i.in, srcTime(i, film - i.start), STEP), STEP) });
  }
  const long = (ps: [number, number][]) => ps.reduce((s, [a, b]) => s + b - a, 0), cues: (Cue & { i: Speaker })[] = [];
  /** When somebody is sure to talk: so many words are not made of a noise. */
  const talk: { i: Speaker; from: number; to: number }[] = [];
  let all = jobs.reduce((n, j) => n + long(j.ps), 0), done = 0;
  for (const { i, pcm, ps } of jobs) {
    if (laid(i, p)) {
      // whoever was turned down below it does not count: there it is the voice, and the clips are what lies under it
      const end = Math.min(i.start + i.dur, film), over = talk.reduce((n, x) => n + (laid(x.i, p) || x.i.vol < i.vol ? 0 : Math.max(0, Math.min(x.to, end) - Math.max(x.from, i.start))), 0);
      if (over > 0.1 * (end - i.start)) { all -= long(ps); continue; }
    }
    // when in the film a moment of the recording is heard
    const at = (s: number) => { let a = 0, b = i.dur; for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (srcTime(i, m) - i.in < s) a = m; else b = m; } return i.start + (a + b) / 2; };
    const words: Word[] = [];
    for (const [a, b] of ps) {
      const heard = await l.hear(to16k(sidesOf(pcm.ch, pcm.sr, i.in + a, i.in + b), pcm.sr, i.in + a, i.in + b, pcm.gain ?? 1), english).catch((e: unknown) => { throw stop.aborted ? new Cancelled() : e; });
      if (stop.aborted) throw new Cancelled();
      // Koyal ends everything it hears with a full stop, also a piece that was cut in the middle of a sentence. A line of captions needs none at its end
      const last = heard.at(-1);
      if (last) last.text = last.text.replace(/[.।]$/, '');
      for (const w of heard) if (w.text) words.push({ ...w, from: at(a + w.from), to: at(a + w.to) });
      if (heard.length > 2 && heard.length >= b - a) talk.push({ i, from: at(a), to: at(b) });
      done += b - a;
      on(done / all, cues.length + linesOf(words).length);
    }
    cues.push(...linesOf(words).map((c) => ({ ...c, i })));
  }
  // the odd word that was made of a noise does not cut into what somebody says at that moment
  const said = cues.filter((c) => { const then = talk.filter((x) => c.start > x.from - 0.3 && c.start < x.to); return !then.length || then.some((x) => x.i === c.i); });
  const lines = toTheEnd(said, p).sort((x, y) => x.start - y.start);
  // where two speak at once, each line makes way for the next
  return { cues: lines.map(({ start, end, text }, k) => ({ start, end: Math.max(start + 0.3, Math.min(end, lines[k + 1]?.start ?? Infinity)), text })), secs: all };
}
