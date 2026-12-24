import { describe, expect, test, vi } from 'vitest';
import loadNet from '@jitsi/rnnoise-wasm/dist/rnnoise-sync';
import { applyVoice, denoise, findBeats, pitch, stretch, VOICES } from '../../src/engine/audio/dsp';
import { voiceOnly, type Net } from '../../src/engine/audio/speech';

const SR = 48000;
const tone = (f: number, sec: number, a = 0.5) => Float32Array.from({ length: Math.round(SR * sec) }, (_, i) => a * Math.sin((2 * Math.PI * f * i) / SR));
/** Frequency from upward zero crossings, away from the edges. */
const freq = (s: Float32Array) => { let n = 0, a = -1, b = 0; for (let i = 4800; i < s.length - 4800; i++) if (s[i - 1] < 0 && s[i] >= 0) { if (a < 0) a = i; b = i; n++; } return ((n - 1) * SR) / (b - a); };
const rms = (s: Float32Array) => Math.sqrt(s.reduce((t, v) => t + v * v, 0) / s.length);
const noise = (n: number, a: number) => { let x = 12345; return Float32Array.from({ length: n }, () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return (x / 0x3fffffff - 1) * a; }); };

describe('audio processing', () => {
  test('stretching keeps the pitch and the level', () => {
    for (const speed of [0.5, 0.8, 1.5, 2.5]) {
      const [y] = stretch([tone(220, 3)], SR, Math.round((SR * 3) / speed), (t) => t * speed);
      expect(freq(y)).toBeGreaterThan(217); expect(freq(y)).toBeLessThan(223);
      expect(rms(y.subarray(4800, -4800))).toBeGreaterThan(0.31); expect(rms(y.subarray(4800, -4800))).toBeLessThan(0.38);
    }
  });
  test('pitch shift changes pitch and keeps the length', () => {
    const [y] = pitch([tone(220, 2)], SR, 12);
    expect(y.length).toBe(SR * 2); expect(Math.abs(freq(y) - 440)).toBeLessThan(6);
  });
  test('denoise lowers steady hiss but keeps the voice band', () => {
    const n = noise(SR * 3, 0.05), t = tone(300, 1, 0.4), x = n.slice();
    for (let i = 0; i < t.length; i++) x[SR + i] += t[i];
    const [y] = denoise([x], SR, 0.9);
    expect(rms(y.subarray(9600, 38400))).toBeLessThan(rms(n) * 0.35);
    expect(rms(y.subarray(SR * 1.2, SR * 1.8))).toBeGreaterThan(0.24);
  });
  test('cleaning for voices keeps the voice in step and empties the pauses', async () => {
    vi.stubGlobal('window', globalThis); // the package looks for a page or a worker
    const made = loadNet() as Net & { ready: Promise<unknown> };
    await made.ready;
    // a buzz through the resonances of vowels, a bit over two syllables a second, with a pause of a second in the middle
    const talk = new Float32Array(SR * 5), F = [[700, 1100, 2600], [300, 2200, 3000], [500, 900, 2400]], y = new Float32Array(6);
    for (let i = 0, ph = 0, z = 0; i < talk.length; i++) {
      const t = i / SR, on = t > 2 && t < 3 ? 0 : Math.max(0, Math.sin(2 * Math.PI * 2.3 * t)) ** 0.6, f0 = 130 + 25 * Math.sin(t * 5);
      ph += f0 / SR; if (ph >= 1) ph -= 1;
      z += ((ph < 0.08 ? 1 : 0) - z) * 0.35;
      let v = z * on;
      F[Math.floor(t * 2.3) % 3].forEach((f, k) => { const r = 0.985, w = (2 * Math.PI * f) / SR, o = v * 0.12 + 2 * r * Math.cos(w) * y[k * 2] - r * r * y[k * 2 + 1]; y[k * 2 + 1] = y[k * 2]; y[k * 2] = o; v = o; });
      talk[i] = v;
    }
    const top = talk.reduce((m, v) => Math.max(m, Math.abs(v)), 0), hiss = noise(talk.length, 0.03), clean = talk.map((v) => (v / top) * 0.5), x = clean.map((v, i) => v + hiss[i]);
    const like = (a: Float32Array, b: Float32Array, off = 0) => { let ab = 0, aa = 0, bb = 0; for (let i = SR; i < SR * 2; i++) { ab += a[i + off] * b[i]; aa += a[i + off] ** 2; bb += b[i] ** 2; } return ab / Math.sqrt(aa * bb); };
    const [l, r] = await voiceOnly([x.slice(), x.slice()], SR, 1, made);
    expect(l.length).toBe(x.length); expect(r).toEqual(l); expect(r).not.toBe(l);
    expect(rms(l.subarray(SR * 2.2, SR * 2.9))).toBeLessThan(rms(x.subarray(SR * 2.2, SR * 2.9)) * 0.05);
    expect(like(l, clean)).toBeGreaterThan(0.95);
    for (const off of [-480, -48, 48, 480]) expect(like(l, clean, off)).toBeLessThan(like(l, clean));
    // half of it leaves half of the noise, two different sides stay different, and long recordings come with fewer samples
    const [half, other] = await voiceOnly([x.slice(), noise(x.length, 0.03)], SR, 0.5, made);
    expect(rms(half.subarray(SR * 2.2, SR * 2.9)) / rms(x.subarray(SR * 2.2, SR * 2.9))).toBeCloseTo(0.5, 1);
    expect(rms(other)).toBeLessThan(0.02);
    const slow = Float32Array.from({ length: x.length / 2 }, (_, i) => (x[i * 2] + x[i * 2 + 1]) / 2), [s] = await voiceOnly([slow.slice()], SR / 2, 1, made);
    expect(s.length).toBe(slow.length); expect(rms(s.subarray(SR * 1.1, SR * 1.45))).toBeLessThan(rms(slow.subarray(SR * 1.1, SR * 1.45)) * 0.08);
    vi.unstubAllGlobals();
  }, 20000); // a second or two, and several times that beside other tests on a busy machine
  test('finds the beats of a 120 bpm click', () => {
    const x = noise(SR * 12, 0.004);
    for (let b = 0; b < 23; b++) for (let i = 0; i < 2400; i++) x[Math.round((0.25 + b * 0.5) * SR) + i] += Math.exp(-i / 400) * Math.sin(i * (b % 2 ? 0.2 : 0.05)) * 0.8;
    const r = findBeats([x], SR);
    expect(r.bpm).toBeGreaterThan(117); expect(r.bpm).toBeLessThan(123);
    const hit = r.beats.filter((t) => Math.abs(((t - 0.25 + 0.25) % 0.5) - 0.25) < 0.04).length;
    expect(hit / r.beats.length).toBeGreaterThan(0.85); expect(r.beats.length).toBeGreaterThan(19);
  });
  test('every voice effect gives clean, bounded sound of the same length', () => {
    // voice-like: a buzz with many harmonics
    const buzz = (f: number) => { const y = new Float32Array(SR); for (let h = 1; h < 24; h++) tone(f * h, 1, 0.3 / h).forEach((v, i) => (y[i] += v * (0.6 + 0.4 * Math.sin(i / 3000)))); return y; };
    const src = [buzz(180), buzz(182)];
    for (const v of VOICES) {
      const y = applyVoice(v.id, src, SR);
      expect(y.length, v.id).toBe(2); expect(y[0].length, v.id).toBe(SR);
      const peak = Math.max(...Array.from(y[0].filter((_, i) => i % 7 === 0), Math.abs));
      expect(y[0].every(Number.isFinite), v.id).toBe(true); expect(peak, v.id).toBeLessThanOrEqual(1); expect(rms(y[0]) / rms(src[0]), v.id).toBeGreaterThan(0.6);
    }
  });
});
