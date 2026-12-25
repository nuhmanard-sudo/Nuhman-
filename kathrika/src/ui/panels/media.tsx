/** Photos, videos and moving backgrounds, and the beats of a song. */
import { useSignal } from '@preact/signals';
import { useMemo } from 'preact/hooks';
import { SCENES } from '@/data';
import { SCENE_CATS } from '@/data/scenes';
import { assetOf, assets, deleteAsset, type Asset } from '@/engine/media/assets';
import { speedNow, srcTime, type AudioItem } from '@/engine/model';
import { patch } from '@/engine/ops';
import { haptic, native } from '@/platform';
import { addMain, addOver, cutMainToBeats, findBeatsSel, importAll, PICTURES, replaceWith } from '../actions';
import { startFilming } from '../camera';
import { Icon } from '../icons';
import { t } from '../i18n';
import { inUse } from '../projects';
import { confirmBox, edit, now, panel, project, say, selected, thePlayer } from '../state';
import { Item, useShelf } from '../shelf';
import { Thumb } from '../thumbs';
import { clock } from '../timeline';
import { Cell, chooseFiles, Seg, Sheet, Strip, SWATCHES } from '../widgets';
import { setBg } from './clip';
import { demo } from './library';

const STOCK = SCENES.filter((s) => s.stock), STOCK_CATS = SCENE_CATS.filter((c) => STOCK.some((s) => s.cat === c[0]));

/* ------------------------------------------------------------------ photos and videos */

export function MediaPanel() {
  const to = panel.value?.tab ?? 'main', tab = useSignal<'mine' | 'stock' | 'color'>('mine'), shelf = useShelf('scene', STOCK, STOCK_CATS, [['all', t('all')]]), many = to === 'main' || to === 'over', picked = useSignal<string[]>([]);
  const list = [...assets.value.values()].filter((a) => !a.gone && (a.kind === 'video' || (a.kind === 'image' )) && ((to !== 'bg' && to !== 'cover') || a.kind === 'image')).sort((a, b) => b.created - a.created);
  const use = (l: Asset[]) => {
    if (!l.length) return;
    if (to === 'over') addOver(l);
    else if (to === 'replace') replaceWith(l[0]);
    else if (to === 'bg') { setBg({ t: 'image', asset: l[0].id }); panel.value = { id: 'canvas', tab: 'bg' }; }
    else if (to === 'cover') { edit((p) => ({ ...p, cover: { t: 0, asset: l[0].id } })); panel.value = { id: 'cover' }; }
    else addMain(l);
  };
  const open = async (browse = false) => use((await importAll(await chooseFiles(to === 'bg' || to === 'cover' ? 'image/*' : PICTURES, many, false, browse))).filter((a) => a.kind === 'video' || a.kind === 'image'));
  const android = native() === 'android';
  const tap = (id: string) => { if (!many) return use([assetOf(id)!]); picked.value = picked.value.includes(id) ? picked.value.filter((x) => x !== id) : [...picked.value, id]; };
  const drop = async (a: Asset) => {
    if (await inUse(a.id)) return say('file_used', undefined, 5000);
    if (await confirmBox(`${t('delete')}: ${a.name}?`, t('delete'), true)) await deleteAsset(a.id);
  };
  const scenes = useMemo(() => new Map(SCENES.map((s) => [s.id, demo('scene:' + s.id, {}, 6)])), []);
  if (to === 'replace' && selected.value?.kind !== 'media') return null; // Undo has just taken it away
  return (
    <Sheet title={to === 'replace' ? t('replace') : to === 'cover' ? t('cover') : to === 'bg' ? t('background') : t('add')} tall tabs={to === 'bg' || to === 'cover' ? undefined : <Seg small opts={[['mine', t('mine')], ['stock', t('stock')], ['color', t('colors')]]} value={tab.value} onPick={(v) => { tab.value = v; }} />}>
      {tab.value === 'mine' && (
        <>
          <div class={android ? 'from three' : 'from'}>
            <button type="button" class="btn pri" onClick={() => void open()}><Icon n="image" s={21} />{t(android ? 'gallery' : 'choose_files')}</button>
            {android && <button type="button" class="btn" onClick={() => void open(true)}><Icon n="file" s={21} />{t('files')}</button>}
            <button type="button" class="btn" onClick={() => startFilming((l) => use(to === 'bg' || to === 'cover' ? l.filter((a) => a.kind === 'image') : l))}><Icon n="camera" s={21} />{t('camera')}</button>
          </div>
          {!list.length && <p class="hint">{t('mine_empty')}</p>}
          <div class="grid big">{list.map((a) => <Cell key={a.id} on={picked.value.includes(a.id)} onClick={() => tap(a.id)} hold={() => drop(a)}><img src={a.thumb} alt="" loading="lazy" />{a.kind === 'video' && <em>{clock(a.dur)}</em>}{picked.value.includes(a.id) && <b>{picked.value.indexOf(a.id) + 1}</b>}</Cell>)}</div>
        </>
      )}
      {tab.value === 'stock' && <>{shelf.tabs}{shelf.field}<div class="grid big">{shelf.items.map((s) => <Item key={s.id} lib="scene" d={s} onClick={() => use([assetOf('scene:' + s.id)!])}><Thumb p={scenes.get(s.id)!} w={92} h={92} loop={6} /></Item>)}</div></>}
      {tab.value === 'color' && <div class="grid">{SWATCHES.map((c) => <Cell key={c} onClick={() => use([assetOf('color:' + c)!])}><i class="fillc" style={{ background: c }} /></Cell>)}</div>}
      {!!picked.value.length && <button type="button" class="btn pri float" onClick={() => use(picked.value.map((id) => assetOf(id)!).filter(Boolean))}>{t('add')} ({picked.value.length})</button>}
    </Sheet>
  );
}

