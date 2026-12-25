/** Shared controls, sized for thumbs. */
import { useSignal } from '@preact/signals';
import type { ComponentChildren, HTMLAttributes } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { clamp } from '@/engine/model';
import { hex, toHex } from '@/engine/color/lut';
import { haptic } from '@/platform';
import { Icon, type IconName } from './icons';
import { catOf, t } from './i18n';
import { ask, busy, closePanel, covered, seal, toast } from './state';
import { pick } from './state';

type Kids = { children?: ComponentChildren };

/** As `ref` of a field that can be typed into as soon as it appears. Written at the field itself it would be a new function at every drawing, which is called each time and brings the keyboard back. */
export const ready = (el: HTMLElement | null) => el?.focus({ preventScroll: true });

export function IconBtn({ n, label, on, off, onClick, s, cls = '' }: { n: IconName; label: string; on?: boolean; off?: boolean; onClick(e: MouseEvent): void; s?: number; cls?: string }) {
  return <button type="button" class={`ib ${on ? 'on' : ''} ${cls}`} aria-label={label} title={label} aria-pressed={on} disabled={off} onClick={onClick}><Icon n={n} s={s} /></button>;
}

/** Drag sideways anywhere on the row: up and down scrolls the panel. Double tap goes back to the starting value. */
export function Slider({ label, value, min, max, step = 1, def = 0, onInput, unit = '', fmt }: { label: string; value: number; min: number; max: number; step?: number; def?: number; onInput(v: number): void; unit?: string; fmt?: (v: number) => string }) {
  const track = useRef<HTMLDivElement>(null);
  const tapAt = useRef(0);
  // the finger on it. It has the slider (`on`) only once it goes sideways, so that a swipe that scrolls changes nothing. A mouse has it at once
  const grip = useRef<{ id: number; x: number; y: number; again: boolean; on: boolean } | null>(null);
  const set = (v: number) => { v = clamp(Math.round(v / step) * step, min, max); v = +v.toFixed(4); if (v !== value) { if (v === def) haptic(6); onInput(v); } };
  const at = (x: number) => { const r = track.current!.getBoundingClientRect(); let v = min + clamp((x - r.left) / r.width, 0, 1) * (max - min); if (Math.abs(v - def) < (max - min) * 0.022 && def > min && def < max) v = def; set(v); };
  const u = (value - min) / (max - min), z = clamp((def - min) / (max - min), 0, 1);
  return (
    <div class="sl" role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
      onKeyDown={(e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key], to = e.key === 'Home' ? min : e.key === 'End' ? max : d && value + d * step * (e.shiftKey ? 10 : 1); if (to !== undefined) { e.preventDefault(); e.stopPropagation(); set(to); } }} onKeyUp={seal}>
      <span class="sl-l">{label}</span>
      <div class="sl-t" ref={track}
        onPointerDown={(e) => {
          // by the clock of the finger: a busy phone tells of two taps at once, or of a quick one late
          const again = e.timeStamp - tapAt.current < 320, on = e.pointerType === 'mouse' && !again;
          tapAt.current = again ? 0 : e.timeStamp;
          grip.current = { id: e.pointerId, x: e.clientX, y: e.clientY, again, on };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          if (on) at(e.clientX);
        }}
        onPointerMove={(e) => {
          const g = grip.current;
          if (g?.id !== e.pointerId) return;
          const dx = Math.abs(e.clientX - g.x);
          if (!g.on && (dx < 6 || dx < Math.abs(e.clientY - g.y))) return;
          g.on = true;
          if (dx) tapAt.current = 0;
          at(e.clientX);
        }}
        onTouchMove={(e) => { if (grip.current?.on && e.cancelable) e.preventDefault(); /* an iPhone would scroll all the same as soon as the finger strays */ }}
        onPointerUp={(e) => { const g = grip.current; if (g?.id !== e.pointerId) return; if (!g.on && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 12) { if (g.again) set(def); else at(e.clientX); } grip.current = null; seal(); }}
        onPointerCancel={() => { grip.current = null; tapAt.current = 0; seal(); }}>
        <i class="sl-r" /><i class="sl-f" style={{ left: `${Math.min(u, z) * 100}%`, width: `${Math.abs(u - z) * 100}%` }} />
        {def > min && def < max && <i class="sl-z" style={{ left: `${z * 100}%` }} />}
        <i class="sl-k" style={{ left: `${u * 100}%` }} />
      </div>
      <span class="sl-v">{fmt ? fmt(value) : `${+value.toFixed(step < 1 ? 2 : 0)}${unit}`}</span>
    </div>
  );
}

