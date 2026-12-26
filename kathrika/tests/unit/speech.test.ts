import { signal } from '@preact/signals';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newAudio, newMedia, newProject, type Project } from '@/engine/model';
import { linesOf, pieces, RATE, spread, to16k, unstuck, wordsOf } from '@/engine/recognise/hear';
import { bytesOf, modelFor, MODELS } from '@/engine/recognise/models';

const tone = (hz: number, sr: number, secs: number, amp = 0.5) => Int16Array.from({ length: sr * secs }, (_, i) => Math.round(Math.sin((2 * Math.PI * hz * i) / sr) * amp * 32767));
/** How strong a tone of `hz` is in what was made. */
const strength = (x: Float32Array, hz: number) => { let re = 0, im = 0; for (let i = 0; i < x.length; i++) { re += x[i] * Math.cos((2 * Math.PI * hz * i) / RATE); im += x[i] * Math.sin((2 * Math.PI * hz * i) / RATE); } return (2 * Math.hypot(re, im)) / x.length; };

describe('sound for a speech model', () => {
  it('keeps what is spoken, at 16,000 samples a second', () => {
    for (const sr of [48000, 24000, 44100, 16000]) {
      const x = to16k([tone(1000, sr, 1)], sr, 0, 1);
      expect(x.length, `${sr}`).toBe(RATE); expect(strength(x.subarray(200, 15800), 1000), `${sr}`).toBeCloseTo(0.5, 1);
    }
  });
  it('leaves out what is too high for that rate, which would come back as noise', () => {
    const x = to16k([tone(11000, 48000, 1)], 48000, 0, 1);
    expect(Math.max(...x.subarray(200, 15800).map(Math.abs))).toBeLessThan(0.02);
    expect(strength(to16k([tone(3000, 48000, 1)], 48000, 0, 1).subarray(200, 15800), 3000)).toBeGreaterThan(0.45);
  });
  it('takes the stretch that was asked for, both sides as one, and as loud as they were', () => {
    const l = tone(500, 48000, 3), quiet = new Int16Array(l.length), x = to16k([l, quiet], 48000, 1, 2.5, 2);
    expect(x.length).toBe(RATE * 1.5); expect(strength(x.subarray(200, x.length - 200), 500)).toBeCloseTo(0.5, 1);
    expect(to16k([l], 48000, 2.9, 9).length).toBeLessThanOrEqual(RATE * 0.11);
  });
});

describe('where the speech is cut', () => {
  const STEP = 0.02, db = (secs: [number, number][]) => Float32Array.from(secs.flatMap(([n, v]) => Array.from({ length: Math.round(n / STEP) }, (_, i) => v + ((i * 7) % 5) * 0.2)));
  it('at the pauses', () => {
    const l = pieces(db([[0.6, -70], [2, -20], [1, -70], [3, -18], [0.8, -70]]), STEP);
    expect(l.length).toBe(2); expect(l[0][0]).toBeCloseTo(0.5, 0); expect(l[0][1]).toBeCloseTo(2.7, 0); expect(l[1][0]).toBeCloseTo(3.5, 0); expect(l[1][1]).toBeCloseTo(6.7, 0);
  });
  it('and where somebody talks on, at the quietest moment, never longer than asked', () => {
    const l = pieces(db([[0.5, -70], [6, -20], [0.1, -34], [9, -20], [0.5, -70]]), STEP, 8);
    expect(l.every(([a, b]) => b - a <= 8.01)).toBe(true); expect(l.length).toBeGreaterThanOrEqual(2);
    expect(l[0][1]).toBeGreaterThan(6.4); expect(l[0][1]).toBeLessThan(6.8); // the little dip after six and a half seconds
    expect(l.at(-1)![1]).toBeCloseTo(16.2, 0);
  });
  it('nowhere when nothing is said', () => { expect(pieces(db([[5, -80]]), STEP)).toEqual([]); });
  it('nor in a tone or a hum, which is equally loud all the way', () => {
    expect(pieces(db([[6, -20]]), STEP)).toEqual([]);
    // a fan: never quite the same, but nothing stands out
    expect(pieces(Float32Array.from({ length: 1500 }, (_, i) => -31 + 0.6 * Math.sin(i * 1.7) + 0.5 * Math.sin(i / 9)), STEP)).toEqual([]);
    // somebody talking over that fan is heard
    const talk = Float32Array.from({ length: 1500 }, (_, i) => (i >= 400 && i < 900 && i % 14 < 9 ? -14 : -31 + 0.6 * Math.sin(i * 1.7)));
    expect(pieces(talk, STEP).length).toBeGreaterThan(0);
  });
  it('around the few words in a clip that is silent otherwise, or only hisses', () => {
    for (const quiet of [-90, -77]) {
      const l = pieces(db([[20, quiet], [4, -20], [36, quiet]]), STEP);
      expect(l.length, `${quiet}`).toBe(1); expect(l[0][0], `${quiet}`).toBeCloseTo(19.9, 1); expect(l[0][1], `${quiet}`).toBeCloseTo(24.1, 1);
    }
    const hour = pieces(db([[1800, -90], [5, -24], [1795, -90]]), STEP);
    expect(hour.length).toBe(1); expect(hour[0][0]).toBeCloseTo(1799.9, 1); expect(hour[0][1]).toBeCloseTo(1805.1, 1);
  });
  it('but not in a quiet room in which nothing is said', () => {
    // a hiss that is a little louder for a while: nothing stands out of it
    expect(pieces(db([[57, -64], [3, -61.5]]), STEP)).toEqual([]);
    // a room that is never quite still, and something is put down in it twice: only that is listened to
    const room = Float32Array.from({ length: 3000 }, (_, i) => ((i >= 600 && i < 610) || (i >= 2000 && i < 2010) ? -58 : -67.5 + 4.5 * Math.sin(i / 58)));
    expect(pieces(room, STEP).reduce((n, [a, b]) => n + b - a, 0)).toBeLessThan(1);
  });
});

