/** What an edit does to everything around it: nothing that lies on the timeline may be lost, displaced or changed without being asked for. */
import { describe, expect, test } from 'vitest';
import { COLLAGES } from '../../src/data/collages';
import { goodProject } from '../../src/engine/check';
import { assetOf, assets, isStill } from '../../src/engine/media/assets';
import {
  covers, duration, kfValue, newAudio, newFx, newMedia, newProject, newSticker, newText, srcSpan, srcTime, tfAt, timeOf, transDur,
  type AnyItem, type AudioItem, type Ease, type Keyframe, type MediaItem, type Project, type TextItem,
} from '../../src/engine/model';
import * as O from '../../src/engine/ops';

const DUR: Record<string, number> = { v1: 10, v2: 6, v60: 60, v1h: 3600, img: 0, snd: 30, sn2: 3, song: 45, 'Voice 1': 9 };
const file = (id: string, kind: 'video' | 'image' | 'audio') => [id, { id, kind, name: id, mime: '', size: 0, w: 1920, h: 1080, dur: DUR[id], audio: kind === 'video', created: 0 }] as const;
assets.value = new Map([file('v1', 'video'), file('v2', 'video'), file('v60', 'video'), file('v1h', 'video'), file('img', 'image'), file('snd', 'audio'), file('sn2', 'audio'), file('song', 'audio'), file('Voice 1', 'audio')]);
const base = (): Project => O.insertMain(newProject(), [newMedia('v1', 10, { id: 'a' }), newMedia('v2', 6, { id: 'b' }), newMedia('img', 3, { id: 'c' })], 0);
const get = <T = MediaItem>(p: Project, id: string) => O.find(p, id)!.item as T;
const has = (p: Project, id: string) => !!O.find(p, id);
const cap = (id: string, start: number, dur: number): TextItem => newText(id, start, dur, { id, cap: true });
const put = (p: Project, ...l: AnyItem[]) => l.reduce((q, i) => (i.kind === 'audio' ? O.addAudio(q, i) : O.addLayer(q, i as TextItem)), p);
const at = (p: Project, id: string) => { const i = get(p, id); return [+i.start.toFixed(3), +i.dur.toFixed(3)]; };

/** What is seen and heard at one moment: every file with the place in it, every word. The inside of combined clips counts as if it lay there itself. */
function seen(p: Project, t: number, out: string[] = []): string[] {
  for (const i of O.all(p)) {
    if (!covers(i, t)) continue;
    const m = i as MediaItem, s = t - i.start;
    if (i.kind === 'media' && i.sub) seen(i.sub, srcTime(m, s), out);
    else if (i.kind === 'media' || i.kind === 'audio') out.push(`${i.asset} ${isStill(assetOf(i.asset)) ? '-' : srcTime(m, s).toFixed(1)}`);
    else out.push(`${i.kind} ${i.kind === 'text' ? i.text : ''}`);
  }
  return out.sort();
}
/** Share of the film that looks the same in both. The two may differ for a frame at a cut. */
const same = (a: Project, b: Project): number => { let n = 0, ok = 0; for (let t = 0.0137; t < Math.max(duration(a), duration(b)); t += 0.05) { n++; if (seen(a, t).join() === seen(b, t).join()) ok++; } return ok / n; };

describe('the front of a clip that is cut off', () => {
  const p = put(base(), cap('c1', 10.5, 1), cap('c2', 11.5, 2), cap('c3', 14, 1), newText('title', 10.2, 3, { id: 't' }), newSticker('emoji:x', 11, 1, { id: 's' }), newAudio('sn2', 'pop', 10.5, 1, { id: 'pop' }), newAudio('v2', 'its sound', 10, 6, { id: 'own' }));
  const q = O.trim(p, 'b', 'l', 12);
  test('takes its captions and its own sound with it', () => {
    expect(has(q, 'c1')).toBe(false); // said in the part that is gone
    expect(at(q, 'c2')).toEqual([10, 1.5]); expect(at(q, 'c3')).toEqual([12, 1]);
    expect(at(q, 'own')).toEqual([10, 4]); expect(get<AudioItem>(q, 'own').in).toBeCloseTo(2, 6);
  });
  test('leaves titles, stickers and other sounds at the start of the clip instead of heaping them over the one before', () => {
    expect(at(q, 't')).toEqual([10, 3]); expect(at(q, 's')).toEqual([10, 1]); expect(at(q, 'pop')).toEqual([10, 1]);
  });
  test('comes back with the clip when it is pulled out again', () => {
    const r = O.trim(q, 'b', 'l', 8);
    expect([get(r, 'b').in, get(r, 'b').dur]).toEqual([0, 6]); expect(at(r, 'c3')).toEqual([14, 1]);
  });
  test('without the link nothing on it moves', () => {
    const r = O.trim({ ...p, link: false }, 'b', 'l', 12);
    for (const id of ['c1', 'c2', 'c3', 't', 's', 'pop', 'own']) expect(at(r, id)).toEqual(at(p, id));
  });
});

