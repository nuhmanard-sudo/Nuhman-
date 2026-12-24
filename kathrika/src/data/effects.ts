/** Video effects. See fxSource in engine/gl/shaders.ts for the helpers each one can use. */
import type { FxDef } from './types';

/**
 * Helpers shared by all effects. Places called `p` are centred and measured in short sides of the picture,
 * so shapes keep their size on every ratio; P() and U() convert from and to texture coordinates.
 */
const H = `
float asp(){ return uRes.x/uRes.y; }
float px(){ return 1./min(uRes.x,uRes.y); }
vec2 P(vec2 uv){ return (uv-.5)*uRes/min(uRes.x,uRes.y); }
vec2 U(vec2 p){ return p*min(uRes.x,uRes.y)/uRes+.5; }
// half the picture's size in the units of p
vec2 hs(){ return .5*uRes/min(uRes.x,uRes.y); }
// straight colour of a premultiplied sample, and back
vec3 un(vec4 c){ return c.a>.002 ? c.rgb/c.a : vec3(0.); }
vec4 pm(vec3 c, float a){ return vec4(clamp(c,0.,1.)*a, a); }
// shine light on the picture; paint over it
vec4 lit(vec4 c, vec3 l){ c.rgb += (1.-exp(-max(l,0.)))*(c.a-c.rgb); return c; }
vec4 put(vec4 c, vec3 col, float k){ c.rgb = mix(c.rgb, col*c.a, sat(k)); return c; }
// even noise that hides the steps of a multi-tap blur
float ign(){ return fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))); }
// one layer of drifting cells: s cells per short side moving by v cells a second; returns the place inside the cell, -.5 to .5
vec2 cell(vec2 p, float s, vec2 v, float L, out vec2 id){ vec2 q = p*s-v*uTime+L*7.31; q.y += hash1(floor(q.x)+L*31.7)*7.; id = floor(q)+L*57.; return fract(q)-.5; }
`;

const out: FxDef[] = [];
let cat = '';
const e = (id: string, name: string, ml: string, glsl: string, o: Partial<FxDef> = {}) => out.push({ id, name, ml, cat, glsl: H + glsl, ...o });

cat = 'basic';
e('blur', 'Blur', 'ബ്ലർ', `vec4 fx(vec2 uv){ return mix(T(uv), B(uv), sat(uAmt*1.4)); }`, { blur: 0.03 });
e('cover', 'Solid colour', 'ഒറ്റ നിറം', `vec4 fx(vec2 uv){ return put(T(uv), uColor, uAmt); }`, { color: '#101010', amt: 1, show: 0.6 });
e('pixelate', 'Pixelate', 'പിക്സൽ', `
vec4 fx(vec2 uv){ float n = mix(160., 9., sqrt(uAmt)*mix(.6,1.,uA)); vec2 g = vec2(n*uRes.x/uRes.y, n);
  vec2 q = (floor(uv*g)+.5)/g; return mix(T(uv), T(q), step(.001,uAmt)); }`, { a: { name: 'Size', ml: 'വലിപ്പം', def: 0.5 }, amt: 0.5 });
e('sharpen', 'Crisp', 'മൂർച്ച', `
vec4 fx(vec2 uv){ vec2 d = vec2(1./asp(),1.)*max(1./uRes.y,.0011); vec4 c = T(uv);
  vec3 n = T(uv+vec2(d.x,0.)).rgb+T(uv-vec2(d.x,0.)).rgb+T(uv+vec2(0.,d.y)).rgb+T(uv-vec2(0.,d.y)).rgb;
  c.rgb += ((c.rgb-n*.25)*2.6+(c.rgb-B(uv).rgb)*mix(.3,1.5,uA))*uAmt; return c; }`, { blur: 0.014, a: { name: 'Depth', ml: 'ആഴം', def: 0.5 } });
e('soft-skin', 'Soft skin', 'മൃദുചർമ്മം', `
vec4 fx(vec2 uv){ vec4 c = T(uv), b = B(uv); vec3 d = c.rgb-b.rgb; float k = smoothstep(.05,.2,abs(luma(d))*2.2);
  vec3 s = b.rgb+d*mix(.12,1.,k); s = screen(s, s*s*.16); return vec4(mix(c.rgb, s, sat(uAmt*1.2)), c.a); }`, { blur: 0.009 });
e('vignette', 'Vignette', 'ഇരുണ്ട അരിക്', `
vec4 fx(vec2 uv){ vec2 q = (uv-.5)*vec2(1.,.92); float r = length(q)*(1.+.13*uB*sin(uTime*2.6));
  return put(T(uv), uColor, smoothstep(mix(.12,.42,uA), mix(.62,.86,uA), r)*uAmt*1.05); }`, { color: '#000000', a: { name: 'Size', ml: 'വലിപ്പം', def: 0.45 }, b: { name: 'Pulse', ml: 'മിടിപ്പ്', def: 0.5 } });
e('edge-blur', 'Edge blur', 'അരിക് മങ്ങൽ', `
vec4 fx(vec2 uv){ vec2 p = P(uv)-vec2(0.,mix(-.5,.5,uB)*hs().y); float r = length(p*vec2(1.,.8)), R = mix(.1,.42,uA);
  vec4 c = mix(T(uv), B(uv), smoothstep(R, R+.24, r)*sat(uAmt*1.3)); c.rgb *= 1.-.28*uAmt*smoothstep(R,R+.6,r); return c; }`,
  { blur: 0.028, a: { name: 'Clear area', ml: 'തെളിഞ്ഞ ഭാഗം', def: 0.45 }, b: { name: 'Height', ml: 'ഉയരം', def: 0.45 } });
e('tilt-shift', 'Tilt shift', 'ടിൽറ്റ് ഷിഫ്റ്റ്', `
vec4 fx(vec2 uv){ float d = abs(uv.y-mix(.15,.85,uA)), w = mix(.03,.25,uB), k = smoothstep(w, w+.26, d);
  vec4 c = mix(T(uv), B(uv), k*sat(uAmt*1.3)); vec3 u = un(c); float l = luma(u);
  u = mix(vec3(l), u, 1.+.38*uAmt); u = mix(u, u*u*(3.-2.*u), .35*uAmt); return uAmt>0. ? pm(u, c.a) : c; }`,
  { blur: 0.02, a: { name: 'Position', ml: 'സ്ഥാനം', def: 0.55 }, b: { name: 'Width', ml: 'വീതി', def: 0.35 } });
e('focus-hunt', 'Focus hunt', 'ഫോക്കസ് തേടൽ', `
vec4 fx(vec2 uv){ float f = uTime*mix(.25,.9,uA), k = smoothstep(.15,.95,noise(vec2(floor(f)+smoothstep(.0,.55,fract(f)), 4.)*vec2(1.9,1.)));
  k *= .9+.1*sin(uTime*19.); uv = (uv-.5)*(1.-.035*k*uAmt)+.5; return mix(T(uv), B(uv), sat(k*1.5*uAmt)); }`, { blur: 0.028, a: { name: 'Speed', ml: 'വേഗം', def: 0.5 }, amt: 1 });
e('radial-blur', 'Zoom blur', 'സൂം ബ്ലർ', `
vec4 fx(vec2 uv){ vec2 c = vec2(.5, mix(.1,.9,uA)), d = (uv-c)*.5*uAmt*smoothstep(mix(.0,.3,uB), mix(.3,.9,uB), length(P(uv)-P(c))); float j = ign(); vec4 s = vec4(0.);
  for (int i=0;i<14;i++) s += T(uv-d*(float(i)+j)/14.); return s/14.; }`, { a: { name: 'Height', ml: 'ഉയരം', def: 0.45 }, b: { name: 'Clear area', ml: 'തെളിഞ്ഞ ഭാഗം', def: 0.2 } });
e('spin-blur', 'Spin blur', 'കറങ്ങും ബ്ലർ', `
vec4 fx(vec2 uv){ vec2 c = vec2(0.,mix(-.4,.4,uA)*2.*hs().y), p = P(uv)-c; float j = ign()-.5, k = .5*uAmt*smoothstep(mix(.0,.3,uB), mix(.25,.7,uB), length(p)); vec4 s = vec4(0.);
  for (int i=0;i<15;i++) s += M(U(rot(k*((float(i)+j)/14.-.5))*p+c)); return s/15.; }`, { a: { name: 'Height', ml: 'ഉയരം', def: 0.45 }, b: { name: 'Clear area', ml: 'തെളിഞ്ഞ ഭാഗം', def: 0.3 } });
e('motion-blur', 'Motion blur', 'ചലന ബ്ലർ', `
vec4 fx(vec2 uv){ float a = (uA-.5)*PI, j = ign()-.5; vec2 d = vec2(cos(a),sin(a))*.16*uAmt*vec2(1./max(asp(),1.),min(asp(),1.)); vec4 s = vec4(0.);
  for (int i=0;i<15;i++) s += M(uv+d*((float(i)+j)/14.-.5)); return s/15.; }`, { a: { name: 'Angle', ml: 'കോൺ', def: 0.5 }, amt: 0.6 });
e('fisheye', 'Fisheye', 'മീൻകണ്ണ്', `
vec4 fx(vec2 uv){ vec2 p = P(uv); float R = dot(hs(),hs()), r = dot(p,p), k = uAmt*uAmt*mix(1.5,7.,uA), g = uAmt*.5; vec4 c;
  c = T(U(p*(1.+k*r)/(1.+k*R))); c.r = T(U(p*(1.+(k+g)*r)/(1.+(k+g)*R))).r; c.b = T(U(p*(1.+(k-g)*r)/(1.+max(k-g,0.)*R))).b;
  c.rgb *= 1.-.75*uAmt*smoothstep(.35,1.05,r/R); return c; }`, { a: { name: 'Bend', ml: 'വളവ്', def: 0.4 } });
e('zoom-lens', 'Magnifier', 'ഭൂതക്കണ്ണാടി', `
vec4 fx(vec2 uv){ vec2 p = P(uv), o = vec2(sin(uTime*.83), sin(uTime*1.13+.8))*(hs()-.16)*.8; float R = mix(.12,.34,uB), d = length(p-o), k = smoothstep(0.,.3,uAmt), e = px()*1.5;
  vec4 c = T(uv); c.rgb *= 1.-.5*k*smoothstep(R+.09,R,length(p-o-vec2(.012,.03)));
  float z = 1./mix(1., mix(1.6,4.,uA), uAmt), u = d/R; vec4 g = T(U(o+(p-o)*mix(z, 1., .55*u*u*u*u)));
  g = lit(g, vec3(.35)*smoothstep(.5,1.,u)*max(0.,dot(p-o,vec2(-.7,-.7))/R)); c = mix(c, g, smoothstep(e,-e,d-R)*k);
  float m = .5+.5*sin(atan(p.y-o.y,p.x-o.x)*2.+.8); return put(c, mix(vec3(.16,.17,.2),vec3(.95,.96,1.),m*m), smoothstep(.009+e,.009,abs(d-R-.004))*k); }`,
  { a: { name: 'Zoom', ml: 'സൂം', def: 0.4 }, b: { name: 'Size', ml: 'വലിപ്പം', def: 0.5 } });
e('push-in', 'Push in', 'അടുത്തേക്ക്', `
vec4 fx(vec2 uv){ float s = 1.+uProg*uAmt*mix(.25,1.4,uA); vec2 c = vec2(.5, mix(.2,.8,uB)); return T((uv-c)/s+c); }`,
  { a: { name: 'Distance', ml: 'ദൂരം', def: 0.4 }, b: { name: 'Height', ml: 'ഉയരം', def: 0.4 } });
e('mirror', 'Mirror', 'കണ്ണാടി', `
vec4 fx(vec2 uv){ uv.x += (uA-.5)*.6*uAmt; float m = mix(1.,.5,uAmt)+(uA-.5)*.6*uAmt; return M(vec2(uv.x>m ? 2.*m-uv.x : uv.x, uv.y)); }`, { a: { name: 'Shift', ml: 'നീക്കം', def: 0.5 }, amt: 1 });
e('mirror-down', 'Floor mirror', 'തറക്കണ്ണാടി', `
vec4 fx(vec2 uv){ float m = mix(1., mix(.45,.8,uA), uAmt), d = uv.y-m; if (d<=0.) return T(uv);
  vec4 c = mix(T(vec2(uv.x,m-d)), B(vec2(uv.x,m-d)), sat(d*3.)); c.rgb *= 1.-.75*smoothstep(-.05,.5,d); return c; }`, { blur: 0.012, a: { name: 'Line', ml: 'വര', def: 0.4 }, amt: 1 });

cat = 'light';
e('bloom', 'Bloom', 'ബ്ലൂം', `
vec4 fx(vec2 uv){ vec4 c = T(uv); vec3 b = max(B(uv).rgb-mix(.55,.1,uA),0.)*2.; c.rgb = screen(c.rgb, b*uAmt); return c; }`, { blur: 0.045, a: { name: 'Reach', ml: 'വ്യാപ്തി', def: 0.5 } });
e('dream', 'Dream glow', 'സ്വപ്നവെളിച്ചം', `
vec4 fx(vec2 uv){ vec4 c = T(uv), b = B(uv); float k = uAmt*(.9+.1*sin(uTime*1.4)); vec3 g = b.rgb*b.rgb/max(b.a,.01);
  vec3 o = c.rgb*.86+g*.9*(c.a-c.rgb*.7); o = mix(o, vec3(luma(o)), .12)*mix(vec3(1.), uColor, .22)+.045*c.a; return vec4(mix(c.rgb, o, k), c.a); }`, { blur: 0.032, color: '#ffc9de' });
e('halation', 'Halation', 'ചെമ്പ്രഭ', `
vec4 fx(vec2 uv){ vec4 c = T(uv); vec3 b = B(uv).rgb; float m = max(b.r,max(b.g,b.b)), h = smoothstep(mix(.6,.1,uA), mix(1.,.65,uA), m)*smoothstep(-.05,.5,m-max(c.r,max(c.g,c.b))+.08);
  return lit(c, uColor*h*2.1*uAmt); }`, { blur: 0.016, color: '#ff4a1c', a: { name: 'Reach', ml: 'വ്യാപ്തി', def: 0.6 } });
e('light-leak', 'Light leak', 'വെളിച്ചച്ചോർച്ച', `
vec4 fx(vec2 uv){ float t = uTime*.6; vec3 l = vec3(0.);
  for (int i=0;i<2;i++){ float f = float(i), x = i==0 ? uv.x : 1.-uv.x, y = uv.y-.05-.9*noise(vec2(t*.5+f*31.,2.+f)), w = noise(vec2(uv.y*3.-t*.8,f+t*.4));
    float k = exp(-sqr(x*(3.3-1.7*w))*2.6-y*y*7.)*(.12+.98*smoothstep(.2,.75,noise(vec2(t*1.3+f*9.4,7.)))); l += mix(vec3(.85,.05,.3), vec3(1.,.36,.04), sat(k*1.3))*k*1.5+vec3(1.,.72,.3)*k*k*k*2.4; }
  return lit(T(uv), mix(l, l.bgr*vec3(1.2,.7,1.), uA)*uAmt*1.1); }`, { a: { name: 'Cool', ml: 'തണുത്ത നിറം', def: 0 } });
e('lens-flare', 'Lens flare', 'ലെൻസ് തിളക്കം', `
vec4 fx(vec2 uv){ vec2 p = P(uv), s = (vec2(uA,uB)*2.-1.)*.92*hs()+vec2(.05*sin(uTime*.6),.03*sin(uTime*.8+1.)), d = p-s; float r = length(d), k = .85+.15*noise(vec2(uTime*3.,1.)); vec2 n = d/max(r,1e-3);
  vec3 l = uColor*(.011/(r*r+.003)+.05/(r+.12))*k; l += uColor*pow(noise(n*3.7+uTime*.12)*noise(n*9.-uTime*.2),1.5)*.16/(r+.05)*k;
  l += vec3(.3,.55,1.)*exp(-abs(d.y)*110.)*exp(-abs(d.x)*2.4)*.9*k;
  l += (.5+.5*cos(TAU*((r-.36)*9.+vec3(.0,.33,.67))))*smoothstep(.055,.0,abs(r-.39))*.32*smoothstep(.2,.9,noise(n*1.7+4.));
  for (int i=1;i<7;i++){ float f = float(i), R = .03+.075*hash1(f*3.7), q = length(p-s*(1.-f*.36))/R; l += hsv2rgb(vec3(hash1(f*1.9)*.55+.02,.65,1.))*smoothstep(1.,.9,q)*(.25+.75*q*q*q)*.16; }
  return lit(T(uv), l*uAmt*1.25); }`, { color: '#ffd59a', a: { name: 'Across', ml: 'കുറുകെ', def: 0.24 }, b: { name: 'Height', ml: 'ഉയരം', def: 0.16 } });
e('god-rays', 'Sun rays', 'സൂര്യകിരണം', `
vec4 fx(vec2 uv){ vec2 s = vec2(mix(-.25,1.25,uA),-.14), d = uv-s; float j = ign(); vec3 l = vec3(0.);
  for (int i=0;i<12;i++){ float k = (float(i)+j)/12.; l += max(B(uv-d*k*.7).rgb-.45,0.)*(1.-k); }
  float a = atan(d.x*asp(),d.y), r = noise(vec2(a*15.,uTime*.3))*.6+noise(vec2(a*37.+9.,-uTime*.45))*.4;
  l = l*.4+uColor*smoothstep(.36,.82,r)*1.1*exp(-length(d)*1.25); vec4 c = T(uv); c.rgb *= 1.-.15*uAmt; return lit(c, l*uColor*uAmt*1.35); }`, { blur: 0.008, color: '#ffe6b0', a: { name: 'Across', ml: 'കുറുകെ', def: 0.2 } });
e('bokeh', 'Bokeh', 'ബോക്കെ', `
vec4 fx(vec2 uv){ vec2 p = P(uv), id; vec3 l = vec3(0.), h = rgb2hsv(uColor);
  for (int i=0;i<4;i++){ float L = float(i); vec2 f = cell(p, 1.7+L*.9, vec2(.05*(L-1.5),-.07-.03*L), L, id), r = hash2(id); float R = mix(.12,.30,r.y)*mix(.7,1.15,uA); f -= (r-.5)*(.96-2.*R); float d = length(f);
    l += hsv2rgb(vec3(fract(h.x+(r.x-.5)*.16+1.), h.y*(.6+.5*r.y), 1.))*smoothstep(R,R*.93,d)*(.35+.65*smoothstep(R*.55,R,d))*pow(.5+.5*sin(uTime*(.6+r.x)+r.y*40.),1.5)*.75; }
  return lit(T(uv), l*uAmt); }`, { color: '#ffb04d', a: { name: 'Size', ml: 'വലിപ്പം', def: 0.6 } });
e('twinkle', 'Twinkle', 'മിന്നിത്തിളക്കം', `
vec4 fx(vec2 uv){ vec2 p = P(uv); vec3 l = vec3(0.);
  for (int i=0;i<4;i++){ float L = float(i), s = 3.6+L*2.6; mat2 m = rot(L*.5); vec2 q = m*p*s+L*3.7, id = floor(q), r = hash2(id+L*17.), o = .3+.4*r; vec3 h = B(U((id+o-L*3.7)*m/s)).rgb;
    float t = sqr(max(0.,sin(uTime*(1.4+2.*r.x)+r.y*40.))), k = smoothstep(mix(.85,.12,uA), mix(1.,.55,uA), luma(h))*t*step(hash(id+L*5.),mix(.2,.9,uA)); vec2 f = (fract(q)-o)*m; float d = length(f);
    l += (h+.5)*k*(.0036/(abs(f.x*f.y)+.0013)+.012/(d*d+.006))*smoothstep(.3,.02,d); }
  return lit(T(uv), l*uAmt*1.6); }`, { blur: 0.004, a: { name: 'How many', ml: 'എണ്ണം', def: 0.62 } });
e('anamorphic', 'Blue streaks', 'നീലക്കീറുകൾ', `
vec4 fx(vec2 uv){ float j = ign()-.5, m = 0., a = 0.;
  for (int i=-7;i<=7;i++){ float k = (float(i)+j)/7.5; vec3 b = B(uv+vec2(k*mix(.25,.7,uA),0.)).rgb; float v = max(b.r,max(b.g,b.b)); a += v/15.; m += smoothstep(.45,.95,v)*sqr(1.-abs(k)); }
  return lit(T(uv), uColor*m*(1.-a)*(1.-a)*uAmt*1.7); }`, { blur: 0.006, color: '#3f8cff', a: { name: 'Length', ml: 'നീളം', def: 0.5 } });
e('flash', 'Flash', 'ഫ്ലാഷ്', `
vec4 fx(vec2 uv){ float k = exp(-fract(uTime*mix(.5,3.,uA)-.02)*5.)*uAmt; vec4 c = T(uv); c.rgb *= 1.+1.6*k; return lit(c, uColor*k*k*3.); }`, { color: '#ffffff', a: { name: 'Speed', ml: 'വേഗം', def: 0.3 } });
e('strobe', 'Strobe', 'സ്ട്രോബ്', `
vec4 fx(vec2 uv){ float f = fract(uTime*mix(2.,10.,uA)); vec4 c = T(uv); c.rgb *= 1.-uAmt*step(.45,f)*.95; return lit(c, vec3(smoothstep(.2,.0,f)*uB*uAmt*1.5)); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.35 }, b: { name: 'White', ml: 'വെള്ള', def: 0.4 } });
e('neon-edges', 'Neon edges', 'നിയോൺ അരിക്', `
float g1(vec2 uv){ return luma(T(uv).rgb); }
vec4 fx(vec2 uv){ vec2 s = vec2(1./asp(),1.)*mix(.0012,.0032,uB); vec2 g = vec2(g1(uv+vec2(s.x,0.))-g1(uv-vec2(s.x,0.)), g1(uv+vec2(0.,s.y))-g1(uv-vec2(0.,s.y)));
  vec4 c = T(uv); float k = smoothstep(.04,.5,length(g)*1.9), w = length(c.rgb-B(uv).rgb); vec3 h = hsv2rgb(vec3(fract(uA+uv.y*.35+.12*sin(uTime*.9+uv.x*3.)+uTime*.07),.78,1.));
  c.rgb *= 1.-.8*uAmt; return lit(c, (h*k*4.5+vec3(k*k*1.2)+h*w*3.)*uAmt*(.85+.15*sin(uTime*9.))); }`, { blur: 0.012, a: { name: 'Hue', ml: 'നിറം', def: 0.8 }, b: { name: 'Width', ml: 'വീതി', def: 0.4 } });
e('spotlight', 'Spotlight', 'സ്പോട്ട്‌ലൈറ്റ്', `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(), o = vec2(sin(uTime*.8)*.26, .05+.12*sin(uTime*.55)), s = vec2(o.x*-.4,-h.y-.12), a = normalize(o-s), d = p-s; float L = length(o-s), y = dot(d,a), x = abs(dot(d,vec2(-a.y,a.x))), R = mix(.18,.42,uA);
  float pool = smoothstep(1.1,.8,length((p-o)/vec2(R,R*1.15))), w = R*max(y,1e-3)/L, cone = step(1e-3,y)*smoothstep(w,w*.35,x)*smoothstep(L*1.25,L*.1,y); // no light behind the lamp
  vec4 c = T(uv); c.rgb *= mix(1., mix(.12,1.12,pool), uAmt); return lit(c, uColor*(cone*.5*(.8+.2*noise(p*5.+uTime*.4))+pool*.07)*uAmt); }`, { color: '#fff0cf', a: { name: 'Size', ml: 'വലിപ്പം', def: 0.55 } });
e('disco', 'Disco lights', 'ഡിസ്കോ ലൈറ്റ്', `
vec4 fx(vec2 uv){ vec2 p = P(uv), q = vec2(p.x*(1.-.35*p.y)*5.+uTime*.9, p.y*5.+uTime*.12); q.x += .5*mod(floor(q.y),2.); vec2 id = floor(q), r = hash2(id), f = fract(q)-.5-(r-.5)*.3; vec4 c = T(uv); c.rgb *= 1.-.45*uAmt;
  vec3 l = hsv2rgb(vec3(r.x,.7,1.))*smoothstep(.3,.08,length(f*vec2(.8,1.25)))*(.5+.5*sin(uTime*3.+r.y*30.))*1.1; vec2 d = p-vec2(0.,-hs().y-.1);
  for (int i=0;i<4;i++){ float a = sin(uTime*.9+float(i)*1.9)*.75; l += hsv2rgb(vec3(fract(float(i)*.27+uTime*.06),.85,1.))*smoothstep(.13,.0,abs(atan(d.x,d.y)-a))*exp(-length(d)*.75)*1.1; }
  return lit(c, l*uAmt); }`);
e('rainbow-light', 'Rainbow light', 'മഴവിൽ വെളിച്ചം', `
vec4 fx(vec2 uv){ vec2 p = P(uv); vec3 l = vec3(0.);
  for (int i=0;i<4;i++){ float L = float(i), a = -.75+.3*sin(L*2.3)+.05*sin(uTime*.4+L), w = .05+.10*hash1(L+3.); vec2 q = rot(a)*p; float x = (q.x-(L-1.5)*.36-.12*sin(uTime*.45+L*1.7)-.05*q.y*q.y)/w+.5;
    l += clamp(abs(fract(vec3(.98,.65,.32)-clamp(x,0.,1.)*.82)*6.-3.)-1.,0.,1.)*smoothstep(0.,.25,x)*smoothstep(1.,.75,x)*(.35+.65*noise(vec2(q.y*2.5+L*9.,uTime*.3)))*.95; }
  vec4 c = T(uv); c.rgb *= 1.-.12*uAmt; return lit(c, l*(.5+.6*luma(c.rgb))*uAmt*1.45); }`);
e('shine', 'Shine sweep', 'തിളക്കരേഖ', `
vec4 fx(vec2 uv){ vec2 p = P(uv); float f = fract(uTime*mix(.25,.9,uA)), h = length(hs()), d = dot(p,normalize(vec2(1.,.42)))-mix(-h-.3,h+.3,f*f*(3.-2.*f)); vec4 c = T(uv);
  float k = exp(-d*d*90.)+.7*exp(-sqr((d+.17)*22.)); return lit(c, uColor*k*(.35+1.5*luma(c.rgb))*uAmt*1.5); }`, { color: '#fff4dc', a: { name: 'Speed', ml: 'വേഗം', def: 0.35 } });
e('window-light', 'Window light', 'ജനൽവെളിച്ചം', `
vec4 fx(vec2 uv){ vec2 p = P(uv); vec2 q = vec2(p.x+p.y*.42+.03*sin(uTime*.35), p.y-p.x*.16+.05)/vec2(.27,.34)+vec2(1.,1.5); float s = .05+.05*q.y*.5; vec2 g = abs(fract(q)-.5), i = step(vec2(0.),q)*step(q,vec2(2.,3.));
  float w = smoothstep(.47,.47-s,g.x)*smoothstep(.47,.47-s,g.y)*i.x*i.y; w *= 1.-.75*smoothstep(.52,.68,noise(q*2.1+vec2(.25*sin(uTime*.9),.1*sin(uTime*1.3)))*.7+noise(q*5.3+.2*sin(uTime*1.1))*.3)*uA;
  vec4 c = T(uv); vec3 k = mix(vec3(.26,.27,.38), uColor*1.35, w); c.rgb *= mix(vec3(1.), k, uAmt); return lit(c, uColor*w*.10*uAmt); }`, { color: '#ffd9a0', a: { name: 'Leaves', ml: 'ഇലകൾ', def: 0.7 } });
e('light-trails', 'Light trails', 'വെളിച്ചവാലുകൾ', `
vec4 fx(vec2 uv){ vec2 p = P(uv); vec3 l = vec3(0.); vec4 c = T(uv); c.rgb *= 1.-.25*uAmt; float h = rgb2hsv(uColor).x;
  for (int i=0;i<4;i++){ float L = float(i), k = 3.1+L*.6, m = 6.3-L*.7, a = p.x*k+uTime*1.3+L*1.9, b = p.x*m-uTime*1.7+L*4.1; float y = .19*sin(a)+.08*sin(b)+(L-1.5)*.17*hs().y, s = .19*k*cos(a)+.08*m*cos(b);
    float d = abs(p.y-y)/sqrt(1.+s*s), f = fract(p.x*.55-uTime*.42+L*.37), t = f*f*smoothstep(1.,.96,f); l += hsv2rgb(vec3(fract(h+L*.11),.82,1.))*t*(.0085/(d+.003)); l += vec3(1.5)*t*smoothstep(.006,.001,d); }
  return lit(c, l*uAmt*1.3); }`, { color: '#ff3d9a' });
e('siren', 'Siren lights', 'സൈറൺ', `
vec4 fx(vec2 uv){ float f = fract(uTime*mix(.6,2.,uA)), s = step(.5,f), p = pow(abs(sin(f*TAU*3.)),.6), x = mix(uv.x,1.-uv.x,s); vec4 c = T(uv); c.rgb *= 1.-.35*uAmt;
  float k = p*(exp(-x*3.4)*1.9+.12)*(.7+.3*noise(P(uv)*4.+uTime)); return lit(c, mix(vec3(1.,.03,.06),vec3(.05,.22,1.),s)*k*(.35+luma(c.rgb))*uAmt*2.2); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.35 } });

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
  return c; }`, { a: { name: 'Bands', ml: 'വരികൾ', def: 0.4 } });
e('rgb-split', 'Colour split', 'നിറം പിളരൽ', `
vec4 fx(vec2 uv){ float a = uA*PI, k = .034*uAmt*mix(1., .15+1.5*sqr(noise(vec2(uTime*4.5,1.)))+.8*step(.86,hash1(floor(uTime*9.))), uB); vec2 d = vec2(cos(a),sin(a)*asp())*k;
  vec4 r = T(uv+d), g = T(uv), b = T(uv-d); return vec4(r.r, g.g, b.b, max(g.a,max(r.a,b.a))); }`, { a: { name: 'Angle', ml: 'കോൺ', def: 0.06 }, b: { name: 'Pulse', ml: 'മിടിപ്പ്', def: 0.6 } });
e('vhs', 'VHS tape', 'വി.എച്ച്.എസ്', `
vec4 fx(vec2 uv){ float t = uTime, k = uAmt, f = floor(t*30.), ln = floor(uv.y*240.), y = 1.15-fract(t*.19)*1.35, tr = smoothstep(.07,.0,abs(uv.y-y)), ft = smoothstep(.955,.985,uv.y); vec2 q = uv;
  q.x += k*((hash(vec2(ln,f))-.5)*.005+(noise(vec2(uv.y*5.,t*2.))-.5)*.012+tr*(noise(vec2(ln*.4,f))-.5)*.2+ft*(.03+.07*hash(vec2(ln,f+2.))));
  vec4 c = T(q); vec3 h = (T(q-vec2(.010*k,0.)).rgb+T(q-vec2(.019*k,-.003*k)).rgb)*.5, o = luma(c.rgb)+(h-luma(h))*1.25;
  o = (o*vec3(.94,.97,1.04)*.88+.07*c.a)*(1.-.13*step(.5,fract(uv.y*240.))); float n = hash(vec2(floor(q.x*170.+f*7.),ln+f*3.)); o += c.a*step(1.-.4*tr-.35*ft-.0012,n)*.75;
  return vec4(mix(c.rgb, o, sat(k*1.4)), c.a); }`);
e('block-shift', 'Block shift', 'കട്ടകൾ തെറ്റൽ', `
vec4 fx(vec2 uv){ float f = floor(uTime*9.), k = uAmt; vec2 o = vec2(0.); float on = 0.;
  for (int i=0;i<3;i++){ float L = float(i), n = mix(4.,9.,uA)*(1.+L*1.3); vec2 id = floor(P(uv)*n+vec2(L*.37,.5)), r = hash2(id+f*(1.3+L)+L*51.); if (hash(id*1.7+f*2.1+L*9.)<(.15+.05*L)*k*(.4+1.3*noise(vec2(uTime*2.3,3.)))) { o = (r-.5)*vec2(.5,.16)*k; on = r.x; } }
  vec4 c = M(uv+o); if (on>0.) { vec4 d = M(uv+o+vec2(.014*k,0.)); c.rgb = on>.7 ? vec3(c.r,d.g,c.b) : on<.25 ? floor(c.gbr*5.+.5)/5. : vec3(d.r,c.g,c.b); } return c; }`, { a: { name: 'Fine', ml: 'സൂക്ഷ്മം', def: 0.4 } });
e('data-melt', 'Data melt', 'ഡാറ്റ ഉരുകൽ', `
vec4 fx(vec2 uv){ float t = uTime*mix(.25,.8,uA), s = floor(t), a = fract(t); a = smoothstep(.12,.95,a); vec2 g = vec2(asp(),1.)*46., b = (floor(uv*g)+.5)/g, q = b*vec2(asp(),1.);
  vec2 v = vec2(noise(q*4.+s*13.7), noise(q*4.+s*7.1+50.))-.5; float w = smoothstep(.32,.6,noise(q*2.6-s*3.3)); vec2 o = (v*vec2(.55,.75)+vec2(0.,-.14))*a*w*uAmt; vec4 c = M(uv+o);
  vec4 m = M(b+o); return mix(c, m, .55*w*a*sat(uAmt*2.)*step(.35,hash(floor(uv*g)+s))); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.35 } });
