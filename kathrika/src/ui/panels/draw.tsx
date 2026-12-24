/** Drawing on the video with a finger. A drawing is one item: it can be moved, animated, and can draw itself. */
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { drawStroke, PENS, trimArt, twoPoint } from '@/engine/art';
import { clamp, covers, duration, newSticker, tfAt, TF0, type Project, type StickerItem, type Stroke } from '@/engine/model';
import { addLayer, hasKeys, patch, place, remove } from '@/engine/ops';
import { haptic } from '@/platform';
import { room } from '../actions';
import { Icon } from '../icons';
import { nameOf, t } from '../i18n';
import { edit, now, project, sel, selected, thePlayer } from '../state';
import { ColorRow, Sheet, Slider, Strip, Toggle } from '../widgets';

const pen = signal({ id: 'pen', w: 1.6, c: '#ffd23f', c2: undefined as string | undefined, rub: false });
/** Pens with a second colour: the rim of an outlined line, the core of a neon one. */
const TWO: Record<string, string> = { edge: '#000000', neon: '#ffffff' };
const drawing = (): StickerItem | null => { const i = selected.value; return i?.kind === 'sticker' && i.art ? i : null; };
/** The drawing that takes the next line: only while it is in the picture, or nobody would see where the line went. At the very end the last picture is still there. */
const shown = (p: Project): StickerItem | null => { const i = drawing(); return i && !i.off && covers(i, Math.min(now(), duration(p) - 0.01)) ? i : null; };

/** Another set of strokes for a drawing, at moment `lt` of it, without anything on screen moving: its middle changes with what is drawn. One with keyframes keeps its middle,
 *  because while it grows or turns, the way to a new one is a different one at every moment. */
export function redrawn(p: Project, x: StickerItem, strokes: Stroke[], lt: number): StickerItem | null {
  const still = hasKeys(x, 'place'), a = trimArt(strokes, still);
  if (!a) return null;
  const f = tfAt(x, lt), s = Math.min(p.w, p.h) / 100, r = (f.rot * Math.PI) / 180, dx = a.x * s * f.scale * (f.flipX ? -1 : 1), dy = a.y * s * f.scale * (f.flipY ? -1 : 1);
  return { ...(still ? x : place(x, lt, { x: f.x + (dx * Math.cos(r) - dy * Math.sin(r)) / p.w, y: f.y + (dx * Math.sin(r) + dy * Math.cos(r)) / p.h })), art: { ...x.art, w: a.w, h: a.h, strokes: a.strokes } };
}
function write(i: StickerItem, strokes: Stroke[], tag = '') {
  const n = redrawn(project.peek()!, i, strokes, clamp(now() - i.start, 0, i.dur));
  if (!n) { edit((p) => remove(p, [i.id])); sel.value = null; return; }
  edit((p) => patch<StickerItem>(p, i.id, () => n), tag);
}
export function add(s: Stroke) {
  const p = project.peek()!, i = shown(p);
  if (i) return write(i, [...i.art!.strokes, s]);
  const a = trimArt([s]), k = Math.min(p.w, p.h) / 100;
  if (!a) return;
  // where the film is over it lies on the last seconds, whose picture is still there: behind them it would lie on black and make the film longer
  const end = duration(p), late = end > 0 && end - now() <= 0.4, at = late ? Math.max(0, end - 3) : now();
  const n = newSticker('drawing', at, late ? end - at : room(), { art: { w: a.w, h: a.h, strokes: a.strokes }, tf: { ...TF0, x: (a.x * k) / p.w, y: (a.y * k) / p.h } });
  edit(addLayer(p, n));
  sel.value = n.id;
}

/** A pen's own line, for its button. */
function Sample({ id, c, c2 }: { id: string; c: string; c2?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const x = ref.current!.getContext('2d')!, k = 2 * 1.4;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 112, 72); x.setTransform(k, 0, 0, k, 56, 36);
    const p = twoPoint(id) ? (id === 'line' ? [-13, 6, 13, -6] : [-12, -7, 12, 7]) : Array.from({ length: 25 }, (_, n) => { const u = n / 24; return [(u - 0.5) * 27, Math.sin(u * 6.6) * (id === 'arrow' ? 3 : 6)]; }).flat();
    drawStroke(x, { p, w: id === 'high' ? 3.4 : 2.6, c, c2, pen: id });
  }, [id, c, c2]);
  return <canvas ref={ref} width={112} height={72} />;
}

