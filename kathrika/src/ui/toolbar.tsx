/** The row of tools at the bottom. It changes with what is selected. */
import { useEffect, useRef } from 'preact/hooks';
import { stickerById } from '@/data';
import { assetOf } from '@/engine/media/assets';
import type { AdjustItem, AnyItem, FxItem } from '@/engine/model';
import { patch } from '@/engine/ops';
import { addText, copySel, deleteSel, detachSel, freezeSel, reverseSel, shiftClip, splitHere, stackLayer, toggleLayer } from './actions';
import { Icon, type IconName } from './icons';
import { t, type Str } from './i18n';
import { clipAtHead, edit, onMain, panel, project, say, sel, selected } from './state';

interface Tool { icon: IconName; label: Str; run(): void; off?: boolean; on?: boolean; warn?: boolean }
const open = (id: string, tab?: string) => () => { panel.value = { id, tab }; };
/** For the main menu: works on the clip under the line when nothing is chosen. */
const onClip = (f: () => void) => () => { const id = clipAtHead(); if (!id) return say('nothing_here'); sel.value = id; f(); };

const root = (): Tool[] => [
  { icon: 'cut', label: 'edit', run: onClip(() => {}) },
  { icon: 'music', label: 'sound', run: open('sound') },
  { icon: 'text', label: 'text', run: () => { addText(); panel.value = { id: 'text' }; } },
  { icon: 'caption', label: 'captions', run: open('captions') },
  { icon: 'overlay', label: 'overlay', run: open('media', 'over') },
  { icon: 'sticker', label: 'sticker', run: open('sticker') },
  { icon: 'fx', label: 'effects', run: open('fx') },
  { icon: 'filter', label: 'filters', run: open('filter') },
  { icon: 'adjust', label: 'adjust', run: open('adjust') },
  { icon: 'canvas', label: 'canvas', run: open('canvas') },
  { icon: 'bg', label: 'background', run: open('canvas', 'bg') },
];

function tools(i: AnyItem, main: boolean): Tool[] {
  const split: Tool = { icon: 'split', label: 'split', run: splitHere }, del: Tool = { icon: 'trash', label: 'delete', run: deleteSel, warn: true }, copy: Tool = { icon: 'copy', label: 'duplicate', run: copySel };
  const anim: Tool = { icon: 'anim', label: 'animation', run: open('anim') }, blend: Tool = { icon: 'blend', label: 'blend', run: open('blend') }, place: Tool = { icon: 'move', label: 'position', run: open('place') };
  const kf = 'kf' in i && i.kf ? [{ icon: 'key', label: 'ease', run: open('ease') } as Tool] : [];
  const order: Tool[] = [{ icon: 'up', label: 'arrange', run: () => stackLayer(1) }, { icon: 'down', label: 'arrange', run: () => stackLayer(-1) }];
  switch (i.kind) {
    case 'media': {
      const a = assetOf(i.asset), video = a?.kind === 'video', sound = video && a.audio, k = project.value!.main.findIndex((m) => m.id === i.id), last = project.value!.main.length - 1;
      return [
        split,
        ...(video || a?.kind === 'scene' ? [{ icon: 'speed', label: 'speed', run: open('speed') } as Tool] : []),
        ...(sound ? [{ icon: 'volume', label: 'volume', run: open('volume') } as Tool] : []),
        anim,
        { icon: 'filter', label: 'filters', run: open('filter') }, { icon: 'adjust', label: 'adjust', run: open('adjust') }, { icon: 'fx', label: 'effects', run: open('fx') },
        del,
        { icon: 'crop', label: 'crop', run: open('crop') }, { icon: 'mask', label: 'mask', run: open('mask') }, { icon: 'border', label: 'border', run: open('edge') }, { icon: 'chroma', label: 'chroma', run: open('chroma') }, blend, { icon: 'opacity', label: 'opacity', run: open('blend') }, place, ...kf,
        ...(sound ? [{ icon: 'voice', label: 'voice', run: open('voice') }, { icon: 'denoise', label: 'denoise', run: open('denoise') }, { icon: 'extract', label: 'extract', run: detachSel, off: i.muted }] as Tool[] : []),
        { icon: 'replace', label: 'replace', run: open('media', 'replace') }, { icon: 'freeze', label: 'freeze', run: () => void freezeSel() },
        ...(video ? [{ icon: 'reverse', label: 'reverse', run: () => void reverseSel(), on: !!a.rev } as Tool] : []),
        copy, { icon: main ? 'overlay' : 'layers', label: main ? 'to_overlay' : 'to_main', run: toggleLayer },
        ...(main && last > 0 ? [{ icon: 'prev', label: 'move_l', run: () => shiftClip(-1), off: k <= 0 }, { icon: 'next', label: 'move_r', run: () => shiftClip(1), off: k >= last }] as Tool[] : []),
        ...(main ? [] : order),
      ];
    }
    case 'text': return [{ icon: 'edit', label: 'edit', run: open('text', 'kb') }, { icon: 'style', label: 'presets', run: open('text', 'look') }, { icon: 'font', label: 'font', run: open('text', 'font') }, { icon: 'adjust', label: 'style', run: open('text', 'style') }, anim, split, del, copy, { icon: 'caption', label: 'karaoke', run: open('text', 'hi') }, blend, place, ...kf, ...order];
    case 'sticker': { const d = stickerById(i.sticker), can = !!d?.color || d?.text !== undefined || i.sticker === 'emoji'; return [...(can ? [{ icon: 'edit', label: 'edit', run: open('sticker', 'edit') } as Tool] : []), anim, { icon: 'replace', label: 'replace', run: open('sticker', 'swap') }, split, del, copy, blend, place, ...kf, ...order]; }
    case 'fx': return [{ icon: 'fx', label: 'effects', run: open('fx') }, split, del, copy, { icon: 'layers', label: 'over_all', on: !!i.all, run: () => edit((p) => patch<FxItem>(p, i.id, (x) => ({ ...x, all: !x.all || undefined }))) }];
    case 'adjust': return [{ icon: 'filter', label: 'filters', run: open('filter') }, { icon: 'adjust', label: 'adjust', run: open('adjust') }, split, del, copy, { icon: 'layers', label: 'over_all', on: !!i.all, run: () => edit((p) => patch<AdjustItem>(p, i.id, (x) => ({ ...x, all: !x.all || undefined }))) }];
    case 'audio': return [split, { icon: 'volume', label: 'volume', run: open('volume') }, { icon: 'beat', label: 'beats', run: open('beats') }, { icon: 'speed', label: 'speed', run: open('speed') }, del, { icon: 'voice', label: 'voice', run: open('voice') }, { icon: 'denoise', label: 'denoise', run: open('denoise') }, copy];
  }
}

export function Toolbar() {
  const i = selected.value, ref = useRef<HTMLDivElement>(null), list = i ? tools(i, onMain.value) : root();
  useEffect(() => { ref.current?.scrollTo({ left: 0 }); }, [i?.id, i?.kind]);
  return (
    <nav class={`bar ${i ? 'sub' : ''}`}>
      {i && <button type="button" class="bar-x" aria-label={t('back')} onClick={() => { sel.value = null; }}><Icon n="down" s={22} /></button>}
      <div class="bar-s" ref={ref}>
        {list.map((x, n) => <button type="button" key={x.label + x.icon + n} class={`tool ${x.on ? 'on' : ''} ${x.warn ? 'warn' : ''}`} disabled={x.off} onClick={x.run}><Icon n={x.icon} s={23} /><span>{t(x.label)}</span></button>)}
      </div>
    </nav>
  );
}