e('scanlines', 'Scan lines', 'സ്കാൻ വരകൾ', `
vec4 fx(vec2 uv){ float n = min(mix(90.,380.,uA), uRes.y/3.), s = .5-.5*cos((uv.y*n+uTime*3.)*TAU); vec4 c = T(uv); vec3 b = B(uv).rgb;
  vec3 o = c.rgb*mix(.38,1.3,s)+b*b*.25; o *= 1.+.5*exp(-sqr((fract(uv.y-uTime*.21)-.5)*9.)); return vec4(mix(c.rgb,o,uAmt), c.a); }`, { blur: 0.008, a: { name: 'Fine', ml: 'സൂക്ഷ്മം', def: 0.4 } });
e('crt', 'Old TV', 'പഴയ ടിവി', `
vec4 fx(vec2 uv){ vec2 q = uv*2.-1.; q *= 1.+uAmt*vec2(.10,.07)*(q.yx*q.yx); vec2 u = q*.5+.5; vec4 c = T(u); vec3 b = B(u).rgb; float n = min(260.,uRes.y/3.), s = pow(abs(sin(u.y*n*PI)),1.5);
  float x = mod(floor(u.x*min(uRes.x,n*asp()*3.)),3.); vec3 m = vec3(x<.5?1.:.55, x>.5&&x<1.5?1.:.55, x>1.5?1.:.55);
  vec3 o = c.rgb*m*(.62+.75*s)*1.22+b*.32; o *= 1.+.16*smoothstep(.35,.0,abs(fract(u.y-uTime*.16)-.5))+.03*sin(uTime*47.); o *= 1.-.55*smoothstep(.5,1.35,length(q)); c.rgb = mix(c.rgb, o, sat(uAmt*1.3));
  float e = box(q, vec2(.95))-.05; return put(c, vec3(.01), smoothstep(-.012,.008,e)*smoothstep(0.,.15,uAmt)); }`, { blur: 0.01 });
e('signal-loss', 'Signal loss', 'സിഗ്നൽ പോയി', `
vec4 fx(vec2 uv){ float t = uTime, f = floor(t*24.), b = max(.10, smoothstep(.42,.66,noise(vec2(t*1.7+1.4,3.))+.12*hash1(f))), k = uAmt, ln = floor(uv.y*200.); vec2 q = uv;
  q.y = fract(q.y+k*b*(.5*noise(vec2(t*4.,9.))-.1)); q.x += k*b*((noise(vec2(uv.y*7.,f))-.5)*.35+(hash(vec2(ln,f))-.5)*.10*step(.5,noise(vec2(uv.y*4.,f*1.3)))); q.x += k*.004*(hash(vec2(ln,f))-.5);
  vec4 c = M(q); vec2 g = floor(P(uv)*260.); float n = hash(g+f*3.7), z = k*b*(.35+.65*smoothstep(.35,.7,noise(vec2(uv.y*9.-t*6.,f*.2)))); c.rgb = mix(c.rgb, vec3(luma(c.rgb)), k*b*.8);
  c.rgb = mix(c.rgb, vec3(n)*c.a, z*.75); return put(c, vec3(.02,.03,.12), k*b*.5*step(.93,hash1(floor(t*7.)+4.))); }`, { amt: 0.9 });
e('digital-noise', 'Digital noise', 'ഡിജിറ്റൽ നോയ്സ്', `
vec4 fx(vec2 uv){ float f = floor(uTime*12.), k = uAmt; vec2 p = P(uv)*mix(14.,30.,uA), id = floor(p*vec2(.5,1.)), r = hash2(id+f*1.9); float h = noise(vec2(id.y*.35,f*.7))*noise(id*.21+f*.31), on = step(1.-.42*k, r.x*.5+h);
  vec4 c = T(uv); vec2 g = fract(p*vec2(.5,1.)); vec3 n = hsv2rgb(vec3(r.y,.85,1.)), m = un(T(U((id+.5)*vec2(2.,1.)/mix(14.,30.,uA)))); float w = hash(id*3.1+f);
  vec3 o = w<.35 ? n*step(.5,fract(g.x*4.)) : w<.6 ? floor(m*3.+.5)/3. : w<.8 ? vec3(hash(floor(p*8.)+f)) : 1.-m; return put(c, o, on*step(.001,k)); }`, { a: { name: 'Fine', ml: 'സൂക്ഷ്മം', def: 0.4 } });
e('interlace', 'Interlace', 'ഇന്റർലേസ്', `
vec4 fx(vec2 uv){ float n = min(mix(70.,220.,uA), uRes.y/3.), o = step(.5,fract(uv.y*n*.5)), v = .045*sin(uTime*2.3)+.03*sin(uTime*5.1+1.); vec4 c = T(uv+vec2((o*2.-1.)*v*uAmt,0.));
  c.rgb *= 1.-uAmt*.22*step(.5,abs(o-step(.5,fract(uTime*15.)))); return c; }`, { a: { name: 'Fine', ml: 'സൂക്ഷ്മം', def: 0.4 } });
e('static', 'TV static', 'ടിവി മഴ', `
vec4 fx(vec2 uv){ vec4 c = T(uv); vec2 g = floor(P(uv)*mix(420.,150.,uA)); float f = floor(uTime*24.), n = hash(g*vec2(.5,1.)+f*7.3), b = .5+.5*noise(vec2(uv.y*5.+uTime*3.,f*.3)); float l = luma(c.rgb);
  c.rgb = mix(c.rgb, mix(vec3(l), c.rgb, .35), uAmt); return put(c, vec3(n*n), uAmt*(.32+.5*b*b)); }`, { a: { name: 'Coarse', ml: 'പരുക്കൻ', def: 0.4 } });
e('v-roll', 'Vertical roll', 'പടം ഓടൽ', `
vec4 fx(vec2 uv){ float t = uTime*mix(.35,1.3,uA), f = fract(t), o = easeIO(smoothstep(.25,.95,f))*uAmt*(mod(floor(t),3.)<2. ? 1. : .35*sin(f*PI)*step(f,.99)); float y = uv.y+o, v = sin(smoothstep(.25,.95,f)*PI)*uAmt;
  vec4 c = T(vec2(uv.x+.02*v*sin(uv.y*9.+uTime*20.), fract(y)))*.5+T(vec2(uv.x, fract(y+.012*v)))*.5; float d = abs(y-1.); return put(c, vec3(.015), smoothstep(.055,.035,d)*step(.002,o)); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.35 }, amt: 1 });
e('sync-bend', 'Sync bend', 'വളഞ്ഞ സിഗ്നൽ', `
vec4 fx(vec2 uv){ float t = uTime, s = exp(-uv.y*4.)*.24*sin(t*3.1)+.11*sin(uv.y*6.+t*2.)*(.35+noise(vec2(t*1.3,2.)))+.14*exp(-sqr((uv.y-fract(t*.27)*1.3+.15)*9.)); float j = (hash(vec2(floor(uv.y*180.),floor(t*24.)))-.5)*.02*abs(s)*9.;
  vec2 q = vec2(uv.x+(s+j)*uAmt, uv.y); vec4 c = M(q), d = M(q-vec2(.05*uAmt,0.)); c.rgb = mix(c.rgb, max(c.rgb,d.rgb*vec3(.9,.6,.9)), .3*uAmt); return c; }`);
e('pixel-melt', 'Pixel streaks', 'പിക്സൽ ധാര', `
vec4 fx(vec2 uv){ float n = 150.*max(asp(),.6), x = floor(uv.x*n), r = hash1(x*1.7), m = mix(1.6,4.,r), y = uv.y*m+hash1(x)*5.-uTime*.18*(.5+r), id = floor(y), f = fract(y); vec2 h = hash2(vec2(x,id));
  float y0 = (id-hash1(x)*5.+uTime*.18*(.5+r))/m; vec4 c = T(uv), a = T(vec2((x+.5)/n, sat(y0))); float g = smoothstep(mix(.75,.15,uA), mix(.95,.4,uA), luma(a.rgb)+.25*(noise(vec2(x*.09,uTime*.7))-.5)), k = g*smoothstep(1.,.55,f/max(.25+.75*h.x,.01))*step(0.,y0);
  return mix(c, max(a,c*.4), k*uAmt*step(.001,uAmt)); }`, { a: { name: 'How many', ml: 'എണ്ണം', def: 0.6 } });
e('slices', 'Slice shift', 'കഷണങ്ങൾ', `
vec4 fx(vec2 uv){ float n = floor(mix(4.,16.,uA)), t = uTime*1.7, b = floor(t), f = fract(t), r = floor(uv.y*n+.0001), e = 1.-pow(1.-sat(f*2.6),4.); float o = mix(hash(vec2(r,b-1.)), hash(vec2(r,b)), e)-.5, s = (e*(1.-e))*4.;
  o *= .5*uAmt; vec4 c = M(uv+vec2(o,0.)), d = M(uv+vec2(o+.07*s*uAmt,0.)); c.rgb = mix(c.rgb, vec3(d.r,c.g,c.b), step(.001,s)); float g = fract(uv.y*n); c.rgb *= 1.-.35*uAmt*smoothstep(.10,.0,min(g,1.-g)); return c; }`, { a: { name: 'Slices', ml: 'കഷണങ്ങൾ', def: 0.4 } });
e('hologram', 'Hologram', 'ഹോളോഗ്രാം', `
vec4 fx(vec2 uv){ float t = uTime, k = uAmt, n = min(150.,uRes.y/3.), j = step(.9,noise(vec2(t*5.,1.)))*step(.5,noise(vec2(uv.y*12.,floor(t*20.)))); vec2 q = uv+vec2(j*.05*k,0.); vec4 c = T(q); float l = luma(c.rgb), e = abs(l-luma(B(q).rgb));
  float s = .5+.5*sin((uv.y*n-t*9.)*TAU), w = exp(-sqr((fract(uv.y*.7-t*.3)-.5)*8.)); vec3 o = uColor*(l*.85+.12+e*2.6)*(.55+.55*s)*(.88+.12*hash1(floor(t*22.)))+uColor*w*.22+vec3(l*l*.35);
  o += vec3(T(q+vec2(.012,0.)).r*.12,0.,0.); return vec4(mix(c.rgb, o*c.a, sat(k*1.25)), c.a); }`, { blur: 0.01, color: '#3fd8ff' });
e('code-rain', 'Code rain', 'കോഡ് മഴ', `
float gl(vec2 id, vec2 f, float s){ vec2 c = floor(f*vec2(5.,7.)); if (c.x>3.5||c.y>5.5||c.x<.5) return 0.; return step(.48,hash(vec2(abs(c.x-2.),c.y)+id*17.3+s*3.1)); }
vec4 fx(vec2 uv){ vec2 p = P(uv)+hs(), g = vec2(mix(18.,40.,uA),mix(12.6,28.,uA)), id = floor(p*g), f = fract(p*g); float r = hash1(id.x*3.3), v = mix(5.,13.,r), L = 16.+18.*hash1(id.x+7.), y = mod(id.y-floor(uTime*v)-r*97., L)/L;
  vec4 c = T(uv); float l = luma(T(U((id+.5)/g-hs())).rgb), h = step(1.-1.2/L,y), b = pow(y,2.6)*(.45+l*1.1)+h; c.rgb = mix(c.rgb, c.rgb*uColor*.4+uColor*l*l*.10*c.a, uAmt);
  return lit(c, mix(uColor, vec3(1.), h*.75)*gl(id,f,floor(uTime*(1.+5.*step(.8,hash(id)))))*b*uAmt*2.6); }`, { color: '#35ff78', a: { name: 'Fine', ml: 'സൂക്ഷ്മം', def: 0.45 } });
e('ghost-signal', 'Ghost signal', 'നിഴൽ സിഗ്നൽ', `
vec4 fx(vec2 uv){ float o = (.055+.02*sin(uTime*1.7))*uAmt, w = .0025*sin(uv.y*300.+uTime*30.)*uAmt; vec4 c = T(uv+vec2(w,0.)); vec3 a = T(uv-vec2(o,0.)).rgb, b = T(uv-vec2(o*2.1,0.)).rgb;
  c.rgb = c.rgb*(1.-.18*uAmt)+uAmt*((a-luma(a)*.6)*vec3(.35,.5,.75)*.8+(b-.35*luma(b))*vec3(.5,.2,.4)*.45); c.rgb += uAmt*c.a*.07*sin(uv.y*7.-uTime*5.); return c; }`);
e('spectrum', 'Spectrum fringe', 'വർണ്ണച്ചിതറൽ', `
vec4 fx(vec2 uv){ vec2 d = (uv-.5)*dot(uv-.5,uv-.5)*uAmt*mix(.25,.9,uA)*(1.+.35*sin(uTime*2.2)); float j = ign()-.5, al = 0.; vec3 s = vec3(0.), w = vec3(0.);
  for (int i=0;i<12;i++){ float k = (float(i)+j*.9)/11.; vec3 h = clamp(vec3(1.5-abs(k*4.-3.4),1.5-abs(k*4.-2.),1.5-abs(k*4.-.6)),0.,1.); vec4 c = T(uv+d*(k-.5)*2.); s += c.rgb*h; w += h; al += c.a/12.; }
  return vec4(s/w, al); }`, { a: { name: 'Spread', ml: 'വ്യാപ്തി', def: 0.5 } });

/**
 * Dot number n of a pattern that is kept as a whole number below 32768, the first dot counting 1, the next 2, then 4. All of it is reckoned in float: with int, tables of int,
 * shifts and "&" the chip of the simulated Android phone gave other dots than every computer, and float is what all chips do alike (idiv and imod are in LIB).
 */
const BITS = `
float bit(float v, float n){ float p = 1.; for (int j=0;j<15;j++) if (float(j)<n-.5) p *= 2.; return imod(idiv(v,p),2.); }
`;
/** Digits for camera displays, 3 x 5 dots each and drawn from bit patterns (10 is a colon). p runs 0..3 across and 0..5 down. */
const DIGITS = BITS + `
float dg(float n){ return n<.5?31599.: n<1.5?29850.: n<2.5?29671.: n<3.5?31207.: n<4.5?18925.: n<5.5?31183.: n<6.5?31695.: n<7.5?9511.: n<8.5?31727.: n<9.5?31215.: 1040.; }
float digit(vec2 p, float n){ if (p.x<0.||p.y<0.||p.x>=3.||p.y>=5.) return 0.; return bit(dg(n), floor(p.y)*3.+floor(p.x)); }
// 00:00:00:00 counter of t seconds; o is its top left corner, u the size of one dot
float counter(vec2 p, vec2 o, float u, float t){ vec2 q = (p-o)/u; if (q.x<0.||q.x>=44.||q.y<0.||q.y>=5.) return 0.;
  float i = floor(q.x/4.), s = floor(t), f = floor(fract(t)*25.);
  float n = imod(i,3.)>1.5 ? 10. : i<.5 ? 0. : i<1.5 ? imod(idiv(s,3600.),10.) : i<3.5 ? imod(idiv(s,600.),6.) : i<4.5 ? imod(idiv(s,60.),10.) : i<6.5 ? imod(idiv(s,10.),6.) : i<7.5 ? imod(s,10.) : i<9.5 ? idiv(f,10.) : imod(f,10.);
  return digit(vec2(mod(q.x,4.),q.y), n); }
`;

cat = 'retro';
e('film-grain', 'Film grain', 'ഫിലിം തരി', `
vec4 fx(vec2 uv){ float f = floor(uTime*18.); vec2 g = P(uv)*mix(620.,220.,uA)+hash2(vec2(f,3.))*90.; float n = noise(g)+noise(g*.53+31.)*.7+hash(floor(g*1.3))*.5-1.1; vec4 c = T(uv); float l = luma(un(c));
  c.rgb += n*c.a*uAmt*.42*(1.-.65*l)*vec3(1.05,.975,.9); return c; }`, { a: { name: 'Coarse', ml: 'പരുക്കൻ', def: 0.4 } });
e('film-scratch', 'Film scratches', 'ഫിലിം പോറൽ', `
vec4 fx(vec2 uv){ float f = floor(uTime*14.), k = uAmt; vec4 c = T(uv+vec2(0.,(hash1(f)-.5)*.006*k)); vec3 u = un(c); u = mix(u, mix(vec3(luma(u)),u,.55)*vec3(1.06,.99,.86)+.03, k); c.rgb = mix(c.rgb, u*c.a, step(.001,k)); c.rgb *= 1.+(hash1(f+7.)-.5)*.22*k;
  for (int i=0;i<5;i++){ float L = float(i), g = floor(uTime*(1.1+L*.8))+L*17.; if (hash1(g*3.1)<mix(.35,1.,uA)) { float x = hash1(g*7.7+L)+.006*sin(uv.y*4.+g)+(hash1(f+L*3.)-.5)*.004, w = .0007+.0014*hash1(g*1.9), d = abs(uv.x-x)*asp(), s = smoothstep(w+px(),w*.4,d)*smoothstep(.25,.6,noise(vec2(uv.y*5.+g*3.,f))+.12);
    c = hash1(g*1.3)>.4 ? lit(c, vec3(1.2,1.15,.95)*s*k*2.) : put(c, vec3(.03,.02,.02), s*k*.9); } }
  return c; }`, { a: { name: 'How many', ml: 'എണ്ണം', def: 0.6 } });
e('film-dust', 'Film dust', 'പൊടിയും നാരും', `
vec4 fx(vec2 uv){ vec4 c = T(uv); vec2 p = P(uv); float f = floor(uTime*11.), b = 0., w = 0.;
  for (int i=0;i<3;i++){ float L = float(i), s = 1.7+L*2.6; vec2 q = p*s+hash2(vec2(f,L*9.+1.))*50., id = floor(q), r = hash2(id+f*1.7), g = fract(q)-.5-(r-.5)*.5; float h = hash(id*1.3+f*.7), R = .018+.09*r.x*r.x*r.x; if (h>mix(.8,.25,uA)) continue;
    float d = length(g)+R*1.1*noise(g/R*.9+r*99.)-R*.5, v = smoothstep(R,R*.6,d);
    if (h<.13) { g = rot(r.x*TAU)*g; v = smoothstep(.011,.004,abs(g.y-.09*sin(g.x*6.+r.y*9.)-.05*sin(g.x*15.+r.x*20.)))*smoothstep(.24,.2,abs(g.x)); } if (r.y>.4) b = max(b,v); else w = max(w,v); }
  c = put(c, vec3(.05,.04,.03), b*uAmt*.95); c = put(c, vec3(1.,.98,.92), w*uAmt*.9); c.rgb *= 1.+(hash1(f)-.5)*.09*uAmt; return c; }`, { a: { name: 'How many', ml: 'എണ്ണം', def: 0.45 } });
e('projector', 'Old projector', 'പഴയ പ്രൊജക്ടർ', `
vec4 fx(vec2 uv){ float f = floor(uTime*16.), k = uAmt, sl = step(.86,hash1(floor(uTime*1.9)+5.))*exp(-fract(uTime*1.9)*7.); vec2 w = (hash2(vec2(f,3.))-.5)*vec2(.007,.012)*k; w.y -= sl*.16*k; vec2 q = (uv-.5)*(1.-.05*k)+.5+w;
  vec4 c = M(q); vec3 u = un(c), b = un(B(q)); u = mix(u, b, .35*k); u = mix(u, luma(u)*vec3(1.16,.98,.72)+.03, .68*k); u = mix(u, u*u*(3.-2.*u), .35*k);
  float fl = 1.+(hash1(f+5.)-.5)*.3*k-.16*k*smoothstep(.7,1.,sin(uTime*2.1)), r = length((uv-.5)*vec2(1.05,1.)); u *= fl*mix(1., 1.22-1.45*r*r, k); c.rgb = mix(c.rgb, u*c.a, step(.001,k));
  vec2 g = P(uv); float n = hash(floor(g*420.)+f); c.rgb += (n-.5)*.10*k*c.a; float e = box(g+w*3., hs()-.07)-.05+.012*noise(g*9.); return put(c, vec3(.01,.006,.0), smoothstep(-.035,.015,e)*k); }`, { blur: 0.006 });
e('home-movie', 'Home movie', 'ഹോം മൂവി', `
vec4 fx(vec2 uv){ float k = uAmt, f = floor(uTime*18.), on = smoothstep(0.,.25,k); vec2 h = hs(), w = (hash2(vec2(f,1.))-.5)*vec2(.006,.01)*k; vec4 c = T((uv-.5)*(1.-.04*k)+.5+w*.6); vec3 u = un(c); float l = luma(u);
  u = mix(vec3(l), u, 1.+.25*k); u = mix(u, u*vec3(1.10,.98,.74)+vec3(.075,.035,.03), k); u += (noise(P(uv)*330.+f*17.)-.5)*.16*k*(1.-.5*l); u *= 1.+(hash1(f+2.)-.5)*.10*k; vec2 p = P(uv)-w;
  u += vec3(1.,.42,.10)*.55*k*exp(-(p.x+h.x-.12)*7.)*(.4+.9*noise(vec2(p.y*2.+uTime*.8,uTime*.7))); c.rgb = mix(c.rgb, clamp(u,0.,1.)*c.a, step(.001,k));
  float e = box(p-vec2(.035,0.), h-vec2(.085,.045)-.05)-.05+.004*noise(p*22.); c = put(c, vec3(.02,.013,.008), smoothstep(-.005,.006,e)*on); vec2 s = vec2(p.x+h.x-.022, p.y);
  float sp = box(s, vec2(.034,.075)-.02)-.02; c = lit(c, vec3(1.,.8,.5)*exp(-max(sp,0.)*32.)*.5*on); return put(c, vec3(1.,.97,.88), smoothstep(.005,-.004,sp)*on); }`);
e('camcorder', 'Camcorder', 'ക്യാംകോർഡർ', DIGITS + `
vec4 fx(vec2 uv){ float k = uAmt, on = smoothstep(0.,.3,k), f = floor(uTime*30.); vec2 q = uv+vec2((noise(vec2(uv.y*160.,f))-.5)*.0035*k,0.); vec4 c = T(q); vec3 b = B(q+vec2(.004*k,0.)).rgb; float l = luma(c.rgb);
  vec3 o = l+(b-luma(b))*.95; o = o*.9+c.a*vec3(.045,.05,.075); o *= 1.-.07*step(.5,fract(uv.y*min(240.,uRes.y/3.))); o += (hash(floor(P(uv)*300.)+f)-.5)*.07*c.a; c.rgb = mix(c.rgb, o, sat(k*1.2)*step(.001,k));
  vec2 p = P(uv), h = hs(), s = p-vec2(-h.x+.085,-h.y+.09), v = p-vec2(h.x-.10,-h.y+.09); float u = .0088, m = counter(p, vec2(-22.*u,h.y-.10), u, uTime+754.);
  m = max(m, step(max(-s.x-.014,abs(s.y)*1.15+s.x-.022),0.)); m = max(m, step(abs(box(v,vec2(.036,.018)))-.0032,0.)); m = max(m, step(box(v-vec2(.044,0.),vec2(.005,.008)),0.)); // play mark, battery
  float n = clamp(floor((v.x+.031)/.0205),0.,2.); m = max(m, step(box(vec2(v.x+.0205-n*.0205,v.y),vec2(.0072,.0115)),0.)); return put(c, vec3(.97,.98,.93), m*on*.94); }`, { blur: 0.007 });
e('halftone', 'Halftone', 'അച്ചടിപ്പുള്ളി', `
vec4 fx(vec2 uv){ float n = mix(110.,36.,uA); vec2 p = P(uv); vec4 c = T(uv); vec3 v; float w = n*px()*.8;
  for (int i=0;i<3;i++){ mat2 r = rot(float(i)*.5236+.26); vec2 q = r*p*n, id = floor(q)+.5; vec3 s = un(T(U((id/n)*r))); float m = 1.-(i==0?s.r:i==1?s.g:s.b), R = sqrt(m)*.74; v[i] = 1.-smoothstep(R+w,R-w,length(q-id))*step(.02,m); }
  return mix(c, pm(v*vec3(.98,.96,.90)+.02, c.a), smoothstep(0.,.75,uAmt)); }`, { a: { name: 'Size', ml: 'വലിപ്പം', def: 0.4 } });
e('dither', 'Dither', 'പഴയ കമ്പ്യൂട്ടർ', `
float b2(vec2 a){ a = floor(a); return fract(a.x*.5+a.y*a.y*.75); }
vec4 fx(vec2 uv){ float n = mix(300.,90.,uA); vec2 g = floor(P(uv)*n); vec4 c = T(uv); vec3 s = un(T(U((g+.5)/n))); float d = (b2(g*.25)*.25+b2(g*.5))*.25+b2(g), l = luma(s); l = mix(l, l*l*(3.-2.*l), .5);
  vec3 o = mix(vec3(.07,.06,.13), uColor, step(d*.97+.02, l*1.02)); return mix(c, pm(o, c.a), smoothstep(0.,.7,uAmt)); }`, { color: '#f3e9d2', a: { name: 'Pixel size', ml: 'പിക്സൽ വലിപ്പം', def: 0.35 } });
e('newspaper', 'Newspaper', 'പത്രം', `
vec4 fx(vec2 uv){ float n = mix(140.,60.,uA); vec2 p = P(uv), q = rot(.7854)*p*n, id = floor(q)+.5; vec4 c = T(uv); float l = luma(un(T(U((id/n)*rot(.7854))))); l = smoothstep(.04,.92,l+(noise(p*70.)-.5)*.12); float w = n*px()*.9+.09, R = sqrt(1.-l)*.75, k = smoothstep(R+w,R-w,length(q-id))*step(l,.985);
  vec3 a = vec3(.87,.83,.73)*(.93+.10*noise(p*vec2(210.,60.))+.05*noise(p*9.)); vec3 o = mix(a, vec3(.13,.12,.12), k*(.82+.18*noise(p*160.))); return mix(c, pm(o, c.a), smoothstep(0.,.75,uAmt)); }`, { a: { name: 'Dots', ml: 'പുള്ളി', def: 0.4 } });
e('film-burn', 'Film burn', 'ഫിലിം കത്തൽ', `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(); float t = uTime*.45, n = fbm(p*2.6+vec2(3.,-t)), g = .55-.45*cos(uTime*.8), e = min(h.x-abs(p.x), (h.y-abs(p.y))*.8); float d = e*1.5+n*1.05-(.28+.62*g)*sqrt(uAmt)-.12+(1.-uAmt)*.45; vec4 c = T(uv); if (uAmt<.001) return c;
  c = put(c, vec3(.16,.05,.0), smoothstep(.24,.05,d)*.92); float f = .8+.2*noise(p*7.+uTime*3.); c = lit(c, vec3(1.,.33,.03)*exp(-abs(d-.035)*20.)*3.4*f+vec3(1.,.12,.02)*exp(-abs(d-.05)*7.)*.8); return put(c, vec3(1.,.93,.72), smoothstep(.02,-.05,d)*.97); }`);
e('silent-film', 'Silent film', 'നിശ്ശബ്ദചിത്രം', `
vec4 fx(vec2 uv){ float k = uAmt, f = floor(uTime*12.); vec2 q = uv+(hash2(vec2(f,8.))-.5)*vec2(.004,.008)*k; vec4 c = T(q); float l = luma(un(c)), b = luma(un(B(q))); l = l*.8+b*.35; l = smoothstep(.05,.95,l); l *= 1.+(hash1(f)-.5)*.26*k; vec2 p = P(uv); l += (hash(floor(p*330.)+f*3.)-.5)*.15;
  float g = floor(uTime*3.), x = hash1(g*5.3)+(hash1(f*1.7)-.5)*.003; l += .5*smoothstep(.0035,.001,abs(uv.x-x)*asp())*step(.45,hash1(g)); float r = length(p/mix(vec2(1.),hs()*2.,.55)); l *= smoothstep(.80,.42,r+.012*(hash1(f+3.)-.5)); return vec4(mix(c.rgb, vec3(l)*vec3(1.,.985,.95)*c.a, k), c.a); }`, { blur: 0.012 });
e('8-bit', '8-bit game', '8-ബിറ്റ് ഗെയിം', `
const vec3 PL[16] = vec3[16](vec3(.05,.05,.09),vec3(.16,.17,.33),vec3(.36,.15,.33),vec3(.10,.42,.27),vec3(.60,.32,.20),vec3(.34,.33,.38),vec3(.72,.74,.78),vec3(1.,.96,.90),vec3(.89,.16,.24),vec3(.98,.58,.16),vec3(.99,.87,.35),vec3(.25,.76,.31),vec3(.24,.60,.93),vec3(.48,.43,.68),vec3(.96,.53,.62),vec3(.96,.76,.60));
vec4 fx(vec2 uv){ float n = mix(150.,54.,uA); vec2 g = floor(P(uv)*n); vec4 c = T(uv); vec3 s = un(T(U((g+.5)/n))); s = mix(vec3(luma(s)), s, 1.25)+(mod(g.x+g.y,2.)-.5)*.10; float m = 9.; vec3 o = s;
  for (int i=0;i<16;i++){ vec3 d = s-PL[i]; float e = dot(d*d, vec3(.35,.5,.25)); if (e<m) { m = e; o = PL[i]; } } vec2 f = fract(P(uv)*n); o *= 1.-.10*step(.82,max(f.x,f.y)); return mix(c, pm(o, c.a), smoothstep(0.,.6,uAmt)); }`, { a: { name: 'Pixel size', ml: 'പിക്സൽ വലിപ്പം', def: 0.4 } });
e('pocket-game', 'Pocket game', 'പോക്കറ്റ് ഗെയിം', `
vec4 fx(vec2 uv){ float n = mix(170.,70.,uA); vec2 g = floor(P(uv)*n), f = fract(P(uv)*n); vec4 c = T(uv); float l = luma(un(T(U((g+.5)/n)))); l = smoothstep(.03,.92,l); l = floor(l*3.+.5+(mod(g.x+2.*mod(g.y,2.),4.)/4.-.375)*.75)/3.;
  vec3 o = l<.17 ? vec3(.10,.19,.11) : l<.5 ? vec3(.23,.38,.17) : l<.84 ? vec3(.50,.62,.17) : vec3(.68,.76,.25); o = mix(o, vec3(.62,.70,.26), .28*step(.80,max(f.x,f.y))); o *= .95+.05*sin(uv.y*3.+uTime*2.); return mix(c, pm(o, c.a), smoothstep(0.,.6,uAmt)); }`, { a: { name: 'Pixel size', ml: 'പിക്സൽ വലിപ്പം', def: 0.4 } });
e('old-photo', 'Old photo', 'പഴയ ഫോട്ടോ', `
vec4 fx(vec2 uv){ float k = uAmt; vec2 p = P(uv), h = hs(); vec4 c = T(uv); vec3 u = un(c); float l = luma(u); l = mix(l, un(B(uv)).g, .25); l = l*.72+.17; float s = noise(p*2.3+4.)*.6+noise(p*6.1)*.4; vec3 o = mix(vec3(.17,.09,.04), vec3(.97,.87,.68), l); o = mix(o, vec3(.80,.62,.36), smoothstep(.5,.8,s)*.35); o *= .93+.12*noise(p*130.);
  for (int i=0;i<4;i++){ float L = float(i), a = L*1.57+.35*sin(L*7.); vec2 q = rot(a)*(p-vec2(.23*sin(L*5.),.3*cos(L*3.))); float d = abs(q.y+.018*(noise(vec2(q.x*7.,L*9.))-.5)+.006*noise(vec2(q.x*40.,L))); o = mix(o, vec3(.98,.93,.82), smoothstep(.0045,.0005,d)*.75*smoothstep(.2,.6,noise(vec2(q.x*4.,L*3.)))); o *= 1.-.16*exp(-d*60.); }
  float e = box(p, h-.035)+.010*noise(p*26.)+.006*noise(p*70.), r = 1.-smoothstep(.55,1.,length((uv-.5)*1.45)); o = mix(o*mix(.62,1.03,r), vec3(.95,.90,.78)*(.95+.05*noise(p*90.)), smoothstep(-.006,.002,e)); return vec4(mix(c.rgb, o*c.a, smoothstep(0.,.9,k)), c.a); }`, { blur: 0.006 });

cat = 'motion';
e('shake', 'Shake', 'കുലുക്കം', `
vec2 sh(float t){ return vec2(noise(vec2(t,1.7)),noise(vec2(t,9.1)))-.5; }
vec4 fx(vec2 uv){ float t = uTime*mix(6.,22.,uA); vec2 o = sh(t), v = sh(t+.35)-o; float a = (noise(vec2(t*.8,5.))-.5)*.10*uAmt; vec2 p = rot(a)*P(uv)/(1.+.09*uAmt)+o*.12*uAmt; vec4 s = vec4(0.);
  for (int i=0;i<7;i++) s += M(U(p+v*.10*uAmt*(float(i)/6.-.5))); return s/7.; }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.45 } });