describe('captions go with the words', () => {
  const p = put(base(), cap('c1', 1, 1), cap('c2', 8.5, 1), cap('c3', 9.5, 1.5), cap('c4', 12, 1), newText('title', 8.5, 1, { id: 't' }));
  test('when the end of a clip is cut off', () => {
    const q = O.trim(p, 'a', 'r', 8);
    expect(has(q, 'c2')).toBe(false); expect(at(q, 'c1')).toEqual([1, 1]);
    expect(at(q, 'c3')).toEqual([8, 1]); // its second half was said in the next clip
    expect(at(q, 'c4')).toEqual([10, 1]); expect(has(q, 't')).toBe(true);
    expect(at(O.trim(p, 'a', 'r', 8.9), 'c2')).toEqual([8.5, 0.4]);
  });
  test('when a clip or a piece of it is taken out', () => {
    const q = O.remove(p, ['a']);
    expect([has(q, 'c1'), has(q, 'c2'), has(q, 't')]).toEqual([false, false, true]); expect(at(q, 'c3')).toEqual([0, 1]); expect(at(q, 'c4')).toEqual([2, 1]);
    const s = O.split(p, 'a', 3)!, r = O.remove(s.p, ['a']);
    expect(has(r, 'c1')).toBe(false); expect(at(r, 'c2')).toEqual([5.5, 1]); expect(at(r, 'c4')).toEqual([9, 1]);
  });
  test('but stay where the clip’s sound was taken off it and is still heard', () => {
    const d = O.detachAudio(p, 'a')!.p;
    expect(at(O.trim(d, 'a', 'r', 8), 'c2')).toEqual([8.5, 1]);
    expect(at(O.remove(d, ['a']), 'c1')).toEqual([1, 1]);
  });
  test('and are read faster when the clip runs faster', () => {
    const q = O.setSpeed(p, 'a', 2);
    expect(at(q, 'c1')).toEqual([0.5, 0.5]); expect(at(q, 'c2')).toEqual([4.25, 0.5]); expect(at(q, 'c4')).toEqual([7, 1]);
    expect(at(q, 't')).toEqual([4.25, 1]); // at the same moment of the picture, and as long as it was meant to be read
    expect(at(O.setSpeed(q, 'a', 1), 'c2')).toEqual([8.5, 1]);
  });
  test('nothing outlasts the film because of a caption that is gone', () => {
    const q = put(O.insertMain(newProject(), [newMedia('v1', 10, { id: 'a' })], 0), cap('x', 7, 3.3), cap('y', 9.8, 0.5));
    expect(duration(O.trim(q, 'a', 'r', 8))).toBeCloseTo(8, 6);
  });
});

