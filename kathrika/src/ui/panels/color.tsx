/** Colour correction: sliders, colour ranges, curves, wheels, LUTs, auto and match, with live scopes. */
import { signal, useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { autoAdjust, curveFn, HSL_BANDS, matchLut } from '@/engine/color/lut';
import { measure, type Shot } from '@/engine/color/measure';
import { clamp, seenAt, type Adjust, type AdjustItem, type CurvePts, type HslBand, type MediaItem } from '@/engine/model';
import { applyAll, patch } from '@/engine/ops';
import { addLut, assetOf, assets, ensureBitmap, bitmapOf, importFile, lutOf } from '@/engine/media/assets';
import { addColorLayer, importAll } from '../actions';
import { Icon } from '../icons';
import { t, type Str } from '../i18n';
import { edit, project, say, seal, selected, thePlayer } from '../state';
import { repaint } from '../thumbs';
import { Chips, chooseFiles, Seg, Sheet, Slider, Strip } from '../widgets';

const BASIC: [keyof Adjust & Str, number][] = [['exp', -100], ['con', -100], ['bri', -100], ['sat', -100], ['vib', -100], ['temp', -100], ['tint', -100], ['hi', -100], ['sh', -100], ['wh', -100], ['bl', -100], ['hue', -100], ['fade', 0], ['sharp', 0], ['nr', 0], ['clar', -100], ['dehaze', -100], ['vig', -100], ['grain', 0], ['glow', 0]];
type Host = MediaItem | AdjustItem;
export const scopesOn = signal(false);

export function AdjustPanel() {
  const i = selected.value, host = i && (i.kind === 'media' || i.kind === 'adjust') ? (i as Host) : null, tab = useSignal<'basic' | 'hsl' | 'curves' | 'wheels' | 'lut'>('basic');
  const a = host?.adj ?? {};
  const write = (f: (a: Adjust) => Adjust, tag: string) => {
    const pl = thePlayer();
    if (pl) pl.opts = { ...pl.opts, live: true };
    if (!host) return addColorLayer({ adj: f({}) });
    edit((p) => patch<Host>(p, host.id, (x) => { const n = f(x.adj ?? {}); for (const k of Object.keys(n) as (keyof Adjust)[]) if (!n[k]) delete n[k]; return { ...x, adj: Object.keys(n).length ? n : undefined }; }), tag);
  };
  useEffect(() => { // full-quality colour tables again once the finger lifts
    const up = () => { const pl = thePlayer(); if (pl?.opts.live) { pl.opts = { ...pl.opts, live: false }; pl.redraw(); } };
    window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointerup', up); up(); const pl = thePlayer(); if (pl) { pl.opts = { ...pl.opts, original: false }; pl.redraw(); } };
  }, []);
  const compare = (on: boolean) => { const pl = thePlayer(); if (pl) { pl.opts = { ...pl.opts, original: on }; pl.redraw(); } };
  const shot = (under = false) => { const pl = thePlayer()!; return measure(project.peek()!, host, pl.time.peek(), (p, t, o) => pl.comp.pixels(p, t, pl.frames.provider, { ...o, lut: lutOf }, 180), under); };
  const auto = () => { const r = shot(); if (r) write((x) => autoAdjust(r.px, x), ''); else say('nothing_here'); };
  const main = host?.kind === 'media' && project.value!.main.length > 1 && project.value!.main.some((m) => m.id === host.id);
  return (
    <Sheet title={t('adjust')} tall own
      tabs={<Seg opts={[['basic', t('basic')], ['hsl', t('hsl')], ['curves', t('curves')], ['wheels', t('wheels')], ['lut', t('lut')]]} value={tab.value} onPick={(v) => { tab.value = v; }} />}
      onReset={host?.adj || host?.lut ? () => edit((p) => patch<Host>(p, host.id, (x) => ({ ...x, adj: undefined, lut: undefined }))) : undefined}
      onAll={main ? () => { edit((p) => applyAll(p, host!.id, ['adj', 'lut'])); say('applied_all'); } : undefined}>
      <Strip class="row acts">
        <button type="button" class="pill" onClick={auto}><Icon n="wand" s={17} />{t('auto')}</button>
        <button type="button" class={`pill ${scopesOn.value ? 'on' : ''}`} aria-pressed={scopesOn.value} onClick={() => { scopesOn.value = !scopesOn.value; thePlayer()?.redraw(); }}><Icon n="wave" s={17} />{t('scopes')}</button>
        <button type="button" class="pill" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); compare(true); }} onPointerUp={() => compare(false)} onPointerCancel={() => compare(false)} onContextMenu={(e) => e.preventDefault()}><Icon n="eye" s={17} />{t('compare')}</button>
      </Strip>
      {scopesOn.value && <Scopes />}
      {tab.value === 'basic' && <div class="ctl two">{BASIC.map(([k, lo]) => <Slider key={k} label={t(k)} value={(a[k] as number) ?? 0} min={lo} max={100} onInput={(v) => write((x) => ({ ...x, [k]: v }), 'adj' + k)} />)}</div>}
      {tab.value === 'hsl' && <Hsl a={a} write={write} />}
      {tab.value === 'curves' && <Curves a={a} write={write} />}
      {tab.value === 'wheels' && <Wheels a={a} write={write} />}
      {tab.value === 'lut' && <Luts host={host} shot={shot} />}
    </Sheet>
  );
}
type Write = (f: (a: Adjust) => Adjust, tag: string) => void;

