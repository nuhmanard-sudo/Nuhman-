/** Looking after what the person made: copies, the bin, own templates, backups, and clearing files nobody uses any more. */
import { signal } from '@preact/signals';
import type { TemplateDef } from '@/data/templates';
import { assets, blobOf, deleteAsset, putAsset, type Asset } from '@/engine/media/assets';
import { duration, every, uid, type Id, type MediaItem, type Project } from '@/engine/model';
import { assetIds } from '@/engine/ops';
import { db } from '@/lib/db';
import { openZip, packZip, ZIP_MOST, type ZipEntry } from '@/lib/zip';
import { loadMyFonts, myFonts, type MyFont } from './fontstore';
import { t } from './i18n';
import { myLooks, myStickers, setStickers } from './mine';
import { loadDrafts, promptBox, whole } from './state';

/** Days a deleted project can still be brought back. */
export const BIN_DAYS = 30;
const made = (id: Id) => !/^(sfx|music|scene|color|comp|snap):/.test(id);
const all = () => db.all<Project>('projects').catch(() => [] as Project[]);

/* ------------------------------------------------------------------ files that are still needed */

async function needed(): Promise<Set<Id>> {
  const s = new Set<Id>(), add = (p: Project | null) => { if (p) for (const id of assetIds(p)) s.add(id); };
  for (const p of await all()) add(p);
  add(whole());
  for (const x of ownTemplates.peek()) add(x.p);
  for (const l of myLooks.peek().color) if (l.lut) s.add(l.lut.asset);
  for (const id of myStickers.peek()) s.add(id);
  return s;
}
/** Deletes those of the given files that nothing uses any more. */
async function sweep(ids: Iterable<Id>) {
  const keep = await needed();
  for (const id of new Set(ids)) if (made(id) && !keep.has(id)) { await deleteAsset(id); await db.del('kv', 'watch:' + id).catch(() => {}); }
}
export async function unusedFiles(): Promise<Asset[]> { const keep = await needed(); return [...assets.peek().values()].filter((a) => made(a.id) && !keep.has(a.id)); }
export const clearUnused = async () => { const l = await unusedFiles(); for (const a of l) { await deleteAsset(a.id); await db.del('kv', 'watch:' + a.id).catch(() => {}); } };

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
  if (thumb) await db.put('kv', 'thumb:' + n, thumb).catch(() => {});
  await loadDrafts();
}
export async function deleteForever(ids: Id[]) {
  const gone: Id[] = [];
  for (const id of ids) {
    const p = await db.get<Project>('projects', id).catch(() => undefined);
    await db.del('projects', id).catch(() => {}); await db.del('kv', 'thumb:' + id).catch(() => {});
    if (p) gone.push(...assetIds(p));
  }
  await sweep(gone);
  await loadDrafts();
}
/** Runs when the app starts. */
export async function emptyOldBin() { const old = (await all()).filter((p) => p.trash && Date.now() - p.trash > BIN_DAYS * 864e5).map((p) => p.id); if (old.length) await deleteForever(old); }

/* ------------------------------------------------------------------ own templates */

export interface OwnTemplate { id: Id; name: string; p: Project }
export const ownTemplates = signal<OwnTemplate[]>([]);
void db.get<OwnTemplate[]>('kv', 'templates').then((l) => { if (l) ownTemplates.value = [...ownTemplates.peek(), ...l]; }).catch(() => {});
const keep = (l: OwnTemplate[]) => { ownTemplates.value = l; return db.put('kv', 'templates', l).catch(() => {}); };

/** Own photos and videos become places to fill, in the order they are seen. The same file in several spots stays one place. */
export function asTemplate(p: Project): Project {
  const spots = [...p.main, ...p.layers].filter((m): m is MediaItem => m.kind === 'media' && made(m.asset)).sort((a, b) => a.start - b.start), slot = new Map<Id, number>();
  for (const m of spots) if (!slot.has(m.asset)) slot.set(m.asset, slot.size);
  const put = <T extends { kind: string }>(i: T): T => { const m = i as unknown as MediaItem; return i.kind === 'media' && slot.has(m.asset) ? { ...i, slot: slot.get(m.asset)! } : i; };
  const { trash: _, beat: __, ...q } = p;
  return { ...q, id: uid('p'), main: p.main.map(put), layers: p.layers.map(put) };
}
export async function keepTemplate(id: Id): Promise<boolean> {
  const p = await db.get<Project>('projects', id).catch(() => undefined);
  if (!p) return false;
  const name = await promptBox(t('tpl_name'), p.name, t('save'), t('tpl_hint'));
  if (name === null) return false;
  await keep([{ id: uid('t'), name: name.trim() || t('untitled'), p: asTemplate(p) }, ...ownTemplates.peek()]);
  return true;
}
export async function dropTemplate(id: Id) { const x = ownTemplates.peek().find((y) => y.id === id); if (!x) return; await keep(ownTemplates.peek().filter((y) => y.id !== id)); await sweep(assetIds(x.p)); }
export const templateOf = (x: OwnTemplate): TemplateDef => ({ id: 'own:' + x.id, name: x.name, ml: x.name, cat: 'mine', slots: new Set([...x.p.main, ...x.p.layers].flatMap((m) => (m.kind === 'media' && m.slot !== undefined ? [m.slot] : []))).size, w: x.p.w, h: x.p.h, make: () => x.p });

