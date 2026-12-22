/** Who has to be named in a finished video, ready to copy. Nothing is shown for a video that needs no names. */
import { creditLine } from '@/data/audio/online';
import { duration, newText, TEXT0, TF0, type Project } from '@/engine/model';
import { addLayer } from '@/engine/ops';
import { copyText } from '@/platform';
import { Icon } from './icons';
import { t } from './i18n';
import { creditsOf, creditsText } from './online';
import { edit, say, seal } from './state';
import { Strip } from './widgets';

export function Credits({ p }: { p: Project }) {
  const l = creditsOf(p);
  if (!l.length) return null;
  const line = l.map(creditLine).join('\n'), there = p.layers.some((i) => i.kind === 'text' && i.text === line);
  const put = () => {
    const end = duration(p), dur = Math.min(4, end);
    seal();
    edit((q) => addLayer(q, newText(line, end - dur, dur, { style: { ...structuredClone(TEXT0), font: 'anek', weight: 500, size: 2.9, width: 0.9, line: 1.35, shadow: undefined, bg: { c: '#000000', a: 0.55, r: 0.4, px: 0.8, py: 0.5, shape: 'box' } }, tf: { ...TF0, y: 0.465 - 0.02 * l.length } })));
    seal();
  };
  return (
    <section class="xp-c" aria-label={t('name_them')}>
      <b>{t('name_them')}</b>
      <p>{creditsText(l)}</p>
      <small>{t('name_them_hint')}</small>
      <Strip class="row acts">
        <button type="button" class="pill" onClick={async () => { say((await copyText(creditsText(l))) ? 'copied_text' : 'save_failed'); }}><Icon n="copy" s={17} />{t('copy')}</button>
        <button type="button" class="pill" disabled={there} onClick={put}><Icon n={there ? 'check' : 'text'} s={17} />{t(there ? 'credit_in' : 'credit_end')}</button>
      </Strip>
    </section>
  );
}
