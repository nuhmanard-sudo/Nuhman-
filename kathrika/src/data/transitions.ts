/** Transitions between clips. See transSource in engine/gl/shaders.ts for the helpers each one can use. */
import { ease, type OwnTrans } from '@/engine/model';
import type { TransDef } from './types';

/** Helpers shared by all transitions. Places called `p` are centred and measured in short sides of the picture; P() and U() convert from and to texture coordinates. */
const H = `
vec2 dim(){ return vec2(max(uRatio,1.),max(1./uRatio,1.)); }
vec2 P(vec2 uv){ return (uv-.5)*dim(); }
vec2 U(vec2 p){ return p/dim()+.5; }
float px(){ return 1./min(uRes.x,uRes.y); }
float S(float x){ x = sat(x); return x*x*(3.-2.*x); }                  // soft start and stop
float Q(float x){ x = sat(x); return x*x*x*(x*(6.*x-15.)+10.); }       // softer and quicker in the middle
float hill(){ float s = sin(uProg*PI); return s*s*step(uProg,.9999); } // 0, 1 at half time, 0 again
float W(float d, float w, float p){ float q = p*(1.+w); return 1.-smoothstep(q-w,q,d); } // wipe: 1 where the new clip shows; d (0..1) says when each place turns, w how soft the edge is
float ign(){ return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); } // jitter for multi-tap blur
vec4 lit(vec4 c, vec3 l){ c.rgb += (1.-exp(-max(l,0.)))*(1.-c.rgb); return c; }               // shine light
vec4 put(vec4 c, vec3 col, float k){ k = sat(k); return vec4(mix(c.rgb,col,k),mix(c.a,1.,k)); } // paint over
vec4 dim(vec4 c, float k){ c.rgb *= k; return c; }
`;
const out: TransDef[] = [];
let cat = '';
const t = (id: string, name: string, ml: string, glsl: string, o: Partial<TransDef> = {}) => out.push({ id, name, ml, cat, glsl: H + glsl, ...o });
/** The same move in four directions: `D` in the code becomes the way things travel on screen. The one to the left has the plain id: push, push-right, push-up, push-down. */
const ways = (id: string, name: string, ml: string, glsl: string, o: Partial<TransDef> = {}) => {
  for (const [w, m, x, y] of [['left', 'ഇടത്തേക്ക്', -1, 0], ['right', 'വലത്തേക്ക്', 1, 0], ['up', 'മുകളിലേക്ക്', 0, -1], ['down', 'താഴേക്ക്', 0, 1]] as const)
    t(w === 'left' ? id : `${id}-${w}`, `${name} ${w}`, `${ml} ${m}`, `const vec2 D = vec2(${x}.,${y}.);` + glsl, o);
};

cat = 'basic';
t('dissolve', 'Dissolve', 'ലയനം', `vec4 trans(vec2 uv){ return X(uv, smoothstep(0.,1.,uProg)); }`);
t('fade-black', 'Fade black', 'കറുപ്പിലൂടെ', `
vec4 trans(vec2 uv){ vec4 c = uProg<.5 ? A(uv) : B(uv); float k = S(abs(uProg*2.-1.)*1.12); return vec4(c.rgb*mix(k*k,k,.5), 1.-(1.-c.a)*k); }`, { dur: 0.9 });
t('fade-white', 'Fade white', 'വെളുപ്പിലൂടെ', `
vec4 trans(vec2 uv){ vec4 c = uProg<.5 ? A(uv) : B(uv); float k = 1.-S(abs(uProg*2.-1.)*1.12); return put(c, vec3(1.), max(k, k*(1.+luma(c.rgb))*.9)); }`, { dur: 0.8 });
t('fade-colour', 'Fade colour', 'നിറത്തിലൂടെ', `
vec4 trans(vec2 uv){ vec4 c = uProg<.5 ? A(uv) : B(uv); float k = 1.-S(abs(uProg*2.-1.)*1.15), l = luma(c.rgb); c.rgb = mix(c.rgb, uColor*(.35+.9*l), min(1.,k*1.6)); return put(c, uColor, S(k*1.3-.3)); }`, { color: '#ff7a4d', dur: 0.8 });
t('dip', 'Soft dip', 'നേർത്ത ഇരുൾ', `
vec4 trans(vec2 uv){ float h = hill(); vec2 p = uv-.5; vec4 c = mix(A(p*(1.-.05*S(uProg))+.5), B(p*(1.-.05*(1.-S(uProg)))+.5), S((uProg-.3)/.4)); float v = length(P(uv)/dim())*1.4; return dim(c, 1.-h*(.62+.30*v)); }`, { dur: 0.8 });
t('light-blend', 'Light blend', 'വെളിച്ച ലയനം', `
vec4 trans(vec2 uv){ vec4 a = A(uv)*(1.-S((uProg-.32)/.68)), b = B(uv)*S(uProg/.68); vec4 c = 1.-(1.-a)*(1.-b); return vec4(c.rgb+a.rgb*b.rgb*.9, max(a.a+b.a,c.a)); }`, { dur: 0.8 });
t('bright-first', 'Bright first', 'വെളിച്ചം ആദ്യം', `
vec4 trans(vec2 uv){ vec4 a = A(uv), b = B(uv); float d = 1.-mix(luma(a.rgb),luma(b.rgb),.45), k = W(d, .38, S(uProg)); return lit(mix(a,b,k), vec3(1.,.93,.82)*k*(1.-k)*1.3); }`, { dur: 0.8 });
t('dark-first', 'Dark first', 'നിഴൽ ആദ്യം', `
vec4 trans(vec2 uv){ vec4 a = A(uv), b = B(uv); float k = W(mix(luma(a.rgb),luma(b.rgb),.45), .38, S(uProg)); return dim(mix(a,b,k), 1.-k*(1.-k)*1.6); }`, { dur: 0.8 });
t('blur-fade', 'Blur fade', 'മങ്ങി മാറൽ', `
vec4 trans(vec2 uv){ float h = hill(), k = S((uProg-.2)/.6), g = ign()*TAU; vec4 c = vec4(0.); for (int i=0;i<8;i++){ float r = sqrt((float(i)+.5)/8.)*.055*h, a = float(i)*2.39996+g; vec2 q = uv+vec2(cos(a),sin(a))*r/dim(); c += X(q, k); } return c/8.; }`, { dur: 0.7 });
t('grain-fade', 'Grain fade', 'തരിയിലൂടെ', `
vec4 trans(vec2 uv){ vec2 i = floor(P(uv)*220.); float n = hash(i)*.72+noise(P(uv)*5.)*.28, k = W(n, .14, S(uProg)); vec4 c = X(uv,k); return lit(c, vec3(.35)*k*(1.-k)*4.*(hash(i+7.)-.2)); }`, { dur: 0.8 });
t('zoom-fade', 'Gentle zoom', 'മൃദു സൂം', `
vec4 trans(vec2 uv){ float k = S(uProg); vec2 p = uv-.5; return mix(A(p/(1.+.22*k)+.5), B(p/(1.+.16*(k-1.)*-1.)+.5), S((uProg-.15)/.7)); }`, { dur: 0.8 });
t('grey-fade', 'Through grey', 'ചാരനിറത്തിലൂടെ', `
vec4 trans(vec2 uv){ vec4 c = X(uv, S((uProg-.28)/.44)); float g = S(sin(uProg*PI)*1.25)*step(uProg,.9999), l = luma(c.rgb); return vec4(mix(c.rgb, vec3(l*l*(3.-2.*l)), g), c.a); }`, { dur: 0.9 });

/** Shows a clip as a card: `q` is the place on the card (in short sides), `r` the corner radius. Alpha is 0 outside. */
const CARD = `
vec4 card(bool b, vec2 q, float r){ vec2 h = dim()*.5; float d = box(q,h-r)-r, a = smoothstep(px(),-px()*.5,d); vec2 u = clamp(U(q),0.,1.); vec4 c = b ? B(u) : A(u); return r>0. ? c*a : (inside(U(q)) ? c : vec4(0.)); }
vec4 over(vec4 u, vec4 o){ return o+u*(1.-o.a); }
float shade(vec2 q, float r, float s){ vec2 h = dim()*.5; return smoothstep(s,-s*.4,box(q,h-r)-r); } // soft shadow of such a card
vec4 wall(vec2 uv){ return vec4(mix(vec3(.105,.11,.13),vec3(.03,.032,.04),length(uv-.5)*1.3),1.); }
`;

cat = 'slide';
ways('push', 'Push', 'തള്ളൽ', `
vec4 trans(vec2 uv){ float p = Q(uProg); vec2 q = uv-D*p; vec4 c = inside(q) ? A(q) : B(q+D); float s = dot(uv,abs(D))-(D.x+D.y>0. ? p : 1.-p); return dim(c, 1.-.30*hill()*exp(-abs(s)*26.)); }`);
ways('cover', 'Cover', 'മൂടൽ', `
vec4 trans(vec2 uv){ float p = Q(uProg); vec2 q = uv-D*(p-1.); if (inside(q)&&p>0.) return B(q); float s = max(max(-q.x,q.x-1.),max(-q.y,q.y-1.)); return dim(A(uv-D*p*.28), 1.-.42*p-.45*exp(-s*16.)*S(p*5.)*(1.-p*.5)); }`);
ways('reveal', 'Reveal', 'അനാവരണം', `
vec4 trans(vec2 uv){ float p = Q(uProg); vec2 q = uv-D*p; if (inside(q)&&p<1.) return A(q); float s = max(max(-q.x,q.x-1.),max(-q.y,q.y-1.)), k = 1.-p; return dim(B(uv+D*k*.28), 1.-.42*k-.45*exp(-max(s,0.)*16.)*S(k*5.)*(1.-k*.5)); }`);
t('split-h', 'Split sideways', 'വശങ്ങളിലേക്ക്', `
vec4 trans(vec2 uv){ float p = Q(uProg), s = uv.x<.5 ? -1. : 1., e = abs(uv.x-.5)-p*.5; if (e>0.||p==0.) return A(vec2(uv.x-s*p*.5,uv.y)); vec4 b = B((uv-.5)*mix(.86,1.,p)+.5); return dim(b, mix(.45,1.,p)-.35*exp(e*30.)*(1.-p)); }`);
t('split-v', 'Split vertical', 'മുകളിലും താഴെയും', `
vec4 trans(vec2 uv){ float p = Q(uProg), s = uv.y<.5 ? -1. : 1., e = abs(uv.y-.5)-p*.5; if (e>0.||p==0.) return A(vec2(uv.x,uv.y-s*p*.5)); vec4 b = B((uv-.5)*mix(.86,1.,p)+.5); return dim(b, mix(.45,1.,p)-.35*exp(e*30.)*(1.-p)); }`);
t('join', 'Join', 'ഒന്നിക്കൽ', `
vec4 trans(vec2 uv){ float p = Q(uProg), s = uv.x<.5 ? -1. : 1., e = p*.5-(.5-abs(uv.x-.5)); if (e>=0.&&p>0.) return B(vec2(uv.x-s*(1.-p)*.5,uv.y)); return dim(A((uv-.5)*mix(1.,.86,p)+.5), 1.-.5*p-.4*exp(e*28.)*S(p*4.)); }`);
t('quarters', 'Four corners', 'നാല് മൂലകൾ', `
vec4 trans(vec2 uv){ float p = Q(uProg); vec2 s = vec2(uv.x<.5?-1.:1., uv.y<.5?-1.:1.), d = s.x*s.y>0. ? vec2(s.x,0.) : vec2(0.,s.y), q = uv-d*p*.5; bool in1 = (q.x-.5)*s.x>=0.&&(q.y-.5)*s.y>=0.; if (in1||p==0.) return A(q); float e = d.x!=0. ? abs(uv.x-.5)-p*.5 : abs(uv.y-.5)-p*.5; return dim(B((uv-.5)*mix(.84,1.,p)+.5), mix(.45,1.,p)-.35*exp(min(e,0.)*30.)*(1.-p)); }`);
t('strips', 'Strips', 'വരി മാറ്റം', `
vec4 trans(vec2 uv){ float n = max(4.,floor(6.*uRatio+3.)), i = floor(min(uv.x,.9999)*n), s = mod(i,2.)*2.-1., f = fract(uv.x*n), p = Q((uProg*1.45-.45*abs(i-(n-1.)*.5)/(n*.5))); vec2 q = vec2(uv.x,uv.y-s*p); vec4 c = inside(q) ? A(q) : B(q+vec2(0.,s)); float h = sin(p*PI); return dim(c, 1.-.35*h*exp(-min(f,1.-f)*22.)-.25*h*exp(-abs(uv.y-(s>0.?p:1.-p))*30.)); }`, { dur: 0.8 });
t('stairs', 'Stairs', 'പടികൾ', `
vec4 trans(vec2 uv){ float n = 7., i = floor(min(uv.y,.9999)*n), p = Q(uProg*1.6-.6*i/(n-1.)), f = fract(uv.y*n), h = sin(p*PI); vec2 q = vec2(uv.x+p,uv.y); return dim(inside(q) ? A(q) : B(q-vec2(1.,0.)), 1.-.30*h*exp(-f*14.)-.30*h*exp(-abs(uv.x-1.+p)*24.)); }`, { dur: 0.8 });
t('card-stack', 'Card stack', 'കാർഡ് അടുക്ക്', CARD + `
vec4 trans(vec2 uv){ vec2 p = P(uv), d = dim(); float a = S(uProg/.35), z = S((uProg-.65)/.35), m = Q((uProg-.18)/.64), r = .045*a*(1.-z), k = 1.-.24*a*(1.-z); vec4 c = wall(uv); vec2 qa = (p-vec2(0.,-.05*m))/(k*(1.-.10*m)), qb = (p-vec2(0.,(1.-m)*d.y*1.08))/k; vec4 A1 = card(false,qa,r); A1.rgb *= 1.-.55*m; c.rgb *= 1.-.5*shade(qa-vec2(0.,.03),r,.07)*a; c = over(c,A1); c.rgb *= 1.-.55*shade(qb-vec2(0.,-.012),r,.06)*step(.001,m); if (m>0.) c = over(c, card(true,qb,r)); return uProg>=1. ? B(uv) : c; }`, { dur: 0.9 });
t('swap', 'Swap', 'കൈമാറ്റം', CARD + `
vec4 trans(vec2 uv){ vec2 p = P(uv), d = dim(); float e = Q(uProg), h = hill(), x = sin(e*PI)*d.x*.44, r = .05*h; vec2 qa = (p-vec2(-x,0.))/(1.-.34*h-.22*e*(1.-e)*2.), qb = (p-vec2(x,0.))/(1.-.34*h); bool top = uProg>.5; vec4 c = wall(uv), a = card(false,qa,r), b = card(true,qb,r); a.rgb *= 1.-.55*S(uProg*1.6-.5)*h; b.rgb *= 1.-.6*S(1.1-uProg*1.6)*h; vec2 q1 = top ? qa : qb, q2 = top ? qb : qa; vec4 c1 = top ? a : b, c2 = top ? b : a; if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); c = over(c,c1); c.rgb *= 1.-.55*shade(q2-vec2(0.,.02),r,.08)*h; return over(c,c2); }`, { dur: 0.9 });
t('gallery', 'Gallery', 'ചിത്രശാല', CARD + `
vec4 trans(vec2 uv){ vec2 p = P(uv), d = dim(); float z = S(uProg/.4)*S((1.-uProg)/.4), k = 1.-.38*z, m = Q((uProg-.16)/.68), g = d.x+.07; vec2 q = p/k+vec2(m*g,0.); float i = clamp(floor(q.x/g+.5),-1.,2.); vec2 c0 = q-vec2(i*g,0.); float r = .03*z; bool b = i>.5; vec4 c = wall(uv); c.rgb = mix(c.rgb, vec3(.86,.83,.78)*(1.-.35*length(uv-vec2(.5,.35))), .9); c.rgb *= 1.-.45*shade(c0-vec2(.006,.022),r,.045)*z; vec4 o = card(b,c0,r); if (i<-.5||i>1.5) o.rgb *= .9; if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); return over(c,o); }`, { dur: 1 });
t('reel', 'Picture reel', 'ചിത്രച്ചുരുൾ', `
vec4 trans(vec2 uv){ float e = Q(uProg)*4., v = hill()*.36, j = ign(); vec4 c = vec4(0.); for (int i=0;i<12;i++){ float y = uv.y-e+v*((float(i)+j)/12.-.5)+4., f = floor(y); vec2 q = vec2(uv.x,y-f); bool a = mod(f,2.)<1.; c += (a&&f>=2.||f>=4.) ? A(q) : B(q); } return c/12.; }`, { dur: 0.8 });
t('drop-in', 'Drop in', 'വീഴ്ച', `
float bo(float x){ x = sat(x); if (x<.40) { x /= .40; return x*x; } if (x<.72) { x = (x-.56)/.16; return 1.-.115*(1.-x*x); } if (x<.91) { x = (x-.815)/.095; return 1.-.030*(1.-x*x); } x = (x-.955)/.045; return 1.-.007*(1.-x*x); }
vec4 trans(vec2 uv){ float p = bo(uProg), y = uv.y+1.-p; if (y<=1.&&p>0.) return B(vec2(uv.x,y)); return dim(A(vec2(uv.x,uv.y)), (1.-.45*p)*(1.-.45*exp(-(y-1.)*18.)*S(p*6.))); }`, { dur: 0.9 });

/** Camera moves blur along the way they travel: every tap looks at a slightly different moment and picks the clip that is there. */
cat = 'camera';
ways('whip', 'Whip', 'വിപ്പ്', `
vec4 trans(vec2 uv){ float h = hill(), p = Q(uProg)*2., v = h*.46, j = ign(); vec2 o = (uv-.5)*(1.-.10*h)+.5; vec4 c = vec4(0.);
  for (int i=0;i<14;i++){ vec2 q = o-D*(p+v*((float(i)+j)/14.-.5)); c += dot(q-.5,-D)<1. ? Am(q) : Bm(q+D*2.); } return c/14.; }`);
