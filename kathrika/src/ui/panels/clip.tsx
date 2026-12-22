/** Tools for one clip or layer: speed, sound, crop, mask, colour key, blending, placement. Also the canvas. */
import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { VOICES } from '@/engine/audio/dsp';
import { mediaBox, PATTERNS } from '@/engine/gl/compositor';
import { clamp, meanSpeed, newMedia, newProject, ratioOf, RATIOS, tfAt, type AudioItem, type Background, type Blend, type Crop, type Ease, type Edge, type Mask, type MediaItem, type SoundProps, type StickerItem, type TextItem, type Transform } from '@/engine/model';
import { applyAll, find, keyAt, patch, place, setCanvas, setEase, setSpeed } from '@/engine/ops';
import { sourceSize } from '../geometry';
import { Icon } from '../icons';
import { lang, t, type Str } from '../i18n';
import { edit, now, panel, pick, project, say, seal, sel, selected, thePlayer, view } from '../state';
import { Thumb } from '../thumbs';
import { Cell, Chips, ColorRow, NoneCell, Seg, Sheet, Slider, Toggle } from '../widgets';

const setClip = (d: Partial<MediaItem>, tag = '') => { const id = sel.peek(); if (id) edit((p) => patch<MediaItem>(p, id, (x) => ({ ...x, ...d })), tag && tag + id); };
const manyMain = (id: string | undefined) => { const p = project.value!; return p.main.length > 1 && p.main.some((m) => m.id === id); };
/** Plays the chosen item from its start for a few seconds. */
const hear = (sec = 3) => { const pl = thePlayer(), i = selected.peek(); if (!pl || !i) return; pl.pause(); pl.until = Math.min(i.start + i.dur, i.start + sec); setTimeout(() => void pl.play(i.start + 0.001), 60); };

/* ------------------------------------------------------------------ speed */

