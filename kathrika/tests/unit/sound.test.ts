import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mix, sounds } from '@/engine/audio/mix';
import { ensurePcm, fetchPack, finish, needsWork, SR, type Pcm } from '@/engine/audio/pcm';
import { Joined, mono, pair } from '@/engine/audio/rate';
import { goodProject } from '@/engine/check';
import { assets, putAsset } from '@/engine/media/assets';
import { meanSpeed, newAudio, newMedia, newProject, srcTime, type AudioItem, type MediaItem, type Project } from '@/engine/model';
import * as O from '@/engine/ops';

/** The sound of the files, as if they had been decoded. */
const have = vi.hoisted(() => new Map<string, Pcm>());
vi.mock('@/engine/audio/pcm', async (real) => ({ ...(await real<typeof import('@/engine/audio/pcm')>()), pcmNow: (id: string) => have.get(id) }));

/* ------------------------------------------------------------------ one sound out of many pieces */

/** A tone that a decoder gives in pieces, as `to` samples a second. `when` is the time a piece says it begins at. */
function through(from: number, to: number, hz: number, secs: number, when: (t: number) => number = (t) => t, gap?: [number, number]) {
  const y = [new Int16Array(to * secs)], j = new Joined(y, to), n = from * secs;
  let i = 0;
  for (let k = 0; i < n; k++) {
    const len = Math.min(n - i, [1024, 1152, 960, 2048, 7][k % 5]), src = new Float32Array(len).map((_, q) => 0.5 * Math.sin((2 * Math.PI * hz * (i + q)) / from)), at = i / from;
    if (!gap || at + len / from <= gap[0] || at >= gap[1]) j.add([src], from, when(at));
    i += len;
  }
  j.end();
  return y[0];
}
/** How loud everything is that is not the tone, against the tone, in dB, and the tone's own size. */
function rest(y: Int16Array, sr: number, hz: number, from: number, to: number) {
  let a = 0, b = 0, n = 0, off = 0;
  const v = (i: number) => y[i] / 32767, w = (2 * Math.PI * hz) / sr;
  for (let i = Math.round(from * sr); i < to * sr; i++, n++) { a += v(i) * Math.sin(w * i); b += v(i) * Math.cos(w * i); }
  a *= 2 / n; b *= 2 / n;
  for (let i = Math.round(from * sr); i < to * sr; i++) off += (v(i) - a * Math.sin(w * i) - b * Math.cos(w * i)) ** 2;
  return { db: 10 * Math.log10(off / n / ((a * a + b * b) / 2)), size: Math.hypot(a, b), turn: Math.atan2(b, a) };
}

/** How far a tone of 1000 Hz turns within half a sample: a run begins at a whole one. */
const HALF = (2 * Math.PI * 1000 * 0.51) / SR;
describe('sound at another rate', () => {
  it('has no noise at the seams between the pieces', () => {
    for (const from of [44100, 22050, 32000, 96000]) for (const hz of [440, 1000, 5000]) {
      const r = rest(through(from, SR, hz, 1), SR, hz, 0.1, 0.9);
      expect(r.db, `${from} Hz, ${hz} Hz tone`).toBeLessThan(-65);
      expect(Math.abs(r.size - 0.5)).toBeLessThan(0.002); expect(Math.abs(r.turn)).toBeLessThan(0.01);
    }
    expect(rest(through(44100, SR, 15000, 1), SR, 15000, 0.1, 0.9).db).toBeLessThan(-60);
  });
  it('nor when the file rounds its times to whole milliseconds', () => {
    const r = rest(through(44100, SR, 1000, 1, (t) => Math.round(t * 1000) / 1000), SR, 1000, 0.1, 0.9);
    expect(r.db).toBeLessThan(-65);
    expect(rest(through(SR, SR, 1000, 1, (t) => Math.round(t * 1000) / 1000), SR, 1000, 0, 1).db).toBeLessThan(-85);
  });
  it('is silent where the file is, and right again behind it', () => {
    const y = through(44100, SR, 1000, 2, undefined, [0.8, 1.2]), quiet = y.subarray(0.85 * SR, 1.15 * SR), after = rest(y, SR, 1000, 1.3, 1.9);
    expect(Math.max(...quiet.map(Math.abs))).toBe(0);
    expect(after.db).toBeLessThan(-65); expect(Math.abs(after.turn)).toBeLessThan(HALF);
  });
  it('reaches to its last sample', () => {
    const y = through(44100, SR, 1000, 1), end = rest(y, SR, 1000, 0.9, 0.9995);
    expect(end.db).toBeLessThan(-40);
  });
  it('leaves out what comes before the beginning', () => {
    const y = [new Int16Array(100)], j = new Joined(y, SR);
    j.add([new Float32Array(150).map((_, i) => i / 1000)], SR, -50 / SR); j.end();
    expect(y[0][0]).toBe(Math.round(0.05 * 32767)); expect(y[0][99]).toBe(Math.round(0.149 * 32767));
    const z = [new Int16Array(SR)], k = new Joined(z, SR), n = 44100;
    for (let i = 0; i < n; i += 1000) k.add([new Float32Array(1000).map((_, q) => 0.5 * Math.sin((2 * Math.PI * 1000 * (i + q - 2112)) / 44100))], 44100, (i - 2112) / 44100);
    k.end();
    const r = rest(z[0], SR, 1000, 0.05, 0.9);
    expect(r.db).toBeLessThan(-65); expect(Math.abs(r.turn)).toBeLessThan(HALF);
  });
  it('a long lecture at half the rate has no tones that were not there', () => {
    expect(rest(through(SR, 24000, 5000, 1), 24000, 5000, 0.1, 0.9).db).toBeLessThan(-65);
    const y = through(SR, 24000, 16000, 1), loud = Math.sqrt(y.reduce((s, v) => s + (v / 32767) ** 2, 0) / y.length);
    expect(loud).toBeLessThan(0.001);
  });
});

