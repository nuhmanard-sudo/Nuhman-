/** Development only: renders contact sheets of the content libraries so every item can be checked by eye. */
import { Compositor, type FrameProvider } from '@/engine/gl/compositor';
import { duration, newFx, newMedia, newProject, newSticker, newText, TEXT0, type Project } from '@/engine/model';
import { STICKER_FONTS } from '@/data/stickers';
import { loadFonts } from '@/engine/text/fonts';
import { fontsIn } from '@/engine/export/export';
import { stillFrame } from '@/engine/media/live';
import { TEMPLATES } from '@/data/templates';
import { TITLES } from '@/data/titles';
import { HOWS, OWN0 } from '@/data/transitions';
import { placeTitle } from '@/engine/ops';
import * as D from '@/data';

export interface SheetOpts { kind: string; from?: number; count?: number; cat?: string; only?: string; w?: number; h?: number; cols?: number; times?: number[]; text?: string; scene?: string; dur?: number; scale?: number }

const comp = new Compositor(document.createElement('canvas'), { preserveDrawingBuffer: true });
const frames = (p: Project): FrameProvider => (m, t) => stillFrame(p, m, t, () => {}) ?? null;

function shot(p: Project, t: number, w: number, h: number): HTMLCanvasElement {
  comp.resize(w, h);
  comp.render(p, t, frames(p));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d')!.drawImage(comp.canvas as HTMLCanvasElement, 0, 0);
  return c;
}

/** Moments that show every word and picture of a video at rest, at most `n` of them. */
function moments(p: Project, n: number): number[] {
  const end = duration(p), all = [...p.main, ...p.layers.filter((l) => l.kind === 'text' || l.kind === 'media' || l.kind === 'sticker')];
  const want = all.map((i) => i.start + Math.min(i.dur * 0.62, Math.max(i.dur * 0.5, 1.4))).concat(end - 0.7).sort((a, b) => a - b);
  let out: number[] = [];
  for (const t of want) if (!out.length || t - out[out.length - 1] > 0.3) out.push(t);
  while (out.length > n) { let k = 1; for (let i = 1; i < out.length - 1; i++) if (out[i + 1] - out[i - 1] < out[k + 1] - out[k - 1]) k = i; out.splice(k, 1); }
  return out;
}

/** One row per template: the whole video at a glance. */
async function templates(o: SheetOpts): Promise<string> {
  let list = TEMPLATES.filter((d) => !o.cat || d.cat === o.cat);
  if (o.only) { const want = o.only.split(','); list = list.filter((d) => want.includes(d.id)); }
  const total = list.length;
  list = list.slice(o.from ?? 0, (o.from ?? 0) + (o.count ?? 6));
  const H = o.h ?? 250, W = 1560, out = document.createElement('canvas'), errors: string[] = [];
  out.width = W; out.height = list.length * (H + 18);
  const c = out.getContext('2d')!;
  c.fillStyle = '#181818'; c.fillRect(0, 0, W, out.height);
  for (const [i, d] of list.entries()) {
    const p = d.make(), h = p.w > p.h ? Math.round(H * 0.62) : H, w = Math.round((h * p.w) / p.h), y = i * (H + 18), ts = o.times ?? moments(p, Math.floor(W / (w + 2)));
    await loadFonts(fontsIn(p));
    c.fillStyle = '#fff'; c.font = '12px sans-serif';
    c.fillText(`${(o.from ?? 0) + i} ${d.id} · ${duration(p).toFixed(1)}s · ${d.slots} slots`, 2, y + 13);
    ts.forEach((t, k) => { try { c.drawImage(shot(p, t, w, h), k * (w + 2), y + 17); } catch (e) { errors.push(d.id + ': ' + (e as Error).message); } });
  }
  (window as any).sheetInfo = { total, shown: list.length, errors };
  return out.toDataURL('image/png');
}

