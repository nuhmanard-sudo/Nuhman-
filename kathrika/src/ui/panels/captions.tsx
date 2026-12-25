/** Lyrics and captions: paste the lines, tap along with the song, mend them in a list. Reads SRT, VTT, LRC and ASS, writes SRT. */
import { useComputed, useSignal, useSignalEffect, type ReadonlySignal, type Signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { captionsOf, countWords, joinLines, lineAfter, replaceWords, splitLine, toTheEnd, withoutCaptions } from '@/engine/captions';
import { duration, type Id, type TextItem } from '@/engine/model';
import { moveAll, remove } from '@/engine/ops';
import { parseCues, readText, toSrt, type Cue } from '@/lib/cues';
import { wayOf } from '@/engine/text/bidi';
import { haptic, hosted, saveFile } from '@/platform';
import { setCaptions } from '../actions';
import { Icon } from '../icons';
import { t } from '../i18n';
import { asMalayalam, fromPasted, wordsIn } from '../malayalam';
import { hearing, stopHearing } from '../speech';
import { edit, mayLeave, now, panel, project, say, sayKept, seal, sel, thePlayer } from '../state';
import { clock } from '../timeline';
import { Act, chooseFiles, Sheet, Strip } from '../widgets';
import { Hear } from './hear';
import { fieldOf } from './text';

/**
 * Lines written here, those of the last twenty projects. They outlast the panel, and the app too: a phone may close it while somebody looks for the words of a song in another one.
 * `made`: since they were written, captions were made, of so many of them as `used` says, from the first on. The others are still to be used, and all come back when the captions are taken away.
 */
const LINES = 'kathrika.lines';
interface Written { of: Id; text: string; made?: boolean; used?: number }
const written = (): Written[] => { try { return [JSON.parse(localStorage.getItem(LINES) ?? '[]')].flat().filter((w) => typeof w?.text === 'string'); } catch { return []; } };
const writtenFor = (id: Id) => written().find((w) => w.of === id);
const write = (w: Written) => { try { localStorage.setItem(LINES, JSON.stringify([...(w.text.trim() ? [w] : []), ...written().filter((x) => x.of !== w.of)].slice(0, 20))); } catch { /* they last as long as the panel then */ } };
const linesOf = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean), wordsOf = (l: string[]) => l.flatMap((x) => x.split(/\s+/)).length;
/** The lines for the field: those that became captions as they have been mended since, and the others. Where many words are gone, captions were taken away, not mended: then all are as they were written. */
const mended = (w: Written, said: string[]) => {
  const l = linesOf(w.text), mine = l.slice(0, w.used ?? 0);
  return !mine.length || !said.length || mine.join('\n') === said.join('\n') || wordsOf(said) < wordsOf(mine) * 0.9 - 2 ? w.text : [...said, ...l.slice(mine.length)].join('\n');
};

