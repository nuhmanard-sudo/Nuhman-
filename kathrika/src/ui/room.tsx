/** What somebody sees when there is no room left on their phone: a sign for as long as something is not stored, and what can be done about it. */
import { effect, signal } from '@preact/signals';
import { brim, db, goWithout, keepStorage, shut, waiting, writeWaiting } from '@/lib/db';
import { copying, type Asset } from '@/engine/media/assets';
import { hosted, isIOS, native, room } from '@/platform';
import { size } from './clock';
import { Icon } from './icons';
import { ofRoom, t } from './i18n';
import { clearUnused, unusedFiles } from './projects';
import { ask, say, screen } from './state';

/** An iPhone gives an app's web view only a part of its storage. That can be used up while there is a lot of room on the phone. */
const own = signal(false);
async function limit(): Promise<boolean> {
  if (!isIOS) return false;
  const e = await navigator.storage?.estimate?.().catch(() => undefined), free = (await room())?.free;
  // a large film may not fit into the app's part although some of that is left. Before iOS 17 only the first answer is missing
  return e?.quota ? e.quota - (e.usage ?? 0) < Math.min(Math.max(db.lacking(), 200e6), free ?? Infinity) : (free ?? 0) > 1e9;
}
let was = false;
effect(() => {
  const now = !!waiting.value;
  if (now === was) return;
  was = now;
  if (!now) say('kept_now');
  else void limit().catch(() => false).then((v) => { own.value = v; if (waiting.peek() && !['home', 'settings'].includes(screen.peek())) say(v ? 'unkept_own' : 'unkept_now', { label: t('what_now'), run: () => void whatNow() }, 9000); }); // those two pages have the card
});
effect(() => { if (brim.value) say(ofRoom('nearly_full'), undefined, 9000); });
// back from the phone's settings or gallery, perhaps with more room
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden && waiting.peek()) void writeWaiting(true); });

/** Says what is wrong, and offers what the app itself can do about it. */
async function whatNow() {
  const spare = await unusedFiles().catch((): Asset[] => []), n = spare.reduce((s, a) => s + a.size, 0), much = n > 1e6;
  ask.value = {
    title: t('unkept'), text: [t(own.peek() ? 'unkept_own_hint' : 'unkept_hint'), waiting.peek() === 'files' && t('unkept_files'), much && t('unkept_spare').replace('{n}', size(n))].filter(Boolean).join('\n\n'), ok: much ? `${t('delete')} (${size(n)})` : t('try_again'), danger: much,
    done: (v) => void (async () => {
      if (v === null) return;
      if (much) { await clearUnused(); say('cleared'); void writeWaiting(true); } else if (!(await writeWaiting(true))) say('still_full', undefined, 4000);
    })(),
  };
}

/** Copying takes long enough to be worth a word: whoever closes the app now is missing files afterwards. */
const slow = signal(false);
let since = 0;
effect(() => { if (!copying.value) { clearTimeout(since); since = 0; slow.value = false; } else since ||= window.setTimeout(() => { slow.value = true; }, 1500); });

/** The sign in the top bar of the editor. */
export const Unkept = () => (waiting.value ? <button type="button" class="ib unk" aria-label={t('unkept')} onClick={() => void whatNow()}><Icon n="warn" s={21} /></button>
  : slow.value ? <button type="button" class="ib" aria-label={t('copying')} onClick={() => say('copying', undefined, 5000)}><i class="spin" /></button> : null);
/** And on a page. */
export const UnkeptCard = () => (waiting.value ? <button type="button" class="unk-c" onClick={() => void whatNow()}><Icon n="warn" s={22} /><span><b>{t('unkept')}</b><small>{t(own.value ? 'unkept_own' : 'unkept_now')}</small></span><Icon n="next" s={20} /></button>
  : slow.value ? <p class="cp-c" role="status"><i class="spin" />{t('copying')}</p> : null);

/** A page in an iPhone's browser loses everything when it has not been opened for a week, unless the browser has promised something else, or it stands on the Home Screen. */
const week = signal(false);
if (isIOS && !native() && !hosted() && !(navigator as { standalone?: boolean }).standalone) void keepStorage()?.then((kept) => { week.value = !kept; });
export const OnlyWeek = () => (week.value ? <p class="hint">{t('only_week')}</p> : null);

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
