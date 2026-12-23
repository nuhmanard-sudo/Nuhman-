/** Procedural moving pictures: template placeholders and stock backgrounds. `y` runs down, uRes gives the shape. */
import type { SceneDef } from './types';

/** Shapes. Distances are in the unit of `p`; U is how many pixels one unit has, so edges stay one pixel soft at any size. */
const KIT = `
float U = 1000.;
float cov(float d){ return sat(.5-d*U); }
void put(inout vec3 c, vec3 k, float d){ c = mix(c, k, sat(.5-d*U)); }
float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a, r=b-a; return length(q-r*sat(dot(q,r)/max(dot(r,r),1e-6))); }
float cap(vec2 p, vec2 a, vec2 b, float ra, float rb){ vec2 q=p-a, r=b-a; float h=sat(dot(q,r)/max(dot(r,r),1e-6)); return length(q-r*h)-mix(ra,rb,h); }
float smin(float a, float b, float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float ell(vec2 p, vec2 r){ float a=length(p/r), b=length(p/(r*r)); return a*(a-1.)/max(b,1e-4); }
vec2 view(vec2 uv){ U = uRes.y; return vec2((uv.x-.5)*uRes.x/uRes.y, uv.y); }
vec2 centre(vec2 uv){ U = min(uRes.x,uRes.y); return (uv-.5)*uRes/U; }
`;
/** A coconut palm: foot at the origin, crown at `c` (upwards is negative), fronds `L` long. */
const PALM = `
float palm(vec2 p, vec2 c, float L, float s){
  float t = sat(p.y/c.y), d = max(abs(p.x-c.x*t*t)-L*(.052-.02*t+.05*exp(-t*20.)), max(p.y, c.y-p.y));
  vec2 q = p-c; float r = length(q); if (r > L*1.1) return d;
  d = min(d, min(length(q-vec2(.06,.08)*L)-.06*L, length(q-vec2(-.065,.07)*L)-.055*L));
  float fine = smoothstep(1.5,4.,L*U/30.), sway = sin(uTime*.9+s)*.035;
  for (int i=0;i<12;i++){ float f = float(i), rn = sin(f*12.9+s*7.), a = (f-5.5)*.385+rn*.17+sway*(1.+.6*sin(f*2.)), sa = sin(a), ca = cos(a), g = .24+.42*abs(sa)+.05*rn;
    float u = (q.x*sa-q.y*ca)/L, h = u+g*ca*u*u; h = sat(u+g*ca*h*h);
    vec2 e = q-L*vec2(sa*h, -ca*h+g*h*h); float n = length(e), w = L*.23*sqrt(h+.01)*(1.-h)*(1.25-.3*h)*(e.y>0. ? 1. : .55);
    float k = abs(fract(h*30.-n*14./L)-.5)*2.; d = min(d, min(n-.012*L*(1.-h), max(n-w, (mix(-.4,.66,fine)*(.4+.6*n/max(w,1e-4))-k)*L*.012))); }
  return d; }
`;

/** A person one unit tall, feet at y = 0: elbows, hands, knees, feet as (x, y) pairs for the left and the right side. */
const FIG = `
float fig(vec2 p, vec4 al, vec4 ar, vec4 ll, vec4 lr){
  float d = ell(p-vec2(0.,-.925), vec2(.056,.068)); d = min(d, cap(p, vec2(0.,-.88), vec2(0.,-.81), .024, .028));
  float b = cap(p, vec2(-.066,-.775), vec2(.066,-.775), .034, .034); b = smin(b, cap(p, vec2(0.,-.73), vec2(0.,-.55), .084, .064), .05); b = smin(b, cap(p, vec2(-.018,-.5), vec2(.018,-.5), .062, .062), .04);
  b = smin(b, min(cap(p, vec2(-.092,-.775), al.xy, .03, .023), cap(p, vec2(.092,-.775), ar.xy, .03, .023)), .015); b = min(b, min(cap(p, al.xy, al.zw, .023, .015), cap(p, ar.xy, ar.zw, .023, .015)));
  b = smin(b, min(cap(p, vec2(-.043,-.48), ll.xy, .05, .035), cap(p, vec2(.043,-.48), lr.xy, .05, .035)), .02); b = min(b, min(cap(p, ll.xy, ll.zw, .034, .02), cap(p, lr.xy, lr.zw, .034, .02)));
  return min(smin(d, b, .02), 1.); }
`;

/** For the motion backgrounds: three octaves of turning noise, and a grain far below one level that keeps gradients from banding. */
const MOVE = KIT + `
float n3(vec2 p){ float s = noise(p)*.55; p = rot(.6)*p*2.1+7.3; s += noise(p)*.28; p = rot(.6)*p*2.2+3.1; return s+noise(p)*.17; }
vec3 dith(vec3 c){ return c+(hash(gl_FragCoord.xy+fract(uTime)*37.)-.5)/200.; }
// one soft dot in a random place of every cell; returns distance to its edge, its radius and two random numbers
vec4 dots(vec2 q, float s, float r0, float r1){ vec2 id = floor(q), o = hash2(id+s*19.7); float h = hash(id+s*7.3+3.), r = mix(r0,r1,h*h); return vec4(length(fract(q)-.5-(o-.5)*(1.-2.*r)*.94)-r, r, o.x, hash(id+s*3.1+9.)); }
`;

const out: SceneDef[] = [];
let cat = '';
const s = (id: string, name: string, ml: string, glsl: string, o: Partial<SceneDef> = {}) => out.push({ id, name, ml, cat, glsl, ...o });

cat = 'place';
s('sunset', 'Sunset sea', 'സൂര്യാസ്തമയം', KIT + `
vec3 sky(float y){ vec3 c = mix(vec3(.13,.11,.33), vec3(.55,.25,.45), smoothstep(-.05,.25,y)); c = mix(c, vec3(.98,.48,.31), smoothstep(.16,.42,y)); return mix(c, vec3(1.,.8,.5), smoothstep(.34,.6,y)); }
vec3 scene(vec2 uv){ vec2 p = view(uv), s = vec2(.02,.465); float hz = .575;
  if (p.y < hz) {
    float d = length(p-s); vec3 c = sky(p.y);
    float n = fbm(vec2(p.x*1.6+uTime*.02+7., p.y*8.-p.x*.8)), cl = smoothstep(.46,.75,n);
    c = mix(c, mix(vec3(.45,.2,.38), vec3(1.,.62,.4), smoothstep(.1,.5,p.y)+.25*(n-.5)), cl*.75);
    c += vec3(1.,.55,.2)*(.55*exp(-d*5.)+.35*exp(-d*14.));
    c = mix(c, mix(vec3(1.,.97,.8), vec3(1.,.8,.45), smoothstep(s.y-.08,s.y+.09,p.y)), cov(d-.088)*(1.-.35*smoothstep(.5,.7,n)));
    for (int i=0;i<5;i++) { float f = float(i); vec2 b = p-vec2(-.2+.07*f+.012*uTime+.02*sin(f*4.), .27+.03*sin(f*2.4)+.006*sin(uTime+f)); float w = .011+.003*sin(f*3.);
      b.x = abs(b.x); float fl = .35+.45*sin(uTime*5.+f*2.); put(c, vec3(.2,.1,.22), max(abs(b.y+b.x*fl-b.x*b.x*40.*fl)-.0016, b.x-w)); }
    return c;
  }
  float y = (p.y-hz)/(1.-hz), z = 1./(y+.06), x = p.x-s.x;
  float a = noise(vec2(x*z*2.2+uTime*.25, z*7.+uTime*1.1)), b = noise(vec2(x*z*5.-uTime*.3, z*17.+uTime*1.6)), w = a*.65+b*.35;
  vec3 c = mix(sky(.58-y*.75-(w-.5)*.16), vec3(.07,.1,.24), .25+.5*y);
  c *= .8+.4*w;
  float lane = exp(-pow(abs(x)/(.055+.15*y), 1.6));
  c = mix(c, vec3(1.,.8,.5), sat(lane*smoothstep(.42-.1*lane,.62,w)*1.1));
  c += vec3(1.,.55,.25)*.3*exp(-abs(p.y-hz)*60.)*exp(-abs(x)*4.);
  return c; }`);

s('backwater', 'Backwater', 'കായൽ', KIT + PALM + `
vec3 land(vec2 p, float hz, float w){
  vec3 c = mix(vec3(.36,.62,.72), vec3(.98,.86,.62), smoothstep(.05,.54,p.y)); vec2 s = p-vec2(.12,.33);
  c = mix(c, vec3(1.,.95,.84), smoothstep(.5,.78,fbm(vec2(p.x*1.7-uTime*.01, p.y*5.)))*.55);
  c += vec3(1.,.75,.4)*.5*exp(-length(s)*4.5); c = mix(c, vec3(1.,.98,.88), cov(length(s)-.052));
  float h = hz-.045-.03*noise(vec2(p.x*7.,1.))-.012*noise(vec2(p.x*40.,4.)); put(c, vec3(.55,.68,.62), h-p.y);
  float k = floor(p.x/.16), r = hash1(k+3.); vec2 q = vec2((fract(p.x/.16)-.5)*.16, p.y-hz+.02);
  if (q.y>-.2 && w<.5) put(c, vec3(.4,.55,.48), palm(q, vec2((r-.5)*.03, -.085-.045*r), .062, r*9.));
  h = hz-.022-.03*noise(vec2(p.x*9.,8.))-.014*noise(vec2(p.x*60.,2.)); put(c, vec3(.27,.43,.34), h-p.y);
  return mix(c, vec3(1.,.85,.6), .25*exp(-abs(p.y-hz)*22.)); }
vec4 boat(vec2 q){ // one unit long, afloat at y = 0
  float x = abs(q.x), top = -.07-.13*pow(min(x*2.,1.1),4.), low = -.17*pow(min(x*2.,1.1),7.);
  vec3 c = vec3(0.); float a = 0.;
  vec2 r = q-vec2(-.03,-.06); float d = (pow(abs(r.x/.35),3.2)+pow(abs(r.y/.2),2.2)-1.)*.1; d = max(d, r.y); float m = cov(d*.44);
  if (m>0.) { vec3 k = mix(vec3(.86,.66,.4), vec3(.5,.33,.19), sat(-r.y*-3.+.62+r.y*5.)); k *= .9+.14*sin(r.x*190.)*sin(r.y*230.+floor(r.x*30.)*3.); k = mix(k, vec3(1.,.87,.6), .5*smoothstep(-.14,-.2,r.y));
    vec2 w = vec2((fract(r.x*7.7)-.5)/7.7, r.y+.075); if (abs(r.x)<.27) { float e = max(abs(w.x)-.042, max(-w.y-sqrt(max(.0018-w.x*w.x,0.)), w.y-.055)); k = mix(k, vec3(.3,.18,.1), cov((e-.006)*.44)); k = mix(k, mix(vec3(1.,.83,.45), vec3(.75,.42,.2), smoothstep(-.03,.06,w.y)), cov(e*.44)); }
    c = k; a = m; }
  vec2 f = q-vec2(.37,-.09); d = max(max(abs(f.x)-.075-.1*f.y, abs(f.y+.075+2.2*f.x*f.x)-.013), -1.); d = min(d, max(abs(abs(f.x)-.062)-.004, max(-f.y-.08,f.y))); m = cov(d*.44); c = mix(c, vec3(.55,.36,.2), m); a = max(a,m);
  d = max(max(top-q.y, q.y-low), x-.53); m = cov(d*.44); vec3 hull = mix(vec3(.33,.2,.13), vec3(.13,.08,.07), smoothstep(-.1,0.,q.y)); hull = mix(hull, vec3(.8,.58,.3), smoothstep(.012,.004,abs(q.y-top-.018))*.7);
  c = mix(c, hull, m); a = max(a,m); return vec4(c,a); }
vec3 scene(vec2 uv){ vec2 p = view(uv); float asp = uRes.x/uRes.y, hz = .5, y = max(p.y-hz,0.), z = 1./(y+.05);
  float rip = (noise(vec2(p.x*z*1.4, z*6.-uTime*.7))-.5)*(.02+y*.12);
  vec3 c = land(p.y<hz ? p : vec2(p.x+rip, 2.*hz-p.y-rip*.6), hz, step(hz,p.y));
  if (p.y>hz) { c = mix(c*vec3(.86,.95,.95), vec3(.12,.33,.36), .18+.75*y); c += .1*smoothstep(.62,.9,noise(vec2(p.x*z*2.+uTime*.2, z*13.-uTime*1.2))); }
  float wide = asp+.7, bx = mod(uTime*.016+.5*wide-.03, wide)-.5*wide, wl = .665; vec2 b = (p-vec2(bx, wl+.0025*sin(uTime*1.3)))/.47;
  if (b.y<=0.) { vec4 k = boat(b); c = mix(c,k.rgb,k.a); } else { vec4 k = boat(vec2(b.x+rip*2.5, -b.y*1.12)); c = mix(c, k.rgb*vec3(.55,.68,.66), k.a*.62*smoothstep(.45,.0,b.y)); c += .28*smoothstep(.02,.0,b.y)*smoothstep(.56,.4,abs(b.x))*noise(vec2(b.x*40.-uTime,1.)); }
  float e = .5*asp; put(c, vec3(.05,.13,.12), palm(p-vec2(-e+.03,1.02), vec2(.06,-.8), .27, 1.));
  put(c, vec3(.07,.17,.14), palm(p-vec2(e+.03,1.02), vec2(-.05,-.74), .19, 4.));
  float g = .965-.02*noise(vec2(p.x*6.,3.))-.05*smoothstep(.16,.0,e-abs(p.x)); for (int i=0;i<3;i++){ float f = float(i), k = (p.x+(1.-p.y)*(.25*sin(f*2.+1.)+.03*sin(uTime+p.x*9.)))*(46.-9.*f)+f*3.3, r = hash1(floor(k)+f*9.); put(c, mix(vec3(.05,.14,.12), vec3(.03,.09,.08), f*.5), (g+.012*f-(.02+.045*r)*pow(1.-abs(fract(k)*2.-1.),1.5)-p.y)*.5); }
  return c; }`);

s('tea-hills', 'Tea hills', 'തേയിലക്കുന്നുകൾ', KIT + `
vec3 scene(vec2 uv){ vec2 p = view(uv), s = p-vec2(.12,.17);
  vec3 c = mix(vec3(.5,.74,.86), vec3(1.,.93,.76), smoothstep(-.08,.4,p.y)); c += vec3(1.,.8,.45)*.45*exp(-length(s)*5.); c = mix(c, vec3(1.,.99,.9), cov(length(s)-.042));
  float h = .3-.13*exp(-pow((p.x+.13)*4.5,2.))-.08*exp(-pow((p.x-.33)*5.,2.))-.035*noise(vec2(p.x*7.,3.))-.012*noise(vec2(p.x*24.,3.)); put(c, vec3(.63,.79,.85), h-p.y);
  h = .37-.08*noise(vec2(p.x*4.+5.,1.))-.02*noise(vec2(p.x*15.,7.)); put(c, vec3(.46,.67,.69), h-p.y);
  for (int i=0;i<4;i++){ float f = float(i), far = 1.-f/3.;
    h = .44+.135*f+.05*sin(p.x*(4.4-.7*f)+f*2.4+.6)+.016*sin(p.x*(10.-f)+f*4.);
    c = mix(c, vec3(1.,.98,.9), (.62-.1*f)*smoothstep(h-.13,h+.01,p.y)*(.35+.65*noise(vec2(p.x*3.5-uTime*.07*(1.+f*.4)+f*7., p.y*8.+f))));
    float w = .07+.03*f, k = floor(p.x/w), r = hash1(k+f*13.+2.), tx = (k+.5+.4*(r-.5))*w; if (r>.45 && f<2.5) { float th = .44+.135*f+.05*sin(tx*(4.4-.7*f)+f*2.4+.6)+.016*sin(tx*(10.-f)+f*4.), z = .6+.35*f; vec2 q = (p-vec2(tx,th+.004))/z;
      float d = max(abs(q.x)-.0014, max(q.y-.004,-q.y-.05)); for (int j=0;j<3;j++){ float g = float(j); d = min(d, ell(q-vec2(.003*sin(r*40.+g*2.),-.034-.017*g), vec2(.0125-.0028*g,.0125))); } put(c, mix(mix(vec3(.13,.34,.22), vec3(.42,.62,.56), far), vec3(.75,.85,.55), .3*sat((q.x-q.y*.2)*60.)), d*z); }
    if (p.y>h-.002) { float d = p.y-h, n = 58.-12.*f, v = d*n*(1.15-.6*d)+.3*sin(p.x*13.+f), row = floor(v), gy = v-row, gx = fract(p.x*n*.36+hash1(row+f*31.)*5.);
      float lit = (1.-gy)*smoothstep(0.,.16,gy)*(.75+.25*smoothstep(.0,.14,min(gx,1.-gx))), tone = noise(vec2(p.x*5.+f*3., d*8.));
      vec3 lo = mix(vec3(.05,.23,.13), vec3(.3,.52,.4), far), hi = mix(vec3(.58,.8,.2), vec3(.72,.86,.52), far);
      vec3 k = mix(lo, hi, sat(lit*1.25)*(.55+.55*tone)+.06); k = mix(k, vec3(1.,.95,.7), .22*exp(-d*30.));
      float tr = abs(p.x+.1-.16*sin(d*7.+f*2.)-.1*f*(1.-f*.5)); k = mix(k, mix(vec3(.72,.5,.33), vec3(.8,.75,.6), far), smoothstep(.007+.02*d,.004+.012*d,tr)*step(.5,mod(f,2.)));
      c = mix(c, k, cov(h-p.y)); } }
  c += vec3(1.,.85,.5)*.1*smoothstep(.75,0.,length(s))*(.6+.4*sin(atan(s.y,s.x)*22.+uTime*.2));
  return c; }`);

s('waterfall', 'Waterfall', 'വെള്ളച്ചാട്ടം', KIT + `
// rows of rounded treetops filling everything below y = 0, light on their rims
vec3 trees(vec3 c, vec2 p, float w, float s, vec3 lo, vec3 hi){ for (int j=0;j<3;j++){ float g = float(j), d = 1.; vec2 q = p-vec2(.37*w*g+.004*sin(uTime+g*2.+p.y*6.), .62*w*g); float k = floor(q.x/w);
    for (int i=-1;i<2;i++){ float f = k+float(i), r = hash1(f+s+g*9.); d = min(d, length(q-vec2((f+.5+.3*(r-.5))*w, .1*w+.5*w*r))-w*(.55+.2*r)); }
    d = min(d, w*.5-q.y); float t = noise(q*vec2(5.,6.)/w)-.5; c = mix(c, mix(hi, lo, sat(-d/w*1.5+.12*g+t*.7))*(.94+.12*g), cov(d+t*.05*w)); }
  return c; }
vec3 scene(vec2 uv){ vec2 p = view(uv); float pool = .75, e = .5*uRes.x/uRes.y, cx = .015, ax = abs(p.x-cx);
  vec3 c = mix(vec3(1.,1.,.8), vec3(.62,.86,.6), smoothstep(-.02,.24,p.y+.25*ax));
  vec2 lip = vec2(.0,.19); float top = lip.y+.02+.03*(noise(vec2(p.x*14.,3.))-.5)+.12*smoothstep(.06,.5,ax);
  if (p.y<top+.01) { c = trees(c, vec2(p.x, p.y-.04-.05*sin(p.x*7.+1.)), .11, 3., vec3(.3,.56,.4), vec3(.72,.9,.5)); c = trees(c, vec2(p.x+.05, p.y-.13-.07*exp(-ax*ax*60.)), .1, 9., vec3(.06,.28,.2), vec3(.45,.72,.3)); }
  if (p.y<pool+.02 && p.y>lip.y-.02) {
    vec2 nq = p+.02*vec2(noise(p*21.), noise(p*17.+5.)); float ry = nq.y*15.+.5*sin(nq.y*31.)+1.6*noise(vec2(p.x*6.,2.))+.5*noise(vec2(p.x*19.,7.)), row = floor(ry), cw = .06+.11*hash1(row), bx = nq.x/cw+hash1(row+7.)*3.+.22*sin(row*4.+fract(ry)*2.), col = floor(bx), r = hash(vec2(row,col)); vec2 f = vec2(fract(bx), fract(ry));
    float edge = min(min(f.x,1.-f.x)*cw*14., min(f.y,1.-f.y))*1.3;
    vec3 rock = mix(vec3(.2,.25,.27), vec3(.5,.52,.47), .75*r*(1.-.5*f.y)+.12)*(.5+.5*smoothstep(0.,.2,edge)); rock = mix(rock, vec3(.62,.64,.55), .5*smoothstep(.3,.12,f.y)*smoothstep(.05,.12,f.y)*r);
    rock = mix(rock, vec3(.3,.55,.2)*(.7+.5*r), smoothstep(.55,.35,f.y+.5*hash1(col+row*3.))*step(.45,hash(vec2(col,row)+5.))); rock *= .62+.5*exp(-ax*6.); c = mix(c, rock, cov(top-p.y));
    float w = .055+.035*smoothstep(.2,.42,p.y)+.03*smoothstep(.425,.45,p.y)+.02*smoothstep(.45,.75,p.y), wob = .012*(noise(vec2(p.y*22.,sign(p.x-cx)*3.+5.))-.5), x = (p.x-cx)/(w+wob);
    float st = noise(vec2((p.x-cx)/w*8., p.y*4.5-uTime*3.))*.5+noise(vec2((p.x-cx)/w*19.+3., p.y*7.-uTime*4.2))*.3+noise(vec2(p.x*160., p.y*9.-uTime*5.))*.2;
    float ledge = smoothstep(.415,.45,p.y)*smoothstep(.5,.45,p.y), fy = lip.y+.03*x*x; vec3 fall = mix(vec3(.45,.7,.8), vec3(1.), smoothstep(.25,.68,st+.3*ledge-.12*abs(x)+.1)); fall = mix(fall, vec3(.72,.9,.88), smoothstep(.05,.0,p.y-fy)*.6);
    c = mix(c, c*.5, smoothstep(1.35,.95,abs(x))*step(fy,p.y)*.8); c = mix(c, fall, smoothstep(1.03,.9,abs(x)+.35*(st-.5))*cov(fy-p.y));
  }
  if (p.y>pool) {
    float y = p.y-pool, z = 1./(y+.05), r = length(vec2(p.x-cx, y*2.6)), rip = sin(r*95./(1.+r*2.)-uTime*5.+noise(p*20.)*3.)*.5+.5;
    vec3 k = mix(vec3(.5,.84,.78), vec3(.04,.3,.33), sat(y*4.)); k = mix(k, vec3(.9,1.,.97), rip*.4*exp(-r*6.)); k += .15*smoothstep(.6,.85,noise(vec2(p.x*z*2.5, z*11.-uTime*.9))); k = mix(k, vec3(.2,.45,.3), .5*smoothstep(.12,.3,ax)*exp(-y*8.)); c = mix(c, k, cov(pool-p.y)); }
  float side = min(e-.075,.4)-.05*smoothstep(.45,.75,p.y); if (p.y<pool+.03 && abs(p.x)>side-.12) { float fade = p.x<0. ? 21. : 41.; vec3 k = trees(c, vec2(p.y+.02, abs(p.x)-side), .1, fade, vec3(.02,.17,.13), vec3(.3,.58,.22)); if (abs(p.x)>side+.13) k = trees(k, vec2(p.y+.3, abs(p.x)-side-.19), .15, fade+5., vec3(.02,.14,.12), vec3(.22,.48,.2)); c = mix(c, k, smoothstep(pool+.03,pool-.02,p.y)); }
  float bw = .085, bk = floor(p.x/bw), br = hash1(bk+4.); vec2 b = vec2((fract(p.x/bw)-.5)*bw, p.y-pool-.004-.022*br); if (abs((bk+.5)*bw-cx)>.13) { float d = ell(b, vec2(.034+.008*br,.018+.016*br)); c = mix(c, c*.55, cov(ell(b-vec2(0.,.016),vec2(.042,.01)))); put(c, mix(vec3(.17,.22,.23), vec3(.6,.64,.57), smoothstep(.015,-.03,b.y+b.x*.3)), d); put(c, vec3(.36,.58,.24), max(d, b.y+.008+.004*sin(b.x*160.))); }
  float fog = noise(vec2(p.x*7.+uTime*.1, p.y*7.+uTime*.55))*.6+noise(vec2(p.x*15.-uTime*.2, p.y*14.+uTime*.9))*.4;
  c = mix(c, vec3(.96,1.,.98), sat(exp(-pow(length((p-vec2(cx,pool))*vec2(1.,1.8))/.17,2.))*(.35+.8*fog)));
  vec2 s = p-vec2(-e*.6,-.12); c += vec3(.95,.98,.6)*.26*smoothstep(1.,.1,length(s))*smoothstep(.35,.9,noise(vec2(atan(s.y,s.x)*13.,uTime*.12)));
  for (int k=0;k<2;k++) { vec2 b = vec2(k==0 ? p.x+e : e-p.x, 1.03-p.y); float sd = float(k)*3.;
    for (int i=0;i<7;i++){ float f = float(i), t = .1+f*.24+.05*sin(uTime*.8+f+sd), L = .25+.07*sin(f*5.+sd); vec2 dr = vec2(cos(t),sin(t)); float u = dot(b,dr)/L, v = dot(b,vec2(-dr.y,dr.x))/L+.35*u*u-.1*u;
      float lw = .15*sqrt(max(u*(1.-u),0.))*(1.-.4*u)*(.3+.7*smoothstep(.0,.35,abs(fract(u*17.-abs(v)*7.)-.5)*2.)); c = mix(c, mix(vec3(.02,.12,.09), vec3(.13,.42,.17), u*(.4+.6*hash1(f+sd))+.15*step(0.,v)), cov((abs(v)-lw)*L*.7)*step(0.,u)*step(u,1.)); } }
  return c; }`);

s('beach-top', 'Beach from above', 'മുകളിൽ നിന്ന് കടൽത്തീരം', KIT + `
vec3 scene(vec2 uv){ vec2 p = centre(uv); float t = uTime, e = .5*uRes.x/U;
  float s = p.y*.86+p.x*.42-.1+.05*sin(p.x*5.+1.)+.045*(noise(p*4.)-.5);                      // 0 at the shore, sand beyond
  float wet = noise(p*31.), lace = noise(p*24.+vec2(0.,t*.25)), big = noise(p*9.+vec2(t*.1,0.));
  float web = smoothstep(.17,.02,abs(lace-.5))*.75+smoothstep(.1,.0,abs(noise(p*47.-vec2(t*.2,0.))-.5))*.4;
  vec3 c = mix(vec3(.02,.3,.5), vec3(.05,.55,.65), smoothstep(-.8,-.35,s)); c = mix(c, vec3(.36,.85,.8), smoothstep(-.42,-.05,s)); c += .07*(noise(p*vec2(9.,26.)+vec2(t*.3,-t*.5))-.5)*smoothstep(0.,-.4,s);
  c = mix(c, vec3(.7,.95,.88), smoothstep(-.12,.0,s)*.7);
  float run = .035*sin(t*.75), edge = run+.03*(big-.5);
  vec3 sand = mix(vec3(.95,.82,.6), vec3(.99,.9,.72), noise(p*6.))+.035*(hash(floor((p+2.)*U*.5))-.5); sand = mix(sand, vec3(.76,.6,.42), smoothstep(.085,.045,s-.02*big)*.75);
  c = mix(c, sand, cov(edge-s));
  for (int i=0;i<4;i++){ float f = float(i), k = fract(f*.25+t*.045), at = mix(-.72, .0, k)+.035*(noise(p*5.+f*9.)-.5)+(k>.9 ? run*(k-.9)*10. : 0.), d = s-at; float on = smoothstep(0.,.25,k)*smoothstep(1.,.9,k);
    c = mix(c, c*vec3(.72,.86,.9), on*smoothstep(.0,.012,d)*smoothstep(.05,.01,d)); c = mix(c, vec3(1.), on*sat(smoothstep(-.1,.0,d)*smoothstep(.006,-.004,d)*(web*.9+.95*smoothstep(-.016,-.004,d)))); }
  float d = s-edge; c = mix(c, vec3(1.), sat(smoothstep(-.12,-.01,d)*step(d,0.)*web+.95*smoothstep(-.018,-.008,d)*cov(d)));
  vec2 k = p-vec2(-.17,.31); float r = length(k-vec2(.03,.035)), a = atan(k.y,k.x); c = mix(c, c*vec3(.62,.6,.68), smoothstep(.095,.08,r)); r = length(k);
  put(c, mix(vec3(1.), vec3(.95,.27,.25), smoothstep(-.06,.06,sin(a*5.)))*(1.02-.18*smoothstep(-.09,.09,k.x+k.y)), r-.082-.004*abs(sin(a*5.))); put(c, vec3(1.), r-.012);
  k = rot(-.5)*(p-vec2(.06,.38)); c = mix(c, c*.72, smoothstep(.006,-.004,box(k-vec2(.008,.012),vec2(.035,.075)))); put(c, mix(vec3(.1,.55,.75), vec3(1.), step(.5,fract(k.y*16.))), box(k,vec2(.033,.073)));
  for (int j=0;j<2;j++){ k = p-(j==0 ? vec2(e*1.02,.62*uRes.y/U*.62) : vec2(-e*1.0,.5*uRes.y/U-.03)); for (int h=0;h<2;h++){ vec2 q = h==0 ? k-vec2(.05,.06) : k; r = length(q); a = (atan(q.y,q.x)+float(j)+.02*sin(t+float(j)))/TAU*13.; float id = floor(a), v = (fract(a)-.5)*TAU/13.*r, L = .27*(.8+.2*hash1(id+float(j)*20.)), u = r/L;
      v += .06*u*u*sin(id*7.); float w = .055*sqrt(max(u*(1.-u),0.))*(.5+.5*abs(fract(u*16.-abs(v)*40.)-.5)*2.); float m = cov(abs(v)-w)*step(u,1.); if (h==0) c = mix(c, c*vec3(.6,.6,.68), m); else c = mix(c, mix(vec3(.12,.42,.18), vec3(.55,.75,.25), .6*u+.4*step(0.,v)), m); } }
  return c; }`);

s('city-night', 'City lights', 'നഗര രാത്രി', KIT + `
vec3 pick(float h){ return h<.4 ? vec3(1.,.66,.25) : h<.58 ? vec3(1.,.32,.45) : h<.74 ? vec3(.25,.78,1.) : h<.88 ? vec3(1.,.9,.7) : vec3(.72,.45,1.); }
vec3 scene(vec2 uv){ vec2 p = view(uv); float e = .5*uRes.x/uRes.y, hz = .62;
  vec2 q = p; q.x += step(hz,p.y)*(noise(vec2(p.x*30., p.y*60.-uTime*.6))-.5)*.02; q.y = p.y>hz ? hz-(p.y-hz)*1.25 : p.y;
  vec3 c = mix(vec3(.05,.06,.2), vec3(.3,.15,.42), smoothstep(.0,.36,q.y)); c = mix(c, vec3(.95,.42,.45), smoothstep(.25,.66,q.y)*.75);
  vec2 mo = p-vec2(.13,.13); c += vec3(.75,.7,1.)*.35*exp(-length(mo)*7.); put(c, vec3(1.,.96,.88)-.13*smoothstep(.38,.72,noise(mo*52.)*.65+noise(mo*120.+3.)*.35), length(mo)-.036);
  for (int l=0;l<3;l++){ float f = float(l), w = .088-.012*f, x = q.x+f*.037+4., k = floor(x/w), r = hash1(k+f*50.), top = hz-(.43-.12*f)*(.3+.7*r)-.02; vec2 g = vec2(x-(k+.5)*w, q.y-top); float wd = w*(.5-.13*hash1(k+7.+f*20.)), d = max(abs(g.x)-wd, -g.y); d = min(d, max(abs(g.x)-wd*.5, -g.y-.014*step(.4,r))); d = min(d, max(abs(g.x)-.0012, -g.y-.04*step(.7,r))); if (d>.004) continue;
    vec3 b = mix(vec3(.42,.2,.45), vec3(.09,.07,.19), f*.5); b = mix(b, b*1.5+vec3(.06,.01,.04), smoothstep(wd*.5,wd,g.x)); vec2 cell = vec2(.0105,.0135), id = floor(g/cell), o = abs(fract(g/cell)-.5); float on = step(.5,hash(id+k*3.+f*17.))*step(max(o.x-.27,o.y-.26),0.)*step(.012,g.y)*step(abs(g.x),wd-.004);
    b += on*pick(hash(id*1.7+k)*.5+step(.86,hash(id+9.))*.3)*(.4+.3*f)*(.75+.25*sin(uTime*.7+hash(id)*40.)*step(.8,hash(id+3.))); c = mix(c, b, cov(d)); }
  if (p.y>hz) c = mix(c*vec3(.7,.72,.95), vec3(.05,.05,.16), sat((p.y-hz)*1.7));
  for (int i=0;i<22;i++){ float f = float(i), b = fract(f*.618), z = fract(f*.293+.2), r = mix(.022,.085,z*z); vec2 o = vec2((fract(f*.7549)-.5)*2.*(e+.05)+.014*sin(uTime*.3+f), mix(.55,1.03,b*(1.3-.3*b))-.3*step(.9,z)*b+.008*sin(uTime*.4+f*2.));
    float d = length(p-o)-r; if (d<.01) { float bl = 1.-smoothstep(-.004,.004,d); c = screen(c, pick(hash1(f+11.))*bl*(.46+.38*smoothstep(-r*.4,0.,d))*(.72+.28*sin(uTime*(.5+hash1(f+1.))+f*3.))*(1.15-.5*z)); } }
  return c; }`);

