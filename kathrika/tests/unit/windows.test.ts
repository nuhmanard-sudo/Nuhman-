/** The web version in two windows of a browser, as on a phone whose browser opens a link in a new tab each time. The app's own state is there twice, over one storage. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Project } from '@/engine/model';
import { storage } from './storage';

let phone: ReturnType<typeof storage>;
beforeEach(() => {
  const words = new Map<string, string>();
  phone = storage({ copies: true }); vi.stubGlobal('window', globalThis);
  vi.stubGlobal('localStorage', { getItem: (k: string) => words.get(k) ?? null, setItem: (k: string, v: string) => void words.set(k, v), removeItem: (k: string) => void words.delete(k) });
  vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const tab = async () => { vi.resetModules(); return { ...(await import('@/ui/state')), ...(await import('@/engine/model')), db: (await import('@/lib/db')).db }; };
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
  await a.catchUp(); expect(a.toast.value).toBeNull(); // nothing new
  write(b, 3); await b.saveNow();
  await a.catchUp();
  expect([a.project.value!.id, a.project.value!.layers.length]).toEqual([film.id, 3]);
  mute(a); await a.saveNow();
  expect(stored()).toEqual(['Wedding: 3 texts, muted']);
});
it('leaves alone what was changed here, and what is being edited inside a clip', async () => {
  const { a, b } = await two();
  write(b, 3); await b.saveNow(); mute(a);
  await a.catchUp(); expect(a.project.value!.layers.length).toBe(0);
  await a.saveNow(); expect(stored()).toEqual(['Wedding – copy: 0 texts, muted', 'Wedding: 3 texts, loud']);
});
it('asks nothing of a single window', async () => {
  const a = await tab();
  a.openProject(a.newProject({ name: 'Shop', updated: 5, main: [a.newMedia('scene:rain', 6)] }));
  for (let i = 0; i < 5; i++) { write(a, 1); await a.saveNow(); }
  await a.closeProject(); await a.loadDrafts();
  await open(a, a.drafts.value[0].id); mute(a); await a.closeProject();
  expect(stored()).toEqual(['Shop: 5 texts, muted']);
});
