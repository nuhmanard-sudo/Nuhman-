/** Films edited at random, a few hundred times with forty edits each. Whatever people do in whatever order: the project has to stay whole, and has to come out of a file as it went in. */
import { expect, test } from 'vitest';
import { captionsOf, joinLines, lineAfter, splitLine } from '../../src/engine/captions';
import { goodProject, torn } from '../../src/engine/check';
import { tidy } from '../../src/engine/collage';
import { assetOf, assets, isStill } from '../../src/engine/media/assets';
import { duration, every, MIN_DUR, newAudio, newFx, newMedia, newProject, newSticker, newText, srcSpan, transDur, type AnyItem, type MediaItem, type Project } from '../../src/engine/model';
import * as O from '../../src/engine/ops';

const DUR: Record<string, number> = { v1: 10, v2: 6, v60: 60, vs: 0.7, snd: 30, sn2: 3 };
const file = (id: string, kind: 'video' | 'image' | 'audio') => [id, { id, kind, name: id, mime: '', size: 0, w: 1920, h: 1080, dur: DUR[id] ?? 0, audio: kind === 'video', created: 0 }] as const;
assets.value = new Map([file('v1', 'video'), file('v2', 'video'), file('v60', 'video'), file('vs', 'video'), file('img', 'image'), file('snd', 'audio'), file('sn2', 'audio')]);

let seed = 1;
const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const one = <T,>(l: readonly T[]): T => l[Math.floor(rnd() * l.length)];
const RAMPS: [number, number][][] = [[[0, 1], [0.25, 4.5], [0.45, 0.5], [0.6, 0.5], [0.8, 4.5], [1, 1]], [[0, 5], [0.32, 5], [0.42, 0.25], [0.58, 0.25], [0.68, 5], [1, 5]], [[0, 0.7], [0.4, 0.7], [0.5, 6], [0.6, 0.7], [1, 0.7]]];
const clip = (): MediaItem => { const a = one(['v1', 'v2', 'v60', 'vs', 'img', 'scene:sunset']), d = DUR[a], from = d && rnd() < 0.5 ? rnd() * d * 0.4 : 0; return newMedia(a, d ? Math.max(0.2, (d - from) * (0.3 + rnd() * 0.7)) : 0.5 + rnd() * 5, { in: from }); };
const loose = (p: Project) => [...p.layers, ...p.audio] as AnyItem[], pictures = (p: Project) => [...p.main, ...p.layers].filter((i): i is MediaItem => i.kind === 'media'), some = (p: Project, k: number) => O.all(p).filter(() => rnd() < k).map((i) => i.id);
/** Something done to one of these, when there is one. */
const to = <T extends AnyItem>(l: (p: Project) => T[], f: (p: Project, i: T) => Project | null | undefined) => (p: Project): Project => { const i = one(l(p)); return (i && f(p, i)) || p; };

