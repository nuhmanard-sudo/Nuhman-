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
const NEEDS = /^(shaderSource|compileShader|attachShader|bindAttribLocation|linkProgram|getProgramParameter|getActiveUniform|getUniformLocation|getSyncParameter)$/;
const TYPES: Record<string, string> = { float: 'FLOAT', int: 'INT', bool: 'BOOL', vec2: 'FLOAT_VEC2', vec3: 'FLOAT_VEC3', vec4: 'FLOAT_VEC4', mat3: 'FLOAT_MAT3', sampler2D: 'SAMPLER_2D', sampler3D: 'SAMPLER_3D' };

export function chip(w = 2, h = 2) {
  const drawn: Drawn[] = [], units: Record<string, Any> = {}, heard: Record<string, (e: Any) => void> = {};
  let unit = '', prog: Any = {}, fbo: Any | null = null, view = [0, 0], asked = 0, until = Infinity, wanted = false;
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
  const answer = (k: string) => known[k] ?? (/^[A-Z][A-Z0-9_]*$/.test(k) ? k : () => ({}));
  const gl = new Proxy(known, { get(_, k: string) {
    const f = answer(k);
    if (typeof f !== 'function') return f;
    return (...a: unknown[]) => {
      const gone = k === 'isContextLost' ? asked >= until : ++asked >= until;
      // as in Safari: a program or shader that is not there raises an error, also once the chip is gone. Everything else comes to nothing then
      if (NEEDS.test(k) && !a[0]) throw new TypeError(`${k} needs what is not there`);
      return !gone ? f(...a) : k === 'isContextLost' ? true : null;
    };
  } });
  const canvas = { width: w, height: h, getContext: () => gl, addEventListener: (k: string, f: (e: Any) => void) => { heard[k] = f; } };
  return {
    canvas: canvas as unknown as HTMLCanvasElement,
    /** Everything drawn since the last call. */
    drawn: () => drawn.splice(0),
    /** How often it was asked for something. */
    asked: () => asked,
    /** The system takes the chip away after it was asked for `n` more things. The page hears of it only with `lose`. */
    goes(n: number) { until = asked + n + 1; },
    /** The system takes the chip away, as phones do with apps in the background. */
    lose() { until = 0; wanted = false; heard.webglcontextlost({ preventDefault() { wanted = true; } }); },
    /** It gives it back, if the page has asked for that. */
    back() { if (wanted) { until = Infinity; heard.webglcontextrestored({}); } },
  };
}
