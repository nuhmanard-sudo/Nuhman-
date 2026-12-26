/** The editing screen: top bar, picture, transport, and the timeline with its tools or an open panel. */
import { useSignalEffect } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { covers, duration, seenAt, type AnyItem } from '@/engine/model';
import { keyAt, type KeySet } from '@/engine/ops';
import { haptic } from '@/platform';
import { deleteSel, keyHere, keySet, splitHere } from './actions';
import { copyItems, goToTime, groupSel, jump, markHere, pasteItems, step, trimTo } from './arrange';
import { filming } from './camera';
import { ExportScreen, exporting } from './export';
import { wanted } from './files';
import { Icon } from './icons';
import { t } from './i18n';
import { Layers } from './layers';
import { Preview, swapping } from './preview';
import { Unkept } from './room';
import { atWork, canRedo, canUndo, chooseNone, closePanel, closeProject, covered, edit, full, glError, leave, levels, multi, panel, pick, project, promptBox, redo, say, sel, selected, thePlayer, undo } from './state';
import { clock, Timeline } from './timeline';
import { Toolbar } from './toolbar';
import { IconBtn, stays } from './widgets';
import { CutoutPanel } from './panels/cutout';
import { CoverPanel, LookPanel, MarkersPanel, ToolsPanel, ViewPanel } from './panels/arrange';
import { AdjustPanel } from './panels/color';
import { BlendPanel, CanvasPanel, ChromaPanel, CropPanel, DenoisePanel, EasePanel, EdgePanel, PlacePanel, SpeedPanel, VoicePanel, VolumePanel } from './panels/clip';
import { DrawPanel } from './panels/draw';
import { AnimPanel, FilterPanel, FxPanel, StickerPanel } from './panels/library';
import { TransPanel } from './panels/trans';
import { AreaPanel } from './panels/area';
import { MaskPanel } from './panels/mask';
import { BeatPanel } from './panels/beat';
import { CollagePanel } from './panels/collage';
import { SoundPanel, speaking } from './panels/audio';
import { BeatsPanel, MediaPanel } from './panels/media';
import { BlurPanel, ScenesPanel, SteadyPanel, StrengthPanel, TrackPanel } from './panels/motion';
import { EqPanel, SilencePanel } from './panels/sound';
import { TitlePanel } from './panels/titles';
import { CaptionsPanel } from './panels/captions';
import { TextPanel } from './panels/text';

const PANELS: Record<string, () => unknown> = {
  media: MediaPanel, sound: SoundPanel, text: TextPanel, sticker: StickerPanel, fx: FxPanel, filter: FilterPanel, adjust: AdjustPanel, anim: AnimPanel, trans: TransPanel,
  speed: SpeedPanel, volume: VolumePanel, voice: VoicePanel, denoise: DenoisePanel, beats: BeatsPanel, crop: CropPanel, mask: MaskPanel, edge: EdgePanel, cutout: CutoutPanel, chroma: ChromaPanel, blend: BlendPanel, place: PlacePanel, ease: EasePanel, canvas: CanvasPanel, captions: CaptionsPanel,
  tools: ToolsPanel, view: ViewPanel, markers: MarkersPanel, look: LookPanel, cover: CoverPanel,
  steady: SteadyPanel, mblur: BlurPanel, strength: StrengthPanel, track: TrackPanel, scenes: ScenesPanel, eq: EqPanel, silence: SilencePanel, draw: DrawPanel, titles: TitlePanel, collage: CollagePanel, area: AreaPanel, beat: BeatPanel,
};
/** Panels that need room for a grid or a keyboard. */
const TALL = new Set(['media', 'sound', 'text', 'titles', 'sticker', 'adjust', 'captions', 'tools', 'mask']);
/** Tools for the chosen item, whose effect is seen in the picture. */
const SHOWS = new Set(['text', 'sticker', 'fx', 'filter', 'adjust', 'speed', 'crop', 'mask', 'edge', 'cutout', 'chroma', 'blend', 'place', 'steady', 'mblur', 'strength', 'area', 'look']);