t('whip-bounce', 'Whip bounce', 'വിപ്പ് ബൗൺസ്', `
float at(float x){ float u = sat((x-.56)/.44); return 2.*Q(x*1.5)+.17*sin(u*TAU)*(1.-u)*(1.-u); } // goes past the new clip and comes back
vec4 trans(vec2 uv){ float p = at(uProg), v = (at(uProg+.03)-at(uProg-.03))*.75, j = ign(); if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec4 c = vec4(0.); for (int i=0;i<14;i++){ float x = uv.x+p+v*((float(i)+j)/14.-.5); c += x<1.5 ? Am(vec2(x,uv.y)) : Bm(vec2(x-2.,uv.y)); } return c/14.; }`, { dur: 0.7 });
t('whip-corner', 'Whip corner', 'വിപ്പ് കോണിലേക്ക്', `
vec4 trans(vec2 uv){ float h = hill(), p = Q(uProg)*2., v = h*.40, j = ign(); vec4 c = vec4(0.); for (int i=0;i<14;i++){ vec2 q = uv+p+v*((float(i)+j)/14.-.5); c += q.x+q.y<3. ? Am(q) : Bm(q-2.); } return c/14.; }`);
t('zoom-in', 'Zoom in', 'സൂം ഇൻ', `
vec4 trans(vec2 uv){ float e = Q(uProg)*2., v = hill()*.55, j = ign(); vec4 c = vec4(0.); for (int i=0;i<14;i++){ float x = e+v*((float(i)+j)/14.-.5); vec2 p = uv-.5; c += x<1. ? Am(p*exp2(-x*1.35)+.5) : Bm(p*exp2((2.-x)*1.35)+.5); } return c/14.; }`);
t('zoom-out', 'Zoom out', 'സൂം ഔട്ട്', `
vec4 trans(vec2 uv){ float e = Q(uProg)*2., v = hill()*.55, j = ign(); vec4 c = vec4(0.); for (int i=0;i<14;i++){ float x = e+v*((float(i)+j)/14.-.5); vec2 p = uv-.5; c += x<1. ? Am(p*exp2(x*1.35)+.5) : Bm(p*exp2((x-2.)*1.35)+.5); } return c/14.; }`);
t('rush-zoom', 'Rush zoom', 'അതിവേഗ സൂം', `
vec4 trans(vec2 uv){ float e = Q(uProg)*2., h = hill(), v = h*1.5, j = ign(), f = floor(uProg*22.); vec2 s = (hash2(vec2(f,4.))-.5)*.045*h, p = uv-.5+s; vec3 c = vec3(0.), w = vec3(0.); float a = 0.;
  for (int i=0;i<16;i++){ float g = (float(i)+j)/16., x = e+v*(g-.5); vec3 k = mix(vec3(1.), max(vec3(0.),1.-abs(g*2.-vec3(1.65,1.,.35))*1.25), h); vec4 z = x<1. ? Am(p*exp2(-x*2.4)+.5) : Bm(p*exp2((2.-x)*1.5)+.5); c += z.rgb*k; w += k; a += z.a; } return vec4(c/w*(1.+.35*h*h), a/16.); }`, { dur: 0.5 });
t('spin', 'Spin', 'കറക്കം', `
vec4 trans(vec2 uv){ float e = Q(uProg)*2., h = hill(), v = h*.30, j = ign(); vec2 p = P(uv)*(1.-.30*h); vec4 c = vec4(0.); for (int i=0;i<14;i++){ float x = e+v*((float(i)+j)/14.-.5); vec2 q = rot((x<1.?x:x-2.)*PI*.5)*p; c += x<1. ? Am(U(q)) : Bm(U(q)); } return c/14.; }`, { dur: 0.7 });
t('spin-zoom', 'Spin zoom', 'കറങ്ങും സൂം', `
vec4 trans(vec2 uv){ float e = Q(uProg)*2., h = hill(), v = h*.42, j = ign(); vec2 p = P(uv); vec4 c = vec4(0.); for (int i=0;i<14;i++){ float x = e+v*((float(i)+j)/14.-.5), y = x<1. ? x : x-2.; vec2 q = rot(-y*1.9)*p*exp2(-y*1.3); c += x<1. ? Am(U(q)) : Bm(U(q)); } return c/14.; }`, { dur: 0.7 });
t('wheel', 'Wheel turn', 'ചക്രം', `
vec4 trans(vec2 uv){ float e = Q(uProg), v = hill()*.16, j = ign(); vec2 o = vec2(0.,dim().y*.5+.95), p = P(uv)-o; float th = 2.*atan(dim().x*.52,o.y-dim().y*.5); vec4 c = vec4(0.); for (int i=0;i<12;i++){ float x = e+v*((float(i)+j)/12.-.5); vec2 q = rot(x*th)*p, r = rot((x-1.)*th)*p; c += atan(q.x,-q.y)<th*.5 ? Am(U(q+o)) : Bm(U(r+o)); } return c/12.; }`, { dur: 0.7 });
t('swoop', 'Swoop', 'ചാഞ്ഞുവീശൽ', `
vec4 trans(vec2 uv){ float e = Q(uProg)*2., h = hill(), v = h*.42, j = ign(); vec4 c = vec4(0.); for (int i=0;i<14;i++){ float x = e+v*((float(i)+j)/14.-.5), y = x<1. ? x : x-2., s = sin(sat(x*.5)*PI); vec2 q = U(rot(y*.95)*P(uv)*(1.-.18*s))+vec2(y,-y*y*.30*sign(y)); c += x<1. ? Am(q) : Bm(q); } return c/14.; }`, { dur: 0.7 });
t('shake-cut', 'Shake cut', 'കുലുക്കം', `
vec4 trans(vec2 uv){ float h = hill(), a = exp(-abs(uProg-.5)*6.5)*S(h*3.), x = uProg*17., f = floor(x), u = S(fract(x)), j = ign(); vec2 r0 = hash2(vec2(f,3.))-.5, r1 = hash2(vec2(f+1.,3.))-.5, s = mix(r0,r1,u)*.17*a, d = (r1-r0)*.10*a; float w = (hash1(floor(x))-.5)*.14*a; vec2 p = U(rot(w)*P(uv)*(1.-.14*a)); vec4 c = vec4(0.); for (int i=0;i<10;i++){ vec2 q = p+s+d*((float(i)+j)/10.-.5); c += uProg<.5 ? Am(q) : Bm(q); } return c/10.; }`);
t('walk-in', 'Walk in', 'അകത്തേക്ക്', `
vec4 trans(vec2 uv){ float e = easeIO(uProg), h = hill(), j = ign(); vec2 p = uv-.5; float r = length(P(uv))/length(dim()*.5), k = W(r, .55, S(uProg*1.05-.05)); if (uProg>=1.) k = 1.; vec4 a = vec4(0.); for (int i=0;i<10;i++) a += Am(p*exp2(-1.9*e-.35*h*((float(i)+j)/10.-.5)*r*2.)+.5); a /= 10.; vec4 b = B(p*mix(1.30,1.,S(uProg))+.5); return mix(dim(a,1.-.35*k), b, k); }`, { dur: 0.8 });
t('focus-pull', 'Focus pull', 'ഫോക്കസ് മാറ്റം', `
vec4 trans(vec2 uv){ float h = hill(), R = .058*h, g = ign()*TAU, m = S((uProg-.36)/.28); vec4 c = vec4(0.); float w = 0.; for (int i=0;i<16;i++){ float r = sqrt((float(i)+.5)/16.)*R, a = float(i)*2.39996+g; vec2 q = (uv-.5)*(1.-.05*h)+.5+vec2(cos(a),sin(a))*r/dim(); vec4 z = fract(float(i)*.618+.31+ign())>=m ? Am(q) : Bm(q); float k = 1.+5.*h*pow(luma(z.rgb),4.); c += z*k; w += k; } return c/w; }`, { dur: 0.8 });
t('punch-in', 'Punch in', 'പഞ്ച് സൂം', `
vec4 trans(vec2 uv){ float t = uProg, a = .22*S((t-.10)/.08)+.45*S((t-.34)/.09), v = .30*(exp(-pow((t-.14)*26.,2.))+1.4*exp(-pow((t-.39)*24.,2.)))+.55*exp(-max(t-.5,0.)*16.)*step(.5,t), b = -.62*exp(-(t-.5)*13.)*cos((t-.5)*24.)*(1.-S((t-.8)/.2)), j = ign(), x = t<.5 ? a : -b; vec2 p = uv-.5; v *= S(t*20.); vec4 c = vec4(0.); for (int i=0;i<12;i++){ float s = exp2(-(x+v*((float(i)+j)/12.-.5))); c += t<.5 ? Am(p*s+.5) : Bm(p*s+.5); } return c/12.; }`, { dur: 0.7 });
t('lens-zoom', 'Lens zoom', 'ലെൻസ് സൂം', `
vec4 trans(vec2 uv){ float e = Q(uProg)*2., h = hill(), v = h*.34, j = ign(); vec2 p = uv-.5; float r2 = dot(p,p)*2.; vec4 c = vec4(0.); for (int i=0;i<12;i++){ float x = e+v*((float(i)+j)/12.-.5), y = x<1. ? x : 2.-x; y = max(y,0.); float k = 1.+y*(1.9*r2-.95+.25*y); c += x<1. ? Am(p*k+.5) : Bm(p*(1.+y*(2.6*r2-.10))+.5); } return c/12.; }`, { dur: 0.7 });
t('fly-over', 'Fly over', 'മുകളിലൂടെ', `
vec4 trans(vec2 uv){ float e = Q(uProg)*2., h = hill(), v = h*.34, j = ign(); vec4 c = vec4(0.); for (int i=0;i<14;i++){ float x = e+v*((float(i)+j)/14.-.5); vec2 p = uv-vec2(.5,1.); float w = 1.+h*.95*p.y; p.x *= w; p.y = p.y*mix(1.,w,.6); vec2 q = p+vec2(.5,1.)-vec2(0.,x); c += x+(1.-uv.y)<1.5 ? Am(q) : Bm(q+vec2(0.,2.)); } return dim(c/14., 1.-.12*h); }`, { dur: 0.8 });

/** Shapes for openings, centred and about 1 unit big; negative inside. */
const SHAPE = `
float heart(vec2 p){ p = vec2(abs(p.x),.56-p.y); if (p.y+p.x>1.) return length(p-vec2(.25,.75))-.35355; vec2 a = p-vec2(0.,1.), b = p-.5*max(p.x+p.y,0.); return sqrt(min(dot(a,a),dot(b,b)))*sign(p.x-p.y); }
float star(vec2 p, float r){ float s = TAU/5., a = abs(mod(atan(p.x,-p.y)+s*.5,s)-s*.5); vec2 q = length(p)*vec2(cos(a),sin(a))-vec2(r,0.), e = .46*r*vec2(.809,.5878)-vec2(r,0.); return (e.y*q.x-e.x*q.y)/length(e); }
float ends(){ return S(uProg*9.)*S((1.-uProg)*9.); }
// the new clip inside a shape at distance d, with a rim and a shadow
vec4 hole(vec4 a, vec4 b, float d, float w){ float k = uProg<=0. ? 0. : uProg>=1. ? 1. : smoothstep(px(),-px(),d); a.rgb *= 1.-.45*ends()*exp(-max(d,0.)*14.); return put(mix(a,b,k), uColor, smoothstep(w+px(),w-px(),abs(d))*ends()*step(.0001,w)); }
`;

cat = 'wipe';
ways('wipe', 'Wipe', 'തുടയ്ക്കൽ', `
vec4 trans(vec2 uv){ float d = dot(uv-.5,D)+.5, p = Q(uProg), k = W(d,.05,p); return dim(X(uv,k), 1.-.35*hill()*exp(-abs(d-p*1.05+.025)*20.)*(1.-k)); }`);
t('wipe-corner', 'Corner wipe', 'കോണിൽ നിന്ന്', `
vec4 trans(vec2 uv){ float d = (uv.x+uv.y)*.5, p = Q(uProg), k = W(d,.04,p); return dim(X(uv,k), 1.-.35*hill()*exp(-abs(d-p*1.04)*22.)*(1.-k)); }`);
t('soft-wipe', 'Soft wipe', 'മൃദു തുടയ്ക്കൽ', `
vec4 trans(vec2 uv){ float d = uv.x+.05*(noise(P(uv)*3.)-.5)*2.; return X(uv, W(sat(d*.9+.05), .75, S(uProg))); }`, { dur: 0.8 });
t('clock', 'Clock', 'ഘടികാരം', SHAPE + `
vec4 trans(vec2 uv){ vec2 p = P(uv); float a = fract(atan(p.x,-p.y)/TAU+1.), q = S(uProg), r = length(p), w = .0022/max(r,.02), k = uProg<=0. ? 0. : uProg>=1. ? 1. : 1.-smoothstep(-w,w,a-q); vec4 c = mix(dim(A(uv), 1.-.4*ends()*exp(-max(a-q,0.)*18.)), B(uv), k); float h = min(abs(a-q),1.-abs(a-q))*TAU*r; return put(c, uColor, (smoothstep(.0055,.003,h)+smoothstep(.014,.011,r))*ends()); }`, { dur: 0.8 });
t('fan', 'Hand fan', 'വിശറി', SHAPE + `
vec4 trans(vec2 uv){ vec2 p = P(uv)-vec2(0.,dim().y*.5+.10); float r = length(p), a = 1.-atan(-p.y,p.x)/PI, q = S(uProg)*1.42, n = 26., f = fract(a*n), R = length(vec2(dim().x*.5,dim().y+.1)), k = uProg<=0. ? 0. : uProg>=1. ? 1. : smoothstep(.003,-.003,a-q+.40), on = smoothstep(.003,-.003,a-q)*(1.-k); // a painted fan opens from the left, sweeps across and leaves the new clip behind it
  vec4 c = mix(dim(A(uv), 1.-.5*ends()*exp(-max(a-q,0.)*16.)), dim(B(uv), 1.-.5*ends()*exp(min(a-q+.40,0.)*16.)), k); float fold = abs(f-.5)*2., e = r/R; vec3 g = uColor*(.62+.45*fold)*(.80+.30*e); g = mix(g, vec3(1.,.80,.36)*(.7+.4*fold), smoothstep(.012,.008,abs(e-.86))+smoothstep(.007,.004,abs(e-.82))); vec2 z = vec2((fract(a*n*.5)-.5)*2./n*PI*r,r-R*.62); float an = atan(z.y,z.x), fl = length(z)-.055*(.6+.4*cos(an*5.)); g = mix(g, vec3(1.,.93,.78), smoothstep(.004,-.004,fl)*.9); g = mix(g, uColor*.4, smoothstep(.014,.011,length(z))); g = mix(g, vec3(.30,.17,.08), smoothstep(.10,.07,f*(1.-f)*4.)*step(e,.86)); return put(c, g, on*step(.0001,ends())); }`, { dur: 0.9, color: '#c8342f' });
