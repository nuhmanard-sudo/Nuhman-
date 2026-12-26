/**
 * Thin WebGL2 layer: programs with typed uniforms, a pool of render targets, texture uploads.
 * Drawing is written down first and carried out at the end of a picture. By then it is known what the picture is made of, so it can go straight
 * to the canvas instead of being copied there, and nothing is drawn at all when it would look like the last one.
 */
import { wentDark } from '../stop';

export interface Target { tex: WebGLTexture; fbo: WebGLFramebuffer | null; w: number; h: number; id: number; /** Something was drawn into it before. */ used?: boolean }
export interface Tex { tex: WebGLTexture; w: number; h: number; ver: number | string; mip?: boolean; used: number; /** What it takes on the graphics chip, for clips and photos. */ bytes?: number; /** Was drawn by `redraw`. */ drawn?: boolean }
export type Uniform = number | boolean | readonly number[] | Float32Array | WebGLTexture | null | undefined;
type Setter = (v: Uniform, unit: { n: number }) => void;
export interface Prog {
  p: WebGLProgram; set: Map<string, { fn: Setter; zero: Uniform }>;
  /** Covers the whole target. */
  full: boolean;
  /** Asks where on the target it is, so it only comes out right in a target of its own: the canvas is upside down. */
  own: boolean;
}
/** One quad, or with `prog` null one colour all over. */
interface Step { prog: Prog | null; to: Target; u: Record<string, Uniform>; c?: readonly number[]; over: boolean }
interface Made { p: WebGLProgram; shaders: WebGLShader[]; full: boolean; own: boolean }

const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler3D;\n';

/** Every texture in the engine keeps its first row at v = 0, so (0,0) is the top left corner. */
const VS = HEAD + `in vec2 aPos; out vec2 vUV; uniform float uFlip;
void main(){ vUV = aPos; vec2 p = aPos * 2. - 1.; gl_Position = vec4(p.x, uFlip > .5 ? -p.y : p.y, 0., 1.); }`;
const COPY = 'in vec2 vUV; out vec4 oC; uniform sampler2D uTex; void main(){ oC = texture(uTex, vUV); }';
/** The picture a quarter turn against the clock: what was its right edge becomes the top. A player that turns it a quarter with the clock shows it upright again. */
const TURN = 'in vec2 vUV; out vec4 oC; uniform sampler2D uTex; void main(){ oC = texture(uTex, vec2(1. - vUV.y, vUV.x)); }';

/** `once`: for one film or one picture, and thrown away after it. */
export interface GlOpts extends WebGLContextAttributes { once?: boolean }

export class Gl {
  readonly gl: WebGL2RenderingContext;
  maxTex = 4096;
  lost = false;
  /** It was given back by the app itself. */
  private over = false;
  frame = 0;
  /** Nothing is drawn. Programs are handed to the driver, and words and tables become textures, so that all of it is there when it is needed. */
  dry = false;
  /** The canvas takes its pictures lying on their side (see TURN), and is as wide as they are high. */
  turned = false;
  private progs = new Map<string, Prog>();
  private making = new Map<string, Made>();
  /** Tells whether a program is ready without waiting for it. */
  private done: { COMPLETION_STATUS_KHR: number } | null = null;
  private free: Target[] = [];
  private made = 0;
  private steps: Step[] = [];
  /** Part of this picture had to be drawn early. */
  private torn = false;
  /** What the canvas shows, as the list of everything that went into it. */
  private shown: unknown[] | null = null;
  private readonly blank: Prog = { p: null as unknown as WebGLProgram, set: new Map(), full: false, own: false };
  private readonly screen: Target = { tex: null as unknown as WebGLTexture, fbo: null, w: 1, h: 1, id: 0 };
  /** Goes up whenever a texture gets another picture. */
  private stamps = new WeakMap<object, number>();
  private stamp = 0;
  private quad!: WebGLVertexArrayObject;
  private empty!: WebGLTexture;
  /** What `redraw` draws on. */
  private easel: WebGLFramebuffer | null = null;
  private empty3d!: WebGLTexture;
  onRestore?: () => void;

