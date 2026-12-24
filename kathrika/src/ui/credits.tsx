/** Who has to be named in a finished video, ready to copy. Nothing is shown for a video that needs no names. */
import type { Project } from '@/engine/model';
import { copyText } from '@/platform';
import { Icon } from './icons';
import { t } from './i18n';
import { creditsOf, creditsShown, creditsText, showCredits } from './online';
import { edit, say, seal } from './state';
import { Strip } from './widgets';

/** `made`: this stands beside the finished file, which nothing can be added to any more. */
export function Credits({ p, made }: { p: Project; made?: boolean }) {
  const l = creditsOf(p);
  if (!l.length) return null;
  const there = creditsShown(p, l);
  return (
    <section class="xp-c" aria-label={t('name_them')}>
      <b>{t('name_them')}</b>
      <p>{creditsText(l)}</p>
      <small>{t('name_them_hint')}</small>
      <Strip class="row acts">
        <button type="button" class="pill" onClick={async () => { say((await copyText(creditsText(l))) ? 'copied_text' : 'copy_failed'); }}><Icon n="copy" s={17} />{t('copy')}</button>
        {(there || !made) && <button type="button" class="pill" disabled={there} onClick={() => { seal(); edit((q) => showCredits(q, l)); seal(); }}><Icon n={there ? 'check' : 'text'} s={17} />{t(there ? 'credit_in' : 'credit_end')}</button>}
      </Strip>
    </section>
  );
}
