/** Timeline: native scrolling under a fixed line in the middle, pinch to zoom, drag to trim, hold to move. */
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { clamp, duration, srcTime, timeOf, transDur, type AnyItem, type AudioItem, type Id, type MediaItem, type Project } from '@/engine/model';
import { find, groupOf, keyTimes, members, move, moveAll, moveKey, patch, reorder, trim, valueAt, type Group } from '@/engine/ops';
import { assetOf, bitmapOf, builtinSounds, stripOf, stripVersion } from '@/engine/media/assets';
import { pcmNow, pcmVersion, repeats } from '@/engine/audio/pcm';
import { filterById, fxById, sceneById, stickerById } from '@/data';
import { haptic, isIOS } from '@/platform';
import { Icon } from './icons';
import { nameOf, t } from './i18n';
import { adding, chooseMany, chooseNone, dragging, edit, follow, multi, now, openText, panel, pps, prefs, project, revert, say, seal, sel, thePlayer } from './state';
import { drawThumb, repaint, StickerThumb } from './thumbs';
import { addMediaFlow, addText, muteMain } from './actions';
import { toggleChosen } from './arrange';
import { clock } from './clock';
import { Motion, Signs, signsSaid, waves } from './signs';
import { stays } from './widgets';
import { CutBar } from './panels/cutout';

const H: Record<'main' | Group, number> = { main: 54, over: 42, text: 30, fx: 30, audio: 38 };
const GAP = 5, RULER = 22;
/** Part of the timeline worth drawing, in content pixels. */
const win = signal<[number, number]>([0, 2000]);
const width = signal(360);
const drag = signal<ReadonlySet<Id> | null>(null);
const lift = signal<{ id: Id; index: number; x: number } | null>(null);
let blockScroll = false;
/** When the last drag ended: a mouse release also counts as a click on whatever lies under it. */
let dragged = 0;

export { clock };

/* ------------------------------------------------------------------ rows */

interface Row { g: Group; lane: number; y: number; h: number }
/** Empty rows stand in for text and sound that are not there yet, as places to tap. */
function rows(p: Project): { list: Row[]; empty: Row[]; main: number; height: number } {
  let y = RULER + H.main + GAP * 2;
  const list: Row[] = [], empty: Row[] = [];
  for (const g of ['over', 'text', 'fx', 'audio'] as Group[]) {
    const items = g === 'audio' ? p.audio : p.layers.filter((l) => groupOf(l) === g);
    const n = items.reduce((m, i) => Math.max(m, i.lane + 1), 0);
    for (let lane = 0; lane < n; lane++) { list.push({ g, lane, y, h: H[g] }); y += H[g] + GAP; }
    if (!n && p.main.length && (g === 'text' || g === 'audio')) { empty.push({ g, lane: 0, y, h: 32 }); y += 32 + GAP; }
  }
  return { list, empty, main: RULER + GAP, height: y };
}

