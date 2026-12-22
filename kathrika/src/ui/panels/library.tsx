/** Browsable libraries: filters, effects, animations, transitions and stickers. Every cell shows the real thing on the person's own clip. */
import { useSignal } from '@preact/signals';
import { useMemo } from 'preact/hooks';
import { CLIP_ANIMS, clipAnimById, EFFECTS, FILTERS, fxById, STICKERS, stickerById, TEXT_ANIMS, textAnimById, TRANSITIONS, transById } from '@/data';
import { EFFECT_CATS } from '@/data/effects';
import { FILTER_CATS } from '@/data/filters';
import { STICKER_CATS } from '@/data/stickers';
import { TRANSITION_CATS } from '@/data/transitions';
import type { AnimKind } from '@/engine/anim';
import { assetOf } from '@/engine/media/assets';
import { newMedia, newProject, newText, transDur, type AdjustItem, type AnimRef, type FxItem, type FxRef, type MediaItem, type Project, type StickerItem, type TextItem } from '@/engine/model';
import { applyAll, patch, setTransAll } from '@/engine/ops';
import { isJoinedScript } from '@/ml/script';
import { addColorLayer, addFxLayer, addOver, addSticker, importAll } from '../actions';
import { chooseFiles } from '../files';
import { Icon } from '../icons';
import { nameOf, t, type Str } from '../i18n';
import { clipAtHead, confirmBox, edit, panel, project, say, seal, sel, selected, thePlayer } from '../state';
import { endOf, snapOf, StickerThumb, Thumb } from '../thumbs';
import { Item, starsFirst, useShelf } from '../shelf';
import { dropLook, keepLook, myLooks, myStickers, setStickers, type ColorLook } from '../mine';
import { Cell, Chips, ColorRow, NoneCell, Seg, Sheet, Slider, Toggle } from '../widgets';

const S = 68;
/** Small square project showing one asset, for previews. */
export const demo = (asset: string, over: Partial<MediaItem> = {}, dur = 3): Project => newProject({ w: 320, h: 320, main: [newMedia(asset, dur, { fit: 'fill', muted: true, ...over })] });
/** Picture for previews, taken once when the panel opens. */
export function useSnap(plain = true): string {
  const i = selected.peek(), p = project.peek()!, m = i?.kind === 'media' ? i : p.main.find((c) => c.id === clipAtHead()) ?? null;
  return useMemo(() => snapOf(p, m, plain), [m?.id]);
}

/* ------------------------------------------------------------------ filters */

export function FilterPanel() {
  const i = selected.value, snap = useSnap(), shelf = useShelf('filter', FILTERS, FILTER_CATS, [['mine', t('my_looks')]], FILTER_CATS[0][0]);
  const host = i && (i.kind === 'media' || i.kind === 'adjust') ? i : null, cur = host?.filter, clip = host?.kind === 'media';
  const demos = useMemo(() => new Map(FILTERS.map((f) => [f.id, demo(snap, { filter: { id: f.id, amt: 1 } })])), [snap]);
  const set = (id: string | null) => {
    if (!host) { if (id) addColorLayer({ filter: { id, amt: 0.9 } }); return; }
    edit((p) => patch<MediaItem | AdjustItem>(p, host.id, (x) => ({ ...x, filter: id ? { id, amt: x.filter?.amt ?? 0.9 } : undefined })));
  };
  return (
    <Sheet title={t('filters')} tabs={shelf.tabs}
      onAll={clip && project.value!.main.length > 1 && project.value!.main.some((m) => m.id === host!.id) ? () => { edit((p) => applyAll(p, host!.id, ['filter'])); say('applied_all'); } : undefined}>
      {cur && <Slider label={t('intensity')} value={Math.round(cur.amt * 100)} min={0} max={100} def={90} onInput={(v) => edit((p) => patch<MediaItem | AdjustItem>(p, host!.id, (x) => ({ ...x, filter: x.filter && { ...x.filter, amt: v / 100 } })), 'filter')} />}
      {shelf.field}
      {shelf.at === 'mine' ? <MyColors host={host} snap={snap} /> : (
        <div class="grid">
          <NoneCell on={!cur} onClick={() => set(null)} />
          {shelf.items.map((f) => <Item key={f.id} lib="filter" d={f} on={cur?.id === f.id} onClick={() => set(f.id)}><Thumb p={demos.get(f.id)!} w={S} h={S} at={0.5} /></Item>)}
        </div>
      )}
    </Sheet>
  );
}

