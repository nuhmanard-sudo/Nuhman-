/** Files that carry work from one phone to another: backups with everything in them, and templates for other people. */
import { among, count, flag, goodAsset, goodPicture, goodProject, key, list, LOOKS, must, num, textStyle, thing, words, type Check, type Table } from '@/engine/check';
import { assetOf, assets, blobOf, deleteAsset, loadAssets, putAsset, type Asset } from '@/engine/media/assets';
import { plainCopy, soundOf } from '@/engine/media/plain';
import { uid, type Id, type Project } from '@/engine/model';
import { assetIds, mapItems, mediaIn, shownIds } from '@/engine/ops';
import { letGo, ownCopy, rules, stored, takesParts } from '@/engine/export/filmFile';
import { NoRoom } from '@/engine/stop';
import type { ScriptId } from '@/engine/text/scripts';
import { db, freeBytes, roomFor } from '@/lib/db';
import { openZip, packZip, type ZipEntry } from '@/lib/zip';
import { loadMyFonts, myFonts, type MyFont } from './fontstore';
import { t } from './i18n';
import { addLooks, addStickers, allLooks, allStickers, myLooks, myStickers, type ColorLook, type Looks, type TextLook, type TransLook } from './mine';
import { allTemplates, changeTemplates, fontsOf, made, ownTemplates, unbin, withSources, type Letters, type OwnTemplate } from './projects';
import { loadDrafts } from './state';

type FontNote = Omit<MyFont, 'data' | 'raw'>;
/** What stands in the first file of a parcel. */
interface Parcel {
  app: 'kathrika'; v: 1; projects: Project[]; thumbs: Record<Id, string>; assets: Asset[]; fonts: FontNote[]; templates?: OwnTemplate[]; looks?: Partial<Looks>; stickers?: Id[];
  /** Made for other people: only its templates count. */
  shared?: true;
}
const HEAD = 'kathrika.json';
/** Throws a RangeError when it becomes too big for a zip file. */
const wrap = (p: Omit<Parcel, 'app' | 'v'>, files: ZipEntry[], on?: (share: number) => void, without?: (name: string) => void) => packZip([{ name: HEAD, data: new Blob([JSON.stringify({ app: 'kathrika', v: 1, ...p } satisfies Parcel)]) }, ...files], on, without);

/* ------------------------------------------------------------------ backups */

/** A backup, and what is missing in it because it could not be read: the names of files, and how many projects. */
export interface Packed { file: Blob; lost: string[]; unread: number }
/** Everything the given projects need in one file: photos, videos, sounds and added fonts too. Without `ids`: all projects, templates and looks. Fails when it cannot tell what there is: a
 *  backup without somebody's work must not look like a good one. One damaged list, though, is named among what is missing, and keeps nobody from saving all the rest. */
export async function backup(ids: Id[] | null, on: (share: number) => void): Promise<Packed> {
  const got = ids ? { list: await Promise.all(ids.map((id) => db.get<Project>('projects', id))), lost: [] } : await db.most<Project>('projects'), projects = got.list.filter((p) => !!p && (!!ids || !p.trash)) as Project[];
  if ((ids && projects.length < ids.length) || !(await loadAssets())) throw new Error('not everything is there');
  const lost: string[] = [], most = <T>(l: Promise<T>, known: { peek(): T }, name: string) => l.catch((e: unknown) => { console.warn(e); lost.push(name); return known.peek(); });
  const [templates, looks, stickers] = ids ? [] : await Promise.all([most(allTemplates(), ownTemplates, t('my_templates')), most(allLooks(), myLooks, t('my_looks')), most(allStickers(), myStickers, t('sticker'))]), from = [...projects, ...(templates ?? []).map((x) => x.p)];
  const need = new Set(from.flatMap((p) => [...assetIds(p)])), shown = new Set(from.flatMap((p) => [...shownIds(p)])), letters = new Set(from.flatMap((p) => [...fontsOf(p)])), thumbs: Record<Id, string> = {}, files: ZipEntry[] = [], here: Asset[] = [];
  for (const l of looks?.color ?? []) if (l.lut) need.add(l.lut.asset);
  for (const id of stickers ?? []) need.add(id);
  for (const p of projects) { const s = await db.get<string>('kv', 'thumb:' + p.id).catch(() => undefined); if (s) thumbs[p.id] = s; }
  // With the original a piece that plays backwards can be turned round again. It comes along where it does not make the file much larger: the whole wedding is too much for ten seconds of it
  const sizeOf = (id: Id) => (made(id) ? assets.peek().get(id)?.size ?? 0 : 0), whole = [...withSources(new Set(need))].filter((id) => !need.has(id)).sort((a, b) => sizeOf(a) - sizeOf(b));
  let sum = [...need].reduce((n, id) => n + sizeOf(id), 0);
  const upto = Math.min(sum * 1.5 + 50e6, 3.9e9);
  for (const id of whole) if ((sum += sizeOf(id)) <= upto) need.add(id);
  const unknown = t('file_unknown');
  for (const id of need) {
    if (!made(id)) continue;
    const a = assets.peek().get(id), b = a && (await blobOf(id).catch(() => null));
    if (a && b) { here.push(a); files.push({ name: `files/${id}`, data: b }); } else if (a || shown.has(id)) lost.push(a?.name || unknown);
  }
  const letter = async () => (await db.keys('fonts')).filter((k) => (!ids || letters.has(k)) && !myFonts.peek().some((f) => f.id === k));
  if ((await letter()).length) await loadMyFonts();
  lost.push(...(await letter()).map(() => t('font')));
  const fonts = myFonts.peek().filter((f) => !ids || letters.has(f.id));
  for (const f of fonts) files.push({ name: `fonts/${f.id}`, data: new Blob([f.data]) }, { name: `fonts/${f.id}.raw`, data: new Blob([f.raw]) });
  const file = await wrap({ projects, thumbs, assets: here, fonts: fonts.map(({ data: _, raw: _r, ...f }) => f), templates, looks, stickers }, files, on, (n) => lost.push(here.find((a) => n === `files/${a.id}`)?.name || unknown));
  return { file, lost, unread: got.lost.length };
}

