/** Masks: ready shapes, words, an outline drawn with points, and painting by hand. Also what is drawn over the picture while one is being changed. */
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { MASK_SHAPES } from '@/data/maskShapes';
import { brush, maskTextShape, outline, usable } from '@/engine/gl/field';
import { clamp, maskAt, type AdjustItem, type AnyItem, type FxItem, type Mask, type MediaItem, type Stroke } from '@/engine/model';
import { find, patch, setProps } from '@/engine/ops';
import { haptic } from '@/platform';
import { maskBox, type Box } from '../geometry';
import { Icon } from '../icons';
import { nameOf, t } from '../i18n';
import { wordsIn } from '../malayalam';
import { edit, now, project, say, seal, selected, thePlayer } from '../state';
import { repaint } from '../thumbs';
import { Cell, NoneCell, Seg, Sheet, Slider, Strip, Toggle } from '../widgets';

const KEYED = { x: 'mx', y: 'my', w: 'mw', h: 'mh', rot: 'mr', feather: 'mf' } as const;
/** What a mask can be on. */
export type Masked = MediaItem | FxItem | AdjustItem;
export const canMask = (i: AnyItem | null | undefined): i is Masked => i?.kind === 'media' || i?.kind === 'fx' || i?.kind === 'adjust';
/** Changes a mask. What moves over time gets a keyframe at the line. */
export const setMask = (id: string, d: Partial<Mask>, tag = 'mask:' + id) => edit((p) => patch<MediaItem>(p, id, (i) => {
  if (!i.mask) return i;
  const props: Record<string, number> = {}, rest: Partial<Mask> = {};
  for (const [k, v] of Object.entries(d)) if (k in KEYED) props[KEYED[k as keyof typeof KEYED]] = v as number; else Object.assign(rest, { [k]: v });
  return setProps({ ...i, mask: { ...i.mask, ...rest } }, clamp(now() - i.start, 0, i.dur), props);
}), tag);

/** What painting does right now. Its width is a fraction of the picture's height. */
export const tip = signal<{ rub: boolean; w: number }>({ rub: false, w: 0.12 });
/** True while the outline still waits for its last point. */
export const open = signal(false);

type Kind = 'shape' | 'text' | 'pen' | 'brush';
const PLAIN: [Mask['type'], string, string, string][] = [['line', 'Half', 'പകുതി', 'M3 12H21M3 12V20H21V12'], ['band', 'Strip', 'പട്ട', 'M3 8H21M3 16H21'], ['circle', 'Circle', 'വൃത്തം', 'M12 4a8 8 0 100 16 8 8 0 000-16'], ['rect', 'Rectangle', 'ചതുരം', 'M4 6h16v12H4z'], ['heart', 'Heart', 'ഹൃദയം', 'M12 20S3.5 14.8 3.5 9.2A4.6 4.6 0 0112 6.7a4.6 4.6 0 018.5 2.500C20.5 14.8 12 20 12 20z'], ['star', 'Star', 'നക്ഷത്രം', 'M12 3.8l2.500 5.300 5.800.7-4.300 4 1.200 5.800L12 16.700l-5.200 2.900L8 13.800l-4.300-4 5.800-.7z'], ['diamond', 'Diamond', 'ഡയമണ്ട്', 'M12 3l8 9-8 9-8-9z']];
const kindOf = (m: Mask | undefined): Kind => (m?.type === 'text' || m?.type === 'pen' || m?.type === 'brush' ? m.type : 'shape');
const BLANK: Omit<Mask, 'type'> = { x: 0, y: 0, w: 0.6, h: 0.6, rot: 0, feather: 0, round: 0, invert: false };
/** A box of the picture's own shape, as wide as asked, that is `ar` times as wide as it is high. */
const boxFor = (i: Masked, ar: number, w = 0.62) => { const b = maskBox(project.peek()!, i, clamp(now(), i.start, i.start + i.dur - 0.001)), a = b ? b.w / b.h : 1, h = (w * a) / ar; return h > 0.8 ? { w: (0.8 * ar) / a, h: 0.8 } : { w, h }; };
/** For words it stays as wide as asked, also where they get no higher: they are not stretched to their box, and the next letter must not begin with less. */
export const wordsFor = (i: Masked, m: Pick<Mask, 'text' | 'font' | 'weight'>, w: number) => ({ ...boxFor(i, maskTextShape(m), w), w });
/** As wide as shapes are meant to be. One that would be higher than the picture gets less, and the shape after it must not begin with that. */
let wide = BLANK.w, given = NaN;
const shapeAr = (id: string | undefined) => MASK_SHAPES.find((s) => s.id === id)?.ar ?? 1;
/** The box of a ready shape. It takes the width of the one that is there. */
export function shapeFor(i: Masked, id: string, was: Mask | null): { w: number; h: number } {
  if (!was) wide = BLANK.w; else if (was.id ? Math.abs(boxFor(i, shapeAr(was.id), wide).w - was.w) > 1e-6 : was.w !== given) wide = was.w;
  const box = boxFor(i, shapeAr(id), wide);
  given = box.w; // a plain shape after it keeps this
  return box;
}