s('rain-window', 'Rain on the window', 'ജനലിലെ മഴ', KIT + `
vec3 lights(vec2 p, float b){ vec3 c = mix(vec3(.1,.17,.24), vec3(.17,.27,.32), smoothstep(-.6,.5,p.y)); c = mix(c, vec3(.04,.08,.1), smoothstep(-b,b,p.y-.28));
  for (int i=0;i<9;i++){ float f = float(i), h = hash1(f+3.); vec2 o = vec2((hash1(f+20.)-.5)*1.5, .27-.33*h*h+.05*step(6.,f)); vec3 k = h<.35 ? vec3(1.,.62,.24) : h<.6 ? vec3(1.,.27,.22) : h<.8 ? vec3(1.,.86,.6) : vec3(.35,.85,.8); float r = .035+.04*hash1(f+40.); c += k*(1.-smoothstep(r-b,r+b,length(p-o)))*.75; }
  return c; }
vec3 scene(vec2 uv){ vec2 p = centre(uv), n = vec2(0.); float clear = 0., rim = 0.;
  for (int l=0;l<2;l++){ float f = float(l), w = .15-.045*f; vec2 q = p+vec2(f*.31,0.); float k = floor(q.x/w), r = hash1(k+f*40.+uSeed), sp = .1+.12*r, len = 2.4, y = fract(uTime*sp/len+r*7.3)*len-1.2; y += .025*sin(uTime*2.+r*30.)*sin(uTime*.7+r*9.);
    float x = (fract(q.x/w)-.5)*w+(r-.5)*w*.45+.008*sin(q.y*22.+r*20.); vec2 d = vec2(x, q.y-y); float R = (.017+.011*hash1(k+9.))*(1.-.15*f); float m = length(vec2(d.x, d.y*(d.y<0. ? .62 : .95)))/R;
    if (m<1.) { n += d/R*.24; clear = 1.; rim = max(rim, smoothstep(.72,1.,m)); }
    float tr = smoothstep(R*.75,R*.4,abs(x))*step(d.y,0.)*smoothstep(-.55,-.02,d.y); clear = max(clear, tr*.8);
    vec2 g = vec2(x, (fract(q.y*26.)-.5)/26.+.006*(hash1(floor(q.y*26.)+k)-.5)); float R2 = R*.42*smoothstep(-.5,0.,d.y)*hash1(floor(q.y*26.)+k*3.); if (d.y<0. && length(g)<R2) { n += g/R2*.2; clear = 1.; } }
  for (int l=0;l<2;l++){ float f = float(l), w = .052-.02*f; vec2 q = p+f*.017, id = floor(q/w), h = hash2(id+f*9.); vec2 d = (fract(q/w)-.5-(h-.5)*.6)*w; float life = fract(uTime*.07+h.x*5.+h.y*3.), R = w*.3*h.y*smoothstep(1.,.7,life)*smoothstep(0.,.1,life), m = length(d*vec2(1.,.88)); if (m<R) { n += d/R*.17; clear = 1.; rim = max(rim, .7*smoothstep(R*.6,R,m)); } }
  vec3 c = lights(p*vec2(1.,.8)-n, mix(.06, .012, clear)); c = mix(mix(c, vec3(.42,.52,.56), .24), c*1.12+.03, clear);
  c += .3*smoothstep(.12,.24,-n.y-n.x*.5)*clear; c *= 1.-.45*rim*smoothstep(-.1,.2,n.y);
  return c; }`);

s('highway', 'Highway drive', 'ഹൈവേ യാത്ര', KIT + PALM + `
vec3 scene(vec2 uv){ vec2 p = view(uv); p.x += .004*sin(uTime*.7); float hz = .47, t = uTime*.55; vec2 s = p-vec2(-.03,.39);
  vec3 c = mix(vec3(.16,.33,.53), vec3(.98,.62,.42), smoothstep(-.05,.36,p.y)); c = mix(c, vec3(1.,.85,.55), smoothstep(.27,.47,p.y));
  float n = fbm(vec2(p.x*1.9-uTime*.012, p.y*8.+2.)); c = mix(c, mix(vec3(.72,.4,.5), vec3(1.,.8,.6), smoothstep(.1,.4,p.y)), smoothstep(.5,.75,n)*.7);
  c += vec3(1.,.6,.3)*.5*exp(-length(s)*6.); put(c, vec3(1.,.96,.8), length(s)-.05);
  float h = hz-.09-.07*noise(vec2(p.x*3.5+2.,1.))-.02*noise(vec2(p.x*14.,1.)); put(c, vec3(.62,.45,.55), h-p.y); h = hz-.03-.05*noise(vec2(p.x*6.,8.))-.012*noise(vec2(p.x*30.,2.)); put(c, vec3(.33,.3,.4), h-p.y);
  if (p.y>hz) { float y = p.y-hz+.002, z = .16/y, x = p.x/y, a = abs(x); float px = 1.6/(U*y);
    vec3 g = mix(vec3(.34,.42,.2), vec3(.17,.3,.14), noise(vec2(x*3., z*4.+t*6.)))*(.85+.3*noise(vec2(x*16.,z*24.+t*36.))); g = mix(g, vec3(.68,.5,.33), smoothstep(1.02,.9,a));
    vec3 r = mix(vec3(.23,.24,.3), vec3(.3,.3,.36), noise(vec2(x*22.,z*9.+t*13.5))); r *= 1.-.13*smoothstep(.12,.0,abs(a-.36));
    r = mix(r, vec3(1.,.96,.85), smoothstep(px,-px,a-.018)*smoothstep(.0,.03,abs(fract(z*.9+t*1.35)-.5)-.2)); r = mix(r, vec3(1.,.8,.3), smoothstep(px,-px,abs(a-.74)-.014));
    c = mix(g, r, smoothstep(px,-px,a-.82)); c += vec3(1.,.6,.3)*.28*exp(-abs(p.x-s.x)*7.)*exp(-y*5.); c = mix(c, vec3(1.,.72,.5), .85*exp(-y*26.)); }
  for (int i=0;i<5;i++){ float z = 5.55-float(i)-fract(t*1.1), k = 1./z, id = 5.-float(i)+floor(t*1.1), side = p.x<0. ? -1. : 1.; vec2 b = vec2(side*(.62*k+.02), hz+.3*k), q = p-b; q.x *= side; float r = hash1(id*2.+side);
    vec3 tint = mix(vec3(.05,.1,.12), vec3(.72,.5,.48), smoothstep(1.2,6.,z)); if (abs(q.x)<.5*k && q.y<.02) put(c, tint, palm(q, vec2((-.18-.1*r)*k,-(.72+.25*r)*k), .33*k, r*9.)); }
  vec2 v = p-vec2(-.052+.006*sin(uTime*.5), .583+.0012*sin(uTime*9.)); c = mix(c, c*.45, 1.-smoothstep(.0,.012,ell(v-vec2(0.,.001),vec2(.052,.007))));
  float d = min(box(v-vec2(0.,-.026),vec2(.036,.012))-.008, max(box(v-vec2(0.,-.052),vec2(.022,.013))-.009, -1.)); put(c, vec3(.75,.2,.2), d); put(c, vec3(.35,.45,.55), box(v-vec2(0.,-.053),vec2(.019,.009))-.005); put(c, vec3(.1,.09,.12), box(vec2(abs(v.x)-.031,v.y+.004),vec2(.0055,.005))-.002);
  put(c, vec3(.93), box(v-vec2(0.,-.018),vec2(.0115,.0035))); vec2 l = vec2(abs(v.x)-.036,v.y+.031); put(c, vec3(1.,.55,.35), box(l,vec2(.0045,.0035))-.001); c += vec3(1.,.2,.1)*.35*exp(-length(l)*90.);
  return c; }`);

s('plane-clouds', 'Above the clouds', 'മേഘങ്ങൾക്ക് മീതെ', KIT + `
vec3 scene(vec2 uv){ vec2 p = view(uv); float hz = .4, e = .5*uRes.x/uRes.y; vec2 s = p-vec2(-.1,.3);
  vec3 c = mix(vec3(.07,.24,.56), vec3(.42,.68,.9), smoothstep(-.02,.3,p.y)); c = mix(c, vec3(1.,.86,.7), smoothstep(.2,.42,p.y)); c += vec3(1.,.72,.42)*.4*exp(-length(s)*6.);
  c = mix(c, vec3(1.,.9,.84), .4*smoothstep(.55,.8,noise(vec2(p.x*2.2+uTime*.01,p.y*22.)))*smoothstep(.05,.25,p.y)); c = mix(c, vec3(1.,.99,.92), cov(length(s)-.036)); c += .35*exp(-length(s)*24.);
  float far = hz-.018*noise(vec2(p.x*9.+uTime*.02,2.))-.01*noise(vec2(p.x*24.+uTime*.03,5.)); c = mix(c, vec3(1.,.87,.8), smoothstep(-.002,.004,p.y-far));
  if (p.y>hz) { float y = p.y-hz, z = 1./(y+.045); vec2 g = vec2(p.x*z*.75, z*.62+uTime*.16); float a = fbm(g), b = fbm(g+vec2(-.13,.17)), h = sat((a-b)*3.2+.5);
    vec3 k = mix(vec3(.45,.5,.74), vec3(.98,.93,.91), smoothstep(.22,.95,h*.6+a*.55)); k = mix(k, mix(vec3(.2,.4,.68), vec3(.32,.55,.78), a), smoothstep(.4,.24,a)*smoothstep(.02,.25,y)); k += vec3(1.,.72,.45)*.12*exp(-abs(p.x-s.x)*3.)*h; c = mix(c, k, smoothstep(.0,.1,y)*.9+.1*step(far,p.y)); c = mix(c, vec3(1.,.88,.8), exp(-y*22.)*.8); }
  float sh = .0025*sin(uTime*1.1); vec2 a0 = vec2(e+.05,.93), a1 = vec2(e*.5-.13,.565+sh), b0 = vec2(e+.05,1.25), b1 = vec2(e*.5-.115,.578+sh);
  float ta = (p.x-a1.x)/(a0.x-a1.x), top = mix(a1.y,a0.y,ta), low = mix(b1.y,b0.y,ta), d = max(max(top-p.y,p.y-low), a1.x-p.x)*.85; vec3 w = mix(vec3(.96,.96,.98), vec3(.55,.62,.75), smoothstep(0.,1.,(p.y-top)/max(low-top,1e-3))); float u = (p.y-top)/max(low-top,1e-3);
  w = mix(w, vec3(.4,.47,.6), .7*smoothstep(.012,.004,abs(u-.62))*step(.12,ta)); w = mix(w, vec3(.45,.5,.62), .6*smoothstep(.006,.002,abs(fract(ta*4.)-.5)*.2)*step(.62,u)); w += vec3(1.,.75,.5)*.16*smoothstep(.12,.0,u); c = mix(c, w, cov(d));
  vec2 f = p-a1; float tip = max(max(f.y-.012,-f.y-.1), abs(f.x-.006+.22*f.y)-.012+.055*max(-f.y,0.)); put(c, mix(vec3(.93,.3,.25), vec3(.98,.55,.4), smoothstep(-.02,-.1,f.y)), tip);
  c += vec3(1.,.3,.2)*exp(-length(f-vec2(-.002,.004))*120.)*step(.82,fract(uTime*.7));
  return c; }`);

s('starry-night', 'Starry night', 'നക്ഷത്രരാത്രി', KIT + `
vec3 sky(vec2 p){ vec3 c = mix(vec3(.02,.04,.14), vec3(.1,.17,.38), smoothstep(-.05,.45,p.y)); c = mix(c, vec3(.42,.33,.55), smoothstep(.28,.62,p.y)*.75);
  vec2 q = rot(.75)*(p-vec2(.0,.2)); float b = exp(-q.y*q.y*26.)*(.35+.9*noise(q*vec2(3.,6.)+3.)), n = noise(q*vec2(6.,17.)); c += b*(vec3(.24,.24,.42)*n+vec3(.22,.12,.22)*n*n);
  for (int l=0;l<2;l++){ float f = float(l), k = 34.+30.*f; vec2 g = p*k+f*7., id = floor(g), h = hash2(id); float r = length(fract(g)-.2-h*.6), m = hash(id+5.); float tw = .6+.4*sin(uTime*(1.+m*2.)+m*50.); c += mix(vec3(1.,.9,.75), vec3(.75,.88,1.), h.x)*smoothstep(.0,1.,1.-r*(5.5+f*2.-3.2*step(.93,m)))*step(.55-b*.4,m)*tw*1.1; }
  return c; }
vec3 scene(vec2 uv){ vec2 p = view(uv), s; float hz = .68, w = step(hz,p.y), y = p.y-hz; vec2 q = p;
  if (w>.5) { float z = 1./(y+.05); q.x += (noise(vec2(p.x*z*1.5, z*7.-uTime*.6))-.5)*(.012+y*.1); q.y = 2.*hz-p.y-(noise(vec2(p.x*z*3.+uTime*.2, z*15.))-.5)*.02; }
  vec3 c = sky(q); s = q-vec2(-.1,.23); float r = length(s); c += vec3(.75,.82,1.)*(.32*exp(-r*7.)+.3*exp(-r*22.)); vec3 moon = vec3(1.,.97,.87)*(.9+.1*smoothstep(-.06,.05,-s.x-s.y)); moon -= .09*smoothstep(.45,.62,noise(s*38.+2.)); put(c, moon, r-.062);
  float m = fract(uTime*.13+.02); vec2 a = vec2(.34-.42*m*2.2,.05+.2*m*2.2), d = a-vec2(-.13,.06); if (m<.4 && w<.5) { float u = seg(p, a, d); vec2 k = p-a; c += vec3(.9,.95,1.)*smoothstep(.0022,.0,u)*exp(-length(k)*14.)*smoothstep(.4,.25,m)*smoothstep(0.,.04,m); }
  float h = hz-.1-.17*(1.-abs(fract(q.x*1.7+.32)*2.-1.))-.03*noise(vec2(q.x*16.,1.))-.01*noise(vec2(q.x*60.,2.)); float snow = smoothstep(.055,.03,q.y-h-.03*noise(vec2(q.x*45.,3.)))*smoothstep(hz-.17,hz-.22,h); put(c, mix(vec3(.16,.2,.38), vec3(.6,.68,.88), snow*.75), h-q.y);
  h = hz-.045-.1*(1.-abs(fract(q.x*1.15+.8)*2.-1.))-.02*noise(vec2(q.x*20.,6.)); put(c, vec3(.08,.12,.25), h-q.y);
  float tw = .024, id = floor(q.x/tw), rr = hash1(id+2.); vec2 t = vec2((fract(q.x/tw)-.5)*tw, q.y-hz); float th = .04+.05*rr+.02*sin(id*.7); d.x = abs(t.x)-(.0115*(1.-fract((-t.y)/th*3.8)*.75)*sat(1.15+t.y/th)); put(c, vec3(.03,.06,.13), max(d.x, -t.y-th)); put(c, vec3(.03,.06,.13), hz-.012-q.y);
  if (w>.5) { c = mix(c*vec3(.72,.82,.95), vec3(.02,.05,.13), sat(y*1.9)); c += vec3(.85,.9,1.)*.45*exp(-abs(p.x+.1)/(.03+.12*y))*smoothstep(.5,.8,noise(vec2(p.x*20./(y+.2), 1./(y+.05)*9.-uTime*1.3))); }
  float g = .93-.035*noise(vec2(p.x*7.,4.))+.05*p.x; vec2 k = p-vec2(.12,.925); float tent = max(max(abs(k.x)-.075*sat((k.y+.085)/.085), k.y-.012), -k.y-.083); c += vec3(1.,.62,.25)*.3*exp(-length(k+vec2(0.,.02))*9.); put(c, vec3(.02,.05,.09), g-p.y); put(c, mix(vec3(1.,.72,.3), vec3(.85,.35,.14), smoothstep(.0,.075,abs(k.x)+.3*(k.y+.05)))*(.92+.08*sin(uTime*7.)*sin(uTime*3.1)), max(tent,k.y)); put(c, vec3(.35,.14,.08), max(abs(abs(k.x)-.002)-.0012, max(tent,k.y)));
  return c; }`);

s('coconut-grove', 'Coconut grove', 'തെങ്ങിൻതോപ്പ്', KIT + `
vec3 scene(vec2 uv){ vec2 p = centre(uv), hf = .5*uRes/U, sun = vec2(.06,-.1); float sd = length(p-sun);
  vec3 c = mix(vec3(.55,.83,.98), vec3(.1,.43,.83), smoothstep(0.,.95,sd)); float n = fbm(p*2.3+vec2(uTime*.03,3.)); c = mix(c, vec3(1.), smoothstep(.5,.78,n)*.85);
  c += vec3(1.,.95,.75)*(.55*exp(-sd*6.)+.6*exp(-sd*20.));
  for (int i=0;i<8;i++){ float f = float(i), h = hash1(f+2.), a = (f+.5+.35*(h-.5))/8.*TAU+.25; vec2 dr = vec2(cos(a),sin(a)), far = dr*length(hf)*1.35, k = dr*hf*mix(.62,1.02,hash1(f*3.+5.))*1.05+.008*vec2(sin(uTime*.7+f),cos(uTime*.6+f*2.)); float L = .27+.1*h;
    vec2 q = p-k; float r = length(q), light = sat(1.05-sd*1.1);
    float tr = cap(p, k, far, .009, .05), along = dot(p-k,dr); vec3 bark = mix(vec3(.3,.22,.16), vec3(.72,.58,.42), smoothstep(.03,-.03,dot(p-k,vec2(-dr.y,dr.x))))*(.8+.2*smoothstep(.2,.5,abs(fract(along*34./(1.+along*1.5))-.5))); if (tr<.003) c = mix(c, bark, cov(tr));
    if (r<L*1.05) { float th = (atan(q.y,q.x)+f*1.7+.03*sin(uTime+f))/TAU*15., id = floor(th), rn = hash1(id+f*20.), v = (fract(th)-.5)*TAU/15.*r, u = r/(L*(.78+.24*rn)); v += (rn-.5)*.16*u*u*L*2.;
      float w = L*.15*sqrt(max(u*(1.-u),0.))*(1.35-.5*u), cb = abs(fract(u*26.-abs(v)/L*22.)-.5)*2., d = max(abs(v)-w, (.3+.55*abs(v)/max(w,1e-4)-cb)*L*.014); d = min(d, abs(v)-.004*(1.-u)); d = max(d, (u-1.)*L);
      vec3 g = mix(vec3(.05,.24,.12), vec3(.2,.5,.16), rn); g = mix(g, vec3(.72,.9,.25), light*(.35+.4*u)); c = mix(c, g, cov(d));
      for (int j=0;j<4;j++){ float b = float(j)*1.6+f; vec2 o = q-vec2(cos(b),sin(b))*L*.075; put(c, mix(vec3(.2,.42,.12), vec3(.75,.8,.3), smoothstep(.02,-.02,o.x+o.y)), length(o)-L*.05); } } }
  c += vec3(1.,.93,.7)*(.16*exp(-sd*2.6)+.1*smoothstep(.75,.0,sd)*sat(sin(atan(p.y-sun.y,p.x-sun.x)*9.+uTime*.15)*.5+.2)); for (int i=0;i<3;i++){ float f = float(i)+1.; float r = length(p+sun*f*1.3)-.018*f; c += vec3(.5,.8,.6)*.09*smoothstep(.004,-.004,r); }
  return c; }`);

s('tharavadu', 'Old Kerala house', 'തറവാട്', KIT + PALM + `
vec3 tiles(vec2 q, vec3 a, vec3 b){ vec2 g = q*vec2(46.,40.); g.x += .5*mod(floor(g.y),2.); float r = hash(floor(g)); vec2 f = fract(g); return mix(a, b, r*.55+.45*f.y)*(.62+.38*smoothstep(.0,.3,f.y))*(.85+.15*smoothstep(.0,.2,min(f.x,1.-f.x))); }
float trap(vec2 q, float y0, float y1, float a, float b){ float t = sat((q.y-y0)/(y1-y0)); return max(max(y0-q.y,q.y-y1), (abs(q.x)-mix(a,b,t*(.75+.25*t)))*.8); }
vec3 scene(vec2 uv){ vec2 p = view(uv); float e = .5*uRes.x/uRes.y, k = clamp(e/.325,.5,1.13), gy = .74; vec2 q = (p-vec2(0.,gy))/k; float glow = .92+.05*sin(uTime*5.)+.03*sin(uTime*11.);
  vec3 c = mix(vec3(.1,.16,.37), vec3(.55,.36,.52), smoothstep(-.05,.4,p.y)); c = mix(c, vec3(1.,.62,.38), smoothstep(.25,.66,p.y));
  c = mix(c, vec3(1.,.7,.55), smoothstep(.52,.8,fbm(vec2(p.x*2.+uTime*.012, p.y*7.)))*.45*smoothstep(.0,.3,p.y)); vec2 st = p*26.; float sh = hash(floor(st)+3.); c += step(.9,sh)*smoothstep(.1,.0,length(fract(st)-.5))*smoothstep(.32,.0,p.y)*(.6+.4*sin(uTime*2.+sh*90.));
  put(c, vec3(.2,.19,.33), palm(p-vec2(-e+.05,gy), vec2(.05,-.55), .2, 2.)); put(c, vec3(.2,.19,.33), palm(p-vec2(e-.02,gy), vec2(-.03,-.61), .19, 5.)); if (e>.6) put(c, vec3(.2,.19,.33), palm(p-vec2(e-.28,gy), vec2(.05,-.47), .17, 8.));
  float h = gy-.13-.1*noise(vec2(p.x*9.,2.))-.03*noise(vec2(p.x*34.,2.)); put(c, vec3(.12,.15,.25), h-p.y);
  vec3 g = mix(vec3(.72,.5,.36), vec3(.42,.27,.24), smoothstep(gy,1.,p.y)); g *= .9+.2*noise(vec2(p.x*24.,p.y*60.)); g = mix(g, vec3(1.,.72,.36), .5*glow*exp(-length((p-vec2(0.,gy+.03))*vec2(1.6,4.))*4.)); c = mix(c, g, cov(gy-p.y));
  // walls and veranda in lamp light
  float d = max(abs(q.x)-.236, max(q.y,-q.y-.22)); vec3 w = mix(vec3(.35,.17,.12), vec3(1.,.72,.38), exp(-length((q-vec2(0.,-.1))*vec2(1.,1.3))*5.)*glow); put(c, w, d);
  put(c, vec3(.3,.13,.08), box(q-vec2(0.,-.1),vec2(.036,.076))); put(c, mix(vec3(.62,.33,.16), vec3(.45,.2,.1), step(0.,q.x)), box(vec2(abs(q.x)-.0155,q.y+.098),vec2(.0135,.07))); put(c, vec3(1.,.8,.4), length(vec2(abs(q.x)-.006,q.y+.095))-.0028);
  vec2 wn = vec2(abs(q.x)-.128, q.y+.115); put(c, vec3(.33,.15,.09), box(wn,vec2(.034,.04))); put(c, mix(vec3(1.,.83,.45), vec3(.95,.6,.25), smoothstep(-.03,.03,wn.y))*glow, max(box(wn,vec2(.028,.034)), .0016-abs(fract(wn.x*107.)-.5)/107.+.0));
  // floor, steps, pillars
  put(c, vec3(.55,.2,.15), box(q-vec2(0.,-.012),vec2(.25,.012))); put(c, vec3(.76,.33,.24), box(q-vec2(0.,-.0225),vec2(.25,.0025))); for (int i=0;i<3;i++){ float f = float(i); put(c, vec3(.68,.31,.23)-.1*f, box(q-vec2(0.,-.012+.012*f),vec2(.06+.013*f,.006))); put(c, vec3(.88,.5,.36), box(q-vec2(0.,-.0175+.012*f),vec2(.06+.013*f,.0012))); }
  float px = abs(abs(q.x)-.142)-.062; float pl = abs(q.y+.12); d = max(abs(px)-.0075-.004*smoothstep(.07,.09,pl), pl-.098); put(c, mix(vec3(.5,.27,.15), vec3(.23,.1,.07), smoothstep(-.006,.008,px)), d);
  // lower roof
  d = trap(q, -.335, -.198, .185, .3); if (d<.004) { vec3 t = tiles(vec2(q.x/mix(.7,1.,sat((q.y+.335)/.137)),q.y), vec3(.42,.17,.13), vec3(.83,.4,.25)); t = mix(t, vec3(1.,.6,.36), .35*smoothstep(-.29,-.335,q.y)); put(c, t, d); } put(c, vec3(.25,.11,.08), max(abs(q.y+.199)-.005, abs(q.x)-.305)); put(c, vec3(.95,.66,.34), max(abs(q.y+.193)-.0035+.004*abs(sin(q.x*170.)), abs(q.x)-.302));
  // upper storey
  put(c, vec3(.42,.2,.13), max(abs(q.x)-.165, abs(q.y+.355)-.03)); put(c, mix(vec3(1.,.8,.42), vec3(.5,.25,.15), step(.32,abs(fract(q.x*38.)-.5)*1.4))*glow, max(abs(q.x)-.155, abs(q.y+.355)-.013));
  d = trap(q, -.485, -.372, .1, .215); if (d<.004) { vec3 t = tiles(vec2(q.x/mix(.6,1.,sat((q.y+.485)/.113)),q.y+.5), vec3(.42,.17,.13), vec3(.86,.42,.26)); t = mix(t, vec3(1.,.62,.4), .4*smoothstep(-.44,-.485,q.y)); put(c, t, d); } put(c, vec3(.25,.11,.08), max(abs(q.y+.373)-.0045, abs(q.x)-.219)); put(c, vec3(.55,.24,.16), max(abs(q.y+.486)-.0045, abs(q.x)-.104));
  // carved gable
  vec2 a = q-vec2(0.,-.545); d = max(abs(a.x)*.86-(a.y)*.62*(.8+1.6*a.y), a.y-.135); put(c, vec3(.33,.13,.09), d); float dd = d+.012; vec3 lat = mix(vec3(.72,.42,.22), vec3(.3,.13,.08), step(.0,sin(atan(a.x,a.y-.15)*26.))); put(c, mix(lat, vec3(1.,.76,.4), .3), max(dd, .0)); put(c, vec3(.93,.62,.32), abs(length(a-vec2(0.,.135))-.03)-.003+step(.12,a.y)); put(c, vec3(.33,.13,.09), max(abs(a.x)-.0025, abs(a.y+.012)-.018)); put(c, vec3(1.,.8,.42), length(a-vec2(0.,-.033))-.0045);
  // hanging lamp and floor lamps
  vec2 l = q-vec2(.003*sin(uTime*.9)*1.,-.165); put(c, vec3(.75,.55,.25), max(abs(l.x)-.0012, abs(l.y+.02)-.02)); put(c, vec3(.85,.62,.28), max(ell(l-vec2(0.,.002),vec2(.017,.009)), -l.y+.002)); vec2 fl = l-vec2(0.,-.008); put(c, vec3(1.,.93,.62), ell(fl,vec2(.0035,.0085))); c += vec3(1.,.62,.22)*.55*glow*exp(-length(l)*16.);
  l = vec2(abs(q.x)-.098, q.y+.0); put(c, vec3(.72,.5,.2), min(max(abs(l.x)-.0022, max(l.y,-l.y-.06)), min(ell(l-vec2(0.,-.002),vec2(.015,.005)), max(ell(l-vec2(0.,-.058),vec2(.0135,.0055)), -.062-l.y)))); put(c, vec3(1.,.93,.62), ell(l-vec2(.0,-.071),vec2(.0035,.009))); c += vec3(1.,.6,.2)*.4*glow*exp(-length(l-vec2(0.,-.07))*22.);
  // tulasi platform
  vec2 t = (p-vec2(-e*.55,.87))/.9; put(c, c*.7, ell(t-vec2(.01,.052),vec2(.075,.012))); put(c, vec3(.88,.8,.72), box(t-vec2(0.,.03),vec2(.052,.02))); put(c, vec3(.97,.9,.8), box(t-vec2(0.,-.005),vec2(.036,.02))); put(c, vec3(.7,.3,.22), box(t-vec2(0.,-.024),vec2(.041,.004))); put(c, vec3(1.,.75,.35), ell(t-vec2(0.,.0),vec2(.006,.009))); put(c, vec3(.3,.22,.15), max(abs(t.x)-.0022, abs(t.y+.045)-.022)); d = 1.; for (int i=0;i<7;i++){ float f = float(i); d = min(d, ell(rot(.5*sin(f*2.4))*(t-vec2(.023*sin(f*2.4+.4)*(1.1-f*.1),-.048-.0105*f)),vec2(.0175,.0085))); } put(c, mix(vec3(.1,.2,.15), vec3(.25,.4,.22), smoothstep(-.03,-.1,t.y)), d);
  return c*(1.-.25*smoothstep(.5,1.2,length((uv-.5)*vec2(1.3,1.5)))); }`);

s('village-path', 'Village path', 'നാട്ടുവഴി', KIT + PALM + `
vec3 scene(vec2 uv){ vec2 p = view(uv); float hz = .46, e = .5*uRes.x/uRes.y; vec2 s = p-vec2(.09,.33);
  vec3 c = mix(vec3(.45,.74,.86), vec3(1.,.9,.68), smoothstep(-.05,.42,p.y)); c = mix(c, vec3(1.,.97,.88), smoothstep(.5,.75,fbm(vec2(p.x*2.1-uTime*.012,p.y*6.+4.)))*.6); c += vec3(1.,.78,.4)*.45*exp(-length(s)*5.); put(c, vec3(1.,.98,.86), length(s)-.043);
  float h = hz-.06-.07*noise(vec2(p.x*3.+4.,1.))-.015*noise(vec2(p.x*15.,1.)); put(c, vec3(.62,.77,.76), h-p.y);
  float w = .125, k = floor(p.x/w), r = hash1(k+9.); vec2 q = vec2((fract(p.x/w)-.5)*w, p.y-hz); put(c, vec3(.36,.56,.5), palm(q, vec2((r-.5)*.03,-.12-.07*r), .062, r*20.));
  h = hz-.018-.03*noise(vec2(p.x*11.,8.))-.014*noise(vec2(p.x*50.,2.)); put(c, vec3(.27,.48,.36), h-p.y);
  if (p.y>hz) { float y = p.y-hz+.004, z = .2/y; float cx = .02+.13*sin(z*1.15+.4)*min(1.,y*4.)*exp(-y*1.4)-.05*y, a = (p.x-cx)/y, m = abs(a);
    float wind = noise(vec2(a*1.5-uTime*.5, z*2.+uTime*.3)); vec3 g = mix(vec3(.33,.62,.17), vec3(.72,.85,.32), wind); float rows = abs(fract(a*4.5)-.5)*2.; g *= .78+.22*smoothstep(.1,.5,rows); g *= .85+.3*noise(vec2(p.x*220.,p.y*50.+rows*3.)); g = mix(g, vec3(.2,.44,.17), smoothstep(.05,.0,abs(fract(z*.8)-.5)*.2)*.55*smoothstep(.0,.2,y));
    vec3 d = mix(vec3(.72,.42,.27), vec3(.86,.58,.38), noise(vec2(a*14.,z*13.))); d = mix(d, vec3(.93,.72,.5), smoothstep(.11,.04,abs(m-.17))*.7); d = mix(d, vec3(.45,.6,.22), smoothstep(.055,.02,m+.03*noise(vec2(z*30.,1.)))); 
    float ed = .34+.05*noise(vec2(z*24.,a>0. ? 1. : 7.)); c = mix(g, d, smoothstep(ed+.012,ed-.012,m)); c = mix(c, vec3(.2,.42,.14), smoothstep(.05,.0,abs(m-ed-.03))*.6); c = mix(c, vec3(1.,.92,.7), .75*exp(-y*13.)); }
  // someone walking under an umbrella
  float st = uTime*3.2, bob = .0016*abs(sin(st)); vec2 v = (p-vec2(.017,.602+bob))/.62; put(c, c*.62, ell(v-vec2(-.02,.002),vec2(.045,.006))); float lg = .012*sin(st);
  put(c, vec3(.45,.28,.2), min(cap(v,vec2(-.008,-.05),vec2(-.008+lg,-.003),.006,.005), cap(v,vec2(.008,-.05),vec2(.008-lg,-.003),.006,.005))); put(c, mix(vec3(1.,.98,.9), vec3(.85,.8,.75), smoothstep(-.01,.02,v.x)), max(abs(v.x)-.019-.06*max(v.y+.1,0.), max(-v.y-.105,v.y+.022))); put(c, vec3(.92,.7,.25), max(abs(v.y+.026)-.0022, abs(v.x)-.0245));
  put(c, vec3(.25,.45,.75), smin(cap(v,vec2(0.,-.15),vec2(0.,-.105),.0205,.018), cap(v,vec2(.018,-.153),vec2(.026,-.12),.008,.007), .01)); put(c, vec3(.38,.24,.18), min(length(v-vec2(0.,-.188))-.0135, cap(v,vec2(.026,-.12),vec2(.016,-.145),.006,.005))); put(c, vec3(.1,.08,.1), max(length(v-vec2(0.,-.192))-.0145, v.y+.188)); put(c, vec3(.2,.17,.2), seg(v,vec2(.016,-.13),vec2(.012,-.25))-.0015); vec2 u = v-vec2(.011,-.212); float ur = length(u*vec2(1.,1.25)); put(c, mix(vec3(.12,.1,.16), vec3(.32,.28,.4), smoothstep(.02,-.06,u.x+u.y)), max(ur-.062, u.y-.008+.006*abs(sin(u.x*76.))));
  // near palms and egrets
  put(c, vec3(.12,.3,.2), palm(p-vec2(-e-.01,1.03), vec2(.09,-.81), .25, 3.)); put(c, vec3(.16,.35,.23), palm(p-vec2(e+.03,.9), vec2(-.06,-.6), .19, 6.));
  for (int i=0;i<4;i++){ float f = float(i); vec2 b = p-vec2(mod(.1+.09*f+uTime*.03+e, 2.*e+.2)-e-.1, .17+.035*sin(f*2.6)+.006*sin(uTime*1.4+f)); b.x = abs(b.x); float fl = sin(uTime*6.+f*2.); put(c, vec3(1.), max(abs(b.y+b.x*fl*.7-b.x*b.x*22.*fl)-.0022*(1.-b.x*50.), b.x-.018)); }
  return c; }`);

