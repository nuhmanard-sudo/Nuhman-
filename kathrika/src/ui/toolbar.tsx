/** The row of tools at the bottom. It changes with what is selected. */
import { computed } from '@preact/signals';
import { stickerById } from '@/data';
import { canCut } from '@/engine/cut/cut';
import { assetOf, isLoop } from '@/engine/media/assets';
import type { AdjustItem, AnyItem, FxItem, Id, Project } from '@/engine/model';
import { find, hasKeys, markerAt, patch } from '@/engine/ops';
import { chooseFiles } from './files';
import { addArea, addSplitScreen, addText, copySel, deleteSel, detachSel, freezeSel, reverseSel, shiftClip, splitHere, stackLayer, toggleLayer } from './actions';
import { apartSel, combineSel, copyItems, copyLook, flag, groupSel, markHere, pasteItems, splitEverything, startChoosing, trimTo } from './arrange';
import { Icon, type IconName } from './icons';
import { MAX_CELLS } from '@/engine/collage';
import { t, type Str } from './i18n';
import { openCombined, syncSel } from './jobs';
import { PICTURES } from './actions';
import { swapping } from './preview';
import { signsOf } from './signs';
import { adding, chooseNone, clipAtHead, clipboard, edit, lookFrom, multi, onMain, panel, project, say, sel, selected, thePlayer } from './state';
import { Strip } from './widgets';

export type Group = 'add' | 'cut' | 'look' | 'shape' | 'sound' | 'order';
export interface Tool { g: Group; icon: IconName; label: Str; run(): void; off?: boolean; on?: boolean; warn?: boolean; /** Something was already done with it to the chosen layer. */ used?: boolean }
const tool = (g: Group, icon: IconName, label: Str, run: () => void, more?: Partial<Tool>): Tool => ({ g, icon, label, run, ...more });
const open = (g: Group, icon: IconName, label: Str, id: string, tab?: string, more?: Partial<Tool>) => tool(g, icon, label, () => { panel.value = { id, tab }; }, more);
const when = (yes: unknown, ...l: Tool[]): Tool[] => (yes ? l : []);
/** For the main menu: works on the clip under the line when nothing is chosen. */
const onClip = (f: () => void) => () => { const id = clipAtHead(); if (!id) return say('nothing_here'); sel.value = id; f(); };
const marked = computed(() => { const p = project.value, pl = thePlayer(); return !!p && !!pl && !!markerAt(p, pl.time.value); });

const root = (): Tool[] => [
  ...when(project.value?.beat, open('cut', 'beat', 'beat_video', 'beat')),
  tool('cut', 'cut', 'edit', onClip(() => {})),
  open('add', 'music', 'sound', 'sound'),
  tool('add', 'text', 'text', () => { addText(); panel.value = { id: 'text' }; }), open('add', 'style', 'titles', 'titles'),
  open('add', 'caption', 'captions', 'captions'), open('add', 'sticker', 'sticker', 'sticker'), open('add', 'overlay', 'overlay', 'media', 'over'),
  open('add', 'fx', 'effects', 'fx'), open('add', 'filter', 'filters', 'filter'), open('add', 'adjust', 'adjust', 'adjust'),
  open('add', 'canvas', 'canvas', 'canvas'), open('add', 'bg', 'background', 'canvas', 'bg'),
  // what fewer people need comes after what everybody needs
  open('add', 'brush', 'draw', 'draw'), tool('add', 'area', 'hide_area', addArea),
  ...(project.value?.collage ? [open('add', 'collage', 'collage', 'collage')] : when(!project.value?.photo, tool('add', 'collage', 'split_screen', async () => void addSplitScreen(await chooseFiles(PICTURES, MAX_CELLS))))),
  tool('order', 'flag', 'marker', markHere, { on: marked.value }),
  tool('order', 'select', 'select_many', startChoosing),
  ...when(clipboard.value, tool('order', 'paste', 'paste', pasteItems)),
  tool('order', 'split', 'split_all', splitEverything),
];

/** Tools that every kind of item has. */
const common = (i: AnyItem): Tool[] => [
  tool('order', 'copy', 'copy', copyItems), tool('order', 'roller', 'copy_look', copyLook), ...when(lookFrom.value && lookFrom.value.id !== i.id, open('order', 'wand', 'paste_look', 'look')),
  tool('order', 'select', 'select_many', startChoosing), ...when(i.group, tool('order', 'ungroup', 'ungroup', groupSel)),
  ...when(i.kind !== 'audio', tool('order', i.off ? 'eye' : 'eyeoff', i.off ? 'show' : 'hide', () => flag('off'), { on: !!i.off })), tool('order', 'lock', 'lock', () => flag('lock')),
];