export function CaptionsPanel() {
  const p = project.value!, list = captionsOf(p), said = linesOf(list.map((c) => c.text).join('\n')), [kept] = useState(() => ({ is: writtenFor(p.id) ?? { of: p.id, text: '' } }));
  const page = useSignal<'list' | 'write' | 'tap' | 'hear'>(list.length && (!kept.is.text || kept.is.made) ? 'list' : 'write'), text = useSignal(mended(kept.is, said)), finding = useSignal(false);
  /** A run that was begun from its message, with this panel closed or at another page, is to be seen and stopped as well. And Undo can take the captions away while their list is open. */
  const at = hearing.value ? 'hear' : page.value === 'list' && !list.length ? 'write' : page.value;
  useSignalEffect(() => { if (hearing.value && page.peek() !== 'hear') page.value = 'list'; });
  /** Kept is only what somebody writes, pastes or opens here. Captions that were put into the field to be looked at may be mended in their list a moment later. */
  const keep = (v: string, used: number, made: boolean) => { kept.is = { of: p.id, text: v, used, made }; write(kept.is); };
  const type = (v: string) => { text.value = v; const l = linesOf(v), n = said.every((x, k) => x === l[k]) ? said.length : 0; keep(v, n, !!n && n === l.length); };
  /** Captions were made of the first `n` lines, or of something else: a file, or what is heard. */
  const made = (n = 0) => { keep(n ? text.peek() : kept.is.text, n, true); page.value = 'list'; };
  const lines = linesOf(text.value);
  /** Lines with times become captions, others stand in the field to be tapped in time. What was typed for the FML and ML-TT fonts is Malayalam then, unless it shall stay `asIs`. */
  const take = async (s: string, asIs = false) => {
    const code = parseCues(s, true), ml = asIs ? null : await fromPasted(code.length ? code.map((c) => c.text).join('\n') : s), q = project.peek();
    if (q?.id !== p.id) return; // the word list may have to be fetched first
    const cues = ml ? code.map((c) => ({ ...c, text: asMalayalam(c.text) })) : asIs ? code : parseCues(s);
    if (cues.length) { setCaptions(toTheEnd(cues, q, true)); made(); } else { type(ml ?? s); page.value = 'write'; }
    if (ml) say('fml_found', { label: t('keep_code'), run: () => void take(s, true) });
  };
  const open = async () => { const [f] = await chooseFiles('.srt,.lrc,.vtt,.ass,.ssa,.txt,text/plain,application/x-subrip', false), s = f && (await readText(f)); if (s?.trim()) await take(s); };
  /** Lines that have their times with them need neither to be tapped nor to be spread. */
  const timed = () => { const s = text.peek(), l = parseCues(s).length; if (l) void take(s); return !!l; };
  const even = () => {
    // over the film as it is, unless that would leave no time to read them
    const film = duration(withoutCaptions(p)) || lines.length * 2.5, end = film < lines.length * 0.6 ? lines.length * 1.2 : film, all = lines.reduce((n, l) => n + l.length + 6, 0);
    let at = 0;
    setCaptions(lines.map((l) => { const d = ((l.length + 6) / all) * end, c = { start: at, end: at + d, text: l }; at += d; return c; }));
    made(lines.length);
  };
  const clear = () => { type(mended(kept.is, said)); edit((q) => remove(q, list.map((c) => c.id))); page.value = 'write'; };
  const save = async () => { sayKept(await saveFile(new Blob([toSrt(list)], { type: 'text/plain' }), `${p.name || 'captions'}.srt${hosted() ? '.txt' : ''}`)); };
  return (
    <Sheet title={t('captions')} tall extra={at === 'list' ? <Act n="edit" label={t('edit')} onClick={() => { text.value = kept.is.text && (kept.is.used || !kept.is.made) ? mended(kept.is, said) : said.join('\n'); page.value = 'write'; }} /> : at === 'hear' ? <Act n="back" label={t('back')} onClick={async () => { if (await mayLeave()) { stopHearing(); page.value = list.length ? 'list' : 'write'; } }} /> : at === 'write' && list.length ? <Act n="back" label={t('back')} onClick={() => { text.value = kept.is.text; page.value = 'list'; }} /> : undefined}>
      {at === 'write' && (
        <>
          <textarea class="in ta tallta" dir={wayOf(text.value)} value={text.value} placeholder={t('cap_paste')} aria-label={t('captions')} {...wordsIn(() => text.peek(), type)} />
          <Strip class="row acts">
            <button type="button" class={lines.length ? 'pill' : 'pill pri'} onClick={() => { (document.activeElement as HTMLElement)?.blur(); page.value = 'hear'; }}><Icon n="mic" s={18} />{t('cap_hear')}</button>
            <button type="button" class="pill pri" disabled={!lines.length} onClick={() => { (document.activeElement as HTMLElement)?.blur(); if (!timed()) page.value = 'tap'; }}><Icon n="beat" s={18} />{t('cap_tap')}</button>
            <button type="button" class="pill" disabled={!lines.length} onClick={() => { if (!timed()) even(); }}>{t('cap_even')}</button>
            <button type="button" class="pill" onClick={open}><Icon n="file" s={17} />{t('cap_open')}</button>
          </Strip>
        </>
      )}
      {at === 'hear' && <Hear done={(ok) => { if (ok) made(); }} />}
      {at === 'tap' && <Tapper lines={lines} done={(c) => { if (c.length) { setCaptions(c); made(c.length); } else page.value = 'write'; }} />}
      {at === 'list' && (
        <>
          <Strip class="row acts">
            <button type="button" class="pill" onClick={() => { const c = list[0]; if (c) { sel.value = c.id; thePlayer()?.seek(c.start + 0.05); panel.value = { id: 'text', tab: 'look' }; } }}><Icon n="style" s={18} />{t('cap_style')}</button>
            <button type="button" class="pill" onClick={() => { page.value = 'hear'; }}><Icon n="mic" s={17} />{t('cap_hear')}</button>
            <button type="button" class="pill" onClick={save}><Icon n="download" s={17} />{t('cap_save')}</button>
            <button type="button" class="pill" onClick={open}><Icon n="file" s={17} />{t('cap_open')}</button>
            <button type="button" class={`pill ${finding.value ? 'on' : ''}`} aria-pressed={finding.value} onClick={() => { finding.value = !finding.value; }}><Icon n="search" s={17} />{t('find_replace')}</button>
            <button type="button" class="pill" onClick={clear}><Icon n="trash" s={17} />{t('clear')}</button>
          </Strip>
          {finding.value && <Finder list={list} />}
          <div class="row cue-m"><span>{t('cap_shift')}</span>{[-0.1, 0.1].map((d) => <button key={d} type="button" class="pill" onClick={() => edit((q) => moveAll(q, list.map((c) => c.id), d), 'cues')}>{d < 0 ? '−' : '+'}0.1 s</button>)}</div>
          <CueList list={list} />
        </>
      )}
    </Sheet>
  );
}

