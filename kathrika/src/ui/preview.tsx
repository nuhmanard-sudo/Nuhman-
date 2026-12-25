/** The picture, and everything done to it by touch: select, move, pinch, turn, pick a colour. */
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { covers, maskAt, seenAt, tfAt, type AdjustItem, type AnyItem, type FxItem, type Mask, type MediaItem, type StickerItem, tall, type TextItem, TF0, type Transform } from '@/engine/model';
import { captionsOf } from '@/engine/captions';
import { duplicate, patch, place, remove } from '@/engine/ops';
import { swapCells } from '@/engine/collage';
import { toHex } from '@/engine/color/lut';
import { haptic } from '@/platform';
import { boxOf, hit, inside, maskBox, PAN0, panBy, type Box, type Pan } from './geometry';
import { Icon } from './icons';
import { t } from './i18n';
import { target } from './jobs';
import { CropBox } from './panels/clip';
import { CutPad, CutPill } from './panels/cutout';
import { DrawPad } from './panels/draw';
import { canMask, MaskHandles, setMask, type Masked } from './panels/mask';
import { alike, edit, full, now, openText, panel, pick, prefs, project, seal, sel, selected, thePlayer, view } from './state';

const guides = signal<{ x?: boolean; y?: boolean; r?: boolean }>({});
const size = signal({ w: 0, h: 0 });

type Placed = MediaItem | TextItem | StickerItem;
/** The picture of a collage that waits for another one to change places with. */
export const swapping = signal<string | null>(null);
const isCell = (i: AnyItem): i is MediaItem => i.kind === 'media' && i.cell !== undefined && !!i.frame;
const isPlaced = (i: AnyItem | null): i is Placed => !!i && 'tf' in i && !i.lock && !i.off;
/** An effect or colour that is limited to a part of the picture: its frame can be moved whenever it is chosen. */
const isArea = (i: AnyItem | null): i is FxItem | AdjustItem => !!i && (i.kind === 'fx' || i.kind === 'adjust') && !!i.mask && !i.lock && !i.off;
const onArea = (p: { w: number; h: number }, m: Mask, x: number, y: number, pad: number) => m.type === 'line' || m.type === 'band' || inside({ cx: p.w * (0.5 + m.x), cy: p.h * (0.5 + m.y), w: p.w * m.w, h: p.h * m.h, rot: m.rot }, x, y, pad);
/** The moment whose picture a finger touches. */
const seen = () => seenAt(project.peek()!, now());
const setTf = (id: string, d: Partial<Transform>) => edit((p) => alike(patch<Placed>(p, id, (i) => place(i, now() - i.start, d)), id), 'tf:' + id);

export function Preview() {
  const box = useRef<HTMLDivElement>(null), hold = useRef<HTMLDivElement>(null);
  const p = view.value ?? project.value, pl = thePlayer();
  useEffect(() => {
    if (!pl) return;
    hold.current!.prepend(pl.comp.canvas as HTMLCanvasElement);
    const el = box.current!, fit = () => { const r = el.getBoundingClientRect(); if (el.isConnected) size.value = { w: r.width, h: r.height }; }; // it is told once more while it goes away
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => ro.disconnect();
  }, [pl]);
  // the crop frame's handles sit on the edge of the picture, so it steps back a little to keep them in reach
  const { w, h } = size.value, inset = view.value && panel.value?.id === 'crop' ? 22 : 0;
  useEffect(() => { if (w && h) pl?.setBox(w - inset * 2, h - inset * 2); }, [pl, w, h, inset]);
  const k = p && w ? Math.min((w - inset * 2) / p.w, (h - inset * 2) / p.h) : 0;
  return (
    <div class="pv" ref={box}>
      <div class="pv-c" ref={hold} style={p ? { width: Math.round(p.w * k), height: Math.round(p.h * k) } : undefined}>
        {p && !view.value && (full.value ? <button type="button" class="touch" aria-label={t(p.photo ? 'back' : pl!.playing.value ? 'pause' : 'play')} onClick={() => { if (p.photo) full.value = false; else pl!.toggle(); }} /> : <><Touch k={k} /><Guides p={p} /></>)}
        {p && !view.value && panel.value?.id === 'draw' && !pick.value && <DrawPad k={k} p={p} />}
        {p && !view.value && panel.value?.id === 'cutout' && !pick.value && <CutPad k={k} p={p} />}
        {p && !view.value && panel.value?.id === 'track' && target.value && <Target w={p.w * k} h={p.h * k} />}
        {p && view.value && panel.value?.id === 'crop' && <CropBox w={Math.round(p.w * k)} h={Math.round(p.h * k)} />}
      </div>
      {!full.value && <CutPill />}
    </div>
  );
}