cat = 'people';
s('viewpoint', 'Looking at the sunset', 'അസ്തമയം നോക്കി', KIT + FIG + `
vec3 scene(vec2 uv){ vec2 p = view(uv), s = p-vec2(0.,.42); float e = .5*uRes.x/uRes.y;
  vec3 c = mix(vec3(.2,.16,.42), vec3(.93,.42,.42), smoothstep(-.1,.36,p.y)); c = mix(c, vec3(1.,.74,.42), smoothstep(.22,.6,p.y)); c += vec3(1.,.5,.2)*.4*exp(-length(s)*4.);
  float n = fbm(vec2(p.x*1.5+uTime*.02, p.y*7.-p.x)); c = mix(c, mix(vec3(.5,.22,.46), vec3(1.,.66,.46), smoothstep(.05,.45,p.y)), smoothstep(.48,.75,n)*.7);
  put(c, mix(vec3(1.,.96,.75), vec3(1.,.7,.36), smoothstep(.26,.58,p.y)), length(s)-.165);
  for (int i=0;i<4;i++){ float f = float(i), h = .52+.055*f-.05*sin(p.x*(5.-.6*f)+f*2.+1.)-.03*noise(vec2(p.x*(9.+4.*f),f*3.)); c = mix(c, vec3(1.,.72,.5), .5*smoothstep(h-.05,h,p.y)*(1.-f*.2)); put(c, mix(vec3(.86,.44,.42), vec3(.3,.16,.34), f/3.), h-p.y); }
  c = mix(c, vec3(1.,.68,.52), .4*smoothstep(.62,.72,p.y)*smoothstep(.86,.74,p.y)*(.5+.5*noise(vec2(p.x*4.-uTime*.1,p.y*14.))));
  float g = .835+.035*sin(p.x*4.+.6)+.12*smoothstep(.12,e+.2,abs(p.x))-.02*noise(vec2(p.x*13.,1.))-.008*noise(vec2(p.x*47.,2.));
  float w = sin(uTime*2.2+p.y*30.), k = .43; vec2 q = (p-vec2(0.,.838))/k; q.x -= .002*sin(uTime*1.1)*(-q.y); vec3 ink = vec3(.1,.06,.16); float d = 1.;
  if (abs(q.x)<.35 && q.y>-1.1) { d = fig(q, vec4(-.135,-.63,-.12,-.5), vec4(.135,-.63,.12,-.5), vec4(-.055,-.25,-.06,-.01), vec4(.06,-.25,.075,-.01));
    d = min(d, box(q-vec2(0.,-.665), vec2(.075,.1))-.028); d = min(d, cap(q, vec2(-.085,-.785), vec2(.085,-.785), .022, .022));                                  // backpack and roll
    d = min(d, length(q-vec2(0.,-.955))-.052); d = min(d, ell(q-vec2(.0,-.945), vec2(.062,.05)));
    vec2 h = q-vec2(.0,-.835); float sf = .012*sin(uTime*3.+h.x*30.)*h.x*9.; d = min(d, max(max(abs(h.y-.05*h.x+sf)-.02-.06*h.x, h.x-.2+.3*abs(h.y+.02)), -h.x)*.9); d = min(d, cap(q, vec2(-.03,-.84), vec2(.03,-.84), .024, .024)); d = min(d, max(abs(q.x)-.1-.06*max(q.y+.5,0.)-.004*w, max(-q.y-.55, q.y+.4))); }
  float rim = smoothstep(-.016,-.001,d)*smoothstep(-.35,-.9,q.y); vec3 body = mix(ink, vec3(1.,.55,.3), rim*.85); c = mix(c, body, cov(d*k));
  float gr = 1.; for (int i=0;i<2;i++){ float f = float(i), u = (p.x+(.9-p.y)*(.2*sin(f*3.+.5)+.05*sin(uTime*1.3+p.x*8.)))*(58.-14.*f)+f*4.; gr = min(gr, g-(.008+.03*hash1(floor(u)+f*20.))*(1.-abs(fract(u)*2.-1.))-p.y); }
  put(c, mix(vec3(.13,.07,.17), vec3(.05,.03,.09), smoothstep(g,1.,p.y)), min(gr, g-p.y)); c = mix(c, vec3(1.,.5,.3), .35*smoothstep(.004,.0,abs(p.y-g))*smoothstep(.3,.0,abs(p.x)));
  return c; }`);

s('couple', 'Couple by the sea', 'കടൽത്തീരത്ത് രണ്ടുപേർ', KIT + FIG + `
vec2 pair(vec2 q, float t){ // distance, colour index
  float sw = .012*sin(t*2.4), w = sin(t*2.+q.y*9.); vec2 m = q-vec2(-.17,0.), a = (q-vec2(.16,0.))/.92; vec2 r = vec2(1.,0.);
  if (m.x<.2) { float d = fig(m, vec4(-.14,-.62,-.12,-.48), vec4(.135,-.61,.155,-.475), vec4(-.05,-.25,-.05+sw,-.01), vec4(.055,-.25,.06-sw,-.01)); float lower = max(abs(m.x+.003*w*(m.y+.5))-.077-.05*(m.y+.5), max(-m.y-.55, m.y+.11)); d = min(d, lower); d = min(d, ell(m-vec2(0.,-.95),vec2(.062,.055))); float arm = min(cap(m,vec2(-.14,-.62),vec2(-.12,-.48),.024,.016), cap(m,vec2(.135,-.61),vec2(.155,-.475),.024,.016)); r = vec2(d, arm<.0 ? 4. : m.y>-.545 && m.y<-.105 ? (abs(m.y+.125)<.012 ? 5. : 1.) : m.y>-.1 ? 4. : m.y<-.905 ? 0. : m.y<-.83 ? 4. : 2.); }
  if (a.x>-.24) { float d = fig(a, vec4(-.14,-.62,-.2,-.51), vec4(.13,-.61,.1,-.48), vec4(-.03,-.25,-.03-sw,-.02), vec4(.04,-.25,.05+sw,-.02)); float sk = max(abs(a.x-.012*w*(a.y+.5))-.076-.13*(a.y+.52)*(a.y+.52)*3.-.03*(a.y+.5), max(-a.y-.56, a.y+.012)); d = min(d, sk);
    vec2 h = a-vec2(0.,-.93); float hair = min(ell(h-vec2(0.,-.012),vec2(.064,.07)), max(abs(h.x-.012*w*max(h.y,0.)*6.-.05*max(h.y,0.))-.055+.07*max(h.y,0.), max(-h.y, h.y-.34))); float fx = a.x-.03, fl = max(abs(a.y+.6-1.1*fx+1.6*fx*fx-.05*sin(t*2.6-fx*22.)*fx*6.)-.03-.2*fx, max(-fx, fx-.24+.25*abs(a.y+.42))); float id = hair<.0 ? (abs(h.y-.075)<.017 && h.x>-.06 ? 5. : 0.) : a.y>-.03 ? 4. : a.y<-.8 || min(cap(a,vec2(-.14,-.62),vec2(-.2,-.51),.024,.016), cap(a,vec2(.13,-.61),vec2(.1,-.48),.024,.016))<0. ? 4. : 3.; d = min(d, hair); if (fl<d) { id = 6.; d = fl; } if (d<r.x) r = vec2(d*.92, id); }
  return r; }
vec3 scene(vec2 uv){ vec2 p = view(uv), s = p-vec2(.0,.36); float hz = .465, gy = .76, e = .5*uRes.x/uRes.y;
  vec3 c = mix(vec3(.33,.32,.62), vec3(.98,.58,.6), smoothstep(-.1,.32,p.y)); c = mix(c, vec3(1.,.83,.62), smoothstep(.2,.52,p.y)); c = mix(c, vec3(1.,.8,.76), smoothstep(.5,.78,fbm(vec2(p.x*1.6-uTime*.015,p.y*6.)))*.55);
  c += vec3(1.,.6,.4)*.35*exp(-length(s)*5.); put(c, vec3(1.,.95,.83), length(s)-.105);
  float shore = .665+.015*sin(p.x*5.+1.)+.012*sin(uTime*.8)+.01*noise(vec2(p.x*12.,uTime*.3));
  if (p.y>hz) { float y = p.y-hz, z = 1./(y+.04), rp = noise(vec2(p.x*z*1.7+uTime*.2, z*8.-uTime*.9)); vec3 sea = mix(vec3(1.,.72,.58), vec3(.36,.36,.62), smoothstep(0.,.17,y+.05*(rp-.5))); sea = mix(sea, vec3(1.,.93,.78), exp(-abs(p.x)/(.05+.4*y))*smoothstep(.35,.7,rp)*.9); c = mix(c, sea, cov(hz-p.y));
    vec3 sand = mix(vec3(.72,.5,.55), vec3(.93,.7,.6), smoothstep(shore,shore+.16,p.y)); sand = mix(sand, vec3(1.,.8,.68), .55*exp(-abs(p.x)*5.)*smoothstep(shore+.16,shore,p.y)); sand *= .97+.06*hash(floor(p*U*.6)); c = mix(c, sand, cov(shore-p.y)); float fo = p.y-shore; c = mix(c, vec3(1.,.97,.95), smoothstep(.012,.0,abs(fo+.004))*(.6+.4*noise(p*60.))+.5*smoothstep(-.05,.0,fo)*step(fo,0.)*smoothstep(.45,.75,noise(vec2(p.x*24.,p.y*60.)))); }
  float k = .47; vec2 q = (p-vec2(0.,gy+.002*sin(uTime*4.8)))/k; float mir = step(0.,q.y); if (mir>.5) { q.y *= -1.; q.x += .02*(noise(vec2(q.x*8.,q.y*22.+uTime))-.5)*min(1.,-q.y*8.); }
  if (abs(q.x)<.5 && q.y>-1.05) { vec2 r = pair(q, uTime); vec3 k2 = r.y<.5 ? vec3(.12,.07,.13) : r.y<1.5 ? vec3(1.12,1.07,1.02)*(.9+.1*smoothstep(-.6,.6,sin(q.x*150.+q.y*14.))) : r.y<2.5 ? vec3(.22,.36,.6) : r.y<3.5 ? vec3(.8,.2,.34) : r.y<4.5 ? vec3(.5,.3,.27) : r.y<5.5 ? vec3(1.,.86,.5) : vec3(.93,.4,.42);
    k2 *= mix(vec3(.66,.56,.7), vec3(1.), .45+.4*smoothstep(-.1,.1,-abs(q.x)+.14)); k2 = mix(k2, vec3(1.,.72,.5), .75*smoothstep(-.012,-.001,r.x)*step(r.y,6.5)); c = mix(c, mix(k2, c, mir*(.55+.45*smoothstep(-.1,-.75,q.y))), cov(r.x*k)); }
  c = mix(c, c*.7, .7*(1.-smoothstep(.0,.012,ell(p-vec2(.0,gy+.003),vec2(.15,.007)))));
  return c; }`);

s('friends', 'Friends jumping', 'കൂട്ടുകാരുടെ ചാട്ടം', KIT + FIG + `
vec3 scene(vec2 uv){ vec2 p = view(uv), s = p-vec2(.03,.5); float hz = .6, e = .5*uRes.x/uRes.y, gy = .83;
  vec3 c = mix(vec3(.09,.42,.62), vec3(.98,.72,.42), smoothstep(-.1,.5,p.y)); c = mix(c, vec3(1.,.9,.6), smoothstep(.36,.62,p.y)); c = mix(c, vec3(1.,.93,.8), smoothstep(.5,.78,fbm(vec2(p.x*1.8+uTime*.02,p.y*6.+5.)))*.6);
  float a = atan(s.y,s.x); c += vec3(1.,.85,.45)*(.45*exp(-length(s)*4.)+.1*smoothstep(-.2,1.,sin(a*14.+uTime*.25))*smoothstep(.8,.05,length(s))*step(p.y,hz)); put(c, vec3(1.,.98,.85), length(s)-.085);
  if (p.y>hz) { float y = p.y-hz, z = 1./(y+.04), n = noise(vec2(p.x*z*1.8+uTime*.3, z*8.-uTime)); c = mix(vec3(1.,.78,.45), vec3(.1,.45,.6), smoothstep(0.,.13,y+.05*(n-.5))); c = mix(c, vec3(1.,.96,.75), exp(-abs(p.x-.03)/(.05+.5*y))*smoothstep(.35,.7,n)); }
  float shore = gy-.075+.012*sin(p.x*6.+uTime*.6); c = mix(c, vec3(1.,.97,.9), smoothstep(.012,.0,abs(p.y-shore+.006))); vec3 sand = mix(vec3(.93,.72,.45), vec3(.7,.46,.3), smoothstep(shore,1.,p.y))*(.94+.12*noise(p*vec2(9.,34.))); put(c, sand, shore-p.y);
  float n = e<.4 ? 4. : e<.7 ? 5. : 7., w = min(.135, 2.*e*.98/n), id = floor(p.x/w+n*.5); 
  for (int i=-1;i<2;i++){ float f = id+float(i); if (f<0. || f>n-1.) continue; float r = hash1(f*3.+2.), ph = uTime*1.15+f*.17+.35*r, j = fract(ph), up = 4.*j*(1.-j); up = max(up*1.35-.35,0.); float fold = up, k = (.3+.035*sin(f*2.7)); vec2 q = p-vec2((f+.5-n*.5)*w, gy+.02*sin(f*4.)); put(c, sand*.62, ell(q-vec2(0.,.004), vec2(.05-.022*up,.006)));
    q.y += up*(.12+.05*r); q /= k; if (q.x*q.x>.16 || q.y<-1.4 || q.y>.1) continue; q = rot(.1*sin(f*5.)*up)*q; float o = r*2.-1., wv = .02*sin(uTime*9.+f);
    vec4 al = mix(vec4(-.15,-.66,-.12,-.54), vec4(-.19-.03*o,-.9,-.17-.06*r,-1.07+wv), smoothstep(0.,.5,up)), ar = mix(vec4(.15,-.66,.12,-.54), vec4(.19,-.88+.05*o,.22-.05*r,-1.06-wv), smoothstep(0.,.5,up));
    vec4 ll = mix(vec4(-.05,-.25,-.05,-.01), r>.5 ? vec4(-.17,-.36,-.12,-.16) : vec4(-.16,-.27,-.27,-.07), fold), lr = mix(vec4(.05,-.25,.05,-.01), r>.35 ? vec4(.17,-.3,.27,-.1) : vec4(.13,-.37,.03,-.2), fold);
    float d = fig(q, al, ar, ll, lr); bool girl = hash1(f+11.)>.5; if (girl) { vec2 h = q-vec2(0.,-.95); d = min(d, ell(h,vec2(.07,.066))); float lift = .12-.2*up; vec2 hs = vec2(abs(h.x),h.y); d = min(d, cap(hs, vec2(.035,.0), vec2(.075+.02*up,lift), .036, .012)); d = min(d, cap(hs, vec2(.02,-.01*up), vec2(.045+.02*up,lift*1.15), .036, .01)); d = min(d, max(abs(q.x)-.075-.24*(q.y+.52)*(.6+.8*up), max(-q.y-.55,q.y+.36))); } else d = min(d, ell(q-vec2(0.,-.955),vec2(.061,.048)));
    float hue = fract(f*.29+.02); vec3 sh = mix(vec3(.13,.07,.16), .55*hsv2rgb(vec3(hue,.65,.8)), .5); vec3 b = q.y<-.85 || q.y>-.36 ? vec3(.13,.07,.14) : q.y>-.52 && !girl ? vec3(.1,.12,.22) : sh; b = mix(b, vec3(1.,.78,.4), .9*smoothstep(-.02,-.002,d)*smoothstep(-.1,.9,.5+q.x*2.*sign(s.x-p.x+q.x*k)-q.y*.2)); c = mix(c, b, cov(d*k)); }
  return c; }`);

s('kite', 'Child with a kite', 'പട്ടം പറത്തുന്ന കുട്ടി', KIT + FIG + `
vec3 scene(vec2 uv){ vec2 p = view(uv); float e = .5*uRes.x/uRes.y, t = uTime;
  vec3 c = mix(vec3(.13,.5,.87), vec3(.72,.92,.98), smoothstep(-.05,.75,p.y)); float n = fbm(vec2(p.x*2.2+t*.035,p.y*3.4+1.)), m = noise(vec2(p.x*2.2+t*.035-.12,p.y*3.4+1.2)); c = mix(c, mix(vec3(.8,.88,.97), vec3(1.), smoothstep(.0,.3,n-m*.35+.1)), smoothstep(.55,.68,n-.12*smoothstep(.25,.0,p.y)));
  float h = .69-.06*sin(p.x*3.1+2.2)-.035*sin(p.x*7.); put(c, mix(vec3(.52,.8,.68), vec3(.66,.88,.7), smoothstep(h,.85,p.y)), h-p.y); h = .74+.05*sin(p.x*3.7+.4); put(c, mix(vec3(.42,.74,.42), vec3(.55,.82,.42), smoothstep(h,.95,p.y)), h-p.y);
  float g = .845-.055*cos((p.x+.05)*3.2); vec3 gr = mix(vec3(.62,.85,.3), vec3(.24,.6,.24), smoothstep(g,1.02,p.y)); gr *= .93+.14*noise(vec2(p.x*90.+p.y*20.,p.y*26.));
  vec2 k = vec2(.115+.035*sin(t*.7), .2+.03*sin(t*1.1)), ch = vec2(-.12,.8), hd = ch+vec2(.055,-.205); // kite, child, hand
  float u = sat(dot(p-hd,k-hd)/dot(k-hd,k-hd)); vec2 kd = k-hd, on = mix(hd,k,u)+vec2(-kd.y,kd.x)*.55*u*(1.-u); put(c, vec3(.3,.36,.48), length(p-on)-.0013);
  vec2 q = rot(-.42-.12*sin(t*.9))*(p-k); for (int i=0;i<2;i++){ float f = float(i), y = q.y-.082, x = q.x-(.014+.012*y*8.)*sin(y*30.-t*5.+f*1.4)*min(1.,y*14.)-(f-.5)*.02*y*10.; put(c, f<.5 ? vec3(1.,.78,.2) : vec3(.95,.3,.36), max(abs(x)-.0055, max(-y, y-.17+.03*f))); }
  float d = max(abs(q.x)/.062+(q.y<-.02 ? (-.02-q.y)/.062 : (q.y+.02)/.105), .0)-1.; vec3 kc = q.x*(q.y+.02)>0. ? vec3(.95,.27,.33) : vec3(1.,.8,.22); if (q.y>-.02) kc = kc.g>.5 ? vec3(.2,.68,.62) : kc; put(c, kc*(.93+.1*step(0.,q.x)), d*.05); put(c, vec3(1.,.97,.9), max(min(abs(q.x),abs(q.y+.02))-.0014, d*.05));
  float bl = 1.; for (int i=0;i<2;i++){ float f = float(i), a = (p.x+(.9-p.y)*(.22*sin(f*3.+.5)+.06*sin(t*1.7+p.x*7.)))*(62.-18.*f)+f*4.; bl = min(bl, g-(.006+.026*hash1(floor(a)+f*20.))*(1.-abs(fract(a)*2.-1.))-p.y); }
  float kk = .235; vec2 b = (p-ch-vec2(0.,.0+.002*sin(t*5.)))/kk; b.x -= .015*sin(t*1.4)*-b.y; if (abs(b.x)<.4 && b.y>-1.1) { b.y = b.y*1.0; float sw = .01*sin(t*5.); vec2 bb = b; d = fig(b, vec4(-.17,-.68,-.13,-.56), vec4(.16,-.86,.235,-.875), vec4(-.06,-.25,-.075,-.01), vec4(.06,-.25,.085,-.01));
    vec3 skin = vec3(.62,.39,.27), k2 = skin; if (b.y>-.83 && b.y<-.5 && abs(b.x)<.15+.35*max(-b.y-.72,0.)) k2 = mix(vec3(.97,.45,.2), vec3(1.,.85,.4), step(.5,fract(b.y*13.))); if (b.y>-.52 && b.y<-.27) k2 = vec3(.2,.35,.62); float sh = max(abs(b.x)-.105, max(-b.y-.54,b.y+.27)); sh = max(sh, .012-abs(b.x)-.5*max(-b.y-.42,0.)); d = min(d, sh); c = mix(c, k2, cov(d*kk));
    vec2 hr = b-vec2(0.,-.945); d = min(ell(hr,vec2(.078,.074)), ell(hr-vec2(-.03,-.05),vec2(.05,.035))); d = min(d, ell(b-vec2(0.,-.92),vec2(.07,.078))); d = min(d, max(length(hr-vec2(-.05,-.06))-.03, -hr.y-.1)); put(c, vec3(.14,.09,.1), d*kk); c = mix(c, c*1.35+.05, .3*smoothstep(.03,.07,b.x)*cov(max(d,b.y+.52)*kk)); }
  put(c, gr, min(bl,g-p.y));
  float fw = .062, id = floor(p.x/fw), r = hash1(id+4.); if (r>.35) { vec2 o = vec2((id+.5+.5*(r-.5))*fw, g+.035+.1*hash1(id+9.)), v = p-o; v.x += .003*sin(t*1.6+id); put(c, vec3(.2,.5,.2), max(abs(v.x)-.001, max(-v.y,v.y-.022))); float a = atan(v.y,v.x); put(c, r>.75 ? vec3(1.,.95,.98) : r>.55 ? vec3(1.,.5,.6) : vec3(1.,.85,.3), length(v)-.0075-.0025*cos(a*5.)); put(c, vec3(1.,.72,.2), length(v)-.0028); }
  return c; }`);

s('mohiniyattam', 'Mohiniyattam dancer', 'മോഹിനിയാട്ടം', KIT + `
vec3 lampPost(vec3 c, vec2 p, float t){ vec3 g = mix(vec3(1.,.82,.4), vec3(.55,.33,.1), smoothstep(-.012,.014,p.x)); float d = max(abs(p.x)-.0045-.003*smoothstep(.3,1.,sin(p.y*95.)), max(p.y,-p.y-.235)); d = min(d, max(ell(p-vec2(0.,-.004),vec2(.045,.016)), p.y-.004)); d = min(d, max(ell(p-vec2(0.,-.2),vec2(.036,.013)), -.2-p.y)); d = min(d, max(abs(p.x)-.012*sat((p.y+.285)/.05), max(-p.y-.28,p.y+.23))); put(c, g, d);
  for (int i=-1;i<2;i++){ float f = float(i); vec2 q = p-vec2(f*.026,-.213-.003*f*f); q.x += .0015*sin(t*9.+f)*-q.y*60.; c += vec3(1.,.55,.15)*.3*exp(-length(q)*48.); put(c, vec3(1.,.93,.6), ell(q,vec2(.0042,.0115+.0012*sin(t*8.+f*2.)))); } return c; }
vec3 scene(vec2 uv){ vec2 p = view(uv); float e = .5*uRes.x/uRes.y, gy = .885, t = uTime; vec2 mo = p-vec2(0.,.4); float r = length(mo);
  vec3 c = mix(vec3(.36,.05,.09), vec3(.13,.02,.06), smoothstep(.1,.7,r)); c = mix(c, vec3(1.,.72,.36), .55*exp(-r*r*9.)); c = mix(c, mix(vec3(1.,.86,.56), vec3(.96,.55,.25), smoothstep(-.25,.3,mo.y)), cov(r-.265)); c += vec3(1.,.5,.2)*.25*smoothstep(.12,.0,abs(r-.265))*step(.265,r);
  float cu = e-abs(p.x), fold = sin(cu*95.+sin(p.y*3.)*1.2); vec3 vel = mix(vec3(.28,.01,.05), vec3(.72,.07,.12), .5+.5*fold); vel *= .65+.35*exp(-r*1.2); put(c, vel, cu-.055-.035*p.y*p.y-max(e-.36,0.)*.55);
  float ped = p.y-.055-.012*sin(p.x*62.)*sin(p.x*62.)-.02*abs(sin(p.x*17.)); put(c, mix(vec3(.3,.01,.05), vec3(.78,.09,.13), .5+.5*sin(p.x*140.)), ped); put(c, vec3(1.,.76,.32), abs(ped+.004)-.0035);
  if (p.y>gy-.05) { vec3 fl = mix(vec3(.62,.27,.13), vec3(.22,.07,.06), smoothstep(gy-.05,1.,p.y)); fl *= .88+.12*step(.06,fract(p.x/(p.y-.4)*3.2)); fl += vec3(1.,.6,.25)*.4*exp(-abs(p.x)*6.)*smoothstep(.12,.0,p.y-gy+.02); put(c, fl, gy-.05-p.y); }
  float lx = max(.215, min(e-.12,.42)); c = lampPost(c, vec2(abs(p.x)-lx, p.y-gy-.02)*1.0, t);
  float k = .66, s = sin(t*1.25), sw = .024*s; vec2 q = (p-vec2(0.,gy))/k; put(c, c*.45, ell(q-vec2(0.,.0),vec2(.17,.014))); if (abs(q.x)>.42 || q.y<-1.05) return c;
  q.x -= sw*smoothstep(-.02,-.62,q.y); q.y -= .008*abs(s)*smoothstep(0.,-.3,q.y);
  vec3 cream = vec3(1.,.95,.84), gold = mix(vec3(1.,.82,.36), vec3(.74,.46,.12), smoothstep(-.1,.12,q.x)), skin = mix(vec3(.88,.62,.44), vec3(.68,.43,.3), smoothstep(-.03,.05,q.x)), hair = vec3(.1,.06,.07), dark = vec3(.5,.3,.2); float ax = abs(q.x), sd = sign(q.x);
  // feet, bells, legs bent outwards
  put(c, skin, ell(vec2(ax-.085,q.y+.012),vec2(.036,.013))); vec2 a = vec2(ax,q.y); float d = min(cap(a, vec2(.03,-.44), vec2(.17,-.285), .06, .052), cap(a, vec2(.168,-.285), vec2(.073,-.05), .05, .027)); vec3 cl = cream*(.93+.07*sin((a.x*.8-a.y)*120.)); cl = mix(cl, cl*vec3(.86,.74,.66), smoothstep(.0,.05,q.x-.17*sd*step(0.,q.x)+.02)); put(c, cl, d); put(c, gold, max(d, abs(length(a-vec2(.03,-.44))-.225)-.006)); put(c, gold, cap(a, vec2(.052,-.05), vec2(.096,-.058), .0125, .0125)+.003*sin(a.x*260.));
  // pleated fan
  vec2 f = q-vec2(0.,-.475); f.x -= .02*s*f.y; float fr = length(f), fa = atan(f.x,f.y), lim = .6; d = max(fr-.31+.012*cos(fa*30.), (abs(fa)-lim)*fr); vec3 pl = cream*(.84+.16*sin(fa*46.)); pl = mix(pl, gold*(.85+.2*sin(fa*46.)), step(.272,fr)); put(c, dark*.8, d-.004); put(c, pl, d); d = max(fr-.19+.01*cos(fa*24.), (abs(fa)-.5)*fr); pl = cream*(.88+.14*sin(fa*46.+1.5)); pl = mix(pl, gold*(.9+.2*sin(fa*46.)), step(.162,fr)); put(c, dark, d-.003); put(c, pl, d);
  // body
  put(c, skin, cap(q, vec2(0.,-.77), vec2(0.,-.71), .021, .026)); d = smin(cap(q, vec2(-.07,-.69), vec2(.07,-.69), .032, .032), cap(q, vec2(0.,-.65), vec2(0.,-.5), .07, .052), .05); vec3 bl = mix(vec3(.86,.2,.2), vec3(.5,.06,.12), smoothstep(-.03,.08,q.x)); put(c, bl, d); put(c, skin, max(length(q-vec2(0.,-.735))-.046, -q.y-.76));
  float dr = abs(q.x-.02-.5*(q.y+.6))-.034; put(c, cream*(.92+.08*sin((q.x-.5*q.y)*260.)), max(dr,d)); put(c, gold, max(abs(dr+.004)-.0035,d)); put(c, gold, max(abs(q.y+.492-.6*q.x*q.x)-.0125, ax-.07)); put(c, vec3(.8,.1,.15), length(q-vec2(0.,-.492))-.008);
  // jewellery at the neck
  put(c, gold, max(abs(length(q-vec2(0.,-.765))-.047)-.005, -.75-q.y)); d = abs(length((q-vec2(0.,-.735))*vec2(1.35,1.))-.098)-.0045; put(c, gold, max(d+.002*sin(atan(q.x,q.y+.735)*60.), -.72-q.y)); put(c, vec3(.85,.12,.18), length(q-vec2(0.,-.633))-.0085); put(c, gold, abs(length(q-vec2(0.,-.633))-.0085)-.002);
  // arms
  float u = .5+.5*sin(t*1.25+1.); vec2 e1 = vec2(-.205,-.625-.02*u), h1 = vec2(-.275-.02*u,-.735-.035*u), e2 = vec2(.2,-.61+.015*u), h2 = vec2(.1+.03*u,-.555-.03*u); d = min(min(cap(q,vec2(-.092,-.685),e1,.026,.021), cap(q,e1,h1,.02,.0135)), min(cap(q,vec2(.092,-.685),e2,.026,.021), cap(q,e2,h2,.02,.0135))); put(c, dark, d-.003); put(c, skin, d);
  d = min(cap(q,vec2(-.092,-.685),mix(vec2(-.092,-.685),e1,.45),.031,.028), cap(q,vec2(.092,-.685),mix(vec2(.092,-.685),e2,.45),.031,.028)); put(c, bl, d); put(c, gold, min(length(q-mix(vec2(-.092,-.685),e1,.5)), length(q-mix(vec2(.092,-.685),e2,.5)))-.0245+step(.0,-d)*.03);
  vec2 w1 = mix(e1,h1,.86), w2 = mix(e2,h2,.84); put(c, gold, min(cap(q,w1-vec2(.014,.006),w1+vec2(.014,.006),.0075,.0075), cap(q,w2-vec2(.006,.014),w2+vec2(.006,.014),.0075,.0075)));
  d = 1.; for (int i=0;i<4;i++){ float g = float(i); vec2 v1 = vec2(sin(-1.15+g*.5), -cos(-1.15+g*.5)), v2 = vec2(-cos(-.7+g*.42), -sin(-.7+g*.42)); d = min(d, min(cap(q,h1,h1+v1*(.038-.004*abs(g-1.5)),.008,.0042), cap(q,h2,h2+v2*(.036-.004*abs(g-1.5)),.008,.0042))); } put(c, dark, d-.002); put(c, skin, d); put(c, vec3(.75,.12,.12), min(length(q-h1),length(q-h2))-.0055);
  // head, tilted against the sway
  q = rot(.12*s)*(q-vec2(0.,-.76))+vec2(0.,-.76); put(c, hair, ell(q-vec2(0.,-.835),vec2(.06,.064))); vec2 b = q-vec2(-.062,-.868); put(c, hair, length(b)-.036); float br = length(b), ba = atan(b.y,b.x); d = length(vec2(br-.037, (fract(ba/TAU*17.)-.5)*TAU/17.*.037))-.0068; put(c, vec3(1.,.99,.93), d); d = length(vec2(br-.0245, (fract(ba/TAU*11.)-.5)*TAU/11.*.0245))-.006; put(c, vec3(1.,.6,.2), d);
  put(c, skin, smin(ell(q-vec2(0.,-.822),vec2(.047,.05)), ell(q-vec2(0.,-.795),vec2(.033,.036)), .02)); vec2 m = vec2(abs(q.x),q.y); d = max(ell(q-vec2(0.,-.822),vec2(.052,.055)), -(m.y+.838+.5*m.x)); put(c, hair, max(ell(q-vec2(0.,-.826),vec2(.053,.056)), q.y+.842-.55*m.x)); put(c, gold, max(abs(q.y+.842-.55*m.x)-.0028, m.x-.045)); put(c, gold, cap(q,vec2(0.,-.885),vec2(0.,-.846),.0028,.0028)); put(c, vec3(.85,.1,.15), length(q-vec2(0.,-.839))-.0055);
  put(c, vec3(.12,.06,.06), max(abs(m.y+.828-3.5*(m.x-.021)*(m.x-.021)*4.+.003)-.0016, abs(m.x-.021)-.012)); put(c, vec3(1.), ell(m-vec2(.0205,-.8155),vec2(.0105,.005))); put(c, vec3(.1,.05,.05), length(q-vec2(.0205*sd+.0035*sin(t*1.25+.5),-.8155))-.0042); put(c, vec3(.12,.05,.06), max(abs(ell(m-vec2(.0205,-.8155),vec2(.0115,.006)))-.0014, m.y+.8145)); put(c, vec3(.12,.05,.06), seg(m,vec2(.031,-.8165),vec2(.038,-.82))-.0013);
  put(c, vec3(.82,.1,.16), max(ell(q-vec2(0.,-.7835),vec2(.0115,.0062)), -.7865-q.y+.12*m.x)); put(c, skin*.78, max(ell(q-vec2(0.,-.798),vec2(.006,.0032)), -.798-q.y)); put(c, vec3(.85,.1,.15), length(q-vec2(0.,-.8335))-.0028+.0*m.x);
  put(c, gold, length(m-vec2(.0505,-.803))-.0095); put(c, gold, max(length(m-vec2(.0505,-.784))-.009, -.785-m.y)); put(c, vec3(.85,.12,.18), length(m-vec2(.0505,-.803))-.004);
  return c; }`);