/*
 * The order of every row: first what everybody needs for every clip (cutting, deleting, speed, loudness), then how it looks, then where it lies, and what
 * takes more care last. Delete is one of the first two or three, so that it is on the screen of the narrowest phone without a swipe.
 */
const tools = (i: AnyItem, main: boolean): Tool[] => { const has = new Set(signsOf(i).map((s) => s.w)); return toolsFor(i, main).map((x) => (has.has(x.label) ? { ...x, used: true } : x)); };
function toolsFor(i: AnyItem, main: boolean): Tool[] {
  if (i.lock) return [tool('order', 'unlock', 'unlock', () => flag('lock'), { on: true }), tool('order', 'copy', 'duplicate', copySel), tool('order', 'copy', 'copy', copyItems), tool('order', 'roller', 'copy_look', copyLook), tool('order', i.off ? 'eye' : 'eyeoff', i.off ? 'show' : 'hide', () => flag('off'))];
  const split = tool('cut', 'split', 'split', splitHere), del = tool('cut', 'trash', 'delete', deleteSel, { warn: true }), copy = tool('order', 'copy', 'duplicate', copySel);
  const ends = [tool('cut', 'triml', 'trim_l', () => trimTo('l')), tool('cut', 'trimr', 'trim_r', () => trimTo('r'))];
  const anim = open('look', 'anim', 'animation', 'anim'), blend = open('look', 'blend', 'blend', 'blend'), place = open('shape', 'move', 'position', 'place'), track = open('shape', 'target', 'track', 'track');
  const kf = when('kf' in i && hasKeys(i), open('shape', 'key', 'ease', 'ease'));
  const stack = [tool('order', 'up', 'stack_up', () => stackLayer(1)), tool('order', 'down', 'stack_down', () => stackLayer(-1))];
  const words = when(i.group && project.value!.layers.filter((l) => l.group === i.group && l.kind === 'text').length > (i.title ? 0 : 1), open('look', 'edit', 'title_words', 'titles', 'edit'));
  const over = (all?: boolean) => tool('order', 'layers', 'over_all', () => edit((p) => patch<FxItem | AdjustItem>(p, i.id, (x) => ({ ...x, all: !x.all || undefined }))), { on: !!all });
  switch (i.kind) {
    case 'media': {
      const a = assetOf(i.asset), video = a?.kind === 'video', file = video && !i.sub, sound = video && a.audio, k = project.value!.main.findIndex((m) => m.id === i.id), last = project.value!.main.length - 1, cutout = when(canCut(i), open('look', 'cutout', 'cutout', 'cutout'));
      if (i.cell !== undefined && project.value!.collage) return [
        tool('order', 'replace', 'swap', () => { swapping.value = i.id; }, { on: swapping.value === i.id }), del, open('cut', 'image', 'replace', 'media', 'replace'), open('add', 'collage', 'layouts', 'collage'),
        ...when(video, open('cut', 'speed', 'speed', 'speed')), ...when(sound, open('sound', 'volume', 'volume', 'volume')), ...ends, open('shape', 'crop', 'crop', 'crop'),
        anim, open('look', 'filter', 'filters', 'filter'), open('look', 'adjust', 'adjust', 'adjust'), open('look', 'fx', 'effects', 'fx'), open('look', 'opacity', 'opacity', 'blend'), ...when(i.filter || i.adj || i.lut || i.fx?.length, open('look', 'strength', 'strength', 'strength')),
        ...cutout, open('look', 'chroma', 'chroma', 'chroma'), ...common(i),
      ];
      return [
        // cutting, and what nearly every clip gets
        split, del, ...when(i.sub, tool('order', 'edit', 'open_in', openCombined), tool('order', 'apart', 'uncombine', apartSel)),
        ...when(video || isLoop(i.asset), open('cut', 'speed', 'speed', 'speed')), ...when(sound, open('sound', 'volume', 'volume', 'volume')),
        ...ends, open('shape', 'crop', 'crop', 'crop'), open('cut', 'replace', 'replace', 'media', 'replace'), copy,
        // how it looks
        anim, open('look', 'filter', 'filters', 'filter'), open('look', 'adjust', 'adjust', 'adjust'), open('look', 'fx', 'effects', 'fx'), open('look', 'opacity', 'opacity', 'blend'),
        ...when(i.filter || i.adj || i.lut || i.fx?.length, open('look', 'strength', 'strength', 'strength')),
        // where it lies
        ...when(main && last > 0, tool('order', 'prev', 'move_l', () => shiftClip(-1), { off: k <= 0 }), tool('order', 'next', 'move_r', () => shiftClip(1), { off: k >= last })),
        tool('order', main ? 'overlay' : 'layers', main ? 'to_overlay' : 'to_main', toggleLayer), ...(main ? [] : stack), place, ...when(main, open('shape', 'bg', 'background', 'canvas', 'bg')),
        // what takes more care
        ...cutout, open('shape', 'mask', 'mask', 'mask'), open('shape', 'border', 'border', 'edge'), open('look', 'chroma', 'chroma', 'chroma'), blend,
        tool('cut', 'freeze', 'freeze', () => void freezeSel()), ...when(file, tool('cut', 'reverse', 'reverse', () => void reverseSel(), { on: !!a?.rev }), open('cut', 'scenes', 'scenes', 'scenes')),
        ...when(sound, tool('sound', 'extract', 'extract', detachSel, { off: i.muted }), open('sound', 'voice', 'voice', 'voice'), open('sound', 'eq', 'eq', 'eq'), open('sound', 'denoise', 'denoise', 'denoise'), open('sound', 'silence', 'silence', 'silence')),
        ...when(sound && !main, tool('sound', 'sync', 'sync', () => void syncSel())),
        ...kf, ...when(file, open('look', 'steady', 'steady', 'steady')), open('look', 'mblur', 'mblur', 'mblur'), ...when(!main, track),
        ...common(i),
      ];
    }
    case 'text': return [open('look', 'edit', 'edit', 'text', 'kb'), del, ...words, open('look', 'style', 'presets', 'text', 'look'), open('look', 'font', 'font', 'text', 'font'), open('look', 'adjust', 'style', 'text', 'style'), anim, split, copy, ...ends, place, ...stack, open('look', 'caption', 'karaoke', 'text', 'hi'), blend, track, ...kf, ...common(i)];
    case 'sticker': {
      const d = stickerById(i.sticker), can = !!d?.color || d?.text !== undefined || i.sticker === 'emoji';
      const own = i.art ? [open('look', 'brush', 'edit', 'draw')] : [...when(can, open('look', 'edit', 'edit', 'sticker', 'edit')), open('look', 'replace', 'replace', 'sticker', 'swap')];
      return [own[0], del, ...own.slice(1), ...words, anim, split, copy, ...ends, place, ...stack, blend, track, ...kf, ...common(i)];
    }
    case 'fx': return [open('look', 'fx', 'effects', 'fx'), del, open('look', 'strength', 'strength', 'strength'), split, copy, ...ends, open('shape', 'area', 'area', 'area'), over(i.all), ...when(i.mask, track), ...kf, ...common(i)];
    case 'adjust': return [open('look', 'filter', 'filters', 'filter'), del, open('look', 'adjust', 'adjust', 'adjust'), open('look', 'strength', 'strength', 'strength'), split, copy, ...ends, open('shape', 'area', 'area', 'area'), over(i.all), ...when(i.mask, track), ...kf, ...common(i)];
    case 'audio': return [split, del, open('sound', 'volume', 'volume', 'volume'), open('cut', 'speed', 'speed', 'speed'), ...ends, copy, open('sound', 'beat', 'beats', 'beats'), open('sound', 'voice', 'voice', 'voice'), open('sound', 'eq', 'eq', 'eq'), open('sound', 'denoise', 'denoise', 'denoise'), open('sound', 'silence', 'silence', 'silence'), tool('sound', 'sync', 'sync', () => void syncSel()), ...kf, ...common(i)];
  }
}

