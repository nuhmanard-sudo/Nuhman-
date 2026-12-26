/** What the buttons do. Each one reads the current project and selection, so any part of the screen can call it. */
import {
  areaMask, clamp, covers, duration, MIN_DUR, newAdjust, newAudio, newFx, newMedia, newProject, newSticker, newText, RATIOS, seenAt, soundsLast, srcSpan, srcTime, TEXT0, timeOf, uid,
  type AnyItem, type AudioItem, type BeatPlan, type Cut, type Id, type LayerItem, type MediaItem, type Project, type TextItem,
} from '@/engine/model';
import {
  addAudio, addLayer, addTogether, all, compIdOf, cutToBeats, detachAudio, duplicate, duplicateAll, filmOnly, find, freeze, insertIndex, insertMain, isMain, patch, placeTitle, remove, reorder, patchAll, replaceAsset, restack, split, splitAll, toMain, toOverlay, toggleKey, type KeySet,
} from '@/engine/ops';
import { BEAT_MUSIC, beatRamp, makeBeat, type Source } from '@/engine/beat';
import { collageOf, layoutsFor, MAX_CELLS, STILL, tidy } from '@/engine/collage';
import { assetOf, deleteAsset, ImportError, importFile, isStill, type Asset } from '@/engine/media/assets';
import { NoRoom } from '@/engine/stop';
import { beatsOf, ensurePcm, soundLibrary } from '@/engine/audio/pcm';
import { titleById } from '@/data/titles';
import { captionsOf, withoutCaptions } from '@/engine/captions';
import { grabStill, reverseClip } from '@/engine/media/tools';
import { partCut, stillCut } from '@/engine/cut/cut';
import { clipAnimById, SCENES, textPresetById, transById } from '@/data';
import type { Cue } from '@/lib/cues';
import { haptic, native, photosBridge } from '@/platform';
import { cameFrom, chooseFiles, right } from './files';
import { addFault, faultsOf, lang, nameOf, ofRoom, t, type Faults } from './i18n';
import { openCombined, stillOf, working } from './jobs';
import { busy, chooseMany, chooseNone, chosenIds, clipAtHead, edit, now, openProject, panel, prefs, project, say, seal, sel, selected, thePlayer } from './state';

export const PICTURES = 'image/*,video/*';
/** What of a chosen file is of use where photos and videos go. */
export const SEEN: Asset['kind'][] = ['video', 'image'];
export const SOUNDS = 'audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac,.amr';

/* ------------------------------------------------------------------ files */

/**
 * Reads files one by one and tells the person about all that cannot be used, or are of none of the `kinds` that are of use here: file browsers let people choose anything, and a video may
 * have nothing but sound in it. Nothing comes when they do not want to wait: a phone may have to make many photos anew first (Shown.java).
 */
export function importAll(files: File[], kinds: Asset['kind'][]): Promise<Asset[]> {
  return new Promise((ok) => {
    const out: Asset[] = [], bad: Faults = new Map();
    let over = false;
    const end = (l: Asset[]) => { over = true; clearTimeout(slow); busy.value = null; ok(l); }, sign = (more = {}) => ({ text: t('importing'), stop: () => end([]), ...more });
    const slow = setTimeout(() => { busy.value ??= sign(); }, 700);
    void (async () => {
      for (let i = 0; i < files.length && !over; i++) {
        if (files.length > 1 || files[i].size > 30e6) busy.value = sign({ text: `${t('importing')} ${i + 1}/${files.length}`, done: i / files.length });
        try { const a = await importFile(files[i]); if (kinds.includes(a.kind)) out.push(a); else { void deleteAsset(a.id); addFault(bad, 'err_here', files[i].name); } }
        catch (e) {
          addFault(bad, e instanceof NoRoom ? ofRoom('no_space') : !(e instanceof ImportError) ? 'err_unreadable' : e.code === 'empty' ? 'open_failed' : `err_${e.code}`, files[i].name);
          console.warn('a file was not taken in:', files[i].type || 'of no kind', `up to ${10 ** Math.max(1, Math.ceil(Math.log10(files[i].size / 1e6)))} MB`, e); // for "Report a problem": many of a kind take few lines there. Its name is nobody's business
        }
      }
      if (over) return out.forEach((a) => void deleteAsset(a.id));
      end(out);
      if (bad.size) say(faultsOf(bad), undefined, 6000);
    })();
  });
}

