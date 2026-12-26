import './ui/px';
import { computed, effect } from '@preact/signals';
import { render } from 'preact';
import { App } from './ui/app';
import { copying, loadAssets } from '@/engine/media/assets';
import { clearFilms } from '@/engine/export/filmFile';
import { dropCopies, lighten, useFiles, useLight } from '@/engine/media/light';
import { newMedia, newProject } from '@/engine/model';
import { keepStorage, renewed, roomRules, shut, waiting } from '@/lib/db';
import { listen } from '@/lib/notes';
import { dutyIs, needsScreen } from '@/engine/stop';
import { isIOS, native, onGiven, reserve, room } from '@/platform';
import { loadMyFonts } from './ui/fontstore';
import { cutRules, cutting } from './ui/cutting';
import { exporting, leaveExport, unsaved } from './ui/export';
import { bringBack, filming, leaveCamera } from './ui/camera';
import { seeRight, wanted } from './ui/files';
import { speaking } from './ui/panels/audio';
import { leaveGallery } from './ui/gallery';
import { tapsBeside } from './ui/glide';
import { emptyOldBin, learnOf } from './ui/projects';
import { receive } from './ui/receive';
import { reporting } from './ui/report';
import { hearing } from './ui/speech';
import { sharing } from './ui/share';
import { ask, busy, catchUp, chooseNone, closePanel, closeProject, dragging, full, hush, leave, levels, multi, panel, prefs, project, saveNow, screen, sel, thePlayer } from './ui/state';
import { chosen } from './ui/templates';
import { drawThumb } from './ui/thumbs';
import { setTileMaker } from './ui/timeline';
import './ui/styles.css';

/** The app fills what is left when the phone's keyboard is open, so the text being typed stays in view. */
function fitScreen() {
  const v = window.visualViewport, root = document.documentElement.style;
  let tallest = 0, wide = 0;
  const fit = () => {
    const h = Math.round(v?.height ?? innerHeight), w = innerWidth;
    if (w !== wide) { wide = w; tallest = 0; }
    tallest = Math.max(tallest, h);
    root.setProperty('--vh', `${h}px`);
    root.setProperty('--vt', `${Math.round(v?.offsetTop ?? 0)}px`);
    const a = document.activeElement as HTMLElement | null, typing = !!a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.inputMode !== 'none';
    document.body.classList.toggle('kb', typing && h < tallest - 110);
  };
  v?.addEventListener('resize', fit); v?.addEventListener('scroll', fit); window.addEventListener('resize', fit); document.addEventListener('focusin', () => setTimeout(fit, 60)); document.addEventListener('focusout', () => setTimeout(fit, 60));
  fit();
}

/** The phone's back button closes one thing at a time instead of leaving the app. */
function backButton() {
  const back = (): boolean => {
    if (ask.peek()) { ask.peek()!.done(null); ask.value = null; return true; }
    if (busy.peek()) { busy.peek()!.stop?.(); return true; } // it covers everything else, so nothing beneath may close unseen
    if (wanted.peek()) { leaveGallery.peek()?.(); return true; }
    if (reporting.peek()) { reporting.value = false; return true; }
    if (sharing.peek()) { sharing.value = null; return true; }
    if (filming.peek()) { leaveCamera.peek()?.(); return true; }
    if (exporting.peek()) { leaveExport.peek()?.(); return true; }
    if (full.peek()) { full.value = false; return true; }
    if (panel.peek()) { void closePanel(); return true; }
    if (speaking.peek()) return true; // what was said gets into the film first
    if (sel.peek() || multi.peek()) { chooseNone(); return true; }
    if (chosen.peek()) { chosen.value = null; return true; }
    if (levels.peek().length) { leave(); return true; }
    if (screen.peek() === 'edit') { void closeProject(); return true; }
    if (screen.peek() !== 'home') { screen.value = 'home'; return true; }
    return false;
  };
  try {
    history.replaceState({ k: 0 }, ''); history.pushState({ k: 1 }, '');
    window.addEventListener('popstate', () => { if (back()) history.pushState({ k: 1 }, ''); else history.back(); });
  } catch { /* some embedded pages have no history */ }
}