describe('lines of a voice or a song over pictures that have nothing to say', () => {
  const photos = (n: number, dur: number) => O.insertMain(newProject(), Array.from({ length: n }, (_, k) => newMedia('img', dur, { id: `p${k}` })), 0), more = newMedia('img', 3, { id: 'new' });
  const starts = (p: Project) => p.layers.filter((l) => l.kind === 'text' && l.cap).map((l) => +l.start.toFixed(3)), lines = (...l: number[]) => l.map((t, n) => cap(`l${n}`, t, 1));
  test('stay with the song, whatever becomes of the pictures', () => {
    const at = [2, 8, 14, 20, 26, 32, 38], p = put(photos(5, 9), newAudio('song', 'song', 0, 45, { id: 's' }), ...lines(...at), newText('title', 10, 2, { id: 't' }));
    for (const q of [O.trim(p, 'p1', 'r', 12), O.trim(p, 'p1', 'l', 12), O.remove(p, ['p1']), O.reorder(p, 'p3', 0), O.insertMain(p, [more], 1), O.setTransAll(p, { id: 'dissolve', dur: 0.5 }), O.toOverlay(p, 'p0'), O.cutToBeats(p, Array.from({ length: 40 }, (_, k) => k * 0.5), 4)]) expect(starts(q)).toEqual(at);
    expect(get(O.trim(p, 'p0', 'r', 12), 't').start).toBe(13); // a title belongs to what is seen
  });
  test('go along when the voice goes along', () => {
    const at = [0, 1.5, 3.1, 4.8, 6.2, 7.7], p = put(photos(3, 3), newAudio('Voice 1', 'Voice 1', 0, 9, { id: 'v' }), ...lines(...at));
    expect(starts(O.remove(p, ['p1']))).toEqual(at); expect(starts(O.trim(p, 'p0', 'r', 1))).toEqual(at);
    const q = O.insertMain(p, [more], 0); expect(get(q, 'v').start).toBe(3); expect(starts(q)).toEqual(at.map((t) => +(t + 3).toFixed(3)));
    // the voice over a song, and not the song, tells where they are
    const both = O.insertMain(put(p, newAudio('song', 'song', 0, 9, { id: 's' })), [more], 0); expect(starts(both)).toEqual(starts(q));
    // without the voice they are about the pictures
    expect(starts(O.remove(p, ['v', 'p0']))).toEqual([0.1, 1.8, 3.2, 4.7]);
  });
  test('but go with the pictures where nothing is said or sung, where they are tied to one, and where somebody talks in the film', () => {
    const p = photos(4, 5), at = [0.5, 6, 11, 15.5], on = [0.5, 9, 14, 18.5], longer = (q: Project) => starts(O.trim(q, 'p0', 'r', 8));
    expect(longer(put(p, ...lines(...at)))).toEqual(on); expect(longer(put(p, newAudio('music:x', 'music', 0, 20), ...lines(...at)))).toEqual(on); expect(longer(put(p, newAudio('song', 'song', 0, 20, { muted: true }), ...lines(...at)))).toEqual(on);
    expect(longer(O.setGroup(put(p, newAudio('song', 'song', 0, 20), ...lines(...at)), ['p1', 'l1'], true))).toEqual([0.5, 9, 11, 15.5]);
    const talk = O.insertMain(p, [newMedia('v1', 10, { id: 'talk' })], 4); expect(longer(put(talk, newAudio('song', 'song', 0, 30), ...lines(...at, 22)))).toEqual([...on, 25]);
  });
  test('and with the sound that was taken off a clip, also under what comes after that', () => {
    const d = O.detachAudio(put(O.insertMain(newProject(), [newMedia('v1', 10, { id: 'a' })], 0), ...lines(1, 6, 8)), 'a')!.p, s = O.split(d, 'a', 5)!, q = O.remove(s.p, ['a']);
    expect(q.audio.map((a) => [a.start, a.in, a.dur])).toEqual([[0, 0, 10]]); expect(starts(q)).toEqual([1, 6, 8]);
    expect(starts(O.insertMain(s.p, [more], 1))).toEqual([1, 6, 8]);
  });
});

