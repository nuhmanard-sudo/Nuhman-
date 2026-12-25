/** Works by other people: their list, bringing one into the app, and who has to be named in a finished video. */
import { signal } from '@preact/signals';
import { creditLine, creditText, mustName, parseMusic, type Credit, type Work } from '@/data/audio/online';
import { absent, assetOf, assets, importFile, putAsset, type Asset } from '@/engine/media/assets';
import { duration, newText, TEXT0, TF0, type Project, type TextItem } from '@/engine/model';
import { addLayer, patch, remove, shownIds } from '@/engine/ops';
import { fetchFile, NetError } from '@/platform';
import { t } from './i18n';
import { soundError } from './listen';
import { busy, say } from './state';

export const songs = signal<Work[]>([]);
let job: Promise<void> | null = null;
/** The music by Kevin MacLeod. Only this list comes with the app; a piece is loaded when it is played. */
export const loadSongs = (): Promise<void> => (job ??= fetch(new URL('data/incompetech.txt', document.baseURI)).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.text(); }).then((x) => { songs.value = parseMusic(x); }).catch((e) => { console.error(e); job = null; }));

/** The copy of a work that is in the app already. */
export const have = (w: Work): Asset | undefined => [...assets.value.values()].find((a) => a.credit?.src === w.url && !a.gone);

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
  const like = [...assets.peek().values()].filter((a) => a.credit?.src === w.url), gone = like.length ? await absent(like.map((a) => a.id)).catch(() => []) : [], old = like.find((a) => !gone.includes(a.id));
  if (old) return old;
  const stop = new AbortController(), text = `${t('getting')}: ${w.name}`;
  busy.value = { text, stop: () => stop.abort() };
  try {
    const b = await fetchFile(w.url, (done) => { busy.value = { text, done, stop: () => stop.abort() }; }, stop.signal);
    if (like.length) { await putAsset({ ...like[0], size: b.size }, named(b, w)[0]); return like[0]; } // its file was lost: it gets it back, and is heard again wherever it stands
    return await importFile(...named(b, w), { credit: w.credit });
  } catch (e) {
    if (stop.signal.aborted) return null;
    if (e instanceof NetError && e.code === 'blocked') return await new Promise((done) => { busy.value = null; stuck.value = { work: w, done: (a) => { stuck.value = null; done(a); } }; });
    say(soundError(e));
    return null;
  } finally { busy.value = null; }
}

/** The works in a project whose makers have to be named, each once. */
export const creditsOf = (p: Project): Credit[] => { const l = [...shownIds(p)].flatMap((id) => assetOf(id)?.credit ?? []).filter(mustName); return l.filter((c, i) => l.findIndex((x) => x.src === c.src) === i); };
export const creditsText = (l: Credit[]) => l.map(creditText).join('\n\n');

const lineOf = (l: Credit[]) => l.map(creditLine).join('\n'), HEIGHT = 0.02; // half a line of the text below, as a share of the picture's height
/** The texts in a project that name makers the way `showCredits` writes them. */
const naming = (p: Project) => p.layers.filter((i): i is TextItem => i.kind === 'text' && i.text.split('\n').every((x) => /^".+" .+, cc[ -]by\b/i.test(x)));
/** Whether the picture names all of them. */
export const creditsShown = (p: Project, l: Credit[]) => naming(p).some((i) => !i.off && i.text === lineOf(l));
/** The makers' names in the picture, at the end. A text that named others before gets the new words, and stays where and as the person has made it. */
export function showCredits(p: Project, l: Credit[]): Project {
  const text = lineOf(l), [old, ...more] = naming(p), end = duration(p), dur = Math.min(4, end);
  if (old) return patch<TextItem>(remove(p, more.map((i) => i.id)), old.id, (i) => ({ ...i, text, off: undefined, marks: undefined, tf: { ...i.tf, y: i.tf.y - HEIGHT * (l.length - i.text.split('\n').length) } }));
  return addLayer(p, newText(text, end - dur, dur, { style: { ...structuredClone(TEXT0), font: 'anek', weight: 500, size: 2.9, width: 0.9, line: 1.35, shadow: undefined, bg: { c: '#000000', a: 0.55, r: 0.4, px: 0.8, py: 0.5, shape: 'box' } }, tf: { ...TF0, y: 0.465 - HEIGHT * l.length } }));
}