describe('words and lines', () => {
  it('pieces of words become words with their times', () => {
    const w = wordsOf(['▁എ', 'ന്റെ', '▁കേര', 'ളം', ',', '▁സു', 'ന്ദ', 'രം', '.'], [0.4, 0.6, 1.0, 1.3, 1.5, 2.2, 2.4, 2.6, 2.9], [0.9, 0.8, 0.99, 0.4, 0.9, 1, 1, 1, 1], 3.2);
    expect(w.map((x) => x.text)).toEqual(['എന്റെ', 'കേരളം,', 'സുന്ദരം.']);
    expect(w.map((x) => [x.from, x.to])).toEqual([[0.4, 1.0], [1.0, 2.2], [2.2, 3.2]]); expect(w.map((x) => x.sure)).toEqual([0.8, 0.4, 1]);
  });
  it('text without times is spread by its length', () => {
    const w = spread('ഒരു നല്ല ദിവസം', 2, 5);
    expect(w.map((x) => x.text)).toEqual(['ഒരു', 'നല്ല', 'ദിവസം']); expect(w[0].from).toBe(2); expect(w.at(-1)!.to).toBeCloseTo(5); expect(w[2].to - w[2].from).toBeGreaterThan(w[0].to - w[0].from);
    expect(spread('  ', 0, 1)).toEqual([]);
  });
  it('what somebody says three times stays, with all that follows', () => {
    for (const said of ['പറക്കാൻ വിമാനത്തെ അനുവദിക്കും അനുവദിക്കും അനുവദിക്കും കൂടാതെ ഓരോ വർഷവും', 'വേണ്ട വേണ്ട വേണ്ട', 'no no no, we go now', 'j f j j j', 'ഹഹഹ', '']) expect(unstuck(said)).toBe(said);
  });
  it('a round that the model got stuck in is taken down to one', () => {
    // as the small model wrote them for a beat, for hummed notes and for a ringing phone, until it had no room left
    expect(unstuck(`${'ഉം '.repeat(51)}ഉ`)).toBe('ഉം');
    expect(unstuck(`വീവനാ${' രീതിയിലാ'.repeat(7)}`)).toBe('വീവനാ രീതിയിലാ');
    expect(unstuck(`we have${' a nine'.repeat(11)}`)).toBe('we have a nine');
    expect(unstuck(`so we need${' to be able'.repeat(17)} to be`)).toBe('so we need to be able');
    expect(unstuck(`n${'air'.repeat(103)}`)).toBe('nair');
    expect(unstuck(`ഇന്ന് ${'അനുവദിക്കും'.repeat(12)}`)).toBe('ഇന്ന് അനുവദിക്കും'); // a whole word that goes round inside one endless word
    // Where the model ended by itself, six turns are asked for: what people say four times stays, what the model wrote for hummed notes does not
    expect(unstuck('she said no no no no', 6)).toBe('she said no no no no');
    expect(unstuck('ഹലോ ഹലോ ഹലോ ഹലോ', 6)).toBe('ഹലോ ഹലോ ഹലോ ഹലോ');
    expect(unstuck(`${'ഇങ്ങനെ '.repeat(15)}`.trim(), 6)).toBe('ഇങ്ങനെ');
    expect(unstuck(`we have${' a nine'.repeat(9)}`, 6)).toBe('we have a nine');
    expect(unstuck('palapa palapa palapa palapa palapa palapa palapa', 6)).toBe('palapa');
    expect(unstuck(`${'ശിം'.repeat(34)}ശി`)).toBe('ശിം');
    expect(unstuck(`${'പാപ്'.repeat(51)}പ\uFFFD`)).toBe('പാപ്');
    expect(unstuck('ഇന്ന് നല്ല നേരേ നേരേ നേരേ നേരേ')).toBe('ഇന്ന് നല്ല നേരേ');
    // and in the middle of somebody's sentence about Hong Kong, in one of 400 test recordings
    expect(unstuck(`ഹോങ്ഗോങ് ദ്വീപ് ഹോങ്ഗോ${'ങ്'.repeat(170)}`)).toBe('ഹോങ്ഗോങ് ദ്വീപ് ഹോങ്ഗോങ്');
  });
  it('lines are short, break at pauses and after a sentence, and stay until the next one', () => {
    const word = (text: string, from: number, to: number) => ({ text, from, to, sure: 1 });
    const l = linesOf([word('ഇന്ന്', 0, 0.4), word('നല്ല', 0.4, 0.8), word('ദിവസമാണ്.', 0.8, 1.5), word('നമുക്ക്', 1.6, 2), word('പോകാം', 2, 2.5), word('പിന്നെ', 4, 4.4), word('കാണാം', 4.4, 5)], 30);
    expect(l.map((c) => c.text)).toEqual(['ഇന്ന് നല്ല ദിവസമാണ്.', 'നമുക്ക് പോകാം', 'പിന്നെ കാണാം']);
    expect(l.map((c) => [c.start, c.end])).toEqual([[0, 1.6], [1.6, 3.5], [4, 6]]);
    const long = linesOf(Array.from({ length: 12 }, (_, i) => word('വാക്കുകൾ', i * 0.5, i * 0.5 + 0.45)), 20);
    // the word has four letters as people count them, of eight signs: four of it fit into a line of twenty
    expect(long.length).toBe(3); expect(long.every((c) => c.text.split(' ').length === 4)).toBe(true);
  });
});