describe('without its pauses', () => {
  const keep: [number, number][] = [[1, 3], [5, 7], [8, 9.5]];
  test('a clip keeps its captions on their words', () => {
    // one begins before the words, one lies in a pause, one runs on into a pause
    const p = put(base(), cap('c1', 0.8, 1.7), cap('c2', 3.5, 1), cap('c3', 4.6, 1.4), cap('c4', 8, 1.9), cap('c5', 11, 1)), q = O.keepOnly(p, 'a', keep);
    expect(q.main.map((m) => [m.in, +m.dur.toFixed(3)])).toEqual([[1, 2], [5, 2], [8, 1.5], [0, 6], [0, 3]]);
    expect(at(q, 'c1')).toEqual([0, 1.5]); expect(has(q, 'c2')).toBe(false); expect(at(q, 'c3')).toEqual([2, 1]); expect(at(q, 'c4')).toEqual([4, 1.5]); expect(at(q, 'c5')).toEqual([6.5, 1]);
  });
  test('other things that begin in a pause begin with the words behind it', () => {
    const q = O.keepOnly(put(base(), newText('title', 3.5, 2, { id: 't' }), newAudio('sn2', 'pop', 0.2, 1, { id: 'pop' })), 'a', keep);
    expect(at(q, 't')).toEqual([2, 2]); expect(at(q, 'pop')).toEqual([0, 1]);
  });
  test('its sound, once taken off it, loses the same pauses', () => {
    const d = O.detachAudio(base(), 'a')!, q = O.keepOnly(d.p, 'a', keep);
    expect(q.audio.map((x) => [+x.start.toFixed(3), x.in, +x.dur.toFixed(3)])).toEqual([[0, 1, 2], [2, 5, 2], [4, 8, 1.5]]);
    // and the captions are where they are without that
    const words = [cap('c1', 0.8, 1.7), cap('c2', 3.5, 1), cap('c3', 5.2, 1.4), cap('c4', 8, 1.9), cap('c5', 11, 1)], shown = (r: Project) => r.layers.map((l) => [l.id, ...at(r, l.id)]);
    expect(shown(O.keepOnly(put(d.p, ...words), 'a', keep))).toEqual(shown(O.keepOnly(put(base(), ...words), 'a', keep)));
  });
  test('what its sound has behind it, under photos that came in place of the rest, is still said there', () => {
    const s = O.split(O.detachAudio(base(), 'a')!.p, 'a', 6)!, p = put(O.insertMain(O.remove(s.p, [s.right]), [newMedia('img', 4, { id: 'photo' })], 1), cap('c1', 1.2, 1), cap('c4', 8, 1.9));
    for (const [keep, sound, less] of [[[[1, 3], [5, 6]], [[0, 1, 2], [2, 5, 5]], 3], [[[1, 3], [5, 5.5]], [[0, 1, 2], [2, 5, 0.5], [2.5, 6, 4]], 3.5], [[[1, 3], [5.95, 6]], [[0, 1, 2], [2, 6, 4]], 4]] as [[number, number][], number[][], number][]) {
      const q = O.keepOnly(p, 'a', keep); expect(q.audio.map((x) => [+x.start.toFixed(3), x.in, +x.dur.toFixed(3)])).toEqual(sound); expect(get(q, 'photo').start).toBe(6 - less); expect(at(q, 'c1')).toEqual([0.2, 1]); expect(at(q, 'c4')).toEqual([8 - less, 1.9]);
    }
  });
  test('a voice that began in a pause takes its captions along', () => {
    const p = put(base(), newAudio('Voice 1', 'Voice 1', 3.5, 9, { id: 'v' }), cap('c1', 10.6, 1), cap('c2', 11.5, 1)), q = O.keepOnly(O.patch<MediaItem>(p, 'b', (i) => ({ ...i, muted: true })), 'a', keep);
    expect(get(q, 'v').start).toBe(2); expect(at(q, 'c1')).toEqual([9.1, 1]); expect(at(q, 'c2')).toEqual([10, 1]);
  });
  test('a voice-over keeps its captions as well, unless they belong to a clip that speaks', () => {
    const quiet = O.insertMain(newProject(), [newMedia('img', 5, { id: 'p1' }), newMedia('v1', 10, { id: 'p2', muted: true })], 0), voice = newAudio('snd', 'voice', 1, 10, { id: 'v', in: 3 });
    const words = [cap('c0', 0.2, 0.5), cap('c1', 1.8, 1.7), cap('c2', 4.5, 1), cap('c3', 5.6, 1.4), cap('c4', 9, 1.9), cap('c5', 12, 1)], p = put(quiet, voice, ...words, newText('title', 9, 1, { id: 't' })), q = O.keepOnly(p, 'v', keep);
    expect(q.audio.map((x) => [+x.start.toFixed(3), x.in, +x.dur.toFixed(3)])).toEqual([[1, 4, 2], [3, 8, 2], [5, 11, 1.5]]);
    expect(at(q, 'c0')).toEqual([0.2, 0.5]); expect(at(q, 'c1')).toEqual([1, 1.5]); expect(has(q, 'c2')).toBe(false); expect(at(q, 'c3')).toEqual([3, 1]); expect(at(q, 'c4')).toEqual([5, 1.5]); expect(at(q, 'c5')).toEqual([12, 1]); expect(at(q, 't')).toEqual([9, 1]);
    const loud = O.keepOnly(O.patch<MediaItem>(p, 'p2', (i) => ({ ...i, muted: undefined })), 'v', keep);
    expect(at(loud, 'c1')).toEqual([1, 1.5]); expect(at(loud, 'c3')).toEqual([5.6, 1.4]); expect(at(loud, 'c4')).toEqual([9, 1.9]);
  });
  test('it works behind a transition, also when the first stretch is shorter than that', () => {
    const p = O.patch<MediaItem>(O.insertMain(newProject(), [newMedia('v1', 4, { id: 'x' }), newMedia('v60', 20, { id: 'a' })], 0), 'x', (i) => ({ ...i, trans: { id: 'dissolve', dur: 1 } }));
    const q = O.keepOnly(p, 'a', [[0, 0.6], [2, 5], [7, 12], [15, 20]]);
    expect(q.main.slice(1).map((m) => [+m.in.toFixed(3), +m.dur.toFixed(3)])).toEqual([[0, 0.6], [2, 3], [7, 5], [15, 5]]);
  });
  test('a talk of an hour is done with that at once, and every line of it is still on its words', () => {
    // six seconds of talk, then one of silence, and a line every four seconds
    const talk = O.insertMain(newProject(), [newMedia('v1h', 3600, { id: 'talk' })], 0), lines = Array.from({ length: 899 }, (_, n) => cap(`l${n}`, n * 4 + 0.5, 3)), p = { ...talk, layers: lines }, kept: [number, number][] = Array.from({ length: 514 }, (_, n) => [n * 7, n * 7 + 6]);
    const t0 = performance.now(), q = O.keepOnly(p, 'talk', kept), took = performance.now() - t0, words = (r: Project, t: number) => { const c = r.main.find((m) => t >= m.start && t < m.start + m.dur)!; return srcTime(c, t - c.start); };
    expect(q.main.length).toBe(514); expect(duration(q)).toBeCloseTo(514 * 6, 3); expect(took).toBeLessThan(4000); // it took up to eight seconds, and a phone is slower
    let on = 0; for (const l of q.layers) { const was = get<TextItem>(p, l.id), from = words(q, l.start + 1e-3); expect(from).toBeGreaterThan(was.start - 0.01); expect(from).toBeLessThan(was.start + was.dur); on++; } expect(on).toBeGreaterThan(890);
  });
  test('the transition to the next clip stays when the last stretch goes', () => {
    const p = O.patch<MediaItem>(base(), 'a', (i) => ({ ...i, trans: { id: 'dissolve', dur: 0.5 } })), q = O.keepOnly(p, 'a', [[1, 3], [5, 7]]);
    expect(q.main.map((m) => m.trans?.id)).toEqual([undefined, 'dissolve', undefined, undefined]);
  });
});

