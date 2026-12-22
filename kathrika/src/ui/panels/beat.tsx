/** Choices for a video that is cut to music by itself. Every choice puts it together anew and plays it from the start. */
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { BEAT_MUSIC, JOINS } from '@/engine/beat';
import { soundLibrary, type SoundInfo } from '@/engine/audio/pcm';
import { assetOf } from '@/engine/media/assets';
import type { BeatPlan } from '@/engine/model';
import { beatVideo, importAll, PICTURES, SOUNDS } from '../actions';
import { Icon } from '../icons';
import { lang, t } from '../i18n';
import { project } from '../state';
import { Chips, chooseFiles, Seg, Sheet, Strip } from '../widgets';

export function BeatPanel() {
  const songs = useSignal<SoundInfo[]>([]), plan = project.value!.beat;
  useEffect(() => { void soundLibrary().then((l) => { songs.value = BEAT_MUSIC.map((id) => l.music.find((m) => m.id === id)).filter((m) => !!m); }); }, []);
  if (!plan) return null;
  const ml = lang.value === 'ml', set = (d: Partial<BeatPlan>) => void beatVideo({ ...plan, ...d }), own = plan.music.startsWith('music:') ? null : assetOf(plan.music);
  return (
    <Sheet title={t('beat_video')}>
      <h3>{t('music')}</h3>
      <div class="row"><Chips opts={[...(own ? [[own.id, own.name] as const] : []), ...songs.value.map((s) => ['music:' + s.id, ml ? s.ml : s.name] as const)]} value={plan.music} onPick={(music) => set({ music })} /></div>
      <h3>{t('pace')}</h3>
      <Seg opts={[['0', t('varied')], ['1', t('every_beat')], ['2', t('every_2')], ['4', t('every_4')]]} value={String(plan.pace)} onPick={(v) => set({ pace: +v })} />
      <h3>{t('transition')}</h3>
      <div class="row"><Chips opts={JOINS.map((j) => [j.id, ml ? j.ml : j.name] as const)} value={plan.join} onPick={(join) => set({ join })} /></div>
      <Strip class="row acts">
        <button type="button" class="pill" onClick={() => set({ seed: plan.seed + 1 })}><Icon n="shuffle" s={18} />{t('shuffle')}</button>
        <button type="button" class="pill" onClick={async () => { const got = (await importAll(await chooseFiles(PICTURES))).filter((a) => a.kind !== 'audio'); if (got.length) set({ clips: [...plan.clips, ...got.map((a) => a.id)] }); }}><Icon n="plus" s={18} />{t('add_clip')}</button>
        <button type="button" class="pill" onClick={async () => { const a = (await importAll(await chooseFiles(SOUNDS, false)))[0]; if (a && (a.kind === 'audio' || a.audio)) set({ music: a.id }); }}><Icon n="music" s={18} />{t('my_music')}</button>
      </Strip>
    </Sheet>
  );
}
