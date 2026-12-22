import { describe, expect, it } from 'vitest';
import { COLLAGES } from '@/data/collages';
import { transById, clipAnimById } from '@/data';
import { MUSIC } from '@/data/audio/music';
import { BEAT_MUSIC, beatClips, beatRamp, JOINS, makeBeat, type Source } from '@/engine/beat';
import { cellItems, cellsOf, collageOf, layoutsFor, STILL, swapCells, tidy } from '@/engine/collage';
import { duration, newMedia, newProject, newText, speedNow, srcSpan, srcTime, transDur, type MediaItem, type Project } from '@/engine/model';
import { addLayer, insertMain, remove, setCanvas } from '@/engine/ops';

const still = (n: number): Source[] => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, dur: 0, still: true })), grid = (bpm: number, n = 200) => Array.from({ length: n }, (_, k) => (k * 60) / bpm);
const collage = (n: number, over: Partial<Project> = {}) => tidy(newProject({ w: 1080, h: 1350, ...collageOf(Array.from({ length: n }, (_, i) => newMedia('p' + i, 3))), ...over }));

describe('collage', () => {
  it('has a layout for up to nine pictures, none of them reaching outside', () => {
    for (let n = 2; n <= 9; n++) expect(layoutsFor(n).length, String(n)).toBeGreaterThan(3);
    for (const d of COLLAGES) for (const [w, h] of [[1080, 1920], [1920, 1080]]) for (const c of cellsOf(d, w, h, { gap: 2, pad: 2, round: 4 })) {
      const u = 2 / 100 * 1080 - 1e-6;
      expect((c.x + 0.5 - c.frame[0] / 2) * w, d.id).toBeGreaterThanOrEqual(u); expect((c.y + 0.5 - c.frame[1] / 2) * h, d.id).toBeGreaterThanOrEqual(u);
      expect((c.x + 0.5 + c.frame[0] / 2) * w, d.id).toBeLessThanOrEqual(w - u); expect((c.y + 0.5 + c.frame[1] / 2) * h, d.id).toBeLessThanOrEqual(h - u);
    }
  });
  it('leaves the same distance between straight neighbours', () => {
    const [a, b] = cellsOf(layoutsFor(2)[0], 1000, 1000, { gap: 3, pad: 5, round: 0 });
    expect((a.x + 0.5 - a.frame[0] / 2) * 1000).toBeCloseTo(50); expect((b.x + 0.5 + b.frame[0] / 2) * 1000).toBeCloseTo(950);
    expect((b.x - b.frame[0] / 2 - a.x - a.frame[0] / 2) * 1000).toBeCloseTo(30);
  });
  it('takes a layout that fits when a picture goes, and stays put otherwise', () => {
    const p = collage(5), ids = cellItems(p).map((i) => i.id);
    expect(tidy(p)).toBe(p);
    const q = tidy(remove(p, [ids[2]]));
    expect(cellItems(q).map((i) => i.id)).toEqual([ids[0], ids[1], ids[3], ids[4]]);
    expect(cellItems(q).map((i) => i.cell)).toEqual([0, 1, 2, 3]);
    expect(layoutsFor(4).some((d) => d.id === q.collage!.id)).toBe(true);
    const one = tidy(remove(q, ids.slice(1)));
    expect(cellItems(one)[0]).toMatchObject({ id: ids[0], cell: 0, tf: { x: 0, y: 0 } }); expect(cellItems(one)[0].frame![0]).toBeGreaterThan(0.9); expect(one.collage!.id).toBe('a');
    expect(tidy(remove(one, [ids[0]])).collage).toBeUndefined();
  });
  it('swaps two pictures and follows the canvas', () => {
    const p = collage(3), [a, b] = cellItems(p), q = swapCells(p, a.id, b.id);
    expect(cellItems(q)[0].id).toBe(b.id); expect(cellItems(q)[0].tf.x).toBe(a.tf.x);
    const wide = setCanvas(p, 1920, 1080), f = (x: Project) => cellItems(x)[0].frame![0] * x.w;
    expect(f(wide)).not.toBeCloseTo(f(p));
    expect((cellItems(wide)[1].tf.x - cellItems(wide)[0].tf.x - (cellItems(wide)[0].frame![0] + cellItems(wide)[1].frame![0]) / 2) * 1920).toBeCloseTo(0.016 * 1080);
  });
});

