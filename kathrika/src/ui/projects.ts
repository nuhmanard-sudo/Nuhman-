/** Looking after what the person made: copies, the bin, own templates, and clearing files nobody uses any more. */
import type { TemplateDef } from '@/data/templates';
import { assetOf, assets, coming, deleteAsset, loadAssets, type Asset } from '@/engine/media/assets';
import { cutAnew, every, newProject, uid, type AnyItem, type Id, type MediaItem, type Project } from '@/engine/model';
import { assetIds, mapItems, mediaIn, type Copied } from '@/engine/ops';
import { within } from '@/engine/stop';
import { fonts } from '@/engine/text/fonts';
import { db } from '@/lib/db';
import { kept } from '@/lib/kept';
import { native } from '@/platform';
import { loadMyFonts, myFonts, type MyFont } from './fontstore';
import { t } from './i18n';
import { myLooks, myStickers, type Looks } from './mine';
import { clipboard, loadDrafts, promptBox, states } from './state';

/** Days a deleted project can still be brought back. */
export const BIN_DAYS = 30;
/** Taken or added by the person, not something that comes with the app. */
export const made = (id: Id) => !/^(sfx|music|scene|color|comp|snap):/.test(id);

/** Every font that writes something in a project. */
export function fontsOf(p: Project): Set<string> {
  const s = new Set<string>(p.cover?.sub && fontsOf(p.cover.sub));
  every(p, (i) => {
    if (i.kind === 'text') { s.add(i.style.font); for (const m of i.marks ?? []) if (m.font) s.add(m.font); }
    if ('mask' in i && i.mask?.font) s.add(i.mask.font);
  });
  return s;
}
/** Another window of the browser may have added files and fonts since this one read what there is. They are read before a project is shown that uses them. The phone apps have only one window. */
export async function learnOf(p: Project): Promise<void> {
  if (native()) return;
  const files = [...assetIds(p)].some((id) => made(id) && !assets.peek().has(id)), letters = [...fontsOf(p)].some((id) => !fonts.has(id));
  await within(8000, Promise.all([files && loadAssets(), letters && loadMyFonts()]), 'the storage').catch((e) => console.warn('what another window added could not be read:', String(e)));
}

/* ------------------------------------------------------------------ files that are still needed */

/** Fails when it cannot be told, so that nothing is deleted that somebody still needs. */
async function needed(): Promise<Set<Id>> {
  const s = new Set<Id>(coming), add = (p: Project) => { for (const id of assetIds(p)) s.add(id); };
  // also what is stored: it may not have been read into memory yet
  const [all, templates, looks, stickers, copied] = await Promise.all([db.all<Project>('projects'), db.get<OwnTemplate[]>('kv', 'templates'), db.get<Partial<Looks>>('kv', 'looks'), db.get<Id[]>('kv', 'stickers'), db.get<Copied>('kv', 'clipboard')]);
  for (const p of [...all, ...states()]) add(p);
  for (const x of [...ownTemplates.peek(), ...(templates ?? [])]) add(x.p);
  for (const l of [...myLooks.peek().color, ...(looks?.color ?? [])]) if (l.lut) s.add(l.lut.asset);
  for (const id of [...myStickers.peek(), ...(stickers ?? [])]) s.add(id);
  for (const c of [clipboard.peek(), copied]) if (c) add({ ...newProject(), main: c.main, layers: c.layers, audio: c.audio });
  return withSources(s);
}
/** Also the files from which others were made: a second tap on "Reverse" goes back to the original. */
export function withSources(ids: Set<Id>): Set<Id> {
  for (const id of ids) { const r = assets.peek().get(id)?.rev; if (r) ids.add(r.of); } // comes to those that are added on the way too
  return ids;
}
/** Whether something still needs this file. When that cannot be told, it does. */
export const inUse = (id: Id): Promise<boolean> => needed().then((s) => s.has(id), () => true);
/** Deletes those of the given files that nothing uses any more. */
async function sweep(ids: Iterable<Id>) {
  const keep = await needed().catch(() => null);
  if (!keep) return;
  for (const id of new Set(ids)) if (made(id) && !keep.has(id)) await deleteAsset(id);
}
/** What nothing needs any more. A file that has only just come is on its way into a project. */
export async function unusedFiles(): Promise<Asset[]> { const keep = await needed(); return [...assets.peek().values()].filter((a) => made(a.id) && !keep.has(a.id) && Math.abs(Date.now() - a.created) > 60e3); }
export const clearUnused = async () => { const l = await unusedFiles(); for (const a of l) await deleteAsset(a.id); };

/* ------------------------------------------------------------------ drafts */

const change = async (ids: Id[], f: (p: Project) => Project) => { for (const id of ids) { const p = await db.get<Project>('projects', id).catch(() => undefined); if (p) await db.put('projects', id, f(p)).catch(() => {}); } await loadDrafts(); };
export const renameProject = async (id: Id, name: string) => { const v = await promptBox(t('name'), name, t('save')); if (v !== null) await change([id], (p) => ({ ...p, name: v.trim() })); };
export const binProjects = (ids: Id[]) => change(ids, (p) => ({ ...p, trash: Date.now() }));
export const unbin = (ids: Id[]) => change(ids, ({ trash: _, ...p }) => p);
export async function copyProject(id: Id) {
  const p = await db.get<Project>('projects', id).catch(() => undefined);
  if (!p) return;
  const n = uid('p'), now = Date.now(), thumb = await db.get<string>('kv', 'thumb:' + id).catch(() => undefined);
  await db.put('projects', n, { ...p, id: n, created: now, updated: now, name: `${p.name || t('untitled')} – ${t('copy_word')}` });
  if (thumb) await db.spare('kv', 'thumb:' + n, thumb).catch(() => {});
  await loadDrafts();
}
export async function deleteForever(ids: Id[]) {
  const gone: Id[] = [];
  for (const id of ids) {
    const p = await db.get<Project>('projects', id).catch(() => undefined);
    await db.del('projects', id).catch(() => {}); await db.del('kv', 'thumb:' + id).catch(() => {});
    if (p) gone.push(...withSources(assetIds(p)));
  }
  await sweep(gone);
  await loadDrafts();
}
/** Throws away projects that could not be read. Each is asked once more at the last moment: what was only out of reach for a while stays, and stands in the list again. */
export async function dropUnread(ids: Id[]) { const gone: Id[] = []; for (const id of ids) await db.get('projects', id).catch(() => gone.push(id)); await deleteForever(gone); }
/** Runs when the app starts. */
export async function emptyOldBin() { const old = (await db.most<Project>('projects').then((r) => r.list, () => [])).filter((p) => p.trash && Date.now() - p.trash > BIN_DAYS * 864e5).map((p) => p.id); if (old.length) await deleteForever(old); }

