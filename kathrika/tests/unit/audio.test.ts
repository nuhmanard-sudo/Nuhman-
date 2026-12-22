import { describe, expect, test } from 'vitest';
import { applyVoice, denoise, findBeats, pitch, stretch, VOICES } from '../../src/engine/audio/dsp';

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
