/** Taking the background away: what stays, what is seen behind it, how its edge runs, and corrections with a brush. Also what is laid over the picture for that. */
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { canCut, cutHere, cutInfo, cutKey, cutVersion, NOTHING_THERE } from '@/engine/cut/cut';
import { trace } from '@/engine/gl/field';
import { assetOf, isLoop } from '@/engine/media/assets';
import { covers, seenAt, srcSpan, srcTime, type Cut, type CutStroke, type Id, type MediaItem, type Project } from '@/engine/model';
import { applyAll, find, patch } from '@/engine/ops';
import { Cancelled } from '@/engine/stop';
import { haptic } from '@/platform';
import { asked, askCut, dropSpots, goOn, paused, spots, stopCutting, takeBack, tapping, cutting, type Spot } from '../cutting';
import { fileWay, sourceSize } from '../geometry';
import { Icon, type IconName } from '../icons';
import { t, type Str } from '../i18n';
import { edit, panel, project, say, selected, thePlayer } from '../state';
import { Cell, ColorRow, NoneCell, Seg, Sheet, Slider, Strip, Toggle } from '../widgets';

type Tab = 'keep' | 'back' | 'edge' | 'brush';
const tab = signal<Tab>('keep');
/** What the brush does, and how wide it is as a share of the canvas's short side. */
const tip = signal<{ add: boolean; w: number }>({ add: true, w: 0.08 });

const set = (id: Id, d: Partial<Cut>, tag = '') => edit((p) => patch<MediaItem>(p, id, (i) => (i.cut ? { ...i, cut: { ...i.cut, ...d } } : i)), tag);
const KINDS: ['auto' | 'people' | 'thing', IconName, Str][] = [['auto', 'wand', 'auto'], ['people', 'person', 'cut_people'], ['thing', 'thing', 'cut_thing']];
type How = NonNullable<Cut['back']>['how'];
const BEHIND: [How | 'clear', Str][] = [['clear', 'cut_clear'], ['blur', 'cut_blur'], ['grey', 'cut_grey'], ['dark', 'cut_dark'], ['color', 'color']];
/** How strong it is when it is chosen first. */
const AMOUNT: Record<How, number> = { blur: 0.4, grey: 1, dark: 0.6, color: 1 };