export function Timeline() {
  const p = project.value!, sc = useRef<HTMLDivElement>(null), auto = useRef(0), slid = useRef(-Infinity), k = pps.value, pl = thePlayer();
  const total = duration(p), { list, empty, main, height } = rows(p), sound = p.main.filter((m) => assetOf(m.asset)?.audio), pad = width.value / 2;

  // a scroll can still arrive when the editor has just been closed
  const see = () => { const el = sc.current; if (!el) return; const [a, b] = win.peek(), x = el.scrollLeft, W = el.clientWidth; if (x < a + W * 0.4 || x + W > b - W * 0.4 || b - a > W * 4.5) win.value = [x - W, x + W * 2]; };
  const go = (x: number) => { const el = sc.current; if (!el) return; el.scrollLeft = x; auto.current = el.scrollLeft; see(); };

  useLayoutEffect(() => {
    const el = sc.current!;
    const ro = new ResizeObserver(() => { width.value = el.clientWidth; win.value = [-9999, -9998]; go(now() * pps.peek()); });
    ro.observe(el);
    width.value = el.clientWidth;
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => { if (follow.peek()) go(now() * k); else see(); }, [k, total, width.value]);
  useEffect(() => pl?.time.subscribe((time) => { const el = sc.current; if (!el || !follow.peek()) return; const x = time * pps.peek(); if (Math.abs(el.scrollLeft - x) > 0.9) go(x); }), [pl]);

  // a finger that lets go leaves the timeline where it slid to, and the player may have been at its new place before: then nobody hears of that
  useEffect(() => follow.subscribe((on) => { if (on) go(now() * pps.peek()); }), []);

  // beside a finger that taps "play" an iPhone lets the timeline glide on after a flick. Where there is nothing to scroll for a moment, that ends: for some pictures, or the phone never knows of it
  useEffect(() => pl?.playing.subscribe((on) => { const el = sc.current; if (!on || !el || !isIOS || performance.now() - slid.current > 250) return; el.style.overflow = 'hidden'; stays(50, () => { el.style.overflow = ''; }); }), [pl]);

  // two fingers zoom around the line; the browser must not scroll or zoom the page meanwhile. A thumb that rests on the picture is no reason to let go of a handle
  useEffect(() => {
    const el = sc.current!, all = el.parentElement!; // with the big plus button, which lies over the row of clips where a finger comes from to zoom out
    let d0 = 0, k0 = 0, at = 0, turned = -Infinity;
    const gap = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    const keep = (e: Event) => { if (e.cancelable) e.preventDefault(); }; // a second finger may come when the browser has begun to scroll with the first one: that it does to the end
    const start = (e: TouchEvent) => { if (e.touches.length < 3) d0 = 0; if (e.touches.length === 2) { keep(e); if ([0, 1].every((n) => all.contains(e.touches[n].target as Node))) callOff?.(e.timeStamp); if (blockScroll || callOff) return; d0 = gap(e); k0 = pps.peek(); at = now(); pl?.pause(); } };
    const mv = (e: TouchEvent) => { if (pl?.playing.peek() && el.contains(e.target as Node)) pl.pause(); if (blockScroll) keep(e); if (d0 && e.touches.length === 2) { keep(e); zoom((k0 * gap(e)) / d0, at); } };
    const end = (e: TouchEvent) => { if (e.touches.length < 2) d0 = 0; };
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(pps.peek() * Math.exp(-e.deltaY * 0.01), now()); return; }
      const down = !e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX), along = !down || el.scrollHeight <= el.clientHeight + 2, on = e.timeStamp - turned < 150;
      if (along) { turned = e.timeStamp; if (!on) pl?.pause(); } // what a touchpad still sends of a flick from before "play" does not stop the film
      if (down && along) { e.preventDefault(); el.scrollLeft += e.deltaY; }
    };
    const stop = (e: Event) => e.preventDefault();
    all.addEventListener('touchstart', start, { passive: false }); all.addEventListener('touchmove', mv, { passive: false }); all.addEventListener('touchend', end); el.addEventListener('wheel', wheel, { passive: false }); all.addEventListener('gesturestart', stop);
    return () => { all.removeEventListener('touchstart', start); all.removeEventListener('touchmove', mv); all.removeEventListener('touchend', end); el.removeEventListener('wheel', wheel); all.removeEventListener('gesturestart', stop); };
  }, [pl]);

  const scrolled = () => {
    const el = sc.current;
    see();
    if (!el || !follow.peek() || Math.abs(el.scrollLeft - auto.current) < 1.1) return;
    // "play" was tapped while the timeline still glided after a flick: from then on it goes with the film. A finger on it, or a wheel, has stopped the film before it comes to this
    if (pl?.playing.peek()) return go(now() * pps.peek());
    auto.current = el.scrollLeft; slid.current = performance.now();
    pl?.seek(el.scrollLeft / pps.peek());
  };
  const ctx: Ctx = { sc, pad, k, p };
  // One list for all rows. With a list for every row, an item that a finger carries into another one would get a new element there, and nobody would hear of the finger any more.
  const laid = [...p.layers, ...p.audio].map((x) => { const r = list.find((q) => q.g === groupOf(x) && q.lane === x.lane); return r && <Item key={x.id} i={x} y={r.y} h={r.h} c={ctx} />; });
  return (
    <div class="tl">
      {/* what a finger dragged may have slid away from under it: the tap that the browser makes of its end is for nothing that lies there now */}
      <div class="tl-s" ref={sc} onScroll={scrolled} onPointerDown={() => { if (pl?.playing.peek()) pl.pause(); }} onClickCapture={(e) => { if (performance.now() - dragged < 150) e.stopPropagation(); }} onClick={(e) => { if (!adding.peek() && !(e.target as HTMLElement).closest('.it,.tr,button')) { chooseNone(); if (panel.peek()) panel.value = null; } }}>
        <div class="tl-c" style={{ width: Math.max(total * k + pad * 2, least.value), height: Math.max(height + 6, 40) }}>
          <Ruler k={k} pad={pad} total={total} p={p} />
          {!p.main.length && total === 0 && <button type="button" class="tl-e" style={{ left: pad + 10, top: main, height: H.main }} onClick={() => addMediaFlow()}><Icon n="plus" s={18} />{t('start_here')}</button>}
          <div class="tl-m" style={{ top: main, height: H.main, left: pad }}>{p.main.map((c) => <Item key={c.id} i={c} y={0} h={H.main} c={ctx} main />)}</div>
          {p.main.slice(0, -1).map((c, i) => { const d = transDur(c, p.main[i + 1]); return <button type="button" key={'t' + c.id} class={`tr ${c.trans ? 'on' : ''}`} aria-label={`${t('transition')} ${clock(c.start + c.dur)}`} style={{ left: pad + (c.start + c.dur - d / 2) * k, top: main + H.main / 2 }} onClick={() => { sel.value = c.id; panel.value = { id: 'trans' }; }}><i /></button>; })}
          {laid}
          {!!sound.length && <button type="button" class={`mall ${sound.every((m) => m.muted) ? 'on' : ''}`} style={{ left: pad - 58, top: main, height: H.main }} onClick={muteMain}><Icon n={sound.every((m) => m.muted) ? 'mute' : 'volume'} s={19} />{t(sound.every((m) => m.muted) ? 'sound_off' : 'mute_all')}</button>}
          {!!p.main.length && <button type="button" class="mall" style={{ left: pad - 58 - (sound.length ? 50 : 0), top: main, height: H.main }} onClick={() => { chooseNone(); panel.value = { id: 'cover' }; }}><Icon n="image" s={19} />{t('cover')}</button>}
          {empty.map((r) => <button type="button" key={r.g} class="ghost" style={{ left: pad, top: r.y, height: r.h, width: Math.max(total * k, 150) }} onClick={() => { chooseNone(); if (r.g === 'text') addText(); panel.value = { id: r.g === 'text' ? 'text' : 'sound' }; }}><span><Icon n={r.g === 'text' ? 'text' : 'music'} s={15} />{t(r.g === 'text' ? 'add_text' : 'add_sound')}</span></button>)}
          {total > 0 && <Beats p={p} k={k} pad={pad} top={RULER} h={H.main + GAP} />}
        </div>
      </div>
      <i class="head" />
      <MainAdd />
      {lift.value && <Lift p={p} />}
    </div>
  );
}
export function zoom(v: number, at = now()) { v = clamp(v, 4, 600); if (v === pps.peek()) return; pps.value = v; void at; }