function Hsl({ a, write }: { a: Adjust; write: Write }) {
  const band = useSignal<HslBand>('red'), v = a.hsl?.[band.value] ?? [0, 0, 0];
  const set = (k: number) => (x: number) => write((q) => { const n: [number, number, number] = [...(q.hsl?.[band.value] ?? [0, 0, 0])] as [number, number, number]; n[k] = x; const hsl = { ...q.hsl, [band.value]: n }; if (!n[0] && !n[1] && !n[2]) delete hsl[band.value]; return { ...q, hsl: Object.keys(hsl).length ? hsl : undefined }; }, 'hsl' + band.value + k);
  return (
    <>
      <Strip class="bands">{HSL_BANDS.map((b) => <button type="button" key={b.id} class={`sw big ${band.value === b.id ? 'on' : ''} ${a.hsl?.[b.id] ? 'has' : ''}`} aria-label={b.id} style={{ background: b.color }} onClick={() => { band.value = b.id; }} />)}</Strip>
      <div class="ctl"><Slider label={t('hue')} value={v[0]} min={-100} max={100} onInput={set(0)} /><Slider label={t('sat')} value={v[1]} min={-100} max={100} onInput={set(1)} /><Slider label={t('lum')} value={v[2]} min={-100} max={100} onInput={set(2)} /></div>
    </>
  );
}