e('beat-zoom', 'Beat zoom', 'ബീറ്റ് സൂം', `
vec4 fx(vec2 uv){ float k = exp(-fract(uTime*mix(1.,3.,uA))*4.5)*uAmt, j = ign(); vec2 d = (uv-.5)*(1.-1./(1.+.34*k)), q = uv-d, b = (uv-.5)*k*.22; vec4 s = vec4(0.);
  for (int i=0;i<12;i++) s += T(q-b*(float(i)+j)/13.); return s/12.; }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.5 } });
e('handheld', 'Handheld', 'കൈയിലെ ക്യാമറ', `
vec4 fx(vec2 uv){ float t = uTime*mix(.5,1.8,uA), k = uAmt; vec2 o = vec2(noise(vec2(t,2.))+.4*noise(vec2(t*2.7,5.)),noise(vec2(t*.9,7.))+.4*noise(vec2(t*2.3,11.)))-.7;
  float a = (noise(vec2(t*.7,13.))-.5)*.10*k, z = 1.+k*(.10+.05*sin(t*.8)); return M(U(rot(a)*P(uv)/z+o*.10*k)); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.4 } });
e('impact', 'Impact', 'ഇടി', `
vec4 fx(vec2 uv){ float f = fract(uTime*mix(.5,1.6,uA)), n = floor(uTime*mix(.5,1.6,uA)), k = exp(-f*5.)*uAmt, w = floor(uTime*40.); vec2 o = (hash2(vec2(w,n))-.5)*.10*k; vec2 q = (uv-.5)/(1.+.22*k)+.5+o, d = (uv-.5)*.09*k; vec4 c = vec4(0.);
  c = (M(q)+M(q-d)+M(q-d*2.)+M(q-d*3.))*.25; c.r = mix(c.r, M(q+vec2(.05*k,0.)).r, step(.001,k)); c.b = mix(c.b, M(q-vec2(.05*k,0.)).b, step(.001,k)); return lit(c, vec3(1.8*k*k*k)); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.4 } });
e('heartbeat', 'Heartbeat', 'ഹൃദയമിടിപ്പ്', `
float hb(float x, float c){ x = (x-c)/.07; return exp(-x*x); }
vec4 fx(vec2 uv){ float f = fract(uTime*mix(.7,1.9,uA)), k = (hb(f,.12)+.7*hb(f,.36))*uAmt, j = ign(); vec2 q = (uv-.5)/(1.+.13*k)+.5, d = (uv-.5)*.10*k; vec4 s = vec4(0.);
  for (int i=0;i<6;i++) s += T(q-d*(float(i)+j)/6.); return put(s/6., uColor, smoothstep(.30,.80,length(uv-.5))*(.18*uAmt+.62*k)); }`, { color: '#a80518', a: { name: 'Speed', ml: 'വേഗം', def: 0.35 } });
e('spin', 'Spin', 'കറക്കം', `
vec4 fx(vec2 uv){ return M(U(rot(-uTime*mix(.3,3.,uA)*uAmt)*P(uv)/(1.+.25*uAmt))); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.25 } });
e('swing', 'Swing', 'ഊഞ്ഞാൽ', `
vec4 fx(vec2 uv){ float a = sin(uTime*mix(1.4,4.5,uA)), v = cos(uTime*mix(1.4,4.5,uA)); vec2 o = vec2(0.,-hs().y), p = P(uv)-o; vec4 s = vec4(0.);
  for (int i=0;i<6;i++) s += M(U(rot(-(a+v*.10*(float(i)/5.-.5))*.24*uAmt)*p/(1.+.16*uAmt)+o)); return s/6.; }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.4 } });
e('bounce', 'Bounce', 'തുള്ളൽ', `
vec4 fx(vec2 uv){ float f = fract(uTime*mix(.9,2.4,uA)), y = 4.*f*(1.-f), q = exp(-f*11.)+exp(-(1.-f)*22.), z = 1.+.24*uAmt; vec2 k = vec2(1.+.12*q*uAmt, 1.-.14*q*uAmt); return M(vec2((uv.x-.5)/k.x/z+.5, ((uv.y-1.)/k.y+1.)/z+(1.-1./z)*mix(.25,1.,y))); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.35 } });
e('ripple', 'Ripple', 'ഓളം', `
vec4 fx(vec2 uv){ vec2 p = P(uv), o = vec2(0.,mix(-1.,1.,uB)*hs().y), d = p-o; float r = length(d), w = sin(r*mix(26.,60.,uA)-uTime*7.), k = uAmt*exp(-r*1.5)*smoothstep(0.,.06,r); vec2 n = d/max(r,1e-3);
  vec4 c = M(U(p+n*w*.026*k)); return lit(c, vec3(max(0.,cos(r*mix(26.,60.,uA)-uTime*7.+.8)-.55)*k*1.1)); }`, { a: { name: 'Rings', ml: 'വളയങ്ങൾ', def: 0.35 }, b: { name: 'Height', ml: 'ഉയരം', def: 0.5 } });