s('kathakali', 'Kathakali', 'കഥകളി', KIT + `
float beads(vec2 q, float r, float n, float s){ float a = atan(q.y,q.x)/TAU*n; return length(vec2(length(q)-r, (fract(a)-.5)*TAU/n*r))-s; }
vec3 scene(vec2 uv){ vec2 p = centre(uv); float t = uTime; p.y -= .03; vec3 gold = mix(vec3(1.,.85,.42), vec3(.8,.5,.13), smoothstep(-.35,.35,p.x+p.y*.6)), red = vec3(.8,.07,.1), green = vec3(.05,.42,.25);
  float r = length(p); vec3 c = mix(vec3(.42,.07,.07), vec3(.05,.01,.03), smoothstep(.1,.95,r)); float ha = atan(p.y+.1,p.x)*12.; c += vec3(1.,.5,.15)*.1*smoothstep(.0,1.,sin(ha+t*.15))*smoothstep(1.,.35,r); c += vec3(1.,.55,.2)*.22*exp(-length(p-vec2(-.55,.5))*3.)*(.9+.1*sin(t*7.));
  float tl = .035*sin(t*.8); vec2 b = p, q = rot(tl)*(p-vec2(.0,.3))+vec2(0.,.3); q.x -= .008*sin(t*.8);
  // jacket and necklaces
  float sh = max(.29+.42*b.x*b.x+.5*smoothstep(.3,.62,abs(b.x))-b.y, 0.*b.x); vec3 ja = mix(red, vec3(.42,.02,.06), smoothstep(.0,.6,abs(b.x)+.3*(b.y-.4))); float nr = length((b-vec2(0.,.14))*vec2(1.,.92)); vec2 di = abs(fract(b*vec2(13.,13.))-.5); ja = mix(ja, gold, smoothstep(.13,.1,di.x+di.y)*.7);
  float band = floor((nr-.17)/.047); vec3 ne = mod(band,3.)<.5 ? gold : mod(band,3.)<1.5 ? vec3(.98,.95,.88) : green; float bn = floor((.17+(band+.5)*.047)*TAU/.037); if (band>=0. && band<7.) { ja = mix(ja, ja*.35, .8*step(nr,.17+.047*7.)); float bd = beads((b-vec2(0.,.14))*vec2(1.,.92), .17+(band+.5)*.047, bn, .018); ja = mix(ja, ne*(1.15-.5*smoothstep(-.02,.0,bd)), cov(bd)); } put(c, ja, sh);
  // great disc
  vec2 k = q-vec2(0.,-.115); float kr = length(k), an = atan(k.y,k.x); if (kr<.42) { vec3 d = gold; float g = kr;
    put(c, vec3(.25,.02,.05), kr-.398); put(c, vec3(1.,.98,.92), beads(k,.385,58.,.0165)); d = red; put(d, vec3(1.,.9,.6), beads(k,.345,46.,.009)); d = mix(d, gold, cov(abs(kr-.322)-.008)); vec3 gr = green; float cell = fract(an/TAU*28.)-.5; gr = mix(gr, vec3(.85,.95,1.)*(.75+.25*sin(an*14.+t*2.)), cov(max(abs(cell)*TAU/28.*kr, abs(kr-.288)*.8)*1.35-.017)); d = mix(d, gr, step(kr,.314)); d = mix(d, gold, cov(abs(kr-.256)-.009)); d = mix(d, mix(red, vec3(.45,.02,.06), smoothstep(.25,.15,kr)), step(kr,.247)); put(d, gold*1.05, beads(k,.225,34.,.0095)); put(c, d, kr-.366); c += .08*smoothstep(.12,.0,abs(fract((q.x+q.y)*.55-t*.16)-.5)*.5)*step(kr,.39); }
  // front crown
  k = q-vec2(0.,-.13); float dm = max(ell(k-vec2(0.,-.03),vec2(.15,.165)), k.y-.035); put(c, vec3(.2,.02,.04), dm-.008); if (dm<.004) { float row = (k.y+.2)/.036, ri = floor(row); vec3 d = mod(ri,3.)<.5 ? gold : mod(ri,3.)<1.5 ? red : green; float cx = k.x/sqrt(max(1.-pow((k.y+.03)/.165,2.),.05)), n = 11.; float bd = length(vec2((fract(cx/.3*n)-.5)*.3/n*1.0, (fract(row)-.5)*.036))-.0115; d = mix(d*.7, mod(ri,3.)<.5 ? vec3(1.,.95,.75) : gold*1.1, cov(bd)); d *= 1.1-.55*smoothstep(.05,.15,abs(k.x)); put(c, d, dm); }
  put(c, gold, cap(k,vec2(0.,-.19),vec2(0.,-.215),.026,.016)); put(c, red, length(k-vec2(0.,-.235))-.014); put(c, gold, cap(k,vec2(0.,-.245),vec2(0.,-.275),.01,.003));
  // ears, paper frame, face
  vec2 m = vec2(abs(q.x),q.y); vec2 o = m-vec2(.215,.045); float od = length(o); vec3 oc = od<.018 ? red : od<.028 ? gold : od<.044 ? green : gold; put(c, vec3(.2,.02,.04), od-.066); put(c, oc, od-.062); put(c, vec3(1.,.97,.85), beads(o,.036,12.,.0042)); o = m-vec2(.195,-.045); put(c, gold, length(o)-.034-.005*cos(atan(o.y,o.x)*8.)); put(c, red, length(o)-.017); put(c, vec3(1.,.9,.6), length(o)-.007); put(c, vec3(.06,.03,.05), max(ell(q-vec2(0.,.04),vec2(.178,.16)), q.y-.05));
  float fr = ell(q-vec2(0.,.095),vec2(.196,.214)); if (q.y>0.) { put(c, vec3(.2,.02,.04), fr-.004); vec3 pa = mix(vec3(1.,.99,.95), vec3(.8,.78,.8), smoothstep(-.05,.12,q.x*.6+q.y*.3)); pa *= .88+.12*smoothstep(.0,.4,abs(fract(-fr*46.)-.5)); put(c, pa, fr); }
  float fc = smin(ell(q-vec2(0.,.055),vec2(.148,.15)), ell(q-vec2(0.,.135),vec2(.108,.125)), .04); vec3 fg = mix(vec3(.24,.72,.32), vec3(.03,.36,.2), smoothstep(.0,.17,length((q-vec2(-.03,.04))*vec2(1.,.8)))); fg = mix(fg, vec3(.42,.85,.42), .5*exp(-pow(length((m-vec2(.078,.115))*vec2(1.,1.3))/.036,2.))); put(c, vec3(.03,.2,.12), fc-.004); put(c, fg, fc);
  float bandy = q.y+.052-.9*q.x*q.x; put(c, red, max(abs(bandy)-.017, m.x-.152)); put(c, gold, max(abs(abs(bandy)-.017)-.004, m.x-.154)); put(c, vec3(1.,.95,.8), max(length(vec2((fract(q.x*34.)-.5)/34.,bandy))-.0062, m.x-.145));
  // mark on the forehead
  put(c, vec3(1.,.85,.3), ell(q-vec2(0.,-.008),vec2(.0165,.03))); put(c, vec3(.88,.1,.12), ell(q-vec2(0.,-.004),vec2(.0085,.02)));
  // eyes: slow look, quick glance
  float ph = fract(t*.16)*4., gl = (smoothstep(.6,.75,ph)-smoothstep(1.5,1.65,ph)*2.+smoothstep(2.4,2.55,ph))*.0165, up = .006*smoothstep(.2,.9,abs(sin(t*1.9)))*step(2.6,ph), blink = smoothstep(.03,.0,abs(fract(t*.29)-.5));
  vec2 y = m-vec2(.068,.045); y.y += .12*y.x; float lid = .021*(1.-.92*blink), eye = max(length(y-vec2(0.,.044-lid*.5))-.053, length(y+vec2(0.,.044-lid*.5))-.053); put(c, vec3(.03,.02,.04), eye-.0085); put(c, vec3(.03,.02,.04), cap(m,vec2(.105,.043),vec2(.148,.018),.0085,.002)); put(c, vec3(1.,.93,.88), eye); vec2 ir = q-vec2(.068*sign(q.x)+gl,.045); put(c, vec3(.05,.02,.02), max(length(ir)-.0155,eye)); put(c, vec3(1.), max(length(ir-vec2(-.005,-.005))-.0035,eye));
  y = m-vec2(.075,.058+up*-1.); float bra = atan(y.x,-y.y), bd = abs(length(y*vec2(1.,1.12))-.066)-.0082*smoothstep(1.25,.2,abs(bra-.05)); put(c, vec3(.03,.02,.04), max(bd, abs(bra-.05)-1.12)); put(c, vec3(.03,.02,.04), max(abs(length(m-vec2(.0,.105))-.0)-0., 1.));
  // nose and mouth
  put(c, vec3(.05,.42,.2), smin(ell(q-vec2(0.,.118),vec2(.019,.0125)), ell(m-vec2(.018,.121),vec2(.0095,.0085)), .008)); put(c, mix(vec3(.24,.7,.32), vec3(.42,.86,.46), .6), ell(q-vec2(-.003,.092),vec2(.0075,.032))); put(c, vec3(.02,.2,.1), ell(m-vec2(.0135,.1255),vec2(.0055,.003)));
  float sm = .8*q.x*q.x*6.; vec2 l = q-vec2(0.,.17-sm*.5); float lu = max(abs(l.x)-.052, max(l.y, -l.y-.0145*(1.-pow(abs(l.x)/.053,1.6))+.006*exp(-pow(l.x/.009,2.)))), ll = max(abs(l.x)-.046, max(-l.y, l.y-.0165*sqrt(max(1.-pow(l.x/.046,2.),0.)))); put(c, vec3(.03,.02,.04), min(lu,ll)-.0035); put(c, vec3(.93,.08,.12), lu); put(c, vec3(.8,.03,.1), ll); put(c, vec3(1.,.45,.45), ell(l-vec2(-.008,.0085),vec2(.014,.0028))); put(c, vec3(.25,.0,.04), max(abs(l.y)-.0013, abs(l.x)-.05));
  put(c, vec3(1.,.95,.9), length(q-vec2(0.,.215))-.0048); 
  return c; }`);

s('bride', 'Bride with jasmine', 'മുല്ലപ്പൂ ചൂടിയ വധു', KIT + `
float buds(float l, float a, float r, float n, float o){ return ell(vec2(l-r, (fract(a/TAU*n+o)-.5)*TAU/n*r), vec2(.017,.0098)); }
vec3 bloom(vec3 c, float d, float s){ c = mix(c, vec3(.33,.24,.27), .75*cov(d-.0035)); return mix(c, mix(vec3(1.,1.,.97), vec3(.86,.9,.76), s), cov(d)); }
vec3 scene(vec2 uv){ vec2 p = centre(uv); float t = uTime, ey = .5*uRes.y/U, ex = .5*uRes.x/U; vec3 c = mix(vec3(.47,.13,.2), vec3(.16,.04,.12), smoothstep(-.6,.7,p.y)); c += vec3(1.,.62,.3)*.4*exp(-length(p-vec2(.12,-.18))*2.4);
  for (int i=0;i<14;i++){ float f = float(i), h = fract(f*.271+.4), r = mix(.03,.1,fract(f*.382+.1)); vec2 o = vec2((fract(f*.618)-.5)*2.1*ex, (fract(f*.755+.3)-.5)*1.9*ey+.015*sin(t*.5+f)); float d = length(p-o)-r; if (d<.012) c += mix(vec3(1.,.7,.3), vec3(1.,.42,.5), step(.62,h))*(1.-smoothstep(-.008,.01,d))*(.16+.13*smoothstep(-r*.4,0.,d))*(.7+.3*sin(t*(.6+h)+f*2.)); }
  float sx = .115, si = floor(p.x/sx), sh = hash1(si+7.), len = .2+.24*sh+.25*smoothstep(.2,.7*max(ex,.5),abs((si+.5)*sx)); vec2 g = vec2((fract(p.x/sx)-.5)*sx+.006*sin(t*.9+si+p.y*3.), p.y+ey); if (g.y<len+.03) { vec2 b = vec2(g.x, (fract(g.y/.026)-.5)*.026); float id = floor(g.y/.026); bool w = mod(id,5.)<3.5; float d = length(b)-(w ? .0105 : .0125); c = mix(c, (w ? vec3(1.,.97,.86) : vec3(1.,.55,.13))*(.75+.25*smoothstep(.01,-.01,b.x+b.y)), cov(d)*step(g.y,len)*.92); put(c, vec3(1.,.8,.35), length(vec2(g.x,g.y-len-.008))-.013); }
  float sw = sin(t*.7), tl = .05*sw; float zm = ey>ex*1.3 ? 1.28 : 1.; vec2 q = (p-vec2(0.,zm>1. ? .06 : .1))/zm; vec3 skin = mix(vec3(.86,.6,.44), vec3(.6,.36,.28), smoothstep(-.18,.24,q.x+.2*q.y)), gold = mix(vec3(1.,.84,.42), vec3(.78,.5,.15), smoothstep(-.2,.25,q.x)); float ax = abs(q.x);
  // neck, back, blouse, sari
  float back = smin(cap(q,vec2(0.,-.02),vec2(0.,.2),.074,.09), cap(q,vec2(-.23,.36),vec2(.23,.36),.105,.105), .13); back = min(back, max(ax-.33, .36-q.y)); put(c, skin, back); c = mix(c, c*vec3(.75,.62,.62), .6*cov(back)*smoothstep(.16,.03,q.y)*smoothstep(.0,.05,q.y+.05)); c = mix(c, c*.82, cov(back)*smoothstep(.012,.0,abs(q.x-.004))*smoothstep(.2,.42,q.y));
  float nk = length((q-vec2(0.,.25))*vec2(1.,.86))-.205, bl = max(back-.008, -nk); bl = max(bl, .262-q.y-.12*smoothstep(.2,.34,ax)); vec3 bc = mix(vec3(.72,.06,.16), vec3(.36,.02,.1), smoothstep(-.3,.32,q.x)); vec2 mt = abs(fract(rot(.785)*q*19.)-.5); bc = mix(bc, gold, .85*smoothstep(.16,.11,max(mt.x,mt.y))); put(c, bc, bl); put(c, gold, max(abs(nk-.012)-.0105, bl-.012)+.002*sin(atan(q.y-.25,q.x)*70.)); put(c, vec3(.85,.12,.2), max(abs(nk-.012)-.0028, bl-.012));
  float dr = q.x+.13+.55*(q.y-.3), sa = max(abs(dr+.09)-.105, max(back-.016,.2-q.y)); vec3 kc = vec3(.99,.94,.83)*(.88+.12*sin(dr*150.)); kc = mix(kc, gold, step(-.018,dr)); kc = mix(kc, vec3(.75,.1,.18), step(abs(dr+.0235),.0035)); put(c, vec3(.4,.2,.18), sa-.005); put(c, kc, sa);
  // necklace knot and tassel
  float nl = abs(length((q-vec2(0.,-.03))*vec2(1.,.72))-.128)-.006; put(c, gold, max(nl+.0025*sin(atan(q.y+.03,q.x)*80.), .05-q.y)); put(c, gold, cap(q,vec2(0.,.15),vec2(.012*sin(t*1.1),.215),.005,.012)); put(c, vec3(.85,.12,.2), length(q-vec2(.013*sin(t*1.1),.232))-.0125);
  // head
  q = rot(tl)*(q-vec2(0.,.02))+vec2(0.,.02); ax = abs(q.x); float hd = smin(ell(q-vec2(0.,-.155),vec2(.158,.172)), ell(q-vec2(0.,-.05),vec2(.115,.1)), .05); put(c, skin*.92, ell(vec2(ax-.151,q.y+.085),vec2(.02,.036))); vec3 hr = mix(vec3(.2,.11,.11), vec3(.06,.03,.05), smoothstep(-.12,.1,q.x+q.y*.4)); float ha = atan(q.y+.05,q.x); hr += vec3(.3,.16,.12)*smoothstep(.55,1.,sin(ha*46.+4.*sin(length(q)*24.)))*exp(-pow((length(q-vec2(-.03,-.05))-.19)/.045,2.))*.8; put(c, hr, hd); put(c, gold, max(abs(q.x)-.004, max(-.33-q.y,q.y+.205))); put(c, vec3(1.,.95,.8), max(length(vec2(q.x,(fract(q.y*52.)-.5)/52.))-.0058, max(-.325-q.y,q.y+.21)));
  // ear rings swinging
  vec2 er = vec2(ax-.158, q.y+.045); er.x -= sign(q.x)*.12*sin(t*1.3)*max(er.y,0.); put(c, gold, length(er)-.011); put(c, gold, max(length(er-vec2(0.,.032))-.021, .032-er.y)); put(c, gold, max(max(abs(er.x)-.021*sat((er.y-.008)/.026), er.y-.034), .008-er.y)); put(c, vec3(1.,.95,.85), length(vec2((fract(er.x*95.)-.5)/95.,er.y-.043))-.0046+step(.021,abs(er.x)));
  // bun wound with jasmine
  vec2 b = q-vec2(0.,-.045); float br = length(b), a = atan(b.y,b.x); put(c, vec3(.04,.02,.03), br-.128); hr = mix(vec3(.17,.09,.1), vec3(.05,.025,.04), smoothstep(-.08,.08,b.x+b.y)); hr += vec3(.3,.17,.13)*smoothstep(.4,1.,sin(a*3.+br*150.))*.35; put(c, hr, br-.075);
  if (abs(br-.11)<.05) for (int i=0;i<4;i++){ float f = float(i); c = bloom(c, buds(br, a, .136-.0185*f, 40.-6.*f, f*.5), f*.25); }
  if (abs(b.x)<.16 && b.y>.08 && b.y<.46) for (int i=0;i<3;i++){ float f = float(i)-1., L = .3-.04*abs(f); vec2 v = b-vec2(f*.044,.118); v.x -= (.02*sin(t*.9+f)+f*.05)*v.y*1.6; if (v.y>-.01 && v.y<L) { float id = floor(v.y/.0165); vec2 u = vec2(v.x, (fract(v.y/.0165)-.5)*.0165); float zz = (mod(id,2.)-.5)*.013; c = bloom(c, ell(rot(sign(zz)*.6)*(u-vec2(zz,0.)), vec2(.0135,.0072)), .3); } put(c, vec3(1.,.5,.2), length(v-vec2(0.,L))-.0125); }
  put(c, gold, length(b)-.041-.003*cos(a*12.)); put(c, vec3(.82,.08,.17), length(b)-.026); put(c, gold, abs(length(b)-.017)-.0026); put(c, vec3(1.,.96,.85), length(vec2(br-.034,(fract(a/TAU*14.)-.5)*TAU/14.*.034))-.0045); c += vec3(1.,.9,.7)*.5*exp(-length(b-vec2(-.012,-.014))*90.)*(.5+.5*sin(t*2.));
  for (int i=0;i<6;i++){ float f = float(i), y = fract(t*.05*(1.+.4*hash1(f))+hash1(f+5.)); vec2 v = p-vec2((fract(f*.618+.2)-.5)*2.*ex+.04*sin(t+f*2.), (y-.5)*2.2*ey); v = rot(t*.8+f)*v; float d = ell(v,vec2(.0125,.007)); c = mix(c, vec3(1.,.86,.86), .85*cov(d)); }
  return c; }`);

s('concert', 'Concert', 'സംഗീത നിശ', KIT + FIG + `
vec3 scene(vec2 uv){ vec2 p = view(uv); float e = .5*uRes.x/uRes.y, t = uTime, st = .62; vec3 c = mix(vec3(.05,.03,.15), vec3(.24,.06,.32), smoothstep(0.,.6,p.y));
  float beat = pow(.5+.5*cos(t*TAU*.95),4.);
  vec2 s = p-vec2(0.,.4); float sw = min(e*.78,.42); float d = box(s,vec2(sw,.135)); vec2 cell = floor(vec2(s.x,s.y)*70.); float bar = .25+.75*abs(sin(cell.x*.5+t*2.2)*sin(cell.x*.23-t*1.3)); vec3 sc = mix(vec3(.12,.05,.4), vec3(.6,.1,.5), uv.x); sc = mix(sc, mix(vec3(1.,.45,.3), vec3(1.,.85,.4), (.135-s.y)*3.), step(abs(cell.y/70.),bar*.115)); vec2 px = fract(s*70.)-.5; sc *= .55+.6*smoothstep(.5,.25,max(abs(px.x),abs(px.y))); put(c, vec3(.03,.02,.07), d-.008); put(c, sc*(.8+.25*beat), d);
  c += vec3(.8,.25,.6)*.3*exp(-max(d,0.)*9.);
  // truss and lamps
  put(c, vec3(.1,.08,.18), abs(p.y-.115)-.012); put(c, mix(vec3(.24,.2,.36), vec3(.07,.05,.13), step(.3,abs(fract(p.x*24.+p.y*18.)-.5)*1.4)), abs(p.y-.115)-.01);
  for (int i=0;i<6;i++){ float f = float(i), x = (f-2.5)/2.5*e*.88, a = .42*sin(t*.8+f*1.1)-(f-2.5)*.1; vec2 q = p-vec2(x,.13); vec2 v = rot(-a)*q; float w = .009+v.y*.085, b = smoothstep(w,w*.15,abs(v.x))*step(0.,v.y)*exp(-v.y*1.7); vec3 k = mod(f,3.)<.5 ? vec3(1.,.3,.6) : mod(f,3.)<1.5 ? vec3(.3,.6,1.) : vec3(1.,.75,.3); if (b>.002) c += k*b*(.62+.25*beat)*(.8+.4*noise(vec2(p.x*7.+t*.3,p.y*7.-t*.2))); put(c, vec3(.05,.04,.1), box(rot(-a)*(p-vec2(x,.128)),vec2(.011,.015))-.003); c += k*.9*exp(-length(q-vec2(0.,.012))*70.); }
  // stage and band
  put(c, mix(vec3(.55,.2,.5), vec3(.08,.03,.13), smoothstep(st,st+.05,p.y)), st-p.y); c += vec3(1.,.5,.7)*.35*exp(-abs(p.y-st)*70.);
  float k = .215; vec2 q = (p-vec2(0.,st+.004))/k; q.x -= .02*sin(t*3.); vec3 dk = vec3(.05,.02,.09); if (abs(q.x)<.45 && q.y>-1.2) { d = fig(q, vec4(-.17,-.66,-.06,-.83), vec4(.2,-.86,.24+.02*sin(t*3.),-1.05), vec4(-.075,-.25,-.1,-.01), vec4(.07,-.25,.1,-.01)); d = min(d, ell(q-vec2(0.,-.955),vec2(.07,.06))); d = min(d, cap(q,vec2(-.05,-.86),vec2(-.015,-.895),.012,.02)); put(c, dk, d*k); c += vec3(1.,.7,.8)*.7*smoothstep(-.03,-.003,d)*step(d,0.); }
  float gx = min(e*.58,.36); for (int i=0;i<2;i++){ float f = float(i)*2.-1.; q = (p-vec2(f*gx,st+.004))/(k*.95); q.x *= f; q.x -= .025*sin(t*3.+f); if (abs(q.x)<.5 && q.y>-1.1) { d = fig(q, vec4(-.17,-.64,-.03,-.56), vec4(.16,-.64,.17,-.72), vec4(-.075,-.25,-.09,-.01), vec4(.07,-.25,.1,-.01)); vec2 g = rot(.42)*(q-vec2(-.02,-.55)); d = min(d, min(ell(g-vec2(-.05,0.),vec2(.085,.065)), max(abs(g.y)-.013, abs(g.x-.16)-.19))); if (f>0.) d = min(d, ell(q-vec2(0.,-.93),vec2(.085,.09))); put(c, dk, d*k); c += vec3(.6,.6,1.)*.6*smoothstep(-.03,-.003,d)*step(d,0.); } }
  // crowd
  if (p.y>.64) for (int l=0;l<3;l++){ float f = float(l), w = .058+.026*f, y0 = .765+.085*f, x = p.x+f*.023, id = floor(x/w), hs = hash1(id+f*37.), jump = .012*(1.+f*.5)*abs(sin(t*TAU*.475+hs*1.2)), z = w/.075; vec2 v = vec2((fract(x/w)-.5)*w+(hs-.5)*.012, p.y-y0+jump+.018*(hs-.5))/z; d = smin(ell(v,vec2(.0165,.021)), cap(v,vec2(-.018,.052),vec2(.018,.052),.0165,.0165), .016); d = min(d, max(abs(v.x)-.031-.9*max(v.y-.056,0.), .05-v.y)); d = min(d, .085-v.y);
    float wv = .007*sin(t*3.8+hs*9.); vec2 a = vec2(abs(v.x),v.y); vec2 h = vec2(.024+wv*sign(v.x),-.062-.02*fract(hs*7.)); if (hs>.38) d = smin(d, min(cap(a,vec2(.028,.05),vec2(.0325,-.002),.0075,.0058), cap(a,vec2(.0325,-.002),h,.0056,.005)), .006); if (hs>.38 && hs<.5) { vec2 ph = v-vec2(h.x,h.y-.012); d = min(d, box(ph,vec2(.0075,.013))); }
    vec3 cr = mix(vec3(.3,.09,.34), vec3(.02,.01,.05), .25+f*.4); cr = mix(cr, vec3(1.,.5,.75), smoothstep(-.0045,-.0005,d)*max(smoothstep(.004,-.004,v.y), smoothstep(.016,.022,abs(v.x))*smoothstep(.066,.054,v.y))*(.8-.22*f)); put(c, cr, d*z); if (hs>.38 && hs<.5) { vec2 ph = v-vec2(h.x,h.y-.012); c += vec3(.8,.9,1.)*(.9*cov(box(ph,vec2(.0055,.0105))*z)+.25*pow(max(0.,1.-length(ph)/.036),2.)); } }
  for (int i=0;i<10;i++){ float f = float(i), y = fract(t*.11*(1.+hash1(f))+hash1(f+3.)); vec2 v = p-vec2((fract(f*.618)-.5)*2.*e+.02*sin(t*2.+f),y*.75); v = rot(t*2.+f)*v; c = mix(c, hsv2rgb(vec3(fract(f*.37),.65,1.)), .9*cov(max(abs(v.x)-.0055*abs(cos(t*3.+f)),abs(v.y)-.0032))); }
  return c; }`);

cat = 'food';
s('sadya', 'Sadya', 'സദ്യ', KIT + `
vec3 dish(float i){ return i<.5 ? vec3(.86,.22,.08) : i<1.5 ? vec3(.36,.16,.08) : i<2.5 ? vec3(.88,.25,.48) : i<3.5 ? vec3(.9,.86,.55) : i<4.5 ? vec3(.86,.76,.4) : i<5.5 ? vec3(.97,.94,.86) : i<6.5 ? vec3(.95,.62,.18) : vec3(.6,.33,.14); }
vec3 scene(vec2 uv){ vec2 p = centre(uv)*(1.-.015*sin(uTime*.35)); float t = uTime;
  vec2 g = p*vec2(15.,15.); float ck = mod(floor(g.x)+floor(g.y),2.); vec2 f = fract(g); float th = ck>.5 ? f.y : f.x, al = ck>.5 ? f.x : f.y; vec3 c = mix(vec3(.72,.52,.3), vec3(.9,.72,.46), .5+.5*sin(th*18.85))*(.72+.28*sqrt(max(4.*al*(1.-al),0.))); c = mix(c, c*vec3(.95,.62,.45), .6*step(.5,fract(floor(g.x)*.25+.1))*step(.7,fract(floor(g.x)*.125+.05)));
  // the leaf, tip to the left
  float lx = (p.x+.02)/.86, lh = .405*pow(max(1.-pow(abs(min(lx,.0)),2.6),0.),.55)*(1.-.12*max(lx,0.)); float lf = max(abs(p.y)-lh-.004*sin(p.x*40.), p.x-.77-.02*sin(p.y*30.)); c = mix(c, c*.42, 1.-smoothstep(-.01,.05,max(abs(p.y-.02)-lh, p.x-.79)));
  if (lf<.004) { float v = abs(sin((p.x+.22*abs(p.y))*95.)), n = noise(p*vec2(9.,5.)); vec3 k = mix(vec3(.16,.5,.17), vec3(.42,.75,.25), .35*n+.5*smoothstep(.4,.0,abs(p.y))+.15*step(p.y,0.)); k *= .9+.13*smoothstep(0.,.5,v); k = mix(k, vec3(.68,.88,.4), smoothstep(.013,.004,abs(p.y))); k *= 1.-.25*smoothstep(.012,.02,p.y)*smoothstep(.05,.02,p.y); k += .1*smoothstep(.1,.0,abs(fract(p.x*.6+p.y*.5-t*.05)-.5)*.6); k = mix(k, vec3(.3,.5,.12), smoothstep(-.012,.0,lf)*.6); c = mix(c, k, cov(lf)); }
  // curries along the top
  float gx = clamp(floor((p.x+.44)/.115),0.,7.), odd = mod(gx,2.); vec2 q = p-vec2(-.44+(gx+.5)*.115, -.2-.075*odd+.035*cos(gx*.8-2.8)); float an = atan(q.y,q.x), r = length(q)+.006*sin(an*3.+gx*2.)+.004*sin(an*7.+gx); c = mix(c, c*.5, .7*(1.-smoothstep(.045,.066,length(q-vec2(.006,.01)))));
  if (r<.056) { float n = noise(q*85.+gx*9.), m = noise(q*190.+gx*4.); vec3 d = dish(gx)*(.68+.55*n); if (gx>2.5&&gx<4.5) { vec2 s = rot(hash(floor(q*46.))*6.)*(fract(q*46.)-.5); d = mix(d, gx<3.5 ? vec3(.45,.65,.2) : vec3(.95,.5,.15), smoothstep(.16,.1,abs(s.y))*step(abs(s.x),.4)*step(.45,hash(floor(q*46.)+2.))); } d += .3*smoothstep(.62,.85,m)*vec3(1.,.95,.8); d *= 1.12-.55*smoothstep(-.03,.06,q.x*.6+q.y); c = mix(c, d, cov(r-.052)); }
  // pappadam, chips, banana
  q = p-vec2(-.265,.155); r = length(q)+.005*sin(atan(q.y,q.x)*9.); c = mix(c, c*.5, .6*(1.-smoothstep(.1,.135,length(q-vec2(.008,.014))))); float bb = noise(q*32.)*.6+noise(q*70.)*.4; put(c, mix(vec3(.86,.6,.24), vec3(1.,.9,.6), smoothstep(.3,.7,bb))*(1.06-.3*smoothstep(-.1,.14,q.x+q.y)), r-.118);
  if (abs(p.x+.4)<.1 && abs(p.y-.07)<.09) for (int i=0;i<7;i++){ float h = float(i); vec2 o = p-vec2(-.455+.034*mod(h,3.)+.012*h*.5, .035+.03*floor(h/3.)+.008*sin(h*3.)); c = mix(c, c*.6, .5*cov(length(o-vec2(.004,.007))-.026)); put(c, h>3.5 ? mix(vec3(.55,.28,.1),vec3(.75,.45,.2),noise(o*90.)) : mix(vec3(1.,.8,.25), vec3(.93,.6,.12), smoothstep(.0,.026,length(o+vec2(.006)))), length(o*vec2(1.,1.12))-.024); }
  if (length(p-vec2(.39,.2))<.2) for (int i=0;i<2;i++){ float h = float(i); q = rot(-.35-.2*h)*(p-vec2(.375+.035*h,.175+.045*h)); float y = q.y+1.7*q.x*q.x, w = .034*sqrt(max(1.-pow(abs(q.x)/.125,3.),0.)); c = mix(c, c*.55, .6*(1.-smoothstep(-.005,.02,max(abs(y-.012)-w,abs(q.x)-.12)))); float d = max(abs(y)-w, abs(q.x)-.128); put(c, mix(vec3(1.,.88,.32), vec3(.86,.58,.1), smoothstep(-.02,.034,y)), d); put(c, vec3(.35,.25,.1), max(d,.108-abs(q.x))); }
  // rice with sambar
  q = p-vec2(.04,.17); an = atan(q.y,q.x); r = length(q*vec2(1.,1.28))+.008*sin(an*5.)+.005*sin(an*11.); c = mix(c, c*.45, .75*(1.-smoothstep(.15,.215,length((q-vec2(.01,.016))*vec2(1.,1.28))))); if (r<.19) { vec2 e = q*62.; e.x += .5*mod(floor(e.y),2.); float h = hash(floor(e)); vec2 w = rot(h*6.3)*(fract(e)-.5); vec3 k = mix(vec3(.9,.87,.8), vec3(1.,.995,.97), smoothstep(.4,.1,length(w*vec2(.7,1.9)))*(.7+.3*h)); k *= 1.08-.3*smoothstep(-.06,.2,q.x*.5+q.y); c = mix(c, k, cov(r-.186)); }
  q -= vec2(.0,-.03); an = atan(q.y,q.x); r = length(q*vec2(1.,1.25))+.007*sin(an*4.+1.)+.004*sin(an*9.); put(c, vec3(.8,.62,.4), r-.106); if (r<.104) { float n = noise(q*26.+t*.05); vec3 k = mix(vec3(.75,.33,.07), vec3(.95,.6,.16), n); vec2 e = q*24., id = floor(e); float h = hash(id+3.); vec2 w = fract(e)-.5-(h-.5)*.4; k = mix(k, h>.75 ? vec3(.35,.5,.15) : h>.55 ? vec3(.85,.2,.1) : k, smoothstep(.3,.22,length(w))); k += vec3(1.,.9,.6)*.5*smoothstep(.66,.8,noise(q*18.-vec2(t*.06,0.))); c = mix(c, k, cov(r-.099)); }
  // payasam and water for tall pictures, petals around
  q = p-vec2(-.24,-.62); r = length(q); if (r<.19) { c = mix(c, c*.45, .8*(1.-smoothstep(.1,.16,length(q-vec2(.012,.02))))); put(c, mix(vec3(1.,.88,.5), vec3(.7,.45,.15), smoothstep(-.1,.1,q.x+q.y)), r-.115); put(c, mix(vec3(.6,.38,.12), vec3(1.,.85,.45), smoothstep(-.08,.08,q.x+q.y)), r-.1); put(c, mix(vec3(.93,.75,.5), vec3(.98,.86,.66), noise(q*24.+t*.08)), r-.09); for (int i=0;i<5;i++){ float h = float(i)*1.9; put(c, i<3 ? vec3(.97,.85,.55) : vec3(.4,.15,.08), ell(rot(h*2.)*(q-.045*vec2(cos(h),sin(h))),vec2(.02,.011))); } }
  q = p-vec2(.25,-.6); r = length(q); if (r<.16) { c = mix(c, c*.45, .8*(1.-smoothstep(.07,.13,length(q-vec2(.012,.02))))); float ra = atan(q.y,q.x); put(c, vec3(.62,.65,.7)+.36*sin(ra*2.+.6)*sin(ra*2.+.6), r-.09); put(c, vec3(.55,.62,.68)+.2*sin(ra*2.+2.1), r-.078); put(c, mix(vec3(.72,.82,.88), vec3(.95,.98,1.), smoothstep(.55,.7,noise(q*20.+t*.3))), r-.066); }
  q = p-vec2(0.,.66); if (abs(q.y)<.2) for (int i=0;i<6;i++){ float h = float(i); vec2 o = q-vec2((hash1(h+2.)-.5)*.8, (hash1(h+8.)-.5)*.28); float a = atan(o.y,o.x)+h; r = length(o); vec3 k = mod(h,3.)<.5 ? vec3(1.,.62,.1) : mod(h,3.)<1.5 ? vec3(1.,.85,.25) : vec3(1.,.97,.92); c = mix(c, c*.6, .6*cov(length(o-vec2(.004,.008))-.036)); put(c, k*(.78+.3*abs(sin(a*4.+r*60.))), r-.034-.005*cos(a*9.)); put(c, k*vec3(.85,.6,.4), r-.01); }
  float st = noise(vec2(p.x*5.+sin(p.y*7.+t)*.3, p.y*3.5+t*.7))*noise(vec2(p.x*11.,p.y*6.+t*1.1)); c = mix(c, vec3(1.), .4*smoothstep(.25,.7,st)*exp(-length((p-vec2(.04,.02))*vec2(1.6,1.))*4.));
  return c*(1.06-.3*dot(uv-.5,uv-.5)*2.); }`);