/** The clip and its mask as they are now, also for words that come a moment after they were asked for. */
const masked = (id: string) => { const i = find(project.peek()!, id)?.item as Masked | undefined, m = i?.mask && maskAt(i, clamp(now() - i.start, 0, i.dur)); return m ? { i, m } : null; };

export function MaskPanel() {
  const i = selected.value as Masked | null, kind = useKind(i?.mask);
  void thePlayer()?.time.value;
  useEffect(() => { open.value = false; }, [i?.id]);
  if (!canMask(i)) return null;
  const m = i.mask && maskAt(i, clamp(now() - i.start, 0, i.dur)), start = (d: Partial<Mask> & Pick<Mask, 'type'>) => edit((p) => patch<MediaItem>(p, i.id, (x) => { const { mx: _1, my: _2, mw: _3, mh: _4, mr: _5, mf: _6, ...kf } = x.kf ?? {}; return { ...x, mask: { ...BLANK, feather: x.mask?.feather ?? 0, invert: x.mask?.invert ?? false, ...d }, kf: Object.keys(kf).length ? kf : undefined }; }));
  const clear = () => { edit((p) => patch<MediaItem>(p, i.id, (x) => { const { mx: _1, my: _2, mw: _3, mh: _4, mr: _5, mf: _6, ...kf } = x.kf ?? {}; return { ...x, mask: undefined, kf: Object.keys(kf).length ? kf : undefined }; })); open.value = false; };
  const go = (k: Kind) => {
    kind.value = k;
    open.value = false;
    if (k === kindOf(m) && m) return;
    if (k === 'pen') { start({ type: 'pen', pts: [], w: 1, h: 1 }); open.value = true; }
    else if (k === 'brush') start({ type: 'brush', strokes: [], w: 1, h: 1 });
    else if (k === 'text') { const text = 'കേരളം', b = { text, font: 'manjari', weight: 700 }; start({ type: 'text', ...b, ...wordsFor(i, b, 0.8) }); }
    else if (m) clear();
  };
  const pick = (type: Mask['type'], id?: string) => {
    // a new shape takes the place and width of the old one
    const same = m && kindOf(m) === 'shape' ? m : null, fit = id ? shapeFor(i, id, same) : { w: BLANK.w, h: type === 'band' ? 0.4 : BLANK.h };
    if (same && !id && !same.id) setMask(i.id, { type, round: type === 'rect' ? same.round || 0.15 : 0, id: undefined }, '');
    else if (same) setMask(i.id, { type, id, round: type === 'rect' ? 0.15 : 0, ...(id ? fit : {}) }, '');
    else start({ type, id, round: type === 'rect' ? 0.15 : 0, ...fit });
  };
  const n = kind.value;
  return (
    <Sheet title={t('mask')} onReset={m ? () => { clear(); if (n !== 'shape') kind.value = 'shape'; } : undefined}
      tabs={<Seg opts={[['shape', t('m_shapes')], ['text', t('text')], ['pen', t('m_pen')], ['brush', t('m_brush')]]} value={n} onPick={go} />}>
      {n === 'text' && m && <label class="fl"><input class="in" dir="auto" value={m.text ?? ''} aria-label={t('text')} placeholder={t('type_here')} {...wordsIn(() => masked(i.id)?.m.text, (text, piece) => { const x = masked(i.id); if (x) setMask(i.id, { text, ...wordsFor(x.i, { ...x.m, text }, x.m.w) }, piece ? 'mask-p' : 'mask-t'); })} onBlur={seal} /></label>}
      {n === 'pen' && m && <><p class="hint">{t('m_pen_hint')}</p><Strip class="row acts"><button type="button" class="pill" disabled={!m.pts?.length} onClick={() => setMask(i.id, { pts: m.pts!.slice(0, -1) }, '')}><Icon n="undo" s={17} />{t('undo_last')}</button><button type="button" class="pill" disabled={!m.pts?.length} onClick={() => { setMask(i.id, { pts: [], ...HOME }, ''); open.value = true; }}><Icon n="trash" s={17} />{t('clear')}</button>{open.value && (m.pts?.length ?? 0) > 2 && <button type="button" class="pill pri" onClick={() => closeOutline(i.id)}><Icon n="check" s={17} />{t('done')}</button>}</Strip></>}
      {n === 'brush' && m && (
        <>
          <Seg opts={[['b', t('m_brush')], ['r', t('m_rub')]]} value={tip.value.rub ? 'r' : 'b'} onPick={(v) => { tip.value = { ...tip.value, rub: v === 'r' }; }} />
          <Slider label={t('brush_size')} value={Math.round(tip.value.w * 200)} min={2} max={100} def={24} onInput={(v) => { tip.value = { ...tip.value, w: v / 200 }; }} />
          <Strip class="row acts"><button type="button" class="pill" disabled={!m.strokes?.length} onClick={() => setMask(i.id, { strokes: m.strokes!.slice(0, -1) }, '')}><Icon n="undo" s={17} />{t('undo_last')}</button><button type="button" class="pill" disabled={!m.strokes?.length} onClick={() => setMask(i.id, { strokes: [] }, '')}><Icon n="trash" s={17} />{t('clear')}</button></Strip>
          {!m.strokes?.length && <p class="hint">{t('m_brush_hint')}</p>}
        </>
      )}
      {m && usable(m) && (
        <div class="ctl">
          <Slider label={t('feather')} value={Math.round(m.feather * 100)} min={0} max={100} onInput={(v) => setMask(i.id, { feather: v / 100 }, 'mf')} />
          {m.type === 'rect' && <Slider label={t('round')} value={Math.round(m.round * 100)} min={0} max={100} onInput={(v) => setMask(i.id, { round: v / 100 }, 'mr')} />}
          {m.type !== 'brush' && <Slider label={t('rotation')} value={Math.round(m.rot)} min={-180} max={180} unit="°" onInput={(v) => setMask(i.id, { rot: v }, 'mt')} />}
          <Toggle label={t('invert')} on={m.invert} onSet={(v) => setMask(i.id, { invert: v }, '')} />
        </div>
      )}
      {n === 'shape' && (
        <div class="grid txt">
          <NoneCell on={!m} onClick={clear} />
          {PLAIN.map(([id, name, ml, d]) => <Cell key={id} on={m?.type === id} name={nameOf({ name, ml })} onClick={() => pick(id)}><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d={d} /></svg></Cell>)}
          {MASK_SHAPES.map((s) => <Cell key={s.id} on={m?.type === 'shape' && m.id === s.id} name={nameOf(s)} onClick={() => pick('shape', s.id)}><svg width={40 * Math.min(1, s.ar ?? 1)} height={40 / Math.max(1, s.ar ?? 1)} viewBox="-50 -50 100 100" preserveAspectRatio="none" fill="currentColor"><path d={s.d} /></svg></Cell>)}
        </div>
      )}
    </Sheet>
  );
}
/** Where a pen or brush mask lies before it is moved: over the whole picture. */
const HOME = { x: 0, y: 0, w: 1, h: 1, rot: 0 };
const chosenKind = signal<Kind>('shape');
function useKind(m: Mask | undefined) {
  const first = useRef(true);
  if (first.current) { first.current = false; chosenKind.value = kindOf(m); }
  return chosenKind;
}

