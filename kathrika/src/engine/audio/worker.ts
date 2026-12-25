/** Heavy audio work off the main thread: synthesising built-in sounds, speed changes, voices, clean-up, beats. */
import { applyVoice, denoise, equalise, findBeats, pitch, stretch, varispeed, type Chans } from './dsp';
import { voiceOnly } from './speech';
import { srcTime } from '../model';
import type { SoundInfo, SoundLibrary } from './pcm';

export interface ProcessJob { ch: Int16Array[]; sr: number; offset: number; in: number; dur: number; speed: number; curve?: [number, number][]; keepPitch: boolean; voice?: string; denoise?: number; clean?: 'voice'; pitch?: number; eq?: number[]; outSr: number }
export type Req =
  | { id: number; op: 'list' }
  | { id: number; op: 'gen'; kind: 'sfx' | 'music'; name: string; sr: number }
  | { id: number; op: 'process'; job: ProcessJob }
  | { id: number; op: 'beats'; ch: Int16Array[]; sr: number };

/** One file after the other: Safari before 17 mixes up two that are asked for at the same time and share a third one (WebKit bug 258540). */
let line: Promise<unknown> = Promise.resolve();
const get = <T>(file: () => Promise<T>): Promise<T> => { const p = line.then(file); line = p.catch(() => {}); return p; };
const effects = () => get(() => import('@/data/audio/sfx')), music = () => get(() => import('@/data/audio/music'));

const toF = (s: Int16Array) => { const y = new Float32Array(s.length); for (let i = 0; i < s.length; i++) y[i] = s[i] / 32768; return y; };
const toI = (s: Float32Array) => { const y = new Int16Array(s.length); for (let i = 0; i < s.length; i++) { const v = s[i]; y[i] = v > 0.99997 ? 32767 : v < -1 ? -32768 : Math.round(v * 32767); } return y; };

self.onmessage = async (e: MessageEvent<Req>) => {
  const m = e.data;
  try {
    let out: unknown;
    const move: Transferable[] = [];
    if (m.op === 'list') {
      const [{ SFX, SFX_CATS }, { MUSIC, MUSIC_CATS }, { SFX_LEN }, { PACKS }] = await Promise.all([effects(), music(), get(() => import('@/data/audio/lengths.gen')), get(() => import('@/data/audio/recorded.gen'))]);
      const slim = (x: { id: string; name: string; ml: string; cat: string; dur?: number; bpm?: number }): SoundInfo => ({ id: x.id, name: x.name, ml: x.ml, cat: x.cat, dur: x.dur ?? SFX_LEN[x.id], bpm: x.bpm });
      const recorded = PACKS.flatMap(([file, cat, sounds]) => { let from = 0; const size = sounds.reduce((n, s) => n + s[3], 0); return sounds.map(([id, name, ml, bytes, ms, gain]): SoundInfo => { from += bytes; return { id, name, ml, cat, dur: ms / 1000, at: { file, size, from: from - bytes, bytes, gain } }; }); });
      // recordings first, then those made in code
      out = { sfx: [...recorded, ...SFX.map(slim)], sfxCats: SFX_CATS, music: MUSIC.map(slim), musicCats: MUSIC_CATS } satisfies SoundLibrary;
    } else if (m.op === 'gen') {
      const def = m.kind === 'sfx' ? (await effects()).SFX.find((x) => x.id === m.name) : (await music()).MUSIC.find((x) => x.id === m.name);
      if (!def) throw new Error('no such sound');
      const r = def.gen(m.sr);
      const ch = (Array.isArray(r) ? r : [r]).map((c) => toI(c as Float32Array));
      out = { ch, sr: m.sr };
      move.push(...ch.map((c) => c.buffer));
    } else if (m.op === 'process') {
      const j = m.job;
      const timed = { in: j.in - j.offset, dur: j.dur, speed: j.speed, curve: j.curve };
      const pos = (t: number) => srcTime(timed, t), n = Math.round(j.dur * j.outSr);
      let s = j.ch.map(toF);
      if (j.denoise) s = j.clean === 'voice' ? await voiceOnly(s, j.sr, j.denoise / 100) : denoise(s, j.sr, j.denoise / 100);
      const plain = j.speed === 1 && !j.curve?.length;
      if (plain || !j.keepPitch) s = varispeedAt(s, j.sr, j.outSr, n, pos);
      else s = resample(stretch(s, j.sr, Math.round(j.dur * j.sr), pos), j.sr, j.outSr, n);
      if (j.pitch) s = pitch(s, j.outSr, j.pitch);
      if (j.voice) s = applyVoice(j.voice, s, j.outSr);
      if (j.eq) s = equalise(s, j.outSr, j.eq);
      // louder than 16 bits can hold: keep the shape and let the mixer turn it up again
      let top = 1;
      for (const c of s) for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]); if (v > top) top = v; }
      if (top > 1) for (const c of s) for (let i = 0; i < c.length; i++) c[i] /= top;
      const ch = s.map(toI);
      out = { ch, sr: j.outSr, gain: top };
      move.push(...ch.map((c) => c.buffer));
    } else out = findBeats(m.ch.map(toF), m.sr);
    self.postMessage({ id: m.id, out }, { transfer: move });
  } catch (err) { self.postMessage({ id: m.id, err: String((err as Error)?.message ?? err) }); }
};

const varispeedAt = (s: Chans, sr: number, outSr: number, n: number, pos: (t: number) => number) => varispeed(s, outSr, n, (t) => (pos(t) * sr) / outSr);
const resample = (s: Chans, sr: number, outSr: number, n: number) => (sr === outSr ? s : varispeed(s, outSr, n, (t) => (t * sr) / outSr));
