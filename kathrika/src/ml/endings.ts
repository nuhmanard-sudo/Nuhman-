/**
 * Malayalam words carry their endings with them: വീട്, വീടിന്റെ, വീട്ടിൽ, വീട്ടിലാണ്. The list of words has only the most frequent of
 * these forms. So this file knows the usual endings, and a word counts as known when the list has the one that it is made of.
 */

type Words = Pick<ReadonlyMap<string, number>, 'get' | 'has'>;
/** Endings as they stand in a word, with what may have stood there without them, how much less common (ln) the word is with them, and whether its last letter is doubled before them (or must not be). */
type Ends = Map<string, [last: string, less: number, twice?: boolean][]>;
/** "ാണ് ാവും:6": two endings, the second one a rare one. */
const each = (ends: string, f: (end: string, less: number) => void) => { for (const x of ends.split(' ')) if (x) { const [end, less = '4'] = x.split(':'); f(end, +less); } };
const put = (to: Ends, end: string, last: string, less = 4, twice?: boolean) => { const l = to.get(end) ?? []; if (!l.some(([x]) => x === last)) to.set(end, [...l, [last, less, twice]]); };

/** What is said of somebody or something: വീടാണ്, വീടുണ്ടോ, വീടല്ല. */
const SAID = 'ാണ് ാണോ ാണല്ലോ ാണല്ലേ ാണെന്ന് ായി ായോ ായ ായില്ല ായില്ലേ ായിരുന്നു ായിരുന്നോ ായപ്പോൾ ായത് ായാൽ ായാലും:6 ായും:6 ായുള്ള:6 ാ:6 ാവും:6 ാകും:6 ാക്കി:6 െന്ന് െന്നും:6 െന്ന:6 െങ്കിൽ:6 െങ്കിലും:6 ോ:6 ുണ്ട് ുണ്ടോ ുണ്ടായിരുന്നു:6 ുള്ള ില്ല ില്ലേ ില്ലാതെ:6 ല്ല ല്ലേ';
/** The cases of people and of what ends in a vowel (മോളുടെ, ചായയിൽ), and those of things (വീടിന്റെ). */
const PEOPLE = 'ും ുടെ െ ോട് ോടെ:6 ാൽ:6 ിൽ ിലെ', THINGS = 'ും ിന്റെ ിന് ിനെ ിനോട്:6 ോടെ:6 ിൽ ിലെ';
/** The letter that comes back when a word goes on that has ended without a vowel. */
const WAKES: Record<string, string> = { 'ൻ': 'ന', 'ൺ': 'ണ', 'ൽ': 'ല', 'ൾ': 'ള', 'ം': 'മ', 'ത്': 'ത', 'ക്': 'ക' };
/** What doubles it: a word that is one short syllable (കൺ, കണ്ണിൽ; ബിൽ, ബില്ലിൽ; ജിം, ജിമ്മിൽ), English ones in ിക് (ക്ലിനിക്, ക്ലിനിക്കിൽ, but അരിക്, അരികിൽ), and names in ജിത് and ശരത് (അജിത്, അജിത്തിന്റെ, but അമൃത്, അമൃതിന്റെ). */
export const TWICE = /^(?:(?:[ക-ഹ]്)*[ക-ഹ][ിുെൊ]?|[അഇഉഎഒ])[ൻൺൽൾം]$|(?:[^ര]|്ര)ിക്$|(?:ജി|ശര)ത്$/;
/** What a word ends in, what stands there instead before an ending, and the endings. With `true` everything that is `SAID` may follow as well. (ം stays മ in names and in English words: റഹീമിന്റെ, ടീമിൽ.) */
const JOINTS: [last: string, joint: string, ends: string, said?: true][] = [
  ['ം', 'മ', THINGS, true], ['ം', 'വ', 'ും'], ['ം', 'ത്ത', `${THINGS} െ ോട്:6 ാൽ:6 േക്ക് ്`], ['ം', '', 'ങ്ങൾ'],
  ['ൻ', 'ന', 'ും െ ോട് ോടെ:6 ിൽ ിലെ ്റെ ്', true], ['ൻ', '', 'ന്മാർ'],
  ['ൾ', 'ള', `ാൽ ${PEOPLE} ിന്റെ ിന് ിനെ ുകൾ`, true], ['ൾ', '', 'ൾക്ക് ൾക്കിടയിൽ:6'],
  ['ർ', 'ര', PEOPLE, true], ['ർ', 'റ', `${THINGS} ുടെ െ ോട് ുകൾ`, true], ['ർ', '', 'ർക്ക് ർക്കിടയിൽ:6 ർമാർ'],
  ['ൽ', 'ല', `${THINGS} ുകൾ െ േക്ക് ൂടെ`, true], ['ൽ', '', 'ൽനിന്ന്'],
  ['ൺ', 'ണ', `${THINGS} ുകൾ`, true],
  ['്', '', `${THINGS} ുകൾ േക്ക്`, true],
  ['ു', 'ുവ', THINGS, true], ['ു', '', 'ുക്കൾ'],
  ['', 'യ', PEOPLE, true], ['', '', 'ക്ക് യ്ക്ക് കൾ മാർ'], ['െ', '', 'േക്ക്'],
  ...Object.entries(WAKES).map(([last, c]): [string, string, string, true] => [last, `${c}്${c}`, `${THINGS} ുകൾ`, true]),
];
/** Behind a case there may be another ending (വീട്ടിൽ, വീട്ടിലാണ്), behind what is said of it none, nor behind a word written with the half vowel that is heard at its end (അവള്). */
const CASES: Ends = new Map(), ALL: Ends = new Map();
for (const [last, joint, ends, said] of JOINTS) {
  const c = WAKES[last], twice = joint === `${c}്${c}` || (joint === c || last === '്' ? false : undefined);
  each(ends, (e, less) => { put(CASES, joint + e, last, less, twice); put(ALL, joint + e, last, less, twice); });
  if (said) each(SAID, (e, less) => put(ALL, joint + e, last, less, twice));
}
const HALF = /^.്$/;
for (const [last, joint] of ['ൾള', 'ർറ', 'ൽല', 'ൺണ']) put(ALL, `${joint}്`, last);