const RAMPS: { id: string; en: string; ml: string; c: [number, number][] }[] = [
  { id: 'montage', en: 'Montage', ml: 'മൊണ്ടാഷ്', c: [[0, 1], [0.25, 4.5], [0.45, 0.5], [0.6, 0.5], [0.8, 4.5], [1, 1]] },
  { id: 'hero', en: 'Hero', ml: 'ഹീറോ', c: [[0, 3], [0.3, 3], [0.45, 0.4], [0.62, 0.4], [0.78, 3], [1, 3]] },
  { id: 'bullet', en: 'Bullet', ml: 'ബുള്ളറ്റ്', c: [[0, 5], [0.32, 5], [0.42, 0.25], [0.58, 0.25], [0.68, 5], [1, 5]] },
  { id: 'jump', en: 'Jump', ml: 'ചാട്ടം', c: [[0, 0.7], [0.4, 0.7], [0.5, 6], [0.6, 0.7], [1, 0.7]] },
  { id: 'fin', en: 'Flash in', ml: 'വേഗത്തിൽ വരവ്', c: [[0, 6], [0.35, 4], [0.6, 0.8], [1, 0.8]] },
  { id: 'fout', en: 'Flash out', ml: 'വേഗത്തിൽ പോക്ക്', c: [[0, 0.8], [0.4, 0.8], [0.65, 4], [1, 6]] },
  { id: 'slow', en: 'Slow end', ml: 'പതിഞ്ഞ അവസാനം', c: [[0, 1.6], [0.5, 1.2], [0.75, 0.4], [1, 0.3]] },
  { id: 'pulse', en: 'Pulse', ml: 'മിടിപ്പ്', c: [[0, 0.6], [0.2, 3], [0.4, 0.6], [0.6, 3], [0.8, 0.6], [1, 3]] },
];
export function SpeedPanel() {
  const i = selected.value as MediaItem | AudioItem | null, tab = useSignal<'normal' | 'curve'>(i?.kind === 'media' && i.curve ? 'curve' : 'normal');
  if (!i) return null;
  const v = i.kind === 'media' && i.curve ? meanSpeed(i) : i.speed, put = (s: number, c?: [number, number][], tag = 'speed') => edit((p) => setSpeed(p, i.id, s, c), tag);
  const LO = Math.log(0.1), HI = Math.log(16), curve = (i.kind === 'media' && i.curve) || null;
  return (
    <Sheet title={t('speed')} onReset={v !== 1 || curve ? () => put(1, undefined, '') : undefined} tabs={i.kind === 'media' ? <Seg opts={[['normal', t('normal')], ['curve', t('curve')]]} value={tab.value} onPick={(x) => { tab.value = x; }} /> : undefined}>
      {tab.value === 'normal' || i.kind === 'audio' ? (
        <>
          <Chips opts={[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 8].map((x) => [String(x), `${x}x`] as [string, string])} value={curve ? '' : String(i.speed)} onPick={(x) => put(+x, undefined, '')} />
          <Slider label={t('speed')} value={Math.round(((Math.log(i.speed) - LO) / (HI - LO)) * 1000) / 10} min={0} max={100} step={0.5} def={Math.round(((0 - LO) / (HI - LO)) * 1000) / 10} fmt={() => `${(curve ? v : i.speed).toFixed(2)}x`} onInput={(x) => { const s = Math.exp(LO + (x / 100) * (HI - LO)); put(Math.abs(s - 1) < 0.03 ? 1 : +s.toFixed(2)); }} />
          <Toggle label={t('keep_pitch')} on={i.keepPitch} onSet={(on) => setClip({ keepPitch: on })} />
        </>
      ) : (
        <>
          <div class="ramps">
            <button type="button" class={curve ? '' : 'on'} onClick={() => put(1, undefined, '')}><Icon n="close" s={20} /><span>{t('none')}</span></button>
            {RAMPS.map((r) => <button type="button" key={r.id} class={curve && JSON.stringify(curve) === JSON.stringify(r.c) ? 'on' : ''} onClick={() => { put(1, r.c, ''); hear(6); }}><svg viewBox="0 0 48 30"><path d={r.c.map(([x, s], k) => `${k ? 'L' : 'M'}${2 + x * 44} ${rampY(s) * 26 + 2}`).join('')} /></svg><span>{lang.value === 'ml' ? r.ml : r.en}</span></button>)}
          </div>
          {curve && <Ramp pts={curve} onPts={(c) => put(1, c)} />}
        </>
      )}
      <p class="hint">{i.dur.toFixed(1)}s</p>
    </Sheet>
  );
}
const rampY = (s: number) => clamp(1 - (Math.log(s) - Math.log(0.1)) / (Math.log(10) - Math.log(0.1)), 0, 1);
function Ramp({ pts, onPts }: { pts: [number, number][]; onPts(p: [number, number][]): void }) {
  const ref = useRef<HTMLDivElement>(null), k = useRef(-1);
  const at = (e: PointerEvent): [number, number] => { const r = ref.current!.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), Math.exp(Math.log(10) - clamp((e.clientY - r.top) / r.height, 0, 1) * (Math.log(10) - Math.log(0.1)))]; };
  return (
    <div class="ramp" ref={ref} onPointerDown={(e) => { ref.current!.setPointerCapture(e.pointerId); const [x, s] = at(e); let n = pts.findIndex((q) => Math.abs(q[0] - x) < 0.05); if (n < 0 && pts.length < 12) { const l = [...pts, [x, s] as [number, number]].sort((a, b) => a[0] - b[0]); n = l.findIndex((q) => q[0] === x); onPts(l); } k.current = n; }}
      onPointerMove={(e) => { const n = k.current; if (n < 0 || !ref.current!.hasPointerCapture(e.pointerId)) return; const [x, s] = at(e); const v = Math.abs(Math.log(s)) < 0.08 ? 1 : +s.toFixed(2); onPts(pts.map((q, i) => (i === n ? [i === 0 ? 0 : i === pts.length - 1 ? 1 : clamp(x, pts[i - 1][0] + 0.02, pts[i + 1][0] - 0.02), v] : q)) as [number, number][]); }}
      onPointerUp={() => { k.current = -1; seal(); }} onDblClick={(e) => { const [x] = at(e as unknown as PointerEvent), n = pts.findIndex((q, i) => i > 0 && i < pts.length - 1 && Math.abs(q[0] - x) < 0.05); if (n > 0) onPts(pts.filter((_, i) => i !== n)); }}>
      <span class="r1">10x</span><span class="r2">1x</span><span class="r3">0.1x</span>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="g" d="M0 50H100" /><path class="c" d={pts.map(([x, s], i) => `${i ? 'L' : 'M'}${x * 100} ${rampY(s) * 100}`).join('')} /></svg>
      {pts.map(([x, s], i) => <i key={i} style={{ left: `${x * 100}%`, top: `${rampY(s) * 100}%` }} />)}
    </div>
  );
}

/* ------------------------------------------------------------------ sound of a clip */