describe('the models', () => {
  it('are fetched from one place, by a fixed version, with the sum of every file', () => {
    for (const m of Object.values(MODELS)) {
      expect(m.from).toMatch(/^https:\/\/huggingface\.co\/[\w.-]+\/[\w.-]+\/resolve\/[0-9a-f]{40}\/([\w-]+\/)*$/);
      for (const f of m.files) { expect(f.sha256).toMatch(/^[0-9a-f]{64}$/); expect(f.bytes).toBeGreaterThan(1000); }
    }
    expect(Math.round(bytesOf(MODELS.koyal) / 1e6)).toBe(201); expect(Math.round(bytesOf(MODELS.shruti) / 1e6)).toBe(53);
    expect([modelFor('ml'), modelFor('ml-small'), modelFor('en')]).toEqual(['koyal', 'shruti', 'shruti']);
  });
});

describe('captions from speech', () => {
  afterEach(() => { vi.doUnmock('@/platform'); vi.doUnmock('@/ui/state'); vi.restoreAllMocks(); });
  it('fetch no model for a film in which nothing can be heard that may be speech', async () => {
    const fetched = vi.fn(async () => { throw new Error('no internet in here'); }), say = vi.fn(), project = signal<Project | null>(null);
    vi.doMock('@/platform', async (real) => ({ ...(await real<object>()), fetchFile: fetched, stayAwake: () => () => {} }));
    vi.doMock('@/ui/state', () => ({ project, say, thePlayer: () => null, lit() {} }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { captionsFromSpeech } = await import('@/ui/speech'), { assets } = await import('@/engine/media/assets');
    const file = (id: string, kind: 'image' | 'video') => [id, { id, kind, name: id, mime: '', size: 0, w: 1920, h: 1080, dur: 6, audio: kind === 'video', created: 0 }] as const;
    assets.value = new Map([file('photo', 'image'), file('clip', 'video')]);
    const audio = [newAudio('music:x', 'music', 0, 6)];
    for (const main of [newMedia('photo', 6), newMedia('clip', 6, { muted: true }), newMedia('clip', 6, { vol: 0 })]) {
      project.value = newProject({ main: [main], audio }); say.mockClear();
      expect(await captionsFromSpeech('ml')).toBe(false);
      expect(say.mock.calls).toEqual([['cap_silent']]);
    }
    expect(fetched).not.toHaveBeenCalled();
    // where somebody may be heard it is
    project.value = newProject({ main: [newMedia('clip', 6)], audio });
    await captionsFromSpeech('ml');
    expect(fetched).toHaveBeenCalledTimes(1);
  });
});
