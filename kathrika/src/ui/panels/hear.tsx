/** Captions from what is said in the video: choose how, fetch the model once, and watch it listen. */
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { bytesOf, modelFor, MODELS, type Tongue } from '@/engine/recognise/models';
import { hosted } from '@/platform';
import { size } from '../clock';
import { Icon } from '../icons';
import { t, type Str } from '../i18n';
import { captionsFromSpeech, hearing, keptModels, lookForModels, memory, stopHearing, suited } from '../speech';
import { atWork } from '../state';

const WAYS: [Tongue, Str, Str][] = [['ml', 'sp_ml', 'sp_ml_hint'], ['ml-small', 'sp_small', 'sp_small_hint'], ['en', 'sp_en', 'sp_en_hint']];

/** `done`: whether there are lines now. */
export function Hear({ done }: { done(ok: boolean): void }) {
  const way = useSignal<Tongue>(suited()), h = hearing.value;
  useEffect(() => { void lookForModels(); atWork.value = hearing; return () => { atWork.value = null; stopHearing(); }; }, []);
  if (h) return (
    <div class="hear-n" role="status">
      <span>{t(`sp_step_${h.step}`)}</span><b>{h.step === 'load' ? '' : `${Math.round(h.done * 100)}%`}</b>
      <div class="bar"><i class={h.step === 'load' ? 'free' : ''} style={h.step === 'load' ? undefined : { width: `${h.done * 100}%` }} /></div>
      <small>{h.step === 'hear' && h.lines ? t('sp_lines').replace('{n}', String(h.lines)) : t('sp_wait')}</small>
      <button type="button" class="btn" onClick={stopHearing}>{t('stop')}</button>
    </div>
  );
  // a claude.ai page may fetch nothing from other sites, so no model can get there
  if (hosted()) return <div class="hear"><p class="hint">{t('cap_hear_hint')}</p><p class="hint bad">{t('net_blocked')}</p></div>;
  const m = MODELS[modelFor(way.value)], have = keptModels.value.includes(m.id);
  return (
    <div class="hear">
      <p class="hint">{t('cap_hear_hint')}</p>
      <div role="radiogroup" aria-label={t('cap_hear')}>
        {WAYS.map(([id, name, hint]) => {
          const x = MODELS[modelFor(id)], on = way.value === id;
          return (
            <button key={id} type="button" role="radio" aria-checked={on} class={on ? 'li on' : 'li'} onClick={() => { way.value = id; }}>
              <Icon n={on ? 'check' : 'mic'} s={21} /><span>{t(name)}<small>{t(hint)} {keptModels.value.includes(x.id) ? t('sp_have') : t('sp_get').replace('{n}', size(bytesOf(x)))}</small></span>
            </button>
          );
        })}
      </div>
      {way.value === 'ml' && memory() < m.needs && <p class="hint bad">{t('sp_low')}</p>}
      <button type="button" class="btn pri big" onClick={async () => done(await captionsFromSpeech(way.value))}><Icon n="mic" s={20} />{t(have ? 'sp_start' : 'sp_get_start')}</button>
    </div>
  );
}
