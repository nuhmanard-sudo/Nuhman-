/** Ready-made titles: picked from a list, then filled with the person's own words. */
import { useMemo } from 'preact/hooks';
import { TITLE_CATS, TITLES, titleById, type TitleDef } from '@/data/titles';
import { newMedia, newProject, type LayerItem, type Project, type TextItem } from '@/engine/model';
import { placeTitle } from '@/engine/ops';
import { addTitle } from '../actions';
import { Icon } from '../icons';
import { nameOf, t } from '../i18n';
import { panel, project, sel, selected } from '../state';
import { Item, useShelf } from '../shelf';
import { Thumb } from '../thumbs';
import { Sheet } from '../widgets';
import { useSnap } from './library';
import { WordField } from './text';

const demoOf = (d: TitleDef, snap: string): { p: Project; dur: number } => {
  const { layers, dur } = d.make();
  return { dur, p: newProject({ w: 540, h: 540, main: [newMedia(snap, dur, { fit: 'fill', muted: true, adj: { exp: -0.3 } })], layers: placeTitle({ w: 540, h: 540 }, { layers, at: [0, 0] }) }) };
};
const isText = (l: LayerItem): l is TextItem => l.kind === 'text';

export function TitlePanel() {
  const i = selected.value, p = project.value!, group = i?.group, own = group ? p.layers.filter((l) => l.group === group) : [], texts = own.filter(isText).sort((a, b) => a.start - b.start || a.tf.y - b.tf.y), cur = own.find((l) => l.title)?.title;
  const shelf = useShelf('title', TITLES, TITLE_CATS), snap = useSnap(), demos = useMemo(() => new Map(TITLES.map((d) => [d.id, demoOf(d, snap)])), [snap]);
  if (panel.value?.tab === 'edit' && texts.length) {
    const d = cur ? titleById(cur) : undefined;
    return (
      <Sheet title={d ? nameOf(d) : t('titles')} tall extra={<button type="button" class="tx ic" onClick={() => { panel.value = { id: 'titles' }; }}><Icon n="replace" s={17} />{t('titles')}</button>}>
        {texts.map((l) => <div class="wf" key={l.id}><WordField i={l} /><button type="button" class="ib" aria-label={`${t('edit')}: ${l.text}`} onClick={() => { sel.value = l.id; panel.value = { id: 'text' }; }}><Icon n="edit" s={20} /></button></div>)}
        <p class="hint">{t('titles_hint')}</p>
      </Sheet>
    );
  }
  return (
    <Sheet title={t('titles')} tall tabs={shelf.tabs}>
      {shelf.field}
      <div class="grid mid">{shelf.items.map((d) => { const m = demos.get(d.id)!; return <Item key={d.id} lib="title" d={d} on={cur === d.id} onClick={() => { addTitle(d.id, cur ? group : undefined); panel.value = { id: 'titles', tab: 'edit' }; }}><Thumb p={m.p} w={112} h={112} at={m.dur * 0.55} loop={m.dur} /></Item>; })}</div>
    </Sheet>
  );
}
