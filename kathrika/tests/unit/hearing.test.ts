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
const hear = (p: Project, l: Listener, english = false) => hearProject(p, l, english, () => {}, new AbortController().signal);

beforeAll(() => {
  const a = (id: string, kind: 'video' | 'audio', more: object = {}) => [id, { id, kind, name: id, mime: '', size: 0, w: 1920, h: 1080, dur: 6, audio: kind === 'video', created: 0, ...more }] as const;
  assets.value = new Map([a('talk', 'video'), a('back', 'video', { rev: { of: 'talk', from: 0, to: 6 } }), a('next', 'video'), a('voice', 'audio'), a('mine', 'audio', { name: 'AUD-20261224-WA0003' }), a('recorded', 'audio', { name: 'ശബ്ദം 2' }), a('song', 'audio', { credit: { name: 'Song', by: 'Somebody', lic: 'CC BY 4.0', src: 'https://example.org/song' } })]);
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

/** Numbers by chance, the same ones in every run of the tests. */
const chance = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Somebody talks or sings in every one of these stretches. How loud a file is tells the model below what it is. */
const SAID = 1, SUNG = 0.4, NOISE = 0.1;
const sounding = (secs: number, how: number, ...l: [number, number][]) => { const out = new Int16Array(SR * secs); for (const [a, b] of l) voice(secs, a, b).forEach((v, k) => { out[k] += Math.round(v * how); }); return finish([out], SR); };
/**
 * A model that writes so many words for every second somebody talks or sings. Of a noise it makes one now and then, or the same one again and again. Asked
 * for English it makes sentences of that, as the small model really does.
 */
const writer = (rate: { said?: number; sung?: number; noise?: number } = {}) => ({ secs: 0, all: 0, async hear(wav: Float32Array, english: boolean) {
  const s = wav.length / RATE, loud = wav.reduce((m, x) => Math.max(m, Math.abs(x)), 0), what = loud > 0.2 ? 'said' : loud > 0.06 ? 'sung' : 'noise', n = Math.max(1, Math.ceil(s * (rate[what] ?? (what === 'noise' ? 0 : 2))));
  this.secs += s; this.all += n;
  return Array.from({ length: n }, (_, k) => ({ text: what === 'noise' && !english ? what : `${what}${k}`, from: (k * s) / n, to: ((k + 1) * s) / n, sure: 1 }));
} });
const TALK: [number, number][] = [[0.5, 4], [5, 9.8]], ALL: [number, number][] = [[0, 2.2], [2.8, 6], [6.5, 10]];
/** A film of one clip of 10 s with something under it, and the lines that are written for it. */
const film = async (clip: Partial<MediaItem>, under: [asset: string, dur?: number, over?: Partial<AudioItem>][] = [], change = (p: Project) => p, l = writer(), english = false) => {
  const p = change(under.reduce((q, [id, dur = 10, over = {}]) => O.addAudio(q, newAudio(id, id, 0, dur, { vol: 0.6, ...over })), O.insertMain(newProject(), [newMedia('talk', 10, { id: 'c', ...clip })], 0))), { cues, secs } = await hear(p, l as unknown as Listener, english);
  const words = cues.flatMap((c) => c.text.split(' '));
  return { p, cues, secs, asked: l.secs, lost: l.all - words.length, words: [...new Set(words.map((w) => w.replace(/\d+/, '')))].sort() };
};

describe('what lies under the clips', () => {
  it('is not listened to where somebody talks in them: it is the song to that', async () => {
    sound.set('talk', sounding(10, SAID, ...TALK)); sound.set('mine', sounding(10, SUNG, ...ALL));
    const alone = await film({}), both = await film({}, [['mine']]);
    expect(alone.cues.length).toBeGreaterThan(3); expect(alone.words).toEqual(['said']);
    expect(both.cues).toEqual(alone.cues); expect([both.secs, both.asked]).toEqual([alone.secs, alone.asked]); // nor does it take any time
    // people read Malayalam aloud with hardly a word a second, and somebody who takes his time says fewer
    const slow = await film({}, [['mine']], (p) => p, writer({ said: 0.7 }));
    expect([slow.words, slow.lost]).toEqual([['said'], 0]);
    // the same when the sound was taken out of the clip, or the talking is done in a recording of the app's own recorder
    expect((await film({}, [['mine']], (p) => O.detachAudio(p, 'c')!.p)).cues).toEqual(alone.cues);
    sound.set('recorded', sounding(10, SAID, ...TALK));
    expect((await film({ muted: true }, [['mine'], ['recorded', 10, { vol: 1 }]])).cues).toEqual(alone.cues);
  });
  it('is listened to where the clips say nothing, or have nothing but noise in them, and that does not cut into its lines', async () => {
    sound.set('mine', sounding(10, SAID, ...TALK)); sound.set('talk', sounding(10, NOISE, ...Array.from({ length: 6 }, (_, k): [number, number] => [k * 1.6 + 0.8, k * 1.6 + 1.4])));
    const quiet = await film({ muted: true }, [['mine']]), noisy = await film({}, [['mine']]);
    expect(quiet.cues.length).toBeGreaterThan(3); expect(quiet.words).toEqual(['said']);
    const said = (f: typeof quiet) => f.cues.filter((c) => /said/.test(c.text));
    expect(said(noisy).map((c) => [c.start, c.text])).toEqual(said(quiet).map((c) => [c.start, c.text]));
    for (const c of said(noisy)) if (/ /.test(c.text)) expect(c.end - c.start, `at ${c.start}`).toBeGreaterThan(1);
    // the odd word of the clips stays where nobody talks
    for (const c of noisy.cues) if (c.text === 'noise') expect(TALK.some(([a, b]) => c.start > a && c.start < b), `at ${c.start}`).toBe(false);
    // the wind that is the same word over and over, and the sentences that become of it when the small model is asked for English, are no talk either
    sound.set('talk', sounding(10, NOISE, [0.2, 9.5]));
    expect((await film({}, [['mine']], (p) => p, writer({ noise: 2 }))).words).toContain('said');
    expect((await film({}, [['mine']], (p) => p, writer({ noise: 0.7 }), true)).words).toContain('said');
  });
  it('is listened to when it waits until they are through with their talk: a song does not do that', async () => {
    sound.set('talk', sounding(10, SAID, [3.6, 6.4])); sound.set('mine', sounding(10, SUNG, [0.3, 3.2], [6.8, 9.7]));
    const f = await film({}, [['mine']]);
    expect([f.words, f.lost]).toEqual([['said', 'sung'], 0]);
  });
  it('is listened to as well when it was recorded here, or the clips were turned down below it', async () => {
    sound.set('talk', sounding(10, SAID, ...TALK)); sound.set('mine', sounding(10, SUNG, ...ALL)); sound.set('recorded', sounding(10, SUNG, ...ALL));
    expect((await film({}, [['recorded', 10, { vol: 1 }]])).words).toEqual(['said', 'sung']);
    expect((await film({ vol: 0.2 }, [['mine']])).words).toEqual(['said', 'sung']);
    // but not where the same is heard louder just then, because the clip lies over itself
    const over = await film({ vol: 0.2 }, [['mine']], (p) => O.addLayer(p, newMedia('talk', 4.5, { start: 0.2, in: 0.2 })));
    expect(over.words).toEqual(['said']); expect(over.cues).toEqual((await film({})).cues);
    for (const [what, dur, at] of [['a pause of it', 0.9, { start: 1.8, in: 4.05 }], ['only its beginning', 0.5, { start: 0.2, in: 0.2 }]] as const) expect((await film({ vol: 0.2 }, [['mine']], (p) => O.addLayer(p, newMedia('talk', dur, at)))).words, what).toEqual(['said', 'sung']);
    // by its volume points as well, which count and not the volume beside them
    expect((await film({ kf: { vol: [{ t: 0, v: 0.2 }] } }, [['mine']])).words).toEqual(['said', 'sung']);
    // and it is a song again when points turn it down below the clips, or when it goes down by itself where somebody talks
    for (const how of [{ kf: { vol: [{ t: 0, v: 0.2 }] } }, { duck: true }]) expect((await film({ vol: 0.5 }, [['mine', 10, { vol: 1, ...how }]])).words, Object.keys(how)[0]).toEqual(['said']);
  });
});

describe('what is left out under the clips, or heard twice', () => {
  it('is said by its name, and written down as well when somebody wants it', async () => {
    sound.set('talk', sounding(10, SAID, ...TALK)); sound.set('mine', sounding(10, SUNG, ...ALL));
    const p = O.addAudio(O.insertMain(newProject(), [newMedia('talk', 10)], 0), newAudio('mine', 'AUD-20261224-WA0003', 0, 10, { vol: 0.6 })), run = (only?: string[]) => hearProject(p, writer() as unknown as Listener, false, () => {}, new AbortController().signal, only), who = (f: { cues: { text: string }[] }) => [...new Set(f.cues.flatMap((c) => c.text.replace(/\d+/g, '').split(' ')))];
    const one = await run(), more = await run(one.left.map((i) => i.id));
    expect([who(one), one.left.map((i) => i.name), who(more), more.left]).toEqual([['said'], ['AUD-20261224-WA0003'], ['sung'], []]); // the rest is not listened to again
    // for minutes nobody sings in a song. The odd word that a model hears in the music then does not stand between the captions that are there, or cut them short
    const sung = sounding(10, SUNG, [0, 2.2], [8, 10]).ch[0], music = sounding(10, NOISE, [4.4, 4.7], [6, 6.4]).ch[0]; sound.set('mine', finish([sung.map((v, k) => v + music[k])], SR));
    const q = one.cues.filter((c) => c.start > 4.8 || c.start < 2).reduce((q, c) => O.addLayer(q, newText(c.text, c.start, c.start < 2 ? 3.5 : c.end - c.start, { cap: true })), p), again = await hearProject(q, writer() as unknown as Listener, false, () => {}, new AbortController().signal, one.left.map((i) => i.id));
    expect(again.cues.filter((c) => c.text === 'noise').map((c) => +c.start.toFixed(1))).toEqual([4.3]); expect(who(again)).toEqual(['sung', 'noise']);
  });
  it('is the softer one of two in a film of photos: the voice that tells something, and the song under it', async () => {
    sound.set('mine', sounding(10, SUNG, ...ALL)); sound.set('under', sounding(10, SAID, ...ALL));
    const p = (vol: number) => [newAudio('under', 'under', 0, 10, { vol }), newAudio('mine', 'mine', 0, 10)].reduce((q, a) => O.addAudio(q, a), O.insertMain(newProject(), [newMedia('color:#000000', 10)], 0)), words = async (vol: number, duck?: boolean) => [...new Set((await hear({ ...p(vol), audio: p(vol).audio.map((a) => ({ ...a, duck })) }, writer() as unknown as Listener)).cues.flatMap((c) => c.text.replace(/\d+/g, '').split(' ')))].sort();
    for (const both of [undefined, true]) { expect(await words(0.4, both)).toEqual(['sung']); expect(await words(1, both)).toEqual(['said', 'sung']); }
  });
  it('is the one that goes down by itself while somebody talks, however loud it is and whichever came first', async () => {
    sound.set('mine', sounding(10, SUNG, ...ALL)); sound.set('under', sounding(10, SAID, ...ALL));
    for (const vol of [1, 0.8, 0.4]) for (const turn of [false, true]) {
      const two = [newAudio('under', 'under', 0, 10, { vol }), newAudio('mine', 'mine', 0, 10, { duck: true })], p = (turn ? two.reverse() : two).reduce((q, a) => O.addAudio(q, a), O.insertMain(newProject(), [newMedia('color:#000000', 10)], 0)), { cues, left } = await hear(p, writer() as unknown as Listener);
      expect([...new Set(cues.flatMap((c) => c.text.replace(/\d+/g, '').split(' ')))], `voice at ${vol}${turn ? ', added last' : ''}`).toEqual(['said']); expect(left.map((i) => i.name)).toEqual(['mine']);
    }
  });
  it('is the song to somebody who teaches English as well, and says the same few words again and again', async () => {
    sound.set('talk', sounding(10, SAID, [1, 8.8])); sound.set('mine', sounding(10, SUNG, ...ALL));
    const l = writer({ said: 1.7 }), few = { ...l, hear: async (wav: Float32Array, en: boolean) => (await l.hear(wav, en)).map((w, k) => (/said/.test(w.text) ? { ...w, text: `said${k % 5}` } : w)) };
    expect((await film({}, [['mine']], (p) => p, few, true)).words).toEqual(['said']);
  });
  it('is a clip that lies over itself, as for words behind somebody: written down once, but all that it alone says stays', async () => {
    sound.set('talk', sounding(10, SAID, ...TALK));
    const one = await film({}), two = await film({}, [], (p) => O.addLayer(p, newMedia('talk', 7, { start: 2, in: 2 }))), late = await film({}, [], (p) => O.addLayer(p, newMedia('talk', 7, { start: 3, in: 2 })));
    expect(two.cues).toEqual(one.cues); expect(late.cues.length).toBeGreaterThan(one.cues.length);
    // where a photo was put into the lower one, the words are the copy's alone, and at its edges they are not there twice. Nor does a split cut one in two
    const lines = (f: typeof one) => f.cues.map((c) => [+c.start.toFixed(2), +c.end.toFixed(2), c.text]);
    const gap = await film({}, [], (p) => { const a = O.split(O.addLayer({ ...p, link: false }, newMedia('talk', 10)), 'c', 6)!, b = O.split(a.p, a.right, 8)!; return O.replaceAsset(b.p, a.right, 'photo'); });
    expect(lines(gap)).toEqual(lines(one)); expect(lines(await film({}, [], (p) => O.split(p, 'c', 2.1)!.p))).toEqual(lines(one));
  });
  it('is no word that is heard, and no word is there twice, whatever lies over whatever', async () => {
    // words of 0.36 s with pauses between them, each with a pitch by which the model knows it again, also when the end of a clip cuts it off
    const LEN = 0.36, SECS = 18, record = (seed: number, first: number) => {
      const r = chance(seed), out = new Int16Array(SR * SECS), l: { name: string; from: number; group: number }[] = []; let t = 0.4, left = 5, k = first, group = 0; // now and then somebody talks on for longer than a piece may be
      while (t < SECS - 1) { const f = 200 + 24 * k; for (let i = Math.round(t * SR); i < (t + LEN) * SR; i++) out[i] = Math.round(Math.sin((2 * Math.PI * f * i) / SR) * Math.sin(Math.PI * Math.min(1, (i / SR - t) / LEN)) ** 0.5 * 9000); l.push({ name: `w${k++}`, from: t, group }); const pause = --left <= 0; t += LEN + (pause ? 0.7 + r() * 0.8 : 0.12 + r() * 0.1); if (pause) { group++; left = r() < 0.5 ? 18 : 5 + Math.floor(r() * 4); } }
      return { pcm: finish([out], SR), l };
    };
    const l = { hear: async (wav: Float32Array) => {
      const got: { text: string; from: number; to: number; sure: number }[] = []; let a = -1, quiet = 0;
      const end = (b: number) => { const n = (b - a) / RATE; if (n > 0.1) { let z = 0; const x = a + Math.floor((b - a) * 0.2), y = a + Math.floor((b - a) * 0.8); for (let i = x + 1; i < y; i++) if (wav[i] >= 0 !== wav[i - 1] >= 0) z++; got.push({ text: `w${Math.round(((z / 2 / (y - x)) * RATE - 200) / 24)}${n < LEN - 0.04 ? '~' : ''}`, from: a / RATE, to: b / RATE, sure: 1 }); } a = -1; };
      wav.forEach((v, i) => { if (Math.abs(v) > 0.01) { if (a < 0) a = i; quiet = 0; } else if (a >= 0 && ++quiet > 0.03 * RATE) end(i - quiet); }); if (a >= 0) end(wav.length - quiet);
      return got;
    } } as unknown as Listener;
    const files = { talk: record(1, 0), next: record(2, 50) }; for (const [id, f] of Object.entries(files)) sound.set(id, f.pcm); sound.set('voice', { ...files.talk.pcm, ch: files.talk.pcm.ch.map((c) => c.slice()) });
    // of a thousand that were played, those that need every part of it
    for (const run of [1, 2, 17, 20, 22, 29, 41, 103, 139, 332, 340, 423, 661, 762]) {
      const r = chance(run * 7919), pick = (n: number) => Math.floor(r() * n), q = (x: number) => Math.round(x * 20) / 20, whose = (id: string) => files[id === 'next' ? 'next' : 'talk'].l;
      let p = O.insertMain(newProject(), Array.from({ length: 1 + pick(3) }, () => { const id = ['talk', 'talk', 'next', 'color:#000000'][pick(4)]; return newMedia(id, q(3 + r() * 5), { in: id.length > 4 ? 0 : q(r() * 9) }); }), 0);
      const film = duration(p), cuts = [film * r(), film * r()];
      // over them the same ones at the same time, longer or shorter than these, and others
      for (let n = 1 + pick(2); n; n--) {
        const m = p.main[pick(p.main.length)], own = !/color/.test(m.asset) && r() < 0.8, start = q(r() * film * 0.6), at = own ? m.in + start - m.start : r() * 6, dur = q(Math.min(film - start, SECS - at, 2 + r() * 8));
        if (at >= 0 && dur > 1) p = O.addLayer(p, newMedia(own ? m.asset : ['talk', 'next'][pick(2)], dur, { in: at, start }));
      }
      const due: [string, number][] = [], seen: [string, number][] = [], once = (l: [string, number][], name: string, at: number) => { if (!l.some(([n, t]) => n === name && Math.abs(t - at) < 0.2)) l.push([name, at]); };
      for (const i of [...p.main, ...p.layers] as MediaItem[]) if (!/color/.test(i.asset)) {
        const l = whose(i.asset).map((w) => ({ ...w, at: i.start + w.from - i.in })), whole = l.filter((w) => w.at > i.start + 0.05 && w.at + LEN < Math.min(film, i.start + i.dur) - 0.05);
        for (const w of l) if (w.at + LEN > i.start && w.at < i.start + i.dur) once(seen, w.name, w.at);
        // one or two that stand alone may be taken for a noise
        for (const w of whole) if (whole.filter((x) => x.group === w.group).length > 2) once(due, w.name, w.at);
      }
      // and some that were split since, wherever that was
      const { cues } = await hear(cuts.reduce((q, t) => { const m = q.main.find((x) => t > x.start + 0.2 && t < x.start + x.dur - 0.2); return m ? O.split(q, m.id, t)!.p : q; }, p), l), got = cues.flatMap((c) => c.text.split(' ')), say = `film ${run}: ${JSON.stringify([...p.main, ...p.layers].map((i) => [(i as MediaItem).asset, i.start, i.dur, (i as MediaItem).in].map((x) => (typeof x === 'number' ? +x.toFixed(2) : x))))}`;
      const often = (l: string[], n: string) => l.filter((w) => w === n).length;
      for (const [n] of due) expect(often(got, n), `${n} in ${say}`).toBeGreaterThanOrEqual(often(due.map((x) => x[0]), n));
      // two halves of a word are one, where one clip ends in the middle of it and the next one begins there
      for (const [n] of seen) expect(often(got, n) + Math.min(1, often(got, `${n}~`)), `${n} in ${say}`).toBeLessThanOrEqual(often(seen.map((x) => x[0]), n));
    }
  }, 30000);
  it('is the same file that was chosen from the phone a second time, but not another one of the same length', async () => {
    sound.set('talk', sounding(10, SAID, ...TALK)); sound.set('next', sounding(10, SAID, ...TALK));
    const one = await film({}), over = (f = 'next') => film({}, [], (p) => O.addLayer(p, newMedia(f, 10)));
    expect((await over()).cues).toEqual(one.cues);
    sound.set('next', sounding(10, SAID, [0.5, 3], [5, 9.8])); // somebody else, who is silent a little earlier
    expect((await over()).asked).toBeCloseTo(one.asked + 7.8, 0);
  });
  it('is not what was too soft to be found beside the loud words of the same recording', async () => {
    const loud = sounding(10, SAID, [0.5, 4]).ch[0], soft = sounding(10, 0.014, [6, 9]).ch[0]; // and the hum of the room
    sound.set('talk', finish([loud.map((v, k) => v + soft[k] + (k % 2 ? 33 : -33))], SR));
    const one = await film({}), two = await film({}, [], (p) => O.addLayer(p, newMedia('talk', 4.4, { start: 5.4, in: 5.4 })));
    expect(one.cues.every((c) => c.start < 5)).toBe(true); expect(two.cues.some((c) => c.start > 5.8 && c.start < 9)).toBe(true);
  });
});

describe('two who talk at once', () => {
  it('lose nothing of what they say', async () => {
    sound.set('talk', sounding(10, SAID, ...TALK)); sound.set('recorded', sounding(10, SUNG, ...ALL));
    const f = await film({}, [['recorded', 10, { vol: 1 }]], (p) => p, writer({ said: 0.7 }));
    expect([f.words, f.lost]).toEqual([['said', 'sung'], 0]);
  });
  it('lose nothing either where one clip goes over into the next, which begins with a short word or a slow line', async () => {
    sound.set('talk', sounding(10, SAID, [0.5, 10]));
    for (const begin of [[0.1, 0.5], [0.1, 4]] as [number, number][]) {
      sound.set('next', sounding(10, SUNG, begin, [5, 9]));
      const f = await film({}, [], (p) => O.setTransAll(O.insertMain(p, [newMedia('next', 10)], 1), { id: 'dissolve', dur: 0.6 }), writer({ sung: 0.7 }));
      expect(f.p.main[1].start).toBeCloseTo(9.4); expect(f.lost, `begins ${begin[0]} to ${begin[1]} s`).toBe(0);
    }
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
