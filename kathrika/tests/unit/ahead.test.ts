import { beforeAll, describe, expect, test } from 'vitest';
import { moments, Pace } from '../../src/engine/ahead';
import { assets } from '../../src/engine/media/assets';
import { newMedia, newProject, newText, shown } from '../../src/engine/model';
import * as O from '../../src/engine/ops';

beforeAll(() => { assets.value = new Map(['v', 'w'].map((id) => [id, { id, kind: 'video' as const, name: id, mime: '', size: 0, w: 1280, h: 720, dur: 20, created: 0 }])); });

describe('what comes on screen next', () => {
  test('every clip, animation and transition is looked at before it is needed', () => {
    let p = O.insertMain(newProject(), [newMedia('v', 3, { id: 'a', trans: { id: 'dissolve', dur: 1 } }), newMedia('w', 4, { id: 'b' })], 0);
    p = O.addLayer(p, newText('കേരളം', 1, 4, { id: 't', anim: { in: { id: 'x', dur: 1 }, out: { id: 'y', dur: 0.5 } } }));
    const l = moments(p), at = (x: number) => l.filter((m) => Math.abs(m.at - x) < 1e-6).map((m) => +m.look.toFixed(3));
    expect(at(0)).toEqual([0.001, 1.5]); // the first clip: its start and its middle
    expect(at(2)).toEqual([2.001, 2.5, 4]); // the second clip begins with the transition
    expect(at(1)).toEqual([1.001, 1.5, 3]); // the words: start, half of the way in, middle
    expect(at(4.5)).toEqual([4.75]); // half of the way out
    expect(l.map((m) => m.at)).toEqual([...l.map((m) => m.at)].sort((a, b) => a - b));
    for (const m of l) expect(m.look).toBeGreaterThanOrEqual(m.at);
    expect(moments(p)).toBe(l); // found once for each version of a project
  });
  test('hidden items are left out, and combined clips are looked into', () => {
    const p = O.insertMain(newProject(), [newMedia('v', 2, { id: 'a' }), newMedia('w', 2, { id: 'b' }), newMedia('v', 2, { id: 'c' })], 0), q = O.combine(p, ['a', 'b', 'c'])!.p;
    const seen = moments(q).map((m) => shown(q, m.look).map((s) => s.m.asset + s.m.id).join());
    expect(new Set(seen).size).toBeGreaterThanOrEqual(3);
    expect(moments(q).some((m) => Math.abs(m.at - 2) < 0.11) && moments(q).some((m) => Math.abs(m.at - 4) < 0.11)).toBe(true);
    expect(moments(O.addLayer(newProject(), newText('x', 0, 2, { off: true })))).toEqual([]);
  });
});

describe('size of the preview while it plays', () => {
  /** Plays for some seconds on a phone that needs `ms` milliseconds for a picture of full size, `fixed` of them whatever the size. */
  const play = (p: Pace, seconds: number, ms: number, fixed = 0) => { const sizes: number[] = []; for (let t = 0; t < seconds * 1000;) { const gap = Math.max(16.7, fixed + (ms - fixed) * p.k * p.k); t += gap; if (p.add(gap)) sizes.push(+p.k.toFixed(2)); } return sizes; };
  test('stays full on a fast phone', () => { const p = new Pace(); expect(play(p, 10, 12)).toEqual([]); expect(p.k).toBe(1); });
  test('gets only as small as a slow phone needs, and never below half', () => { const p = new Pace(); play(p, 6, 60); expect(p.k).toBeCloseTo(0.64); play(p, 20, 200); expect(p.k).toBeCloseTo(0.5, 1); expect(p.k).toBeGreaterThanOrEqual(0.5); });
  test('comes back when the heavy part is over', () => { const p = new Pace(); play(p, 4, 60); expect(p.k).toBeLessThan(0.7); play(p, 10, 10); expect(p.k).toBe(1); });
  test('does not swing to and fro', () => { const p = new Pace(); const s = play(p, 60, 34); expect(s.length).toBeLessThan(10); });
  test('keeps its size where a smaller picture is no faster', () => {
    const p = new Pace(); // a screen with 30 pictures a second
    const s = play(p, 40, 33.4, 33.4);
    expect(p.k).toBe(1); expect(s.length).toBeLessThanOrEqual(3);
  });
  test('goes on getting smaller while the times jump about', () => {
    const p = new Pace(); let k = 0;
    for (let t = 0; t < 6000;) { const gap = 20 + ((k++ * 37) % 11) * 6; t += gap; p.add(gap); } // decoding holds it up now and then
    expect(p.k).toBe(0.5);
  });
  test('time away from the app does not count', () => { const p = new Pace(); for (let i = 0; i < 40; i++) expect(p.add(900)).toBe(false); expect(p.k).toBe(1); });
});
