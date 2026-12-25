/** Text editor: phone keyboard, Malayalam keyboard, Manglish, FML code, looks, fonts, styling, word highlight. */
import { useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { TEXT_PRESETS } from '@/data';
import { TEXT_PRESET_CATS } from '@/data/textPresets';
import { newProject, newText, TEXT0, type Mark, type Paint, type Project, type TextItem, type TextStyle } from '@/engine/model';
import { patch, remove } from '@/engine/ops';
import { hasRtl, wayOf } from '@/engine/text/bidi';
import { fonts, fontVersion, weightsOf, type FontDef } from '@/engine/text/fonts';
import { needsOf, SCRIPTS } from '@/engine/text/scripts';
import { keepMarks, markWords, wordsOf } from '@/engine/text/layout';
import { toLegacyText } from '@/ml/legacy';
import { keptIn, staysEnglish, type Kept } from '@/ml/manglish';
import { isMalayalam, lastUnits } from '@/ml/script';
import { copyText } from '@/platform';
import { captionsOf, lookAlike } from '@/engine/captions';
import { addFontFiles, myFonts } from '../fontstore';
import { Icon } from '../icons';
import { catOf, lang, t } from '../i18n';
import { MalayalamKeys } from '../keyboard';
import { addLang, fontsFor, langOf, missing, tabs, writtenIn, type Tab } from '../langs';
import { Languages } from '../languages';
import { isCode, loadWords, manglish, mayBeCode, pieceOf, readCode, takePaste, takePiece, words, wordsIn } from '../malayalam';
import { alike, busy, edit, panel, prefs, project, say, seal, sel, selected } from '../state';
import { dropLook, keepLook, myLooks } from '../mine';
import { Item, star, starred, used, useShelf } from '../shelf';
import { Thumb } from '../thumbs';
import { Cell, Chips, chooseFiles, ColorRow, IconBtn, Seg, Sheet, Slider, Strip, TileName, Toggle, useHold } from '../widgets';
import { Opacity } from './clip';

type Mode = 'phone' | 'ml' | 'manglish';
const keep = (k: string, v?: string) => { try { if (v) localStorage.setItem('kathrika.' + k, v); return localStorage.getItem('kathrika.' + k); } catch { return null; } };
const setText = (id: string, f: (i: TextItem) => TextItem, tag = '') => edit((p) => alike(patch<TextItem>(p, id, f), id), tag && tag + id);
const textOf = (id: string) => (project.peek()?.layers.find((l) => l.id === id) as TextItem | undefined)?.text;
export const FONT_FILES = '.ttf,.otf,.ttc,.woff,.zip,font/ttf,font/otf,application/x-font-ttf,application/zip,application/octet-stream';

export function TextPanel() {
  const i = selected.value as TextItem | null, tab = useSignal(panel.value?.tab ?? 'kb'), id = useRef(i?.id);
  useEffect(() => () => { const p = project.peek(), l = p?.layers.find((x) => x.id === id.current) as TextItem | undefined; if (l && !l.text.trim()) { edit((q) => remove(q, [l.id])); if (sel.peek() === l.id) sel.value = null; } }, []);
  if (i?.kind !== 'text') return null;
  // the look of all captions: there is no line to write in then, and nothing left to be handed on
  const every = !!i.cap && !!panel.value?.all, all = i.cap && !every && captionsOf(project.value!).length > 1 ? () => { edit((p) => lookAlike(p, i.id)); say('applied_all'); } : undefined;
  return (
    <Sheet title={t(every ? 'cap_style' : 'text')} own={every} tall onAll={all} tabs={<Chips opts={([['kb', t('edit')], ['look', t('presets')], ['font', t('font')], ['style', t('style')], ['words', t('words')], ['hi', t('karaoke')]] as const).filter(([k]) => !every || (k !== 'kb' && k !== 'words'))} value={tab.value} onPick={(v) => { (document.activeElement as HTMLElement | null)?.blur(); tab.value = v; }} />}>
      {tab.value === 'kb' && <Writer key={i.id} text={i.text} now={() => textOf(i.id)} set={(v) => setText(i.id, (x) => ({ ...x, text: v, marks: keepMarks(x.text, v, x.marks) }), 'write')} />}
      {tab.value === 'look' && <Looks i={i} />}
      {tab.value === 'font' && <FontList value={i.style.font} sample={i.text} onPick={(f) => setText(i.id, (x) => ({ ...x, style: { ...x.style, font: f.id, weight: nearest(f, x.style.weight) } }))} />}
      {tab.value === 'style' && <StyleTab i={i} />}
      {tab.value === 'words' && <WordsTab i={i} />}
      {tab.value === 'hi' && <HighlightTab i={i} />}
    </Sheet>
  );
}
const nearest = (f: FontDef, w: number) => weightsOf(f).reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a), weightsOf(f)[0] ?? 400);

/* ------------------------------------------------------------------ typing */