const LINE: CurvePts = [[0, 0], [1, 1]];
function Curves({ a, write }: { a: Adjust; write: Write }) {
  const ch = useSignal<'m' | 'r' | 'g' | 'b'>('m'), ref = useRef<SVGSVGElement>(null), drag = useRef(-1);
  const pts = a.curves?.[ch.value] ?? LINE, f = curveFn(pts), col = { m: '#f3f0ea', r: '#ff5a4e', g: '#57c264', b: '#5b93ff' }[ch.value];
  const put = (p: CurvePts) => write((q) => { const flat = p.length === 2 && p.every(([x, y]) => Math.abs(x - y) < 1e-3), c = { ...q.curves, [ch.value]: flat ? undefined : p }; return { ...q, curves: c.m || c.r || c.g || c.b ? c : undefined }; }, 'cv' + ch.value);
  const at = (e: PointerEvent): [number, number] => { const r = ref.current!.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp(1 - (e.clientY - r.top) / r.height, 0, 1)]; };
  const down = (e: PointerEvent) => {
    ref.current!.setPointerCapture(e.pointerId);
    const [x, y] = at(e);
    let k = pts.findIndex((q) => Math.hypot(q[0] - x, q[1] - y) < 0.09);
    if (k < 0 && pts.length < 9) { const n = [...pts, [x, y] as [number, number]].sort((p, q) => p[0] - q[0]); k = n.findIndex((q) => q[0] === x); put(n); }
    drag.current = k;
  };
  const move = (e: PointerEvent) => {
    const k = drag.current;
    if (k < 0 || !ref.current!.hasPointerCapture(e.pointerId)) return;
    const [x, y] = at(e), end = k === 0 || k === pts.length - 1;
    put(pts.map((q, i) => (i === k ? [end && pts.length === 2 ? q[0] : clamp(x, k ? pts[k - 1][0] + 0.03 : 0, k < pts.length - 1 ? pts[k + 1][0] - 0.03 : 1), y] : q)) as CurvePts);
  };
  const line = Array.from({ length: 65 }, (_, i) => `${i ? 'L' : 'M'}${(i / 64) * 100} ${100 - clamp(f(i / 64), 0, 1) * 100}`).join('');
  return (
    <div class="cv">
      <Seg small opts={[['m', 'RGB'], ['r', 'R'], ['g', 'G'], ['b', 'B']]} value={ch.value} onPick={(v) => { ch.value = v; }} />
      <svg ref={ref} viewBox="0 0 100 100" preserveAspectRatio="none" onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = -1; seal(); }} onDblClick={(e) => { const [x, y] = at(e as unknown as PointerEvent), k = pts.findIndex((q, i) => i > 0 && i < pts.length - 1 && Math.hypot(q[0] - x, q[1] - y) < 0.09); if (k > 0) put(pts.filter((_, i) => i !== k)); }}>
        <path d="M25 0V100M50 0V100M75 0V100M0 25H100M0 50H100M0 75H100M0 100L100 0" class="g" />
        <path d={line} stroke={col} class="c" />
      </svg>
      <div class="cv-p">{pts.map((q, i) => <i key={i} style={{ left: `${q[0] * 100}%`, top: `${(1 - q[1]) * 100}%`, background: col }} />)}</div>
      <button type="button" class="tx" onClick={() => put(LINE)}>{t('reset')}</button>
    </div>
  );
}

function Wheels({ a, write }: { a: Adjust; write: Write }) {
  return (
    <div class="whs">
      {(['lift', 'gamma', 'gain'] as const).map((k) => {
        const [x, y, l] = a.wheels?.[k] ?? [0, 0, 0];
        const put = (n: [number, number, number]) => write((q) => { const w = { ...q.wheels, [k]: n }; if (!n[0] && !n[1] && !n[2]) delete w[k]; return { ...q, wheels: Object.keys(w).length ? w : undefined }; }, 'wh' + k);
        const at = (e: PointerEvent) => { const el = e.currentTarget as HTMLElement, r = el.getBoundingClientRect(); let u = ((e.clientX - r.left) / r.width) * 2 - 1, v = ((e.clientY - r.top) / r.height) * 2 - 1; const m = Math.hypot(u, v); if (m > 1) { u /= m; v /= m; } if (m < 0.07) u = v = 0; put([+u.toFixed(3), +v.toFixed(3), l]); };
        return (
          <div class="wh" key={k}>
            <div class="wh-w" role="slider" aria-label={t(k)} aria-valuenow={Math.round(Math.hypot(x, y) * 100)} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); at(e); }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e); }} onPointerUp={seal} onDblClick={() => put([0, 0, l])}><i style={{ left: `${(x + 1) * 50}%`, top: `${(y + 1) * 50}%` }} /></div>
            <Slider label={t(k)} value={Math.round(l * 100)} min={-100} max={100} onInput={(v) => put([x, y, v / 100])} />
          </div>
        );
      })}
    </div>
  );
}