/** The colour under a row, into which its ends fade. Over something see-through there is none. */
function ground(e: Element | null): string {
  for (; e; e = e.parentElement) {
    const c = getComputedStyle(e).backgroundColor, solid = +(c.match(/[\d.]+/g)?.[3] ?? 1);
    if (solid === 1) return c;
    if (solid) break;
  }
  return 'transparent';
}
/** A row that scrolls sideways. Its end fades where there is more to see: a shade that sticks there, and no mask. A mask costs a picture of its own for every
 *  frame while the row moves, and Android's simulated phone stands still for good under it.
 *  `show`: when this changes, what is chosen comes into view. `home`: when this changes, the row is back at its beginning. */
export function Strip({ show, home, children, ...rest }: { show?: unknown; home?: unknown } & Kids & HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null), been = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current!, track = el.firstElementChild!, look = () => {
      const a = track.getBoundingClientRect(), b = el.getBoundingClientRect(), more = (a.left < b.left - 2 ? 'l' : '') + (a.right > b.right + 2 ? 'r' : '');
      if (more === (el.dataset.more ?? '')) return;
      if (!el.dataset.more) { // what sticks keeps away from the edge as far as the row's own margin, so that is taken off again
        const s = getComputedStyle(el);
        for (const [k, v] of [['--ground', ground(el)], ['--l', `-${s.paddingLeft}`], ['--r', `-${s.paddingRight}`]]) el.style.setProperty(k, v);
      }
      if (more) el.dataset.more = more; else delete el.dataset.more;
    };
    const size = new ResizeObserver(look);
    size.observe(el); size.observe(track);
    el.addEventListener('scroll', look, { passive: true });
    return () => size.disconnect();
  }, []);
  useLayoutEffect(() => {
    const el = ref.current!, on = show === undefined ? null : el.querySelector('.on');
    if (on) { const a = on.getBoundingClientRect(), b = el.getBoundingClientRect(); el.scrollTo({ left: el.scrollLeft + a.left - b.left - (b.width - a.width) / 2, behavior: been.current ? 'smooth' : 'instant' }); }
  }, [show]);
  useLayoutEffect(() => { if (been.current) ref.current!.scrollTo({ left: 0, behavior: 'instant' }); been.current = true; }, [home]);
  return <div {...rest} ref={ref}><div class="tk">{children}<i class="fd" aria-hidden="true"><b /><b /></i></div></div>;
}

/** Each choice has its value, what it shows, and a spoken name when that is only a picture. */
type Choice<T> = readonly [T, ComponentChildren, string?];
export function Seg<T extends string>({ opts, value, onPick, small }: { opts: readonly Choice<T>[]; value: T | undefined; onPick(v: T): void; small?: boolean }) {
  return <Strip class={`seg ${small ? 'sm' : ''}`} role="tablist" show={value ?? ''}>{opts.map(([v, l, name]) => <button type="button" role="tab" key={v} aria-label={name} aria-selected={v === value} class={v === value ? 'on' : ''} onClick={() => onPick(v)}>{l}</button>)}</Strip>;
}
export function Chips<T extends string>({ opts, value, onPick }: { opts: readonly Choice<T>[]; value: T; onPick(v: T): void }) {
  return <Strip class="chips" show={value}>{opts.map(([v, l, name]) => <button type="button" key={v} class={v === value ? 'on' : ''} aria-label={name} aria-pressed={v === value} onClick={() => onPick(v)}>{l}</button>)}</Strip>;
}
export const cats = (list: readonly (readonly [string, string, string])[]): [string, string][] => list.map((c) => [c[0], catOf(c)]);

