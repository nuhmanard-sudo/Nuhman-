/** Files that something still needs are never offered for deletion, and what is damaged takes nothing with it. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Asset } from '@/engine/media/assets';
import { storage, type Rows } from './storage';

beforeEach(() => { vi.resetModules(); vi.stubGlobal('window', globalThis); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const file = (id: string, kind: Asset['kind'] = 'image', more: Partial<Asset> = {}): Asset => ({ id, kind, name: id, mime: '', size: 5, w: 800, h: 600, dur: kind === 'image' ? 0 : 20, created: 5, ...more });
/** The app, opened anew on the same phone. */
async function app(kept: Rows = new Map(), refuse = '') {
  vi.resetModules();
  const p = Object.assign(storage({ kept }), { refuse }), { db } = await import('@/lib/db'), A = await import('@/engine/media/assets'), P = await import('@/ui/projects'), M = await import('@/ui/mine'), S = await import('@/ui/state'), E = await import('@/engine/model');
  const put = async (...l: Asset[]) => { for (const a of l) await A.putAsset(a, new Blob([a.id])); };
  return { ...P, ...M, ...S, ...E, ...A, db, phone: p, put, unused: async () => (await P.unusedFiles()).map((a) => a.id).sort() };
}

describe('projects that could not be read', () => {
  it('are thrown away only when that is still so at the last moment', async () => {
    const a = await app(); for (const n of [1, 2, 3]) { await a.put(file(`x${n}`)); await a.db.put('projects', `p${n}`, a.newProject({ id: `p${n}`, name: `Film ${n}`, main: [a.newMedia(`x${n}`, 5)] })); }
    a.phone.damaged.add('projects/p2').add('projects/p3'); await a.loadDrafts(); expect([a.drafts.value.length, a.unread.value]).toEqual([1, ['p2', 'p3']]);
    a.phone.damaged.delete('projects/p2'); await a.dropUnread(a.unread.value!); // one was only out of reach for a moment
    expect([a.drafts.value.map((d) => d.name).sort(), a.unread.value, [...a.assets.peek().keys()].sort()]).toEqual([['Film 1', 'Film 2'], [], ['x1', 'x2', 'x3']]);
  });
});
describe('the bin and own templates', () => {
  it('are emptied of old things also while a project is damaged', async () => {
    const a = await app(), day = 864e5; for (const [id, trash] of [['p1', undefined], ['p2', Date.now() - 31 * day], ['p3', Date.now() - day]] as const) await a.db.put('projects', id, a.newProject({ id, trash }));
    a.phone.damaged.add('projects/p1'); await a.emptyOldBin();
    expect([...a.phone.kept.get('projects')!.keys()]).toEqual(['p1', 'p3']);
  });
  it('take the original along that a piece in them was turned round from', async () => {
    const a = await app(); await a.put(file('xlong', 'video'), file('xback', 'video', { rev: { of: 'xlong', from: 0, to: 5 } }), file('xother'));
    await a.changeTemplates(() => [{ id: 't1', name: 'Back', p: a.newProject({ main: [a.newMedia('xback', 5)] }) }]); await a.dropTemplate('t1');
    expect([...a.assets.peek().keys()]).toEqual(['xother']);
  });
});
it('files that are missing are named when their project is opened', async () => {
  const a = await app(), { t } = await import('@/ui/i18n'); vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {} }); await a.put(file('xhere'), file('xgone', 'video', { name: 'temple.mp4' }));
  a.phone.kept.get('blobs')!.delete('xgone'); const b = await app(a.phone.kept); await b.loadAssets();
  b.openProject(b.newProject({ id: 'p1', main: [b.newMedia('xhere', 3), b.newMedia('xgone', 3), b.newMedia('xunknown', 3), b.newMedia('scene:rain', 3)] }));
  await vi.waitFor(() => expect(b.toast.value?.text).toBe(`${t('missing_files')}: temple.mp4, ${t('file_unknown')}`));
});
it('a photo or a table that is missing is asked for once a second, not at every picture that is drawn', async () => {
  const a = await app(), asked: string[] = [], get = a.db.get; let now = 5000; vi.spyOn(performance, 'now').mockImplementation(() => now); await a.put(file('xgone'));
  a.phone.kept.get('blobs')!.delete('xgone'); const b = await app(a.phone.kept); await b.loadAssets(); vi.spyOn(b.db, 'get').mockImplementation((s, k) => { asked.push(k); return get(s, k) as never; });
  const draw = async (times: number) => { asked.length = 0; for (let i = 0; i < times; i++) { b.bitmapOf('xgone', () => {}); b.lutOf('xtable'); await new Promise((r) => { setTimeout(r); }); } return asked.sort().join(); };
  expect(await draw(20)).toBe('xgone,xtable'); now += 900; expect(await draw(20)).toBe(''); now += 200; expect(await draw(20)).toBe('xgone,xtable');
});
describe('files that something still needs', () => {
  it('are those of own templates, looks and stickers too', async () => {
    const a = await app();
    await a.put(file('xlogo'), file('xsong', 'audio'), file('xsticker'), file('xcube', 'lut'));
    await a.changeTemplates(() => [{ id: 't1', name: 'My shop', p: a.newProject({ layers: [a.newMedia('xlogo', 5)] }) }]); await a.addStickers(['xsticker']); await a.addLooks({ color: [{ id: 'l1', name: 'warm', lut: { asset: 'xcube', amt: 1 } }] });
    expect([await a.inUse('xlogo'), await a.inUse('xsticker'), await a.inUse('xcube'), await a.inUse('xsong'), await a.unused()]).toEqual([true, true, true, false, ['xsong']]);
    // after the next start the lists are read a moment later than somebody can ask
    const b = await app(a.phone.kept); await b.loadAssets();
    expect(await b.unused()).toEqual(['xsong']);
    await b.dropTemplate('t1'); expect([...b.assets.peek().keys()].sort()).toEqual(['xcube', 'xsong', 'xsticker']);
  });
  it('are the photos that a beat video does not show at this pace', async () => {
    const { makeBeat } = await import('@/engine/beat'), a = await app(), ids = Array.from({ length: 40 }, (_, i) => `xp${i}`);
    await a.put(...ids.map((id) => file(id)), file('xsong', 'audio'));
    const p = makeBeat(a.newProject({ id: 'p1' }), { music: 'xsong', pace: 0, join: 'mix', clips: ids, seed: 0 }, ids.map((id) => ({ id, dur: 0, still: true })), Array.from({ length: 41 }, (_, k) => k / 2), 'Song'), shown = new Set(p.main.map((m) => m.asset));
    expect(shown.size).toBeLessThan(40);
    await a.db.put('projects', 'p1', p);
    expect(await a.unused()).toEqual([]);
    const { backup, openParcel } = await import('@/ui/parcel');
    expect((await openParcel((await backup(['p1'], () => {})).file)).b.assets.length).toBe(41);
    await a.deleteForever(['p1']); expect(a.assets.peek().size).toBe(0);
  });
  it('are the originals of reversed clips, to which a second tap goes back', async () => {
    const a = await app();
    await a.put(file('xfilm', 'video'), file('xback', 'video', { rev: { of: 'xfilm', from: 2, to: 6 } }));
    await a.db.put('projects', 'p1', a.newProject({ id: 'p1', main: [a.newMedia('xback', 4)] }));
    expect(await a.unused()).toEqual([]);
    await a.deleteForever(['p1']); expect([...a.assets.peek().keys()]).toEqual([]);
  });
  it('are those that undo brings back, and those that were copied', async () => {
    const a = await app(), { copyOut } = await import('@/engine/ops');
    await a.put(file('xclip', 'video'), file('xother', 'video'));
    const p = a.newProject({ id: 'p1', main: [a.newMedia('scene:sunset', 4), a.newMedia('xclip', 9), a.newMedia('xother', 9)] });
    a.openProject(p);
    a.edit((q) => ({ ...q, main: q.main.slice(0, 1) })); await a.saveNow();
    expect(await a.unused()).toEqual([]);
    a.clipboard.value = copyOut(p, [p.main[2].id]);
    await a.closeProject(); // now there is no way back to the first
    expect(await a.unused()).toEqual(['xclip']);
  });
  it('are takes of the camera that is still open, and files that have only just come', async () => {
    const a = await app();
    await a.put(file('xtake', 'video'), file('xnew', 'image', { created: Date.now() }), file('xold'));
    a.coming.add('xtake');
    expect(await a.unused()).toEqual(['xold']);
    await a.clearUnused(); a.coming.clear();
    expect([await a.unused(), [...a.assets.peek().keys()].sort()]).toEqual([['xtake'], ['xnew', 'xtake']]);
  });
});