/** Asks for one file to hear: a sound, or a video that has one. */
export async function chooseSound(accept = SOUNDS): Promise<Asset | undefined> {
  const [a] = await importAll(await chooseFiles(accept, false), ['audio', 'video']);
  if (!a || a.kind === 'audio' || a.audio) return a;
  void deleteAsset(a.id); say('err_quiet', undefined, 5000);
}

export const clipFor = (a: Asset): MediaItem => newMedia(a.id, a.kind === 'scene' ? 4 : isStill(a) ? Math.max(prefs.peek().photo, Math.min(a.loop ?? 0, 15)) : Math.max(MIN_DUR, a.dur), a.look);

/** Closest common shape for the first clip, or exactly its own. */
export function shapeFor(a: { w: number; h: number }, exact = false): { w: number; h: number } {
  if (exact) { const k = 1080 / Math.min(a.w, a.h), m = Math.min(1, 1920 / (Math.max(a.w, a.h) * k)), even = (n: number) => Math.round((n * k * m) / 2) * 2; return { w: even(a.w), h: even(a.h) }; }
  const r = Math.log((a.w || 9) / (a.h || 16));
  const near = RATIOS.slice(0, 6).sort((x, y) => Math.abs(Math.log(x.w / x.h) - r) - Math.abs(Math.log(y.w / y.h) - r))[0];
  return Math.abs(Math.log(near.w / near.h) - r) < 0.12 ? { w: near.w, h: near.h } : a.w >= a.h ? { w: 1920, h: 1080 } : { w: 1080, h: 1920 };
}
const untouched = (p: Project) => !p.main.length && !p.layers.length && !p.template;

const stamp = () => new Date().toLocaleDateString(lang.peek() === 'ml' ? 'ml' : undefined, { day: 'numeric', month: 'short' });
/** Opens a new project already holding `main`, so there is nothing to undo at the start. */
const start = (main: MediaItem[], over: Partial<Project> = {}, sound?: AudioItem) => { const p = insertMain(newProject({ name: stamp(), ...over }), main, 0); openProject(sound ? addAudio(p, sound) : p); };

export async function newFromFiles(files: File[]) { newFromAssets(await importAll(files, SEEN)); }
/** A project from what is in the app already, such as fresh recordings. */
export function newFromAssets(got: Asset[], sound?: Asset) {
  const a = got[0], c = a?.look?.crop;
  if (a) start(got.map(clipFor), shapeFor({ w: a.w * (c?.w ?? 1), h: a.h * (c?.h ?? 1) }), sound && newAudio(sound.id, sound.name, 0, sound.dur));
}

/** Photos in order, gently moving, with soft joins and music under them. */
export async function newSlideshow(files: File[]) {
  const got = await importAll(files, SEEN);
  if (!got.length) return;
  const moves = ['l-zoom', 'l-out', 'l-pan', 'l-panl'].filter((m) => clipAnimById(m)), joins = ['dissolve', 'push', 'zoom-in', 'wipe'].filter((x) => transById(x));
  const clips = got.map((a, i) => ({ ...clipFor(a), dur: isStill(a) ? 3.2 : Math.min(a.dur, 6), anim: isStill(a) && moves.length ? { loop: { id: moves[i % moves.length], dur: 3.2 } } : undefined, trans: { id: joins[i % joins.length] ?? 'dissolve', dur: 0.6 } }));
  const l = await soundLibrary().catch(() => null), m = l?.music.find((x) => x.cat === 'calm' || x.cat === 'romantic') ?? l?.music[0];
  const len = duration(insertMain(newProject(), clips, 0));
  start(clips, { ...shapeFor(got[0]), bg: { t: 'blur', amt: 0.6 } }, m && newAudio('music:' + m.id, nameOf(m), 0, len, { fadeOut: 1 }));
  if (m) void ensurePcm('music:' + m.id).catch(() => {});
}

