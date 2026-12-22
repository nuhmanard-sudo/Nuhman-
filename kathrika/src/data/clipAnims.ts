/** Animations for clips, overlays and stickers. */
import { E, rnd, type AnimKind, type ClipAnimDef, type Pose } from '@/engine/anim';

type Fn = (o: Pose, p: number, t: number) => void;
const inn: ClipAnimDef[] = [];
const outs: ClipAnimDef[] = [];
const loops: ClipAnimDef[] = [];

/** `fn` describes arriving (p 0 -> 1). Leaving plays the same motion backwards, so both are listed. */
function pair(id: string, name: string, ml: string, fn: Fn, dur = 0.6, outName?: [string, string]) {
  const mk = (kind: AnimKind, n: string, m: string): ClipAnimDef => ({ id: `${id}-${kind}`, name: n, ml: m, kind, dur, fn });
  inn.push(mk('in', name, ml));
  outs.push(mk('out', outName?.[0] ?? name, outName?.[1] ?? ml));
}
const loop = (id: string, name: string, ml: string, dur: number, fn: Fn) => loops.push({ id, name, ml, kind: 'loop', dur, fn });

pair('fade', 'Fade', 'മങ്ങൽ', (o, p) => { o.op *= p; });
pair('zoom', 'Zoom in', 'സൂം', (o, p) => { o.s *= E.lerp(0.55, 1, E.out(p)); o.op *= Math.min(1, p * 2.5); }, 0.6, ['Zoom out', 'സൂം ഔട്ട്']);
pair('shrink', 'Shrink in', 'ചുരുങ്ങൽ', (o, p) => { o.s *= E.lerp(1.6, 1, E.out(p)); o.op *= Math.min(1, p * 2.5); }, 0.6, ['Grow out', 'വലുതാകൽ']);
pair('left', 'Slide right', 'വലത്തേക്ക്', (o, p) => { o.x -= (1 - E.out(p)) * 1.1; }, 0.6, ['Slide left', 'ഇടത്തേക്ക്']);
pair('right', 'Slide left', 'ഇടത്തേക്ക്', (o, p) => { o.x += (1 - E.out(p)) * 1.1; }, 0.6, ['Slide right', 'വലത്തേക്ക്']);
pair('up', 'Slide up', 'മുകളിലേക്ക്', (o, p) => { o.y += (1 - E.out(p)) * 1.1; }, 0.6, ['Slide down', 'താഴേക്ക്']);
pair('down', 'Slide down', 'താഴേക്ക്', (o, p) => { o.y -= (1 - E.out(p)) * 1.1; }, 0.6, ['Slide up', 'മുകളിലേക്ക്']);
pair('rise', 'Rise', 'ഉയർച്ച', (o, p) => { o.y += (1 - E.out(p)) * 0.12; o.op *= p; }, 0.7, ['Sink', 'താഴ്ച']);
pair('pop', 'Pop', 'പോപ്പ്', (o, p) => { o.s *= Math.max(0.001, E.back(p, 2.6)); o.op *= Math.min(1, p * 5); }, 0.5);
pair('elastic', 'Elastic', 'ഇലാസ്റ്റിക്', (o, p) => { o.s *= Math.max(0.001, E.elastic(p)); }, 1);
pair('drop', 'Bounce drop', 'ചാടിവീഴൽ', (o, p) => { o.y -= (1 - E.bounce(p)) * 0.9; }, 0.9, ['Bounce up', 'ചാടിപ്പോകൽ']);
pair('spin', 'Spin in', 'കറങ്ങി വരവ്', (o, p) => { const e = E.out(p); o.rot += (1 - e) * -360; o.s *= Math.max(0.001, e); }, 0.8, ['Spin out', 'കറങ്ങി പോകൽ']);
pair('twist', 'Twist zoom', 'ട്വിസ്റ്റ്', (o, p) => { const e = E.out(p); o.rot += (1 - e) * 90; o.s *= E.lerp(2.4, 1, e); o.op *= Math.min(1, p * 3); o.zoom = (1 - e) * 0.35; }, 0.6);
pair('swing', 'Swing', 'ഊഞ്ഞാൽ', (o, p) => { o.py = -0.5; o.rot += (1 - p) ** 2 * Math.cos(p * Math.PI * 4.5) * 48; o.op *= Math.min(1, p * 6); }, 1);
pair('flipx', 'Flip', 'ഫ്ലിപ്പ്', (o, p) => { o.ry += (1 - E.out(p)) * 90; o.op *= Math.min(1, p * 4); }, 0.7);
pair('flipy', 'Flip up', 'മുകളിലേക്ക് ഫ്ലിപ്പ്', (o, p) => { o.rx += (1 - E.out(p)) * -90; o.op *= Math.min(1, p * 4); }, 0.7);
pair('door', 'Door', 'വാതിൽ', (o, p) => { o.px = -0.5; o.ry += (1 - E.out(p)) * -88; o.op *= Math.min(1, p * 4); }, 0.8);
pair('fold', 'Unfold', 'നിവരൽ', (o, p) => { o.py = -0.5; o.rx += (1 - E.back(p, 1.2)) * 88; o.op *= Math.min(1, p * 4); }, 0.8, ['Fold', 'മടങ്ങൽ']);
pair('tumble', 'Tumble', 'ഉരുണ്ടുവരവ്', (o, p) => { const e = E.out(p); o.rx += (1 - e) * 180; o.rot += (1 - e) * 60; o.s *= E.lerp(0.3, 1, e); o.op *= Math.min(1, p * 3); }, 0.9);
pair('blur', 'Blur', 'ബ്ലർ', (o, p) => { o.blur = (1 - E.out(p)) * 0.12; o.op *= Math.min(1, p * 1.6); }, 0.6);
pair('whipx', 'Whip', 'വിപ്പ്', (o, p) => { const e = E.out5(p); o.x -= (1 - e) * 1.2; o.mx = (1 - e) * 0.9; }, 0.5);
pair('whipy', 'Whip up', 'മുകളിലേക്ക് വിപ്പ്', (o, p) => { const e = E.out5(p); o.y += (1 - e) * 1.2; o.my = (1 - e) * 0.9; }, 0.5);
pair('rush', 'Rush zoom', 'റഷ് സൂം', (o, p) => { const e = E.out5(p); o.s *= E.lerp(3, 1, e); o.zoom = (1 - e) * 0.6; o.op *= Math.min(1, p * 4); }, 0.5);
pair('warp', 'Hyper zoom', 'ഹൈപ്പർ സൂം', (o, p) => { const e = E.out5(p); o.s *= E.lerp(0.1, 1, e); o.zoom = (1 - e) * -1.2; o.op *= Math.min(1, p * 4); }, 0.6);
pair('squash', 'Squash', 'സ്ക്വാഷ്', (o, p) => { const e = E.elastic(p); o.sx *= Math.max(0.01, 0.4 + 0.6 * e); o.sy *= Math.max(0.01, 1.6 - 0.6 * e); o.op *= Math.min(1, p * 6); }, 0.9);
pair('stretch', 'Stretch', 'വലിയൽ', (o, p) => { const e = E.out5(p); o.sx *= E.lerp(3.2, 1, e); o.sy *= E.lerp(0.05, 1, e); o.mx = (1 - e) * 0.5; }, 0.5);
pair('skew', 'Skew in', 'ചരിവ്', (o, p) => { const e = E.back(p, 1.4); o.x -= (1 - e) * 0.8; o.kx += (1 - e) * 0.8; o.op *= Math.min(1, p * 4); }, 0.6);
pair('wiper', 'Wipe right', 'വൈപ്പ് വലത്', (o, p) => { o.reveal = 1; o.prog = E.io(p); o.soft = 0.02; }, 0.7);
pair('wipel', 'Wipe left', 'വൈപ്പ് ഇടത്', (o, p) => { o.reveal = 2; o.prog = E.io(p); o.soft = 0.02; }, 0.7);
pair('wiped', 'Wipe down', 'വൈപ്പ് താഴെ', (o, p) => { o.reveal = 3; o.prog = E.io(p); o.soft = 0.02; }, 0.7);
pair('wipeu', 'Wipe up', 'വൈപ്പ് മുകളിൽ', (o, p) => { o.reveal = 4; o.prog = E.io(p); o.soft = 0.02; }, 0.7);
pair('soft', 'Soft wipe', 'മൃദു വൈപ്പ്', (o, p) => { o.reveal = 6; o.prog = p; o.soft = 0.45; }, 0.9);
pair('iris', 'Circle', 'വൃത്തം', (o, p) => { o.reveal = 5; o.prog = E.io(p); o.soft = 0.01; }, 0.7);
pair('split', 'Split', 'പിളരൽ', (o, p) => { o.reveal = 7; o.prog = E.io(p); o.soft = 0.01; }, 0.7);
pair('curtain', 'Curtain', 'തിരശ്ശീല', (o, p) => { o.reveal = 8; o.prog = E.io(p); o.soft = 0.01; }, 0.7);
pair('blinds', 'Blinds', 'ബ്ലൈൻഡ്സ്', (o, p) => { o.reveal = 9; o.prog = E.io(p); o.soft = 0.02; }, 0.8);
pair('clock', 'Clock', 'ക്ലോക്ക്', (o, p) => { o.reveal = 12; o.prog = p; o.soft = 0.01; }, 0.8);
pair('mosaic', 'Mosaic', 'മൊസൈക്', (o, p) => { o.reveal = 13; o.prog = p; o.soft = 0.08; }, 0.8);
pair('dust', 'Dust', 'പൊടി', (o, p) => { o.reveal = 10; o.prog = p; o.soft = 0.12; o.y -= (1 - p) * 0.02; }, 1);
pair('flash', 'Flash', 'ഫ്ലാഷ്', (o, p) => { o.tint = [1, 1, 1, (1 - p) ** 1.5]; o.op *= Math.min(1, p * 8); o.s *= E.lerp(1.12, 1, E.out(p)); }, 0.45);
pair('burn', 'Burn in', 'കത്തൽ', (o, p) => { o.tint = [1, 0.45, 0.1, (1 - p) ** 1.3 * 0.9]; o.op *= Math.min(1, p * 4); o.blur = (1 - p) * 0.05; }, 0.7, ['Burn out', 'കത്തിത്തീരൽ']);
pair('blink', 'Flicker', 'മിന്നൽ', (o, p, t) => { if (p < 1) o.op *= rnd(Math.floor(t * 24), 5) < p * 1.1 ? 1 : 0.08; }, 0.6);
pair('glitch', 'Glitch', 'ഗ്ലിച്ച്', (o, p, t) => { const k = 1 - p, f = Math.floor(t * 18); o.fx = 'glitch'; o.fxAmt = k; o.x += (rnd(f, 1) - 0.5) * 0.12 * k; o.sx *= 1 + (rnd(f, 2) - 0.5) * 0.25 * k; o.op *= p < 0.08 ? 0 : 1; }, 0.6);
pair('pixel', 'Pixels', 'പിക്സൽ', (o, p) => { o.fx = 'pixelate'; o.fxAmt = 1 - p; o.op *= Math.min(1, p * 4); }, 0.7);
pair('roll', 'Roll in', 'ഉരുണ്ട്', (o, p) => { const e = E.out(p); o.x -= (1 - e) * 1.1; o.rot -= (1 - e) * 200; }, 0.8, ['Roll out', 'ഉരുണ്ടുപോകൽ']);
pair('orbit', 'Orbit', 'ഓർബിറ്റ്', (o, p) => { const e = E.out(p), a = (1 - e) * Math.PI * 1.4; o.x += Math.sin(a) * 0.6 * (1 - e); o.y += (Math.cos(a) - 1) * 0.35 * (1 - e); o.ry += (1 - e) * 80; o.s *= E.lerp(0.4, 1, e); o.op *= Math.min(1, p * 3); }, 0.9);
pair('shaky', 'Shake in', 'കുലുക്കം', (o, p, t) => { const k = (1 - p) ** 1.4, f = Math.floor(t * 30); o.x += (rnd(f, 1) - 0.5) * 0.14 * k; o.y += (rnd(f, 2) - 0.5) * 0.1 * k; o.rot += (rnd(f, 3) - 0.5) * 14 * k; o.s *= 1 + 0.18 * k; }, 0.6, ['Shake out', 'കുലുക്കം']);
pair('tilt', 'Tilt rise', 'ചരിഞ്ഞുയരൽ', (o, p) => { const e = E.out(p); o.rx += (1 - e) * 55; o.y += (1 - e) * 0.35; o.s *= E.lerp(0.7, 1, e); o.op *= Math.min(1, p * 2.2); }, 0.8);

