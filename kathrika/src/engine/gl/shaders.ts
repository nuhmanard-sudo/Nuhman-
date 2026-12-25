/** GLSL shared by the compositor. Colours are premultiplied; (0,0) is the top left of every picture. */

export const LIB = `
in vec2 vUV; out vec4 oC;
#define PI 3.14159265359
#define TAU 6.28318530718
float sat(float x){ return clamp(x,0.,1.); }
float sqr(float x){ return x*x; } // pow must not get a negative number: what comes of it is up to the chip, and may be a hole in the picture
// whole numbers that are kept in float: how often b goes into a, and what is left over. Right also on a chip that divides a little wrongly. Not every phone is right with int, its tables, "%", ">>" and "&"
float idiv(float a, float b){ return floor((a+.5)/b); }
float imod(float a, float b){ return a-b*floor((a+.5)/b); }
float luma(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float hash1(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
vec2 hash2(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q, q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+17.7; a*=.5; } return s; }
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
vec3 rgb2hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));
  vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y);
  return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-6)), d/(q.x+1e-6), q.x); }
vec3 hsv2rgb(vec3 c){ vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.); return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y); }
vec3 screen(vec3 a, vec3 b){ return 1.-(1.-a)*(1.-b); }
vec3 overlay(vec3 a, vec3 b){ return mix(2.*a*b, 1.-2.*(1.-a)*(1.-b), step(.5,a)); }
float box(vec2 p, vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
float easeIO(float t){ return t<.5 ? 4.*t*t*t : 1.-pow(-2.*t+2.,3.)/2.; }
`;

/** Placement of a layer on the canvas with optional 3D tilt. */
export const QUAD_VS = `#version 300 es
precision highp float;
in vec2 aPos; out vec2 vUV;
uniform float uFlip; uniform vec2 uCanvas, uSize, uCenter, uPivot, uSkew; uniform vec3 uRot; uniform float uPersp, uPad;
void main(){
  vec2 p = (aPos-.5)*(1.+2.*uPad);
  vUV = p+.5;
  vec3 q = vec3((p-uPivot)*uSize, 0.);
  q.xy += uSkew*q.yx;
  float cx=cos(uRot.x), sx=sin(uRot.x), cy=cos(uRot.y), sy=sin(uRot.y), c=cos(uRot.z), s=sin(uRot.z);
  q = vec3(q.x, q.y*cx, q.y*sx);
  q = vec3(q.x*cy+q.z*sy, q.y, q.z*cy-q.x*sy);
  q.xy = vec2(q.x*c-q.y*s, q.x*s+q.y*c);
  float w = max(.05, 1. - q.z/max(uPersp,1.));
  vec2 px = uCenter + uPivot*uSize + q.xy/w;
  vec2 n = px/uCanvas*2.-1.;
  if (uFlip>.5) n.y = -n.y;
  gl_Position = vec4(n*w, 0., w);
}`;