export function DrawPanel() {
  const i = drawing(), o = pen.value, art = i?.art, set = (d: Partial<typeof o>) => { pen.value = { ...o, ...d }; };
  useEffect(() => { const pl = thePlayer(), c = drawing(); pl?.pause(); if (c && pl && !covers(c, now())) pl.seek(c.start + 0.001); }, []);
  return (
    <Sheet title={t('draw')} onReset={art ? () => write(i!, []) : undefined} extra={<button type="button" class="ib" aria-label={t('undo_last')} disabled={!art} onClick={() => write(i!, art!.strokes.slice(0, -1))}><Icon n="undo" s={21} /></button>}>
      <Strip class="pens">
        <button type="button" class={o.rub ? 'on' : ''} disabled={!art} onClick={() => set({ rub: true })}><Icon n="eraser" s={26} /><span>{t('m_rub')}</span></button>
        {PENS.map((x) => <button type="button" key={x.id} class={!o.rub && o.id === x.id ? 'on' : ''} onClick={() => { haptic(6); set({ id: x.id, rub: false, c2: TWO[x.id] }); }}><Sample id={x.id} c={o.c} c2={TWO[x.id]} /><span>{nameOf(x)}</span></button>)}
      </Strip>
      <Slider label={t('thick')} value={Math.round(o.w * 10)} min={3} max={120} def={16} onInput={(v) => set({ w: v / 10 })} />
      {!o.rub && o.id !== 'rainbow' && <ColorRow value={o.c} onPick={(c) => set({ c })} />}
      {!o.rub && TWO[o.id] && <ColorRow value={o.c2} onPick={(c2) => set({ c2 })} />}
      {art && <Toggle label={t('draw_self')} on={!!art.write} onSet={(v) => edit((p) => patch<StickerItem>(p, i!.id, (x) => ({ ...x, art: { ...x.art!, write: v ? Math.min(x.dur, 1.5) : undefined } })))} />}
      {!!art?.write && <Slider label={t('duration')} value={art.write} min={0.2} max={Math.max(0.5, i!.dur)} step={0.1} def={1.5} unit="s" onInput={(v) => edit((p) => patch<StickerItem>(p, i!.id, (x) => ({ ...x, art: { ...x.art!, write: v } })), 'wr' + i!.id)} />}
    </Sheet>
  );
}

/** Takes the finger over the picture. `k` is screen pixels per project pixel. */
export function DrawPad({ k, p }: { k: number; p: Project }) {
  const cv = useRef<HTMLCanvasElement>(null), line = useRef<Stroke | null>(null), W = p.w * k, H = p.h * k;
  // the drawing moves with the line, and is over at some moment
  if (drawing()) void thePlayer()?.time.value;
  const i = shown(p);
  const f = i ? tfAt(i, clamp(now() - i.start, 0, i.dur)) : TF0, unit = ((Math.min(p.w, p.h) * k) / 100) * f.scale, r = (f.rot * Math.PI) / 180, cx = W * (0.5 + f.x), cy = H * (0.5 + f.y), mx = f.flipX ? -1 : 1, my = f.flipY ? -1 : 1;
  const at = (e: PointerEvent): [number, number] => { const b = cv.current!.getBoundingClientRect(), x = e.clientX - b.left - cx, y = e.clientY - b.top - cy; return [(mx * (x * Math.cos(r) + y * Math.sin(r))) / unit, (my * (y * Math.cos(r) - x * Math.sin(r))) / unit]; };
  const show = () => {
    const c = cv.current;
    if (!c) return;
    const d = Math.min(2, devicePixelRatio), x = c.getContext('2d')!;
    if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); } else { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); }
    const s = line.current;
    if (!s) return;
    x.setTransform(d, 0, 0, d, 0, 0); x.translate(cx, cy); x.rotate(r); x.scale(unit * mx, unit * my);
    if (s.rub) { x.globalAlpha = 0.6; drawStroke(x, { p: s.p, w: s.w, c: '#ffffff' }); } else drawStroke(x, s);
  };
  const end = (keep: boolean) => { const s = line.current; line.current = null; if (s && keep) add({ ...s, p: s.p.map((v) => +v.toFixed(2)) }); show(); };
  return (
    <canvas class="paint pad" ref={cv}
      onPointerDown={(e) => { if (e.isPrimary === false) return; e.stopPropagation(); thePlayer()?.pause(); cv.current!.setPointerCapture(e.pointerId); const o = pen.peek(), [x, y] = at(e), w = o.w / f.scale; line.current = o.rub ? { p: [x, y], w: w * 1.6, rub: true } : { p: [x, y], w, c: o.c, pen: o.id, ...(o.c2 ? { c2: o.c2 } : {}) }; show(); }}
      onPointerMove={(e) => {
        const s = line.current;
        if (!s || !cv.current!.hasPointerCapture(e.pointerId)) return;
        e.stopPropagation();
        const more = e.getCoalescedEvents?.() ?? [];
        if (twoPoint(s.pen)) s.p = [s.p[0], s.p[1], ...at(e)];
        else for (const q of more.length ? more : [e]) { const [x, y] = at(q), n = s.p.length; if (Math.hypot(x - s.p[n - 2], y - s.p[n - 1]) * unit > 2.2) s.p.push(x, y); }
        show();
      }}
      onPointerUp={(e) => { e.stopPropagation(); end(!twoPoint(line.current?.pen) || (line.current?.p.length ?? 0) > 2); }} onPointerCancel={() => end(false)} />
  );
}