const EDITS: Record<string, (p: Project) => Project> = {
  'a clip': (p) => O.insertMain(p, rnd() < 0.3 ? [clip(), clip()] : [clip()], O.insertIndex(p, rnd() * duration(p))),
  text: (p) => O.addLayer(p, newText(`one two three ${Math.floor(rnd() * 9)}`, rnd() * duration(p), 0.3 + rnd() * 4, { cap: rnd() < 0.5 || undefined })),
  sticker: (p) => O.addLayer(p, newSticker('heart', rnd() * duration(p), 0.3 + rnd() * 4)), effect: (p) => O.addLayer(p, newFx('grain', rnd() * duration(p), 0.3 + rnd() * 4)), overlay: (p) => O.addLayer(p, { ...clip(), start: rnd() * duration(p) }),
  sound: (p) => O.addAudio(p, newAudio(one(['snd', 'sn2', 'music:x']), 'n', rnd() * duration(p), 0.5 + rnd() * 2.4)),
  split: to(O.all, (p, i) => O.split(p, i.id, i.start + rnd() * i.dur)?.p), 'split often': to(O.all, (p, i) => O.splitMany(p, i.id, [0, 0, 0].map(() => i.start + rnd() * i.dur)).p), 'split all': (p) => O.splitAll(p, rnd() * duration(p)),
  'keep only': to((p) => [...p.main, ...p.audio] as AnyItem[], (p, i) => { const c = [0, 0, 0, 0].map(() => rnd() * i.dur).sort((a, b) => a - b); return O.keepOnly(p, i.id, [[c[0], c[1]], [c[2], c[3]]]); }),
  'trim the front': to(O.all, (p, i) => O.trim(p, i.id, 'l', i.start + (rnd() * 1.6 - 0.5) * i.dur)), 'trim the end': to(O.all, (p, i) => O.trim(p, i.id, 'r', i.start + rnd() * 1.6 * i.dur)),
  delete: to(O.all, (p, i) => (rnd() < 0.5 && O.all(p).length > 3 ? O.remove(p, [i.id]) : p)), reorder: to((p) => p.main, (p, i) => O.reorder(p, i.id, Math.floor(rnd() * p.main.length))),
  move: to(loose, (p, i) => O.move(p, i.id, (rnd() * 1.2 - 0.1) * duration(p), rnd() < 0.5 ? undefined : Math.floor(rnd() * 4))), 'move several': (p) => O.moveAll(p, some(p, 0.3), rnd() * 6 - 3), group: (p) => O.setGroup(p, some(p, 0.2), rnd() < 0.8),
  transition: to((p) => p.main, (p, i) => O.patch<MediaItem>(p, i.id, (m) => ({ ...m, trans: rnd() < 0.8 ? { id: 'dissolve', dur: 0.1 + rnd() * 2.9 } : undefined }))), transitions: (p) => (rnd() < 0.3 ? O.setTransAll(p, { id: 'dissolve', dur: 0.1 + rnd() * 2.9 }) : p),
  paste: (p) => { const ids = some(p, 0.2); return ids.length ? O.pasteIn(p, O.copyOut(p, ids), rnd() * duration(p)).p : p; }, copy: to(O.all, (p, i) => O.duplicate(p, i.id)?.p), 'copy several': (p) => O.duplicateAll(p, some(p, 0.2)).p,
  combine: (p) => O.combine(p, some(p, 0.25))?.p ?? p, 'take apart': to((p) => pictures(p).filter((i) => i.sub), (p, i) => O.uncombine(p, i.id)?.p),
  speed: to((p) => ([...pictures(p), ...p.audio] as AnyItem[]), (p, i) => O.setSpeed(p, i.id, Math.exp(rnd() * 5 - 2.3), rnd() < 0.3 ? one(RAMPS) : undefined)), freeze: to(pictures, (p, i) => O.freeze(p, i.id, i.start + rnd() * i.dur, 'img', 2).p),
  'take the sound off': to((p) => p.main, (p, i) => (assetOf(i.asset)?.audio ? O.detachAudio(p, i.id)?.p : p)), 'to a layer': to((p) => p.main, (p, i) => (p.main.length > 1 ? O.toOverlay(p, i.id) : p)), 'to the main track': to((p) => pictures(p).filter((i) => !p.main.includes(i)), (p, i) => O.toMain(p, i.id)),
  forward: to((p) => p.layers, (p, i) => O.restack(p, i.id, one([1, -1]))),
  'paste a look': (p) => { const i = one(O.all(p)); return i ? O.pasteLook(p, i, some(p, 0.3), (['color', 'speed', 'fx', 'anim', 'blend', 'place', 'shape', 'sound'] as const).filter(() => rnd() < 0.6)) : p; },
  replace: to(pictures, (p, i) => O.replaceAsset(p, i.id, one(['v1', 'v2', 'img', 'vs']))), beats: (p) => O.cutToBeats(p, Array.from({ length: 80 }, (_, k) => k * 0.5), one([1, 2, 4])),
  keyframe: to(O.all, (p, i) => O.patch(p, i.id, (x) => O.toggleKey(x, rnd() * x.dur, i.kind === 'audio' ? 'vol' : i.kind === 'fx' ? 'str' : 'place'))), link: (p) => ({ ...p, link: rnd() < 0.7 }), canvas: (p) => O.setCanvas(p, one([1080, 1920]), one([1080, 1920])),
  'cut a caption': to(captionsOf, (p, i) => splitLine(p, i.id, Math.floor(rnd() * 14))?.p), 'join captions': (p) => { const c = captionsOf(p), k = Math.floor(rnd() * (c.length - 1)); return c.length > 1 ? joinLines(p, c[k].id, c[k + 1].id) : p; }, 'a line after': to(captionsOf, (p, i) => lineAfter(p, i.id)?.p),
  inside: to((p) => pictures(p).filter((i) => i.sub), (p, i) => O.setInner(p, i.id, tidy(EDITS[one(['split', 'trim the front', 'trim the end', 'a clip', 'text', 'move', 'delete', 'speed'])](i.sub!)))),
};