e('flag', 'Flag wave', 'കൊടി', `
vec4 fx(vec2 uv){ vec2 p = P(uv); float x = uv.x*mix(5.,14.,uA)*max(asp(),.8)+uv.y*2.3-uTime*4.2, k = uAmt, g = .45+.55*uv.x, w = sin(x)*g, s = cos(x)*g; vec4 c = M(U(p*(1.-.05*k)+vec2(.012*sin(x*.7),.042*w)*k)); c.rgb *= 1.+.42*s*k; return lit(c, vec3(max(0.,s-.7)*.9*k)); }`, { a: { name: 'Folds', ml: 'മടക്കുകൾ', def: 0.3 } });
e('jelly', 'Jelly', 'ജെല്ലി', `
vec4 fx(vec2 uv){ float t = uTime*mix(3.,9.,uA), f = fract(uTime*1.1), k = uAmt*(.45+.75*exp(-f*3.)); vec2 p = P(uv); p += vec2(sin(p.y*7.+t)*.035+sin(p.y*13.-t*1.3)*.012, sin(p.x*8.+t*1.15)*.030+cos(p.x*15.+t)*.010)*k; p *= 1.-vec2(.05,-.04)*sin(t*1.7)*k-.04*k; return M(U(p)); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.4 } });
e('ghost', 'Ghost trail', 'നിഴൽവാൽ', `
vec2 pt(float t){ return vec2(sin(t*2.1)*.13+sin(t*3.7)*.05, cos(t*1.7)*.08); }
vec4 fx(vec2 uv){ vec4 s = T(uv), g = vec4(0.); float w = 0.; vec2 o = pt(uTime); for (int i=1;i<7;i++){ float f = float(i), a = pow(.74,f); vec2 d = (pt(uTime-f*.075)-o)*uAmt*1.6; g += M(uv+vec2(d.x,d.y*asp()))*a; w += a; }
  g /= w; g.rgb = mix(g.rgb, g.rgb*uColor*1.3, .5); return mix(s, max(s*.72,g*1.05), .72*uAmt); }`, { color: '#9fd0ff' });
e('jitter', 'Jitter', 'വിറയൽ', `
vec4 fx(vec2 uv){ float f = floor(uTime*mix(5.,16.,uA)); vec3 r = vec3(hash2(vec2(f,3.)),hash1(f+9.))-.5; float k = uAmt; vec2 p = rot(r.z*.16*k)*P(uv)/(1.+(.10+.12*hash1(f*1.3))*k)+r.xy*.09*k; vec4 c = M(U(p)); c.rgb *= 1.+r.x*.16*k; return c; }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.35 } });
e('vertigo', 'Vertigo', 'തലചുറ്റൽ', `
vec4 fx(vec2 uv){ float s = .5-.5*cos(uTime*mix(.8,3.,uA)), k = uAmt*s; vec2 p = P(uv); float r = length(p)/length(hs()); float z = mix(1.-.52*k, 1., smoothstep(.0,1.,r)); vec4 c = T(U(p*z)); c.rgb *= 1.-.35*k*smoothstep(.45,1.,r); return c; }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.4 } });
e('sway-3d', '3D sway', '3D ആട്ടം', `
vec4 fx(vec2 uv){ float t = uTime*mix(.7,2.6,uA), k = uAmt; vec2 a = vec2(sin(t)*.55, cos(t*.8)*.38)*k, p = P(uv)/(1.+.10*k); float w = 1.+dot(p,a); vec4 c = M(U(p/w)); c.rgb *= 1.-.45*dot(p,a)*k; return lit(c, vec3(max(0.,-dot(p,a))*.35*k)); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.4 } });
e('endless-scroll', 'Endless scroll', 'നിലയ്ക്കാത്ത ഓട്ടം', `
vec4 fx(vec2 uv){ float t = uTime*mix(.25,2.,uA)*uAmt, b = .07*mix(.25,2.,uA)*uAmt; vec4 s = vec4(0.); for (int i=0;i<8;i++) s += M(vec2(uv.x, uv.y+t+b*(float(i)/7.-.5))); return s/8.; }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.3 } });
e('spirit', 'Spirit echo', 'ആത്മാവ്', `
vec4 fx(vec2 uv){ float f = fract(uTime*mix(.6,2.,uA)); vec4 c = T(uv); vec3 o = c.rgb; for (int i=0;i<3;i++){ float g = f-float(i)*.13; if (g<0.) continue; float a = pow(1.-g,1.6)*.5; vec4 q = T((uv-.5)/(1.+.75*g*uAmt)+.5); o = mix(o, mix(q.rgb, screen(o,q.rgb), .45), a*uAmt*min(1.,g*12.)); } return vec4(o, c.a); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.4 } });
e('speed-lines', 'Speed lines', 'വേഗരേഖകൾ', `
vec4 fx(vec2 uv){ vec2 p = P(uv); float f = floor(uTime*14.), a = atan(p.y,p.x)/TAU+.5, r = length(p/hs()), l = 0.; vec4 c = T((uv-.5)*(1.-uAmt*(.03+.02*hash1(f)))+.5); for (int i=0;i<3;i++){ float I = float(i), n = 60.+I*47., j = floor(a*n), q = hash(vec2(j,f+I*9.)), s = mix(.85,.22,uA)+.50*q, x = abs(fract(a*n)-.5)*2., w = (.25+.75*hash(vec2(j,f+3.)))*smoothstep(s,s+.75,r); l = max(l, smoothstep(w,w*.4-.02,x)*step(.45,q)*step(s,r)); } return put(c, uColor, l*min(1.,uAmt*1.2)); }`, { color: '#ffffff', a: { name: 'Length', ml: 'നീളം', def: 0.5 } });
e('dizzy', 'Dizzy', 'തല കറക്കം', `
vec4 fx(vec2 uv){ float t = uTime*1.3; vec2 o = vec2(sin(t)*.055, cos(t*1.3)*.022)*uAmt; vec2 p = P(uv); float a = .05*sin(t*.8)*uAmt; vec4 x = M(U(rot(a)*p+o)), y = M(U(rot(-a)*p*(1.-.05*uAmt)-o)), b = B(uv+o); vec4 c = (x+y)*.5; c = mix(c, b, .28*uAmt*(.6+.4*sin(t*2.))); c.rgb *= 1.+.10*uAmt*sin(t*1.7); return c; }`, { blur: 0.02 });
e('endless-zoom', 'Endless zoom', 'അനന്ത സൂം', `
vec4 fx(vec2 uv){ float k = uAmt*2.1; if (k<.05) return T(uv); vec2 q = (uv-.5)*exp2(-k*fract(uTime*mix(.15,.8,uA))); float m = max(abs(q.x),abs(q.y))*2., n = max(floor(-log2(max(m,1e-4))/k),0.), s = exp2(n*k), e = m*s*exp2(k); // which copy we are in
  vec4 c = T(q*s+.5); float g = smoothstep(1.+.5*k, 1., e); c.rgb *= 1.-.45*g; return c; }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.35 }, amt: 0.9 });

cat = 'distort';
e('kaleidoscope', 'Kaleidoscope', 'കാലിഡോസ്കോപ്പ്', `
vec4 fx(vec2 uv){ vec2 p = P(uv); float n = floor(mix(3.,10.,uA)+.5), s = PI/n, r = length(p), a = atan(p.y,p.x)+uTime*.25; a = abs(mod(a,2.*s)-s); vec2 q = vec2(cos(a),sin(a))*r*mix(.95,.55,uAmt); q = rot(uTime*.17)*q+vec2(.16*sin(uTime*.5),.22*cos(uTime*.37))*uAmt;
  return mix(T(uv), M(U(q)), smoothstep(0.,.45,uAmt)); }`, { a: { name: 'Sides', ml: 'വശങ്ങൾ', def: 0.43 } });
e('quad-mirror', 'Quad mirror', 'നാല് കണ്ണാടി', `
vec4 fx(vec2 uv){ vec2 m = vec2(1.-.5*uAmt), o = (vec2(uA,.5)-.5)*.5*uAmt; vec2 q = mix(uv, 2.*m-uv, step(m,uv)); return M(q+o); }`, { a: { name: 'Shift', ml: 'നീക്കം', def: 0.6 }, amt: 1 });
e('twirl', 'Twirl', 'ചുഴി', `
vec4 fx(vec2 uv){ vec2 p = P(uv); float R = mix(.3,.9,uA), r = length(p)/R, k = sat(1.-r); return T(U(rot(k*k*uAmt*(3.4+1.4*sin(uTime*1.1)))*p)); }`, { a: { name: 'Size', ml: 'വലിപ്പം', def: 0.5 } });
e('bulge', 'Bulge', 'വീർപ്പിക്കൽ', `
vec4 fx(vec2 uv){ vec2 o = vec2(.06*sin(uTime*1.1),mix(-.8,.8,uB)*hs().y+.04*cos(uTime*.9)), d = P(uv)-o; float R = mix(.2,.62,uA), r = length(d)/R, k = uAmt*(.86+.14*sin(uTime*2.6)); float z = r<1. ? mix(1.-.72*k, 1., pow(r,1.6)) : 1.; vec4 c = M(U(o+d*z)); return lit(c, vec3(.35*k*smoothstep(.55,.0,length(d/R+vec2(.32,.36))))); }`, { a: { name: 'Size', ml: 'വലിപ്പം', def: 0.55 }, b: { name: 'Height', ml: 'ഉയരം', def: 0.45 } });
e('water', 'Under water', 'വെള്ളത്തിനടിയിൽ', `
float wv(vec2 p){ float t = uTime*.9; return sin(p.x*7.+t*1.6+1.7*sin(p.y*4.3-t))+sin(p.y*9.-t*1.3+1.5*sin(p.x*5.1+t*.8))+.6*sin((p.x+p.y)*13.+t*2.1); }
vec4 fx(vec2 uv){ vec2 p = P(uv); float h = wv(p), a = wv(p+vec2(.012,0.))-h, b = wv(p+vec2(0.,.012))-h; vec4 c = M(U(p+vec2(a,b)*.13*uAmt)); float z = pow(sat(1.-abs(h)*.55),5.)+.5*pow(sat(1.-abs(wv(p*1.7+3.))*.6),6.);
  c.rgb *= mix(vec3(1.), mix(vec3(.62,.92,.98),vec3(.10,.42,.62),uv.y), .62*uAmt); return lit(c, vec3(.75,1.,.95)*z*.5*uAmt*(1.-.6*uv.y)); }`);
e('heat-haze', 'Heat haze', 'ചൂടലകൾ', `
vec4 fx(vec2 uv){ vec2 p = P(uv); float t = uTime*1.6, k = uAmt*mix(.35,1.,smoothstep(.1,.9,uv.y)); vec2 n = vec2(noise(vec2(p.x*9.,p.y*13.+t*2.)),noise(vec2(p.x*11.+7.,p.y*17.+t*2.6)))-.5; n += (vec2(noise(vec2(p.x*23.,p.y*30.+t*5.)),noise(p*27.+t*4.))-.5)*.5;
  vec2 q = uv+n*vec2(.040,.024)*k; vec4 c = mix(M(q), B(q), .38*k); c.rgb *= mix(vec3(1.), vec3(1.10,1.,.86), uAmt*.8); return lit(c, vec3(1.,.62,.28)*.16*k*uAmt); }`, { blur: 0.007 });
e('glass-tiles', 'Glass tiles', 'ചില്ലോടുകൾ', `
vec4 fx(vec2 uv){ vec2 p = P(uv); float n = floor(mix(4.,14.,uA)); vec2 f = fract(p*n+.5)-.5, i = floor(p*n+.5), e = smoothstep(.36,.5,abs(f)); vec2 q = p+(f*.55+sign(f)*e*e*.35+.05*sin(uTime*1.2+i*1.7))*uAmt/n*1.5; vec4 c = M(U(q));
  float d = max(abs(f.x),abs(f.y)); c = lit(c, vec3(max(0.,dot(e*sign(f),vec2(-.7,-.7)))*.55*uAmt)); c.rgb *= 1.-uAmt*(max(0.,dot(e*sign(f),vec2(.7,.7)))*.45+.35*smoothstep(.475,.5,d)); return c; }`, { a: { name: 'Tiles', ml: 'ഓടുകൾ', def: 0.35 } });
e('liquify', 'Liquify', 'ഉരുകൽ', `
vec4 fx(vec2 uv){ vec2 p = P(uv); float t = uTime*mix(.25,1.1,uA); vec2 a = vec2(noise(p*2.6+t),noise(p*2.6-t+9.))-.5, b = vec2(noise(p*4.+a*3.+t*.7+20.),noise(p*4.-a*3.-t*.6+33.))-.5; return M(U(p+(a*.35+b*.30)*uAmt)); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.4 } });
e('tunnel', 'Tunnel', 'തുരങ്കം', `
vec4 fx(vec2 uv){ vec2 p = P(uv)+vec2(sin(uTime*.7),cos(uTime*.5))*.05; float r = max(length(p),.004), a = atan(p.x,-p.y)/PI, z = .32/r+uTime*mix(.2,1.2,uA); vec4 c = M(vec2(a*2.+.5+.10*sin(z*.7), z)); float s = smoothstep(.03,.42,r); c.rgb *= s*(.75+.35*smoothstep(.2,.9,r)); vec4 o = T(uv); return mix(o, vec4(min(c.rgb,vec3(c.a)),c.a), smoothstep(0.,.6,uAmt)); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.35 } });
e('tiny-planet', 'Tiny planet', 'കുഞ്ഞുഗ്രഹം', `
vec4 fx(vec2 uv){ vec2 p = rot(uTime*.22)*P(uv); float r = length(p), a = abs(atan(p.x,p.y))/PI, y = 1.-pow(r/length(hs()*.86),mix(.35,.8,uA)); vec4 c = M(vec2(mix(.08,.92,a), y)); return mix(T(uv), c, smoothstep(0.,.55,uAmt)); }`, { a: { name: 'Size', ml: 'വലിപ്പം', def: 0.6 } });
e('prism', 'Prism lens', 'പ്രിസം', `
vec4 fx(vec2 uv){ vec2 p = P(uv); float n = floor(mix(3.,7.,uA)+.5), a = atan(p.y,p.x)+uTime*.35, s = TAU/n, i = floor(a/s+.5), b = i*s-uTime*.35, r = length(p)*cos(a-i*s);
  float R = .20, k = smoothstep(R,R+.012,r)*step(.001,uAmt); vec2 d = vec2(cos(b),sin(b));
  vec2 o = d*(.24+.03*sin(uTime*1.3+i))*uAmt*k, x = d*.020*uAmt*k; vec4 c = M(U(p-o)); c.r = M(U(p-o+x)).r; c.b = M(U(p-o-x)).b; float e = smoothstep(.014,.0,abs(r-R-.004)); c = lit(c, vec3(.55,.6,.7)*e*.7*uAmt); c.rgb *= 1.-.16*k*uAmt; return c; }`, { a: { name: 'Sides', ml: 'വശങ്ങൾ', def: 0.6 } });
e('ribbed-glass', 'Ribbed glass', 'വരയൻ ചില്ല്', `
vec4 fx(vec2 uv){ float n = floor(mix(9.,34.,uA))*max(asp(),.6), x = uv.x*n+.12*sin(uTime*.7), f = fract(x)-.5; vec2 q = vec2(uv.x-f*mix(.0,2.4,uAmt)/n*1.7, uv.y); vec4 c = mix(M(q), B(q), .55*uAmt); c.rgb *= 1.+uAmt*(.26*f*1.6-.30*smoothstep(.36,.5,abs(f))); return lit(c, vec3(smoothstep(.10,.0,abs(f+.30))*.22*uAmt)); }`, { blur: 0.008, a: { name: 'Ribs', ml: 'വരകൾ', def: 0.4 } });
e('broken-glass', 'Broken glass', 'പൊട്ടിയ ചില്ല്', `
vec4 fx(vec2 uv){ vec2 p = P(uv), o = vec2(.06,-.08), d = p-o; float r = length(d), l = log(max(r,.012))*2.1, a = atan(d.y,d.x)*13./TAU; vec2 g = vec2(a,l), i = floor(g), m = vec2(0.), z = vec2(0.); float b = 9., e = 9.;
  for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++){ vec2 n = i+vec2(x,y), w = n; w.x = mod(w.x+13.,13.); vec2 v = n+.12+.76*hash2(w+3.)-g; float q = dot(v,v); if (q<b) { e = b; b = q; m = w; z = v; } else e = min(e,q); }
  float s = (sqrt(e)-sqrt(b))*.24*(r+.03), k = uAmt, c0 = smoothstep(.0036,.0008,s)*(.45+.55*hash(m+2.)); vec2 h = hash2(m+7.)-.5; vec4 c = M(U(p+h*(.10+.02*sin(uTime*1.5+m.x))*k*smoothstep(0.,.3,r+.08))); c.rgb *= 1.+h.x*.5*k; c = lit(c, vec3(.85,.95,1.)*(c0*.75+smoothstep(.07,.0,r)*.9)*k+vec3(.35)*k*pow(max(0.,sin(m.x*2.1+m.y*3.3+uTime*1.4)),12.)); c.rgb *= 1.-.5*k*smoothstep(.009,.004,s)*(1.-c0); return c; }`);
e('insect-eye', 'Insect eye', 'തുമ്പിക്കണ്ണ്', `
vec4 fx(vec2 uv){ vec2 p = P(uv)*mix(4.,12.,uA), s = vec2(1.,1.7320508), a = mod(p,s)-s*.5, b = mod(p-s*.5,s)-s*.5, f = dot(a,a)<dot(b,b) ? a : b, i = (p-f)/mix(4.,12.,uA); vec2 q = abs(f); float e = .5-max(q.x, dot(q,s*.5));
  vec2 u = i*.45+f*mix(.30,.42,.5+.5*sin(uTime*.8))*(1.+.9*dot(f,f)); vec4 c = M(U(mix(P(uv), u, smoothstep(0.,.5,uAmt)))); c.rgb *= mix(1., smoothstep(.0,.10,e)*(1.12-1.5*dot(f,f)), smoothstep(0.,.5,uAmt)); return lit(c, vec3(smoothstep(.17,.0,length(f+vec2(.16,.20)))*.5*uAmt)); }`, { a: { name: 'Fine', ml: 'സൂക്ഷ്മം', def: 0.35 } });
e('crystal-ball', 'Crystal ball', 'സ്ഫടികഗോളം', `
vec4 fx(vec2 uv){ vec2 p = P(uv), o = vec2(.05*sin(uTime*.6),.06*sin(uTime*.9)+.04); float R = mix(.22,.44,uA)*smoothstep(0.,.3,uAmt), r = length(p-o)/max(R,.001), e = px()*1.5/max(R,.001); vec4 c = mix(T(uv), B(uv), .9*sat(uAmt*1.4)); c.rgb *= 1.-.35*uAmt-.35*uAmt*smoothstep(1.5,1.,length((p-o-vec2(0.,.05*R))/max(R,.001)));
  if (r<1.+e) { vec2 d = (p-o)/max(R,.001); float z = sqrt(max(1.-dot(d,d),0.)); vec2 q = -d*(.50+.42*(1.-z)); vec4 g = M(U(q*vec2(1.,1.3))); g.rgb *= .60+.52*z; g = lit(g, vec3(1.)*(smoothstep(.20,.0,length(d-vec2(-.38,-.46)))*1.8+.35*smoothstep(.72,1.,r)*max(0.,-d.y)+.12*smoothstep(.3,.0,length(d-vec2(.35,.55))))); c = mix(c, g, smoothstep(1.+e,1.-e,r)*step(.001,uAmt)); } return c; }`, { blur: 0.026, a: { name: 'Size', ml: 'വലിപ്പം', def: 0.6 } });
e('fun-mirror', 'Fun mirror', 'ചിരിക്കണ്ണാടി', `
vec4 fx(vec2 uv){ float t = uTime*mix(.5,2.2,uA), y = uv.y*TAU; vec2 q = uv-.5; q.x *= 1.+uAmt*(.42*sin(y*1.15+t)+.20*sin(y*2.3-t*1.3)); q.y += uAmt*.045*sin(y*1.6+t*.9); q *= 1.-.10*uAmt; return M(q+.5); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.35 } });
e('drip', 'Dripping', 'ഒലിച്ചിറങ്ങൽ', `
vec4 fx(vec2 uv){ float t = uTime*mix(.15,.6,uA), c = fract(t), s = floor(t), x = P(uv).x; float n = noise(vec2(x*9.,s*7.))*.6+noise(vec2(x*23.,s*3.))*.4, g = smoothstep(0.,.8,c)*(1.-smoothstep(.9,1.,c)), d = pow(n,2.2)*g*uAmt*1.1; float y = uv.y, e = .10+.25*noise(vec2(x*3.,s)); float k = smoothstep(e,e+.5,y);
  vec4 o = T(vec2(uv.x+.006*sin(uv.y*30.)*d, y-d*k*min(1.,y/(e+d+.001)))); return lit(o, vec3(.35)*smoothstep(.0,.35,d*k)*pow(max(0.,sin(n*40.)),6.)*g); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.4 } });
e('black-hole', 'Black hole', 'തമോദ്വാരം', `
vec4 fx(vec2 uv){ vec2 p = P(uv), o = vec2(sin(uTime*.6)*.16,cos(uTime*.45)*.18), d = p-o; float R = max(mix(.06,.20,uA)*uAmt,1e-4), r = max(length(d),1e-3), u = r/R, a = min(1./(u*u),4.)*1.5, k = smoothstep(0.,.2,uAmt); vec4 c = M(U(o+rot(-a*.8)*d*(1.-a)));
  c.rgb *= mix(1., smoothstep(1.02,1.12,u)*(1.-.75*exp(-max(u-1.,0.)*.7)), k); vec2 z = rot(-.32)*d*vec2(1.,3.8)/R; float w = length(z), t = atan(z.y,z.x), n = .35+.9*noise(vec2(w*5.-uTime*1.5,cos(t-uTime*2.)*1.6+4.)), dk = smoothstep(1.35,1.6,w)*smoothstep(3.6,1.8,w)*(z.y>0. ? 1. : smoothstep(1.02,1.12,u));
  vec3 g = mix(vec3(1.,.38,.10), vec3(1.,.86,.62), smoothstep(3.2,1.5,w))*dk*n*2.6*(1.+.5*sin(t+2.6)); g += vec3(1.,.78,.5)*(smoothstep(.16,.0,abs(u-1.10))*1.7+.22*exp(-abs(u-1.1)*1.6)*step(1.02,u)); return lit(c, g*k); }`, { a: { name: 'Size', ml: 'വലിപ്പം', def: 0.5 } });
e('frost', 'Frosted window', 'മഞ്ഞുപിടിച്ച ജനൽ', `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(); float e = length(max(abs(p)-h*.35,0.)/(h*.65)), n = noise(p*6.)*.5+noise(p*14.+5.)*.3+noise(p*34.)*.2; float k = smoothstep(mix(.95,.35,uA), mix(1.25,.75,uA), e+n*.75)*uAmt; float a = noise(vec2(p.x*22.+n*9.,p.y*22.-n*7.)), b = noise(vec2(p.x*50.-n*6.,p.y*50.+n*12.));
  vec2 g = (vec2(a,b)-.5)*.05*k; vec4 c = mix(T(uv+g), B(uv+g*1.6), k); float s = pow(a,3.)*1.1+pow(b,4.)*.9; return lit(c, vec3(.78,.90,1.)*(k*.30+k*s*1.1)); }`, { blur: 0.02, a: { name: 'Spread', ml: 'വ്യാപ്തി', def: 0.5 } });

/** `grid(uv, n, q)` finds the panel of an n.x by n.y split and the place inside it; `fit(q, n, z)` shows the middle of the picture there without squashing it. */
const PANEL = `
vec2 grid(vec2 uv, vec2 n, out vec2 q){ vec2 g = min(uv,.99999)*n; q = fract(g); return floor(g); }
vec2 fit(vec2 q, vec2 n, float z){ return (q-.5)*min(vec2(1.),n.yx/n.xy)/z+.5; }
// line between the panels
float gap(vec2 q, vec2 n, float w){ vec2 d = min(q,1.-q)*uRes/n/min(uRes.x,uRes.y); return smoothstep(w+px(),w,min(d.x,d.y)); }
`;
const ZOOM = { name: 'Zoom', ml: 'സൂം', def: 0.15 }, GAP = { name: 'Gap', ml: 'വിടവ്', def: 0.3 };

cat = 'split';
e('split-2', 'Two screens', 'രണ്ട് സ്ക്രീൻ', PANEL + `
vec4 fx(vec2 uv){ vec2 n = asp()<1. ? vec2(1.,2.) : vec2(2.,1.), q, i = grid(uv,n,q); float s = i.x+i.y; if (s>.5) q.x = 1.-q.x; vec4 c = T(fit(q,n,1.+uA*1.6+.05*sin(uTime*1.6+s*PI)*uAmt)); return mix(T(uv), put(c, uColor, gap(q,n,uB*.022)*step(.01,uB)), smoothstep(0.,.35,uAmt)); }`, { a: ZOOM, b: GAP, color: '#ffffff' });
e('split-3', 'Three screens', 'മൂന്ന് സ്ക്രീൻ', PANEL + `
vec4 fx(vec2 uv){ vec2 n = asp()<1. ? vec2(1.,3.) : vec2(3.,1.), q, i = grid(uv,n,q); float s = i.x+i.y, z = s==1. ? 1.7 : 1.; vec4 c = T(fit(q,n,(z+uA*1.4)*(1.+.05*sin(uTime*1.8-s*1.6)))+vec2(0.,s==1. ? -.06 : 0.)); if (s!=1.) c.rgb = mix(c.rgb, vec3(luma(c.rgb)), .85); return mix(T(uv), put(c, uColor, gap(q,n,uB*.022)*step(.01,uB)), smoothstep(0.,.35,uAmt)); }`, { a: ZOOM, b: GAP, color: '#ffffff' });
e('split-4', 'Four screens', 'നാല് സ്ക്രീൻ', PANEL + `
vec4 fx(vec2 uv){ vec2 n = vec2(2.), q, i = grid(uv,n,q); float s = i.x+i.y*2., on = floor(mod(uTime*.8*4.,4.)); if (i.x>.5) q.x = 1.-q.x; float b = on==s ? exp(-fract(uTime*3.2)*3.5) : 0.; vec4 c = T(fit(q,n,1.+uA*1.6+.16*b)); c.rgb *= mix(.80,1.12,b); return mix(T(uv), put(c, uColor, gap(q,n,uB*.022)*step(.01,uB)), smoothstep(0.,.35,uAmt)); }`, { a: ZOOM, b: GAP, color: '#ffffff' });
e('split-9', 'Nine screens', 'ഒൻപത് സ്ക്രീൻ', PANEL + `
vec4 fx(vec2 uv){ vec2 n = vec2(3.), q, i = grid(uv,n,q); float w = sin(uTime*3.-(i.x+i.y)*.9), m = step(length(i-1.),.1); vec4 c = T(fit(q,n,1.+uA*1.6+.10*w)); vec3 g = vec3(luma(c.rgb)); c.rgb = mix(mix(g,c.rgb,.5+.5*w), c.rgb, m)*(1.+.12*w); return mix(T(uv), put(c, uColor, gap(q,n,uB*.018)*step(.01,uB)), smoothstep(0.,.35,uAmt)); }`, { a: ZOOM, b: GAP, color: '#ffffff' });
e('screen-build', 'Screen build', 'പെരുകും സ്ക്രീൻ', PANEL + `
vec4 fx(vec2 uv){ float t = uTime*mix(.6,2.4,uA), s = mod(floor(t),4.), f = fract(t); vec2 n = vec2(s+1.), q, i = grid(uv,n,q); float e = 1.-exp(-f*9.); vec4 c = T(fit(q,n,mix(1.35,1.,e))); c.rgb *= mix(1.5,1.,e); return mix(T(uv), put(c, vec3(1.), gap(q,n,.004)*step(.5,s)), smoothstep(0.,.35,uAmt)); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.4 } });
e('strips', 'Moving strips', 'ഓടും വരികൾ', `
vec4 fx(vec2 uv){ float n = floor(mix(3.,11.,uA)), x = uv.x*n, i = floor(min(x,n-.001)), f = fract(x), s = mod(i,2.)*2.-1., t = uTime*.55+.35*sin(uTime*1.3+i); vec4 c = M(vec2(uv.x, uv.y+s*t*uAmt*.45)); float d = min(f,1.-f)/n*asp()*uRes.y/min(uRes.x,uRes.y); c.rgb *= 1.-uAmt*.55*smoothstep(.022,.0,d); return lit(c, vec3(.35*uAmt*smoothstep(.006,.003,f/n*asp()))); }`, { a: { name: 'Strips', ml: 'വരികൾ', def: 0.3 } });
e('colour-screens', 'Colour screens', 'വർണ്ണ സ്ക്രീൻ', PANEL + `
vec4 fx(vec2 uv){ vec2 n = asp()<1. ? vec2(1.,4.) : vec2(4.,1.), q, i = grid(uv,n,q); float s = i.x+i.y, h = fract(uA+s*.23+floor(uTime*1.2+s*.25)*.17); vec4 c = T(fit(q,n,1.12)+vec2(.02*sin(uTime*1.1+s*1.7),-.02)); vec3 u = un(c); float l = smoothstep(.04,.92,luma(u)); vec3 a = hsv2rgb(vec3(fract(h+.55),.85,.28)), b = hsv2rgb(vec3(h,.72,1.)); u = mix(a, b, l); u = mix(u, vec3(1.), smoothstep(.75,1.,l)*.8); return mix(T(uv), pm(u,c.a), smoothstep(0.,.6,uAmt)); }`, { a: { name: 'Colour', ml: 'നിറം', def: 0.1 } });
e('picture-frame', 'Blur frame', 'മങ്ങിയ അരിക്', `
vec4 fx(vec2 uv){ float z = mix(1., mix(.86,.52,uA), smoothstep(0.,.8,uAmt)), y = .010*sin(uTime*1.3)*uAmt; vec2 p = P(uv)-vec2(0.,y), h = hs()*z; float r = .035*uAmt, d = box(p,h-r)-r; vec4 b = B((uv-.5)*.82+.5), a = T((uv-.5-vec2(0.,y*asp()))/z+.5); b.rgb *= .72*(1.-.55*smoothstep(.10,-.01,box(p-vec2(0.,.02),h-r)-r)); b = mix(T(uv), b, smoothstep(0.,.12,uAmt));
  b = put(b, uColor, smoothstep(px(),-px(),d-.007*uAmt)*smoothstep(0.,.1,uAmt)); return mix(b, a, smoothstep(px(),-px(),d)); }`, { blur: 0.035, color: '#ffffff', a: { name: 'Size', ml: 'വലിപ്പം', def: 0.35 } });
e('centre-strip', 'Centre strip', 'നടുവിലെ വരി', `
vec4 fx(vec2 uv){ bool v = asp()<1.; float w = mix(.5,mix(.18,.34,uA),smoothstep(0.,.7,uAmt)), d = abs((v?uv.y:uv.x)-.5)-w; vec2 q = uv; float k = smoothstep(0.,.1,uAmt); vec4 a = T(q), b = B((uv-.5)*.75+.5); b.rgb = mix(b.rgb, vec3(luma(b.rgb)), .45)*.62; float s = (v?1.:asp())*uRes.y/min(uRes.x,uRes.y); b.rgb *= 1.-.5*smoothstep(.06,.0,d*s); vec4 c = mix(a, b, step(0.,d)*k); return put(c, uColor, smoothstep(.0055,.004,abs(d*s))*k); }`, { blur: 0.03, color: '#ffffff', a: { name: 'Size', ml: 'വലിപ്പം', def: 0.4 } });
e('diagonal-split', 'Diagonal split', 'ചരിഞ്ഞ പിളരൽ', `
vec4 fx(vec2 uv){ vec2 p = P(uv); vec2 n = normalize(vec2(mix(-.9,.9,uA),1.)); float d = dot(p,n)-.03*sin(uTime*1.4), s = step(0.,d), k = smoothstep(0.,.5,uAmt); vec2 t = vec2(n.y,-n.x); vec4 c = M(U(p*(1.-.10*k)+(s*2.-1.)*(n*.07+t*(.05+.03*sin(uTime*.9)))*k)); vec3 u = c.rgb; if (s>.5) { float l = luma(un(c)); u = mix(vec3(.02,.03,.10), uColor*1.1, smoothstep(.05,.9,l))*c.a; } c.rgb = mix(c.rgb, u, k*s); return put(c, vec3(1.), smoothstep(.0085,.006,abs(d))*k); }`, { color: '#ffd257', a: { name: 'Slant', ml: 'ചരിവ്', def: 0.7 } });
e('x-split', 'Pinwheel', 'പമ്പരം', `
vec4 fx(vec2 uv){ vec2 p = P(uv)/hs()*.5, a = abs(p); float k = smoothstep(0.,.4,uAmt); vec2 q = a.y>a.x ? (p.y>0. ? -p : p) : (p.x>0. ? vec2(p.y,-p.x) : vec2(-p.y,p.x)); float z = mix(.95,1.5,uA)+.05*sin(uTime*1.6); vec4 c = T(vec2(q.x/z+.5, (q.y+.29)/z+.42)); float d = abs(a.x-a.y)*min(hs().x,hs().y)*1.4; c.rgb *= mix(.72,1.05,smoothstep(.0,.10,d)); return mix(T(uv), put(c, uColor, smoothstep(.006,.003,d)), k); }`, { a: ZOOM, color: '#ffffff' });
e('circle-focus', 'Colour circle', 'വർണ്ണവൃത്തം', `
vec4 fx(vec2 uv){ vec2 p = P(uv), o = vec2(.03*sin(uTime*.9),mix(-.8,.8,uB)*hs().y); float R = mix(.18,.48,uA)*(1.+.03*sin(uTime*2.4)), d = length(p-o)-R, k = uAmt; vec4 c = T(uv); vec3 g = vec3(luma(c.rgb))*.55; vec4 z = T(U(o+(p-o)/(1.+.22*k))); float i = smoothstep(px(),-px(),d); c.rgb = mix(c.rgb, g, k); c = mix(c, z, i*step(.001,k)); c.rgb *= 1.-.35*k*(1.-i)*smoothstep(.09,.0,d); return put(c, uColor, smoothstep(.0105,.008,abs(d-.004))*smoothstep(0.,.2,k)); }`, { color: '#ffffff', a: { name: 'Size', ml: 'വലിപ്പം', def: 0.5 }, b: { name: 'Height', ml: 'ഉയരം', def: 0.45 } });
e('floating-cards', 'Floating cards', 'ഒഴുകും കാർഡുകൾ', `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(); float k = smoothstep(0.,.6,uAmt); vec4 c = mix(T(uv), B((uv-.5)*.8+.5), k); c.rgb *= 1.-.42*k; bool v = asp()<1.;
  for (int i=0;i<3;i++){ float f = float(i)-1., t = uTime*1.1+f*1.9; vec2 o = (v ? vec2(f*.10,f*.56) : vec2(f*.58,f*.06))*vec2(v?1.:h.x/.9,v?h.y/.89:1.)+vec2(.012*sin(t),.018*cos(t*.8)), s = v ? vec2(.36,.235*h.y/.89) : vec2(.25*h.x/.9,.36); s *= mix(1.6,1.,k); vec2 q = rot(-f*.10-.02*sin(t))*(p-o); float d = box(q,s-.03)-.03; c.rgb *= 1.-.5*k*smoothstep(.07,-.02,box(q-vec2(.0,.018),s-.03)-.03)*step(0.,d);
    vec2 u = q/max(s.x/h.x,s.y/h.y)/2./h; vec4 a = T(u*mix(.95,.62,abs(f))+.5+vec2(.0,f*.10)); a = put(a, vec3(1.), smoothstep(-.009-px(),-.009,d)); c = mix(c, a, smoothstep(px(),-px(),d)*k); }
  return c; }`, { blur: 0.03 });

/** Outlines used by falling and rising things; each is about 1 unit big, centred, and negative inside. */
const HEART = `float heart(vec2 p){ p = vec2(abs(p.x),.56-p.y); if (p.y+p.x>1.) return length(p-vec2(.25,.75))-.35355; vec2 a = p-vec2(0.,1.), b = p-.5*max(p.x+p.y,0.); return sqrt(min(dot(a,a),dot(b,b)))*sign(p.x-p.y); }
`;
const STAR = `float star(vec2 p, float r){ float s = TAU/5., a = abs(mod(atan(p.x,-p.y)+s*.5,s)-s*.5); vec2 q = length(p)*vec2(cos(a),sin(a))-vec2(r,0.), e = .44*r*vec2(.809,.5878)-vec2(r,0.); return (e.y*q.x-e.x*q.y)/length(e); }
`;
/** Leaf or petal along y from -.5 to .5; w is the half width, k below 1 puts the widest part near the top. */
const LEAF = `float leaf(vec2 p, float w, float k){ float t = sat(p.y+.5); return max(abs(p.x)-w*sin(pow(t,k)*PI), abs(p.y)-.5); }
`;

cat = 'weather';
e('rain', 'Rain', 'മഴ', `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(); vec4 c = T(uv); float k = uAmt, l = 0., s = mix(-.35,.35,uB); vec3 g = (vec3(luma(c.rgb))*.45+c.rgb*.42)*vec3(.84,.94,1.06); c.rgb = mix(c.rgb, g, .85*k);
  for (int i=0;i<5;i++){ float L = float(i), n = mix(34.,11.,L/4.)*mix(.7,1.4,uA), x = (p.x+p.y*s)*n+L*3.3, i0 = floor(x), r = hash1(i0+L*43.), y = p.y*mix(2.1,.85,L/4.)-uTime*(3.1+.35*L)*(.85+.3*r)+r*19., f = fract(y), q = hash(vec2(i0,floor(y)+L*9.)); if (q>.78) continue;
    float w = mix(.0011,.0030,L/4.), d = abs(fract(x)-.5-(q-.39)*.8)/n; l += smoothstep(w+px()*.7,w*.2,d)*smoothstep(.93-mix(.20,.42,q),.93,f)*step(f,.93)*mix(.34,.62,L/4.); }
  vec2 z = vec2(p.x*9., (p.y-h.y)*20.), id = floor(z); float t = uTime*2.6+hash(id)*7., r = fract(t); vec2 o = fract(z)-.5-(hash2(id+floor(t))-.5)*.4; l += smoothstep(.09,.02,abs(length(o*vec2(1.,1.3))-r*.34))*(1.-r)*.5*smoothstep(.62,1.,uv.y); l += .13*smoothstep(.55,1.05,uv.y)*noise(vec2(p.x*3.-uTime*.6,p.y*5.));
  return lit(c, vec3(.80,.90,1.)*l*k*1.35); }`, { a: { name: 'Heavy', ml: 'ശക്തി', def: 0.5 }, b: { name: 'Wind', ml: 'കാറ്റ്', def: 0.3 } });
e('snow', 'Snow', 'മഞ്ഞുവീഴ്ച', `
vec4 fx(vec2 uv){ vec2 p = P(uv), id; vec4 c = T(uv); float l = 0.; c.rgb = mix(c.rgb, c.rgb*vec3(.88,.95,1.06)+.03*c.a, uAmt);
  for (int i=0;i<7;i++){ float L = float(i), s = mix(17.,2.6,pow(L/6.,.7)); vec2 f = cell(p+vec2(.05*sin(uTime*.7+L+p.y*2.),0.), s, vec2(mix(-.6,.6,uB)*(.5+.1*L)*s*.12,(.10+.030*L)*s), L, id), r = hash2(id); if (r.x*r.y>mix(.12,.6,uA)) continue;
    float R = mix(.10,.21,r.y)*(L>4.5?1.15:1.); f -= (r-.5)*(1.-2.2*R)*vec2(.7,1.)+vec2(.10*sin(uTime*(1.+r.x)+r.y*30.),0.); l += smoothstep(R,R*mix(.5,.0,L/6.),length(f))*mix(.75,.42,L/6.); }
  return lit(c, vec3(1.,1.,1.05)*l*uAmt*1.9); }`, { a: { name: 'Heavy', ml: 'ശക്തി', def: 0.6 }, b: { name: 'Wind', ml: 'കാറ്റ്', def: 0.6 } });
e('fog', 'Mist', 'മൂടൽമഞ്ഞ്', `
vec4 fx(vec2 uv){ vec2 p = P(uv)*vec2(1.,1.5); float t = uTime*.16; vec2 w = vec2(noise(p*1.7+t),noise(p*1.7-t+7.)); float a = noise(p*2.1+w*1.3+vec2(t*2.2,0.))*.55+noise(p*4.7-w+vec2(-t*2.9,t))*.3+noise(p*10.3+vec2(t*4.,0.))*.15; float k = smoothstep(mix(.55,.15,uA),mix(.95,.60,uA),a+.32*(uv.y-.45))*uAmt;
  vec4 c = mix(T(uv), B(uv), k*.7); return put(c, uColor*(.86+.25*a), k*.92); }`, { blur: 0.01, color: '#e6eef2', a: { name: 'Thick', ml: 'കനം', def: 0.5 } });
e('lightning', 'Lightning', 'ഇടിമിന്നൽ', `
float bx(float y, float s){ return (noise(vec2(y*2.6,s))-.5)*.42+(noise(vec2(y*9.,s+3.))-.5)*.13+(noise(vec2(y*31.,s+6.))-.5)*.035; }
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(); float t = uTime*mix(.45,1.3,uA)+.93, n = floor(t), f = fract(t), s = n*7.3, x0 = (hash1(n+2.)-.5)*1.1*h.x, k = (exp(-f*11.)+.8*exp(-abs(f-.15)*26.)+.45*exp(-abs(f-.27)*30.)); vec4 c = T(uv); c.rgb = mix(c.rgb, (luma(c.rgb)*.35+c.rgb*.4)*vec3(.62,.72,1.02), .9*uAmt); c.rgb *= 1.+2.1*k*uAmt;
  float y = p.y+h.y, d = abs(p.x-x0-bx(y,s)), l = (.0032/(d+.0011)+.022/(d+.05))*smoothstep(1.75*h.y,1.4*h.y,y);
  for (int i=0;i<2;i++){ float g = float(i), b = h.y*(.35+.55*hash1(n+g*3.+5.)), u = y-b, m = (hash1(n+g*5.+8.)<.5?-1.:1.)*(.5+.4*hash1(n+g)); if (u>0.) { float e = abs(p.x-x0-bx(b,s)-m*u-bx(u*1.4,s+g*9.+20.)+bx(0.,s+g*9.+20.)); l += .0018/(e+.001)*smoothstep(.55,.1,u); } }
  return lit(c, vec3(.66,.76,1.)*(l*k*1.6+.16*k*(1.-uv.y))*uAmt*step(.02,k)); }`, { a: { name: 'Often', ml: 'ആവൃത്തി', def: 0.4 } });