/** Fits the mask's box to the finished outline, so its handles sit around it. */
function closeOutline(id: string) {
  const i = selected.peek() as MediaItem, m = i?.mask, p = m?.pts;
  open.value = false;
  if (!m || !p || p.length < 3) return;
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = Math.max(0.02, x1 - x0), h = Math.max(0.02, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  haptic(12);
  setMask(id, { pts: p.map(([x, y, s]) => [(x - cx) / w, (y - cy) / h, s] as [number, number, 0 | 1]), x: m.x + cx * m.w, y: m.y + cy * m.h, w: m.w * w, h: m.h * h }, '');
}

const cl = (v: number) => clamp(v, 0.03, 6);
/** The mask over the picture, with what can be dragged. `k` is screen pixels per project pixel. */
export function MaskHandles({ k, b, i }: { k: number; b: Box; i: Masked }) {
  const m = maskAt(i, clamp(now() - i.start, 0, i.dur))!, w = m.w * b.w * k, h = m.h * b.h * k, wide = m.type === 'line' || m.type === 'band';
  const drag = (f: (dx: number, dy: number) => void) => (e: PointerEvent) => {
    e.stopPropagation(); e.preventDefault();
    const el = e.currentTarget as HTMLElement, x0 = e.clientX, y0 = e.clientY, a = (-(b.rot + m.rot) * Math.PI) / 180;
    el.setPointerCapture(e.pointerId);
    el.onpointermove = (q) => { const dx = q.clientX - x0, dy = q.clientY - y0; f(dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)); };
    el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; seal(); };
  };
  const frame = { left: b.cx * k, top: b.cy * k, width: b.w * k, height: b.h * k, transform: `translate(-50%,-50%) rotate(${b.rot}deg)` };
  if (m.type === 'brush') return <div class="hd mk" style={frame}><Paint i={i} m={m} w={b.w * k} h={b.h * k} turn={b.rot} /></div>;
  const pen = m.type === 'pen';
  return (
    <div class="hd mk" style={frame}>
      {pen && open.value && <Outline i={i} m={m} w={b.w * k} h={b.h * k} turn={b.rot} />}
      {!(pen && open.value) && usable(m) && (
        <div class={`mk-b ${m.type}`} style={{ left: `${(0.5 + m.x) * 100}%`, top: `${(0.5 + m.y) * 100}%`, width: wide ? b.w * k * 2 : w, height: m.type === 'line' ? 0 : h, transform: `translate(-50%,-50%) rotate(${m.rot}deg)` }}>
          {pen && <Outline i={i} m={m} w={w} h={h} turn={b.rot + m.rot} done />}
          {!wide && <button type="button" class="hs r" aria-label={t('size')} onPointerDown={drag((dx) => setMask(i.id, { w: cl(m.w + (2 * dx) / (b.w * k)) }))} />}
          {m.type !== 'line' && <button type="button" class="hs b" aria-label={t('size')} onPointerDown={drag((_, dy) => setMask(i.id, { h: cl(m.h + (2 * dy) / (b.h * k)) }))} />}
          {!wide && <button type="button" class="hb br" aria-label={t('scale')} onPointerDown={drag((dx, dy) => { const f = Math.max(0.1, 1 + (dx + dy) / Math.max(40, (w + h) / 2)); setMask(i.id, { w: cl(m.w * f), h: cl(m.h * f) }); })}><Icon n="scale" s={14} w={2.2} /></button>}
        </div>
      )}
    </div>
  );
}

