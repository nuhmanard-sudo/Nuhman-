import { again, native, readable } from '@/platform';
import { onLost } from '@/engine/media/assets';
import { t } from './i18n';
import { busy, prefs } from './state';

onLost(again);

/**
 * Photos and videos: the Android app takes these to the gallery that came with the phone. A word after them tells it to take them elsewhere
 * (FilePicker.java): to the file browser, where every folder is, or to Android's own picker for whoever has chosen that in the settings.
 */
const where = (accept: string, browse: boolean) => (native() !== 'android' || accept.split(',').some((k) => !/^(image|video)\//.test(k)) ? '' : browse ? ',.files' : prefs.peek().pick === 'android' ? ',.picker' : '');

/** Asks for files. Must run inside a tap. With `camera`, phones open their camera instead of the gallery. With `browse`, an Android phone opens its file browser. */
export function chooseFiles(accept: string, multiple = true, camera = false, browse = false): Promise<File[]> {
  return new Promise((ok) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept + (camera ? '' : where(accept, browse)); i.multiple = multiple;
    if (camera) i.setAttribute('capture', 'environment');
    i.style.cssText = 'position:fixed;left:-99px;opacity:0';
    document.body.append(i);
    const end = (f: File[]) => { i.remove(); ok(f); };
    i.onchange = () => void readable([...(i.files ?? [])], () => { busy.value = { text: t('importing') }; }).then((f) => { busy.value = null; end(f); });
    i.addEventListener('cancel', () => end([]));
    i.click();
  });
}
