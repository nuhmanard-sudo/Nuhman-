import { beforeAll, describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { keptIn, MalayalamModel, manglishToMalayalam, suggest, type Kept } from '../../src/ml/manglish';

let model: MalayalamModel;
beforeAll(() => { model = MalayalamModel.parse(readFileSync(new URL('../../public/data/ml-words.txt', import.meta.url), 'utf8')); });

/** How people really type, including inconsistent doubling and long vowels. */
const TYPED: [string, string][] = [
  ['malayalam', 'മലയാളം'], ['keralam', 'കേരളം'], ['Kerala', 'കേരള'], ['ente', 'എന്റെ'], ['njan', 'ഞാൻ'], ['ningal', 'നിങ്ങൾ'], ['nammude', 'നമ്മുടെ'],
  ['amma', 'അമ്മ'], ['achan', 'അച്ഛൻ'], ['snehам'.replace('ам', 'am'), 'സ്നേഹം'], ['adipoli', 'അടിപൊളി'], ['nandi', 'നന്ദി'], ['namaskaram', 'നമസ്കാരം'],
  ['swagatham', 'സ്വാഗതം'], ['onam', 'ഓണം'], ['vishu', 'വിഷു'], ['mazha', 'മഴ'], ['puzha', 'പുഴ'], ['kadal', 'കടൽ'], ['veedu', 'വീട്'], ['naadu', 'നാട്'],
  ['jeevitham', 'ജീവിതം'], ['swapnam', 'സ്വപ്നം'], ['hridayam', 'ഹൃദയം'], ['kutty', 'കുട്ടി'], ['kutti', 'കുട്ടി'], ['kuttikal', 'കുട്ടികൾ'],
  ['santhosham', 'സന്തോഷം'], ['sangeetham', 'സംഗീതം'], ['pranayam', 'പ്രണയം'], ['ormakal', 'ഓർമ്മകൾ'], ['yathra', 'യാത്ര'], ['chaya', 'ചായ'],
  ['enikku', 'എനിക്ക്'], ['ninakku', 'നിനക്ക്'], ['ellam', 'എല്ലാം'], ['undu', 'ഉണ്ട്'], ['illa', 'ഇല്ല'], ['evide', 'എവിടെ'], ['engane', 'എങ്ങനെ'],
  ['innu', 'ഇന്ന്'], ['nale', 'നാളെ'], ['ippol', 'ഇപ്പോൾ'], ['suhruthukkale', 'സുഹൃത്തുക്കളെ'], ['chettan', 'ചേട്ടൻ'], ['chechi', 'ചേച്ചി'],
  ['kaanaam', 'കാണാം'], ['pokam', 'പോകാം'], ['athu', 'അത്'], ['ithu', 'ഇത്'], ['aanu', 'ആണ്'], ['oru', 'ഒരു'], ['kochi', 'കൊച്ചി'], ['thrissur', 'തൃശ്ശൂർ'],
  ['malappuram', 'മലപ്പുറം'], ['kozhikode', 'കോഴിക്കോട്'], ['thiruvananthapuram', 'തിരുവനന്തപുരം'], ['ashamsakal', 'ആശംസകൾ'], ['pirannal', 'പിറന്നാൾ'],
  ['vivaham', 'വിവാഹം'], ['cinema', 'സിനിമ'], ['paattu', 'പാട്ട്'], ['video', 'വീഡിയോ'], ['biriyani', 'ബിരിയാണി'], ['manassu', 'മനസ്സ്'],
];

describe('Manglish typing', () => {
  test('first suggestion is right for everyday words', () => {
    const miss = TYPED.filter(([t, m]) => suggest(t, model, 1)[0] !== m).map(([t, m]) => `${t} -> ${suggest(t, model, 3).join(' ')} (want ${m})`);
    console.error(`top-1: ${TYPED.length - miss.length}/${TYPED.length}\n${miss.join('\n')}`);
    expect(miss.length / TYPED.length).toBeLessThan(0.12);
  });
  test('the right word is nearly always within the five offered', () => {
    const miss = TYPED.filter(([t, m]) => !suggest(t, model, 5).includes(m)).map(([t]) => t);
    console.error('not in top 5:', miss);
    expect(miss.length / TYPED.length).toBeLessThan(0.04);
  });
  test('sentences keep numbers, punctuation and Malayalam', () => {
    const s = manglishToMalayalam('ente keralam, 2024! മഴ', model);
    expect(s).toBe('എന്റെ കേരളം, 2024! മഴ');
  });
  test('fast enough to run on each key press', () => {
    const t0 = performance.now();
    for (let i = 0; i < 40; i++) suggest('thiruvananthapuram', model, 5);
    const ms = (performance.now() - t0) / 40;
    console.error('ms per long word', ms.toFixed(2));
    expect(ms).toBeLessThan(60);
  });
});

describe('English words among typed ones', () => {
  /** A field: `|` is the caret of the text it opens with. A key adds letters, `<` deletes, `paste` puts something in. Gives the English words that would turn into Malayalam. */
  const field = (open: string) => {
    let v = open.replace('|', ''), c = open.includes('|') ? open.indexOf('|') : v.length, kept: Kept = [[0, v.length]];
    const to = (now: string, at: number, pasted?: boolean) => { kept = keptIn(kept, v, now, at, pasted); v = now; c = at; };
    const me = {
      key: (s: string) => { to(v.slice(0, c) + s + v.slice(c), c + s.length); return me; },
      type: (s: string) => { for (const k of s) if (k === '<') to(v.slice(0, c - 1) + v.slice(c), c - 1); else me.key(k); return me; },
      paste: (s: string) => { to(v.slice(0, c) + s + v.slice(c), c + s.length, true); return me; },
      go: (at: number) => { c = at; return me; },
      typed: () => [...v.matchAll(/[A-Za-z]+/g)].filter((m) => !kept.some(([a, b]) => a < m.index + m[0].length && b > m.index)).map((m) => m[0]),
    };
    return me;
  };
  test('what was there before stays, whatever is typed behind, before or into it', () => {
    expect(field('Happy Onam').type(' 2026').typed()).toEqual([]);
    expect(field('Happy Onam!').type('<').typed()).toEqual([]);
    expect(field('Happy Onem').type('<<am').typed()).toEqual([]);
    expect(field('Happy| Onam').type(' new').typed()).toEqual(['new']);
    expect(field('|Onam').type('nalla ').typed()).toEqual(['nalla']);
    expect(field('Happy Onam').type(' ente').go(3).type('<<x').typed()).toEqual(['ente']);
  });
  test('what is pasted stays, also when the keyboard hands it over like something typed', () => {
    expect(field('').paste('www.youtube.com').typed()).toEqual([]);
    expect(field('ente ').paste('John').type(' oru').typed()).toEqual(['oru']);
    expect(field('').key('www.youtube.com').typed()).toEqual([]);
    expect(field('').key('നമസ്കാരം Kochi').typed()).toEqual([]);
  });
  test('words that are typed become Malayalam, also one that already stands there in English', () => {
    expect(field('').type('ente keralam').typed()).toEqual(['ente', 'keralam']);
    expect(field('amma').type(' amma ').typed()).toEqual(['amma']);
    expect(field('a|a').type('a ').typed()).toEqual([]);
    expect(field('Onam').type('<<<<ente').typed()).toEqual(['ente']);
    expect(field('').key('njan ').key('varum ').typed()).toEqual(['njan', 'varum']); // drawn over the keys, a word at a time
  });
});
