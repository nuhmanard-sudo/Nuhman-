/**
 * The app's own gallery, in the Android app: all photos and videos of the phone, newest first, with the folders they lie in. Several can be chosen at once, and they come
 * into the video in the order in which they were tapped.
 *
 * It looks into the phone only once its owner allows that, and there is always another way: the phone's own gallery and its files need no permission. Nothing is copied or
 * kept. The small pictures stay in memory, the last few hundred of them.
 */
import { signal, useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { haptic, photosBridge, playsAt, type Folder, type Kinds, type Lot } from '@/platform';
import { clock } from './clock';
import { filesHere, right, seeRight, wanted } from './files';
import { Icon } from './icons';
import { lang, t } from './i18n';
import { busy, covered, say, thePlayer } from './state';
import { IconBtn, Seg, Strip, useHold } from './widgets';

/** What the back button does here. */
export const leaveGallery = signal<(() => void) | null>(null);

/* ------------------------------------------------------------------ small pictures */

/** So many are kept for scrolling back, and so many are asked for at once. */
const KEPT = 500, AT_ONCE = 4;
/** Sharp enough for a third of the screen, on a cheap phone and on a good one. */
const SIDE = () => Math.round(Math.min(360, Math.max(160, (Math.min(innerWidth, innerHeight) / 3) * Math.min(devicePixelRatio || 1, 3))));
const had = new Map<string, string>(), ears = new Map<string, Set<(src: string) => void>>(), waits: string[] = [], going = new Set<string>();
/** The one that was asked for last comes first, for that is where the person looks. What has left the screen before its turn is not fetched at all. */
function fetchNext() {
  while (going.size < AT_ONCE) {
    const id = waits.pop();
    if (id === undefined) return;
    if (going.has(id)) continue;
    if (!ears.get(id)?.size) { ears.delete(id); continue; }
    going.add(id);
    void photosBridge()!.small({ id, side: SIDE() }).then((r) => (r.data ? `data:image/jpeg;base64,${r.data}` : ''), () => '').then((src) => {
      going.delete(id);
      if (src) { had.set(id, src); if (had.size > KEPT) had.delete(had.keys().next().value!); }
      const l = ears.get(id);
      ears.delete(id); l?.forEach((f) => f(src));
      fetchNext();
    });
  }
}
/** Calls `on` with the picture, at once if it is there, or with nothing when there is none to be had. Returns the function that no longer wants it. */
function smallOf(id: string, on: (src: string) => void): () => void {
  const src = had.get(id);
  if (src) { had.delete(id); had.set(id, src); on(src); return () => {}; }
  const l = ears.get(id) ?? new Set();
  ears.set(id, l); l.add(on);
  if (!going.has(id)) { waits.push(id); fetchNext(); }
  return () => { l.delete(on); };
}
function Small({ id, video }: { id: string; video: boolean }) {
  const src = useSignal(had.get(id));
  useEffect(() => smallOf(id, (s) => { src.value = s; }), [id]);
  return src.value ? <img src={src.value} alt="" draggable={false} /> : src.value === '' ? <Icon n={video ? 'video' : 'image'} s={26} /> : null;
}

/* ------------------------------------------------------------------ all of them */

const isVideo = (id: string) => id[0] === 'v';
/** "24 December", and the year when it is not this one. */
const dayOf = (at: number) => { const d = new Date(at * 1000), here = d.getFullYear() === new Date().getFullYear(); return d.toLocaleDateString(lang.value, { day: 'numeric', month: 'long', ...(here ? {} : { year: 'numeric' }) }); };
const monthOf = (at: number) => new Date(at * 1000).toLocaleDateString(lang.value, { month: 'long', year: 'numeric' });

interface Chosen { id: string; secs: number }
/** How wide a tile is at least, and the gap between two. */
const TILE = 112, GAP = 3, HANDLE = 52;

/** A phone may hold twenty thousand. Only the tiles on the screen, and a few rows around them, are there as elements. The handle at the side goes through years in one pull. */
function Grid({ lot, chosen, one, top1, tap, look }: { lot: Lot; chosen: Chosen[]; one: boolean; /** The first one in sight. It outlives a look at the folders. */ top1: { current: number }; tap(c: Chosen): void; look(id: string): void }) {
  const box = useRef<HTMLDivElement>(null), handle = useRef<HTMLDivElement>(null), size = useSignal({ w: 0, h: 0 }), first = useSignal(0), calm = useRef(0), grip = useRef<number | null>(null);
  const { w, h } = size.value, cols = Math.max(3, Math.floor((w + GAP) / (TILE + GAP))), side = (w - GAP * (cols - 1)) / cols, row = side + GAP, lines = Math.ceil(lot.all / cols), tall = Math.max(0, lines * row - GAP), reach = Math.max(1, tall - h);
  const places = new Map(chosen.map((c, i) => [c.id, i + 1]));
  const moved = () => {
    const el = box.current, bar = handle.current, top = el?.scrollTop ?? 0;
    if (!el) return; // the last word of a list that is gone
    const line = Math.floor((top + 1) / row); // a browser rounds the place it is told
    top1.current = line * cols; first.value = Math.max(0, line - 2);
    if (!bar || tall < h * 4) return;
    const at = lot.at[Math.min(lot.at.length - 1, Math.max(0, Math.floor((top + h / 2) / row)) * cols)];
    bar.style.transform = `translateY(${(Math.min(top, reach) / reach) * (h - HANDLE)}px)`;
    if (at) bar.firstElementChild!.textContent = monthOf(at);
    bar.classList.add('on');
    clearTimeout(calm.current);
    if (grip.current === null) calm.current = window.setTimeout(() => bar.classList.remove('on'), 1400);
  };
  useLayoutEffect(() => {
    const el = box.current!, see = () => { size.value = { w: el.clientWidth, h: el.clientHeight }; }, watch = new ResizeObserver(see);
    watch.observe(el); see();
    return () => { watch.disconnect(); clearTimeout(calm.current); };
  }, []);
  // The phone was turned, or the window has another width: other columns, and the same photos stay in sight
  useLayoutEffect(() => { const line = Math.floor(top1.current / cols); if (!w || !line) return; box.current!.scrollTop = line * row; first.value = Math.max(0, line - 2); }, [cols, row]);
  const pull = (e: PointerEvent) => { const el = box.current; if (!el) return; const y = e.clientY - el.getBoundingClientRect().top - (grip.current ?? 0); el.scrollTop = (Math.min(Math.max(0, y), h - HANDLE) / Math.max(1, h - HANDLE)) * reach; };
  const from = first.value * cols, to = Math.min(lot.all, (first.value + Math.ceil(h / row) + 5) * cols), tiles = [];
  if (w) for (let i = from; i < to; i++) {
    const id = lot.ids[i], place = { width: side, height: side, transform: `translate(${(i % cols) * row}px,${Math.floor(i / cols) * row}px)` };
    tiles.push(id ? <Tile key={id} id={id} secs={lot.secs[i]} at={lot.at[i]} n={places.get(id) ?? 0} one={one} place={place} tap={tap} look={look} /> : <div key={i} class="gt" style={place} />);
  }
  return (
    <div class="gal-g">
      <div class="gal-s" ref={box} onScroll={moved}><div style={{ height: tall }}>{tiles}</div></div>
      <div class="gal-h" ref={handle} aria-hidden="true"
        onPointerDown={(e) => { const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId); grip.current = e.clientY - el.getBoundingClientRect().top; }}
        onPointerMove={(e) => { if (grip.current !== null) pull(e); }}
        onPointerUp={() => { grip.current = null; moved(); }} onPointerCancel={() => { grip.current = null; moved(); }}><b /><i /></div>
    </div>
  );
}