/* ------------------------------------------------------------------ templates for other people */

/** What stands in a place until somebody fills it, by the number of the place. */
const STANDINS = ['backwater', 'couple', 'tea-hills', 'friends', 'sunset', 'tharavadu', 'waterfall', 'kite', 'beach-top', 'village-path', 'coconut-grove', 'viewpoint'];

/** A template made ready for other people. */
export interface Gift {
  t: OwnTemplate;
  /** Pictures, videos and sounds that are part of it, and so go along. */
  files: { a: Asset; b: Blob }[];
  /** Names of files that could not be read or packed anew, and are missing in it. */
  lost: string[];
  /** Fonts that stay with the maker: hardly any licence lets them be passed on. */
  fonts: Letters[];
  /** How many of the maker's own photos and videos stay with them. */
  stay: number;
}
export async function forOthers(x: OwnTemplate, stop?: AbortSignal): Promise<Gift> {
  const open = mapItems(x.p, (i, heard) => (i.kind === 'media' && !i.sub && !heard && i.slot !== undefined ? { ...i, asset: `scene:${STANDINS[i.slot % STANDINS.length]}`, crop: undefined } : i));
  const stay = new Set(mediaIn(x.p).filter((m) => m.slot !== undefined && made(m.asset)).map((m) => m.asset)), seen = new Set(mediaIn(open).map((m) => m.asset)), files: Gift['files'] = [], lost: string[] = [], other = new Map<Id, Id>();
  for (const id of shownIds(open)) {
    if (!made(id)) continue;
    stop?.throwIfAborted();
    const a = assetOf(id), about = { name: a?.name ?? '', created: 0, credit: a?.credit };
    try {
      const b = await blobOf(id);
      if (!a) throw new Error('missing-file');
      if (a.kind === 'video' && !seen.has(id)) { // of a video that can only be heard, nobody gets to see anything
        const s = await soundOf(b), n = `${id}s`;
        if (!s) throw new Error('no sound');
        other.set(id, n);
        files.push({ a: { id: n, kind: 'audio', mime: s.type, size: s.size, w: 0, h: 0, dur: a.dur, audio: true, ...about }, b: s });
        continue;
      }
      const { file, w, h } = await plainCopy(a, b);
      files.push({ a: { id, kind: a.kind, mime: file.type || a.mime, size: file.size, w, h, dur: a.dur, fps: a.fps, loop: a.loop, audio: a.audio, hdr: a.hdr, thumb: a.thumb, ...about }, b: file });
    } catch (e) { console.error(e); lost.push(about.name || '?'); }
  }
  const ready = mapItems(open, (i) => { const n = 'asset' in i && other.get(i.asset); return n ? { ...i, asset: n } : i; }), used = fontsOf(ready), mine = myFonts.peek().filter((f) => used.has(f.id));
  const fonts = [...mine, ...(x.fonts ?? []).filter((f) => used.has(f.id) && !mine.some((m) => m.id === f.id))].map(({ id, name, weight }) => ({ id, name, weight })), now = Date.now();
  return { t: { id: x.id, name: x.name, by: x.by, fonts: fonts.length ? fonts : undefined, p: { ...ready, name: x.name, created: now, updated: now, markers: undefined } }, files, lost, fonts, stay: stay.size };
}
export const packGift = (g: Gift, by: string): Promise<Blob> => wrap({ projects: [], thumbs: {}, assets: g.files.map((f) => f.a), fonts: [], templates: [{ ...g.t, by: by || undefined }], shared: true }, g.files.map(({ a, b }) => ({ name: `files/${a.id}`, data: b })));

