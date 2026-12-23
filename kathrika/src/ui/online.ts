/** Works by other people: their list, bringing one into the app, and who has to be named in a finished video. */
import { signal } from '@preact/signals';
import { creditText, mustName, parseMusic, type Credit, type Work } from '@/data/audio/online';
import { assetOf, assets, importFile, type Asset } from '@/engine/media/assets';
import type { Project } from '@/engine/model';
import { assetIds } from '@/engine/ops';
import { fetchFile, NetError } from '@/platform';
import { t } from './i18n';
import { soundError } from './listen';
import { busy, say } from './state';

export const songs = signal<Work[]>([]);
let job: Promise<void> | null = null;
/** The music by Kevin MacLeod. Only this list comes with the app; a piece is loaded when it is played. */
export const loadSongs = (): Promise<void> => (job ??= fetch(new URL('data/incompetech.txt', document.baseURI)).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.text(); }).then((x) => { songs.value = parseMusic(x); }).catch((e) => { console.error(e); job = null; }));

/** The copy of a work that is in the app already. */
export const have = (w: Work): Asset | undefined => [...assets.value.values()].find((a) => a.credit?.src === w.url);

const TYPES: [RegExp, string][] = [[/mpeg|mp3/, 'mp3'], [/ogg|opus|vorbis/, 'ogg'], [/wav/, 'wav'], [/flac/, 'flac'], [/mp4|m4a|aac/, 'm4a']];
const KINDS: Record<string, string> = { mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac', m4a: 'audio/mp4', aac: 'audio/aac' };
/** The file under the work's name, with an ending that says what it is. incompetech.com sends its music as "some file", so where a site does not say that it is sound, the ending does. */
function named(b: Blob, w: Work): [File, string] {
  const ext = TYPES.find(([re]) => re.test(b.type))?.[1] ?? /\.(mp3|ogg|oga|opus|wav|flac|m4a|aac)$/i.exec(w.url.split('?')[0])?.[1].toLowerCase() ?? 'mp3', name = `${w.name}.${ext}`;
  return [new File([b], name, { type: /^(audio|video)\//.test(b.type) ? b.type : KINDS[ext] }), name];
}
/** A work whose file the browser may not read: the person saves it, and the app takes it from there. */
export const stuck = signal<{ work: Work; done(a: Asset | null): void } | null>(null);

/** Brings a work into the app, with the name of its maker. Gives nothing when it was stopped or did not work; the person has been told then. */
export async function take(w: Work): Promise<Asset | null> {
  const old = have(w);
  if (old) return old;
  const stop = new AbortController(), text = `${t('getting')}: ${w.name}`;
  busy.value = { text, stop: () => stop.abort() };
  try {
    const b = await fetchFile(w.url, (done) => { busy.value = { text, done, stop: () => stop.abort() }; }, stop.signal);
    return await importFile(...named(b, w), { credit: w.credit });
  } catch (e) {
    if (stop.signal.aborted) return null;
    if (e instanceof NetError && e.code === 'blocked') return await new Promise((done) => { busy.value = null; stuck.value = { work: w, done: (a) => { stuck.value = null; done(a); } }; });
    say(soundError(e));
    return null;
  } finally { busy.value = null; }
}

/** The works in a project whose makers have to be named, each once. */
export const creditsOf = (p: Project): Credit[] => { const l = [...assetIds(p)].flatMap((id) => assetOf(id)?.credit ?? []).filter(mustName); return l.filter((c, i) => l.findIndex((x) => x.src === c.src) === i); };
export const creditsText = (l: Credit[]) => l.map(creditText).join('\n\n');
