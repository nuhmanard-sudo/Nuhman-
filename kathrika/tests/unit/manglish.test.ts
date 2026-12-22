import { beforeAll, describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { MalayalamModel, manglishToMalayalam, suggest } from '../../src/ml/manglish';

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