/** Saved looks: filter, colour settings, table and effects together. */
function MyColors({ host, snap }: { host: MediaItem | AdjustItem | null; snap: string }) {
  const list = myLooks.value.color, fx = host?.kind === 'media' ? host.fx : undefined, can = !!host && !!(host.filter || host.adj || host.lut || fx?.length);
  const demos = useMemo(() => new Map(list.map((l) => [l.id, demo(snap, { filter: l.filter, adj: l.adj, lut: l.lut, fx: l.fx })])), [list, snap]);
  const use = ({ filter, adj, lut, fx: f }: ColorLook) => (host ? edit((p) => patch<MediaItem | AdjustItem>(p, host.id, (x) => ({ ...x, filter, adj, lut, ...(x.kind === 'media' ? { fx: f } : {}) }))) : addColorLayer({ filter, adj, lut }));
  return (
    <>
      <div class="grid">
        <button type="button" class="cell pickbig" disabled={!can} onClick={() => void keepLook('color', { filter: host!.filter, adj: host!.adj, lut: host!.lut, fx })}><span class="cell-p"><Icon n="plus" s={26} /></span><span class="cell-n">{t('keep_look')}</span></button>
        {list.map((l) => <Cell key={l.id} name={l.name} onClick={() => use(l)} hold={() => void dropLook('color', l.id)}><Thumb p={demos.get(l.id)!} w={S} h={S} at={0.5} /></Cell>)}
      </div>
      <p class="hint">{t(can || list.length ? 'my_look_hint' : 'my_look_first')}</p>
    </>
  );
}

/* ------------------------------------------------------------------ effects */