/* ------------------------------------------------------------------ beats */

export function BeatsPanel() {
  const i = selected.value as AudioItem | null, bpm = useSignal<number | null>(null);
  void thePlayer()?.time.value;
  if (i?.kind !== 'audio') return null;
  const t0 = now() - i.start, at = srcTime(i, t0), beats = i.beats ?? [], near = beats.find((b) => Math.abs(b - at) < 0.07 * speedNow(i, t0));
  const set = (b: number[] | undefined) => edit((p) => patch<AudioItem>(p, i.id, (x) => ({ ...x, beats: b?.length ? b : undefined })));
  return (
    <Sheet title={t('beats')} onReset={beats.length ? () => set(undefined) : undefined}>
      <Strip class="row acts">
        <button type="button" class="pill" aria-label={t('play')} onClick={() => thePlayer()?.toggle()}><Icon n={thePlayer()?.playing.value ? 'pause' : 'play'} s={16} /></button>
        <button type="button" class="pill" onClick={async () => { bpm.value = await findBeatsSel(); }}><Icon n="beat" s={18} />{t('find_beats')}</button>
        <button type="button" class="pill" onClick={() => { haptic(10); set(near !== undefined ? beats.filter((b) => b !== near) : [...beats, at].sort((a, b) => a - b)); }}><Icon n={near !== undefined ? 'minus' : 'plus'} s={18} />{near !== undefined ? t('del_beat') : t('add_beat')}</button>
      </Strip>
      {bpm.value ? <p class="hint">{Math.round(bpm.value)} {t('beats_found')}</p> : !beats.length && <p class="hint">{t('beat_hint')}</p>}
      {beats.length > 1 && project.value!.main.length > 1 && <><h3>{t('cut_to_beat')}</h3><Strip class="row acts">{([[1, 'every_beat'], [2, 'every_2'], [4, 'every_4']] as const).map(([n, k]) => <button type="button" key={n} class="pill" onClick={() => cutMainToBeats(n)}>{t(k)}</button>)}</Strip></>}
    </Sheet>
  );
}