t('circle-open', 'Circle open', 'വൃത്തം തുറക്കൽ', SHAPE + `
vec4 trans(vec2 uv){ vec2 p = P(uv); float e = S(uProg), R = length(dim()*.5)*1.03*e; return hole(A(uv), B((uv-.5)*mix(.84,1.,e)+.5), length(p)-R, .006); }`, { dur: 0.7 });
t('circle-close', 'Circle close', 'വൃത്തം അടയ്ക്കൽ', SHAPE + `
vec4 trans(vec2 uv){ vec2 p = P(uv); float e = S(uProg), R = length(dim()*.5)*1.03*(1.-e), k = uProg<=0. ? 0. : uProg>=1. ? 1. : smoothstep(-px(),px(),length(p)-R); vec4 b = dim(B(uv), 1.-.5*ends()*exp(-max(length(p)-R,0.)*13.)); return put(mix(A((uv-.5)*mix(1.,.84,e)+.5), b, k), uColor, smoothstep(.006+px(),.006-px(),abs(length(p)-R))*ends()); }`, { dur: 0.7 });
t('heart-open', 'Heart open', 'ഹൃദയം', SHAPE + `
vec4 trans(vec2 uv){ vec2 p = P(uv); float e = uProg*uProg*(1.2-.2*uProg), b = 1.+.10*sin(uProg*26.)*exp(-uProg*5.), R = max(e*3.4*length(dim()*.5)*b,1e-4); R += .24*S(uProg*7.)*(1.-e)*b; return hole(A(uv), B((uv-.5)*mix(.86,1.,e)+.5), heart(p/R)*R, .009); }`, { dur: 0.9, color: '#ff6a8c' });
t('star-open', 'Star open', 'നക്ഷത്രം', SHAPE + `
vec4 trans(vec2 uv){ vec2 p = P(uv); float e = uProg*uProg*(1.2-.2*uProg), R = e*2.6*length(dim()*.5)+.18*S(uProg*7.)*(1.-e); return hole(A(uv), B((uv-.5)*mix(.86,1.,e)+.5), star(rot((1.-S(uProg*1.2))*1.6)*p, max(R,1e-4)), .008); }`, { dur: 0.8, color: '#ffd23f' });
t('diamond-open', 'Diamond', 'വജ്രം', SHAPE + `
vec4 trans(vec2 uv){ vec2 p = abs(P(uv)); float e = S(uProg), m = (dim().x+dim().y)*.5*1.02, d = (p.x+p.y-e*m)*.7071, d2 = (p.x+p.y-(S(uProg*1.25))*m*1.1)*.7071; vec4 c = hole(A(uv), B((uv-.5)*mix(.86,1.,e)+.5), d, .005); return put(c, uColor, smoothstep(.003+px(),.003-px(),abs(d2))*ends()*.8); }`, { dur: 0.7 });
t('blinds-h', 'Blinds', 'ജനൽത്തട്ടി', `
vec4 trans(vec2 uv){ float n = max(5.,floor(dim().y*5.+.5)), y = uv.y*n, f = fract(y), p = uProg*1.35-.35*floor(min(y,n-.001))/(n-1.), k = W(f,.04,S(p)); return dim(X(uv,k), 1.-.45*sin(sat(p)*PI)*(k>.5 ? exp(-(S(p)-f)*7.) : .35)); }`, { dur: 0.7 });
t('blinds-v', 'Vertical blinds', 'കുത്തനെ തട്ടി', `
vec4 trans(vec2 uv){ float n = max(5.,floor(dim().x*7.+.5)), x = uv.x*n, f = fract(x), p = uProg*1.35-.35*floor(min(x,n-.001))/(n-1.), k = W(f,.04,S(p)); return dim(X(uv,k), 1.-.45*sin(sat(p)*PI)*(k>.5 ? exp(-(S(p)-f)*7.) : .35)); }`, { dur: 0.7 });
t('curtain-open', 'Middle out', 'നടുവിൽ നിന്ന്', `
vec4 trans(vec2 uv){ float d = abs(uv.x-.5)*2., p = Q(uProg), k = W(d,.03,p); return dim(X(uv,k), 1.-.4*hill()*exp(-max(d-p,0.)*14.)*(1.-k)); }`);
t('curtain-close', 'Middle in', 'നടുവിലേക്ക്', `
vec4 trans(vec2 uv){ float d = 1.-abs(uv.y-.5)*2., p = Q(uProg), k = W(d,.03,p); return dim(X(uv,k), 1.-.4*hill()*exp(-max(d-p,0.)*14.)*(1.-k)); }`);
t('checker', 'Checkers', 'ചതുരംഗം', `
vec4 trans(vec2 uv){ vec2 n = floor(dim()*5.+.5), g = uv*n, i = floor(min(g,n-.001)), f = g-i; float o = mod(i.x+i.y,2.), p = uProg*2.-o, k = W(f.x,.05,S(p)); return dim(X(uv,k), 1.-.35*sin(sat(p)*PI)*(1.-k)*exp(-max(f.x-S(p),0.)*7.)); }`, { dur: 0.8 });
t('stripes', 'Slanted stripes', 'ചരിഞ്ഞ വരകൾ', `
vec4 trans(vec2 uv){ vec2 p = P(uv); float x = dot(p,vec2(.7071)), m = dot(dim()*.5,vec2(.7071)), u = (x/m*.5+.5), f = fract(x*8.), q = uProg*1.7-.7*u, k = W(f,.05,S(q)); return dim(X(uv,k), 1.-.35*sin(sat(q)*PI)*(1.-k)*exp(-max(f-S(q),0.)*6.)); }`, { dur: 0.7 });
t('zigzag', 'Zigzag', 'വളവുതിരിവ്', SHAPE + `
vec4 trans(vec2 uv){ vec2 p = P(uv); float z = abs(fract(p.y*4.)-.5)*.20, L = dim().x+.24, x = p.x+dim().x*.5+z, q = Q(uProg)*L, d = (x-q)*.78, k = uProg<=0. ? 0. : uProg>=1. ? 1. : smoothstep(px(),-px(),d); vec4 c = mix(dim(A(uv),1.-.4*ends()*exp(-max(d,0.)*16.)), B(uv), k); return put(c, uColor, (smoothstep(.007+px(),.007-px(),abs(d))+.55*smoothstep(.0035+px(),.0035-px(),abs(d-.030)))*ends()); }`);
t('wave-wipe', 'Wave wipe', 'തിരമാല', SHAPE + `
vec4 trans(vec2 uv){ vec2 p = P(uv); vec4 c = A(uv); float H = dim().y+.60, y = dim().y*.5-p.y; for (int i=0;i<3;i++){ float I = float(i), q = i==2 ? Q((uProg-.10)/.90) : Q((uProg-.05*I)/.86); float d = y-(q*H-.14)-.055*sin(p.x*6.+uProg*9.+I*1.7)-.022*sin(p.x*14.-uProg*12.+I); if (uProg>0.&&i<2) c = put(c, uColor*(i==0?vec3(.55,.85,1.):vec3(1.)), smoothstep(px(),-px(),d)); if (i==2&&uProg>0.) c = mix(dim(c,1.-.25*exp(-max(d,0.)*20.)*ends()), B(uv), uProg>=1. ? 1. : smoothstep(px(),-px(),d)); } return c; }`, { dur: 0.9, color: '#3fc1d8' });
t('cross-open', 'Plus open', 'പ്ലസ് തുറക്കൽ', SHAPE + `
vec4 trans(vec2 uv){ vec2 p = abs(P(uv)), h = dim()*.5*1.02; float e = S(uProg), d = min(p.x-h.x*e, p.y-h.y*e); return hole(A(uv), B(uv), d, .0045); }`, { dur: 0.7 });
t('line-wipe', 'Light line', 'വെളിച്ചരേഖ', `
vec4 trans(vec2 uv){ float d = uv.x+(uv.y-.5)*.22, p = Q(uProg)*1.44-.22, x = (d-p)*dim().x, k = uProg<=0. ? 0. : uProg>=1. ? 1. : smoothstep(px(),-px(),x); vec4 c = X(uv,k); float e = S(uProg*10.)*S((1.-uProg)*10.); return lit(c, (uColor*(.010/(abs(x)+.006)+.5*exp(-abs(x)*9.))+smoothstep(.006,.001,abs(x))*2.)*e*(.8+.2*sin(uv.y*50.+uProg*60.))); }`, { color: '#49d3ff', dur: 0.7 });
t('spiral', 'Spiral', 'ചുഴി', `
vec4 trans(vec2 uv){ vec2 p = P(uv); float n = 4., r = length(p)/length(dim()*.5)*n, a = fract(atan(p.y,p.x)/TAU+1.), f = fract(r-a), d = (floor(r-a)+1.+a)/(n+1.), e = mix(uProg,S(uProg),.5), k = W(sat(d),.010,e), in1 = W(sat(d-1./(n+1.)),.010,e); return dim(X(uv,k), 1.-.50*exp(-f*5.)*in1*(1.-k)-.22*exp(-(1.-f)*14.)*k*(1.-W(sat(d+1./(n+1.)),.010,e))); } // a strip unrolls from the middle and drops a shadow on the ring outside it`, { dur: 1 });
t('colour-bands', 'Colour bands', 'നിറവരകൾ', `
vec4 trans(vec2 uv){ float d = (uv.x*1.2+(1.-uv.y)*.55)/1.75; vec4 c = A(uv); for (int i=0;i<4;i++){ float I = float(i), k = W(d,.004,Q((uProg-.085*I)/.745)); if (uProg<=0.) k = 0.; vec3 g = i==0 ? vec3(1.,.36,.33) : i==1 ? vec3(1.,.79,.24) : vec3(.10,.72,.70); c = i<3 ? put(c,g,k) : mix(c,B(uv),k); } return c; }`, { dur: 0.8 });
t('triangles', 'Triangles', 'ത്രികോണങ്ങൾ', `
vec4 trans(vec2 uv){ vec2 g = P(uv)*5., i = floor(g), f = g-i; float s = mod(i.x+i.y,2.); if (s>.5) f.x = 1.-f.x; float t = step(1.,f.x+f.y); vec2 c = i+vec2(.5)+(t-.5)*vec2(s>.5?-.34:.34,.34); float u = dot(U(c/5.),vec2(.5)), q = uProg*1.75-.62*sat(u)-.13*hash(i+t*7.), m = t>.5 ? min(1.-f.x,1.-f.y) : min(f.x,f.y); m = min(m, abs(f.x+f.y-1.)*.7071)/.293; float k = W(1.-sat(m),.12,S(q)); return lit(X(uv,k), vec3(.35)*k*(1.-k)*2.); }`, { dur: 0.8 });
t('aperture', 'Camera shutter', 'ക്യാമറ ഷട്ടർ', `
vec4 trans(vec2 uv){ vec2 p = P(uv); float m = length(dim()*.5)*1.08, c0 = abs(uProg*2.-1.), R = m*S(c0*1.12)*1.02, th = (1.-S(c0))*1.1, s = TAU/7., a = atan(p.y,p.x)+th, i = floor(a/s+.5), b = a-i*s; float d = length(p)*cos(b)-R, y = length(p)*sin(b); vec4 c = uProg<.5 ? A(uv) : B(uv); vec2 q = rot(.62)*vec2(max(d,0.),y+R*.48); float g = .11+.05*cos(i*2.1+.6)+.10*smoothstep(.0,.35,d)+.18*smoothstep(.010,.0,abs(d))+.10*exp(-abs(q.y)*24.); if (abs(uProg-.5)>.4999) return c; return put(c, vec3(g*.96,g,g*1.06), smoothstep(-px(),px(),d)); }`, { dur: 0.7 });

/** Real perspective: `plane` looks through the place `p` on the screen at a flat picture with centre `c` and unit axes `x` and `y`, and gives the place on it and how far it is (0 = not there). The screen itself is at z = 0 and z grows away from the viewer. */
const SPACE = `
const float EYE = 2.3;
vec3 plane(vec2 p, vec3 c, vec3 x, vec3 y){ vec3 d = vec3(p,EYE), n = cross(x,y); float k = dot(d,n); if (abs(k)<1e-5) return vec3(0.); float t = (dot(c,n)+EYE*n.z)/k; vec3 h = d*t-vec3(0.,0.,EYE)-c; return vec3(dot(h,x),dot(h,y),max(t,0.)); }
float edge(vec2 q, vec2 h){ vec2 d = h-abs(q); return sat(min(d.x,d.y)/px()+.5); }
vec4 face(bool b, vec3 h){ float a = h.z>0. ? edge(h.xy,dim()*.5) : 0.; if (a<=0.) return vec4(0.); vec2 u = clamp(U(h.xy),0.,1.); return (b ? B(u) : A(u))*a; }
vec4 over(vec4 u, vec4 o){ return o+u*(1.-o.a); }
vec4 dark(vec2 uv){ return vec4(vec3(.055,.058,.070)*(1.25-length(uv-vec2(.5,.45))*1.2),1.); }
`;

cat = '3d';
const box3 = (sign: string) => SPACE + `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv), ax = abs(D); float an = Q(uProg)*PI*.5, s = sin(an), k = cos(an), w = dot(dim(),ax)*.5, g = D.x+D.y; vec3 F = vec3(D,0.), Z = vec3(0.,0.,${sign}1.), X = vec3(ax,0.), O = vec3(ax.y,ax.x,0.), m = Z*-w+vec3(0.,0.,${sign === '-' ? '.42' : '.10'}*w*sin(an*2.));
  vec3 na = F*s+Z*k, nb = Z*s-F*k, xa = X*k-Z*s*g, xb = X*s+Z*k*g; vec3 ca = m+na*w, cb = m+nb*w; vec3 ha = D.x!=0. ? plane(p,ca,xa,vec3(0.,1.,0.)) : plane(p,ca,vec3(1.,0.,0.),xa), hb = D.x!=0. ? plane(p,cb,xb,vec3(0.,1.,0.)) : plane(p,cb,vec3(1.,0.,0.),xb); vec4 a = face(false,ha), b = face(true,hb), c = dark(uv); a.rgb *= mix(1.,.38,s*s); b.rgb *= mix(1.,.38,k*k);
  return (a.a>0.&&b.a>0. ? ${sign === '-' ? 'ha.z<hb.z' : 'ha.z>hb.z'} : false) ? over(over(c,b),a) : over(over(c,a),b); }`;
ways('cube', 'Cube', 'ക്യൂബ്', box3('-'), { dur: 0.8 });
t('room-turn', 'Room turn', 'മുറി തിരിയൽ', 'const vec2 D = vec2(-1.,0.);' + box3(''), { dur: 0.8 });
const flip = (x: string, y: string) => SPACE + `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); float an = Q(uProg)*PI, h = sin(an); bool b = an>PI*.5; if (b) an -= PI; float k = cos(an), s = sin(an); vec3 q = plane(P(uv), vec3(0.,0.,.75*h), ${x}, ${y}); vec4 f = face(b,q); f.rgb = f.rgb*(1.-.45*h)+f.a*.22*exp(-pow((q.x+q.y+.3)*3.-(uProg-.5)*9.,2.))*h; return over(dark(uv), f); }`;
t('flip-side', 'Flip sideways', 'മറിച്ചിടൽ', flip('vec3(k,0.,-s)', 'vec3(0.,1.,0.)'), { dur: 0.7 });
t('flip-over', 'Flip over', 'തലകീഴായി മറിയൽ', flip('vec3(1.,0.,0.)', 'vec3(0.,k,-s)'), { dur: 0.7 });
t('doors', 'Open doors', 'വാതിൽ', SPACE + `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv), h = dim()*.5; float e = Q(uProg), an = e*(PI*.5+atan(h.x,EYE)+.03), k = cos(an), s = sin(an); vec3 hb = plane(p, vec3(0.,0.,1.1*(1.-e)), vec3(1.,0.,0.), vec3(0.,1.,0.)); vec4 b = face(true,hb), c = dark(uv); b.rgb *= mix(.35,1.,e); c = over(c,b); // the old clip is a pair of doors that swing away from the viewer
  for (int i=0;i<2;i++){ float g = i==0 ? 1. : -1.; vec3 q = plane(p, vec3(-g*h.x,0.,0.), vec3(k*g,0.,s), vec3(0.,1.,0.)); float x = q.x, a = q.z>0. ? edge(vec2(x-h.x*.5,q.y),vec2(h.x*.5,h.y)) : 0.; vec2 u = vec2(i==0 ? -h.x+x : h.x-x, q.y); vec4 d = A(clamp(U(u),0.,1.)); d.rgb *= mix(1.,.40,s)*(1.-.35*s*x/h.x); c = over(c, d*a); } return c; }`, { dur: 0.9 });
t('book', 'Book page', 'പുസ്തകത്താൾ', SPACE + `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv), h = dim()*.5; float an = Q(uProg)*PI, k = cos(an), s = sin(an); vec4 c = p.x<0. ? A(uv) : B(uv); c.rgb *= p.x<0. ? 1.-.5*s*S(uProg*2.-.8)*exp(p.x*2.) : 1.-(.62*(1.-uProg)+.1)*exp(-p.x*2.2*(1.+uProg))*S((1.-uProg)*4.); vec3 q = plane(p, vec3(0.), vec3(k,0.,-s), vec3(0.,1.,0.)); float a = q.z>0. ? edge(vec2(q.x-h.x*.5,q.y),vec2(h.x*.5,h.y)) : 0.; if (a<=0.) return c; vec4 f = k>0. ? A(clamp(U(q.xy),0.,1.)) : B(clamp(U(vec2(-q.x,q.y)),0.,1.)); f.rgb *= k>0. ? 1.-.42*s : 1.-.30*s; f.rgb *= 1.-.30*s*exp(-q.x*9.); return over(c,f*a); }`, { dur: 0.9 });
t('fold-up', 'Paper folds', 'മടക്കുകൾ', SPACE + `
vec4 trans(vec2 uv){ float e = Q(uProg), W1 = 1.-e, n = 8., x = uv.x/max(W1,1e-3); vec4 b = B(uv); if (uProg<=0.) return A(uv); if (x>1.||uProg>=1.) return dim(b, 1.-.5*(1.-e)*exp(-(uv.x-W1)*9.)*S(uProg*8.)); float f = fract(x*n), g = mod(floor(x*n),2.), z = g>.5 ? 1.-f : f, t = sqrt(max(1.-W1*W1,0.)); vec2 q = vec2(x,(uv.y-.5)*(1.+.13*t*(z-.35))+.5); if (!inside(q)) return dim(b,.5); return dim(A(q), 1.-t*(g>.5 ? .50 : .10)-.25*t*(1.-z)); }`, { dur: 0.8 });
t('page-curl', 'Page curl', 'താൾ മറിക്കൽ', SPACE + `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv), h = dim()*.5, n = normalize(vec2(1.,mix(.62,.12,uProg))); float L = dot(h,n), r = .13, x0 = mix(L+.02, -L-r-.10, mix(uProg,S(uProg),.6)), d = dot(p,n)-x0; vec4 b = B(uv); // the page rolls round a cylinder whose axis moves across the screen
  if (d>r) return dim(b, 1.-.55*exp(-(d-r)*9.)*S((1.-uProg)*6.)); float th = asin(sat(d/r)), fr = d>0. ? r*th : d, bk = d>0. ? r*(PI-th) : PI*r-d; vec4 c = b; if (d>0.) c.rgb *= .45; vec2 q = p+n*(fr-d), z = p+n*(bk-d); if (edge(q,h)>0.) { vec4 f = A(clamp(U(q),0.,1.)); f.rgb *= d>0. ? 1.-.35*pow(d/r,2.) : 1.; float sh = edge(z,h)>0. ? 0. : exp(-max(max(abs(z.x)-h.x,abs(z.y)-h.y),0.)*16.); f.rgb *= 1.-.40*sh*smoothstep(-.6,.0,d-.1)*step(-L*3.,d); c = over(c, f*edge(q,h)); }
  float a = edge(z,h); if (a>0.) { vec4 f = A(clamp(U(z),0.,1.)); vec3 g = mix(vec3(.94,.93,.90), f.rgb, .22)*(d>0. ? .62+.38*cos(th*1.15-.55) : .92+.08*exp(d*8.)); c = over(c, vec4(g,1.)*a); } return c; }`, { dur: 1 });