s('chaya', 'Kerala tea', 'ചായ', KIT + `
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime, e = .5*uRes.x/uRes.y, tb = .76; vec3 c = mix(vec3(.2,.12,.12), vec3(.5,.27,.15), smoothstep(-.1,.8,p.y)); c += vec3(1.,.6,.25)*.3*exp(-length(p-vec2(-.1,.3))*3.);
  // shelf with blurred jars
  float s = p.x/.11, id = floor(s), h = hash1(id+4.); vec2 j = vec2((fract(s)-.5)*.11, p.y-.44); float d = box(j-vec2(0.,-.045-.012*h),vec2(.026+.008*h,.035+.012*h))-.012; c = mix(c, (h<.35 ? vec3(.95,.62,.22) : h<.7 ? vec3(.72,.27,.17) : vec3(.55,.65,.45))*(.62+.3*smoothstep(.03,-.03,j.x)), .75*(1.-smoothstep(-.014,.014,d))); c = mix(c, vec3(.22,.12,.09), smoothstep(.02,.004,abs(p.y-.455))); 
  for (int i=0;i<9;i++){ float f = float(i); vec2 o = vec2((fract(f*.618+.1)-.5)*2.2*e, .06+.3*fract(f*.41)+.008*sin(t*.6+f)); float r = .02+.035*fract(f*.77); d = length(p-o)-r; if (d<.01) c += vec3(1.,.66,.3)*(1.-smoothstep(-.006,.008,d))*(.2+.1*sin(t*.8+f*2.)); }
  // table
  if (p.y>tb-.05) { float y = p.y-tb+.05; vec3 w = mix(vec3(.55,.31,.17), vec3(.3,.15,.09), smoothstep(0.,.3,y)); w *= .8+.35*noise(vec2(p.x*4./(y+.3), y*70.+noise(vec2(p.x*7.,y*9.))*3.)); w += vec3(1.,.7,.35)*.22*exp(-abs(p.x+.02)*5.)*exp(-y*6.); c = mix(c, w, cov(tb-.05-p.y)); }
  // the glass
  float gy = .81, top = .5; vec2 g = p-vec2(-.045,0.); float ht = (gy-p.y)/(gy-top), hw = mix(.062,.088,ht), x = g.x/hw; c = mix(c, c*.42, .8*(1.-smoothstep(-.01,.02,ell(g-vec2(.03,gy),vec2(.115,.017)))));
  float body = max(abs(g.x)-hw, max(top-p.y, p.y-gy-.012*(1.-x*x))); if (body<.003) { float liq = top+.035; vec3 k = mix(vec3(.93,.82,.68)*.45+c*.4, c*.8+.1, .3); vec3 tea = mix(vec3(.86,.5,.24), vec3(.5,.21,.08), smoothstep(liq,gy,p.y)); tea = mix(tea, vec3(.97,.72,.45), smoothstep(liq+.09,liq,p.y+.012*sin(x*3.+t))); float rib = abs(fract(asin(clamp(x,-1.,1.))*3.2+.5)-.5)*2.; tea *= .84+.24*smoothstep(.1,.8,rib)*smoothstep(.0,.25,p.y-liq); tea *= 1.-.35*pow(abs(x),4.);
    vec3 fo = mix(vec3(.95,.8,.6), vec3(1.,.94,.82), noise(vec2(x*9.,p.y*110.+t*.2))); tea = mix(tea, fo, cov(p.y-liq-.026-.005*sin(x*9.+1.)-.004*sin(x*23.))); k = mix(k, tea, cov(liq-.004*(1.-x*x)-p.y)); k += .5*smoothstep(.09,.02,abs(x+.66))*smoothstep(.02,.06,p.y-top)*smoothstep(gy,gy-.05,p.y); k += .22*smoothstep(.05,.01,abs(x-.74)); k = mix(k, vec3(.75,.62,.5), smoothstep(gy-.022,gy-.008,p.y)*.55); c = mix(c, k, cov(body)); }
  vec2 rm = g-vec2(0.,top); c = mix(c, vec3(1.,.96,.88), .8*cov(abs(ell(rm,vec2(.088,.0115)))-.0017)); 
  // tea poured from high up
  float sy = clamp(p.y,-.02,.53), sx = -.045+.175*(1.-sqrt(clamp((sy+.02)/.55,0.,1.)))+.0025*sin(p.y*40.-t*16.), wd = mix(.0135,.0062,sat(p.y*2.))*(1.+.25*sin(p.y*55.-t*22.)); d = max(abs(p.x-sx)*.9-wd, p.y-.535); put(c, mix(vec3(.98,.76,.5), vec3(.72,.38,.17), smoothstep(-.5,.9,(p.x-sx)/wd)), d); for (int i=0;i<5;i++){ float f = float(i), a = fract(t*1.6+f*.2); vec2 o = g-vec2((f-2.)*.017*(1.+a), .528-.05*a*(1.-a)*4.*(.5+.5*hash1(f))); put(c, vec3(1.,.86,.64), length(o)-.0032*(1.-a*.5)); }
  vec2 m = rot(-.95)*(p-vec2(.185,-.045)); d = max(abs(m.x)-.075-.12*m.y*.2, abs(m.y)-.09); put(c, vec3(.6,.62,.66)+.35*sin(m.x*42.+.8)*cos(m.x*17.), d); put(c, vec3(.88,.9,.93), max(abs(abs(m.y)-.082)-.007, abs(m.x)-.08));
  // banana fritters on a plate
  vec2 q = p-vec2(.145,.835); c = mix(c, c*.45, .8*(1.-smoothstep(-.01,.02,ell(q-vec2(.012,.016),vec2(.118,.026))))); put(c, vec3(.78,.8,.82), ell(q,vec2(.115,.026))); put(c, vec3(.95,.96,.97), ell(q-vec2(0.,-.004),vec2(.106,.022))); put(c, vec3(.8,.83,.86), ell(q-vec2(0.,-.002),vec2(.082,.0155)));
  for (int i=0;i<3;i++){ float f = float(i); vec2 o = rot(f<1.5 ? .12-.3*f : .5)*(q-vec2(-.03+.05*f-.028*step(1.5,f), -.018-.026*step(1.5,f))); float w = .0215+.004*sin(o.x*70.+f*4.)*.5; d = max(abs(o.y+2.*o.x*o.x)-w*sqrt(max(1.-pow(abs(o.x)/.074,4.),0.)), abs(o.x)-.074)*.9; put(c, vec3(.4,.17,.05), d-.0025); put(c, mix(vec3(1.,.74,.27), vec3(.75,.38,.09), sat(.5+o.y*22.+.7*(noise(o*70.+f*9.)-.5))), d); c += vec3(1.,.9,.6)*.25*cov(d)*smoothstep(.72,.86,noise(o*110.+f)); }
  // steam
  for (int i=0;i<2;i++){ float f = float(i), y = (.49-p.y)/.42; if (y>0. && y<1.) { float cx = -.05+(f-.5)*.05+.03*sin(y*6.-t*1.3+f*2.4)*y+.016*sin(y*13.-t*2.1+f); float w = .008+.03*y; c += vec3(1.,.95,.88)*.3*smoothstep(w,0.,abs(p.x-cx))*smoothstep(0.,.12,y)*(1.-y)*(.55+.45*noise(vec2(p.x*20.,y*7.-t*1.8+f*5.))); } }
  return c; }`);

s('biriyani', 'Biriyani', 'ബിരിയാണി', KIT + `
vec3 grain(vec3 c, vec2 p, float k, float s, vec2 lit){ vec2 g = p*k; g.x += .5*mod(floor(g.y),2.); vec2 id = floor(g); float h = hash(id+s), m = hash(id+s+7.); vec2 f = rot(h*6.3)*(fract(g)-.5-(vec2(m,h)-.5)*.3); float d = length(max(abs(f)-vec2(.33,.0),0.))-.165; vec3 k3 = m<.5 ? vec3(1.,.97,.88) : m<.8 ? vec3(1.,.8,.32) : vec3(.98,.55,.16); k3 *= 1.1-.3*smoothstep(-.12,.16,f.y); c = mix(c, c*.6, .5*smoothstep(.12,-.05,d)); return mix(c, k3, smoothstep(.03,-.03,d)); }
vec3 leaf(vec3 c, vec2 q, float a, float L){ if (dot(q,q)>L*L*.3) return c; q = rot(a)*q; float u = q.x/L+.5, w = L*.3*sqrt(max(u*(1.-u)*4.,0.))*(1.-.25*u)*(1.+.08*sin(u*50.)); float d = max(abs(q.y)-w, abs(q.x)-L*.5); c = mix(c, c*.5, .6*cov(max(abs(q.y-.006)-w,abs(q.x-.004)-L*.5))); return mix(c, mix(vec3(.2,.6,.2), vec3(.42,.8,.3), step(0.,q.y))*(.8+.3*smoothstep(.0,.012,abs(q.y)))*(.9+.12*sin(u*36.+abs(q.y)*150.)), cov(d)); }
vec3 scene(vec2 uv){ vec2 p = centre(uv); float t = uTime, r = length(p), a = atan(p.y,p.x);
  float wy = floor(p.y*4.5+.5); vec3 c = mix(vec3(.22,.12,.09), vec3(.34,.2,.14), noise(vec2(p.x*3.+wy*7.,p.y*34.))); c *= .82+.18*smoothstep(.0,.02,abs(fract(p.y*4.5+.5)-.5)*-1.+.5); c *= 1.25-.7*r*.8;
  c = mix(c, c*.3, 1.-smoothstep(.38,.5,length(p-vec2(.015,.035))));
  // brass plate
  put(c, mix(vec3(1.,.82,.45), vec3(.55,.31,.1), smoothstep(-.4,.45,p.x+p.y)), r-.435); put(c, mix(vec3(.5,.28,.08), vec3(1.,.85,.5), smoothstep(-.35,.4,p.x+p.y)), r-.415); c += .35*vec3(1.,.9,.6)*smoothstep(.012,.0,abs(r-.425))*pow(.5+.5*cos(a+2.3+.2*sin(t*.4)),8.);
  float rr = r+.012*sin(a*7.)+.008*sin(a*13.+2.); if (rr<.386) { float n = noise(p*7.+3.); vec3 k = mix(vec3(.86,.56,.2), vec3(.97,.78,.42), n); k = grain(k, p+.11, 26., 9., p); k = grain(k, p, 21., 1., p); k = grain(k, p+.37, 24., 5., p); k *= mix(vec3(1.02), vec3(1.05,.86,.6), smoothstep(.45,.72,n)); k *= 1.1-.34*smoothstep(.2,.39,rr)-.1*smoothstep(-.2,.35,p.y); c = mix(c, k, cov(rr-.384)); }
  // chicken
  for (int i=0;i<2;i++){ float f = float(i); vec2 q = p-(f<.5 ? vec2(-.13,-.1) : vec2(.15,.09)); if (dot(q,q)>.045) continue; q = rot(f<.5 ? .5 : 2.5)*q; float e = smin(ell(q,vec2(.095,.07)), cap(q,vec2(.05,.0),vec2(.13,.0),.032,.016), .04)+.003*sin(q.x*70.)*sin(q.y*60.); c = mix(c, c*.4, .75*(1.-smoothstep(-.012,.02,e-.006))); put(c, vec3(.93,.87,.75), min(cap(q,vec2(.12,0.),vec2(.165,0.),.0095,.0095), length(vec2(q.x-.17,abs(q.y)-.008))-.0115)); vec3 k = mix(vec3(.85,.42,.12), vec3(.42,.13,.04), smoothstep(-.06,.07,q.y+.5*(noise(q*26.+f*5.)-.5)*.1)); k = mix(k, vec3(.24,.07,.03), smoothstep(.6,.8,noise(q*30.+f*7.))*.7); k += vec3(1.,.8,.5)*.45*smoothstep(.6,.78,noise(q*vec2(16.,34.)+9.))*smoothstep(.03,-.05,q.y); c = mix(c, k, cov(e)); }
  // egg halves
  for (int i=0;i<2;i++){ float f = float(i); vec2 q = p-(f<.5 ? vec2(.115,-.15) : vec2(-.09,.165)); if (dot(q,q)>.012) continue; q = rot(f<.5 ? -.5 : .9)*q; c = mix(c, c*.45, .7*(1.-smoothstep(-.01,.016,ell(q-vec2(.004,.008),vec2(.078,.06))))); put(c, mix(vec3(1.,1.,.97), vec3(.84,.82,.8), smoothstep(-.05,.07,q.x+q.y)), ell(q-vec2(.006*sin(atan(q.y,q.x)),0.),vec2(.074,.057))); float y = length(q-vec2(-.008,.0)); put(c, vec3(.93,.58,.12), y-.0345); put(c, mix(vec3(1.,.82,.3), vec3(1.,.68,.18), noise(q*70.)), y-.031); }
  // fried onion, cashews, mint
  for (int i=0;i<9;i++){ float f = float(i); vec2 q = p-.26*sqrt(fract(f*.618+.2))*vec2(sin(f*2.4+.6),cos(f*2.4+.6)); if (dot(q,q)>.0036) continue; q = rot(f*1.9)*q; float o = max(abs(length(q-vec2(0.,.02))-.03)-.0042, -q.y+.012-.01*sin(f)); c = mix(c, c*.5, .6*cov(o-.004)); put(c, mix(vec3(.55,.24,.07), vec3(.3,.1,.03), step(.0,q.x)), o); }
  for (int i=0;i<4;i++){ float f = float(i), b = f*1.65+.4; vec2 q = p-vec2(cos(b),sin(b))*.27; if (dot(q,q)>.0016) continue; q = rot(b*2.)*q; float o = smin(length(q-vec2(-.012,0.))-.014, length(q-vec2(.011,.008))-.0115, .012); c = mix(c, c*.5, .6*cov(o-.004)); put(c, mix(vec3(1.,.9,.66), vec3(.86,.6,.3), smoothstep(-.012,.016,q.y)), o); }
  c = leaf(c, p-vec2(.0,-.005), .3, .1); c = leaf(c, p-vec2(.035,.02), -1.1, .085); c = leaf(c, p-vec2(-.035,.018), 2.3, .08); c = leaf(c, p-vec2(-.24,.03), 1.2, .07); c = leaf(c, p-vec2(.23,-.05), 2.6, .07);
  // raita, lemon and onion beside the plate
  float ey = .5*uRes.y/U, ex = .5*uRes.x/U; vec2 b1 = ey>ex ? vec2(-.26,-.63) : vec2(-.66,-.12), b2 = ey>ex ? vec2(.22,.64) : vec2(.66,.14); vec2 q = p-b1; r = length(q); if (r<.22) { c = mix(c, c*.4, .8*(1.-smoothstep(.12,.19,length(q-vec2(.012,.024))))); put(c, mix(vec3(1.,.82,.45), vec3(.55,.31,.1), smoothstep(-.12,.13,q.x+q.y)), r-.14); put(c, vec3(.45,.24,.08), r-.122); put(c, mix(vec3(.9,.88,.84), vec3(1.), noise(q*14.+t*.05)), r-.114); { vec2 g = q*26., id = floor(g); float h = hash(id); vec2 f = rot(h*6.)*(fract(g)-.5); vec3 k = h<.3 ? vec3(.8,.3,.5) : h<.55 ? vec3(.35,.62,.25) : vec3(1.); put(c, k, max(max((abs(f.x)-.26)/26.,(abs(f.y)-.13)/26.), r-.1)+step(.55,h)); } }
  q = p-b2; r = length(q); if (r<.22) { c = mix(c, c*.4, .8*(1.-smoothstep(.12,.18,length(q-vec2(.012,.024))))); put(c, vec3(.96,.97,.98)*(1.-.18*smoothstep(-.1,.13,q.x+q.y)), r-.135); put(c, vec3(.84,.86,.88), r-.1); vec2 l = q-vec2(-.032,-.012); a = atan(l.y,l.x); put(c, vec3(.95,.8,.15), length(l)-.05); put(c, vec3(1.,.97,.7), length(l)-.0445); put(c, mix(vec3(1.,.9,.35), vec3(.97,.82,.2), length(l)*20.), max(length(l)-.04, .0028-abs(fract(a/TAU*8.)-.5)*TAU/8.*length(l))); l = q-vec2(.045,.028); put(c, vec3(.75,.25,.5), abs(length(l)-.036)-.0065); put(c, vec3(1.,.9,.96), abs(length(l)-.034)-.0035); put(c, vec3(.75,.25,.5), abs(length(l)-.02)-.004); put(c, vec3(1.,.9,.96), abs(length(l)-.019)-.002); }
  float st = noise(vec2(p.x*5.+sin(p.y*7.+t)*.3, p.y*3.5+t*.8))*noise(vec2(p.x*11.,p.y*6.+t*1.2)); c = mix(c, vec3(1.,.97,.93), .4*smoothstep(.25,.7,st)*exp(-length(p*vec2(1.3,1.)-vec2(0.,-.12))*3.));
  return c; }`);

cat = 'festival';
s('pookalam', 'Pookalam', 'പൂക്കളം', KIT + `
// a bed of loose petals in one colour
vec3 bed(vec2 q, vec3 k, float s){ vec2 g = q*54.; g.x += .5*mod(floor(g.y),2.); vec2 id = floor(g), f = fract(g)-.5; float h = hash(id+s); f = rot(h*6.3)*f; return min(k*(.92+.3*h),1.)*(1.-.3*smoothstep(.15,.5,length(f*vec2(1.,1.6))))+.07*step(.75,h); }
vec3 scene(vec2 uv){ vec2 p = centre(uv); float t = uTime, r = length(p), a = atan(p.y,p.x);
  vec3 c = mix(vec3(.5,.13,.1), vec3(.26,.05,.06), smoothstep(.2,1.,r)); c *= .9+.16*noise(p*7.); vec2 tl = abs(fract(p*2.5+.5)-.5); c = mix(c, c*.72, smoothstep(.012,.004,min(tl.x,tl.y)));
  // white kolam loops around
  float n = 24., ga = (fract(a/TAU*n)-.5)*TAU/n; vec2 k = r*vec2(cos(ga),sin(ga)); float line = abs(length(k-vec2(.545,0.))-.035); line = min(line, abs(length(k-vec2(.545,0.))-.012)); line = min(line, abs(r-.5)); c = mix(c, vec3(1.,.96,.9), .85*smoothstep(.0052,.003,line)); vec2 gr = abs(fract(p*5.+.5)-.5)/5.; if (r>.62) c = mix(c, vec3(1.,.96,.9), .8*smoothstep(.0065,.0045,length(gr))); 
  vec2 sp = p*7., si = floor(sp); float sh = hash(si+4.); vec2 sf = rot(sh*6.)*(fract(sp)-.5-(hash2(si)-.5)*.42); if (r>.62 && sh>.62) { float d = ell(sf,vec2(.17,.085))/7.; c = mix(c, c*.5, .6*cov(d-.004)); put(c, mix(vec3(1.,.62,.1), vec3(1.,.85,.2), hash(si+9.))*(.85+.3*step(0.,sf.y)), d); }
  c = mix(c, c*.35, .8*(1.-smoothstep(.455,.5,length(p-vec2(.006,.012)))));
  vec2 q1 = rot(t*.09)*p, q2 = rot(-t*.13)*p; float a1 = atan(q1.y,q1.x), a2 = atan(q2.y,q2.x);
  float d; vec3 leafc = vec3(.13,.45,.15), or = vec3(1.,.5,.06), ye = vec3(1.,.86,.12), re = vec3(.9,.07,.12), wh = vec3(1.,.97,.9), vi = vec3(.6,.14,.62), pk = vec3(1.,.4,.6);
  #define RING(D,Q,K,S) d = D; c = mix(c, c*.45, .5*(1.-smoothstep(0.,.012,d))); if (d<.002) c = mix(c, bed(Q,K,S), cov(d));
  RING(r-.452-.014*abs(cos(a1*12.)), q1, leafc, 1.)
  RING(r-.436, q1, or, 2.)
  RING(r-.402, q1, ye, 3.)
  RING(r-.366, q1, re, 4.)
  float pt = abs(fract(a2/TAU*16.)-.5)*2.; RING(r-(.262+.094*sqrt(max(1.-pt*pt,0.))), q2, wh, 5.)
  RING(r-(.25+.076*sqrt(max(1.-pt*pt*1.5,0.))), q2, vi, 6.)
  RING(r-.268, q2, or, 7.)
  pt = abs(fract(a1/TAU*8.)-.5)*2.; RING(r-(.115+.135*pow(pt,1.4)), q1, ye, 8.)
  RING(r-(.09+.128*pow(pt,1.7)), q1, re, 9.)
  RING(r-.128, q1, leafc, 10.)
  RING(r-.112, q1, wh, 11.)
  pt = abs(fract(a2/TAU*8.)-.5)*2.; RING(r-(.052+.048*sqrt(max(1.-pt*pt,0.))), q2, pk, 12.)
  RING(r-.036, q2, ye, 13.)
  // a lit lamp in the middle, seen from above
  put(c, mix(vec3(1.,.85,.45), vec3(.6,.36,.1), smoothstep(-.02,.02,p.x+p.y)), r-.021); put(c, vec3(.45,.25,.06), r-.0155); c = mix(c, vec3(1.,.95,.65), cov(ell(p-vec2(.001*sin(t*9.),-.002),vec2(.006,.009)))); c += vec3(1.,.6,.2)*(.42+.05*sin(t*8.)+.03*sin(t*13.))*exp(-r*11.);
  for (int i=0;i<5;i++){ float f = float(i), y = fract(t*.06*(1.+.5*hash1(f))+hash1(f+6.)); vec2 v = p-vec2((fract(f*.618+.15)-.5)*uRes.x/U+.05*sin(t*.9+f*2.), (y-.5)*1.15*uRes.y/U); v = rot(t*1.1+f*2.)*v; float e = ell(v,vec2(.021,.0115)); c = mix(c, c*.55, .5*(1.-smoothstep(-.004,.014,length(v-rot(t*1.1+f*2.)*vec2(.014,.022))-.014))); put(c, (mod(f,2.)<.5 ? ye : or)*(.88+.2*step(0.,v.y)), e); }
  return c; }`);

s('nilavilakku', 'Nilavilakku', 'നിലവിളക്ക്', KIT + `
float flame(vec2 q, float t, float s){ q.x += (.004*sin(t*7.+s)+.003*sin(t*12.3+s*2.))*smoothstep(0.,-.05,q.y); float k = (.004-q.y)/(.064+.004*sin(t*9.+s)), y = sat(k); return max((abs(q.x)-.0275*sqrt(y)*(1.-y)*(1.1-.35*y))*.8, max(-k,k-1.)*.06); }
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime, e = .5*uRes.x/uRes.y, by = .87, fl = .9+.06*sin(t*8.)+.04*sin(t*13.7);
  vec3 c = mix(vec3(.13,.03,.05), vec3(.32,.11,.06), smoothstep(-.1,.8,p.y)); c += vec3(1.,.5,.16)*.5*fl*exp(-length((p-vec2(0.,.4))*vec2(1.2,1.))*3.6);
  // lamps far behind, out of focus
  for (int l=0;l<2;l++){ float f = float(l), w = .15-.045*f, y0 = .67-.09*f, x = p.x/w+.5*f, id = floor(x); vec2 q = vec2((fract(x)-.5)*w, p.y-y0-.01*sin(id*3.)); float r = length(q); c += vec3(1.,.55,.18)*(.42-.12*f)*(smoothstep(.034-.008*f,.018-.004*f,r)+.4*exp(-r*22.))*(.85+.15*sin(t*(5.+hash1(id))+id*2.)); }
  // floor
  if (p.y>.8) { float y = p.y-.8; vec3 g = mix(vec3(.5,.17,.08), vec3(.2,.05,.05), smoothstep(0.,.2,y)); g += vec3(1.,.55,.2)*.4*fl*exp(-length(vec2(p.x*1.3,(p.y-by)*3.))*5.); c = mix(c, g, smoothstep(.8,.815,p.y)); }
  // petals around the foot
  vec2 pk = vec2(p.x, (p.y-by-.012)*2.9); float pr = length(pk), pa = atan(pk.y,pk.x); if (abs(pr-.2)<.08) for (int i=0;i<3;i++){ float f = float(i), R = .245-.045*f, n = 30.-5.*f, id = floor(pa/TAU*n+.5*f); vec2 q = vec2(pr-R, (fract(pa/TAU*n+.5*f)-.5)*TAU/n*R); q = rot(hash1(id+f*40.)*1.2-.6)*q; put(c, (f<.5 ? vec3(1.,.5,.07) : f<1.5 ? vec3(1.,.82,.2) : vec3(.97,.94,.88))*(.62+.5*hash1(id+f*9.))*(.75+.35*fl*smoothstep(.1,-.1,pk.y)), ell(q,vec2(.026,.0125))*.6); }
  // brass lamp turned on a lathe: radius along its height
  float y = by-p.y; if (abs(p.x)<.15) { float R = .011+.115*exp(-pow(max(y-.012,0.)/.017,1.2))*step(0.,y)+.034*exp(-pow((y-.052)/.022,2.))+.016*exp(-pow((y-.115)/.012,2.))+.02*exp(-pow((y-.17)/.02,2.))+.012*exp(-pow((y-.215)/.007,2.))+.017*exp(-pow((y-.262)/.018,2.))+.012*exp(-pow((y-.305)/.007,2.))+.016*exp(-pow((y-.35)/.012,2.));
  float bw = (y-.415)/.045; if (abs(bw)<1.) R = max(R, mix(.018,.128,pow(sat(bw*.5+.5),.55))); if (y>.455) R = max(.012*step(y,.62), .03*exp(-pow((y-.5)/.018,2.))+.017*exp(-pow((y-.542)/.01,2.))+.028*exp(-pow((y-.585)/.017,2.))+.02*exp(-pow((y-.62)/.012,2.))+.006*step(y,.7)*smoothstep(.72,.62,y)); if (y>.46&&y<.47) R = .125;
  float d = max((abs(p.x)-R)*.8, max(-y,y-.7)), u = p.x/max(R,.001); if (d<.003) { float s = sqrt(max(1.-u*u,0.)); vec3 k = mix(vec3(.36,.17,.03), vec3(.98,.7,.24), smoothstep(-.1,1.,s*.75-u*.42)); k += vec3(1.,.92,.65)*(.75*exp(-pow((u+.42)/.13,2.))+.22*exp(-pow((u-.62)/.1,2.))); k *= .72+.36*sin(y*210.)*.35+.12*sin(y*61.); k += vec3(1.,.55,.18)*.3*fl*exp(-abs(y-.45)*9.); c = mix(c, k, cov(d)); }
  }
  put(c, vec3(.35,.17,.04), ell(vec2(p.x,y-.465),vec2(.122,.0105))); put(c, mix(vec3(.75,.45,.12), vec3(1.,.8,.35), fl), ell(vec2(p.x,y-.4645),vec2(.112,.0075)));
  // jasmine around the stem
  for (int i=0;i<2;i++){ float f = float(i), yy = .232+.012*f+.028*(p.x*p.x/.0016)*.2, w = .03; vec2 q = vec2((fract(p.x*62.+.5*f)-.5)/62., y-yy-.004); if (abs(p.x)<w) put(c, vec3(1.,.97,.88)*(.8+.2*fl), ell(q,vec2(.0082,.0098))); } { vec2 q = vec2(abs(p.x)-.026, y-.2); float id = floor(q.y*70.); q.y = (fract(q.y*70.)-.5)/70.; if (y<.24 && y>.155) put(c, mod(id,3.)<.5 ? vec3(1.,.55,.12) : vec3(1.,.97,.88), length(q)-.0078); }
  // flames on the rim
  for (int i=0;i<5;i++){ float f = float(i)-2.; vec2 q = p-vec2(f*.054, by-.468+.0045*(1.-f*f*.25)); float g = flame(q, t, f*2.1); c += vec3(1.,.5,.12)*.32*fl*exp(-length(q+vec2(0.,.026))*24.); put(c, vec3(.2,.1,.05), max(abs(q.x)-.0022,abs(q.y+.001)-.006)); vec3 k = mix(vec3(1.,.97,.75), vec3(1.,.6,.12), smoothstep(-.012,-.054,q.y)); k = mix(k, vec3(.55,.5,.95), .6*smoothstep(-.006,.004,q.y)); c = mix(c, k, smoothstep(.0016,-.0016,g)); }
  for (int i=0;i<9;i++){ float f = float(i), yy = fract(t*.05*(1.+hash1(f))+hash1(f+3.)); vec2 q = p-vec2((fract(f*.618)-.5)*1.7*e+.03*sin(t*.7+f*2.), 1.-yy*1.05); c += vec3(1.,.65,.25)*.6*smoothstep(.0045,.0,length(q))*sin(yy*PI); }
  return c; }`);

