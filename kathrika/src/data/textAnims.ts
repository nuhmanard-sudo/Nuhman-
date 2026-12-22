/** Text animations. Letters are whole syllables, so Malayalam conjuncts and vowel signs always stay together. */
import { E, rnd, type AnimKind, type GlyphCtx, type Pose, type TextAnimDef } from '@/engine/anim';
import type { Unit } from '@/engine/text/layout';

type Fn = (o: Pose, p: number, c: GlyphCtx) => void;
interface Opt { win?: number; order?: TextAnimDef['order']; dur?: number; out?: [string, string] | false; side?: boolean }
const inn: TextAnimDef[] = [], outs: TextAnimDef[] = [], loops: TextAnimDef[] = [];

function pair(id: string, name: string, ml: string, unit: Unit, fn: Fn, o: Opt = {}) {
  const mk = (kind: AnimKind, n: string, m: string): TextAnimDef => ({ id: `${id}-${kind}`, name: n, ml: m, kind, unit, win: o.win, order: o.order, side: o.side, dur: o.dur ?? 0.8, fn });
  inn.push(mk('in', name, ml));
  if (o.out !== false) outs.push(mk('out', o.out?.[0] ?? name, o.out?.[1] ?? ml));
}
const loop = (id: string, name: string, ml: string, unit: Unit, dur: number, fn: Fn) => loops.push({ id, name, ml, kind: 'loop', unit, dur, fn });
const fade = (o: Pose, p: number, k = 2) => { o.op *= Math.min(1, p * k); };

