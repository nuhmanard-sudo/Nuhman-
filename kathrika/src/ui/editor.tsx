/** The editing screen: top bar, picture, transport, and the timeline with its tools or an open panel. */
import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { covers, duration } from '@/engine/model';
import { keyAt } from '@/engine/ops';
import { haptic } from '@/platform';
import { addMediaFlow, deleteSel, keyHere, splitHere } from './actions';
import { ExportScreen, exporting } from './export';
import { Icon } from './icons';
import { t } from './i18n';
import { Preview } from './preview';
import { canRedo, canUndo, closeProject, edit, glError, panel, pick, project, promptBox, redo, say, sel, selected, thePlayer, undo } from './state';
import { clock, Timeline } from './timeline';
import { Toolbar } from './toolbar';
import { IconBtn } from './widgets';
import { AdjustPanel } from './panels/color';
import { BlendPanel, CanvasPanel, ChromaPanel, CropPanel, DenoisePanel, EasePanel, EdgePanel, MaskPanel, PlacePanel, SpeedPanel, VoicePanel, VolumePanel } from './panels/clip';
import { AnimPanel, FilterPanel, FxPanel, StickerPanel, TransPanel } from './panels/library';
import { BeatsPanel, MediaPanel, SoundPanel } from './panels/media';
import { CaptionsPanel } from './panels/captions';
import { TextPanel } from './panels/text';

const PANELS: Record<string, () => unknown> = {
  media: MediaPanel, sound: SoundPanel, text: TextPanel, sticker: StickerPanel, fx: FxPanel, filter: FilterPanel, adjust: AdjustPanel, anim: AnimPanel, trans: TransPanel,
  speed: SpeedPanel, volume: VolumePanel, voice: VoicePanel, denoise: DenoisePanel, beats: BeatsPanel, crop: CropPanel, mask: MaskPanel, edge: EdgePanel, chroma: ChromaPanel, blend: BlendPanel, place: PlacePanel, ease: EasePanel, canvas: CanvasPanel, captions: CaptionsPanel,
};
/** Panels that need room for a grid or a keyboard. */
const TALL = new Set(['media', 'sound', 'text', 'sticker', 'adjust', 'captions']);
export const full = signal(false);

export function Editor() {
  const p = project.value, pl = thePlayer(), pan = panel.value;
  useEffect(() => { pick.value = null; }, [pan?.id]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,[contenteditable]') || !pl || exporting.peek()) return;
      const cmd = e.ctrlKey || e.metaKey, step = 1 / (project.peek()?.fps ?? 30);
      if (e.key === ' ') { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); pl.toggle(); }
      else if (cmd && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (cmd && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') deleteSel();
      else if (e.key === 'ArrowLeft') pl.seek(pl.time.peek() - (e.shiftKey ? 1 : step));
      else if (e.key === 'ArrowRight') pl.seek(pl.time.peek() + (e.shiftKey ? 1 : step));
      else if (e.key.toLowerCase() === 's' && !cmd) splitHere();
      else if (e.key === 'Escape') { if (panel.peek()) panel.value = null; else sel.value = null; }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [pl]);
  if (glError.value) return <div class="empty"><Icon n="warn" s={34} /><p>{t('no_gl')}</p></div>;
  if (!p || !pl) return null;
  const Panel = pan ? PANELS[pan.id] as (() => preact.JSX.Element | null) : null;
  return (
    <div class={`ed ${pan ? 'open' : ''} ${pan && TALL.has(pan.id) ? 'tall' : ''} ${full.value ? 'full' : ''}`}>
      <header class="top">
        <IconBtn n="back" label={t('back')} onClick={() => void closeProject()} />
        <IconBtn n="undo" label={t('undo')} off={!canUndo.value} onClick={undo} />
        <IconBtn n="redo" label={t('redo')} off={!canRedo.value} onClick={redo} />
        <button type="button" class="title" onClick={async () => { const v = await promptBox(t('name'), p.name, t('save')); if (v !== null) edit((q) => ({ ...q, name: v.trim() })); }}>{p.name || t('untitled')}</button>
        <button type="button" class="btn pri" onClick={() => { pl.pause(); if (!duration(p)) return say('nothing_export'); panel.value = null; exporting.value = true; }}>{t('export')}</button>
      </header>
      <Preview />
      <Transport />
      <section class="low">
        <Timeline />
        {!pan && <MainAdd />}
        <Toolbar />
        {Panel && <Panel key={pan!.id} />}
      </section>
      {exporting.value && <ExportScreen />}
    </div>
  );
}

function Transport() {
  const p = project.value!, pl = thePlayer()!, i = selected.value, time = pl.time.value, on = pl.playing.value, end = duration(p);
  const keyed = !!i && 'tf' in i && covers(i, time), at = keyed && i.kf ? keyAt(i, time - i.start) : undefined;
  return (
    <div class="tp">
      <span class="tm"><b>{clock(time)}</b> / {clock(end)}</span>
      <button type="button" class="ib play" aria-label={on ? 'pause' : 'play'} onClick={() => { haptic(8); pl.toggle(); }} disabled={!end}><Icon n={on ? 'pause' : 'play'} s={26} /></button>
      <span class="tp-r">
        {pl.loading.value && <i class="spin" title={t('preparing_sound')} />}
        {keyed && <IconBtn n={at !== undefined ? 'keydel' : 'keyadd'} label={t('keyframe')} on={at !== undefined} onClick={keyHere} s={23} />}
        <IconBtn n="full" label={t('fullscreen')} on={full.value} onClick={() => { full.value = !full.value; }} s={21} />
      </span>
    </div>
  );
}

const MainAdd = () => <button type="button" class="plus" aria-label={t('add_clip')} onClick={() => addMediaFlow('main')}><Icon n="plus" s={24} w={2} /></button>;