e('leaves', 'Falling leaves', 'ഇലപൊഴിയൽ', LEAF + `
vec4 fx(vec2 uv){ vec2 p = P(uv), id; vec4 c = T(uv);
  for (int i=0;i<5;i++){ float L = float(i), s = mix(5.6,1.9,L/4.); vec2 f = cell(p, s, vec2(.10*s*mix(-1.,1.,uB),(.15+.035*L)*s), L, id), r = hash2(id); if (r.x>mix(.35,.95,uA)) continue; float t = uTime*(1.1+r.y)+r.x*60.; f -= vec2((r.y-.5)*.3+.12*sin(t),(r.x-.5)*.2+.05*cos(t*2.)); f = rot(.9*sin(t+.6)+r.y*6.)*f; f.x /= .30+.70*abs(cos(t*.8+r.x*9.)); vec2 q = f/.46; q.x += .10*q.y*q.y;
    float e = s*px()/.46*(L>3.5?5.:1.5), d = leaf(q,.22,.80); vec3 g = mix(mix(vec3(.80,.24,.06),vec3(.96,.62,.10),r.y), vec3(.36,.52,.12), step(.72,hash(id+3.))); g *= .80+.30*smoothstep(-.03,.03,q.x); g = mix(g, g*1.3+.06, .9*smoothstep(.022,.006,abs(q.x))+.35*smoothstep(.35,.5,abs(fract(q.y*5.5-abs(q.x)*4.)-.5))); c = put(c, g*(1.05-.35*smoothstep(-.06,.0,d)), smoothstep(e,-e,d)*uAmt*1.2); c = put(c, vec3(.35,.2,.08), smoothstep(.02+e,.02,abs(q.x))*step(.48,q.y)*step(q.y,.66)*uAmt); }
  return c; }`, { a: { name: 'How many', ml: 'എണ്ണം', def: 0.55 }, b: { name: 'Wind', ml: 'കാറ്റ്', def: 0.65 } });
e('sandstorm', 'Dust wind', 'പൊടിക്കാറ്റ്', `
vec4 fx(vec2 uv){ vec2 p = P(uv); float t = uTime, k = uAmt, a = noise(vec2(p.x*1.5-t*2.2,p.y*3.+.4*sin(t)))*.6+noise(vec2(p.x*3.6-t*4.1,p.y*8.))*.4, l = 0.; vec4 c = T(uv+vec2((a-.5)*.012*k,0.)); c.rgb = mix(c.rgb, luma(c.rgb)*vec3(1.05,.85,.60)*.8+c.rgb*.25, .7*k); c = put(c, uColor*(.75+.35*a), smoothstep(.25,.95,a+.25*uv.y)*.75*k);
  for (int i=0;i<4;i++){ float L = float(i), n = mix(52.,17.,L/3.), y = (p.y+.06*sin(p.x*3.+t+L))*n, j = floor(y), x = p.x*(1.6+.3*L)-t*(3.4+.7*L)*(.8+.4*hash1(j+L*9.))+hash1(j*1.3)*17., q = hash(vec2(floor(x),j+L*31.)); l += step(q,.42)*smoothstep(.5,.05,abs(fract(y)-.5)*1.6)*smoothstep(.45,.95,fract(x))*smoothstep(1.,.95,fract(x))*mix(.35,.6,L/3.); }
  return lit(c, vec3(1.,.90,.70)*l*k); }`, { color: '#c99f6b' });

cat = 'particles';
e('petals', 'Rose petals', 'റോസാദളങ്ങൾ', LEAF + `
vec4 fx(vec2 uv){ vec2 p = P(uv), id; vec4 c = T(uv);
  for (int i=0;i<5;i++){ float L = float(i), s = mix(6.4,2.1,L/4.); vec2 f = cell(p, s, vec2(.07*s,(.11+.03*L)*s), L, id), r = hash2(id); if (r.x>mix(.35,.95,uA)) continue; float t = uTime*(.9+r.y)+r.x*50.; f -= vec2((r.y-.5)*.35+.10*sin(t),(r.x-.5)*.25); f = rot(t*.8+r.y*6.)*f; float w = cos(t*1.3+r.y*20.); f.y /= .35+.65*abs(w); vec2 q = f/.38; q.y += .5*q.x*q.x-.06;
    float e = max(s*px()/.38*1.6,L>3.5?.036:0.), d = max(leaf(q,.40,.62), .09-length(q-vec2(0.,-.56))); vec3 g = mix(uColor, uColor*.55, smoothstep(-.1,.5,q.y)); g = mix(g, vec3(1.), .28*smoothstep(.1,-.5,q.y)+.12*w)*(.86+.2*sin(q.x*14.)*.3); c = put(c, g, smoothstep(e,-e,d)*uAmt*1.2); }
  return c; }`, { color: '#ff4f74', a: { name: 'How many', ml: 'എണ്ണം', def: 0.4 } });
e('confetti', 'Confetti', 'വർണ്ണക്കടലാസ്', `
vec4 fx(vec2 uv){ vec2 p = P(uv), id; vec4 c = T(uv);
  for (int i=0;i<6;i++){ float L = float(i), s = mix(12.,3.6,L/5.); vec2 f = cell(p, s, vec2(.0,(.26+.05*L)*s), L, id), r = hash2(id); if (r.x>mix(.35,1.,uA)) continue; float t = uTime*(2.4+2.*r.y)+r.x*60.; f -= vec2((r.y-.5)*.4+.13*sin(t*.6),(r.x-.5)*.4); f = rot(t*.7)*f; float w = cos(t*1.6), a = .22+.78*abs(w); vec2 b = r.y<.7 ? vec2(.17,.10*a) : vec2(.24,.035);
    if (r.y>=.7) f.y += .05*sin(f.x*22.+t); float d = r.y<.18 ? (length(f/vec2(1.,a))-.11)*a : box(f,b), e = s*px()*1.2; vec3 g = hsv2rgb(vec3(floor(hash(id+5.)*7.)/7.+.02,.80,1.)); g = mix(g, vec3(1.), .35*max(0.,w)*max(0.,w))*(w<0.?.68:1.); c = put(c, g, smoothstep(e,-e,d)*min(1.,uAmt*1.4)); }
  return c; }`, { a: { name: 'How many', ml: 'എണ്ണം', def: 0.45 } });
e('fireflies', 'Fireflies', 'മിന്നാമിനുങ്ങ്', `
vec4 fx(vec2 uv){ vec2 p = P(uv), id; vec4 c = T(uv); vec3 l = vec3(0.); c.rgb *= mix(vec3(1.), vec3(.52,.62,.72), .8*uAmt);
  for (int i=0;i<5;i++){ float L = float(i), s = mix(6.5,2.6,L/4.); vec2 f = cell(p, s, vec2(.05*sin(L*2.),-.06)*s*.5, L, id), r = hash2(id); if (r.x>mix(.3,.95,uA)) continue; float t = uTime*(.7+.6*r.y)+r.x*40.; f -= vec2(sin(t*1.3+r.y*9.)*.20+sin(t*2.9)*.06,cos(t*1.1)*.18+sin(t*2.3+r.x*7.)*.07); float d = length(f), b = sqr(.5+.5*sin(t*2.7+r.x*30.));
    l += (uColor*(.0036/(d*d+.0012)+.016/(d+.05))+vec3(1.)*smoothstep(.035,.01,d)*2.)*b*smoothstep(.27,.05,d)*mix(.55,.9,L/4.); }
  return lit(c, l*uAmt*1.2); }`, { color: '#d8ff4a', a: { name: 'How many', ml: 'എണ്ണം', def: 0.6 } });
e('embers', 'Embers', 'തീപ്പൊരി', `
vec4 fx(vec2 uv){ vec2 p = P(uv), id; vec4 c = T(uv); vec3 l = vec3(0.); float k = uAmt, gl = smoothstep(.35,1.1,uv.y); c.rgb *= mix(vec3(1.), vec3(.86,.70,.60), .7*k);
  for (int i=0;i<6;i++){ float L = float(i), s = mix(15.,4.,L/5.); vec2 q = p+vec2(.05*sin(p.y*5.+uTime*1.3+L)+.02*sin(p.y*13.-uTime*2.+L*2.),0.), f = cell(q, s, vec2(.05*s,-(.20+.05*L)*s), L, id), r = hash2(id); if (r.x>mix(.3,.9,uA)) continue; f -= (r-.5)*.6; f = rot(.5*sin(uTime+r.y*20.))*f; float d = length(f*vec2(1.,.55)), b = .45+.55*sin(uTime*(6.+9.*r.y)+r.x*50.), a = smoothstep(-.05,.55,uv.y+.25*(r.y-.5));
    l += mix(vec3(1.,.22,.03),vec3(1.,.62,.18),r.y*a+.15)*(smoothstep(.085,.02,d)*2.6+.0035/(d*d+.004))*b*a*smoothstep(.5,.2,d); }
  l += vec3(1.,.27,.04)*gl*gl*(.36+.18*noise(vec2(p.x*3.,uTime*2.))); return lit(c, l*k*1.35); }`, { a: { name: 'How many', ml: 'എണ്ണം', def: 0.6 } });
e('dust-motes', 'Dust motes', 'വെളിച്ചത്തിലെ പൊടി', `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(), d = p+vec2(h.x*1.1,h.y*1.15), id; vec4 c = T(uv); float a = atan(d.x,d.y), r0 = length(d), w = smoothstep(.12,.45,a)*smoothstep(1.35,.75,a), v = w*(.55+.45*noise(vec2(a*13.,uTime*.12)))*exp(-r0*.55), l = 0.; c.rgb *= mix(1., .62+.5*w, .75*uAmt);
  for (int i=0;i<6;i++){ float L = float(i), s = mix(24.,5.,L/5.); vec2 f = cell(p+.03*vec2(sin(uTime*.4+L),cos(uTime*.5+L*2.)), s, vec2(.05,.025)*s*(L<3.?1.:-.8), L, id), r = hash2(id); f -= (r-.5)*.7; float R = mix(.05,.13,r.y); l += step(r.x,mix(.3,.95,uA))*smoothstep(R,R*mix(.4,.0,L/5.),length(f))*(.4+.6*sin(uTime*(.7+r.x)+r.y*40.)*sin(uTime*.5+r.x*20.))*mix(.8,.4,L/5.); }
  return lit(c, uColor*(v*.75+max(l,0.)*(.22+1.5*v))*uAmt*1.5); }`, { color: '#ffe3b0', a: { name: 'How many', ml: 'എണ്ണം', def: 0.6 } });
e('bubbles', 'Bubbles', 'കുമിളകൾ', `
vec4 fx(vec2 uv){ vec2 p = P(uv), id, o = vec2(0.); vec3 l = vec3(0.); float k = uAmt, dk = 0.;
  for (int i=0;i<5;i++){ float L = float(i), s = mix(6.,1.7,L/4.); vec2 f = cell(p+vec2(.025*sin(uTime*1.3+p.y*4.+L),0.), s, vec2(.0,-(.10+.03*L)*s), L, id), r = hash2(id); if (r.x>mix(.3,.95,uA)) continue; float R = mix(.14,.32,r.y); f -= (r.yx-.5)*(.94-2.*R); f *= 1.+vec2(.05,-.05)*sin(uTime*3.+r.x*30.); float u = length(f)/R, e = s*px()/R*1.5; if (u>1.+e) continue; float m = smoothstep(1.+e,1.-e,u);
    o -= f/s*pow(u,3.)*.75*m; l += (.5+.5*cos(TAU*(vec3(.0,.33,.67)+u*1.1+r.x+.25*f.y/R+uTime*.12)))*smoothstep(.45,1.,u)*m*.42+vec3(1.)*m*(smoothstep(.90,.985,u)*.5+smoothstep(.17,.09,length(f/R-vec2(-.42,-.46)))*1.5+smoothstep(.09,.04,length(f/R-vec2(.45,.48)))*.7); dk += m*.10; }
  vec4 c = M(uv+(U(o)-.5)*k); c.rgb *= 1.-dk*k; return lit(c, l*k); }`, { a: { name: 'How many', ml: 'എണ്ണം', def: 0.6 } });
e('hearts', 'Hearts', 'ഹൃദയങ്ങൾ', HEART + `
vec4 fx(vec2 uv){ vec2 p = P(uv), id; vec4 c = T(uv);
  for (int i=0;i<5;i++){ float L = float(i), s = mix(6.5,2.3,L/4.); vec2 f = cell(p, s, vec2(.0,-(.16+.04*L)*s), L, id), r = hash2(id); if (r.x>mix(.3,.95,uA)) continue; float t = uTime*(1.3+r.y)+r.x*40., R = mix(.24,.40,r.y); f -= vec2((r.y-.5)*.3+.08*sin(t),(r.x-.5)*.2); f = rot(.28*sin(t+1.))*f/R/(1.+.07*sin(t*4.)); float e = max(s*px()/R*1.5,L>3.5?.05:0.), d = heart(f), a = smoothstep(e,-e,d)*smoothstep(-.05,.18,uv.y);
    vec3 g = mix(uColor, mix(uColor,vec3(1.),.45), smoothstep(.35,-.55,f.y)*.8)*(.88+.12*r.x); g = mix(g, vec3(1.), .75*smoothstep(.16,.05,length((f-vec2(-.24,-.24))*vec2(1.,1.35)))); c = lit(c, uColor*.45*exp(-max(d,0.)*7.)*uAmt*step(L,3.5)*(1.-a)*smoothstep(.55,.0,d)); c = put(c, g, a*uAmt*1.15); }
  return c; }`, { color: '#ff2f5e', a: { name: 'How many', ml: 'എണ്ണം', def: 0.35 } });
e('stars', 'Star fall', 'നക്ഷത്രമഴ', STAR + `
vec4 fx(vec2 uv){ vec2 p = P(uv), id; vec4 c = T(uv); vec3 l = vec3(0.);
  for (int i=0;i<5;i++){ float L = float(i), s = mix(8.,2.7,L/4.); vec2 f = cell(p, s, vec2(.05*s,(.14+.035*L)*s), L, id), r = hash2(id); if (r.x>mix(.3,.95,uA)) continue; float t = uTime*(1.+r.y)+r.x*40., R = mix(.16,.34,r.y*r.y); f -= vec2((r.y-.5)*.3+.05*sin(t),(r.x-.5)*.3); f = rot(t*.6)*f; float d = star(f,R), e = max(s*px()*1.3,L>3.5?.011:0.), b = .55+.45*sin(t*3.); vec3 g = mix(uColor, vec3(1.,1.,.9), .25+.35*b);
    c = put(c, g*mix(.80,1.,smoothstep(.0,-.1,d)), smoothstep(e,-e,d)*uAmt*1.15); l += uColor*exp(-max(d,0.)*16.)*.5*b*smoothstep(.2,.0,d); }
  return lit(c, l*uAmt); }`, { color: '#ffcf3d', a: { name: 'How many', ml: 'എണ്ണം', def: 0.6 } });
e('meteors', 'Meteor shower', 'കൊള്ളിമീൻ', `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(); vec4 c = T(uv); vec3 l = vec3(0.); c.rgb *= mix(vec3(1.), vec3(.62,.68,.88), .7*uAmt); mat2 m = rot(-mix(.45,1.1,uB)); vec2 q = m*p;
  for (int i=0;i<9;i++){ float L = float(i), t = uTime*mix(.35,.9,uA)*(.8+.4*hash1(L*3.1))+hash1(L*7.7), n = floor(t), f = fract(t)*1.5; vec2 r = hash2(vec2(n,L*5.+1.)), o = m*((r-vec2(.5,.62))*1.9*h); o.x += (f-.5)*1.7; vec2 d = q-o; float w = .0018+.0022*hash1(L), tl = .35+.45*r.x, x = -d.x/tl, a = sin(sat(f)*PI);
    l += (mix(uColor,vec3(1.),smoothstep(.35,.0,x))*smoothstep(1.,.0,x)*step(0.,x)*smoothstep(w*mix(1.,.3,sat(x))+px(),.0,abs(d.y))*1.8+uColor*.00011/(dot(d,d)+.00004)+vec3(1.)*.00004/(dot(d,d)+.00001))*a; }
  vec2 id; vec2 s = cell(p,11.,vec2(0.),2.,id), r = hash2(id); l += vec3(.9,.95,1.)*step(r.x,.45)*.0016/(dot(s-(r-.5)*.7,s-(r-.5)*.7)+.0011)*smoothstep(.12,.0,length(s-(r-.5)*.7))*(.5+.5*sin(uTime*3.+r.y*30.))*smoothstep(.9,.2,uv.y); return lit(c, l*uAmt*1.4); }`, { color: '#8fc3ff', a: { name: 'Speed', ml: 'വേഗം', def: 0.5 }, b: { name: 'Slant', ml: 'ചരിവ്', def: 0.4 } });