function Ruler({ k, pad, total, p }: { k: number; pad: number; total: number; p: Project }) {
  const [a, b] = win.value;
  const step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((s) => s * k >= 58) ?? 1200;
  const out = [];
  for (let s = Math.max(0, Math.floor((a - pad) / k / step)) * step; s <= total + step && s * k + pad < b; s += step) out.push(<span key={s.toFixed(2)} style={{ left: pad + s * k }}>{step < 1 ? `${+s.toFixed(1)}s` : clock(s)}</span>);
  return <div class="ruler" style={{ height: RULER, backgroundPositionX: pad, backgroundSize: `${(step * k) / 4}px 5px` }}>{out}{p.markers?.map((m) => <Flag key={m.t} m={m} x={pad + m.t * k} />)}</div>;
}

/** A marker: tap to go there, tap again to change it. */
function Flag({ m, x }: { m: { t: number; c: string; name?: string }; x: number }) {
  return <button type="button" class="mkr" aria-label={`${t('marker')} ${clock(m.t)}`} style={{ left: x, color: m.c }} onClick={(e) => { e.stopPropagation(); const pl = thePlayer(); if (pl && Math.abs(now() - m.t) > 0.03) pl.seek(m.t + 1e-4); else { chooseNone(); panel.value = { id: 'markers' }; } }}><i />{m.name && <span dir="auto">{m.name}</span>}</button>;
}

/** Beat marks of the music, drawn across the clips so cuts can be lined up. */
function Beats({ p, k, pad, top, h }: { p: Project; k: number; pad: number; top: number; h: number }) {
  const [a, b] = win.value;
  return <>{p.audio.flatMap((x) => (x.beats ?? []).map((s) => x.start + timeOf(x, s)).filter((s) => s >= x.start && s <= x.start + x.dur && pad + s * k > a && pad + s * k < b).map((s) => <i key={x.id + s.toFixed(3)} class="bt" style={{ left: pad + s * k, top, height: h }} />))}</>;
}

/* ------------------------------------------------------------------ items */

interface Ctx { sc: { current: HTMLDivElement | null }; pad: number; k: number; p: Project }

/** Times worth sticking to while dragging these. */
function targets(p: Project, mine: ReadonlySet<Id>): number[] {
  const out = [0, now(), ...(p.markers ?? []).map((m) => m.t)];
  for (const c of [...p.main, ...p.layers, ...p.audio]) if (!mine.has(c.id)) out.push(c.start, c.start + c.dur);
  for (const a of p.audio) for (const s of a.beats ?? []) out.push(a.start + timeOf(a, s));
  return out;
}
/** The nearest of these times to stick to, if one is near enough. */
function near(v: number, to: number[], k: number): number | undefined {
  let best: number | undefined, d = prefs.peek().snap ? 9 / k : 0;
  for (const x of to) if (Math.abs(x - v) < d) { d = Math.abs(x - v); best = x; }
  return best;
}
let stuck: number | undefined;
/** The phone ticks once when something begins to stick. */
const notch = (at: number | undefined) => { if (at !== undefined && at !== stuck) haptic(8); stuck = at; };
function stick(v: number, to: number[], k: number): number { const at = near(v, to, k); notch(at); return at ?? v; }

