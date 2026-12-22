/** Transitions between clips. See transSource in engine/gl/shaders.ts for the helpers each one can use. */
import type { TransDef } from './types';

const out: TransDef[] = [];
let cat = '';
const t = (id: string, name: string, ml: string, glsl: string, o: Partial<TransDef> = {}) => out.push({ id, name, ml, cat, glsl, ...o });

cat = 'basic';
t('dissolve', 'Dissolve', 'ലയനം', `vec4 trans(vec2 uv){ return X(uv, smoothstep(0.,1.,uProg)); }`);

cat = 'camera';
t('whip-left', 'Whip left', 'വിപ്പ് ഇടത്', `
vec4 trans(vec2 uv){ float p = easeIO(uProg), v = sin(uProg*PI)*.28; vec4 s = vec4(0.);
  for(int i=0;i<14;i++){ vec2 q = uv+vec2(p*2.+v*(float(i)/13.-.5),0.); s += q.x<1. ? Am(q) : (q.x<2. ? Am(vec2(2.-q.x,q.y))*step(.5,1.-p)+Bm(vec2(q.x-1.,q.y))*step(.5,p) : Bm(q-vec2(2.,0.))); }
  return s/14.; }`);

export const TRANSITIONS = out;
export const TRANSITION_CATS: [id: string, en: string, ml: string][] = [['basic', 'Basic', 'അടിസ്ഥാനം'], ['camera', 'Camera', 'ക്യാമറ']];
