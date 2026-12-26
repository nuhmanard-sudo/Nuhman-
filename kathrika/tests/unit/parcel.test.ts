import { inflateSync, zipSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { assets, deleteAsset, putAsset, type Asset } from '@/engine/media/assets';
import { every, newAudio, newMedia, newProject, newText, type MediaItem, type Project } from '@/engine/model';
import * as O from '@/engine/ops';
import { db } from '@/lib/db';
import { openZip, packZip } from '@/lib/zip';
import { myFonts, type MyFont } from '@/ui/fontstore';
import { backup, Foreign, forOthers, openParcel, packGift, takeIn } from '@/ui/parcel';
import { asTemplate, changeTemplates, fontsOf, ownPictures, ownTemplates, templateOf, type OwnTemplate } from '@/ui/projects';
import { fillTemplate, makerOf } from '@/ui/templates';
import type { TemplateDef } from '@/data/templates';

vi.mock('fflate', { spy: true });
const put = (id: string, kind: Asset['kind'], name: string, more: Partial<Asset> = {}) => putAsset({ id, kind, name, mime: '', size: 9, w: 800, h: 600, dur: kind === 'image' ? 0 : 20, created: 5, ...more }, new Blob([`inside ${name}`], { type: more.mime ?? '' }));
const font = (id: string, name: string): MyFont => ({ id, name, file: `${name}.ttf`, enc: 'ml', unsure: false, codes: [65, 66], weight: 400, can: ['ml'], data: new ArrayBuffer(8), raw: new ArrayBuffer(8) });
/** Another phone, on which the app was just installed. */
async function newPhone() {
  for (const id of [...assets.peek().keys()]) await deleteAsset(id);
  for (const k of ['projects', 'kv', 'fonts'] as const) for (const id of await db.keys(k)) await db.del(k, id);
  await changeTemplates(() => []); myFonts.value = [];
}
const none = () => {};

/** A wedding film: own photo and video, one of them in a combined clip, a logo, a song, a colour table, words in an own font. */
function wedding(): Project {
  let p = newProject({
    name: 'Wedding', main: [newMedia('xphoto', 3, { lut: { asset: 'xcube', amt: 1 } }), newMedia('xfilm', 4, { in: 7 }), newMedia('scene:sunset', 2)], markers: [{ t: 1, c: '#ff0000', name: 'Ammu enters' }],
    layers: [newMedia('xlogo', 9, { start: 0, tf: { x: 0.4, y: -0.4, scale: 0.2, rot: 0, opacity: 1 } }), newText('മംഗളം', 0, 3)], audio: [newAudio('xsong', 'Song', 0, 9)],
  });
  const text = p.layers[1] as Extract<Project['layers'][number], { kind: 'text' }>;
  p = O.settle(p, { ...p, layers: [p.layers[0], { ...text, style: { ...text.style, font: 'my1' } }] });
  return O.combine(p, [p.main[1].id, p.main[2].id])!.p;
}
beforeEach(async () => {
  await newPhone();
  await put('xphoto', 'image', 'holiday at home.jpg', { thumb: 'data:image/jpeg;base64,AAAA' }); await put('xfilm', 'video', 'my family.mp4', { audio: true, thumb: 'data:image/jpeg;base64,AAAA' });
  await put('xlogo', 'image', 'logo.gif', { mime: 'image/gif', loop: 1, thumb: 'data:image/webp;base64,AAAA', look: { crop: { x: 0, y: 0, w: 1, h: 1, turn: 0 } } }); await put('xsong', 'audio', 'song.mp3', { mime: 'audio/mpeg', audio: true, credit: { title: 'Song', by: 'A singer', lic: 'CC BY 4.0', src: 'x' } as Asset['credit'] }); await put('xcube', 'lut', 'warm.cube');
  myFonts.value = [font('my1', 'Meera FML')];
});
const keep = (p: Project): OwnTemplate => ({ id: 't1', name: 'കല്യാണം', by: 'Anu', p: asTemplate(p, new Set(ownPictures(p).filter((x) => x.fixed).map((x) => x.a.id))) });
const pack = async (x: OwnTemplate, by = 'Anu Studio') => packGift(await forOthers(x), by);

describe('templates for other people', () => {
  it('knows a logo from a photo', () => {
    expect(ownPictures(wedding()).map((x) => [x.a.id, x.fixed])).toEqual([['xphoto', false], ['xlogo', true], ['xfilm', false]]);
  });
  it('leaves own photos and videos at home and takes along what is part of the design', async () => {
    const x = keep(wedding()), g = await forOthers(x), text = new TextDecoder().decode(await (await packGift(g, 'Anu Studio')).arrayBuffer());
    expect(g.files.map((f) => f.a.id).sort()).toEqual(['xcube', 'xlogo', 'xsong']);
    expect([g.stay, g.lost, g.fonts]).toEqual([2, [], [{ id: 'my1', name: 'Meera FML', weight: 400 }]]);
    for (const secret of ['xphoto', 'xfilm', 'holiday', 'family', 'Ammu']) expect(text, secret).not.toContain(secret);
    expect(text).toContain('inside song.mp3'); expect(text).toContain('Anu Studio');
    const logo = g.files.find((f) => f.a.id === 'xlogo')!.a, song = g.files.find((f) => f.a.id === 'xsong')!.a;
    expect(logo.look).toBeUndefined(); expect(song.credit?.by).toBe('A singer');
    // the maker's own one stays as it was
    expect(x.p.main[0].asset).toBe('xphoto');
  });
  it('opens on another phone, once', async () => {
    const z = await pack(keep(wedding()));
    await newPhone();
    const got = await takeIn(await openParcel(z), none), [x] = ownTemplates.peek();
    expect([got.projects, got.templates.length, got.had.length]).toEqual([0, 1, 0]);
    expect(x).toMatchObject({ id: 't1', name: 'കല്യാണം', by: 'Anu Studio', got: true });
    expect([...assets.peek().keys()].sort()).toEqual(['xcube', 'xlogo', 'xsong']);
    const d = templateOf(x);
    expect([d.slots, makerOf(d)]).toEqual([2, 'Anu Studio']);
    expect(O.mediaIn(x.p).map((m) => [m.asset.split(':')[0], m.slot])).toEqual([['scene', 0], ['xlogo', undefined], ['scene', 1], ['scene', undefined]]);
    const again = await takeIn(await openParcel(z), none);
    expect([again.templates.length, again.had.map((h) => h.id), ownTemplates.peek().length]).toEqual([0, ['t1'], 1]);
  });
  it('shows a font of the same name if there is one', async () => {
    const z = await pack(keep(wedding())), written = (p: Project) => [...fontsOf(p)];
    await newPhone();
    await takeIn(await openParcel(z), none);
    const x = ownTemplates.peek()[0];
    expect(written(templateOf(x).make())).toEqual(['manjari']);
    expect(templateOf(x).make()).toBe(templateOf(x).make());
    myFonts.value = [font('my7', 'Meera FML')];
    expect(written(templateOf(x).make())).toEqual(['my7']);
    // sent on, it still says which font belongs there, and who made it
    const g = await forOthers(x);
    expect([g.fonts, g.t.by, g.stay]).toEqual([[{ id: 'my1', name: 'Meera FML', weight: 400 }], 'Anu Studio', 0]);
  });
  it('takes only what a template needs, and nothing else that is in the file', async () => {
    const z = await openZip(await pack(keep(wedding()))), head = JSON.parse(await z.get('kathrika.json')!.text());
    head.projects = [newProject({ name: 'Not asked for' })]; head.stickers = ['xspare']; head.looks = { text: [{ id: 'l1', name: 'x', style: {} }] };
    head.assets.push({ id: 'xspare', kind: 'image', name: 'spare', mime: 'image/png', size: 1, w: 1, h: 1, dur: 0, created: 0 }, { id: 'scene:sunset', kind: 'image', name: 'not mine', mime: '', size: 1, w: 1, h: 1, dur: 0, created: 0 });
    const more = await packZip([{ name: 'kathrika.json', data: new Blob([JSON.stringify(head)]) }, ...[...z].filter(([n]) => n !== 'kathrika.json').map(([name, data]) => ({ name, data })), { name: 'files/xspare', data: new Blob(['x']) }]);
    await newPhone();
    const got = await takeIn(await openParcel(more), none);
    expect([got.projects, got.templates.length]).toEqual([0, 1]);
    expect([...assets.peek().keys()].sort()).toEqual(['xcube', 'xlogo', 'xsong']); expect((await db.keys('projects')).length).toBe(0);
  });
  it('never replaces a file or a template that is here already', async () => {
    const z = await pack({ ...keep(wedding()), name: 'Another name' });
    await newPhone();
    await put('xlogo', 'image', 'my own logo', { mime: 'image/gif', loop: 1 }); await changeTemplates(() => [{ id: 't1', name: 'Mine', p: newProject() }]);
    await takeIn(await openParcel(z), none);
    expect(assets.peek().get('xlogo')!.name).toBe('my own logo'); expect(ownTemplates.peek().map((x) => x.name)).toEqual(['Mine']);
  });
  it('knows what is not its own file', async () => {
    const zip = (o: unknown, name = 'kathrika.json') => packZip([{ name, data: new Blob([typeof o === 'string' ? o : JSON.stringify(o)]) }]), says = (b: Blob) => openParcel(b).then(() => 'opened', (e) => (e instanceof Foreign ? (e.why ?? 'foreign') : `${e}`));
    expect(await says(new Blob(['no zip at all, just words']))).toBe('foreign');
    expect(await says(await zip({ app: 'kathrika', v: 1 }, 'other.json'))).toBe('foreign');
    expect(await says(await zip('{"app":'))).toBe('broken'); // it begins like one of ours
    for (const x of [null, 5, [], {}, { app: 'word' }, { app: 'kathrika' }, { app: 'kathrika', v: 'x' }]) expect(await says(await zip(x)), JSON.stringify(x)).toBe('foreign');
    expect(await says(await zip({ app: 'kathrika', v: 2, something: 'new' }))).toBe('newer');
    expect(await says(await zip({ app: 'kathrika', v: 1 }))).toBe('opened');
    // when the phone was offline before all of it had come: whoever is told that it is none of ours throws it away
    const all = await pack(keep(wedding())); for (const share of [0.2, 0.5, 0.99]) expect(await says(all.slice(0, all.size * share)), `${share}`).toBe('broken');
    expect(await says(all.slice(0, 20))).toBe('foreign'); expect(await says(new Blob([]))).toBe('foreign');
  });
  it('does not unpack a zip file of something else', async () => {
    const words = zipSync({ 'word/document.xml': new Uint8Array(3e6).fill(65), 'word/media/a.xml': new Uint8Array(3e6).fill(66) }) as Uint8Array<ArrayBuffer>;
    vi.mocked(inflateSync).mockClear();
    await expect(openZip(new Blob([words]), 'kathrika.json')).rejects.toThrow('something else'); expect(inflateSync).not.toHaveBeenCalled();
    expect([...(await openZip(new Blob([words]))).values()].map((x) => x.size)).toEqual([3e6, 3e6]); expect(inflateSync).toHaveBeenCalledTimes(2);
  });
  it('makes nothing of a template that is broken', async () => {
    const zip = (templates: unknown) => packZip([{ name: 'kathrika.json', data: new Blob([JSON.stringify({ app: 'kathrika', v: 1, shared: true, templates })]) }]);
    for (const t of [[{ id: 'a', name: 'n' }], [{ id: 'a', name: 'n', p: { v: 1 } }], [{ id: '../a', name: 'n', p: newProject() }], [null, 7, 'x'], { length: 3 }]) {
      const got = await takeIn(await openParcel(await zip(t)), none);
      expect([got.templates.length, ownTemplates.peek().length], JSON.stringify(t).slice(0, 60)).toEqual([0, 0]);
    }
  });
});

describe('backups', () => {
  it('bring everything back on another phone', async () => {
    const p = { ...wedding(), id: 'p1' }, q = newProject({ id: 'p2', name: 'Binned', trash: 5 });
    p.layers = [...p.layers, { ...newMedia('scene:rain', 2, { start: 0 }), mask: { type: 'text', x: 0, y: 0, w: 1, h: 1, rot: 0, feather: 0, round: 0, invert: false, text: 'ഓ', font: 'my2' } } as MediaItem];
    myFonts.value = [font('my1', 'Meera FML'), font('my2', 'Karthika FML'), font('my3', 'Not used')];
    await db.put('projects', 'p1', p); await db.put('projects', 'p2', q); await db.put('kv', 'thumb:p1', 'data:image/jpeg;base64,AAAA'); await changeTemplates(() => [keep(p)]);
    for (const f of myFonts.peek()) await db.put('fonts', f.id, f);
    const { file: some, lost, unread } = await backup(['p1'], none), one = await openParcel(some);
    expect([lost, unread]).toEqual([[], 0]);
    expect(one.b.fonts.map((f) => f.id).sort()).toEqual(['my1', 'my2']); expect(one.b.templates).toBeUndefined();
    const { file: all } = await backup(null, none);
    await newPhone();
    const got = await takeIn(await openParcel(all), none);
    expect([got.projects, got.templates.map((x) => x.got), got.lost, got.unread]).toEqual([1, [undefined], [], 0]);
    expect(await db.get('projects', 'p1')).toEqual(p); expect(await db.get('kv', 'thumb:p1')).toBe('data:image/jpeg;base64,AAAA');
    expect([...assets.peek().keys()].sort()).toEqual(['xcube', 'xfilm', 'xlogo', 'xphoto', 'xsong']); expect((await db.keys('fonts')).length).toBe(3);
    // the same once more changes nothing, a project that was changed since stays and the old one comes beside it
    await takeIn(await openParcel(all), none); expect((await db.keys('projects')).length).toBe(1);
    await db.put('projects', 'p1', { ...p, name: 'Changed', updated: p.updated + 9 }); await takeIn(await openParcel(all), none);
    expect((await db.all<Project>('projects')).map((x) => x.name).sort()).toEqual(['Changed', 'Wedding']);
  });
});

describe('filling a template', () => {
  const def = (p: Project): TemplateDef => ({ id: 'test', name: 'n', ml: 'n', cat: 'x', slots: 2, w: p.w, h: p.h, make: () => p }), mine = (p: Project) => templateOf({ id: `f${Math.random()}`, name: 'n', p: asTemplate(p) });
  const a = () => assets.peek().get('xphoto')!, v = () => assets.peek().get('xfilm')!;
  it('puts clips in at every level', () => {
    const p = wedding(), q = fillTemplate(mine({ ...p, layers: p.layers.slice(1) }), [v(), a()]);
    expect(O.mediaIn(q).map((m) => m.asset)).toEqual(['xfilm', 'xphoto', 'scene:sunset']);
    expect(q.main[1].sub!.main[0].asset).toBe('xphoto'); expect(q.main[1].asset).toMatch(/^comp:/); expect(q.main[1].asset).not.toBe(p.main[1].asset);
    let places = 0; every(q, (i) => { if (i.kind === 'media' && i.slot !== undefined) places++; }); expect(places).toBe(0);
  });
  it('goes on in the clip where the last place ended', () => {
    const p = newProject({ main: [0, 1, 2].map((slot) => newMedia('scene:rain', 3, { start: slot * 3, slot })) }), q = fillTemplate(def(p), [v()]);
    expect(q.main.map((m) => m.in)).toEqual([0, 3, 6]);
  });
  it('shows the same moment in a clip that lies over itself', () => {
    const p = newProject({ main: [newMedia('xfilm', 5, { in: 4 }), newMedia('xphoto', 2, { start: 5 })], layers: [newText('behind', 0, 5), newMedia('xfilm', 5, { start: 0, in: 4, lane: 1 }), newMedia('xfilm', 2, { start: 1, in: 5, lane: 2 })] });
    const q = fillTemplate(mine(p), [v(), a()]), over = q.layers.filter((l): l is MediaItem => l.kind === 'media');
    expect([q.main[0].asset, q.main[0].in]).toEqual(['xfilm', 0]); expect(over.map((l) => [l.asset, l.in])).toEqual([['xfilm', 0], ['xfilm', 1]]);
  });
});
