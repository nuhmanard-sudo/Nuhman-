/**
 * How fast this phone takes drawn pictures to its video encoder, in three ways: the one that films are made with today, and two that may be faster on
 * some phones. It only measures, and the pictures are thrown away. A film is slow to make for another reason on every phone, and what comes out here
 * says which way the app should take on which.
 */
import { breathe, Cancelled, within } from '@/engine/stop';

/** The size of the film that "Test this phone" makes, so that the numbers can be held beside its own. */
const W = 1080, H = 1920, FPS = 30;
/** Each way gets this many pictures or this many milliseconds, whichever is over first: a slow phone must not stand there for minutes. */
const MOST = 150, LONGEST = 8000;

const VS = `#version 300 es
in vec2 p; out vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
/** Something that moves all over the picture, as a film does: an encoder with nothing to do would say nothing about its speed. */
const SCENE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform float t;
void main() {
  vec2 q = uv * vec2(9.0, 16.0) + vec2(t * 0.9, t * 0.6);
  vec3 a = 0.5 + 0.5 * cos(t + uv.xyx * 3.0 + vec3(0.0, 2.0, 4.0));
  o = vec4(mix(a, vec3(step(0.0, sin(q.x) * cos(q.y))), 0.25), 1.0);
}`;
/**
 * The picture as an encoder wants it (NV12): the brightness of every point, then the colour of every four. Four of these numbers go into each point of a
 * smaller picture, a quarter as wide and one and a half times as high, so that what is read back from the chip is three eighths of the usual. Row 0
 * of that picture is the top row of the film, which is the order an encoder reads in.
 */