/** The forms of a verb. Each of them shows that there are the others too: what is, will be and shall be by one of the three most frequent, what has been by its shortest (വന്നു, പാടി, പോയി). */
const VERBS: Ends = new Map();
each('ുന്നു ുന്നത് ുന്നുണ്ട് ുന്നുണ്ടോ ുന്നില്ല ുന്നില്ലേ ുന്ന ുമ്പോൾ ും ുമോ ുമല്ലോ ില്ല ില്ലേ ുക ൂ ാം ാമോ ാൻ ാതെ ാത്ത ാത്തത് ാറുണ്ട് ുകയാണ് ുകയായിരുന്നു ുവാൻ ുന്നവർ ുന്നയാൾ ുന്നതാണ് ുമെന്ന് ുന്നെന്ന് ില്ലെന്ന് ണം ണോ ണ്ട േണ്ട ട്ടെ ല്ലേ രുത്', (e) => { for (const by of ['ുന്നു', 'ുക', 'ാൻ']) if (by !== e) put(VERBS, e, by); });
each('ോ ില്ല ില്ലേ ല്ലോ ത് ിട്ട് ിട്ടും ിട്ടുണ്ട് ിട്ടുണ്ടോ ിട്ടില്ല ിട്ടില്ലേ ിരുന്നു പ്പോൾ ാൽ ാലും െങ്കിൽ െങ്കിലും െന്ന് െന്ന വർ താണ്', (e) => { put(VERBS, e, 'ു'); put(VERBS, `ിയ${e}`, 'ി'); put(VERBS, `യ${e}`, 'യി'); });
put(VERBS, 'ിയ', 'ി'); put(VERBS, 'യാൾ', 'ു');
const LONGEST = Math.max(...[...ALL.keys(), ...VERBS.keys()].map((e) => e.length));