export function VolumePanel() {
  const i = selected.value as (MediaItem | AudioItem) | null;
  if (!i || !('vol' in i)) return null;
  const set = (d: Partial<SoundProps>, tag = '') => setClip(d as Partial<MediaItem>, tag), top = Math.max(0.5, Math.min(10, i.dur));
  return (
    <Sheet title={t('volume')} onAll={manyMain(i.id) ? () => { edit((p) => applyAll(p, i.id, ['vol', 'muted', 'fadeIn', 'fadeOut'])); say('applied_all'); } : undefined}>
      <Slider label={t('volume')} value={Math.round((i.muted ? 0 : i.vol) * 100)} min={0} max={300} def={100} unit="%" onInput={(v) => set({ vol: v / 100, muted: undefined }, 'vol')} />
      <Slider label={t('fade_in')} value={i.fadeIn ?? 0} min={0} max={top} step={0.1} unit="s" onInput={(v) => set({ fadeIn: v || undefined }, 'fi')} />
      <Slider label={t('fade_out')} value={i.fadeOut ?? 0} min={0} max={top} step={0.1} unit="s" onInput={(v) => set({ fadeOut: v || undefined }, 'fo')} />
      <Toggle label={t('mute')} on={!!i.muted} onSet={(v) => set({ muted: v || undefined })} />
      {i.kind === 'audio' && <Toggle label={t('duck')} on={!!i.duck} onSet={(v) => set({ duck: v || undefined })} />}
    </Sheet>
  );
}

export function VoicePanel() {
  const i = selected.value as (MediaItem | AudioItem) | null;
  if (!i || !('vol' in i)) return null;
  const set = (v?: string) => { setClip({ voice: v }); hear(3.5); };
  return (
    <Sheet title={t('voice')}>
      <div class="grid txt">
        <NoneCell on={!i.voice} onClick={() => set(undefined)} />
        {VOICES.map((v) => <Cell key={v.id} on={i.voice === v.id} name={lang.value === 'ml' ? v.ml : v.name} onClick={() => set(v.id)}><Icon n="voice" s={24} /></Cell>)}
      </div>
    </Sheet>
  );
}
export function DenoisePanel() {
  const i = selected.value as (MediaItem | AudioItem) | null;
  if (!i || !('vol' in i)) return null;
  return <Sheet title={t('denoise')}><Slider label={t('noise_amount')} value={i.denoise ?? 0} min={0} max={100} unit="%" onInput={(v) => setClip({ denoise: v || undefined }, 'dn')} /><div class="row acts"><button type="button" class="pill" onClick={() => hear(5)}><Icon n="play" s={16} />{t('sound')}</button></div></Sheet>;
}

/* ------------------------------------------------------------------ crop */

type Rect = { x: number; y: number; w: number; h: number };
const toView = (r: Rect, n: number): Rect => { for (; n > 0; n--) r = { x: 1 - r.y - r.h, y: r.x, w: r.h, h: r.w }; return r; };
const toSource = (r: Rect, n: number) => toView(r, (4 - n) % 4);

export function CropPanel() {
  const i = selected.value as MediaItem | null, id = i?.id, shape = useSignal('free');
  const turn = i?.crop?.turn ?? 0;
  useEffect(() => {
    const p = project.value, c = p && (find(p, id)?.item as MediaItem | undefined);
    if (!p || !c) return;
    const [sw, sh] = sourceSize(p, { ...c, crop: undefined }), [w, h] = turn % 2 ? [sh, sw] : [sw, sh], k = 1080 / Math.min(w, h);
    view.value = { ...p, w: Math.round(w * k), h: Math.round(h * k), bg: { t: 'color', c: '#000000' }, layers: [], audio: [], main: [{ ...c, start: c.start, crop: { x: 0, y: 0, w: 1, h: 1, turn }, fit: 'fit', tf: { x: 0, y: 0, scale: 1, rot: 0, opacity: 1, flipX: c.tf.flipX, flipY: c.tf.flipY }, kf: undefined, anim: undefined, trans: undefined, mask: undefined, chroma: undefined, blend: undefined, cutout: undefined, frame: undefined, edge: undefined }] };
  }, [id, turn, i?.tf.flipX, i?.tf.flipY]);
  useEffect(() => () => { view.value = null; }, []);
  if (!i) return null;
  const set = (c: Crop | undefined, tag = '') => setClip({ crop: c && (c.x > 0.001 || c.y > 0.001 || c.w < 0.999 || c.h < 0.999 || c.turn) ? c : undefined }, tag);
  const full = { x: 0, y: 0, w: 1, h: 1, turn } as Crop;
  const asp = (v: string) => {
    shape.value = v;
    if (v === 'free') return;
    if (v === 'orig') return set(full);
    const [sw, sh] = sourceSize(project.peek()!, { ...i, crop: undefined }), a = (turn % 2 ? sh / sw : sw / sh), [x, y] = v.split(':').map(Number), r = x / y;
    const w = r < a ? r / a : 1, h = r < a ? 1 : a / r;
    set({ ...toSource({ x: (1 - w) / 2, y: (1 - h) / 2, w, h }, turn), turn });
  };
  return (
    <Sheet title={t('crop')} onReset={i.crop || i.tf.flipX || i.tf.flipY ? () => { shape.value = 'free'; setClip({ crop: undefined, tf: { ...i.tf, flipX: undefined, flipY: undefined } }); } : undefined}>
      <Chips opts={[['free', t('free')], ['orig', t('original')], ...['9:16', '16:9', '1:1', '4:5', '3:4', '4:3', '2.35:1'].map((x) => [x, x] as [string, string])]} value={shape.value} onPick={asp} />
      <div class="row acts">
        <button type="button" class="pill" onClick={() => set({ ...(i.crop ?? full), turn: ((turn + 1) % 4) as Crop['turn'] })}><Icon n="rotate" s={18} />90°</button>
        <button type="button" class="pill" onClick={() => setClip({ tf: { ...i.tf, flipX: !i.tf.flipX || undefined } })}><Icon n="flipx" s={18} />{t('flip')}</button>
        <button type="button" class="pill" onClick={() => setClip({ tf: { ...i.tf, flipY: !i.tf.flipY || undefined } })}><Icon n="flipy" s={18} />{t('flip')}</button>
      </div>
    </Sheet>
  );
}