describe('sounds', () => {
  test('one that belongs to its clip goes with it, however long it is', () => {
    const p = O.insertMain(newProject(), [newMedia('v1', 10, { id: 'a' }), newMedia('v60', 40, { id: 'b' })], 0), d = O.detachAudio(p, 'b')!;
    expect(get(O.trim(d.p, 'a', 'r', 6), d.id).start).toBe(6);
    expect(get(O.reorder(d.p, 'b', 0), d.id).start).toBe(0);
    const song = O.addAudio(p, newAudio('snd', 'song', 12, 30, { id: 'm' })); // any other long one is a bed under the whole film
    expect(get(O.trim(song, 'a', 'r', 6), 'm').start).toBe(12);
    const g = O.setGroup(song, ['b', 'm'], true); // unless it was tied to the clip
    expect(get(O.trim(g, 'a', 'r', 6), 'm').start).toBe(8);
  });
  test('volume keyframes go with the speed', () => {
    const p = put(base(), newAudio('snd', 'x', 0, 10, { id: 's', kf: { vol: [{ t: 2, v: 1 }, { t: 8, v: 0 }] } })), q = O.setSpeed(p, 's', 2);
    expect(get<AudioItem>(q, 's').kf!.vol!.map((k) => k.t)).toEqual([1, 4]);
  });
});

describe('a movement', () => {
  const eases: Ease[] = ['linear', 'in', 'out', 'inout', 'backOut', 'elasticOut', 'bounceOut', 'hold', [0.25, 0.1, 0.25, 1], [0.68, -0.55, 0.27, 1.55], [0.9, 0, 0.1, 1]];
  test.each(eases.map((e) => [JSON.stringify(e), e] as const))('goes on as if there were no cut: %s', (_, e) => {
    const kf = { scale: [{ t: 0, v: 1, e }, { t: 4, v: 1.5, e: 'linear' as Ease }, { t: 10, v: 0.8 }], x: [{ t: 1, v: -0.4, e }, { t: 9, v: 0.4 }] as Keyframe[] };
    const p = O.insertMain(newProject(), [newMedia('v1', 10, { id: 'a', kf })], 0), i = get(p, 'a');
    for (const cut of [0.5, 1, 2, 2.9, 4, 5, 8.7, 9.6]) {
      const s = O.split(p, 'a', cut)!, l = get(s.p, 'a'), r = get(s.p, s.right);
      for (let t = 0.05; t < 10; t += 0.05) {
        const now = t < cut ? tfAt(l, t) : tfAt(r, t - cut), was = tfAt(i, t);
        if (Math.abs(t - cut) > 0.011) { expect(Math.abs(now.scale - was.scale), `size, cut at ${cut}, ${t.toFixed(2)} s`).toBeLessThan(0.012); expect(Math.abs(now.x - was.x), `place, cut at ${cut}, ${t.toFixed(2)} s`).toBeLessThan(0.02); }
      }
      expect(goodProject(JSON.parse(JSON.stringify(s.p)))!.main.map((m) => m.kf)).toEqual(JSON.parse(JSON.stringify(s.p.main.map((m) => m.kf)))); // the check for files knows such curves
    }
  });
  test('needs only a few keyframes for that', () => {
    const p = O.insertMain(newProject(), [newMedia('v1', 10, { id: 'a', kf: { scale: [{ t: 0, v: 1 }, { t: 10, v: 1.5 }] } })], 0), s = O.split(p, 'a', 4)!;
    expect(get(s.p, 'a').kf!.scale!.length).toBe(2); expect(get(s.p, s.right).kf!.scale!.length).toBe(3);
    const back = O.split(s.p, s.right, 6)!; expect(kfValue(get(back.p, back.right).kf!.scale!, 0, 1)).toBeCloseTo(kfValue([{ t: 0, v: 1 }, { t: 10, v: 1.5 }], 6, 1), 4);
  });
});

