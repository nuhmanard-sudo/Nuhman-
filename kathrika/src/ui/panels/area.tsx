/** Limits an effect or colours to a part of the picture. Mostly used to hide a face, a number or a name. */
import { areaMask, clamp, maskAt, type AdjustItem, type FxItem, type Mask } from '@/engine/model';
import { patch } from '@/engine/ops';
import { Icon } from '../icons';
import { t } from '../i18n';
import { edit, now, panel, project, selected, thePlayer } from '../state';
import { Chips, ColorRow, Seg, Sheet, Slider, Strip, Toggle } from '../widgets';
import { setMask } from './mask';

const WAYS = ['pixelate', 'blur', 'cover'];

export function AreaPanel() {
  const i = selected.value;
  void thePlayer()?.time.value;
  if (i?.kind !== 'fx' && i?.kind !== 'adjust') return null;
  const m = i.mask && maskAt(i, clamp(now() - i.start, 0, i.dur)), hides = i.kind === 'fx' && WAYS.includes(i.fx.id), fx = i.kind === 'fx' ? i.fx : null;
  const put = (d: Partial<FxItem>, tag = '') => edit((p) => patch<FxItem | AdjustItem>(p, i.id, (x) => ({ ...x, ...d }) as FxItem), tag && tag + i.id);
  const shape = !m ? 'all' : m.type === 'rect' || m.type === 'circle' ? m.type : 'more';
  return (
    <Sheet title={t(hides && m ? 'hide_area' : 'area')}>
      {hides && fx && <Seg opts={[['pixelate', t('mosaic')], ['blur', t('blur')], ['cover', t('color')]]} value={fx.id as 'blur'} onPick={(id) => put({ fx: { id, amt: id === 'cover' ? 1 : 0.8, speed: 1, ...(id === 'pixelate' ? { a: 1 } : {}) } })} />}
      {hides && fx && (fx.id === 'cover' ? <ColorRow value={fx.color ?? '#101010'} onPick={(color) => put({ fx: { ...fx, color } }, 'cover')} /> : <Slider label={t('intensity')} value={Math.round(fx.amt * 100)} min={0} max={100} def={80} onInput={(v) => put({ fx: { ...fx, amt: v / 100 } }, 'amt')} />)}
      <Chips opts={[['rect', t('box')], ['circle', t('oval')], ['more', t('more_shapes')], ['all', t('whole_pic')]]} value={shape} onPick={(v) => {
        if (v === 'more') { if (!m) put({ mask: areaMask(project.peek()!, 'rect') }); panel.value = { id: 'mask' }; }
        else if (v === 'all') put({ mask: undefined, kf: i.kf?.str && { str: i.kf.str } });
        else if (m) setMask(i.id, { type: v as Mask['type'], round: v === 'rect' ? 0.15 : 0, id: undefined }, '');
        else put({ mask: areaMask(project.peek()!, v as Mask['type']) });
      }} />
      {m && (
        <div class="ctl">
          <Slider label={t('feather')} value={Math.round(m.feather * 100)} min={0} max={100} onInput={(v) => setMask(i.id, { feather: v / 100 }, 'mf')} />
          <Toggle label={t('around_it')} on={m.invert} onSet={(v) => setMask(i.id, { invert: v }, '')} />
        </div>
      )}
      {m && !project.value!.photo && <Strip class="row acts"><button type="button" class="pill" onClick={() => { panel.value = { id: 'track' }; }}><Icon n="target" s={18} />{t('track')}</button></Strip>}
      {m && <p class="hint">{t('area_hint')}</p>}
    </Sheet>
  );
}