export function Toggle({ label, on, onSet, hint }: { label: string; on: boolean; onSet(v: boolean): void; hint?: string }) {
  return <label class="tg"><span>{label}{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" checked={on} onChange={(e) => { haptic(6); onSet(e.currentTarget.checked); }} /><i /></label>;
}

/**
 * Runs `f` once a finger has stayed that long. The answer calls it off, which lifting the finger must do. The clock alone would take a tap for a long press at times:
 * while the app around the page is busy, with an ad that opens for example, the page hears late that the finger has gone. No picture is drawn meanwhile either, so
 * two of those have to come first.
 */
export function stays(ms: number, f: () => void): () => void {
  let frame = 0;
  const clock = window.setTimeout(() => { frame = requestAnimationFrame(() => { frame = requestAnimationFrame(f); }); }, ms);
  return () => { clearTimeout(clock); cancelAnimationFrame(frame); };
}
const HOLD = 480;
/** Press and hold, also where the browser has no such event of its own. The tap that ends it does nothing, neither here nor to what has opened under the finger. */
export function useHold(hold: (() => void) | undefined, tap: () => void) {
  const off = useRef(() => {}), held = useRef(false), from = useRef({ x: 0, y: 0, t: Infinity });
  const end = () => { off.current(); from.current.t = Infinity; }, fire = () => {
    end(); if (held.current) return;
    // for a phone that takes longer to call it a long press, the finger is still a tap when it is lifted: on "Delete", if that is where it was. A key and a screen reader tap without a finger
    const last = (e: MouseEvent) => { done(); if (e.detail) { e.stopPropagation(); e.preventDefault(); } }, done = () => { removeEventListener('click', last, true); removeEventListener('pointerdown', done, true); };
    addEventListener('click', last, true); addEventListener('pointerdown', done, true);
    held.current = true; hold!();
  };
  useEffect(() => end, []);
  const onClick = () => { held.current = false; tap(); };
  if (!hold) return { onClick };
  return {
    onClick,
    onKeyDown: (e: KeyboardEvent) => { if (!e.repeat) held.current = false; }, // the menu key asks for it as often as it is pressed
    onPointerDown: (e: PointerEvent) => { end(); held.current = false; if (e.button === 0) { from.current = { x: e.clientX, y: e.clientY, t: e.timeStamp }; off.current = stays(HOLD, fire); } },
    onPointerMove: (e: PointerEvent) => { if (Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) > 9) end(); },
    // a phone that was busy hears of the finger late, but knows when it came
    onPointerUp: (e: PointerEvent) => { if (e.timeStamp - from.current.t >= HOLD) fire(); else end(); },
    onPointerCancel: end, onPointerLeave: end,
    onContextMenu: (e: MouseEvent) => { e.preventDefault(); fire(); },
  };
}

/** Library cell: picture, name, chosen state. */
/** How a name fits below a narrow tile: `w` is how wide its longest word is, and the style sheet makes the letters smaller for it.
 *  A word that would get too small is broken near its middle instead, never right before its last letter. */
const NAME = 11.5, SMALLEST = 88;
const fitted = new Map<string, { s: string; w: number }>();
let pen: CanvasRenderingContext2D | null = null;
function fitName(name: string): { s: string; w: number } {
  const old = fitted.get(name), font = `500 ${NAME}px "Anek Malayalam"`;
  if (old) return old;
  pen ??= document.createElement('canvas').getContext('2d')!;
  pen.font = font;
  const wide = (x: string) => pen!.measureText(x).width;
  const words = name.split(' ').map((x) => {
    if (wide(x) <= SMALLEST || !Intl.Segmenter) return x;
    const l = [...new Intl.Segmenter('ml').segment(x)].map((g) => g.segment), half = l.map((_, k) => Math.abs(wide(l.slice(0, k).join('')) - wide(x) / 2)), k = half.indexOf(Math.min(...half));
    return `${l.slice(0, k).join('')}\u200b${l.slice(k).join('')}`;
  });
  const f = { s: words.join(' '), w: Math.ceil(Math.max(...words.flatMap((x) => x.split('\u200b')).map(wide))) };
  if (document.fonts.check(font)) fitted.set(name, f);
  return f;
}
export const TileName = ({ name }: { name: string }) => { const f = fitName(name); return <span class="cell-n" style={`--w:${f.w}`}>{f.s}</span>; };