t('lift-up', 'Shutter lift', 'ഷട്ടർ പൊക്കൽ', SPACE + `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv), h = dim()*.5; float e = Q(uProg), an = e*(PI*.5+atan(h.y,EYE)+.03), k = cos(an), s = sin(an); vec3 hb = plane(p, vec3(0.,0.,1.1*(1.-e)), vec3(1.,0.,0.), vec3(0.,1.,0.)), q = plane(p, vec3(0.,-h.y,0.), vec3(1.,0.,0.), vec3(0.,k,s)); vec4 b = face(true,hb), c = dark(uv); b.rgb *= mix(.35,1.,e); c = over(c,b); float a = q.z>0. ? edge(vec2(q.x,q.y-h.y),h) : 0.; vec4 f = A(clamp(U(vec2(q.x,q.y-h.y)),0.,1.)); f.rgb *= (1.-.55*s)*(1.-.3*s*q.y/dim().y); return over(c,f*a); }`, { dur: 0.9 });
t('tumble', 'Tumble', 'ഉരുണ്ടുവീഴൽ', SPACE + `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); float e = uProg*uProg*(1.6-.6*uProg), a = e*2.6, b = -e*.8; vec3 x = vec3(cos(b),sin(b),0.), y = vec3(-sin(b)*cos(a),cos(b)*cos(a),sin(a)); vec3 q = plane(P(uv), vec3(-.25*e, dim().y*(1.55*e*e-.18*sin(e*PI)), .9*e), x, y); vec4 f = face(false,q), c = dim(B((uv-.5)*mix(.90,1.,S(uProg))+.5), mix(.40,1.,S(uProg*1.1))); if (cos(a)<0.) f.rgb = f.a*mix(vec3(.90,.89,.86),f.rgb/max(f.a,.001),.15); f.rgb *= .60+.40*abs(cos(a)); return over(c,f); }`, { dur: 0.9 });
t('slats', 'Turning slats', 'തിരിയും പാളികൾ', SPACE + `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); float n = max(4.,floor(dim().y*4.5+.5)), i = floor(min(uv.y,.9999)*n), an = Q(uProg*1.5-.5*i/(n-1.))*PI, k = cos(an), s = sin(an), y = (fract(uv.y*n)-.5)/max(abs(k),.02); bool b = k<0.; float z = y*s*(b?-1.:1.)*.22, x = (uv.x-.5)*(1.+z*.5+.05*s)+.5; vec4 c = dark(uv); if (abs(y)>.5||x<0.||x>1.) return c; vec2 q = vec2(x,(i+.5+y)/n); vec4 f = b ? B(q) : A(q); f.rgb = f.rgb*(1.-.55*s*(b ? .5-y : .5+y))+.10*s*s*exp(-pow(y*5.,2.)); return f; }`, { dur: 0.9 });

cat = 'light';
t('flash', 'Flash', 'ഫ്ലാഷ്', `
vec4 trans(vec2 uv){ float x = uProg-.40, k = (x<0. ? pow(sat(1.+x/.16),3.) : exp(-x*7.5))*S((1.-uProg)*5.)*S(uProg*8.); vec4 c = x<0. ? A(uv) : B((uv-.5)*(1.-.05*exp(-x*6.)*S((1.-uProg)*4.))+.5); float v = length(P(uv)/dim()); return lit(c, (c.rgb*3.+vec3(1.,.97,.92)*(1.5-v))*k*k*2.6); }`, { dur: 0.5 });
t('light-leak', 'Light leak', 'ചോരും വെളിച്ചം', `
vec4 trans(vec2 uv){ vec2 p = P(uv); float h = hill(), x = p.x/dim().x*1.1+.5; float n = noise(p*1.7+vec2(uProg*2.2,3.))*.65+noise(p*3.6-vec2(uProg*3.,1.))*.35, s = uProg*2.5-.75, b = exp(-pow((x+.35*(n-.5)-s)*1.9,2.)), g = exp(-pow((x-.25*(n-.5)-s+.45)*2.6,2.)); vec4 c = X(uv, S((s-x+.30*(n-.5))*1.5+.2)*step(.0001,uProg)); if (uProg>=1.) c = B(uv); vec3 l = vec3(1.,.42,.10)*b*2.3+vec3(1.,.12,.30)*g*1.3+vec3(1.,.86,.52)*pow(b*n*1.5,2.)*2.4; return lit(c, l*sqrt(h)*(.55+n)*S(uProg*12.)*S((1.-uProg)*12.)); }`, { dur: 0.9 });
t('film-burn', 'Film burn', 'ഫിലിം കത്തൽ', `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv); float n = noise(p*2.1+vec2(0.,uProg*.8))*.60+noise(p*6.3+vec2(uProg*1.3,4.))*.27+noise(p*17.)*.13, d = n+.18*length(p-vec2(.2,-.25)), q = uProg*2.35-.35, e = q-d, f = q-.55-d*.9; vec4 a = A(uv+(vec2(noise(p*5.),noise(p*5.+7.))-.5)*.05*smoothstep(-.25,.1,e)), b = B(uv); float k = smoothstep(-.02,.10,f+.02*n); // the old clip burns away to white, the white cools down to the new one
  a.rgb = mix(a.rgb, a.rgb*vec3(.75,.35,.15), smoothstep(-.20,-.01,e)); vec3 fire = mix(vec3(.95,.25,.02),vec3(1.,.72,.20),smoothstep(0.,.10,e)); fire = mix(fire, vec3(1.,.97,.86), smoothstep(.08,.24,e)); vec3 g = mix(a.rgb, fire, smoothstep(-.012,.012,e)); vec3 r = mix(b.rgb, vec3(1.,.55,.16), .75*smoothstep(.30,.0,f)); r = mix(fire, r, k); vec4 c = vec4(mix(g,r,k),1.); return lit(c, vec3(1.,.34,.05)*(.55*exp(-abs(e)*13.)+.4*exp(-abs(f)*9.))*S(uProg*8.)*S((1.-uProg)*6.)); }`, { dur: 1 });
t('flare-sweep', 'Flare sweep', 'ഫ്ലെയർ', `
vec4 trans(vec2 uv){ vec2 p = P(uv), d = dim(), o = vec2((Q(uProg)*1.7-.85)*d.x, -.16*d.y+.10*sin(uProg*PI)), q = p-o; float h = S(uProg*7.)*S((1.-uProg)*7.), r = length(q), k = W(sat(uv.x+.12*(uv.y-.5)*.8),.22,S(uProg*1.1-.05)); if (uProg>=1.) k = 1.; vec4 c = X(uv,k); float a = atan(q.y,q.x), ray = .6+.4*sin(a*7.+uProg*4.)*sin(a*11.-uProg*6.); vec3 l = vec3(1.,.90,.72)*(.030/(r*r+.012)*ray+.9*exp(-r*3.4))+vec3(.42,.66,1.)*.020/(abs(q.y)+.010)*exp(-abs(q.x)*1.6)*.55;
  for (int i=0;i<4;i++){ float I = float(i), s = -.45-.42*I; vec2 z = p-o*s; float R = .05+.035*I, u = length(z); l += mix(vec3(.45,1.,.55),vec3(1.,.42,.75),I/3.)*(.20*smoothstep(R,R*.9,u)*(.35+.65*smoothstep(R*.4,R,u))); } return lit(c, l*h*(1.+.9*hill())); }`, { dur: 0.9 });
t('glow', 'Glow', 'തിളക്കം', `
vec4 trans(vec2 uv){ float h = hill(), k = S((uProg-.3)/.4), g = ign()*TAU; vec4 c = X(uv,k); vec3 s = vec3(0.); for (int i=0;i<7;i++){ float a = float(i)*2.39996+g, r = sqrt((float(i)+.5)/7.)*.085*sqrt(h); vec3 z = X(uv+vec2(cos(a),sin(a))*r/dim(), k).rgb; s += z*z; } s /= 7.; return lit(c, (s*3.4+vec3(1.,.93,.86)*.35)*h*h); }`, { dur: 0.8 });
t('strobe-cut', 'Strobe cut', 'സ്ട്രോബ്', `
vec4 trans(vec2 uv){ float n = floor(uProg*10.), f = fract(uProg*10.); bool b = uProg>=1. || n==3. || n==5. || n>=7.; float k = n==3.||n==5.||n==7. ? exp(-f*3.2) : 0.; vec4 c = b ? B((uv-.5)*(n<8.?.94:1.)+.5) : A((uv-.5)*(n>1.?.96:1.)+.5); if (n==2.||n==4.||n==6.) c.rgb *= .30; return lit(c, vec3(1.)*k*2.6*(uProg<1.?1.:0.)); }`, { dur: 0.7 });
t('exposure', 'Over-exposed', 'അതിപ്രകാശം', `
vec4 trans(vec2 uv){ float x = uProg*2.-1., k = S(1.-abs(x)*1.05); vec4 a = A(uv), b = B(uv); vec3 e = exp2(k*vec3(6.4,5.6,4.6)), u = 1.-exp(-(-log(max(1.-min(a.rgb,.985),1e-3)))*e), v = 1.-exp(-(-log(max(1.-min(b.rgb,.985),1e-3)))*e); vec3 c = mix(mix(a.rgb,u,S(k*20.)), mix(b.rgb,v,S(k*20.)), S(x*3.+.5)); c = mix(c, vec3(1.,.985,.95), pow(k,5.)*.9); return vec4(c, mix(a.a,b.a,uProg)); }`, { dur: 0.8 });
t('glitter-wipe', 'Glitter wipe', 'മിന്നും പൊടി', `
vec4 trans(vec2 uv){ vec2 p = P(uv); float d = uv.x*.72+uv.y*.28, q = Q(uProg)*1.5-.25, n = noise(p*5.)-.5, x = d+.10*n-q, k = uProg<=0. ? 0. : uProg>=1. ? 1. : smoothstep(.02,-.02,x); vec4 c = X(uv,k); vec3 l = uColor*.40*exp(-abs(x)*11.); for (int i=0;i<4;i++){ float s = 26.+float(i)*19.; vec2 g = p*s+float(i)*9.1, id = floor(g), r = hash2(id); vec2 f = fract(g)-.5-(r-.5)*.6; float b = pow(.5+.5*sin(uProg*30.+r.x*60.),3.), z = length(f), on = step(r.y, 1.15*exp(-pow((x+.03)*(x<0.?4.5:9.),2.))); l += mix(uColor,vec3(1.),.45*r.x)*on*(smoothstep(.20,.04,z)*(.6+3.*b)+b*.020/(abs(f.x*f.y)*14.+.02)*smoothstep(.5,.1,z)); } return lit(c, l*S(uProg*9.)*S((1.-uProg)*9.)); }`, { dur: 0.9, color: '#ffc648' });
t('bokeh-lights', 'Bokeh lights', 'ബോക്കെ', `
vec4 trans(vec2 uv){ vec2 p = P(uv); vec3 l = vec3(0.); float cv = 0.; for (int i=0;i<4;i++){ float I = float(i), s = 1.7+I*.75; vec2 g = p*s+vec2(I*3.7+uProg*.5,I*1.9-uProg*.9*(.5+.3*I)), id = floor(g), r = hash2(id+I*17.); float t = sin(sat((uProg-.32*r.x)/.68)*PI), R0 = .26+.21*r.y, R = R0*(.55+.45*t), u = length(fract(g)-.5-(r-.5)*(.97-2.*R0)), m = smoothstep(R,R*.90,u)*(.55+.45*smoothstep(R*.55,R*.95,u))*t*t; vec3 h = r.x<.33 ? vec3(1.,.62,.22) : r.x<.66 ? vec3(1.,.30,.42) : vec3(.36,.66,1.); l += h*m*1.05; cv += m; } float h = hill(); vec4 c = X(uv, S((uProg-.30)/.40+(sat(cv)-.5)*.4*h)); return lit(dim(c,1.-.35*h), l*1.5+vec3(1.,.80,.62)*h*.30); }`, { dur: 1 });
t('rainbow-sweep', 'Rainbow sweep', 'മഴവില്ല്', `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv)-vec2(0.,dim().y*.5+.2); float R = length(vec2(dim().x*.5,dim().y+.2)), w = .34, x = (S(uProg)*(R+w-.16)+.2-length(p))/w; if (x<=0.) return dim(A(uv), 1.-.3*exp(x*5.)*S(uProg*6.)); if (x>=1.) return dim(B(uv), 1.-.3*exp((1.-x)*5.)*S((1.-uProg)*6.));
  return put(x<.5 ? A(uv) : B(uv), hsv2rgb(vec3(x*.80,.80,1.))*(.90+.12*sin(x*7.*TAU)), smoothstep(0.,.015,x)*smoothstep(1.,.985,x)*.93); }`, { dur: 0.9 });
t('sunburst', 'Sunburst', 'സൂര്യരശ്മി', `
vec4 trans(vec2 uv){ vec2 p = P(uv); float r = length(p)/length(dim()*.5), a = atan(p.y,p.x)/TAU*18.+uProg*1.6, f = abs(fract(a)-.5)*2., q = S(uProg)*1.55, k = uProg<=0. ? 0. : uProg>=1. ? 1. : smoothstep(-.03,.03,q-r*.62-f*.90); float h = S(uProg*8.)*S((1.-uProg)*8.); vec4 c = X(uv,k); return lit(c, uColor*(.05/(r*r+.03)+.9*exp(-abs(q-r*.62-f*.90)*13.))*h*(.5+.7*hill())); }`, { dur: 0.8, color: '#ffc861' });
t('tube-light', 'Tube light', 'ട്യൂബ് ലൈറ്റ്', `
vec4 trans(vec2 uv){ float n = floor(uProg*24.), r = hash1(n*1.37+2.), p = uProg, off = p<.36 ? (p>.08&&r>.45 ? .30+.5*r : 1.)*(1.-S((p-.24)/.10)) : 0., on = p>.48 ? (p<.80&&r>.50 ? .12+.35*r : 1.)*(p<.56 ? .5 : 1.) : 0.; if (p<=.08) off = 1.; if (p>=.86) on = 1.; vec4 c = p<.42 ? A(uv) : B(uv); float k = p<.42 ? off : on, y = exp(-pow(uv.y*2.2,2.)); vec3 g = c.rgb*mix(vec3(.10,.12,.18),vec3(1.),k); float e = (p>.48&&p<.86) ? S((.86-p)*6.) : 0.; return vec4(g*mix(vec3(1.),vec3(.88,1.02,1.10),e)+vec3(.75,.92,1.)*.22*y*k*e, c.a); }`, { dur: 0.9 });