const tenths = (s: number) => { const n = Math.round(s * 10); return `${clock(n / 10)}.${n % 10}`; };

/** Puts other words in place of some in every line. */
function Finder({ list }: { list: TextItem[] }) {
  const what = useSignal(''), to = useSignal(''), n = countWords(list, what.value);
  return (
    <form class="row cue-f" onSubmit={(e) => { e.preventDefault(); if (n) edit((p) => replaceWords(p, list.map((c) => c.id), what.peek(), to.peek())); }}>
      <input class="in" dir="auto" value={what.value} placeholder={t('find')} aria-label={t('find')} {...wordsIn(() => what.peek(), (v) => { what.value = v; })} />
      <input class="in" dir="auto" value={to.value} placeholder={t('replace_with')} aria-label={t('replace_with')} {...wordsIn(() => to.peek(), (v) => { to.value = v; })} />
      <button type="submit" class="pill pri" disabled={!n}>{t('replace')}{n ? ` · ${n}` : ''}</button>
    </form>
  );
}

/** What the rows share. It stays the same object, so that a row is only drawn anew when something of its own changed. */
interface Rows { cur: ReadonlySignal<Id>; open: Signal<Id>; heard: Signal<Id>; cut(c: TextItem): void; join(c: TextItem, n: TextItem): void; more(c: TextItem): void; hear(c: TextItem): void }

function CueList({ list }: { list: TextItem[] }) {
  const open = useSignal<Id>(''), heard = useSignal<Id>(''), next = useRef<{ id: Id; at: number } | null>(null); // the line with tools under it, the one that is played alone, and where the cursor goes after a tool was used
  const box = useRef<HTMLDivElement>(null), cur = useComputed(() => { const at = thePlayer()?.time.value ?? 0; return captionsOf(project.value!).find((c) => at >= c.start && at < c.start + c.dur)?.id ?? ''; });
  const words = (id: Id) => box.current?.querySelector<HTMLTextAreaElement>(`[data-c="${id}"] textarea`);
  useSignalEffect(() => { const id = cur.value; if (id && !box.current?.contains(document.activeElement)) box.current?.querySelector(`[data-c="${id}"]`)?.scrollIntoView({ block: 'nearest' }); });
  useEffect(() => { const w = next.current, el = w && words(w.id); if (!el) return; next.current = null; el.focus(); el.setSelectionRange(w.at, w.at); });
  const rows = useRef<Rows>({
    cur, open, heard,
    cut(c) { const s = splitLine(project.peek()!, c.id, words(c.id)?.selectionStart ?? 0); if (!s) return say('cap_split_hint'); seal(); edit(s.p); next.current = { id: s.right, at: 0 }; },
    join(c, n) { seal(); edit((p) => joinLines(p, c.id, n.id)); next.current = { id: c.id, at: c.text.trim().length }; },
    more(c) { const s = lineAfter(project.peek()!, c.id); if (!s) return; seal(); edit(s.p); next.current = { id: s.id, at: 0 }; },
    hear(c) { const pl = thePlayer(), on = heard.peek() === c.id && pl?.playing.peek(); if (!pl) return; pl.pause(); if (on) return; heard.value = c.id; pl.until = c.start + c.dur - 0.02; void pl.play(c.start + 0.001); },
  });
  return <div class="cues" ref={box}>{list.map((c, k) => <CueRow key={c.id} c={c} n={list[k + 1]} r={rows.current} />)}</div>;
}