/* ------------------------------------------------------------------ backups */

interface Backup { app: 'kathrika'; v: 1; projects: Project[]; thumbs: Record<Id, string>; assets: Asset[]; fonts: Omit<MyFont, 'data' | 'raw'>[]; templates?: OwnTemplate[]; looks?: typeof myLooks.value; stickers?: Id[] }
const fontsOf = (p: Project): Set<string> => { const s = new Set<string>(); every(p, (i) => { if (i.kind === 'text') { s.add(i.style.font); for (const m of i.marks ?? []) if (m.font) s.add(m.font); } }); return s; };

/** Everything the given projects need in one file: photos, videos, sounds and added fonts too. Without `ids`: all projects, templates and looks. */
export async function backup(ids: Id[] | null, on: (share: number) => void): Promise<Blob> {
  const projects = (await all()).filter((p) => (ids ? ids.includes(p.id) : !p.trash)), templates = ids ? undefined : ownTemplates.peek(), looks = ids ? undefined : myLooks.peek(), from = [...projects, ...(templates ?? []).map((x) => x.p)];
  const need = new Set(from.flatMap((p) => [...assetIds(p)])), letters = new Set(from.flatMap((p) => [...fontsOf(p)])), thumbs: Record<Id, string> = {}, files: ZipEntry[] = [], list: Asset[] = [];
  for (const l of looks?.color ?? []) if (l.lut) need.add(l.lut.asset);
  const stickers = ids ? undefined : myStickers.peek();
  for (const id of stickers ?? []) need.add(id);
  for (const p of projects) { const s = await db.get<string>('kv', 'thumb:' + p.id).catch(() => undefined); if (s) thumbs[p.id] = s; }
  for (const id of need) { const a = assets.peek().get(id), b = a && made(id) ? await blobOf(id).catch(() => null) : null; if (a && b) { list.push(a); files.push({ name: `files/${id}`, data: b }); } }
  const fonts = myFonts.peek().filter((f) => !ids || letters.has(f.id));
  for (const f of fonts) files.push({ name: `fonts/${f.id}`, data: new Blob([f.data]) }, { name: `fonts/${f.id}.raw`, data: new Blob([f.raw]) });
  if (files.reduce((s, f) => s + f.data.size, 0) > ZIP_MOST) throw new RangeError('too_big');
  const what: Backup = { app: 'kathrika', v: 1, projects, thumbs, assets: list, fonts: fonts.map(({ data: _, raw: __, ...f }) => f), templates, looks, stickers };
  return packZip([{ name: 'kathrika.json', data: new Blob([JSON.stringify(what)]) }, ...files], on);
}

/** Brings back what is in a backup. Nothing that is here already is replaced: a project that was changed since comes back as a second one. */
export async function restore(file: Blob, on: (share: number) => void): Promise<number> {
  const zip = await openZip(file), info = zip.get('kathrika.json'), b = info && (JSON.parse(await info.text()) as Backup);
  if (b?.app !== 'kathrika' || !Array.isArray(b.projects)) throw new Error('not a backup');
  const here = new Map((await all()).map((p) => [p.id, p])), total = b.assets.length + 1;
  for (const [n, a] of b.assets.entries()) {
    const data = zip.get(`files/${a.id}`);
    on(n / total);
    if (data && made(a.id) && !assets.peek().has(a.id)) await putAsset(a, new Blob([await data.arrayBuffer()], { type: a.mime }));
  }
  for (const f of b.fonts ?? []) {
    const data = zip.get(`fonts/${f.id}`), raw = zip.get(`fonts/${f.id}.raw`);
    if (data && !myFonts.peek().some((x) => x.id === f.id)) await db.put('fonts', f.id, { ...f, data: await data.arrayBuffer(), raw: await (raw ?? data).arrayBuffer() }).catch(() => {});
  }
  if (b.fonts?.length) await loadMyFonts();
  let n = 0;
  for (const p of b.projects) {
    const old = here.get(p.id);
    if (typeof p.id !== 'string' || !Array.isArray(p.main) || !Number.isFinite(duration(p))) continue;
    n++;
    if (old && old.updated === p.updated) { if (old.trash) await unbin([p.id]); continue; }
    const id = old ? uid('p') : p.id, { trash: _, ...q } = p, thumb = b.thumbs?.[p.id];
    await db.put('projects', id, { ...q, id });
    if (thumb?.startsWith('data:image/')) await db.put('kv', 'thumb:' + id, thumb).catch(() => {});
  }
  const mine = new Set(ownTemplates.peek().map((x) => x.id)), more = (b.templates ?? []).filter((x) => !mine.has(x.id));
  if (more.length) await keep([...ownTemplates.peek(), ...more]);
  if (b.looks) { const l = myLooks.peek(), add = <T extends { id: Id }>(x: T[], y: T[] = []) => [...x, ...y.filter((z) => !x.some((q) => q.id === z.id))]; myLooks.value = { text: add(l.text, b.looks.text), color: add(l.color, b.looks.color) }; await db.put('kv', 'looks', myLooks.peek()).catch(() => {}); }
  if (b.stickers?.length) setStickers([...myStickers.peek(), ...b.stickers.filter((id) => assets.peek().has(id))]);
  await loadDrafts();
  return n;
}
