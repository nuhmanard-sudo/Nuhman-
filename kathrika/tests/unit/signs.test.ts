import { describe, expect, it } from 'vitest';
import { newAdjust, newAudio, newFx, newMedia, newSticker, newText } from '@/engine/model';
import { signsOf, waves } from '@/ui/signs';

const names = (i: Parameters<typeof signsOf>[0]) => signsOf(i).map((s) => s.n);

describe('what a layer says about itself on the timeline', () => {
  it('nothing, as long as nothing was done to it', () => {
    for (const i of [newText('a', 0, 2), newSticker('heart', 0, 2), newMedia('x', 2), newFx('glitch', 0, 2), newAdjust(0, 2), newAudio('sfx:pop', 'Pop', 0, 1)]) expect(names(i)).toEqual([]);
  });
  it('animations, highlight, word looks and keyframes of a text', () => {
    const i = newText('a b', 0, 2, { anim: { in: { id: 't-pop-in', dur: 0.5 } }, karaoke: { c: '#fff', mode: 'fill' }, marks: [{ a: 0, b: 1, c: '#f00' }], kf: { x: [{ t: 0, v: 0 }] } });
    expect(names(i)).toEqual(['anim', 'hilite', 'words', 'keyon']);
    expect(waves(i)).toBe(false);
    expect(waves({ ...i, anim: { loop: { id: 'tl-wave', dur: 1 } } })).toBe(true);
  });
  it('is quiet again once an animation was taken away', () => expect(names(newText('a', 0, 2, { anim: {}, marks: [], blend: 'normal', kf: { x: [] } }))).toEqual([]));
  it('speed in numbers, looks and shapes of a clip', () => {
    const s = signsOf(newMedia('x', 2, { speed: 1.5, fx: [{ id: 'glitch', amt: 1, speed: 1 }], filter: { id: 'vivid', amt: 1 }, blend: 'screen', steady: 2 }));
    expect(s.map((x) => x.n)).toEqual(['speed', 'fx', 'filter', 'blend', 'steady']);
    expect(s[0].v).toBe('1.5×');
  });
  it('says once what kind of layer it is', () => {
    expect(names(newAdjust(0, 2, { filter: { id: 'vivid', amt: 1 } }))).toEqual([]);
    expect(names(newAdjust(0, 2, { filter: { id: 'vivid', amt: 1 }, adj: { con: 10 } as never }))).toEqual(['adjust']);
  });
  it('voice and muting of a sound', () => expect(names(newAudio('sfx:pop', 'Pop', 0, 1, { voice: 'robot', muted: true, denoise: 40 }))).toEqual(['mute', 'voice', 'denoise']));
});
