import { beforeAll, describe, expect, it, vi } from 'vitest';
import { sounds } from '@/engine/audio/mix';
import { finish, type Pcm } from '@/engine/audio/pcm';
import { assets } from '@/engine/media/assets';
import { duration, newAudio, newMedia, newProject, newText, type AudioItem, type MediaItem, type Project } from '@/engine/model';
import * as O from '@/engine/ops';
import { hearProject, speakers } from '@/engine/recognise/captions';
import { RATE } from '@/engine/recognise/hear';
import type { Listener } from '@/engine/recognise/listener';

/** The sound of the files, as if they had been decoded. */
const sound = vi.hoisted(() => new Map<string, Pcm>());
vi.mock('@/engine/audio/pcm', async (real) => ({ ...(await real<typeof import('@/engine/audio/pcm')>()), ensurePcm: async (id: string) => sound.get(id) ?? Promise.reject(new Error('missing-file')) }));

const SR = 16000;
/** Somebody talks from `from` to `to` seconds, and nothing else is to be heard. */
const voice = (secs: number, from: number, to: number) => Int16Array.from({ length: SR * secs }, (_, i) => (i >= from * SR && i < to * SR ? Math.round(Math.sin((2 * Math.PI * 180 * i) / SR) * (0.5 + 0.5 * Math.sin((2 * Math.PI * 4 * i) / SR)) * 0.3 * 32767) : 0));
/** A model that hears one word in every piece it is given, and remembers how long the pieces were. */
const ear = () => { const got: number[] = []; return { got, l: { hear: async (wav: Float32Array) => { got.push(wav.length / RATE); return [{ text: 'word', from: 0.2, to: 0.6, sure: 1 }]; } } as unknown as Listener }; };
const hear = (p: Project, l: Listener) => hearProject(p, l, false, () => {}, new AbortController().signal);

beforeAll(() => {
  const a = (id: string, kind: 'video' | 'audio', more: object = {}) => [id, { id, kind, name: id, mime: '', size: 0, w: 1920, h: 1080, dur: 6, audio: kind === 'video', created: 0, ...more }] as const;
  assets.value = new Map([a('talk', 'video'), a('back', 'video', { rev: { of: 'talk', from: 0, to: 6 } }), a('voice', 'audio'), a('mine', 'audio', { name: 'AUD-20261224-WA0003' }), a('recorded', 'audio', { name: 'ശബ്ദം 2' }), a('song', 'audio', { credit: { name: 'Song', by: 'Somebody', lic: 'CC BY 4.0', src: 'https://example.org/song' } })]);
});

