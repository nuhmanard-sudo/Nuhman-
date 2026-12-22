/** Everything that lies in a picture, side by side from the bottom up. Takes the timeline's place while a photo is edited. */
import { useEffect, useRef } from 'preact/hooks';
import { assetOf } from '@/engine/media/assets';
import type { AnyItem, LayerItem } from '@/engine/model';
import { addMediaFlow, labelOf } from './actions';
import { Icon } from './icons';
import { t } from './i18n';
import { panel, project, sel } from './state';
import { full } from './editor';
import { StickerThumb } from './thumbs';
import { IconBtn } from './widgets';

const order = (l: LayerItem) => ((l.kind === 'fx' || l.kind === 'adjust') && !l.all ? 0 : l.kind === 'media' ? 1000 : l.kind === 'text' || l.kind === 'sticker' ? 2000 : 3000) + l.lane;

function Picture({ i }: { i: AnyItem }) {
  if (i.kind === 'media') { const a = assetOf(i.asset); return a?.thumb ? <img src={a.thumb} alt="" /> : i.asset.startsWith('color:') ? <i style={{ background: i.asset.slice(6) }} /> : <Icon n="image" s={20} />; }
  if (i.kind === 'sticker') return i.art ? <Icon n="brush" s={20} /> : <StickerThumb id={i.sticker} s={38} text={i.text} color={i.color} />;
  return <Icon n={i.kind === 'text' ? 'text' : i.kind === 'fx' ? 'fx' : 'adjust'} s={20} />;
}

export function Layers() {
  const p = project.value!, ref = useRef<HTMLDivElement>(null), list: AnyItem[] = [...p.main, ...[...p.layers].sort((a, b) => order(a) - order(b))];
  useEffect(() => { ref.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [sel.value]);
  return (
    <div class="lys">
      <div class="lys-s" ref={ref}>
        {list.map((i) => <button type="button" key={i.id} class={`ly ${sel.value === i.id ? 'on' : ''} ${i.off ? 'off' : ''}`} aria-label={labelOf(i) || t(i.kind === 'media' ? 'as_photo' : i.kind === 'fx' ? 'effects' : 'sticker')} aria-pressed={sel.value === i.id} onClick={() => { sel.value = sel.peek() === i.id ? null : i.id; }}>
          <span><Picture i={i} />{(i.off || i.lock) && <em><Icon n={i.off ? 'eyeoff' : 'lock'} s={12} /></em>}</span>{i.kind === 'text' && <b>{i.text.split('\n')[0]}</b>}
        </button>)}
        <button type="button" class="ly add" aria-label={t('add_clip')} onClick={() => addMediaFlow('over')}><span><Icon n="plus" s={22} /></span></button>
      </div>
      <IconBtn n="opts" label={t('view_opts')} on={panel.value?.id === 'view'} onClick={() => { panel.value = panel.peek()?.id === 'view' ? null : { id: 'view' }; }} s={21} />
      <IconBtn n="full" label={t('fullscreen')} on={full.value} onClick={() => { full.value = !full.value; }} s={20} />
    </div>
  );
}
