/** What every library has besides its categories: the person's favourites, what was used last, and a search. */
import { signal, useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { haptic } from '@/platform';
import { Icon } from './icons';
import { catOf, nameOf, t } from './i18n';
import { say } from './state';
import { Cell, Chips } from './widgets';

export type Lib = 'filter' | 'fx' | 'anim' | 'textanim' | 'trans' | 'sticker' | 'look' | 'title' | 'music' | 'sfx' | 'template' | 'scene' | 'font';
/** `cats`: more groups than one. `words`: more to find it by. */
type Thing = { id: string; name: string; ml?: string; cat?: string; cats?: readonly string[]; words?: string };
type Cat = readonly [string, string, string];
type Lists = Partial<Record<Lib, readonly string[]>>;

const read = (k: string): Lists => { try { return JSON.parse(localStorage.getItem('kathrika.' + k) ?? '{}') ?? {}; } catch { return {}; } };
const write = (k: string, v: Lists) => { try { localStorage.setItem('kathrika.' + k, JSON.stringify(v)); } catch { /* only for now, then */ } };
const stars = signal(read('stars')), last = signal(read('last'));

export const starred = (lib: Lib, id: string) => !!stars.value[lib]?.includes(id);
export function star(lib: Lib, id: string) {
  const l = stars.peek()[lib] ?? [], had = l.includes(id);
  stars.value = { ...stars.peek(), [lib]: had ? l.filter((x) => x !== id) : [id, ...l] };
  write('stars', stars.peek());
  haptic(16);
  say(had ? 'fav_off' : 'fav_on');
}
export function used(lib: Lib, id: string) {
  last.value = { ...last.peek(), [lib]: [id, ...(last.peek()[lib] ?? []).filter((x) => x !== id)].slice(0, 24) };
  write('last', last.peek());
}
/** The person's favourites before everything else. */
export const starsFirst = <T extends Thing>(lib: Lib, list: readonly T[]): T[] => [...list].sort((a, b) => +starred(lib, b.id) - +starred(lib, a.id));

/** `more` are categories of the panel's own, shown before the others. */
export function useShelf<T extends Thing>(lib: Lib, list: readonly T[], groups: readonly Cat[], more: readonly [string, string][] = [], first?: string) {
  const cat = useSignal(first ?? more[0]?.[0] ?? groups[0]?.[0] ?? ''), words = useSignal<string | null>(null);
  // what was used last stays as it was when the panel opened, so nothing jumps under the finger
  const recent = useRef(last.peek()[lib] ?? []).current, fav = stars.value[lib] ?? [];
  const of = (ids: readonly string[]) => ids.flatMap((id) => list.find((x) => x.id === id) ?? []);
  const q = words.value?.trim().toLowerCase() ?? '', known = cat.value === '*' ? fav.length : cat.value === '~' ? recent.length : [...more, ...groups].some((c) => c[0] === cat.value);
  const at = words.value !== null ? '?' : known ? cat.value : groups[0]?.[0] ?? '';
  const isIn = (x: T, c: string) => x.cat === c || !!x.cats?.includes(c), named = q ? groups.filter((c) => c.some((s) => s.toLowerCase().includes(q))) : [];
  const hit = (x: T) => [x.id, x.name, x.ml, x.words].some((s) => s?.toLowerCase().includes(q)) || named.some((c) => isIn(x, c[0]));
  const items = at === '?' ? (q ? list.filter(hit) : of(recent)) : at === '*' ? of(fav) : at === '~' ? of(recent) : at === 'all' ? [...list] : list.filter((x) => isIn(x, at));
  const opts: (readonly [string, ComponentChildren, string?])[] = [];
  if (fav.length) opts.push(['*', <Icon n="star" s={18} />, t('favs')]);
  if (recent.length) opts.push(['~', t('recent')]);
  return {
    /** Category shown now; '?' while searching. */
    at, items, q,
    go: (c: string) => { words.value = null; cat.value = c; },
    tabs: (
      <div class="shf">
        <button type="button" class={`ib ${at === '?' ? 'on' : ''}`} aria-label={t('search')} aria-pressed={at === '?'} onClick={() => { words.value = words.peek() === null ? '' : null; }}><Icon n="search" s={20} /></button>
        <Chips opts={[...opts, ...more, ...groups.map((c) => [c[0], catOf(c)] as const)]} value={at} onPick={(v) => { words.value = null; cat.value = v; }} />
      </div>
    ),
    field: at === '?' && (
      <>
        <label class="find"><Icon n="search" s={17} /><input class="in" type="search" ref={(el) => el?.focus({ preventScroll: true })} placeholder={t('search')} aria-label={t('search')} value={words.value ?? ''} onInput={(e) => { words.value = e.currentTarget.value; }} /></label>
        {!fav.length && !q && <p class="hint">{t('fav_hint')}</p>}
        {q && !items.length && <p class="hint">{t('none_found')}</p>}
      </>
    ),
  };
}

/** A long list that grows while it is scrolled, so that opening it stays quick. Give it another `key` to begin at the top again. */
export function Long<T>({ items, row, step = 40 }: { items: readonly T[]; row(x: T, i: number): ComponentChildren; step?: number }) {
  const n = useSignal(step), end = useRef<HTMLElement>(null), left = items.length > n.value;
  useEffect(() => {
    const el = end.current;
    if (!el) return;
    // rows further down are made before they can be seen
    const see = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) n.value += step; }, { root: el.closest('.sheet-b'), rootMargin: '900px 0px' });
    see.observe(el);
    return () => see.disconnect();
  }, [left, n.value]);
  return <>{items.slice(0, n.value).map(row)}{left && <i ref={end} class="long-end" />}</>;
}

/** One thing in a library. Tap uses it, press and hold keeps it as a favourite. */
export function Item({ lib, d, on, onClick, children }: { lib: Lib; d: Thing; on?: boolean; onClick(): void; children: ComponentChildren }) {
  return <Cell on={on} name={nameOf(d)} star={starred(lib, d.id)} hold={() => star(lib, d.id)} onClick={() => { used(lib, d.id); onClick(); }}>{children}</Cell>;
}