e('fireworks', 'Fireworks', 'വർണ്ണപ്പടക്കം', `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(); vec4 c = T(uv); vec3 l = vec3(0.); c.rgb *= 1.-.42*uAmt;
  for (int i=0;i<4;i++){ float L = float(i), T0 = uTime*mix(.35,.8,uA)+L*.27+.35, n = floor(T0), t = (fract(T0)-.22)/.78; vec2 r = hash2(vec2(n*1.7+L*13.,L)), o = vec2((r.x-.5)*1.7*h.x, -h.y*(.15+.65*r.y)); vec3 g = hsv2rgb(vec3(fract(r.x*3.+L*.29+.05),.86,1.));
    if (t<0.) { float y = mix(h.y,o.y,1.-pow(-t/.283,1.6)), x = p.x-o.x-.008*sin(p.y*30.), d = p.y-y; l += vec3(1.,.78,.45)*smoothstep(.0045,.0,abs(x))*smoothstep(.16,.0,d)*step(0.,d)*1.5; continue; }
    vec2 d = p-o-vec2(0.,.17*t*t); float q = length(d), a = atan(d.y,d.x), fd = pow(1.-t,1.3), R0 = mix(.32,.54,hash1(n+L*3.)); l += g*(.010*exp(-t*13.)/(q*q+.004)+.13*exp(-t*4.)*exp(-q*2.5)); if (q>R0*1.12+.07) continue;
    for (int k=0;k<3;k++){ float K = float(k), m = 26.-K*7., j = floor(a/TAU*m+.5), v = hash(vec2(mod(j,m),n+K*17.+L*5.)), b = a-(j+(v-.5)*.7)/m*TAU, R = R0*(1.-exp(-t*4.2))*(1.-.27*K)*(.80+.32*v), x = q*sin(b), y = q*cos(b), tl = R*.55*fd+.004;
      float z = length(vec2(x,y-R)); l += (g*smoothstep(.0055,.0,abs(x))*smoothstep(R-tl,R,y)*step(y,R)*2.1+mix(g,vec3(1.),.3)*.00007/(z*z+.000018))*fd*(.72+.28*sin(t*70.+v*40.)); } }
  return lit(c, l*uAmt*1.5); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.5 } });
e('glitter', 'Glitter', 'തിളക്കപ്പൊടി', `
vec4 fx(vec2 uv){ vec2 p = P(uv), id; vec4 c = T(uv); vec3 l = vec3(0.); float n = noise(p*vec2(2.6,1.6)+vec2(uTime*.12,-uTime*.45));
  for (int i=0;i<6;i++){ float L = float(i), s = mix(42.,10.,L/5.); vec2 f = cell(p+vec2(.012*sin(p.y*9.+uTime+L),0.), s, vec2(.02,.10+.02*L)*s, L, id), r = hash2(id); f -= (r-.5)*.62; float b = pow(max(0.,sin(uTime*(2.5+4.*r.x)+r.y*50.)),6.), d = length(f), R = mix(.14,.20,r.y); if (r.x>mix(.25,.95,uA)*smoothstep(.12,.7,n+.12*L*.5)*1.25) continue;
    l += mix(uColor,vec3(1.),.35*r.y)*(smoothstep(R,R*.3,d)*(.28+2.2*b)+b*.0075/(abs(f.x*f.y)*9.+.012)*smoothstep(.42,.05,d)*step(2.5,L)); }
  return lit(c, l*uAmt*1.2); }`, { color: '#ffc648', a: { name: 'How many', ml: 'എണ്ണം', def: 0.6 } });
e('smoke', 'Colour smoke', 'വർണ്ണപ്പുക', `
vec4 fx(vec2 uv){ vec2 p = P(uv); float t = uTime*.35; vec2 q = p*vec2(1.7,1.2)+vec2(0.,t*1.6), w = vec2(noise(q*1.4+vec2(t,0.)),noise(q*1.4+vec2(5.,-t)))-.5; float a = noise(q*2.+w*2.6)*.55+noise(q*4.6+w*3.8+3.)*.3+noise(q*10.+w*5.)*.15; float e = smoothstep(.95,.10,abs(abs(p.x)/hs().x-1.05))*.65+smoothstep(.35,1.1,uv.y)*.75; float k = smoothstep(.35,.85,a*.85+e*.42)*mix(.7,1.25,uA)*uAmt;
  vec3 h = rgb2hsv(uColor), g = mix(uColor, hsv2rgb(vec3(fract(h.x+.84),h.y*.95,h.z)), smoothstep(-.35,.35,p.x+w.x*.8)); vec4 c = put(T(uv), g*(.55+.75*a), k*.92); return lit(c, g*k*a*.45); }`, { color: '#ff3f8e', a: { name: 'Thick', ml: 'കനം', def: 0.5 } });
e('butterflies', 'Butterflies', 'പൂമ്പാറ്റകൾ', `
vec4 fx(vec2 uv){ vec2 p = P(uv), id; vec4 c = T(uv);
  for (int i=0;i<4;i++){ float L = float(i), s = mix(4.8,2.0,L/3.); vec2 f = cell(p, s, vec2(.10*(mod(L,2.)*2.-1.),-.07)*s, L, id), r = hash2(id); if (r.x>mix(.25,.95,uA)) continue; float t = uTime*(.8+.5*r.y)+r.x*40., R = mix(.26,.36,r.y); vec2 v = vec2(cos(t*1.3)*.26+cos(t*2.7)*.14,-.22+.16*sin(t*1.9)); f -= vec2(sin(t*1.3)*.16+sin(t*2.7)*.04,cos(t*1.1)*.13); f = rot(-atan(v.x,-v.y)*.8)*f/R; float w = .18+.82*abs(cos(t*7.5)), e = s*px()/R*1.4; vec2 q = vec2(abs(f.x)/w,f.y);
    vec2 a = rot(.62)*(q-vec2(.40,-.22)), b = rot(-.55)*(q-vec2(.28,.27)); float d = min(length(a/vec2(.42,.27))-1., length(b/vec2(.29,.22))-1.)*.27, m = smoothstep(e,-e,d); vec3 h = hsv2rgb(vec3(fract(rgb2hsv(uColor).x+(floor(r.y*3.)-1.)*.13+1.),.82,1.)); vec3 g = mix(h, h*.62, smoothstep(.1,.75,length(q))); g = mix(g, vec3(.06,.04,.05), smoothstep(-.075,-.035,d)); g = mix(g, vec3(1.), smoothstep(.045,.02,length(q-vec2(.62,-.46)))+smoothstep(.04,.02,length(q-vec2(.70,-.28)))); g *= .72+.35*w;
    c = put(c, g, m*uAmt*1.2); c = put(c, vec3(.08,.05,.05), smoothstep(e,-e,box(f,vec2(.012,.24))-.025)*uAmt*1.2); }
  return c; }`, { color: '#ff9a1f', a: { name: 'How many', ml: 'എണ്ണം', def: 0.35 } });
e('balloons', 'Balloons', 'ബലൂണുകൾ', `
vec4 fx(vec2 uv){ vec2 p = P(uv), id; vec4 c = T(uv);
  for (int i=0;i<4;i++){ float L = float(i), s = mix(3.9,1.75,L/3.); vec2 f = cell(p, s, vec2(.0,-(.13+.03*L)*s), L, id), r = hash2(id); if (r.x>mix(.3,.95,uA)) continue; float t = uTime*(.9+.4*r.y)+r.x*40.; f -= vec2((r.y-.5)*.36+.03*sin(t),-.14); f = rot(.07*sin(t+1.))*f/.26; float e = s*px()/.26*1.4; vec3 h = hsv2rgb(vec3(floor(hash(id+3.)*8.)/8.,.78,.97));
    float y = f.y-1.18, st = abs(f.x-.09*sin(y*3.2+t*1.5)*smoothstep(0.,.5,y)); c = put(c, vec3(.92), smoothstep(.018+e,.012,st)*step(0.,y)*step(y,1.05)*.75*uAmt); vec2 q = f; q.x *= 1.+.16*smoothstep(-.2,1.1,f.y); float d = min(length(q*vec2(1.06,.90))-1., max(abs(f.x)-(f.y-1.05)*.75, abs(f.y-1.14)-.07));
    float n = length(f-vec2(-.34,-.40)); vec3 g = h*(1.10-.55*smoothstep(.2,1.45,n)); g += h*.35*smoothstep(.75,1.05,length(q))*smoothstep(-.2,.9,f.x+f.y); g = mix(g, vec3(1.), .85*smoothstep(.24,.05,length((rot(.6)*(f-vec2(-.42,-.46)))*vec2(1.,1.9)))); c = put(c, g, smoothstep(e,-e,d)*uAmt*1.2); }
  return c; }`, { a: { name: 'How many', ml: 'എണ്ണം', def: 0.4 } });
e('music-notes', 'Music notes', 'സ്വരങ്ങൾ', `
float note(vec2 p, float two){ vec2 q = rot(-.42)*(p-vec2(-.18,.36)); float d = length(q*vec2(1.,1.45))-.17; d = min(d, box(p-vec2(-.025,-.03),vec2(.022,.40))); if (two>.5) { q = rot(-.42)*(p-vec2(.34,.28)); d = min(d, length(q*vec2(1.,1.45))-.17); d = min(d, box(p-vec2(.495,-.11),vec2(.022,.40))); vec2 b = p-vec2(.235,-.44); b.y += b.x*.155; return min(d, box(b,vec2(.28,.055))); }
  vec2 f = p-vec2(-.02,-.42); float x = .24*sin(sat(f.y/.42)*2.6); return min(d, max(abs(f.x-x*.9)-.075*(1.-f.y/.5), max(-f.y,f.y-.42))); }
vec4 fx(vec2 uv){ vec2 p = P(uv), id; vec4 c = T(uv); float h = rgb2hsv(uColor).x;
  for (int i=0;i<4;i++){ float L = float(i), s = mix(5.6,2.6,L/3.); vec2 f = cell(p, s, vec2(.03*s,-(.17+.04*L)*s), L, id), r = hash2(id); if (r.x>mix(.3,.95,uA)) continue; float t = uTime*(1.6+r.y)+r.x*40.; f -= vec2((r.y-.5)*.3+.09*sin(t),(r.x-.5)*.16); f = rot(.26*sin(t+1.2))*f/.40/(1.+.10*pow(abs(sin(t*2.)),4.)); float e = s*px()/.40*1.5, d = note(f+vec2(r.y>.5?.16:0.,0.), step(.5,r.y)); vec3 g = hsv2rgb(vec3(fract(h+r.x*.4+L*.12),.80,1.)); c.rgb *= 1.-.35*uAmt*smoothstep(.16,.0,d-.02); c = lit(c, g*exp(-max(d,0.)*11.)*.6*uAmt*smoothstep(.45,.0,d)); c = put(c, mix(g,vec3(1.),.22), smoothstep(e,-e,d)*uAmt*1.25); }
  return c; }`, { color: '#ff5fb0', a: { name: 'How many', ml: 'എണ്ണം', def: 0.6 } });

cat = 'art';
e('oil', 'Oil paint', 'എണ്ണച്ചായം', `
vec4 fx(vec2 uv){ vec2 p = P(uv), s = mix(.005,.014,uA)*min(uRes.x,uRes.y)/uRes; vec4 c = T(uv); vec3 o = vec3(0.); float w = 0.; // the calmest of four corners wins, which paints flat strokes with sharp edges
  for (int k=0;k<4;k++){ vec2 q = vec2(k<2?-1.:1., mod(float(k),2.)*2.-1.)*s; vec3 a = T(uv+q*vec2(1.,.25)).rgb, b = T(uv+q*vec2(.3,1.)).rgb, d = T(uv+q*vec2(.85,.8)).rgb, m = (c.rgb+a+b+d)*.25, v = (c.rgb*c.rgb+a*a+b*b+d*d)*.25-m*m; float g = 1./(.0004+sqr(max(dot(v,vec3(1.)),0.)*50.)); o += m*g; w += g; }
  o /= w; float l = luma(o), t = smoothstep(.42,.58,noise(p*5.+l*3.)), z = mix(170.,85.,uA); vec2 r = rot(.75)*p*vec2(z,z*.16), q2 = rot(-.55)*p*vec2(z,z*.16), sh = vec2(.45,.06); float n = mix(noise(r), noise(q2), t)-.5, n2 = mix(noise(r+sh), noise(q2+sh), t)-.5; vec3 u = mix(vec3(l), o, 1.3); u += ((n-n2)*.30+n*.10)*c.a*(.30+l); u += (l-luma(B(uv).rgb))*.5; return vec4(mix(c.rgb, clamp(u,0.,1.), sat(uAmt*1.25)), c.a); }`, { blur: 0.008, a: { name: 'Brush', ml: 'ബ്രഷ്', def: 0.5 } });
e('pencil', 'Pencil sketch', 'പെൻസിൽ ചിത്രം', `
vec4 fx(vec2 uv){ vec2 p = P(uv); float f = floor(uTime*6.); vec2 j = (vec2(noise(p*14.+f*3.7),noise(p*14.-f*2.9+7.))-.5)*.0045*min(uRes.x,uRes.y)/uRes; vec4 c = T(uv), a = T(uv+j); float l = luma(un(a)), b = luma(un(B(uv+j))); float k = smoothstep(.60,.985,(l+.02)/(b+.02)); float g = noise(p*260.)*.6+noise(p*120.)*.4;
  vec2 h = rot(.72)*p, v = rot(-.55)*p; float s1 = .5+.5*sin(h.y*430.+3.*noise(h*vec2(6.,40.))), s2 = .5+.5*sin(v.y*400.+3.*noise(v*vec2(6.,40.))); float d = smoothstep(.72,.15,l)*s1*.62+smoothstep(.36,.05,l)*s2*.50; float o = k*(1.-d*(.55+.75*g)); o *= .97-.06*g;
  vec3 u = mix(vec3(.17,.17,.20), vec3(.985,.975,.95), sat(o)); return vec4(mix(c.rgb, mix(u, u*mix(vec3(1.),un(a)*.7+.45,.85), uA)*c.a, sat(uAmt*1.25)), c.a); }`, { blur: 0.008, a: { name: 'Colour', ml: 'നിറം', def: 0 } });
e('cartoon', 'Cartoon', 'കാർട്ടൂൺ', `
vec4 fx(vec2 uv){ vec4 c = T(uv), b = B(uv); vec2 s = .0022*min(uRes.x,uRes.y)/uRes; vec3 m = un((c*2.+T(uv+s)+T(uv-s)+T(uv+vec2(s.x,-s.y))+T(uv+vec2(-s.x,s.y)))/6.), h = rgb2hsv(m); float n = 5., v = h.z*n, q = (floor(v)+smoothstep(.42,.58,fract(v)))/n; vec3 u = hsv2rgb(vec3(h.x, sat(h.y*1.35), sat(q*1.08+.04)));
  float l = luma(m), k = smoothstep(mix(.70,.90,uA), mix(.88,.985,uA), (l+.05)/(luma(un(b))+.05)); u *= mix(.06, 1., k); return vec4(mix(c.rgb, u*c.a, sat(uAmt*1.25)), c.a); }`, { blur: 0.007, a: { name: 'Ink', ml: 'മഷി', def: 0.45 } });
e('watercolour', 'Watercolour', 'ജലച്ചായം', `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(); vec2 w = (vec2(noise(p*9.+uTime*.12),noise(p*9.+31.-uTime*.1))-.5)*.030+(vec2(noise(p*27.),noise(p*27.+9.))-.5)*.013; vec2 q = U(p+w); vec4 c = T(uv); vec3 b = un(B(q)), s = un(T(q)), u = mix(b, s, .42); float l = luma(u), e = abs(luma(s)-luma(b)); vec3 g = rgb2hsv(u); u = hsv2rgb(vec3(g.x, sat(g.y*1.15), pow(g.z,.72)));
  float t = floor(l*6.)/6., f = abs(fract(l*6.)-.5)*2.; u = mix(u, u*(.86+t*.2), .7); u *= 1.-.16*smoothstep(.75,1.,f)-e*1.1; float gr = noise(p*min(170.,.35/px()))*.55+noise(p*min(70.,.2/px()))*.45; u = mix(u, vec3(1.), .13+.15*smoothstep(.25,.95,gr)*(1.-l*.6)); float d = min(h.x-abs(p.x),h.y-abs(p.y))+.055*(noise(p*7.)-.5)+.02*(noise(p*22.)-.5); u = mix(vec3(.985,.975,.955)*(.96+.05*gr), u, smoothstep(.012,.040,d)); return vec4(mix(c.rgb, u*c.a, sat(uAmt*1.2)), c.a); }`, { blur: 0.013 });
e('posterize', 'Posterize', 'പോസ്റ്റർ', `
vec4 fx(vec2 uv){ vec4 c = T(uv); vec3 u = mix(un(c), un(B(uv)), .35); float n = floor(mix(7.,2.,uA)+.5); u = (u-.5)*1.15+.5; vec3 v = u*n, q = (floor(v)+smoothstep(.44,.56,fract(v)))/n; q = mix(vec3(luma(q)), q, 1.3); return vec4(mix(c.rgb, clamp(q,0.,1.)*c.a, sat(uAmt*1.25)), c.a); }`, { blur: 0.004, a: { name: 'Fewer colours', ml: 'കുറഞ്ഞ നിറം', def: 0.6 } });
e('comic', 'Comic book', 'ചിത്രകഥ', `
vec4 fx(vec2 uv){ vec4 c = T(uv); vec3 m = mix(un(c), un(B(uv)), .4), h = rgb2hsv(m); float l = luma(m), n = mix(105.,48.,uA), w = n*px(); vec2 q = rot(.6)*P(uv)*n, f = fract(q)-.5; float v = floor(h.z*3.+.62)/3.; vec3 u = hsv2rgb(vec3(floor(h.x*14.+.5)/14., h.y<.16 ? h.y*.5 : min(1.,h.y*1.55), min(1.,v*1.1+.10)));
  float r = sqrt(sat((.66-l)*1.5))*.62; u = mix(u, u*vec3(.55,.42,.62), smoothstep(r+w,r-w,length(f))*step(.04,r)); float k = smoothstep(.74,.93,(luma(un(c))+.05)/(luma(un(B(uv)))+.05)); k *= smoothstep(.07,.13,l); return vec4(mix(c.rgb, mix(vec3(.05,.03,.09),u,k)*c.a, sat(uAmt*1.25)), c.a); }`, { blur: 0.006, a: { name: 'Dots', ml: 'പുള്ളി', def: 0.4 } });
e('pop-art', 'Pop art', 'പോപ്പ് ആർട്ട്', PANEL + `
vec4 fx(vec2 uv){ vec2 n = vec2(2.), q, i = grid(uv,n,q); float s = i.x+i.y*2., t = floor(uTime*mix(0.,3.,uA)); vec4 c = T(fit(q,n,1.08)); float l = luma(un(c)); vec2 g = rot(.785)*P(uv)*64.; float r = length(fract(g)-.5), o = fract(s*.25+t*.25+.03); l += (.5-r)*.16; vec3 a = hsv2rgb(vec3(fract(o+.62),.92,.42)), b = hsv2rgb(vec3(fract(o+.30),.90,.95)), d = hsv2rgb(vec3(o,.75,1.)), h = hsv2rgb(vec3(fract(o+.12),.22,1.)); vec3 u = l<.25 ? a : l<.50 ? b : l<.76 ? d : h; return mix(T(uv), pm(u, c.a), smoothstep(0.,.5,uAmt)); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.35 } });
e('duotone', 'Two-tone wave', 'ഇരുനിറം', `
vec4 fx(vec2 uv){ vec4 c = T(uv); float l = luma(un(c)); l = mix(l, l*l*(3.-2.*l), .7); vec3 h = rgb2hsv(uColor); float o = .5+.5*sin((uv.x*.6+uv.y)*2.6-uTime*mix(.4,3.,uA)); vec3 a = hsv2rgb(vec3(fract(h.x+.55+.10*o),.88,.30)), b = hsv2rgb(vec3(fract(h.x+.17*o),h.y*.92,h.z)); vec3 u = mix(a, b, smoothstep(.08,.80,l)); u = mix(u, vec3(1.,.98,.92), smoothstep(.78,1.,l)*.85); return vec4(mix(c.rgb, u*c.a, sat(uAmt*1.2)), c.a); }`, { color: '#ff8a3d', a: { name: 'Speed', ml: 'വേഗം', def: 0.35 } });
e('emboss', 'Emboss', 'ശിൽപം', `
vec4 fx(vec2 uv){ float a = uA*TAU+.4*sin(uTime*.9); vec2 s = vec2(cos(a),sin(a))*mix(.0018,.0050,uB)*min(uRes.x,uRes.y)/uRes; vec4 c = T(uv); vec3 d = (T(uv-s).rgb-T(uv+s).rgb)*1.9+(T(uv-s*.4).rgb-T(uv+s*.4).rgb)*1.2; float e = luma(d); vec3 u = uColor*(.62+e*1.5)+max(0.,e-.18)*1.2; u *= .88+.24*luma(B(uv).rgb); return vec4(mix(c.rgb, clamp(u,0.,1.)*c.a, sat(uAmt*1.25)), c.a); }`, { blur: 0.02, color: '#b9b2a6', a: { name: 'Light from', ml: 'വെളിച്ചദിശ', def: 0.63 }, b: { name: 'Depth', ml: 'ആഴം', def: 0.45 } });
e('thermal', 'Heat camera', 'ചൂട് ക്യാമറ', `
vec4 fx(vec2 uv){ vec4 c = T(uv); float l = luma(mix(un(c),un(B(uv)),.6)); l = sat(l*1.12+.03*(noise(P(uv)*5.+uTime*.7)-.5)); vec3 u = mix(vec3(.02,.01,.18), vec3(.25,.03,.62), smoothstep(.0,.22,l)); u = mix(u, vec3(.88,.08,.42), smoothstep(.20,.45,l)); u = mix(u, vec3(1.,.45,.05), smoothstep(.42,.64,l)); u = mix(u, vec3(1.,.90,.20), smoothstep(.62,.82,l)); u = mix(u, vec3(1.,1.,.88), smoothstep(.82,1.,l)); return vec4(mix(c.rgb, u*c.a, sat(uAmt*1.25)), c.a); }`, { blur: 0.008 });
e('night-vision', 'Night vision', 'രാക്കാഴ്ച', `
vec4 fx(vec2 uv){ vec4 c = T(uv); vec3 b = B(uv).rgb; vec2 p = P(uv); float f = floor(uTime*24.), l = luma(c.rgb); l = pow(l,.62)*.85+max(luma(b)-.45,0.)*1.3; l += (hash(floor(p*330.)+f*1.7)-.5)*.24; l *= .86+.14*sin(uv.y*min(300.,uRes.y/3.)*TAU); float r = length(p/mix(vec2(1.),hs()*2.,.5)); vec3 u = mix(uColor*.10, uColor, sat(l))+vec3(.75,1.,.75)*max(0.,l-.82)*1.2; u *= smoothstep(mix(.62,.50,uA),mix(.60,.42,uA)*.92,r)*(1.-.45*r); float m = min(abs(p.x),abs(p.y)); u += uColor*.35*smoothstep(.0035,.0015,m)*step(.05,length(p))*step(length(p),.16); return vec4(mix(c.rgb, u*c.a, sat(uAmt*1.25)), c.a); }`, { blur: 0.012, color: '#58ff6a', a: { name: 'Scope', ml: 'വൃത്തം', def: 0.4 } });
e('x-ray', 'X-ray', 'എക്സ്-റേ', `
vec4 fx(vec2 uv){ vec4 c = T(uv); float l = luma(un(c)), b = luma(un(B(uv))), e = abs(l-b); float v = 1.-l; v = v*v*.62+(1.-b)*.10+e*3.0; vec3 u = mix(vec3(.01,.03,.07), mix(uColor,vec3(1.),.35), smoothstep(.02,1.05,v)); u *= .96+.05*sin(uTime*37.); u += uColor*.16*exp(-sqr((fract(uv.y-uTime*.18)-.5)*16.)); return vec4(mix(c.rgb, u*c.a, sat(uAmt*1.25)), c.a); }`, { blur: 0.012, color: '#8fd4ff' });
e('engraving', 'Engraving', 'കൊത്തുപണി', `
vec4 fx(vec2 uv){ vec4 c = T(uv); vec2 p = P(uv); float l = luma(mix(un(c),un(B(uv)),.5)), n = min(mix(150.,62.,uA),.28/px()); l = smoothstep(.02,.95,l); float y = (p.y+.045*sin(p.x*5.)+l*.028)*n, t = abs(fract(y)-.5)*2., w = n*px()*1.6, k = smoothstep(1.02-l*1.06-w, 1.02-l*1.06+w, 1.-t); float x = (p.x*.8-p.y*.6+l*.02)*n, s = abs(fract(x)-.5)*2.; k *= mix(1., smoothstep(.70-w,.70+w,s*.6+.4+(l-.28)), step(l,.34)); vec3 a = vec3(.95,.93,.84)*(.95+.07*noise(p*110.)); return vec4(mix(c.rgb, mix(uColor, a, sat(k))*c.a, smoothstep(0.,.7,uAmt)), c.a); }`, { blur: 0.004, color: '#16352b', a: { name: 'Line width', ml: 'വരവീതി', def: 0.4 } });
e('stained-glass', 'Stained glass', 'വർണ്ണച്ചില്ല്', `
vec4 fx(vec2 uv){ float s = mix(22.,8.,uA); vec2 p = P(uv)*s, i = floor(p), m = vec2(0.), z = vec2(0.); float b = 9., d = 9.; for (int k=0;k<9;k++){ vec2 g = i+vec2(imod(float(k),3.)-1.,idiv(float(k),3.)-1.), v = g+.12+.76*hash2(g)-p; float q = dot(v,v); if (q<b) { b = q; m = g; z = v; } } for (int k=0;k<9;k++){ vec2 g = i+vec2(imod(float(k),3.)-1.,idiv(float(k),3.)-1.), v = g+.12+.76*hash2(g)-p, e = v-z; if (dot(e,e)>1e-4) d = min(d, dot(.5*(v+z),normalize(e))); }
  vec4 c = T(uv), t = mix(T(U((p+z)/s)), B(U((p+z)/s)), .4); vec3 h = rgb2hsv(un(t)); vec3 u = hsv2rgb(vec3(h.x, sat(h.y*1.5+.06), sat(h.z*1.12+.08)))*(.82+.36*noise(p*1.3+hash(m)*30.)+.10*sin(uTime*1.2+hash(m)*TAU)); u *= 1.12-.35*smoothstep(.2,.0,d); float e = s*px(); u = mix(u, vec3(.055,.05,.06)+.12*smoothstep(.012,.03,d), smoothstep(.055+e,.045,d)); return mix(c, pm(u, c.a), smoothstep(0.,.65,uAmt)); }`, { blur: 0.012, a: { name: 'Size', ml: 'വലിപ്പം', def: 0.4 } });
e('low-poly', 'Paper folds', 'കടലാസ് മടക്ക്', `
vec4 fx(vec2 uv){ float s = mix(26.,8.,uA); vec2 p = P(uv)*s, k = vec2(p.x+p.y*.57735, p.y*1.1547), i = floor(k), f = k-i; float t = step(1.,f.x+f.y); vec2 g = i+(t>.5?vec2(.6667):vec2(.3333)), q = vec2(g.x-g.y*.5, g.y*.866)/s; vec4 c = T(uv); vec3 u = mix(un(T(U(q))), un(B(U(q))), .5); u = mix(vec3(luma(u)), u, 1.22); float h = hash(g*7.1); u *= (t>.5?.90:1.08)+.20*(h-.5)+.06*sin(uTime*1.3+h*TAU); vec3 b = vec3(f, abs(1.-f.x-f.y)); float e = min(b.x,min(b.y,b.z)); if (t>.5) e = min(min(1.-f.x,1.-f.y),b.z); u += .10*smoothstep(.05,.0,e); return mix(c, pm(u, c.a), smoothstep(0.,.65,uAmt)); }`, { blur: 0.01, a: { name: 'Size', ml: 'വലിപ്പം', def: 0.35 } });
e('letters', 'Letter art', 'അക്ഷരചിത്രം', BITS + `
// eight signs from light to heavy, 5 x 5 dots, each in two numbers: its upper three rows and its lower two
float signA(float i){ return i<.5?0.: i<1.5?4096.: i<2.5?128.: i<3.5?14336.: i<4.5?14464.: i<5.5?5092.: i<6.5?11242.: 17983.; }
float signB(float i){ return i<1.5?0.: i<2.5?4.: i<3.5?0.: i<4.5?4.: i<5.5?10.: i<6.5?351.: 1009.; }
vec4 fx(vec2 uv){ float n = mix(74.,30.,uA); vec2 g = vec2(n,n*.72), i = floor(P(uv)*g), f = fract(P(uv)*g); vec4 c = T(uv); vec3 s = un(T(U((i+.5)/g))); float l = luma(s); l = sat(l*1.15+(hash(i+floor(uTime*3.))-.5)*.05); float k = floor(min(l*8.,7.)), b; vec2 q = floor(f*vec2(6.,6.5)); b = q.y*5.+q.x; float on = q.x<5.&&q.y<5. ? (b<14.5 ? bit(signA(k),b) : bit(signB(k),b-15.)) : 0.; vec3 u = mix(vec3(.03,.035,.06), mix(uColor, s*1.25+.12, uB)*(.45+.75*l), on); return mix(c, pm(u, c.a), smoothstep(0.,.6,uAmt)); }`, { color: '#7dffb0', a: { name: 'Size', ml: 'വലിപ്പം', def: 0.35 }, b: { name: 'Picture colour', ml: 'പടത്തിന്റെ നിറം', def: 0.7 } });
e('print', 'Two-ink print', 'രണ്ടു മഷി അച്ചടി', `
vec4 fx(vec2 uv){ vec2 p = P(uv), o = vec2(.006,-.004)*(1.+.25*sin(floor(uTime*3.)*2.1))*uAmt; float n = 84., w = n*px()*.9; vec4 c = T(uv); vec3 a = un(c), b = un(T(U(p+o))); vec2 q = rot(.26)*p*n, r = rot(1.05)*(p+o)*n; float la = smoothstep(.0,.78,luma(a)), lb = smoothstep(.02,.80,b.b*.55+b.g*.45), da = sqrt(1.-la)*.66-.04, db = sqrt(1.-lb)*.76-.03;
  float ka = smoothstep(da+w,da-w,length(fract(q)-.5)), kb = smoothstep(db+w,db-w,length(fract(r)-.5)), g = noise(p*240.)*.6+noise(p*60.)*.4; vec3 h = rgb2hsv(uColor), i2 = hsv2rgb(vec3(fract(h.x+.60),.88,.60)), u = vec3(.975,.955,.91); u *= mix(vec3(1.), uColor, kb*(.80+.25*g)); u *= mix(vec3(1.), i2, ka*(.80+.25*g)); return vec4(mix(c.rgb, u*c.a, smoothstep(0.,.7,uAmt)), c.a); }`, { color: '#ff5a5f' });
e('chalk', 'Chalk board', 'ബ്ലാക്ക്ബോർഡ്', `
vec4 fx(vec2 uv){ vec2 p = P(uv); float f = floor(uTime*7.); vec2 j = (vec2(noise(p*17.+f*3.),noise(p*17.-f*5.))-.5)*.004, s = vec2(.0028)*min(uRes.x,uRes.y)/uRes, q = U(p+j); vec4 c = T(uv), t0 = T(q); vec3 t = un(t0), a = T(q+vec2(s.x,0.)).rgb-T(q-vec2(s.x,0.)).rgb, b = T(q+vec2(0.,s.y)).rgb-T(q-vec2(0.,s.y)).rgb; float e = sqrt(dot(a,a)+dot(b,b)), l = luma(t), n = noise(p*230.+f)*.6+noise(p*95.)*.4;
  float k = smoothstep(.07,.34,e)*smoothstep(.14,.48,n+.14), h = smoothstep(.22,.92,l)*smoothstep(mix(.62,.30,l),mix(.92,.62,l),noise((rot(.8)*p)*vec2(22.,170.))+.10)*(.35+.9*n)*.85; vec3 bd = vec3(.075,.17,.135)*(.80+.40*noise(p*3.)+.14*noise(p*vec2(8.,50.))), ch = mix(vec3(.96), hsv2rgb(vec3(rgb2hsv(t).x,.45*smoothstep(.05,.3,rgb2hsv(t).y),1.)), uA); return vec4(mix(c.rgb, mix(bd, ch, sat(k+h))*c.a, sat(uAmt*1.25)), c.a); }`, { a: { name: 'Colour', ml: 'നിറം', def: 0.75 } });
e('blueprint', 'Blueprint', 'പ്ലാൻ വര', `
vec4 fx(vec2 uv){ vec2 p = P(uv), s = vec2(.0016)*min(uRes.x,uRes.y)/uRes; vec4 c = T(uv); vec3 a = T(uv+vec2(s.x,0.)).rgb-T(uv-vec2(s.x,0.)).rgb, b = T(uv+vec2(0.,s.y)).rgb-T(uv-vec2(0.,s.y)).rgb; float e = smoothstep(.07,.30,sqrt(dot(a,a)+dot(b,b))), w = px()*.8; vec2 g = abs(fract(p*20.+.5)-.5)/20., G = abs(fract(p*4.+.5)-.5)/4.; float k = smoothstep(.0005+w,.0004,min(g.x,g.y))*.20+smoothstep(.0011+w,.0008,min(G.x,G.y))*.26; float l = luma(un(c)), y = fract(uTime*.22)*1.3-.15, sc = exp(-abs(uv.y-y)*60.);
  vec3 u = uColor*(.62+.34*(1.-l)+.10*noise(p*60.)); u = mix(u, vec3(.86,.94,1.), sat(k+e*.95*(.8+.2*noise(p*150.)))); u += vec3(.35,.6,1.)*sc*(.25+e); return vec4(mix(c.rgb, clamp(u,0.,1.)*c.a, sat(uAmt*1.25)), c.a); }`, { color: '#1b4f9e' });
e('cross-stitch', 'Cross stitch', 'തുന്നൽ', `
vec4 fx(vec2 uv){ float n = mix(74.,30.,uA); vec2 q = P(uv)*n, i = floor(q), f = fract(q)-.5; vec4 c = T(uv); vec3 s = un(T(U((i+.5)/n))); s = mix(vec3(luma(s)), s, 1.25); s = floor(s*9.+.5)/9.; vec2 r = vec2(f.x+f.y,f.x-f.y)*.7071; float a = max(abs(r.y)-.20,abs(r.x)-.60), b = max(abs(r.x)-.20,abs(r.y)-.60), w = n*px(); float t1 = 1.-sqr(abs(r.y)/.22)*.45, t2 = 1.-sqr(abs(r.x)/.22)*.45; float th = .90+.16*sin((r.x+r.y*.5)*60.), th2 = .90+.16*sin((r.y+r.x*.5)*60.);
  vec3 u = vec3(.93,.90,.83)*(.80+.16*step(.5,fract(q.x*3.))*step(.5,fract(q.y*3.))); u = mix(u, u*.55, smoothstep(.14,.0,min(a,b)-.02)*.7); u = mix(u, s*t2*th2*.88, smoothstep(w,-w,b)); u *= 1.-.35*smoothstep(.09,.0,a)*step(0.,a); u = mix(u, s*t1*th*1.10, smoothstep(w,-w,a)); return mix(c, pm(u, c.a), smoothstep(0.,.65,uAmt)); }`, { a: { name: 'Size', ml: 'വലിപ്പം', def: 0.35 } });
e('dot-paint', 'Dot painting', 'പുള്ളിച്ചിത്രം', `
vec4 fx(vec2 uv){ float s = mix(64.,24.,uA); vec4 c = T(uv); vec3 u = un(B(uv))*.55+.05; for (int L=0;L<2;L++){ float z = L==0 ? s : s*1.45; vec2 p = P(uv)*z+float(L)*11.3, i = floor(p), f = p-i; for (int k=0;k<4;k++){ vec2 g = vec2(imod(float(k),2.),idiv(float(k),2.))+floor(f-.5), h = hash2(i+g+float(L)*31.), o = g+.5+(h-.5)*.55-f; float d = length(o), r = mix(.36,.56,h.x), w = z*px()*1.2; if (d>r+w) continue; vec3 t = un(T(U((p+o-float(L)*11.3)/z))); t = mix(vec3(luma(t)), t, 1.38)+(h.y-.5)*.17; u = mix(u, t*(1.06-.32*smoothstep(.3,1.,d/r)+.12*(o.x+o.y)/r*-1.), smoothstep(r+w,r-w,d)); } } return mix(c, pm(u, c.a), smoothstep(0.,.65,uAmt)); }`, { blur: 0.01, a: { name: 'Size', ml: 'വലിപ്പം', def: 0.4 } });
e('toy-bricks', 'Toy bricks', 'കളിക്കട്ടകൾ', `
vec4 fx(vec2 uv){ float n = mix(48.,18.,uA); vec2 q = P(uv)*n, i = floor(q), f = fract(q)-.5; vec4 c = T(uv); vec3 s = un(T(U((i+.5)/n))); s = mix(vec3(luma(s)), s, 1.35); s = floor(s*5.+.5)/5.*.94+.03; float r = length(f), w = n*px()*1.3, k = smoothstep(.31+w,.31-w,r); vec3 u = s*(1.-.40*smoothstep(.44,.16,length(f-vec2(.09,.11)))*(1.-k)); u = mix(u, s*(1.02+.30*dot(f,vec2(-.7,-.7))), k); float g = dot(normalize(f+1e-4),vec2(-.7071)); u += (max(g,0.)*.45-max(-g,0.)*.22)*smoothstep(.055,.02,abs(r-.295)); vec2 e = .5-abs(f); u *= 1.-.45*smoothstep(.05,.0,min(.5-f.x,.5-f.y)); u += .20*smoothstep(.05,.0,min(f.x+.5,f.y+.5)); return mix(c, pm(u, c.a), smoothstep(0.,.6,uAmt)); }`, { a: { name: 'Size', ml: 'വലിപ്പം', def: 0.35 } });
e('colour-keep', 'One colour', 'ഒറ്റനിറം', `
vec4 fx(vec2 uv){ vec4 c = T(uv); vec3 u = un(c), h = rgb2hsv(u), k = rgb2hsv(uColor); float d = abs(fract(h.x-k.x+.5)-.5), m = smoothstep(mix(.05,.20,uA)+.05, mix(.05,.20,uA), d)*smoothstep(.12,.34,h.y); float l = luma(u); l = mix(l, l*l*(3.-2.*l), .45); vec3 o = mix(vec3(l)*.94, mix(vec3(l),u,1.25), m); return vec4(mix(c.rgb, clamp(o,0.,1.)*c.a, uAmt), c.a); }`, { color: '#ff2a2a', a: { name: 'Range', ml: 'പരിധി', def: 0.35 }, amt: 1 });
e('negative', 'Negative wave', 'നെഗറ്റീവ്', `
vec4 fx(vec2 uv){ vec4 c = T(uv); vec2 p = P(uv); float t = uTime*mix(.25,1.3,uA), r = length(p), R = length(hs()), n = floor(t), x = fract(t)*(R+.14)-.05, s = mod(n,2.), d = r-x+.012*sin(atan(p.y,p.x)*9.+uTime*5.), k = mix(smoothstep(.012,-.012,d), smoothstep(-.012,.012,d), s); vec3 u = un(c), i = (1.-u)*vec3(1.05,.98,.90); u = mix(u, i, k*sat(uAmt*1.1)); c.rgb = mix(c.rgb, u*c.a, step(.001,uAmt)); return lit(c, vec3(.5,.8,1.)*exp(-abs(d)*38.)*1.5*uAmt); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.35 } });

/** Lines and arcs, and big hand-drawn figures 1 to 3 for the countdown. */
const LINES = `
float seg(vec2 p, vec2 a, vec2 b){ vec2 q = p-a, d = b-a; return length(q-d*sat(dot(q,d)/max(dot(d,d),1e-6))); }
float arc(vec2 p, float r, float m, float w){ p = vec2(p.x*cos(m)+p.y*sin(m), abs(p.y*cos(m)-p.x*sin(m))); return atan(p.y,p.x)<w ? abs(length(p)-r) : length(p-r*vec2(cos(w),sin(w))); } // m = middle angle, w = half width
`;
/** Gold that goes from dark to shiny with t. */
const GOLD = `vec3 gold(float t){ return mix(mix(vec3(.38,.20,.04),vec3(.90,.64,.20),smoothstep(0.,.55,t)), vec3(1.,.95,.74), smoothstep(.55,1.,t)); }
`;
const SIZE = { name: 'Size', ml: 'വലിപ്പം', def: 0.4 };

cat = 'frame';
e('letterbox', 'Cinema bars', 'സിനിമാ ബാർ', `
vec4 fx(vec2 uv){ float k = smoothstep(0.,.25,uAmt), o = smoothstep(0.,.16,uProg)*smoothstep(1.,.84,uProg), s = mix(.07,.24,uA)*min(1.,uAmt*1.25), b = mix(.5,s,o)*k, y = min(uv.y,1.-uv.y), z = 1.-.05*k*o; vec4 c = T((uv-.5)*z+.5); c.rgb *= smoothstep(b-2./uRes.y, b, y)*(1.-.35*k*smoothstep(.03,.0,y-b)); return c; }`, { a: { name: 'Bar height', ml: 'ബാർ ഉയരം', def: 0.35 } });
e('viewfinder', 'Viewfinder', 'വ്യൂഫൈൻഡർ', DIGITS + `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs()-.055, a = abs(p); float e = px(), k = min(1.,uAmt*1.25), l = 0., t = uTime; vec4 c = T(uv); c.rgb *= 1.-.25*k*smoothstep(.3,1.1,length(p/hs()));
  float d = max(a.x-h.x,a.y-h.y); l = smoothstep(.0045,.0045-e*1.5,abs(d))*step(.0,step(d,.0046)*(a.x+a.y-(h.x+h.y-.13))); vec2 g = abs(a-hs()/3.); l += .22*smoothstep(e*1.2,0.,min(g.x,g.y));
  vec2 o = vec2(.10*sin(t*.63),.13*cos(t*.47)*hs().y), q = abs(p-o); float r = .115+.03*exp(-fract(t*.5)*7.), f = max(q.x,q.y)-r; l += smoothstep(.0035,.0035-e*1.5,abs(f))*step(r-.045,min(q.x,q.y));
  vec2 v = p-vec2(h.x-.075,-h.y+.055), w = abs(v); l += smoothstep(e,-e,abs(max(w.x-.034,w.y-.017))-.002)+smoothstep(e,-e,max(abs(v.x-.040)-.004,w.y-.008))+smoothstep(e,-e,max(w.y-.010,max(v.x-.026+.05*fract(floor(t*.4)*.31),-v.x-.028)))*.8; l += counter(p, vec2(-h.x+.085,-h.y+.044), .0052, t);
  for (int i=0;i<2;i++){ float y = p.y-h.y+.050+float(i)*.024, x = (p.x+h.x-.045)/.013, m = 5.+13.*noise(vec2(t*7.,float(i)*9.))*(.6+.4*sin(t*5.)); l += step(0.,x)*step(floor(x),m)*step(x,18.)*step(.25,fract(x))*smoothstep(e,-e,abs(y)-.007)*.85; }
  c = put(c, vec3(1.), sat(l)*k*.95); return put(c, vec3(1.,.12,.10), smoothstep(e,-e,length(p-vec2(-h.x+.053,-h.y+.057))-.014)*step(fract(t),.6)*k); }`);
e('countdown', 'Film countdown', 'ഫിലിം കൗണ്ട്ഡൗൺ', LINES + `
float num(vec2 p, float n){ if (n<1.5) return min(seg(p,vec2(.04,-.42),vec2(.04,.42)),min(seg(p,vec2(.04,-.42),vec2(-.14,-.26)),seg(p,vec2(-.13,.42),vec2(.21,.42)))); if (n<2.5) return min(min(arc(p-vec2(0.,-.19),.23,-1.18,1.79),seg(p,vec2(.188,-.058),vec2(-.24,.42))),seg(p,vec2(-.24,.42),vec2(.26,.42))); return min(arc(p-vec2(0.,-.21),.21,-.52,2.09),arc(p-vec2(0.,.20),.225,.52,2.09)); }
vec4 fx(vec2 uv){ float f = floor(uTime*12.), t = uTime*mix(.6,1.8,uA), n = 3.-mod(floor(t),3.), s = fract(t); vec2 j = (hash2(vec2(f,3.))-.5)*.006, p = P(uv)+j; vec4 c = T(uv+(U(j)-.5)*uAmt); float k = smoothstep(0.,.75,uAmt), l = luma(un(c)), e = px()*1.3, r = length(p), a = fract(atan(p.x,-p.y)/TAU+1.);
  vec3 u = mix(vec3(.80,.77,.68)*(.35+.75*l), un(c), .30); u *= a<s ? .52 : 1.02; float w = smoothstep(.0035+e,.0035-e,min(abs(p.x),abs(p.y))); w = max(w, smoothstep(.0055+e,.0055-e,min(abs(r-.40),abs(r-.345)))); u = mix(u, vec3(.10,.09,.08), w*.85); float d = num(p/.46,n)*.46; u = mix(u, vec3(.93,.90,.82), smoothstep(.050+e,.050-e,d)); u = mix(u, vec3(.06,.05,.05), smoothstep(.037+e,.037-e,d));
  float x = hash1(f*1.3)-.5; u += .25*smoothstep(.0022,.0,abs(p.x-x+.01*sin(p.y*3.)))*step(.5,hash1(f+9.)); u *= .93+.09*hash1(f*2.1); u += (hash(floor(P(uv)*300.)+f)-.5)*.07; return vec4(mix(c.rgb, clamp(u,0.,1.)*c.a, k), c.a); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.33 } });