cat = 'glitch';
t('rgb-cut', 'RGB cut', 'RGB കട്ട്', `
vec4 trans(vec2 uv){ float h = hill(), n = floor(uProg*26.), j = (hash1(n)-.5)*.10*h; vec2 o = vec2(.085*h+j,.018*h*sin(n*2.3)); float s = step(.72,hash(vec2(floor(uv.y*26.),n)))*h*.10*(hash1(n+3.)-.5); vec2 q = uv+vec2(s,0.); vec3 k = step(vec3(.44,.50,.56),vec3(uProg)); return vec4(k.r<.5?Am(q+o).r:Bm(q+o).r, k.g<.5?Am(q).g:Bm(q).g, k.b<.5?Am(q-o).b:Bm(q-o).b, 1.); }`, { dur: 0.5 });
t('blocks', 'Glitch blocks', 'ബ്ലോക്ക് ഗ്ലിച്ച്', `
vec4 trans(vec2 uv){ float h = hill(), n = floor(uProg*20.); vec2 g = vec2(7.,11.)*dim()/dim().y, i = floor(uv*g), i2 = floor(uv*g*vec2(2.6,2.)+n*.37); float r = hash(i+3.1)*.65+hash(i2+n)*.35; float k = W(r,.001,S(uProg)); if (uProg<=0.) k = 0.; float m = step(1.-.62*h,hash(i2*1.7+n*5.)); vec2 o = (hash2(i2+n*3.)-.5)*vec2(.26,.05)*m*h; float c0 = .018*m*h; vec4 c = k<.5 ? Am(uv+o) : Bm(uv+o); if (m>0.) { c.r = (k<.5?Am(uv+o+vec2(c0,0.)):Bm(uv+o+vec2(c0,0.))).r; c.b = (k<.5?Am(uv+o-vec2(c0,0.)):Bm(uv+o-vec2(c0,0.))).b; } float z = step(.93,hash(i2*2.3+n))*step(.05,h)*h; c.rgb = mix(c.rgb, hash1(n+i2.x)<.5 ? vec3(.10,.95,.90) : vec3(1.,.12,.55), z*.75); return c; }`);
t('tape-jam', 'Tape jam', 'ടേപ്പ് കുരുക്ക്', `
vec4 trans(vec2 uv){ float h = hill(), t = uProg, n = floor(t*30.), y = uv.y; bool b = t>.5; float roll = (t>.34&&t<.72) ? (b ? pow(1.-(t-.5)/.22,2.)*.9 : -pow((t-.34)/.16,2.)*.45) : 0.; if (t>.72) roll = 0.; y = fract(y+roll+1.); float bar = smoothstep(.07,.0,abs(fract(uv.y*.8-t*1.7)-.5)), sk = (noise(vec2(y*7.,n))-.5)*.16*h*h+bar*.10*h*(hash1(n)-.5+.4)+(noise(vec2(uv.y*150.,n*3.))-.5)*.030*h*(.3+bar); vec2 q = vec2(uv.x+sk,y); float d = .012*h; vec4 c = b ? Bm(q) : Am(q); vec4 l = b ? Bm(q-vec2(d*2.2,0.)) : Am(q-vec2(d*2.2,0.)), r = b ? Bm(q+vec2(d*1.4,0.)) : Am(q+vec2(d*1.4,0.)); float Y = luma(c.rgb); vec3 u = mix(c.rgb, vec3(r.r,c.g,l.b)*.75+Y*.25, sat(h*3.)); u *= 1.-.16*h*step(.5,fract(uv.y*uRes.y/4.)); float ns = step(1.-.30*bar*h-.02*h,hash(vec2(floor(uv.x*90.+n*7.),floor(uv.y*uRes.y/3.)+n))); u = mix(u, vec3(.92), ns*.8*sat(h*4.)); u *= 1.-.9*smoothstep(.02,.0,min(y,1.-y))*step(.001,abs(roll)); return vec4(u,1.); }`, { dur: 0.8 });
t('static-cut', 'Static', 'ടിവി ഇരമ്പൽ', `
vec4 trans(vec2 uv){ float h = S(1.-abs(uProg*2.-1.)*1.05), n = floor(uProg*34.); vec2 g = floor(uv*vec2(uRatio,1.)*min(230.,uRes.y/3.)); float r = hash(g+n*17.3), b = .75+.25*sin(uv.y*9.-uProg*34.), w = noise(vec2(uv.y*30.,n))-.5; vec2 q = uv+vec2(w*.09*h,0.); vec4 c = uProg<.5 ? Am(q) : Bm(q); vec3 s = vec3(r*b)*vec3(.94,1.,1.06); float k = smoothstep(.0,.55,h*1.5-hash(g*.7+n)*.6-.1*b); c.rgb = mix(c.rgb, vec3(luma(c.rgb)), sat(h*1.6)); return vec4(mix(c.rgb,s,k*step(.001,h)), 1.); }`);
t('scan', 'Scan', 'സ്കാൻ', `
vec4 trans(vec2 uv){ vec2 g = floor(P(uv)*46.); float y = uv.y+.045*(hash(g)-.5), q = Q(uProg)*1.5-.25, d = y-q, e = S(uProg*9.)*S((1.-uProg)*9.), k = uProg<=0. ? 0. : uProg>=1. ? 1. : step(d,0.), z = exp(-abs(uv.y-q)*9.)*e; vec4 c = X(uv,k); vec2 f = abs(fract(P(uv)*46.)-.5); float ln = smoothstep(.40,.47,max(f.x,f.y)), l = luma(c.rgb); c.rgb = mix(c.rgb, uColor*(l*.9+.12)+uColor*ln*.55, sat(z*1.5)); return lit(c, (uColor*.55*z+(uColor+.4)*smoothstep(.007,.0,abs(uv.y-q))*2.4*e)); }`, { dur: 0.8, color: '#35e0ff' });
t('pixelate', 'Pixelate', 'പിക്സൽ', `
vec4 trans(vec2 uv){ float h = 1.-abs(uProg*2.-1.), s = floor(h*8.+.001); if (s<1.) return X(uv,step(.5,uProg)); float n = 150.*exp2(-s*.52); vec2 g = P(uv)*n, i = (floor(g)+.5)/n; vec2 q = clamp(U(i),.001,.999); float k = step(hash(floor(g)*1.3), S((uProg-.36)/.28)); vec4 c = k>.5 ? B(q) : A(q); vec2 f = fract(g); return dim(c, 1.-.12*step(5.,s)*step(.93,max(f.x,f.y))); }`, { dur: 0.8 });
t('slices', 'Glitch slices', 'കഷണങ്ങൾ', `
vec4 trans(vec2 uv){ float n = 13., y = uv.y*n+.6*floor(noise(vec2(uv.y*3.,2.))*3.), i = floor(y), r = hash1(i*1.7+4.), s = mod(i,2.)*2.-1., p = Q((uProg*1.55-.55*r)), x = uv.x+s*p, h = sin(p*PI); bool a = x>=0.&&x<=1.; float c0 = .035*h; vec4 c = a ? A(vec2(x,uv.y)) : B(vec2(x-s,uv.y)); c.r = (a ? Am(vec2(x+c0,uv.y)) : Bm(vec2(x-s+c0,uv.y))).r; c.b = (a ? Am(vec2(x-c0,uv.y)) : Bm(vec2(x-s-c0,uv.y))).b; return dim(c, 1.+.35*h*step(.5,r)); }`, { dur: 0.7 });
t('pixel-melt', 'Pixel melt', 'പിക്സൽ ഉരുകൽ', `
vec4 trans(vec2 uv){ float n = 74.*uRatio/min(uRatio,1.), i = floor(uv.x*n), r = hash1(i*1.31)*.55+noise(vec2(i*.13,2.))*.45, p = sat(uProg*1.62-.62*r), f = p*p*(.35+.65*p)*1.02; vec2 q = vec2(uv.x,uv.y-f); if (q.y>=0.&&uProg<1.) { float st = .55*sin(p*PI); q.y = mix(q.y, floor(q.y*16.)/16., st*step(.02,f)); return dim(A(q), 1.+.25*st*step(fract(uv.y*8.+r*5.),.5)); } return dim(B(uv), uProg>=1. ? 1. : 1.-.5*exp(q.y*13.)*(1.-uProg)); }`, { dur: 0.9 });
t('tv-switch', 'TV switch', 'ടിവി മാറ്റം', `
vec4 trans(vec2 uv){ bool b = uProg>.5; float t = b ? 1.-(uProg-.5)*2. : uProg*2., sy = max(1.-S(t/.62)*.994, .006), sx = 1.-S((t-.62)/.34)*.995; vec2 p = uv-.5, q = p/vec2(max(sx,.004),sy); float in1 = step(max(abs(q.x),abs(q.y)),.5), k = S(t*1.6); vec4 c = b ? B(clamp(q+.5,0.,1.)) : A(clamp(q+.5,0.,1.)); c.rgb = mix(c.rgb, c.rgb*1.2+vec3(.75,.88,1.)*k*k, k); c.rgb *= 1.-.20*k*step(.5,fract(uv.y*uRes.y/4.)); vec3 u = c.rgb*in1; u += vec3(.55,.75,1.)*exp(-abs(p.y)/(.004+.02*(1.-k))*.8)*exp(-abs(p.x)*mix(1.,7.,S((t-.6)/.4)))*k*(1.-S((t-.94)/.06)); return vec4(u,1.); }`, { dur: 0.8 });
t('frame-slip', 'Frame slip', 'ഫ്രെയിം തെന്നൽ', `
vec4 trans(vec2 uv){ float p = uProg, y = p<.5 ? pow(S(p*2.),2.)*2. : 2.+ (1.-pow(1.-S(p*2.-1.),2.))*2., v = hill()*.30, j = ign(), g = .05; y *= 1.+g; vec4 c = vec4(0.); for (int i=0;i<10;i++){ float z = uv.y+y-(4.*(1.+g))*step(1.,p)+v*((float(i)+j)/10.-.5), f = floor(z/(1.+g)), u = z-f*(1.+g); if (p>=1.) { c += B(uv); continue; } vec2 q = vec2(uv.x+.012*sin(f*2.+1.)*v*3.,u); vec4 s = f<2. ? A(q) : B(q); c += u>1. ? vec4(.02,.018,.016,1.) : vec4(s.rgb*(1.+.25*v),s.a); } return c/10.; }`, { dur: 0.7 });
t('smear', 'Colour smear', 'നിറം പടരൽ', `
vec4 trans(vec2 uv){ float h = hill(), n = 22.; vec2 g = vec2(n*uRatio,n)/min(uRatio,1.)*.62, i = (floor(uv*g)+.5)/g; vec3 m = B(i).rgb; vec2 d = (vec2(luma(m),m.r*.6+m.b*.4)-.45)*1.15*S(uProg*1.15)*(1.-S(uProg*1.6-.6)); vec4 s = vec4(0.); float j = ign(); for (int k=0;k<9;k++) s += Am(uv-d*(float(k)+j)/9.); s /= 9.; vec2 e = (vec2(luma(m))-.5)*.10*h; vec4 b = Bm(uv+e*(1.-uProg)); float w = S(uProg*2.1-.75-.35*(1.-luma(s.rgb))); return mix(s, b, uProg>=1. ? 1. : w); }`, { dur: 0.9 });

cat = 'distort';
t('ripple', 'Ripple', 'ഓളം', `
vec4 trans(vec2 uv){ vec2 p = P(uv); float r = length(p), R = length(dim()*.5), h = hill(), q = S(uProg)*(R+.35), x = r-q, w = sin(x*34.)*exp(-abs(x+.08)*5.5)*h; vec2 o = p/max(r,1e-3)*w*.075; float k = uProg<=0. ? 0. : uProg>=1. ? 1. : smoothstep(.05,-.22,x); vec4 c = mix(Am(U(p+o)), Bm(U(p+o)), k); return lit(c, vec3(.75,.9,1.)*max(w,0.)*.30); }`, { dur: 0.9 });
t('twirl', 'Twirl', 'ചുരുളൽ', `
vec4 trans(vec2 uv){ float e = S(uProg), h = hill(), j = ign(); vec2 p = P(uv); float r = length(p)/length(dim()*.5), f = pow(1.-sat(r),1.6)*7.5+.9*(1.-r); vec4 c = vec4(0.); float m = S((uProg-.36)/.28); for (int i=0;i<8;i++){ float d = ((float(i)+j)/8.-.5)*.16*h; vec2 a = rot((e+d)*f)*p, b = rot((e+d-1.)*f)*p; c += (float(i)+j)/8.>=m ? Am(U(a)) : Bm(U(b)); } return dim(c/8., 1.-.25*h*(1.-r)); }`, { dur: 0.9 });
t('liquid', 'Liquid', 'ദ്രാവകം', `
vec4 trans(vec2 uv){ vec2 p = P(uv); float h = hill(), t = uProg*1.4; vec2 w = vec2(noise(p*2.3+t),noise(p*2.3-t+8.))-.5; w += .5*(vec2(noise(p*5.1+w*3.-t),noise(p*5.1-w*3.+t+3.))-.5); vec2 d = w*.55*h; float n = .5+w.x*.9+.35*w.y, k = uProg<=0. ? 0. : uProg>=1. ? 1. : W(sat(n),.10,S(uProg)); vec4 c = mix(Am(U(p+d)), Bm(U(p-d*.9)), k); float rim = k*(1.-k)*4.; vec2 g = vec2(w.y,-w.x); return lit(c, vec3(1.)*(rim*.35*h+.55*pow(sat(.5+dot(g,vec2(1.2,-1.4))),6.)*h)); }`, { dur: 0.9 });
t('stretch', 'Stretch', 'വലിച്ചുനീട്ടൽ', `
vec4 trans(vec2 uv){ float e = easeIO(uProg), h = hill(), s = 1.-e; vec4 a = A(vec2(uv.x<s ? uv.x : s+(uv.x-s)*.02*(1.-e), uv.y)), b = B(vec2(uv.x>s ? uv.x : s-(s-uv.x)*.02*e, uv.y)); float x = uv.x-s, w = mix(.02,.34,h), k = uProg<=0. ? 0. : uProg>=1. ? 1. : smoothstep(-w,w,x+.10*h*(noise(vec2(uv.y*26.,2.))-.5)); return dim(mix(a,b,k), 1.+.18*h*exp(-abs(x)*5.)); }`, { dur: 0.8 });
t('kaleido', 'Kaleidoscope', 'കാലിഡോസ്കോപ്പ്', `
vec4 trans(vec2 uv){ float h = hill(), m = S(h*2.2), k = S((uProg-.34)/.32); vec2 p = P(uv); float r = length(p), s = TAU/8., a = atan(p.y,p.x)+uProg*2.2; a = abs(mod(a+s*.5,s)-s*.5)-uProg*2.2+.6; vec2 q = vec2(cos(a),sin(a))*r*(1.-.35*h)+vec2(.10,.06)*sin(uProg*5.); q = mix(p, q, m); return dim(mix(Am(U(q)), Bm(U(q)), k), 1.+.25*h*(1.-r)); }`, { dur: 1 });
t('hyper-warp', 'Star warp', 'നക്ഷത്രവേഗം', `
vec4 trans(vec2 uv){ float h = hill(), j = ign(), m = S((uProg-.42)/.16); vec2 p = P(uv); float r = length(p), a = atan(p.y,p.x); vec4 c = vec4(0.); for (int i=0;i<12;i++){ float t = (float(i)+j)/12., s = exp2(-(2.6*h)*t*(.35+r)); vec2 q = p*s; c += uProg<.5 ? Am(U(q)) : Bm(U(q)); } c /= 12.; float n = 150., l = 0.; for (int i=0;i<2;i++){ float I = float(i), k = floor(a/TAU*n+I*.5), z = hash1(k+I*77.), y = fract(log(max(r,.002))*.55-uProg*(3.+z)*1.3+z*9.); l += step(z,.55)*smoothstep(.40,.05,abs(fract(a/TAU*n+I*.5)-.5))*smoothstep(.55,1.,y)*smoothstep(.02,.35,r); } return lit(dim(c,1.-.45*h), (vec3(.70,.85,1.)*l*1.7+vec3(1.)*exp(-r*7.)*m*(1.-m)*9.)*h); }`, { dur: 0.8 });
t('glass-bars', 'Glass bars', 'ചില്ലുപാളി', `
vec4 trans(vec2 uv){ float n = floor(9.*max(uRatio,.75)), x = uv.x*n, i = floor(min(x,n-.001)), f = x-i, p = uProg*1.5-.5*i/(n-1.), e = S(p), h = sin(sat(p)*PI); float l = (f-.5)*2.; vec2 q = vec2((i+.5+l*.5*(1.-1.65*h*(1.-.35*l*l)))/n, uv.y); vec4 c = mix(Am(q+vec2(.10*h,0.)), Bm(q-vec2(.10*h,0.)), S(e*2.-.5)); return lit(dim(c,1.-.35*h*pow(abs(l),4.)), vec3(1.)*h*(.55*smoothstep(.22,.0,abs(l+.62))+.12)); }`, { dur: 0.9 });
t('morph', 'Morph', 'രൂപാന്തരം', `
vec4 trans(vec2 uv){ float e = S(uProg), h = hill(); vec4 a0 = A(uv), b0 = B(uv); vec2 d = (vec2(luma(a0.rgb),luma(b0.rgb))-.5), w = vec2(noise(P(uv)*4.),noise(P(uv)*4.+9.))-.5; vec2 s = (d*.32+w*.10)*h; vec2 g = vec2(a0.r-a0.b,b0.g-b0.r)*.16*h; return mix(Am(uv+(s+g)*e*1.5), Bm(uv-(s+g)*(1.-e)*1.5), S((uProg-.12)/.76)); }`, { dur: 0.9 });
t('squeeze', 'Squeeze', 'ഞെരുക്കൽ', `
vec4 trans(vec2 uv){ bool b = uProg>.5; float t = b ? 2.-uProg*2. : uProg*2., k = 1.-S(t)*.985, j = ign(); vec2 p = uv-.5; float bow = 1.+(1.-k)*1.3*p.y*p.y*4.*.6; vec4 c = vec4(0.); float o = 0.; for (int i=0;i<8;i++){ float z = max(k*(1.+.35*sin(t*PI)*((float(i)+j)/8.-.5)),.012)*bow; vec2 q = vec2(p.x/z,p.y*(1.-.10*(1.-k))); q = clamp(q,-.5,.5)+.5; c += b ? B(q) : A(q); } c /= 8.; float x = abs(p.x)/(k*bow)-.5; vec3 edge = c.rgb*.55; c.rgb = mix(c.rgb, edge, smoothstep(0.,.02,x)); return dim(c, (1.-.30*(1.-k))*(x>0. ? exp(-x*mix(.3,.06,1.-k)*2.) : 1.)); }`, { dur: 0.7 });
t('bubble', 'Bubble', 'കുമിള', `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv); float R = length(dim()*.5)*1.06*S(uProg)+.02, w = .018*sin(atan(p.y,p.x)*3.+uProg*16.)*(1.-uProg)*S(uProg*5.), r = length(p)/(R+w), h = S((1.-uProg)*3.)*S(uProg*6.); if (r>1.) { vec2 n = p/max(length(p),1e-3); float g = exp(-(r-1.)*R*16.); return dim(Am(U(p-n*g*.05*h)), 1.-.30*g*h); } float z = sqrt(max(1.-r*r,0.)), f = pow(1.-z,2.4); vec2 q = p*mix(1.,mix(1.35,.55,z*z),.55*h)+p*f*.55*h; vec4 c = Bm(U(q)); vec3 ir = .5+.5*cos(TAU*(vec3(0.,.33,.67)+r*1.3+p.y*.7+uProg)); return lit(c, (ir*f*.75+vec3(1.)*(smoothstep(.10,.0,length((p/R-vec2(-.42,-.52))*rot(.8)*vec2(1.,.42)))*1.2+smoothstep(.97,1.,r)*.4))*h); }`, { dur: 0.9 });
t('wavy', 'Wavy', 'അലയടി', `
vec4 trans(vec2 uv){ float h = hill(), k = S((uProg-.22)/.56), t = uProg*9.; vec2 d = vec2(sin(uv.y*15.+t)+.5*sin(uv.y*37.-t*1.6), .6*sin(uv.x*11.+t*1.2)); vec4 a = vec4(0.); a.r = mix(Am(uv+d*.055*h).r, Bm(uv-d*.055*h).r, k); a.g = mix(Am(uv+d*.045*h).g, Bm(uv-d*.045*h).g, k); a.b = mix(Am(uv+d*.035*h).b, Bm(uv-d*.035*h).b, k); a.a = 1.; if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); return a; }`, { dur: 0.9 });
t('drip', 'Paint drip', 'ഒലിച്ചിറങ്ങൽ', `
float dr(float x){ float a = 0.; for (int i=0;i<2;i++){ float I = float(i), n = 6.+I*5., c = floor(x*n+I*.37), f = fract(x*n+I*.37)-.5, r = hash1(c+I*9.+1.); a = max(a, (.12+.55*r)*sqrt(max(1.-f*f*4.,0.))*(1.-.3*I)); } return a; }
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv); float q = uProg*uProg*(1.3-.3*uProg)*1.10, D0 = dr(p.x)*sin(uProg*PI)*.62, y = uv.y-q-D0+.02*(1.-uProg), k = smoothstep(px(),-px(),y); float e = .012, gx = (dr(p.x+e)-dr(p.x-e))/(2.*e)*sin(uProg*PI)*.62; vec4 b = B(uv+vec2(gx*.012,-.05*exp(y*22.))*exp(y*16.)), a = dim(A(uv), 1.-.45*exp(-max(y,0.)*22.)*S(uProg*7.)); vec2 n = normalize(vec2(gx*.6,-1.)); float r = exp(y*34.); b = lit(dim(b,1.-.42*r*smoothstep(-.4,.9,n.x)), vec3(1.)*exp(-pow((y+.022)*85.,2.))*(.35+.65*smoothstep(.1,-.8,n.x))*1.1*S((1.-uProg)*6.)); return mix(a,b,k); }`, { dur: 1 });
t('pinch', 'Pinch', 'നുള്ളൽ', `
vec4 trans(vec2 uv){ bool b = uProg>.5; float t = b ? 2.-uProg*2. : uProg*2., e = t*t*t, j = ign(); vec2 p = P(uv); float r = length(p), R = length(dim()*.5); vec4 c = vec4(0.); for (int i=0;i<10;i++){ float k = e*(1.+.22*((float(i)+j)/10.-.5)*step(.001,e)), s = 1.+k*(5.5*(1.-.35*r/R)+.02/max(r*r,.004)); vec2 q = rot((b?-1.:1.)*k*1.6*(1.-r/R*.6))*p*s; vec2 u = U(q); c += (inside(u) ? 1. : .16)*(b ? Bm(u) : Am(u)); } c /= 10.; c.a = 1.; float g = exp(-r*r*26.)*S(t*1.5-.5); return lit(c, vec3(1.,.93,.82)*g*2.6*S(1.-abs(uProg*2.-1.)*1.2)); }`, { dur: 0.8 });