/* ------------------------------------------------------------------ own templates */

/** What has to be known about a font to find it again on another phone. */
export type Letters = Pick<MyFont, 'id' | 'name' | 'weight'>;
export interface OwnTemplate {
  id: Id; name: string; p: Project;
  /** Who made it. */
  by?: string;
  /** Somebody sent it. */
  got?: boolean;
  /** Fonts that only its maker had. */
  fonts?: Letters[];
}
/** `changeTemplates` gives false when they could not be stored and will be gone when the app is closed. */
export const { now: ownTemplates, change: changeTemplates, whole: allTemplates } = kept<OwnTemplate[]>('templates', []);

/** The person's own pictures and videos in a project, in the order in which they are seen, and whether each looks like a part of the design: locked, or a logo or a frame that lies on top. */
export function ownPictures(p: Project): { a: Asset; fixed: boolean }[] {
  const seen = mediaIn(p), top = new Set(p.main.map((m) => m.asset));
  return [...new Set(seen.map((m) => m.asset))].filter(made).flatMap((id) => {
    const a = assetOf(id), clear = a?.kind === 'image' && (!!a.loop || !!a.thumb?.startsWith('data:image/webp')); // covers of see-through pictures are kept as WebP
    return a ? [{ a, fixed: seen.some((m) => m.asset === id && m.lock) || (clear && !top.has(id)) }] : [];
  });
}
/** Own photos and videos become places to fill, in the order they are seen, except those in `stay`. The same file in several spots is one place. So is what still stands in the places of the template the project was made from. */
export function asTemplate(p: Project, stay: ReadonlySet<Id> = new Set()): Project {
  const place = (m: MediaItem) => (made(m.asset) ? (stay.has(m.asset) ? '' : m.asset) : m.slot === undefined ? '' : `slot ${m.slot}`), slot = new Map<string, number>();
  for (const m of mediaIn(p)) { const s = place(m); if (s && !slot.has(s)) slot.set(s, slot.size); }
  const { trash: _, beat: _b, cover: _c, template: _t, ...q } = p; // the cover shows the old pictures
  return { ...mapItems(q, (i, heard) => {
    if (i.kind !== 'media' || i.sub || heard) return i;
    const n = slot.get(place(i));
    return n === undefined ? (i.slot === undefined ? i : { ...i, slot: undefined }) : { ...i, slot: n, ...(i.cut && { cut: cutAnew(i.cut) }) };
  }), id: uid('p') };
}
export async function dropTemplate(id: Id) { const x = ownTemplates.peek().find((y) => y.id === id); if (!x) return; await changeTemplates((l) => l.filter((y) => y.id !== id)); await sweep(withSources(assetIds(x.p))); }

/** The same project in other fonts. */
export const withFonts = (p: Project, to: (id: string) => string): Project => mapItems(p, <T extends AnyItem>(i: T): T => {
  let j: AnyItem = i;
  if (j.kind === 'text') { const font = to(j.style.font), marks = j.marks?.map((m) => (m.font && to(m.font) !== m.font ? { ...m, font: to(m.font) } : m)); if (font !== j.style.font || marks?.some((m, k) => m !== (i as typeof j & { marks: typeof marks }).marks![k])) j = { ...j, style: { ...j.style, font }, ...(marks && { marks }) }; }
  if ('mask' in j && j.mask?.font && to(j.mask.font) !== j.mask.font) j = { ...j, mask: { ...j.mask, font: to(j.mask.font) } };
  return j as T;
});
const worn = new WeakMap<OwnTemplate, { of: readonly MyFont[]; p: Project }>();
/** Fonts stay with the maker of a template. Who has one of the same name sees that, everybody else sees Manjari. */
function dressed(x: OwnTemplate): Project {
  if (!x.fonts?.length) return x.p;
  const of = myFonts.value, old = worn.get(x);
  if (old?.of === of) return old.p;
  const font = new Map(x.fonts.map((w) => { const l = of.filter((f) => f.name === w.name); return [w.id, (of.find((f) => f.id === w.id) ?? l.find((f) => f.weight === w.weight) ?? l[0])?.id ?? 'manjari']; }));
  const p = withFonts(x.p, (id) => font.get(id) ?? id);
  worn.set(x, { of, p });
  return p;
}
export const templateOf = (x: OwnTemplate): TemplateDef => ({ id: 'own:' + x.id, name: x.name, ml: x.name, by: x.by ?? '', cat: 'mine', slots: new Set(mediaIn(x.p).flatMap((m) => (m.slot === undefined ? [] : [m.slot]))).size, w: x.p.w, h: x.p.h, make: () => dressed(x) });