describe('a project that is damaged', () => {
  it('does not hide the others, and its files stay until the person deletes it', async () => {
    const a = await app();
    await a.put(file('xclip', 'video'), file('xspare'));
    for (const [id, name] of [['p1', 'Wedding'], ['p2', 'Lecture'], ['p3', 'Shop']]) await a.db.put('projects', id, a.newProject({ id, name, main: [a.newMedia(id === 'p2' ? 'xclip' : 'scene:rain', 4)] }));
    a.phone.damaged.add('projects/p2');
    await a.loadDrafts();
    expect([a.drafts.value.map((d) => d.name).sort(), a.unread.value]).toEqual([['Shop', 'Wedding'], ['p2']]);
    await expect(a.unusedFiles()).rejects.toThrow(); expect(await a.inUse('xspare')).toBe(true); // nobody can tell what is in it
    await a.deleteForever(['p1']); expect([...a.assets.peek().keys()].sort()).toEqual(['xclip', 'xspare']);
    await a.deleteForever(a.unread.value!);
    expect([a.drafts.value.map((d) => d.name), a.unread.value, await a.unused()]).toEqual([['Shop'], [], ['xclip', 'xspare']]);
  });
  it('is not the same as no projects', async () => {
    vi.useFakeTimers();
    const kept: Rows = new Map(), a = await app(kept);
    await a.db.put('projects', 'p1', a.newProject({ id: 'p1', name: 'Wedding' }));
    const b = await app(kept, 'UnknownError');
    const l = b.loadDrafts(); await vi.advanceTimersByTimeAsync(3000); await l;
    expect([b.listed.value, b.unread.value, b.drafts.value]).toEqual([true, null, []]);
    b.phone.refuse = ''; await b.loadDrafts();
    expect([b.unread.value, b.drafts.value.map((d) => d.name)]).toEqual([[], ['Wedding']]);
    vi.useRealTimers();
  });
});