/** The crop frame drawn over the whole picture. */
export function CropBox({ w, h }: { w: number; h: number }) {
  const i = selected.value as MediaItem | null, base = useRef<Rect | null>(null), from = useRef({ x: 0, y: 0 });
  if (!i) return null;
  const turn = i.crop?.turn ?? 0;
  const fx = (r: Rect): Rect => ({ x: i.tf.flipX ? 1 - r.x - r.w : r.x, y: i.tf.flipY ? 1 - r.y - r.h : r.y, w: r.w, h: r.h });
  const r = fx(toView(i.crop ?? { x: 0, y: 0, w: 1, h: 1 }, turn));
  const put = (q: Rect) => setClip({ crop: { ...toSource(fx(q), turn), turn } }, 'crop');
  const grab = (sx: number, sy: number) => ({
    onPointerDown: (e: PointerEvent) => { e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); base.current = r; from.current = { x: e.clientX, y: e.clientY }; },
    onPointerMove: (e: PointerEvent) => {
      const b = base.current;
      if (!b || !(e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) return;
      const dx = (e.clientX - from.current.x) / w, dy = (e.clientY - from.current.y) / h, MIN = 0.06;
      if (!sx && !sy) return put({ ...b, x: clamp(b.x + dx, 0, 1 - b.w), y: clamp(b.y + dy, 0, 1 - b.h) });
      let { x, y, w: cw, h: ch } = b;
      if (sx < 0) { const n = clamp(b.x + dx, 0, b.x + b.w - MIN); cw = b.x + b.w - n; x = n; } else if (sx > 0) cw = clamp(b.w + dx, MIN, 1 - b.x);
      if (sy < 0) { const n = clamp(b.y + dy, 0, b.y + b.h - MIN); ch = b.y + b.h - n; y = n; } else if (sy > 0) ch = clamp(b.h + dy, MIN, 1 - b.y);
      put({ x, y, w: cw, h: ch });
    },
    onPointerUp: () => { base.current = null; seal(); },
  });
  return (
    <div class="crop">
      <div class="crop-r" style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }} {...grab(0, 0)}>
        {([[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]] as const).map(([x, y]) => <i key={`${x}${y}`} class={`cn ${x && y ? '' : 'mid'}`} style={{ left: `${(x + 1) * 50}%`, top: `${(y + 1) * 50}%` }} {...grab(x, y)} />)}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ mask and colour key */