/** What is wrong with a project, or nothing. */
function wrong(p: Project, deep = 0): string | undefined {
  if (!deep && torn(p)) return 'an effect layer has no effect, or the effects of a clip are no list';
  const ids = new Set<string>();
  for (const i of O.all(p)) {
    if (ids.has(i.id)) return `${i.id} is there twice`;
    ids.add(i.id);
    if (![i.start, i.dur, i.lane].every(Number.isFinite) || i.start < -1e-9) return `${i.kind} lies at ${i.start}, ${i.dur} s long`;
    // clips and sounds can be the last bit of one that was in a combined clip
    if (i.dur < (i.kind === 'media' || i.kind === 'audio' ? 0.02 : MIN_DUR) - 1e-6) return `${i.kind} is only ${i.dur} s long`;
    if (i.kind !== 'media' && i.kind !== 'audio') continue;
    const a = assetOf(i.asset);
    if (i.in < -1e-9 || (a && !isStill(a) && !i.asset.startsWith('music:') && i.in + srcSpan(i) > a.dur + MIN_DUR)) return `${i.asset} is shown from ${i.in} to ${i.in + srcSpan(i)} of ${a?.dur}`;
    const w = i.sub && deep < 3 && wrong(i.sub, deep + 1);
    if (w) return `${w}, in ${i.id}`;
  }
  let t = 0;
  for (const [k, c] of p.main.entries()) { if (Math.abs(c.start - t) > 1e-6) return `clip ${k} begins at ${c.start}, not at ${t}`; t += c.dur - transDur(c, p.main[k + 1]); }
  if (p.main[p.main.length - 1]?.trans) return 'a transition behind the last clip';
  const l = loose(p);
  for (const [k, a] of l.entries()) for (const b of l.slice(k + 1)) if (O.groupOf(a) === O.groupOf(b) && a.lane === b.lane && a.start < b.start + b.dur - 2e-3 && b.start < a.start + a.dur - 2e-3) return `${a.id} and ${b.id} lie over each other on one lane`;
}
const freeze = <T,>(o: T): T => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o as object).forEach(freeze); } return o; };

test('a project stays whole, whatever is done to it', () => {
  const names = Object.keys(EDITS);
  for (let run = 1; run <= 400; run++) {
    seed = run;
    let p = freeze(O.insertMain(newProject(), [clip(), clip(), clip()], 0));
    const done: string[] = [];
    for (let k = 0; k < 40 && O.all(p).length < 80; k++) {
      const name = one(names); done.push(name);
      p = freeze(tidy(EDITS[name](p))); // frozen: an edit that changes the old project throws, because undo would bring back something else
      expect(wrong(p), `film ${run}: ${done.join(', ')}`).toBeUndefined();
    }
    const back = goodProject(JSON.parse(JSON.stringify(p))), count = (q: Project) => { let n = 0; every(q, () => { n++; }); return n; };
    expect(back && [count(back), duration(back)], `film ${run}, saved and opened again`).toEqual([count(p), duration(p)]);
  }
}, 60000);