/** Several items at once. */
function many(p: Project, ids: Id[]): Tool[] {
  const items = ids.flatMap((id) => { const f = find(p, id); return f ? [f.item] : []; }), off = !items.length, grouped = items.some((i) => i.group), hidden = !off && items.every((i) => i.off), locked = !off && items.every((i) => i.lock);
  return [
    tool('order', 'select', 'select_many', () => { adding.value = !adding.peek(); if (off) multi.value = null; }, { on: adding.value }),
    tool('cut', 'trash', 'delete', deleteSel, { off, warn: true }), tool('order', grouped ? 'ungroup' : 'group', grouped ? 'ungroup' : 'group', groupSel, { off: !grouped && items.length < 2 }), tool('order', 'combine', 'combine', combineSel, { off }),
    tool('order', 'copy', 'duplicate', copySel, { off }), tool('order', 'copy', 'copy', copyItems, { off }), ...when(lookFrom.value, open('order', 'wand', 'paste_look', 'look', undefined, { off })),
    tool('cut', 'split', 'split', splitHere, { off }), tool('cut', 'triml', 'trim_l', () => trimTo('l'), { off }), tool('cut', 'trimr', 'trim_r', () => trimTo('r'), { off }),
    tool('order', hidden ? 'eye' : 'eyeoff', hidden ? 'show' : 'hide', () => flag('off'), { off, on: hidden }), tool('order', locked ? 'unlock' : 'lock', locked ? 'unlock' : 'lock', () => flag('lock'), { off, on: locked }),
  ];
}
/** Nothing moves or sounds in a photo. */
const TIMED = new Set<Str>(['sound', 'captions', 'marker', 'split', 'split_all', 'trim_l', 'trim_r', 'speed', 'volume', 'animation', 'ease', 'steady', 'mblur', 'track', 'karaoke', 'freeze', 'reverse', 'scenes', 'to_overlay', 'to_main', 'move_l', 'move_r', 'combine', 'open_in', 'uncombine']);
const fits = (l: Tool[]) => { const p = project.value; return p?.photo ? l.filter((x) => !TIMED.has(x.label) && (x.g !== 'sound') && (x.label !== 'edit' || x.g !== 'cut' || p.main.length > 0)).map((x) => (x.g === 'cut' ? { ...x, g: 'order' as Group } : x)) : l; };
const current = (): Tool[] => { const i = selected.value; return fits(multi.value ? many(project.value!, [...multi.value]) : i ? tools(i, onMain.value) : root()); };
/** Everything there is to do right now. With nothing chosen: what can be added, and what can be done to the clip under the line. */
export function allTools(): Tool[] {
  const id = !multi.value && !selected.value && clipAtHead(), c = id && find(project.value!, id)?.item;
  return c ? [...current().filter((x) => x.label !== 'edit'), ...fits(tools(c, true)).filter((x) => x.label !== 'select_many').map((x) => ({ ...x, run: onClip(x.run) }))] : current();
}