const MASKS: [Mask['type'], string][] = [['line', 'M3 12H21M3 12V20H21V12'], ['band', 'M3 8H21M3 16H21'], ['circle', 'M12 4a8 8 0 100 16 8 8 0 000-16'], ['rect', 'M4 6h16v12H4z'], ['heart', 'M12 20S3.500 14.800 3.500 9.200A4.600 4.600 0 0112 6.700a4.600 4.600 0 018.500 2.500C20.500 14.800 12 20 12 20z'], ['star', 'M12 3.800l2.500 5.300 5.800.7-4.300 4 1.200 5.800L12 16.700l-5.200 2.900L8 13.800l-4.300-4 5.800-.7z'], ['diamond', 'M12 3l8 9-8 9-8-9z']];
export function MaskPanel() {
  const i = selected.value as MediaItem | null;
  if (!i) return null;
  const m = i.mask, set = (d: Partial<Mask>, tag = '') => setClip({ mask: { ...m!, ...d } }, tag);
  return (
    <Sheet title={t('mask')} onReset={m ? () => set({ x: 0, y: 0, w: 0.6, h: 0.6, rot: 0, feather: 0, round: 0, invert: false }) : undefined}>
      <div class="grid txt">
        <NoneCell on={!m} onClick={() => setClip({ mask: undefined })} />
        {MASKS.map(([id, d]) => <Cell key={id} on={m?.type === id} onClick={() => setClip({ mask: m ? { ...m, type: id } : { type: id, x: 0, y: 0, w: 0.6, h: id === 'band' ? 0.4 : 0.6, rot: 0, feather: 0, round: id === 'rect' ? 0.15 : 0, invert: false } })}><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d={d} /></svg></Cell>)}
      </div>
      {m && <div class="ctl"><Slider label={t('feather')} value={Math.round(m.feather * 100)} min={0} max={100} onInput={(v) => set({ feather: v / 100 }, 'mf')} />{m.type === 'rect' && <Slider label={t('round')} value={Math.round(m.round * 100)} min={0} max={100} onInput={(v) => set({ round: v / 100 }, 'mr')} />}<Slider label={t('rotation')} value={Math.round(m.rot)} min={-180} max={180} unit="°" onInput={(v) => set({ rot: v }, 'mt')} /><Toggle label={t('invert')} on={m.invert} onSet={(v) => set({ invert: v })} /></div>}
    </Sheet>
  );
}

const EDGES: { id: string; en: string; ml: string; e: Edge; round?: number }[] = [
  { id: 'white', en: 'White', ml: 'വെള്ള', e: { c: '#ffffff', w: 1.6 } },
  { id: 'card', en: 'Photo card', ml: 'ഫോട്ടോ കാർഡ്', e: { c: '#fdfbf5', w: 2.4, foot: 7, shadow: 55 } },
  { id: 'soft', en: 'Rounded', ml: 'ഉരുണ്ടത്', e: { c: '#ffffff', w: 0, shadow: 60 }, round: 0.14 },
  { id: 'black', en: 'Black', ml: 'കറുപ്പ്', e: { c: '#111111', w: 1.6 } },
  { id: 'gold', en: 'Gold', ml: 'സ്വർണം', e: { c: '#c9a227', w: 1 } },
  { id: 'red', en: 'Red', ml: 'ചുവപ്പ്', e: { c: '#e5482d', w: 2 }, round: 0.12 },
];
/** Border, corners, shadow, and a fixed shape for the picture. */
export function EdgePanel() {
  const i = selected.value as MediaItem | null, p = project.value;
  if (!i || !p) return null;
  const e = i.edge, set = (d: Partial<Edge>, tag = '') => setClip({ edge: { c: '#ffffff', w: 0, ...e, ...d } }, tag);
  const full = i.mask?.type === 'rect' && i.mask.w === 1 && i.mask.h === 1, round = full ? i.mask!.round : 0;
  const corners = (r: number): Partial<MediaItem> => (i.mask && !full ? {} : { mask: r ? { type: 'rect', x: 0, y: 0, w: 1, h: 1, rot: 0, feather: 0, round: r, invert: false } : undefined });
  const now = i.frame ? (i.frame[0] * p.w) / (i.frame[1] * p.h) : 0;
  const shape = (v: string) => {
    if (v === 'free') return setClip({ frame: undefined });
    const [x, y] = v.split(':').map(Number), a = x / y, b = mediaBox(i, ...sourceSize(p, i), p.w, p.h), k = Math.min(b.w / a, b.h);
    setClip({ frame: [(k * a) / p.w, k / p.h] });
  };
  const RAT = ['1:1', '4:5', '3:4', '9:16', '4:3', '16:9'];
  return (
    <Sheet title={t('border')} onReset={e || i.frame ? () => setClip({ edge: undefined, frame: undefined, ...corners(0) }) : undefined}>
      <div class="grid txt">
        <NoneCell on={!e} onClick={() => setClip({ edge: undefined, ...corners(0) })} />
        {EDGES.map((x) => <Cell key={x.id} name={lang.value === 'ml' ? x.ml : x.en} on={!!e && e.c === x.e.c && e.w === x.e.w && e.foot === x.e.foot} onClick={() => setClip({ edge: x.e, ...corners(x.round ?? 0) })}><i class="edge" style={{ borderColor: x.e.c, borderWidth: Math.max(0, Math.round(x.e.w * 1.7)), borderBottomWidth: Math.round((x.e.w + (x.e.foot ?? 0)) * 1.4), borderRadius: x.round ? 8 : 0 }} /></Cell>)}
      </div>
      <Chips opts={[['free', t('free')], ...RAT.map((x) => [x, x] as [string, string])]} value={RAT.find((r) => { const [x, y] = r.split(':').map(Number); return Math.abs(x / y - now) < 0.01; }) ?? 'free'} onPick={shape} />
      <div class="ctl">
        {(!i.mask || full) && <Slider label={t('round')} value={Math.round(round * 100)} min={0} max={100} onInput={(v) => setClip({ edge: e ?? { c: '#ffffff', w: 0 }, ...corners(v / 100) }, 'er')} />}
        <Slider label={t('thick')} value={Math.round((e?.w ?? 0) * 10)} min={0} max={80} onInput={(v) => set({ w: v / 10 }, 'ew')} />
        <Slider label={t('shadow')} value={e?.shadow ?? 0} min={0} max={100} onInput={(v) => set({ shadow: v }, 'es')} />
        <ColorRow value={e?.c} onPick={(c) => set({ c, w: e?.w || 1.6 }, 'ec')} />
      </div>
    </Sheet>
  );
}