/** The timeline does not become narrower than this while something in it is dragged: the browser would move it, and what is dragged would not stay under the finger. */
const least = signal(0);
/** Calls off what a finger drags, because another one has come to zoom with it: what it did until then was not meant. One that is well on its way goes on. */
let callOff: ((at: number) => void) | null = null;
/** How a finger ends: it is lifted, the browser takes it for something else, or what it holds has left the page. After that nobody hears of it any more. */
const ENDS = ['pointerup', 'pointercancel', 'lostpointercapture'] as const;
/**
 * Runs `f` with the finger's travel, and scrolls the timeline when the finger nears an edge. It is over at the latest when the project is closed: what `f` makes of the one that it
 * began in must not take the place of another. `done` hears whether it was called `off`.
 */
function track(e: PointerEvent, sc: HTMLElement, f: (dx: number, dy: number) => void, done: (off: boolean) => void, slide = true) {
  const x0 = e.clientX, y0 = e.clientY, id = e.pointerId, base = project.peek(), gone = () => !sc.isConnected || project.peek()?.id !== base?.id;
  const EDGE = 44, sides = () => { const b = sc.getBoundingClientRect(); return [x - b.left, b.right - x]; };
  let x = x0, y = y0, raf = 0, own = 0, off = false; // `own`: what was scrolled here, and by nobody else
  // What is taken near an edge goes nowhere by itself: the finger has to go on towards that edge, or away from it and back
  let [l, r] = sides().map((d) => Math.min(EDGE, d - 4));
  least.value = sc.scrollWidth; dragging.value = true;
  const run = () => {
    if (gone()) return up();
    const [dl, dr] = sides();
    if (dl > EDGE) l = EDGE;
    if (dr > EDGE) r = EDGE;
    const v = !slide ? 0 : dl < l ? ((dl - l) * EDGE) / Math.max(l, 8) : dr < r ? ((r - dr) * EDGE) / Math.max(r, 8) : 0;
    if (v) { const was = sc.scrollLeft; sc.scrollLeft += v * 0.22; own += sc.scrollLeft - was; f(x - x0 + own, y - y0); }
    raf = requestAnimationFrame(run);
  };
  raf = requestAnimationFrame(run);
  const mv = (m: PointerEvent) => { if (m.pointerId !== id) return; if (gone()) return up(); x = m.clientX; y = m.clientY; f(x - x0 + own, y - y0); };
  const back = () => { off = true; if (project.peek() !== base) revert(); };
  const up = (m?: PointerEvent) => {
    if (m && m.pointerId !== id) return;
    // the phone took the finger for a gesture of its own, such as the one from the edge of the screen that goes back: what it did here until then was not meant
    if (m?.type === 'pointercancel' && m.timeStamp - e.timeStamp < 300) back();
    callOff = null; dragging.value = false; cancelAnimationFrame(raf); window.removeEventListener('pointermove', mv); for (const n of ENDS) window.removeEventListener(n, up);
    dragged = performance.now(); done(off); least.value = 0;
  };
  window.addEventListener('pointermove', mv); for (const n of ENDS) window.addEventListener(n, up);
  callOff = (at) => { if (blockScroll && Math.hypot(x - x0 + own, y - y0) > 4 && at - e.timeStamp > 200) return; back(); up(); };
}
/** An item as it is now, if it is still there. */
const still = (id: Id) => { const p = project.peek(); return p && find(p, id)?.item; };

