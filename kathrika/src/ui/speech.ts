/** Captions from speech: fetching a model once, keeping it on the phone, and letting it listen to the open project. */
import { signal } from '@preact/signals';
import type { Id } from '@/engine/model';
import { hearProject, speakers } from '@/engine/recognise/captions';
import { Listener } from '@/engine/recognise/listener';
import { bytesOf, modelFor, MODELS, placeOf, type ModelId, type Tongue } from '@/engine/recognise/models';
import { Cancelled, NoRoom } from '@/engine/stop';
import { db, roomFor } from '@/lib/db';
import { ownFile } from '@/lib/own';
import { sha256Of } from '@/lib/sha256';
import { fetchFile, isIOS, native, NetError, stayAwake } from '@/platform';
import { setCaptions } from './actions';
import { ofRoom, t as words } from './i18n';
import { soundError } from './listen';
import { panel, project, say, thePlayer } from './state';

/** What it is doing now: fetching the model, loading it, or listening. `lines`: how many are written so far. */
export const hearing = signal<{ step: 'get' | 'load' | 'hear'; done: number; lines: number } | null>(null);
/** The models that are on this phone. */
export const keptModels = signal<ModelId[]>([]);

const key = (m: ModelId, file: string) => `speech:${m}:${file}`;
export async function lookForModels() {
  const have = new Set(await db.keys('blobs').catch(() => [] as string[]));
  keptModels.value = (Object.keys(MODELS) as ModelId[]).filter((m) => MODELS[m].files.every((f) => have.has(key(m, f.name))));
}
export async function dropModel(m: ModelId) {
  for (const f of MODELS[m].files) await db.del('blobs', key(m, f.name)).catch(() => {});
  await lookForModels();
}

const TONGUES: Tongue[] = ['ml', 'ml-small', 'en'];
/** How much memory the phone says it has, in GB. An iPhone does not say, and gives a page less of what it has. */
export const memory = () => (navigator as { deviceMemory?: number }).deviceMemory ?? (isIOS ? 3 : 8);
/** What was taken the last time, or what suits this phone. */
export function suited(): Tongue {
  try { const was = localStorage.getItem('kathrika.speech') as Tongue | null; if (was && TONGUES.includes(was)) return was; } catch { /* nothing is kept here */ }
  return memory() >= MODELS.koyal.needs ? 'ml' : 'ml-small';
}

/** How the last time went, for "Report a problem": a phone's speed and memory show here first. */
const LAST = 'kathrika.speech.last';
const noteRun = (text: string) => { try { localStorage.setItem(LAST, `${new Date().toLocaleString('sv').slice(0, 16)} ${text}`); } catch { /* not kept */ } };
export function speechFacts(): string {
  let last = '';
  try { last = localStorage.getItem(LAST) ?? ''; } catch { /* not kept */ }
  const kept = keptModels.peek().map((m) => `${m} (${Math.round(bytesOf(MODELS[m]) / 1e6)} MB)`).join(', ');
  return [last, kept && `on the phone: ${kept}`].filter(Boolean).join('; ');
}

let stop: AbortController | null = null, listener: Listener | null = null;
export function stopHearing() { stop?.abort(); listener?.end(); }

/** The files of a model: from the phone, or from the internet the first time. Each is compared with the one that was tested before it is kept. */
async function filesOf(m: ModelId, tell: (done: number) => void, s: AbortSignal): Promise<Record<string, Blob>> {
  const model = MODELS[m], all = bytesOf(model), out: Record<string, Blob> = {};
  // What is fetched has to be kept, and the storage keeps a big file only while much room stays free behind it (`roomFor` in db.ts). A phone without that room
  // is told so before anything is fetched: it would all come in vain, and again at every try
  const kept = await Promise.all(model.files.map((f) => db.get<Blob>('blobs', key(m, f.name)).catch(() => undefined))), lack = model.files.filter((f, k) => kept[k]?.size !== f.bytes);
  // on Android a download lies in files of the web view while it is summed and stored: the biggest one is on the phone twice for that time
  const sizes = lack.map((f) => f.bytes);
  if (!(await roomFor(native() === 'android' ? [...sizes, Math.max(0, ...sizes)] : sizes))) throw new NoRoom();
  let had = 0;
  for (const f of model.files) {
    let b = await db.get<Blob>('blobs', key(m, f.name)).catch(() => undefined);
    if (!b || b.size !== f.bytes) {
      const got = await fetchFile(placeOf(model) + f.name, (part) => tell((had + part * f.bytes) / all), s);
      // said aloud, unlike a network that fails: a place that sends another file than the one that was tested needs somebody to look at it
      if (got.size !== f.bytes || (await sha256Of(got)) !== f.sha256) { console.error('not the file of the speech model that was tested:', m, f.name, got.size, 'bytes'); throw new NetError('gone'); }
      await db.spare('blobs', key(m, f.name), got);
      b = (await db.get<Blob>('blobs', key(m, f.name)).catch(() => undefined)) ?? got; // the copy in the storage does not lie in memory
    }
    out[f.name] = b; had += f.bytes;
    tell(had / all);
  }
  return out;
}