const sources = (ids: Id[]): Source[] => ids.flatMap((id) => { const a = assetOf(id); return a ? [{ id, dur: a.dur, still: isStill(a) }] : []; });
/** Name and beats of a track. Built-in ones keep one tempo for as long as they are repeated. */
async function beatsFor(plan: BeatPlan): Promise<{ name: string; beats: number[] }> {
  if (!plan.music.startsWith('music:')) return { name: assetOf(plan.music)?.name ?? '', beats: (await beatsOf(plan.music)).beats };
  const m = (await soundLibrary()).music.find((x) => 'music:' + x.id === plan.music);
  return { name: m?.name ?? '', beats: Array.from({ length: 32 * plan.clips.length + 5 }, (_, k) => (k * 60) / (m?.bpm ?? 120)) };
}
/** Clips cut to the beat of a song, ready to watch. */
export async function newBeat(files: File[]) {
  const got = await importAll(files, SEEN);
  if (!got.length) return;
  const plan: BeatPlan = { music: 'music:' + BEAT_MUSIC[0], pace: 0, join: 'mix', clips: got.map((a) => a.id), seed: 0 }, { name, beats } = await beatsFor(plan);
  openProject(makeBeat(newProject({ name: stamp(), ...shapeFor(got[0]) }), plan, sources(plan.clips), beats, name));
  panel.value = { id: 'beat' };
  void thePlayer()?.play();
}
/** The same clips put together in another way. */
export async function beatVideo(plan: BeatPlan) {
  const pl = thePlayer(), own = !plan.music.startsWith('music:');
  pl?.pause();
  if (own) busy.value = { text: t('find_beats') };
  try {
    let { name, beats } = await beatsFor(plan);
    // speech or a song without drums: change the picture at an even pace all the same, and at least once under a sound of a second
    if (beats.length < 5) { say('no_beats'); beats = Array.from({ length: Math.max(6, Math.floor((assetOf(plan.music)?.dur ?? 0) * 2) + 1) }, (_, k) => k / 2); }
    seal(); edit((p) => makeBeat(p, plan, sources(plan.clips), beats, name)); seal();
    sel.value = null; pl?.seek(0); void pl?.play();
  } catch { say('err_unreadable'); } finally { if (own) busy.value = null; }
}

/** One picture to work on, in its own shape. */
export async function newPhoto(files: File[]) {
  const [a] = await importAll(files, ['image']);
  if (a) start([{ ...clipFor(a), dur: STILL }], { ...shapeFor(a, true), photo: true });
}

/** Pictures and videos side by side as one clip. All play together until the shortest ends, and one of them is heard. */
function splitScreen(got: Asset[], p: { w: number; h: number; fps: number }): MediaItem {
  const vids = got.filter((a) => a.kind === 'video' && a.dur > 0), len = vids.length ? Math.max(MIN_DUR, Math.min(...vids.map((v) => v.dur))) : prefs.peek().photo, loud = got.findIndex((a) => a.audio);
  const sub = tidy(newProject({ w: p.w, h: p.h, fps: p.fps, ...collageOf(got.map((a, i) => ({ ...clipFor(a), dur: len, muted: (a.audio && i !== loud) || undefined }))) }));
  return newMedia(compIdOf(sub), len, { sub, fit: 'fill' });
}
/** A collage and a split screen need two files or more, and some phones' galleries hand over one a visit. Then the person hears where several can be taken. */
const onlyOne = (files: File[]) => {
  if (files.length !== 1 || native() !== 'android') return;
  if (cameFrom() === 'app') say('pick_two', undefined, 6000);
  else if (cameFrom() === 'gallery') say(t('pick_one').replace('{w}', t(photosBridge() && right.peek()?.access !== 'none' && prefs.peek().from !== 'app' ? 'pick_app' : 'pick_android')), undefined, 8000);
};
export async function newCollage(files: File[]) {
  const got = (await importAll(files, SEEN)).slice(0, MAX_CELLS), still = got.every((a) => a.kind === 'image');
  if (!got.length) return;
  if (got.length === 1) { start([{ ...clipFor(got[0]), ...(still ? { dur: STILL } : {}) }], { ...shapeFor(got[0], still), photo: still || undefined }); return onlyOne(files); }
  if (still) openProject(tidy(newProject({ name: stamp(), w: 1080, h: 1350, photo: true, ...collageOf(got.map((a) => ({ ...clipFor(a), dur: STILL }))) })));
  else { const m = splitScreen(got, { w: 1080, h: 1920, fps: 30 }); start([m]); sel.value = project.peek()!.main[0].id; openCombined(); }
  panel.value = { id: 'collage' };
}
/** The same inside a video that is already being made. */
export async function addSplitScreen(files: File[]) {
  const got = (await importAll(files, SEEN)).slice(0, MAX_CELLS), p = project.peek();
  if (!p || got.length < 2) { if (got.length) { addMain(got); onlyOne(files); } return; }
  const m = splitScreen(got, p);
  edit((q) => insertMain(q, [m], insertIndex(q, now())));
  sel.value = m.id; openCombined();
  panel.value = { id: 'collage' };
}
/** More pictures for the open collage. */
export async function addCells(files: File[]) {
  const p = project.peek(), n = p?.layers.filter((l) => l.kind === 'media' && l.cell !== undefined).length ?? 0, got = (await importAll(files, SEEN)).slice(0, MAX_CELLS - n);
  if (!p?.collage || !got.length) return;
  const dur = p.layers.find((l) => l.kind === 'media' && l.cell !== undefined)?.dur ?? STILL;
  edit((q) => ({ ...q, collage: { ...q.collage!, id: layoutsFor(n + got.length)[0].id }, layers: [...q.layers, ...got.map((a, i) => ({ ...clipFor(a), start: 0, dur, lane: n + i, cell: n + i, muted: a.audio || undefined }))] }));
}