/** Points of a drawn outline. While it is open, a tap adds one; the first point closes it. */
function Outline({ i, m, w, h, turn, done }: { i: Masked; m: Mask; w: number; h: number; turn: number; done?: boolean }) {
  const pts = m.pts ?? [], ref = useRef<HTMLDivElement>(null);
  /** From the screen to fractions of this box, which may be turned. */
  const at = (e: PointerEvent): [number, number] => { const r = ref.current!.getBoundingClientRect(), dx = e.clientX - (r.left + r.right) / 2, dy = e.clientY - (r.top + r.bottom) / 2, a = (-turn * Math.PI) / 180; return [(dx * Math.cos(a) - dy * Math.sin(a)) / w, (dx * Math.sin(a) + dy * Math.cos(a)) / h]; };
  const put = (l: NonNullable<Mask['pts']>, tag = 'mask:' + i.id) => setMask(i.id, { pts: l }, tag);
  const point = (n: number) => ({
    onPointerDown: (e: PointerEvent) => {
      e.stopPropagation(); e.preventDefault();
      const el = e.currentTarget as HTMLElement, x0 = e.clientX, y0 = e.clientY;
      let moved = false;
      el.setPointerCapture(e.pointerId);
      el.onpointermove = (q) => { if (!moved && Math.hypot(q.clientX - x0, q.clientY - y0) < 5) return; moved = true; const [x, y] = at(q); put(pts.map((o, k) => (k === n ? [clamp(x, -3, 3), clamp(y, -3, 3), o[2]] : o)) as NonNullable<Mask['pts']>); };
      el.onpointerup = el.onpointercancel = (q) => {
        el.onpointermove = null;
        if (!moved && q.type === 'pointerup') { if (!done && n === 0 && pts.length > 2) closeOutline(i.id); else if (done || n) { haptic(8); put(pts.map((o, k) => (k === n ? [o[0], o[1], o[2] ? 0 : 1] : o)) as NonNullable<Mask['pts']>, ''); } }
        seal();
      };
    },
  });
  return (
    <div class={`dots ${done ? '' : 'live'}`} ref={ref} style={{ width: w, height: h }}
      onPointerDown={done ? undefined : (e) => { if (e.isPrimary === false) return; e.stopPropagation(); thePlayer()?.pause(); const [x, y] = at(e); haptic(8); put([...pts, [x, y, 0]], ''); }}>
      {pts.length > 1 && <svg viewBox="-0.5 -0.5 1 1" preserveAspectRatio="none"><path d={done ? outline(pts) : 'M' + pts.map((q) => `${q[0]} ${q[1]}`).join('L')} /></svg>}
      {pts.map((q, n) => <button type="button" key={n} class={`pt ${q[2] ? 'sm' : ''} ${!done && n === 0 ? 'one' : ''}`} aria-label={`${n + 1}`} style={{ left: `${(q[0] + 0.5) * 100}%`, top: `${(q[1] + 0.5) * 100}%` }} {...point(n)} />)}
    </div>
  );
}

