/** Panels about the whole timeline: every tool on one page, view settings, markers, pasting a look, the cover. */
import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { cutVersion } from '@/engine/cut/cut';
import { stripVersion } from '@/engine/media/assets';
import { duration, tall, type Id } from '@/engine/model';
import { find, MARKER_COLORS, markerAt, pasteLook, sharedLooks, type LookPart } from '@/engine/ops';
import { haptic } from '@/platform';
import { goToTime, jump, markHere, startChoosing } from '../arrange';
import { clock } from '../clock';
import { editCuts } from '../cutting';
import { Icon } from '../icons';
import { t, type Str } from '../i18n';
import { openCover } from '../jobs';
import { chosenIds, edit, lookFrom, now, panel, prefs, project, say, seal, setPref, thePlayer, type Prefs } from '../state';
import { drawCover, repaint } from '../thumbs';
import { allTools, ToolButton, type Group } from '../toolbar';
import { IconBtn, Seg, Sheet, Slider, Strip, Toggle } from '../widgets';

const GROUPS: [Group, Str][] = [['add', 'add'], ['cut', 'g_cut'], ['look', 'g_look'], ['shape', 'g_shape'], ['sound', 'g_sound'], ['order', 'g_order']];
/** Every tool that fits what is chosen, sorted by purpose. */
export function ToolsPanel() {
  const list = allTools();
  return (
    <Sheet title={t('all_tools')}>
      {GROUPS.map(([g, name]) => {
        const l = list.filter((x) => x.g === g);
        return l.length ? <section key={g}><h3>{t(name)}</h3><div class="tools">{l.map((x, n) => <ToolButton key={x.label + n} x={x} run={() => { panel.value = null; x.run(); }} />)}</div></section> : null;
      })}
    </Sheet>
  );
}

const QUALITIES: [Prefs['preview'], Str, Str][] = [['auto', 'auto', 'pv_auto'], ['low', 'low', 'pv_low'], ['medium', 'medium', 'pv_medium'], ['high', 'high', 'pv_high']];
/** How sharp the preview is while editing. */
export function PreviewQuality() {
  const q = prefs.value.preview;
  return (
    <>
      <div class="fl"><span>{t('pv')}</span></div>
      <Seg opts={QUALITIES.map(([v, l]) => [v, t(l)] as const)} value={q} onPick={(preview) => setPref({ preview })} />
      <p class="hint">{t(QUALITIES.find(([v]) => v === q)![2])} {t('pv_full')}</p>
    </>
  );
}

const GUIDES: [Prefs['guide'], Str][] = [['off', 'off'], ['thirds', 'g_thirds'], ['grid', 'g_grid'], ['safe', 'g_safe']];
export function ViewPanel() {
  const p = project.value!, o = prefs.value;
  return (
    <Sheet title={t('view_opts')}>
      <Strip class="row acts">
        <button type="button" class="pill" onClick={() => jump(-1)}><Icon n="prev" s={17} />{t('prev_cut')}</button><button type="button" class="pill" onClick={() => jump(1)}><Icon n="next" s={17} />{t('next_cut')}</button>
        <button type="button" class="pill" onClick={() => void goToTime()}><Icon n="timer" s={17} />{t('goto_time')}</button>
        <button type="button" class="pill" onClick={() => { panel.value = { id: 'markers' }; }}><Icon n="flag" s={17} />{t('markers')}</button><button type="button" class="pill" onClick={startChoosing}><Icon n="select" s={17} />{t('select_many')}</button>
      </Strip>
      <div class="fl"><span>{t('guides')}</span></div>
      <Seg opts={GUIDES.map(([v, l]) => [v, t(l)] as const)} value={o.guide} onPick={(guide) => setPref({ guide })} />
      {o.guide === 'safe' && <p class="hint">{t(tall(p) ? 'g_safe_hint' : 'g_edge_hint')}</p>}
      <PreviewQuality />
      <Toggle label={t('snap')} on={o.snap} onSet={(snap) => setPref({ snap })} />
      <Toggle label={t('link')} on={p.link} onSet={(link) => { edit((q) => ({ ...q, link })); say(link ? 'link_on' : 'link_off'); }} />
      <Slider label={t('photo_len')} value={o.photo} min={0.5} max={10} step={0.5} def={3} unit="s" onInput={(photo) => setPref({ photo })} />
    </Sheet>
  );
}