/** Words on a moving background. */
export function newTextVideo() {
  const s = SCENES.find((x) => x.stock) ?? SCENES[0];
  start([newMedia('scene:' + s.id, 6)]);
  addText();
  panel.value = { id: 'text' };
}

/** A song first, then its words. */
export async function newLyrics() {
  const [a] = await importAll(await chooseFiles(SOUNDS, false), ['audio']);
  if (a) lyricsFor(a);
}
export function lyricsFor(a: Asset) {
  const s = SCENES.filter((x) => x.stock)[1] ?? SCENES[0];
  start([newMedia('scene:' + s.id, Math.max(2, a.dur))], { name: a.name, link: false }, newAudio(a.id, a.name, 0, a.dur)); // everything in it goes by the song, also over clips with a sound of their own
  void ensurePcm(a.id).catch(() => {});
  panel.value = { id: 'captions' };
}

/** Puts files on the main track at the edit point nearest the line. */
export function addMain(list: Asset[]) {
  const p = project.peek();
  if (!p || !list.length) return;
  if (p.photo) return addOver(list);
  const clips = list.map(clipFor), at = insertIndex(p, now());
  edit((q) => insertMain(untouched(q) && list[0].kind !== 'scene' ? { ...q, ...shapeFor(list[0]) } : q, clips, at));
  const first = find(project.peek()!, clips[0].id)!.item;
  sel.value = clips.length === 1 ? first.id : null;
  panel.value = null;
  thePlayer()?.seek(first.start + 0.001);
}
export function addOver(list: Asset[], scale = 0.55) {
  const p = project.peek();
  if (!p || !list.length) return;
  let id = '';
  edit((q) => list.reduce((r, a, i) => {
    const c = clipFor(a), m = { ...c, start: isOver(p) ? spot(c.dur).start : now(), tf: { x: list.length > 1 ? (i % 2 ? 0.16 : -0.16) : 0, y: list.length > 1 ? (Math.floor(i / 2) % 3) * 0.2 - 0.2 : 0, scale, rot: 0, opacity: 1 } };
    id = m.id;
    return addLayer(r, m);
  }, q));
  sel.value = id; panel.value = null;
}
/** Opens the picker for new clips. */
export function addMediaFlow(to: 'main' | 'over' = 'main') { sel.value = null; panel.value = { id: 'media', tab: to }; }

/* ------------------------------------------------------------------ layers */

/**
 * Where something new lies: from the line on, for 3 seconds or what is left of the film if that is less. Where the film is over it goes onto the last seconds, whose picture is still to be
 * seen: behind them it would lie on black and make the film longer. Unless there is something behind the pictures already, or there are none.
 */