/* ------------------------------------------------------------------ opening one */

const id: Check<Id> = (v) => (typeof v === 'string' && /^[\w-]{1,80}$/.test(v) ? v : undefined), title = words(300), MANY = 20000;
/** Longest name of a maker. */
export const BY = 40;
const letters = { id: must(id), name: must(title), weight: must(num(1, 1000), 400) };
/** A project is looked at later, when its files are here: whether a combined clip has sound depends on them. */
const later: Check<Project> = (v) => (v && typeof v === 'object' ? (v as Project) : undefined);
const script: Check<ScriptId> = (v) => key(v) as ScriptId | undefined;
const looks: Table<Looks> = {
  text: must(list(thing<TextLook>({ id: must(id), name: must(title), style: must(textStyle), blend: LOOKS.blend, anim: LOOKS.anim }), MANY), []),
  color: must(list(thing<ColorLook>({ id: must(id), name: must(title), fx: LOOKS.fx, adj: LOOKS.adj, filter: LOOKS.filter, lut: LOOKS.lut }), MANY), []),
  trans: must(list(thing<TransLook>({ id: must(id), name: must(title), dur: must(num(0.01, 60), 0.6), own: must(LOOKS.own) }), MANY), []),
};
const parcel = thing<Parcel>({
  app: must(among<'kathrika'>({ kathrika: 1 })), v: must((v) => (v === 1 ? v : undefined)), projects: must(list(later, MANY), []), assets: must(list(goodAsset, MANY), []),
  thumbs: must((v) => (v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, s]) => goodPicture(s))) : undefined), {}),
  fonts: must(list(thing<FontNote>({ ...letters, file: must(title, ''), enc: must(among<MyFont['enc']>({ unicode: 1, ml: 1, mlb: 1 })), unsure: must(flag, false), codes: must(list(count(0, 0x10ffff), 70000)), can: must(list(script, 200), []) }), MANY), []),
  templates: list(thing<OwnTemplate>({ id: must(id), name: must(title, ''), p: must(later), by: words(BY), got: flag, fonts: list(thing<Letters>(letters), 500) }), MANY), looks: thing(looks) as Check<Partial<Looks>>, stickers: list(id, MANY), shared: (v) => (v === true ? v : undefined),
});

/** Not one of ours, or damaged. `why`: made with a later version of the app, or it begins like one of ours and is damaged, as when the phone was offline before all of it had come. */
export class Foreign extends Error { constructor(readonly why?: 'newer' | 'broken') { super('parcel'); } }
export interface Opened { b: Parcel; zip: Map<string, Blob> }
export async function openParcel(file: Blob): Promise<Opened> {
  let raw: unknown, zip: Map<string, Blob>;
  try {
    zip = await openZip(file, HEAD);
    const head = zip.get(HEAD);
    if (!head || head.size > 300e6) throw new Error('nothing to read in it');
    raw = JSON.parse(await head.text());
  } catch (e) {
    console.warn(e);
    if (e instanceof DOMException) throw e; // it says that the file cannot be read, not what is in it
    throw new Foreign((await file.slice(30, 30 + HEAD.length).text()) === HEAD ? 'broken' : undefined);
  }
  const b = parcel(raw), v = raw as { app?: unknown; v?: unknown } | null;
  if (!b) throw new Foreign(v?.app === 'kathrika' && typeof v.v === 'number' && v.v > 1 ? 'newer' : undefined);
  return { b: b.shared ? { ...b, projects: [], thumbs: {}, fonts: [], looks: undefined, stickers: undefined } : b, zip };
}