export function Editor() {
  const p = project.value, pl = thePlayer(), pan = panel.value, inside = levels.value.at(-1), low = useRef<HTMLElement>(null);
  // before the effects of the sheet that opens: one of them begins with picking a colour
  useLayoutEffect(() => { pick.value = null; swapping.value = null; }, [pan?.id, sel.value]);
  // the line can be anywhere when a clip is chosen: its tools bring it into view, past the start or before the end of its animation
  useEffect(() => {
    const i = selected.peek(), at = pl?.time.peek() ?? 0;
    if (!pan || !pl || !i || i.kind === 'audio' || !SHOWS.has(pan.id) || covers(i, at)) return;
    const a = 'anim' in i ? i.anim : undefined;
    // where the film is over, its last picture is still there, but nothing that has moved out by then
    if (!a?.out && covers(i, seenAt(project.peek()!, at))) return;
    pl.pause();
    pl.seek(at < i.start ? i.start + Math.min(a?.in?.dur ?? 0, i.dur / 2) + 0.001 : i.start + i.dur - Math.min(a?.out?.dur ?? 0, i.dur / 2) - 0.04);
  }, [pan?.id, sel.value]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,[contenteditable]') || !pl || exporting.peek() || wanted.peek() || filming.peek() || covered.peek()) return;
      const cmd = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (atWork.peek()?.peek() && (cmd || !/^( |Escape|Arrow.*)$/.test(e.key))) return; // the film may be watched meanwhile, and Escape asks
      if (e.key === ' ') { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); pl.toggle(); }
      else if (cmd && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (cmd && k === 'y') { e.preventDefault(); redo(); }
      else if (cmd && k === 'c') copyItems();
      else if (cmd && k === 'v') pasteItems();
      else if (cmd && k === 'g') { e.preventDefault(); groupSel(); }
      else if (cmd || e.altKey) return;
      else if (e.key === 'Delete' || e.key === 'Backspace') deleteSel();
      else if (e.key === 'ArrowLeft') { if (e.shiftKey) pl.seek(pl.time.peek() - 1); else step(-1); }
      else if (e.key === 'ArrowRight') { if (e.shiftKey) pl.seek(pl.time.peek() + 1); else step(1); }
      else if (e.key === 'ArrowUp') jump(-1);
      else if (e.key === 'ArrowDown') jump(1);
      else if (k === 's') splitHere();
      else if (k === 'q') trimTo('l');
      else if (k === 'w') trimTo('r');
      else if (k === 'm') markHere();
      else if (e.key === 'Escape') { if (full.peek()) full.value = false; else if (panel.peek()) void closePanel(); else chooseNone(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [pl]);
  // Undo can take away the item that the open panel belongs to. A panel with nothing in it closes: it would keep an empty place, and the picture would go on showing what was cropped in it
  useLayoutEffect(() => { if (panel.peek() && low.current && !low.current.querySelector('.sheet')) panel.value = null; });
  // what lies behind the cover of a panel at work is out of reach for a keyboard and a screen reader as well
  useSignalEffect(() => { const on = !!atWork.value?.value; for (const e of document.querySelectorAll<HTMLElement>('.ed > .top, .ed > .pv, .tm, .tp-r, .low > :not(.sheet)')) e.inert = on; });
  if (glError.value) return <div class="empty"><Icon n="warn" s={34} /><p>{t('no_gl')}</p></div>;
  if (!p || !pl) return null;
  const Panel = pan ? PANELS[pan.id] as (() => preact.JSX.Element | null) : null;
  // while somebody speaks, the ways out end that first, as closing its panel does: without its film a voice has no place
  const out = () => { if (speaking.peek()) panel.value = null; else if (inside) leave(); else void closeProject(); };
  return (
    <div class={`ed ${pan ? 'open' : ''} ${pan && TALL.has(pan.id) ? 'tall' : ''} ${full.value ? 'full' : ''} ${p.photo ? 'photo' : ''}`}>
      <header class="top">
        <IconBtn n="back" label={t('back')} onClick={out} />
        <IconBtn n="undo" label={t('undo')} off={!canUndo.value} onClick={undo} />
        <IconBtn n="redo" label={t('redo')} off={!canRedo.value} onClick={redo} />
        {inside ? <b class="title lv">{t(inside.what)}</b> : <button type="button" class="title" dir="auto" onClick={async () => { const v = await promptBox(t('name'), p.name, t('save')); if (v !== null) edit((q) => ({ ...q, name: v.trim() })); }}>{p.name || t('untitled')}</button>}
        <Unkept />
        {inside ? <button type="button" class="btn acc" onClick={out}>{t('done')}</button> : <button type="button" class="btn pri" onClick={() => { pl.pause(); if (!duration(p)) return say('nothing_export'); panel.value = null; exporting.value = true; }}>{t('export')}</button>}
      </header>
      <Preview />
      {!p.photo && <Transport />}
      <section class="low" ref={low}>
        {p.photo ? <Layers /> : <Timeline />}
        <Toolbar />
        {Panel && <Panel key={`${pan!.id} ${!!pan!.all}`} />}
      </section>
      <Hold />
      {exporting.value && <ExportScreen />}
    </div>
  );
}

/** While a panel is at work, a tap beside it is no tap on the clips or the buttons there, which would close it: it asks, like every other way out. Only the film may be played meanwhile. */
const Hold = () => (atWork.value?.value ? <div class="hold" onClick={() => void closePanel()} /> : null);

/** Whether this setting of an item can change over time. */
const canKey = (i: AnyItem, set: KeySet) => (set === 'place' ? 'tf' in i : set === 'vol' ? 'vol' in i : set === 'mask' ? 'mask' in i && !!i.mask : i.kind === 'fx' || i.kind === 'adjust' || (i.kind === 'media' && !!(i.filter || i.adj || i.lut || i.fx?.length)));

function Transport() {
  const p = project.value!, pl = thePlayer()!, i = multi.value ? null : selected.value, time = pl.time.value, on = pl.playing.value, end = duration(p), set = i ? keySet(i) : 'place';
  const keyed = !!i && !i.lock && covers(i, seenAt(p, time)) && canKey(i, set), at = keyed && 'kf' in i && i.kf ? keyAt(i, time - i.start, set) : undefined;
  return (
    <div class="tp">
      <button type="button" class="tm" aria-label={t('goto_time')} onClick={() => void goToTime()}><b>{clock(time)}</b><span>/ {clock(end)}</span>{pl.loading.value && <i class="spin" title={t('preparing_sound')} />}</button>
      <span class="tp-c">
        <Step d={-1} /><button type="button" class="ib play" aria-label={t(on ? 'pause' : 'play')} onClick={() => { haptic(8); pl.toggle(); }} disabled={!end}><Icon n={on ? 'pause' : 'play'} s={26} /></button><Step d={1} />
      </span>
      <span class="tp-r">
        {keyed && <IconBtn n={at !== undefined ? 'keydel' : 'keyadd'} label={t('keyframe')} on={at !== undefined} onClick={keyHere} s={23} />}
        <IconBtn n="opts" label={t('view_opts')} on={panel.value?.id === 'view'} onClick={() => { panel.value = panel.peek()?.id === 'view' ? null : { id: 'view' }; }} s={21} />
        <IconBtn n="full" label={t('fullscreen')} on={full.value} onClick={() => { full.value = !full.value; }} s={20} />
      </span>
    </div>
  );
}
/** One frame per tap. Held down, it goes to the next cut. */
function Step({ d }: { d: 1 | -1 }) {
  const wait = useRef(() => {}), held = useRef(false), stop = () => wait.current();
  return <button type="button" class="ib fr" aria-label={t(d < 0 ? 'frame_back' : 'frame_on')} onPointerDown={() => { held.current = false; stop(); wait.current = stays(420, () => { held.current = true; thePlayer()?.pause(); jump(d); }); }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()} onClick={(e) => { const was = held.current && e.detail /* a key taps without a finger, and so did not hold */; held.current = false; if (!was) { thePlayer()?.pause(); step(d); } }}><Icon n={d < 0 ? 'stepl' : 'stepr'} s={18} /></button>;
}