export function ChromaPanel() {
  const i = selected.value as MediaItem | null, c = i?.chroma;
  const start = () => { pick.value = { raw: true, keep: true, give: (color) => { const k = (selected.peek() as MediaItem | null)?.chroma; setClip({ chroma: { sim: 0.32, smooth: 0.12, spill: 0.5, ...k, color } }, 'chroma'); } }; };
  useEffect(() => { if (!c) start(); return () => { pick.value = null; }; }, []);
  if (!i) return null;
  const set = (d: Partial<NonNullable<typeof c>>, tag: string) => setClip({ chroma: { ...c!, ...d } }, tag);
  return (
    <Sheet title={t('chroma')} onReset={c ? () => { setClip({ chroma: undefined }); start(); } : undefined}>
      <div class="row acts"><button type="button" class={`pill ${pick.value ? 'on' : ''}`} onClick={() => { if (pick.value) pick.value = null; else start(); }}><Icon n="chroma" s={18} />{c && <i class="dot" style={{ background: c.color }} />}{t('color')}</button>{['#00b140', '#0047bb', '#000000', '#ffffff'].map((x) => <button type="button" key={x} class="sw" style={{ background: x }} aria-label={x} onClick={() => setClip({ chroma: { sim: 0.32, smooth: 0.12, spill: 0.5, ...c, color: x } })} />)}</div>
      {c ? <div class="ctl"><Slider label={t('similarity')} value={Math.round(c.sim * 100)} min={0} max={100} def={32} onInput={(v) => set({ sim: v / 100 }, 'cs')} /><Slider label={t('smooth')} value={Math.round(c.smooth * 100)} min={0} max={100} def={12} onInput={(v) => set({ smooth: v / 100 }, 'cm')} /><Slider label={t('spill')} value={Math.round(c.spill * 100)} min={0} max={100} def={50} onInput={(v) => set({ spill: v / 100 }, 'cp')} /></div> : <p class="hint">{t('pick_color')}</p>}
    </Sheet>
  );
}

/* ------------------------------------------------------------------ blend, opacity, place */

const BLEND: [Blend, string, string][] = [['normal', 'Normal', 'സാധാരണ'], ['screen', 'Screen', 'സ്ക്രീൻ'], ['multiply', 'Multiply', 'മൾട്ടിപ്ലൈ'], ['overlay', 'Overlay', 'ഓവർലേ'], ['softlight', 'Soft light', 'സോഫ്റ്റ് ലൈറ്റ്'], ['hardlight', 'Hard light', 'ഹാർഡ് ലൈറ്റ്'], ['lighten', 'Lighten', 'തെളിയുക'], ['darken', 'Darken', 'ഇരുളുക'], ['add', 'Add', 'കൂട്ടുക'], ['dodge', 'Dodge', 'ഡോഡ്ജ്'], ['burn', 'Burn', 'ബേൺ'], ['linearburn', 'Linear burn', 'ലീനിയർ ബേൺ'], ['difference', 'Difference', 'വ്യത്യാസം'], ['exclusion', 'Exclusion', 'ഒഴിവാക്കൽ'], ['subtract', 'Subtract', 'കുറയ്ക്കുക'], ['hue', 'Hue', 'വർണ്ണം'], ['saturation', 'Saturation', 'കടുപ്പം'], ['color', 'Colour', 'നിറം'], ['luminosity', 'Luminosity', 'തെളിച്ചം']];
type Placed = MediaItem | TextItem | StickerItem;
const setTf = (i: Placed, d: Partial<Transform>, tag = '') => edit((p) => patch<Placed>(p, i.id, (x) => place(x, clamp(now() - x.start, 0, x.dur), d)), tag && tag + i.id);