export function CutoutPanel() {
  const i = selected.value, m = i?.kind === 'media' && canCut(i) ? i : null, c = m?.cut, pl = thePlayer()!, wish = m && asked.value?.get(m.id);
  void cutVersion.value;
  useLayoutEffect(() => { tapping.value = c?.what === 'tap'; }, [m?.id]);
  useEffect(() => { if (wish) tapping.value = false; }, [wish]);
  useLayoutEffect(() => { tab.value = (panel.peek()?.tab as Tab | undefined) ?? 'keep'; return () => { tab.value = 'keep'; tapping.value = false; }; }, []);
  // while something is tapped on or painted, what goes away is still seen, in another colour, and a movement stands still: before the first tap as well
  const ghost = m && !pl.playing.value && ((c && tab.value === 'brush') || (tab.value === 'keep' && tapping.value)) ? m.id : undefined;
  const see = (id: Id | undefined) => { if (pl.opts.ghost !== id) { pl.opts = { ...pl.opts, ghost: id }; pl.redraw(); } };
  useLayoutEffect(() => see(ghost), [ghost]);
  useLayoutEffect(() => () => see(undefined), []);
  if (!m) return null;

  const a = assetOf(m.asset)!, film = a.kind === 'video' || isLoop(m.asset), main = project.value!.main.some((x) => x.id === m.id), n = tab.value, at = wish?.what ?? (tapping.value ? 'tap' : c?.what);
  const drop = () => { takeBack(m.id); tapping.value = false; if (c) edit((p) => patch<MediaItem>(p, m.id, (x) => ({ ...x, cut: undefined }))); };
  const pick = (k: 'auto' | 'people' | 'thing') => { haptic(6); tapping.value = false; askCut(m, k); };
  const undoLast = () => { const q = spots.peek().findLast((x) => x.id === m.id); if (q) dropSpots([q]); else set(m.id, { at: pts.slice(0, -1) }); };
  const all = main && c && project.value!.main.length > 1 ? () => { edit((p) => applyAll(p, m.id, ['cut'])); say('applied_all'); } : undefined;
  const info = cutInfo(m), held = !!c && !info && paused.value.has(cutKey(m)), pts = c?.what === 'tap' ? (c.at ?? []) : [];
  return (
    <Sheet title={t('cutout')} onReset={c || wish ? drop : undefined} onAll={all} own
      tabs={<Seg opts={[['keep', t('cut_keep')], ['back', t('cut_back')], ['edge', t('smooth')], ['brush', t('m_brush')]]} value={n} onPick={(v) => { tab.value = v; }} />}>
      {n === 'keep' && (
        <>
          <div class="grid five">
            <NoneCell on={!at} onClick={drop} />
            {KINDS.map(([k, icon, name]) => <Cell key={k} on={at === k} name={t(name)} onClick={() => pick(k)}>{wish?.what === k ? <i class="spin" /> : <Icon n={icon} s={26} />}</Cell>)}
            <Cell on={at === 'tap'} name={t('cut_tap')} onClick={() => { haptic(6); if (wish) takeBack(m.id); pl.pause(); tapping.value = true; }}><Icon n="tap" s={26} /></Cell>
          </div>
          {at === 'tap' && <p class="hint">{t(film && pts.length ? 'cut_tap_film' : 'cut_tap_hint')}</p>}
          {!!pts.length && (
            <Strip class="row acts">
              <button type="button" class="pill" onClick={undoLast}><Icon n="undo" s={17} />{t('undo_last')}</button>
              <button type="button" class="pill" onClick={() => { takeBack(m.id); set(m.id, { at: [] }); }}><Icon n="trash" s={17} />{t('clear')}</button>
            </Strip>
          )}
          {held && <div class="note"><span>{t('cut_rest')}</span><button type="button" class="pill pri" onClick={() => goOn(m)}>{t('go_on')}</button></div>}
          {info && info.share < NOTHING_THERE && at !== 'tap' && <p class="hint">{t('cut_none')}</p>}
          {c && film && <Toggle label={t('cut_fine')} hint={t('cut_fine_hint')} on={!!c.fine} onSet={(v) => set(m.id, { fine: v || undefined })} />}
          {!at && <p class="hint">{t('cut_here')}</p>}
        </>
      )}
      {n !== 'keep' && !c && <p class="hint">{t('cut_first')}</p>}
      {n === 'back' && c && <Behind m={m} c={c} main={main} />}
      {n === 'edge' && c && (
        <div class="ctl">
          <Slider label={t('cut_grow')} value={c.grow ?? 0} min={-100} max={100} onInput={(v) => set(m.id, { grow: v || undefined }, 'cut-g')} />
          <Slider label={t('feather')} value={c.soft ?? 0} min={0} max={100} onInput={(v) => set(m.id, { soft: v || undefined }, 'cut-s')} />
          <Toggle label={t('cut_inv')} hint={t('cut_inv_hint')} on={!!c.invert} onSet={(v) => set(m.id, { invert: v || undefined })} />
          {!c.back && <Strip class="row acts"><button type="button" class="pill" onClick={() => { panel.value = { id: 'edge' }; }}><Icon n="border" s={17} />{t('cut_line')}</button></Strip>}
        </div>
      )}
      {n === 'brush' && c && (
        <>
          <Seg opts={[['a', t('cut_add')], ['r', t('m_rub')]]} value={tip.value.add ? 'a' : 'r'} onPick={(v) => { tip.value = { ...tip.value, add: v === 'a' }; }} />
          <Slider label={t('brush_size')} value={Math.round(tip.value.w * 400)} min={4} max={100} def={32} onInput={(v) => { tip.value = { ...tip.value, w: v / 400 }; }} />
          <Strip class="row acts">
            <button type="button" class="pill" disabled={!c.brush?.length} onClick={() => set(m.id, { brush: c.brush!.length > 1 ? c.brush!.slice(0, -1) : undefined })}><Icon n="undo" s={17} />{t('undo_last')}</button>
            <button type="button" class="pill" disabled={!c.brush?.length} onClick={() => set(m.id, { brush: undefined })}><Icon n="trash" s={17} />{t('clear')}</button>
          </Strip>
          <p class="hint">{t(film ? 'cut_brush_film' : 'cut_brush_hint')}</p>
        </>
      )}
    </Sheet>
  );
}