export function spot(want = 3, least = 1): { start: number; dur: number } {
  const p = project.peek()!, start = now(), end = duration(p), left = end - start, few = Math.min(want, least);
  if (left > few || !filmOnly(p)) return { start, dur: left > 0.4 ? clamp(left, few, want) : want };
  const dur = Math.min(end, isOver(p) ? want : few);
  return { start: end - dur, dur };
}
/** Whether the line stands at the end of a film that ends with its pictures. */
export const isOver = (p: Project) => filmOnly(p) && duration(p) - now() <= 0.4;
/** Whether nobody would hear a sound that begins at the line, because the film is over there. Also where it ends with something that lies over the clips. */
export const isMute = (p: Project) => !soundsLast(p) && duration(p) - now() <= 0.4;
const put = (item: LayerItem) => { edit((p) => addLayer(p, item)); sel.value = item.id; thePlayer()?.pause(); };

export function addText(preset?: string, text = '') {
  const d = preset ? textPresetById(preset) : undefined;
  const { start, dur } = spot(), i = newText(text || d?.sample || '', start, dur, d ? { style: { ...structuredClone(TEXT0), ...structuredClone(d.style) }, blend: d.blend } : {});
  put(i);
  return i.id;
}
/** What somebody has written into the lines of each title, also into those that the one which is there now does not have: the next one may have them again. */
const written = new Map<Id, (string | undefined)[]>();
/** Puts a ready-made title in at the line, or in place of an earlier one, whose words it takes over. */
export function addTitle(id: string, instead?: Id) {
  const d = titleById(id), p = project.peek();
  if (!d || !p) return;
  const words = (l: LayerItem): l is TextItem => l.kind === 'text', old = instead ? p.layers.filter((l) => l.group === instead && l.title) : [], made = old[0]?.title ? titleById(old[0].title)?.make() : undefined, { layers, dur } = d.make();
  // in place of an earlier one it lies where that lay: it stays as short as that was cut or pulled, does not run into the next title, and makes the film no longer
  const first = Math.min(...old.map((l) => l.start)), last = Math.max(...old.map((l) => l.start + l.dur)), next = Math.min(...p.layers.map((l) => (l.title && l.group !== instead && l.start > last - 0.01 ? l.start : Infinity)));
  const { start: at, dur: long } = !old.length ? spot(dur, 1.2) : { start: first, dur: Math.min(dur, last - first < (made?.dur ?? 0) - 0.05 ? last - first : dur, next - first, filmOnly(p) ? duration(p) - first : dur) };
  const k = Math.min(1, long / dur), short = (s: number) => Math.max(0.01, s * k); // what is kept of a film has no shorter pieces
  // once a line was deleted nobody knows which is which, and only those that are there count
  const group = instead ?? uid('g'), was = old.filter(words), plain = made?.layers.filter(words) ?? [], own = was.length < plain.length ? [] : [...written.get(group) ?? []];
  was.forEach((l, i) => { own[i] = plain.some((x) => x.text === l.text) ? undefined : l.text; });
  written.set(group, own);
  let n = 0;
  const fresh = placeTitle(p, { layers, at: d.at }, 0, group).map((l) => { // what somebody has grouped with the earlier one stays with this one
    const q = { ...l, title: id, start: at + l.start * k, dur: short(l.dur) };
    if (k < 1 && 'anim' in q && q.anim) q.anim = Object.fromEntries(Object.entries(q.anim).map(([s, a]) => [s, a && s !== 'loop' ? { ...a, dur: short(a.dur) } : a]));
    if (!words(q)) return q;
    const text = own[n++];
    return text !== undefined ? { ...q, text, marks: undefined } : q;
  });
  edit((q) => addTogether(old.length ? remove(q, old.map((l) => l.id)) : q, fresh));
  sel.value = fresh.find(words)?.id ?? fresh[0].id;
  const pl = thePlayer();
  if (pl) { pl.pause(); pl.until = at + dur * k * 0.62; void pl.play(at + 0.001); }
}
export function addSticker(id: string, text?: string) {
  const p = project.peek()!, n = p.layers.filter((l) => l.kind === 'sticker' && covers(l, seenAt(p, now()))).length, { start, dur } = spot();
  put(newSticker(id, start, dur, { text, tf: { x: ((n % 3) - 1) * 0.12 * Math.min(1, n), y: (n % 4) * 0.06, scale: 1, rot: 0, opacity: 1 } }));
}
export const addFxLayer = (id: string, amt: number) => { const { start, dur } = spot(); put(newFx(id, start, dur, { fx: { id, amt, speed: 1 } })); };
/** Hides a spot, from the line to the end of the clip there. */
export function addArea() {
  const p = project.peek()!, c = p.main.find((m) => covers(m, seenAt(p, now()))), end = c ? c.start + c.dur : 0, { start, dur } = !c ? spot() : end - now() > 0.5 ? { start: now(), dur: end - now() } : c;
  put(newFx('pixelate', start, dur, { fx: { id: 'pixelate', amt: 0.8, a: 1, speed: 1 }, mask: areaMask(p, 'rect') }));
  panel.value = { id: 'area' };
}
export const addColorLayer = (over: Partial<ReturnType<typeof newAdjust>>) => { const { start, dur } = spot(); put(newAdjust(start, dur, over)); };

