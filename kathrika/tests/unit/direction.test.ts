import { beforeAll, describe, expect, it, vi } from 'vitest';
import { leftward, levels, visual, wayOf } from '@/engine/text/bidi';
import { pieces, wordsIn } from '@/ml/script';
import { TEXT0, type TextStyle } from '@/engine/model';
import { keepMarks, layoutText, wordsOf, type Layout } from '@/engine/text/layout';

const seen = (s: string, base: 0 | 1) => visual(levels(s, base)).map((i) => s[i]).join('');

describe('which way a line runs', () => {
  it('follows most of its words', () => {
    expect(leftward('السلام عليكم')).toBe(true);
    expect(leftward('שלום עולם')).toBe(true);
    expect(leftward('എന്റെ കേരളം')).toBe(false);
    expect(leftward('تطبيق Kathrika للفيديو')).toBe(true);
    expect(leftward('ഞാൻ ഇന്ന് مكة കണ്ടു')).toBe(false);
  });
  it('is that of the first word when there are as many of both, and open without letters', () => {
    expect(leftward('مرحبا Kerala')).toBe(true);
    expect(leftward('Kerala مرحبا')).toBe(false);
    expect(leftward('2026 !')).toBeUndefined();
    expect([wayOf('مرحبا'), wayOf('നമസ്കാരം'), wayOf('123')]).toEqual(['rtl', 'ltr', 'auto']);
  });
});

describe('the order in which letters stand', () => {
  it('keeps numbers and Latin words readable inside Arabic', () => {
    expect(seen('ابج 123 ده', 1)).toBe('هد 123 جبا');
    expect(seen('ابج Kerala 5 ده', 1)).toBe('هد Kerala 5 جبا');
  });
  it('puts the full stop of an Arabic sentence on its left', () => expect(seen('ابج.', 1)).toBe('.جبا'));
  it('turns only the Arabic words of an English sentence', () => expect(seen('say ابج دهو now', 0)).toBe('say وهد جبا now'));
  it('leaves everything else alone', () => expect(seen('എന്റെ കേരളം (2026)', 0)).toBe('എന്റെ കേരളം (2026)'));
});

describe('what may move on its own', () => {
  const of = (s: string) => pieces(s).map((p) => p.s);
  it('keeps joined Arabic letters together and parts them after letters that never join on', () => {
    expect(of('السلام')).toEqual(['ا', 'لسلا', 'م']);
    expect(of('مستشفيات')).toEqual(['مستشفيا', 'ت']);
    expect(of('ورد')).toEqual(['و', 'ر', 'د']);
    expect(pieces('مستشفيات').map((p) => p.n)).toEqual([7, 1]);
  });
  it('keeps the marks over Arabic letters with them', () => expect(of('بِسْمِ')).toEqual(['بِسْمِ']));
  it('keeps الله whole, for which fonts have a sign of its own', () => {
    expect(pieces('الله')).toEqual([{ s: 'الله', n: 4 }]);
    for (const [s, l] of [['عبدالله', ['عبد', 'الله']], ['بالله', ['بالله']], ['ٱللَّهِ', ['ٱللَّهِ']], ['اللہ', ['اللہ']], ['ماشاءاللہ', ['ما', 'شا', 'ء', 'اللہ']], ['لله', ['لله']], ['اللون', ['ا', 'للو', 'ن']]] as const) expect(of(s)).toEqual(l);
  });
  it('takes Hebrew and Malayalam apart by letters', () => {
    expect(of('שלום')).toEqual(['ש', 'ל', 'ו', 'ם']);
    expect(of('കേരളം')).toEqual(['കേ', 'ര', 'ളം']);
  });
});

it('finds words also where there are no spaces', () => {
  expect(wordsOf('صباح الخير\nGood morning')).toEqual(['صباح', 'الخير', 'Good', 'morning']);
  expect(wordsIn('สวัสดีครับ').length).toBeGreaterThan(1);
  expect(wordsIn('สวัสดีครับ').map((w) => w.s).join('')).toBe('สวัสดีครับ');
  expect(wordsIn('我爱喀拉拉邦。').at(-1)!.s.endsWith('。')).toBe(true);
});