loop('l-zoom', 'Slow zoom', 'പതിയെ സൂം', 8, (o, _p, t) => { o.s *= 1 + 0.022 * t; });
loop('l-out', 'Slow zoom out', 'പതിയെ സൂം ഔട്ട്', 8, (o, _p, t) => { o.s *= 1 + 0.25 / (1 + t * 0.35); });
loop('l-breathe', 'Breathe', 'ശ്വാസം', 3, (o, p) => { o.s *= 1 + 0.05 * (0.5 - 0.5 * Math.cos(p * Math.PI * 2)); });
loop('l-beat', 'Heartbeat', 'ഹൃദയമിടിപ്പ്', 0.9, (o, p) => { const b = (c: number) => Math.exp(-(((p - c) / 0.07) ** 2)); o.s *= 1 + 0.12 * b(0.12) + 0.08 * b(0.34); });
loop('l-pulse', 'Beat pulse', 'ബീറ്റ്', 0.5, (o, p) => { o.s *= 1 + 0.1 * (1 - p) ** 3; });
loop('l-float', 'Float', 'ഒഴുക്ക്', 4, (o, p) => { o.y += 0.018 * E.sin(p); o.rot += 1.2 * Math.cos(p * Math.PI * 2); });
loop('l-sway', 'Sway', 'ആട്ടം', 2.4, (o, p) => { o.rot += 5 * E.sin(p); });
loop('l-swing', 'Pendulum', 'പെൻഡുലം', 1.8, (o, p) => { o.py = -0.5; o.rot += 12 * E.sin(p); });
loop('l-shake', 'Shake', 'വിറയൽ', 1, (o, _p, t) => { const f = Math.floor(t * 24); o.x += (rnd(f, 1) - 0.5) * 0.018; o.y += (rnd(f, 2) - 0.5) * 0.014; o.rot += (rnd(f, 3) - 0.5) * 1.6; });
loop('l-hand', 'Handheld', 'ഹാൻഡ്ഹെൽഡ്', 6, (o, _p, t) => { o.x += 0.008 * Math.sin(t * 1.3) + 0.005 * Math.sin(t * 2.9 + 1); o.y += 0.007 * Math.sin(t * 1.7 + 2) + 0.004 * Math.sin(t * 3.7); o.rot += 0.5 * Math.sin(t * 0.9); o.s *= 1.04; });
loop('l-jump', 'Jump', 'ചാട്ടം', 0.8, (o, p) => { const j = Math.abs(Math.sin(p * Math.PI)); o.y -= 0.06 * j; o.sy *= 0.94 + 0.08 * j; o.sx *= 1.05 - 0.05 * j; });
loop('l-wobble', 'Wobble', 'വോബിൾ', 1.4, (o, p) => { o.sx *= 1 + 0.05 * E.sin(p); o.sy *= 1 - 0.05 * E.sin(p); o.kx += 0.05 * Math.cos(p * Math.PI * 2); });
loop('l-spin', 'Spin', 'കറക്കം', 4, (o, p) => { o.rot += p * 360; });
loop('l-turn', '3D turn', '3D കറക്കം', 4, (o, p) => { o.ry += p * 360; });
loop('l-tilt', '3D tilt', '3D ചരിവ്', 4, (o, p) => { o.ry += 16 * E.sin(p); o.rx += 9 * Math.cos(p * Math.PI * 2); });
loop('l-blink', 'Blink', 'മിന്നൽ', 1, (o, p) => { o.op *= p < 0.55 ? 1 : 0.12; });
loop('l-glow', 'Shine pulse', 'തിളക്കം', 1.6, (o, p) => { o.tint = [1, 1, 1, 0.22 * (0.5 - 0.5 * Math.cos(p * Math.PI * 2))]; });
loop('l-pan', 'Pan right', 'പാൻ വലത്', 8, (o, _p, t) => { o.s *= 1.22; o.x += -0.09 + 0.18 * (1 - Math.exp(-t * 0.18)); });
loop('l-panl', 'Pan left', 'പാൻ ഇടത്', 8, (o, _p, t) => { o.s *= 1.22; o.x -= -0.09 + 0.18 * (1 - Math.exp(-t * 0.18)); });
loop('l-tiltup', 'Pan up', 'പാൻ മുകളിൽ', 8, (o, _p, t) => { o.s *= 1.22; o.y -= -0.09 + 0.18 * (1 - Math.exp(-t * 0.18)); });
loop('l-glitch', 'Glitch loop', 'ഗ്ലിച്ച് ലൂപ്പ്', 2, (o, p, t) => { if (p < 0.18 || (p > 0.6 && p < 0.7)) { const f = Math.floor(t * 20); o.fx = 'glitch'; o.fxAmt = 0.7; o.x += (rnd(f, 1) - 0.5) * 0.04; } });

export const CLIP_ANIMS: ClipAnimDef[] = [...inn, ...outs, ...loops];