describe('a speed ramp', () => {
  const RAMPS: Record<string, [number, number][]> = {
    montage: [[0, 1], [0.25, 4.5], [0.45, 0.5], [0.6, 0.5], [0.8, 4.5], [1, 1]], bullet: [[0, 5], [0.32, 5], [0.42, 0.25], [0.58, 0.25], [0.68, 5], [1, 5]],
    slow: [[0, 1.6], [0.5, 1.2], [0.75, 0.4], [1, 0.3]], pulse: [[0, 0.6], [0.2, 3], [0.4, 0.6], [0.6, 3], [0.8, 0.6], [1, 3]],
  };
  const ramped = (c: [number, number][], span = 60, asset = 'v60') => O.setSpeed(O.insertMain(newProject(), [newMedia(asset, span, { id: 'a' })], 0), 'a', 1, c);
  test.each(Object.entries(RAMPS))('%s: a cut at an edge changes neither the length nor the pictures', (_, c) => {
    const p = ramped(c), D = duration(p), i = get(p, 'a');
    for (const t of [0.15, 0.5, D * 0.3, D - 0.5, D - 0.15]) {
      const s = O.split(p, 'a', t)!; expect(Math.abs(duration(s.p) - D)).toBeLessThan(0.03);
      for (let x = 0.05; x < D - 0.05; x += D / 50) { const m = s.p.main.find((k) => covers(k, x))!; expect(Math.abs(srcTime(m, x - m.start) - srcTime(i, x))).toBeLessThan(0.15); }
    }
  });
  test.each(Object.entries(RAMPS))('%s: trimming at the line shows the frame that was under it', (_, c) => {
    const p = ramped(c), i = get(p, 'a');
    for (const k of [0.05, 0.25, 0.5, 0.9]) {
      const t = i.dur * k, frame = srcTime(i, t), l = get(O.trim(p, 'a', 'l', t), 'a'), r = get(O.trim(p, 'a', 'r', t), 'a');
      expect(l.in).toBeCloseTo(frame, 5); expect(srcTime(l, l.dur)).toBeCloseTo(60, 0); expect(srcTime(r, r.dur)).toBeCloseTo(frame, 0); expect(r.in).toBe(0);
      for (const u of [0.2, 0.6]) { const x = t + (i.dur - t) * u; expect(Math.abs(srcTime(l, x - t) - srcTime(i, x))).toBeLessThan(0.3); expect(Math.abs(srcTime(r, t * u) - srcTime(i, t * u))).toBeLessThan(0.3); }
    }
  });
  test('a trimmed one can be pulled out again, no further than the footage goes', () => {
    const p = ramped(RAMPS.montage, 6, 'v2'), i = get(p, 'a'), q = O.trim(p, 'a', 'r', i.dur * 0.6), r = get(O.trim(q, 'a', 'r', 100), 'a');
    expect(r.in + srcSpan(r)).toBeCloseTo(6, 1); expect(r.in + srcSpan(r)).toBeLessThan(6.05);
    const l = get(O.trim(O.trim(p, 'a', 'l', 1), 'a', 'l', -100), 'a'); expect(l.in).toBeCloseTo(0, 6); expect(srcSpan(l)).toBeCloseTo(6, 1);
  });
  test('a moment of the footage is found again', () => {
    for (const c of Object.values(RAMPS)) { const i = get(ramped(c), 'a'); for (const k of [0, 0.1, 0.5, 0.77, 1]) expect(timeOf(i, srcTime(i, i.dur * k))).toBeCloseTo(i.dur * k, 3); }
    expect(timeOf(newMedia('v1', 4, { in: 2, speed: 2 }), 6)).toBe(2);
  });
});

describe('cutting to the beat', () => {
  test('every cut falls on a beat, and no clip becomes a sliver between two transitions', () => {
    for (const [T, bpm, every] of [[0, 120, 2], [0.6, 120, 1], [0.6, 120, 2], [0.6, 90, 4], [1, 120, 4]] as const) {
      let p = O.insertMain(newProject(), Array.from({ length: 5 }, (_, k) => newMedia(['v1', 'v2', 'img'][k % 3], [5, 4, 3][k % 3], { id: `c${k}` })), 0);
      if (T) p = O.setTransAll(p, { id: 'dissolve', dur: T });
      const beats = Array.from({ length: 400 }, (_, k) => (k * 60) / bpm), q = O.cutToBeats(p, beats, every), marks = beats.filter((_, k) => k % every === 0);
      q.main.slice(1).forEach((c, k) => { const over = transDur(q.main[k], c), cut = c.start + over / 2; expect(Math.min(...marks.map((m) => Math.abs(m - cut))), `${T} s, ${bpm}, every ${every}, cut ${k}`).toBeLessThan(1e-4); expect(over).toBeCloseTo(T, 5); });
      for (const c of q.main) expect(c.dur).toBeGreaterThanOrEqual(Math.max(0.25, T * 1.5));
    }
  });
  test('a short transition into one clip does not shorten that clip', () => {
    let p = O.insertMain(newProject(), Array.from({ length: 4 }, (_, k) => newMedia('v1', 5, { id: `c${k}` })), 0);
    p = O.patch<MediaItem>(p, 'c0', (i) => ({ ...i, trans: { id: 'dissolve', dur: 0.6 } }));
    const q = O.cutToBeats(p, Array.from({ length: 100 }, (_, k) => k * 0.5), 4);
    expect(q.main.map((m) => +m.dur.toFixed(2))).toEqual([2.3, 2.3, 2, 2]);
  });
});