describe('laid-out text', () => {
  // every letter is as wide as it is long in this ruler: 10 for each
  beforeAll(() => {
    vi.stubGlobal('FontFace', class { load() { return new Promise(() => {}); } });
    vi.stubGlobal('document', { baseURI: 'http://x/', fonts: { add() {} }, createElement: () => ({ getContext: () => ({ font: '', measureText: (s: string) => ({ width: [...s].length * 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2, actualBoundingBoxLeft: 0, actualBoundingBoxRight: [...s].length * 10 }) }) }) });
    return () => vi.unstubAllGlobals();
  });
  const lay = (s: string, d: Partial<TextStyle> = {}) => layoutText(s, { ...structuredClone(TEXT0), size: 10, width: 9, spacing: 0, ...d }, 1000, 100);
  /** Left edge of every word, in the order they are counted. */
  const lefts = (L: Layout) => Array.from({ length: L.words }, (_, w) => Math.min(...L.syls.filter((s) => s.word === w).map((s) => s.x)));
  const falls = (l: number[]) => l.every((x, i) => !i || x < l[i - 1]), rises = (l: number[]) => l.every((x, i) => !i || x > l[i - 1]);

  it('counts Arabic words from the right', () => {
    const L = lay('السلام عليكم ورحمة الله');
    expect(L.rtl).toBe(true);
    expect(falls(lefts(L))).toBe(true);
    expect(L.syls.map((s) => s.at)).toEqual([...L.syls.map((s) => s.at)].sort((a, b) => a - b));
    expect(L.letters).toBe(20);
  });
  it('counts Malayalam and English words from the left', () => {
    for (const s of ['എന്റെ കേരളം എത്ര സുന്ദരം', 'peace be upon you']) { const L = lay(s); expect(L.rtl).toBe(false); expect(rises(lefts(L))).toBe(true); expect(rises(L.syls.map((q) => q.x))).toBe(true); }
  });
  it('runs through an English name in an Arabic line from left to right', () => {
    const L = lay('تطبيق Kathrika للفيديو'), name = L.syls.filter((s) => s.word === 1);
    expect(falls(lefts(L))).toBe(true);
    expect(rises(name.map((s) => s.x))).toBe(true);
    expect(name.every((s) => !s.rtl)).toBe(true);
  });
  it('leaves no gaps and no overlaps', () => {
    for (const s of ['مرحبا Kerala كيف الحال؟', 'ഞാൻ ഇന്ന് مكة കണ്ടു', 'في عام (2024) وصل 1,250 زائر']) {
      const L = lay(s), l = [...L.syls].sort((a, b) => a.x - b.x);
      expect(l[0].x).toBeCloseTo(0);
      for (let i = 1; i < l.length; i++) expect([0, 10]).toContain(Math.round(l[i].x - l[i - 1].x - l[i - 1].w));
      expect(l.at(-1)!.x + l.at(-1)!.w).toBeCloseTo(L.w);
    }
  });
  it('gives each line its own way, and obeys when it is told one', () => {
    expect(lay('صباح الخير\nGood morning').lines.map((l) => l.rtl)).toEqual([true, false]);
    expect(falls(lefts(lay('Good morning', { dir: 'rtl' })))).toBe(false); // the words of one language stay in order
    expect(rises(lefts(lay('مرحبا Kerala', { dir: 'ltr' })))).toBe(true);
    expect(falls(lefts(lay('مرحبا Kerala', { dir: 'rtl' })))).toBe(true);
  });
  it('does not pull joined letters apart when there is a gap between letters', () => {
    const L = lay('مستشفيات', { spacing: 0.5 }), l = [...L.syls].sort((a, b) => a.x - b.x);
    for (let i = 1; i < l.length; i++) expect(l[i].x).toBeCloseTo(l[i - 1].x + l[i - 1].w);
  });
  it('keeps looks on their words', () => expect(keepMarks('واحد اثنان', 'واحد ثلاثة اثنان', [{ a: 1, b: 2, c: '#f00' }])).toEqual([{ a: 2, b: 3, c: '#f00' }]));
});
