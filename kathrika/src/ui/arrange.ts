/** Choosing, grouping, copying and lining up: what the buttons do to several items at once, and to the line. */
import { duration, MIN_DUR, newProject, transDur, type AnyItem, type Id, type MediaItem, type Project } from '@/engine/model';
import { all, combine, copyOut, find, isMain, members, pasteIn, patch, patchAll, setGroup, splitAll, toggleMarker, trim, uncombine } from '@/engine/ops';
import { haptic } from '@/platform';
import { isMute, isOver } from './actions';
import { clock, parseTime } from './clock';
import { onCanvas } from './geometry';
import { t } from './i18n';
import { adding, chooseMany, chooseNone, chosenIds, clipAtHead, clipboard, edit, lookFrom, multi, now, panel, project, promptBox, say, sel, selected, setClipboard, thePlayer } from './state';

/** What a button works on: everything chosen, or the main clip under the line. */
const acted = (p: Project): AnyItem[] => { const ids = chosenIds(), one = clipAtHead(), s = new Set(ids.length ? ids : one ? [one] : []); return all(p).filter((i) => s.has(i.id)); };
const seekTo = (p: Project, ids: Id[]) => { const s = ids.map((id) => find(p, id)?.item.start ?? 0); if (s.length) thePlayer()?.seek(Math.min(...s) + 0.001); };

/* ------------------------------------------------------------------ choosing */

export function startChoosing() {
  const p = project.peek(), s = chosenIds();
  if (!p) return;
  panel.value = null; sel.value = null;
  adding.value = true; multi.value = new Set(members(p, s));
}
export function toggleChosen(id: Id) {
  const s = new Set(multi.peek() ?? []), on = s.has(id);
  for (const x of members(project.peek()!, [id])) if (on) s.delete(x); else s.add(x);
  haptic(8);
  multi.value = s;
}

/* ------------------------------------------------------------------ groups, combined clips, hiding, locking */

export function groupSel() {
  const p = project.peek(), ids = p ? members(p, chosenIds()) : [];
  if (!p || !ids.length) return;
  const on = !all(p).some((i) => i.group && ids.includes(i.id));
  haptic(12);
  edit(setGroup(p, ids, on));
  adding.value = false;
  chooseMany(ids);
}
export function combineSel() {
  const p = project.peek(), r = p && combine(p, chosenIds());
  if (!r) return say('combine_no');
  haptic(14);
  edit(r.p); chooseNone(); sel.value = r.id;
  say('combined', undefined, 4200);
}
/** Takes a combined clip apart. It may have been made on another canvas than the one its parts go onto now. */
export function apartSel() {
  const p = project.peek(), id = sel.peek(), r = p && id ? uncombine(patch<MediaItem>(p, id, (i) => (i.sub ? { ...i, sub: onCanvas(i.sub, p.w, p.h) } : i)), id) : null;
  if (!r) return;
  haptic(14);
  edit(r.p); chooseMany(r.ids);
}
/** Turns hiding or locking on for everything chosen, or off when it was on for all. */
export function flag(k: 'off' | 'lock') {
  const p = project.peek();
  if (!p) return;
  const items = acted(p), on = !items.every((i) => i[k]);
  haptic(10);
  edit(patchAll(p, items.map((i) => i.id), (i) => ({ ...i, [k]: on || undefined })));
}

/* ------------------------------------------------------------------ copy and paste */

export function copyItems() {
  const p = project.peek();
  if (!p) return;
  setClipboard(copyOut(p, acted(p).map((i) => i.id)));
  haptic(10);
  say('copied_items', undefined, 3200);
}
/** Puts in what was copied, also from a project of another shape. */
export function pasteItems() {
  const p = project.peek(), c = clipboard.peek();
  if (!p || !c) return;
  const { main, layers, audio } = onCanvas({ ...newProject({ w: c.w, h: c.h }), main: c.main, layers: c.layers, audio: c.audio }, p.w, p.h), long = Math.max(0, ...[...layers, ...audio].map((i) => i.start + i.dur));
  // where the film is over, what belongs on its pictures goes onto the last ones, as something new does
  const r = pasteIn(p, { main, layers, audio, w: p.w, h: p.h }, (layers.length ? isOver(p) : isMute(p)) && !main.length ? Math.max(0, duration(p) - long) : now());
  edit(r.p); adding.value = false; chooseMany(r.ids);
  if (panel.peek()?.all) panel.value = null; // it is for the captions, and what was pasted is chosen now
  seekTo(r.p, r.ids);
}
export function copyLook() { lookFrom.value = selected.peek(); haptic(10); say('look_copied', undefined, 3600); }

/* ------------------------------------------------------------------ cutting at the line */

/** Cuts off what lies before or after the line. */
export function trimTo(side: 'l' | 'r') {
  const p = project.peek(), at = now();
  if (!p) return;
  const items = acted(p), can = items.filter((i) => at >= i.start + MIN_DUR && at <= i.start + i.dur - MIN_DUR), free = can.filter((i) => !i.lock);
  if (!free.length) return say(!items.length ? 'nothing_here' : can.length ? 'is_locked' : 'split_edge');
  haptic(14);
  const m = free.find((i) => isMain(p, i.id));
  let q = p;
  // the main clip last: what lies on it is cut at the line first, and then moves back with it
  for (const i of [...free.filter((x) => x !== m), ...(m ? [m] : [])]) q = trim(q, i.id, side, at);
  edit(q);
  // on the main track the rest closes up, so the same picture is now at the clip's start
  if (side === 'l' && m) thePlayer()?.seek(find(q, m.id)!.item.start + 0.001);
}
export function splitEverything() {
  const p = project.peek(), q = p && splitAll(p, now());
  if (!p || q === p) return say('split_edge');
  haptic(14);
  edit(q!);
}

/* ------------------------------------------------------------------ markers and moving the line */

export function markHere() {
  const p = project.peek();
  if (!p) return;
  haptic(14);
  edit(toggleMarker(p, Math.round(now() * p.fps) / p.fps));
}
/** To the next or the previous cut or marker. */
export function jump(d: 1 | -1) {
  const p = project.peek(), at = now(), i = selected.peek();
  if (!p) return;
  const stops = [0, duration(p), ...p.main.map((c, k) => c.start + (k ? transDur(p.main[k - 1], c) / 2 : 0)), ...(p.markers ?? []).map((m) => m.t), ...(i ? [i.start, i.start + i.dur] : [])];
  const to = stops.filter((x) => (d > 0 ? x > at + 0.02 : x < at - 0.02)).sort((a, b) => d * (a - b))[0];
  if (to === undefined) return;
  haptic(8);
  thePlayer()?.seek(to);
}
export function step(d: 1 | -1) { const p = project.peek(), pl = thePlayer(); if (p && pl) pl.seek((Math.round(pl.time.peek() * p.fps) + d) / p.fps + 1e-4); }
export async function goToTime() {
  const v = await promptBox(t('goto_time'), clock(now()), t('ok'), t('goto_hint')), s = v === null ? null : parseTime(v);
  if (s !== null) thePlayer()?.seek(s);
}
