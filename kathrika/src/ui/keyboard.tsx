/** Malayalam keyboard. Vowel keys turn into signs after a consonant, and common conjuncts are one tap away. */
import { useSignal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { isConsonant, VIRAMA } from '@/ml/script';
import { haptic } from '@/platform';
import { Icon } from './icons';
import { t } from './i18n';
import { complete, loadWords, words } from './malayalam';
import { stays, Strip } from './widgets';

const VOWELS: [string, string][] = [['അ', ''], ['ആ', 'ാ'], ['ഇ', 'ി'], ['ഈ', 'ീ'], ['ഉ', 'ു'], ['ഊ', 'ൂ'], ['എ', 'െ'], ['ഏ', 'േ'], ['ഐ', 'ൈ'], ['ഒ', 'ൊ'], ['ഓ', 'ോ']];
const VOWELS2: [string, string][] = [['ഔ', 'ൗ'], ['ഋ', 'ൃ']];
const MAIN = ['ക ഗ ങ ച ജ ഞ ട ഡ ണ്', 'ത ദ ന പ ബ മ യ ര ല വ', 'ശ ഷ സ ഹ ള ഴ റ ം'];
const MORE = ['ഖ ഘ ൿ ഛ ഝ ക്ഷ ഠ ഢ ൺ ഃ', 'ഥ ധ ന്റ ഫ ഭ മ്പ ജ്ഞ ശ്ര ല്ല ൎ', '₹ — “ ” … ഽ • ’'];
const NUM = ['1 2 3 4 5 6 7 8 9 0', '@ # ₹ % & - + ( ) /', '* " \' : ; ! ? = _ …', '[ ] { } < > | ~ ° ·'];
const JOIN: Record<string, string> = {
  ക: 'ക്ക ങ്ക ക്ഷ ക്ത ക്ര', ഗ: 'ഗ്ഗ ഗ്ര ഗ്ന', ങ: 'ങ്ങ ങ്ക', ച: 'ച്ച ഞ്ച ച്ഛ', ജ: 'ജ്ജ ജ്ഞ ഞ്ജ', ഞ: 'ഞ്ഞ ഞ്ച', ട: 'ട്ട ണ്ട ഷ്ട', ഡ: 'ഡ്ഡ ണ്ഡ', ണ: 'ണ്ണ ണ്ട ൺ', ത: 'ത്ത ന്ത ത്ര ത്യ സ്ത ത്മ', ദ: 'ദ്ദ ന്ദ ദ്ധ ദ്യ ദ്ര', ധ: 'ദ്ധ ന്ധ', ന: 'ന്ന ന്ത ന്റ ൻ ന്ദ ന്മ', പ: 'പ്പ മ്പ പ്ര', ബ: 'ബ്ബ ബ്ര', മ: 'മ്മ മ്പ', യ: 'യ്യ യ്ക്ക', ര: 'ർ ര്യ', ല: 'ല്ല ൽ ല്പ', വ: 'വ്വ വ്യ', ശ: 'ശ്ശ ശ്ര ശ്വ', ഷ: 'ഷ്ട ഷ്ണ ക്ഷ', സ: 'സ്സ സ്ഥ സ്ത സ്റ്റ സ്വ', ഹ: 'ഹ്മ ഹ്യ', ള: 'ള്ള ൾ', റ: 'റ്റ ന്റ',
};
const SIGN = /[\u0D3E-\u0D44\u0D46-\u0D48\u0D4A-\u0D4C\u0D57]$/;

/** `type` replaces the last `cut` characters before the caret with `s`, `word` does so with a whole word and a space, `back` deletes the last one. */
export function MalayalamKeys({ before, type, word: take, back, enter }: { before: string; type(s: string, cut?: number): void; word(s: string, cut: number): void; back(): void; enter(): void }) {
  const page = useSignal<'main' | 'more' | 'num'>('main'), rep = useRef(() => {}), box = useRef<HTMLDivElement>(null);
  useEffect(() => { void loadWords(); return () => rep.current(); }, []);
  void words.value;
  const last = before.slice(-1), after = isConsonant(last), sign = SIGN.test(before);
  const word = /[\u0D00-\u0D7F\u200C\u200D]+$/.exec(before)?.[0] ?? '';
  const hit = (f: () => void) => (e: PointerEvent) => { e.preventDefault(); haptic(5); f(); };
  const letter = (s: string) => { type(s); if (page.peek() === 'more') page.value = 'main'; };
  const vowel = ([v, s]: [string, string]) => { if (s && after) type(s); else if (s && sign) type(s, 1); else type(v); if (page.peek() === 'more') page.value = 'main'; };
  const hold = (e: PointerEvent) => { e.preventDefault(); haptic(5); back(); rep.current(); const again = () => { back(); const w = setTimeout(again, 55); rep.current = () => clearTimeout(w); }; rep.current = stays(380, again); };
  const free = () => rep.current();
  const key = (s: string, cls = '') => <button type="button" key={s} class={`k ${cls}`} onPointerDown={hit(() => letter(s))}>{s}</button>;
  const v = (x: [string, string]) => <button type="button" key={x[0]} class="k v" onPointerDown={hit(() => vowel(x))}>{x[1] && (after || sign) ? '◌' + x[1] : x[0]}</button>;
  // a letter wider than its key is drawn smaller: ഐ and ജ്ഞ on most phones, more of them on a narrow one or where all letters are set large
  useLayoutEffect(() => {
    const keys = [...box.current!.querySelectorAll<HTMLElement>('.k')], fit = () => {
      for (const e of keys) e.style.removeProperty('--f');
      const wide = keys.filter((e) => e.scrollWidth > e.clientWidth).map((e) => [e, (e.clientWidth - 1) / e.scrollWidth] as const);
      for (const [e, f] of wide) e.style.setProperty('--f', `${f}`);
    }, size = new ResizeObserver(fit); // this calls it at once, and again when the phone is turned
    size.observe(box.current!); return () => size.disconnect();
  }, [page.value, after || sign]);
  const joins = after ? (JOIN[last] ?? '').split(' ').filter(Boolean) : [], list = complete(word, 6), rows = page.value === 'num' ? NUM : page.value === 'more' ? MORE : MAIN;
  return (
    <div class="kbd" ref={box} onContextMenu={(e) => e.preventDefault()}>
      <Strip class="kb-s">
        {joins.map((j) => <button type="button" key={'j' + j} class="j" onPointerDown={(e) => e.preventDefault()} onClick={() => { haptic(5); type(j, 1); }}>{j}</button>)}
        {list.map((w) => <button type="button" key={w} onPointerDown={(e) => e.preventDefault()} onClick={() => { haptic(5); take(w, word.length); }}>{w}</button>)}
      </Strip>
      {page.value !== 'num' && <div class="kr">{page.value === 'more' ? <>{VOWELS2.map(v)}{VOWELS.slice(0, 8).map(v)}</> : VOWELS.map(v)}</div>}
      {rows.map((r, n) => (
        <div class="kr" key={n}>
          {n === rows.length - 1 && page.value !== 'num' && <button type="button" class={`k fn ${page.value === 'more' ? 'on' : ''}`} aria-label={t(page.value === 'more' ? 'key_letters' : 'key_more')} onPointerDown={hit(() => { page.value = page.value === 'more' ? 'main' : 'more'; })}>{page.value === 'more' ? 'കഗ' : 'ഖഘ'}</button>}
          {r.split(' ').map((s) => (s === 'ണ്' ? <>{key('ണ')}{key(VIRAMA, 'vi')}</> : key(s)))}
          {n === rows.length - 1 && <button type="button" class="k fn bk" aria-label={t('delete')} onPointerDown={hold} onPointerUp={free} onPointerLeave={free} onPointerCancel={free}><Icon n="bksp" s={21} /></button>}
        </div>
      ))}
      <div class="kr">
        <button type="button" class="k fn w2" aria-label={t(page.value === 'num' ? 'key_letters' : 'key_num')} onPointerDown={hit(() => { page.value = page.value === 'num' ? 'main' : 'num'; })}>{page.value === 'num' ? 'കഖ' : '123'}</button>
        {key('ൻ')}{key('ർ')}
        <button type="button" class="k sp" aria-label={t('space')} onPointerDown={hit(() => type(' '))} />
        {key('ൽ')}{key('ൾ')}{key('.')}
        <button type="button" class="k fn w2" aria-label={t('key_line')} onPointerDown={hit(enter)}>⏎</button>
      </div>
    </div>
  );
}