function Luts({ host, shot }: { host: Host | null; shot(under: boolean): Shot | null }) {
  const list = [...assets.value.values()].filter((x) => x.kind === 'lut' && !x.gone).sort((x, y) => y.created - x.created), cur = host?.lut;
  const set = (id: string | null) => { if (!host) { if (id) addColorLayer({ lut: { asset: id, amt: 1 } }); return; } edit((p) => patch<Host>(p, host.id, (x) => ({ ...x, lut: id ? { asset: id, amt: x.lut?.amt ?? 1 } : undefined }))); };
  const open = async () => { const f = await chooseFiles('.cube', true); const got = (await importAll(f)).filter((x) => x.kind === 'lut'); if (got[0]) set(got[0].id); };
  const match = async () => {
    const [f] = await chooseFiles('image/*', false);
    if (!f) return;
    try {
      const a = await importFile(f), src = shot(true);
      await ensureBitmap(a.id, 512);
      const b = bitmapOf(a.id, () => {}, 512);
      if (!src) return say('nothing_here');
      if (!b?.src) return;
      const c = document.createElement('canvas'), k = 180 / Math.max(b.w, b.h);
      c.width = Math.max(1, Math.round(b.w * k)); c.height = Math.max(1, Math.round(b.h * k));
      const g = c.getContext('2d')!;
      g.drawImage(b.src, 0, 0, c.width, c.height);
      set((await addLut(`${t('match')}: ${a.name}`, matchLut(src.px, g.getImageData(0, 0, c.width, c.height).data))).id);
    } catch { say('err_unreadable'); }
  };
  return (
    <>
      <Strip class="row acts"><button type="button" class="pill" onClick={open}><Icon n="file" s={17} />{t('import_lut')}</button><button type="button" class="pill" onClick={match}><Icon n="image" s={17} />{t('match')}</button></Strip>
      <p class="hint">{t('match_hint')}</p>
      {cur && <Slider label={t('intensity')} value={Math.round(cur.amt * 100)} min={0} max={100} def={100} onInput={(v) => edit((p) => patch<Host>(p, host!.id, (x) => ({ ...x, lut: x.lut && { ...x.lut, amt: v / 100 } })), 'lut')} />}
      {!!list.length && <Chips opts={[['', t('none')], ...list.map((l) => [l.id, l.name] as [string, string])]} value={cur && assetOf(cur.asset) ? cur.asset : ''} onPick={(v) => set(v || null)} />}
    </>
  );
}

/** Histogram and waveform of what is on screen. */
function Scopes() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const pl = thePlayer();
    if (!pl) return;
    let last = 0, wait = 0;
    const draw = () => {
      last = performance.now();
      const p = project.peek(), cv = ref.current;
      if (!p || !cv) return;
      const r = pl.comp.pixels(p, seenAt(p, pl.time.peek()), pl.frames.provider, pl.opts, 128);
      if (!r) return;
      const c = cv.getContext('2d')!, W = cv.width, H = cv.height, half = Math.floor(W / 2) - 6;
      c.clearRect(0, 0, W, H);
      const hist = [new Float32Array(64), new Float32Array(64), new Float32Array(64)];
      c.globalCompositeOperation = 'lighter';
      for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) { const i = (y * r.w + x) * 4; for (let k = 0; k < 3; k++) { const v = r.px[i + k]; hist[k][v >> 2]++; c.fillStyle = ['rgba(255,70,60,.16)', 'rgba(70,220,90,.16)', 'rgba(80,130,255,.18)'][k]; c.fillRect(half + 12 + (x / r.w) * half, H - 2 - (v / 255) * (H - 4), 2, 1.5); } }
      const top = Math.max(...hist.map((h) => [...h].sort((a, b) => b - a)[3])) || 1;
      hist.forEach((h, k) => { c.fillStyle = ['rgba(255,70,60,.65)', 'rgba(60,200,80,.6)', 'rgba(70,120,255,.7)'][k]; c.beginPath(); c.moveTo(0, H); h.forEach((v, i) => c.lineTo((i / 63) * half, H - Math.min(1, v / top) * (H - 4))); c.lineTo(half, H); c.fill(); });
      c.globalCompositeOperation = 'source-over';
    };
    const later = () => { clearTimeout(wait); wait = window.setTimeout(() => { draw(); }, performance.now() - last > 140 ? 0 : 140); };
    pl.onFrame = later;
    later();
    return () => { pl.onFrame = undefined; clearTimeout(wait); };
  }, [repaint.value]);
  return <canvas class="scope" key={repaint.value} ref={ref} width={600} height={150} />;
}