export const QUAD_FS = LIB + `
uniform sampler2D uTex, uBack, uMaskTex;
uniform vec4 uSrc;        // part of the texture to show: x0,y0,x1,y1
uniform vec2 uSize, uCanvas;
uniform float uAlpha;
uniform int uBlend, uMask, uReveal, uTaps;
uniform vec4 uMaskA, uMaskB; uniform float uMaskInv, uMaskRot;
uniform float uProg, uSoft;
uniform vec4 uBlur;       // gaussian, motion x, motion y (fractions of the layer), zoom
uniform vec4 uTint;       // colour mixed over the layer

vec4 S(vec2 uv){
  vec2 fw = max(fwidth(vUV), 1e-5);
  vec2 e = clamp(min(uv,1.-uv)/fw+.5, 0., 1.);
  return texture(uTex, mix(uSrc.xy, uSrc.zw, clamp(uv,0.,1.)))*e.x*e.y;
}
vec4 blurred(vec2 uv){
  if (uTaps<=0) return S(uv);
  vec4 s = vec4(0.); float n = 0.;
  float j = hash(gl_FragCoord.xy)-.5;
  for (int i=0;i<uTaps;i++){
    float k = (float(i)+.5+j*.8)/float(uTaps);
    vec2 o = uBlur.yz*(k-.5);
    float a = float(i)*2.39996, r = sqrt(k)*uBlur.x;
    o += vec2(cos(a),sin(a))*r*vec2(1., uSize.x/uSize.y);
    vec2 p = uv+o; p = (p-.5)*(1.-uBlur.w*k)+.5;
    s += S(p); n += 1.;
  }
  return s/n;
}
/* tip at (0,0), top at y 1.1, sides at x .6 */
float heart(vec2 p){ p.x = abs(p.x);
  if (p.y+p.x>1.) return sqrt(dot(p-vec2(.25,.75),p-vec2(.25,.75)))-sqrt(2.)/4.;
  float m = max(p.x+p.y,0.); return sqrt(min(dot(p-vec2(0.,1.),p-vec2(0.,1.)), dot(p-.5*m,p-.5*m)))*sign(p.x-p.y); }
float star(vec2 p, float r){ const vec2 k1=vec2(.809016994,-.587785252), k2=vec2(-k1.x,k1.y); p.y=-p.y; p.x=abs(p.x);
  p-=2.*max(dot(k1,p),0.)*k1; p-=2.*max(dot(k2,p),0.)*k2; p.x=abs(p.x); p.y-=r;
  vec2 ba=.42*vec2(-k1.y,k1.x)-vec2(0,1); float h=clamp(dot(p,ba)/dot(ba,ba),0.,r); return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y); }
float maskAt(vec2 uv){
  float asp = uSize.x/uSize.y;
  vec2 p = (uv-.5-uMaskA.xy)*vec2(asp,1.);
  p = rot(-uMaskRot)*p;
  vec2 hs = max(uMaskB.xy*vec2(asp,1.)*.5, vec2(.001));
  float d;
  if (uMask==1) d = p.y;
  else if (uMask==2) d = abs(p.y)-hs.y;
  else if (uMask==3) d = (length(p/hs)-1.)*min(hs.x,hs.y);
  else if (uMask==4) { float r = uMaskB.w*min(hs.x,hs.y); d = box(p, hs-r)-r; }
  else if (uMask==5) { vec2 k = hs/vec2(.6036,.5518), q = p/k; d = heart(vec2(q.x,.5518-q.y))*min(k.x,k.y); }
  else if (uMask==6) d = star(p/(hs*1.05),1.)*min(hs.x,hs.y);
  else if (uMask==8) { // drawn outlines come as a picture of distances, a little larger than the mask's box
    vec2 q = p/(hs*2.6), o = max(abs(q)-.5, 0.);
    d = (texture(uMaskTex, q+.5).r+length(o*vec2(hs.x/hs.y,1.)))*hs.y*2.6-uMaskB.w;
  }
  else d = (abs(p.x)/hs.x+abs(p.y)/hs.y-1.)*min(hs.x,hs.y)*.7;
  float f = max(uMaskB.z*.5, 1.2/uSize.y);
  float m = 1.-smoothstep(-f, f, d);
  return mix(m, 1.-m, uMaskInv);
}
float revealAt(vec2 uv){
  float p = uProg, s = max(uSoft,.002), v;
  vec2 q = uv-.5; float asp = uSize.x/uSize.y;
  if (uReveal==1) v = uv.x; else if (uReveal==2) v = 1.-uv.x; else if (uReveal==3) v = uv.y; else if (uReveal==4) v = 1.-uv.y;
  else if (uReveal==5) v = length(q*vec2(asp,1.))/length(vec2(asp,1.)*.5);
  else if (uReveal==6) v = (uv.x+uv.y)*.5; else if (uReveal==7) v = abs(q.x)*2.; else if (uReveal==8) v = abs(q.y)*2.;
  else if (uReveal==9) v = fract(uv.x*7.); else if (uReveal==10) v = noise(uv*vec2(asp,1.)*14.)*.7+hash(floor(uv*uSize/3.))*.3;
  else if (uReveal==11) v = fract(uv.y*8.); else if (uReveal==12) v = fract(atan(q.x,-q.y)/TAU+1.);
  else if (uReveal==13) v = hash(floor(uv*vec2(asp,1.)*9.)); else if (uReveal==14) v = 1.-length(q*vec2(asp,1.))/length(vec2(asp,1.)*.5);
  else v = max(abs(q.x),abs(q.y))*2.;
  return 1.-smoothstep(p*(1.+2.*s)-s*2., p*(1.+2.*s), v);
}
vec3 setSat(vec3 c, float s){ float mn=min(c.r,min(c.g,c.b)), mx=max(c.r,max(c.g,c.b)); return mx>mn ? (c-mn)*s/(mx-mn) : vec3(0.); }
float satOf(vec3 c){ return max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)); }
float L(vec3 c){ return dot(c, vec3(.3,.59,.11)); }
vec3 setL(vec3 c, float l){ c += l-L(c); float y=L(c), n=min(c.r,min(c.g,c.b)), x=max(c.r,max(c.g,c.b));
  if(n<0.) c = y+(c-y)*y/(y-n+1e-5); if(x>1.) c = y+(c-y)*(1.-y)/(x-y+1e-5); return c; }
vec3 mixBlend(vec3 b, vec3 s){
  if (uBlend==1) return b*s; if (uBlend==2) return screen(b,s); if (uBlend==3) return overlay(b,s);
  if (uBlend==4) return mix(2.*b*s+b*b*(1.-2.*s), sqrt(b)*(2.*s-1.)+2.*b*(1.-s), step(.5,s));
  if (uBlend==5) return overlay(s,b); if (uBlend==6) return min(vec3(1.), b/max(1.-s,1e-4)); if (uBlend==7) return 1.-min(vec3(1.),(1.-b)/max(s,1e-4));
  if (uBlend==8) return min(b,s); if (uBlend==9) return max(b,s); if (uBlend==10) return abs(b-s); if (uBlend==11) return b+s-2.*b*s;
  if (uBlend==12) return min(b+s,1.); if (uBlend==13) return max(b-s,0.); if (uBlend==14) return max(b+s-1.,0.);
  if (uBlend==15) return setL(setSat(s,satOf(b)),L(b)); if (uBlend==16) return setL(setSat(b,satOf(s)),L(b));
  if (uBlend==17) return setL(s,L(b)); if (uBlend==18) return setL(b,L(s));
  return s;
}
void main(){
  vec4 c = blurred(vUV);
  if (uMask>0) c *= maskAt(vUV);
  if (uReveal>0) c *= revealAt(vUV);
  c.rgb = mix(c.rgb, uTint.rgb*c.a, uTint.a);
  c *= uAlpha;
  if (uBlend==0) { oC = c; return; }
  vec4 b = texture(uBack, gl_FragCoord.xy/uCanvas);
  vec3 cs = c.a>0. ? c.rgb/c.a : vec3(0.), cb = b.a>0. ? b.rgb/b.a : vec3(0.);
  vec3 m = mix(cs, mixBlend(cb,cs), b.a);
  oC = vec4(m*c.a + b.rgb*(1.-c.a), c.a + b.a*(1.-c.a));
}`;

