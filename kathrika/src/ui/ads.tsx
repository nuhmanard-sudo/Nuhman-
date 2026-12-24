/** Ads, by the owner's rules: a small one below the first page and the list of templates, and one over the whole screen when somebody leaves the page of a
 *  finished film. There is none while somebody edits or exports, and none is kept ready then either.
 *
 *  They are Google's own pictures, which the phone's side (AdsPlugin) lays over the page. So only the two phone apps can have any, and only when the numbers
 *  of the ads are in ads.xcconfig. What the page does: keep the room free, say where it is, and hide the ad while something lies over that room. */
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { adBridge, type AdBridge, type AdState } from '@/platform';
import { t } from './i18n';

/** What Google has said about ads here. Null before it was asked. */
export const adState = signal<AdState | null>(null);
/** Google's part is awake, so ads can be fetched. */
const awake = signal(false);
/** How high the small ad is at which width. */
const room = signal({ w: 0, h: 0 });
/** The last time there was no small ad to be had. */
const none = signal(false);
/** How it went, in the words of the phone's side. */
let small = '', big = '';
/** One line for "Report a problem". Empty in an app without ads, once its phone's side has said so. */
export const adFacts = () => { const s = adState.peek(); return !adBridge() || s?.has === false ? '' : [awake.peek() ? 'on' : `not started${s?.why ? ` (${s.why})` : s ? '' : ' (the phone has not said yet whether this build has any)'}`, s?.small === false ? `small ones: no number in this build${!awake.peek() && small ? `, ${small}` : ''}` : small && `small ones: ${small}`, big && `after a film: ${big}`].filter(Boolean).join('; '); };

const MINUTE = 60000, why = (e: unknown) => (e as Error | null)?.message || String(e);
const soon = <T,>(job: Promise<T>) => Promise.race([job, new Promise<never>((_, no) => { setTimeout(() => no(new Error('no answer')), 20000); })]);

let waking: Promise<void> | null = null, tried = -MINUTE;
/** There is no small ad to be had: the page gets its room back, and the next try is not before a minute has passed. */
const nothing = (how: string) => { small = how; none.value = true; tried = performance.now(); };
/** Asks Google whether there may be ads, and wakes its part if so. In some countries people have to be asked about their privacy first: `free` says whether this is a moment for that. */
export async function wakeAds(free = () => false): Promise<boolean> {
  const a = adBridge();
  if (!a || awake.peek() || adState.peek()?.has === false) return awake.peek();
  // Without a network Google's part is not woken. What this build has is no matter of the network, though, and the privacy policy in the settings and the
  // report of a problem need it: the phone's side is asked once, beside the waking, so that a call that comes when the network is back does not wait for this one
  if (navigator.onLine === false) { if (!adState.peek()) { const s = await soon(a.look()).catch(() => null); if (s && !adState.peek()) adState.value = s; } return false; }
  await (waking ??= (async () => {
    let s = await soon(a.look());
    if (s.has && s.ask && free()) s = await a.ask();
    adState.value = s;
    if (!s.has || !s.may) return;
    await soon(a.begin());
    a.addListener('banner', (e) => { if (e.here) small = 'shown'; else nothing(`none${e.why ? `, ${e.why}` : ''}`); });
    awake.value = true;
  })().catch((e) => { small = why(e); }).finally(() => { waking = null; }));
  return awake.peek();
}

/** The answers about privacy once more, from the settings. */
export async function adChoices() {
  const s = await adBridge()?.choices().catch(() => null);
  if (!s) return;
  adState.value = s;
  if (!s.may) awake.value = false;
}