describe('combined clips', () => {
  test('one that is replaced or held still does not go on showing its old inside', () => {
    const p = base(), c = O.combine(p, ['a', 'b'])!;
    expect(get(c.p, c.id).sub).toBeTruthy(); expect(get(O.replaceAsset(c.p, c.id, 'v1'), c.id).sub).toBeUndefined();
    const f = O.freeze(c.p, c.id, 4, 'img', 2); expect(get(f.p, f.id)).toMatchObject({ asset: 'img', dur: 2 }); expect(get(f.p, f.id).sub).toBeUndefined();
  });
  test('of layers alone go as far as what is seen in them; effects and sounds that go on longer do so outside', () => {
    const p = put(base(), newText('title', 4, 3, { id: 't' }), newFx('blur', 1, 12, { id: 'fx' }), newAudio('snd', 'song', 0, 15, { id: 'm' })), c = O.combine(p, ['t', 'fx', 'm'])!;
    expect(at(c.p, c.id)).toEqual([4, 3]); expect(same(p, c.p)).toBeGreaterThan(0.98);
    expect(O.combine(p, ['fx', 'm'])).toBeNull();
  });
  test('one without anything on its main track, like a split screen, keeps its time when it is taken apart', () => {
    const inside = put({ ...newProject(), bg: { t: 'color', c: '#204060' } }, { ...newMedia('v1', 5, { id: 'l' }), start: 0 } as AnyItem, { ...newMedia('v2', 5, { id: 'r' }), start: 0 } as AnyItem);
    const p = O.insertMain(base(), [newMedia(O.compIdOf(inside), 5, { id: 'k', sub: inside })], 1), before = duration(p), u = O.uncombine(p, 'k')!;
    expect(duration(u.p)).toBeCloseTo(before, 6); expect(u.p.main.map((m) => m.asset)).toEqual(['v1', 'color:#204060', 'v2', 'img']);
    expect(get(u.p, 'b').start).toBe(15); expect(u.p.layers.map((l) => l.start)).toEqual([10, 10]);
    const g = O.uncombine(O.patch<MediaItem>(p, 'k', (m) => ({ ...m, sub: { ...inside, bg: { t: 'blur', amt: 0.5 } } })), 'k')!;
    expect(g.p.main[1]).toMatchObject({ bg: { t: 'blur', amt: 0.5 }, tf: { opacity: 0 } }); expect(goodProject(JSON.parse(JSON.stringify(g.p)))!.main[1]).toMatchObject({ bg: { t: 'blur', amt: 0.5 } });
  });
});

describe('forward and back', () => {
  const layers = (...l: [string, number, number, number][]): Project => ({ ...base(), layers: l.map(([id, start, dur, lane]) => (id[0] === 's' ? newSticker('emoji:x', start, dur, { id, lane }) : newText(id, start, dur, { id, lane }))) });
  const rows = (p: Project) => Object.fromEntries(p.layers.map((l) => [l.id, l.lane]));
  test('also works between words and stickers, which share their rows', () => {
    expect(rows(O.restack(layers(['t', 0, 5, 0], ['s', 1, 3, 1]), 't', 1))).toEqual({ t: 1, s: 0 });
    expect(rows(O.restack(layers(['t', 0, 5, 0], ['s', 1, 3, 1]), 's', -1))).toEqual({ t: 1, s: 0 });
  });
  test('passes all that lies in the next row over it, not only the first', () => {
    expect(rows(O.restack(layers(['a', 0, 9, 0], ['b', 1, 3, 1], ['c', 5, 3, 1]), 'a', 1))).toEqual({ a: 1, b: 0, c: 0 });
  });
  test('changes the order of nothing else', () => {
    let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let run = 0; run < 800; run++) {
      let p = base(); for (let k = 0; k < 7; k++) p = O.addLayer(p, newText(`t${k}`, rnd() * 12, 1 + rnd() * 6, { id: `t${k}` }));
      const i = p.layers[Math.floor(rnd() * 7)], d = rnd() < 0.5 ? 1 as const : -1 as const, q = O.restack(p, i.id, d); let passed = 0, over = 0;
      for (const [k, a] of p.layers.entries()) for (const b of p.layers.slice(k + 1)) {
        if (a.start >= b.start + b.dur || b.start >= a.start + a.dur) continue;
        const was = Math.sign(a.lane - b.lane), now = Math.sign(get(q, a.id).lane - get(q, b.id).lane), mine = a === i || b === i; expect(now, `run ${run}`).not.toBe(0);
        if (!mine) expect(now, `run ${run}: ${a.id} and ${b.id}`).toBe(was);
        else { const other = a === i ? b : a; if ((other.lane - i.lane) * d > 0) { over++; if (now !== was) passed++; } else expect(now).toBe(was); }
      }
      if (over) expect(passed, `run ${run}`).toBeGreaterThan(0);
    }
  });
});