describe('what is listened to', () => {
  it('only what has words in the film: not a clip that is too fast for sound, nor one that plays backwards', () => {
    let p = O.insertMain(newProject(), [newMedia('talk', 6, { id: 'plain' }), newMedia('talk', 0.2, { id: 'fast', speed: 30 }), newMedia('talk', 0.375, { id: 'fastest-with-sound', speed: 16 }), newMedia('back', 6, { id: 'backwards' }), newMedia('talk', 6, { id: 'muted', muted: true })], 0);
    for (const s of [newAudio('voice', 'voice', 0, 6, { id: 'voice' }), newAudio('voice', 'voice', 0, 0.3, { id: 'fast-voice', speed: 20 }), newAudio('song', 'song', 0, 6, { id: 'song' }), newAudio('music:x', 'music', 0, 6, { id: 'music' })]) p = O.addAudio(p, s);
    expect(speakers(p).map((i) => i.id)).toEqual(['plain', 'fastest-with-sound', 'voice']);
    // and nothing that the mixer leaves out of the film
    const heard = new Set(sounds(p).map((s) => s.id));
    expect(speakers(p).filter((i) => !heard.has(i.id))).toEqual([]);
  });
  it('a voice that is on the right side alone, as one on the left is', async () => {
    const p = O.addAudio(newProject(), newAudio('voice', 'voice', 1, 6));
    for (const sides of [[voice(6, 2, 4), new Int16Array(SR * 6)], [new Int16Array(SR * 6), voice(6, 2, 4)], [voice(6, 2, 4)]]) {
      sound.set('voice', finish(sides, SR));
      const e = ear(), { cues, secs } = await hear(p, e.l);
      expect(e.got.length, `${sides.length} sides`).toBe(1); expect(e.got[0]).toBeCloseTo(2.24, 1); expect(secs).toBeCloseTo(2.24, 1);
      // the word is 0.2 s into the piece, which begins shortly before the voice does, and the recording begins a second into the film
      expect(cues.map((c) => c.text)).toEqual(['word']); expect(cues[0].start).toBeCloseTo(1 + 1.88 + 0.2, 1);
    }
  });
  it('a voice whose two sides were recorded the wrong way round to each other is not handed over as silence', async () => {
    // added up, such sides take each other away: the model would get nothing to hear in a piece that was found as speech
    const p = O.addAudio(newProject(), newAudio('voice', 'voice', 1, 6)), v = voice(6, 2, 4), loud = (sides: Int16Array[]) => {
      sound.set('voice', finish(sides, SR));
      let peak = 0;
      const l = { hear: async (wav: Float32Array) => { for (const x of wav) peak = Math.max(peak, Math.abs(x)); return [{ text: 'word', from: 0.2, to: 0.6, sure: 1 }]; } } as unknown as Listener;
      return hear(p, l).then(() => peak);
    };
    const one = await loud([v]);
    expect(one).toBeGreaterThan(0.2);
    expect(await loud([v, v.map((x) => -x)])).toBeCloseTo(one, 2);
    expect(await loud([v, v.map((x) => Math.round(-0.9 * x))])).toBeCloseTo(one, 2);
    // and what was right before stays as it was: both sides as one, so a voice beside a silent side at half its strength
    expect(await loud([v, v])).toBeCloseTo(one, 2);
    expect(await loud([v, new Int16Array(v.length)])).toBeCloseTo(one / 2, 2);
  });
  it('two people, each on a side of their own', async () => {
    sound.set('voice', finish([voice(6, 0.5, 2), voice(6, 3.5, 5)], SR));
    const e = ear(), { cues } = await hear(O.addAudio(newProject(), newAudio('voice', 'voice', 0, 6)), e.l);
    expect(e.got.length).toBe(2); expect(cues.map((c) => +c.start.toFixed(1))).toEqual([0.6, 3.6]);
  });
});

/** Somebody talks or sings in every one of these stretches. How loud a file is tells the model below what it is. */
const SAID = 1, SUNG = 0.4, NOISE = 0.1;
const sounding = (secs: number, how: number, ...l: [number, number][]) => { const out = new Int16Array(SR * secs); for (const [a, b] of l) voice(secs, a, b).forEach((v, k) => { out[k] += Math.round(v * how); }); return finish([out], SR); };
/** A model that writes two words for every second somebody talks or sings. Of a noise it makes one now and then. */
const writer = () => ({ secs: 0, async hear(wav: Float32Array) {
  const s = wav.length / RATE, loud = wav.reduce((m, x) => Math.max(m, Math.abs(x)), 0), text = loud > 0.2 ? 'said' : loud > 0.06 ? 'sung' : 'noise', n = text === 'noise' ? 1 : Math.ceil(s * 2);
  this.secs += s;
  return Array.from({ length: n }, (_, k) => ({ text, from: (k * s) / n, to: ((k + 1) * s) / n, sure: 1 }));
} });
const TALK: [number, number][] = [[0.5, 4], [5, 9.8]], ALL: [number, number][] = [[0, 2.2], [2.8, 6], [6.5, 10]];
/** A film of one clip of 10 s with something under it, and the lines that are written for it. */
const film = async (clip: Partial<MediaItem>, under: [asset: string, dur?: number, over?: Partial<AudioItem>][] = [], change = (p: Project) => p) => {
  const p = change(under.reduce((q, [id, dur = 10, over = {}]) => O.addAudio(q, newAudio(id, id, 0, dur, { vol: 0.6, ...over })), O.insertMain(newProject(), [newMedia('talk', 10, { id: 'c', ...clip })], 0))), l = writer(), { cues, secs } = await hear(p, l as unknown as Listener);
  return { p, cues, secs, asked: l.secs, words: [...new Set(cues.flatMap((c) => c.text.split(' ')))].sort() };
};