const PACK = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D src; uniform vec2 size;
float Y(vec3 c) { return (16.0 + 219.0 * dot(c, vec3(0.2126, 0.7152, 0.0722))) / 255.0; }
vec2 C(vec3 c) { return vec2(128.0 + 224.0 * dot(c, vec3(-0.1146, -0.3854, 0.5)), 128.0 + 224.0 * dot(c, vec3(0.5, -0.4542, -0.0458))) / 255.0; }
vec3 at(float x, float y) { return texture(src, vec2((x + 0.5) / size.x, 1.0 - (y + 0.5) / size.y)).rgb; }
vec3 four(float x, float y) { return (at(x, y) + at(x + 1.0, y) + at(x, y + 1.0) + at(x + 1.0, y + 1.0)) * 0.25; }
void main() {
  float x = floor(gl_FragCoord.x) * 4.0, y = floor(gl_FragCoord.y);
  if (y < size.y) o = vec4(Y(at(x, y)), Y(at(x + 1.0, y)), Y(at(x + 2.0, y)), Y(at(x + 3.0, y)));
  else { float r = (y - size.y) * 2.0; o = vec4(C(four(x, r)), C(four(x + 2.0, r))); }
}`;

function program(gl: WebGL2RenderingContext, fs: string): WebGLProgram {
  const make = (type: number, text: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, text); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'a shader');
    return s;
  };
  const p = gl.createProgram()!;
  gl.attachShader(p, make(gl.VERTEX_SHADER, VS)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'a program');
  return p;
}

/** A graphics context as the films' own, with the moving picture ready to be drawn. */
function stage(canvas: HTMLCanvasElement | OffscreenCanvas, keep: boolean) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: keep, powerPreference: 'high-performance' }) as WebGL2RenderingContext | null;
  if (!gl) throw new Error('no graphics for it');
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const scene = program(gl, SCENE), t = gl.getUniformLocation(scene, 't');
  return { gl, draw: (i: number) => { gl.useProgram(scene); gl.uniform1f(t, i / FPS); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }, end: () => gl.getExtension('WEBGL_lose_context')?.loseContext() };
}

const stamp = (i: number) => ({ timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
/** One way of making a picture for the encoder. It may hand over nothing at first, when pictures are on their way for a while: `rest` gives those at the end. */
interface Way { next(i: number): Promise<VideoFrame | null>; rest(): Promise<VideoFrame[]>; end(): void }

/** As films are made today: the encoder is given the canvas, and the browser copies the picture from it. */
function asToday(): Way {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const s = stage(c, true);
  return { next: async (i) => { s.draw(i); return new VideoFrame(c, stamp(i)); }, rest: async () => [], end: s.end };
}
/** The canvas hands its picture over and takes a new sheet, so that nothing has to be copied on the chip and nothing waits for the chip. */
function handedOver(): Way {
  const c = new OffscreenCanvas(W, H), s = stage(c, false);
  return { next: async (i) => { s.draw(i); const b = c.transferToImageBitmap(); try { return new VideoFrame(b, stamp(i)); } finally { b.close(); } }, rest: async () => [], end: s.end };
}
/** The chip itself turns the picture into the encoder's colours, and it is read back while the next two are drawn. */
function ownColours(): Way {
  const s = stage(new OffscreenCanvas(4, 4), false), { gl } = s, bytes = W * H * 1.5, data = new Uint8Array(bytes);
  const sheet = (w: number, h: number) => {
    const t = gl.createTexture(), f = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('no sheet to draw on');
    return { t, f };
  };
  const pic = sheet(W, H), packed = sheet(W / 4, H * 1.5), pack = program(gl, PACK), src = gl.getUniformLocation(pack, 'src'), size = gl.getUniformLocation(pack, 'size');
  const kept = [0, 1, 2].map(() => { const b = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); return b; });
  const waits: { i: number; sync: WebGLSync }[] = [];
  const begin = (i: number) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, pic.f); gl.viewport(0, 0, W, H); s.draw(i);
    gl.bindFramebuffer(gl.FRAMEBUFFER, packed.f); gl.viewport(0, 0, W / 4, H * 1.5);
    gl.useProgram(pack); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pic.t); gl.uniform1i(src, 0); gl.uniform2f(size, W, H); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, kept[i % 3]); gl.readPixels(0, 0, W / 4, H * 1.5, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    waits.push({ i, sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)! });
    gl.flush();
  };
  const take = async (): Promise<VideoFrame> => {
    const { i, sync } = waits.shift()!;
    // the chip says when it is done, and it only says so between two jobs of the page
    for (const t0 = performance.now(); ; await breathe()) {
      const r = gl.clientWaitSync(sync, 0, 0);
      if (r === gl.ALREADY_SIGNALED || r === gl.CONDITION_SATISFIED) break;
      if (r === gl.WAIT_FAILED || performance.now() - t0 > 5000) throw new Error('the chip gave the picture back too late');
    }
    gl.deleteSync(sync);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, kept[i % 3]); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    return new VideoFrame(data, { format: 'NV12', codedWidth: W, codedHeight: H, ...stamp(i), colorSpace: { matrix: 'bt709', primaries: 'bt709', transfer: 'bt709', fullRange: false } });
  };
  return {
    next: async (i) => { begin(i); return waits.length > 2 ? take() : null; },
    rest: async () => { const l: VideoFrame[] = []; while (waits.length) l.push(await take()); return l; },
    end: s.end,
  };
}

/** The three ways by name, also for a test that looks whether they all show the same picture. */
export const WAYS = { today: asToday, handed: handedOver, colours: ownColours };

/** The kind of film this phone writes at that size, as the app would ask for it. */
async function kind(): Promise<VideoEncoderConfig | null> {
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.420028', 'vp09.00.40.08', 'vp8']) {
    const config: VideoEncoderConfig = { codec, width: W, height: H, bitrate: 7e6, framerate: FPS, latencyMode: 'quality' };
    if (await VideoEncoder.isConfigSupported(config).then((x) => !!x.supported, () => false)) return config;
  }
  return null;
}

/**
 * Pictures that lie in memory already, in the encoder's own colours, so that nothing has to be fetched from the graphics chip: what the encoder does
 * by itself. Six of them in turn, each a little further than the one before, as in a film. Turned on their side they are no pictures of anything, and
 * an encoder has as much to do with them.
 */
function inMemory(): Uint8Array[] {
  const wave = (turns: number, edge: number) => Uint8Array.from({ length: 1024 }, (_, i) => 128 + 90 * Math.sin((i / 1024) * 2 * Math.PI * turns) + ((i >> 6) & 1 ? edge : -edge));
  const across = wave(3, 24), down = wave(2, 0), tint = wave(1, 0);
  return [0, 1, 2, 3, 4, 5].map((f) => {
    const d = new Uint8Array(W * H * 1.5);
    for (let y = 0, o = 0; y < H; y++) { const b = down[(y + 23 * f) & 1023]; for (let x = 0; x < W; x++) d[o++] = (across[(x + 37 * f) & 1023] * 3 + b) >> 2; }
    for (let y = 0, o = W * H; y < H / 2; y++) { const b = tint[(4 * y + 9 * f) & 1023]; for (let x = 0; x < W / 2; x++) { d[o++] = (tint[(4 * x + 11 * f) & 1023] + 128) >> 1; d[o++] = (b + 128) >> 1; } }
    return d;
  });
}
const fromMemory = (pics: Uint8Array[], w: number, h: number): Way => ({
  next: async (i) => new VideoFrame(pics[i % pics.length], { format: 'NV12', codedWidth: w, codedHeight: h, ...stamp(i), colorSpace: { matrix: 'bt709', primaries: 'bt709', transfer: 'bt709', fullRange: false } }),
  rest: async () => [],
  end() {},
});

/** Pictures a second that reach the encoder and come out of it written, one way. */
async function speed(config: VideoEncoderConfig, open: () => Way, stop: AbortSignal, most = MOST, longest = LONGEST): Promise<number> {
  let bad: unknown = null, sent = 0, way: Way | null = null;
  const enc = new VideoEncoder({ output: () => {}, error: (e) => { bad = e; } });
  try {
    enc.configure(config);
    way = open();
    const t0 = performance.now();
    const give = async (f: VideoFrame) => {
      try { enc.encode(f, { keyFrame: sent % FPS === 0 }); } finally { f.close(); }
      sent++;
      // as the films' own writer does: no more than four pictures wait at the encoder
      if (enc.encodeQueueSize >= 4) await within(10000, new Promise<void>((r) => enc.addEventListener('dequeue', () => r(), { once: true })), 'the video encoder');
    };
    for (let i = 0; i < most && performance.now() - t0 < longest; i++) {
      if (stop.aborted) throw new Cancelled();
      const f = await way.next(i);
      if (f) await give(f);
      if (bad) throw bad;
      if (i % 6 === 5) await breathe();
    }
    for (const f of await way.rest()) await give(f);
    await within(20000, enc.flush(), 'the video encoder');
    if (bad) throw bad;
    return sent / ((performance.now() - t0) / 1000);
  } finally { way?.end(); if (enc.state !== 'closed') enc.close(); }
}

export interface Pace { text: string; says: string; n: Record<string, number> }
/**
 * All of it, one after the other: the three ways, then the encoder by itself. A phone may have a chip for encoding, which is fast, and a program for it,
 * which is several times slower, and a browser takes the program without a word where the chip says no to a size: many chips do to upright pictures
 * that they would take lying on their side. What cannot be done on this phone is said in words, and the rest is measured all the same.
 */
export async function handOver(on: (done: number) => void, stop: AbortSignal): Promise<Pace> {
  if (typeof VideoEncoder === 'undefined') return { text: 'this browser has no video encoder to measure', says: '', n: {} };
  const config = await kind();
  if (!config) return { text: `no encoder here takes pictures of ${W} x ${H}`, says: '', n: {} };
  const has = (how: 'prefer-hardware' | 'prefer-software', more: Partial<VideoEncoderConfig> = {}) => VideoEncoder.isConfigSupported({ ...config, ...more, hardwareAcceleration: how }).then((x) => !!x.supported, () => false);
  const side = { width: H, height: W }, [chip, lying, program] = await Promise.all([has('prefer-hardware'), has('prefer-hardware', side), has('prefer-software')]);
  const ways: [id: keyof typeof WAYS, words: string][] = [['today', 'as films are made today'], ['handed', 'with the picture handed over and not copied'], ['colours', "in the encoder's own colours, read back while the next are drawn"]];
  const n: Record<string, number> = { hasChip: +chip, hasLying: +lying, hasProgram: +program }, steps = ways.length + 1 + +chip + +lying + +program;
  let step = 0;
  /** One measurement in words. The encoder before it gets a moment to let go of the chip. */
  const measure = async (id: string, words: string, go: () => Promise<number>): Promise<string> => {
    try { n[id] = await go(); return `${n[id].toFixed(1)} a second ${words}`; } catch (e) {
      if (e instanceof Cancelled) throw e;
      return `not ${words} (${String((e as Error)?.message ?? e).slice(0, 90)})`;
    } finally { on(++step / steps); await new Promise((r) => setTimeout(r, 150)); }
  };
  const said: string[] = [], alone: string[] = [];
  for (const [id, words] of ways) said.push(await measure(id, words, () => speed(config, WAYS[id], stop)));
  let pics: Uint8Array[] | null = null;
  try { pics = inMemory(); } catch (e) { alone.push(`no room for its pictures (${String((e as Error)?.message ?? e).slice(0, 60)})`); }
  if (pics) {
    const from = (w: number, h: number) => () => fromMemory(pics!, w, h), SHORT = [90, 4000] as const;
    alone.push(await measure('alone', 'as films ask for it', () => speed(config, from(W, H), stop, ...SHORT)));
    if (chip) alone.push(await measure('chip', 'on the chip', () => speed({ ...config, hardwareAcceleration: 'prefer-hardware' }, from(W, H), stop, ...SHORT)));
    if (lying) alone.push(await measure('lying', 'on the chip with the pictures on their side', () => speed({ ...config, ...side, hardwareAcceleration: 'prefer-hardware' }, from(H, W), stop, ...SHORT)));
    if (program) alone.push(await measure('program', 'with the program', () => speed({ ...config, hardwareAcceleration: 'prefer-software' }, from(W, H), stop, ...SHORT)));
  }
  const yes = (x: boolean) => (x ? 'yes' : 'no');
  return {
    text: `pictures of ${W} x ${H} to the encoder (${config.codec}): ${said.join('; ')}. The encoder by itself, with pictures from memory: ${alone.join('; ')}. Encoders for this size: a chip ${yes(chip)}, a chip for pictures on their side ${yes(lying)}, a program ${yes(program)}`,
    says: ways.map(([id]) => (id in n ? n[id].toFixed(0) : '–')).join(' · '), n,
  };
}
