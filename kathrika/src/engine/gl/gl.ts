/** Thin WebGL2 layer: programs with typed uniforms, a pool of render targets, texture uploads. */

export interface Target { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number }
export interface Tex { tex: WebGLTexture; w: number; h: number; ver: number | string; mip?: boolean; used: number }
export type Uniform = number | boolean | readonly number[] | Float32Array | WebGLTexture | null | undefined;
type Setter = (v: Uniform, unit: { n: number }) => void;
export interface Prog { p: WebGLProgram; set: Map<string, { fn: Setter; zero: Uniform }> }

const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler3D;\n';

/** Every texture in the engine keeps its first row at v = 0, so (0,0) is the top left corner. */
const VS = HEAD + `in vec2 aPos; out vec2 vUV; uniform float uFlip;
void main(){ vUV = aPos; vec2 p = aPos * 2. - 1.; gl_Position = vec4(p.x, uFlip > .5 ? -p.y : p.y, 0., 1.); }`;

export class Gl {
  readonly gl: WebGL2RenderingContext;
  readonly maxTex: number;
  lost = false;
  frame = 0;
  private progs = new Map<string, Prog>();
  private free: Target[] = [];
  private quad!: WebGLVertexArrayObject;
  private empty!: WebGLTexture;
  private empty3d!: WebGLTexture;
  onRestore?: () => void;

  constructor(readonly canvas: HTMLCanvasElement | OffscreenCanvas, opts: WebGLContextAttributes = {}) {
    const gl = canvas.getContext('webgl2', {
      alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
      preserveDrawingBuffer: false, powerPreference: 'high-performance', ...opts,
    }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error('webgl2-missing');
    this.gl = gl;
    this.maxTex = Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.init(); this.onRestore?.(); });
    this.init();
  }

  private init() {
    const { gl } = this;
    this.progs.clear();
    this.free = [];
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

  /** Compiles on first use. `fs` is only read when the key is new. */
  program(key: string, fs: () => string, vs: string = VS): Prog {
    const hit = this.progs.get(key);
    if (hit) return hit;
    const { gl } = this;
    const p = gl.createProgram()!;
    const src = HEAD + fs();
    const shaders = ([[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, src]] as const).map(([type, code]) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, code.startsWith('#version') ? code : HEAD + code);
      gl.compileShader(s);
      gl.attachShader(p, s);
      return s;
    });
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
      const log = shaders.map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p);
      throw new Error(`shader ${key}: ${log}`);
    }
    shaders.forEach((s) => gl.deleteShader(s));
    const set: Prog['set'] = new Map();
    const n = gl.isContextLost() ? 0 : gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const u = gl.getActiveUniform(p, i)!;
      const name = u.name.replace(/\[0\]$/, '');
      set.set(name, this.setter(u.type, gl.getUniformLocation(p, u.name)!, u.size));
    }
    const prog = { p, set };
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

  /** Draws one quad into `to`, or to the canvas when null. */
  draw(prog: Prog, to: Target | null, uniforms: Record<string, Uniform>, blend: 'none' | 'over' = 'none') {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fbo : null);
    gl.viewport(0, 0, to ? to.w : this.canvas.width, to ? to.h : this.canvas.height);
    if (blend === 'over') { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND);
    gl.useProgram(prog.p);
    const unit = { n: 0 };
    // uniform state survives between draws, so anything not given is reset instead of leaking from the last use
    for (const [name, u] of prog.set) u.fn(name === 'uFlip' ? (to ? 0 : 1) : uniforms[name] ?? u.zero, unit);
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  clear(to: Target, c: readonly number[] = [0, 0, 0, 0]) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo);
    gl.clearColor(c[0], c[1], c[2], c[3]);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  /** Borrow a render target. Give it back with `release`. */
  target(w: number, h: number): Target {
    w = Math.max(1, Math.min(this.maxTex, Math.round(w)));
    h = Math.max(1, Math.min(this.maxTex, Math.round(h)));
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
    return { tex, fbo, w, h };
  }

  release(...ts: (Target | null | undefined)[]) {
    for (const t of ts) if (t && !this.free.includes(t)) this.free.push(t);
    while (this.free.length > 14) {
      const t = this.free.shift()!;
      this.gl.deleteFramebuffer(t.fbo);
      this.gl.deleteTexture(t.tex);
    }
  }

  private params(mip: boolean) {
    const { gl } = this;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /** Creates or refreshes a texture from an image, canvas, video or VideoFrame. */
  upload(old: Tex | undefined, src: TexImageSource, w: number, h: number, ver: number | string, mip = false): Tex {
    const { gl } = this;
    const tex = old?.tex ?? gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (!old) this.params(mip);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    return { tex, w, h, ver, mip, used: this.frame };
  }

  /** One channel of plain numbers, smoothed between points. */
  field(old: Tex | undefined, data: Float32Array, w: number, h: number, ver: number | string): Tex {
    const { gl } = this, tex = old?.tex ?? gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (!old) this.params(false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, data);
    return { tex, w, h, ver, used: this.frame };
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
    const out = new Uint8Array(from.w * from.h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, from.fbo);
    gl.readPixels(0, 0, from.w, from.h, gl.RGBA, gl.UNSIGNED_BYTE, out);
    return out;
  }

  dispose() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