export const ToolButton = ({ x, run }: { x: Tool; run(e: MouseEvent): void }) => <button type="button" class={`tool ${x.on ? 'on' : ''} ${x.warn ? 'warn' : ''}`} disabled={x.off} onClick={run}><Icon n={x.icon} s={23} />{x.used && <i role="img" aria-label={t('in_use')} />}<span>{t(x.label)}</span></button>;

/** Until when nobody can mean the tools that he taps on. */
let calm = 0;
/** For what stands in this row. When a tap makes the choice go away, as Delete does, other tools stand under the finger at once: a second quick tap was not meant for them. On a slow phone it
 *  waits until the first one is done, so what counts is when the finger came, and when the new tools were there to be seen. */
const row = (f: () => void) => (e: MouseEvent) => {
  const some = () => sel.peek() || multi.peek(), had = some();
  if (e.timeStamp < calm) return;
  f();
  if (had && !some()) { calm = Infinity; requestAnimationFrame(() => { calm = performance.now() + 250; }); }
};

export function Toolbar() {
  const i = selected.value, m = multi.value;
  return (
    <nav class={`bar ${i || m ? 'sub' : ''}`}>
      {(i || m) && <button type="button" class="bar-x" aria-label={t('back')} onClick={row(chooseNone)}><Icon n="down" s={22} /></button>}
      {m && <span class="bar-n">{m.size ? <><b>{m.size}</b><i>{t('n_chosen')}</i></> : t('choose_more')}</span>}
      <Strip class="bar-s" home={m ? '*' : i?.id}>
        {current().map((x, n) => <ToolButton key={x.label + x.icon + n} x={x} run={row(x.run)} />)}
      </Strip>
      <button type="button" class="bar-all" aria-label={t('all_tools')} title={t('all_tools')} onClick={() => { panel.value = { id: 'tools' }; }}><Icon n="grid" s={21} /></button>
    </nav>
  );
}