describe('a film whose sound nothing here can take out', () => {
  it('is not read into the memory as a whole when it is large', async () => {
    vi.stubGlobal('OfflineAudioContext', class { decodeAudioData = async () => { throw new Error('unknown'); }; });
    const film = (id: string, size: number) => { const read = vi.fn(async () => new ArrayBuffer(0)); return putAsset({ id, kind: 'video', name: id, mime: 'video/x-msvideo', size, w: 640, h: 480, dur: 60, audio: true, created: 0 }, Object.defineProperties(new Blob(['RIFF'], { type: 'video/x-msvideo' }), { size: { value: size }, arrayBuffer: { value: read } })).then(() => read); };
    for (const [id, size, times] of [['small', 9e6, 1], ['large', 3e9, 0]] as const) { const read = await film(id, size); await expect(ensurePcm(id)).rejects.toThrow(); expect(read, id).toHaveBeenCalledTimes(times); }
    vi.unstubAllGlobals();
  });
});

describe('a large song on an iPhone from before iOS 26', () => {
  // no AudioDecoder, and what reads whole files knows WAV and FLAC, but not the kind of file that sound is put into here
  const word = (b: ArrayBuffer) => String.fromCharCode(...new Uint8Array(b, 0, 4)), asked: string[] = [], secs = 76, n = secs * 44100;
  class Sound { ch: Float32Array[]; constructor(public o: { numberOfChannels: number; length: number; sampleRate: number }) { this.ch = Array.from({ length: o.numberOfChannels }, () => new Float32Array(o.length)); } get numberOfChannels() { return this.o.numberOfChannels; } get length() { return this.o.length; } get sampleRate() { return this.o.sampleRate; } get duration() { return this.length / this.sampleRate; } copyToChannel(s: Float32Array, c: number) { this.ch[c].set(s); } getChannelData(c: number) { return this.ch[c]; } }
  const song = async (id: string) => {
    const h = new DataView(new ArrayBuffer(44)), put = (at: number, s: string) => [...s].forEach((c, i) => h.setUint8(at + i, c.charCodeAt(0))), d = new Int16Array(n * 2).map((_, i) => 12000 * Math.sin((2 * Math.PI * 440 * (i >> 1)) / 44100));
    put(0, 'RIFF'); h.setUint32(4, 36 + d.byteLength, true); put(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 2, true); h.setUint32(24, 44100, true); h.setUint32(28, 176400, true); h.setUint16(32, 4, true); h.setUint16(34, 16, true); put(36, 'data'); h.setUint32(40, d.byteLength, true);
    const b = new Blob([h, d], { type: 'audio/wav' }); expect(b.size).toBeGreaterThan(12e6);
    await putAsset({ id, kind: 'audio', name: id, mime: b.type, size: b.size, w: 0, h: 0, dur: secs, audio: true, created: 0 }, b);
  };
  beforeEach(() => { asked.length = 0; vi.stubGlobal('OfflineAudioContext', class { decodeAudioData = async (b: ArrayBuffer) => { asked.push(word(b)); if (word(b) !== 'RIFF') throw new DOMException('no', 'EncodingError'); return new Sound({ numberOfChannels: 2, length: SR, sampleRate: SR }); }; }); });
  it('is read piece by piece when it is not packed', async () => {
    vi.stubGlobal('AudioBuffer', Sound);
    try { await song('plain'); const p = await ensurePcm('plain'); expect(asked).toEqual([]); expect(p.len / p.sr).toBeCloseTo(secs, 2); expect(rest(p.ch[1], p.sr, 440, 40, 41).db).toBeLessThan(-60); } finally { vi.unstubAllGlobals(); }
  });
  it('and as it is when the phone cannot open what was made of it', async () => {
    try { await song('packed'); const p = await ensurePcm('packed'); expect(asked.length).toBe(2); expect(asked[1]).toBe('RIFF'); expect(p.len).toBe(SR); } finally { vi.unstubAllGlobals(); } // no AudioBuffer here: it goes the way of a packed one
  });
});