test('every layout of the split screen is known to the check for files', () => {
  expect(COLLAGES.length).toBeGreaterThan(10);
  for (const c of COLLAGES) expect(goodProject(JSON.parse(JSON.stringify({ ...base(), collage: { id: c.id, gap: 0, round: 0, zoom: 1 } })))?.collage?.id, c.id).toBe(c.id);
});

describe('many edits by chance', () => {
  let seed = 1, n = 0;
  const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const clip = (): MediaItem => { const a = ['v1', 'v2', 'v60', 'img'][Math.floor(rnd() * 4)], d = DUR[a], from = rnd() * d * 0.3; return newMedia(a, d ? Math.max(0.5, Math.min(12, (d - from) * (0.3 + rnd() * 0.7))) : 1 + rnd() * 4, { id: `m${n++}`, in: d ? from : 0 }); };
  const film = (trans: boolean): Project => {
    let p = O.insertMain(newProject(), [clip(), clip(), clip(), clip()], 0);
    if (trans) p = O.settle(p, { ...p, main: p.main.map((m) => (rnd() < 0.5 ? { ...m, trans: { id: 'dissolve', dur: 0.2 + rnd() * 0.8 } } : m)) });
    const end = duration(p); for (let k = 0; k < 4; k++) p = O.addLayer(p, newText(`t${n++}`, rnd() * end * 0.9, 0.5 + rnd() * 4));
    return O.addAudio(p, newAudio('snd', 'x', rnd() * end * 0.8, 1 + rnd() * 8));
  };
  test('cutting shows and sounds the same as before', () => {
    for (let r = 1; r <= 60; r++) { seed = r; const p = film(r % 2 > 0); let q = p; for (let k = 0; k < 6; k++) { const l = O.all(q), i = l[Math.floor(rnd() * l.length)], t = i.start + rnd() * i.dur; if (transAt(q, t)) continue; q = O.split(q, i.id, t)?.p ?? q; } expect(same(p, q), `film ${r}`).toBeGreaterThan(0.99); }
  });
  /** In a transition a cut shortens it: the two clips are then not on screen together for as long. */
  const transAt = (p: Project, t: number) => p.main.some((c, k) => { const o = transDur(c, p.main[k + 1]), e = c.start + c.dur; return o && t > e - o * 3 && t < e + o * 3; });
  test('combining and taking apart shows and sounds the same as before', () => {
    for (let r = 1; r <= 60; r++) {
      seed = r; const p = film(false), ids = [p.main[1].id, p.main[2].id, ...p.layers.map((l) => l.id), ...p.audio.map((l) => l.id)], c = O.combine(p, ids)!;
      expect(same(p, c.p), `film ${r}, combined`).toBeGreaterThan(0.98); expect(same(p, O.uncombine(c.p, c.id)!.p), `film ${r}, taken apart`).toBeGreaterThan(0.98);
      const l = O.combine(p, p.layers.map((x) => x.id))!; expect(same(p, l.p), `film ${r}, words alone`).toBeGreaterThan(0.98);
      // the same with one that was trimmed at both ends
      const k = O.find(c.p, c.id)!.item, a = O.trim(c.p, c.id, 'l', k.start + rnd() * k.dur * 0.5), m = O.find(a, c.id)!.item, b = O.trim(a, c.id, 'r', m.start + m.dur * (0.5 + rnd() * 0.5)), u = O.uncombine(b, c.id)!.p;
      expect(duration(u), `film ${r}, trimmed and taken apart`).toBeCloseTo(duration(b), 5); expect(same(b, u), `film ${r}, trimmed and taken apart`).toBeGreaterThan(0.98);
    }
  });
  test('trimming a clip leaves the rest of the film as it was', () => {
    for (let r = 1; r <= 60; r++) {
      seed = r; const p = { ...film(false), layers: [], audio: [] }, i = p.main[Math.floor(rnd() * 4)], side = rnd() < 0.5 ? 'l' as const : 'r' as const, cut = i.start + i.dur * (0.2 + rnd() * 0.6), q = O.trim(p, i.id, side, cut), gone = duration(p) - duration(q);
      const from = side === 'l' ? i.start : cut; expect(gone).toBeCloseTo(side === 'l' ? cut - i.start : i.start + i.dur - cut, 5);
      for (let t = 0.0137; t < duration(q); t += 0.1) expect(seen(q, t), `film ${r} at ${t}`).toEqual(seen(p, t < from ? t : t + gone));
    }
  });
});