pair('t-fade', 'Fade', 'മങ്ങൽ', 'all', (o, p) => { o.op *= p; });
pair('t-type', 'Typewriter', 'ടൈപ്പ്റൈറ്റർ', 'char', (o, p) => { o.op *= p > 0 ? 1 : 0; }, { win: 0.001, dur: 1.4, out: ['Backspace', 'മായ്ക്കൽ'] });
pair('t-soft', 'Letter fade', 'അക്ഷരം മങ്ങൽ', 'char', (o, p) => { o.op *= p; }, { win: 0.35, dur: 1.1 });
pair('t-rand', 'Random fade', 'ചിതറി തെളിയൽ', 'char', (o, p) => { o.op *= p; }, { win: 0.3, order: 'rnd', dur: 1.1 });
pair('t-pop', 'Pop', 'പോപ്പ്', 'char', (o, p) => { o.s *= Math.max(0.001, E.back(p, 3)); fade(o, p, 5); }, { win: 0.4 });
pair('t-wpop', 'Word pop', 'വാക്ക് പോപ്പ്', 'word', (o, p) => { o.s *= Math.max(0.001, E.back(p, 2.6)); fade(o, p, 5); }, { win: 0.45, dur: 0.9 });
pair('t-rise', 'Rise', 'ഉയരൽ', 'char', (o, p) => { o.y += (1 - E.out(p)) * 0.9; fade(o, p); }, { win: 0.45, out: ['Fall', 'വീഴ്ച'] });
pair('t-drop', 'Drop', 'വീണുവരവ്', 'char', (o, p) => { o.y -= (1 - E.bounce(p)) * 2.2; fade(o, p, 5); }, { win: 0.5, dur: 1.2, out: ['Fly up', 'പറന്നുപോകൽ'] });
pair('t-wrise', 'Word rise', 'വാക്ക് ഉയരൽ', 'word', (o, p) => { o.y += (1 - E.out(p)) * 0.8; fade(o, p); }, { win: 0.5, dur: 0.9 });
pair('t-lrise', 'Line rise', 'വരി ഉയരൽ', 'line', (o, p) => { o.y += (1 - E.out5(p)) * 1; fade(o, p); }, { win: 0.6 });
pair('t-lslide', 'Line slide', 'വരി സ്ലൈഡ്', 'line', (o, p, c) => { o.x += (1 - E.out5(p)) * (c.line % 2 ? 6 : -6); fade(o, p); }, { win: 0.7 });
pair('t-left', 'From left', 'ഇടത്തുനിന്ന്', 'char', (o, p) => { o.x -= (1 - E.out(p)) * 1.6; fade(o, p); }, { win: 0.45, side: true, out: ['To left', 'ഇടത്തേക്ക്'] });
pair('t-right', 'From right', 'വലത്തുനിന്ന്', 'char', (o, p) => { o.x += (1 - E.out(p)) * 1.6; fade(o, p); }, { win: 0.45, side: true, out: ['To right', 'വലത്തേക്ക്'] });
pair('t-zoom', 'Zoom', 'സൂം', 'all', (o, p) => { o.s *= E.lerp(0.4, 1, E.out(p)); fade(o, p, 2.5); });
pair('t-slam', 'Slam', 'ഇടി', 'all', (o, p, c) => { const e = E.in(Math.min(1, p * 1.8)); o.s *= E.lerp(4, 1, e); o.op *= Math.min(1, p * 4); o.blur = (1 - e) * 0.03; if (e >= 1) { const k = (1 - p) * 2; o.x += (rnd(Math.floor(c.t * 40), 1) - 0.5) * 0.16 * k; o.y += (rnd(Math.floor(c.t * 40), 2) - 0.5) * 0.16 * k; } }, { dur: 0.6 });
pair('t-wslam', 'Word slam', 'വാക്ക് ഇടി', 'word', (o, p) => { const e = E.out5(p); o.s *= E.lerp(3.2, 1, e); o.op *= Math.min(1, p * 5); o.blur = (1 - e) * 0.05; }, { win: 0.35, dur: 1 });
pair('t-stretch', 'Stretch', 'വലിയൽ', 'all', (o, p) => { const e = E.back(p, 1.5); o.sx *= Math.max(0.01, E.lerp(2.6, 1, e)); o.sy *= Math.max(0.01, E.lerp(0.1, 1, e)); fade(o, p, 4); }, { dur: 0.6 });
pair('t-elastic', 'Elastic', 'ഇലാസ്റ്റിക്', 'char', (o, p) => { o.s *= Math.max(0.001, E.elastic(p)); }, { win: 0.65, dur: 1.4 });
pair('t-spin', 'Spin', 'കറക്കം', 'char', (o, p) => { const e = E.out(p); o.rot += (1 - e) * -200; o.s *= Math.max(0.001, e); }, { win: 0.5, dur: 1 });
pair('t-flip', 'Flip', 'ഫ്ലിപ്പ്', 'char', (o, p) => { o.rx += (1 - E.back(p, 1.4)) * 100; fade(o, p, 4); }, { win: 0.45, dur: 1 });
pair('t-turn', 'Turn', 'തിരിയൽ', 'char', (o, p) => { o.ry += (1 - E.out(p)) * 95; fade(o, p, 4); }, { win: 0.45, dur: 1 });
pair('t-lflip', 'Line flip', 'വരി ഫ്ലിപ്പ്', 'line', (o, p) => { o.py = 0.5; o.rx += (1 - E.out(p)) * 90; fade(o, p, 3); }, { win: 0.6, dur: 0.9 });
pair('t-swing', 'Swing', 'ഊഞ്ഞാൽ', 'word', (o, p) => { o.py = -0.5; o.rot += (1 - p) ** 2 * Math.cos(p * 14) * 40; fade(o, p, 5); }, { win: 0.7, dur: 1.3 });
pair('t-blur', 'Blur', 'ബ്ലർ', 'all', (o, p) => { o.blur = (1 - E.out(p)) * 0.09; fade(o, p, 1.4); });
pair('t-focus', 'Focus letters', 'ഫോക്കസ്', 'char', (o, p) => { o.blur = (1 - E.out(p)) * 0.3; o.s *= E.lerp(1.5, 1, E.out(p)); o.op *= p; }, { win: 0.4, dur: 1.2 });
pair('t-spread', 'Spread', 'വിടരൽ', 'char', (o, p, c) => { const k = 1 - E.out(p); o.x -= c.cx * 9 * k; o.op *= p; o.blur = k * 0.12; }, { dur: 1 });
pair('t-gather', 'Gather', 'ഒത്തുചേരൽ', 'char', (o, p, c) => { const k = 1 - E.out(p); o.x += c.cx * 16 * k; o.op *= p; o.blur = k * 0.12; }, { dur: 1 });
pair('t-scatter', 'Scatter', 'ചിതറൽ', 'char', (o, p, c) => { const k = 1 - E.out(p); o.x += (c.r - 0.5) * 9 * k; o.y += (c.r2 - 0.5) * 9 * k; o.rot += (c.r - 0.5) * 300 * k; fade(o, p, 2); }, { dur: 1 });
pair('t-explode', 'Implode', 'കൂടിച്ചേരൽ', 'char', (o, p, c) => { const k = 1 - E.out5(p), a = Math.atan2(c.cy + (c.r - 0.5) * 0.5, c.cx); o.x += Math.cos(a) * 8 * k; o.y += Math.sin(a) * 8 * k; o.s *= 1 + 2 * k; o.op *= p; }, { dur: 0.9, out: ['Explode', 'പൊട്ടിത്തെറി'] });
pair('t-wave', 'Wave in', 'തിരമാല', 'char', (o, p, c) => { const k = 1 - E.out(p); o.y += Math.sin(c.i * 0.9 + p * 5) * 1.4 * k; fade(o, p, 2); }, { win: 0.6, dur: 1.2 });
pair('t-wipe', 'Wipe', 'വൈപ്പ്', 'all', (o, p) => { o.reveal = 1; o.prog = E.io(p); o.soft = 0.03; });
pair('t-swipe', 'Soft wipe', 'മൃദു വൈപ്പ്', 'all', (o, p) => { o.reveal = 1; o.prog = p; o.soft = 0.4; }, { dur: 1 });
pair('t-lwipe', 'Line wipe', 'വരി വൈപ്പ്', 'line', (o, p) => { o.reveal = 1; o.prog = E.io(p); o.soft = 0.03; }, { win: 0.6, dur: 1.1 });
pair('t-up', 'Reveal up', 'വെളിപ്പെടൽ', 'char', (o, p) => { const e = E.out(p); o.reveal = 3; o.prog = e; o.soft = 0.02; o.y += (1 - e) * 0.7; }, { win: 0.5, dur: 1 });
pair('t-split', 'Split', 'പിളരൽ', 'all', (o, p) => { o.reveal = 8; o.prog = E.io(p); o.soft = 0.02; });
pair('t-iris', 'Circle', 'വൃത്തം', 'all', (o, p) => { o.reveal = 5; o.prog = E.io(p); o.soft = 0.02; });
pair('t-dust', 'Dust', 'പൊടി', 'word', (o, p, c) => { o.reveal = 10; o.prog = p; o.soft = 0.15; o.x -= (1 - p) * 0.4 * c.r; o.y -= (1 - p) * 0.3; }, { win: 0.7, dur: 1.2 });
pair('t-flick', 'Neon flicker', 'നിയോൺ', 'char', (o, p, c) => { if (p < 1) o.op *= rnd(Math.floor(c.t * 22) + c.i * 7, 9) < p ? 1 : 0.06; }, { win: 0.7, dur: 1.2 });
pair('t-flash', 'Flash', 'ഫ്ലാഷ്', 'word', (o, p) => { o.tint = [1, 1, 1, (1 - p) ** 1.5]; o.op *= p > 0 ? 1 : 0; o.s *= E.lerp(1.3, 1, E.out(p)); }, { win: 0.4, dur: 0.9 });
pair('t-glitch', 'Glitch', 'ഗ്ലിച്ച്', 'char', (o, p, c) => { const k = 1 - p, f = Math.floor(c.t * 20) + c.i; o.x += (rnd(f, 1) - 0.5) * 1.4 * k; o.y += (rnd(f, 2) - 0.5) * 0.5 * k; o.sx *= 1 + (rnd(f, 3) - 0.5) * k; o.op *= p <= 0 ? 0 : rnd(f, 4) < 0.25 * k ? 0.1 : 1; if (k > 0.02) o.tint = rnd(f, 5) < 0.5 ? [0.1, 1, 1, k * 0.7] : [1, 0.1, 0.4, k * 0.7]; }, { win: 0.6, dur: 0.9 });
pair('t-karate', 'Skew dash', 'ഡാഷ്', 'word', (o, p) => { const e = E.back(p, 1.3); o.x -= (1 - e) * 4; o.kx += (1 - e) * 0.9; o.mx = Math.max(0, 1 - e) * 0.3; fade(o, p, 4); }, { win: 0.5, dur: 0.9 });
pair('t-roll', 'Roll in', 'ഉരുളൽ', 'char', (o, p) => { const e = E.out(p); o.x += (1 - e) * 3; o.rot += (1 - e) * 260; fade(o, p, 3); }, { win: 0.5, dur: 1.1 });
pair('t-tilt', 'Tilt rise', 'ചരിഞ്ഞുയരൽ', 'all', (o, p) => { const e = E.out(p); o.rx += (1 - e) * 70; o.y += (1 - e) * 0.9; fade(o, p); });
pair('t-heavy', 'Heavy drop', 'കനത്ത വീഴ്ച', 'word', (o, p) => { const e = E.bounce(p); o.y -= (1 - e) * 5; o.sy *= 1 + (1 - e) * 0.6; fade(o, p, 6); }, { win: 0.5, dur: 1.3 });
pair('t-mid', 'From centre', 'നടുവിൽനിന്ന്', 'char', (o, p) => { o.s *= Math.max(0.001, E.back(p, 2)); fade(o, p, 4); }, { win: 0.4, order: 'mid', dur: 0.9 });
pair('t-snake', 'Snake', 'പാമ്പ്', 'char', (o, p, c) => { const k = 1 - E.out(p); o.x += k * 7; o.y += Math.sin(k * 9 + c.i * 0.3) * 0.9 * k; fade(o, p, 3); }, { win: 0.6, dur: 1.4 });
pair('t-squeeze', 'Squeeze', 'ഞെരുക്കൽ', 'char', (o, p) => { const e = E.elastic(p); o.sx *= Math.max(0.02, e); o.sy *= Math.max(0.02, 2 - e); fade(o, p, 6); }, { win: 0.6, dur: 1.2 });
pair('t-count', 'Tick up', 'ടിക്ക്', 'char', (o, p, c) => { const k = 1 - E.out5(p); o.y += k * (c.i % 2 ? 1.4 : -1.4); o.reveal = c.i % 2 ? 3 : 4; o.prog = 1 - k; o.soft = 0.02; }, { win: 0.55, dur: 0.9 });

