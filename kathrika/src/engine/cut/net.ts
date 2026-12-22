/**
 * Runs the small networks that find people and things in a picture (public/nets, written by tools/nets.py).
 * Loaded only when somebody cuts something out. Works on the graphics chip or on the processor.
 */
import {
  add, concat, conv2dTranspose, engine, fused, image, maxPool, mean, mul, registerBackend, registerKernel, relu, relu6, sigmoid, tensor,
  type Tensor, type Tensor1D, type Tensor4D,
} from '@tensorflow/tfjs-core';

export type NetName = 'people' | 'thing' | 'tap';
export type Way = 'gpu' | 'cpu';
type Op =
  | { op: 'conv' | 'dw'; x: number; y: number; w: number; b: number; s: number; d: number; act?: 'relu' | 'relu6' }
  | { op: 'grow'; x: number; y: number; w: number; b: number; s: number }
  /** Made as large as the picture `like`, or `by` times as large. */
  | { op: 'size'; x: number; y: number; like?: number; by?: number }
  | { op: 'add' | 'mul' | 'cat'; x: number[]; y: number }
  | { op: 'pool' | 'mean' | 'relu' | 'relu6' | 'hswish' | 'sigmoid'; x: number; y: number };
/** `f`: exact numbers, `h`: 16 bits, `b`: 8 bits with a step for each output channel. */
type Weight = [shape: number[], kind: 'f' | 'h' | 'b', at: number, steps?: number, axis?: number];
export interface Graph { in: [h: number, w: number, ch: number]; out: number; ops: Op[]; w: Weight[] }

/** 16-bit numbers as the file has them. */
export function half(h: number): number {
  const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023;
  return e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -14 * (m / 1024);
}
/** Takes a .net file apart. */
export function readNet(file: ArrayBuffer): { graph: Graph; weights: { shape: number[]; v: Float32Array }[] } {
  const v = new DataView(file);
  if (v.getUint32(0) !== 0x4b4e4554) throw new Error('not a network');
  const n = v.getUint32(4, true), base = 8 + n, graph = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 8, n))) as Graph;
  const weights = graph.w.map(([shape, kind, at, steps, axis]) => {
    const size = shape.reduce((a, b) => a * b, 1);
    if (kind === 'f') return { shape, v: new Float32Array(file, base + at, size) };
    const out = new Float32Array(size);
    if (kind === 'h') { const h = new Uint16Array(file, base + at, size); for (let i = 0; i < size; i++) out[i] = half(h[i]); return { shape, v: out }; }
    const b = new Int8Array(file, base + at, size), k = new Float32Array(file, base + steps!, shape[axis!]), after = shape.slice(axis! + 1).reduce((x, y) => x * y, 1);
    for (let i = 0; i < size; i++) out[i] = b[i] * k[Math.floor(i / after) % shape[axis!]];
    return { shape, v: out };
  });
  return { graph, weights };
}

const NAMES: Record<Way, string> = { gpu: 'webgl', cpu: 'wasm' }, ready = new Map<Way, Promise<void>>();
/** Starts one of the two engines. `at`: folder of the app's files. */
export function start(way: Way, at: string): Promise<void> {
  let p = ready.get(way);
  if (!p) {
    p = (async () => {
      if (way === 'gpu') {
        const { kernels, make } = await import('./gpu');
        kernels.forEach(registerKernel);
        registerBackend('webgl', make);
      } else {
        const { kernels, make } = await import('./cpu');
        kernels.forEach(registerKernel);
        registerBackend('wasm', () => make(at));
      }
      await use(way);
    })();
    ready.set(way, p);
    p.catch(() => ready.delete(way));
  }
  return p;
}
async function use(way: Way) { if (engine().backendName !== NAMES[way] && !(await engine().setBackend(NAMES[way]))) throw new Error('no ' + way); }

export class Net {
  readonly h: number; readonly w: number; readonly ch: number;
  private weights: Tensor[];
  /** Pictures that are not needed any more after a step. */
  private over: number[][] = [];
  private constructor(private way: Way, private graph: Graph, w: { shape: number[]; v: Float32Array }[]) {
    [this.h, this.w, this.ch] = graph.in;
    this.weights = w.map((x) => engine().keep(tensor(x.v, x.shape as [number], 'float32')));
    const last: number[] = [];
    graph.ops.forEach((o, i) => { for (const x of [o.x, o.op === 'size' ? (o.like ?? []) : []].flat()) last[x] = i; });
    last.forEach((i, x) => { (this.over[i] ??= []).push(x); });
  }

  static async open(way: Way, file: ArrayBuffer, at: string): Promise<Net> {
    await start(way, at);
    await use(way);
    const { graph, weights } = readNet(file);
    return new Net(way, graph, weights);
  }

  /** One picture in, one mask of the same size out, with numbers between 0 and 1. Other sizes than `h` x `w` work too, in steps of 32. */
  async run(input: Float32Array, h = this.h, w = this.w): Promise<Float32Array> {
    await use(this.way); // the other engine may have been at work since
    const e = engine(), out = e.tidy(() => {
      const t: (Tensor4D | undefined)[] = [tensor(input, [1, h, w, this.ch] as unknown as [number]) as unknown as Tensor4D];
      this.graph.ops.forEach((o, i) => {
        t[o.y] = this.step(o, t as Tensor4D[]);
        this.over[i]?.forEach((x) => { t[x]?.dispose(); t[x] = undefined; });
      });
      return t[this.graph.out]!;
    });
    const v = await out.data<'float32'>();
    out.dispose();
    return v as Float32Array;
  }

  private step(o: Op, t: Tensor4D[]): Tensor4D {
    const w = this.weights;
    switch (o.op) {
      case 'conv': return fused.conv2d({ x: t[o.x], filter: w[o.w] as Tensor4D, strides: o.s as 1, pad: 'same', dilations: o.d as 1, bias: w[o.b], activation: o.act ?? 'linear' });
      case 'dw': return fused.depthwiseConv2d({ x: t[o.x], filter: w[o.w] as Tensor4D, strides: o.s as 1, pad: 'same', dilations: o.d as 1, bias: w[o.b], activation: o.act ?? 'linear' });
      case 'grow': { const [n, h, k] = t[o.x].shape, ch = w[o.w].shape[2]!; return add(conv2dTranspose(t[o.x], w[o.w] as Tensor4D, [n, h * o.s, k * o.s, ch], o.s as 1, 'same'), w[o.b] as Tensor1D); }
      case 'size': { const [, h, k] = o.by ? t[o.x].shape.map((v) => v * o.by!) : t[o.like!].shape; return image.resizeBilinear(t[o.x], [h, k], false, true); }
      case 'pool': return maxPool(t[o.x], 2, 2, 'same');
      case 'mean': return mean(t[o.x], [1, 2], true);
      case 'add': return add(t[o.x[0]], t[o.x[1]]);
      case 'mul': return mul(t[o.x[0]], t[o.x[1]]);
      case 'cat': return concat(o.x.map((x) => t[x]), 3);
      case 'relu': return relu(t[o.x]);
      case 'relu6': return relu6(t[o.x]);
      case 'sigmoid': return sigmoid(t[o.x]);
      case 'hswish': return mul(mul(t[o.x], relu6(add(t[o.x], 3))), 1 / 6);
    }
  }

  free() { this.weights.forEach((w) => w.dispose()); this.weights = []; }
}
