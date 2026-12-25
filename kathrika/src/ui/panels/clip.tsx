/** Tools for one clip or layer: speed, sound, crop, mask, colour key, blending, placement. Also the canvas. */
import { signal, useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { VOICES } from '@/engine/audio/dsp';
import { PATTERNS } from '@/engine/gl/compositor';
import { assetOf, isStill } from '@/engine/media/assets';
import { bezier, clamp, FASTEST, meanSpeed, newMedia, newProject, QUIET, ratioOf, RATIOS, tfAt, type AnyItem, type AudioItem, type Background, type Blend, type Crop, type Ease, type Edge, type MediaItem, type NamedEase, type Project, type SoundProps, type StickerItem, type TextItem, type Transform } from '@/engine/model';
import { applyAll, dropKeys, easeAt, find, hasKeys, keyTimes, patch, place, setEase, setProps, setSpeed, valueAt, type KeySet } from '@/engine/ops';
import { cutTo, fitTo, onCanvas, SHAPES, sourceSize } from '../geometry';
import { musicOver, rampToBeats, shapeFor } from '../actions';
import { toSource, toView, type Part } from '@/engine/gl/map';
import { Icon, VoiceArt } from '../icons';
import { lang, t, type Str } from '../i18n';
import { alike, clipAtHead, edit, now, panel, pick, project, promptBox, say, seal, sel, selected, thePlayer, view } from '../state';
import { Thumb } from '../thumbs';
import { Cell, Chips, ColorRow, NoneCell, Seg, Sheet, Slider, Strip, Toggle } from '../widgets';

const setClip = (d: Partial<MediaItem>, tag = '') => { const id = sel.peek(); if (id) edit((p) => patch<MediaItem>(p, id, (x) => ({ ...x, ...d })), tag && tag + id); };
const manyMain = (id: string | undefined) => { const p = project.value!; return p.main.length > 1 && p.main.some((m) => m.id === id); };
let trial = 0;
/** Plays the chosen item from its start for a few seconds, once its sound has been prepared: until then it would be silent. Whoever touches something else in the meantime does not want to hear it any more. */
const hear = (sec = 3) => {
  const pl = thePlayer(), id = sel.peek(), open = panel.peek()?.id, mine = ++trial;
  if (!pl || !id) return;
  pl.pause();
  const at = pl.time.peek(), t0 = performance.now();
  const go = () => {
    const i = selected.peek();
    if (mine !== trial || i?.id !== id || panel.peek()?.id !== open || pl.playing.peek() || pl.time.peek() !== at) return;
    if (!pl.heard(id) && performance.now() - t0 < 30000) return void setTimeout(go, 60);
    pl.until = Math.min(i.start + i.dur, i.start + sec);
    void pl.play(i.start + 0.001);
  };
  setTimeout(go, 60);
};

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
  if (!i || !('speed' in i)) return null;
  const still = i.kind === 'media' && isStill(assetOf(i.asset));
  const v = i.curve ? meanSpeed(i) : i.speed, put = (s: number, c?: [number, number][], tag = 'speed') => edit((p) => setSpeed(p, i.id, s, c), tag);
  const song = i.kind === 'media' && !still ? musicOver(project.value!, i) : undefined;
  const LO = Math.log(0.1), HI = Math.log(still ? QUIET : FASTEST), curve = i.curve ?? null;
  return (
    <Sheet title={t('speed')} onReset={v !== 1 || curve ? () => put(1, undefined, '') : undefined} tabs={i.kind === 'media' && !still ? <Seg opts={[['normal', t('normal')], ['curve', t('curve')]]} value={tab.value} onPick={(x) => { tab.value = x; }} /> : undefined}>
      {tab.value === 'normal' || i.kind === 'audio' ? (
        <>
          <Chips opts={[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 8, 16, ...(still ? [] : [30, 60, 100])].map((x) => [String(x), `${x}x`] as [string, string])} value={curve ? '' : String(i.speed)} onPick={(x) => put(+x, undefined, '')} />
          <Slider label={t('speed')} value={Math.round(((Math.log(i.speed) - LO) / (HI - LO)) * 1000) / 10} min={0} max={100} step={0.5} def={Math.round(((0 - LO) / (HI - LO)) * 1000) / 10} fmt={() => `${(curve ? v : i.speed).toFixed(v < 10 ? 2 : 1)}x`} onInput={(x) => { const s = Math.exp(LO + (x / 100) * (HI - LO)); put(Math.abs(s - 1) < 0.03 ? 1 : +s.toFixed(2)); }} />
          {!still && <Toggle label={t('keep_pitch')} on={i.keepPitch} onSet={(on) => setClip({ keepPitch: on })} />}
        </>
      ) : (
        <>
          <Strip class="ramps">
            <button type="button" class={curve ? '' : 'on'} onClick={() => put(1, undefined, '')}><Icon n="close" s={20} /><span>{t('none')}</span></button>
            {song && <button type="button" onClick={() => void rampToBeats().then(() => hear(6))}><Icon n="beat" s={24} /><span>{t('to_beat')}</span></button>}
            {RAMPS.map((r) => <button type="button" key={r.id} class={curve && JSON.stringify(curve) === JSON.stringify(r.c) ? 'on' : ''} onClick={() => { put(1, r.c, ''); hear(6); }}><svg viewBox="0 0 48 30"><path d={r.c.map(([x, s], k) => `${k ? 'L' : 'M'}${2 + x * 44} ${rampY(s) * 26 + 2}`).join('')} /></svg><span>{lang.value === 'ml' ? r.ml : r.en}</span></button>)}
          </Strip>
          {curve && <Ramp pts={curve} onPts={(c) => put(1, c)} />}
        </>
      )}
      {i.kind === 'media' && !still && (curve ? curve.some((x) => x[1] < 1) : i.speed < 1) && <Toggle label={t('smooth_slow')} hint={t('smooth_hint')} on={!!i.smooth} onSet={(on) => setClip({ smooth: on || undefined })} />}
      <p class="hint">{t('duration')} {!still && v !== 1 && `${(i.dur * v).toFixed(1)}s → `}{i.dur.toFixed(1)}s{i.speed > QUIET && !still && ` · ${t('speed_quiet')}`}</p>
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
  const set = (d: Partial<SoundProps>, tag = '') => setClip(d as Partial<MediaItem>, tag), top = Math.max(0.5, Math.min(10, i.dur)), keys = hasKeys(i, 'vol');
  if (keys) void thePlayer()?.time.value;
  const at = clamp(now() - i.start, 0, i.dur);
  return (
    <Sheet title={t('volume')} onAll={manyMain(i.id) ? () => { edit((p) => applyAll(p, i.id, ['vol', 'muted', 'fadeIn', 'fadeOut', 'even'], { vol: valueAt(i, 'vol', at) })); say('applied_all'); } : undefined}>
      <Slider label={t('volume')} value={Math.round((i.muted ? 0 : valueAt(i, 'vol', at)) * 100)} min={0} max={300} def={100} unit="%" onInput={(v) => edit((p) => patch<MediaItem>(p, i.id, (x) => ({ ...setProps(x, at, { vol: v / 100 }), muted: undefined })), 'vol' + i.id)} />
      <Slider label={t('fade_in')} value={i.fadeIn ?? 0} min={0} max={top} step={0.1} unit="s" onInput={(v) => set({ fadeIn: v || undefined }, 'fi')} />
      <Slider label={t('fade_out')} value={i.fadeOut ?? 0} min={0} max={top} step={0.1} unit="s" onInput={(v) => set({ fadeOut: v || undefined }, 'fo')} />
      <Toggle label={t('mute')} on={!!i.muted} onSet={(v) => set({ muted: v || undefined })} />
      <Toggle label={t('even')} hint={t('even_hint')} on={!!i.even} onSet={(v) => set({ even: v || undefined })} />
      {i.kind === 'audio' && <Toggle label={t('duck')} on={!!i.duck} onSet={(v) => set({ duck: v || undefined })} />}
      <p class="hint">{t('more_loud')}</p>
    </Sheet>
  );
}

export function VoicePanel() {
  const i = selected.value as (MediaItem | AudioItem) | null;
  if (!i || !('vol' in i)) return null;
  const set = (v?: string) => { setClip({ voice: v }); hear(3.5); };
  return (
    <Sheet title={t('voice')} onReset={i.voice || i.pitch ? () => setClip({ voice: undefined, pitch: undefined }) : undefined}>
      <Slider label={t('pitch')} value={i.pitch ?? 0} min={-12} max={12} onInput={(v) => setClip({ pitch: v || undefined }, 'pitch')} fmt={(v) => `${v > 0 ? '+' : ''}${v}`} />
      <div class="grid txt">
        <NoneCell on={!i.voice} onClick={() => set(undefined)} />
        {VOICES.map((v) => <Cell key={v.id} on={i.voice === v.id} name={lang.value === 'ml' ? v.ml : v.name} onClick={() => set(v.id)}><VoiceArt id={v.id} s={30} /></Cell>)}
      </div>
    </Sheet>
  );
}
export function DenoisePanel() {
  const i = selected.value as (MediaItem | AudioItem) | null;
  if (!i || !('vol' in i)) return null;
  // a fresh clip is made for voices. One that was cleaned in an older version keeps its way
  const kind = i.clean ?? (i.denoise ? 'any' : 'voice'), set = (k: string, amount: number, tag = '') => setClip({ denoise: amount || undefined, clean: k === 'voice' ? 'voice' : undefined }, tag);
  return (
    <Sheet title={t('denoise')} onReset={i.denoise ? () => setClip({ denoise: undefined, clean: undefined }) : undefined}>
      <Seg opts={[['voice', t('dn_voice')], ['any', t('dn_any')]]} value={i.denoise ? kind : undefined} onPick={(k) => { set(k, i.denoise ?? 90); hear(5); }} />
      <p class="hint">{t(kind === 'voice' ? 'dn_voice_hint' : 'dn_any_hint')}</p>
      <Slider label={t('noise_amount')} value={i.denoise ?? 0} min={0} max={100} unit="%" onInput={(v) => set(kind, v, 'dn')} />
      <Strip class="row acts"><button type="button" class="pill" onClick={() => hear(5)}><Icon n="play" s={16} />{t('listen')}</button></Strip>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ crop */

export function CropPanel() {
  const i = selected.value as MediaItem | null, id = i?.id, shape = useSignal('free');
  const turn = i?.crop?.turn ?? 0, { tilt, kx, ky } = i?.crop ?? {};
  useEffect(() => {
    const p = project.value, c = p && (find(p, id)?.item as MediaItem | undefined);
    if (!p || !c) return;
    const [sw, sh] = sourceSize(p, { ...c, crop: undefined }), [w, h] = turn % 2 ? [sh, sw] : [sw, sh], k = 1080 / Math.min(w, h);
    view.value = { ...p, w: Math.round(w * k), h: Math.round(h * k), bg: { t: 'color', c: '#000000' }, layers: [], audio: [], main: [{ ...c, start: c.start, bg: undefined, off: undefined, crop: { x: 0, y: 0, w: 1, h: 1, turn, tilt, kx, ky }, fit: 'fit', tf: { x: 0, y: 0, scale: 1, rot: 0, opacity: 1, flipX: c.tf.flipX, flipY: c.tf.flipY }, kf: undefined, anim: undefined, trans: undefined, mask: undefined, chroma: undefined, blend: undefined, frame: undefined, edge: undefined }] };
  }, [id, turn, tilt, kx, ky, i?.tf.flipX, i?.tf.flipY]);
  useEffect(() => () => { view.value = null; }, []);
  if (!i) return null;
  const set = (c: Crop | undefined, tag = '') => setCrop({ crop: c && (c.x > 0.001 || c.y > 0.001 || c.w < 0.999 || c.h < 0.999 || c.turn || c.tilt || c.kx || c.ky) ? c : undefined }, tag);
  const full = { x: 0, y: 0, w: 1, h: 1, turn, tilt, kx, ky } as Crop;
  const asp = (v: string) => {
    shape.value = v;
    if (v === 'free') return;
    if (v === 'orig') return set(full);
    const [sw, sh] = sourceSize(project.peek()!, { ...i, crop: undefined }), a = (turn % 2 ? sh / sw : sw / sh), [x, y] = v.split(':').map(Number), r = x / y;
    const w = r < a ? r / a : 1, h = r < a ? 1 : a / r;
    set({ ...toSource({ x: (1 - w) / 2, y: (1 - h) / 2, w, h }, turn), turn, tilt, kx, ky });
  };
  return (
    <Sheet title={t('crop')} onReset={i.crop || i.tf.flipX || i.tf.flipY ? () => { shape.value = 'free'; setCrop({ crop: undefined, tf: { ...i.tf, flipX: undefined, flipY: undefined } }); } : undefined}>
      <Slider label={t('straighten')} value={tilt ?? 0} min={-45} max={45} step={0.5} unit="°" onInput={(v) => set({ ...(i.crop ?? full), tilt: v || undefined }, 'tilt')} />
      <Slider label={t('persp_v')} value={ky ?? 0} min={-100} max={100} onInput={(v) => set({ ...(i.crop ?? full), ky: v || undefined }, 'ky')} />
      <Slider label={t('persp_h')} value={kx ?? 0} min={-100} max={100} onInput={(v) => set({ ...(i.crop ?? full), kx: v || undefined }, 'kx')} />
      <Chips opts={[['free', t('free')], ['orig', t('original')], ...['9:16', '16:9', '1:1', '4:5', '3:4', '4:3', '2.35:1'].map((x) => [x, x] as [string, string])]} value={shape.value} onPick={asp} />
      <Strip class="row acts">
        <button type="button" class="pill" onClick={() => set({ ...(i.crop ?? full), turn: ((turn + 1) % 4) as Crop['turn'] })}><Icon n="rotate" s={18} />90°</button>
        <button type="button" class="pill" onClick={() => setClip({ tf: { ...i.tf, flipX: !i.tf.flipX || undefined } })}><Icon n="flipx" s={18} />{t('mirror')}</button>
        <button type="button" class="pill" onClick={() => setClip({ tf: { ...i.tf, flipY: !i.tf.flipY || undefined } })}><Icon n="flipy" s={18} />{t('head_down')}</button>
      </Strip>
    </Sheet>
  );
}

/** Size of what is left of a picture after cropping and turning. */
const seen = (p: Project, i: MediaItem): { w: number; h: number } => { const [sw, sh] = sourceSize(p, { ...i, crop: undefined }), c = i.crop, w = sw * (c?.w ?? 1), h = sh * (c?.h ?? 1); return (c?.turn ?? 0) % 2 ? { w: h, h: w } : { w, h }; };
/** Crops the chosen picture. A photo that fills its canvas takes the canvas along, so cropping it is all there is to do. */
const setCrop = (d: Partial<MediaItem>, tag = '') => edit((p) => {
  const id = sel.peek(), i = p.main.find((m) => m.id === id), q = id ? patch<MediaItem>(p, id, (x) => ({ ...x, ...d })) : p;
  if (!p.photo || !i) return q;
  const a = seen(p, i);
  if (Math.abs(Math.log(a.w / a.h / (p.w / p.h))) > 0.02) return q;
  const s = shapeFor(seen(q, q.main[0]), true);
  return onCanvas(q, s.w, s.h, p);
}, tag && tag + sel.peek());

/** The crop frame drawn over the whole picture. */
export function CropBox({ w, h }: { w: number; h: number }) {
  const i = selected.value as MediaItem | null, base = useRef<Part | null>(null), from = useRef({ x: 0, y: 0 });
  if (!i) return null;
  const turn = i.crop?.turn ?? 0;
  const fx = (r: Part): Part => ({ x: i.tf.flipX ? 1 - r.x - r.w : r.x, y: i.tf.flipY ? 1 - r.y - r.h : r.y, w: r.w, h: r.h });
  const r = fx(toView(i.crop ?? { x: 0, y: 0, w: 1, h: 1 }, turn));
  const put = (q: Part) => setCrop({ crop: { ...i.crop, ...toSource(fx(q), turn), turn } }, 'crop');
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

/* ------------------------------------------------------------------ border and colour key */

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
  const shapes = Object.keys(SHAPES);
  return (
    <Sheet title={t('border')} onReset={e || i.frame ? () => setClip({ edge: undefined, frame: undefined, ...corners(0) }) : undefined}>
      <div class="grid txt">
        <NoneCell on={!e} onClick={() => setClip({ edge: undefined, ...corners(0) })} />
        {EDGES.map((x) => <Cell key={x.id} name={lang.value === 'ml' ? x.ml : x.en} on={!!e && e.c === x.e.c && e.w === x.e.w && e.foot === x.e.foot} onClick={() => setClip({ edge: x.e, ...corners(x.round ?? 0) })}><i class="edge" style={{ borderColor: x.e.c, borderWidth: Math.max(0, Math.round(x.e.w * 1.7)), borderBottomWidth: Math.round((x.e.w + (x.e.foot ?? 0)) * 1.4), borderRadius: x.round ? 8 : 0 }} /></Cell>)}
      </div>
      <Chips opts={[['free', t('free')], ...shapes.map((x) => [x, x] as [string, string])]} value={shapes.find((x) => Math.abs(SHAPES[x] - now) < 0.01) ?? 'free'} onPick={(v) => setClip({ frame: v === 'free' ? undefined : cutTo(p, i, SHAPES[v]) })} />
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
      <Strip class="row acts"><button type="button" class={`pill ${pick.value ? 'on' : ''}`} onClick={() => { if (pick.value) pick.value = null; else start(); }}><Icon n="chroma" s={18} />{c && <i class="dot" style={{ background: c.color }} />}{t('color')}</button>{['#00b140', '#0047bb', '#000000', '#ffffff'].map((x) => <button type="button" key={x} class="sw" style={{ background: x }} aria-label={x} onClick={() => setClip({ chroma: { sim: 0.32, smooth: 0.12, spill: 0.5, ...c, color: x } })} />)}</Strip>
      {c ? <div class="ctl"><Slider label={t('similarity')} value={Math.round(c.sim * 100)} min={0} max={100} def={32} onInput={(v) => set({ sim: v / 100 }, 'cs')} /><Slider label={t('smooth')} value={Math.round(c.smooth * 100)} min={0} max={100} def={12} onInput={(v) => set({ smooth: v / 100 }, 'cm')} /><Slider label={t('spill')} value={Math.round(c.spill * 100)} min={0} max={100} def={50} onInput={(v) => set({ spill: v / 100 }, 'cp')} /></div> : <p class="hint">{t('pick_color')}</p>}
    </Sheet>
  );
}

/* ------------------------------------------------------------------ blend, opacity, place */

const BLEND: [Blend, string, string][] = [['normal', 'Normal', 'സാധാരണ'], ['screen', 'Screen', 'സ്ക്രീൻ'], ['multiply', 'Multiply', 'മൾട്ടിപ്ലൈ'], ['overlay', 'Overlay', 'ഓവർലേ'], ['softlight', 'Soft light', 'സോഫ്റ്റ് ലൈറ്റ്'], ['hardlight', 'Hard light', 'ഹാർഡ് ലൈറ്റ്'], ['lighten', 'Lighten', 'തെളിയുക'], ['darken', 'Darken', 'ഇരുളുക'], ['add', 'Add', 'കൂട്ടുക'], ['dodge', 'Dodge', 'ഡോഡ്ജ്'], ['burn', 'Burn', 'ബേൺ'], ['linearburn', 'Linear burn', 'ലീനിയർ ബേൺ'], ['difference', 'Difference', 'വ്യത്യാസം'], ['exclusion', 'Exclusion', 'ഒഴിവാക്കൽ'], ['subtract', 'Subtract', 'കുറയ്ക്കുക'], ['hue', 'Hue', 'വർണ്ണം'], ['saturation', 'Saturation', 'കടുപ്പം'], ['color', 'Colour', 'നിറം'], ['luminosity', 'Luminosity', 'തെളിച്ചം']];
type Placed = MediaItem | TextItem | StickerItem;
const setTf = (i: Placed, d: Partial<Transform>, tag = '') => edit((p) => alike(patch<Placed>(p, i.id, (x) => place(x, clamp(now() - x.start, 0, x.dur), d)), i.id), tag && tag + i.id);

/** How much one can see through an item. Keyframes of its place hold this too, so it is read and changed where the line is. */
export function Opacity({ i }: { i: Placed }) {
  if (hasKeys(i, 'place')) void thePlayer()?.time.value;
  return <Slider label={t('opacity')} value={Math.round(tfAt(i, clamp(now() - i.start, 0, i.dur)).opacity * 100)} min={0} max={100} def={100} unit="%" onInput={(v) => setTf(i, { opacity: v / 100 }, 'op')} />;
}
export function BlendPanel() {
  const i = selected.value as Placed | null;
  if (!i || !('tf' in i)) return null;
  return (
    <Sheet title={t('blend')}>
      <Opacity i={i} />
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
    <Sheet title={t('position')} onReset={() => edit((p) => patch<Placed>(p, i.id, (x) => ({ ...dropKeys(x, 'place'), tf: { x: 0, y: 0, scale: 1, rot: 0, opacity: tfAt(x, clamp(now() - x.start, 0, x.dur)).opacity } })))}>
      <Strip class="row acts">
        {i.kind === 'media' && <Seg small opts={[['fit', t('fit')], ['fill', t('fill')]]} value={i.fit} onPick={(v) => edit((p) => patch<MediaItem>(p, i.id, (x) => place(fitTo(p, x, v), clamp(now() - x.start, 0, x.dur), { x: 0, y: 0, scale: 1 })))} />}
        <button type="button" class="pill" aria-label={t('mirror')} onClick={() => edit((p) => patch<Placed>(p, i.id, (x) => ({ ...x, tf: { ...x.tf, flipX: !x.tf.flipX || undefined } })))}><Icon n="flipx" s={18} /></button>
        <button type="button" class="pill" aria-label={t('head_down')} onClick={() => edit((p) => patch<Placed>(p, i.id, (x) => ({ ...x, tf: { ...x.tf, flipY: !x.tf.flipY || undefined } })))}><Icon n="flipy" s={18} /></button>
        <button type="button" class="pill" onClick={() => setTf(i, { rot: ((f.rot + 90 + 180) % 360) - 180 })}><Icon n="rotate" s={18} />90°</button>
      </Strip>
      <Slider label={t('x')} value={P(f.x)} min={-100} max={100} onInput={(v) => setTf(i, { x: v / 100 }, 'px')} />
      <Slider label={t('y')} value={P(f.y)} min={-100} max={100} onInput={(v) => setTf(i, { y: v / 100 }, 'py')} />
      <Slider label={t('scale')} value={P(f.scale)} min={5} max={400} def={100} unit="%" onInput={(v) => setTf(i, { scale: v / 100 }, 'ps')} />
      <Slider label={t('rotation')} value={Math.round(f.rot)} min={-180} max={180} unit="°" onInput={(v) => setTf(i, { rot: v }, 'pr')} />
    </Sheet>
  );
}

const EASES: [Ease, Str | null, string][] = [
  ['linear', 'e_linear', 'M2 28L46 2'], ['inout', 'e_inout', 'M2 28C22 28 26 2 46 2'], ['in', 'e_in', 'M2 28C30 28 42 16 46 2'], ['out', 'e_out', 'M2 28C6 14 18 2 46 2'], ['backOut', 'e_back', 'M2 28C10 0 20 -6 28 0S40 3 46 3'], ['elasticOut', 'e_elastic', 'M2 28C6 -10 12 -4 15 5S20 8 23 3 30 5 46 4'], ['bounceOut', 'e_bounce', 'M2 28Q12 26 17 3Q22 16 27 3Q31 10 35 3Q38 6 46 3'], ['hold', 'e_hold', 'M2 28H40V2H46'],
  ...([[0.75, 0, 0.2, 1], [0.1, 0.9, 0.2, 1], [0.8, 0, 0.9, 0.1], [0.2, 0.8, 0.8, 0.2], [0.5, -0.4, 0.5, 1.4]] as const).map(([a, b, c, d]) => [[a, b, c, d], null, `M2 28C${2 + a * 44} ${28 - b * 26} ${2 + c * 44} ${28 - d * 26} 46 2`] as [Ease, null, string]),
];
/** The standard movements as curves, to start an own one from. */
const SHAPE: Partial<Record<NamedEase, readonly [number, number, number, number]>> = { linear: [0.3, 0.3, 0.7, 0.7], in: [0.55, 0, 1, 0.6], out: [0, 0.4, 0.45, 1], inout: [0.5, 0, 0.5, 1], backOut: [0.3, 1.4, 0.6, 1] };
const MOVES: [KeySet, Str][] = [['place', 'position'], ['mask', 'mask'], ['str', 'intensity'], ['vol', 'volume']];
/** How a movement speeds up and slows down between two keyframes. */
export function EasePanel() {
  const i = selected.value as (AnyItem & { kf?: MediaItem['kf'] }) | null;
  void thePlayer()?.time.value;
  const pick = useSignal<KeySet | null>(null);
  if (!i) return null;
  // place, mask, strength and volume may each move in their own way
  const sets = MOVES.filter(([k]) => hasKeys(i, k)), set = (sets.find(([k]) => k === pick.value) ?? sets.find(([k]) => keyTimes(i, k).length > 1) ?? sets[0])?.[0];
  const lt = now() - i.start, times = set ? keyTimes(i, set) : [], cur = set && easeAt(i, lt, set);
  const put = (e: Ease, tag = '') => edit((p) => patch<AnyItem>(p, i.id, (x) => setEase(x, lt, e, set!)), tag);
  return (
    <Sheet title={t('ease')}>
      {sets.length > 1 && <Seg small opts={sets.map(([k, l]) => [k, t(l)] as const)} value={set} onPick={(k) => { pick.value = k; }} />}
      {times.length < 2 && <p class="hint">{t('ease_none')}</p>}
      <EaseRow v={cur} onV={(e, tag) => put(e, tag && tag + i.id)} />
    </Sheet>
  );
}
/** The ready movements, and one to bend. A tag comes with a curve that is being dragged. */
export function EaseRow({ v, onV }: { v: Ease | undefined; onV(e: Ease, tag?: string): void }) {
  const own = typeof v === 'object' ? v : null, is = (e: Ease) => JSON.stringify(e) === JSON.stringify(v), off = v === undefined;
  return (
    <>
      <Strip class="ramps">
        <button type="button" disabled={off} class={own && !EASES.some(([e]) => is(e)) ? 'on' : ''} onClick={() => onV(own ?? SHAPE[(v as NamedEase) ?? 'inout'] ?? SHAPE.inout!)}><Icon n="edit" s={22} /><span>{t('own_curve')}</span></button>
        {EASES.map(([e, k, d]) => <button type="button" key={String(e)} disabled={off} class={is(e) ? 'on' : ''} onClick={() => onV(e)}><svg viewBox="0 -4 48 36"><path d={d} /></svg>{k && <span>{t(k)}</span>}</button>)}
      </Strip>
      {own && <OwnCurve v={own} onV={(c) => onV(c, 'ease')} />}
    </>
  );
}
/** Time runs to the right, movement upwards. Two handles bend the line; it may overshoot. */
function OwnCurve({ v, onV }: { v: readonly [number, number, number, number]; onV(v: [number, number, number, number]): void }) {
  const ref = useRef<HTMLDivElement>(null), held = useRef(0), LO = -0.5, HI = 1.5, y = (n: number) => (HI - n) / (HI - LO);
  const at = (e: PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp(HI - ((e.clientY - r.top) / r.height) * (HI - LO), LO, HI)] as const; };
  const move = (e: PointerEvent) => { const [a, b] = at(e), n = [...v] as [number, number, number, number]; n[held.current] = +a.toFixed(3); n[held.current + 1] = +b.toFixed(3); onV(n); };
  const line = Array.from({ length: 41 }, (_, k) => `${k ? 'L' : 'M'}${(k / 40) * 100} ${y(bezier(v, k / 40)) * 100}`).join('');
  return (
    <div class="ramp own" ref={ref}
      onPointerDown={(e) => { const [a, b] = at(e); held.current = Math.hypot(a - v[0], b - v[1]) < Math.hypot(a - v[2], b - v[3]) ? 0 : 2; ref.current!.setPointerCapture(e.pointerId); move(e); }}
      onPointerMove={(e) => { if (ref.current!.hasPointerCapture(e.pointerId)) move(e); }} onPointerUp={seal}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="g" d={`M0 ${y(0) * 100}H100M0 ${y(1) * 100}H100`} /><path class="g arm" d={`M0 ${y(0) * 100}L${v[0] * 100} ${y(v[1]) * 100}M100 ${y(1) * 100}L${v[2] * 100} ${y(v[3]) * 100}`} /><path class="c" d={line} /></svg>
      {[0, 2].map((k) => <i key={k} style={{ left: `${v[k] * 100}%`, top: `${y(v[k + 1]) * 100}%` }} />)}
    </div>
  );
}

/* ------------------------------------------------------------------ canvas */

const GRADS: [string, string, number][] = [['#e5482d', '#ffb347', 135], ['#1f4037', '#99f2c8', 160], ['#0f2027', '#2c5364', 180], ['#f3ece0', '#d9b48f', 150], ['#3a1c71', '#d76d77', 135], ['#134e5e', '#71b280', 135], ['#232526', '#5a5f66', 180], ['#c9a227', '#7a1f1f', 140], ['#ff9a8b', '#ff6a88', 90], ['#0b486b', '#f56217', 150]];
/** True while the background is set for one clip instead of the whole video. */
export const bgOwn = signal(false);
export const setBg = (b: Background | undefined, tag = '') => {
  const id = bgOwn.peek() ? sel.peek() ?? clipAtHead() : null;
  if (id) edit((q) => patch<MediaItem>(q, id, (m) => ({ ...m, bg: b })), tag);
  // for the whole video: no clip keeps a background of its own
  else if (b) edit((q) => ({ ...q, bg: b, main: q.main.some((m) => m.bg) ? q.main.map((m) => (m.bg ? { ...m, bg: undefined } : m)) : q.main }), tag);
};
const began = new WeakMap<Project, Project>();
/** Shapes are tried one after the other. Each begins with the film as it was before the first one, or a title that had to make room would not come back to its corner. */
export const turnTo = (w: number, h: number) => { const p = project.peek()!, from = began.get(p) ?? p; edit(onCanvas(from, w, h)); began.set(project.peek()!, from); };
export function CanvasPanel() {
  const p = project.value!, tab = useSignal<'ratio' | 'bg'>(panel.value?.tab === 'bg' ? 'bg' : 'ratio'), clip = p.main.find((m) => m.id === (sel.value ?? clipAtHead())), first = useRef(true);
  if (first.current) { first.current = false; bgOwn.value = !!clip?.bg || (bgOwn.peek() && panel.peek()?.tab === 'bg' && !!clip) || (tab.peek() === 'bg' && sel.peek() === clip?.id && p.main.length > 1); }
  const bg = (bgOwn.value && clip?.bg) || p.bg, kind = useSignal(bg.t === 'grad' ? 'color' : bg.t), set = setBg, src = p.main.map((m) => assetOf(m.asset)).find((a) => a && a.w > 0 && a.kind !== 'scene');
  const own = async () => {
    const v = await promptBox(t('cv_custom'), `${p.w}x${p.h}`, t('ok'), t('cv_hint')), m = v?.match(/(\d+(?:\.\d+)?)\s*[xX×:*\s]\s*(\d+(?:\.\d+)?)/);
    let [w, h] = [+(m?.[1] ?? 0), +(m?.[2] ?? 0)];
    if (!w || !h) return;
    if (Math.max(w, h) < 100) { const k = 1080 / Math.min(w, h); w *= k; h *= k; } // a ratio such as 5:7
    const k = Math.min(1, 4096 / Math.max(w, h)), even = (n: number) => Math.max(64, Math.round((n * k) / 2) * 2);
    turnTo(even(w), even(h));
  };
  const shape = src && shapeFor(src, true);
  const c0 = bg.t === 'color' ? bg.c : bg.t === 'pattern' ? bg.c[0] : '#1f3a36', c1 = bg.t === 'pattern' ? bg.c[1] : '#f3ece0';
  return (
    <Sheet title={t('canvas')} tabs={<Seg opts={[['ratio', t('ratio')], ['bg', t('background')]]} value={tab.value} onPick={(v) => { tab.value = v; }} />}>
      {tab.value === 'ratio' ? (
        <Strip class="ratios">
          {shape && <button type="button" class={!RATIOS.some((r) => r.id === ratioOf(p)) && Math.abs(shape.w / shape.h - p.w / p.h) < 0.01 ? 'on' : ''} onClick={() => turnTo(shape.w, shape.h)}><span class="rb"><Icon n="video" s={26} /></span><b>{t('original')}</b><small>{shape.w}×{shape.h}</small></button>}
          {RATIOS.map((r) => { const k = 40 / Math.max(r.w, r.h); return <button type="button" key={r.id} class={ratioOf(p) === r.id ? 'on' : ''} onClick={() => turnTo(r.w, r.h)}><span class="rb"><i style={{ width: r.w * k, height: r.h * k }} /></span><b>{r.id}</b><small>{r.hint}</small></button>; })}
          <button type="button" onClick={() => void own()}><span class="rb"><Icon n="edit" s={24} /></span><b>{t('cv_custom')}</b><small>{p.w}×{p.h}</small></button>
        </Strip>
      ) : (
        <>
          {clip && p.main.length > 1 && <Seg small opts={[['all', t('all_clips')], ['one', t('this_clip')]]} value={bgOwn.value ? 'one' : 'all'} onPick={(v) => { bgOwn.value = v === 'one'; if (v === 'all' && clip.bg) edit((q) => ({ ...q, main: q.main.map((m) => (m.id === clip.id ? { ...m, bg: undefined } : m)) })); }} />}
          <Chips opts={[['blur', t('bg_blur')], ['color', t('bg_color')], ['pattern', t('bg_pattern')], ['image', t('bg_image')]]} value={kind.value as 'blur'} onPick={(v) => { kind.value = v; if (v === 'blur' && bg.t !== 'blur') set({ t: 'blur', amt: 0.5 }); if (v === 'image') { panel.value = { id: 'media', tab: 'bg' }; } }} />
          {kind.value === 'blur' && <Slider label={t('blur')} value={Math.round((bg.t === 'blur' ? bg.amt : 0.5) * 100)} min={5} max={100} def={50} onInput={(v) => set({ t: 'blur', amt: v / 100 }, 'bg')} />}
          {kind.value === 'color' && <><ColorRow value={bg.t === 'color' ? bg.c : undefined} onPick={(c) => set({ t: 'color', c }, 'bg')} /><Strip class="cr-r">{GRADS.map(([a, b, d]) => <button type="button" key={a + b} class={`sw big ${bg.t === 'grad' && bg.c[0] === a && bg.c[1] === b ? 'on' : ''}`} aria-label={`${a} ${b}`} style={{ background: `linear-gradient(${d}deg,${a},${b})` }} onClick={() => set({ t: 'grad', c: [a, b], a: d })} />)}</Strip></>}
          {kind.value === 'pattern' && <><div class="grid">{PATTERNS.filter(Boolean).map((id) => <Cell key={id} on={bg.t === 'pattern' && bg.id === id} onClick={() => set({ t: 'pattern', id, c: [c0, c1] })}><Thumb p={patternDemo(id, c0, c1)} w={68} h={68} /></Cell>)}</div>{bg.t === 'pattern' && <><ColorRow value={bg.c[0]} onPick={(c) => set({ ...bg, c: [c, bg.c[1]] }, 'bg')} /><ColorRow value={bg.c[1]} onPick={(c) => set({ ...bg, c: [bg.c[0], c] }, 'bg2')} /></>}</>}
        </>
      )}
    </Sheet>
  );
}
const pats = new Map<string, ReturnType<typeof newProject>>();
const patternDemo = (id: string, a: string, b: string) => { const k = id + a + b; if (pats.size > 80) pats.clear(); return pats.get(k) ?? pats.set(k, newProject({ w: 640, h: 640, bg: { t: 'pattern', id, c: [a, b] }, main: [newMedia('color:#00000000', 1, { tf: { x: 0, y: 0, scale: 1, rot: 0, opacity: 0 } })] })).get(k)!; };