loop('tl-wave', 'Wave', 'തിരമാല', 'char', 1.6, (o, p, c) => { o.y += 0.13 * Math.sin(p * Math.PI * 2 - c.i * 0.55); });
loop('tl-jump', 'Jump', 'ചാട്ടം', 'char', 1.6, (o, p, c) => { const q = (p * 1.6 - c.i / Math.max(4, c.n)) % 1; const u = q < 0 ? q + 1 : q; if (u < 0.3) o.y -= 0.38 * Math.sin((u / 0.3) * Math.PI); });
loop('tl-bounce', 'Bounce', 'ബൗൺസ്', 'all', 0.8, (o, p) => { o.y -= 0.16 * Math.abs(Math.sin(p * Math.PI)); });
loop('tl-pulse', 'Pulse', 'പൾസ്', 'all', 1, (o, p) => { o.s *= 1 + 0.06 * (0.5 - 0.5 * Math.cos(p * Math.PI * 2)); });
loop('tl-beat', 'Beat', 'ബീറ്റ്', 'all', 0.5, (o, p) => { o.s *= 1 + 0.13 * (1 - p) ** 3; });
loop('tl-wbeat', 'Word beat', 'വാക്ക് ബീറ്റ്', 'word', 1.6, (o, p, c) => { const u = (p - c.i / Math.max(1, c.n) + 1) % 1; o.s *= 1 + 0.18 * Math.max(0, 1 - u * 5) ** 2; });
loop('tl-swing', 'Swing', 'ആട്ടം', 'all', 1.8, (o, p) => { o.rot += 5 * E.sin(p); });
loop('tl-wiggle', 'Wiggle', 'വിഗിൾ', 'char', 1, (o, _p, c) => { const f = Math.floor(c.t * 8) + c.i * 13; o.rot += (rnd(f, 1) - 0.5) * 12; o.y += (rnd(f, 2) - 0.5) * 0.08; });
loop('tl-shake', 'Shake', 'വിറയൽ', 'all', 1, (o, _p, c) => { const f = Math.floor(c.t * 26); o.x += (rnd(f, 1) - 0.5) * 0.12; o.y += (rnd(f, 2) - 0.5) * 0.12; });
loop('tl-shiver', 'Shiver letters', 'അക്ഷര വിറയൽ', 'char', 1, (o, _p, c) => { const f = Math.floor(c.t * 24) + c.i * 7; o.x += (rnd(f, 1) - 0.5) * 0.08; o.y += (rnd(f, 2) - 0.5) * 0.08; });
loop('tl-shine', 'Shine sweep', 'തിളക്കം', 'char', 2.2, (o, p, c) => { const d = p * 1.7 - 0.35 - (c.cx + 0.5); o.tint = [1, 1, 1, Math.max(0, 1 - Math.abs(d) * 7) * 0.85]; });
loop('tl-rainbow', 'Rainbow', 'മഴവില്ല്', 'char', 2.5, (o, p, c) => { const h = (p + c.i * 0.07) * Math.PI * 2; o.tint = [0.5 + 0.5 * Math.cos(h), 0.5 + 0.5 * Math.cos(h - 2.1), 0.5 + 0.5 * Math.cos(h + 2.1), 0.75]; });
loop('tl-neon', 'Neon buzz', 'നിയോൺ', 'word', 3, (o, _p, c) => { const f = Math.floor(c.t * 20) + c.i * 31; o.op *= rnd(f, 1) < 0.05 ? 0.35 : 1; });
loop('tl-blink', 'Blink', 'മിന്നൽ', 'all', 1, (o, p) => { o.op *= p < 0.6 ? 1 : 0.1; });
loop('tl-float', 'Float', 'ഒഴുക്ക്', 'all', 3.5, (o, p) => { o.y += 0.12 * E.sin(p); o.rot += 0.8 * Math.cos(p * Math.PI * 2); });
loop('tl-flip', 'Flip letters', 'ഫ്ലിപ്പ്', 'char', 3, (o, p, c) => { const u = (p * 1.5 - c.i / Math.max(6, c.n * 1.6)); if (u > 0 && u < 0.35) o.ry += (u / 0.35) * 360; });
loop('tl-turn', '3D sway', '3D ആട്ടം', 'all', 3, (o, p) => { o.ry += 24 * E.sin(p); });
loop('tl-stretch', 'Stretch beat', 'വലിവ്', 'char', 1.2, (o, p, c) => { o.sy *= 1 + 0.22 * Math.sin(p * Math.PI * 2 - c.i * 0.7); });
loop('tl-glitch', 'Glitch', 'ഗ്ലിച്ച്', 'char', 2, (o, p, c) => { if (p < 0.16 || (p > 0.55 && p < 0.62)) { const f = Math.floor(c.t * 22) + c.i; o.x += (rnd(f, 1) - 0.5) * 0.5; if (rnd(f, 2) < 0.4) o.tint = rnd(f, 3) < 0.5 ? [0.1, 1, 1, 0.8] : [1, 0.1, 0.4, 0.8]; } });

export const TEXT_ANIMS: TextAnimDef[] = [...inn, ...outs, ...loops];
