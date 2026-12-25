/** Backups on phones on which something is wrong: they say what is missing, and bring back what is in them. */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import type { Asset } from '@/engine/media/assets';
import type { Project } from '@/engine/model';
import { fault, storage, type Rows } from './storage';

beforeEach(() => { vi.resetModules(); vi.stubGlobal('window', globalThis); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const file = (id: string, more: Partial<Asset> = {}): Asset => ({ id, kind: 'video', name: `${id}.mp4`, mime: 'video/mp4', size: 5, w: 800, h: 600, dur: 20, created: 5, ...more });
const none = () => {};
/** The app, opened anew: on the same phone with `kept`, otherwise on another one. */
async function app(kept: Rows = new Map(), set: Partial<ReturnType<typeof storage>> = {}) {
  vi.resetModules();
  const phone = Object.assign(storage({ kept }), set), D = await import('@/lib/db'), A = await import('@/engine/media/assets'), P = await import('@/ui/projects'), M = await import('@/ui/mine'), S = await import('@/ui/state'), E = await import('@/engine/model'), Z = await import('@/ui/parcel');
  await A.loadAssets().catch(none);
  const film = (id: string, name: string, clips: string[], more: Partial<Project> = {}) => D.db.put('projects', id, E.newProject({ id, name, main: clips.map((c) => E.newMedia(c, 4)), ...more })), names = async () => (await D.db.all<Project>('projects')).map((p) => p.name).sort();
  return { ...D, ...A, ...P, ...M, ...S, ...E, ...Z, phone, film, names };
}
const put = (a: Awaited<ReturnType<typeof app>>, id: string, more: Partial<Asset> = {}, b = new Blob([`inside ${id}`])) => a.putAsset(file(id, more), b);

describe('making a backup', () => {
  it('fails when the projects cannot be read, instead of giving an empty one', async () => {
    vi.useFakeTimers();
    const a = await app();
    await a.film('p1', 'Wedding', ['scene:rain']);
    a.phone.brim = true; a.phone.quit(); // the phone is full and the storage does not open just now
    const got = a.backup(null, none).then(() => 'made', () => 'fails'), one = a.backup(['p1'], none).then(() => 'made', () => 'fails');
    await vi.advanceTimersByTimeAsync(20e3);
    expect([await got, await one]).toEqual(['fails', 'fails']);
  });
  it('names a list that cannot be read, and fails when that is so for the project itself', async () => {
    const a = await app(), { t } = await import('@/ui/i18n');
    await a.film('p1', 'Wedding', ['scene:rain']); await a.addStickers(['xs1']); await a.changeTemplates(() => [{ id: 't1', name: 'Onam', p: a.newProject() }]);
    a.phone.damaged.add('kv/stickers');
    const all = await a.backup(null, none), o = await a.openParcel(all.file);
    expect([all.lost, o.b.projects.length, o.b.templates!.length]).toEqual([[t('sticker')], 1, 1]);
    expect((await a.backup(['p1'], none)).lost).toEqual([]);
    a.phone.damaged.add('projects/p1'); await expect(a.backup(['p1'], none)).rejects.toThrow(); await expect(a.backup(['gone'], none)).rejects.toThrow();
  });
  it('goes on without a damaged project, and says how many are missing', async () => {
    const a = await app();
    for (const n of [1, 2, 3]) await a.film(`p${n}`, `film ${n}`, ['scene:rain']);
    a.phone.damaged.add('projects/p2');
    const { file: z, unread } = await a.backup(null, none), o = await a.openParcel(z);
    expect([unread, o.b.projects.length]).toEqual([1, 2]);
  });
  it('fails when nobody can say which files there are, and names a font that cannot be read', async () => {
    const a = await app(), { t } = await import('@/ui/i18n'), most = a.db.most;
    await put(a, 'xfilm'); await a.film('p1', 'Wedding', ['xfilm']); await a.db.put('fonts', 'my1', { id: 'my1', name: 'Rachana' });
    a.phone.damaged.add('fonts/my1'); expect((await a.backup(null, none)).lost).toEqual([t('font')]);
    vi.spyOn(a.db, 'most').mockImplementation((s) => (s === 'assets' ? Promise.reject(fault('UnknownError')) : most(s)) as never);
    await expect(a.backup(null, none)).rejects.toThrow();
  });
  it('names the files that cannot be read', async () => {
    const a = await app(), { t } = await import('@/ui/i18n');
    await put(a, 'xgood'); await put(a, 'xbad', { name: 'temple.mp4' }); await put(a, 'xnone', { name: 'song.mp3', kind: 'audio' });
    await a.film('p1', 'Wedding', ['xgood', 'xbad', 'xnone', 'xunknown']);
    a.phone.damaged.add('blobs/xbad'); a.phone.kept.get('blobs')!.delete('xnone');
    const { file: z, lost } = await a.backup(['p1'], none), o = await a.openParcel(z);
    expect([lost.sort(), o.b.assets.map((x) => x.id), o.b.projects.length]).toEqual([['temple.mp4', 'song.mp3', t('file_unknown')].sort(), ['xgood'], 1]);
  });
  it('brings the original of a piece that runs backwards, but not where it is most of the file', async () => {
    const a = await app(), back = (id: string, of: string) => put(a, id, { size: 25e6, rev: { of, from: 900, to: 910 } });
    await put(a, 'xwedding', { size: 2.6e9 }); await back('xb1', 'xwedding'); await put(a, 'xkite', { size: 60e6 }); await back('xb2', 'xkite'); await put(a, 'xclip', { size: 40e6 });
    await a.film('p1', 'Reel', ['xb1', 'xb2', 'xclip']);
    const { file: z, lost } = await a.backup(['p1'], none), o = await a.openParcel(z);
    expect([lost, o.b.assets.map((x) => x.id).sort()]).toEqual([[], ['xb1', 'xb2', 'xclip', 'xkite']]);
  });
  it('leaves out a file that breaks while it is being read, and is a good one apart from that', async () => {
    const a = await app(), bad = new Blob(['x'.repeat(50)]), slice = bad.slice.bind(bad);
    await put(a, 'xgood');
    Object.defineProperty(bad, 'slice', { value: (...l: [number, number]) => { const b = slice(...l); Object.defineProperty(b, 'arrayBuffer', { value: async () => { throw fault('NotReadableError', 'The requested file could not be read'); } }); return b; } });
    await put(a, 'xbad', { name: 'temple.mp4' }, bad); await a.film('p1', 'Wedding', ['xgood', 'xbad']);
    const { file: z, lost } = await a.backup(['p1'], none), o = await a.openParcel(z);
    expect([lost, [...o.zip.keys()]]).toEqual([['temple.mp4'], ['kathrika.json', 'files/xgood']]);
    const b = await app(), got = await b.takeIn(await b.openParcel(z), none);
    expect([got.projects, got.lost, [...b.assets.peek().keys()]]).toEqual([1, ['temple.mp4'], ['xgood']]);
  });
});

describe('opening a backup', () => {
  it('brings back a clip of which only the description is left', async () => {
    const kept: Rows = new Map(), a = await app(kept), big = new Blob([new Uint8Array(9e6).fill(7)]);
    a.roomRules({ left: async () => 30e6 }); // the phone is full: the clip waits in memory, its description and the project are stored
    await put(a, 'xfilm', {}, big); await a.film('p1', 'Wedding', ['xfilm']);
    expect([a.waiting.value, [...kept.get('assets')!.keys()], [...kept.get('blobs')!.keys()]]).toEqual(['files', ['xfilm'], []]);
    const { file: z } = await a.backup(['p1'], none);
    const b = await app(kept); // the next day, with room again
    expect(await b.absent(['xfilm'])).toEqual(['xfilm']);
    const got = await b.takeIn(await b.openParcel(z), none);
    expect([got.projects, got.lost, (await b.blobOf('xfilm')).size]).toEqual([1, [], 9e6]);
  });
  it('says which clip could not be stored, and brings back the rest', async () => {
    const a = await app();
    await put(a, 'xfilm', { name: 'temple.mp4' }); await put(a, 'xother'); await a.film('p1', 'Wedding', ['xfilm', 'xother']);
    const { file: z } = await a.backup(null, none), b = await app(new Map(), { bad: (s) => s === 'blobs/xfilm' }), got = await b.takeIn(await b.openParcel(z), none);
    expect([got.projects, got.lost, await b.names(), [...b.phone.kept.get('blobs')!.keys()], b.assets.peek().get('xfilm')?.temp]).toEqual([1, ['temple.mp4'], ['Wedding'], ['xother'], true]);
  });
  it('takes back what has come when the phone turns out to be full on the way, but nothing that was here before', async () => {
    const a = await app(); for (const id of ['xold', 'xa', 'xb']) await put(a, id); await a.film('p1', 'Wedding', ['xold', 'xa', 'xb']);
    const { file: z } = await a.backup(null, none), b = await app();
    b.roomRules({ left: async () => undefined }); await b.db.put('assets', 'xold', file('xold')); await b.film('p9', 'Onam', ['xold']); await b.loadAssets(); // another project here uses that file as well, and has lost it
    Object.assign(b.phone, { bad: (s: string) => { if (s === 'assets/xb') b.phone.full = true; return false; } });
    await expect(b.takeIn(await b.openParcel(z), none)).rejects.toThrow('no room'); b.phone.full = false;
    expect([[...b.assets.peek().keys()], (await b.blobOf('xold')).size, await b.absent(['xa', 'xb']), await b.names()]).toEqual([['xold'], 11, ['xa', 'xb'], ['Onam']]);
  });
  it('counts damaged projects in it, and brings no second one of a template that is here', async () => {
    const a = await app(); await a.film('p1', 'Wedding', ['scene:rain']); await a.film('p2', 'Onam', ['scene:rain']); await a.changeTemplates(() => [{ id: 't1', name: 'Shop', p: a.newProject() }]);
    const o = await a.openParcel((await a.backup(null, none)).file); o.b.projects[1] = { id: 'p2', main: 'gone' } as never;
    expect(await a.takeIn(o, none)).toMatchObject({ projects: 1, unread: 1, templates: [], had: [{ id: 't1' }] }); expect((await a.allTemplates()).length).toBe(1);
  });
  it('does not replace newer work because another project is damaged', async () => {
    const a = await app();
    await a.film('p1', 'as it was last week', ['scene:rain'], { updated: 1000 });
    const { file: z } = await a.backup(null, none);
    await a.film('p1', 'with a week of work', ['scene:rain'], { updated: 9000 }); await a.film('p2', 'Lecture', ['scene:rain'], { updated: 9500 });
    a.phone.damaged.add('projects/p2');
    expect((await a.takeIn(await a.openParcel(z), none)).projects).toBe(1);
    a.phone.damaged.clear();
    expect(await a.names()).toEqual(['Lecture', 'as it was last week', 'with a week of work']);
  });
  it('puts back a project that cannot be read any more', async () => {
    const a = await app();
    await a.film('p1', 'Wedding', ['scene:rain']);
    const { file: z } = await a.backup(null, none);
    a.phone.damaged.add('projects/p1'); await a.loadDrafts(); expect(a.unread.value).toEqual(['p1']);
    await a.takeIn(await a.openParcel(z), none);
    expect([a.unread.value, a.drafts.value.map((d) => d.name)]).toEqual([[], ['Wedding']]);
  });
  it('stores each clip as a file of its own where a part of the backup might bring all of it along', async () => {
    const a = await app(), behind = new WeakMap<Blob, Blob>(), slice = Blob.prototype.slice;
    for (const id of ['xone', 'xtwo']) await put(a, id); await a.film('p1', 'Wedding', ['xone', 'xtwo']);
    const { file: z } = await a.backup(null, none);
    vi.spyOn(Blob.prototype, 'slice').mockImplementation(function (this: Blob, ...l) { const s = slice.apply(this, l); if (s.size < this.size) behind.set(s, this); else if (behind.has(this)) behind.set(s, behind.get(this)!); return s; });
    const stored = async (agent: string) => { vi.stubGlobal('navigator', { userAgent: agent }); const b = await app(); expect((await b.takeIn(await b.openParcel(z), none)).lost).toEqual([]); return Promise.all(['xone', 'xtwo'].map(async (id) => { const f: Blob = b.phone.of('blobs')[id]; return [await f.text(), f.type, behind.get(f) === z]; })); };
    expect(await stored('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1')).toEqual([['inside xone', 'video/mp4', false], ['inside xtwo', 'video/mp4', false]]);
    expect(await stored('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36')).toEqual([['inside xone', 'video/mp4', true], ['inside xtwo', 'video/mp4', true]]); // copied by the browser, and without a second room for it
  });
  it('copies the larger clips on their way there on an iPhone: with room for these twice, and none stays behind when it is not enough', async () => {
    const a = await app(), copies: Blob[] = [], gone: unknown[] = []; let full = 9;
    for (const id of ['xa', 'xb']) await put(a, id, {}, new Blob([new Uint8Array(5e6)])); await a.film('p1', 'Wedding', ['xa', 'xb']);
    const { file: z } = await a.backup(null, none), bring = async (free?: number, stuffed = false) => { const b = await app(undefined, { full: stuffed }); b.roomRules({ left: async () => free }); return { ...b, got: await b.takeIn(await b.openParcel(z), none).then((g) => g.lost, (e: Error) => e.message) }; };
    vi.stubGlobal('navigator', { userAgent: 'iPhone' });
    vi.doMock('@/engine/export/filmFile', async (real) => {
      const m = await real<typeof import('@/engine/export/filmFile')>(); m.rules.from = 1e6;
      return { ...m, ownCopy: async (b: Blob, type: string) => { if (copies.length === full) throw new (await import('@/engine/stop')).NoRoom(); const c = b.slice(0, b.size, type); copies.push(c); return m.liesIn(c, { name: String(copies.length), drop: async () => { gone.push(c); } }); } };
    });
    onTestFinished(() => { vi.doUnmock('@/engine/export/filmFile'); });
    expect([(await bring(118e6)).got, copies.length]).toEqual(['no room', 0]); // enough where nothing is copied
    expect([(await bring(122e6)).got, copies.length, gone.length]).toEqual([[], 2, 0]); // their own files stay beside them until the next start
    full = 3; const b = await bring(122e6); // the second of them does not fit any more
    expect([b.got, copies.length, gone.includes(copies[2]), [...b.assets.peek().keys()], b.phone.of('blobs'), await b.names()]).toEqual(['no room', 3, true, [], {}, []]);
    full = 9; const c = await bring(undefined, true); // where nobody can say how much room there is, it shows when the first one has to wait for some
    expect([c.got, copies.length, gone.includes(copies[3]), [...c.assets.peek().keys()], c.phone.of('blobs')]).toEqual(['no room', 4, true, [], {}]);
  });
  it('reads and writes long videos piece by piece', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Chrome/140.0.0.0' });
    const a = await app(), sizes: number[] = [], whole = Blob.prototype.arrayBuffer;
    await put(a, 'xlong', {}, new Blob([new Uint8Array(30e6)])); await a.film('p1', 'Wedding', ['xlong']);
    vi.spyOn(Blob.prototype, 'arrayBuffer').mockImplementation(function (this: Blob) { sizes.push(this.size); return whole.call(this); });
    const { file: z } = await a.backup(null, none), b = await app(), got = await b.takeIn(await b.openParcel(z), none), film = await b.blobOf('xlong');
    expect([got.lost, film.size, film.type]).toEqual([[], 30e6, 'video/mp4']);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(4 << 20);
  });
  it('tells a file that cannot be read now from one that is not its own', async () => {
    const { openParcel, Foreign } = await app(), z = new Blob(['x'.repeat(3000)]), slice = z.slice.bind(z);
    await expect(openParcel(z)).rejects.toBeInstanceOf(Foreign);
    Object.defineProperty(z, 'slice', { value: (...l: [number, number]) => { const b = slice(...l); Object.defineProperty(b, 'arrayBuffer', { value: async () => { throw new DOMException('The file has gone', 'NotReadableError'); } }); return b; } });
    await expect(openParcel(z)).rejects.not.toBeInstanceOf(Foreign);
  });
});