function Item({ i, y, h, c, main }: { i: AnyItem; y: number; h: number; c: Ctx; main?: boolean }) {
  const on = sel.value === i.id, many = !!multi.value?.has(i.id), moving = !!drag.value?.has(i.id), { k, pad } = c;
  const x = (main ? 0 : pad) + i.start * k, w = Math.max(3, i.dur * k), [a, b] = win.value;
  const hold = useRef(() => {}), held = useRef(false);
  if (pad + i.start * k > b + 200 || pad + (i.start + i.dur) * k < a - 200) return null;

  const pick = (e: MouseEvent) => {
    e.stopPropagation();
    if (held.current) { held.current = false; return; }
    if (adding.peek()) return toggleChosen(i.id);
    if (on) { if (i.kind === 'text' && !i.lock) openText(); else if (!panel.peek()) sel.value = null; return; }
    // the first tap takes the whole group, the next one the item itself
    const g = i.group && !many ? members(project.peek()!, [i.id]) : [];
    if (g.length > 1) chooseMany(g); else sel.value = i.id;
    if (panel.peek()) panel.value = null;
    const pl = thePlayer(), t0 = now();
    if (pl && (t0 < i.start - 0.01 || t0 > i.start + i.dur)) pl.seek(t0 < i.start ? i.start + 0.01 : i.start + i.dur - 0.03);
  };
  const press = (e: PointerEvent) => {
    // two fingers zoom, also when they rest for a moment first: the second one lifts nothing, and the first one not any more
    if (e.button > 0 || !e.isPrimary || (e.target as HTMLElement).closest('.h')) return;
    held.current = false;
    const x0 = e.clientX, y0 = e.clientY;
    const cancel = () => { hold.current(); window.removeEventListener('pointermove', far); window.removeEventListener('pointerdown', cancel, true); for (const n of ENDS) window.removeEventListener(n, cancel); };
    const far = (m: PointerEvent) => { if (Math.hypot(m.clientX - x0, m.clientY - y0) > 7) { if (e.pointerType === 'mouse' && !held.current) { cancel(); begin(m); } else cancel(); } };
    const begin = (m: PointerEvent) => {
      held.current = true;
      if (i.lock) return say('is_locked');
      blockScroll = true; haptic(18); thePlayer()?.pause();
      const set = multi.peek(), ids = set?.has(i.id) ? [...set] : members(project.peek()!, [i.id]);
      if (!set?.has(i.id)) { adding.value = false; chooseMany(ids); }
      if (main) liftClip(m); else moveItem(m, ids);
    };
    window.addEventListener('pointermove', far); window.addEventListener('pointerdown', cancel, true); for (const n of ENDS) window.addEventListener(n, cancel);
    hold.current = stays(280, () => { cancel(); if (still(i.id)) begin(e); });
  };
  const moveItem = (e: PointerEvent, all: Id[]) => {
    const base = project.peek()!, ids = all.filter((id) => !find(base, id)?.item.lock), mine = new Set(ids), to = targets(base, mine), row = h + GAP;
    drag.value = mine;
    follow.value = false;
    track(e, c.sc.current!, (dx, dy) => {
      // its beginning sticks, or else its end
      const want = i.start + dx / k, l = near(want, to, k), r = l === undefined ? near(want + i.dur, to, k) : undefined, s = Math.max(0, l ?? (r !== undefined ? r - i.dur : want));
      notch(l ?? r);
      if (ids.length > 1) return edit(Math.abs(s - i.start) < 1e-6 ? base : moveAll(base, ids, s - i.start), 'move');
      const most = (base[i.kind === 'audio' ? 'audio' : 'layers'] as AnyItem[]).filter((q) => groupOf(q) === groupOf(i)).reduce((m, q) => Math.max(m, q.lane), 0);
      edit(move(base, i.id, s, clamp(i.lane + Math.round(dy / row), 0, most + 1)), 'move');
    }, () => finish());
  };
  const finish = (at?: number) => {
    drag.value = null; blockScroll = false; seal();
    const el = c.sc.current;
    // the player goes where the timeline is, and not the other way round
    if (el) thePlayer()?.seek(at ?? el.scrollLeft / pps.peek());
    follow.value = true;
    setTimeout(() => { held.current = false; }, 60);
  };
  const liftClip = (e: PointerEvent) => {
    const base = project.peek()!, from = base.main.findIndex((q) => q.id === i.id), box = c.sc.current!.getBoundingClientRect();
    let moved = false; // a finger that only trembles leaves the clip where it is, wherever that lies in the row of small pictures
    lift.value = { id: i.id, index: from, x: e.clientX - box.left };
    track(e, c.sc.current!, (dx) => {
      moved ||= Math.abs(dx) > 10;
      const x = e.clientX - box.left + dx, index = moved ? liftRow(base.main.length, x, width.peek()).index : from;
      if (index !== lift.peek()!.index) haptic(8);
      lift.value = { id: i.id, index, x };
    }, (off) => {
      const to = off ? from : lift.peek()!.index;
      lift.value = null; blockScroll = false;
      if (to !== from) { edit((q) => reorder(q, i.id, to)); const n = still(i.id); if (n) thePlayer()?.seek(n.start + 0.01); }
      setTimeout(() => { held.current = false; }, 60);
    }, false);
  };
  const edge = (side: 'l' | 'r') => (e: PointerEvent) => {
    e.stopPropagation(); e.preventDefault();
    if (callOff && !e.isPrimary) return; // the first finger drags already
    const base = project.peek()!, el = c.sc.current!, from = side === 'l' ? i.start : i.start + i.dur, to = targets(base, new Set([i.id])), s0 = el.scrollLeft, pl = thePlayer();
    follow.value = false; blockScroll = true; pl?.pause(); haptic(8);
    // trimming the front of a main clip pulls the rest along, so the view slides to keep the finger on the edge
    const slide = main && side === 'l';
    track(e, el, (dx) => {
      const want = stick(from + dx / k, to, k);
      const n = trim(base, i.id, side, want), it = find(n, i.id)!.item;
      edit(n, 'trim:' + i.id + side);
      if (slide) { el.scrollLeft = s0 - (i.dur - it.dur) * k; }
      pl?.seek(side === 'l' ? it.start + 0.001 : it.start + it.dur - 0.5 / base.fps);
    }, (off) => { if (off) el.scrollLeft = s0; const n = !off && slide && still(i.id); finish(n ? n.start + 0.001 : undefined); }, !slide);
  };
  // Its body is what a screen reader finds and names. It must not take the focus (`tabIndex`): a phone gives a finger to the nearest thing that does, and the handles and keyframes would hardly get one
  return (
    <div class={`it k-${i.kind} ${main ? 'm' : ''} ${on || many ? 'on' : ''} ${moving ? 'mv' : ''} ${w < 26 ? 'thin' : ''} ${i.off ? 'off' : ''}`} style={{ left: x, top: y, width: w, height: h }} onClick={pick} onPointerDown={press} onContextMenu={(e) => e.preventDefault()}>
      <div class={`it-b ${waves(i) ? 'wv' : ''}`} role="button" aria-pressed={on || many} aria-label={spoken(i, main)}><Body i={i} w={w} h={h} x={pad + i.start * k} /><Motion i={i} w={w} k={k} a={a - pad - i.start * k} b={b - pad - i.start * k} keys={!on} />{i.kind === 'media' && <CutBar id={i.id} />}</div>
      {(i.off || i.lock || i.group) && <span class="st">{i.group && <Icon n="group" s={12} />}{i.lock && <Icon n="lock" s={12} />}{i.off && <Icon n="eyeoff" s={12} />}</span>}
      {on && !lift.value && !i.lock && <><i class="h l" onPointerDown={edge('l')} /><i class="h r" onPointerDown={edge('r')} /><Keys i={i} c={c} /></>}
      {on && <span class="len">{i.dur.toFixed(1)}s</span>}
      {many && adding.value && <b class="ck"><Icon n="check" s={13} w={3} /></b>}
    </div>
  );
}