/** What is seen where the background was. */
function Behind({ m, c, main }: { m: MediaItem; c: Cut; main: boolean }) {
  const b = c.back, how = b?.how ?? 'clear';
  const pick = (h: How | 'clear') => { haptic(6); if (h !== how) set(m.id, { back: h === 'clear' ? undefined : { how: h, amt: AMOUNT[h], ...(h === 'color' && { c: b?.c ?? '#ffffff' }) } }); };
  return (
    <>
      <div class="grid five">{BEHIND.map(([h, name]) => <Cell key={h} on={how === h} name={t(name)} onClick={() => pick(h)}><span class={`cbk ${h}`}><Icon n="figure" s={44} /></span></Cell>)}</div>
      {b && b.how !== 'color' && <Slider label={t('intensity')} value={Math.round(b.amt * 100)} min={0} max={100} def={AMOUNT[b.how] * 100} onInput={(v) => set(m.id, { back: { ...b, amt: v / 100 } }, 'cut-b')} />}
      {b?.how === 'color' && <ColorRow value={b.c} onPick={(v) => set(m.id, { back: { ...b, c: v } }, 'cut-c')} />}
      {!b && (main ? <Strip class="row acts"><button type="button" class="pill" onClick={() => { panel.value = { id: 'canvas', tab: 'bg' }; }}><Icon n="bg" s={17} />{t('cut_new')}</button></Strip> : <p class="hint">{t('cut_over')}</p>)}
    </>
  );
}

/* ------------------------------------------------------------------ on the picture */

type Point = NonNullable<Cut['at']>[number];
/** One touch after the other: each one builds on what was found before. */
let line: Promise<unknown> = Promise.resolve();
const clipNow = (id: Id) => { const i = project.peek() && find(project.peek()!, id)?.item; return i && i.kind === 'media' ? i : null; };
const later = (f: () => Promise<unknown>) => { line = line.then(f).catch((e) => { if (!(e instanceof Cancelled)) { console.error(e); say('cut_fail', undefined, 6000); } }); return line; };
/** The moment `s` of a film in the one that the clip has now: turned round meanwhile it is at another time, and another film, or what is only a piece of it, does not have it (-1). */
const moment = (film: Id, s: number, now: Id) => { const a = assetOf(film)?.rev, b = assetOf(now)?.rev, t = a ? a.to - s : s; return (b?.of ?? now) !== (a?.of ?? film) || (b && t < b.from - 0.04) ? -1 : +(b ? b.to - t : t).toFixed(3); };
const clipsNow = () => [...project.peek()!.main, ...project.peek()!.layers].filter((i): i is MediaItem => i.kind === 'media');
/** What was cut off the clip `was` since only the clips in `then` were there: parts with other moments of the same stretch of the film, and with the cut-out that it has now. */
const partsOf = (was: MediaItem, now: MediaItem, then: ReadonlySet<Id>) => {
  const end = (i: MediaItem) => i.in + srcSpan(i), like = JSON.stringify(now.cut);
  return clipsNow().filter((i) => !then.has(i.id) && i.asset === was.asset && now.asset === was.asset && JSON.stringify(i.cut) === like && i.in > was.in - 0.02 && end(i) < end(was) + 0.02 && (i.in > end(now) - 0.02 || end(i) < now.in + 0.02));
};
export function tapOn(id: Id, u: number, v: number, s: number, x: number, y: number) {
  const was = clipNow(id); if (!was) return;
  const stop = new AbortController(), spot: Spot = { id, x, y, stop }, film = was.asset, then = new Set(clipsNow().map((i) => i.id));
  // laid into the cut-out as it is once the thing was found: while it was looked for, other things may have been set
  const taken = (c: Cut | undefined, s: number): Cut => ({ ...c, what: 'tap', at: [...((c?.what === 'tap' && c.at) || []), [+u.toFixed(3), +v.toFixed(3), +s.toFixed(3)]] });
  spots.value = [...spots.peek(), spot];
  void later(async () => {
    for (;;) {
      const i = clipNow(id), at = i ? moment(film, s, i.asset) : -1;
      if (!i || at < 0 || stop.signal.aborted) return;
      const share = await cutHere({ ...i, cut: taken(i.cut, at) }, at, i, stop.signal);
      if (stop.signal.aborted) return;
      if (clipNow(id)?.asset !== i.asset) continue;
      if (share < 8e-4) return say('cut_none_tap', undefined, 3500);
      haptic(10);
      const now = clipNow(id)!;
      return edit((p) => [now, ...partsOf(was, now, then)].reduce((q, x) => patch<MediaItem>(q, x.id, (m) => ({ ...m, cut: taken(m.cut, at) })), p));
    }
  }).then(() => { spots.value = spots.peek().filter((x) => x !== spot); });
}
/** Takes a point away again. */
export function untap(id: Id, q: Point) {
  haptic(8);
  const film = clipNow(id)?.asset ?? '', then = (i: MediaItem) => moment(film, q[2], i.asset), without = (i: MediaItem) => i.cut?.at?.filter((x) => `${x}` !== `${[q[0], q[1], then(i)]}`);
  void later(async () => {
    const i = clipNow(id), at = i && without(i);
    if (!i || !at || at.length === i.cut!.at!.length) return;
    // what else was tapped on in this picture is looked for again
    if (at.some((x) => x[2] === then(i))) await cutHere({ ...i, cut: { ...i.cut!, at } }, then(i), null, new AbortController().signal);
    edit((p) => patch<MediaItem>(p, id, (m) => (m.cut?.at ? { ...m, cut: { ...m.cut, at: without(m) } } : m)));
  });
}

