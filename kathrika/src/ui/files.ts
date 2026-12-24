import { signal } from '@preact/signals';
import { again, native, photosBridge, readable, type Kinds, type Right } from '@/platform';
import { onLost } from '@/engine/media/assets';
import { NoRoom } from '@/engine/stop';
import { t } from './i18n';
import { busy, prefs } from './state';

onLost((f) => again(f).catch(() => { throw new NoRoom(); }));

/** What the app's own gallery (gallery.tsx) is asked for. */
export interface Wish {
  kinds: Kinds;
  /** How many can be used. */
  most: number;
  /** Closes it. Hears the files, none when nothing was chosen, or that this build may not have a gallery of its own and the phone's has to be opened instead. */
  done(got: File[] | 'gallery'): void;
  /** Looks in the phone's gallery or in its files. Must run inside a tap. What comes back has those that were chosen already (`ids`) in front. None when the person comes back without any. */
  elsewhere(to: 'gallery' | 'files', ids: string[]): Promise<File[] | null>;
}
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
    const got = await new Promise<File[] | 'gallery'>((ok) => {
      const wish: Wish = {
        kinds, most,
        done: (x) => { if (wanted.peek() === wish) wanted.value = null; ok(x); }, // it may be closed and open for something else by the time files come
        elsewhere: async (to, ids) => {
          const l = await open(accept + (to === 'files' ? ',.files' : ids.length ? ',.gallery' : '') + here(ids), most > 1);
          if (l?.length) came = to === 'gallery' ? to : '';
          return l;
        },
      };
      wanted.value = wish;
    });
    if (got !== 'gallery') return got;
  }
  came = kinds && !camera && !browse && prefs.peek().from !== 'android' ? 'gallery' : '';
  return (await open(accept + (camera ? '' : where(accept, browse)), most > 1, camera)) ?? [];
}
/**
 * The files behind what was chosen in the app's own gallery. Must run inside a tap: the page asks for files as ever, and the phone's side answers at once with exactly these
 * (FilePicker.java). So a film of gigabytes is neither copied nor sent through the page. Null when the person did not want to wait for it.
 */
export const filesHere = (ids: string[]) => open('image/*,video/*' + here(ids), ids.length > 1);
const here = (ids: string[]) => ids.map((id) => `,.here-${id}`).join('');

let opened = -1e9;
/** Null when the person did not want to wait. Older web views say nothing at all when somebody comes back without having chosen anything: then this never ends, and nothing may wait for it. */
function open(accept: string, multiple: boolean, camera = false): Promise<File[] | null> {
  // the second tap of a double tap would open the phone's files once more over the first ones, and a page can only have one such question open
  const t0 = performance.now(), again = t0 - opened < 800 && !accept.includes('.here-');
  if (again) return Promise.resolve([]);
  opened = t0;
  return new Promise((ok) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept; i.multiple = multiple;
    if (camera) i.setAttribute('capture', 'environment');
    i.style.cssText = 'position:fixed;left:-99px;opacity:0';
    document.body.append(i);
    let over = false, mine: typeof busy.value = null;
    const atWork = () => { if (!over && !busy.peek()) busy.value = mine = { text: t('importing'), stop: () => end(null) }; };
    const end = (f: File[] | null) => { if (over) return; over = true; opened = -1e9; if (mine && busy.peek() === mine) busy.value = null; i.remove(); ok(f); };
    i.onchange = () => { if (!over) void readable([...(i.files ?? [])], atWork).then(end); };
    i.addEventListener('cancel', () => end([]));
    i.click();
  });
}