const MainAdd = () => (panel.value ? null : <button type="button" class="plus" aria-label={t('add_clip')} onClick={() => addMediaFlow('main')}><Icon n="plus" s={24} w={2} /></button>);

/** Keyframes: tap to go to one, drag to change when it happens. */
function Keys({ i, c }: { i: AnyItem; c: Ctx }) {
  const { k } = c, times = 'kf' in i && i.kf ? keyTimes(i).filter((x) => x >= -0.01 && x <= i.dur + 0.01) : [];
  const grab = (x: number) => (e: PointerEvent) => {
    e.stopPropagation();
    if (callOff && !e.isPrimary) return;
    const base = project.peek()!;
    let moved = false;
    track(e, c.sc.current!, (dx) => {
      if (!moved) { if (Math.abs(dx) < 5) return; moved = true; blockScroll = true; follow.value = false; thePlayer()?.pause(); haptic(10); }
      edit(patch(base, i.id, (q) => moveKey(q, x, clamp(stick(i.start + x + dx / k, [now(), ...(base.markers ?? []).map((m) => m.t)], k) - i.start, 0, i.dur))), 'key:' + i.id);
    }, (off) => { if (!moved) { if (!off) thePlayer()?.seek(i.start + x + 1e-4); return; } blockScroll = false; follow.value = true; seal(); }, false);
  };
  // told apart by their order: the one being dragged changes its time
  return <>{times.map((x, n) => <button type="button" key={n} class="kf" aria-label={t('keyframe')} style={{ left: x * k }} onPointerDown={grab(x)} onClick={(e) => e.stopPropagation()} />)}</>;
}

/* ------------------------------------------------------------------ what an item looks like */

/** What is written on an item. A clip has only pictures on it: for that one, what kind they are. */
function called(i: AnyItem): string {
  switch (i.kind) {
    case 'media': { const s = i.asset.startsWith('scene:') && sceneById(i.asset.slice(6).split('?')[0]); return i.sub ? t(i.sub.collage ? 'split_screen' : 'in_combined') : s ? nameOf(s) : t(i.asset.startsWith('color:') ? 'color' : assetOf(i.asset)?.kind === 'video' ? 'as_video' : 'as_photo'); }
    case 'text': return i.text.replace(/\n/g, ' ');
    case 'sticker': return i.art ? t('draw') : nameOf(stickerById(i.sticker) ?? { name: '' });
    case 'fx': return nameOf(fxById(i.fx.id) ?? { name: '' });
    case 'adjust': return i.filter ? nameOf(filterById(i.filter.id) ?? { name: '' }) : t('adjust');
    case 'audio': return nameOf(builtinSounds.get(i.asset) ?? { name: i.name });
  }
}
const KINDS = { media: 'overlay', text: 'text', sticker: 'sticker', fx: 'effects', adjust: 'adjust', audio: 'sound' } as const;
/** The same for somebody who hears the screen instead of seeing it, with what others see from its row, its icon, its place and its signs. */
export const spoken = (i: AnyItem, main?: boolean) => [[main ? '' : t(KINDS[i.kind]), called(i)].filter((x, n, l) => x && l.indexOf(x) === n).join(': '), t('at_for').replace('{at}', clock(i.start)).replace('{n}', i.dur.toFixed(1)), ...signsSaid(i)].join(', ');