/** Painting: the finger's line shows at once, the picture follows when it is lifted. */
function Paint({ i, m, w, h, turn }: { i: Masked; m: Mask; w: number; h: number; turn: number }) {
  const cv = useRef<HTMLCanvasElement>(null), line = useRef<Stroke | null>(null);
  const at = (e: PointerEvent): [number, number] => { const r = cv.current!.getBoundingClientRect(), dx = e.clientX - (r.left + r.right) / 2, dy = e.clientY - (r.top + r.bottom) / 2, a = (-(turn + m.rot) * Math.PI) / 180, x = dx - m.x * w, y = dy - m.y * h; return [(x * Math.cos(a) - y * Math.sin(a)) / (w * m.w), (x * Math.sin(a) + y * Math.cos(a)) / (h * m.h)]; };
  const draw = () => {
    const c = cv.current;
    if (!c) return;
    const k = Math.min(2, devicePixelRatio), x = c.getContext('2d')!;
    if (c.width !== Math.round(w * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); } else x.clearRect(0, 0, c.width, c.height);
    if (!line.current) return;
    x.save(); x.scale(k, k); x.translate(w / 2 + m.x * w, h / 2 + m.y * h); x.rotate((m.rot * Math.PI) / 180);
    x.strokeStyle = line.current.rub ? '#ffffff' : '#e5482d'; x.globalAlpha = 0.55; x.lineCap = x.lineJoin = 'round';
    brush(x, { ...line.current, rub: undefined }, w * m.w, h * m.h);
    x.restore();
  };
  return (
    <canvas class="paint" key={repaint.value} ref={cv}
      onPointerDown={(e) => { if (e.isPrimary === false) return; e.stopPropagation(); thePlayer()?.pause(); cv.current!.setPointerCapture(e.pointerId); const [x, y] = at(e); line.current = { p: [x, y], w: tip.peek().w / m.h, ...(tip.peek().rub ? { rub: true } : {}) }; draw(); }}
      onPointerMove={(e) => { const s = line.current; if (!s || !cv.current!.hasPointerCapture(e.pointerId)) return; e.stopPropagation(); for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const [x, y] = at(q), n = s.p.length; if (Math.hypot((x - s.p[n - 2]) * w, (y - s.p[n - 1]) * h) > 2) s.p.push(+x.toFixed(4), +y.toFixed(4)); } draw(); }}
      onPointerUp={(e) => { const s = line.current; if (!s) return; e.stopPropagation(); line.current = null; if (s.rub && !m.strokes?.length) { draw(); return say('m_brush_hint'); } setMask(i.id, { strokes: [...(m.strokes ?? []), s] }, ''); draw(); }}
      onPointerCancel={() => { line.current = null; draw(); }} />
  );
}
