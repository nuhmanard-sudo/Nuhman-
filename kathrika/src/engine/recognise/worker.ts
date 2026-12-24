/**
 * Runs a speech model away from the screen: ONNX Runtime in WebAssembly, on one thread, because a web view inside an app has no more.
 * Koyal is prepared and decoded as the library onnx-asr does it (MIT): its own small model turns the sound into the 80 bands the model wants
 * (public/speech/nemo80.onnx), and the words come step by step, each piece with its moment and how sure the model was. Shruti brings its own package.
 */
import * as ort from 'onnxruntime-web/wasm';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { createShruti, type Shruti } from 'shruti-onnx';
import { RATE, spread, unstuck, wordsOf, type Word } from './hear';
import type { ModelId } from './models';

export type Ask =
  | { op: 'start'; model: ModelId; files: Record<string, Blob>; pre?: ArrayBuffer }
  | { op: 'hear'; wav: Float32Array; english: boolean };

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = { wasm };
// what a model needs while it listens is given back at once: on a phone the room is worth more than the moment it saves
const OPT = { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false, enableMemPattern: false } as const;
const T = ort.Tensor, open = async (b: Blob | ArrayBuffer) => ort.InferenceSession.create(new Uint8Array(b instanceof Blob ? await b.arrayBuffer() : b), OPT);

/** Koyal: 512 pieces of words and a blank, one answer for every 40 ms, and how many of those to skip after each piece. */
interface Koyal { pre: ort.InferenceSession; enc: ort.InferenceSession; dec: ort.InferenceSession; vocab: string[]; blank: number }
const FRAME = 0.04, STATE = 640, MOST = 10;
let koyal: Koyal | null = null, shruti: Shruti | null = null;

async function start(r: Extract<Ask, { op: 'start' }>) {
  koyal = null; shruti = null;
  if (r.model === 'koyal') {
    const vocab = (await r.files['vocab.txt'].text()).split('\n').filter(Boolean).map((l) => l.slice(0, l.lastIndexOf(' ')));
    koyal = { pre: await open(r.pre!), enc: await open(r.files['encoder-model.int8.onnx']), dec: await open(r.files['decoder_joint-model.int8.onnx']), vocab, blank: vocab.indexOf('<blk>') };
    if (koyal.blank < 0) throw new Error('the list of word pieces has no blank');
    return;
  }
  const got = async (path: string) => { const b = r.files[path.slice(path.lastIndexOf('/') + 1)]; return { ok: !!b, status: b ? 200 : 404, arrayBuffer: () => b.arrayBuffer(), json: async () => JSON.parse(await b.text()) as unknown }; };
  shruti = await createShruti({ ort, baseUrl: 'kept/', fetchFn: got, sessionOptions: OPT });
}

async function hear(wav: Float32Array, english: boolean): Promise<Word[]> {
  const secs = wav.length / RATE;
  // the package's own way with a model that goes round takes away everything after a word that comes three times, also what was really said
  if (shruti) {
    const r = await shruti.transcribe(wav, { language: english ? 'en' : 'ml', beams: 1, loops: 'off' });
    // A model that goes round often writes until it has no room left: 12 pieces of words for every second and 8 more (`cap` in the package's _transcribe).
    // Then four turns at the end are its own doing. Where it ended by itself, somebody may have said a word four times ("no no no no"), so only six
    // turns or more are taken down: for hummed notes and a siren it wrote seven to fifteen and ended by itself
    const full = r.tokens.length >= Math.floor(Math.min(shruti.cfg.max_tokens - 2, secs * 12 + 8));
    return spread(unstuck(r.text, full ? 4 : 6), 0, secs);
  }
  const m = koyal!;
  const f = await m.pre.run({ waveforms: new T('float32', wav, [1, wav.length]), waveforms_lens: new T('int64', BigInt64Array.from([BigInt(wav.length)]), [1]) });
  const e = await m.enc.run({ audio_signal: f.features, length: f.features_lens });
  const [, D, N] = e.outputs.dims, out = e.outputs.data as Float32Array, n = Math.min(N, Number((e.encoded_lengths.data as BigInt64Array)[0])), V = m.vocab.length;
  let s1 = new T('float32', new Float32Array(STATE), [1, 1, STATE]), s2 = new T('float32', new Float32Array(STATE), [1, 1, STATE]), last = m.blank;
  const tokens: string[] = [], at: number[] = [], sure: number[] = [];
  for (let t = 0, emitted = 0; t < n;) {
    const frame = new Float32Array(D);
    for (let d = 0; d < D; d++) frame[d] = out[d * N + t];
    const r = await m.dec.run({ encoder_outputs: new T('float32', frame, [1, D, 1]), targets: new T('int32', Int32Array.from([last]), [1, 1]), target_length: new T('int32', Int32Array.from([1]), [1]), input_states_1: s1, input_states_2: s2 });
    const l = r.outputs.data as Float32Array;
    let tok = 0, step = 0;
    for (let i = 1; i < V; i++) if (l[i] > l[tok]) tok = i;
    for (let i = 1; i < l.length - V; i++) if (l[V + i] > l[V + step]) step = i;
    if (tok !== m.blank) {
      let sum = 0;
      for (let i = 0; i < V; i++) sum += Math.exp(l[i] - l[tok]);
      s1 = r.output_states_1 as typeof s1; s2 = r.output_states_2 as typeof s2; last = tok; tokens.push(m.vocab[tok]); at.push(t * FRAME); sure.push(1 / sum); emitted++;
    }
    if (step > 0) { t += step; emitted = 0; } else if (tok === m.blank || emitted === MOST) { t++; emitted = 0; }
  }
  return wordsOf(tokens, at, sure, Math.min(secs, n * FRAME));
}

let line: Promise<unknown> = Promise.resolve();
self.onmessage = (e: MessageEvent<Ask & { id: number }>) => {
  const { id, ...r } = e.data, say = (m: object) => (self as unknown as Worker).postMessage({ id, ...m });
  line = line.then((): Promise<Word[] | void> => (r.op === 'start' ? start(r) : hear(r.wav, r.english))).then((out) => say({ out: out ?? null }), (x) => say({ err: String((x as Error)?.message ?? x) }));
};