export function Cell({ on, name, onClick, children, cls = '', hold, star }: { on?: boolean; name?: string; onClick(): void; cls?: string; hold?: () => void; star?: boolean } & Kids) {
  return (
    <button type="button" class={`cell ${on ? 'on' : ''} ${cls}`} aria-pressed={on} {...useHold(hold, onClick)}>
      <span class="cell-p">{children}{star && <i class="cell-s"><Icon n="star" s={13} /></i>}</span>{name && <TileName name={name} />}
    </button>
  );
}
export const NoneCell = ({ on, onClick }: { on: boolean; onClick(): void }) => <Cell on={on} name={t('none')} onClick={onClick} cls="none"><Icon n="close" s={20} /></Cell>;

/** A small action at the head of a panel: picture and word, so that the ✓ always has its place beside it. */
export const Act = ({ n, label, off, onClick }: { n: IconName; label: string; off?: boolean; onClick(): void }) => <button type="button" class="sa" disabled={off} onClick={onClick}><Icon n={n} s={19} /><span>{label}</span></button>;

/** Panel frame over the timeline. Tabs stand where the title would be. With `own` they get a line of their own below it: for many tabs next to many actions. */
export function Sheet({ title, children, onReset, onAll, allOff, tall, tabs, extra, own }: { title: string; onReset?: () => void; onAll?: () => void; allOff?: boolean; tall?: boolean; tabs?: ComponentChildren; extra?: ComponentChildren; own?: boolean } & Kids) {
  return (
    <section class={`sheet ${tall ? 'tall' : ''}`} aria-label={title}>
      <header class={own ? 'own' : ''}>
        {(!tabs || own) && <h2>{title}</h2>}
        {tabs && <div class="sheet-t">{tabs}</div>}
        <span class="sp" />
        {extra}
        {onReset && <Act n="reset" label={t('reset')} onClick={onReset} />}
        {onAll && <Act n="toall" label={t('apply_all')} off={allOff} onClick={onAll} />}
        <button type="button" class="ib ok" aria-label={t('done')} onClick={() => { seal(); void closePanel(); }}><Icon n="check" s={22} w={2.2} /></button>
      </header>
      <div class="sheet-b">{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------ colour */

export const SWATCHES = ['#ffffff', '#000000', '#e5482d', '#ff8a00', '#ffd23f', '#b7d84b', '#2fa36b', '#1fb6b0', '#3aa0ff', '#2c4bd8', '#8a4fff', '#e05ad0', '#ff6f91', '#8d5a34', '#c9a227', '#9aa0a6'];

export function rgb2hsv(r: number, g: number, b: number): [number, number, number] {
  const m = Math.max(r, g, b), d = m - Math.min(r, g, b);
  const h = d === 0 ? 0 : m === r ? ((g - b) / d + 6) % 6 : m === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, m ? d / m : 0, m];
}
export function hsv2rgb(h: number, s: number, v: number): [number, number, number] {
  const f = (n: number) => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5), f(3), f(1)];
}

export function ColorRow({ value, onPick, alpha, none }: { value: string | undefined; onPick(c: string): void; alpha?: boolean; none?: () => void }) {
  const open = useSignal(false);
  const base = (value ?? '#ffffff').slice(0, 7), a = value && value.length > 7 ? value.slice(7) : '';
  const give = (c: string) => onPick(c + (alpha ? a : ''));
  return (
    <div class="cr">
      <Strip class="cr-r">
        {none && <button type="button" class={`sw no ${value ? '' : 'on'}`} aria-label={t('none')} onClick={none}><Icon n="close" s={16} /></button>}
        <button type="button" class={`sw any ${open.value ? 'on' : ''}`} aria-label={t('custom')} onClick={() => { open.value = !open.value; }}><i style={{ background: base }} /></button>
        <button type="button" class="sw no" aria-label={t('pick_color')} onClick={() => { pick.value = { give: (c) => give(c) }; }}><Icon n="chroma" s={17} /></button>
        {SWATCHES.map((c) => <button type="button" key={c} class={`sw ${value && base.toLowerCase() === c ? 'on' : ''}`} style={{ background: c }} aria-label={c} onClick={() => { give(c); seal(); }} />)}
      </Strip>
      {open.value && <Picker value={base} onPick={give} />}
    </div>
  );
}