/** Takes the finger over the picture while something is tapped on or painted. `k` is screen pixels per project pixel. */
export function CutPad({ k, p }: { k: number; p: Project }) {
  const i = selected.value, time = seenAt(p, thePlayer()!.time.value), n = tab.value;
  if (i?.kind !== 'media' || i.lock || !canCut(i) || !covers(i, time)) return null;
  const at = { k, p, i, time };
  return n === 'brush' && i.cut ? <Strokes {...at} /> : n === 'keep' && tapping.value ? <Taps {...at} /> : null;
}
interface Pad { k: number; p: Project; i: MediaItem; time: number }

function Taps({ k, p, i, time }: Pad) {
  const from = useRef<[number, number] | null>(null), box = useRef<HTMLDivElement>(null), pl = thePlayer()!, way = fileWay(p, i, time), a = assetOf(i.asset)!, s = a.kind === 'video' || a.loop ? srcTime(i, time - i.start) : 0;
  if (!way) return null;
  // points of a film belong to the moment they were tapped at
  const pts = i.cut?.what === 'tap' && !pl.playing.value ? (i.cut.at ?? []).flatMap((q, n) => (Math.abs(q[2] - s) < 0.05 ? [{ n, q, at: way.from(q[0], q[1]) }] : [])) : [];
  return (
    <div class="paint" ref={box}
      onPointerDown={(e) => { e.stopPropagation(); if (e.isPrimary === false) { from.current = null; return; } from.current = pl.playing.peek() ? null : [e.clientX, e.clientY]; pl.pause(); }}
      onPointerUp={(e) => {
        e.stopPropagation();
        const f = from.current, r = box.current!.getBoundingClientRect(), x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k;
        from.current = null;
        if (!f || Math.hypot(e.clientX - f[0], e.clientY - f[1]) > 12) return;
        const [u, v] = way.to(x, y);
        if (u >= 0 && u <= 1 && v >= 0 && v <= 1) tapOn(i.id, u, v, s, x, y);
      }}
      onPointerCancel={() => { from.current = null; }}>
      {pts.map(({ n, q, at }) => <button type="button" key={n} class="tpt" aria-label={`${t('delete')} ${n + 1}`} style={{ left: at[0] * k, top: at[1] * k }} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onClick={() => untap(i.id, q)} />)}
      {spots.value.filter((q) => q.id === i.id).map((q) => <i key={`${q.x} ${q.y}`} class="tpt wait" style={{ left: q.x * k, top: q.y * k }} />)}
    </div>
  );
}