describe('a pack of recorded sounds', () => {
  it('that is not as long as this version means is asked for once more, past what the old version kept', async () => {
    const asked: string[] = [];
    vi.stubGlobal('document', { baseURI: 'http://x/app/' }); vi.stubGlobal('fetch', async (u: URL) => { asked.push(u.href); return new Response(new Uint8Array(u.search ? 12 : 10)); });
    try {
      expect((await fetchPack('hits-1', 10)).byteLength).toBe(10); expect((await fetchPack('hits-1', 12)).byteLength).toBe(12);
      expect(asked).toEqual(['', '', '?12'].map((x) => `http://x/app/sounds/hits-1.mp3${x}`));
      await expect(fetchPack('hits-1', 14)).rejects.toThrow(); // its pieces would be other sounds
    } finally { vi.unstubAllGlobals(); }
  });
});

describe('film sound with many channels', () => {
  const one = (n: number, k: number) => Array.from({ length: n }, (_, c) => new Float32Array(4).fill(c === k ? 1 : 0));
  it('keeps the voices, which are in the middle', () => {
    for (const n of [3, 5, 6, 7, 8]) { const [l, r] = pair(one(n, 2)); expect(l[0]).toBeGreaterThan(0.4); expect(r[0]).toBe(l[0]); }
  });
  it('left stays left and right stays right, also behind', () => {
    for (const [n, k, side] of [[3, 0, 0], [3, 1, 1], [5, 3, 0], [5, 4, 1], [6, 4, 0], [6, 5, 1], [8, 6, 0], [8, 7, 1]]) { const [l, r] = pair(one(n, k)), y = [l[0], r[0]]; expect(y[side], `${n} channels, no. ${k}`).toBeGreaterThan(0.4); expect(y[1 - side]).toBe(0); }
  });
  it('two and one stay as they are, and as one they are the mean', () => {
    const two = [new Float32Array([1, 0.5]), new Float32Array([0, 0.5])];
    expect(pair(two)).toBe(two); expect([...mono(two)]).toEqual([0.5, 0.5]); expect([...mono([two[0]])]).toEqual([1, 0.5]);
  });
});

/* ------------------------------------------------------------------ the mixer */

const tone = (size: number, secs: number) => Int16Array.from({ length: SR * secs }, (_, i) => Math.round(size * 32767 * Math.sin((2 * Math.PI * 300 * i) / SR)));
const loud = (p: Project, from: number, to: number) => { const [l, r] = mix(sounds(p), from * SR, (to - from) * SR), m = (c: Float32Array) => Math.sqrt(c.reduce((s, v) => s + v * v, 0) / c.length); return [m(l), m(r)]; };
beforeEach(() => {
  const a = (id: string, dur: number) => [id, { id, kind: 'audio' as const, name: id, mime: '', size: 0, w: 0, h: 0, dur, audio: true, created: 0 }] as const, none = new Int16Array(SR * 6);
  assets.value = new Map([a('voice', 6), a('right', 6), a('quiet', 6), a('v1', 60)].map(([k, v]) => [k, k === 'v1' ? { ...v, kind: 'video' as const, w: 1920, h: 1080 } : v]));
  have.set('voice', finish([tone(0.1, 6)], SR)); have.set('right', finish([none, tone(0.1, 6)], SR)); have.set('quiet', finish([tone(0.01, 6)], SR)); have.set('music:x', finish([new Int16Array(SR * 6).fill(4000)], SR));
});

