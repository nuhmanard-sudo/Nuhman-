/** The web version in two windows of a browser, as on a phone whose browser opens a link in a new tab each time. The app's own state is there twice, over one storage. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Project } from '@/engine/model';
import { storage } from './storage';

let phone: ReturnType<typeof storage>;
beforeEach(() => {
  const words = new Map<string, string>(); let clock = 1e6; vi.spyOn(Date, 'now').mockImplementation(() => ++clock); // nobody changes two things in the same millisecond
  phone = storage({ copies: true }); vi.stubGlobal('window', globalThis);
  vi.stubGlobal('localStorage', { getItem: (k: string) => words.get(k) ?? null, setItem: (k: string, v: string) => void words.set(k, v), removeItem: (k: string) => void words.delete(k) });
  vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const tab = async () => {
  vi.resetModules();
  const { assets, loadAssets } = await import('@/engine/media/assets'), { myFonts } = await import('@/ui/fontstore'), { learnOf } = await import('@/ui/projects');
  return { ...(await import('@/ui/state')), ...(await import('@/engine/model')), db: (await import('@/lib/db')).db, assets, loadAssets, myFonts, learnOf };
};
type Tab = Awaited<ReturnType<typeof tab>>;
const stored = () => Object.values(phone.of('projects') as Record<string, Project>).map((p) => `${p.name}: ${p.layers.length} texts, ${p.main[0]?.vol === 0 ? 'muted' : 'loud'}`).sort();
const write = (t: Tab, n: number) => { for (let i = 0; i < n; i++) t.edit((p) => ({ ...p, updated: p.updated + 1, layers: [...p.layers, t.newText(`വരി ${i + 1}`, i, 1)] })); };
const mute = (t: Tab) => t.edit((p) => ({ ...p, main: p.main.map((c) => ({ ...c, vol: 0 })) }));
const open = async (t: Tab, id: string) => t.openProject((await t.db.get<Project>('projects', id))!);
async function two() {
  const a = await tab(), b = await tab(), film = a.newProject({ name: 'Wedding', updated: 1000, main: [a.newMedia('scene:rain', 60)] });
  a.openProject(film); await a.saveNow(); await open(b, film.id);
  return { a, b, film };
}

it('keeps the work of both, as two projects', async () => {
  const { a, b, film } = await two();
  write(b, 40); await b.closeProject();
  mute(a); await a.saveNow();
  expect(stored()).toEqual(['Wedding – copy: 0 texts, muted', 'Wedding: 40 texts, loud']);
  const mine = a.project.value!;
  expect([mine.id === film.id, mine.name, a.toast.value?.text]).toEqual([false, 'Wedding – copy', expect.stringContaining('Wedding – copy')]);
  a.undo(); await a.saveNow(); // stays a project of its own
  expect(stored()).toEqual(['Wedding – copy: 0 texts, loud', 'Wedding: 40 texts, loud']);
  write(a, 2); await a.closeProject();
  expect(stored()).toEqual(['Wedding – copy: 2 texts, loud', 'Wedding: 40 texts, loud']);
});
it('goes on with what was done in the other one when nothing was changed here', async () => {
  const { a, b, film } = await two();
  await a.catchUp(a.learnOf); expect(a.toast.value).toBeNull(); // nothing new
  write(b, 3); await b.saveNow();
  await a.catchUp(a.learnOf);
  expect([a.project.value!.id, a.project.value!.layers.length]).toEqual([film.id, 3]);
  mute(a); await a.saveNow();
  expect(stored()).toEqual(['Wedding: 3 texts, muted']);
});
it('leaves alone what was changed here, and what is being edited inside a clip', async () => {
  const { a, b } = await two();
  write(b, 3); await b.saveNow(); mute(a);
  await a.catchUp(a.learnOf); expect(a.project.value!.layers.length).toBe(0);
  await a.saveNow(); expect(stored()).toEqual(['Wedding – copy: 0 texts, muted', 'Wedding: 3 texts, loud']);
});
it('knows the files and the fonts that were added in the other one', async () => {
  const { a, b } = await two(), clip = { id: 'v1', kind: 'video', name: 'beach.mp4', mime: 'video/mp4', size: 9, w: 640, h: 360, dur: 5, created: 0 };
  await a.loadAssets(); await b.db.put('assets', 'v1', clip); await b.db.put('fonts', 'f1', { id: 'f1', name: 'Mine', file: 'mine.ttf', enc: 'unicode', codes: [], weight: 400, can: ['latin'] });
  b.edit((p) => ({ ...p, updated: p.updated + 1, main: [...p.main, b.newMedia('v1', 5)], layers: [b.newText('Hello', 0, 2, { style: { ...structuredClone(b.TEXT0), font: 'f1' } })] })); await b.saveNow();
  const all = vi.spyOn(a.db, 'most'); // what this window knows already is not read again
  await a.learnOf(a.project.value!); expect(all).not.toHaveBeenCalled();
  let then: unknown; const stop = a.project.subscribe((p) => { if (p?.main.length === 2) then = [a.assets.peek().get('v1')?.name, a.myFonts.peek().map((f) => f.name)]; });
  await a.catchUp(a.learnOf); stop();
  expect(then).toEqual(['beach.mp4', ['Mine']]); // before the project is shown
});
it('leaves a project alone that was changed while the files of the other window were read', async () => {
  const { a, b } = await two();
  write(b, 3); await b.saveNow();
  await a.catchUp(async () => mute(a)); expect(a.project.value!.layers.length).toBe(0);
  await a.saveNow(); expect(stored()).toEqual(['Wedding – copy: 0 texts, muted', 'Wedding: 3 texts, loud']);
});
/** With two clips that are combined to one. Nothing in there has changed for a long time. */
async function twoWithParts() {
  const { a, b, film } = await two(), { combine, setInner } = await import('@/engine/ops');
  a.edit((p) => ({ ...p, main: [...p.main, a.newMedia('scene:kite', 5), a.newMedia('scene:beach-top', 5)] })); a.edit((p) => combine(p, p.main.slice(1).map((c) => c.id))!.p); await a.saveNow(); await open(b, film.id); await b.saveNow();
  const into = (t: Tab) => { const c = t.project.value!.main.find((m) => m.sub)!; t.enter({ ...c.sub!, updated: 1500 }, 'in_combined', (h, q) => setInner(h, c.id, q)); };
  return { a, b, into };
}
it('is not older because of an old clip that is open inside it', async () => {
  const { a, b, into } = await twoWithParts(), changed = () => Object.values(phone.of('projects'))[0].updated, at = changed();
  into(b); b.keepSoon(); await b.saveNow(); // only looked into
  expect([stored(), changed()]).toEqual([['Wedding: 0 texts, loud'], at]);
  write(a, 3); await a.saveNow(); into(a); a.keepSoon(); await a.saveNow();
  await b.catchUp(b.learnOf); while (b.levels.value.length) b.leave();
  write(b, 1); await b.saveNow(); expect(stored()).toEqual(['Wedding: 4 texts, loud']);
});
it('takes a new name over from the other one, and makes no second project of that', async () => {
  const { a, b, film } = await two(), name = (n: string) => phone.kept.get('projects')!.set(film.id, { ...phone.of('projects')[film.id], name: n }); // as on the first page, where the date stays
  await b.saveNow();
  name('Ammu’s wedding'); write(a, 1); await a.saveNow();
  expect([stored(), a.project.value!.name]).toEqual([['Ammu’s wedding: 1 texts, loud'], 'Ammu’s wedding']);
  await b.catchUp(b.learnOf); expect(b.project.value!.name).toBe('Ammu’s wedding'); await b.saveNow();
  name('Beach'); await b.catchUp(b.learnOf); expect(b.project.value!.name).toBe('Beach');
  name('Onam'); b.edit((p) => ({ ...p, updated: p.updated + 1, name: 'Vishu' })); await b.saveNow(); expect(stored()).toEqual(['Vishu: 1 texts, loud']); // given here last
});
it('goes on also with the last change of the other one, which is stored only when that one is left', async () => {
  const { a, b } = await two();
  write(a, 1); await a.saveNow(); // by itself, a while after it was made
  await b.catchUp(b.learnOf); // somebody goes over to this one, and the other one begins to store what was done there last
  write(a, 1); await a.saveNow();
  await b.catchUp(b.learnOf); expect(b.project.value!.layers.length).toBe(2);
  write(b, 1); await b.saveNow(); expect(stored()).toEqual(['Wedding: 3 texts, loud']);
});
it('makes no copy when nothing was done in the older one but wait for something', async () => {
  const { a, b } = await two();
  write(b, 2); await b.saveNow();
  a.keepSoon(); await a.saveNow(); // a background that was taken away is ready
  expect(stored()).toEqual(['Wedding: 2 texts, loud']);
});
it('goes on saving after something went wrong once', async () => {
  const a = await tab(), get = a.db.get;
  a.openProject(a.newProject({ name: 'Shop', updated: 5, main: [a.newMedia('scene:rain', 6)] })); await a.saveNow();
  write(a, 1); a.db.get = () => { throw new Error('no answer'); }; await a.saveNow(); expect(stored()).toEqual(['Shop: 0 texts, loud']);
  a.db.get = get; await a.saveNow(); expect(stored()).toEqual(['Shop: 1 texts, loud']);
  let n = 0; write(a, 1); a.db.get = ((...l: Parameters<typeof get>) => { if (!n++) throw new Error('no answer'); return get(...l); }) as typeof get; await a.closeProject();
  expect([a.project.value, stored()]).toEqual([null, ['Shop: 2 texts, loud']]);
});
it('asks nothing of a single window', async () => {
  const a = await tab();
  a.openProject(a.newProject({ name: 'Shop', updated: 5, main: [a.newMedia('scene:rain', 6)] }));
  for (let i = 0; i < 5; i++) { write(a, 1); await a.saveNow(); }
  await a.closeProject(); await a.loadDrafts();
  await open(a, a.drafts.value[0].id); mute(a); await a.closeProject();
  expect(stored()).toEqual(['Shop: 5 texts, muted']);
});