function Body({ i, w, h, x }: { i: AnyItem; w: number; h: number; x: number }) {
  const more = i.kind !== 'media' && <Signs i={i} room={w - 64} />; // some of the name stays
  switch (i.kind) {
    case 'media': return <><Film i={i} w={w} h={h} x={x} /><span class="tag"><Signs i={i} room={w - 12} /></span></>;
    case 'text': return <span class="cap"><Icon n="text" s={14} />{more}<bdi>{called(i)}</bdi></span>;
    case 'sticker': return <span class="cap">{i.art ? <Icon n="brush" s={14} /> : <StickerThumb id={i.sticker} s={24} text={i.text} color={i.color} />}{more}{called(i)}</span>;
    case 'fx': return <span class="cap"><Icon n="fx" s={14} />{more}{called(i)}</span>;
    case 'adjust': return <span class="cap"><Icon n={i.filter ? 'filter' : 'adjust'} s={14} />{more}{called(i)}</span>;
    case 'audio': return <><Wave i={i} w={w} h={h} x={x} /><span class="cap">{i.asset.startsWith('sfx:') ? null : <Icon n="music" s={13} />}{more}<bdi>{called(i)}</bdi></span></>;
  }
}

/** Canvas covering only the visible part of a long item. */
function useStrip(w: number, h: number, x: number, draw: (c: CanvasRenderingContext2D, from: number, to: number) => void, deps: unknown[]) {
  const ref = useRef<HTMLCanvasElement>(null), [a, b] = win.value;
  const from = Math.max(0, Math.min(w, Math.floor(a - x))), to = Math.max(from, Math.min(w, Math.ceil(b - x)));
  useEffect(() => {
    const cv = ref.current;
    if (!cv || to - from < 1) return;
    const r = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.min(8192, Math.ceil((to - from) * r)); cv.height = Math.ceil(h * r);
    const c = cv.getContext('2d')!;
    c.scale(cv.width / (to - from), r);
    c.translate(-from, 0);
    draw(c, from, to);
  }, [from, to, h, w, repaint.value, ...deps]);
  return <canvas key={repaint.value} ref={ref} style={{ left: from, width: Math.max(0, to - from), height: h }} />;
}

function Film({ i, w, h, x }: { i: MediaItem; w: number; h: number; x: number }) {
  const a = assetOf(i.asset), k = pps.value, v = stripVersion.value;
  return useStrip(w, h, x, (c, from, to) => {
    c.fillStyle = '#34343a'; c.fillRect(from, 0, to - from, h);
    if (i.asset.startsWith('color:')) { c.fillStyle = i.asset.slice(6); c.fillRect(from, 0, to - from, h); return; }
    const cover = (src: CanvasImageSource, sw: number, sh: number, dx: number, dw: number) => { const s = Math.max(dw / sw, h / sh); c.save(); c.beginPath(); c.rect(dx, 0, dw + 0.5, h); c.clip(); c.drawImage(src, dx + dw / 2 - (sw * s) / 2, h / 2 - (sh * s) / 2, sw * s, sh * s); c.restore(); };
    if (a?.kind === 'image') { const b = bitmapOf(i.asset, () => { stripVersion.value++; }, 512), src = b?.src; if (b && src) { const tw = clamp((h * b.w) / b.h, h * 0.6, h * 1.8); for (let q = Math.floor(from / tw); q * tw < to; q++) cover(src, b.w, b.h, q * tw, tw); } return; }
    if (a?.kind === 'scene') { const s = sceneTile(i.asset); if (s) { const tw = h * 0.8; for (let q = Math.floor(from / tw); q * tw < to; q++) cover(s, s.width, s.height, q * tw, tw); } return; }
    if (i.sub) { const tw = clamp((h * i.sub.w) / i.sub.h, h * 0.56, h * 1.7); for (let q = Math.floor(from / tw); q * tw < to; q++) { const f = subTile(i, srcTime(i, clamp(((q + 0.5) * tw) / k, 0, i.dur)), v); if (f) cover(f, f.width, f.height, q * tw, tw); } return; }
    const st = stripOf(i.asset);
    if (!st) return;
    const tw = clamp(h * st.aspect, h * 0.56, h * 1.7);
    for (let q = Math.floor(from / tw); q * tw < to; q++) {
      const n = clamp(Math.floor(srcTime(i, clamp((q + 0.5) * tw / k, 0, i.dur)) / st.step), 0, st.frames.length - 1);
      let f = st.frames[n];
      for (let d = 1; !f && d < 8; d++) f = st.frames[n - d] ?? st.frames[n + d];
      if (f) cover(f, st.aspect, 1, q * tw, tw);
    }
  }, [i.asset, i.in, i.dur, i.speed, i.curve, k, v]);
}