s('diyas', 'Row of lamps', 'ദീപങ്ങൾ', KIT + `
vec4 diya(vec2 q, float t, float s, float b){ // clay lamp 1 unit wide, rim at y = 0
  float x = q.x, body = max(-q.y, length(vec2(x,q.y*1.9))-.5); body = min(body, max(abs(x)-.2, max(-q.y+.2,q.y-.29)));
  vec3 k = mix(vec3(.93,.45,.22), vec3(.38,.11,.09), smoothstep(-.35,.45,x+q.y*.9)); k = mix(k, vec3(1.,.8,.35), smoothstep(.03,.012,abs(q.y-.105-.02*cos(x*7.)))*.9); k = mix(k, vec3(1.,.95,.85), smoothstep(.032,.02,length(vec2((fract(x*9.)-.5)/9.,q.y-.052)))); float m = 1.-smoothstep(-b,b,body); vec4 o = vec4(k,1.)*m;
  float rim = ell(q,vec2(.5,.075)), oil = ell(q-vec2(0.,.002),vec2(.43,.052)); o = mix(o, vec4(.75,.32,.16,1.), 1.-smoothstep(-b,b,rim)); o = mix(o, vec4(mix(vec3(.55,.25,.06), vec3(1.,.75,.3), smoothstep(.4,.0,abs(x))),1.), 1.-smoothstep(-b,b,oil));
  vec2 f = q-vec2(0.,-.02); f.x += (.05*sin(t*7.+s)+.035*sin(t*11.7+s*1.7))*sat(-f.y*1.6); float hk = (.03-f.y)/(.62+.04*sin(t*9.+s)), h = sat(hk), fl = max((abs(f.x)-.29*sqrt(h)*(1.-h)*(1.1-.35*h))*.8, max(-hk,hk-1.)*.6); vec3 fc = mix(vec3(1.,.97,.8), vec3(1.,.58,.12), smoothstep(.1,.52,-f.y)); fc = mix(fc, vec3(.5,.5,1.), .45*smoothstep(-.09,.02,f.y)); o = mix(o, vec4(fc,1.), 1.-smoothstep(-b*1.2,b*1.2,fl)); return o; }
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime, e = .5*uRes.x/uRes.y; vec3 c = mix(vec3(.07,.05,.19), vec3(.27,.09,.26), smoothstep(0.,.62,p.y));
  for (int i=0;i<16;i++){ float f = float(i), h = fract(f*.271+.4), z = fract(f*.382), r = mix(.016,.055,z*z); vec2 o = vec2((fract(f*.618)-.5)*2.15*e, .05+.45*hash1(f+50.)+.006*sin(t*.6+f)); float d = length(p-o)-r; if (d<.01) c += mix(vec3(1.,.62,.2), h>.8 ? vec3(1.,.3,.4) : vec3(1.,.78,.4), step(.5,h))*(1.-smoothstep(-.004,.007,d))*(.24+.18*smoothstep(-r*.4,0.,d))*(.75+.25*sin(t*(1.+h*2.)+f)); }
  if (p.y>.5) { vec3 g = mix(vec3(.4,.13,.17), vec3(.1,.03,.09), smoothstep(.5,1.,p.y)); vec2 f = vec2(p.x/(p.y-.2), 1./(p.y-.2)); g *= .85+.15*smoothstep(.0,.04,min(abs(fract(f.x*2.2)-.5),abs(fract(f.y*2.2)-.5))); c = mix(c, g, smoothstep(.5,.54,p.y)); }
  // powder pattern on the floor
  { vec2 k = vec2(p.x, (p.y-.97)*2.3); float r = length(k), a = atan(k.y,k.x), n = 14.; float g = (fract(a/TAU*n)-.5)*TAU/n*r, d = abs(length(vec2(r-.175,g))-.028); put(c, vec3(1.,.93,.85)*.85, min(d, abs(r-.215))*.5-.0016); put(c, vec3(1.,.45,.5), (length(vec2(r-.175,g))-.012)*.5); put(c, vec3(1.,.75,.25), (abs(r-.125)-.012)*.5); }
  // three rows, sharper towards the front
  for (int l=0;l<3;l++){ float f = float(l), w = .1+.065*f+.02*f*f, sz = w*.74, y0 = .57+.075*f+.035*f*f, b = f<.5 ? .09 : f<1.5 ? .03 : 1./(U*sz), x = p.x+(f-1.)*.035, id = floor(x/w+.5); vec2 q = vec2(x-id*w, p.y-y0)/sz; float s = id*2.3+f*5., fk = .9+.1*sin(t*7.+s)*sin(t*4.3+s);
    c += vec3(1.,.5,.14)*(.55-.08*f)*fk*exp(-length((q+vec2(0.,.25))*vec2(1.,.85))*2.3); if (q.y>.25) c += vec3(1.,.55,.2)*.4*fk*exp(-abs(q.x)*3.5)*exp(-(q.y-.25)*2.6); c = mix(c, c*.35, .7*(1.-smoothstep(-.02,.05+b,ell(q-vec2(0.,.285),vec2(.42,.055)))));
    if (max(abs(q.x)-.5,max(q.y-.3,-q.y-.68))<b*1.5) { vec4 k = diya(q, t, s, b); c = mix(c, k.rgb/max(k.a,1e-3), k.a); } }
  for (int i=0;i<8;i++){ float f = float(i), y = fract(t*.06*(1.+hash1(f))+hash1(f+3.)); vec2 q = p-vec2((fract(f*.618)-.5)*1.9*e+.03*sin(t*.8+f*2.), .9-y*.85); c += vec3(1.,.7,.3)*.7*smoothstep(.004,.0,length(q))*sin(y*PI); }
  return c; }`);

s('temple-fireworks', 'Temple festival night', 'ഉത്സവരാത്രി', KIT + `
vec3 burst(vec2 p, float t, float s, float e){ float T = 2.6, n = floor(t/T+s*.37), a = fract(t/T+s*.37)*T, h = hash1(n*3.+s*17.), h2 = hash1(n*5.+s*11.); vec2 o = vec2((fract(s*.618+h*.35)-.5)*1.7*e, .13+.2*h2); float R = (.17+.09*h)*(1.-exp(-a*3.2)), life = smoothstep(2.3,.5,a);
  vec3 k = hsv2rgb(vec3(fract(h*3.+s*.31), .55+.25*h2, 1.)), c = vec3(0.); if (a<.0) return c; vec2 q = p-o; q.y -= .035*a*a; float r = length(q); if (r>R+.05) return c; float an = atan(q.y,q.x)/TAU;
  for (int j=0;j<2;j++){ float f = float(j), m = 26.-8.*f, id = floor(an*m+.5*f), w = hash1(id+n*7.+f*31.+s), g = (fract(an*m+.5*f)-.5)*TAU/m*r, Rj = R*(1.-.42*f)*(.86+.2*w), tail = Rj*(.72-.42*exp(-a*2.)); float al = smoothstep(tail-.05,Rj,r)*smoothstep(Rj+.006,Rj-.002,r); c += k*al*smoothstep(.0045,.0,abs(g))*1.1; c += mix(k,vec3(1.),.65)*smoothstep(.0085,.0,length(vec2(r-Rj,g)))*(.7+.5*sin(a*30.+w*40.)*step(.9,a)); }
  c *= life; c += k*exp(-r*16.)*exp(-a*6.)*2.; return c; }
float roof(vec2 q, float w0, float w1, float h){ float u = sat(q.y/h); return max(max(-q.y,q.y-h), (abs(q.x)-mix(w0,w1,u*(.55+.45*u)))*.8); }
vec3 temple(vec2 p, float t, float e){ // ground at y = 0, up is negative
  vec3 c = vec3(-1.); vec3 wood = vec3(.2,.09,.08), wall = vec3(.42,.2,.12), tile = vec3(.35,.12,.12), lit = vec3(1.,.72,.32); float d;
  d = max(abs(p.x)-3., max(p.y,-p.y-.085)); if (d<0.) c = wall*.7; float rows = floor(-p.y/.021); vec2 g = vec2((fract(p.x/.021)-.5)*.021, (fract(-p.y/.021)-.5)*.021); float tw = .75+.25*sin(t*6.+hash(vec2(floor(p.x/.021),rows))*60.); float lampw = max(-p.y-.084, abs(p.x)<.13 ? 1. : -1.);
  if (d<0. && p.y<-.0) { c += lit*(.18+tw*(1.2*smoothstep(.0062,.001,length(g))+.45*exp(-length(g)*260.))); }
  d = max(abs(p.y+.092)-.011, abs(p.x)-3.); if (d<0.) c = tile*(1.+.5*step(.5,fract(p.x*60.)));
  // gate tower in the middle
  d = max(abs(p.x)-.1, max(p.y,-p.y-.13)); if (d<0.) { c = mix(wall, lit*.95, exp(-length(p-vec2(0.,-.045))*12.)); if (max(abs(p.x)-.026, -p.y-.085)<0. || length(p-vec2(0.,-.085))<.026) c = mix(vec3(1.,.85,.5), vec3(.8,.4,.12), sat(length(p-vec2(0.,-.03))*14.)); float pl = abs(abs(p.x)-.062)-.024; if (abs(pl)<.004) c = wood*1.7; }
  for (int i=0;i<3;i++){ float f = float(i), w = .155-.036*f, y = -.205-.082*f; vec2 q = p-vec2(0.,y); d = max(abs(p.x)-w*.6, abs(q.y-.09)-.016); if (d<0. && i>0) c = mix(wood, lit, .8*step(abs(fract(p.x*52.)-.5),.24)); d = roof(q, w*.52, w, .076); if (d<0.) { c = mix(vec3(.62,.24,.17), tile, q.y/.076)*(.78+.3*step(.45,fract(q.y*105.)))*(.9+.15*step(.5,fract(p.x*60.))); } float ed = length(vec2((fract(p.x/.0165)-.5)*.0165, q.y-.0785)); if (abs(p.x)<w) { if (abs(q.y-.0775)<.0045) c = wood; if (ed<.0042) c = lit*(1.+.5*tw); } }
  d = max(abs(p.x)*1.15-(p.y+.448)*.72, max(p.y+.37,-p.y-.448)); if (d<0.) c = mix(vec3(.7,.3,.18), lit, .55*step(.3,abs(sin(atan(p.x,p.y+.36)*9.)))); d = min(length(p-vec2(0.,-.455))-.0065, max(abs(p.x)-.0018, abs(p.y+.47)-.014)); if (d<0.) c = vec3(1.,.82,.4);
  // flag mast
  vec2 m = vec2(abs(abs(p.x)-.185), p.y); if (e<.25) m.x = 1.; d = max(m.x-.0042-.002*step(.5,fract(p.y*34.)), max(p.y,-p.y-.3)); if (d<0.) c = mix(vec3(1.,.8,.36), vec3(.6,.36,.1), step(0.,p.x)); return c; }
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime, e = .5*uRes.x/uRes.y, gy = .735; float w = step(gy,p.y), y = max(p.y-gy-.012,0.), z = 1./(y+.05); vec2 q = p; if (w>.5) { q.x += (noise(vec2(p.x*z*1.4, z*7.-t*.8))-.5)*(.012+.09*y); q.y = 2.*gy-p.y+.012; }
  vec3 c = mix(vec3(.03,.03,.13), vec3(.22,.09,.26), smoothstep(0.,.7,q.y)); c += step(.93,hash(floor(q*42.)))*smoothstep(.12,.0,length(fract(q*42.)-.5))*.7*smoothstep(.6,.1,q.y); vec3 f = vec3(0.); for (int i=0;i<5;i++) f += burst(q, t+float(i)*.13, float(i)+1., e); c += f; c += vec3(1.,.5,.2)*.32*exp(-abs(q.y-gy+.05)*7.)*exp(-abs(q.x)*2.);
  float tr = gy-.12-.09*noise(vec2(q.x*8.,3.))-.035*noise(vec2(q.x*30.,3.)); put(c, vec3(.05,.04,.1), max(tr-q.y,q.y-gy)); vec3 k = temple(q-vec2(0.,gy), t, e); if (k.x>=0. && q.y<=gy) c = k;
  if (w>.5) { c = mix(c*vec3(.62,.62,.78), vec3(.03,.03,.1), sat(.1+y*1.5)); c += vec3(1.,.7,.4)*.12*smoothstep(.6,.9,noise(vec2(p.x*z*2.,z*14.-t))); if (p.y<gy+.012) c = mix(vec3(.45,.25,.18), vec3(.2,.1,.1), (p.y-gy)/.012); 
    vec2 g = vec2(p.x/.13, 0.); float id = floor(g.x), h = hash1(id+3.); vec2 l = vec2((fract(g.x)-.5-(h-.5)*.5)*.13, p.y-(.8+.13*h)-.0015*sin(t+id)); float d = ell(l,vec2(.015,.0045)); c += vec3(1.,.55,.2)*.5*exp(-length(l*vec2(1.,1.6))*42.); put(c, vec3(.5,.2,.1), d); put(c, vec3(1.,.93,.65), ell(l-vec2(0.,-.0085),vec2(.0028,.0075))); }
  return c; }`);

s('pooram', 'Festival elephants', 'പൂരം', KIT + `
vec3 umb(float h){ return h<.2 ? vec3(.88,.1,.16) : h<.4 ? vec3(.06,.5,.33) : h<.6 ? vec3(1.,.72,.1) : h<.8 ? vec3(.5,.13,.55) : vec3(.95,.35,.12); }
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime, e = .5*uRes.x/uRes.y, gy = .83; vec2 s = p-vec2(0.,.34);
  vec3 c = mix(vec3(.32,.2,.44), vec3(1.,.56,.32), smoothstep(-.1,.42,p.y)); c = mix(c, vec3(1.,.84,.52), smoothstep(.25,.6,p.y)); if (p.y<.6) c = mix(c, vec3(1.,.78,.6), smoothstep(.5,.78,fbm(vec2(p.x*1.8+t*.012,p.y*6.)))*.6*smoothstep(.6,.5,p.y)); c += vec3(1.,.75,.35)*(.4*exp(-length(s)*4.)+.07*smoothstep(0.,1.,sin(atan(s.y,s.x)*16.+t*.2))*smoothstep(.8,.1,length(s))); put(c, vec3(1.,.95,.76), length(s)-.1);
  // far temple tower and trees
  float d = 1.; for (int i=0;i<3;i++){ float f = float(i), w = .17-.04*f; vec2 q = p-vec2(0.,.5-.075*f); float u = sat(q.y/.066); d = min(d, max(max(-q.y,q.y-.066), abs(q.x)-mix(w*.5,w,u*u*.4+u*.6))); d = min(d, max(abs(q.x)-w*.62, abs(q.y-.075)-.022)); } d = min(d, max(abs(p.x)*1.1-(p.y-.29)*.8, abs(p.y-.325)-.035)); d = min(d, max(abs(p.x)-.13, .57-p.y)); float tr = .6-.1*noise(vec2(p.x*7.,3.))-.03*noise(vec2(p.x*30.,1.)); d = min(d, tr-p.y); put(c, vec3(.74,.4,.36), d);
  c = mix(c, vec3(1.,.76,.5), .5*smoothstep(.45,.7,p.y)); vec3 g = mix(vec3(.83,.55,.36), vec3(.42,.22,.2), smoothstep(gy-.05,1.,p.y)); put(c, g, gy-.05-p.y);
  // one elephant per cell, the middle one is the tallest
  float w = .186, id = floor(p.x/w+.5), big = id==0. ? 1. : 0., sc = .9+.13*big+.02*sin(id*4.); vec2 q = vec2(p.x-id*w, p.y-gy-.004*abs(id))/sc; q.x += .003*sin(t*.9+id*1.7); float ax = abs(q.x), h = hash1(id+7.), fl = .5+.5*sin(t*1.5+id*1.3); vec3 dk = vec3(.27,.2,.22), hi = vec3(.55,.42,.4);
  // riders and what they hold
  float ty = -.415; for (int i=0;i<3;i++){ float f = float(i)-1.; vec2 r = q-vec2(f*.036,ty+.012*f*f); float dd = min(length(r-vec2(0.,-.046))-.0098, smin(cap(r,vec2(-.008,-.028),vec2(.008,-.028),.0075,.0075), cap(r,vec2(0.,-.02),vec2(0.,.012),.0125,.014), .006)); dd = min(dd, cap(r,vec2(.0,-.028),vec2(f*.006,-.06-.012*(1.-f*f)),.0045,.0035)); put(c, vec3(.33,.18,.14), dd*sc); put(c, vec3(1.,.95,.88), max(dd,-r.y-.008)*sc); put(c, vec3(.95,.72,.3), max(dd,abs(r.y+.002)-.0025)*sc); }
  vec2 u = q-vec2(.004*sin(t*1.1+id), -.61-.02*big-.012*abs(sin(t*1.5+id*1.3))); put(c, vec3(.9,.7,.32), max(abs(q.x)-.0022, max(q.y+.43,-q.y-.62))*sc); float ur = .073+.009*big, tw = u.x/ur; vec3 uc = umb(hash1(id+2.)); float ed = -.004+.007*abs(sin(asin(clamp(tw,-1.,1.))*6.+t*.9)); d = max(length(u*vec2(1.,1.16))-ur, u.y-ed); vec3 k = uc*(1.12-.5*smoothstep(-.6,1.,tw)); float rib = abs(fract(asin(clamp(tw,-1.,1.))*1.9+t*.28)-.5); k = mix(k, k*.7, smoothstep(.06,.0,rib)); k = mix(k, vec3(1.,.84,.4), smoothstep(-.022,-.017,u.y)*.95); k = mix(k, uc*.8, smoothstep(-.011,-.007,u.y)); k = mix(k, vec3(1.,.86,.45), smoothstep(.0035,.0015,abs(length(u*vec2(1.,1.16))-ur*.62))); put(c, k, d*sc); put(c, vec3(1.,.84,.4), min(length(u-vec2(0.,-ur*.9))-.006, max(abs(u.x)-.0018,abs(u.y+ur*.98)-.009))*sc); d = length(vec2((fract(u.x*70.+.5)-.5)/70.,u.y-ed-.007))-.0045; put(c, vec3(1.,.86,.45), max(d,abs(u.x)-ur*.96)*sc);
  // peacock fans and white whisks at the sides
  for (int i=0;i<2;i++){ float f = float(i)*2.-1.; vec2 v = rot(f*(-.32+.12*sin(t*2.2+id)))*(q-vec2(f*.04,-.452)); if (i==0) { put(c, vec3(.9,.7,.32), max(abs(v.x)-.0016,abs(v.y+.02)-.026)*sc); float r = length(v-vec2(0.,-.066)); put(c, vec3(1.,.85,.42), r-.026); put(c, vec3(.05,.42,.4), r-.0225); put(c, vec3(.1,.2,.55), r-.014); put(c, vec3(1.,.8,.35), r-.0068); } else { put(c, vec3(.9,.7,.32), max(abs(v.x)-.002,abs(v.y+.012)-.018)*sc); float r = ell(v-vec2(.004*sin(t*3.+v.y*60.),-.058),vec2(.0165,.032))+.003*sin(v.x*900.+v.y*50.); put(c, mix(vec3(1.), vec3(.82,.78,.82), smoothstep(-.01,.012,v.x)), r*sc); } }
  // body, legs, ears
  d = smin(ell(q-vec2(0.,-.27),vec2(.082,.13)), ell(q-vec2(0.,-.2),vec2(.076,.09)), .04); d = min(d, max(abs(ax-.045)-.0255-.004*smoothstep(-.04,.0,q.y), max(q.y,-q.y-.2))); put(c, mix(dk*.62, dk*.9, smoothstep(0.,-.3,q.y)), d*sc); put(c, vec3(.75,.62,.55), max(length(vec2((fract(ax*110.)-.5)/110.,q.y+.004))-.004, abs(ax-.045)-.022)*sc);
  vec2 er = vec2(ax-.06-.005*fl, q.y+.292); er.x *= 1.15-.2*fl; d = ell(rot(-.2)*er, vec2(.031,.067)); d = max(d, -er.x-.034); put(c, dk*.8, d-.003); put(c, mix(mix(dk,hi,.7), vec3(.72,.48,.42), smoothstep(-.01,-.03,d)*.55), d*sc); put(c, vec3(1.,.78,.32), (length(er-vec2(.014,.066))-.006)*sc); put(c, vec3(.85,.1,.15), (length(er-vec2(.014,.066))-.003)*sc);
  // head, trunk, tusks
  float sx = .009*sin(t*1.2+id*2.)*smoothstep(-.2,.0,q.y); d = smin(ell(vec2(ax-.028,q.y+.352),vec2(.037,.04)), ell(q-vec2(0.,-.3),vec2(.062,.072)), .03); vec2 tk = vec2(q.x-sx,q.y); float tb = mix(.036,.0165,sat((q.y+.26)/.2)); float trk = max(abs(tk.x)-tb, max(-q.y-.28,q.y+.045)); trk = min(trk, length(tk-vec2(.0,-.045))-.0165); d = smin(d, trk, .02); put(c, dk*.45, (d-.0035)*sc); k = mix(hi, dk, smoothstep(-.02,.055,q.x+.02)); k *= .86+.14*smoothstep(.2,.45,abs(fract(q.y*62.)-.5))*step(-.24,q.y); put(c, k, d*sc);
  vec2 tu = vec2(ax-.041,q.y+.215); float tt = sat(tu.y/.085); d = max(abs(tu.x-.018*tt*tt-.002)-.0088*(1.-.72*tt), max(-tu.y,tu.y-.085)); put(c, dk*.5, (d-.0022)*sc); put(c, mix(vec3(1.,.98,.9), vec3(.85,.75,.62), smoothstep(-.004,.009,tu.x-.018*tt*tt)), d*sc); put(c, vec3(1.,.8,.35), max(abs(tu.x-.003)-.0095, abs(tu.y-.012)-.005)*sc);
  put(c, vec3(1.), ell(vec2(ax-.047,q.y+.262),vec2(.0075,.0055))*sc); put(c, vec3(.08,.04,.05), (length(vec2(ax-.047,q.y+.262))-.0042)*sc);
  // golden forehead plate
  float ny = q.y+.398, nw = .056*sqrt(max(1.-pow(sat(ny/.205),2.4),0.))*smoothstep(-.012,.012,ny); d = max(ax-nw, max(-ny,ny-.205)); vec3 go = mix(vec3(1.,.87,.42), vec3(.8,.48,.1), smoothstep(-.035,.05,q.x)); put(c, vec3(.55,.08,.1), (d-.0045)*sc); if (d<.002) { vec2 b = vec2(q.x*62.+.5*mod(floor(ny*62.),2.),ny*62.), f = fract(b)-.5; vec3 n = go*(.72+.45*smoothstep(.42,.1,length(f+.08)))+.45*smoothstep(.16,.02,length(f+vec2(.12,.14))); float mid = min(length(q-vec2(0.,-.335))-.0145, length(vec2(ax-.028,q.y+.352))-.0135); mid = min(mid, length(q-vec2(0.,-.285))-.011); n = mix(n, go*1.12, cov(mid-.003)); n = mix(n, vec3(.8,.08,.14), cov(mid+.0045)); n += .22*smoothstep(.12,.0,abs(fract(q.x*1.2+q.y*.8-t*.22+id*.3)-.5)*.7); c = mix(c, n, cov(d*sc)); }
  // crowd in front
  if (p.y>.82) for (int l=0;l<2;l++){ float f = float(l), cw = .042+.014*f, x = p.x+f*.019, ci = floor(x/cw), r = hash1(ci+f*40.); vec2 v = vec2((fract(x/cw)-.5)*cw, p.y-.885-.05*f-.02*r+.004*abs(sin(t*3.+r*9.))); float z = 1.+.35*f; v /= z; d = smin(length(v)-.0118, cap(v,vec2(-.009,.03),vec2(.009,.03),.0095,.0095), .008); d = min(d, max(abs(v.x)-.0185-.8*max(v.y-.03,0.), .028-v.y)); if (r>.5) { vec2 a = vec2(abs(v.x),v.y); d = smin(d, min(cap(a,vec2(.016,.028),vec2(.02,-.003),.0045,.0038), cap(a,vec2(.02,-.003),vec2(.0135+.002*sin(t*4.+r*30.),-.034),.0036,.003)), .003); } put(c, mix(vec3(.45,.2,.2), vec3(.16,.07,.1), f), d*z); c = mix(c, vec3(1.,.62,.35), .55*smoothstep(-.0035,-.0005,d)*step(d,0.)*step(v.y,.001)); }
  for (int i=0;i<10;i++){ float f = float(i), y = fract(t*.07*(1.+hash1(f))+hash1(f+3.)); vec2 v = rot(t*1.3+f)*(p-vec2((fract(f*.618)-.5)*2.*e+.03*sin(t+f*2.),y)); c = mix(c, mod(f,2.)<.5 ? vec3(1.,.8,.2) : vec3(.95,.25,.2), .9*cov(ell(v,vec2(.0065,.0035)))); }
  return c; }`);

s('snake-boat', 'Snake boat race', 'വള്ളംകളി', KIT + PALM + `
// q: 0 at the waterline, x runs along the boat (stern at the left), one rower every S
vec4 crew(vec2 q, float t, float s, vec3 team){ float S = .062, id = floor(q.x/S), st = t*4.6+s, a = sin(st), b = cos(st); vec2 r = vec2(q.x-(id+.5)*S, q.y+.03); float ln = .012*a+.006; vec3 skin = mix(vec3(.42,.24,.16), vec3(.28,.15,.11), step(.5,hash1(id+s)));
  vec4 o = vec4(0.); float d = cap(r, vec2(-.004,.008), vec2(ln,-.034), .0098, .0092); vec2 hd = vec2(ln+.005,-.056); vec3 k = r.y>-.006 ? vec3(1.,.97,.9) : skin; o = mix(o, vec4(k,1.), cov(d)); o = mix(o, vec4(skin,1.), cov(length(r-hd)-.0088)); o = mix(o, vec4(team,1.), cov(max(length(r-hd)-.0095, r.y-hd.y+.0015)));
  vec2 h = vec2(ln+.019,-.018-.007*b), w = vec2(.02+.02*a,.03-.014*max(b,0.)); o = mix(o, vec4(.95,.76,.42,1.), cov(min(seg(r,h+vec2(-.003,-.014),w)-.0016, ell(rot(atan(w.x-h.x,w.y-h.y))*(r-w),vec2(.0048,.0125))))); o = mix(o, vec4(skin*1.15,1.), cov(cap(r,vec2(ln,-.034),h,.0042,.0034))); return o; }
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime, e = .5*uRes.x/uRes.y, hz = .42; vec2 s = p-vec2(.1,.2);
  vec3 c = mix(vec3(.2,.55,.83), vec3(.8,.93,.92), smoothstep(-.05,.42,p.y)); c = mix(c, vec3(1.), smoothstep(.48,.72,fbm(vec2(p.x*2.+t*.03,p.y*5.+2.)))*.75); c += vec3(1.,.9,.6)*.35*exp(-length(s)*5.);
  float h = hz-.07-.05*noise(vec2(p.x*4.+t*.05,1.))-.012*noise(vec2(p.x*18.+t*.2,1.)); put(c, vec3(.55,.75,.72), h-p.y); float px = p.x+t*.035, w = .15, id = floor(px/w), r = hash1(id+4.); vec2 q = vec2((fract(px/w)-.5)*w, p.y-hz+.01); if (q.y>-.28) put(c, mix(vec3(.2,.45,.33), vec3(.3,.55,.38), r), palm(q, vec2((r-.5)*.05,-.15-.09*r), .072, r*20.));
  h = hz-.03-.028*noise(vec2(px*11.,8.))-.012*noise(vec2(px*48.,2.)); put(c, vec3(.13,.38,.27), h-p.y);
  // people cheering on the bank
  for (int l=0;l<2;l++){ float f = float(l), cw = .0165, x = px+f*.008, ci = floor(x/cw), hr = hash1(ci+f*50.); vec2 v = vec2((fract(x/cw)-.5)*cw, p.y-hz+.014-.01*f+.004*abs(sin(t*4.+hr*20.))); float d = min(length(v+vec2(0.,.0125))-.0043, max(abs(v.x)-.0052,abs(v.y)-.0085)); d = min(d, cap(vec2(abs(v.x),v.y),vec2(.005,-.004),vec2(.0068,-.02),.0014,.0012)+step(hr,.5)); put(c, mix(vec3(.36,.2,.15), hsv2rgb(vec3(fract(hr*7.),.62,.95)), step(-.0075,v.y)), d); }
  if (p.y>hz) { float y = p.y-hz, z = 1./(y+.05), n = noise(vec2(p.x*z*1.7+t*.9, z*8.-t*.6)), m = noise(vec2(p.x*z*4.+t*1.5, z*19.-t)); vec3 k = mix(vec3(.4,.68,.6), vec3(.03,.27,.33), smoothstep(0.,.5,y+.08*(n-.5))); k += .14*smoothstep(.55,.85,m)+vec3(.5,.55,.4)*.5*smoothstep(.62,.9,n)*exp(-y*4.); c = mix(c, k, cov(hz-p.y)); }
  // three boats side by side; the high stern stays in view, the bow may leave a narrow frame
  for (int l=0;l<3;l++){ float f = float(l), z = (.78+.3*f+.12*f*f)*mix(.8,1.,smoothstep(.3,.8,e)), wl = .545+.125*f+.03*f*f, xs = -e*.86+(f==1. ? .07 : f<1. ? -.02 : -.04)*(.4+.6*smoothstep(.3,.8,e))+.03*sin(t*.5+f*2.1)+.012*sin(t*4.6+f), T = max(1.72*e/z,.72); vec2 b = vec2(p.x-xs, p.y-wl-.002*sin(t*2.+f))/z; float u = b.x; vec3 team = f<.5 ? vec3(1.,.75,.1) : f<1.5 ? vec3(.12,.5,.95) : vec3(.93,.13,.16);
    if (b.y<-.46 || b.y>.1 || u<-.1 || u>T+.05) continue;
    float cell = floor(u/.062); if (cell>3.5 && (cell+1.)*.062<T-.05) { vec4 k = crew(b, t, f*1.7, team); c = mix(c, k.rgb, k.a); }
    for (int i=0;i<2;i++){ float g = float(i); vec2 v = vec2(u-.165-.048*g, b.y+.052); float a = .012*sin(t*4.6+g), d = min(cap(v,vec2(0.,.03),vec2(0.,-.035),.008,.0065), min(cap(v,vec2(0.,-.035),vec2(.003,-.066),.011,.01), length(v-vec2(.004,-.09))-.0095)); put(c, v.y>-.03 ? vec3(1.,.97,.9) : vec3(.36,.2,.14), d*z); put(c, team, max(length(v-vec2(.004,-.09))-.0102, v.y+.0915)*z); put(c, vec3(.9,.7,.4), (seg(v,vec2(.016,-.075),vec2(-.045+a,.085))-.0022)*z); put(c, vec3(.36,.2,.14), min(cap(v,vec2(.002,-.062),vec2(.008+a*.3,-.045),.004,.0035), 1.)*z); }
    float top = -.026-.34*pow(sat(1.-u/.2),2.6)-.05*pow(sat((u-T+.2)/.2),2.), bot = .012-.33*pow(sat(1.-u/.17),2.4)-.055*pow(sat((u-T+.16)/.16),2.), d = max(max(top-b.y,b.y-bot), max(-u,u-T)); vec3 hull = mix(vec3(.3,.16,.1), vec3(.09,.05,.05), smoothstep(top,bot,b.y)); hull = mix(hull, vec3(1.,.8,.35), smoothstep(.0028,.0014,abs(b.y-top-.0065))); hull = mix(hull, vec3(1.,.82,.4), step(length(vec2((fract(u*16.)-.5)/16.,b.y-mix(top,bot,.62))),.0032)*step(.14,u)); if (u<.05) hull = mix(hull, vec3(1.,.8,.32), .85*step(.45,fract(b.y*42.))); put(c, hull, d*z);
    put(c, vec3(.85,.62,.25), max(abs(u-.006)-.0016, max(b.y+.35,-b.y-.4))*z); vec2 fg = vec2(u-.007,b.y+.385); fg.y += .004*sin(fg.x*90.+t*8.); put(c, team, max(max(-fg.x,fg.x-.055+abs(fg.y)*.6), abs(fg.y)-.014)*z);
    float ends = smoothstep(.1,.24,u)*smoothstep(T+.02,T-.14,u), foam = noise(vec2(u*26.+t*5., b.y*90.)), sp = exp(-abs(b.y-.014)*52.)*ends; c = mix(c, vec3(1.), sp*smoothstep(.36,.72,foam+.12*sin(u*101.+t*9.2))*step(-.004,b.y)); c = mix(c, c*.55, .5*smoothstep(.045,.0,b.y-.01)*smoothstep(.006,.012,b.y)*ends*(1.-sp)); }
  return c; }`);