let gone: ReturnType<typeof setTimeout> | undefined;
/** Keeps Google's ad where the page has made room for it. It is no part of the page, so nothing of the page can cover it: while something would, it is hidden. */
function lay(box: HTMLElement, a: AdBridge): () => void {
  let here = true, sent = '', frame = 0, calm: ReturnType<typeof setTimeout> | undefined;
  const tell = (o: Parameters<AdBridge['banner']>[0]) => {
    const s = JSON.stringify(o);
    if (s === sent) return;
    sent = s;
    if (o.on) small ||= 'asked for, no answer yet'; // Google takes its time on a slow network: until it says yes or no, the report says so
    a.banner(o).catch((e) => nothing(why(e)));
  };
  const measure = async () => {
    const w = Math.round(box.getBoundingClientRect().width), h = w && (await soon(a.size({ w }))).h;
    if (here && h) { room.value = { w, h }; look(); }
  };
  const place = () => {
    frame = 0;
    const r = box.getBoundingClientRect(), w = Math.round(r.width), known = w === room.peek().w, y = r.top + r.height / 2;
    const seen = known && r.height > 0 && [0.1, 0.5, 0.9].every((x) => box.contains(document.elementFromPoint(r.left + r.width * x, y)));
    tell(seen ? { on: true, seen, x: Math.round(r.left), y: Math.round(r.top), w, h: Math.round(r.height) } : { on: true, seen });
    if (w && !known) { clearTimeout(calm); calm = setTimeout(() => { measure().catch((e) => nothing(why(e))); }, room.peek().w ? 300 : 0); } // the phone is being turned
  };
  const look = () => { if (here) frame ||= requestAnimationFrame(place); };
  const parts = new MutationObserver(look), size = new ResizeObserver(look), view = window.visualViewport;
  clearTimeout(gone);
  parts.observe(document.getElementById('app')!, { childList: true, subtree: true });
  parts.observe(document.body, { attributes: true, attributeFilter: ['class'] }); // the phone's keyboard comes and goes
  size.observe(box);
  addEventListener('resize', look); view?.addEventListener('resize', look); view?.addEventListener('scroll', look);
  look();
  return () => {
    here = false;
    cancelAnimationFrame(frame); clearTimeout(calm); parts.disconnect(); size.disconnect();
    removeEventListener('resize', look); view?.removeEventListener('resize', look); view?.removeEventListener('scroll', look);
    tell({ on: true, seen: false });
    gone = setTimeout(() => tell({ on: false }), 1000); // unless the person is back at once
  };
}

/** The room for the small ad. One for both pages, so that the same ad stays when somebody goes from one to the other. A build that has the number of the
 *  full-screen ad only never gets a small one. The phone's side says so, and then no room is kept: it would stay empty for good. */
export function AdStrip() {
  const box = useRef<HTMLDivElement>(null), on = awake.value && !none.value && adState.value?.small !== false, h = on ? room.value.h : 0;
  useEffect(() => {
    const go = () => {
      if (navigator.onLine === false || performance.now() - tried < MINUTE) return;
      tried = performance.now(); none.value = false;
      void wakeAds(() => !document.hidden && !!document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('.home'));
    };
    const first = setTimeout(go, 1500); // the app comes first
    addEventListener('online', go);
    return () => { clearTimeout(first); removeEventListener('online', go); };
  }, []);
  useLayoutEffect(() => {
    document.body.style.setProperty('--ad', `${h}px`);
    document.body.classList.toggle('ad', h > 0);
    return () => document.body.classList.remove('ad');
  }, [h]);
  useEffect(() => { const a = adBridge(); return on && a ? lay(box.current!, a) : undefined; }, [on]);
  return on ? <aside class="adr"><div ref={box}>{t('ad')}</div></aside> : null;
}

let ready = false, turn = 0;
/** Whether an ad waits for the person to leave the page of their finished film. */
export const adWaits = () => ready;
/** A film is finished: gets the one ad that may come after it. */
export async function adAfterFilm() {
  const a = adBridge(), mine = ++turn, late = () => mine !== turn;
  if (!a) return;
  while (document.hidden) await new Promise<void>((r) => document.addEventListener('visibilitychange', () => r(), { once: true })); // nobody is there to see it
  if (late() || !(await wakeAds()) || late()) return;
  const r = await a.fetchFull().catch((e) => ({ ready: false, why: why(e) }));
  if (late()) return;
  ready = r.ready; big = r.ready ? 'ready' : `none${r.why ? `, ${r.why}` : ''}`;
}
/** Shows it. Comes back when the person has closed it. */
export async function showAd() {
  ready = false; turn++;
  const r = await adBridge()?.showFull().catch((e) => ({ shown: false, why: why(e) }));
  big = r?.shown ? 'shown' : `not shown${r?.why ? `, ${r.why}` : ''}`;
}
/** No ad after this film any more: somebody goes on working. */
export function dropAd() {
  ready = false; turn++;
  void adBridge()?.dropFull().catch(() => {});
}