function CueRow({ c, n, r }: { c: TextItem; n?: TextItem; r: Rows }) {
  const on = useComputed(() => r.cur.value === c.id), open = useComputed(() => r.open.value === c.id), plays = useComputed(() => r.heard.value === c.id && !!thePlayer()?.playing.value);
  return (
    <div data-c={c.id} class={on.value ? 'on' : ''}>
      <button type="button" aria-label={`${t('listen')} ${tenths(c.start)}`} onMouseDown={(e) => { if (open.peek()) e.preventDefault(); }} onClick={() => r.hear(c)}><Icon n={plays.value ? 'pause' : 'play'} s={15} />{tenths(c.start)}</button>
      <textarea class="in" dir={wayOf(c.text)} rows={c.text.split('\n').length} value={c.text} aria-label={t('text')} {...fieldOf(c.id)}
        onFocus={(e) => { const row = e.currentTarget.parentElement, pl = thePlayer(); r.open.value = c.id; if (!plays.peek()) pl?.seek(c.start + 0.02); setTimeout(() => row?.scrollIntoView({ block: 'nearest' }), 350); /* once the keyboard is up */ }}
        onBlur={(e) => { seal(); if (!e.currentTarget.value.trim()) edit((p) => remove(p, [c.id])); }} />
      {/* the words keep the keyboard while these are touched */}
      {open.value && (
        <div class="cue-t" onMouseDown={(e) => e.preventDefault()}>
          <Act n="split" label={t('cap_split')} onClick={() => r.cut(c)} />
          {n && <Act n="combine" label={t('cap_join')} onClick={() => r.join(c, n)} />}
          <Act n="plus" label={t('cap_more')} onClick={() => r.more(c)} />
          <Act n="trash" label={t('delete')} onClick={() => { seal(); edit((p) => remove(p, [c.id])); }} />
        </div>
      )}
    </div>
  );
}

/** Plays from the line; every tap starts the next line. */
function Tapper({ lines, done }: { lines: string[]; done(c: Cue[]): void }) {
  const n = useSignal(0), starts = useRef<number[]>([]), pl = thePlayer()!, box = useRef<HTMLButtonElement>(null);
  useEffect(() => { box.current?.focus(); void pl.play(); return () => pl.pause(); }, []);
  const finish = () => {
    const p = project.peek()!, s = starts.current, end = Math.max(duration(p), (s.at(-1) ?? 0) + 3);
    done(toTheEnd(s.map((a, i) => ({ start: a, end: Math.min(s[i + 1] ?? Math.min(end, a + 5), a + 9), text: lines[i] })), p));
  };
  const tap = () => { haptic(12); starts.current.push(now()); n.value++; if (n.value >= lines.length) finish(); };
  return (
    <div class="tap">
      <button type="button" class="tapbig" ref={box} onPointerDown={(e) => { e.preventDefault(); tap(); }} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) tap(); } }}>
        <small>{t('cap_tap_hint')}</small>
        <b>{lines[n.value] ?? ''}</b>
        <span>{lines[n.value + 1] ?? ''}</span>
        <em>{n.value}/{lines.length}</em>
      </button>
      <Strip class="row acts">
        <button type="button" class="pill" onClick={() => { starts.current.pop(); n.value = Math.max(0, n.value - 1); pl.seek(Math.max(0, (starts.current.at(-1) ?? now()) - 0.5)); void pl.play(); }}><Icon n="undo" s={17} />{t('undo')}</button>
        <button type="button" class="pill" onClick={() => pl.toggle()}><Icon n={pl.playing.value ? 'pause' : 'play'} s={16} /></button>
        <button type="button" class="pill pri" onClick={finish}><Icon n="check" s={17} />{t('done')}</button>
      </Strip>
    </div>
  );
}