cat = 'shape';
t('ink', 'Ink spread', 'മഷി പടരൽ', `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv); float n = noise(p*3.1)*.5+noise(p*7.3+4.)*.28+noise(p*17.)*.14+noise(p*41.)*.08, d = 9.; for (int i=0;i<5;i++){ float I = float(i); vec2 c = (hash2(vec2(I*3.7,2.))-.5)*dim()*(i==0?.25:.95); d = min(d, length(p-c)-S((uProg-.05*I)*1.05)*(.80+.24*float(i==0))*length(dim())*.62); } d += (n-.5)*.42*S(uProg*4.)+.10*(1.-S(uProg*4.)); float k = smoothstep(.012,-.012,d), rim = smoothstep(.10,.0,abs(d+.035)); vec4 a = dim(A(uv), 1.-.35*exp(-max(d,0.)*12.)*S(uProg*6.)); vec4 b = B(uv+(vec2(noise(p*6.),noise(p*6.+5.))-.5)*.04*exp(d*9.)*k); b.rgb = mix(b.rgb, uColor*(.5+n*.6), sat(rim*1.1)*k*(1.-S(uProg*1.6-.6))); return mix(a,b,k); }`, { dur: 1, color: '#161a3d' });
t('brush', 'Brush strokes', 'ബ്രഷ് വരകൾ', `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = rot(-.12)*P(uv); vec2 h = dim()*.5+.14; float n = max(4.,floor(dim().y*3.6)), y = (p.y+h.y)/(2.*h.y)*n+.10*sin(p.x*5.), i = clamp(floor(y),0.,n-1.), f = y-i, s = mod(i,2.)*2.-1., u = p.x*s/h.x*.5+.5, q = S(uProg*2.0-1.0*i/(n-1.)*.95), br = noise(vec2(y*17.,i*5.+2.))*.6+noise(vec2(y*46.,i))*.4; float e = q*1.45-u-.32*(br-.2)*(.4+.6*q), dry = noise(vec2(p.x*7.+i*3.,y*31.)), k = smoothstep(-.004,.012,e+(dry-.72)*.22*smoothstep(.30,.0,e)*(1.-S(uProg*3.-2.))); k *= mix(smoothstep(.0,.05+.05*dry,min(f,1.-f)), 1., S(uProg*2.6-1.6+.2*dry)); float w = exp(-max(e,0.)*13.)*(1.-S(uProg*3.-2.)); vec4 b = B(uv); b.rgb = mix(b.rgb, vec3(luma(b.rgb))*.5+.52, w*.55)*(1.-.22*(br-.5)*(1.-uProg)*2.); return mix(dim(A(uv),1.-.25*exp(min(e,0.)*14.)), b, sat(k)); }`, { dur: 1 });
t('tear', 'Torn paper', 'കീറൽ', `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv), n = normalize(vec2(1.,-.42)), m = vec2(-n.y,n.x); float o = S(uProg)*(length(dim())*.62+.08); vec4 c = dim(B((uv-.5)*mix(.93,1.,S(uProg))+.5), mix(.6,1.,S(uProg)));
  for (int i=0;i<2;i++){ float g = i==0 ? -1. : 1.; vec2 q = rot(g*.10*o)*(p-g*n*o*.98); float lq = dot(q,m), jq = (noise(vec2(lq*5.,1.))-.5)*.10+(noise(vec2(lq*17.,2.))-.5)*.035+(noise(vec2(lq*70.,3.))-.5)*.010, e = (dot(q,n)-jq)*g, w = (.012+.030*noise(vec2(lq*9.,7.)))*S(uProg*6.)*(i==0?1.:.55); bool on = inside(U(q)); if (!on) continue; if (e+w<0.) { c.rgb *= 1.-.5*exp((e+w)*17.)*S(uProg*5.); continue; } vec4 a = A(U(q)); vec3 pap = vec3(.96,.95,.92)*(.84+.22*noise(q*120.)); c = vec4(mix(pap, a.rgb*(1.-.12*smoothstep(.05,.0,e)), smoothstep(-.002,.002,e)), 1.); }
  return c; }`, { dur: 0.9 });
t('dots', 'Growing dots', 'വളരും പുള്ളികൾ', `
vec4 trans(vec2 uv){ vec2 p = P(uv); vec2 g = rot(.45)*p*13., i = floor(g)+.5, c = U(rot(-.45)*i/13.); float u = sat(c.x*.55+(1.-c.y)*.45), r = S(uProg*1.8-.8*u)*.78, d = length(g-i)-r, w = 13.*px(), k = uProg<=0. ? 0. : uProg>=1. ? 1. : smoothstep(w,-w,d); return dim(X(uv,k), 1.-.35*(1.-k)*exp(-max(d,0.)*7.)*step(.001,r)*step(uProg,.999)); }`, { dur: 0.9 });
t('hexagons', 'Honeycomb', 'തേനറ', `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 q = P(uv)*6., s = vec2(1.,1.7320508), a = mod(q,s)-s*.5, b = mod(q-s*.5,s)-s*.5, f = dot(a,a)<dot(b,b) ? a : b, id = q-f; float d = .5-max(abs(f.x),dot(abs(f),vec2(.5,.8660254))), r = length(id/6.)/length(dim()*.5), z = uProg*1.75-.62*sat(r)-.13*hash(floor(id*1.7+.5)), k = S(z), h = sin(sat(z)*PI); vec2 o = -f*h*.55/6.; vec4 c = k<.5 ? Am(U(P(uv)+o)) : Bm(U(P(uv)+o)); float e = smoothstep(.04*h+.001,.0,d-.035*h); c.rgb = mix(c.rgb*(1.-.35*h), uColor, e*h*.85); return lit(c, uColor*h*h*.28*smoothstep(.5,.0,d)); }`, { dur: 0.9, color: '#ffd36b' });
t('mosaic-flip', 'Mosaic flip', 'മൊസൈക്', `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 n = floor(dim()*5.+.5), g = uv*n, i = floor(min(g,n-.001)), f = g-i-.5; float z = sat(uProg*1.9-.9*(i.x/n.x*.5+i.y/n.y*.5)), an = Q(z)*PI, k = cos(an), s = sin(an); f.x /= max(abs(k),.01); f.y *= 1.+f.x*s*.30*sign(k); f /= 1.-.14*s; vec4 c = dim(X(uv,step(.5,z)), .22); if (max(abs(f.x),abs(f.y))>.5) return c; vec2 q = (i+.5+f)/n; c = k>0. ? A(q) : B(q); c.rgb = c.rgb*(1.-.50*s)+.35*s*exp(-pow((f.x+f.y*.4-.1)*4.,2.)); return c; }`, { dur: 0.9 });
t('puzzle', 'Puzzle', 'പസിൽ', `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 n = floor(dim()*4.+.5), g = uv*n, c0 = floor(g), id = c0, f = g-c0; float ed = 9.; // the knobs move a place to the neighbouring piece; ed = distance to the cut
  for (int i=0;i<4;i++){ vec2 d = i==0?vec2(1.,0.):i==1?vec2(-1.,0.):i==2?vec2(0.,1.):vec2(0.,-1.), e = c0+max(d,0.), l = c0+.5+d*.5, w = c0+d; if (any(lessThan(w,vec2(0.)))||any(greaterThanEqual(w,n))) continue; float s = hash(e*1.7+abs(d.y)*9.)<.5 ? 1. : -1., q = length(g-l+abs(d)*s*.12)-.165, y = .5-dot(f-.5,d), z = -dot(g-l,abs(d))*s; if (q<0.) { id = floor(l+abs(d)*s*.5); if (z>0.) ed = min(ed,-q); } else ed = min(ed, z>0. ? min(q,y) : y); }
  float z = sat(uProg*1.9-.12-.45*hash(id*3.1+1.)-.40*(id.x+id.y)/(n.x+n.y)), k = S(z*1.5), h = sin(k*PI); vec2 o = (id+.5)/n; vec4 c = z<.33 ? A((uv-o)*(1.+.25*k)+o) : B((uv-o)*mix(1.35,1.,S(z*1.5-.5))+o); c = dim(c, 1.-.35*h); c.rgb += .30*h*step(.33,z)*(1.-k); float vis = S(uProg*5.)*S((1.-uProg)*5.), w = n.y*px()/dim().y*1.2; return dim(lit(c, vec3(.30)*vis*smoothstep(.055,.030,ed)*smoothstep(.0,.6,dot(f-.5,vec2(-.7))+.3)), 1.-.62*vis*smoothstep(.016+w,.016-w,ed)); }`, { dur: 1.1 });
t('squares', 'Popping squares', 'ചതുരത്തുള്ളൽ', `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec4 c = A(uv); vec2 n = floor(dim()*4.5+.5), g = uv*n; for (int j=0;j<9;j++){ vec2 i = floor(g)+vec2(imod(float(j),3.)-1.,idiv(float(j),3.)-1.); if (any(lessThan(i,vec2(0.)))||any(greaterThanEqual(i,n))) continue; float r = hash(i*2.3+5.), z = sat(uProg*1.8-.8*r), s = S(z)*(1.+.42*sin(z*PI)*(1.-z)); vec2 f = g-i-.5; float d = max(abs(f.x),abs(f.y))-s*.5; if (z<1.) c.rgb *= 1.-.30*smoothstep(.10,.0,d)*step(0.,d)*sin(z*PI); if (d<=0.) c = lit(B((i+.5+f/max(s,.01))/n), vec3(.45)*(1.-z)*(1.-z)); } return c; }`, { dur: 0.9 });
t('clouds', 'Clouds', 'മേഘങ്ങൾ', `
float cl(vec2 q){ vec2 r = rot(.66)*q, s = rot(1.3)*q; float a = noise(q), b = abs(noise(r*1.9+a*.8+3.)*2.-1.), c = abs(noise(s*4.1+b*.5+8.)*2.-1.); return a*.50+b*.30+c*.15+noise(r*11.)*.07; } // puffs with dark creases between them
vec4 trans(vec2 uv){ vec2 p = P(uv), q = p*vec2(1.9,2.7)+vec2(-uProg*1.9,uProg*.25); float h = hill(), a = cl(q), b = cl(q-vec2(.13,.20)), k = smoothstep(.0,.22,a+h*1.12-.80-.10*(1.-h)*sin(uv.y*PI))*S(h*3.), l = sat(.62+(a-b)*1.5+.55*(a-.45)); vec4 c = X((uv-.5)*(1.-.12*h)+.5, S((uProg-.40)/.20)); return put(c, mix(vec3(.60,.70,.85),vec3(1.,.995,.98),l), k); }`, { dur: 1.1 });
t('smoke', 'Smoke puff', 'പുകമറ', `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv)+vec2(0.,.10*uProg); float M = length(dim()*.5), h = hill(), w = noise(p*7.+uProg*1.5)*.6+noise(p*17.-uProg*2.)*.4-.5; vec4 c = put(uProg<.5 ? A(uv) : B(uv), uColor*.66, smoothstep(.86,.985,h));
  for (int j=0;j<18;j++){ float L = j<9 ? 0. : 1., n = 3.0+1.3*L; vec2 i = floor(p*n+L*3.7)+vec2(imod(float(j),3.)-1.,idiv(imod(float(j),9.),3.)-1.), r = hash2(i+L*31.), o = (i+.5+(r-.5)*.7-L*3.7)/n; float d = length(o)/M, R = (.86+.30*r.y)/n*S(uProg*4.-.75*d-.25*r.x)*(1.-S(uProg*4.-2.05-.55*d-.30*r.y)); if (R<.004) continue; vec2 q = (p-o)/R; float z = dot(q,q)+w*.75; c = put(c, uColor*(.80+.03*r.x+.20*dot(q,vec2(-.45,-.80))+.16*w), smoothstep(1.,.50,z)*.97); } return c; }`, { dur: 1, color: '#e6e2f0' });
t('splash', 'Paint splash', 'നിറച്ചാർത്ത്', `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv); vec4 c = A(uv); for (int i=0;i<5;i++){ float I = float(i), t = sat((uProg-.11*I)/.52); if (t<=0.) continue; vec2 o = i==4 ? vec2(0.) : (hash2(vec2(I*5.3+1.,3.))-.5)*dim()*.75, q = p-o; float a = atan(q.y,q.x), r = length(q), e = 1.-pow(1.-t,3.), R = e*(i==4?1.18:.50)*length(dim())*.62, n = 1.+.16*sin(a*5.+I*2.)+.11*sin(a*9.-I)+.10*(noise(vec2(cos(a),sin(a))*5.+I*9.)-.5)*2.; float d = r-R*n*.86; for (int k=0;k<2;k++){ float m = 7.+float(k)*5., s = floor(a/TAU*m+.5), v = hash1(mod(s,m)+I*13.+float(k)*7.), b = s/m*TAU; d = min(d, length(q-vec2(cos(b),sin(b))*R*(1.02+.30*v))-R*.085*(.4+v)); }
  float k = smoothstep(px(),-px(),d); vec3 g = i==0 ? vec3(1.,.27,.36) : i==1 ? vec3(1.,.76,.16) : i==2 ? vec3(.12,.72,.62) : vec3(.32,.35,.92); c.rgb *= 1.-.22*smoothstep(.04,.0,d); if (i==4) c = mix(c,B(uv),k); else c = put(c, g*(1.+.16*smoothstep(-.02,-.004,d)*step(d,0.)), k); } return c; }`, { dur: 1.1 });
t('dust-away', 'Dust away', 'പൊടിയായി', `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv); vec4 c = B(uv); float n0 = noise(p*4.)*.22; { float e = uProg*1.75-(uv.x*.55+(1.-uv.y)*.25+n0); if (e<.0) return A(uv); } for (int i=0;i<4;i++){ float I = float(i), g = 78.-13.*I, t0 = .16+.17*I; vec2 s = vec2(.55,-.34)*t0*t0*2.6+vec2(noise(p*3.+I*3.+uProg)-.5,noise(p*3.-I*3.-uProg)-.5)*.34*t0, q = p-s, id = floor(q*g), f = fract(q*g)-.5; vec2 u = U((id+.5)/g); if (!inside(u)) continue; float e = uProg*1.75-(u.x*.55+(1.-u.y)*.25+noise((id+.5)/g*4.)*.22), a = e-t0*.95, r = hash(id+I*7.); float k = smoothstep(.16,.0,abs(a))*step(.30+.17*I,r), sz = .56*(1.-.4*t0)*k; if (length(f)<sz) { vec4 d = A(u); c = vec4(mix(c.rgb, d.rgb*(1.+.25*r), min(1.,k*1.4)), 1.); } } return c; }`, { dur: 1.2 });
t('pop-bubbles', 'Soap bubbles', 'സോപ്പുകുമിള', `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv); float d = 9.; vec2 n = vec2(0.); vec4 c = A(uv); float x = pow(uProg,1.35); for (int i=0;i<3;i++){ float I = float(i), s = 2.3+I*1.25; vec2 g = p*s+vec2(I*5.1,I*2.7+uProg*(.7+.3*I)), id = floor(g); for (int j=0;j<4;j++){ vec2 o = vec2(imod(float(j),2.),idiv(float(j),2.))+floor(fract(g)-.5), r = hash2(id+o+I*23.); vec2 f = g-(id+o)-.5-(r-.5)*.5; float t = sat(x*1.75-.75*r.x), R = S(t)*(.42+.62*S(t*2.-1.)+.15*r.y), e = (length(f)-R)/s; if (R>0.&&e<d) { d = e; n = f/max(R,.01); } } }
  float k = smoothstep(px(),-px(),d), u = length(n), h = 1.-S(uProg*2.2-1.2); vec4 b = B(uv-(U(n*pow(sat(u),4.)*.05*h)-.5)); vec3 ir = .5+.5*cos(TAU*(vec3(0.,.33,.67)+u*1.2+n.y*.4)); b = lit(b, (ir*smoothstep(.55,1.,u)*.6+vec3(1.)*smoothstep(.92,1.,u)*.55+vec3(1.)*smoothstep(.15,.06,length(n-vec2(-.42,-.46))))*h); return mix(dim(c,1.-.25*exp(-max(d,0.)*26.)), b, k); }`, { dur: 1 });
t('shatter', 'Shatter', 'ചിതറൽ', `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); const float N = 3.6; vec2 p = P(uv), w0 = p; float T = uProg*1.6-.16, cr = S(uProg*7.), best = -1.; vec4 c = dim(B((uv-.5)*mix(.93,1.,S(uProg*1.2))+.5), mix(.55,1.,S(uProg*1.6)));
  for (int i=0;i<5;i++){ float t = max(0.,T-.24*length(w0)-.09); w0 = mix(w0, vec2(p.x,p.y-t*t*2.3)/(1.+.55*t), .6); } // where a piece that is here now started from
  for (int j=0;j<16;j++){ vec2 i = floor(w0*N-.5)+vec2(imod(float(j),4.),idiv(float(j),4.))-1., h = hash2(i*1.9+4.), s = (i+.15+.7*h)/N; float t = max(0.,T-.24*length(s)-.18*h.x); vec2 q = p-s*(1.+.55*t)-vec2((h.x-.5)*.30*t,t*t*2.3); if (h.x+t<best||dot(q,q)>.13) continue; q = rot((h.y-.5)*5.*t)*q/(1.-.35*t); float tl = cos((h.x-.5)*7.*t), r = 0., e = 9.; q.x /= max(abs(tl),.15); r = length(q); vec2 w = s+q; if (r>.36||!inside(U(w))) continue;
    for (int k=0;k<9;k++){ vec2 g = floor(w*N)+vec2(imod(float(k),3.)-1.,idiv(float(k),3.)-1.); if (g==i) continue; e = min(e, length((g+.15+.7*hash2(g*1.9+4.))/N-w)-r); if (e<0.) break; } if (e<0.) continue; // inside this piece of glass?
    best = h.x+t; c = dim(A(U(w)), 1.-.25*t); c.rgb += .55*S(t*5.)*pow(sat(1.-abs(tl-.55)*3.),2.)+vec3(.85,.95,1.)*smoothstep(.020,.004,e)*cr*.7; }
  return c; }`, { dur: 1.1 });