/** The finger's line shows at once; the cut-out follows when it is lifted. */
function Strokes({ k, p, i, time }: Pad) {
  const cv = useRef<HTMLCanvasElement>(null), line = useRef<number[] | null>(null), W = p.w * k, H = p.h * k, { add, w } = tip.value, wide = w * Math.min(p.w, p.h);
  const at = (e: PointerEvent): [number, number] => { const r = cv.current!.getBoundingClientRect(); return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
  const draw = () => {
    const c = cv.current;
    if (!c) return;
    const z = Math.min(2, devicePixelRatio), x = c.getContext('2d')!;
    if (c.width !== Math.round(W * z)) { c.width = Math.round(W * z); c.height = Math.round(H * z); } else x.clearRect(0, 0, c.width, c.height);
    if (!line.current) return;
    x.save(); x.scale(z, z); x.lineCap = x.lineJoin = 'round'; x.lineWidth = wide * k; x.strokeStyle = add ? '#ffffff' : '#e5482d'; x.globalAlpha = 0.6;
    x.beginPath(); trace(x, line.current, k); x.stroke(); x.restore();
  };
  const lift = () => {
    const l = line.current, way = l && fileWay(p, i, time), [sw, sh] = sourceSize(p, i);
    line.current = null;
    if (l && way) {
      // as wide in the file as it looks here
      const [ax, ay] = way.to(l[0], l[1]), [bx, by] = way.to(l[0] + 1, l[1]), pts: number[] = [];
      for (let n = 0; n < l.length; n += 2) pts.push(...way.to(l[n], l[n + 1]).map((v) => +v.toFixed(4)));
      const s: CutStroke = { ...(add && { add }), w: +((wide * Math.hypot((bx - ax) * sw, (by - ay) * sh)) / Math.max(sw, sh)).toFixed(5), p: pts };
      set(i.id, { brush: [...(i.cut!.brush ?? []), s] });
    }
    draw();
  };
  return (
    <>
      <canvas class="paint" ref={cv}
        onPointerDown={(e) => { if (e.isPrimary === false) return; e.stopPropagation(); thePlayer()?.pause(); cv.current!.setPointerCapture(e.pointerId); line.current = at(e); draw(); }}
        onPointerMove={(e) => { const l = line.current; if (!l || !cv.current!.hasPointerCapture(e.pointerId)) return; e.stopPropagation(); for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const [x, y] = at(q), n = l.length; if (Math.hypot(x - l[n - 2], y - l[n - 1]) * k > 2) l.push(x, y); } draw(); }}
        onPointerUp={(e) => { e.stopPropagation(); lift(); }}
        onPointerCancel={() => { line.current = null; draw(); }} />
      <i key={w} class="tipring" style={{ width: wide * k, height: wide * k }} />
    </>
  );
}

/** Tells over the picture how far the work is, and stops it. */
export function CutPill() {
  const c = cutting.value;
  if (!c) return null;
  const s = c.left === undefined ? '' : ` · ${Math.floor(c.left / 60)}:${String(Math.floor(c.left % 60)).padStart(2, '0')}`;
  return (
    <div class="cutp" role="status">
      <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.500" /><circle cx="10" cy="10" r="7.500" class="p" stroke-dasharray={`${c.share * 47.1} 60`} /></svg>
      <span>{t(asked.value?.has(c.id) ? 'cut_look' : 'cutting')}</span><b>{Math.round(c.share * 100)}%{s}</b>
      <button type="button" class="ib" aria-label={t('stop')} onClick={stopCutting}><Icon n="close" s={15} w={2.2} /></button>
    </div>
  );
}
/** The same along the bottom of the clip on the timeline. */
export function CutBar({ id }: { id: Id }) { const c = cutting.value; return c?.id === id ? <i class="cutb" style={{ width: `${c.share * 100}%` }} /> : null; }
