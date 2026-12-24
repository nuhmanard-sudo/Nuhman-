import { afterEach, describe, expect, it } from 'vitest';
import { newAdjust, newAudio, newFx, newMedia, newSticker, newText, type AnyItem } from '@/engine/model';
import { lang } from '@/ui/i18n';
import { liftRow, spoken } from '@/ui/timeline';

describe('carrying a clip to another place', () => {
  const across = Array.from({ length: 361 }, (_, x) => x); // a finger that goes from one edge of a small phone to the other
  it('goes through every place from the first to the last, however many clips there are', () => {
    for (const n of [1, 2, 5, 13, 14, 20, 30, 60, 150]) expect([...new Set(across.map((x) => liftRow(n, x, 360).index))], `${n} clips`).toEqual(Array.from({ length: n }, (_, k) => k));
  });
  it('puts it where the finger is, and shows the end of the row that the finger goes to', () => {
    for (const n of [5, 14, 60]) {
      for (const x of across) { const { tile, x0, index } = liftRow(n, x, 360), left = x0 + index * tile; if (x > x0 && x < x0 + n * tile) expect(x >= left - 1e-6 && x <= left + tile + 1e-6, `${n} clips, finger at ${x}`).toBe(true); }
      const a = liftRow(n, 0, 360), b = liftRow(n, 360, 360);
      expect(a.x0, `${n} clips`).toBeGreaterThanOrEqual(11.99); expect(b.x0 + n * b.tile, `${n} clips`).toBeLessThanOrEqual(348.01);
    }
  });
});

describe('what somebody hears who does not see the timeline', () => {
  afterEach(() => { lang.value = 'en'; });
  const say = (l: 'en' | 'ml', i: AnyItem, main = false) => { lang.value = l; return spoken(i, main); };
  it('says of every item what it is, where it begins and how long it is, in both languages', () => {
    const text = newText('Happy\nOnam', 1, 3), clip = newMedia('scene:sunset', 2.5, { start: 65 });
    expect(say('en', text)).toBe('Text: Happy Onam, from 00:01, 3.0 seconds');
    expect(say('ml', text)).toBe('എഴുത്ത്: Happy Onam, 00:01 മുതൽ 3.0 സെക്കൻഡ്');
    expect(say('en', clip, true)).toBe('Sunset sea, from 01:05, 2.5 seconds');
    expect(say('ml', clip, true)).toBe('സൂര്യാസ്തമയം, 01:05 മുതൽ 2.5 സെക്കൻഡ്');
    expect(say('en', newAudio('own', 'song.mp3', 4, 12.34))).toBe('Sound: song.mp3, from 00:04, 12.3 seconds');
  });
  it('says what has been done to it, which others see from the small signs', () => {
    const clip = newMedia('color:#ff0000', 4, { speed: 2, anim: { in: { id: 'c-fade', dur: 0.5 } }, fx: [{ id: 'glitch', amt: 1, speed: 1 }] });
    expect(say('en', clip, true)).toBe('Colour, from 00:00, 4.0 seconds, Speed 2×, Animation, Effects');
    expect(say('ml', clip, true)).toBe('നിറം, 00:00 മുതൽ 4.0 സെക്കൻഡ്, വേഗം 2×, ആനിമേഷൻ, ഇഫക്റ്റ്');
    expect(say('en', newAudio('sfx:pop', 'Pop', 1, 2, { muted: true }))).toMatch(/, Muted$/);
  });
  it('says what kind it is where there is no name, and says it once', () => {
    expect(say('en', newMedia('own', 5), true)).toBe('Photo, from 00:00, 5.0 seconds');
    expect(say('en', newMedia('color:#ff0000', 2))).toBe('Overlay: Colour, from 00:00, 2.0 seconds');
    expect(say('en', newText('', 1, 3))).toBe('Text, from 00:01, 3.0 seconds');
    expect(say('en', newAdjust(0, 2))).toBe('Adjust, from 00:00, 2.0 seconds');
    expect(say('en', newAdjust(0, 2, { filter: { id: 'vivid', amt: 1 } }))).toBe('Adjust: Vivid, from 00:00, 2.0 seconds');
    for (const i of [newMedia('own', 1), newText('', 0, 1), newSticker('', 0, 1), newFx('glitch', 0, 1), newAdjust(0, 1), newAudio('own', '', 0, 1)]) expect(say('ml', i), i.kind).not.toMatch(/[a-z]/i);
  });
});