t('paper-burn', 'Paper burn', 'കടലാസ് എരിയൽ', `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv); float n = noise(p*3.3)*.52+noise(p*8.1+2.)*.28+noise(p*21.)*.14+noise(p*52.)*.06, d = length(p-vec2(.12,.10)*dim())*.72+n*.62-.16, q = mix(uProg,S(uProg),.6)*(length(dim())*.45+.40)-.02, e = q-d; float fl = .75+.25*noise(p*14.+vec2(0.,-uProg*22.)); vec4 a = A(uv), b = dim(B(uv), 1.-.45*exp(-max(e-.02,0.)*16.)*S((1.-uProg)*5.)); a.rgb = mix(a.rgb, a.rgb*vec3(.42,.24,.12), smoothstep(-.16,-.035,e)); a.rgb = mix(a.rgb, vec3(.035,.025,.02), smoothstep(-.050,-.012,e)); vec4 c = e>0. ? b : a; float em = exp(-abs(e+.006)*120.); return lit(c, (vec3(1.,.46,.08)*em*2.6+vec3(1.,.85,.45)*exp(-abs(e+.003)*300.)*2.+vec3(1.,.30,.04)*exp(-abs(e)*13.)*.38)*fl*S(uProg*10.)*S((1.-uProg)*8.)); }`, { dur: 1.1 });
t('slash', 'Slash', 'വെട്ട്', `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv), n = normalize(vec2(.62,1.)), m = vec2(n.y,-n.x); float x = dot(p,n), L = dot(p,m), R = length(dim())*.55, c0 = S(uProg/.22), o = Q((uProg-.24)/.76)*(length(dim())*.74), g = sign(x); vec4 b = B((uv-.5)*mix(.90,1.,S(uProg*1.3-.3))+.5); vec2 q = p-g*n*o*.55-g*m*o*.95; bool on = dot(q,n)*g>=0.&&inside(U(q)); vec4 c = on ? A(U(q)) : dim(b, mix(.5,1.,S(uProg*1.4-.4))); if (on) c.rgb *= 1.+.35*exp(-dot(q,n)*g*40.)*S(uProg*8.)*(1.-uProg); else c.rgb *= 1.-.4*exp(-max(o*.55-abs(x),0.)*12.)*(1.-uProg); float hd = mix(-R,R*1.15,c0), w = .009*(1.-S((uProg-.16)/.16)); float l = step(L,hd)*smoothstep(w+.001,0.,abs(x))*step(.0002,w)*smoothstep(-R*1.2,hd,L); return lit(c, (vec3(.8,.95,1.)*(l*3.5+.006*step(L,hd)/(abs(x)+.006)*(1.-S((uProg-.18)/.22))*S(uProg*20.))+vec3(1.)*.002/(dot(p-m*hd,p-m*hd)+.0012)*(1.-c0)*S(uProg*20.))); }`, { dur: 0.8 });

/** Gold that goes from dark to shiny with t, and a flower with n petals (negative inside, about 1 unit big). */
const RICH = `
vec3 gold(float t){ return mix(mix(vec3(.38,.20,.04),vec3(.90,.64,.20),smoothstep(0.,.55,t)), vec3(1.,.95,.74), smoothstep(.55,1.,t)); }
float bloom(vec2 p, float n){ float a = atan(p.y,p.x); return length(p)-.36-.14*abs(cos(a*n*.5)); }
float ends(){ return S(uProg*9.)*S((1.-uProg)*9.); }
`;

cat = 'kerala';
t('temple-door', 'Temple door', 'ക്ഷേത്രവാതിൽ', RICH + `
vec4 trans(vec2 uv){ vec2 p = P(uv), h = dim()*.5; float cl = uProg<.5 ? 1.-S(uProg/.42) : S((uProg-.55)/.45), g = cl*(h.x+.05), u = abs(p.x)-g; bool b = uProg>=.5; vec4 c = b ? B((uv-.5)*mix(.90,1.,cl)+.5) : A((uv-.5)*mix(.94,1.,cl)+.5); if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); if (u<0.) return dim(c, 1.-.65*(1.-cl)-.45*exp(u*12.)*ends()); // two carved wooden doors shut and open again
  float s = sign(p.x), v = p.y; vec3 w = mix(vec3(.23,.10,.045),vec3(.42,.21,.09),noise(vec2(u*46.,v*3.+s*5.))*.6+noise(vec2(u*120.,v*7.))*.4); float W0 = h.x, ph = .36, i = floor(v/ph+.5), y = v-i*ph; vec2 q = vec2(u-W0*.52, y), hb = vec2(W0*.52-.085, ph*.5-.035); float d = box(q,hb); w *= 1.-.55*smoothstep(.012,.0,abs(d))+.25*smoothstep(.010,.0,abs(d+.012))*step(q.y+q.x*.3,0.); w *= d<-.012 ? .86+.28*noise(vec2(q.x*30.,q.y*80.)) : 1.; vec3 br = gold(.34+.40*smoothstep(.10,-.10,q.x+q.y)+.16*noise(p*70.));
  float r = min(hb.x,hb.y)*.72, f = bloom(q/r/1.9,8.)*r*1.9; w = mix(w, w*.45, smoothstep(.016,.0,f)); w = mix(w, br*(.75+.4*smoothstep(-r*.9,.0,f)*.6), smoothstep(px(),-px(),f)); w = mix(w, gold(.9-length(q)/r), smoothstep(px(),-px(),length(q)-r*.26)); vec2 e = vec2(u-.034, (fract(v/.09)-.5)*.09); float st = length(e)-.0135; w = mix(w, w*.4, smoothstep(.010,.0,st)); w = mix(w, gold(.55-dot(e,vec2(30.,30.))*.6), smoothstep(px(),-px(),st)); w = mix(w, br*1.05, smoothstep(px(),-px(),abs(u-.004)-.004)); vec2 k = vec2(u-.105, v-.02); float rg = abs(length(k)-.050)-.0085; w = mix(w, w*.35, smoothstep(.016,.0,rg-.004)); w = mix(w, gold(.62-dot(k,vec2(6.,7.))), smoothstep(px(),-px(),rg)); w *= .72+.36*S(1.2-length(p-vec2(-.1,-.35))); return vec4(w*(1.-.35*cl), 1.); }`, { dur: 1.3 });
t('palm-leaf', 'Palm leaf', 'തെങ്ങോല', RICH + `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv), o = vec2(-dim().x*.5-.10, dim().y*.5+.10), d = p-o; float L = length(dim())*1.22, th = mix(.62,-2.35,S(uProg)), a = atan(d.y,d.x); vec4 c = a>th+.02*sin(length(d)*3.) ? B(uv) : A(uv); float sh = abs(a-th); c.rgb *= 1.-.5*exp(-max(sh-.24,0.)*7.)*ends(); // one big leaf turns round the lower left corner like a wiper
  for (int i=0;i<2;i++){ float I = float(i); vec2 q = rot(-(th+(I-.5)*.16))*d; q.y += .16*q.x*q.x/L*(1.-2.*I); float x = q.x/L, y = abs(q.y), len = .36*pow(max(sin(sat(x*.93+.05)*PI),0.),.55), u = (q.x-y*.85)/L*30.+step(0.,q.y)*.5, f = abs(fract(u)-.5), v = y/max(len,.001), n = hash1(floor(u)+I*50.); float lf = smoothstep(.46*(1.-v*v*v)+.02,.46*(1.-v*v*v)-.10,f)*step(v,1.-.14*n)*step(0.,x)*step(x,1.02), rb = smoothstep(.014*(1.1-x)+px(),.014*(1.1-x)-px(),y)*step(0.,x)*step(x,1.); vec3 g = mix(vec3(.05,.24,.06),vec3(.35,.62,.16),(1.-f*1.7)*.55+.35*n)*(I<.5?.72:1.); g = mix(g, vec3(.70,.78,.30), smoothstep(.06,.01,f)*.6); g = mix(g, vec3(.72,.70,.28)*(.8+.2*I), rb); float k = max(lf,rb); c.rgb *= 1.-.25*(1.-k)*smoothstep(1.25,.6,v)*step(0.,x)*step(x,1.); c = put(c, g, k); } return c; }`, { dur: 1.1 });
t('boat-wave', 'Boat wave', 'വള്ളംകളി', RICH + `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv); vec2 h = dim()*.5; float Lb = 1.25, X0 = mix(-h.x-Lb-.12, h.x+.42, uProg*mix(1.,uProg,.15)+.13*uProg*(1.-uProg)), bob = .016*sin(uProg*26.), y0 = h.y*.30+bob, s = (p.x-X0)/Lb, t = uProg*26.; float yy = p.y-y0; // a snake boat rushes past and the wave behind it brings the new clip
  float fr = X0+.52+.10*sin(p.y*7.+t*.4)+.045*sin(p.y*17.-t*.6)+.16*sin((p.y/h.y+.35)*1.6), e = fr-p.x; float k = smoothstep(px(),-px(),-e); vec4 c = mix(dim(A(uv),1.-.35*exp(min(e,0.)*12.)), B(uv+vec2(.03*sin(p.y*30.+t)*exp(-max(e,0.)*7.),0.)), k); float w = exp(-max(e,0.)*6.5)*k, fo = noise(vec2(p.x*20.-t*1.2,p.y*16.))*.6+noise(vec2(p.x*46.-t*2.,p.y*40.))*.4; c = put(c, mix(vec3(.03,.34,.46),vec3(.22,.72,.76),fo), w*.86); c = put(c, vec3(.95,1.,1.), smoothstep(.42,.66,fo+.42*exp(-abs(e)*20.)-.10)*exp(-abs(e-.02)*9.)*step(-.03,e));
  float keel = .040-.020*s*s, top = -.022-.34*pow(sat((.17-s)/.17),2.2)-.055*pow(sat((s-.86)/.14),2.), th = .050*(1.-.75*pow(sat((.17-s)/.17),1.3)), hull = max(max(top-yy, yy-min(keel,top+th+.045)), max(-s,s-1.)*Lb); c = put(c, vec3(.05,.32,.42)*(.8+.5*fo), smoothstep(.0,.02,yy-.012+.012*sin(p.x*34.+t))*smoothstep(.16,.03,yy)*step(-.12,s)*step(s,1.12)*.85);
  float m = (s-.24)*Lb/.062, j = floor(m), u = (fract(m)-.5)*.062; if (s>.24&&s<.90) { float rk = .010*sin(t+j*.25), d1 = length(vec2(u-rk*.4,yy+.078))-.0165, bd = box(vec2(u-rk*.2,yy+.040),vec2(.012,.024))-.006; vec2 z = rot(-.55-.45*sin(t))*vec2(u,yy+.030); float oar = box(z-vec2(0.,.070),vec2(.0022,.075))-.001; c = put(c, vec3(.93,.90,.84), smoothstep(px(),-px(),bd)); c = put(c, vec3(.33,.18,.10), smoothstep(px(),-px(),d1)); c = put(c, vec3(.96), smoothstep(px(),-px(),max(d1-.001,yy+.082))); c = put(c, vec3(.55,.32,.14), smoothstep(px(),-px(),oar)); }
  vec3 wd = mix(vec3(.10,.055,.035),vec3(.30,.16,.08),smoothstep(.06,-.03,yy-top)); c = put(c, wd, smoothstep(px(),-px(),hull)); c = put(c, gold(.65+.3*sin(s*40.)), smoothstep(.0040+px(),.0040-px(),abs(yy-top-.012))*step(hull,0.)+smoothstep(.006,.003,abs(fract(s*13.)-.5)*Lb/13.)*step(hull,-.004)*step(s,.24)*.8); return c; }`, { dur: 1.4 });
t('kuda', 'Temple umbrella', 'മുത്തുക്കുട', RICH + `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv); float M = length(dim()*.5)*1.16, R1 = M*S(uProg/.56)*1.02, R2 = M*1.04*S((uProg-.38)/.62), r = length(p), a = atan(p.y,p.x)+1.3*S(uProg)*1.5, n = 14., s = a/TAU*n, i = mod(floor(s),2.), f = (fract(s)-.5)*2.; float d = r-R1*(.955+.045*sqrt(max(1.-f*f,0.))); vec4 c = r<R2 ? B(uv) : A(uv); if (d>0.) { c = dim(A(uv), 1.-.5*exp(-d*13.)*ends()); float t = length(vec2(f*PI*R1/n, r-R1*.975-.028))-.0095; return put(c, gold(.75), smoothstep(px(),-px(),t)*ends()); } // a silk umbrella opens over the old clip, then its middle opens on the new one
  if (r>=R2) { vec3 g = i<.5 ? uColor : mix(uColor,vec3(1.,.80,.18),.93); float fold = 1.-.38*pow(abs(f),2.5), sh = .74+.34*fold*(.6+.4*sin(r*3./max(R1,.1)+1.)); g *= sh; float q = r/max(R1,.01), e = px()/max(R1,.01)*1.2; g = mix(g, gold(.45+.35*sin(a*3.+uProg*9.)+.2*fold), smoothstep(.013+e,.013-e,abs(q-.885))+smoothstep(.007+e,.007-e,abs(q-.835))+smoothstep(.006+e,.006-e,abs(q-.60))); vec2 z = vec2(f*PI*r/n, r-R1*.72)/max(R1*.16,.01); g = mix(g, gold(.62), smoothstep(.06,-.02,bloom(z,8.))); g = mix(g, uColor*.55, smoothstep(.05,-.02,length(z)-.13)); g = mix(g, gold(.55), smoothstep(.012,.004,(1.-abs(f))*PI*r/n)*.75); c = vec4(g*(1.-.25*exp(-(r-R2)*20.)*step(.001,R2)),1.); }
  float rm = abs(r-R2); return put(c, gold(.60+.38*sin(a*2.-uProg*8.)), smoothstep(.014+px(),.014-px(),rm)*step(.004,R2)*S((1.-uProg)*8.)); }`, { dur: 1.2, color: '#c3172c' });
t('kolam', 'Kolam', 'കോലം', RICH + `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv); const float N = 5.2; vec2 q = rot(PI*.25)*p*N, id = floor(q), f = fract(q), s = abs(id+.5); float r = hash(vec2(min(s.x,s.y),max(s.x,s.y))*1.7+3.); vec2 g = r<.45 ? vec2(1.-f.x,f.y) : f; float l1 = length(g), l2 = length(1.-g), d = min(abs(l1-.5),abs(l2-.5)), R = length(dim()*.5), rr = length(p)/R, dr = smoothstep(-.02,.05,S(uProg/.55)*1.12-rr-.02*sin(atan(p.y,p.x)*4.)), e = N*px()*1.4; float z = S(uProg*2.05-.72-.42*rr), dd = min(l1,l2), fill = max(step(dd,z*.52), step(1.-z*.62,abs(dd-.5)<.5 ? 1.-max(0.,dd-.5)*2.2 : 0.)*step(.52,dd)*step(.45,z)); fill = z>=1. ? 1. : fill; vec4 a = dim(A(uv), 1.-.45*S(uProg*4.)), c = mix(a,B(uv),fill); float fade = S((1.-uProg)*5.), hd = exp(-abs(S(uProg/.55)*1.12-rr)*14.)*(1.-S(uProg*2.-1.)); vec2 o = abs(fract(q+.5)-.5); c = put(c, vec3(.99,.36,.20), smoothstep(e,-e,length(o)-.062)*dr*fade*(1.-fill)); c = put(c, uColor*(.86+.20*noise(p*150.)), smoothstep(.055+e,.055-e,d)*dr*fade); return lit(c, vec3(1.,.90,.70)*(.018/(d*d+.03))*dr*fade*(.25+1.6*hd)*.55); }`, { dur: 1.2, color: '#fffaf0' });
t('pookalam', 'Flower rings', 'പൂക്കളം', RICH + `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv); float w = .115, r = length(p), M = length(dim()*.5), o1 = S(uProg/.56)*(M+w*1.6), o2 = S((uProg-.40)/.60)*(M+w*2.2)-w; vec4 c = r<o2 ? B(uv) : A(uv); if (r>=o2) c.rgb *= 1.-.55*exp(-max(r-o1,0.)*13.)*S(uProg*6.); // rings of flowers grow from the middle; the new clip follows inside
  for (int k=2;k>=0;k--){ float i = floor(r/w)+float(k)-1.; if (i<0.) continue; float rc = (i+.5)*w, t = sat((o1-rc)/(w*1.7)), u = sat((o2-rc)/(w*1.4)), sz = S(t)*(1.-S(u)); if (sz<=.01) continue; float n = max(5.,floor(TAU*rc/(w*.72)+.5)), a = atan(p.y,p.x)+(mod(i,2.)*2.-1.)*uProg*1.3+i*.7, m = (fract(a/TAU*n)-.5)*TAU/n*max(r,.001); vec2 z = vec2((r-rc)/(w*.80), m/(TAU/n*rc*.60)); float d = length(vec2(z.x+.22*z.y*z.y,z.y))-sz, e = px()/w*1.6; float h = mod(i,6.); vec3 g = h<.5 ? vec3(1.,.74,.05) : h<1.5 ? vec3(.93,.12,.12) : h<2.5 ? vec3(.98,.96,.90) : h<3.5 ? vec3(.74,.07,.30) : h<4.5 ? vec3(1.,.82,.08) : vec3(1.,.46,.04); if (i==0.) d = r/w-.95*sz; float hl = smoothstep(e,-e,abs(r-rc)/w-.55*sz)*step(1.,i)*sz; c = put(c, mix(vec3(.08,.30,.09),vec3(.20,.50,.14),noise(p*80.)), hl); c = put(c, g*(.80+.26*smoothstep(-1.,.8,z.x)+.18*(noise(vec2(m*150.,r*60.+i*9.))-.5))*mix(1.,.70,smoothstep(-.25,.0,d)), smoothstep(e,-e,d)); }
  return c; }`, { dur: 1.2 });
