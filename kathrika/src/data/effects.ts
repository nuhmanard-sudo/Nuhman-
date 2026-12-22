/** Video effects. See fxSource in engine/gl/shaders.ts for the helpers each one can use. */
import type { FxDef } from './types';

const out: FxDef[] = [];
let cat = '';
const e = (id: string, name: string, ml: string, glsl: string, o: Partial<FxDef> = {}) => out.push({ id, name, ml, cat, glsl, ...o });

cat = 'glitch';
e('glitch', 'Glitch', 'ഗ്ലിച്ച്', `
vec4 fx(vec2 uv){
  float f = floor(uTime*14.), k = uAmt;
  float row = floor(uv.y*mix(8.,40.,uA)); float r = hash(vec2(row,f));
  float on = step(1.-.35*k, r);
  uv.x += (hash(vec2(row,f+3.))-.5)*.22*k*on;
  float s = .012*k*(.4+on*2.);
  vec4 c = T(uv); c.r = T(uv+vec2(s,0.)).r; c.b = T(uv-vec2(s,0.)).b;
  c.rgb += (hash(floor(uv*uRes/3.)+f)-.5)*.12*k*on;
  return c; }`, { a: { name: 'Bands', def: 0.4 } });

cat = 'basic';
e('pixelate', 'Pixelate', 'പിക്സൽ', `
vec4 fx(vec2 uv){ float n = mix(160., 9., sqrt(uAmt)*mix(.6,1.,uA)); vec2 g = vec2(n*uRes.x/uRes.y, n);
  vec2 q = (floor(uv*g)+.5)/g; return mix(T(uv), T(q), step(.001,uAmt)); }`, { a: { name: 'Size', def: 0.5 }, amt: 0.5 });
e('blur', 'Blur', 'ബ്ലർ', `vec4 fx(vec2 uv){ return mix(T(uv), B(uv), sat(uAmt*1.4)); }`, { blur: 0.03 });

cat = 'light';
e('bloom', 'Bloom', 'ബ്ലൂം', `
vec4 fx(vec2 uv){ vec4 c = T(uv); vec3 b = max(B(uv).rgb-mix(.55,.1,uA),0.)*2.; c.rgb = screen(c.rgb, b*uAmt); return c; }`, { blur: 0.045, a: { name: 'Reach', def: 0.5 } });

export const EFFECTS = out;
export const EFFECT_CATS: [id: string, en: string, ml: string][] = [['basic', 'Basic', 'അടിസ്ഥാനം'], ['light', 'Light', 'വെളിച്ചം'], ['glitch', 'Glitch', 'ഗ്ലിച്ച്']];
