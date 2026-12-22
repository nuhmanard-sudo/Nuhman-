import { again, readable } from '@/platform';
import { onLost } from '@/engine/media/assets';
import { t } from './i18n';
import { busy } from './state';

onLost(again);

/** Asks for files. Must run inside a tap. With `camera`, phones open their camera instead of the gallery. */
export function chooseFiles(accept: string, multiple = true, camera = false): Promise<File[]> {
  return new Promise((ok) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept; i.multiple = multiple;
    if (camera) i.setAttribute('capture', 'environment');
    i.style.cssText = 'position:fixed;left:-99px;opacity:0';
    document.body.append(i);
    const end = (f: File[]) => { i.remove(); ok(f); };
    i.onchange = () => void readable([...(i.files ?? [])], () => { busy.value = { text: t('importing') }; }).then((f) => { busy.value = null; end(f); });
    i.addEventListener('cancel', () => end([]));
    i.click();
  });
}