const some = (words: Words, stem: string, ends: string[]) => ends.some((e) => words.has(stem + e));
const SHOWS = ['ും', 'െ', 'ുടെ', 'ിന്റെ', 'ിൽ', 'ുകൾ'];
/** People (നാട്ടുകാർ, ചേട്ടന്മാർ, ഗായകർ, വന്നവർ, മനുഷ്യർ, but not കുമാർ) and places (തിരൂർ) go on with ര, as do those that are a ൻ when they are alone. */
const SOFT = /(?:.കാ|.[^്ാ]ക|(?:^|[^ക])ുമാ|[^ു]മാ|(.)്\1വ|യ(?:്ത)?വ|.പേ|.[^ക]ൂ|.ര|്[ഞഥധയ]|ിത|നായ|പ്പു)$/;
/** Whether a word in ർ goes on with ര (അവരുടെ) or with റ (കാറിന്റെ): what the list has of it shows it, and what is not to be seen there is mostly an English word. */
const wakes = (words: Words, stem: string, joint: string): boolean => {
  const soft = SOFT.test(stem) || words.has(`${stem}ൻ`) || some(words, `${stem}ര`, SHOWS), hard = some(words, `${stem}റ`, SHOWS);
  return joint === 'ര' ? soft : hard || !soft;
};
/** Endings of things. They do not follow a word that is a place already (കാട്ടിൽ), only the few things in ിൽ (വാതിൽ), of which the list has some of these. Nor do they follow "and" (വീടും, വീടുമില്ല). */
const HELD = /^[ലമ](?:ിന്റെ|ിന്|ിനെ|ിനോട്|ോടെ|ിൽ|ിലെ|ുകൾ)$/;
/** Endings that somebody or something has, but not what has been done: മേരിയുടെ, but not മാറിയുടെ. That മാറി is a verb is seen when the list has മാറിയ and one of മാറുന്നു, മാറുക, മാറാൻ. */
const HAD = /^(?:യ(?:ുടെ|െ|ോട്|ിൽ|ിലെ)|യ?്?ക്ക്|കൾ|മാർ)$/;
/** Whether a word that ends in `last` behind the `stem` can have this ending. */
const fits = (words: Words, stem: string, last: string, end: string): boolean => {
  switch (last) {
    // not ഇവിടെക്ക് but ഇവിടേക്ക്, and nothing behind ഇതേ
    case '': return /[ക-ഹാിീെേൈ]$/.test(stem) && !(end === 'ക്ക്' && stem.endsWith('െ')) && !/^[അഇ]തേ$/.test(stem)
      && !(stem.endsWith('ി') && HAD.test(end) && words.has(`${stem}യ`) && some(words, stem.slice(0, -1), ['ുന്നു', 'ുക', 'ാൻ']));
    // of അത് and നാല് there is only one. And there is a വന്നായിരുന്നു, but no വന്നായാൽ: വന്ന് is a verb, as is seen by വന്ന and വന്നു
    case '്': return end === 'ുകൾ' ? !/^(?:[അഇ]ത|നാല)$/.test(stem) : !/^ായ(?!ി)/.test(end) || !words.has(stem) || !words.has(`${stem}ു`);
    case 'ർ': return end[0] === 'ർ' || wakes(words, stem, end[0]);
    case 'ൽ': return !stem.endsWith('ി') || !HELD.test(end) || some(words, `${stem}ല`, ['ിന്റെ', 'ിൽ', 'ുകൾ']);
    case 'ം': return !stem.endsWith('ു') || !HELD.test(end);
  }
  return true;
};

/** ln of how common a word is: as the list says, or by what it is made of. A word that is not known has none. The few most common ones (എന്ന, ആണ്, ഒരു) stand by themselves, or the list has them with an ending as well. */
export function known(words: Words, w: string, ends = ALL): number | undefined {
  let best = words.get(w);
  if (best !== undefined) return best;
  const by = (f: number | undefined, less: number) => { if (f !== undefined && f < 10.5 && !(best! >= f - less)) best = f - less; };
  for (let k = Math.min(LONGEST, w.length - 1); k > 0; k--) {
    const end = w.slice(-k), stem = w.slice(0, -k);
    for (const [last, less, twice] of ends.get(end) ?? []) if ((twice === undefined || twice === TWICE.test(stem + last)) && fits(words, stem, last, end)) by(ends === ALL && !HALF.test(end) ? known(words, stem + last, CASES) : words.get(stem + last), less);
    if (ends === ALL && stem.length > 2) for (const [last, less] of VERBS.get(end) ?? []) by(words.get(stem + last), less);
  }
  // before another noun ം is left out: മഴക്കാലം, മഴക്കാല യാത്ര
  if (best === undefined && ends === ALL && /[ക-ഹ]$/.test(w)) by(words.get(`${w}ം`), 4);
  return best;
}