e('film-strip', 'Film strip', 'ഫിലിം സ്ട്രിപ്പ്', `
vec4 fx(vec2 uv){ bool v = asp()<1.; vec2 p = P(uv), h = hs(); if (!v) { p = p.yx; h = h.yx; } float k = smoothstep(0.,.45,uAmt), w = mix(.07,.13,uA)*k, z = (h.x-w)/h.x, f = floor(uTime*14.), e = px()*1.3, g = .022*k; p.y += (.006*sin(uTime*3.1)+.007*(hash1(f)-.5))*k; float H = h.y*z*2.+g*2., y = p.y+.06*sin(uTime*.5)*k, i = floor(y/H+.5); vec2 q = vec2(p.x,y-i*H); vec2 s = q/z; if (!v) s = s.yx; vec4 c = T(U(s)), b = T(uv);
  float d = box(q,vec2(h.x*z,h.y*z)-.02*k)-.02*k, a = max(c.a,b.a); vec3 u = vec3(.055,.045,.042); float t = p.y+uTime*.16, x = abs(p.x)-h.x+w*.5; vec2 o = vec2(x,(fract(t/.066)-.5)*.066); float hl = box(o,vec2(w*.21,.0155)-.006)-.006; u = mix(u, vec3(.93,.90,.84), smoothstep(e,-e,hl)); u = mix(u, vec3(.95,.55,.16), smoothstep(e,-e,max(abs(abs(p.x)-h.x+w*.92)-.0022,abs(fract(t/.264)-.5)*.264-.03))*.9);
  vec4 r = vec4(u*b.a, b.a); return mix(b, mix(r, c, smoothstep(e,-e,d)), step(.001,uAmt)); }`, { a: SIZE });
e('rounded-frame', 'Rounded frame', 'ഉരുണ്ട ഫ്രെയിം', `
vec4 fx(vec2 uv){ float k = min(1.,uAmt*1.25), e = px(); vec2 p = P(uv), h = hs()-mix(.018,.10,uA)*k; float r = mix(.01,.30,uB)*k, d = box(p,h-r)-r; vec4 c = T(uv); c.rgb *= 1.-.22*k*smoothstep(-.035,.0,d); vec3 g = uColor*(1.-.10*(uv.y-.5)); c = put(c, g, smoothstep(-e,e,d)*step(.001,k)); return put(c, g*.80, smoothstep(.0022+e,.0022-e,abs(d-.014*k))*step(.001,k)); }`, { color: '#fff4e3', a: SIZE, b: { name: 'Round', ml: 'മൂല വളവ്', def: 0.35 } });
e('torn-paper', 'Torn paper', 'കീറിയ കടലാസ്', `
vec4 fx(vec2 uv){ float k = min(1.,uAmt*1.25), e = px()*1.5; vec2 p = P(uv), h = hs()-mix(.035,.13,uA)*k; float b = noise(p*7.+3.)-.5, m = noise(p*23.)-.5, s = noise(p*90.)-.5, d = max(abs(p.x)-h.x,abs(p.y)-h.y), n = (b*.055+m*.022+s*.007)*k, w = (.018+.026*noise(p*11.+9.))*k; vec4 c = T(uv); vec2 q = p-vec2(.006,.012); float ds = max(abs(q.x)-h.x,abs(q.y)-h.y)+(b*.055+m*.022)*k-w;
  vec3 card = uColor*(.93+.07*noise(p*vec2(160.,40.)))*(1.-.45*smoothstep(.035,-.01,ds)), pap = vec3(.97,.955,.925)*(.86+.18*noise(p*130.)+.10*smoothstep(.0,.02,d+n)); float in1 = d+n, o = d+n+s*.006*k-w; c.rgb *= 1.-.28*k*smoothstep(-.012,.0,in1); c = put(c, pap, smoothstep(-e,e,in1)*step(.001,k)); return put(c, card, smoothstep(-e,e,o)*step(.001,k)); }`, { color: '#2f6f73', a: SIZE });
e('instant-photo', 'Instant photo', 'ഇൻസ്റ്റന്റ് ഫോട്ടോ', `
vec4 fx(vec2 uv){ vec2 h = hs(), p = P(uv); float k = smoothstep(0.,.6,uAmt), S = min(h.x/.5,h.y/.62)*mix(.86,1.14,uA), e = px()*1.2; p = rot((.055+.018*sin(uTime*.8))*k)*(p-vec2(0.,.008*sin(uTime*1.1))*k)/S; e /= S; vec2 s = vec2(.415,.52), ph = vec2(.375,.415), q = p-vec2(0.,-.065); float d = box(p,s-.012)-.012, i = box(q,ph-.004)-.004, z = max(ph.x/h.x,ph.y/h.y);
  vec4 b = B((uv-.5)*.86+.5), a = T(U(q/z)); b.rgb *= .62*(1.-.6*smoothstep(.09,-.03,box(p-vec2(.012,.028),s-.012)-.012)); float dv = smoothstep(.02,.32,uProg); vec3 u = un(a); u = mix(vec3(luma(u))*.30+vec3(.16,.15,.13), u*vec3(1.05,1.,.90)+vec3(.025,.02,.0), dv); vec3 pap = vec3(.965,.955,.93)*(.97+.03*noise(p*180.))*(1.-.05*p.y);
  vec3 g = mix(pap, clamp(u,0.,1.), smoothstep(e,-e,i)); g *= 1.-.18*smoothstep(.006,.0,abs(i))*step(i,0.); vec4 r = mix(b, vec4(g*b.a,b.a), smoothstep(e,-e,d)); return mix(T(uv), r, k); }`, { blur: 0.03, a: SIZE });
e('neon-frame', 'Neon frame', 'നിയോൺ ഫ്രെയിം', `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs()-mix(.045,.12,uA); float r = .07, d1 = abs(box(p,h-r)-r), d2 = abs(box(p,h-r-.030)-r), a = atan(p.y/h.y,p.x/h.x)/TAU, f = floor(uTime*9.), fl = 1.-.55*step(.93,hash1(f))-.12*sin(uTime*31.)*sin(uTime*7.); vec4 c = T(uv); c.rgb *= 1.-.45*uAmt; vec3 g = hsv2rgb(vec3(fract(rgb2hsv(uColor).x+.44),.80,1.));
  float t = fract(a-uTime*.22), run = pow(t,3.)*1.6, r2 = pow(fract(-a-uTime*.17+.5),3.)*1.3; vec3 l = (uColor*(.0065/(d1+.0035)+.028*exp(-d1*16.)*9.)+vec3(1.)*smoothstep(.006,.001,d1)*1.7)*(.50+run)*fl; l += (g*(.0045/(d2+.0035)+.018*exp(-d2*20.)*9.)+vec3(1.)*smoothstep(.0045,.001,d2)*1.2)*(.40+r2); return lit(c, l*uAmt*1.25); }`, { color: '#ff2fa0', a: SIZE });
e('doodle-frame', 'Doodle frame', 'കുത്തിവര ഫ്രെയിം', LINES + HEART + STAR + `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs()-.055, a = abs(p); float f = floor(uTime*6.), k = min(1.,uAmt*1.25), e = px()*1.3, l = 0.; vec4 c = T(uv);
  for (int i=0;i<2;i++){ float I = float(i), s = f*3.1+I*17.; vec2 q = p+(vec2(noise(p*4.+s),noise(p*4.-s))-.5)*.030+(vec2(noise(p*19.+s),noise(p*19.-s))-.5)*.006; float d = abs(box(q,h-.03-I*.013)-.03); l = max(l, smoothstep(.0036+e,.0036-e,d-.0018*noise(p*30.+s))*smoothstep(.18,.30,noise(p*vec2(9.,7.)+I*5.+s*.01)+.12)); }
  vec2 w = (vec2(noise(p*11.+f),noise(p*11.-f))-.5)*.012, z = hs(); float j = .16*(mod(f,2.)-.5); vec2 q = rot(.3+j)*(p+w-vec2(-z.x+.135,-z.y+.145)); float s1 = star(q,.070); q = rot(-.25-j)*(p+w-vec2(z.x-.140,z.y-.150))/.115; float h1 = heart(q)*.115; q = p+w-vec2(z.x-.125,-z.y+.13); float r = length(q), sp = abs(r-mod(atan(q.y,q.x)/TAU+1.+j,1.)*.021-floor((r-mod(atan(q.y,q.x)/TAU+1.+j,1.)*.021)/.021+.5)*.021)+step(.066,r); q = p+w-vec2(-z.x+.14,z.y-.14); float an = mod(atan(q.y,q.x)+j,TAU/7.)-TAU/14., rl = length(q), su = min(abs(rl-.030), max(abs(rl*sin(an)),abs(rl*cos(an)-.056)-.012));
  float g = min(min(abs(s1),abs(h1)),min(sp,su)); l = max(l, smoothstep(.0036+e,.0036-e,g)); float n = .75+.45*noise(p*200.+f); c = put(c, vec3(0.), .35*k*smoothstep(.012,.0,g)); return put(c, uColor, l*n*k); }`, { color: '#ffffff' });
e('stamp', 'Postage stamp', 'തപാൽ സ്റ്റാമ്പ്', `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(), s = h*mix(.93,.80,uA); float k = smoothstep(0.,.6,uAmt), e = px()*1.2; p = rot(-.028*k-.008*sin(uTime*.9)*k)*p; vec2 n = floor(2.*s/.054+.5), t = 2.*s/n, g = (fract((p+s)/t)-.5)*t, a = abs(p); float ct = min(length(vec2(a.x-s.x,g.y)),length(vec2(g.x,a.y-s.y)))-.0145, d = max(max(a.x-s.x,a.y-s.y),-ct); vec2 q = p-vec2(.008,.016), b = abs(q); float sh = max(b.x-s.x,b.y-s.y); vec2 i = s-.045; float di = max(a.x-i.x,a.y-i.y);
  vec4 o = T(uv), c = T(U(p*max(h.x/i.x,h.y/i.y)*mix(1.,.97,k))); float al = o.a; vec3 bg = uColor*(.92+.10*noise(p*vec2(20.,190.))); bg *= 1.-.5*smoothstep(.03,-.015,sh); vec3 u = mix(bg, vec3(.975,.965,.94)*(.97+.03*noise(p*150.)), smoothstep(e,-e,d)); u = mix(u, un(c)*vec3(1.02,1.,.95), smoothstep(e,-e,di));
  vec2 m = p-vec2(s.x*.52,-s.y*.70); float r = length(m), pm1 = min(abs(r-.135),abs(r-.095)); pm1 = min(pm1, abs(fract((m.y+.009*sin(m.x*34.))/.030)-.5)*.030+step(.076,abs(m.y))+step(.17,abs(m.x+.31))); u = mix(u, vec3(.10,.10,.16), smoothstep(.0042+e,.0042-e,pm1)*step(d,0.)*(.35+.6*noise(p*60.))*.85); return mix(o, pm(u, al), k); }`, { color: '#b98a5a', a: SIZE });
e('brush-frame', 'Brush frame', 'ബ്രഷ് ഫ്രെയിം', `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(), q = rot(-.10)*p; float k = smoothstep(0.,.7,uAmt), n = 7., H = h.y*2.05*.90/n, y = q.y+h.y*.90+.010*sin(q.x*5.), i = clamp(floor(y/H),0.,n-1.), f = y/H-i, s = mod(i,2.)*2.-1., r = hash1(i*3.7+2.), E = h.x*mix(1.06,.80,uA)*(1.-.16*r), br = noise(vec2(q.y*150.,i*7.))*.6+noise(vec2(q.y*52.,i*3.+4.))*.4, x = q.x*s-(hash1(i+8.)-.5)*.05;
  float m = E-abs(x)-(br-.35)*mix(.05,.24,smoothstep(-.2,1.,x/E)); m = min(m, h.y*.90-abs(q.y)+(noise(vec2(q.x*9.,i))-.5)*.05+.02); float dry = noise(vec2(q.x*5.,q.y*170.))*.6+noise(vec2(q.x*14.,q.y*90.))*.4; float a = smoothstep(0.,.014,m)*smoothstep(-.02,.10,m*.9+(dry-.42)*.35+.02); a *= 1.-.55*smoothstep(.10,.0,min(f,1.-f))*smoothstep(.45,.75,dry);
  vec4 c = T(uv); vec3 pap = uColor*(.955+.045*noise(p*140.)+.02*noise(p*18.)); return vec4(mix(c.rgb, mix(pap*c.a, c.rgb, a), k), c.a); }`, { color: '#fbf7ee', a: SIZE });
e('heart-frame', 'Heart frame', 'ഹൃദയ ഫ്രെയിം', HEART + `
vec4 fx(vec2 uv){ vec2 p = P(uv); float k = smoothstep(0.,.6,uAmt), b = pow(max(0.,sin(uTime*5.)),6.)+.6*pow(max(0.,sin(uTime*5.-.9)),6.), R = mix(.55,.95,uA)*(1.+.035*b)*mix(1.5,1.,k), e = px()*1.3; vec2 q = (p-vec2(0.,.02))/R; float d = heart(q)*R; vec4 c = T(uv), a = T(U(p*mix(1.,.95,k))); vec3 bg = mix(uColor*.80, uColor, uv.y)*(.90+.14*luma(B(uv).rgb)); vec2 g = rot(.35)*p*7.5, i = floor(g); g = fract(g)-.5; g.y += .10*sin(uTime*2.+i.x*1.7+i.y*2.3)*.5; float z = heart(rot(.4*sin(i.x*3.+i.y*5.))*g/.46);
  bg = mix(bg, mix(uColor,vec3(1.),.45), smoothstep(e*17.,-e*17.,z)*.42*step(.25,hash(i))); bg *= 1.-.40*smoothstep(.075,.0,d-.012); vec3 u = mix(bg, vec3(1.), smoothstep(e,-e,d-.014)); u = mix(u, un(a), smoothstep(e,-e,d)); return mix(c, pm(u, c.a), k); }`, { blur: 0.03, color: '#e8486f', a: { name: 'Size', ml: 'വലിപ്പം', def: 0.6 } });
e('gold-frame', 'Gold frame', 'സ്വർണ്ണ ഫ്രെയിം', GOLD + `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs()-mix(.035,.09,uA), a = abs(p); float k = min(1.,uAmt*1.25), e = px()*1.2, R = .115; vec4 c = T(uv); c.rgb *= 1.-.40*k*smoothstep(.55,1.15,length(p/hs())); vec2 q = a-h; float d = max(max(q.x,q.y), R-length(q)); vec2 h2 = h-.020, q2 = a-h2; float d2 = max(max(q2.x,q2.y), R+.002-length(q2)); float l = max(smoothstep(.0055+e,.0055-e,abs(d)), smoothstep(.0020+e,.0020-e,abs(d2)));
  vec2 o = a-(h-.036); float r = length(o), t = atan(o.y,o.x), fl = r-.040*(.55+.45*abs(cos(t*4.))); l = max(l, smoothstep(e,-e,max(fl,.011-r))); l = max(l, smoothstep(e,-e,r-.0065)); vec2 m = vec2(a.x<h.x*.5?a.x:9., a.y-h.y); m = abs(a.y-h.y)<.05 ? vec2(a.x,a.y-h.y) : (abs(a.x-h.x)<.05 ? vec2(a.y,a.x-h.x) : vec2(9.)); l = max(l, smoothstep(e,-e,(abs(m.x)*.55+abs(m.y))-.017)); l = max(l, smoothstep(e,-e,length(vec2(abs(m.x)-.048,m.y))-.0062));
  float s = .40+.18*sin((p.x-p.y)*26.)+.10*noise(p*60.)+.75*exp(-sqr((fract((p.x*.8+p.y)*.42-uTime*.28)-.5)*13.)); c = put(c, vec3(0.), .40*k*smoothstep(.020,.0,min(abs(d-.003),abs(d2)))); c = put(c, gold(s), l*k); return lit(c, vec3(1.,.82,.45)*smoothstep(.85,1.2,s)*exp(-abs(d)*38.)*.5*k); }`, { a: SIZE });
e('cloud-frame', 'Cloud frame', 'മേഘ ഫ്രെയിം', `
float puff(float x, float y, float s, float w){ float d = 9., i = floor(x/w); for (int j=-1;j<2;j++){ float g = i+float(j), r = hash(vec2(g,s)); d = min(d, length(vec2(x-(g+.5+.35*(r-.5))*w,y-(r-.7)*w*.45))-w*(.56+.24*r)); } return d; }
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(); float k = min(1.,uAmt*1.25), z = mix(.7,1.5,uA)*k+.001, t = uTime*.030, e = px()*1.5; vec4 c = T(uv);
  for (int i=0;i<3;i++){ float I = float(i), w = (.25-.055*I)*z, b = 1.3-.55*I; // three rows, from the pale blue one at the back to the white one in front
    float d = min(min(puff(p.x+t*b+I*.3, h.y-p.y, I*7.+1., w), puff(p.x-t*b+I*.5, h.y+p.y, I*7.+2., w)), min(puff(p.y+t*b+I*.2, h.x-p.x, I*7.+3., w*.62), puff(p.y-t*b+I*.6, h.x+p.x, I*7.+4., w*.62))); c.rgb *= 1.-.16*k*smoothstep(.045,.0,d); c = put(c, uColor*mix(vec3(.66,.79,.95),vec3(1.),I/2.)*(1.-.05*smoothstep(-.05,.0,d)), smoothstep(e,-e,d)*step(.001,uAmt)); }
  return c; }`, { color: '#ffffff', a: SIZE });

/** One flame with its base at p = 0 and its tip up; h is the height and s a seed for the flicker. Gives light to add. */
const FLAME = `
vec3 flame(vec2 p, float h, float s){ float t = uTime*7.+s*17., y = -p.y/h, w = sat(y); float x = (p.x+h*.10*w*w*sin(t*.9)+h*.06*w*sin(t*2.3+1.))/h, H = 1.+.12*sin(t*1.7)+.08*sin(t*3.1); y /= H; float r = .20*pow(max(sat(y+.12),1e-4),.45)*sqrt(sat(1.-y))*1.25, d = abs(x)-r, k = smoothstep(.05,-.06,d)*step(-.12,y)*step(y,1.); vec3 g = mix(vec3(1.,.93,.62), vec3(1.,.48,.07), smoothstep(.15,.95,y)); g = mix(g, vec3(.35,.45,1.)*.5, smoothstep(.10,-.10,y)*.7); vec2 q = vec2(p.x,p.y+h*.42)/h; return g*k*2.6+vec3(1.,.52,.14)*(.10/(dot(q,q)+.16))*(.9+.1*sin(t*1.7)); }
`;

cat = 'kerala';
e('kasavu', 'Kasavu border', 'കസവ് അരിക്', GOLD + `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(), b = h-abs(p); float k = min(1.,uAmt*1.25), w = mix(.055,.13,uA), v = step(b.x,b.y), d = min(b.x,b.y)/w, s = v>.5 ? p.y : p.x, e = px()/w*1.2; vec4 c = T(uv); // d = 0 at the edge of the picture, 1 where the band ends
  float n = max(1., floor((v>.5?h.y:h.x)*2./(w*.62)+.5)), x = abs(fract((s/(v>.5?h.y:h.x)*.5+.5)*n)-.5)*2.; float th = .5+.5*sin(p.x*min(1100.,uRes.x*1.4)*(1.-v)+p.y*min(1100.,uRes.x*1.4)*v), wv = .5+.5*sin((v>.5?p.x:p.y)*520.); float sh = .34+.16*th+.12*wv+.62*exp(-sqr((fract((p.x*.7+p.y)*.45-uTime*.22)-.5)*9.))+.12*noise(p*24.);
  vec3 cr = vec3(.975,.945,.86)*(.93+.05*th+.04*wv); float band = smoothstep(e,-e,abs(d-.40)-.27), ln = smoothstep(e,-e,abs(d-.80)-.035); float tri = smoothstep(e*1.5,-e*1.5,(d-.86)-.30*(1.-x)); float dm = abs(x-1.)*.9+abs(d-.40)*3.; vec3 g = gold(sh); vec3 u = mix(cr, g, max(band,ln));
  u = mix(u, cr*.98, smoothstep(.55+e*4.,.55-e*4.,dm)*band); u = mix(u, g*1.05, smoothstep(.36+e*4.,.36-e*4.,dm)*band); float m = smoothstep(e,-e,d-.86); u = mix(u, g, tri*(1.-m)); c.rgb *= 1.-.38*k*smoothstep(.45,.0,d-1.)*(1.-max(m,tri)); return put(c, u, max(m,tri)*k); }`, { a: SIZE });
e('jasmine-fall', 'Jasmine fall', 'മുല്ലപ്പൂമഴ', `
vec4 fx(vec2 uv){ vec2 p = P(uv), id; vec4 c = T(uv);
  for (int i=0;i<5;i++){ float L = float(i), s = mix(6.6,2.3,L/4.); vec2 f = cell(p, s, vec2(.05*s,(.12+.03*L)*s), L, id), r = hash2(id); if (r.x>mix(.35,.95,uA)) continue; float t = uTime*(.8+r.y)+r.x*50.; f -= vec2((r.y-.5)*.34+.08*sin(t),(r.x-.5)*.26); vec2 g = f-vec2(.05,.07); f = rot(t*.6)*f; f.y /= .50+.50*abs(cos(t*.9+r.y*9.)); f /= .34; g /= .34; float e = min(.15,max(s*px()/.34*1.4,L>3.5?.045:0.)), q = length(f), a = atan(f.y,f.x)+.35*q, m = mod(a,TAU/6.)-TAU/12.; vec2 u = vec2(cos(m),sin(m))*q; float d = min(length((u-vec2(.60,0.))/vec2(.42,.20))-1.,0.8)*.20; d = min(d, q-.22);
    c.rgb *= 1.-.30*uAmt*smoothstep(.95,.30,length(g))*step(L,3.5); vec3 w = mix(vec3(1.,.995,.95), vec3(.84,.90,.80), smoothstep(.55,.10,q)); w -= .10*smoothstep(.05,.0,abs(u.y))*step(.2,q)+.10*smoothstep(-.06,.0,d); w = mix(w, vec3(.95,.80,.30), smoothstep(.13,.07,q)); c = put(c, w, smoothstep(e,-e,d)*uAmt*1.25); }
  return c; }`, { a: { name: 'How many', ml: 'എണ്ണം', def: 0.2 } });
e('oil-lamp', 'Temple lamp', 'നിലവിളക്ക്', GOLD + FLAME + `
float hump(float y, float c, float w){ return exp(-sqr((y-c)/w)); }
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(), id; float S = mix(.34,.70,uA), k = uAmt, fl = .92+.08*sin(uTime*9.)*sin(uTime*5.3+1.)+.05*sin(uTime*17.); vec2 q = (p-vec2(0.,h.y+.02))/S; vec4 c = T(uv); float r = length((p-vec2(0.,h.y-S*.95))*vec2(1.,.8)); vec3 w = vec3(1.,.76,.46); c.rgb *= mix(vec3(1.), w*(.40+.95*exp(-r*1.5)*fl), k); vec3 l = vec3(1.,.50,.14)*.30*exp(-r*2.6)*fl;
  float y = -q.y, e = px()/S*1.4; // outline of the lamp: half width at every height
  float W = .030+.27*smoothstep(.17,.02,y)*(1.-.35*hump(y,.10,.035))+.035*hump(y,.24,.022)+.055*hump(y,.40,.045)+.030*hump(y,.55,.020)+.040*hump(y,.70,.030)+.33*pow(smoothstep(.72,.84,y),1.6)*step(y,.845)+step(.845,y)*(-.004+.050*hump(y,.93,.030)+.028*hump(y,1.02,.018)+.045*hump(y,1.10,.036)); W *= smoothstep(1.185,1.10,y); float d = max(abs(q.x)-W, y-1.185)*.8, x = q.x/max(W,.01), n = sqrt(sat(1.-x*x));
  float sh = .10+.36*n+.55*exp(-sqr((x+.38)*4.2))*(.6+.4*fl)+.22*exp(-sqr((x-.62)*6.))-.16*hump(fract(y*9.),.5,.12)*step(y,.8)+.16*smoothstep(.62,.83,y)*step(y,.845); c.rgb *= 1.-.45*k*smoothstep(.05,.0,d); c = put(c, gold(sh)*vec3(1.,.94,.86), smoothstep(e,-e,d)*k*1.25); c = put(c, vec3(1.,.86,.50), smoothstep(e,-e,max(abs(q.x)-.34,abs(y-.838)-.006))*k);
  for (int i=0;i<3;i++){ float I = float(i)-1.; l += flame(q-vec2(I*.27,-.86), i==1?.20:.17, I+3.)*S*(i==1?1.9:1.7); }
  for (int i=0;i<3;i++){ float L = float(i), s = mix(13.,6.,L/2.); vec2 f = cell(p+vec2(.03*sin(p.y*7.+uTime+L*2.),0.), s, vec2(0.,-(.16+.05*L)*s), L, id), z = hash2(id); if (z.x>.42) continue; f -= (z-.5)*.6; l += vec3(1.,.55,.15)*(smoothstep(.07,.01,length(f))*2.+.003/(dot(f,f)+.004)*smoothstep(.45,.1,length(f)))*(.5+.5*sin(uTime*7.+z.y*40.))*exp(-abs(p.x)*4.5)*smoothstep(-.9*h.y,h.y*.6,p.y+.2)*smoothstep(h.y,h.y-S*.9,p.y); }
  return lit(c, l*k*1.25); }`, { a: SIZE });
