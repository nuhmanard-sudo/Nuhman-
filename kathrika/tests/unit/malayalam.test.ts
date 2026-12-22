import { describe, expect, test } from 'vitest';
import { clusters, normalizeMalayalam, VIRAMA } from '../../src/ml/script';
import { encodeCluster, fromLegacyText, looksLikeLegacyText, toLegacyText, codesToPua, puaOf } from '../../src/ml/legacy';

const CONS = 'കഖഗഘങചഛജഝഞടഠഡഢണതഥദധനപഫബഭമയരറലളഴവശഷസഹ'.split('');
const SIGNS = ['', 'ാ', 'ി', 'ീ', 'ു', 'ൂ', 'ൃ', 'െ', 'േ', 'ൈ', 'ൊ', 'ോ', 'ൌ', 'ൗ', 'ം', 'ഃ', VIRAMA, 'ു' + VIRAMA];

describe('clusters', () => {
  test('keeps syllables whole', () => {
    expect(clusters('മലയാളം')).toEqual(['മ', 'ല', 'യാ', 'ളം']);
    expect(clusters('സ്ത്രീ')).toEqual(['സ്ത്രീ']);
    expect(clusters('എന്റെ')).toEqual(['എ', 'ന്റെ']);
    expect(clusters('അതു്')).toEqual(['അ', 'തു്']);
    expect(clusters('ഹായ് 👨‍👩‍👧 hi')).toEqual(['ഹാ', 'യ്', ' ', '👨‍👩‍👧', ' ', 'h', 'i']);
  });
  test('loses nothing', () => {
    const s = 'കേരളത്തിലെ ഒരു പ്രധാനപ്പെട്ട നഗരമാണ് കൊച്ചി. 2024-ൽ, Kochi!\nഅടുത്ത വരി';
    expect(clusters(s).join('')).toBe(s);
  });
});

describe('Unicode to FML', () => {
  test('matches the output of established converters', () => {
    expect(toLegacyText('ഇന്നത്തെ ഏറ്റവും പുതിയ വാർത്തകൾ')).toBe('C¶s¯ Gähpw ]pXnb hmÀ¯IÄ');
    expect(toLegacyText('മലയാളം')).toBe('aebmfw');
    expect(toLegacyText('എന്റെ')).toBe('Fsâ');
  });
  test('reorders pre-base signs and ്ര', () => {
    const cases: Record<string, string> = {
      'കെ': 'sI', 'കേ': 'tI', 'കൈ': 'ssI', 'കൊ': 'sIm', 'കോ': 'tIm', 'കൌ': 'sIu', 'കൗ': 'Iu', 'ക്ര': '{I', 'ക്രൈ': 'ss{I', 'ക്രോ': 't{Im',
      'സ്ത്രീ': 'kv{Xo', 'ന്ത്ര': '{´', 'ത്ര്യ': '{Xy', 'സ്വ': 'kz', 'വ്വ': 'Æ', 'ക്യ': 'Iy', 'ക്ഷ്മ': '£va', 'സ്ഥലം': 'Øew', 'അത്': 'AXv', 'അതു്': 'AXpv',
    };
    for (const [u, f] of Object.entries(cases)) expect(toLegacyText(u), u).toBe(f);
  });
  test('independent vowels and chillu', () => {
    expect(toLegacyText('ഐ ഈ ഊ ഓ ഔ')).toBe('sF Cu Du Hm Hu');
    expect(toLegacyText('കാർ ൿ ൻ ൽ ൾ ൺ')).toBe('ImÀ Iv ³ Â Ä ¬');
  });
  test('ണ്ട differs between FML and ML-TT', () => {
    expect(toLegacyText('ഉണ്ട്', 'fml')).toBe('Dïv');
    expect(toLegacyText('ഉണ്ട്', 'mltt')).toBe('D\u00ADv');
  });
  test('ZWNJ blocks a conjunct, keyboard variants of the same word agree', () => {
    expect(toLegacyText('ക്\u200Cക')).toBe('IvI');
    expect(normalizeMalayalam('അവന്\u200D')).toBe('അവൻ');
    expect(toLegacyText('അവന്\u200Dറെ')).toBe(toLegacyText('അവന്റെ'));
    expect(toLegacyText('അവൻ്റെ')).toBe(toLegacyText('അവന്റെ'));
  });
});