/** What a picture may need besides being cropped and turned. A clip only gets the parts it uses, so a plain one costs next to nothing. */
const PARTS = { b: 'CUBIC', c: 'CUT', m: 'MIX', g: 'GAIN', n: 'CALM', k: 'KEY', s: 'SHARP', d: 'SOFT', l: 'LUT', v: 'VIGN', r: 'GRAIN', '@': 'PLACED' } as const;
/** Crop, mirror, chroma key, detail and colour, in one pass at the size the layer is shown. With `@` it is drawn at its place on the canvas straight away. */
export const prepSource = (parts: string) => LIB + [...parts].map((x) => `#define ${PARTS[x as keyof typeof PARTS]}\n`).join('') + `
#if defined(CUT)||defined(GAIN)||defined(CALM)||defined(KEY)||defined(SHARP)||defined(SOFT)||defined(LUT)||defined(VIGN)||defined(GRAIN)
#define COLOUR
#endif
uniform sampler2D uTex;
uniform mat3 uMap;        // from the shown picture to its file
uniform vec2 uRes;
uniform float uAlpha;
#ifdef MIX
uniform sampler2D uTex2; uniform float uMix; // the next picture and its share
#endif
uniform float uGain, uNr; // brightness correction; noise reduction
uniform sampler2D uSoftTex; uniform sampler3D uLut; uniform float uLutOn, uLutSize, uTime;
uniform vec4 uDetail;     // sharpen, clarity, dehaze, glow
uniform vec2 uVig;        // vignette, grain
uniform vec4 uKey, uKeyB; // key colour; similarity, smoothness, spill, how much brightness counts (keyOf)
#ifdef CUT
uniform sampler2D uCut, uBehind; uniform mat3 uCutMap; // the mask; the blurred rest; from the shown picture to the mask
uniform vec4 uCutK, uCutC; // a thousandth of the picture across and down, turned round, what becomes of the rest; its colour and strength
float cut(vec2 uv){ vec3 q = uCutMap*vec3(uv,1.); float m = texture(uCut, q.xy/q.z).r; return mix(m, 1.-m, uCutK.z); }
#endif
vec2 srcUV(vec2 uv){ vec3 q = uMap*vec3(uv,1.); return q.xy/q.z; }
vec4 tex(vec2 uv){
  uv = srcUV(uv); vec4 a = texture(uTex, uv);
#ifdef MIX
  a = mix(a, texture(uTex2, uv), uMix);
#endif
  return a;
}
#ifdef CUBIC
uniform vec2 uPoints; // how many the file has across and down. Some phones say 0 when a shader asks for that itself, and the clip became one flat colour
/* Catmull-Rom: a picture that is made larger stays crisp instead of turning soft. The four corners count for next to nothing and are left out. */
vec4 crisp(sampler2D s, vec2 uv){
  vec2 z = uPoints, p = uv*z, c = floor(p-.5)+.5, f = p-c;
  vec2 w0 = f*(-.5+f*(1.-.5*f)), w1 = 1.+f*f*(1.5*f-2.5), w2 = f*(.5+f*(2.-1.5*f)), w3 = f*f*(.5*f-.5), w = w1+w2;
  vec2 a = (c-1.)/z, b = (c+w2/w)/z, d = (c+2.)/z;
  float k0 = w.x*w0.y, k1 = w0.x*w.y, k2 = w.x*w.y, k3 = w3.x*w.y, k4 = w.x*w3.y;
  vec4 r = (texture(s, vec2(b.x,a.y))*k0+texture(s, vec2(a.x,b.y))*k1+texture(s, b)*k2+texture(s, vec2(d.x,b.y))*k3+texture(s, vec2(b.x,d.y))*k4)/(k0+k1+k2+k3+k4);
  r = clamp(r, 0., 1.); return vec4(min(r.rgb, r.a), r.a);
}
vec4 best(vec2 uv){
  uv = srcUV(uv); vec4 a = crisp(uTex, uv);
#ifdef MIX
  a = mix(a, crisp(uTex2, uv), uMix);
#endif
  return a;
}
#else
#define best tex
#endif
#ifdef CALM
/* average of the neighbours that look alike, so edges stay sharp */
vec3 calm(vec2 uv, vec3 c, vec2 px){
  float s = uNr*uNr*.05+2e-4, n = 1.; vec3 a = c;
  for (int i=0;i<20;i++){
    float r = 1.1+float(i)*.24, an = float(i)*2.39996;
    vec4 t = tex(uv+vec2(cos(an),sin(an))*r*px); vec3 k = t.a>0. ? t.rgb/t.a : c, d = k-c;
    float w = exp(-dot(d,d)/s)*exp(-r*r*.03); a += k*w; n += w;
  }
  return a/n;
}
#endif
#ifdef KEY
vec2 cbcr(vec3 c){ return vec2(-.1687*c.r-.3313*c.g+.5*c.b, .5*c.r-.4187*c.g-.0813*c.b); }
float keyAlpha(vec3 c){ float d = max(distance(cbcr(c), cbcr(uKey.rgb)), abs(luma(c)-luma(uKey.rgb))*uKeyB.w); return smoothstep(uKeyB.x, uKeyB.x+uKeyB.y+.002, d); }
vec3 unspill(vec3 c){
  float mx = max(uKey.r,max(uKey.g,uKey.b)); vec3 dom = step(vec3(mx-1e-3), uKey.rgb);
  float other = dot(c, 1.-dom)/max(dot(1.-dom,vec3(1.)),1.), own = dot(c,dom)/max(dot(dom,vec3(1.)),1.);
  return c-dom*max(own-other,0.)*uKeyB.z;
}
#endif
void main(){
  vec4 t = best(vUV);
#ifdef COLOUR
  vec3 c = t.a>0. ? t.rgb/t.a : vec3(0.);
  float a = t.a;
  vec2 px = 1./uRes;
#ifdef CALM
  c = calm(vUV, c, px);
#endif
#ifdef GAIN
  c *= uGain;
#endif
#ifdef CUT
  float m = cut(vUV), rim = 0., own_ = 1.;
  { // what was behind shines into the rim, so its colour is taken from a little further inside
    vec2 e = uCutK.xy*3.;
    float x0 = cut(vUV-vec2(e.x,0.))*2., x1 = cut(vUV+vec2(e.x,0.))*2., y0 = cut(vUV-vec2(0.,e.y))*2., y1 = cut(vUV+vec2(0.,e.y))*2.;
    float a0 = cut(vUV-e), a1 = cut(vUV+e), b0 = cut(vUV+vec2(e.x,-e.y)), b1 = cut(vUV+vec2(-e.x,e.y));
    vec2 g = vec2(x1+a1+b0-x0-a0-b1, y1+a1+b1-y0-a0-b0)/24.;
    float n = length(g);
    if (uCutK.w!=1. && uCutK.w!=6.) rim = smoothstep(.004,.02,n)*(1.-smoothstep(.75,1.,m));
    vec2 d = g/max(n,1e-5)*uCutK.xy;
    vec4 f = tex(vUV+d*5.)+tex(vUV+d*8.5);
#ifdef GAIN
    f.rgb *= uGain;
#endif
    c = mix(c, f.a>0. ? f.rgb/f.a : c, rim);
  }
  if (uCutK.w==0.) a *= m;
  else if (uCutK.w==1.) { vec4 h = texture(uBehind, vUV); c = mix(h.a>.004 ? h.rgb/h.a : c, c, m); own_ = m; }
  else if (uCutK.w==6.) a *= 1.-smoothstep(0.,.35,m);
  own_ *= 1.-rim;
#endif
#ifdef KEY
  float k = keyAlpha(c);
  k = min(k, .25*(keyAlpha(tex(vUV+vec2(px.x,0.)).rgb)+keyAlpha(tex(vUV-vec2(px.x,0.)).rgb)+keyAlpha(tex(vUV+vec2(0.,px.y)).rgb)+keyAlpha(tex(vUV-vec2(0.,px.y)).rgb))+.25);
  a *= k;
  c = unspill(c);
#endif
#ifdef SHARP
  vec4 ns = tex(vUV+vec2(px.x,0.))+tex(vUV-vec2(px.x,0.))+tex(vUV+vec2(0.,px.y))+tex(vUV-vec2(0.,px.y));
#ifdef GAIN
  ns.rgb *= uGain; // what is compared has gone the same way: a flat place stays as it is
#endif
  vec3 n = ns.rgb+c*(4.-ns.a); // see-through neighbours count as this point itself, or the outline would get a bright rim
#ifdef KEY
  n = mix(c, unspill(n*.25), k)*4.;
#endif
#ifdef CUT
  n = mix(c*4., n, own_);
#endif
  c += (c-n*.25)*uDetail.x;
#endif
#ifdef SOFT
  vec4 st = texture(uSoftTex, vUV); vec3 s = st.rgb+c*(1.-st.a);
  float l = luma(c), mid = 1.-sqr(2.*l-1.);
  c += (l-luma(s))*uDetail.y*mid;
  if (uDetail.z!=0.) { float dark = min(s.r,min(s.g,s.b)); float tr = 1.-clamp(dark,0.,.92)*uDetail.z; c = (c-.92*(1.-tr))/max(tr,.12); }
  if (uDetail.w>0.) { vec3 g = max(st.rgb-.35,0.)*1.5; c = screen(clamp(c,0.,1.), g*uDetail.w); }
#endif
  c = clamp(c,0.,1.);
#ifdef LUT
  c = mix(c, texture(uLut, c*(uLutSize-1.)/uLutSize+.5/uLutSize).rgb, uLutOn);
#endif
#ifdef VIGN
  vec2 q = vUV-.5; float v = smoothstep(.25,.85,length(q)*1.25); c = uVig.x>0. ? c*(1.-v*uVig.x) : mix(c, vec3(1.), v*-uVig.x);
#endif
#ifdef GRAIN
  float g = hash(floor(vUV*uRes/max(uRes.y/900.,1.))+fract(uTime*7.13)*613.)-.5; c += g*uVig.y*(1.-.6*luma(c));
#endif
#ifdef CUT
  if (uCutK.w>1. && uCutK.w<6.) {
    vec3 o = uCutK.w==2. ? vec3(luma(c)) : uCutK.w==3. ? vec3(0.) : uCutK.w==4. ? uCutC.rgb : mix(vec3(luma(c))*.45, uCutC.rgb, .35);
    c = mix(c, o, uCutC.a*(1.-m));
  }
#endif
  t = vec4(clamp(c,0.,1.)*a, a);
#endif
#ifdef PLACED
  vec2 fw = max(fwidth(vUV), 1e-5), e = clamp(min(vUV,1.-vUV)/fw+.5, 0., 1.); // soft edges, as QUAD_FS makes them
  t *= e.x*e.y*uAlpha;
#endif
  oC = t;
}`;

