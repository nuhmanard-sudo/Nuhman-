/** Lists that are stored as a whole: own templates, looks, stickers. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storage, type Rows } from './storage';

beforeEach(() => { vi.resetModules(); vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const rest = (ms = 10) => vi.advanceTimersByTimeAsync(ms);
/** The app, opened anew. */
const app = async () => { vi.resetModules(); const { newProject } = await import('@/engine/model'), P = await import('@/ui/projects'), M = await import('@/ui/mine'), D = await import('@/lib/db'), t = (id: string) => ({ id, name: id, p: newProject() }); return { ...P, ...M, ...D, t }; };
const names = (l: { id: string }[]) => l.map((x) => x.id);

describe('own templates, looks and stickers', () => {
  it('do not keep the phone busy for ever when one of the lists is damaged', async () => {
    const kept: Rows = new Map(); storage({ kept }); const day1 = await app(); await day1.changeTemplates(() => [day1.t('t1')]); await day1.addStickers(['xs1']);
    const p = storage({ kept }); p.damaged.add('kv/templates');
    const b = await app(); await rest(5000); const first = p.opened; await rest(60e3);
    expect([first < 12, p.opened - first, b.myStickers.value]).toEqual([true, 0, ['xs1']]);
    p.damaged.clear(); p.quit(); await rest(5000); expect(await b.allTemplates().then(names)).toEqual(['t1']); // readable again: whoever needs it gets it
  });
  it('are there after the next start', async () => {
    const kept: Rows = new Map(); storage({ kept });
    const a = await app();
    expect(await a.changeTemplates((l) => [a.t('t1'), ...l])).toBe(true);
    await a.addStickers(['xs1', 'xs2']); await a.addLooks({ trans: [{ id: 'l1', name: 'Mine', dur: 1, own: {} as never }] });
    await a.dropSticker('xs2');
    storage({ kept });
    const b = await app(); await rest();
    expect([names(b.ownTemplates.value), b.myStickers.value, names(b.myLooks.value.trans)]).toEqual([['t1'], ['xs1'], ['l1']]);
  });
  it('are not replaced by an empty list when the storage opens only at the second try', async () => {
    const kept: Rows = new Map(); storage({ kept });
    const day1 = await app();
    await day1.changeTemplates(() => [day1.t('wedding'), day1.t('onam')]); await day1.addStickers(['xs1', 'xs2']); await day1.addLooks({ trans: [{ id: 'l1', name: 'Mine', dur: 1, own: {} as never }] });
    const p = storage({ kept }); p.refuse = 'UnknownError'; // "Your drafts cannot be opened right now"
    const b = await app(); await rest(3000);
    expect([b.shut.value, b.ownTemplates.value]).toEqual([true, []]);
    const kept1 = b.addStickers(['xs3']); await rest(3000); // the storage still does not open: only here for now
    expect([await kept1, b.myStickers.value]).toEqual([false, ['xs3']]);
    p.refuse = ''; // there is room again, and something else opens the storage
    await b.db.put('assets', 'x9', { id: 'x9' }); await rest();
    expect([b.shut.value, names(b.ownTemplates.value), b.myStickers.value]).toEqual([false, ['wedding', 'onam'], ['xs3', 'xs1', 'xs2']]);
    await b.changeTemplates((l) => [b.t('new'), ...l]);
    expect([names(p.of('kv').templates), p.of('kv').stickers, names(p.of('kv').looks.trans)]).toEqual([['new', 'wedding', 'onam'], ['xs3', 'xs1', 'xs2'], ['l1']]);
  });
  it('take changes from two windows of a browser', async () => {
    const kept: Rows = new Map(); storage({ kept, copies: true });
    const a = await app(), b = await app(); await rest();
    await a.changeTemplates((l) => [a.t('from a'), ...l]); await b.changeTemplates((l) => [b.t('from b'), ...l]);
    await a.addStickers(['xa']); await b.addStickers(['xb']);
    expect([names(b.ownTemplates.value), b.myStickers.value]).toEqual([['from b', 'from a'], ['xb', 'xa']]);
    expect(names(await a.allTemplates())).toEqual(['from b', 'from a']); // for a backup it is read anew
  });
  it('wait for room like everything else', async () => {
    const p = storage(), a = await app();
    await a.addStickers(['xs1']);
    p.full = true;
    await a.addStickers(['xs2']);
    expect([a.waiting.value, a.myStickers.value, p.of('kv').stickers]).toEqual(['work', ['xs2', 'xs1'], ['xs1']]);
    p.full = false; await rest(6000);
    expect([a.waiting.value, p.of('kv').stickers]).toEqual(['', ['xs2', 'xs1']]);
  });
  it('say so when they cannot be read', async () => {
    const p = storage(), a = await app();
    await a.addStickers(['xs1']);
    p.damaged.add('kv/stickers');
    await expect(a.allStickers()).rejects.toThrow();
  });
});