describe('music that makes way for a voice', () => {
  const film = (id: string, over: Partial<AudioItem> = {}) => O.addAudio(O.addAudio(newProject(), newAudio(id, id, 0, 6, over)), newAudio('music:x', 'x', 0, 6, { duck: true }));
  /** How loud the music alone is: it is a steady value, and the voice swings around it. */
  const music = (p: Project, from: number, to: number) => { const [l] = mix(sounds(p), from * SR, (to - from) * SR); return Math.abs(l.reduce((s, v) => s + v, 0) / l.length); };
  const alone = 4000 / 32768, low = alone * 0.28;
  it('also when the voice is on the right side alone', () => {
    expect(music(film('voice'), 2, 3)).toBeCloseTo(low, 3);
    expect(music(film('right'), 2, 3)).toBeCloseTo(low, 3);
  });
  it('as far as the voice is heard: one that is made louder counts, one that is faded away does not', () => {
    expect(music(film('quiet'), 2, 3)).toBeGreaterThan(alone * 0.9);
    expect(music(film('quiet', { even: true }), 2, 3)).toBeCloseTo(low, 3);
    const gone = film('voice', { kf: { vol: [{ t: 0, v: 1 }, { t: 2, v: 1 }, { t: 2.1, v: 0 }] } });
    expect(music(gone, 1, 1.5)).toBeCloseTo(low, 3); expect(music(gone, 3, 4)).toBeCloseTo(alone, 3);
  });
  it('an even loudness is measured on the side that has the voice', () => {
    const p = O.addAudio(newProject(), newAudio('right', 'right', 0, 6, { even: true })), [l, r] = loud(p, 2, 3);
    expect(l).toBe(0); expect(r).toBeGreaterThan(0.1); expect(r).toBeLessThan(0.16);
  });
});

it('built-in music that begins again is prepared when it plays faster, with its pitch or without', () => {
  const s = (over: Partial<AudioItem>) => sounds(O.addAudio(newProject(), newAudio('music:x', 'x', 0, 30, over)))[0];
  expect(needsWork(s({}))).toBe(false); expect(needsWork(s({ speed: 1.5, keepPitch: false }))).toBe(true); expect(needsWork(s({ speed: 1.5 }))).toBe(true);
  expect(needsWork(sounds(O.addAudio(newProject(), newAudio('voice', 'v', 0, 3, { speed: 1.5, keepPitch: false })))[0])).toBe(false);
});

/* ------------------------------------------------------------------ the sound of a clip, taken off it */

describe('a sound that was taken off a clip whose speed changes', () => {
  const ramp: [number, number][] = [[0, 1], [0.25, 4.5], [0.45, 0.5], [0.6, 0.5], [0.8, 4.5], [1, 1]];
  const film = () => { const p = O.insertMain(newProject(), [newMedia('v1', 20, { id: 'a' }), newMedia('v1', 5, { id: 'b' })], 0), r = O.setSpeed(p, 'a', 1, ramp), d = O.detachAudio(r, 'a')!; return { p: d.p, id: d.id }; };
  /** Whether picture and sound show the same moment of the file, everywhere. */
  const apart = (p: Project) => {
    let most = 0, n = 0;
    for (const m of p.main) for (let t = 0.05; t < m.dur; t += 0.1) { const s = p.audio.find((a) => a.start <= m.start + t && a.start + a.dur > m.start + t); if (!s || m.id === 'b') continue; n++; most = Math.max(most, Math.abs(srcTime(m, t) - srcTime(s, m.start + t - s.start))); }
    return { most, n };
  };
  it('stays in step with it, also when both are cut and shortened', () => {
    const { p, id } = film(), a = () => p.main[0];
    expect(p.audio[0].dur).toBeCloseTo(a().dur, 6); expect(meanSpeed(p.audio[0])).toBeCloseTo(meanSpeed(a()), 6);
    expect(apart(p).most).toBeLessThan(1e-6); expect(apart(p).n).toBeGreaterThan(50);
    const cut = O.split(O.split(p, 'a', 3)!.p, id, 3)!.p;
    expect(apart(cut).most).toBeLessThan(0.02);
    const end = a().dur, less = O.trim(O.trim(p, 'a', 'r', end - 2), id, 'r', end - 2);
    expect(apart(less).most).toBeLessThan(0.02); expect(less.audio[0].dur).toBeCloseTo(less.main[0].dur, 6);
    const later = O.trim(p, id, 'l', 2);
    expect(later.audio[0].start).toBeCloseTo(2, 6); expect(apart(later).most).toBeLessThan(0.02);
  });
  it('loses the same silences', () => {
    const { p } = film(), q = O.keepOnly(p, 'a', [[0, 2], [4, 6]]);
    expect(q.main.filter((m) => m.asset === 'v1' && m.id !== 'b')).toHaveLength(2); expect(q.audio).toHaveLength(2);
    expect(apart(q).most).toBeLessThan(0.02);
  });
  it('loses the ramp when it gets a speed of its own, and keeps it in a saved project', () => {
    const { p, id } = film(), q = O.setSpeed(p, id, 2), kept = goodProject(JSON.parse(JSON.stringify(p)))!;
    expect(q.audio[0].curve).toBeUndefined(); expect(q.audio[0].speed).toBe(2); expect(q.audio[0].dur).toBeCloseTo(10, 6);
    expect(kept.audio[0].curve).toEqual(ramp); expect((kept.main[0] as MediaItem).curve).toEqual(ramp);
  });
});