/** Everything within `uR` of what a picture shows, for outlines that follow it. */
export const RIM_FS = LIB + `uniform sampler2D uTex; uniform vec2 uR;
void main(){
  float m = texture(uTex,vUV).a;
  for (int k=0;k<3;k++) for (int i=0;i<24;i++){ float r = float(k+1)/3., a = (float(i)+float(k)*.5)*TAU/24.; m = max(m, texture(uTex, vUV+vec2(cos(a),sin(a))*uR*r).a); }
  oC = vec4(smoothstep(.2,.8,m));
}`;

/** How the numbers of a film stand for light that is brighter than an ordinary screen: the two ways that cameras and phones use. */
export type Hdr = 'hlg' | 'pq';
/** Light from the numbers of a film: 1 is white paper, which has 203 nits. The colours are still those of BT.2020. */
const LIGHT: Record<Hdr, string> = {
  hlg: 'vec3 e = mix(v*v/3., (exp((v-.55991073)/.17883277)+.28466892)/12., step(.5,v)); return e*pow(max(dot(e, vec3(.2627,.6780,.0593)),1e-6), .2)*1000./203.;',
  pq: 'vec3 p = pow(v, vec3(1./78.84375)); return pow(max(p-.8359375,0.)/(18.8515625-18.6875*p), vec3(1./.1593017578125))*10000./203.;',
};
/**
 * Turns such a film into an ordinary picture. Skin, walls and grass come out as they are, up to about two thirds of the way to white. What is brighter shares the room above, so that white
 * paper is a very light grey, and clouds, lamps and the sun still differ, up to 1000 nits. All three parts of a colour are made darker alike, which keeps it the same colour.
 * `uMap` tells where in the file each point lies. Without `kind` that is all it does.
 */