export interface Taken {
  projects: number; /** New here. */ templates: OwnTemplate[]; /** Were here already. */ had: OwnTemplate[];
  /** Names of files that are missing now: there was none in the parcel, or it could not be stored. */
  lost: string[]; /** How many projects in it are damaged. */ unread: number;
}
/** Takes everything in a parcel over to this phone, or nothing at all when there is no room for it. Nothing that is here already is replaced: a project that was
 *  changed since comes back as a second one. */
export async function takeIn({ b, zip }: Opened, on: (share: number) => void): Promise<Taken> {
  const mine = ownTemplates.peek(), had = mine.filter((x) => b.templates?.some((y) => y.id === x.id)), fresh = (b.templates ?? []).filter((x, i, l) => !had.some((y) => y.id === x.id) && l.findIndex((y) => y.id === x.id) === i);
  // of a file for other people, only what its new templates use
  const need = b.shared && new Set(fresh.flatMap((x) => { const p = goodProject(x.p); return p ? [...assetIds(p)] : []; })), was = assets.peek(), files = new Set(await db.keys('blobs')), lost: string[] = [];
  // what is written about a file may be here without the file itself
  const list_ = b.assets.filter((a) => made(a.id) && !(files.has(a.id) && was.has(a.id) && !was.get(a.id)!.temp) && (!need || need.has(a.id)));
  const sizes = [...list_.map((a) => `files/${a.id}`), ...b.fonts.map((f) => `fonts/${f.id}`)].map((n) => zip.get(n)?.size ?? 0);
  if (!takesParts()) sizes.push(...sizes.filter((x) => x > rules.from)); // these are here once more until the next start
  if (((await freeBytes()) ?? Infinity) < sizes.reduce((s, x) => s + x, 0) + 50e6 || !(await roomFor(sizes))) throw new NoRoom();
  /** Takes back what has come up to that one: a backup is brought in as a whole or not at all. */
  const undo = async (n: number) => { for (const x of list_.slice(0, n + 1)) if (!was.has(x.id)) await deleteAsset(x.id); throw new NoRoom(); };
  for (const [n, a] of list_.entries()) {
    const data = zip.get(`files/${a.id}`);
    on(n / (list_.length + 1));
    // it is never read as a whole: a long video would not fit into memory
    const copy = data && (await ownCopy(data, a.mime).catch(async (e: unknown) => { if (e instanceof NoRoom) await undo(n); console.warn(e); }));
    if (!copy || !(await putAsset(b.shared ? { ...a, created: Date.now() } : a, copy))) { lost.push(a.name || t('file_unknown')); continue; }
    const waits = db.waits('blobs', a.id); // where nobody knows how much is free, this shows when it is not enough
    if (waits) await undo(n).finally(() => letGo(copy));
    await stored(copy, a.id);
  }
  for (const f of b.fonts) {
    const data = zip.get(`fonts/${f.id}`), raw = zip.get(`fonts/${f.id}.raw`);
    if (!myFonts.peek().some((x) => x.id === f.id)) try { await db.put('fonts', f.id, { ...f, data: await data!.arrayBuffer(), raw: await (raw ?? data!).arrayBuffer() }); } catch (e) { console.warn(e); lost.push(f.name); }
  }
  if (b.fonts.length) await loadMyFonts();
  // one that is here but cannot be read any more is replaced
  const here = new Map(b.projects.length ? (await db.most<Project>('projects')).list.map((p) => [p.id, p]) : []);
  let n = 0, unread = 0;
  for (const x of b.projects) {
    const p = goodProject(x);
    if (!p) { unread++; continue; }
    n++;
    const old = here.get(p.id);
    if (old && old.updated === p.updated) { if (old.trash) await unbin([p.id]); continue; }
    const to = old ? uid('p') : p.id, { trash: _, ...q } = p, thumb = b.thumbs[p.id];
    await db.put('projects', to, { ...q, id: to });
    if (thumb) await db.spare('kv', 'thumb:' + to, thumb).catch(() => {});
  }
  const more = fresh.flatMap((x) => { const p = goodProject(x.p); return p ? [{ ...x, p, ...(b.shared && { got: true }) }] : []; });
  if (more.length) await changeTemplates((l) => { const add = more.filter((x) => !l.some((y) => y.id === x.id)); return b.shared ? [...add, ...l] : [...l, ...add]; });
  if (b.looks) await addLooks(b.looks);
  if (b.stickers?.length) await addStickers(b.stickers.filter((s) => assets.peek().has(s)), true);
  if (n) await loadDrafts();
  return { projects: n, templates: more, had, lost, unread };
}