function Tile({ id, secs, at, n, one, place, tap, look }: { id: string; secs: number; at: number; n: number; one: boolean; place: Record<string, string | number>; tap(c: Chosen): void; look(id: string): void }) {
  const video = isVideo(id), name = `${t(video ? 'a_video' : 'a_photo')}, ${video && secs ? `${clock(secs)}, ` : ''}${dayOf(at)}`;
  return (
    <div class={`gt ${n ? 'on' : ''}`} style={place}>
      <button type="button" class="gt-b" aria-pressed={one ? undefined : !!n} aria-label={name} {...useHold(() => { haptic(12); look(id); }, () => tap({ id, secs }))}>
        <Small id={id} video={video} />
        {video && <em>{secs ? clock(secs) : <Icon n="video" s={13} />}</em>}
        {!one && <i class="gt-n">{n || ''}</i>}
      </button>
      <button type="button" class="gt-l" aria-label={`${t('gal_look')}: ${name}`} onClick={() => look(id)}><Icon n="full" s={15} /></button>
    </div>
  );
}

/* ------------------------------------------------------------------ one of them, large */

function Look({ c, n, one, tap, leave }: { c: Chosen; n: number; one: boolean; tap(c: Chosen): void; leave(): void }) {
  const video = isVideo(c.id), src = useSignal(had.get(c.id) ?? ''), fault = useSignal(false);
  useEffect(() => {
    if (video) return;
    let on = true;
    photosBridge()!.large({ id: c.id, side: 1600 }).then((r) => { if (on && r.data) src.value = `data:image/jpeg;base64,${r.data}`; }).catch((e) => { console.warn('no large picture', e); });
    return () => { on = false; };
  }, []);
  return (
    <div class="gal-p" role="dialog" aria-label={t(video ? 'a_video' : 'a_photo')}>
      <header class="top"><IconBtn n="close" label={t('close')} onClick={leave} /></header>
      <div class="gal-v">
        {video && !fault.value ? <video src={playsAt(c.id)} poster={src.value || undefined} controls controlsList="nofullscreen nodownload" autoplay playsInline disablePictureInPicture onError={() => { fault.value = true; }} /> : src.value ? <img src={src.value} alt="" /> : <Icon n={video ? 'video' : 'image'} s={48} />}
        {fault.value && <p class="hint">{t('gal_noplay')}</p>}
      </div>
      <footer><button type="button" class={`btn big ${n ? '' : 'pri'}`} onClick={() => { tap(c); leave(); }}><Icon n={n ? 'close' : 'check'} s={20} />{t(one ? 'gal_use' : n ? 'gal_drop' : 'gal_choose')}</button></footer>
    </div>
  );
}