export const hdrSource = (kind?: Hdr) => LIB + `uniform sampler2D uTex; uniform mat3 uMap;
${kind ? `vec3 light(vec3 v){ ${LIGHT[kind]} }` : ''}
void main(){
  vec3 q = uMap*vec3(vUV,1.);
  oC = texture(uTex, q.xy/q.z);
${kind ? `  vec3 c = max(mat3(1.660491,-.124550,-.018151, -.587641,1.132900,-.100579, -.072850,-.008349,1.118730)*light(oC.rgb), 0.);
  const float K = .45, M = (1000./203.-K)/(1.-K);
  float m = max(c.r, max(c.g, c.b)), u = (m-K)/(1.-K);
  if (m > K) c *= (K+(1.-K)*min(u*(1.+u/(M*M))/(1.+u), 1.))/m;
  oC = vec4(mix(c*12.92, 1.055*pow(max(c, 1e-6), vec3(1./2.4))-.055, step(.0031308, c)), 1.);` : ''}
}`;

/** Dual-filter blur: cheap, wide and free of banding. */
export const DOWN_FS = LIB + `uniform sampler2D uTex; uniform vec2 uPx;
void main(){ vec4 s = texture(uTex,vUV)*4.; s += texture(uTex,vUV-uPx); s += texture(uTex,vUV+uPx); s += texture(uTex,vUV+vec2(uPx.x,-uPx.y)); s += texture(uTex,vUV-vec2(uPx.x,-uPx.y)); oC = s/8.; }`;
export const UP_FS = LIB + `uniform sampler2D uTex; uniform vec2 uPx;
void main(){ vec4 s = texture(uTex,vUV+vec2(-uPx.x*2.,0.)); s += texture(uTex,vUV+vec2(-uPx.x,uPx.y))*2.; s += texture(uTex,vUV+vec2(0.,uPx.y*2.)); s += texture(uTex,vUV+uPx)*2.;
  s += texture(uTex,vUV+vec2(uPx.x*2.,0.)); s += texture(uTex,vUV+vec2(uPx.x,-uPx.y))*2.; s += texture(uTex,vUV+vec2(0.,-uPx.y*2.)); s += texture(uTex,vUV-uPx)*2.; oC = s/12.; }`;