  constructor(readonly canvas: HTMLCanvasElement | OffscreenCanvas, { once, ...opts }: GlOpts = {}) {
    const gl = canvas.getContext('webgl2', {
      alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
      preserveDrawingBuffer: false, powerPreference: 'high-performance', ...opts,
    }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error('webgl2-missing');
    this.gl = gl;
    // The browser gives a chip back only where it is asked to. The canvas is empty then, and in Chrome nobody gets a picture from it any more once the graphics process has ended, although
    // it can be drawn on again. What is on show does not mind, but a film would go on black: a drawer that others take pictures from stays gone, and they begin anew with another one
    canvas.addEventListener('webglcontextlost', (e) => { if (!once) e.preventDefault(); if (!this.over) wentDark(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.init(); this.onRestore?.(); });
    this.init();
  }

  /**
   * Whether the chip is gone. The system can take it away in the middle of a picture, and tells the app only a little later (`lost`). What is drawn in between comes to nothing,
   * without an error: whoever keeps a picture asks this once it is drawn.
   */
  get gone(): boolean { return this.lost || this.gl.isContextLost(); }

  private init() {
    const { gl } = this;
    this.maxTex = Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096); // a chip that is gone has no answer, and is asked again when it is back
    this.progs.clear();
    this.making.clear();
    this.free = [];
    this.steps = [];
    this.easel = null;
    this.forget();
    this.done = gl.getExtension('KHR_parallel_shader_compile') as typeof this.done;
    this.quad = gl.createVertexArray()!;
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.disable(gl.DITHER);
    this.empty = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.empty);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    this.params(false);
    this.empty3d = this.lut3d(undefined, 1, new Uint16Array(4));
  }

  /** Hands a program to the graphics driver. It works on it in the background until somebody asks for the result. Null when the chip is gone. */
  private make(src: string, vs: string): Made | null {
    const { gl } = this, p = this.given(gl.createProgram()), v = this.given(gl.createShader(gl.VERTEX_SHADER)), f = this.given(gl.createShader(gl.FRAGMENT_SHADER));
    if (!p || !v || !f) return null;
    for (const [s, code] of [[v, vs], [f, HEAD + src]] as const) { gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    return { p, shaders: [v, f], full: vs === VS, own: vs === VS && /gl_FragCoord|dFd[xy]/.test(src) };
  }

  /** Gets a program ready that will be needed soon, so nothing halts when it is. False if it was there already. */
  warm(key: string, fs: () => string, vs: string = VS): boolean {
    if (this.lost || this.progs.has(key) || this.making.has(key)) return false;
    const m = this.make(fs(), vs);
    if (m) this.making.set(key, m);
    return !!m;
  }

  /** The programs that are still being made. */
  left(): string[] { return [...this.making.keys()]; }

  /** What is drawn is only handed over here and done later. This puts a mark behind all of it so far. */
  mark(): WebGLSync | null { const { gl } = this, m = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); return m; }
  /** Whether everything before the mark has been done. Such a mark is then gone. */
  passed(m: WebGLSync): boolean {
    const { gl } = this;
    if (gl.getSyncParameter(m, gl.SYNC_STATUS) === gl.UNSIGNALED) return false;
    gl.deleteSync(m);
    return true;
  }

  /**
   * Finishes one program that was handed over earlier. Many drivers do the last part of their work at the first drawing, so one is made where nobody sees it.
   * False when nothing is waiting.
   */
  finish(): boolean {
    const { gl, steps } = this;
    for (const [key, m] of this.making) {
      if (this.done && !gl.getProgramParameter(m.p, this.done.COMPLETION_STATUS_KHR)) continue;
      this.steps = [];
      try {
        const prog = this.program(key, () => '', ''), to = this.target(4, 4);
        // plain first, as most are drawn; what is placed on the canvas is laid over what is there
        this.draw(prog, to, {}, prog.full ? 'none' : 'over');
        this.run();
        this.release(to);
      } catch (e) { if ((e as Error).message !== 'gpu') throw e; /* nobody waits for this one yet: whoever draws with it makes it anew, and is told if the chip is really gone */ } finally { this.steps = steps; }
      return true;
    }
    return this.making.size > 0;
  }