/* ------------------------------------------------------------------ the page */

/** Where somebody was the last time, until the app is closed. */
let last: { kinds: Kinds; folder: Folder | null; lot?: Lot; key?: string } = { kinds: 'all', folder: null };
const join = (a: Lot, b: Lot): Lot => { const have = new Set(a.ids), fresh = b.ids.map((id, i) => (have.has(id) ? -1 : i)).filter((i) => i >= 0); return { all: b.all, ids: [...a.ids, ...fresh.map((i) => b.ids[i])], secs: [...a.secs, ...fresh.map((i) => b.secs[i])], at: [...a.at, ...fresh.map((i) => b.at[i])] }; };
/** The first screens at once, the rest behind them. */
const FIRST = 300, THEN = 4000;

export function Gallery() {
  const w = wanted.value!, b = photosBridge()!, one = w.most <= 1;
  const kinds = useSignal<Kinds>(w.kinds === 'all' ? last.kinds : w.kinds), folder = useSignal(last.folder), lot = useSignal<Lot | null>(null), folders = useSignal<Folder[] | null>(null), listing = useSignal(false);
  const chosen = useSignal<Chosen[]>([]), seen = useSignal<Chosen | null>(null), broken = useSignal(false), taking = useSignal(false), turn = useRef(0), top1 = useRef(0), went = useRef(false), page = useRef<HTMLDivElement>(null);
  const access = right.value?.access, open = access === 'all' || access === 'some';

  const load = async () => {
    const mine = ++turn.current, o = { kinds: kinds.peek(), folder: folder.peek()?.id ?? '' }, key = `${access} ${o.kinds} ${o.folder}`, old = last.key === key && last.lot?.all ? last.lot : undefined;
    lot.value = old ?? null; broken.value = false;
    try {
      let l = await b.list({ ...o, from: 0, count: FIRST });
      if (mine === turn.current && !l.all && o.folder && !went.current) { folder.value = null; return; } // the folder of the last time holds nothing of this kind
      // what was there the last time stays on the screen until all of the new list is here: that is mostly the same, and nothing jumps
      while (mine === turn.current) {
        const all = l.ids.length >= l.all;
        if (!old || all) lot.value = l;
        if (all) break;
        const more = await b.list({ ...o, from: l.ids.length, count: THEN }), n = l.ids.length;
        l = join(l, more);
        if (l.ids.length === n) l = { ...l, all: n }; // something was deleted meanwhile
      }
      if (mine !== turn.current) return;
      last = { ...last, lot: l, key };
      folders.value = (await b.folders({ kinds: o.kinds })).folders;
    } catch (e) { console.error(e); if (mine === turn.current && !lot.peek()?.all) broken.value = true; }
  };
  useEffect(() => { if (open) void load(); }, [access, kinds.value, folder.value?.id]);
  useEffect(() => {
    thePlayer()?.pause();
    void seeRight();
    // back from the phone's settings, or from the camera: something may be allowed or there that was not before
    const back = () => { if (!document.hidden) void seeRight().then(() => { const a = right.peek()?.access; if (a === access && open) void load(); }); };
    document.addEventListener('visibilitychange', back);
    return () => { turn.current++; document.removeEventListener('visibilitychange', back); };
  }, [access]);
  useEffect(() => { page.current?.focus(); return () => { leaveGallery.value = null; }; }, []);
  useEffect(() => { if (access === 'none') w.done('gallery'); }, [access]); // tapped before the phone had said that this build may not have one
  leaveGallery.value = () => { if (taking.peek()) busy.peek()?.stop?.(); else if (seen.peek()) seen.value = null; else if (listing.peek()) listing.value = false; else w.done([]); };

  const take = async (l: Chosen[]) => {
    if (taking.peek()) return;
    taking.value = true;
    const files = await filesHere(l.map((c) => c.id)); // still inside the tap
    taking.value = false;
    if (files?.length) w.done(files); else if (files) say('gal_lost');
  };
  const tap = (c: Chosen) => {
    haptic(6);
    if (one) return void take([c]);
    const l = chosen.peek();
    if (l.some((x) => x.id === c.id)) chosen.value = l.filter((x) => x.id !== c.id);
    else if (l.length >= w.most) say(t('gal_most').replace('{n}', String(w.most)));
    else chosen.value = [...l, c];
  };
  const look = (id: string) => { const i = lot.peek()!.ids.indexOf(id); seen.value = { id, secs: lot.peek()!.secs[i] ?? 0 }; };
  const goTo = (f: Folder | null) => { top1.current = 0; went.current = true; folder.value = f; last = { ...last, folder: f }; listing.value = false; };
  const n = chosen.value.length, secs = chosen.value.reduce((s, c) => s + Math.max(0, c.secs), 0), place = seen.value ? chosen.value.findIndex((c) => c.id === seen.value!.id) + 1 : 0;
  const elsewhere = (to: 'gallery' | 'files') => async () => { const l = await w.elsewhere(to, chosen.peek().map((c) => c.id)); if (l?.length) w.done(l); };
  const others = <div class="gal-o"><button type="button" class="btn" onClick={elsewhere('gallery')}><Icon n="image" s={20} />{t('gal_phone')}</button><button type="button" class="btn" onClick={elsewhere('files')}><Icon n="file" s={20} />{t('files')}</button></div>;

  return (
    <div class="gal" role="dialog" aria-modal="true" aria-label={t('gallery')} tabIndex={-1} ref={page} inert={covered.value}>
      <header class="top">
        <IconBtn n="close" label={t('close')} off={taking.value} onClick={() => w.done([])} />
        {open ? <button type="button" class="gal-t" aria-expanded={listing.value} aria-label={`${t('gal_folders')}: ${folder.value?.name ?? t('all')}`} onClick={() => { listing.value = !listing.value; }}><b dir="auto">{folder.value?.name ?? t('gallery')}</b><Icon n={listing.value ? 'up' : 'down'} s={18} /></button> : <b>{t('gallery')}</b>}
      </header>
      {open && !listing.value && w.kinds === 'all' && <Seg opts={[['all', t('all')], ['video', t('gal_videos')], ['photo', t('gal_photos')]]} value={kinds.value} onPick={(v) => { top1.current = 0; went.current = true; kinds.value = v; last = { ...last, kinds: v }; }} />}
      {access === 'some' && !listing.value && <div class="gal-a"><span>{t('gal_some')}</span><button type="button" class="pill" onClick={() => void b.ask().then((r) => { right.value = r; if (r.access === access) void load(); })}>{t('gal_change')}</button></div>}
      {listing.value ? <Folders l={folders.value} now={folder.value} n={n} pick={goTo}>{others}</Folders>
        : !right.value ? <div class="gal-m" />
        : !open ? <Why>{others}</Why>
        : broken.value ? <Middle icon="warn" title={t('gal_broken')}>{others}</Middle>
        : !lot.value ? <div class="gal-m" />
        : !lot.value.all ? <Middle icon="image" title={t(folder.value || access === 'all' || kinds.value !== 'all' ? 'gal_none' : 'gal_none_some')}>{others}</Middle>
        : <Grid key={`${kinds.value} ${folder.value?.id ?? ''}`} lot={lot.value} chosen={chosen.value} one={one} top1={top1} tap={tap} look={look} />}
      {!one && open && !!n && (
        <footer class="gal-f">
          <Strip class="gal-c" show={n}>{chosen.value.map((c, i) => <button type="button" key={c.id} class={i === n - 1 ? 'on' : ''} aria-label={`${t('gal_drop')}: ${i + 1}`} onClick={() => tap(c)}><Small id={c.id} video={isVideo(c.id)} /><Icon n="close" s={13} /></button>)}</Strip>
          <div><span>{Number.isFinite(w.most) ? `${n} / ${w.most}` : n} {t('n_chosen')}{!!secs && ` · ${clock(secs)}`}</span><button type="button" class="btn pri" disabled={taking.value} onClick={() => void take(chosen.peek())}>{t('add')} ({n})</button></div>
        </footer>
      )}
      {seen.value && <Look key={seen.value.id} c={seen.value} n={place} one={one} tap={tap} leave={() => { seen.value = null; }} />}
    </div>
  );
}