e('monsoon', 'Monsoon window', 'മഴക്കാല ജനൽ', `
vec3 drops(vec2 p, float s, float L){ // xy = how much the drop bends the picture, z = wiped glass; drops stick and slip inside their cell
  vec2 q = p*vec2(s,s*.36); float j = floor(q.x), r0 = hash1(j+L*37.), t = uTime*(.35+.35*r0)+r0*17.; q.y += r0*5.-t*.50; vec2 id = vec2(j,floor(q.y)), f = fract(q)-.5, r = hash2(id+L*71.); if (r.x>.66) return vec3(0.); float y0 = -.40*sin(t+sin(t+sin(t)*.5)), x0 = (r.y-.5)*.48+.045*sin(p.y*17.+r.x*9.); vec2 d = vec2(f.x-x0,(f.y-y0)/.36); float R = .15+.10*r.x; d.y *= d.y<0. ? .74 : 1.1; d.x *= 1.+.5*sat(-d.y/R); float m = smoothstep(R,R*.86,length(d)); vec2 o = d/R*m;
  float tr = smoothstep(R*.60,R*.46,abs(d.x))*smoothstep(.0,-.04,f.y-y0)*smoothstep(-.5,-.1,f.y), sp = s*1.9; vec2 b = vec2(d.x+.03*sin(floor(p.y*sp)*3.),(fract(p.y*sp)-.5)/1.9); float R2 = R*(.24+.22*hash(vec2(j,floor(p.y*sp))))*smoothstep(-.5,.0,f.y)*step(f.y,y0-.05), m2 = smoothstep(max(R2,.0001),R2*.75,length(b))*step(.001,R2); o = mix(o, b/max(R2,.01), m2*(1.-m)); return vec3(o, max(max(m,m2),tr*.72)); }
vec4 fx(vec2 uv){ vec2 p = P(uv), id; float k = uAmt; vec3 a = drops(p, 3.6, 1.), a2 = drops(p+3.3, 6.2, 2.); a2 *= step(hash1(floor((p.x+3.3)*6.2)),mix(.35,1.,uA)); a = vec3(mix(a2.xy,a.xy,step(.01,dot(a.xy,a.xy))), max(a.z,a2.z)); for (int i=0;i<3;i++){ float L = float(i), s = 11.+10.*L; vec2 f = cell(p, s, vec2(0.), L+4., id), r = hash2(id); float lf = fract(uTime*.12*(.5+r.x)+r.y*9.); f -= (r-.5)*.5; f *= 1.+.25*vec2(noise(f*5.+id),noise(f*5.-id)); float R = (.12+.24*r.y*r.y)*smoothstep(0.,.06,lf)*smoothstep(1.,.75,lf), m = smoothstep(max(R,.0001),R*.80,length(f))*step(r.x,mix(.35,.9,uA))*step(.001,R)*step(a.z,.5); a.xy = mix(a.xy, f/max(R,.01), m); a.z = max(a.z,m); }
  float q = length(a.xy); vec4 b = B(uv), s = M(uv-(U(a.xy*pow(q,1.5)*.085)-.5)*k), o = T(uv); vec3 fog = b.rgb*vec3(.78,.88,.93)+.065*b.a; float st = 0.; for (int i=0;i<2;i++){ float L = float(i), n = 26.-9.*L, x = (p.x+p.y*.12)*n+L*3.7, j = floor(x); st += smoothstep(.10,.02,abs(fract(x)-.5))*smoothstep(.75,1.,fract(p.y*(.9+.2*L)-uTime*(2.6+.5*L)+hash1(j+L*9.)*7.))*.30; } vec4 c = lit(vec4(mix(o.rgb, fog, k), o.a), vec3(.75,.88,.95)*st*k);
  vec3 dr = s.rgb*(1.10-.72*smoothstep(.45,1.,q)*smoothstep(.7,-.7,a.y))+s.a*(.75*smoothstep(.26,.10,length(a.xy-vec2(-.34,-.44)))+.22*smoothstep(.5,1.,q)*smoothstep(.1,.9,a.y))*step(.05,q); c.rgb = mix(c.rgb, dr, a.z*k); return c; }`, { blur: 0.022, a: { name: 'Heavy', ml: 'ശക്തി', def: 0.6 } });
e('pooram-sky', 'Pooram night', 'പൂരം വെടിക്കെട്ട്', `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(); vec4 c = T(uv); vec3 l = vec3(0.); float tot = 0.; c.rgb *= mix(vec3(1.), vec3(.60,.50,.52), uAmt);
  for (int i=0;i<3;i++){ float L = float(i), T0 = uTime*mix(.30,.7,uA)+L*.35, n = floor(T0), t = fract(T0); vec2 r = hash2(vec2(n*1.3+L*19.,L+4.)), o = vec2((r.x-.5)*1.5*h.x, -h.y*(.20+.52*r.y)); float ex = 1.-exp(-t*3.4), fd = pow(1.-t,.8), R0 = .46+.16*r.x; tot += exp(-t*9.); vec2 d = p-o; if (length(d-vec2(0.,.17*t*t))>R0*1.1*ex+.17*t*t+.08) continue; float a = atan(d.y-.10*t*t,d.x); // golden willow: sparks slow down, then hang and fall
    for (int k=0;k<2;k++){ float K = float(k), m = 30.-K*11., j = floor(a/TAU*m+.5); for (int z=0;z<2;z++){ float jj = j+float(z)*(fract(a/TAU*m+.5)>.5?1.:-1.), v = hash(vec2(mod(jj,m),n+K*13.+L*7.)), b = (jj+(v-.5)*.6)/m*TAU, R = R0*ex*(1.-.35*K)*(.72+.38*v); vec2 u = vec2(cos(b),sin(b)); float s = sat(dot(d,u)/max(R,.01)), gy = .34*t*t*s*s; vec2 q = d-vec2(0.,gy); s = sat(dot(q,u)/max(R,.01)); float w = length(q-u*R*s), hd = length(d-vec2(0.,.34*t*t)-u*R);
      l += (vec3(1.,.60,.18)*smoothstep(.0050,.0,w)*smoothstep(mix(-.1,.55,t),1.,s)*1.5+vec3(1.,.90,.62)*.00005/(hd*hd+.000016))*fd*(.55+.45*sin(uTime*60.+v*90.+s*30.)); } } }
  vec2 id; float g = p.y-h.y*.62; for (int i=0;i<2;i++){ float I = float(i), T1 = uTime*(2.1+I*.7)+I*.4, n = floor(T1), t = fract(T1), x = (hash1(n+I*31.)-.5)*1.8*h.x; vec2 d = p-vec2(x,h.y*.78); float r = length(d); vec3 q = hsv2rgb(vec3(floor(hash1(n*1.7+I)*6.)/6.,.55,1.)); l += (q*.030*exp(-t*7.)/(r*r+.012)+q*.35*exp(-t*3.)*exp(-r*4.)*noise(d*9.-vec2(0.,-uTime))); tot += exp(-t*7.)*.6; vec2 f = cell(d-vec2(0.,-.18*t),26.,vec2(0.),n+I,id); l += vec3(1.,.9,.7)*step(hash(id),.35)*smoothstep(.16,.02,length(f-(hash2(id)-.5)*.5))*smoothstep(.20*sqrt(t)+.02,.0,abs(r-.22*sqrt(t)))*(1.-t)*2.; }
  float sm = noise(p*2.6+vec2(uTime*.12,uTime*.10))*.6+noise(p*6.+vec2(-uTime*.15,uTime*.2))*.4; l += vec3(1.,.62,.36)*sm*smoothstep(-.1,1.,uv.y)*(.10+.34*tot); return lit(c, l*uAmt*1.35); }`, { a: { name: 'Speed', ml: 'വേഗം', def: 0.5 } });
e('palm-shade', 'Palm shade', 'തെങ്ങോലത്തണൽ', `
float frond(vec2 p, float L){ // soft shadow of one palm leaf along +x
  p.y -= .30*p.x*p.x/L; float x = p.x/L, y = abs(p.y); float len = .30*L*pow(max(sin(sat(x*.96+.03)*PI),0.),.6), u = (p.x-y*.75)/L*19., f = abs(fract(u+step(0.,p.y)*.5)-.5), v = y/max(len,.001); float s = smoothstep(.40,.24,f+.22*v*v)*smoothstep(1.,.75,v); s = max(s, smoothstep(.012,.004,y)); return s*step(0.,x)*step(x,1.)*smoothstep(0.,.03,sat(x)); }
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(); float t = uTime, s = 0., k = uAmt, g = .06*sin(t*.9)+.03*sin(t*2.1+1.); for (int i=0;i<5;i++){ float I = float(i), a = -.35+I*.42+g*(1.+.3*I)+.02*sin(t*1.7+I*2.); vec2 q = rot(a)*(p-vec2(-h.x-.06,-h.y+.05)); s = max(s, frond(q, mix(.75,1.25,uA)*(1.05-.06*abs(I-2.)))*(.92-.06*I)); vec2 q2 = rot(PI*.5+.2+I*.38-g)*(p-vec2(h.x+.10,-h.y-.02)); if (i<3) s = max(s, frond(q2, mix(.6,1.,uA)*(.86-.05*I))*.72); }
  vec4 c = T(uv); vec3 sun = c.rgb*vec3(1.16,1.05,.86)+vec3(.05,.035,.0)*c.a, sh = c.rgb*vec3(.42,.52,.56); vec3 u = mix(sun, sh, s*.92); float ray = noise(vec2(atan(p.x+h.x,p.y+h.y*1.3)*9.,t*.15)); u += c.a*vec3(1.,.82,.50)*.12*(1.-s)*ray*exp(-length(p-vec2(-h.x,-h.y))*.6); return vec4(mix(c.rgb, u, min(1.,k*1.2)), c.a); }`, { a: SIZE });
e('pookalam', 'Flower carpet', 'പൂക്കളം', `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(); float R = mix(.30,.56,uA), k = min(1.,uAmt*1.25), o = R*(.16+1.1*(1.-smoothstep(0.,.5,uAmt))), e = px()*1.4; bool wide = h.x>h.y; vec4 c = T(uv);
  for (int s=0;s<2;s++){ vec2 q = (s==0?1.:-1.)*p-(wide ? vec2(h.x+o,0.) : vec2(0.,h.y+o)); float r = length(q)/R, a = atan(q.y,q.x); if (r>1.25) continue; c.rgb *= 1.-.5*k*smoothstep(1.16,.98,r); for (int i=5;i>=0;i--){ float I = float(i), n = 10.+I*4., rr = .24+I*.150, w = .17, b = a+uTime*.16*(mod(I,2.)*2.-1.)+I*.4, m = (fract(b/TAU*n)-.5)*TAU/n*r; vec2 z = vec2((r-rr)/w, m/(TAU/n*rr*.62)); float d = length(vec2(z.x+.18*z.y*z.y*2.,z.y))-1.; float x = min(1.,smoothstep(e/R/w,-e/R/w,d*.8)+step(r,rr-w*.35));
      vec3 g = i==5 ? vec3(1.,.47,.04) : i==4 ? vec3(.99,.80,.08) : i==3 ? vec3(.72,.07,.28) : i==2 ? vec3(.97,.95,.90) : i==1 ? vec3(.90,.13,.10) : vec3(.98,.72,.06); float sh = .78+.26*smoothstep(-1.,.8,z.x)+.10*(noise(vec2(m*160.,r*60.+I*9.))-.5)*2.; if (r<rr-w*.35) { g = mix(vec3(.10,.36,.10),vec3(.22,.52,.14),noise(q*90.)); sh = .9; } c = put(c, g*sh*mix(1.,.72,smoothstep(-.25,.0,d)*step(d,0.)), x*k); }
    c = put(c, mix(vec3(.55,.05,.20),vec3(.99,.62,.10),step(.45,fract(a/TAU*12.+uTime*.05)))*(.8+.3*noise(q*120.)), smoothstep(e,-e,(r-.12)*R)*k); c = put(c, vec3(1.,.92,.55), smoothstep(e,-e,(r-.045)*R)*k); }
  return c; }`, { a: SIZE });
e('kolam', 'Kolam lines', 'കോലം', `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(); float k = min(1.,uAmt*1.25), n = mix(8.5,4.5,uA), e = px()*n*1.4; vec2 q = rot(PI*.25)*p*n, id = floor(q), f = fract(q); vec2 s = abs(id+.5); float r = hash(vec2(min(s.x,s.y),max(s.x,s.y))*1.7+3.); if (r<.38) f.x = 1.-f.x; float d = min(abs(length(f)-.5),abs(length(1.-f)-.5)); vec2 g = abs(fract(q+.5)-.5); float dt = length(g)-.065; vec2 b = h-abs(p); float ed = min(b.x,b.y), wv = mix(.17,.30,uA), band = smoothstep(wv+.05,wv-.06,ed);
  float t = uTime*.24, a = fract(atan(p.x,-p.y)/TAU+1.), dr = floor(t)<1. ? smoothstep(0.,.03,t*1.6-a) : 1.; float hd = floor(t)<1. ? exp(-abs(t*1.6-a)*40.) : exp(-abs(fract(a-uTime*.12)-.5)*16.)*.6; vec4 c = T(uv); c.rgb *= 1.-.55*k*band; float pw = .80+.35*noise(p*170.); float l = smoothstep(.062+e,.062-e,d)*band*dr; vec3 u = mix(uColor, vec3(1.,.93,.80), .2)*pw; c = put(c, u, l*k); c = put(c, vec3(.98,.35,.22), smoothstep(e,-e,dt)*band*k*.95); return lit(c, uColor*(.020/(d*d+.03))*band*dr*(.20+1.6*hd)*k*.55); }`, { color: '#fff8ee', a: SIZE });
e('backwater', 'Backwater', 'കായൽ', `
vec4 fx(vec2 uv){ vec4 c = T(uv); float k = smoothstep(0.,.5,uAmt), y0 = mix(.78,.52,uA), y = uv.y-y0*k-1.01*(1.-k), d = max(y,0.)/(1.-y0+.001); if (y<0.) { c.rgb *= 1.-.25*k*smoothstep(-.02,.0,y); return c; } vec2 p = vec2((uv.x-.5)*asp()/(.30+d*.9), 1./(.12+d*.55)); float t = uTime, w = (noise(vec2(p.x*7.+t*.5,p.y*7.-t*1.3))-.5)+(noise(vec2(p.x*17.-t*.7,p.y*15.-t*2.1))-.5)*.6, w2 = sin(p.y*22.-t*3.+w*3.); vec2 o = vec2(w*.050+w2*.006,w*.03)*(.25+d*1.2); vec4 r = M(vec2(uv.x+o.x, y0-y*1.05+o.y*.8)), b = B(vec2(uv.x+o.x, sat(y0-y*1.05)));
  vec3 u = mix(r.rgb, b.rgb, .15+.55*d)*mix(vec3(.86,.93,.90),vec3(.42,.58,.56),smoothstep(0.,1.,d)); float gl = smoothstep(.36,.72,w+.12*w2)*smoothstep(.02,.25,d)*(.35+.9*luma(b.rgb)); vec4 z = vec4(u, r.a); z.rgb *= z.a>0.?1.:0.; z = lit(z, vec3(1.,.90,.68)*gl*1.6); z = lit(z, vec3(1.,.95,.85)*.55*smoothstep(.012,.0,d)); return mix(c, z, step(.001,uAmt)); }`, { blur: 0.012, a: { name: 'Water height', ml: 'വെള്ളം', def: 0.45 } });
e('marigold', 'Marigold garland', 'ജമന്തിമാല', LEAF + `
vec4 bloom(vec2 q, float r, float s){ float l = length(q)/r, a = atan(q.y,q.x)+s*7., m = 0.; if (l>1.2) return vec4(0.); float ed = 1.-.10*abs(sin(a*7.)); float w = .72+.30*abs(sin(a*7.+l*5.))*smoothstep(.1,.5,l)-.25*smoothstep(.0,.5,.5-l)*sin(l*26.); vec3 g = mod(s,2.)<1. ? vec3(1.,.50,.03) : vec3(1.,.79,.08); g = mix(g*.62, g*1.06, sat(w-.15*l+.12*(q.y<0.?1.:0.))); return vec4(g, smoothstep(ed,ed-.12,l)); }
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(); float k = min(1.,uAmt*1.25), r = mix(.024,.044,uA), e = px(), n = max(2.,floor(h.x*2./.40+.5)), W = h.x*2./n, t = uTime; vec4 c = T(uv); p.y += (1.-smoothstep(0.,.6,uAmt))*.5; float x = p.x+h.x, i = floor(x/W), u = fract(x/W)-.5; float sw = .010*sin(t*1.4+i*1.7);
  float Y = -h.y+.035+(.155+sw)*(1.-4.*u*u); c.rgb *= 1.-.35*k*smoothstep(.05,.0,abs(p.y-Y-.016)-r);  vec2 lf = vec2((fract(x/W*2.)-.5)*W*.5, 0.); { float j = floor(x/W*2.), yb = -h.y-.01; vec2 q = rot(.05*sin(t*1.6+j*2.))*(vec2(lf.x,p.y-yb)-vec2(0.,.09)); float L = .19; vec2 z = vec2(q.x,q.y)/L; float d = leaf(z,.17,.85); vec3 g = mix(vec3(.10,.36,.09),vec3(.30,.60,.16),smoothstep(-.17,.17,z.x)); g = mix(g,vec3(.65,.80,.35),smoothstep(.014,.004,abs(z.x))); c = put(c, g, smoothstep(e*7.,-e*7.,d)*k); }
  float st = r*1.45, g0 = floor(x/st); for (int j=-1;j<2;j++){ float g = g0+float(j), cx = (g+.5)*st, v = fract(cx/W)-.5, ii = floor(cx/W), cy = -h.y+.035+(.155+.010*sin(t*1.4+ii*1.7))*(1.-4.*v*v), sl = abs(8.*v*.155/W); vec4 b = bloom(vec2(x-cx,(p.y-cy)/(1.+sl*.45)), r, g); c = put(c, b.rgb, b.a*k); }
  for (int s=0;s<2;s++){ float S = s==0?-1.:1., len = h.y*mix(.9,1.35,uA), yy = p.y+h.y, xx = p.x-S*(h.x-r*1.15)-.014*sin(yy*2.6-t*1.5+S)*sat(yy); c.rgb *= 1.-.30*k*smoothstep(.03,.0,length(vec2(xx,yy-clamp(yy,0.,len-st*.5)))-r); float g = floor(yy/st), cy = (g+.5)*st; if (cy<len) { vec4 b = bloom(vec2(xx,yy-cy), r, g+1.); c = put(c, b.rgb, b.a*k); } for (int m=-1;m<2;m+=2){ float gg = g+float(m); if (gg>=0.&&(gg+.5)*st<len) { vec4 b = bloom(vec2(xx,yy-(gg+.5)*st), r, gg+1.); c = put(c, b.rgb, b.a*k*step(b.a,1.)); } } }
  return c; }`, { a: SIZE });
e('clay-lamps', 'Clay lamps', 'മൺചെരാത്', FLAME + `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(), id; float k = uAmt, fl = .93+.07*sin(uTime*11.)*sin(uTime*4.7); vec4 c = T(uv); float g = smoothstep(.15,1.05,uv.y); c.rgb *= mix(vec3(1.), mix(vec3(.55,.42,.40), vec3(1.,.78,.52), g*fl), min(1.,k*1.1)); vec3 l = vec3(1.,.42,.08)*g*g*.34*fl;
  for (int i=0;i<2;i++){ float I = float(i), W = mix(.27,.40,uA)*(i==0?.74:1.), y0 = h.y-(i==0?W*.62:W*.17), x = p.x/W+.5*I+.5, j = floor(x), r = hash1(j+I*9.); vec2 q = vec2(fract(x)-.5,(p.y-y0)/W); float b = (q.y+.02)/.17, d = max(abs(q.x)-.30*sqrt(sat(1.-b*b*.92))-.02*step(b,.12), max(-b*.17,(b-1.)*.17)), e = px()/W*(i==0?3.5:1.4); vec3 cl = mix(vec3(.72,.33,.16), vec3(.30,.11,.06), sat(b*.9+.25*abs(q.x)*3.))*(1.+.9*exp(-length(q-vec2(.0,-.04))*7.)*fl); c = put(c, cl, smoothstep(e,-e,d)*min(1.,k*1.25)); c = put(c, vec3(1.,.62,.22), smoothstep(e,-e,length(q*vec2(1.,5.5)-vec2(0.,-.10))-.24)*min(1.,k*1.25)*.85); for (int m=-1;m<2;m++) l += flame(q-vec2(float(m),-.045), .34*(.9+.2*hash1(j+float(m)+I*9.)), j+float(m)+I*7.)*W*(i==0?1.1:1.7); }
  for (int i=0;i<3;i++){ float L = float(i); vec2 f = cell(p, 3.6-L*.6, vec2(.03,-.05), L+3., id), z = hash2(id); f -= (z-.5)*.5; float R = .10+.12*z.y, u = length(f); l += vec3(1.,.56,.18)*step(z.x,.42)*smoothstep(R,R*.86,u)*(.16+.14*smoothstep(R*.6,R,u))*(.6+.4*sin(uTime*1.3+z.x*30.))*smoothstep(1.,.35,uv.y); } return lit(c, l*k*1.25); }`, { a: SIZE });
e('mural', 'Temple mural', 'ചുവർചിത്രം', `
vec4 fx(vec2 uv){ vec2 p = P(uv); vec4 c = T(uv); vec3 u = mix(un(c),un(B(uv)),.62), h = rgb2hsv(u); float l = luma(u), v = l+.05*(noise(p*7.)-.5); vec3 och = vec3(.88,.60,.18), red = vec3(.67,.17,.09), grn = vec3(.20,.42,.22), blu = vec3(.12,.36,.42), blk = vec3(.12,.06,.05), crm = vec3(.96,.86,.64); vec3 g = h.y<.16 ? (v>.55?crm:v>.26?och*.92:blk) : (h.x<.025||h.x>.92) ? (v>.62?och:red) : h.x<.20 ? (v>.70?crm:v>.24?och:red) : h.x<.46 ? (v>.66?och:grn) : h.x<.72 ? (v>.72?crm:blu) : red; g = v<.13 ? blk : g;
  float q = fract(v*7.), band = smoothstep(.0,.5,q)*.16; g *= .90+band+.10*(l-.5); float n = noise(p*60.)*.5+noise(p*190.)*.5, cr = smoothstep(.46,.50,abs(noise(p*6.+3.)-.5)*1.0+.46*noise(p*30.)); g = mix(g, g*(.82+.36*n), .8); float k = smoothstep(.72,.90,(luma(un(c))+.06)/(luma(un(B(uv)))+.06)); g = mix(vec3(.20,.05,.04), g, k); vec2 b = hs()-abs(p); float ed = min(b.x,b.y); float bd = smoothstep(.034,.032,ed); vec3 bc = ed<.007||abs(ed-.027)<.004 ? och : (abs(fract((b.x<b.y?p.y:p.x)*22.)-.5)*.9+abs(ed-.015)*34.<.42 ? crm : red); g = mix(g, bc*(.85+.3*n), bd); return vec4(mix(c.rgb, g*c.a, sat(uAmt*1.25)), c.a); }`, { blur: 0.007 });
e('melam', 'Drum beat', 'മേളം', GOLD + `
vec4 fx(vec2 uv){ float T0 = uTime*mix(.16,.45,uA), s = fract(T0), n = s<.33 ? 4. : s<.66 ? 8. : 16., q = fract(s*3.)*n, f = fract(q), i = floor(q), ac = mod(i,4.)<1. ? 1. : .55, b = exp(-f*(n<5.?5.5:3.6))*ac; vec2 p = P(uv), j = (hash2(vec2(i,floor(T0*3.)))-.5)*.024*b*uAmt; vec4 c = vec4(0.); float z = 1.-.14*b*uAmt, g = ign(); for (int k=0;k<6;k++) c += M((uv-.5)*(z+.05*b*uAmt*(float(k)+g)/6.)+.5+(U(j)-.5)); c /= 6.; c.rgb = mix(c.rgb, c.rgb*vec3(1.12,1.02,.84), uAmt*.7); c.rgb *= 1.-.45*uAmt*smoothstep(.55,1.35,length(p/hs()));
  float r = length(p), w = f*.95*(n<5.?1.:.8), d = abs(r-w); vec3 l = gold(.75)*exp(-d*30.)*(1.-f)*ac*1.3+vec3(1.,.72,.3)*b*.30*smoothstep(.3,1.2,length(p/hs())); return lit(c, l*uAmt); }`, { a: { name: 'Tempo', ml: 'താളവേഗം', def: 0.4 } });
e('theyyam', 'Ritual fire', 'തെയ്യം', `
vec4 fx(vec2 uv){ vec2 p = P(uv), h = hs(); float k = uAmt, t = uTime; vec4 c = T(uv); float l = luma(c.rgb), pl = .9+.1*sin(t*8.)*sin(t*5.1); vec3 u = mix(c.rgb, vec3(l*1.25,l*.40,l*.22)*1.15+c.rgb*vec3(.35,.12,.08), .72); u = mix(u, u*u*1.7, .4); c.rgb = mix(c.rgb, u*(1.-.35*smoothstep(.4,1.2,length(p/h))), k);
  vec2 q = vec2(p.x*3.4,p.y*1.7+t*2.1); float n = noise(q+vec2(noise(q*1.7-t)*1.2,0.))*.62+noise(q*2.6+vec2(0.,t*1.8))*.38, b = h.y-p.y, sd = h.x-abs(p.x), H = mix(.22,.62,uA); float f = n*1.25-b/H*.9+.28*smoothstep(.22,.0,sd)*smoothstep(1.9*h.y,.4,b), a = smoothstep(.12,.55,f); vec3 g = mix(vec3(.85,.10,.01), vec3(1.,.50,.05), smoothstep(.20,.60,f)); g = mix(g, vec3(1.,.90,.50), smoothstep(.55,1.0,f)); c = put(c, g, a*min(1.,k*1.15)*.94);
  vec3 e = vec3(0.); vec2 id; for (int i=0;i<4;i++){ float L = float(i), s = mix(16.,6.,L/3.); vec2 o = cell(p+vec2(.05*sin(p.y*6.+t*1.6+L),0.), s, vec2(0.,-(.32+.07*L)*s), L, id), r = hash2(id); if (r.x>.42) continue; o -= (r-.5)*.6; float d = length(o*vec2(1.,.6)); e += vec3(1.,.50,.12)*(smoothstep(.09,.02,d)*2.4+.004/(d*d+.004)*smoothstep(.5,.1,d))*(.55+.45*sin(t*11.+r.y*40.))*smoothstep(-.1,.7,uv.y); } return lit(c, (e+vec3(1.,.28,.05)*.42*exp(-b*2.4)*pl)*k); }`, { a: { name: 'Fire height', ml: 'തീയുടെ ഉയരം', def: 0.35 } });

export const EFFECTS = out;
export const EFFECT_CATS: [id: string, en: string, ml: string][] = [
  ['basic', 'Basic', 'അടിസ്ഥാനം'], ['light', 'Light', 'വെളിച്ചം'], ['motion', 'Motion', 'ചലനം'], ['glitch', 'Glitch', 'ഗ്ലിച്ച്'],
  ['retro', 'Retro', 'റെട്രോ'], ['distort', 'Distort', 'രൂപമാറ്റം'], ['split', 'Split', 'സ്പ്ലിറ്റ്'], ['kerala', 'Kerala', 'കേരളം'],
  ['particles', 'Particles', 'കണികകൾ'], ['weather', 'Weather', 'കാലാവസ്ഥ'], ['frame', 'Frames', 'ഫ്രെയിം'], ['art', 'Art', 'കല'],
];