const SNAP = 0.014;
/** Pulls a value to the nearest target. */
const pull = (v: number, to: number[], d: number) => { for (const x of to) if (Math.abs(v - x) < d) return x; return v; };

function Touch({ k }: { k: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const pts = useRef(new Map<number, { x: number; y: number; x0: number; y0: number }>());
  const g = useRef<{ base: Transform; item: Placed | Masked; mask?: Mask; box: Box; pan: Pan; moved: boolean; two?: { d: number; a: number; cx: number; cy: number; base: Transform; mask?: Mask; pan: Pan } } | null>(null);
  const p = project.value!, pl = thePlayer()!;
  const maskOn = panel.value?.id === 'mask', areaOn = maskOn || panel.value?.id === 'area';

  const at = (e: PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; };
  const sample = useRef<{ px: Uint8Array; w: number; h: number } | null>(null);
  const loupe = useRef<HTMLElement>(null);
  const read = (e: PointerEvent) => {
    sample.current ??= pl.comp.pixels(p, seen(), pl.frames.provider, pick.value!.raw ? { original: true } : {}, 420);
    const s = sample.current, q = at(e);
    if (!s) return;
    const x = Math.max(0, Math.min(s.w - 1, Math.round((q.x / p.w) * s.w))), y = Math.max(0, Math.min(s.h - 1, Math.round((q.y / p.h) * s.h))), i = (y * s.w + x) * 4;
    const c = toHex([s.px[i] / 255, s.px[i + 1] / 255, s.px[i + 2] / 255]);
    pick.value!.give(c);
    const l = loupe.current;
    if (l) { l.style.cssText = `left:${q.x * k}px;top:${q.y * k}px;background:${c};display:block`; }
  };

  const grab = (item: Placed | Masked) => {
    const lt = now() - item.start;
    const mask = canMask(item) && (maskOn || isArea(item)) ? maskAt(item, lt) : undefined;
    g.current = { item, base: 'tf' in item ? { ...tfAt(item, lt) } : TF0, mask, box: (mask ? maskBox(p, item, seen()) : boxOf(p, item, seen()))!, pan: (item.kind === 'media' && item.pan) || PAN0, moved: false };
  };
  /** Pictures of a collage stay in their place; the finger moves what shows of them. */
  const slide = (m: MediaItem, from: Pan, f: number, dx: number, dy: number) => edit((q) => patch<MediaItem>(q, m.id, (x) => ({ ...x, pan: panBy(q, x, from, f, dx, dy) })), 'pan:' + m.id);
  const down = (e: PointerEvent) => {
    if (e.button > 0) return;
    pl.pause();
    ref.current!.setPointerCapture(e.pointerId);
    if (pick.value) { sample.current = null; read(e); return; }
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
    const cur = selected.peek();
    if (pts.current.size === 1) {
      const q = at(e), t0 = seen(), found = hit(p, t0, q.x, q.y, 14 / k);
      // a selected item keeps the finger even when something else lies under it
      const own = isArea(cur) && covers(cur, t0) && (areaOn || onArea(p, maskAt(cur, t0 - cur.start)!, q.x, q.y, 16 / k)) ? cur : isPlaced(cur) && covers(cur, t0) && !isCell(cur) && inside(boxOf(p, cur, t0)!, q.x, q.y, 14 / k) ? cur : null;
      const target: Placed | Masked | null = own ?? (found && isPlaced(found) && (!cur || found.kind !== 'media' || !p.main.includes(found as MediaItem)) ? found : isPlaced(cur) ? cur : null);
      g.current = null;
      if (target && covers(target, t0)) grab(target);
    } else if (pts.current.size === 2) {
      // what is chosen, as far as it can be seen at this moment. A locked one keeps the clip under it from moving, too
      // and in the panel for all captions the one that is seen now stands for all of them
      if (!g.current) { const t0 = seen(), here = cur && covers(cur, t0) ? cur : null, c = isPlaced(here) || isArea(here) ? here : here?.lock && 'tf' in here ? undefined : panel.peek()?.all ? captionsOf(p).find((m) => isPlaced(m) && covers(m, t0)) : p.main.find((m) => isPlaced(m) && covers(m, t0)); if (c) grab(c); }
      const s = g.current;
      if (s) { const [a, b] = [...pts.current.values()]; const live = project.peek()!, i = [...live.main, ...live.layers].find((x) => x.id === s.item.id) as Placed | Masked; s.two = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, base: 'tf' in i ? { ...tfAt(i, now() - i.start) } : TF0, mask: s.mask && canMask(i) ? maskAt(i, now() - i.start) : undefined, pan: (i.kind === 'media' && i.pan) || PAN0 }; s.moved = true; if (sel.peek() !== s.item.id) sel.value = s.item.id; }
    }
  };
  const move = (e: PointerEvent) => {
    if (pick.value) { if (ref.current!.hasPointerCapture(e.pointerId)) read(e); return; }
    const pt = pts.current.get(e.pointerId), s = g.current;
    if (!pt) return;
    pt.x = e.clientX; pt.y = e.clientY;
    if (!s) return;
    if (s.two && pts.current.size >= 2) {
      const [a, b] = [...pts.current.values()], w = s.two;
      const f = Math.hypot(a.x - b.x, a.y - b.y) / Math.max(20, w.d), turn = ((Math.atan2(b.y - a.y, b.x - a.x) - w.a) * 180) / Math.PI;
      const dx = ((a.x + b.x) / 2 - w.cx) / k, dy = ((a.y + b.y) / 2 - w.cy) / k;
      if (w.mask) return setMask(s.item.id, { w: w.mask.w * f, h: w.mask.h * f, rot: w.mask.rot + turn });
      if (isCell(s.item)) return slide(s.item, w.pan, f, dx, dy);
      const r = pull(norm(w.base.rot + turn), [-180, -90, -45, 0, 45, 90, 180], 3.5);
      tell({ r: r % 90 === 0 && Math.abs(turn) > 1 });
      return setTf(s.item.id, { scale: Math.max(0.05, Math.min(20, w.base.scale * f)), rot: r, x: w.base.x + dx / p.w, y: w.base.y + dy / p.h });
    }
    const dx = (pt.x - pt.x0) / k, dy = (pt.y - pt.y0) / k;
    if (!s.moved) { if (Math.hypot(pt.x - pt.x0, pt.y - pt.y0) < 5) return; s.moved = true; if (sel.peek() !== s.item.id) sel.value = s.item.id; }
    if (s.mask) { const a = (-s.box.rot * Math.PI) / 180; return setMask(s.item.id, { x: s.mask.x + (dx * Math.cos(a) - dy * Math.sin(a)) / s.box.w, y: s.mask.y + (dx * Math.sin(a) + dy * Math.cos(a)) / s.box.h }); }
    if (isCell(s.item)) return slide(s.item, s.pan, 1, dx, dy);
    // centre lines, and edges of the frame for anything smaller than it
    const hw = s.box.w / p.w / 2, hh = s.box.h / p.h / 2, sq = p.w / p.h;
    const x = pull(s.base.x + dx / p.w, [0, 0.5 - hw, hw - 0.5], SNAP), y = pull(s.base.y + dy / p.h, [0, 0.5 - hh, hh - 0.5], SNAP * Math.min(1, sq));
    tell({ x: x === 0, y: y === 0 });
    setTf(s.item.id, { x, y });
  };
  const up = (e: PointerEvent) => {
    if (pick.value) { if (loupe.current) loupe.current.style.display = 'none'; sample.current = null; if (!pick.value.keep) pick.value = null; seal(); return; }
    const pt = pts.current.get(e.pointerId), s = g.current;
    pts.current.delete(e.pointerId);
    if (pts.current.size) { // one finger stays down after a pinch: carry on moving from here
      if (s) { const live = project.peek()!, i = [...live.main, ...live.layers].find((x) => x.id === s.item.id) as Placed | Masked; if (i) { grab(i); g.current!.moved = true; } for (const q of pts.current.values()) { q.x0 = q.x; q.y0 = q.y; } }
      return;
    }
    guides.value = {};
    seal();
    // the finger may have taken hold of something that the open sheet has nothing for: it shows nothing then, and would only keep its place. The one for all captions is for nothing else
    const i = selected.peek();
    if (panel.peek() && (!document.querySelector('.low > .sheet') || (panel.peek()!.all && !(i?.kind === 'text' && i.cap)))) panel.value = null;
    if (pt && e.type === 'pointerup' && !s?.moved && Math.hypot(pt.x - pt.x0, pt.y - pt.y0) < 6) {
      const q = at(e), found = hit(p, seen(), q.x, q.y, 10 / k), cur = sel.peek(), other = swapping.peek();
      if (other) { swapping.value = null; if (found && isCell(found) && found.id !== other) { haptic(14); edit((x) => swapCells(x, other, found.id)); } g.current = null; return; }
      if (found && found.id === cur) { if (found.kind === 'text') openText(); else if (p.main.includes(found as MediaItem) && !panel.peek()) sel.value = null; }
      else if (found) { sel.value = found.id; if (panel.peek() && !['filter', 'adjust', 'fx', 'anim'].includes(panel.peek()!.id)) panel.value = null; }
    }
    g.current = null;
  };
  const wheel = (e: WheelEvent) => { const i = selected.peek(); if (!isPlaced(i) || !covers(i, seen())) return; e.preventDefault(); if (isCell(i)) return slide(i, i.pan ?? PAN0, Math.exp(-e.deltaY * 0.0015), 0, 0); const f = tfAt(i, now() - i.start); setTf(i.id, { scale: Math.max(0.05, Math.min(20, f.scale * Math.exp(-e.deltaY * 0.0015))) }); };
  return (
    <div ref={ref} class={`touch ${pick.value ? 'picking' : ''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={wheel}>
      {!BARE.has(panel.value?.id ?? '') && <Handles k={k} mask={maskOn} />}
      {guides.value.x && <i class="gd gx" />}{guides.value.y && <i class="gd gy" />}
      <b class="loupe" ref={loupe} />
      {pick.value && <span class="hintbar">{t('pick_color')}</span>}
      {swapping.value && <span class="hintbar">{t('swap_hint')}</span>}
    </div>
  );
}
/** Panels with something of their own over the picture. */
const BARE = new Set(['draw', 'track', 'cutout']);
const norm = (a: number) => { a = ((a + 180) % 360 + 360) % 360 - 180; return a; };
const tell = (n: { x?: boolean; y?: boolean; r?: boolean }) => { const o = guides.peek(); if ((n.x && !o.x) || (n.y && !o.y) || (n.r && !o.r)) haptic(8); if (n.x !== o.x || n.y !== o.y || n.r !== o.r) guides.value = n; };

/** Where a text will be, with a caret that blinks. An endless animation in the styles would have everything over the picture drawn anew sixty times a second. */
function Empty({ x, y }: { x: number; y: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => { const tick = setInterval(() => ref.current?.classList.toggle('off'), 500); return () => clearInterval(tick); }, []);
  return <span class="ph" ref={ref} style={{ left: x, top: y }}>{t('type_here')}</span>;
}

function Handles({ k, mask }: { k: number; mask: boolean }) {
  const pl = thePlayer()!, i = selected.value, p = project.value!;
  if (pl.playing.value || pick.value) return null;
  const t0 = seenAt(p, pl.time.value), open = panel.value?.id;
  if (isArea(i)) return covers(i, t0) && (open === 'mask' || i.mask!.type !== 'brush') ? <MaskHandles k={k} b={maskBox(p, i, t0)!} i={i} /> : null;
  if (!isPlaced(i) || !covers(i, t0)) return null;
  const b = boxOf(p, i, t0);
  if (!b) return null;
  const main = p.main.includes(i as MediaItem);
  if (mask && i.kind === 'media' && i.mask) return <MaskHandles k={k} b={maskBox(p, i, t0)!} i={i} />;
  if (i.kind === 'text' && !i.text.trim()) return <Empty x={b.cx * k} y={b.cy * k} />;
  const w = Math.abs(b.w * k), h = Math.abs(b.h * k), pad = i.kind === 'text' ? 8 : 0;
  // handles keep apart on small items and stay in view on large ones
  const W = p.w * k, H = p.h * k, gx = Math.max(0, (size.value.w - W) / 2) - 17, gy = Math.max(0, (size.value.h - H) / 2) - 17, ang = (b.rot * Math.PI) / 180;
  const spot = (sx: number, sy: number) => {
    const x = sx * Math.max(w / 2 + pad, 25), y = sy * Math.max(h / 2 + pad, sx && sy ? 20 : 0);
    return { left: Math.max(-gx, Math.min(W + gx, b.cx * k + x * Math.cos(ang) - y * Math.sin(ang))), top: Math.max(-gy, Math.min(H + gy, b.cy * k + x * Math.sin(ang) + y * Math.cos(ang))) };
  };
  /** Corner drag: distance from the centre sets the size, direction sets the turn. */
  const corner = (e: PointerEvent) => {
    e.stopPropagation(); e.preventDefault();
    const el = e.currentTarget as HTMLElement, r = el.closest('.touch')!.getBoundingClientRect(), cx = r.left + b.cx * k, cy = r.top + b.cy * k;
    el.setPointerCapture(e.pointerId);
    const d0 = Math.hypot(e.clientX - cx, e.clientY - cy), a0 = Math.atan2(e.clientY - cy, e.clientX - cx), f = tfAt(i, now() - i.start);
    el.onpointermove = (m) => {
      const d = Math.hypot(m.clientX - cx, m.clientY - cy), a = ((Math.atan2(m.clientY - cy, m.clientX - cx) - a0) * 180) / Math.PI;
      const rot = pull(norm(f.rot + a), [-180, -90, -45, 0, 45, 90, 180], 3);
      tell({ r: rot % 90 === 0 });
      setTf(i.id, { scale: Math.max(0.05, Math.min(20, (f.scale * d) / Math.max(12, d0))), rot });
    };
    el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; guides.value = {}; seal(); };
  };
  /** Side drag on text: sets where lines break. */
  const side = (e: PointerEvent) => {
    e.stopPropagation(); e.preventDefault();
    const el = e.currentTarget as HTMLElement, x0 = e.clientX, y0 = e.clientY, w0 = (i as TextItem).style.width, a = (b.rot * Math.PI) / 180, sc = tfAt(i, now() - i.start).scale;
    const from = Math.min(w0, b.w / sc / p.w + 0.02);
    el.setPointerCapture(e.pointerId);
    el.onpointermove = (m) => { const d = (m.clientX - x0) * Math.cos(a) + (m.clientY - y0) * Math.sin(a); edit((q) => alike(patch<TextItem>(q, i.id, (x) => ({ ...x, style: { ...x.style, width: Math.max(0.12, Math.min(1.6, from + (2 * d) / k / sc / p.w)) } })), i.id), 'tw:' + i.id); };
    el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; seal(); };
  };
  const cell = isCell(i);
  const tap = (f: () => void) => ({ onPointerDown: (e: Event) => e.stopPropagation(), onPointerUp: (e: Event) => e.stopPropagation(), onClick: (e: Event) => { e.stopPropagation(); f(); } });
  return (
    <>
      <div class={`hd ${main ? 'main' : ''}`} style={{ left: b.cx * k, top: b.cy * k, width: w + pad * 2, height: h + pad * 2, transform: `translate(-50%,-50%) rotate(${b.rot}deg)` }} />
      {!main && <button type="button" class="hb" style={spot(-1, -1)} aria-label={t('delete')} {...tap(() => { edit((q) => remove(q, [i.id])); sel.value = null; panel.value = null; })}><Icon n="close" s={14} w={2.2} /></button>}
      {cell && <button type="button" class="hb" style={spot(1, -1)} aria-label={t('swap')} {...tap(() => { swapping.value = swapping.peek() ? null : i.id; })}><Icon n="replace" s={14} w={2} /></button>}
      {!main && !cell && (i.kind === 'text'
        ? <button type="button" class="hb" style={spot(1, -1)} aria-label={t('edit')} {...tap(() => { panel.value = { id: 'text' }; })}><Icon n="edit" s={14} w={2} /></button>
        : <button type="button" class="hb" style={spot(1, -1)} aria-label={t('flip')} {...tap(() => edit((q) => patch<Placed>(q, i.id, (x) => ({ ...x, tf: { ...x.tf, flipX: !x.tf.flipX } }))))}><Icon n="flipx" s={14} w={2} /></button>)}
      {!main && !cell && <button type="button" class="hb" style={spot(-1, 1)} aria-label={t('duplicate')} {...tap(() => { const r = duplicate(project.peek()!, i.id, true); if (r) { edit(r.p); sel.value = r.id; if (panel.peek()?.all) panel.value = null; } })}><Icon n="copy" s={14} w={2} /></button>}
      {!cell && <button type="button" class="hb" style={spot(1, 1)} aria-label={t('scale')} onPointerDown={corner}><Icon n="rotate" s={14} w={2.2} /></button>}
      {i.kind === 'text' && h > 30 && <button type="button" class="hs tw" style={{ ...spot(1, 0), transform: `rotate(${b.rot}deg)` }} aria-label={t('text_width')} onPointerDown={side} />}
    </>
  );
}

/** Lines that help to place things. They are never part of the video. */
function Guides({ p }: { p: { w: number; h: number } }) {
  const g = prefs.value.guide;
  if (g === 'off') return null;
  if (g === 'safe') return <div class="gl safe">{tall(p) ? <><i style={{ left: 0, right: 0, top: 0, height: '12%' }} /><i style={{ left: 0, right: 0, bottom: 0, height: '20%' }} /><i style={{ right: 0, width: '15%', top: '45%', bottom: '20%' }} /></> : <><b style={{ inset: '5%' }} /><b style={{ inset: '10%' }} /></>}</div>;
  const n = g === 'thirds' ? 3 : 8, m = g === 'thirds' ? 3 : Math.max(2, Math.round((8 * p.h) / p.w));
  return <div class="gl">{Array.from({ length: n - 1 }, (_, k) => <i key={'x' + k} style={{ left: `${((k + 1) / n) * 100}%`, top: 0, bottom: 0, width: 1 }} />)}{Array.from({ length: m - 1 }, (_, k) => <i key={'y' + k} style={{ top: `${((k + 1) / m) * 100}%`, left: 0, right: 0, height: 1 }} />)}</div>;
}

/** The frame that is put around something to follow. */
function Target({ w, h }: { w: number; h: number }) {
  const b = target.value!, from = useRef<{ x: number; y: number; b: typeof b } | null>(null);
  const grab = (size: boolean) => ({
    onPointerDown: (e: PointerEvent) => { e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); from.current = { x: e.clientX, y: e.clientY, b }; },
    onPointerMove: (e: PointerEvent) => {
      const s = from.current;
      if (!s || !(e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) return;
      e.stopPropagation();
      const dx = (e.clientX - s.x) / w, dy = (e.clientY - s.y) / h, lim = (v: number, m: number) => Math.max(-m, Math.min(m, v));
      target.value = size ? { ...s.b, w: Math.max(18 / w, Math.min(1, s.b.w + 2 * dx)), h: Math.max(18 / h, Math.min(1, s.b.h + 2 * dy)) } : { ...s.b, x: lim(s.b.x + dx, 0.5), y: lim(s.b.y + dy, 0.5) };
    },
    onPointerUp: (e: PointerEvent) => { e.stopPropagation(); from.current = null; },
  });
  return <div class="aim" style={{ left: `${(b.x + 0.5) * 100}%`, top: `${(b.y + 0.5) * 100}%`, width: b.w * w, height: b.h * h }} {...grab(false)}><i class="hb br" {...grab(true)}><Icon n="scale" s={14} w={2.2} /></i></div>;
}