function Middle({ icon, title, children }: { icon: 'image' | 'warn'; title: string; children?: ComponentChildren }) {
  return <div class="gal-m"><i><Icon n={icon} s={34} /></i><p>{title}</p>{children}</div>;
}

/** Before the phone is asked for its photos and videos, the person reads what for. */
function Why({ children }: { children: ComponentChildren }) {
  const b = photosBridge()!, asking = useSignal(false), never = !!right.value?.never;
  const allow = async () => { asking.value = true; right.value = await b.ask().catch((e) => { console.error(e); return { access: 'no' as const, never: true }; }); asking.value = false; };
  return (
    <div class="gal-m">
      <i><Icon n="image" s={34} /></i>
      <h2>{t('gal_why')}</h2>
      <p>{never ? t('gal_never').replace('{name}', right.value?.name || 'Photos and videos') : t('gal_why_text')}</p>
      {never && <button type="button" class="btn pri big" onClick={() => void b.settings()}>{t('gal_settings')}</button>}
      <button type="button" class={`btn big ${never ? '' : 'pri'}`} disabled={asking.value} onClick={() => void allow()}>{t('gal_allow')}</button>
      <p class="hint">{t('gal_or')}</p>
      {children}
    </div>
  );
}

function Folders({ l, now, n, pick, children }: { l: Folder[] | null; now: Folder | null; /** So many are chosen already. */ n: number; pick(f: Folder | null): void; children: ComponentChildren }) {
  const all = l?.reduce((s, f) => s + f.n, 0) ?? 0, Row = ({ f }: { f: Folder | null }) => (
    <button type="button" class={`gal-r ${(f?.id ?? '') === (now?.id ?? '') ? 'on' : ''}`} aria-pressed={(f?.id ?? '') === (now?.id ?? '')} onClick={() => pick(f)}>
      <span>{f ? <Small id={f.cover} video={isVideo(f.cover)} /> : l?.[0] ? <Icon n="layers" s={22} /> : null}</span><b dir="auto">{f?.name ?? t('all')}</b><small>{f ? f.n : all || ''}</small>
    </button>
  );
  return <div class="gal-l"><Row f={null} />{l?.map((f) => <Row key={f.id} f={f} />)}<p class="hint">{t(n ? 'gal_else_n' : 'gal_else').replace('{n}', String(n))}</p>{children}</div>;
}
