import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { clusters, lastUnits, normalizeMalayalam, VIRAMA } from '../../src/ml/script';
import { encodeCluster, fromLegacyText, legacyCodesOf, looksLikeLegacyText, readLegacyText, toLegacyText, codesToPua, puaOf } from '../../src/ml/legacy';
import { MalayalamModel } from '../../src/ml/manglish';
import { importFont } from '../../src/ml/sfnt';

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

describe('the delete key', () => {
  const less = (s: string) => s.slice(0, -lastUnits(s) || undefined);
  test('takes a whole emoji, family, flag or number in a box', () => {
    for (const e of ['👍', '👍🏿', '👨‍👩‍👧', '🇮🇳', '❤️', '1️⃣', '🏴󠁧󠁢󠁥󠁮󠁧󠁿', '👩🏿‍❤️‍💋‍👨🏿']) expect(less('നന്ദി ' + e), e).toBe('നന്ദി ');
    expect(less('🇮🇳🇮🇳🇮🇳')).toBe('🇮🇳🇮🇳');
  });
  test('takes Malayalam signs one by one, and nothing where nothing is', () => {
    const seen = ['കൊള്ളാം']; while (seen.at(-1)) seen.push(less(seen.at(-1)!));
    expect(seen).toEqual(['കൊള്ളാം', 'കൊള്ളാ', 'കൊള്ള', 'കൊള്', 'കൊള', 'കൊ', 'ക', '']);
    expect(less('a\n')).toBe('a'); expect(less('café')).toBe('caf');
    expect(''.slice(0, Math.max(0, 0 - lastUnits('')))).toBe('');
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
  const list = MalayalamModel.parse(readFileSync(new URL('../../public/data/ml-words.txt', import.meta.url), 'utf8'));
  test('recognises FML', () => {
    for (const s of ['aebmfw', 'tIcfw FsâtIcfw', 'Fsâ hoSv', 'hnhmlw', 'kzmKXw', 'HmWmiwkIÄ 2026', '“AhÄ hoSv”… 😀', 'D\u00ADv C{X\\mÄ', 'aqhm\u00ADnâ\nhmgIÄ'])
      expect(looksLikeLegacyText(s, list), s).toBe(true);
    // many signs tell it also where the word list cannot be had
    expect(looksLikeLegacyText('C¶s¯ Gähpw ]pXnb hmÀ¯IÄ')).toBe(true);
  });
  test('knows nearly every single word, and every two words', () => {
    const code = [...list.words.keys()].filter((w, i) => w.length > 2 && i % 23 === 0).map((w) => toLegacyText(w)).filter((s) => !/[\u0D00-\u0D7F]/.test(s));
    expect(code.length).toBeGreaterThan(1500);
    expect(code.filter((s) => looksLikeLegacyText(s, list)).length / code.length).toBeGreaterThan(0.95);
    const often = 'ചില ഓരോ ഇവർ ആരാ കടം വില കവി കഥാ ജലം ഇതി ലാൽ എന്റെ ഒരു അമ്മ വീട്'.split(' '); expect(often.filter((w) => !looksLikeLegacyText(toLegacyText(w), list))).toEqual([]); // though they have few letters
    expect(code.filter((s, i) => !looksLikeLegacyText(`${s} ${code[(i * 7 + 1) % code.length]}`, list))).toEqual([]);
  });
  test('is done at once with long texts that have no blanks', () => {
    for (const s of ['a', 'a.', 'a@', 'A-', '[', '1']) { const long = s.repeat(60000 / s.length); expect(looksLikeLegacyText(long, list), s).toBe(false); expect(readLegacyText(long, list).length, s).toBeGreaterThan(9999); }
  });
  test('is not misled by links and English words among it, and leaves them as they are', () => {
    for (const [code, ml] of [
      ['Fsâ YouTube Nm\\Â k_vkvss{I_v sN¿pI', 'എന്റെ YouTube ചാനൽ സബ്സ്ക്രൈബ് ചെയ്യുക'], ['Fsâ hoSv onam.programme@example.org', 'എന്റെ വീട് onam.programme@example.org'], ['Fsâ Nm\\Â @kerala_vlogs @amma', 'എന്റെ ചാനൽ @kerala_vlogs @amma'],
      ['IqSpXÂ hnhc§Ä¡v www.example.org', 'കൂടുതൽ വിവരങ്ങൾക്ക് www.example.org'], ['Fsâ Nm\\Â https://example.org/onam/2026 ImWpI', 'എന്റെ ചാനൽ https://example.org/onam/2026 കാണുക'],
      ['tIcfw #kerala #reels', 'കേരളം #kerala #reels'], ['Fsâ Nm\\Â youtube.com/keralam', 'എന്റെ ചാനൽ youtube.com/keralam'], ['[Verse 2] Fsâ tIcfw', '[Verse 2] എന്റെ കേരളം'], ['Fsâ hoSv Up to 50% off: Buy 1 Get 1 Free', 'എന്റെ വീട് Up to 50% off: Buy 1 Get 1 Free'],
      ['\\½psS \\mSv Happy New Year and love to all in Kerala', 'നമ്മുടെ നാട് Happy New Year and love to all in Kerala'], ['IqSpXÂ hnhc§Ä¡v Date: 14.09.2026 10th standard', 'കൂടുതൽ വിവരങ്ങൾക്ക് Date: 14.09.2026 10th standard'],
      // short words of the code are none of them
      ['Cu IY tI«t¸mÄ Cu a\\kv \\ndªp', 'ഈ കഥ കേട്ടപ്പോൾ ഈ മനസ് നിറഞ്ഞു'], ['B hoSv Hcp In.ao. AIse 10mw \\nebnÂ', 'ആ വീട് ഒരു കി.മീ. അകലെ 10ാം നിലയിൽ'],
      // the dash that only says where a word may be divided goes, others stay
      ['km-ln-Xyw 2020-21 - 5000/- (0495-271234)', 'സാഹിത്യം 2020-21 - 5000/- (0495-271234)'],
      // words of the code that only look like short English ones, also beside English
      ['aWn¨n{X¯mgv do dneokv', 'മണിച്ചിത്രത്താഴ് റീ റിലീസ്'], ['hoW hnPb³', 'വീണ വിജയൻ'], ['Fsâ ]pXnb doÂ ImWpI', 'എന്റെ പുതിയ റീൽ കാണുക'], ['Miss You A½, Ft¸mgpw HmÀ¡pw', 'Miss You അമ്മ, എപ്പോഴും ഓർക്കും'],
      // initials: those of a Malayalam name are code, those of an English one are not
      ['Music: F. BÀ. dÒm³ kwKoXw', 'Music: എ. ആർ. റഹ്മാൻ സംഗീതം'], ['_Ôs¸SpI Contact: Rajesh K. 9847012345', 'ബന്ധപ്പെടുക Contact: Rajesh K. 9847012345'],
      ['_Ôs¸SpI Contact: Rajesh C. 9847012345', 'ബന്ധപ്പെടുക Contact: Rajesh C. 9847012345'], ['_Ôs¸SpI Contact: Joseph C. George', 'ബന്ധപ്പെടുക Contact: Joseph C. George'], ['kwhn[m\\w Joseph K. hÀ¤okv', 'സംവിധാനം Joseph K. വർഗ്ഗീസ്'],
      ['Fsâ \\mSv How do you do', 'എന്റെ നാട് How do you do'], ['Fsâ Nm\\Â Happy 10k family', 'എന്റെ ചാനൽ Happy 10k family'],
      // short forms with dots and a slash, and links that have no other sign than their ending
      ['tbmKyX: _n.Fkv.kn/Fw.Fkv.kn', 'യോഗ്യത: ബി.എസ്.സി/എം.എസ്.സി'], ['thKX 100 In.ao/aWn¡qÀ', 'വേഗത 100 കി.മീ/മണിക്കൂർ'], ['sI.inÂ] ]mSp¶p', 'കെ.ശിൽപ പാടുന്നു'], ['Fsâ t]Pv linktr.ee/anu_vlogs', 'എന്റെ പേജ് linktr.ee/anu_vlogs'],
      // an amount keeps its unit
      ['kvIqfnÂ \\n¶v 5 km Zqcw, 3km AIse', 'സ്കൂളിൽ നിന്ന് 5 km ദൂരം, 3km അകലെ'], ['AXnthK 5G tkh\\w', 'അതിവേഗ 5G സേവനം'], [']pXnb 4K Snhn (3D)', 'പുതിയ 4K ടിവി (3D)'], ['\\ofw 10 cm am{Xw', 'നീളം 10 cm മാത്രം'], ['cmhnse 10 am apXÂ', 'രാവിലെ 10 am മുതൽ'], ['Fsâ hoUntbm 1080p, 10k BfpIÄ, 5 Km', 'എന്റെ വീഡിയോ 1080p, 10k ആളുകൾ, 5 Km'], ['tkmfmÀ 5 kW', 'സോളാർ 5 kW'], ['Fsâ hoSv “4K” 5 km… 10k😀 (3D)', 'എന്റെ വീട് “4K” 5 km… 10k😀 (3D)'],
      // but only what is one: the code's own signs are no marks
      ['XSn Ipdbv¡m³ 5 amÀ¤§Ä', 'തടി കുറയ്ക്കാൻ 5 മാർഗ്ഗങ്ങൾ'], ['at\\mlcamb 10 Km\\§Ä', 'മനോഹരമായ 10 ഗാനങ്ങൾ'], ['B¸nÄ 120\nam§ 80\nap´ncn 100', 'ആപ്പിൾ 120\nമാങ്ങ 80\nമുന്തിരി 100'],
      // grades, blood groups, sizes, teams, degrees
      ['SSLC ^pÄ A+ t\\Snb Ip«nIÄ', 'SSLC ഫുൾ A+ നേടിയ കുട്ടികൾ'], ['B+ càw Bhiyapïv, O-ve, “AB+”', 'B+ രക്തം ആവശ്യമുണ്ട്, O-ve, “AB+”'], ['NqSv 40°C IS¶p', 'ചൂട് 40°C കടന്നു'], ['A4 t]¸À, hnäman³ B12, U-19 T20', 'A4 പേപ്പർ, വിറ്റാമിൻ B12, U-19 T20'], ['24×7 tkh\\w, No.5', '24×7 സേവനം, No.5'],
      // [ and ] are letters of the code
      ['CXn\\mbn [mcmfw cq] sNehmbn', 'ഇതിനായി ധാരാളം രൂപ ചെലവായി'],
    ]) { expect(looksLikeLegacyText(code, list), code).toBe(true); expect(readLegacyText(code, list)).toBe(ml); }
    // but no word of the code itself is taken for one of them
    const words = [...list.words.keys()].map((w) => toLegacyText(w)).filter((s) => !/[\u0D00-\u0D7F]/.test(s) && fromLegacyText(s) !== s);
    expect(words.length).toBeGreaterThan(40000); expect(words.filter((s) => readLegacyText(s, list) !== fromLegacyText(s))).toEqual([]);
    for (const before of ['5 ', '5', '2026\n']) expect(words.filter((s) => readLegacyText(before + s, list) !== before + fromLegacyText(s)), before).toEqual([]); // no unit behind a number
    expect(words.filter((s) => readLegacyText(`Happy ${s}`, list) !== `Happy ${fromLegacyText(s)}`)).toEqual(['he', 'the', 'then']); // these are English there
  });
  test('leaves English, Manglish and other languages alone', () => {
    const lines = `Hello world|ente keralam|Café crème à la carte|Größe|100% [new]|മലയാളം|C# (2024)|the|The|then|the end|In the end|and then|Then and now
      the wedding|the best day of the year|we are the family|at the end of the day|the then chief minister|on the way|to the moon|Be the change|in the rain
      Ben|Jan|Joe|Temporary Ban|sdk|xml|koa|Imap|Sense|achieve|Add ½ cup sugar and bake at 180°C|1½ cups|38 °C|10° north|9.9312° N, 76.2673° E|x² + y² = z²|100 m²|H²O
      £5|£5.99|¥500|50¢|© 2026 Nuhman|Nike®|§ 5 (2)|± 5|Nº 5|3ª feira|Mon · Tue · Wed|Kochi · Kerala|¡Hola!|¿Cómo estás?|«Bonjour»|It´s me|rock ´n´ roll
      my_id|@my_tv|@kerala_vlogs_|#save_the_date|IMG_20240101_123456.jpg|https://youtu.be/a_b-C`.split(/\||\n\s*/).concat('don`t', '[Verse 1: Eminem]', '{{name}}', '`npm install`', '__init__', 'C:\\Users\\Anu\\Videos', '\\o/', '^o^', 'T_T', '-- | --', 'Kochi | Kerala');
    expect(lines.filter((s) => looksLikeLegacyText(s, list))).toEqual([]);
    expect(lines.filter((s) => looksLikeLegacyText(s))).toEqual([]);
  });
});

describe('which kind of font a file is', () => {
  /** A bare font with these characters. `wide` gives the width of each; those in `empty` have nothing to draw. */
  const font = (chars: number[], wide: (c: number) => number, name = 'Plain', empty: number[] = []) => {
    const n = chars.length + 1, u16 = (l: number[]) => { const b = new Uint8Array(l.length * 2), v = new DataView(b.buffer); l.forEach((x, i) => v.setUint16(i * 2, x & 0xffff)); return b; };
    const head = new Uint8Array(54); new DataView(head.buffer).setUint16(18, 1000);
    const hhea = new Uint8Array(36); new DataView(hhea.buffer).setUint16(34, n);
    const hmtx = u16([500, 0, ...chars.flatMap((c) => [wide(c), 0])]), maxp = new Uint8Array(32); new DataView(maxp.buffer).setUint16(4, n);
    // one square for every character
    const box = u16([1, 0, 0, 400, 400, 3, 0]), glyph = new Uint8Array(32); glyph.set(box); glyph.set([1, 1, 1, 1], 14); const pts = new DataView(glyph.buffer); [0, 400, 0, -400].forEach((d, i) => pts.setInt16(18 + i * 2, d));
    const glyf = new Uint8Array(32 * n), ends = [0, 0]; for (const c of chars) { const a = ends.at(-1)!; if (!empty.includes(c)) glyf.set(glyph, a); ends.push(a + (empty.includes(c) ? 0 : 32)); }
    const loca = u16(ends.map((x) => x / 2));
    const s = [...chars].sort((a, b) => a - b), seg = s.length + 1, cmap = u16([0, 1, 3, 1, 0, 12, 4, 16 + seg * 8, 0, seg * 2, 0, 0, 0, ...s, 0xffff, 0, ...s, 0xffff, ...s.map((c) => chars.indexOf(c) + 1 - c), 1, ...Array(seg).fill(0)]);
    const label = u16([...name].map((x) => x.charCodeAt(0))), names = new Uint8Array(18 + label.length); names.set(u16([0, 1, 18, 3, 1, 0x409, 1, label.length, 0])); names.set(label, 18);
    const os2 = new Uint8Array(96); new DataView(os2.buffer).setUint16(4, 400);
    const tables: [string, Uint8Array][] = [['OS/2', os2], ['cmap', cmap], ['glyf', glyf], ['head', head], ['hhea', hhea], ['hmtx', hmtx], ['loca', loca], ['maxp', maxp], ['name', names]];
    let at = 12 + tables.length * 16; const out = new Uint8Array(at + tables.reduce((k, [, t]) => k + ((t.length + 3) & ~3), 0)), v = new DataView(out.buffer);
    v.setUint32(0, 0x00010000); v.setUint16(4, tables.length);
    tables.forEach(([tag, t], i) => { const o = 12 + i * 16; [...tag].forEach((x, k) => { out[o + k] = x.charCodeAt(0); }); v.setUint32(o + 8, at); v.setUint32(o + 12, t.length); out.set(t, at); at += (t.length + 3) & ~3; });
    return out;
  };
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i), base = new Map([[0xe9, 0x65], [0xe8, 0x65], [0xe1, 0x61], [0xe0, 0x61], [0xf1, 0x6e], [0xf3, 0x6f], [0xfc, 0x75], [0xe7, 0x63]]);
  const any = (c: number) => 300 + ((c * 7919) % 500);

  test('an ordinary English font stays one, also with mathematical signs in it', () => {
    const f = importFont(font([...range(0x21, 0x7e), ...range(0xa1, 0xff), 0x2260, 0x221e, 0x2202, ...legacyCodesOf('mlb').filter((c) => c > 0xff)], (c) => any(base.get(c) ?? c)), 'Arial.ttf');
    expect([f.enc, f.unsure, f.can.includes('latin')]).toEqual(['unicode', false, true]);
  });
  test('fonts with Malayalam in place of other letters are told apart', () => {
    expect(importFont(font([...range(0x21, 0x7e), ...range(0xa1, 0xff)], any, 'Nila', [0x2d, 0xad]), 'nila.ttf').enc).toBe('ml');
    expect(importFont(font(legacyCodesOf('ml'), any, 'FML-TTKarthika'), 'FMLKAR.TTF').enc).toBe('ml');
    expect(importFont(font(legacyCodesOf('mlb'), any), 'MLBH0NTT.TTF').enc).toBe('mlb');
  });
});