/** Words in English letters. One with an apostrophe in it, like "don't", is English. */
const WORDS = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;
/** The one in front of the caret, which is still being typed. An apostrophe behind it may yet turn out to be in it. */
const LAST = /([A-Za-z]+(?:['’][A-Za-z]+)*)(['’]?)$/;

/** Rolls a field to the line with its caret. Browsers do that only for what the phone's own keyboard types. */
function reveal(el: HTMLTextAreaElement) {
  const v = el.value, c = el.selectionEnd, top = el.scrollTop;
  if (c === v.length) { el.scrollTop = el.scrollHeight; return; }
  // the text up to the end of the caret's word is as high as the foot of its line
  el.value = v.slice(0, c + v.slice(c).search(/\s|$/));
  const foot = el.scrollHeight, st = getComputedStyle(el);
  el.value = v; el.setSelectionRange(c, c);
  el.scrollTop = foot > el.clientHeight ? Math.min(Math.max(top, foot - el.clientHeight), foot - parseFloat(st.lineHeight) - parseFloat(st.paddingBottom)) : 0;
}

/** Field for longer text with all ways of typing Malayalam. `now` tells the text also when the field is closed. */
export function Writer({ text, now, set, rows = 2, hint }: { text: string; now(): string | undefined; set(v: string): void; rows?: number; hint?: string }) {
  const mode = useSignal<Mode>((keep('kb') as Mode | null) ?? (lang.peek() === 'ml' ? 'ml' : 'phone')), raw = useSignal(text), caret = useSignal(text.length);
  const sent = useRef(text), ta = useRef<HTMLTextAreaElement>(null), english = useRef(new Set<string>()), kept = useRef<Kept>([[0, text.length]]);
  const some = useSignal(''); // what is selected
  const m = mode.value;
  /** From here on the text is `v`, and nothing in it is being typed any more. A field whose text is exchanged has its caret at the end. */
  const rest = (v: string) => { if (raw.peek() !== v) { raw.value = v; caret.value = v.length; } sent.current = v; kept.current = [[0, v.length]]; };
  const chosen = (el: HTMLTextAreaElement) => { caret.value = el.selectionStart; some.value = el.value.slice(el.selectionStart, el.selectionEnd); };
  // changed from outside, by undo for example. Not in an effect that runs later: a letter typed in between would be lost.
  useLayoutEffect(() => { if (text !== sent.current) rest(text); }, [text]);
  // A phone that corrects English makes "our" of "oru". Told as an attribute: Preact sets the property, for which the word 'off' is true. And at once: a phone looks at it when the field is entered
  useLayoutEffect(() => { ta.current!.setAttribute('autocorrect', m === 'manglish' ? 'off' : 'on'); }, [m]);
  useEffect(() => { if (m === 'manglish') void loadWords(); }, [m]);
  useEffect(() => {
    const el = ta.current!, follow = () => { if (document.activeElement === el) chosen(el); };
    el.focus({ preventScroll: true }); el.setSelectionRange(el.value.length, el.value.length);
    // a tap that only moves the caret selects nothing, so there is no 'select' for it
    document.addEventListener('selectionchange', follow);
    return () => document.removeEventListener('selectionchange', follow);
  }, []);
  // the word being typed is shown in Malayalam on the picture straight away
  const last = m === 'manglish' ? LAST.exec(raw.value.slice(0, caret.value)) : null, pending = last && !last[2] ? last[1] : '';
  void words.value;
  /** Whether the word `w` at `a` was typed now, to become Malayalam, and not chosen in English before. `done`: nothing comes behind the text any more, whatever blank there is at its end. */
  const typed = (w: string, a: number, done = false) => {
    const v = done ? raw.peek().trimEnd() : raw.peek(), b = a + w.length;
    return !english.current.has(w) && !kept.current.some(([x, y]) => x < b && y > a) && !staysEnglish(w, v.slice(Math.max(0, a - 80), a), v.slice(b, b + 3), (x) => manglish(x, 1)[0]);
  };
  /** `comes`: whether it will become the first of those that are offered. */
  const picks = /^[A-Za-z]+$/.test(pending) ? manglish(pending, 5) : [], comes = !picks.length || typed(pending, caret.value - pending.length);

  /** `end`: where what is new ends, which is not at the caret when a pasted piece is exchanged later. */
  const note = (v: string, c: number, pasted = false, end = c) => { kept.current = keptIn(kept.current, raw.peek(), v, end, pasted); raw.value = v; caret.value = c; some.value = ''; };
  const push = (v: string, c: number, pasted = false, end = c) => {
    note(v, c, pasted, end);
    let shown = v;
    if (mode.peek() === 'manglish') {
      // the word with the caret in it or behind it, as it will be when it is finished
      const g = LAST.exec(v.slice(0, c)), a = c - (g?.[0].length ?? 0), more = /^(?:['’]?[A-Za-z])*/.exec(v.slice(c))![0], w = g ? (more ? g[0] + more : g[1]) : '', best = w && typed(w, a) && manglish(w, 1)[0];
      if (best) shown = v.slice(0, a) + best + v.slice(a + w.length);
    }
    sent.current = shown;
    set(shown);
  };
  /** Every word that was typed becomes Malayalam, but for the one that is still being typed in front of the caret, unless that is done as well. Also those from before the word list was here. */
  const finish = (all = false) => {
    const at = caret.peek(), from = all ? at : at - (LAST.exec(raw.peek().slice(0, at))?.[0].length ?? 0);
    // which ones is seen in the text as it was typed: a word in capitals stays or not by the next one, and the last is exchanged first
    for (const g of [...raw.peek().matchAll(WORDS)].filter((g) => !(g.index >= from && g.index < at) && typed(g[0], g.index, all)).reverse()) {
      const v = raw.peek(), c = caret.peek(), a = g.index, b = a + g[0].length;
      const w = manglish(g[0], 1)[0], end = a + (w?.length ?? 0);
      if (w) note(v.slice(0, a) + w + v.slice(b), c >= b ? c + end - b : Math.min(c, end), false, end);
    }
    const el = ta.current, v = raw.peek(), c = caret.peek();
    if (el && el.value !== v) { el.value = v; if (document.activeElement === el) el.setSelectionRange(c, c); else caret.value = v.length; }
  };
  const put = (v: string, c: number) => { const el = ta.current!; el.value = v; el.setSelectionRange(c, c); push(v, c); };
  /** Inserts at the caret, in the place of the selection, of `cut` characters before it and `more` behind it. */
  const insert = (s: string, cut = 0, more = 0) => { const el = ta.current!, from = Math.max(0, el.selectionStart - cut), to = el.selectionEnd + more; if (document.activeElement !== el) el.focus({ preventScroll: true }); put(el.value.slice(0, from) + s + el.value.slice(to), from + s.length); reveal(el); };
  const back = () => { const el = ta.current!, a = el.selectionStart; insert('', a === el.selectionEnd ? lastUnits(el.value.slice(0, a)) : 0); };
  /** A whole word that was offered. The space behind it may be there already. */
  const offered = (w: string, cut: number) => { const el = ta.current!; insert(w + ' ', cut, el.value[el.selectionEnd] === ' ' ? 1 : 0); };
  // for what comes in one piece and may be FML code
  const here = () => ta.current?.value ?? now(), given = (v: string, c: number, end: number) => { push(v, c, true, end); const el = ta.current; if (el && document.activeElement === el) reveal(el); };
  const input = (e: InputEvent) => {
    const el = e.currentTarget as HTMLTextAreaElement, piece = pieceOf(e, raw.peek());
    note(el.value, el.selectionEnd, /Paste|Drop/.test(e.inputType)); // what was dropped is selected
    if (m === 'manglish' && !e.isComposing && !e.inputType.startsWith('delete') && !isCode(piece)) finish();
    push(raw.peek(), caret.peek());
    void takePiece(e, piece, here, given);
  };
  // the words around what is pasted are done, but not one that the caret stands in. The page may not have heard yet that the caret has moved
  const paste = (e: ClipboardEvent) => { const el = ta.current!, c = el.selectionStart; chosen(el); if (m === 'manglish' && c === el.selectionEnd) finish(!/[A-Za-z]{2}/.test(el.value.slice(Math.max(0, c - 1), c + 1))); void takePaste(e, here, given); };
  const settle = () => {
    const typing = mode.peek() === 'manglish', done = () => { if (typing) { finish(true); if (raw.peek() !== sent.current) push(raw.peek(), caret.peek()); } rest(sent.current); seal(); };
    if (!typing || words.peek()) return done();
    // Left before the word list is here. The words become Malayalam when it is, as pasted code does, or with the next letter where somebody has typed on by then
    const v = raw.peek(), k = kept.current;
    seal();
    void loadWords().then((l) => { if (l && here() === v) { kept.current = k; done(); } });
  };
  /** Takes a word that was offered. One that is to stay English does so also when it is mended later, so its place is kept too. */
  const choose = (w: string, plain: boolean) => { if (plain) english.current.add(pending); offered(w, pending.length); if (plain) { const c = caret.peek(); kept.current = [...kept.current, [c - w.length - 1, c]]; } };
  const setMode = (v: Mode) => { settle(); mode.value = v; keep('kb', v); const el = ta.current!; el.blur(); setTimeout(() => el.focus({ preventScroll: true }), 30); };
  const may = (s: string) => !isMalayalam(s) && mayBeCode(s), part = may(some.value) ? some.value : '', code = !!part || may(text), fml = t(code ? 'read_fml' : 'copy_fml');
  return (
    <div class="wr">
      <textarea ref={ta} class="in ta" rows={rows} value={raw.value} placeholder={hint ?? t('type_here')} aria-label={t('text')} inputMode={m === 'ml' ? 'none' : 'text'} autocapitalize={m === 'manglish' ? 'none' : 'sentences'} autocomplete="off" spellcheck={false} lang={m === 'manglish' ? 'en' : m === 'ml' || isMalayalam(raw.value) ? 'ml' : undefined} dir={wayOf(raw.value)}
        onInput={input} onPaste={paste} onBlur={settle} onSelect={(e) => chosen(e.currentTarget)} />
      <div class="row kbm">
        <Seg small opts={[['ml', <Two l={t('kb_ml')} s="മ" />, t('kb_ml')], ['manglish', <Two l={t('kb_manglish')} s="ma" />, t('kb_manglish')], ['phone', <Two l={t('kb_phone')} s={<Icon n="keyboard" s={22} />} />, t('kb_phone')]]} value={m} onPick={setMode} />
        <button type="button" class="ib" aria-label={fml} title={fml} disabled={!code && !isMalayalam(text)} onClick={async () => { if (code) readCode(ta.current!, here, given, part); else say((await copyText(toLegacyText(text))) ? 'copied' : 'copy_failed'); }}><b class="fml">FML</b></button>
      </div>
      {m === 'manglish' && <Strip class="kb-s">{picks.map((w, k) => <button type="button" key={w} class={k === 0 && comes ? 'best' : ''} onPointerDown={(e) => e.preventDefault()} onClick={() => choose(w, false)}>{w}</button>)}{pending ? <button type="button" class={comes ? 'en' : 'en best'} onPointerDown={(e) => e.preventDefault()} onClick={() => choose(pending, true)}>{pending}</button> : <span class="hint">{t('manglish_hint')}</span>}</Strip>}
      {m === 'ml' && <MalayalamKeys before={raw.value.slice(0, caret.value)} type={insert} word={offered} back={back} enter={() => insert('\n')} />}
    </div>
  );
}

/** The name of a keyboard, and what stands for it where the phone is held sideways and the text needs the width. */
const Two = ({ l, s }: { l: string; s: ComponentChildren }) => <><span class="way-l">{l}</span><span class="way-s">{s}</span></>;

/** For the plain field of a text: a line of the captions, or one of a title. FML code is turned into Malayalam here too. */
export const fieldOf = (id: string) => wordsIn(() => textOf(id), (v, piece) => setText(id, (x) => ({ ...x, text: v, marks: keepMarks(x.text, v, x.marks) }), piece ? 'paste' : 'words'));
/** One text of a title as a plain field. */
export const WordField = ({ i }: { i: TextItem }) => <textarea class="in" rows={Math.min(5, i.text.split('\n').length)} value={i.text} dir={wayOf(i.text)} aria-label={t('text')} autocomplete="off" spellcheck={false} {...fieldOf(i.id)} onBlur={seal} />;

/* ------------------------------------------------------------------ looks and fonts */

const short = (s: string, n: number) => { const w = s.trim().split(/\s+/); let o = ''; for (const x of w) { if (o && (o + ' ' + x).length > n) break; o += (o ? ' ' : '') + x; } return o.slice(0, n + 8) || 'മലയാളം'; };
const light = (p: Paint) => { const c = p.t === 'solid' ? p.c : p.c[p.c.length >> 1]; return (parseInt(c.slice(1, 3), 16) * 2 + parseInt(c.slice(3, 5), 16) * 5 + parseInt(c.slice(5, 7), 16)) / 8; };
/** Dark lettering is shown on a light ground, everything else on a dark one. */
const sampleOf = (text: string, st: TextStyle, blend?: TextItem['blend']): Project => newProject({ w: 480, h: 270, bg: { t: 'color', c: light(st.fill) < 90 && !st.bg && !st.strokes ? '#d8d2c6' : '#2b2b30' }, layers: [newText(text, 0, 1, { style: st, blend })] });
/** Applies a look but leaves size, place and font choice of the person alone where the look does not set them. */
export const withLook = (st: TextStyle, look: Partial<TextStyle>): TextStyle => ({ ...structuredClone(TEXT0), size: st.size, width: st.width, fit: st.fit, align: st.align, font: st.font, weight: st.weight, vert: st.vert, wide: st.wide, shadow: undefined, ...structuredClone(look) });

function Looks({ i }: { i: TextItem }) {
  const shelf = useShelf('look', TEXT_PRESETS, TEXT_PRESET_CATS, [['mine', t('my_looks')]], TEXT_PRESET_CATS[0][0]), text = short(i.text, 9), own = shelf.at === 'mine';
  const list: { id: string; style: Partial<TextStyle>; blend?: TextItem['blend'] }[] = own ? myLooks.value.text : shelf.items;
  const demos = useMemo(() => new Map(list.map((d) => [d.id, sampleOf(text, { ...withLook({ ...TEXT0 }, d.style), size: 24, width: 0.94, fit: 1, curve: undefined, vert: undefined, wide: undefined }, d.blend)])), [list.map((d) => d.id).join(), text]);
  return (
    <>
      {shelf.tabs}
      {shelf.field}
      {own ? (
        <>
          <div class="grid wide">
            <button type="button" class="cell pickbig" onClick={() => void keepLook('text', { style: i.style, blend: i.blend, anim: i.anim })}><span class="cell-p"><Icon n="plus" s={26} /></span><TileName name={t('keep_look')} /></button>
            {myLooks.value.text.map((d) => <Cell key={d.id} name={d.name} hold={() => void dropLook('text', d.id)} onClick={() => setText(i.id, (x) => ({ ...x, style: { ...structuredClone(d.style), width: x.style.width, vert: x.style.vert, wide: x.style.wide }, blend: d.blend, anim: d.anim ? { ...d.anim } : x.anim }))}><Thumb p={demos.get(d.id)!} w={106} h={60} /></Cell>)}
          </div>
          <p class="hint">{t('my_look_hint')}</p>
        </>
      ) : <div class="grid wide">{shelf.items.map((d) => <Item key={d.id} lib="look" d={d} onClick={() => setText(i.id, (x) => ({ ...x, style: withLook(x.style, d.style), blend: d.blend }))}><Thumb p={demos.get(d.id)!} w={106} h={60} /></Item>)}</div>}
    </>
  );
}

const STYLES: [string, string, string][] = [['', 'All', 'എല്ലാം'], ['clean', 'Clean', 'വൃത്തിയുള്ളത്'], ['title', 'Title', 'തലക്കെട്ട്'], ['fancy', 'Fancy', 'അലങ്കാരം'], ['round', 'Round', 'ഉരുണ്ടത്'], ['book', 'Book', 'പുസ്തകം'], ['hand', 'Handwriting', 'കൈയെഴുത്ത്']];
/** Words that show a font: those of the text where it can write them, else a greeting in the language that is looked through. */
const shown = (f: FontDef, text: string, tab?: Tab) => {
  const needs = [...needsOf(text).values()].flat(), fits = tab?.need ? writtenIn(text, tab.need) : f.can.has('ml') ? isMalayalam(text) : f.can.has('latin') && /[A-Za-z]/.test(text);
  return fits && needs.every((n) => f.can.has(n)) ? text : tab?.say || (f.can.has('ml') ? 'മലയാളം' : f.script === 'latin' || f.script === 'phone' || f.custom ? f.name : SCRIPTS[f.script].say);
};
export function FontList({ value, sample, onPick }: { value: string; sample: string; onPick(f: FontDef): void }) {
  void myFonts.value; void fontVersion.value;
  const cur = fonts.get(value), l = tabs.value, style = useSignal(''), adding = useSignal(false), text = short(sample, 10), miss = missing(sample);
  const shelf = useShelf<FontDef>('font', [...fonts.values()], l.map((x) => [x.id, x.name, x.name] as const), [['mine', t('my_fonts')]], langOf(sample, cur));
  const tab = l.find((x) => x.id === shelf.at), all = tab ? fontsFor(tab) : shelf.at === 'mine' ? [...fonts.values()].filter((f) => f.custom) : shelf.items, many = !!tab && all.length > 8;
  const styles = STYLES.filter(([k]) => !k || all.some((f) => f.tag === k)), at = many && styles.some(([k]) => k === style.value) ? style.value : '', list = at ? all.filter((f) => f.tag === at) : all;
  if (adding.value) return <><div class="row"><IconBtn n="back" label={t('back')} onClick={() => { adding.value = false; }} /><b class="ttl">{t('add_lang')}</b></div><Languages done={(id) => { adding.value = false; shelf.go(id); }} /></>;
  return (
    <>
      <div class="row">{shelf.tabs}<IconBtn n="globe" label={t('add_lang')} onClick={() => { adding.value = true; }} /></div>
      {shelf.field}
      {many && <div class="row"><Chips opts={styles.map((s) => [s[0], catOf(s)] as const)} value={at} onPick={(v) => { style.value = v; }} /></div>}
      {miss && <button type="button" class="li miss" onClick={() => { addLang(miss.id); shelf.go(miss.id); }}><Icon n="globe" s={20} /><span>{miss.own}<small>{t('lang_miss')}</small></span><b class="pill on">{t('add')}</b></button>}
      <div class="fonts">
        {shelf.at !== '?' && shelf.at !== '*' && shelf.at !== '~' && (
          <>
            <button type="button" class="font add" onClick={async () => { const [got] = await importFonts(); if (got) { shelf.go('mine'); onPick(fonts.get(got)!); } }}><Icon n="plus" s={20} /><span>{t('import_font')}</span></button>
            {!prefs.value.langs.length && <button type="button" class="font add" onClick={() => { adding.value = true; }}><Icon n="globe" s={20} /><span>{t('add_lang')}</span></button>}
          </>
        )}
        {list.map((f) => <FontCell key={f.id} f={f} on={f.id === value} text={shown(f, text, tab)} onClick={() => { used('font', f.id); onPick(f); }} />)}
      </div>
      {shelf.at === 'mine' && <p class="hint">{t('fonts_hint')}</p>}
    </>
  );
}
/** Tap uses it, press and hold keeps it as a favourite. */
export function FontCell({ f, on, text, onClick }: { f: FontDef; on: boolean; text: string; onClick(): void }) {
  const hold = useHold(() => star('font', f.id), onClick);
  const w = nearest(f, 700), p = useMemo(() => newProject({ w: 640, h: 200, bg: { t: 'color', c: on ? '#34322e' : '#242427' }, layers: [newText(text, 0, 1, { style: { ...structuredClone(TEXT0), font: f.id, weight: w, size: 44, width: 0.94, fit: 1, shadow: undefined } })] }), [f, text, w, on]);
  return <button type="button" class={`font ${on ? 'on' : ''}`} aria-pressed={on} {...hold}><Thumb p={p} w={150} h={47} />{starred('font', f.id) && <i class="cell-s"><Icon n="star" s={13} /></i>}<small>{(lang.value === 'ml' && f.ml) || f.name}{f.legacy ? ' · FML' : ''}</small></button>;
}
/** Asks for font files and adds them. Returns the new fonts; with `known` also those that were there before. */
export async function importFonts(known = false): Promise<string[]> {
  const files = await chooseFiles(FONT_FILES);
  if (!files.length) return [];
  busy.value = { text: t('import_font'), done: 0 };
  const { added, failed, had } = await addFontFiles(files, (d) => { busy.value = { text: t('import_font'), done: d }; }).finally(() => { busy.value = null; });
  say([added.length ? `${t('fonts_added')}: ${added.length}` : '', failed.length ? `${t('font_failed')}: ${failed.slice(0, 3).join(', ')}${failed.length > 3 ? ` +${failed.length - 3}` : ''}` : ''].filter(Boolean).join('. ') || t('done'), undefined, failed.length ? 6000 : 2600);
  return [...added, ...(known ? had : [])].map((f) => f.id);
}

/* ------------------------------------------------------------------ styling */

type Part = 'fill' | 'outline' | 'shadow' | 'glow' | '3d' | 'plate' | 'layout';
const GRAD: string[][] = [['#ffe29a', '#ff8a00'], ['#fff6d5', '#c9a227'], ['#ff6f91', '#ffc75f'], ['#8ee3ff', '#2c4bd8'], ['#d4fc79', '#2fa36b'], ['#ffffff', '#9aa0a6'], ['#ff512f', '#dd2476'], ['#f7971e', '#ffd200', '#f7971e'], ['#e8f5ff', '#7fb7ff', '#ffffff'], ['#ff9933', '#ffffff', '#2fa36b']];
const PLATES: [NonNullable<TextStyle['bg']>['shape'], string][] = [['box', '▭'], ['line', '☰'], ['skew', '▱'], ['ticket', '🎟'], ['brush', '〰'], ['under', '▁'], ['speech', '💬']];

function StyleTab({ i }: { i: TextItem }) {
  const part = useSignal<Part>('fill'), s = i.style, f = fonts.get(s.font);
  const set = (d: Partial<TextStyle>, tag = '') => setText(i.id, (x) => ({ ...x, style: { ...x.style, ...d } }), tag);
  const P = (v: number) => Math.round(v * 100), st = s.strokes ?? [], solid = s.fill.t === 'solid' ? s.fill.c : undefined, g = s.fill.t === 'grad' ? s.fill : null;
  const stroke = (n: number, d: Partial<{ c: string; w: number }>, tag: string) => { const l = st.map((x) => ({ ...x })); l[n] = { ...(l[n] ?? { c: n ? '#ffffff' : '#000000', w: 0.06 }), ...d }; set({ strokes: l.filter((x) => x && x.w > 0) }, tag); };
  return (
    <>
      <Chips opts={[['fill', t('color')], ['outline', t('outline')], ['shadow', t('shadow')], ['glow', t('glow')], ['3d', t('extrude')], ['plate', t('plate')], ['layout', t('size')]]} value={part.value} onPick={(v) => { part.value = v as Part; }} />
      {part.value === 'fill' && (
        <div class="ctl">
          <ColorRow value={solid} onPick={(c) => set({ fill: { t: 'solid', c } }, 'fill')} />
          <Strip class="cr-r">{GRAD.map((c) => <button type="button" key={c.join()} class={`sw big ${g && g.c.join() === c.join() ? 'on' : ''}`} aria-label={t('gradient')} style={{ background: `linear-gradient(${c.join()})` }} onClick={() => set({ fill: { t: 'grad', c, a: g?.a ?? 90 } })} />)}</Strip>
          {g && <><ColorRow value={g.c[0]} onPick={(c) => set({ fill: { ...g, c: [c, ...g.c.slice(1)] } as Paint }, 'g0')} /><ColorRow value={g.c[g.c.length - 1]} onPick={(c) => set({ fill: { ...g, c: [...g.c.slice(0, -1), c] } as Paint }, 'g1')} /><Slider label={t('angle')} value={g.a} min={0} max={360} step={5} def={90} unit="°" onInput={(a) => set({ fill: { ...g, a } }, 'ga')} /></>}
          <Opacity i={i} />
          <Toggle label={t('hollow')} on={!!s.hollow} onSet={(v) => set({ hollow: v || undefined, strokes: v && !st.length ? [{ c: solid ?? '#ffffff', w: 0.035 }] : s.strokes })} />
        </div>
      )}
      {part.value === 'outline' && [0, 1].map((n) => (n > st.length ? null : <div class="ctl" key={n}><ColorRow value={st[n]?.c} none={() => set({ strokes: st.filter((_, k) => k !== n) })} onPick={(c) => stroke(n, { c }, 'oc' + n)} />{st[n] && <Slider label={t('size')} value={Math.round(st[n].w * 1000) / 10} min={0} max={40} step={0.5} def={6} onInput={(v) => stroke(n, { w: v / 100 }, 'ow' + n)} />}</div>))}
      {part.value === 'shadow' && <div class="ctl"><ColorRow alpha value={s.shadow?.c} none={() => set({ shadow: undefined })} onPick={(c) => set({ shadow: { x: 0.04, y: 0.05, blur: 0.08, ...s.shadow, c } }, 'sc')} />{s.shadow && <><Slider label={t('x')} value={P(s.shadow.x)} min={-30} max={30} onInput={(v) => set({ shadow: { ...s.shadow!, x: v / 100 } }, 'sx')} /><Slider label={t('y')} value={P(s.shadow.y)} min={-30} max={30} def={4} onInput={(v) => set({ shadow: { ...s.shadow!, y: v / 100 } }, 'sy')} /><Slider label={t('blur')} value={P(s.shadow.blur)} min={0} max={60} def={12} onInput={(v) => set({ shadow: { ...s.shadow!, blur: v / 100 } }, 'sb')} /></>}</div>}
      {part.value === 'glow' && <div class="ctl"><ColorRow value={s.glow?.c} none={() => set({ glow: undefined })} onPick={(c) => set({ glow: { size: 0.3, ...s.glow, c } }, 'gc')} />{s.glow && <Slider label={t('size')} value={P(s.glow.size)} min={5} max={100} def={30} onInput={(v) => set({ glow: { ...s.glow!, size: v / 100 } }, 'gs')} />}</div>}
      {part.value === '3d' && <div class="ctl"><ColorRow value={s.extrude?.c} none={() => set({ extrude: undefined })} onPick={(c) => set({ extrude: { depth: 0.12, a: 45, ...s.extrude, c } }, 'ec')} />{s.extrude && <><Slider label={t('distance')} value={P(s.extrude.depth)} min={2} max={50} def={12} onInput={(v) => set({ extrude: { ...s.extrude!, depth: v / 100 } }, 'ed')} /><Slider label={t('angle')} value={s.extrude.a} min={0} max={360} step={5} def={45} unit="°" onInput={(v) => set({ extrude: { ...s.extrude!, a: v } }, 'ea')} /></>}</div>}
      {part.value === 'plate' && (
        <div class="ctl">
          <div class="wrap"><button type="button" class={`pill ${s.bg ? '' : 'on'}`} onClick={() => set({ bg: undefined })}>{t('none')}</button>{PLATES.map(([sh, ic]) => <button type="button" key={sh} class={`pill ${s.bg?.shape === sh ? 'on' : ''}`} aria-label={sh} onClick={() => set({ bg: { c: '#000000', a: 0.75, r: 0.2, px: 0.35, py: 0.18, ...s.bg, shape: sh } })}>{ic}</button>)}</div>
          {s.bg && <><ColorRow value={s.bg.c} onPick={(c) => set({ bg: { ...s.bg!, c } }, 'bc')} /><Slider label={t('opacity')} value={P(s.bg.a)} min={5} max={100} def={75} onInput={(v) => set({ bg: { ...s.bg!, a: v / 100 } }, 'ba')} /><Slider label={t('round')} value={P(s.bg.r)} min={0} max={100} def={20} onInput={(v) => set({ bg: { ...s.bg!, r: v / 100 } }, 'br')} /><Slider label={t('size')} value={P(s.bg.px)} min={0} max={120} def={35} onInput={(v) => set({ bg: { ...s.bg!, px: v / 100, py: v / 200 } }, 'bp')} /></>}
        </div>
      )}
      {part.value === 'layout' && (
        <div class="ctl">
          <Strip class="row acts"><Seg small opts={[['l', <Icon n="left" s={18} />], ['c', <Icon n="center" s={18} />], ['r', <Icon n="right" s={18} />]]} value={s.align} onPick={(v) => set({ align: v })} /><button type="button" class={`pill ${s.italic ? 'on' : ''}`} onClick={() => set({ italic: !s.italic || undefined })}><i>I</i></button><button type="button" class={`pill ${s.under ? 'on' : ''}`} onClick={() => set({ under: !s.under || undefined })}><u>U</u></button><button type="button" class={`pill ${s.upper ? 'on' : ''}`} onClick={() => set({ upper: !s.upper || undefined })}>AA</button></Strip>
          <Toggle label={t('vertical')} on={!!s.vert} onSet={(v) => set({ vert: v || undefined })} />
          {(hasRtl(i.text) || s.dir) && <><h3>{t('direction')}</h3><Chips opts={[['', t('auto')], ['rtl', t('way_rl')], ['ltr', t('way_lr')]]} value={s.dir ?? ''} onPick={(v) => set({ dir: (v || undefined) as TextStyle['dir'] })} /></>}
          {f && weightsOf(f).length > 1 && <Chips opts={weightsOf(f).map((w) => [String(w), String(w)] as [string, string])} value={String(s.weight)} onPick={(w) => set({ weight: +w })} />}
          <Slider label={t('size')} value={s.size} min={2} max={70} step={0.5} def={9} onInput={(v) => set({ size: v, fit: undefined }, 'sz')} />
          <Slider label={t('spacing')} value={P(s.spacing)} min={-10} max={60} onInput={(v) => set({ spacing: v / 100 }, 'ls')} />
          <Slider label={t('line_gap')} value={P(s.line)} min={70} max={250} def={125} onInput={(v) => set({ line: v / 100 }, 'lh')} />
          <Slider label={t('text_width')} value={P(s.width)} min={12} max={150} def={86} onInput={(v) => set({ width: v / 100 }, 'lw')} />
          {!s.vert && <Slider label={t('bend')} value={s.curve ?? 0} min={-100} max={100} onInput={(v) => set({ curve: v || undefined }, 'cu')} />}
        </div>
      )}
    </>
  );
}

/** Another colour, size or font for some of the words. Words are tapped, which is easier with a thumb than selecting letters. */
function WordsTab({ i }: { i: TextItem }) {
  const l = wordsOf(i.text), on = useSignal<ReadonlySet<number>>(new Set(i.marks?.length ? Array.from({ length: i.marks[0].b - i.marks[0].a }, (_, k) => i.marks![0].a + k) : [])), face = useSignal(false);
  const at = [...on.value].find((n) => n < l.length), m: Partial<Mark> = (at !== undefined && i.marks?.find((x) => at >= x.a && at < x.b)) || {}, off = at === undefined;
  const set = (d: Partial<Mark> | null, tag = '') => setText(i.id, (x) => ({ ...x, marks: markWords(x.marks, on.peek(), d, l.length) }), tag);
  const tap = (n: number) => { const s = new Set(on.value); if (!s.delete(n)) s.add(n); on.value = s; };
  return (
    <div class="ctl">
      <div class="wrap words" dir={wayOf(i.text)}>{l.map((w, n) => { const k = i.marks?.find((x) => n >= x.a && n < x.b); return <button type="button" key={n} class={`pill ${on.value.has(n) ? 'on' : ''}`} aria-pressed={on.value.has(n)} onClick={() => tap(n)}>{w}{k && <i style={{ background: k.bg ?? k.c ?? 'var(--tx3)' }} />}</button>; })}</div>
      {off ? <p class="hint">{t('words_hint')}</p> : (
        <>
          <h3>{t('color')}</h3><ColorRow value={m.c} none={() => set({ c: undefined })} onPick={(c) => set({ c }, 'wc')} />
          <h3>{t('w_ground')}</h3><ColorRow value={m.bg} none={() => set({ bg: undefined })} onPick={(bg) => set({ bg }, 'wb')} />
          <Slider label={t('size')} value={Math.round((m.k ?? 1) * 100)} min={40} max={300} def={100} unit="%" onInput={(v) => set({ k: v === 100 ? undefined : v / 100 }, 'wk')} />
          <Strip class="row acts"><button type="button" class={`pill ${m.font ? 'on' : ''}`} onClick={() => { face.value = !face.value; }}><Icon n="font" s={17} />{t('font')}</button><button type="button" class="pill" disabled={!Object.keys(m).length} onClick={() => set(null)}><Icon n="trash" s={17} />{t('reset')}</button></Strip>
          {face.value && <FontList value={m.font ?? i.style.font} sample={l[at!]} onPick={(f) => set(f.id === i.style.font ? { font: undefined, weight: undefined } : { font: f.id, weight: nearest(f, i.style.weight) })} />}
        </>
      )}
    </div>
  );
}

function HighlightTab({ i }: { i: TextItem }) {
  const k = i.karaoke, set = (n: TextItem['karaoke'], tag = '') => setText(i.id, (x) => ({ ...x, karaoke: n }), tag);
  return (
    <div class="ctl">
      <div class="wrap">{([[undefined, t('none')], ['color', t('k_color')], ['fill', t('k_fill')], ['box', t('k_box')], ['pop', t('k_pop')]] as const).map(([m, l]) => <button type="button" key={l} class={`pill ${k?.mode === m ? 'on' : ''}`} onClick={() => set(m && { c: k?.c ?? '#ffd23f', mode: m })}>{l}</button>)}</div>
      {k && <ColorRow value={k.c} onPick={(c) => set({ ...k, c }, 'kc')} />}
    </div>
  );
}
