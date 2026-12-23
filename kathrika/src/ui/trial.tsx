/** "Test this phone", a part of "Report a problem": one tap instead of a list of things to try. */
import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { needs, test, testing, trial, type Part } from '@/trial/trial';
import { freeBytes } from '@/lib/db';
import { clock, size } from './clock';
import { Icon } from './icons';
import { t, type Str } from './i18n';
import { thePlayer } from './state';

const LONG = 600, SHORT = 16;

const Row = ({ p, secs }: { p: Part; secs: number }) => (
  <li class={p.ok ? '' : 'bad'}><Icon n={p.ok ? 'check' : 'warn'} s={18} /><span>{t(`tp_${p.id}` as Str).replace('{n}', clock(secs))}</span><b>{p.says.startsWith('warm_') ? t(p.says as Str) : p.says}</b></li>
);

/** `onEnd`: there is something new for the report. */
export function Trial({ onEnd }: { onEnd: () => void }) {
  const x = trial.value, stop = useRef<AbortController | null>(null), free = useSignal<number | undefined>(undefined), low = free.value !== undefined && free.value < needs(LONG);
  useEffect(() => { void freeBytes().then((n) => { free.value = n; }); return () => stop.current?.abort(); }, []);
  const go = async (secs: number) => {
    thePlayer()?.pause();
    stop.current = new AbortController();
    try { await test(secs, stop.current.signal); } finally { stop.current = null; onEnd(); }
  };
  const good = x?.took !== undefined && x.parts.every((p) => p.ok);
  return (
    <section class="trl">
      <h3>{t('trial')}</h3>
      <p class="hint">{t('trial_hint')}</p>
      {x && (testing.value
        ? <div class="trl-n" role="status"><span>{t(`trial_${x.step}`)}</span><b>{Math.round(x.done * 100)}%</b><div class="bar"><i style={{ width: `${x.done * 100}%` }} /></div></div>
        : <p class={good ? 'trl-r' : 'trl-r bad'}>{t(x.took === undefined ? 'trial_cut' : good ? 'trial_good' : 'trial_bad')}</p>)}
      {!!x?.parts.length && <ul>{x.parts.map((p) => <Row key={p.id} p={p} secs={x.secs} />)}</ul>}
      {testing.value ? <button type="button" class="btn" onClick={() => stop.current?.abort()}>{t('stop')}</button> : <>
        <div class="trl-b"><button type="button" class="btn" onClick={() => void go(SHORT)}>{t('trial_short')}</button><button type="button" class="btn" disabled={low} onClick={() => void go(LONG)}>{t('trial_long')}</button></div>
        {low && <p class="hint">{t('trial_room').replace('{n}', size(needs(LONG)))}</p>}
      </>}
    </section>
  );
}