/** Writes the captions of the open project from what is said in it, or puts the lines of `only` these sounds beside those that are there. Says so itself when that does not work. */
export async function captionsFromSpeech(t: Tongue, only?: readonly Id[]): Promise<boolean> {
  const p = project.peek();
  if (!p || hearing.peek()) return false;
  // photos, music and muted clips say nothing: nobody has to fetch 200 MB to be told so
  if (!speakers(p).length) { say('cap_silent'); return false; }
  // before anything is waited for: a second tap that has come meanwhile must find this one at work, and Stop must find something to stop
  hearing.value = { step: 'get', done: 0, lines: 0 };
  const m = modelFor(t), own = (stop = new AbortController()), s = own.signal, t0 = performance.now(), since = () => ((performance.now() - t0) / 1000).toFixed(1);
  let began = t0, sleep = () => {}, mine: Listener | null = null;
  try {
    // inside, so that whatever goes wrong here takes the mark away again: with the mark left standing, no run could ever begin again
    thePlayer()?.pause();
    try { localStorage.setItem('kathrika.speech', t); } catch { /* then it is asked again the next time */ }
    sleep = stayAwake();
    if (s.aborted) throw new Cancelled();
    const files = await filesOf(m, (done) => { hearing.value = { step: 'get', done, lines: 0 }; }, s);
    void lookForModels();
    // all that is waited for comes before the worker is made: Stop meanwhile ends the run here, and nothing is waited for between this look and the worker's first order
    const pre = m === 'koyal' ? await ownFile('speech/nemo80.onnx') : undefined;
    if (s.aborted) throw new Cancelled();
    hearing.value = { step: 'load', done: 0, lines: 0 };
    // A model needs much memory, and a phone that runs short of it ends the page without a word. What stands here then is all that the report of a
    // problem can say about it; a run that ends, or is stopped, writes its own line over this one
    noteRun(`${m}: not ended. The app was closed, or the phone closed it, while the model was being loaded`);
    mine = listener = new Listener();
    await mine.start(m, files, pre);
    if (s.aborted) throw new Cancelled();
    hearing.value = { step: 'hear', done: 0, lines: 0 };
    noteRun(`${m}: not ended. The app was closed, or the phone closed it, while the model listened`);
    const ready = (performance.now() - began) / 1000;
    began = performance.now();
    const { cues, secs, left } = await hearProject(p, mine, t === 'en', (done, lines) => { hearing.value = { step: 'hear', done, lines }; }, s, only);
    noteRun(`${m}${t === 'en' ? ', English' : ''}: ready in ${ready.toFixed(1)} s, ${secs.toFixed(0)} s of speech heard in ${((performance.now() - began) / 1000).toFixed(1)} s, ${cues.length} lines`);
    if (!cues.length) { say('cap_silent'); return false; }
    setCaptions(cues, !!only);
    // nobody would find out alone why the voice laid over the clips is missing
    if (left.length) say(`${words('cap_added')}: ${cues.length}. ${words('cap_left')}: ${[...new Set(left.map((i) => i.name))].join(', ')}`, { label: words('cap_left_too'), run: () => { if (project.peek()?.id === p.id) { panel.value = { id: 'captions' }; void captionsFromSpeech(t, left.map((i) => i.id)); } } }, 12000);
    return true;
  } catch (e) {
    if (e instanceof Cancelled || s.aborted) { if (mine) noteRun(`${m}: stopped after ${since()} s while ${hearing.peek()?.step ?? '?'}`); return false; }
    // a network that fails is trouble of the world outside and no fault of the app: the person is told, the report keeps it, and that is all
    if (!(e instanceof NetError)) console.error(e);
    // with the name of the fault where it has one of its own: a browser that has no room for a file says nothing but that
    noteRun(`${m}: failed after ${since()} s while ${hearing.peek()?.step ?? '?'} at ${Math.round((hearing.peek()?.done ?? 0) * 100)} %: ${String(e).replace(/^Error: /, '')}`);
    say(e instanceof NetError ? soundError(e) : (e as Error).message === 'no room' || (e as Error).name === 'QuotaExceededError' ? ofRoom('no_space') : 'cap_failed', undefined, 7000);
    return false;
  } finally { mine?.end(); if (listener === mine) listener = null; if (stop === own) stop = null; hearing.value = null; sleep(); }
}