export function BlendPanel() {
  const i = selected.value as Placed | null;
  if (!i || !('tf' in i)) return null;
  const f = tfAt(i, clamp(now() - i.start, 0, i.dur));
  return (
    <Sheet title={t('blend')}>
      <Slider label={t('opacity')} value={Math.round(f.opacity * 100)} min={0} max={100} def={100} unit="%" onInput={(v) => setTf(i, { opacity: v / 100 }, 'op')} />
      <div class="wrap">{BLEND.map(([id, en, ml]) => <button type="button" key={id} class={`pill ${(i.blend ?? 'normal') === id ? 'on' : ''}`} onClick={() => edit((p) => patch<Placed>(p, i.id, (x) => ({ ...x, blend: id === 'normal' ? undefined : id })))}>{lang.value === 'ml' ? ml : en}</button>)}</div>
    </Sheet>
  );
}

export function PlacePanel() {
  const i = selected.value as Placed | null;
  void thePlayer()?.time.value;
  if (!i || !('tf' in i)) return null;
  const f = tfAt(i, clamp(now() - i.start, 0, i.dur)), P = (v: number) => Math.round(v * 100);
  return (
    <Sheet title={t('position')} onReset={() => edit((p) => patch<Placed>(p, i.id, (x) => ({ ...x, tf: { x: 0, y: 0, scale: 1, rot: 0, opacity: x.tf.opacity }, kf: undefined })))}>
      <div class="row acts">
        {i.kind === 'media' && <Seg small opts={[['fit', t('fit')], ['fill', t('fill')]]} value={i.fit} onPick={(v) => { setClip({ fit: v }); setTf(i, { x: 0, y: 0, scale: 1 }); }} />}
        <button type="button" class="pill" aria-label={t('flip')} onClick={() => edit((p) => patch<Placed>(p, i.id, (x) => ({ ...x, tf: { ...x.tf, flipX: !x.tf.flipX || undefined } })))}><Icon n="flipx" s={18} /></button>
        <button type="button" class="pill" aria-label={t('flip')} onClick={() => edit((p) => patch<Placed>(p, i.id, (x) => ({ ...x, tf: { ...x.tf, flipY: !x.tf.flipY || undefined } })))}><Icon n="flipy" s={18} /></button>
        <button type="button" class="pill" onClick={() => setTf(i, { rot: ((f.rot + 90 + 180) % 360) - 180 })}><Icon n="rotate" s={18} />90°</button>
      </div>
      <Slider label={t('x')} value={P(f.x)} min={-100} max={100} onInput={(v) => setTf(i, { x: v / 100 }, 'px')} />
      <Slider label={t('y')} value={P(f.y)} min={-100} max={100} onInput={(v) => setTf(i, { y: v / 100 }, 'py')} />
      <Slider label={t('scale')} value={P(f.scale)} min={5} max={400} def={100} unit="%" onInput={(v) => setTf(i, { scale: v / 100 }, 'ps')} />
      <Slider label={t('rotation')} value={Math.round(f.rot)} min={-180} max={180} unit="°" onInput={(v) => setTf(i, { rot: v }, 'pr')} />
    </Sheet>
  );
}