export function addSound(asset: Id, name: string, dur: number, over: Partial<AudioItem> = {}) {
  const p = project.peek()!, end = duration(p), long = asset.startsWith('music:') || dur > 20;
  // nobody hears what begins where the film is over: a song begins with the film then, and a short sound ends with it
  const from = !isMute(p) ? now() : long ? 0 : Math.max(0, end - dur);
  // songs stop with the video instead of running past it
  const d = long && end > from + 0.5 ? (asset.startsWith('music:') ? end - from : Math.min(dur, end - from)) : dur;
  const i = newAudio(asset, name, from, Math.max(MIN_DUR, d), long ? { fadeOut: d === dur ? undefined : 0.8, vol: p.main.some((m) => assetOf(m.asset)?.audio && !m.muted) ? 0.6 : 1, ...over } : over);
  edit((q) => addAudio(q, i));
  sel.value = i.id;
  void ensurePcm(asset).catch((e: Error) => say(e.message === 'no-net' ? 'no_net' : 'err_unreadable'));
  return i.id;
}

/* ------------------------------------------------------------------ the selected item */

const target = (): AnyItem | null => { const p = project.peek(); return p ? find(p, sel.peek() ?? clipAtHead())?.item ?? null : null; };

export function splitHere() {
  const p = project.peek(), many = chosenIds();
  if (p && many.length > 1) {
    const t = now(), q = splitAll(p, t, new Set(many));
    if (q === p) return say('split_edge');
    haptic(14); edit(q);
    return chooseMany(all(q).filter((l) => !find(p, l.id) || (many.includes(l.id) && t - l.start < MIN_DUR)).map((l) => l.id)); // what lies behind the cut, as with a single one
  }
  const i = target();
  if (!p || !i) return say('nothing_here');
  if (i.lock) return say('is_locked');
  const r = split(p, i.id, now());
  if (!r) return say('split_edge');
  haptic(14);
  edit(r.p);
  if (sel.peek()) sel.value = r.right;
}
export function deleteSel() {
  const p = project.peek(), ids = chosenIds(), free = ids.filter((id) => !find(p!, id)?.item.lock);
  if (!ids.length) return;
  if (!free.length) return say('is_locked');
  haptic(14);
  edit((q) => remove(q, free));
  chooseNone(); panel.value = null;
}
export function copySel() {
  const p = project.peek(), many = chosenIds(), id = sel.peek();
  if (p && many.length > 1) { const d = duplicateAll(p, many); edit(d.p); chooseMany(d.ids); thePlayer()?.seek(Math.min(...d.ids.map((x) => find(d.p, x)!.item.start)) + 0.001); return; }
  const r = p && id ? duplicate(p, id) : null;
  if (!r) return;
  edit(r.p); sel.value = r.id;
  if (panel.peek()?.all) panel.value = null; // it is for the captions, and a copy may lie aside of its line
  thePlayer()?.seek(find(r.p, r.id)!.item.start + 0.001);
}
export function toggleLayer() {
  const p = project.peek(), id = sel.peek();
  if (!p || !id) return;
  edit(isMain(p, id) ? toOverlay(p, id) : toMain(p, id));
}
/** What the keyframe button records: the setting of the open tool, otherwise the place in the picture. */
export function keySet(i: AnyItem, open = panel.value?.id): KeySet {
  if (i.kind === 'audio' || open === 'volume') return 'vol';
  if (open === 'mask' || open === 'area') return 'mask';
  return i.kind === 'fx' || i.kind === 'adjust' || open === 'strength' ? 'str' : 'place';
}
export function keyHere() {
  const i = selected.peek();
  if (!i) return;
  haptic(12);
  edit((p) => patch(p, i.id, (x) => toggleKey(x, clamp(now() - x.start, 0, x.dur), keySet(i))));
}
export function detachSel() {
  const p = project.peek(), id = sel.peek(), r = p && id ? detachAudio(p, id) : null;
  if (r) { edit(r.p); sel.value = r.id; }
}
export function shiftClip(d: number) {
  const p = project.peek(), id = sel.peek(), at = p?.main.findIndex((c) => c.id === id) ?? -1;
  if (!p || at < 0) return;
  edit(reorder(p, id!, clamp(at + d, 0, p.main.length - 1)));
  thePlayer()?.seek(find(project.peek()!, id)!.item.start + 0.001);
}
/** Brings a layer in front of its neighbours or behind them. */
export function stackLayer(d: 1 | -1) {
  const p = project.peek(), i = selected.peek();
  if (p && i) edit(restack(p, i.id, d));
}