export function FxPanel() {
  const i = selected.value, snap = useSnap(), shelf = useShelf('fx', EFFECTS, EFFECT_CATS), at = useSignal(0);
  const layer = i?.kind === 'fx' ? i : null, clip = i?.kind === 'media' ? i : null;
  const list: FxRef[] = layer ? [layer.fx] : clip?.fx ?? [];
  const n = Math.min(at.value, Math.max(0, list.length - 1)), cur = list[n], def = cur && fxById(cur.id);
  const demos = useMemo(() => new Map(EFFECTS.map((f) => [f.id, demo(snap, { fx: [{ id: f.id, amt: f.amt ?? 0.7, speed: 1 }] })])), [snap]);
  const write = (f: (l: FxRef[]) => FxRef[], tag = '') => edit((p) => (layer ? patch<FxItem>(p, layer.id, (x) => ({ ...x, fx: f([x.fx])[0] ?? x.fx })) : patch<MediaItem>(p, clip!.id, (x) => { const l = f(x.fx ?? []); return { ...x, fx: l.length ? l : undefined }; })), tag);
  const tap = (id: string) => {
    const d = fxById(id)!, ref: FxRef = { id, amt: d.amt ?? 0.7, speed: 1 };
    if (layer) return write(() => [ref]);
    if (!clip) return addFxLayer(id, ref.amt);
    const k = list.findIndex((x) => x.id === id);
    if (k >= 0) { at.value = 0; return write((l) => l.filter((x) => x.id !== id)); }
    if (list.length >= 4) return write((l) => [...l.slice(0, 3), ref]);
    at.value = list.length;
    write((l) => [...l, ref]);
  };
  const tune = (d: Partial<FxRef>) => write((l) => l.map((x, k) => (k === n ? { ...x, ...d } : x)), 'fx' + n);
  return (
    <Sheet title={t('effects')} tabs={shelf.tabs}>
      {list.length > 1 && <Chips opts={list.map((x, k) => [String(k), nameOf(fxById(x.id) ?? { name: '?' })] as [string, string])} value={String(n)} onPick={(v) => { at.value = +v; }} />}
      {cur && def && (
        <div class="ctl">
          <Slider label={t('intensity')} value={Math.round(cur.amt * 100)} min={0} max={100} def={Math.round((def.amt ?? 0.7) * 100)} onInput={(v) => tune({ amt: v / 100 })} />
          {def.a && <Slider label={nameOf(def.a)} value={Math.round((cur.a ?? def.a.def) * 100)} min={0} max={100} def={Math.round(def.a.def * 100)} onInput={(v) => tune({ a: v / 100 })} />}
          {def.b && <Slider label={nameOf(def.b)} value={Math.round((cur.b ?? def.b.def) * 100)} min={0} max={100} def={Math.round(def.b.def * 100)} onInput={(v) => tune({ b: v / 100 })} />}
          {/uTime|T\b|time/.test(def.glsl) && <Slider label={t('fx_speed')} value={cur.speed} min={0.1} max={3} step={0.1} def={1} unit="x" onInput={(v) => tune({ speed: v })} />}
          {def.color && <ColorRow value={cur.color ?? def.color} onPick={(c) => tune({ color: c })} />}
          {layer && <Toggle label={t('over_all')} on={!!layer.all} onSet={(v) => edit((p) => patch<FxItem>(p, layer.id, (x) => ({ ...x, all: v || undefined })))} />}
        </div>
      )}
      {shelf.field}
      <div class="grid">
        {!layer && <NoneCell on={!list.length} onClick={() => clip && write(() => [])} />}
        {shelf.items.map((f) => <Item key={f.id} lib="fx" d={f} on={list.some((x) => x.id === f.id)} onClick={() => tap(f.id)}><Thumb p={demos.get(f.id)!} w={S} h={S} loop={3} /></Item>)}
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ animations */

type Animated = MediaItem | TextItem | StickerItem;
const LOOP = 2.4;

/** Short text project for showing text animations with the person's own words and look. */
export function textDemo(i: { text: string; style: TextItem['style'] }, over: Partial<TextItem>, dur = LOOP): Project {
  const words = i.text.trim().split(/\s+/).slice(0, 2).join(' ') || 'അക്ഷരം', short = isJoinedScript(words) ? words : [...words].slice(0, 12).join('');
  return newProject({ w: 320, h: 320, bg: { t: 'color', c: '#26262a' }, layers: [newText(short, 0, dur, { style: { ...i.style, size: short.length > 7 ? 15 : 19, width: 0.9, curve: undefined }, ...over })] });
}

export function AnimPanel() {
  const i = selected.value as Animated | null, kind = useSignal<AnimKind>(i?.anim?.in ? 'in' : i?.anim?.out ? 'out' : i?.anim?.loop ? 'loop' : 'in'), snap = useSnap();
  const text = i?.kind === 'text', k = kind.value, defs = text ? TEXT_ANIMS : CLIP_ANIMS;
  const stick = i?.kind === 'sticker' ? i : null;
  const demos = useMemo(() => new Map((defs as { id: string; kind: AnimKind; dur?: number }[]).filter((d) => d.kind === k).map((d) => {
    const dur = d.dur ?? 0.8, len = k === 'loop' ? Math.max(LOOP, dur * 2) : dur + 0.7, ref = { [k]: { id: d.id, dur } };
    if (text) return [d.id, { p: textDemo(i as TextItem, { anim: ref }, len), len }];
    if (stick) return [d.id, { p: newProject({ w: 320, h: 320, bg: { t: 'color', c: '#26262a' }, layers: [{ ...stick, start: 0, dur: len, lane: 0, kf: undefined, tf: { x: 0, y: 0, scale: 2.4, rot: 0, opacity: 1 }, anim: ref }] }), len }];
    return [d.id, { p: demo(snap, { anim: ref }, len), len }];
  })), [k, snap, i?.id, text ? (i as TextItem).style : 0]);
  if (!i) return null;
  const cur = i.anim?.[k], look = (id: string) => (text ? textAnimById(id) : clipAnimById(id));
  const put = (r: AnimRef | undefined, tag = '') => edit((p) => patch<Animated>(p, i.id, (x) => { const a: NonNullable<Animated['anim']> = { ...x.anim, [k]: r }; return { ...x, anim: a.in || a.out || a.loop ? a : undefined } as Animated; }), tag);
  const show = () => { const pl = thePlayer(), x = selected.peek(); if (!pl || !x) return; pl.pause(); const a = (x as Animated).anim?.[k]; const from = k === 'out' ? Math.max(x.start, x.start + x.dur - (a?.dur ?? 0.8) - 0.3) : x.start; pl.until = k === 'out' ? x.start + x.dur - 0.001 : Math.min(x.start + x.dur - 0.001, from + (k === 'loop' ? 2.5 : (a?.dur ?? 0.8) + 0.4)); void pl.play(from + 0.001); };
  const main = project.value!.main.some((m) => m.id === i.id);
  return (
    <Sheet title={t('animation')} tabs={<Seg opts={[['in', t('a_in')], ['out', t('a_out')], ['loop', t('a_loop')]]} value={k} onPick={(v) => { kind.value = v; }} />}
      onAll={main || (i.kind === 'text' && i.cap) ? () => { edit((p) => (main ? applyAll(p, i.id, ['anim']) : { ...p, layers: p.layers.map((l) => (l.kind === 'text' && l.cap ? { ...l, anim: i.anim } : l)) })); say('applied_all'); } : undefined}>
      {cur && <Slider label={t('duration')} value={cur.dur} min={0.1} max={k === 'loop' ? 6 : Math.max(0.3, Math.min(5, i.dur))} step={0.1} def={look(cur.id)?.dur ?? 0.8} unit="s" onInput={(v) => put({ ...cur, dur: v }, 'anim' + k)} />}
      <div class="grid">
        <NoneCell on={!cur} onClick={() => put(undefined)} />
        {starsFirst(text ? 'textanim' : 'anim', (defs as { id: string; name: string; ml?: string; kind: AnimKind; dur?: number }[]).filter((d) => d.kind === k)).map((d) => { const m = demos.get(d.id)!; return <Item key={d.id} lib={text ? 'textanim' : 'anim'} d={d} on={cur?.id === d.id} onClick={() => { put({ id: d.id, dur: Math.min(d.dur ?? 0.8, k === 'loop' ? 9 : i.dur) }); show(); }}>{m && <Thumb p={m.p} w={S} h={S} loop={m.len} />}</Item>; })}
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ transitions */

export function TransPanel() {
  const p = project.value!, at = p.main.findIndex((m) => m.id === sel.value), a = p.main[at], b = p.main[at + 1], shelf = useShelf('trans', TRANSITIONS, TRANSITION_CATS);
  const demos = useMemo(() => {
    if (!a || !b) return new Map<string, Project>();
    const x = endOf(a, 'end'), y = endOf(b, 'start');
    return new Map(TRANSITIONS.map((d) => { const q = newProject({ w: 320, h: 320, main: [{ ...x, id: 'a', dur: 1.5, trans: { id: d.id, dur: 0.9 } }, { ...y, id: 'b', start: 0.6, dur: 1.6 }] }); return [d.id, q]; }));
  }, [a?.id, b?.id]);
  if (!a || !b) { queueMicrotask(() => { panel.value = null; }); return null; }
  const cur = a.trans;
  const show = () => { const pl = thePlayer(), q = project.peek()!, m = q.main[at]; if (!pl || !m) return; const d = transDur(m, q.main[at + 1]), end = m.start + m.dur; pl.pause(); pl.until = end + 0.45; void pl.play(Math.max(0, end - d - 0.45)); };
  const put = (id: string | null) => { edit((q) => patch<MediaItem>(q, a.id, (x) => ({ ...x, trans: id ? { id, dur: x.trans?.dur ?? transById(id)?.dur ?? 0.6 } : undefined }))); if (id) show(); };
  return (
    <Sheet title={t('transition')} tabs={shelf.tabs} onAll={p.main.length > 2 ? () => { edit((q) => setTransAll(q, cur)); say('applied_all'); } : undefined}>
      {cur && <Slider label={t('duration')} value={cur.dur} min={0.1} max={3} step={0.1} def={transById(cur.id)?.dur ?? 0.6} unit="s" onInput={(v) => edit((q) => patch<MediaItem>(q, a.id, (x) => ({ ...x, trans: x.trans && { ...x.trans, dur: v } })), 'trans')} />}
      {shelf.field}
      <div class="grid">
        <NoneCell on={!cur} onClick={() => put(null)} />
        {shelf.items.map((d) => <Item key={d.id} lib="trans" d={d} on={cur?.id === d.id} onClick={() => put(d.id)}><Thumb p={demos.get(d.id)!} w={S} h={S} from={0.3} loop={1.5} /></Item>)}
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------------ stickers */

const EMOJI = '😀 😂 🥰 😍 😎 🤩 🥳 😭 😡 😱 🤔 🙄 😴 🤗 😇 🤯 👍 👏 🙏 💪 👌 ✌️ 🤝 👋 👉 👇 ❤️ 💛 💚 💙 💔 💯 🔥 ✨ ⭐ 🎉 🎊 🎁 🎂 🌹 🌸 🌻 🌴 🌊 ☀️ 🌙 🌈 ⚡ ☕ 🍌 🥥 🍛 🐘 🐯 🦚 🚗 🛵 ✈️ ⛵ 🏠 📍 📱 📷 🎬 🎵 🎤 🎧 ⚽ 🏏 🏆 💰 🛒 📢 ✅ ❌ ❓ ❗ ➡️ ⬇️ ⏰'.split(' ');

/** Stickers that read more than plain words out of their text. */
const HINT: Record<string, Str> = { breaking: 'st_break', poll: 'st_poll', views: 'st_num', 'five-stars': 'st_num', 'percent-ring': 'st_num' };
export function StickerPanel() {
  const shelf = useShelf('sticker', STICKERS, STICKER_CATS, [['mine', t('mine')]], STICKER_CATS[0][0]), i = selected.value, own = i?.kind === 'sticker' ? i : null, d = own && stickerById(own.sticker), extra = useSignal('');
  const edits = own && panel.value?.tab === 'edit';
  const put = (f: Partial<StickerItem>, tag = '') => edit((p) => patch<StickerItem>(p, own!.id, (x) => ({ ...x, ...f })), tag);
  if (edits && d) {
    return (
      <Sheet title={nameOf(d)}>
        {(d.text !== undefined || own.sticker === 'emoji') && <label class="fl"><span>{t('sticker_text')}</span><input class="in" value={own.text ?? d.text ?? ''} onInput={(e) => put({ text: e.currentTarget.value }, 'stext')} onBlur={seal} /></label>}
        {HINT[own.sticker] && <p class="hint">{t(HINT[own.sticker])}</p>}
        {d.color && <ColorRow value={own.color ?? d.color} onPick={(c) => put({ color: c }, 'scol')} />}
        <Slider label={t('opacity')} value={Math.round(own.tf.opacity * 100)} min={0} max={100} def={100} onInput={(v) => put({ tf: { ...own.tf, opacity: v / 100 } }, 'sop')} />
      </Sheet>
    );
  }
  /** Pictures from the phone: they stay in this list, and one alone is put to use at once. */
  const pickOwn = async () => { const l = (await importAll(await chooseFiles('image/*', true))).filter((a) => a.kind === 'image'); if (!l.length) return; setStickers([...l.map((a) => a.id), ...myStickers.peek()]); if (l.length === 1) addOver(l, 0.4); };
  const tap = (id: string, text?: string) => { if (own && panel.value?.tab === 'swap') { put({ sticker: id, text, color: undefined }); panel.value = null; } else { addSticker(id, text); panel.value = { id: 'sticker' }; } };
  return (
    <Sheet title={t('sticker')} tall tabs={shelf.tabs}>
      {shelf.field}
      {shelf.at === 'mine' && <p class="hint">{t('own_stk')}</p>}
      {shelf.at === 'mine' ? (
        <div class="grid">
          <button type="button" class="cell pickbig" onClick={() => void pickOwn()}><span class="cell-p"><Icon n="plus" s={26} /></span><span class="cell-n">{t('from_phone')}</span></button>
          {myStickers.value.flatMap((id) => assetOf(id) ?? []).map((a) => <Cell key={a.id} name={a.name} onClick={() => addOver([a], 0.4)} hold={() => void confirmBox(`${t('delete')}: ${a.name}?`, t('delete'), true).then((y) => { if (y) setStickers(myStickers.peek().filter((x) => x !== a.id)); })}><img src={a.thumb} alt="" loading="lazy" class="stk" /></Cell>)}
        </div>
      ) : shelf.at === 'emoji' ? (
        <>
          <div class="emo">{EMOJI.map((e) => <button type="button" key={e} onClick={() => tap('emoji', e)}>{e}</button>)}</div>
          <form class="fl" onSubmit={(e) => { e.preventDefault(); if (extra.value.trim()) { tap('emoji', extra.value.trim()); extra.value = ''; } }}><input class="in" placeholder="😊" value={extra.value} aria-label="emoji" onInput={(e) => { extra.value = e.currentTarget.value; }} /><button type="submit" class="btn" aria-label={t('add')}><Icon n="plus" s={18} /></button></form>
        </>
      ) : <div class="grid">{shelf.items.filter((s) => s.id !== 'emoji').map((s) => <Item key={s.id} lib="sticker" d={s} onClick={() => tap(s.id, s.text)}><StickerThumb id={s.id} s={S} /></Item>)}</div>}
    </Sheet>
  );
}
