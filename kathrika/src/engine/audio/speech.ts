/**
 * Keeps a voice and takes everything else away: fans, traffic, rain, and music too. With RNNoise, a small network for speech.
 * On 120 mixes of Malayalam speech with everyday noise it left the words clearer and the pauses far quieter than `denoise` (dsp.ts).
 * Whatever is no speech it wipes out, so music and the sounds of nature stay with that one.
 */
import load from '@jitsi/rnnoise-wasm/dist/rnnoise';
import file from '@jitsi/rnnoise-wasm/dist/rnnoise.wasm?url';
import { varispeed, type Chans } from './dsp';

export interface Net { HEAPF32: Float32Array; _malloc(bytes: number): number; _free(at: number): void; _rnnoise_create(model: 0): number; _rnnoise_destroy(state: number): void; _rnnoise_process_frame(state: number, out: number, from: number): number }

/** It takes 10 ms of sound at a time, at 48 kHz, and gives them back two steps later. */
const RATE = 48000, STEP = 480, LATE = STEP * 2;

let net: Promise<Net> | undefined;
const ready = () => (net ??= fetch(file).then(async (r) => { if (!r.ok) throw new Error('missing-file'); return load({ wasmBinary: await r.arrayBuffer() }); }).catch((e) => { net = undefined; throw e; }));

/** `amount` 0..1: how much of everything else goes. Writes over the samples it is given, so that a long recording is not in memory twice. */
export async function voiceOnly(s: Chans, sr: number, amount: number, use?: Net): Promise<Chans> {
  const n = use ?? (await ready());
  // a recording with one microphone often comes as two equal channels
  const twin = s.length > 1 && s[0].every((v, i) => v === s[1][i]);
  for (const x of twin ? s.slice(0, 1) : s) {
    if (sr === RATE) { clear(n, x, amount); continue; }
    const [full] = varispeed([x], RATE, Math.ceil((x.length / sr) * RATE), (t) => (t * sr) / RATE);
    clear(n, full, 1);
    const [back] = varispeed([full], sr, x.length, (t) => (t * RATE) / sr);
    for (let i = 0; i < x.length; i++) x[i] += (back[i] - x[i]) * amount;
  }
  if (twin) for (const x of s.slice(1)) x.set(s[0]);
  return s;
}

function clear(n: Net, x: Chans[number], amount: number) {
  const state = n._rnnoise_create(0), at = n._malloc(STEP * 4);
  const step = (from: number) => {
    const h = n.HEAPF32.subarray(at / 4, at / 4 + STEP);
    for (let k = 0; k < STEP; k++) h[k] = (x[from + k] ?? 0) * 32768;
    n._rnnoise_process_frame(state, at, at);
  };
  // it hears the first second once before, so that it knows the noise when the first word comes
  for (let i = 0; i < Math.min(RATE, x.length); i += STEP) step(i);
  for (let i = 0; i < x.length + LATE; i += STEP) {
    step(i);
    const h = n.HEAPF32, to = Math.min(STEP, x.length + LATE - i);
    for (let k = Math.max(0, LATE - i); k < to; k++) { const o = i + k - LATE; x[o] += (h[at / 4 + k] / 32768 - x[o]) * amount; }
  }
  n._free(at);
  n._rnnoise_destroy(state);
}