s('eid-moon', 'Crescent moon', 'പെരുന്നാൾ നിലാവ്', KIT + `
vec3 lantern(vec3 c, vec2 p, float L, float z, float t, float s){ float a = .06*sin(t*.9+s); vec2 q = rot(a)*(p); if (abs(q.x)>.1*z+.1 || q.y>L+.2*z) return c; put(c, vec3(.75,.55,.25), max(abs(q.x)-.0011, q.y-L)); q = (q-vec2(0.,L))/z; float fl = .88+.12*sin(t*6.+s*3.)*sin(t*3.7+s); vec3 go = mix(vec3(1.,.83,.4), vec3(.62,.38,.12), smoothstep(-.03,.035,q.x));
  float w = q.y<.07 ? mix(.016,.036,sat((q.y-.028)/.042)) : mix(.036,.02,sat((q.y-.07)/.06)); float d = max(abs(q.x)-w, max(.028-q.y,q.y-.13)); vec3 g = mix(vec3(1.,.93,.6), vec3(1.,.5,.13), sat(length(q-vec2(0.,.085))*17.))*fl; float m = min(abs(q.x), abs(abs(q.x)-w*.62)); g = mix(g, go*.75, smoothstep(.0028,.0014,m)); g = mix(g, go*.75, smoothstep(.0026,.0012,abs(q.y-.07))); c += vec3(1.,.6,.2)*.42*fl*exp(-length(q-vec2(0.,.08))*19.); put(c, g, d*z);
  d = max(abs(q.x)-.018*sqrt(sat((q.y-.004)/.026)), max(.004-q.y,q.y-.03)); d = min(d, abs(length(q-vec2(0.,-.002))-.0055)-.0016); d = min(d, box(q-vec2(0.,.029),vec2(.0195,.0022))); d = min(d, box(q-vec2(0.,.132),vec2(.0225,.003))); d = min(d, max(abs(q.x)-.016*sat((.158-q.y)/.024), abs(q.y-.146)-.012)); put(c, go, d*z); return c; }
float dome(vec2 q, float r, float h){ float y = -q.y/h, w = r*(y<.0 ? 1. : sqrt(max(1.-y*y,0.))*(1.+.22*sin(sat(y)*PI))); w = mix(w, r*.0+max(0.,(1.12-y))*r*.35, smoothstep(.78,1.,y)); return max(abs(q.x)-w, max(q.y,-q.y-h*1.12)); }
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime, e = .5*uRes.x/uRes.y, gy = .86; vec3 c = mix(vec3(.02,.07,.17), vec3(.05,.27,.36), smoothstep(-.05,.55,p.y)); c = mix(c, vec3(.96,.62,.42), smoothstep(.45,.95,p.y)*.75);
  vec2 g = p*30., id = floor(g); float h = hash(id+3.); vec2 f = fract(g)-.3-.4*hash2(id); c += vec3(1.,.95,.8)*step(.72,h)*smoothstep(.13*(.5+h*.6),.0,length(f))*(.55+.45*sin(t*(1.+h*2.)+h*60.))*smoothstep(.62,.2,p.y);
  vec2 m = (p-vec2(.0,.315))/mix(.86,1.,smoothstep(.3,.5,e)); float r = length(m); c += vec3(.95,.9,.65)*(.3*exp(-r*5.)+.16*exp(-r*14.)); float cr = max(length(m)-.13, .112-length(m-vec2(.052,-.03))); vec3 mc = mix(vec3(1.,.98,.86), vec3(1.,.84,.5), smoothstep(-.12,.1,m.y)); mc -= .07*smoothstep(.45,.62,noise(m*46.)); c += vec3(1.,.9,.6)*.35*smoothstep(.03,.0,cr); put(c, mc, cr);
  vec2 sq = rot(.25+.05*sin(t))*(m-vec2(.075,-.045)); float sr = length(sq), an = PI/5., bn = mod(atan(sq.x,-sq.y),2.*an)-an; vec2 a1 = .036*vec2(cos(an),sin(an)), a2 = vec2(.0155,0.), ed = a1-a2, v = sr*vec2(cos(bn),abs(sin(bn)))-a2; float sd = (v.x*ed.y-v.y*ed.x)/length(ed); c += vec3(1.,.9,.6)*.3*exp(-sr*30.); put(c, vec3(1.,.93,.66), sd);
  float cl = fbm(vec2(p.x*2.2-t*.03,p.y*9.)); c = mix(c, vec3(.35,.42,.5), .5*smoothstep(.5,.75,cl)*smoothstep(.08,.3,p.y)*smoothstep(.72,.5,p.y)*smoothstep(.12,.24,r));
  // far town
  float w = .07, k = floor(p.x/w), hh = hash1(k+2.); vec2 q = vec2((fract(p.x/w)-.5)*w, p.y-gy+.1+.05*hh); float d = hh>.55 ? min(dome(q,.026,.032), max(abs(q.x)-.028,-q.y)) : hh>.4 ? min(max(abs(q.x)-.006,-q.y-.09), dome(q+vec2(0.,.088),.009,.02)) : max(abs(q.x)-.03,-q.y); put(c, vec3(.17,.32,.4), min(d, gy-.075-p.y));
  // the mosque
  vec3 body = mix(vec3(.03,.11,.17), vec3(.05,.17,.22), smoothstep(gy,.5,p.y)), rim = vec3(1.,.72,.45); q = p-vec2(0.,gy); float ax = abs(q.x); d = min(dome(q-vec2(0.,-.185),.098,.125), max(ax-.105,max(q.y,-q.y-.19))); d = min(d, min(dome(vec2(ax-.155,q.y+.125),.042,.056), max(ax-.21,max(q.y,-q.y-.128)))); float mi = abs(ax-.235); float mr = .0145-.003*step(.24,-q.y)-.002*step(.34,-q.y); float mn = max(mi-mr, max(q.y,-q.y-.41)); mn = min(mn, max(mi-.0215, min(abs(q.y+.24)-.006,abs(q.y+.345)-.0055))); mn = min(mn, dome(vec2(mi,q.y+.408),.0145,.036)); d = min(d, mn); d = min(d, max(ax-.0016,abs(q.y+.345)-.025)); d = min(d, max(mi-.0011,abs(q.y+.465)-.018)); d = min(d, max(q.y-.2,-q.y-.03)); vec3 mk = mix(body, rim, .55*smoothstep(-.006,-.0005,d)*smoothstep(.0,-.12,q.y)); put(c, mk, d);
  vec2 mo2 = q-vec2(0.,-.378); put(c, vec3(1.,.82,.4), max(length(mo2)-.0125, .0098-length(mo2-vec2(.0045,-.003)))); put(c, vec3(1.,.78,.4), max(abs(q.y+.186)-.0022,ax-.106));
  // lit arches
  float fl = .92+.08*sin(t*2.); vec2 a = vec2((fract(q.x/.0525+.5)-.5)*.0525, q.y+.045); float ai = abs(floor(q.x/.0525+.5)); float ar = max(abs(a.x)-.0165*(a.y<-.03 ? sqrt(max(1.-pow((a.y+.03)/-.028,2.),0.)) : 1.), max(a.y-.045,-a.y-.058)); if (ai<4.) put(c, mix(vec3(1.,.86,.5), vec3(1.,.55,.2), smoothstep(-.05,.045,a.y))*fl, ar); a = vec2((fract(q.x/.03+.5)-.5)*.03, q.y+.15); if (ax<.075) put(c, vec3(1.,.8,.42)*fl, length(a)-.0068); a = vec2(mi,q.y+.29); put(c, vec3(1.,.8,.42)*fl, max(abs(a.x)-.0042,abs(a.y)-.017)); put(c, vec3(1.,.8,.42)*fl, max(mi-.0042,abs(q.y+.375)-.011));
  if (p.y>gy) { vec3 gr = mix(vec3(.05,.15,.2), vec3(.02,.06,.1), smoothstep(gy,1.,p.y)); gr += vec3(1.,.65,.3)*.3*exp(-(p.y-gy)*22.)*(.5+.5*cos(q.x*119.)*step(ax,.19)); put(c, gr, gy-p.y); }
  // hanging lanterns
  float s1 = max(e-.075,.2); c = lantern(c, p-vec2(-s1,-.02), .19, 1.15, t, 1.); c = lantern(c, p-vec2(s1-.02,-.02), .1, 1.0, t, 3.); if (e>.42) { c = lantern(c, p-vec2(-s1+.2,-.02), .07, .85, t, 5.); c = lantern(c, p-vec2(s1-.22,-.02), .2, .9, t, 7.); } if (e>.7) { c = lantern(c, p-vec2(-s1+.38,-.02), .15, .75, t, 9.); }
  return c; }`);

s('christmas', 'Christmas star', 'ക്രിസ്മസ് നക്ഷത്രം', KIT + `
// five pointed star, distance to the edge; also which half of a point we are on
vec2 star5(vec2 q, float R, float k){ float an = PI/5., a = atan(q.x,-q.y), b = mod(a+an,2.*an)-an; vec2 u = length(q)*vec2(cos(b),abs(sin(b))); vec2 a1 = vec2(R,0.), a2 = R*k*vec2(cos(an),sin(an)), ed = a2-a1, v = u-a1; return vec2((ed.y*v.x-ed.x*v.y)/length(ed), sign(b)); }
vec3 lamp(vec3 c, vec2 p, float R, vec3 a, vec3 b, float t, float s, float L){ vec2 q = rot(.05*sin(t*.8+s))*p; float fl = .93+.07*sin(t*3.+s); c += b*(.75*exp(-max(length(q-vec2(0.,L))-R*.45,0.)*(1.9/R))*.6)*fl; put(c, vec3(.1,.07,.1), max(abs(q.x)-.0014, q.y-L+R*.8)); q.y -= L; vec2 d = star5(q,R,.46); if (d.x<.004) { float r = length(q)/R; vec3 k = mix(vec3(1.,.97,.8), a, smoothstep(.0,.62,r)); k *= (d.y>0. ? 1.08 : .8)*fl; float an = atan(q.x,-q.y)/TAU*5.; vec2 h = vec2((fract(an+.5)-.5)*TAU/5.*length(q), length(q)); float dots = 1.; for (int i=0;i<4;i++){ float f = float(i); dots = min(dots, length(h-vec2(0.,R*(.36+.15*f)))-R*(.042-.007*f)); } dots = min(dots, abs(length(q)-R*.24)-R*.012); k = mix(k, vec3(1.,.98,.75), cov(dots)*.9); k = mix(k, b*.5, smoothstep(-.0035,-.001,d.x)*.8); c = mix(c, k, cov(d.x)); } return c; }
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime, e = .5*uRes.x/uRes.y, gy = .83; vec3 c = mix(vec3(.03,.06,.2), vec3(.12,.2,.45), smoothstep(0.,.75,p.y)); c = mix(c, vec3(.55,.32,.5), smoothstep(.45,.95,p.y)*.7);
  vec2 g = p*28., id = floor(g); float h = hash(id+3.); c += step(.72,h)*smoothstep(.12*(.5+h*.6),.0,length(fract(g)-.3-.4*hash2(id)))*(.6+.4*sin(t*(1.+h*2.)+h*60.))*smoothstep(.7,.3,p.y);
  for (int i=0;i<12;i++){ float f = float(i), z = hash1(f+2.), r = mix(.014,.045,z*z); vec2 o = vec2((fract(f*.618+.2)-.5)*2.1*e, .3+.45*hash1(f+9.)+.008*sin(t*.5+f)); float d = length(p-o)-r; if (d<.01) c += mix(vec3(1.,.75,.35), fract(f*.37)<.5 ? vec3(1.,.3,.3) : vec3(.3,.9,.6), step(.45,fract(f*.71)))*(1.-smoothstep(-.004,.007,d))*(.13+.1*smoothstep(-r*.4,0.,d))*(.7+.3*sin(t*(1.+z)+f*2.)); }
  // hills and church
  float hl = gy-.08-.06*sin(p.x*3.+1.)-.03*noise(vec2(p.x*9.,2.)); put(c, vec3(.13,.17,.36), hl-p.y); float tw = .045, ti = floor(p.x/tw), tr = hash1(ti+5.); vec2 q = vec2((fract(p.x/tw)-.5)*tw, p.y-gy-.015); float th = .1+.07*tr, u = -q.y/th; put(c, mix(vec3(.05,.12,.2), vec3(.07,.18,.25), tr), max(abs(q.x)-.021*(1.-fract(u*3.4)*.62)*sat(1.12-u), max(-u,u-1.)*th));
  q = p-vec2(0.,gy+.02); float ax = abs(q.x), fl = .93+.07*sin(t*2.3); vec3 wall = mix(vec3(.93,.9,.95), vec3(.5,.5,.72), smoothstep(.0,-.3,q.y))*.92; wall = mix(wall, vec3(1.,.8,.5), .35*exp(-(-q.y)*9.)); vec3 rf = vec3(.62,.2,.22);
  float d = max(ax-.135, max(q.y,-q.y-.12)); put(c, wall*.86, d); d = max(ax*.55-(q.y+.205)*.86, q.y+.115); put(c, rf, d-.008); put(c, wall*.93, d+.006); d = max(ax-.036, max(q.y,-q.y-.245)); put(c, wall, d); d = max(ax*.9-(q.y+.35)*.37, q.y+.243); put(c, rf*.95, d); put(c, rf*1.3, max(d, q.x+.002)); put(c, vec3(1.,.9,.6), min(max(ax-.0024,abs(q.y+.372)-.024), max(ax-.0115,abs(q.y+.378)-.0024)));
  vec2 w = vec2(ax-.086,q.y+.066); d = max(abs(w.x)-.0125*(w.y<-.01 ? sqrt(max(1.-pow((w.y+.01)/.017,2.),0.)) : 1.), max(w.y-.026,-w.y-.027)); w = vec2(q.x,q.y+.036); d = min(d, max(abs(w.x)-.0185*(w.y<-.02 ? sqrt(max(1.-pow((w.y+.02)/.021,2.),0.)) : 1.), max(w.y-.036,-w.y-.041))); w = vec2(q.x,q.y+.195); d = min(d, max(abs(w.x)-.0095*(w.y<-.006 ? sqrt(max(1.-pow((w.y+.006)/.013,2.),0.)) : 1.), max(w.y-.02,-w.y-.019))); d = min(d, length(q-vec2(0.,-.14))-.0145); put(c, vec3(.4,.25,.25), d-.003); put(c, mix(vec3(1.,.9,.55), vec3(1.,.62,.25), sat(-q.y*2.))*fl, max(d, .0011-min(abs(q.x),abs(ax-.086))));
  // ground with warm light and strings of little lamps
  hl = gy+.018-.012*sin(p.x*7.)-.006*noise(vec2(p.x*20.,1.)); vec3 gr = mix(vec3(.62,.68,.93), vec3(.25,.3,.58), smoothstep(gy,1.02,p.y)); gr += vec3(1.,.62,.25)*.5*exp(-length((p-vec2(0.,gy+.02))*vec2(2.2,8.))); put(c, gr, hl-p.y);
  for (int i=0;i<2;i++){ float f = float(i), W = .3+.12*f, x = p.x+.07*f+.15, k = fract(x/W)-.5, y = .055+.05*f+.17*(.25-k*k)*(.7+.3*f); put(c, vec3(.05,.06,.14), abs(p.y-y)-.0009); float n = 9., kk = (floor(k*n)+.5)/n; vec2 b = vec2((k-kk)*W, p.y-(.055+.05*f+.17*(.25-kk*kk)*(.7+.3*f))-.006); float hu = fract((floor(k*n)+floor(x/W)*9.)*.31+f*.2), on = .45+.55*smoothstep(-.2,.6,sin(t*2.6+hu*18.)); vec3 lc = hu<.25 ? vec3(1.,.3,.25) : hu<.5 ? vec3(1.,.8,.3) : hu<.75 ? vec3(.35,.9,.5) : vec3(.4,.65,1.); c += lc*on*.5*exp(-length(b)*75.); put(c, mix(lc,vec3(1.),.35)*(.5+.5*on), ell(b,vec2(.0045,.0065))); }
  // paper stars
  if (e>.45) { c = lamp(c, p-vec2(-e*.66,-.02), .085, vec3(1.,.8,.2), vec3(1.,.55,.1), t, 2., .27); c = lamp(c, p-vec2(e*.66,-.02), .095, vec3(.35,.85,.75), vec3(.1,.6,.6), t, 4., .34); } else { c = lamp(c, p-vec2(-e+.075,-.02), .055, vec3(1.,.8,.2), vec3(1.,.55,.1), t, 2., .17); c = lamp(c, p-vec2(e-.07,-.02), .05, vec3(.35,.85,.75), vec3(.1,.6,.6), t, 4., .135); }
  c = lamp(c, p-vec2(0.,-.02), .165, vec3(1.,.2,.16), vec3(1.,.28,.12), t, 0., .325);
  for (int l=0;l<2;l++){ float f = float(l), k = 9.-3.*f; vec2 v = p*k; v.y -= t*(.35+.2*f); v.x += .3*sin(t*.6+floor(v.y)*2.+f); vec2 vi = floor(v); float s = hash(vi+f*30.); vec2 o = fract(v)-.5-(hash2(vi+f)-.5)*.6; c += .75*step(.45,s)*smoothstep(.055*(.5+s*.7),.0,length(o)); }
  return c; }`);

s('vishu-konna', 'Konna flowers', 'കണിക്കൊന്ന', KIT + `
vec3 bloom(vec3 c, vec2 q, float R, float a, float b, float s){ float r = length(q); if (r>R*1.3+b) return c; float th = atan(q.y,q.x)+a, pt = abs(cos(th*2.5)), d = r-R*(.5+.5*sqrt(pt)); vec3 k = mix(vec3(1.,.9,.25), vec3(.98,.68,.06), smoothstep(.15*R,R,r)*.8+.25*s); k = mix(k, vec3(1.,.98,.62), .55*smoothstep(.5,1.,pt)*smoothstep(R*.35,R*.8,r)); k *= .8+.2*smoothstep(.0,.35,pt); k = mix(k, vec3(.72,.45,.05), smoothstep(R*.2,R*.1,r)); c = mix(c, c*vec3(.75,.68,.45), .5*(1.-smoothstep(-b,b+R*.25,d-R*.04))); return mix(c, k, 1.-smoothstep(-b,b,d)); }
vec3 bunch(vec3 c, vec2 p, float L, float R, float s, float b, float t){ if (p.y>L+R*2.) return c; p.x += .05*sin(t*.8+s)*p.y*(1.2-p.y); if (abs(p.x)>R*3.) return c; c = mix(c, vec3(.45,.6,.15), (1.-smoothstep(.0014,.0014+b*2.,abs(p.x)))*step(p.y,L)); float S = R*1.25; for (int j=0;j<2;j++){ float row = floor(p.y/S-.5*float(j)+.5); for (int i=0;i<2;i++){ float f = float(i)*2.-1., y = (row+.5*float(j))*S, u = y/L; if (y<.0 || u>1.) continue; float h = hash(vec2(row+float(j)*.5,f)+s), z = 1.-.62*u*u, wd = R*(1.5-1.1*u); vec2 o = p-vec2(f*wd*(.55+.55*h), y+(h-.5)*S*.7); if (u>.78) { vec2 bd = o; float d = length(bd*vec2(1.15,1.))-R*.42*z; c = mix(c, mix(vec3(.85,.88,.25), vec3(.62,.72,.12), smoothstep(-R*.3,R*.3,bd.x+bd.y)), 1.-smoothstep(-b,b,d)); } else c = bloom(c, o, R*z, h*6.3+.2*sin(t+h*9.), b, h); } } return c; }
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime, e = .5*uRes.x/uRes.y; vec2 s = p-vec2(-.1,.12); vec3 c = mix(vec3(.98,.95,.68), vec3(.5,.74,.42), smoothstep(-.05,.95,p.y+.12*abs(p.x))); c = mix(c, vec3(.33,.58,.33), .6*smoothstep(.6,1.05,p.y)); c += vec3(1.,.95,.6)*.4*exp(-length(s)*3.2);
  for (int i=0;i<10;i++){ float f = float(i); vec2 o = vec2((fract(f*.618+.2)-.5)*2.2*e, hash1(f+9.)*.95+.01*sin(t*.5+f)); float d = length(p-o)-mix(.03,.085,fract(f*.382)); if (d<.02) c = mix(c, fract(f*.37)<.6 ? vec3(1.,.93,.5) : vec3(.72,.88,.5), (1.-smoothstep(-.014,.016,d))*(.22+.12*sin(t*.6+f))); }
  float w = .135, id = floor(p.x/w), h = hash1(id+3.); c = bunch(c, vec2((fract(p.x/w)-.5)*w+(h-.5)*.03, p.y+.02), .3+.22*h, .019, id*3., .008, t);
  w = .19; id = floor(p.x/w+.5); h = hash1(id+13.); c = bunch(c, vec2(p.x-id*w+(h-.5)*.03, p.y+.02), (id==0. ? .3 : .42)+.17*h, .0285, id*5.+1., .0012, t);
  // leaves along the top
  for (int i=0;i<2;i++){ float f = float(i), W = .072, x = p.x+f*.036, k = floor(x/W), r = hash1(k+f*20.+6.); vec2 q = rot((r-.5)*1.5+.06*sin(t+k))*(vec2((fract(x/W)-.5)*W, p.y-.005-.03*f)); float u = sat(q.y/.13), wd = .031*sqrt(max(u*(1.-u)*4.,0.))*(1.-.3*u), d = max(abs(q.x)-wd, max(-q.y,q.y-.13)); vec3 g = mix(vec3(.16,.42,.14), vec3(.5,.74,.25), .5*r+.35*step(0.,q.x)); g = mix(g, vec3(.75,.88,.45), smoothstep(.0022,.0008,abs(q.x))); c = mix(c, c*.7, .4*(1.-smoothstep(-.002,.012,d-.004))); put(c, g*(.85+.15*step(.3,fract((q.y-abs(q.x)*.8)*70.))), d); }
  // the kani: bell metal bowl with cucumber, coconut, mango and flowers
  float by = .965, z = clamp(e/.3,.8,1.15); vec2 q = (p-vec2(0.,by))/z; float ax = abs(q.x); c = mix(c, c*vec3(.55,.55,.4), .7*(1.-smoothstep(-.01,.03,ell(q-vec2(0.,.005),vec2(.2,.022)))));
  vec2 k = q-vec2(-.085,-.155); float d = length(k*vec2(1.,1.08))-.052; put(c, mix(vec3(.62,.4,.24), vec3(.3,.17,.1), smoothstep(-.04,.05,k.x+k.y))*(.9+.14*sin(atan(k.y,k.x)*30.+length(k)*90.)), d*z); d = ell(k-vec2(.008,-.012),vec2(.036,.031)); put(c, vec3(1.,.99,.95), d*z); put(c, vec3(.86,.85,.82), ell(k-vec2(.008,-.01),vec2(.023,.018))*z);
  k = rot(-.45)*(q-vec2(.035,-.165)); d = ell(k,vec2(.092,.036)); vec3 cu = mix(vec3(1.,.8,.22), vec3(.87,.5,.07), smoothstep(-.03,.035,k.y)); cu = mix(cu, vec3(1.,.95,.66), .75*smoothstep(.3,.42,abs(fract(k.y/.036*1.6+.2)-.5))*smoothstep(1.,.5,abs(k.x)/.09)); put(c, cu, d*z); k = q-vec2(.105,-.13); d = smin(ell(k,vec2(.036,.031)), length(k-vec2(.016,-.012))-.022, .02); put(c, mix(vec3(.98,.78,.2), vec3(.45,.65,.16), smoothstep(-.03,.03,k.x-k.y*.5)), d*z);
  for (int i=0;i<6;i++){ float f = float(i); c = bloom(c, (q-vec2(-.135+.054*f, -.112-.013*sin(f*2.3)))*z, .026, f*1.3, .0012, fract(f*.37)); }
  float y = -q.y, bw = y<.012 ? .075 : mix(.085,.178,sqrt(sat((y-.012)/.09))); d = max(ax-bw, max(-y,y-.103)); vec3 br = mix(vec3(1.,.86,.46), vec3(.52,.3,.08), smoothstep(-.12,.16,q.x)); br += .4*vec3(1.,.95,.7)*exp(-pow((q.x+.075)/.017,2.)); br *= .86+.14*smoothstep(.0,.35,abs(fract(y*34.)-.5)); put(c, br, d*z); d = max(abs(y-.105)-.0075, ax-.186); put(c, mix(vec3(1.,.9,.55), vec3(.65,.4,.12), smoothstep(-.12,.17,q.x)), (d-.002)*z);
  for (int i=0;i<9;i++){ float f = float(i), yy = fract(t*.075*(1.+.6*hash1(f))+hash1(f+3.)); vec2 v = rot(t*1.4+f*2.)*(p-vec2((fract(f*.618)-.5)*2.*e+.045*sin(t*.9+f*2.),yy*1.1-.05)); d = ell(v,vec2(.0125,.0072)); put(c, vec3(1.,.86,.2)*(.85+.2*step(0.,v.y)), d); }
  return c; }`);

cat = 'motion';
s('flow-gradient', 'Flowing gradient', 'ഒഴുകുന്ന നിറങ്ങൾ', MOVE + `
vec3 scene(vec2 uv){ vec2 p = centre(uv)*.9; float t = uTime*.35;
  for (int i=0;i<4;i++){ float f = float(i); p += vec2(.32*sin(p.y*(1.5+.35*f)+t*(1.+.2*f)+f*1.3), .3*cos(p.x*(1.7+.3*f)-t*(.8+.15*f)+f*2.1)); }
  float a = .5+.5*sin(p.x*3.1+p.y*1.5), b = .5+.5*sin(p.y*3.3-p.x*1.9+1.6);
  vec3 c = mix(uC0, uC1, smoothstep(.1,.9,a)); c = mix(c, uC2, smoothstep(.45,1.,b)*.92); c *= .92+.14*sin(p.x*2.6-p.y*1.7+.8);
  return dith(c+.07*smoothstep(.5,1.,a*b)); }`, { c: ['#5b2bff', '#ff3d86', '#ffb648'], stock: true });

s('aurora', 'Aurora', 'ധ്രുവദീപ്തി', MOVE + `
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime; vec3 c = mix(vec3(.01,.015,.07), vec3(.03,.07,.16), p.y); vec2 g = p*34., id = floor(g); float h = hash(id+3.);
  c += step(.7,h)*smoothstep(.1*(.5+h*.7),.0,length(fract(g)-.3-.4*hash2(id)))*(.55+.45*sin(t*(1.+h*2.)+h*60.));
  for (int i=0;i<3;i++){ float f = float(i), x = p.x*1.25+f*.71, wv = .13*sin(x*2.3+t*.21+f*2.)+.055*sin(x*5.3-t*.33+f), hh = .78-.17*f+wv-p.y; float st = noise(vec2(x*8.+wv*22.+t*.15, f*7.+t*.1))*.55+noise(vec2(x*34.+wv*60., t*.3+f*3.))*.45;
    float v = smoothstep(-.015,.035,hh)*exp(-max(hh,0.)/(.09+.36*st*st)); vec3 k = mix(uC0, uC1, smoothstep(.0,.26,hh)); k = mix(k, uC2, smoothstep(.16,.55,hh)); c += k*v*(.22+1.25*st*st)*(1.-.2*f); }
  c += uC0*.05*smoothstep(.5,1.1,p.y); return dith(1.-exp(-c*1.35)); }`, { c: ['#2dffa0', '#2f8bff', '#b04bff'], stock: true });

s('gold-bokeh', 'Gold bokeh', 'സ്വർണ്ണത്തിളക്കം', MOVE + `
vec3 scene(vec2 uv){ vec2 p = centre(uv); float t = uTime; vec3 c = mix(uC2*2.1, uC2*.5, sat(length(p-vec2(.12,-.2))*1.15)); c += uC1*.2*exp(-length(p-vec2(-.15,.35))*2.4);
  for (int i=0;i<6;i++){ float f = float(i), s = 1.6+f*.85, b = i<2 ? .055 : .012+.01*f; vec4 d = dots(rot(f*.8+.2)*(p+vec2(.03*sin(t*.2+f), .022*t*(1.+.3*f)))*s+f*4.3, f, .1, .4); if (d.w>.42) c += mix(uC0, uC1, d.z)*(1.-smoothstep(-b,b*.6,d.x))*(.13+.26*smoothstep(-d.y*.6,.0,d.x))*(.6+.4*sin(t*(.5+d.z)+d.w*40.)); }
  for (int i=0;i<2;i++){ float f = float(i); vec4 d = dots((p+vec2(.0,.03*t*(1.+f)))*(7.+5.*f)+f*3., f+9., .015, .05); if (d.w>.5) c += uC0*exp(-max(d.x,0.)*38.)*.9*pow(.5+.5*sin(t*(1.+d.z*2.)+d.w*60.),4.); }
  return dith(c); }`, { c: ['#ffd27a', '#ff9a2e', '#2b1405'], stock: true });

s('particles', 'Floating particles', 'ഒഴുകുന്ന തരികൾ', MOVE + `
vec3 scene(vec2 uv){ vec2 p = centre(uv); float t = uTime; vec3 c = mix(mix(uC2,uC0,.38), uC2*.7, smoothstep(.0,1.,length(p-vec2(.15,-.3)))); c += uC0*.07*noise(p*2.+vec2(t*.08,-t*.05));
  for (int i=0;i<6;i++){ float f = float(i), s = 2.2+1.9*f, b = i<2 ? .09 : .02; vec2 q = p+.035*vec2(sin(t*.31+f*2.+p.y*3.),cos(t*.27+f+p.x*3.)); q.y += t*(.012+.007*f); vec4 d = dots(rot(f)*q*s+f*5.1, f, i<2 ? .07 : .02, i<2 ? .17 : .055); if (d.w>.35) { float tw = .6+.4*sin(t*(.6+d.z*1.4)+d.w*50.); c += mix(uC0, uC1, d.z)*((1.-smoothstep(-b,b,d.x))*(i<2 ? .2 : .85)+.22*exp(-max(d.x,0.)*16.)*step(1.5,f))*tw; } }
  return dith(c); }`, { c: ['#58b7ff', '#ffffff', '#0a1433'], stock: true });

s('silk', 'Silk waves', 'പട്ടിന്റെ ഓളങ്ങൾ', MOVE + `
float fold(vec2 p, float t){ float a = p.x*2.1+p.y*1.2+.55*sin(p.y*2.3+t*.55)+.28*sin(p.x*3.1-p.y*2.2+t*.4); return sin(a*1.9+.9*sin(a*.7+p.y*1.3-t*.3))+.22*sin(a*5.1+p.y*2.-t*.5); }
vec3 scene(vec2 uv){ vec2 p = centre(uv)*1.2; float t = uTime, e = .01, h = fold(p,t); vec2 g = vec2(fold(p+vec2(e,0.),t), fold(p+vec2(0.,e),t))-h; vec3 n = normalize(vec3(-g/e*.2,1.)), l = normalize(vec3(-.55,-.6,.7));
  float df = max(dot(n,l),0.), sp = pow(max(dot(n,normalize(l+vec3(0.,0.,1.))),0.),22.); vec3 c = mix(uC0*.62, uC1, smoothstep(.02,.98,df)); c *= .86+.14*h; c = mix(c, uC2, sat(.72*sp+.1*smoothstep(.6,1.1,h)));
  return dith(c*(.985+.03*sin((p.x-p.y)*420.)*sin(p.y*60.)*sp)); }`, { c: ['#7d0a3a', '#f23b6d', '#ffd9cf'], stock: true });

s('light-rays', 'Light rays', 'പ്രകാശരശ്മികൾ', MOVE + `
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime, e = .5*uRes.x/uRes.y; vec2 s = p-vec2(-e*.45,-.2); float a = atan(s.x,s.y), r = length(s), ray = noise(vec2(a*8.+t*.1, t*.17))*.6+noise(vec2(a*21.-t*.16, 3.+t*.13))*.4;
  vec3 c = mix(uC2*1.7, uC2*.55, sat(r*.85)); c = mix(c, uC1, .6*exp(-r*1.9)); ray = smoothstep(.38,.85,ray); c += mix(uC0, uC1, sat(r*.75))*ray*.95*exp(-r*1.05); c += uC0*.55*exp(-r*4.2);
  for (int i=0;i<4;i++){ float f = float(i); vec2 q = p+.03*vec2(sin(t*.3+f*2.+p.y*4.),cos(t*.23+f)); q.y -= t*.012*(1.+f*.5); vec4 d = dots(rot(f)*q*(4.+3.*f)+f*7., f, .02, .07); if (d.w>.4) c += uC0*(1.-smoothstep(-.03,.03,d.x))*(.12+.6*ray)*exp(-r*.7)*(.6+.4*sin(t*(.7+d.z)+d.w*40.)); }
  return dith(c); }`, { c: ['#ffe29a', '#ff8a3c', '#1d0c33'], stock: true });

