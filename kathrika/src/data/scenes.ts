/** Procedural moving pictures: template placeholders and stock backgrounds. `y` runs down, uRes gives the shape. */
import type { SceneDef } from './types';

const out: SceneDef[] = [];
let cat = '';
const s = (id: string, name: string, ml: string, glsl: string, o: Partial<SceneDef> = {}) => out.push({ id, name, ml, cat, glsl, ...o });

cat = 'place';
s('sunset', 'Sunset sea', 'സൂര്യാസ്തമയം', `
vec3 scene(vec2 uv){ float asp = uRes.x/uRes.y; vec2 p = vec2((uv.x-.5)*asp, uv.y);
  vec3 sky = mix(vec3(.16,.14,.36), vec3(.98,.55,.28), smoothstep(0.,.55,uv.y)); sky = mix(sky, vec3(1.,.8,.5), smoothstep(.3,.58,uv.y)*.6);
  float d = length(p-vec2(0.,.47)); vec3 c = sky + vec3(1.,.6,.25)*exp(-d*7.)*.8; c = mix(c, vec3(1.,.93,.72), smoothstep(.075,.07,d));
  float cl = fbm(vec2(p.x*2.+uTime*.03, uv.y*9.)); c = mix(c, vec3(.55,.24,.36), smoothstep(.5,.8,cl)*.5*smoothstep(.55,.15,uv.y));
  if (uv.y>.58) { float y = (uv.y-.58)/.42; float w = sin((1./(y+.08))*9.+uTime*2.+noise(vec2(p.x*14./(y+.2),uTime))*3.)*.5+.5;
    vec3 sea = mix(vec3(.55,.3,.32), vec3(.06,.1,.22), sqrt(y)); float path = exp(-abs(p.x)*(9.-6.*y))*w; c = sea+vec3(1.,.62,.3)*path*.85; }
  return c; }`);

export const SCENES = out;
export const SCENE_CATS: [id: string, en: string, ml: string][] = [['place', 'Places', 'സ്ഥലങ്ങൾ']];