const tiles = new Map<string, HTMLCanvasElement | null>();
let tileMaker: ((asset: string) => HTMLCanvasElement | null) | null = null;
export const setTileMaker = (f: typeof tileMaker) => { tileMaker = f; };
/** Pictures along a combined clip. One that still lacked something is drawn again when more has loaded. */
const subs = new Map<string, { cv: HTMLCanvasElement; ok: boolean; v: number }>();
function subTile(m: MediaItem, at: number, v: number): HTMLCanvasElement | null {
  const sub = m.sub!, t0 = Math.min(Math.round(at * 4) / 4, duration(sub) - 0.02), key = `${m.asset}@${t0.toFixed(2)}`, old = subs.get(key);
  if (old && (old.ok || old.v === v)) return old.cv;
  const cv = old?.cv ?? document.createElement('canvas'), s = 80 / Math.max(sub.w, sub.h);
  if (!old) { cv.width = Math.max(8, Math.round(sub.w * s)); cv.height = Math.max(8, Math.round(sub.h * s)); }
  if (subs.size > 400) subs.clear();
  try { subs.set(key, { cv, ok: drawThumb(sub, Math.max(0, t0), cv), v }); } catch { return null; }
  return cv;
}
repaint.subscribe(() => { tiles.clear(); subs.clear(); });
function sceneTile(asset: string): HTMLCanvasElement | null { if (!tiles.has(asset)) tiles.set(asset, tileMaker?.(asset) ?? null); return tiles.get(asset)!; }

function Wave({ i, w, h, x }: { i: AudioItem; w: number; h: number; x: number }) {
  const v = pcmVersion.value, k = pps.value;
  return useStrip(w, h, x, (c, from, to) => {
    const pcm = pcmNow(i.asset);
    if (!pcm) return;
    const keyed = !!i.kf?.vol?.length;
    c.fillStyle = 'rgba(255,255,255,.5)';
    const mid = h / 2 + 4, amp = h / 2 - 7, bar = 3, N = pcm.peaks.length, end = repeats(i.asset) ? Infinity : N;
    for (let px = Math.floor(from / bar) * bar; px < to; px += bar) {
      const t0 = px / k, a = Math.floor(srcTime(i, t0) * 100), b = Math.max(a + 1, Math.floor(srcTime(i, (px + bar) / k) * 100));
      let m = 0;
      for (let q = a; q < b && q < end; q += Math.max(1, Math.floor((b - a) / 12))) m = Math.max(m, pcm.peaks[q % N]);
      let g = Math.min(1, i.muted ? 0 : keyed ? valueAt(i, 'vol', t0) : i.vol);
      if (i.fadeIn && t0 < i.fadeIn) g *= t0 / i.fadeIn;
      if (i.fadeOut && t0 > i.dur - i.fadeOut) g *= Math.max(0, (i.dur - t0) / i.fadeOut);
      const y = Math.max(0.8, (m / 255) * amp * g);
      c.fillRect(px, mid - y, bar - 1, y * 2);
    }
    if (keyed) { c.strokeStyle = '#f3ece0'; c.lineWidth = 1.5; c.beginPath(); for (let px = from; px <= to; px += 4) c.lineTo(px, h - 3 - clamp(valueAt(i, 'vol', px / k) / 2, 0, 1) * (h - 8)); c.stroke(); }
  }, [i.asset, i.in, i.dur, i.speed, i.curve, i.vol, i.muted, i.fadeIn, i.fadeOut, i.kf, k, v]);
}

/* ------------------------------------------------------------------ changing the order */

/**
 * The row of small pictures of `n` clips on a screen of width `W`: how wide one is, where the first one begins, and over which place a finger at `x` is.
 * Where they do not all fit, the row slides along under the finger, so that both its ends can be reached.
 */
export function liftRow(n: number, x: number, W: number) {
  const tile = clamp((W - 24) / n, 26, 60), more = n * tile - (W - 24), x0 = more > 0 ? 12 - more * clamp((x - 12) / (W - 24), 0, 1) : (W - n * tile) / 2;
  return { tile, x0, index: clamp(Math.floor((x - x0) / tile), 0, n - 1) };
}
function Lift({ p }: { p: Project }) {
  const l = lift.value!, W = width.value, { tile, x0 } = liftRow(p.main.length, l.x, W), from = p.main.findIndex((c) => c.id === l.id);
  const order = p.main.filter((c) => c.id !== l.id);
  if (from < 0) return null; // another project has just been opened
  return (
    <div class="lift">
      <span>{t('reorder_hint')}</span>
      <div class="lift-r" style={{ height: tile, transform: `translateX(${x0}px)` }}>
        {order.map((c, i) => <div key={c.id} class="lt" style={{ width: tile - 4, height: tile - 4, transform: `translateX(${(i >= l.index ? i + 1 : i) * tile}px)` }}><Film i={{ ...c, start: 0 }} w={tile - 4} h={tile - 4} x={win.value[0] + 10} /></div>)}
        <div class="lt up" style={{ width: tile - 4, height: tile - 4, transform: `translateX(${clamp(l.x - tile / 2, 0, W - tile) - x0}px) scale(1.12)` }}><Film i={{ ...p.main[from], start: 0 }} w={tile - 4} h={tile - 4} x={win.value[0] + 10} /></div>
      </div>
    </div>
  );
}
