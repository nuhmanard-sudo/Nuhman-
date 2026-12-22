/** Steadying, blur, strength, following something in the picture, cutting at scene changes. */
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { needsWatching, scenesIn, watchClip } from '@/engine/media/watch';
import { clamp, maskAt, srcTime, type AnyItem, type MediaItem } from '@/engine/model';
import { hasKeys, patch, setProps, splitMany, valueAt } from '@/engine/ops';
import { haptic } from '@/platform';
import { clock } from '../clock';
import { Icon } from '../icons';
import { t } from '../i18n';
import { target, trackSel, working } from '../jobs';
import { edit, now, panel, project, say, sel, selected, thePlayer } from '../state';
import { Chips, Seg, Sheet, Slider, Toggle } from '../widgets';

const setClip = (id: string, d: Partial<MediaItem>, tag = '') => edit((p) => patch<MediaItem>(p, id, (x) => ({ ...x, ...d })), tag && tag + id);

export function SteadyPanel() {
  const i = selected.value as MediaItem | null;
  if (i?.kind !== 'media') return null;
  // the footage is looked at first; if that is stopped, nothing changes
  const put = async (d: Partial<MediaItem>) => { const n = { ...i, ...d }; if (needsWatching(n) && !(await working('watching', 'watch_fail', (job) => watchClip(n, job)))) return; setClip(i.id, d); };
  return (
    <Sheet title={t('steady')} onReset={i.steady || i.flicker ? () => setClip(i.id, { steady: undefined, flicker: undefined }) : undefined}>
      <Seg opts={[['0', t('off')], ['1', t('steady_1')], ['2', t('steady_2')], ['3', t('steady_3')]]} value={String(i.steady ?? 0) as '0'} onPick={(v) => void put({ steady: (+v || undefined) as MediaItem['steady'] })} />
      <p class="hint">{t('steady_hint')}</p>
      <Toggle label={t('flicker')} on={!!i.flicker} onSet={(v) => void put({ flicker: v || undefined })} />
    </Sheet>
  );
}

export function BlurPanel() {
  const i = selected.value as MediaItem | null;
  if (i?.kind !== 'media') return null;
  return (
    <Sheet title={t('mblur')}>
      <Slider label={t('intensity')} value={i.mblur ?? 0} min={0} max={100} onInput={(v) => setClip(i.id, { mblur: v || undefined }, 'mb')} />
      <p class="hint">{t('mblur_hint')}</p>
    </Sheet>
  );
}

/** How much of the looks shows. Follows keyframes. */
export function StrengthPanel() {
  const i = selected.value;
  void thePlayer()?.time.value;
  if (!i || !(i.kind === 'fx' || i.kind === 'adjust' || i.kind === 'media')) return null;
  const at = clamp(now() - i.start, 0, i.dur), has = i.kind !== 'media' || i.filter || i.adj || i.lut || i.fx?.length;
  return (
    <Sheet title={t('strength')} onReset={i.str !== undefined || hasKeys(i, 'str') ? () => edit((p) => patch<MediaItem>(p, i.id, (x) => { const { str: _, ...kf } = x.kf ?? {}; return { ...x, str: undefined, kf: Object.keys(kf).length ? kf : undefined }; })) : undefined}>
      {has ? <Slider label={t('intensity')} value={Math.round(valueAt(i, 'str', at) * 100)} min={0} max={100} def={100} unit="%" onInput={(v) => edit((p) => patch<AnyItem>(p, i.id, (x) => setProps(x, at, { str: v / 100 })), 'str' + i.id)} /> : <p class="hint">{t('strength_none')}</p>}
      <p class="hint">{t('strength_hint')}</p>
    </Sheet>
  );
}

export function TrackPanel() {
  const i = selected.value, size = useSignal(false);
  useEffect(() => {
    // starts from the line, so the line has to be on the item
    const c = selected.peek(), pl = thePlayer();
    if (c && pl) { pl.pause(); if (now() < c.start || now() > c.start + c.dur - 0.3) pl.seek(c.start + 0.001); }
    // a hidden spot follows what is under it; other things follow whatever the frame is put on
    const p = project.peek()!, b = Math.min(p.w, p.h) * 0.24, m = c && !('tf' in c) && 'mask' in c && c.mask ? maskAt(c, clamp(now() - c.start, 0, c.dur)) : undefined;
    target.value = m && m.type !== 'line' && m.type !== 'band' ? { x: m.x, y: m.y, w: clamp(m.w, 0.04, 0.9), h: clamp(m.h, 0.04, 0.9) } : { x: 0, y: 0, w: b / p.w, h: b / p.h };
    return () => { target.value = null; };
  }, [i?.id]);
  if (!i || !('tf' in i || ('mask' in i && i.mask))) return null;
  return (
    <Sheet title={t('track')} onReset={hasKeys(i, 'tf' in i ? 'place' : 'mask') ? () => edit((p) => patch<MediaItem>(p, i.id, (x) => { const { x: _x, y: _y, scale: _s, mx: _1, my: _2, mw: _3, mh: _4, ...rest } = x.kf ?? {}, kf = 'tf' in x ? { ...rest, ...(_1 && { mx: _1 }), ...(_2 && { my: _2 }), ...(_3 && { mw: _3 }), ...(_4 && { mh: _4 }) } : rest; return { ...x, kf: Object.keys(kf).length ? kf : undefined }; })) : undefined}>
      <p class="hint">{t(project.value!.main.length ? 'track_hint' : 'track_no')}</p>
      <Toggle label={t('track_size')} on={size.value} onSet={(v) => { size.value = v; }} />
      <button type="button" class="btn pri big" disabled={!project.value!.main.length} onClick={() => void trackSel(size.value)}><Icon n="target" s={20} />{t('track_go')}</button>
    </Sheet>
  );
}

/** Finds the places where one shot ends and the next begins. */
export function ScenesPanel() {
  const i = selected.value as MediaItem | null, sense = useSignal(50), found = useSignal<number[] | null>(null);
  const look = async () => {
    const c = selected.peek() as MediaItem | null;
    if (c?.kind !== 'media') return;
    const s = await working('watching', 'watch_fail', (job) => scenesIn(c, sense.peek() / 100, job));
    if (!s) { if (!found.peek()) panel.value = null; return; }
    // from times in the file to times on the timeline
    const out: number[] = [];
    let k = 0;
    for (let x = 0; x <= c.dur && k < s.length; x += 1 / 60) if (srcTime(c, x) >= s[k] - 1e-3) { out.push(c.start + x); k++; }
    found.value = out;
  };
  useEffect(() => { void look(); }, [i?.id]);
  if (i?.kind !== 'media') return null;
  const n = found.value;
  return (
    <Sheet title={t('scenes')}>
      <Slider label={t('sensitivity')} value={sense.value} min={0} max={100} def={50} onInput={(v) => { sense.value = v; void look(); }} />
      {n && <p class="hint">{n.length ? `${n.length} ${t('scenes_n')}` : t('scenes_0')}</p>}
      {!!n?.length && <Chips opts={n.map((x) => [String(x), clock(x - i.start)] as [string, string])} value="" onPick={(v) => thePlayer()?.seek(+v + 0.001)} />}
      <button type="button" class="btn pri big" disabled={!n?.length} onClick={() => { const r = splitMany(project.peek()!, i.id, n!); haptic(14); edit(r.p); sel.value = r.ids[0]; panel.value = null; say(`${r.ids.length - 1} ${t('scenes_n')}`); }}><Icon n="cut" s={20} />{t('cut_now')}</button>
    </Sheet>
  );
}
