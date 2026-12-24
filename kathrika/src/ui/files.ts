import { signal } from '@preact/signals';
import { again, native, photosBridge, readable, type Kinds, type Right } from '@/platform';
import { onLost } from '@/engine/media/assets';
import { t } from './i18n';
import { busy, prefs } from './state';

onLost(again);

/** What the app's own gallery (gallery.tsx) is asked for. `done` hears the files, none when nothing was chosen, or the other place where the person wants to look for them. */
export interface Wish { kinds: Kinds; /** How many can be used. */ most: number; done(got: File[] | 'gallery' | 'files'): void }
/** Somebody is choosing in it. */
export const wanted = signal<Wish | null>(null);
/** What the phone lets it see. Null until the phone has said so. */
export const right = signal<Right | null>(null);
/** Where the last photos and videos were chosen: in the app's own gallery, in the phone's, or somewhere else. */
export const cameFrom = () => came;
let came: 'app' | 'gallery' | '' = '';
/** Asks the phone. Its owner is not asked anything by this. */
export const seeRight = async () => { const b = photosBridge(); if (b) right.value = await b.access().catch((e) => { console.error(e); return { access: 'none' as const }; }); };

/** Photos, videos or both, when nothing else is asked for. */
function kindsOf(accept: string): Kinds | null {
  const l = accept.split(',');
  if (!l.every((k) => /^(image|video)\//.test(k))) return null;
  return l.every((k) => k.startsWith('image')) ? 'photo' : l.every((k) => k.startsWith('video')) ? 'video' : 'all';
}

/**
 * Photos and videos from outside the app's own gallery: the Android app takes these to the gallery that came with the phone. A word after them tells it to take them elsewhere
 * (FilePicker.java): to the file browser, where every folder is, or to Android's own picker for whoever has chosen that in the settings.
 */
const where = (accept: string, browse: boolean) => (native() !== 'android' || !kindsOf(accept) ? '' : browse ? ',.files' : prefs.peek().from === 'android' ? ',.picker' : '');

/**
 * Asks for files. Must run inside a tap. `multiple` can also be the number of files that can be used. With `camera`, phones open their camera instead of the gallery.
 * With `browse`, an Android phone opens its file browser. Photos and videos come from the app's own gallery where there is one.
 */
export async function chooseFiles(accept: string, multiple: boolean | number = true, camera = false, browse = false): Promise<File[]> {
  const kinds = kindsOf(accept), most = multiple === true ? Infinity : Math.max(1, +multiple);
  came = 'app';
  if (kinds && !camera && !browse && prefs.peek().from === 'app' && photosBridge() && right.peek()?.access !== 'none') {
    const got = await new Promise<File[] | 'gallery' | 'files'>((ok) => {
      const wish: Wish = { kinds, most, done: (x) => { if (wanted.peek() === wish) wanted.value = null; ok(x); } }; // it may be closed and open for something else by the time files come
      wanted.value = wish;
    });
    if (typeof got !== 'string') return got;
    browse = got === 'files'; // the tap that said so is still good for opening it
  }
  came = kinds && !camera && !browse && prefs.peek().from !== 'android' ? 'gallery' : '';
  return (await open(accept + (camera ? '' : where(accept, browse)), most > 1, camera)) ?? [];
}
/**
 * The files behind what was chosen in the app's own gallery. Must run inside a tap: the page asks for files as ever, and the phone's side answers at once with exactly these
 * (FilePicker.java). So a film of gigabytes is neither copied nor sent through the page. Null when the person did not want to wait for it.
 */
export const filesHere = (ids: string[]) => open(`image/*,video/*${ids.map((id) => `,.here-${id}`).join('')}`, ids.length > 1);

/** Whether the page hears of it when somebody comes back without having chosen anything. Older web views say nothing at all then. */
const hearsNo = () => +(/Chrome\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 0) >= 113;

function open(accept: string, multiple: boolean, camera = false): Promise<File[] | null> {
  return new Promise((ok) => {
    const i = document.createElement('input'), here = accept.includes(',.here-');
    i.type = 'file'; i.accept = accept; i.multiple = multiple;
    if (camera) i.setAttribute('capture', 'environment');
    i.style.cssText = 'position:fixed;left:-99px;opacity:0';
    document.body.append(i);
    let over = false, back = here, quiet = 0, mine: typeof busy.value = null;
    const atWork = () => { if (!over && !busy.peek()) busy.value = mine = { text: t('importing'), stop: () => end(null) }; };
    const end = (f: File[] | null) => { if (over) return; over = true; clearInterval(watch); if (mine && busy.peek() === mine) busy.value = null; i.remove(); ok(f); };
    // An Android phone makes photos anew that web views cannot show (Shown.java), and many of them take a while. The person has chosen by then, the phone's gallery is gone
    // again, and the page would look as if nothing had happened
    const watch = native() === 'android' && (here || hearsNo()) ? window.setInterval(() => { if (document.hidden) { back = true; quiet = 0; } else if (back && ++quiet === 3) atWork(); }, 200) : 0;
    i.onchange = () => { if (!over) void readable([...(i.files ?? [])], atWork).then(end); };
    i.addEventListener('cancel', () => end([]));
    i.click();
  });
}