function Picker({ value, onPick }: { value: string; onPick(c: string): void }) {
  const [hsv, set] = useState(() => rgb2hsv(...hex(value)));
  const mine = useRef(value);
  useLayoutEffect(() => { if (value !== mine.current) { mine.current = value; set(rgb2hsv(...hex(value))); } }, [value]);
  const put = (n: [number, number, number]) => { set(n); const c = toHex(hsv2rgb(...n)); mine.current = c; onPick(c); };
  const drag = (f: (x: number, y: number) => void) => ({
    onPointerDown: (e: PointerEvent) => { const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId); go(el, e); },
    onPointerMove: (e: PointerEvent) => { const el = e.currentTarget as HTMLElement; if (el.hasPointerCapture(e.pointerId)) go(el, e); },
    onPointerUp: seal,
    _: f,
  });
  const go = (el: HTMLElement, e: PointerEvent) => { const r = el.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width, 0, 1), y = clamp((e.clientY - r.top) / r.height, 0, 1); if (el.dataset.k === 'h') put([Math.min(0.999, x), hsv[1], hsv[2]]); else put([hsv[0], x, 1 - y]); };
  const { _, ...h } = drag(() => {});
  return (
    <div class="pk">
      <div class="pk-s" data-k="s" {...h} style={{ background: `linear-gradient(#0000,#000),linear-gradient(90deg,#fff,${toHex(hsv2rgb(hsv[0], 1, 1))})` }}><i style={{ left: `${hsv[1] * 100}%`, top: `${(1 - hsv[2]) * 100}%`, background: value }} /></div>
      <div class="pk-h" data-k="h" {...h}><i style={{ left: `${hsv[0] * 100}%` }} /></div>
      <input class="in" value={value} maxLength={7} spellcheck={false} aria-label={t('color_code')} onChange={(e) => { const v = e.currentTarget.value.trim(); if (/^#?[0-9a-f]{6}$/i.test(v)) { onPick(v.startsWith('#') ? v : '#' + v); seal(); } }} />
    </div>
  );
}

/* ------------------------------------------------------------------ overlays */

export function Overlays() {
  const a = ask.value, b = busy.value, to = toast.value, on = covered.value;
  const field = useRef<HTMLInputElement>(null), box = useRef<HTMLDivElement>(null), had = useRef<HTMLElement | null>(null), end = (v: string | null) => { ask.value = null; a!.done(v); };
  // What lies behind is out of reach meanwhile (app.tsx). Afterwards a keyboard goes on where it was; who only taps would see a ring there, and has no use for it
  useLayoutEffect(() => { const e = document.activeElement as HTMLElement | null; if (on) had.current = e?.matches(':focus-visible') ? e : null; else if (e === document.body) had.current?.focus({ preventScroll: true }); }, [on]);
  useLayoutEffect(() => {
    if (!a) return;
    if (field.current) field.current.select(); else box.current!.focus({ preventScroll: true }); // a screen reader reads it out, and the Tab key goes on from here
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); end(null); } };
    window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true);
  }, [a]);
  return (
    <>
      {to && <div class="toast" role="status">{to.text}{to.action && <button type="button" onClick={() => { toast.value = null; to.action!.run(); }}>{to.action.label}</button>}</div>}
      {b && (
        <div class="veil"><div class="box busy" role="alertdialog" aria-label={b.text}>
          <p>{b.text}</p>
          <div class="bar"><i class={b.done === undefined ? 'free' : ''} style={b.done === undefined ? undefined : { width: `${Math.round(b.done * 100)}%` }} /></div>
          {b.stop && <button type="button" class="tx" onClick={b.stop}>{t('cancel')}</button>}
        </div></div>
      )}
      {a && (
        <div class="veil" onClick={(e) => { if (e.target === e.currentTarget) end(null); }}><div role="alertdialog" aria-label={a.title} tabIndex={-1} ref={box}><form class="box" onSubmit={(e) => { e.preventDefault(); end(a.input ? field.current!.value : ''); }}>
          <p>{a.title}{a.text && <small>{a.text}</small>}</p>
          {a.input && <input class="in" ref={field} defaultValue={a.input.value} />}
          <div class="box-b">{!a.only && <button type="button" class="btn" onClick={() => end(null)}>{a.no ?? t('cancel')}</button>}<button type="submit" class={`btn ${a.danger ? 'bad' : 'pri'}`}>{a.ok}</button></div>
        </form></div></div>
      )}
    </>
  );
}

export { chooseFiles } from './files';