describe('what lies under the clips', () => {
  it('is not listened to where somebody talks in them: it is the song to that', async () => {
    sound.set('talk', sounding(10, SAID, ...TALK)); sound.set('mine', sounding(10, SUNG, ...ALL));
    const alone = await film({}), both = await film({}, [['mine']]);
    expect(alone.cues.length).toBeGreaterThan(3); expect(alone.words).toEqual(['said']);
    expect(both.cues).toEqual(alone.cues); expect([both.secs, both.asked]).toEqual([alone.secs, alone.asked]); // nor does it take any time
    // the same when the sound was taken out of the clip, or the talking is done in a recording of the app's own recorder
    expect((await film({}, [['mine']], (p) => O.detachAudio(p, 'c')!.p)).cues).toEqual(alone.cues);
    sound.set('recorded', sounding(10, SAID, ...TALK));
    expect((await film({ muted: true }, [['mine'], ['recorded', 10, { vol: 1 }]])).cues).toEqual(alone.cues);
  });
  it('is listened to where the clips say nothing, or have nothing but noise in them, and that does not cut into its lines', async () => {
    sound.set('mine', sounding(10, SAID, ...TALK)); sound.set('talk', sounding(10, NOISE, ...Array.from({ length: 6 }, (_, k): [number, number] => [k * 1.6 + 0.8, k * 1.6 + 1.4])));
    const quiet = await film({ muted: true }, [['mine']]), noisy = await film({}, [['mine']]);
    expect(quiet.cues.length).toBeGreaterThan(3); expect(quiet.words).toEqual(['said']);
    expect(noisy.cues.filter((c) => c.text === 'said said said said').length).toBe(quiet.cues.filter((c) => c.text === 'said said said said').length);
    for (const c of noisy.cues) if (/said said/.test(c.text)) expect(c.end - c.start, `at ${c.start}`).toBeGreaterThan(1);
    // the odd word of the clips stays where nobody talks
    for (const c of noisy.cues) if (c.text === 'noise') expect(TALK.some(([a, b]) => c.start > a && c.start < b), `at ${c.start}`).toBe(false);
  });
  it('is listened to as well when it was recorded here, or the clips were turned down below it', async () => {
    sound.set('talk', sounding(10, SAID, ...TALK)); sound.set('mine', sounding(10, SUNG, ...ALL)); sound.set('recorded', sounding(10, SUNG, ...ALL));
    expect((await film({}, [['recorded', 10, { vol: 1 }]])).words).toEqual(['said', 'sung']);
    expect((await film({ vol: 0.2 }, [['mine']])).words).toEqual(['said', 'sung']);
  });
});

describe('the last line', () => {
  /** How long the film is with the lines in it. */
  const long = ({ p, cues }: { p: Project; cues: { start: number; end: number; text: string }[] }) => duration(cues.reduce((q, c) => O.addLayer(q, newText(c.text, c.start, Math.max(0.3, c.end - c.start), { cap: true })), p));
  it('ends with the film and does not make it longer', async () => {
    sound.set('talk', sounding(10, SAID, ...TALK));
    const f = await film({});
    expect(f.cues.at(-1)!.end).toBeCloseTo(10, 6); expect(long(f)).toBeCloseTo(10, 6);
    // lines from before, which are about to go, count for nothing
    expect((await film({}, [], (p) => O.addLayer(p, newText('old', 14, 5, { cap: true })))).cues).toEqual(f.cues);
  });
  it('of a recording that is longer than the film is the last one that is heard in it', async () => {
    sound.set('mine', sounding(16, SAID, [1, 4], [5, 9], [11, 15]));
    const f = await film({ muted: true }, [['mine', 16]]);
    expect(f.cues.at(-1)!.start).toBeLessThan(9); expect(long(f)).toBeCloseTo(10, 6); expect(f.asked).toBeLessThan(8);
  });
});
