/** What somebody sees when there is no room left on their phone: a sign for as long as something is not stored, and what can be done about it. */
import { effect } from '@preact/signals';
import { brim, goWithout, shut, waiting, writeWaiting } from '@/lib/db';
import type { Asset } from '@/engine/media/assets';
import { size } from './clock';
import { Icon } from './icons';
import { t } from './i18n';
import { clearUnused, unusedFiles } from './projects';
import { ask, say, screen } from './state';

let was = false;
effect(() => {
  const now = !!waiting.value;
  if (now !== was) { was = now; if (!now) say('kept_now'); else if (!['home', 'settings'].includes(screen.peek())) say('unkept_now', { label: t('what_now'), run: () => void whatNow() }, 9000); } // those two pages have the card
});
effect(() => { if (brim.value) say('nearly_full', undefined, 9000); });
// back from the phone's settings or gallery, perhaps with more room
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden && waiting.peek()) void writeWaiting(true); });

/** Says what is wrong, and offers what the app itself can do about it. */
async function whatNow() {
  const spare = await unusedFiles().catch((): Asset[] => []), n = spare.reduce((s, a) => s + a.size, 0), much = n > 1e6;
  ask.value = {
    title: t('unkept'), text: [t('unkept_hint'), waiting.peek() === 'files' && t('unkept_files'), much && t('unkept_spare').replace('{n}', size(n))].filter(Boolean).join('\n\n'), ok: much ? `${t('delete')} (${size(n)})` : t('try_again'), danger: much,
    done: (v) => void (async () => {
      if (v === null) return;
      if (much) { await clearUnused(); say('cleared'); void writeWaiting(true); } else if (!(await writeWaiting(true))) say('still_full', undefined, 4000);
    })(),
  };
}

/** The sign in the top bar of the editor. */
export const Unkept = () => (waiting.value ? <button type="button" class="ib unk" aria-label={t('unkept')} onClick={() => void whatNow()}><Icon n="warn" s={21} /></button> : null);
/** And on a page. */
export const UnkeptCard = () => (waiting.value ? <button type="button" class="unk-c" onClick={() => void whatNow()}><Icon n="warn" s={22} /><span><b>{t('unkept')}</b><small>{t('unkept_now')}</small></span><Icon n="next" s={20} /></button> : null);

/** In place of the app while the storage does not open: nobody should think that their drafts are gone, or begin something that cannot be stored. */
export const Shut = () => (
  <div class="empty">
    <Icon n="warn" s={34} />
    <h2>{t('shut')}</h2>
    <p>{t('shut_hint')}</p>
    <button type="button" class="btn pri" onClick={() => location.reload()}>{t('try_again')}</button>
    <button type="button" class="tx" onClick={goWithout}>{t('shut_go')}</button>
  </div>
);
export { shut };