const EASES: [Ease, Str, string][] = [['linear', 'e_linear', 'M2 28L46 2'], ['inout', 'e_inout', 'M2 28C22 28 26 2 46 2'], ['in', 'e_in', 'M2 28C30 28 42 16 46 2'], ['out', 'e_out', 'M2 28C6 14 18 2 46 2'], ['backOut', 'e_back', 'M2 28C10 0 20 -6 28 0S40 3 46 3'], ['elasticOut', 'e_elastic', 'M2 28C6 -10 12 -4 15 5S20 8 23 3 30 5 46 4'], ['bounceOut', 'e_bounce', 'M2 28Q12 26 17 3Q22 16 27 3Q31 10 35 3Q38 6 46 3'], ['hold', 'e_hold', 'M2 28H40V2H46']];
export function EasePanel() {
  const i = selected.value as Placed | null;
  void thePlayer()?.time.value;
  if (!i || !('tf' in i)) return null;
  const lt = now() - i.start, times = i.kf ? [...new Set(Object.values(i.kf).flatMap((k) => k!.map((x) => x.t)))].sort((a, b) => a - b) : [];
  // the easing belongs to the keyframe the movement starts from
  const at = keyAt(i, lt) ?? [...times].reverse().find((x) => x <= lt) ?? times[0], cur = at === undefined ? undefined : Object.values(i.kf!).flatMap((k) => k!).find((x) => Math.abs(x.t - at) < 0.05)?.e ?? 'inout';
  return (
    <Sheet title={t('ease')}>
      <div class="ramps">{EASES.map(([e, k, d]) => <button type="button" key={e} disabled={at === undefined} class={cur === e ? 'on' : ''} onClick={() => edit((p) => patch<Placed>(p, i.id, (x) => setEase(x, at!, e)))}><svg viewBox="0 -4 48 36"><path d={d} /></svg><span>{t(k)}</span></button>)}</div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ canvas */

const GRADS: [string, string, number][] = [['#e5482d', '#ffb347', 135], ['#1f4037', '#99f2c8', 160], ['#0f2027', '#2c5364', 180], ['#f3ece0', '#d9b48f', 150], ['#3a1c71', '#d76d77', 135], ['#134e5e', '#71b280', 135], ['#232526', '#5a5f66', 180], ['#c9a227', '#7a1f1f', 140], ['#ff9a8b', '#ff6a88', 90], ['#0b486b', '#f56217', 150]];
export function CanvasPanel() {
  const p = project.value!, tab = useSignal<'ratio' | 'bg'>(panel.value?.tab === 'bg' ? 'bg' : 'ratio'), kind = useSignal(p.bg.t === 'grad' ? 'color' : p.bg.t), bg = p.bg;
  const set = (b: Background, tag = '') => edit((q) => ({ ...q, bg: b }), tag);
  const c0 = bg.t === 'color' ? bg.c : bg.t === 'pattern' ? bg.c[0] : '#1f3a36', c1 = bg.t === 'pattern' ? bg.c[1] : '#f3ece0';
  return (
    <Sheet title={t('canvas')} tabs={<Seg opts={[['ratio', t('ratio')], ['bg', t('background')]]} value={tab.value} onPick={(v) => { tab.value = v; }} />}>
      {tab.value === 'ratio' ? (
        <div class="ratios">{RATIOS.map((r) => { const k = 40 / Math.max(r.w, r.h); return <button type="button" key={r.id} class={ratioOf(p) === r.id ? 'on' : ''} onClick={() => edit((q) => setCanvas(q, r.w, r.h))}><span class="rb"><i style={{ width: r.w * k, height: r.h * k }} /></span><b>{r.id}</b><small>{r.hint}</small></button>; })}</div>
      ) : (
        <>
          <Chips opts={[['blur', t('bg_blur')], ['color', t('bg_color')], ['pattern', t('bg_pattern')], ['image', t('bg_image')]]} value={kind.value as 'blur'} onPick={(v) => { kind.value = v; if (v === 'blur' && bg.t !== 'blur') set({ t: 'blur', amt: 0.5 }); if (v === 'image') { panel.value = { id: 'media', tab: 'bg' }; } }} />
          {kind.value === 'blur' && <Slider label={t('blur')} value={Math.round((bg.t === 'blur' ? bg.amt : 0.5) * 100)} min={5} max={100} def={50} onInput={(v) => set({ t: 'blur', amt: v / 100 }, 'bg')} />}
          {kind.value === 'color' && <><ColorRow value={bg.t === 'color' ? bg.c : undefined} onPick={(c) => set({ t: 'color', c }, 'bg')} /><div class="cr-r">{GRADS.map(([a, b, d]) => <button type="button" key={a + b} class={`sw big ${bg.t === 'grad' && bg.c[0] === a && bg.c[1] === b ? 'on' : ''}`} aria-label={`${a} ${b}`} style={{ background: `linear-gradient(${d}deg,${a},${b})` }} onClick={() => set({ t: 'grad', c: [a, b], a: d })} />)}</div></>}
          {kind.value === 'pattern' && <><div class="grid">{PATTERNS.filter(Boolean).map((id) => <Cell key={id} on={bg.t === 'pattern' && bg.id === id} onClick={() => set({ t: 'pattern', id, c: [c0, c1] })}><Thumb p={patternDemo(id, c0, c1)} w={68} h={68} /></Cell>)}</div>{bg.t === 'pattern' && <><ColorRow value={bg.c[0]} onPick={(c) => set({ ...bg, c: [c, bg.c[1]] }, 'bg')} /><ColorRow value={bg.c[1]} onPick={(c) => set({ ...bg, c: [bg.c[0], c] }, 'bg2')} /></>}</>}
        </>
      )}
    </Sheet>
  );
}
const pats = new Map<string, ReturnType<typeof newProject>>();
const patternDemo = (id: string, a: string, b: string) => { const k = id + a + b; if (pats.size > 80) pats.clear(); return pats.get(k) ?? pats.set(k, newProject({ w: 640, h: 640, bg: { t: 'pattern', id, c: [a, b] }, main: [newMedia('color:#00000000', 1, { tf: { x: 0, y: 0, scale: 1, rot: 0, opacity: 0 } })] })).get(k)!; };