setTileMaker((asset) => {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 80;
  try { drawThumb(newProject({ w: 640, h: 800, main: [newMedia(asset, 2, { fit: 'fill' })] }), 0.6, c); return c; } catch { return null; }
});
document.addEventListener('gesturestart', (e) => e.preventDefault());
// whoever leaves the app no longer hears it: the film or sound that has just been made, and a video looked at in the gallery. What is muted works for the app itself
document.addEventListener('visibilitychange', () => { if (document.hidden) for (const e of document.querySelectorAll<HTMLMediaElement>('video, audio')) if (!e.muted) e.pause(); });
listen();
fitScreen();
backButton();
tapsBeside();
/** An iPhone gives a page only a part of its storage, however much is free. (Chrome's own count of what a page has stored can be wrong.) */
async function left(): Promise<number | undefined> {
  const free = (await room())?.free, e = isIOS ? await navigator.storage?.estimate?.().catch(() => undefined) : undefined;
  return e?.quota ? Math.min(free ?? Infinity, e.quota - (e.usage ?? 0)) : free;
}
roomRules({ giveUp: dropCopies, left, reserve: () => reserve(true) });
setTimeout(() => void reserve().catch(() => {}), 8000);
let reading: Promise<unknown> | null = null;
/** What is stored. When the storage does not open at the start, but a little later, it is read then. */
const library = () => (reading ??= Promise.all([loadAssets(), loadMyFonts()]).then(async ([ok]) => {
  if (!ok) { reading = null; return; }
  await bringBack().catch(() => {});
  void clearFilms(native() ? 0 : 864e5); // in a browser another window may be showing one. Recordings that are still to be copied, or that were not finished, have been found by now
  return emptyOldBin();
}));
void library().finally(() => onGiven(receive));
effect(() => { void renewed.value; if (!shut.value) void library(); });
void seeRight();
void keepStorage();
if (!native()) {
  // two windows of a browser can have the same project open
  const back = () => { if (!document.hidden && !exporting.peek() && !filming.peek() && !busy.peek() && !ask.peek() && !hearing.peek()) void catchUp(learnOf); };
  document.addEventListener('visibilitychange', back); window.addEventListener('blur', () => void saveNow());
  window.addEventListener('focus', () => { back(); setTimeout(back, 150); }); // beside each other, the other window begins to store only now
  /** Something would be gone with the page: then the browser asks. */
  const loses = () => copying.peek() || waiting.peek() || filming.peek() || speaking.peek() || hearing.peek() || busy.peek() || (exporting.peek() && unsaved.peek()?.());
  window.addEventListener('beforeunload', (e) => { if (loses()) { e.preventDefault(); e.returnValue = true; } });
}
render(<App />, document.getElementById('app')!);

const light = computed(() => prefs.value.light), sharp = computed(() => prefs.value.preview === 'high');
// a speech model takes most of the memory a page may have: nothing else is begun beside it
dutyIs(() => (exporting.peek() || filming.peek() || busy.peek() || hearing.peek() ? 'stop' : cutting.peek() || thePlayer()?.playing.peek() ? 'wait' : ''));
needsScreen(isIOS);
cutRules(() => (exporting.peek() || filming.peek() || busy.peek() || hearing.peek() || document.hidden ? 'stop' : wanted.peek() || dragging.peek() || thePlayer()?.playing.peek() ? 'wait' : ''));
effect(() => { void screen.value; void exporting.value; void filming.value; void reporting.value; hush(); });
effect(() => { void useLight(light.value); });
effect(() => useFiles(sharp.value));
effect(() => lighten(light.value && !sharp.value ? project.value : null));

if (import.meta.env.PROD && !native() && !window.claude && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});