describe('round trips', () => {
  test('every consonant, sign and two-letter conjunct', () => {
    for (const enc of ['fml', 'mltt', 'mlb'] as const) {
      const bad: string[] = [];
      for (const a of CONS) {
        const words = SIGNS.map((s) => a + s);
        for (const b of CONS) for (const s of SIGNS) words.push(a + VIRAMA + b + s);
        words.push(`${a}്രൈ`, `${a}്യോ`, `${a}്വെ`, `${a}്ര്യ`);
        for (const w of words) if (fromLegacyText(toLegacyText(w, enc), enc === 'mlb' ? 'mlb' : 'ml') !== w) bad.push(w);
      }
      expect(bad, enc).toEqual([]);
    }
  });
  test('running text', () => {
    const t = 'കേരളത്തിലെ ഒരു പ്രധാനപ്പെട്ട നഗരമാണ് കൊച്ചി. സ്വാതന്ത്ര്യം, ദൃശ്യം, ഐശ്വര്യം, ഊഞ്ഞാൽ - ഔഷധം 220';
    for (const enc of ['fml', 'mltt'] as const) expect(fromLegacyText(toLegacyText(t, enc))).toBe(t);
  });
});

describe('font-aware encoding', () => {
  test('uses only glyphs the font has', () => {
    const fml = { enc: 'ml' as const, has: (c: number) => c !== 0xad && c < 0xf0 && (c < 0xe6 || c === 0xef) && c !== 0x7c && c !== 0x7d };
    const mltt = { enc: 'ml' as const, has: (c: number) => c !== 0xef };
    expect(encodeCluster('ണ്ട', fml)).toEqual([0xef]);
    expect(encodeCluster('ണ്ട', mltt)).toEqual([0xad]);
    expect(encodeCluster('ക്യു', fml)).toEqual([0x49, 0x79, 0x70]);
    expect(encodeCluster('ക്യു', mltt)).toEqual([0x49, 0x7c]);
    // a font without a conjunct spells it out
    const bare = { enc: 'ml' as const, has: (c: number) => c < 0x7f };
    expect(encodeCluster('ക്ക', bare)).toEqual([0x49, 0x76, 0x49]);
  });
  test('hands Latin letters, emoji and $ to the companion font', () => {
    const f = { enc: 'ml' as const, has: () => true };
    for (const c of ['A', 'z', '$', '@', '👍', '&']) expect(encodeCluster(c, f), c).toBeNull();
    expect(encodeCluster('5', f)).toEqual([0x35]);
    expect(encodeCluster('A', { enc: 'mlb', has: () => true })).toEqual([0x41]);
  });
  test('private-use mapping is one to one', () => {
    expect(codesToPua([0x49, 0xad])).toBe('\uE049\uE0AD');
    const all = [0x21, 0xff, 0x2dd, 0x2022, 0x2122, 0xfb01, 0xfb02].map(puaOf);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('detecting pasted FML code', () => {
  const words = new Set(['മലയാളം', 'കേരളം']);
  test('recognises FML', () => {
    expect(looksLikeLegacyText('C¶s¯ Gähpw ]pXnb hmÀ¯IÄ')).toBe(true);
    expect(looksLikeLegacyText('aebmfw', (w) => words.has(w))).toBe(true);
  });
  test('leaves English, Manglish and other languages alone', () => {
    for (const s of ['Hello world', 'ente keralam', 'Café crème à la carte', 'Größe', '100% [new]', 'മലയാളം', 'C# (2024)'])
      expect(looksLikeLegacyText(s, (w) => words.has(w)), s).toBe(false);
  });
});