export const BG_FS = LIB + `
uniform vec4 uC0, uC1, uC2; uniform int uKind; uniform float uAngle, uN; uniform vec2 uRes;
void main(){
  vec2 p = (vUV-.5)*uRes/min(uRes.x,uRes.y);
  float t;
  vec4 c = uC0;
  if (uKind==1) { vec2 d = vec2(cos(uAngle),sin(uAngle)); t = sat(dot(vUV-.5,d)/(abs(d.x)+abs(d.y))+.5); c = uN>2.5 ? (t<.5 ? mix(uC0,uC1,t*2.) : mix(uC1,uC2,t*2.-1.)) : mix(uC0,uC1,t); }
  else if (uKind==2) { vec2 q = fract(p*7.)-.5; c = mix(uC0,uC1,1.-smoothstep(.13,.15,length(q))); }
  else if (uKind==3) { t = fract((p.x+p.y)*5.); c = mix(uC0,uC1,smoothstep(.48,.5,t)-smoothstep(.98,1.,t)); }
  else if (uKind==4) { vec2 q = floor(p*8.); c = mix(uC0,uC1,mod(q.x+q.y,2.)); }
  else if (uKind==5) { vec2 q = abs(fract(p*6.)-.5); c = mix(uC0,uC1,smoothstep(.46,.48,max(q.x,q.y))); }
  else if (uKind==6) { t = length(p); c = mix(uC0,uC1,smoothstep(.0,.9,t)); }
  else if (uKind==7) { t = atan(p.y,p.x)/TAU*20.; c = mix(uC0,uC1,smoothstep(.45,.55,abs(fract(t)-.5)*2.)); }
  else if (uKind==8) { float y = p.y*9.; t = abs(fract(p.x*4.5+.25*sin(y*PI)*0.)-.5); t = fract(y+abs(fract(p.x*4.5)-.5)*1.4); c = mix(uC0,uC1,smoothstep(.46,.5,t)-smoothstep(.96,1.,t)); }
  else if (uKind==9) { vec2 q = p*5.; q.x += .5*mod(floor(q.y),2.); q = fract(q)-.5; float r = length(q*vec2(1.,1.)); c = mix(uC0,uC1,smoothstep(.02,.0,abs(r-.32))+smoothstep(.02,.0,abs(r-.18))); }
  else if (uKind==10) { t = fbm(p*2.2); c = mix(uC0,uC1,smoothstep(.3,.75,t)); }
  oC = vec4(c.rgb,1.);
}`;