export function MarkersPanel() {
  const p = project.value!, l = p.markers ?? [], at = thePlayer()!.time.value;
  const put = (k: number, d: Partial<(typeof l)[number]>, tag = '') => edit((q) => ({ ...q, markers: q.markers!.map((m, i) => (i === k ? { ...m, ...d } : m)) }), tag);
  return (
    <Sheet title={t('markers')} onReset={l.length ? () => edit((q) => ({ ...q, markers: undefined })) : undefined}>
      <Strip class="row acts"><button type="button" class="pill" onClick={markHere}><Icon n={markerAt(p, at) ? 'minus' : 'plus'} s={17} />{t(markerAt(p, at) ? 'marker_off' : 'marker_here')}</button></Strip>
      {!l.length && <p class="hint">{t('no_markers')}</p>}
      <div class="mks">{l.map((m, k) => (
        <div key={k} class={Math.abs(m.t - at) < 0.05 ? 'on' : ''}>
          <button type="button" class="mks-t" onClick={() => thePlayer()?.seek(m.t + 1e-4)}>{clock(m.t, true, p.fps)}</button>
          <input class="in" dir="auto" value={m.name ?? ''} placeholder={t('marker_note')} aria-label={t('marker_note')} onInput={(e) => put(k, { name: e.currentTarget.value || undefined }, 'mkn' + k)} onBlur={seal} />
          <button type="button" class="sw" aria-label={t('color')} style={{ background: m.c }} onClick={() => put(k, { c: MARKER_COLORS[(MARKER_COLORS.indexOf(m.c) + 1) % MARKER_COLORS.length] })} />
          <IconBtn n="trash" s={19} label={t('delete')} onClick={() => edit((q) => ({ ...q, markers: q.markers!.filter((_, i) => i !== k) }))} />
        </div>
      ))}</div>
    </Sheet>
  );
}

const PARTS: Record<LookPart, Str> = { color: 'lk_color', fx: 'lk_fx', anim: 'lk_anim', shape: 'lk_shape', blend: 'lk_blend', place: 'lk_place', style: 'lk_style', speed: 'lk_speed', sound: 'lk_sound' };
/** Chooses which parts of the copied look the chosen items get. */
export function LookPanel() {
  const p = project.value!, from = lookFrom.value, ids: Id[] = chosenIds(), out = useSignal<LookPart[]>(['place', 'speed', 'sound']);
  if (!from) return null;
  const can = (Object.keys(PARTS) as LookPart[]).filter((k) => ids.some((id) => { const i = find(p, id)?.item; return i && sharedLooks(from, i).includes(k); })), use = can.filter((k) => !out.value.includes(k));
  return (
    <Sheet title={t('paste_look')}>
      {can.length ? <>
        <p class="hint">{t('look_what')}</p>
        {can.map((k) => <Toggle key={k} label={t(PARTS[k])} on={!out.value.includes(k)} onSet={(on) => { out.value = on ? out.value.filter((x) => x !== k) : [...out.value, k]; }} />)}
        <button type="button" class="btn pri big float" disabled={!use.length} onClick={() => { haptic(12); editCuts(pasteLook(project.peek()!, from, ids, use)); panel.value = null; }}>{t('paste_look')}</button>
      </> : <p class="hint">{t('look_none')}</p>}
    </Sheet>
  );
}

export function CoverPanel() {
  const p = project.value!, c = p.cover, pl = thePlayer(), time = pl?.time.value ?? 0, end = duration(p), pic = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (c && pic.current) try { drawCover(p, pic.current, 320); } catch { /* shown next time */ } }, [c, stripVersion.value, cutVersion.value]);
  return (
    <Sheet title={t('cover')} onReset={c ? () => edit((q) => ({ ...q, cover: undefined })) : undefined}>
      <div class={`cov ${c ? 'has' : ''}`}>
        {c && <canvas key={repaint.value} ref={pic} />}
        <div>
          <p class="hint">{t(c?.sub ? 'cover_own' : 'cover_hint')}</p>
          <Slider label={t('time')} value={Math.min(time, end)} min={0} max={Math.max(0.1, end)} step={1 / p.fps} onInput={(v) => { pl?.pause(); pl?.seek(Math.min(v, end - 0.01)); }} fmt={(v) => clock(v, true, p.fps)} />
          <Strip class="row acts">
            <button type="button" class={`pill ${c ? '' : 'pri'}`} onClick={() => { haptic(10); edit((q) => ({ ...q, cover: { t: now() } })); }}><Icon n="film" s={17} />{t('use_frame')}</button>
            <button type="button" class="pill" onClick={() => { panel.value = { id: 'media', tab: 'cover' }; }}><Icon n="image" s={17} />{t('cover_pic')}</button>
            <button type="button" class="pill" onClick={() => void openCover()}><Icon n="text" s={17} />{t('cover_edit')}</button>
          </Strip>
        </div>
      </div>
    </Sheet>
  );
}
