/** Stands in for a canvas with a graphics chip. It draws nothing, but writes down what it is asked for: which shader, with what, and where. */
export interface Drawn {
  /** The fragment shader. */
  code: string;
  /** What was handed to it. For a texture the texture itself, which has in `src` what was last loaded into it. */
  u: Record<string, any>;
  /** The texture it was drawn into, null for the canvas. */
  to: object | null;
  w: number; h: number;
}
type Any = Record<string, any>;
const TYPES: Record<string, string> = { float: 'FLOAT', int: 'INT', bool: 'BOOL', vec2: 'FLOAT_VEC2', vec3: 'FLOAT_VEC3', vec4: 'FLOAT_VEC4', mat3: 'FLOAT_MAT3', sampler2D: 'SAMPLER_2D', sampler3D: 'SAMPLER_3D' };

export function chip(w = 2, h = 2) {
  const drawn: Drawn[] = [], units: Record<string, Any> = {}, heard: Record<string, (e: Any) => void> = {};
  let unit = '', prog: Any = {}, fbo: Any | null = null, view = [0, 0];
  const load = (...a: unknown[]) => { units[unit].src = a.at(-1); };
  const put = (l: Any, v: unknown) => { l.p.u[l.name] = Array.isArray(v) ? [...v] : v; };
  const known: Any = {
    getParameter: () => 4096, getExtension: () => null, isContextLost: () => false, getError: () => 0,
    createProgram: () => ({ list: [], u: {} }), shaderSource: (s: Any, code: string) => { s.code = code; },
    attachShader(p: Any, s: Any) {
      for (const [, type, names] of s.code.replace(/\/\/.*$/gm, '').matchAll(/\buniform\s+(?:(?:low|medium|high)p\s+)?(\w+)\s+([^;]+);/g)) for (const n of names.split(',')) if (!p.list.some((x: Any) => x.name === n.trim())) p.list.push({ name: n.trim(), type: TYPES[type], size: 1 });
      p.code = s.code; // the fragment shader comes last
    },
    getProgramParameter: (p: Any, what: string) => (what === 'ACTIVE_UNIFORMS' ? p.list.length : true),
    getActiveUniform: (p: Any, i: number) => p.list[i], getUniformLocation: (p: Any, name: string) => ({ p, name }),
    useProgram: (p: Any) => { prog = p; }, viewport: (_x: number, _y: number, vw: number, vh: number) => { view = [vw, vh]; },
    activeTexture: (u: string) => { unit = u; }, bindTexture: (_: string, t: Any) => { units[unit] = t; },
    texImage2D: load, texImage3D: load,
    bindFramebuffer: (_: string, f: Any | null) => { fbo = f; }, framebufferTexture2D: (_a: string, _b: string, _c: string, t: Any) => { fbo!.tex = t; },
    uniform1f: put, uniform1i: put, uniform1fv: put, uniform2fv: put, uniform3fv: put, uniform4fv: put, uniformMatrix3fv: (l: Any, _: boolean, v: number[]) => put(l, v),
    drawArrays() {
      const u = { ...prog.u };
      for (const { name, type } of prog.list) if (/^SAMPLER/.test(type)) u[name] = units['TEXTURE0' + u[name]];
      drawn.push({ code: prog.code, u, to: fbo && fbo.tex, w: view[0], h: view[1] });
    },
  };
  // what the engine only passes on needs no answer: names of constants stand for themselves
  const gl = new Proxy(known, { get: (o, k: string) => o[k] ?? (/^[A-Z][A-Z0-9_]*$/.test(k) ? k : () => ({})) });
  const canvas = { width: w, height: h, getContext: () => gl, addEventListener: (k: string, f: (e: Any) => void) => { heard[k] = f; } };
  return {
    canvas: canvas as unknown as HTMLCanvasElement,
    /** Everything drawn since the last call. */
    drawn: () => drawn.splice(0),
    /** The system takes the chip away, as phones do with apps in the background. */
    lose() { heard.webglcontextlost({ preventDefault() {} }); },
    back() { heard.webglcontextrestored({}); },
  };
}