export async function freezeSel() {
  const p = project.peek(), i = target();
  if (!p || i?.kind !== 'media') return;
  const a = assetOf(i.asset), at = clamp(now(), i.start, i.start + i.dur - 0.02);
  thePlayer()?.pause();
  let still = i.asset, cut = i.cut;
  if (a?.kind === 'video') { busy.value = { text: t('freeze') }; const s = srcTime(i, at - i.start); try { still = i.sub ? await stillOf(i, s) : (await grabStill(i.asset, s)).id; cut = await stillCut(i, s, still); } catch { busy.value = null; return say('err_codec'); } busy.value = null; }
  const r = freeze(project.peek()!, i.id, at, still, undefined, cut);
  edit(r.p); sel.value = r.id;
}

/** What was tapped on is at another time when a film runs backwards. */
const turned = (c: Cut | undefined, to: number) => c?.at ? { ...c, at: c.at.map(([x, y, s]): [number, number, number] => [x, y, +(to - s).toFixed(3)]) } : c;
export async function reverseSel() {
  const i = selected.peek(), a = i && 'asset' in i ? assetOf(i.asset) : undefined;
  if (i?.kind !== 'media' || a?.kind !== 'video' || i.sub) return;
  const span = srcSpan(i);
  if (a.rev && assetOf(a.rev.of)) { // second tap: back to the original
    const { of, from, to } = a.rev;
    return edit((p) => patch<MediaItem>(p, i.id, (m) => ({ ...m, asset: of, in: clamp(to - (m.in + span), from, to), cut: turned(m.cut, to) })));
  }
  const r = await working('reversing', 'err_codec', async (job) => {
    const f = await reverseClip(i.asset, i.in, Math.min(a.dur, i.in + span), job.on, job.stop), { from, to } = f.rev!;
    // the cut-out as it is at the end: what was tapped on shortly before may be found only meanwhile
    const here = () => { const p = project.peek(), m = p && find(p, i.id)?.item; return m?.kind === 'media' ? m : i; };
    let cut: Cut | undefined, was: Cut | undefined | null = null;
    while (was !== here().cut) { was = here().cut; cut = await partCut(here(), from, to, job); }
    return { ...f, to, cut: turned(cut, to) };
  });
  if (r) edit((p) => patch<MediaItem>(p, i.id, (m) => ({ ...m, asset: r.id, cut: r.cut, in: Math.max(0, r.to - (i.in + span)), dur: Math.min(m.dur, m.curve ? m.dur : (r.dur || span) / m.speed) })));
}

export function replaceWith(a: Asset) {
  const i = selected.peek();
  if (i?.kind !== 'media') return;
  edit((p) => replaceAsset(p, i.id, a.id));
  panel.value = null;
}

/* ------------------------------------------------------------------ music */