describe('photo', () => {
  it('keeps everything for the whole time and nothing moving', () => {
    let p = tidy(insertMain(newProject({ photo: true }), [newMedia('x', STILL)], 0));
    p = tidy(addLayer(p, newText('a', 1, 0.5, { anim: { in: { id: 't-pop-in', dur: 0.3 } }, karaoke: { c: '#fff', mode: 'pop' } })));
    p = tidy(addLayer(p, newText('b', 2, 9)));
    expect(p.layers.map((l) => [l.start, l.dur, l.lane])).toEqual([[0, STILL, 0], [0, STILL, 1]]);
    expect(p.layers.some((l) => 'anim' in l && l.anim)).toBe(false);
    p = tidy(insertMain(p, [newMedia('y', 5)], 1));
    expect(p.main).toHaveLength(1); expect(p.layers).toHaveLength(3); expect(duration(p)).toBe(STILL);
    expect(tidy(p)).toBe(p);
  });
});

describe('speed that goes with the music', () => {
  const near = (c: MediaItem, t: number) => speedNow(c, t);
  it('is slow on the beats, fast in between, and keeps the length of the clip', () => {
    const beats = [0.8, 1.6, 2.4, 3.2], c = newMedia('v', 4, { in: 1, curve: beatRamp(4, beats, 20) });
    for (const b of [0, ...beats]) { expect(near(c, b + 0.02)).toBeLessThan(0.75); expect(near(c, b + 0.8 * 0.74)).toBeGreaterThan(2); }
    expect(c.curve!.every((p, i) => !i || p[0] > c.curve![i - 1][0])).toBe(true); expect(c.curve![0][0]).toBe(0); expect(c.curve!.at(-1)![0]).toBeCloseTo(1, 9);
    expect(srcTime(c, 4)).toBeCloseTo(1 + srcSpan(c), 6);
  });
  it('never asks for more than the video has', () => {
    for (const most of [0.7, 2, 3.5]) { const c = newMedia('v', 4, { curve: beatRamp(4, [1, 2, 3], most) }); expect(srcSpan(c)).toBeLessThan(most * 1.01); expect(srcSpan(c)).toBeGreaterThan(most * 0.95); }
  });
  it('leaves out beats when there are too many to see', () => { expect(beatRamp(30, Array.from({ length: 80 }, (_, i) => i * 0.37), 99).length).toBeLessThan(40); });
});

describe('beat video', () => {
  it('uses transitions, movements and music that exist', () => {
    for (const j of JOINS) { for (const id of j.trans) if (id) expect(transById(id), id).toBeTruthy(); if (j.loop) expect(clipAnimById(j.loop)).toBeTruthy(); }
    for (const id of BEAT_MUSIC) expect(MUSIC.some((m) => m.id === id), id).toBe(true);
  });
  it('changes the picture on a beat, whatever the pace and the joins', () => {
    const beats = grid(124), near = (t: number) => Math.min(...beats.map((b) => Math.abs(b - t)));
    for (const pace of [0, 1, 2, 4]) for (const j of JOINS) for (const src of [still(3), still(12), [{ id: 'v', dur: 21, still: false }, { id: 'w', dur: 3.1, still: false }]]) {
      const p = makeBeat(newProject(), { music: 'music:house', pace, join: j.id, clips: src.map((s) => s.id), seed: 0 }, src, beats, 'x');
      expect(p.main.length, j.id).toBeGreaterThanOrEqual(src.length);
      p.main.forEach((m: MediaItem, i) => { if (i) expect(near(m.start + transDur(p.main[i - 1], m) / 2), `${j.id} ${pace} ${i}`).toBeLessThan(0.002); });
      for (const m of p.main) { const s = src.find((x) => x.id === m.asset)!; if (!s.still) { expect(m.in).toBeGreaterThanOrEqual(0); expect(m.in + m.dur * m.speed).toBeLessThanOrEqual(s.dur + 0.002); } }
      expect(new Set(p.main.map((m) => m.asset)).size).toBe(src.length);
      expect(p.audio[0].dur).toBeCloseTo(duration(p));
    }
  });
  it('is the same for the same plan and different after a shuffle', () => {
    const src = still(8), beats = grid(100), of = (seed: number) => beatClips({ music: 'm', pace: 2, join: 'mix', clips: [], seed }, src, beats).map((m) => m.asset).join();
    expect(of(3)).toBe(of(3)); expect(of(3)).not.toBe(of(4)); expect(of(0).startsWith('p0,p1,p2')).toBe(true);
  });
});