s('retro-grid', 'Retro grid', 'റെട്രോ ഗ്രിഡ്', MOVE + `
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime, e = .5*uRes.x/uRes.y, hz = .6; vec3 c = mix(uC2*.55, mix(uC2,uC0,.62), smoothstep(.05,hz,p.y));
  if (p.y<hz) { vec2 g = p*30., id = floor(g); float h = hash(id+3.); c += step(.78,h)*smoothstep(.11,.0,length(fract(g)-.3-.4*hash2(id)))*(.5+.5*sin(t*(1.+h*2.)+h*60.))*smoothstep(hz,.15,p.y);
    float R = min(.21,e*.66); vec2 s = p-vec2(0.,hz-R*.72); float v = s.y/R, d = length(s)-R, bar = fract(v*4.5-t*.22), w = mix(-.02,.62,sat(v*.62+.38)); c += uC0*.55*exp(-max(d,0.)*9.); vec3 k = mix(vec3(1.,.93,.42), uC0, smoothstep(-.9,.75,v)); c = mix(c, k, cov(d)*(1.-cov((abs(bar-.5)*2.-w)*R*.11)));
    float x = p.x*7.+3., i = floor(x), f = fract(x), m = hz-.012-.1*smoothstep(.05,.6,abs(p.x))*mix(hash1(i),hash1(i+1.),f)-.02*abs(fract(x*2.3)-.5); float md = m-p.y; put(c, uC2*.45, md); c += uC1*(.9*smoothstep(.0028,.0,abs(md))+.25*exp(-abs(md)*70.)); }
  else { float y = p.y-hz, q = y+.012; vec2 l = vec2(abs(fract(p.x/q*.95+.5)-.5)*q/.95, abs(fract(.16/q+t*.9)-.5)*q*q/.16); float d = min(l.x,l.y); c = mix(uC2*.8, uC2*.25, sat(y*3.)); float fa = smoothstep(.0,.07,y); c += mix(uC1,uC0,.25+.4*sin(p.x*2.))*(smoothstep(.0026,.0006,d)*(.35+.65*fa)+.42*exp(-d*85.)*fa); }
  c += mix(uC0,vec3(1.),.35)*.75*exp(-abs(p.y-hz)*75.); return dith(c); }`, { c: ['#ff3fa4', '#2ad9ff', '#210a45'], stock: true });

s('star-tunnel', 'Star tunnel', 'നക്ഷത്ര തുരങ്കം', MOVE + `
vec3 scene(vec2 uv){ float t = uTime; vec2 p = centre(uv)-.05*vec2(sin(t*.31),cos(t*.23)); float r = max(length(p),1e-3), a = atan(p.y,p.x)/TAU+.012*t, l = log(r); vec3 c = mix(mix(uC2,uC0,.22), uC2*.6, smoothstep(.0,.7,r)); c += uC0*.5*exp(-r*7.); c += uC0*.1*noise(vec2(cos(a*TAU)*2.+4.,l*2.5-t*.8+sin(a*TAU)*2.))*smoothstep(.0,.5,r);
  for (int i=0;i<5;i++){ float f = float(i), n = 22.+13.*f, k = 1.15+.22*f; vec2 q = vec2(a*n+f*.4, l*k-t*(.75+.16*f)), id = vec2(mod(floor(q.x),n), 0.); q.y += hash1(id.x+f*23.)*9.; id.y = floor(q.y); vec2 o = hash2(id+f*31.); float h = hash(id+f*11.+5.); if (h<.38) continue; vec2 g = fract(q)-vec2(.25+.5*o.x,.35+.3*o.y); float w = (.0011+.0055*h*h)*(.35+r*1.7), x = abs(g.x)*TAU/n*r, tail = smoothstep(.33,.0,-g.y)*smoothstep(.028,.0,g.y);
    c += mix(uC0, uC1, sat(o.y+.3))*(smoothstep(w,w*.2,x)*tail+.35*exp(-x/w*.7)*tail*tail)*smoothstep(.015,.3,r)*(.35+.9*h); }
  return dith(c); }`, { c: ['#7fa8ff', '#ffffff', '#070a22'], stock: true });

s('blobs', 'Liquid blobs', 'ദ്രാവകത്തുള്ളികൾ', MOVE + `
vec3 scene(vec2 uv){ vec2 p = centre(uv), g = vec2(0.), ex = .5*uRes/U; float t = uTime*.45, s = 0., k = 0., sh = 0.;
  for (int i=0;i<8;i++){ float f = float(i), r = .1+.085*fract(f*.618+.3); r *= r; vec2 o = ex*.86*vec2(sin(t*(.55+.11*f)+f*2.4), cos(t*(.43+.09*f)+f*1.7)), d = p-o; float m = r/(dot(d,d)+.0015); s += m; g += d*m*m/r; k += m*fract(f*.382); d -= vec2(.03,.05); sh += r/(dot(d,d)+.0015); }
  k /= s; vec3 c = mix(uC2*1.35, uC2*.7, smoothstep(-.6,.7,p.x+p.y)); c *= 1.-.42*smoothstep(.55,1.05,sh);
  float w = max(fwidth(s),1e-3); g *= .15/max(s*s,1e-3); g /= max(length(g)*1.04,1.); vec3 n = vec3(g, sqrt(max(1.-dot(g,g),.0))), l = normalize(vec3(-.5,-.65,.7)); float df = sat(dot(n,l));
  vec3 q = mix(uC0, uC1, smoothstep(.2,.8,k)); q *= .62+.55*df; q += .85*pow(sat(dot(n,normalize(l+vec3(0.,0.,1.)))),48.); q += uC1*.35*pow(1.-n.z,3.); return dith(mix(c, q, smoothstep(1.-w*.6,1.+w*.6,s))); }`, { c: ['#ff4f7b', '#ffb457', '#3a1a78'], stock: true });

s('plasma', 'Plasma', 'പ്ലാസ്മ', MOVE + `
vec3 scene(vec2 uv){ vec2 p = centre(uv)*2.1; float t = uTime*.7, v = sin(p.x*1.9+t)+sin(p.y*2.2-t*.8)+sin((p.x+p.y)*1.6+t*.6)+sin(length(p-1.2*vec2(sin(t*.4),cos(t*.5)))*3.6-t*1.3); v *= .25;
  vec3 c = mix(uC0, uC1, .5+.5*sin(v*5.2)); c = mix(c, uC2, smoothstep(.1,.95,.5+.5*cos(v*6.4+1.))); float g = cos(v*13.+t); c *= .82+.2*g; c += .16*pow(.5+.5*g,8.); return dith(c); }`, { c: ['#00cfff', '#6a2bff', '#ff2b8a'], stock: true });

s('embers', 'Embers', 'തീപ്പൊരികൾ', MOVE + `
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime; float f0 = n3(vec2(p.x*3.,p.y*2.6+t*.55)), lo = smoothstep(.25,1.15,p.y); vec3 c = mix(uC2*.6, uC2*1.6, p.y); c += uC0*lo*(.18+.75*smoothstep(.3,.75,f0))*.8; c += uC1*.45*smoothstep(.72,1.2,p.y+.25*(f0-.5));
  for (int i=0;i<6;i++){ float f = float(i), s = 3.2+1.7*f; vec2 q = p; q.x += .035*sin(q.y*(6.+f)+t*(1.1+.2*f)+f*2.)+.015*sin(q.y*17.-t*2.+f); q.y += t*(.14+.05*f); vec2 u = q*vec2(s,s*.62)+f*5.3, id = floor(u), o = hash2(id+f*17.); float h = hash(id+f*7.+2.); if (h<.4) continue; vec2 g = (fract(u)-vec2(.2+.6*o.x,.2+.6*o.y))/vec2(s,s*.62); g.x += g.y*.35*sin(t*1.7+h*30.); float r = (.0016+.0042*h*h)*(1.3-.1*f), d = length(g*vec2(1.,.55)), life = smoothstep(-.1,.7,p.y+.3*(o.y-.5));
    float fl = .6+.4*sin(t*(5.+6.*o.x)+h*50.); c += (mix(uC0,uC1,.35+.65*o.y)*smoothstep(r*1.4,r*.4,d)*1.6+uC0*.5*exp(-d/r*.45))*fl*life; }
  return dith(1.-exp(-c*1.4)); }`, { c: ['#ff6a1a', '#ffd36b', '#1c0906'], stock: true });

s('snowfall', 'Snowfall', 'മഞ്ഞുവീഴ്ച', MOVE + `
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime; vec3 c = mix(uC0, uC1, smoothstep(-.05,1.05,p.y+.1*sin(p.x*3.))); c += uC1*.25*exp(-length(p-vec2(.1,.25))*3.);
  for (int i=0;i<7;i++){ float f = float(i), s = i<2 ? 2.6+1.2*f : 4.+2.3*(f-1.), b = i<2 ? .07 : .02+.004*f; vec2 q = p; q.y -= t*(.62/s+.05); q.x += .05*sin(t*.5+q.y*3.+f*2.)+t*.012*sin(f*2.+1.); vec4 d = dots(q*s+f*6.1, f, i<2 ? .05 : .028, i<2 ? .13 : .085); if (d.w>.3) c = mix(c, uC2, (1.-smoothstep(-b,b,d.x))*(i<2 ? .3 : .92-.09*f)); }
  return dith(c); }`, { c: ['#0e2350', '#6f9ddb', '#ffffff'], stock: true });

s('confetti', 'Confetti', 'വർണ്ണക്കടലാസുകൾ', MOVE + `
vec3 tint(float h){ return h<.17 ? vec3(1.,.27,.4) : h<.34 ? vec3(1.,.72,.05) : h<.5 ? vec3(.13,.8,.56) : h<.67 ? vec3(.18,.52,1.) : h<.84 ? vec3(.56,.26,.95) : vec3(1.,.45,.1); }
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime; vec3 c = mix(uC0, uC1, smoothstep(.0,1.,p.y+.18*sin(p.x*2.5+t*.2)));
  for (int i=0;i<5;i++){ float f = float(i), s = 8.6-1.35*f; vec2 q = p; q.y -= t*(.1+.045*f); q.x += .03*sin(t*(.7+.1*f)+q.y*5.+f*2.); vec2 u = q*s+f*4.7, id = floor(u), o = hash2(id+f*17.); float h = hash(id+f*7.+2.); if (h<.34) continue; vec2 g = fract(u)-.5-(o-.5)*.36; float w = t*(1.6+2.2*o.x)+h*40., tl = cos(w), ty = fract(h*7.); g = rot(h*30.+.7*sin(t+h*20.))*g; vec2 z = vec2(.17,ty<.33 ? .17 : .095); float d; g.y /= max(abs(tl),.12); if (ty<.33) d = length(g)-.13; else if (ty<.8) d = max(abs(g.x)-z.x,abs(g.y)-z.y); else { g.y += .06*sin(g.x*22.); d = max(abs(g.x)-.21,abs(g.y)-.042); } d *= max(abs(tl),.12)/s;
    vec3 k = mix(tint(fract(h*13.)), uC2, step(.88,o.y)); k *= tl>0. ? 1. : .84; k = mix(k, vec3(1.), .35*smoothstep(.8,1.,abs(tl))); c = mix(c, c*.86, .8*(1.-smoothstep(-.002,.012,d+.002))); put(c, k, d); }
  return dith(c); }`, { c: ['#fff1d8', '#ffc9de', '#ffffff'], stock: true });

s('halftone', 'Halftone waves', 'പുള്ളിത്തരംഗങ്ങൾ', MOVE + `
vec3 scene(vec2 uv){ vec2 p = centre(uv); float t = uTime, n = 17.; vec3 c = mix(uC0, uC2, .55*smoothstep(.75,-.3,length(p+vec2(.1,.25)))); vec2 q = rot(.52)*p*n, id = floor(q)+.5, w = rot(-.52)*id/n; float v = .5+.5*sin(w.x*3.1+w.y*4.4-t*1.1+1.2*sin(w.y*2.7+t*.5)); v = mix(v, smoothstep(-.7,.75,w.y+.2*sin(w.x*3.+t*.6)), .55);
  put(c, uC1, (length(q-id)-.72*sqrt(v)*smoothstep(.02,.2,v))/n); return c; }`, { c: ['#ffd83a', '#ff3f5e', '#ffffff'], stock: true });

s('stripes', 'Moving stripes', 'നീങ്ങുന്ന വരകൾ', MOVE + `
vec3 scene(vec2 uv){ vec2 p = centre(uv); float x = (p.x+p.y*.62)*4.6-uTime*.42, id = floor(x), f = fract(x), k = mod(id,3.); vec3 a = k<.5 ? uC0 : k<1.5 ? uC1 : uC2, b = k<.5 ? uC1 : k<1.5 ? uC2 : uC0; float px = 4.6*1.18/U; vec3 c = mix(a, b, smoothstep(1.-px,1.,f));
  c *= 1.-.26*exp(-f*7.5); c += .07*smoothstep(.55,1.,f)*(1.-smoothstep(1.-px*2.,1.,f)); c *= 1.03-.1*(p.y+.5)+.025*(noise(p*240.)-.5); return dith(c); }`, { c: ['#ff5a3c', '#ffb531', '#ff7f5c'], stock: true });

s('hexagons', 'Hexagons', 'ഷഡ്ഭുജങ്ങൾ', MOVE + `
vec3 scene(vec2 uv){ vec2 p = centre(uv); float t = uTime, n = 6.4; vec2 q = rot(.16)*p*n+t*vec2(.12,.07), r = vec2(1.,1.732), a = mod(q,r)-r*.5, b = mod(q-r*.5,r)-r*.5, g = dot(a,a)<dot(b,b) ? a : b, id = floor((q-g)*2.+.5); vec2 w = abs(g); float d = .5-max(w.x, dot(w,vec2(.5,.866))), h = hash(id+7.), wv = .5+.5*sin(id.x*.33+id.y*.21-t*1.3+h*1.6), on = pow(wv,3.)*(.35+.65*h);
  vec3 c = mix(uC0*1.25, uC0*.6, smoothstep(-.5,.8,p.y+p.x*.4)); c = mix(c, uC1, on*.85*smoothstep(.02,.09,d)); c += (uC1*.35+.05)*(g.y*-.55+.12)*smoothstep(.02,.06,d)*(.35+on); c += uC2*(smoothstep(.034,.012,abs(d-.035))*(.18+1.05*on)+.4*on*exp(-d*13.)); return dith(c); }`, { c: ['#0c1a40', '#2563ff', '#48e5ff'], stock: true });

s('ink', 'Ink in water', 'വെള്ളത്തിലെ മഷി', MOVE + `
vec3 scene(vec2 uv){ vec2 p = centre(uv)*1.5; float t = uTime*.12; vec2 a = vec2(n3(p+vec2(t,-t*1.6)), n3(p+vec2(5.2,1.3-t))), q = p+1.7*(a-.5); float r = n3(q*1.25+vec2(1.7-t*1.5,9.2+t)), v = r+.55*(a.x-.5)-.12*length(p)+.08;
  float m = smoothstep(.44,.72,v), wisp = smoothstep(.055,.0,abs(v-.47))*.35+smoothstep(.04,.0,abs(v-.4))*.18; vec3 c = mix(uC0, uC0*.93, length(p)*.6), k = mix(uC1, uC2, smoothstep(.36,.62,a.y+.25*(r-.5))); c = mix(c, k, sat(m*.95+wisp)); c = mix(c, k*.45, smoothstep(.66,.95,v)*.7); return dith(c); }`, { c: ['#f6f2ea', '#1d3fbe', '#e0246f'], stock: true });

s('paper', 'Paper', 'കടലാസ്', MOVE + `
// crumpled facets: x is how much the facet faces the light, y the distance to the nearest crease
vec2 facet(vec2 p, float s){ vec2 i = floor(p), f = fract(p), m = vec2(0.), mi = m; float a = 9., b = 9.; for (int k=0;k<9;k++){ vec2 g = vec2(imod(float(k),3.)-1.,idiv(float(k),3.)-1.), o = g+hash2(i+g+s)-f; float d = dot(o,o); if (d<a) { b = a; a = d; m = o; mi = i+g; } else b = min(b,d); } vec2 n = hash2(mi+s+31.)-.5; return vec2(dot(n,vec2(-.8,-1.))+1.1*dot(m,n), sqrt(b)-sqrt(a)); }
vec3 scene(vec2 uv){ vec2 p = centre(uv); float k = floor(uTime*4.); vec2 o = (vec2(hash1(k+1.),hash1(k+5.))-.5)*.05, w = .22*vec2(noise(p*3.+o),noise(p*3.+7.)); vec2 a = facet(p*2.1+w+o*2.,1.), b = facet(rot(.6)*p*4.7+w*2.+o*4.,5.);
  float l = a.x*.24*smoothstep(-.02,.22,a.y+.08)+b.x*.13+.09*smoothstep(.09,.0,a.y)-.03*smoothstep(.06,.0,b.y); vec3 c = uC0*(.985+.42*l); c = mix(c, uC1, sat(.2*smoothstep(.035,.0,a.y)+.12*smoothstep(.04,.0,b.y)+.42*smoothstep(.4,1.15,length(p))));
  vec2 f = (p+o*7.)*U; c *= .97+.045*noise(f*.45)+.025*noise(f*vec2(.07,.5)); vec2 s = (p+o*3.)*46.; float r = hash(floor(s)); c = mix(c, uC1*.62, .5*step(.965,r)*smoothstep(.15,.07,length((fract(s)-.5)*vec2(1.,.4+r)))); return c; }`, { c: ['#f5ecd9', '#cdb893'], stock: true });

s('kasavu', 'Kasavu weave', 'കസവ് നെയ്ത്ത്', MOVE + `
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime, e = .5*uRes.x/uRes.y, y = p.y+.012*sin(p.x*5.+t*.6)+.006*sin(p.x*11.-t*.5), fo = sin(p.x*6.5+1.6*sin(p.x*2.1+t*.25)+p.y*1.4+t*.3); vec2 th = vec2(p.x,y)*170.; float ck = mod(floor(th.x)+floor(th.y),2.); vec2 f = abs(fract(th)-.5); float w = (ck>.5 ? 1.-f.y*1.5 : 1.-f.x*1.5), fine = smoothstep(1.6,4.,U/170.);
  vec3 c = uC0*(1.-.11*mix(.35,w<.6 ? 1. : .3,fine))*(.93+.075*fo); float a = min(y, 1.-y), sh = .55+.45*fo, glint = pow(.5+.5*sin(p.x*9.+p.y*5.-t*1.1+2.*sin(p.x*3.)),6.);
  vec3 go = uC1*(.72+.38*sh)*(.8+.28*mix(.6,step(.25,f.x),fine))+vec3(1.,.93,.7)*(.12+.5*glint)*(.45+.55*sh)*.6; float px = p.x/.052, tri = abs(fract(px)-.5)*2.;
  float d = max(a-.128, .036-a); c = mix(c, go, cov(d)); d = max(a-.128-.044*(1.-tri), .127-a); c = mix(c, go, cov(d*.8)); d = abs(a-.024)-.0035; c = mix(c, go, cov(d)); d = abs(a-.192)-.0016; c = mix(c, go, cov(d)); d = abs(a-.2)-.0028; c = mix(c, go, cov(d));
  vec2 m = vec2((fract(px)-.5)*.052, a-.082); d = abs(m.x)*.9+abs(m.y)-.0225; c = mix(c, uC2*(.8+.3*sh), cov(d)*.95); c = mix(c, go*1.06, cov(abs(m.x)*.9+abs(m.y)-.0125)); c = mix(c, uC2*(.8+.3*sh), cov(length(m)-.0042)); d = min(abs(a-.046)-.0022, abs(a-.118)-.0022); c = mix(c, uC2*(.8+.3*sh), cov(d));
  vec2 b = vec2(p.x,p.y-.5)/.17; float row = floor(b.y+.5); b.x += .5*mod(row,2.); vec2 bi = vec2(fract(b.x)-.5,b.y-row); float br = length(bi), ba = atan(bi.y,bi.x); d = (br-.06-.034*cos(ba*4.))*.17; if (abs(row)<1.5) { c = mix(c, go, cov(d)*.92); c = mix(c, uC2, cov((br-.022)*.17)); } return c*(.97+.05*fo); }`, { c: ['#fbf3df', '#d19a2c', '#9c1f22'], stock: true });

s('kolam', 'Kolam lines', 'കോലം', MOVE + `
float tile(vec2 q, float seed, vec2 id){ float h = hash(vec2(abs(id.x+id.y+1.), abs(id.x-id.y))+seed*13.7); vec2 f = q-id-.5; if (h<.3) return min(abs(f.x),abs(f.y)); if (h<.65) f.x = -f.x; f *= sign(f.x+f.y+1e-5); return abs(length(f-.5)-.5); }
vec3 scene(vec2 uv){ vec2 p = centre(uv); float t = uTime/9., k = floor(t), n = 5.2, far = .62*length(uRes)/U, fr = (1.-pow(1.-sat(fract(t)/.6),1.7))*(far+.12)-.04; vec2 q = vec2(p.x+p.y,p.y-p.x)*n, id = floor(q), dt = q-floor(q+.5); float r = length(p)+.02*sin(atan(p.y,p.x)*8.), s = 1.414*n;
  vec3 c = mix(uC0*1.15, uC0*.62, smoothstep(.1,1.1,length(p))); c *= .94+.1*noise(p*90.)+.05*noise(p*9.); float d = r<fr ? tile(q,k+1.,id) : tile(q,k,id), on = (r<fr ? 1. : k<.5 ? 0. : 1.), g = noise(p*210.); d = d/s; float pw = smoothstep(.0062,.0036,d+.0028*(g-.5)); c = mix(c, uC1, on*pw*(.88+.12*g)); c = mix(c, uC1, .95*smoothstep(.0098,.0072,length(dt)/s+.002*(g-.5)));
  c += uC2*(.9*exp(-abs(r-fr)*38.)*exp(-d*70.)+.16*exp(-abs(r-fr)*9.))*smoothstep(.0,.06,fr)*smoothstep(far+.05,far-.1,fr); return dith(c); }`, { c: ['#8a2a1f', '#fff7ea', '#ffb52e'], stock: true });

s('marble', 'Marble', 'മാർബിൾ', MOVE + `
vec3 scene(vec2 uv){ vec2 p = centre(uv)*1.15; float t = uTime*.05; vec2 w = vec2(n3(p*1.3+t), n3(p*1.3+vec2(4.7,2.1-t)))-.5; vec2 q = p+w*1.25; float a = abs(sin(q.x*3.1+q.y*4.3+1.3)), b = abs(sin(q.x*7.3-q.y*3.7+w.x*4.)), n = noise(p*4.+w*3.);
  vec3 c = mix(uC0, uC1, .2*smoothstep(.3,.75,n)*smoothstep(-.25,.3,w.y)); c = mix(c, uC1, .62*pow(sat(1.-a*1.15),7.)+.2*pow(1.-a,2.5)*n); c = mix(c, uC1, .4*pow(sat(1.-b*1.1),16.)*smoothstep(.35,.7,n)); float v = abs(sin(q.x*2.2-q.y*5.1+.6)+.12*(n-.5)), m = smoothstep(.042,.012,v)*smoothstep(.25,.6,noise(p*2.3+7.)+.2); float gl = .5+.5*sin(p.x*7.+p.y*9.-uTime*1.2);
  c = mix(c, c*.82, .5*smoothstep(.1,.02,v)*m); c = mix(c, mix(uC2*.8, uC2*1.25+.12, gl), m*.95); return dith(c*(1.02-.08*length(p))); }`, { c: ['#f7f5f1', '#525a68', '#cfa24a'], stock: true });

s('night-sky', 'Night sky', 'രാത്രിയാകാശം', MOVE + `
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime; vec2 q = rot(.75)*(p-vec2(.0,.45)); float n = n3(p*2.6+t*.012), m = n3(p*5.3+4.), band = exp(-pow((q.y+.16*(n-.5))/.17,2.)); vec3 c = mix(uC0, uC1*.55, smoothstep(.1,1.25,p.y)); c += uC1*(band*(.25+.75*n)*.75+.18*smoothstep(.4,.8,n)); c += vec3(.95,.5,.75)*.16*band*smoothstep(.45,.75,m); c *= 1.-.45*band*smoothstep(.5,.78,m);
  for (int i=0;i<4;i++){ float f = float(i), s = 6.+11.*f; vec2 g = rot(f*.9)*p*s+f*3.3+t*.006*s*vec2(1.,.4), id = floor(g), o = hash2(id+f*11.); float h = hash(id+f*7.); if (h<.62-.4*band*step(1.5,f)) continue; vec2 v = fract(g)-.18-.64*o; float r = length(v)/s, z = .0007+.0024*pow(h,6.)*(1.-.2*f)+.0009*step(f,.5), tw = .55+.45*sin(t*(1.+2.*o.x)+h*70.); c += uC2*mix(vec3(1.,.86,.7), vec3(.75,.86,1.), o.y)*tw*(smoothstep(z*1.5,z*.3,r)+.28*exp(-r/z*.55)+(i==0 ? .6*exp(-min(abs(v.x),abs(v.y))/s*800.)*exp(-r*80.)*step(.75,h) : 0.)); }
  float k = floor(t/4.), u = fract(t/4.)*4.; vec2 a = vec2((hash1(k+2.)-.3)*uRes.x/uRes.y*.9, .06+.3*hash1(k+7.)), dr = normalize(vec2(-1.,.52)); vec2 v = p-a-dr*u*.75; float al = dot(v,-dr), ac = abs(dot(v,vec2(-dr.y,dr.x))); c += uC2*smoothstep(.0026,.0,ac)*smoothstep(.22,.0,al)*step(0.,al)*smoothstep(.0,.1,u)*smoothstep(.9,.45,u); return dith(c); }`, { c: ['#050a26', '#3a3fa8', '#ffffff'], stock: true });

s('neon-rings', 'Neon rings', 'നിയോൺ വളയങ്ങൾ', MOVE + `
vec3 scene(vec2 uv){ vec2 p = centre(uv); float t = uTime, r = length(p), a = atan(p.y,p.x), far = .56*length(uRes)/U; vec3 c = mix(uC2*2.2, uC2*.6, smoothstep(.0,.9,r));
  for (int i=0;i<7;i++){ float f = float(i), k = fract(f/7.+t*.075), R = k*k*far+.03, al = smoothstep(.0,.15,k)*smoothstep(1.,.8,k), sp = (mod(f,2.)<.5 ? 1. : -1.)*t*(.5+.1*f)+f*1.9, arc = smoothstep(-.35,.25,sin(a*(1.+mod(f,3.))+sp)), d = abs(r-R), w = .0022+.0065*k; vec3 col = mix(uC0, uC1, .5+.5*sin(a+f*1.7+t*.4)); c += al*arc*(mix(col,vec3(1.),.65)*smoothstep(w*1.35,w*.5,d)+col*(.55*exp(-d/w*.5)+.2*exp(-d*13.))); }
  return dith(1.-exp(-c*1.25)); }`, { c: ['#ff2fd0', '#29dcff', '#0b0420'], stock: true });

s('equaliser', 'Equaliser bars', 'ഇക്വലൈസർ', MOVE + `
float lev(float i, float t){ float b = pow(.5+.5*cos(t*TAU*.95),3.); return .1+.9*sat((.42+.3*sin(i*.55+t*2.1)*sin(i*.21-t*1.3)+.28*sin(i*1.7+t*4.3)*sin(i*.9-t*3.1))*(.72+.45*b)); }
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime, e = .5*uRes.x/uRes.y, n = floor(clamp(e*44.,15.,34.)), w = 2.*e/n, i = floor((p.x+e)/w), b0 = .74, y = b0-p.y; bool mir = y<0.; if (mir) y = -y*1.5; float x = (fract((p.x+e)/w)-.5)*w, H = .44*lev(i,t), sg = .0175, k = y/.44; vec3 col = mix(uC0, uC1, smoothstep(.0,.8,k));
  vec3 c = mix(uC2*.7, uC2*1.5, smoothstep(.0,.8,p.y)); c += mix(uC0,uC1,.4)*.2*exp(-abs(p.y-b0)*5.)*(.6+.4*cos(t*TAU*.95)); float cy = (fract(y/sg)-.5)*sg, top = (floor(y/sg)+1.)*sg, d = box(vec2(x,cy),vec2(w*.36-.002,sg*.33-.002))-.002, on = step(top-sg*.5,H), pk = H+.03+.02*sin(t*1.7+i); float cap2 = step(abs(floor(pk/sg)-floor(y/sg)),.1);
  vec3 k3 = mix(uC2*1.9+.02, col*1.05, on); k3 = mix(k3, mix(col,vec3(1.),.6), cap2); float show = step(y,.47); vec3 q = mix(c, k3, cov(d)*show); q += col*on*.16*show*exp(-max(d,0.)*150.); if (mir) q = mix(c, q, .38*smoothstep(.42,.0,y)); return dith(q); }`, { c: ['#17e8b0', '#3b7bff', '#0a1026'], stock: true });

s('soft-clouds', 'Soft clouds', 'മേഘങ്ങൾ', MOVE + `
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime; vec3 c = mix(uC0, uC1, smoothstep(-.05,1.05,p.y)); vec2 q = vec2(p.x*1.6+t*.035, p.y*2.5), w = .35*vec2(noise(q*1.3+t*.05),noise(q*1.3+7.)); float a = n3(q+w)+.09*noise(q*9.+t*.1), b = n3(q+w+vec2(-.07,-.13)); float m = smoothstep(.47,.7,a), sh = sat((a-b)*3.4+.55);
  c = mix(c, mix(mix(uC1,uC0,.32), uC2, sh), m*.95); q = vec2(p.x*.9+t*.07+5., p.y*1.7+3.); a = n3(q+.25*w); c = mix(c, uC2, .5*smoothstep(.52,.85,a)); return dith(c); }`, { c: ['#4f9dff', '#cbe6ff', '#ffffff'], stock: true });

s('sunburst', 'Sunburst', 'രശ്മിവലയം', MOVE + `
vec3 scene(vec2 uv){ vec2 p = centre(uv); float r = length(p), a = atan(p.y,p.x)/TAU*14.+uTime*.16, f = abs(fract(a)-.5)-.25; vec3 c = mix(uC0, uC1, cov(f*TAU/14.*max(r,.002))); c = mix(c, uC2, .5*exp(-r*2.6)); c *= 1.-.2*smoothstep(.45,1.2,r); vec2 g = rot(.785)*p*30., i = floor(g)+.5; put(c, c*.86, (length(g-i)-.62*smoothstep(.45,1.15,length(rot(-.785)*i/30.)))/30.); return dith(c); }`, { c: ['#ffc61a', '#ffae00', '#fff3b8'], stock: true });

s('paper-waves', 'Paper waves', 'കടലാസ് തിരകൾ', MOVE + `
vec3 scene(vec2 uv){ vec2 p = view(uv); float t = uTime; vec3 c = mix(uC2, uC0, .12); 
  for (int i=0;i<7;i++){ float f = float(i), y = .1+.135*f+.05*sin(p.x*(2.6+.25*f)+t*(.35+.05*f)+f*2.3)+.022*sin(p.x*(6.1-.3*f)-t*.5+f*1.1), d = y-p.y, k = f/6.; c *= 1.-.36*exp(-max(d,0.)*32.)*step(0.,d); vec3 w = k<.5 ? mix(uC2, uC1, k*2.) : mix(uC1, uC0, k*2.-1.); w += .09*exp(-max(-d,0.)*55.); put(c, w, d); }
  return dith(c*(.985+.03*noise(p*U*.35))); }`, { c: ['#08306b', '#1e88d8', '#bfe6ff'], stock: true });

s('countdown', 'Countdown sweep', 'കൗണ്ട്ഡൗൺ ചുഴറ്റൽ', MOVE + `
vec3 scene(vec2 uv){ vec2 p = centre(uv); float k = floor(uTime*12.), jit = hash1(k+3.); p += (vec2(jit,hash1(k+9.))-.5)*.004; float r = length(p), a = fract(atan(p.x,-p.y)/TAU), s = fract(uTime), ed = (a-s)*TAU*r; vec3 c = mix(uC0*1.04, uC0*.8, smoothstep(.15,1.05,r)); if (a<s) c = mix(c, uC1, .34); c = mix(c, uC1, .85*cov(max(abs(ed)-.0022, -1.))*step(.001,r));
  float d = min(abs(p.x),abs(p.y))-.0022; d = min(d, abs(r-.36)-.0055); d = min(d, abs(r-.315)-.0055); put(c, uC1, d); vec2 g = vec2(p.x*90.,p.y*90.)+jit*77.; float h = hash(floor(g)+k); c = mix(c, uC1, .55*step(.9985,h)*smoothstep(.5,.2,length(fract(g)-.5))); float sx = (hash1(floor(k/5.)+2.)-.5)*uRes.x/U; c = mix(c, uC0*1.15, .5*smoothstep(.0022,.0,abs(p.x-sx-.002*sin(p.y*9.+k)))*step(.45,hash1(floor(k/5.)+6.)));
  c *= .955+.05*jit+.05*hash(gl_FragCoord.xy*.5+k); return mix(c, uC2, .16*smoothstep(.55,1.1,r)); }`, { c: ['#efe6d0', '#2b2520', '#7a4a22'], stock: true });

s('green-screen', 'Green screen', 'ഗ്രീൻ സ്ക്രീൻ', `vec3 scene(vec2 uv){ return uC0; }`, { c: ['#00b140'], stock: true });

export const SCENES = out;
export const SCENE_CATS: [id: string, en: string, ml: string][] = [['place', 'Places', 'സ്ഥലങ്ങൾ'], ['people', 'People', 'ആളുകൾ'], ['food', 'Food', 'ഭക്ഷണം'], ['festival', 'Festivals', 'ആഘോഷങ്ങൾ'], ['motion', 'Motion backgrounds', 'ചലിക്കുന്ന പശ്ചാത്തലം']];
