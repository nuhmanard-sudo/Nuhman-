import { beforeAll, describe, expect, it, vi } from 'vitest';
import { sounds } from '@/engine/audio/mix';
import { finish, type Pcm } from '@/engine/audio/pcm';
import { assets } from '@/engine/media/assets';
import { newAudio, newMedia, newProject, type Project } from '@/engine/model';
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
  assets.value = new Map([a('talk', 'video'), a('back', 'video', { rev: { of: 'talk', from: 0, to: 6 } }), a('voice', 'audio'), a('song', 'audio', { credit: { name: 'Song', by: 'Somebody', lic: 'CC BY 4.0', src: 'https://example.org/song' } })]);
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