t('kasavu-cloth', 'Kasavu cloth', 'കസവുമുണ്ട്', RICH + `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv); float H = dim().y+.36, Y = mix(-dim().y*.5-.10, dim().y*.5+H+.10, S(uProg)*.55+uProg*.45), fl = sin(p.x*7.+uProg*8.)*.5+.5*sin(p.x*15.-uProg*11.+1.), y = Y-p.y+.028*fl*hill()*2., v = y/H; vec4 c = y<0. ? dim(A(uv),1.-.45*exp(y*13.)*ends()) : B(uv); if (v<0.) return c; if (v>1.) return dim(c, 1.-.45*exp(-(y-H)*13.)*ends()); // a gold-bordered cloth falls past the camera
  float fd = noise(vec2(p.x*5.+.6*sin(p.y*2.+uProg*3.),p.y*.7-uProg*1.5))*.62+noise(vec2(p.x*13.+p.y,p.y*1.3))*.38, th = .5+.5*sin(p.x*min(900.,uRes.x*1.2)), tw = .5+.5*sin(y*min(900.,uRes.y*.9)); vec3 g = vec3(.985,.955,.875)*(.70+.40*smoothstep(.18,.80,fd))*(.965+.035*th*tw*2.); float b = min(y,H-y), sh = .22+.62*smoothstep(.20,.78,fd)+.12*th+.40*exp(-pow((fract(p.x*.6+y*.5-uProg*1.1)-.5)*7.,2.)), e = px()*1.3; float n = 16., x = abs(fract(p.x*n*.5)-.5)*2.; vec3 gd = gold(sh); g = mix(g, gd, smoothstep(e,-e,abs(b-.085)-.060)); g = mix(g, gd, smoothstep(e,-e,abs(b-.172)-.005)+smoothstep(e,-e,abs(b-.190)-.0025)); float dm = abs(x-.5)*.125+abs(b-.085)-.036; g = mix(g, mix(vec3(.985,.955,.875)*(.75+.3*fd),gd*1.1,smoothstep(-.012+e,-.012-e,dm)), smoothstep(e,-e,dm)); g = mix(g, gd, smoothstep(e,-e,(b-.198)-.045*(1.-abs(fract(p.x*n)-.5)*2.))*step(.198,b)*.92); return vec4(g,1.); }`, { dur: 1.3 });
t('stage-curtain', 'Stage curtain', 'തിരശ്ശീല', RICH + `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv), h = dim()*.5; float up = uProg<.5 ? S(uProg/.40) : 1.-S((uProg-.58)/.42), sg = .035*(1.-pow(abs(p.x/h.x),2.))+.010*sin(p.x*9.+uProg*22.)*(.4+hill()), Y = mix(h.y+.06, -h.y-.06, up)+sg*(.3+.7*sin(up*PI)), y = p.y-Y; vec4 c = uProg<.5 ? A(uv) : B(uv); if (y<0.) return dim(c, 1.-.42*exp(y*14.)*ends()); // the hand-held curtain of the stage rises over the old clip and drops from the new one
  float fd = sin(p.x*21.+1.6*sin(p.y*2.3+uProg*9.)+3.*noise(vec2(p.x*3.,uProg*3.)))*.5+.5, sh = .60+.46*fd; float e = px()*1.4; vec2 q = vec2(p.x, p.y-Y-h.y-.02); vec2 b = vec2(h.x+.02-abs(p.x), y); float m = min(b.x,b.y); vec3 g = uColor; float st = floor(m/.032); g = m<.128 ? (st<.5 ? vec3(.99,.78,.14) : st<1.5 ? vec3(.06,.42,.24) : st<2.5 ? vec3(.96,.94,.88) : vec3(.10,.07,.22)) : uColor; float r = length(q), a = atan(q.y,q.x), ray = .245+.050*abs(sin(a*8.)); g = mix(g, vec3(.99,.76,.14), smoothstep(e,-e,r-ray)); g = mix(g, vec3(.97,.95,.90), smoothstep(e,-e,r-.205)); g = mix(g, vec3(.05,.42,.26), smoothstep(e,-e,r-.175)); g = mix(g, vec3(.98,.30,.42), smoothstep(e,-e,bloom(q/.33,8.)*.33)); g = mix(g, vec3(1.,.72,.76), smoothstep(e,-e,bloom(rot(.39)*q/.21,8.)*.21)); g = mix(g, vec3(.99,.80,.20), smoothstep(e,-e,r-.036)); g *= sh*(.9+.1*noise(p*90.)); g += .10*pow(fd,6.); return vec4(g*mix(1.,.78,smoothstep(0.,1.6,y)),1.); }`, { dur: 1.5, color: '#b3122a' });
t('deepam', 'Lamp flame', 'ദീപം', RICH + `
float fl(vec2 p){ float y = -p.y; float w = .30*sqrt(max(y+.32,0.))*pow(max(1.-(y+.32)/1.32,0.),.85)*1.55; float d = abs(p.x)-w; return y<-.32 ? length(p-vec2(0.,.32)) : y>1. ? length(p+vec2(0.,1.)) : d*.8; } // a flame about 1.3 high with its foot near 0
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv); float t = uProg*20., g = pow(uProg,2.6), S0 = .16*S(uProg*7.)+7.2*g*length(dim()*.5), wb = (1.-S(uProg*2.-.7)); vec2 q = p-vec2(0.,mix(.16,.62*S0*.42,S(uProg*1.3-.3))); q.x += (.013*sin(t*.9+q.y*7.)+.008*sin(t*2.1+q.y*15.))*wb*smoothstep(.1,-.25,q.y/max(S0,.05)*.5)*S0*2.2; float d = fl(q/S0)*S0, k = smoothstep(px(),-px(),d), glow = exp(-max(d,0.)*mix(9.,4.5,uProg)); vec4 a = dim(A(uv), mix(1.,.34,S(uProg*3.2))), b = B(uv); float in1 = -d/S0; vec3 f = mix(vec3(1.,.42,.06), vec3(1.,.86,.40), smoothstep(.0,.10,in1)); f = mix(f, vec3(1.,.98,.86), smoothstep(.07,.20,in1)); float m = S(uProg*2.6-1.0)*smoothstep(.02,.16,-d+.05*uProg); vec4 c = mix(a, mix(vec4(f,1.),b,m), k); return lit(c, vec3(1.,.55,.16)*glow*(1.-k*m)*1.15*S(uProg*8.)*(.92+.08*sin(t*2.3))*S((1.-uProg)*6.)); }`, { dur: 1.2 });
t('banana-leaf', 'Banana leaf', 'വാഴയില', RICH + `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv), h = dim()*.5; float W0 = h.x+.42, L = h.y*1.5+.25, X = mix(-h.x-W0-.10, h.x+W0+.10, S(uProg)*.5+uProg*.5); vec2 q = rot(-.16+.32*uProg)*(p-vec2(X,0.)); float y = q.y/L, sp = W0*pow(max(1.-y*y*y*y,0.),.5)*(1.+.02*sin(q.y*9.+uProg*6.)), d = abs(q.x)-sp; vec4 c = p.x<X ? B(uv) : A(uv); if (abs(y)>=1.||d>0.) return dim(c, 1.-.5*exp(-max(d,0.)*11.)*ends()); // a wide leaf glides by
  float s = q.x/sp, v = q.y+abs(q.x)*.42, vn = abs(fract(v*17.)-.5)*2., n = noise(vec2(v*40.,abs(q.x)*5.)), bend = .5+.5*sin(s*3.4+.5+uProg*2.); vec3 g = mix(vec3(.06,.27,.07),vec3(.36,.66,.17),.32+.40*bend+.22*n); g *= .86+.20*smoothstep(.0,.5,vn); g = mix(g, vec3(.62,.80,.34), smoothstep(.10,.0,vn)*.38); float rb = abs(q.x)/(.030*(1.-.5*y)); g = mix(g, vec3(.74,.84,.44)*(1.1-.45*rb), smoothstep(1.1,.9,rb)); g *= 1.-.35*smoothstep(3.2,1.,rb)*step(1.,rb); g = mix(g, vec3(.55,.62,.22), smoothstep(.022,.0,-d)*.7); g += .14*pow(sat(1.-abs(s-.42-.2*sin(q.y*2.))*2.6),3.); return vec4(g,1.); }`, { dur: 1.2 });
t('monsoon-wash', 'Monsoon wash', 'മഴ കഴുകൽ', RICH + `
vec4 trans(vec2 uv){ if (uProg<=0.) return A(uv); if (uProg>=1.) return B(uv); vec2 p = P(uv); float h = hill(), t = uProg*2.4, a = noise(vec2(p.x*7.,p.y*1.1-t*2.2)), b = noise(vec2(p.x*19.,p.y*1.9-t*3.6)), n = a*.62+b*.38, e = .012; float gx = (noise(vec2((p.x+e)*7.,p.y*1.1-t*2.2))-a)*.62+(noise(vec2((p.x+e)*19.,p.y*1.9-t*3.6))-b)*.38; vec2 o = vec2(gx*1.5,-.05*(n-.3))*h; float k = S((uProg*1.75-.42-uv.y*.55-(n-.5)*.75)*2.4); vec4 c = mix(Am(uv+o), Bm(uv+o), k); c.rgb = mix(c.rgb, c.rgb*vec3(.80,.93,1.)+.05, h); float st = 0.; for (int i=0;i<3;i++){ float I = float(i), m = 30.-7.*I, x = (p.x+p.y*.10)*m+I*3.7, j = floor(x); st += smoothstep(.09,.01,abs(fract(x)-.5))*smoothstep(.70,1.,fract(p.y*(1.+.25*I)-uProg*(9.+2.*I)+hash1(j+I*9.)*7.)); } return lit(c, vec3(.82,.93,1.)*(st*.55+sat(gx*9.)*.55+.30*smoothstep(.72,.95,n))*h); }`, { dur: 1.1 });

export const TRANSITIONS = out;

/** The one people put together themselves. What they chose comes in as numbers, see ownUniforms below. */
export const OWN_TRANS: TransDef = {
  id: 'own', name: 'Own', ml: 'സ്വന്തം', cat: 'own', dur: 0.8, color: '#ffffff', glsl: H + SHAPE + `
uniform vec4 uO1, uO2, uO3; // direction x and y, distance, zoom; turn, blur, softness, kind; flash, shake, colour split, how far the movement is
float reach(){ vec2 d = dim(); return abs(uO1.x)*d.x+abs(uO1.y)*d.y; }
/** Where a picture is read. g: 0..1 while the old one leaves, -1..0 while the new one comes. */
vec2 from(vec2 p, float g){ return U(rot(uO2.x*g)*(p-uO1.xy*uO1.z*reach()*g)*exp(-1.4*uO1.w*g)); }
float ray(vec2 p){ // how far the outline of a heart is from its middle, towards p
  vec2 u = normalize(p+1e-5); float a = .3, b = .8;
  for (int i = 0; i < 8; i++) { float m = (a+b)*.5; if (heart(u*m)<0.) a = m; else b = m; }
  return a;
}
float order(vec2 p){ // 0..1: when each place turns
  vec2 d = dim(); float R = length(d)*.5, k = uO2.w, l = dot(p,uO1.xy)/reach()+.5;
  if (k<1.5) return l;
  if (k<2.5) return length(p)/R;
  if (k<3.5) return (abs(p.x)+abs(p.y))/(d.x+d.y)*2.;
  if (k<4.5) { float s = TAU/5., a = abs(mod(atan(p.x,-p.y)+s*.5,s)-s*.5); return length(p)/R*.46*(cos(a)+2.322*sin(a)); }
  if (k<5.5) return length(p)/R*.396/ray(p);
  if (k<6.5) return fract(atan(p.x,-p.y)/TAU+1.);
  if (k<7.5) return fract(l*7.-.0001);
  vec2 c = floor((p+d*.5)*9.);
  if (k<8.5) return mix(hash(c+3.7), l, .35);
  return sat((fbm(p*3.2+7.)-.22)*1.55*.75+l*.25);
}
float cover(float o, float e){ return uO2.w<.5 ? S((e-.5)/max(uO2.z,.004)+.5) : W(o, max(uO2.z*.7,.004), e); }
vec4 trans(vec2 uv){
  vec2 p = P(uv); float h = hill(), e = uO3.w, tw = uProg*43.;
  p += uO3.y*h*.07*vec2(sin(tw)+.6*sin(tw*2.3+1.), cos(tw*1.31)+.6*cos(tw*2.9));
  float o = order(P(uv)), still = step(abs(uO1.z)+abs(uO1.w)+abs(uO2.x), .001), blur = uO2.y, spl = uO3.z*h;
  int n = blur*h+spl > .002 ? 16 : 1; float j = n>1 ? ign()-.5 : 0.;
  vec4 s = vec4(0.); vec3 w = vec3(0.);
  for (int i = 0; i < 16; i++) {
    if (i >= n) break;
    float f = n>1 ? (float(i)+.5+j)/float(n)-.5 : 0., q = e+f*uA*blur*.32, a = float(i)*2.399963+j*TAU;
    vec2 at = p+still*blur*h*.09*sqrt((float(i)+.5)/float(n))*vec2(cos(a),sin(a))+spl*.09*f*(abs(uO1.z)>.001 ? uO1.xy : normalize(p+1e-4));
    float k = cover(o, uO2.w<.5 ? q : e);
    vec4 c = vec4(0.);
    if (k<.999) c += Am(from(at,q))*(1.-k);
    if (k>.001) c += Bm(from(at,q-1.))*k;
    vec3 v = mix(vec3(1.), max(vec3(.5-f*2.4, 1.-abs(f)*2.4, .5+f*2.4), 0.), step(.001,spl));
    s += vec4(c.rgb*v, c.a); w += v;
  }
  s = vec4(s.rgb/w, s.a/float(n)); s.rgb = min(s.rgb, vec3(s.a));
  if (uO3.x>0.) { s = lit(s, uColor*uO3.x*h*1.6); s = put(s, uColor, S(uO3.x*h*1.5-.5)); }
  return s;
}`,
};
/** What the maker starts with. */
export const OWN0: OwnTrans = { how: 'fade', dir: 180, move: 0.3, zoom: 0, turn: 0, blur: 0.5, soft: 0.5, flash: 0, color: '#ffffff', shake: 0, split: 0, e: 'inout' };
export const HOWS: readonly OwnTrans['how'][] = ['fade', 'line', 'circle', 'diamond', 'star', 'heart', 'clock', 'blinds', 'blocks', 'cloud'];
/** Something to be surprised by: one to three movements, now and then a flash, a shake or split colours. */
export function ownRandom(r = Math.random): OwnTrans {
  const one = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)], some = (chance: number, v: () => number) => (r() < chance ? Math.round(v() * 100) / 100 : 0), sign = () => (r() < 0.5 ? -1 : 1);
  const o: OwnTrans = {
    how: r() < 0.45 ? 'fade' : one(HOWS), dir: one([0, 45, 90, 135, 180, 225, 270, 315]), move: some(0.55, () => 0.2 + r() * 0.8), zoom: some(0.5, () => sign() * (0.25 + r() * 0.75)), turn: some(0.35, () => sign() * one([20, 45, 90, 180, 360])),
    blur: some(0.75, () => 0.3 + r() * 0.7), soft: one([0.05, 0.2, 0.5, 0.9]), flash: some(0.3, () => 0.3 + r() * 0.7), color: one(['#ffffff', '#ffd23f', '#ff8a00', '#e5482d', '#3aa0ff', '#e05ad0']), shake: some(0.2, () => 0.3 + r() * 0.7), split: some(0.25, () => 0.3 + r() * 0.7),
    e: one<OwnTrans['e']>(['inout', 'inout', 'out', 'backOut', [0.75, 0, 0.2, 1], [0.1, 0.9, 0.2, 1]]),
  };
  return o.how === 'fade' && !o.move && !o.zoom && !o.turn && !o.flash && !o.shake && !o.split ? { ...o, zoom: 0.6 } : o;
}
/** Its numbers at `t`, 0..1. The blur is that of a camera: as long as things move at that moment. */
export function ownUniforms(o: OwnTrans, t: number) {
  const a = (o.dir * Math.PI) / 180, d = 0.01, from = Math.max(0, t - d), to = Math.min(1, t + d);
  return {
    uO1: [Math.cos(a), Math.sin(a), o.move, o.zoom], uO2: [(o.turn * Math.PI) / 180, o.blur, o.soft, HOWS.indexOf(o.how)], uO3: [o.flash, o.shake, o.split, ease(o.e, t)],
    uA: (ease(o.e, to) - ease(o.e, from)) / (to - from),
  };
}
export const TRANSITION_CATS: [id: string, en: string, ml: string][] = [
  ['basic', 'Basic', 'അടിസ്ഥാനം'], ['camera', 'Camera', 'ക്യാമറ'], ['slide', 'Slide', 'സ്ലൈഡ്'], ['wipe', 'Wipe', 'തുടച്ചുമാറ്റൽ'],
  ['light', 'Light', 'വെളിച്ചം'], ['3d', '3D', '3D'], ['kerala', 'Kerala', 'കേരളം'], ['shape', 'Shapes', 'രൂപങ്ങൾ'], ['distort', 'Distort', 'രൂപമാറ്റം'], ['glitch', 'Glitch', 'ഗ്ലിച്ച്'],
];