  /** Compiles on first use. `fs` is only read when the key is new. */
  program(key: string, fs: () => string, vs: string = VS): Prog {
    const hit = this.progs.get(key);
    if (hit) return hit;
    if (this.dry) { this.warm(key, fs, vs); return this.blank; }
    const { gl } = this, made = this.making.get(key) ?? this.make(fs(), vs);
    this.making.delete(key);
    if (!made) return this.blank;
    const { p, shaders, full, own } = made;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
      const log = [...shaders.map((s) => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(p)].join('\n').trim();
      throw new Error(log ? `shader ${key}: ${log}` : 'gpu'); // a mistake in a program always comes with words. Without any the chip has just been taken away, and the app is told in a moment
    }
    shaders.forEach((s) => gl.deleteShader(s));
    const set: Prog['set'] = new Map();
    const n = gl.isContextLost() ? 0 : gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const u = gl.getActiveUniform(p, i);
      if (!u) break; // gone just now
      const name = u.name.replace(/\[0\]$/, '');
      set.set(name, this.setter(u.type, gl.getUniformLocation(p, u.name)!, u.size));
    }
    const prog = { p, set, full, own };
    this.progs.set(key, prog);
    return prog;
  }

  private setter(type: number, loc: WebGLUniformLocation, size: number): { fn: Setter; zero: Uniform } {
    const { gl } = this;
    const zeros = (n: number) => new Array(n * size).fill(0) as number[];
    switch (type) {
      case gl.FLOAT: return size > 1 ? { fn: (v) => gl.uniform1fv(loc, v as number[]), zero: zeros(1) } : { fn: (v) => gl.uniform1f(loc, +(v as number)), zero: 0 };
      case gl.INT: case gl.BOOL: return { fn: (v) => gl.uniform1i(loc, +(v as number)), zero: 0 };
      case gl.FLOAT_VEC2: return { fn: (v) => gl.uniform2fv(loc, v as number[]), zero: zeros(2) };
      case gl.FLOAT_VEC3: return { fn: (v) => gl.uniform3fv(loc, v as number[]), zero: zeros(3) };
      case gl.FLOAT_MAT3: return { fn: (v) => gl.uniformMatrix3fv(loc, true, v as number[]), zero: zeros(9) };
      case gl.FLOAT_VEC4: return { fn: (v) => gl.uniform4fv(loc, v as number[]), zero: zeros(4) };
      case gl.SAMPLER_2D: case gl.SAMPLER_3D: {
        const is3d = type === gl.SAMPLER_3D;
        return {
          fn: (v, unit) => {
            gl.activeTexture(gl.TEXTURE0 + unit.n);
            gl.bindTexture(is3d ? gl.TEXTURE_3D : gl.TEXTURE_2D, v as WebGLTexture);
            gl.uniform1i(loc, unit.n++);
          },
          zero: is3d ? this.empty3d : this.empty,
        };
      }
      default: throw new Error('uniform type ' + type);
    }
  }

  /** A texture without anything in it. */
  get nothing(): WebGLTexture { return this.empty; }

  /** Starts a new picture. */
  begin() {
    this.frame++;
    this.steps = [];
    this.torn = false;
    this.free.sort((a, b) => a.id - b.id); // the same picture gets the same targets, or it could not be recognised
  }

  /** Asks for one quad in `to`. Nothing happens before `show`, `run` or `read`. */
  draw(prog: Prog, to: Target, u: Record<string, Uniform>, blend: 'none' | 'over' = 'none') { if (!this.dry) this.steps.push({ prog, to, u, over: blend === 'over' }); }
  clear(to: Target, c: readonly number[] = [0, 0, 0, 0]) { if (!this.dry) this.steps.push({ prog: null, to, u: {}, c, over: false }); }
  copy(from: Target, to: Target) { this.draw(this.program('copy', () => COPY), to, { uTex: from.tex }); }

  /** Carries out everything asked for so far. */
  run() {
    const { steps } = this;
    this.steps = [];
    for (const s of steps) this.step(s);
    // those that were not needed this time come first; the pictures of a 4K film are so large that only a few can wait
    let bytes = 0;
    for (const t of this.free) bytes += t.w * t.h * 4;
    while (this.free.length > 14 || (bytes > 180e6 && this.free.length > 3)) {
      const t = this.free.shift()!;
      bytes -= t.w * t.h * 4;
      this.gl.deleteFramebuffer(t.fbo);
      this.gl.deleteTexture(t.tex);
    }
  }

  private step({ prog, to, u, c, over }: Step) {
    const { gl } = this, { used } = to;
    to.used = true;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo);
    if (!prog) { gl.clearColor(c![0], c![1], c![2], c![3]); gl.clear(gl.COLOR_BUFFER_BIT); return; }
    gl.viewport(0, 0, to.w, to.h);
    if (over) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else {
      gl.disable(gl.BLEND);
      // Phones draw in small tiles and would first fetch what is there, only to have it painted over. A new target has nothing to fetch, and must not be told so: Chrome 133 then
      // forgets what is drawn into it first, and what is read back is black.
      if (prog.full && used) gl.invalidateFramebuffer(gl.FRAMEBUFFER, [to.fbo ? gl.COLOR_ATTACHMENT0 : gl.COLOR]);
    }
    gl.useProgram(prog.p);
    const unit = { n: 0 };
    // uniform state survives between draws, so anything not given is reset instead of leaking from the last use
    for (const [name, s] of prog.set) s.fn(name === 'uFlip' ? (to.fbo ? 0 : 1) : u[name] ?? s.zero, unit);
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Puts a finished picture on the canvas. With `lazy` nothing is done when the canvas shows just that already; the answer is then false. */
  show(pic: Target, lazy = false): boolean {
    const on = this.screen;
    if (on.w !== this.canvas.width || on.h !== this.canvas.height) on.used = false;
    on.w = this.canvas.width; on.h = this.canvas.height;
    if (this.turned) this.draw(this.program('turn', () => TURN), on, { uTex: pic.tex });
    else if (!this.straight(pic, on)) this.copy(pic, on);
    const now = this.torn ? null : this.listed(), was = this.shown;
    this.shown = now;
    if (lazy && now && was && now.length === was.length && now.every((v, i) => Object.is(v, was[i]))) { this.steps = []; this.run(); return false; }
    this.run();
    return true;
  }
  /** The canvas was emptied. */
  forget() { this.shown = null; this.screen.used = false; }

  /** Lets everything that makes up this picture be drawn on the canvas itself. Not possible when one of the steps looks at what the others left. */
  private straight(pic: Target, on: Target): boolean {
    const { steps } = this;
    if (pic.w !== on.w || pic.h !== on.h) return false;
    let first = steps.length - 1;
    for (; first >= 0; first--) {
      const { prog, to, u, over } = steps[first];
      for (const k in u) if (u[k] === pic.tex) return false;
      if (to !== pic) continue;
      if (prog?.own) return false;
      if (!prog || (prog.full && !over)) break; // covers whatever was there before
    }
    if (first < 0) return false;
    for (const s of steps.slice(first)) if (s.to === pic) s.to = on;
    return true;
  }

  private listed(): unknown[] {
    const out: unknown[] = [];
    for (const { prog, to, u, c, over } of this.steps) {
      out.push(prog, to.id, to.w, to.h, over);
      if (c) out.push(...c);
      if (prog) for (const [name, { zero }] of prog.set) {
        const v = u[name] ?? zero;
        if (Array.isArray(v) || v instanceof Float32Array) for (const x of v) out.push(x);
        else { out.push(v); if (typeof v === 'object' && v) out.push(this.stamps.get(v)); }
      }
    }
    return out;
  }

  /** Borrow a render target. Give it back with `release`. */
  target(w: number, h: number): Target {
    w = Math.max(1, Math.min(this.maxTex, Math.round(w)));
    h = Math.max(1, Math.min(this.maxTex, Math.round(h)));
    if (this.dry) return { tex: this.empty, fbo: null, w, h, id: 0 };
    const i = this.free.findIndex((t) => t.w === w && t.h === h);
    if (i >= 0) return this.free.splice(i, 1)[0];
    const { gl } = this;
    const tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    this.params(false);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo, w, h, id: ++this.made };
  }

  release(...ts: (Target | null | undefined)[]) {
    for (const t of ts) if (t?.id && !this.free.includes(t)) this.free.push(t);
  }

  private params(mip: boolean) {
    const { gl } = this;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /** A texture is about to get another picture: whatever still needs the one it has goes first. */
  private renew(old: Tex | undefined): WebGLTexture {
    if (old && this.steps.some(({ u }) => { for (const k in u) if (u[k] === old.tex) return true; return false; })) { this.torn = true; this.run(); }
    const tex = old?.tex ?? this.given(this.gl.createTexture());
    if (tex) this.stamps.set(tex, ++this.stamp);
    return tex ?? this.empty;
  }
  /** What the chip was asked for. One that has just been taken away, as iPhones do behind another app, gives nothing. From any other that would be a fault, which has to be heard of. */
  private given<T>(x: T | null): T | null { if (!x && !this.gone) throw new Error('gpu'); return x; }

  /** Creates or refreshes a texture from an image, canvas, video or VideoFrame. `raw`: with the numbers as they are, which the browser would otherwise turn into those of an ordinary screen. */
  upload(old: Tex | undefined, src: TexImageSource, w: number, h: number, ver: number | string, mip = false, raw = false): Tex {
    const { gl } = this, tex = this.renew(old);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (!old || !!old.mip !== mip) this.params(mip);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    if (raw) gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); } finally {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      if (raw) gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
    }
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    return { tex, w, h, ver, mip, used: this.frame };
  }

  /** Creates or refreshes a texture by drawing it from others, at once and not with the rest of the picture: for a clip whose numbers have to be turned into others before anything else looks at it. */
  redraw(old: Tex | undefined, prog: Prog, u: Record<string, Uniform>, w: number, h: number, ver: number | string, mip = false): Tex {
    const { gl } = this, tex = this.renew(old), same = !!old?.drawn && old.w === w && old.h === h;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (!old || !!old.mip !== mip) this.params(mip);
    if (!same) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.easel ??= gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.easel);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    this.step({ prog, to: { tex, fbo: this.easel, w, h, id: 0, used: same }, u, over: false });
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0); // or the texture would stay for as long as it hangs there
    if (mip) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D); }
    return { tex, w, h, ver, mip, used: this.frame, drawn: true };
  }

  /** One channel of plain numbers, smoothed between points. */
  field(old: Tex | undefined, data: Float32Array, w: number, h: number, ver: number | string): Tex {
    const { gl } = this, tex = this.renew(old);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (!old) this.params(false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, data);
    return { tex, w, h, ver, used: this.frame };
  }

  /** One channel of bytes, smoothed between points. */
  bytes(old: Tex | undefined, data: Uint8Array, w: number, h: number, ver: number | string): Tex {
    const { gl } = this, tex = this.renew(old);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (!old) this.params(false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    return { tex, w, h, ver, used: this.frame, bytes: w * h };
  }

  lut3d(old: WebGLTexture | undefined, size: number, data: Uint16Array): WebGLTexture {
    const { gl } = this;
    const tex = old ?? gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_3D, tex);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, size, size, size, 0, gl.RGBA, gl.HALF_FLOAT, data);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, p, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.CLAMP_TO_EDGE);
    return tex;
  }

  read(from: Target): Uint8Array {
    const { gl } = this;
    this.run();
    const out = new Uint8Array(from.w * from.h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, from.fbo);
    gl.readPixels(0, 0, from.w, from.h, gl.RGBA, gl.UNSIGNED_BYTE, out);
    return out;
  }

  dispose() {
    this.over = true;
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