/** Effects are written as `vec4 fx(vec2 uv)` against these helpers. */
export const fxSource = (body: string) => LIB + `
uniform sampler2D uTex, uBlur; uniform vec2 uRes; uniform float uTime, uProg, uAmt, uA, uB; uniform vec3 uColor;
vec4 T(vec2 uv){ return texture(uTex, uv); }
vec4 M(vec2 uv){ uv = abs(uv); uv = mod(uv,2.); return texture(uTex, mix(uv, 2.-uv, step(1.,uv))); }
vec4 Z(vec2 uv){ vec2 s = step(vec2(0.),uv)*step(uv,vec2(1.)); return texture(uTex,uv)*s.x*s.y; }
vec4 B(vec2 uv){ return texture(uBlur, uv); }
${body}
void main(){ vec4 c = fx(vUV); c.a = sat(c.a); oC = vec4(clamp(c.rgb,0.,1.)*(c.a<1. ? 1. : 1.), c.a); oC.rgb = min(oC.rgb, vec3(oC.a)); }`;

/** Transitions are written as `vec4 trans(vec2 uv)` against these helpers. */
export const transSource = (body: string) => LIB + `
uniform sampler2D uFrom, uTo; uniform vec2 uRes; uniform float uProg, uRatio, uA; uniform vec3 uColor;
vec4 A(vec2 uv){ return texture(uFrom, uv); }
vec4 B(vec2 uv){ return texture(uTo, uv); }
vec2 mir(vec2 uv){ uv = mod(abs(uv),2.); return mix(uv, 2.-uv, step(1.,uv)); }
vec4 Am(vec2 uv){ return texture(uFrom, mir(uv)); }
vec4 Bm(vec2 uv){ return texture(uTo, mir(uv)); }
bool inside(vec2 uv){ return all(greaterThanEqual(uv,vec2(0.)))&&all(lessThanEqual(uv,vec2(1.))); }
vec4 X(vec2 uv, float k){ return mix(A(uv),B(uv),k); }
${body}
void main(){ oC = clamp(trans(vUV),0.,1.); }`;

/** Procedural scenes used as template placeholders and motion backgrounds: \`vec3 scene(vec2 uv)\`, y down. */
export const sceneSource = (body: string) => LIB + `
uniform vec2 uRes; uniform float uTime, uSeed; uniform vec3 uC0, uC1, uC2;
${body}
void main(){ oC = vec4(clamp(scene(vUV),0.,1.),1.); }`;