export const findBeatsSel = () => findBeats(selected.peek());
async function findBeats(i: AnyItem | null): Promise<number | null> {
  if (i?.kind !== 'audio') return null;
  busy.value = { text: t('find_beats') };
  try {
    // the tempo of built-in music is known, and its beats go on for as long as it repeats
    const bpm = i.asset.startsWith('music:') ? (await soundLibrary()).music.find((m) => 'music:' + m.id === i.asset)?.bpm : undefined;
    const r = bpm ? { bpm, beats: Array.from({ length: Math.ceil(((i.in + srcSpan(i)) * bpm) / 60) }, (_, k) => (k * 60) / bpm) } : await beatsOf(i.asset);
    busy.value = null;
    if (!r.beats.length) { say('no_beats'); return null; }
    edit((p) => patch<AudioItem>(p, i.id, (x) => ({ ...x, beats: r.beats })));
    return r.bpm;
  } catch { busy.value = null; say('no_beats'); return null; }
}
/** Music that plays while the item is shown: what its speed can go along with. */
export const musicOver = (p: Project, i: AnyItem) => p.audio.filter((a) => a.start < i.start + i.dur - 0.3 && a.start + a.dur > i.start + 0.3 && a.dur > 2).sort((a, b) => +!!b.beats?.length - +!!a.beats?.length || b.dur - a.dur)[0] as AudioItem | undefined;
/** Speeds the chosen clip up and down with the music. It keeps its length. */
export async function rampToBeats() {
  const i = selected.peek(), song = i && musicOver(project.peek()!, i);
  if (i?.kind !== 'media' || !song) return;
  if (!song.beats?.length && !(await findBeats(song))) return;
  const beats = project.peek()!.audio.find((a) => a.id === song.id)?.beats ?? [], a = assetOf(i.asset), all = i.sub ? duration(i.sub) : a?.dur ?? 0;
  const curve = beatRamp(i.dur, beats.map((b) => song.start + timeOf(song, b) - i.start), Math.max(0.2, all - i.in));
  edit((p) => patch<MediaItem>(p, i.id, (x) => ({ ...x, speed: 1, curve })));
  haptic(14);
}
export function cutMainToBeats(every: number) {
  const i = selected.peek(), p = project.peek();
  if (i?.kind !== 'audio' || !i.beats?.length || !p) return;
  edit(cutToBeats(p, i.beats.map((b) => i.start + timeOf(i, b)).filter((b) => b >= 0 && b <= i.start + i.dur), every));
  haptic(14);
}

/** Sound of all the clips on the main track, off or on together. */
export function muteMain() {
  const p = project.peek();
  if (!p) return;
  const on = p.main.some((m) => assetOf(m.asset)?.audio && !m.muted);
  haptic(10);
  edit({ ...p, main: p.main.map((m) => (assetOf(m.asset)?.audio ? { ...m, muted: on || undefined } : m)) });
}

/* ------------------------------------------------------------------ captions */

/** Puts lines in as captions, with the look of those that are there: in their place, or with `keep` between them, where each one makes way for the next. */
export function setCaptions(cues: Cue[], keep = false) {
  const p = project.peek();
  if (!p || !cues.length) return;
  const old = captionsOf(p)[0];
  const look: Partial<TextItem> = old
    ? { style: structuredClone(old.style), tf: { ...old.tf }, anim: old.anim, karaoke: old.karaoke, blend: old.blend }
    : { style: { ...structuredClone(TEXT0), size: 6.4 }, tf: { x: 0, y: 0.3, scale: 1, rot: 0, opacity: 1 } };
  const q = cues.reduce((q, c) => addLayer(q, newText(c.text, c.start, Math.max(0.3, c.end - c.start), { ...structuredClone(look), id: uid('t'), cap: true })), keep ? p : withoutCaptions(p)), all = captionsOf(q);
  // each line makes way for the next, all at once: in a film of an hour there are thousands
  const dur = new Map(all.flatMap((c, k) => { const n = all[k + 1]; return keep && n && c.start + c.dur > n.start ? [[c.id, Math.max(0.3, n.start - c.start)] as const] : []; }));
  edit(dur.size ? patchAll(q, [...dur.keys()], (x) => ({ ...x, dur: dur.get(x.id)! })) : q);
  say(`${t('cap_added')}: ${cues.length}`);
}

export const labelOf = (i: AnyItem): string => (i.kind === 'text' ? i.text : i.kind === 'audio' ? i.name : 'asset' in i ? nameOf(assetOf(i.asset) ?? { name: '' }) : '');