async function sheet(o: SheetOpts): Promise<string> {
  if (o.kind === 'template') return templates(o);
  const w = o.w ?? 180, h = o.h ?? 240, W = 1080, H = Math.round((1080 * h) / w);
  const scenes = D.SCENES.filter((s) => s.cat !== 'motion').map((s) => 'scene:' + s.id);
  const sc = (i: number) => (o.scene ? 'scene:' + o.scene : scenes[i % scenes.length]);
  const base = (i: number, dur = 3) => newProject({ w: W, h: H, main: [newMedia(sc(i), dur, { fit: 'fill' })] });
  type Item = { id: string; name: string; cat?: string; kind?: string; make(i: number): { p: Project; times: number[] } };
  let items: Item[] = [];
  const text = o.text ?? 'എന്റെ കേരളം';
  const long = o.dur ?? 3;
  if (o.kind === 'fx') items = D.EFFECTS.map((d) => ({ ...d, make: (i) => { const p = base(i); p.layers = [newFx(d.id, 0, long, { fx: { id: d.id, amt: d.amt ?? 0.8, speed: 1 } })]; return { p, times: o.times ?? [0.4, 1.3] }; } }));
  if (o.kind === 'own') {
    const all: [string, object][] = [...HOWS.map((how) => [how, { how, move: 0, blur: 0, soft: 0.15 }] as [string, object]), ['heart soft', { how: 'heart', move: 0, blur: 0, soft: 0.9 }], ['push', { how: 'line', move: 1, blur: 0.3, soft: 0 }], ['push down', { how: 'line', dir: 90, move: 1, blur: 0.6, soft: 0 }], ['corner', { how: 'line', dir: 225, move: 0.5, blur: 0.5, soft: 0.3 }], ['whip', { move: 1, blur: 1, soft: 0.2 }], ['zoom in', { move: 0, zoom: 0.8, blur: 0.8, soft: 0.3 }], ['zoom out', { move: 0, zoom: -0.8, blur: 0.8, soft: 0.3 }], ['spin', { move: 0, turn: 180, blur: 1, soft: 0.3 }], ['blur', { move: 0, blur: 1 }], ['flash', { move: 0, blur: 0, flash: 1, color: '#ffd23f' }], ['shake', { move: 0, blur: 0, shake: 1 }], ['split', { move: 0, blur: 0, split: 1 }], ['split move', { move: 0.5, split: 1 }], ['back', { how: 'line', move: 1, soft: 0, blur: 0, e: 'backOut' }]];
    items = all.map(([id, own]) => ({ id, name: id, make: (i) => { const p = base(i, 2); p.main[0].trans = { id: 'own', dur: 1, own: { ...OWN0, ...own } }; p.main.push(newMedia(sc(i + 3), 2, { fit: 'fill', start: 1 })); return { p, times: (o.times ?? [0.2, 0.4, 0.6, 0.8]).map((x) => 1 + x) }; } }));
  }
  if (o.kind === 'trans') items = D.TRANSITIONS.map((d) => ({ ...d, make: (i) => { const p = base(i, 2); p.main[0].trans = { id: d.id, dur: 1 }; p.main.push(newMedia(sc(i + 3), 2, { fit: 'fill', start: 1 })); return { p, times: (o.times ?? [0.2, 0.4, 0.6, 0.8]).map((x) => 1 + x) }; } }));
  if (o.kind === 'anim') items = D.CLIP_ANIMS.map((d) => ({ ...d, make: (i) => { const p = base(i, d.kind === 'loop' ? Math.max(3, d.dur ?? 0) : 3); p.main[0].anim = { [d.kind]: { id: d.id, dur: d.dur ?? 0.6 } }; const L = d.dur ?? 0.6; return { p, times: d.kind === 'out' ? [0.9, 0.6, 0.35, 0.1].map((x) => 3 - x * L) : [0.1, 0.35, 0.6, 0.9].map((x) => x * L) }; } }));
  if (o.kind === 'textanim') items = D.TEXT_ANIMS.map((d) => ({ ...d, make: (i) => { const p = base(i, 3); const L = d.dur ?? 0.8; p.layers = [newText(text, 0, 3, { anim: { [d.kind]: { id: d.id, dur: L } }, style: { ...structuredClone(TEXT0), size: 15 } })]; return { p, times: d.kind === 'out' ? [0.8, 0.5, 0.25].map((x) => 3 - x * L) : [0.2, 0.45, 0.75].map((x) => x * L) }; } }));
  if (o.kind === 'filter') items = D.FILTERS.map((d) => ({ ...d, make: (i) => { const p = base(i); p.main[0].filter = { id: d.id, amt: 1 }; return { p, times: [0.5] }; } }));
  if (o.kind === 'sticker') items = D.STICKERS.map((d) => ({ ...d, make: () => { const p = newProject({ w: W, h: H, bg: { t: 'color', c: '#3c4a57' } }); p.layers = [newSticker(d.id, 0, 5, { tf: { x: 0, y: 0, scale: Math.min(3.2, 3.6 / (d.ar ?? 1)), rot: 0, opacity: 1 } })]; return { p, times: o.times ?? (d.anim ? [0.3, 0.9, 1.6] : [0.5]) }; } }));
  if (o.kind === 'scene') items = D.SCENES.map((d) => ({ ...d, make: () => ({ p: newProject({ w: W, h: H, main: [newMedia('scene:' + d.id, 8, { fit: 'fill' })] }), times: o.times ?? [1, 3] }) }));
  if (o.kind === 'title') items = TITLES.map((d) => ({ ...d, make: (i) => { const p = o.scene === 'none' ? newProject({ w: W, h: H, bg: { t: 'color', c: '#46525e' } }) : base(i, 8); const { layers, dur } = d.make(); p.layers = placeTitle(p, { layers, at: d.at }); return { p, times: o.times ?? [dur * 0.12, dur * 0.5] }; } }));
  if (o.kind === 'textpreset') items = D.TEXT_PRESETS.map((d) => ({ ...d, make: (i) => { const p = o.scene === 'none' ? newProject({ w: W, h: H, bg: { t: 'color', c: '#46525e' } }) : base(i); p.layers = [newText(d.sample ?? text, 0, 3, { style: { ...structuredClone(TEXT0), size: 17, ...d.style }, blend: d.blend })]; return { p, times: [1] }; } }));
  if (o.cat) items = items.filter((i) => i.cat === o.cat || i.kind === o.cat);
  if (o.only) { const want = o.only.split(','); items = items.filter((i) => want.includes(i.id)); }
  const total = items.length;
  items = items.slice(o.from ?? 0, (o.from ?? 0) + (o.count ?? 40));
  await loadFonts([...STICKER_FONTS, { id: 'manjari', weight: 700 }, { id: 'anek', weight: 600 }, ...D.TEXT_PRESETS.map((x) => ({ id: x.style.font ?? 'manjari', weight: x.style.weight ?? 700 }))]);

  const built = items.map((it, i) => ({ it, ...it.make(i + (o.from ?? 0)) }));
  if (o.kind === 'title') await loadFonts(built.flatMap((b) => fontsIn(b.p)));
  const n = Math.max(1, ...built.map((b) => b.times.length));
  const cols = o.cols ?? Math.max(1, Math.floor(1560 / (n * (w + 2) + 6)));
  const cw = n * (w + 2) + 6, ch = h + 20;
  const out = document.createElement('canvas');
  out.width = cols * cw; out.height = Math.ceil(built.length / cols) * ch;
  const c = out.getContext('2d')!;
  c.fillStyle = '#181818'; c.fillRect(0, 0, out.width, out.height);
  const errors: string[] = [];
  built.forEach((b, i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
    try { b.times.forEach((t, k) => c.drawImage(shot(b.p, t, w, h), x + k * (w + 2), y + 16)); } catch (e) { errors.push(b.it.id + ': ' + (e as Error).message); }
    c.fillStyle = errors.at(-1)?.startsWith(b.it.id + ':') ? '#f55' : '#fff';
    c.font = '12px sans-serif';
    c.fillText(`${(o.from ?? 0) + i} ${b.it.id}`, x + 2, y + 12);
  });
  (window as any).sheetInfo = { total, shown: items.length, errors };
  return out.toDataURL('image/png');
}
(window as any).sheet = sheet;
(window as any).lib = D;
