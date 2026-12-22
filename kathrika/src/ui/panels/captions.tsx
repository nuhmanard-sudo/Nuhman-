/** Lyrics and captions: paste the lines, tap along with the song, mend them in a list. Reads SRT, VTT, LRC and ASS, writes SRT. */
import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { captionsOf, countWords, joinLines, replaceWords, splitLine } from '@/engine/captions';
import { duration, type Id, type TextItem } from '@/engine/model';
import { moveAll, patch, remove } from '@/engine/ops';
import { parseCues, toSrt, type Cue } from '@/lib/cues';
import { wayOf } from '@/engine/text/bidi';
import { keepMarks } from '@/engine/text/layout';
import { isMalayalam } from '@/ml/script';
import { haptic, hosted, saveFile } from '@/platform';
import { setCaptions } from '../actions';
import { Icon } from '../icons';
import { t } from '../i18n';
import { fromPasted } from '../malayalam';
import { edit, now, panel, project, say, seal, sel, thePlayer } from '../state';
import { clock } from '../timeline';
import { chooseFiles, Sheet } from '../widgets';

export function CaptionsPanel() {
  const p = project.value!, list = captionsOf(p), page = useSignal<'list' | 'write' | 'tap'>(list.length ? 'list' : 'write'), text = useSignal(''), finding = useSignal(false);
  const lines = text.value.split('\n').map((l) => l.trim()).filter(Boolean);
  const open = async () => { const [f] = await chooseFiles('.srt,.lrc,.vtt,.ass,.ssa,.txt,text/plain,application/x-subrip', false); if (!f) return; const s = await f.text(), cues = parseCues(s); if (cues.length) { setCaptions(cues); page.value = 'list'; } else if (s.trim()) { text.value = s; page.value = 'write'; } };
  const even = () => {
    const end = Math.max(duration(p), lines.length * 1.2) || lines.length * 2.5, all = lines.reduce((n, l) => n + l.length + 6, 0);
    let at = 0;
    setCaptions(lines.map((l) => { const d = ((l.length + 6) / all) * end, c = { start: at, end: at + d, text: l }; at += d; return c; }));
    page.value = 'list';
  };
  const save = async () => { const r = await saveFile(new Blob([toSrt(list)], { type: 'text/plain' }), `${p.name || 'captions'}.srt${hosted() ? '.txt' : ''}`); if (r === 'saved') say('saved'); else if (r === 'failed') say('save_failed'); };
  return (
    <Sheet title={t('captions')} tall extra={page.value === 'list' ? <button type="button" class="tx" onClick={() => { text.value = list.map((c) => c.text).join('\n'); page.value = 'write'; }}>{t('edit')}</button> : page.value === 'write' && list.length ? <button type="button" class="tx" onClick={() => { page.value = 'list'; }}>{t('back')}</button> : undefined}>
      {page.value === 'write' && (
        <>
          <textarea class="in ta tallta" dir={wayOf(text.value)} value={text.value} placeholder={t('cap_paste')} aria-label={t('captions')} onInput={(e) => { text.value = e.currentTarget.value; }}
            onPaste={async (e) => { const s = e.clipboardData?.getData('text/plain'); if (!s || isMalayalam(s) || /-->|\[\d+:\d+/.test(s)) return; e.preventDefault(); const el = e.currentTarget, a = el.selectionStart, b = el.selectionEnd, ml = await fromPasted(s); text.value = text.peek().slice(0, a) + (ml ?? s) + text.peek().slice(b); if (ml) say('fml_found'); }} />
          <div class="row acts">
            <button type="button" class="pill pri" disabled={!lines.length} onClick={() => { (document.activeElement as HTMLElement)?.blur(); const cues = parseCues(text.peek()); if (cues.length) { setCaptions(cues); page.value = 'list'; } else page.value = 'tap'; }}><Icon n="beat" s={18} />{t('cap_tap')}</button>
            <button type="button" class="pill" disabled={!lines.length} onClick={even}>{t('cap_even')}</button>
            <button type="button" class="pill" onClick={open}><Icon n="file" s={17} />{t('cap_open')}</button>
          </div>
        </>
      )}
      {page.value === 'tap' && <Tapper lines={lines} done={(c) => { if (c.length) setCaptions(c); page.value = c.length ? 'list' : 'write'; }} />}
      {page.value === 'list' && (
        <>
          <div class="row acts">
            <button type="button" class="pill" onClick={() => { const c = list[0]; if (c) { sel.value = c.id; thePlayer()?.seek(c.start + 0.05); panel.value = { id: 'text', tab: 'look' }; } }}><Icon n="style" s={18} />{t('cap_style')}</button>
            <button type="button" class="pill" onClick={save}><Icon n="download" s={17} />{t('cap_save')}</button>
            <button type="button" class="pill" onClick={open}><Icon n="file" s={17} />{t('cap_open')}</button>
            <button type="button" class={`pill ${finding.value ? 'on' : ''}`} aria-pressed={finding.value} onClick={() => { finding.value = !finding.value; }}><Icon n="search" s={17} />{t('find_replace')}</button>
            <button type="button" class="pill" onClick={() => { edit((q) => remove(q, list.map((c) => c.id))); page.value = 'write'; }}><Icon n="trash" s={17} />{t('clear')}</button>
          </div>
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
      <input class="in" dir="auto" value={what.value} placeholder={t('find')} aria-label={t('find')} onInput={(e) => { what.value = e.currentTarget.value; }} />
      <input class="in" dir="auto" value={to.value} placeholder={t('replace_with')} aria-label={t('replace_with')} onInput={(e) => { to.value = e.currentTarget.value; }} />
      <button type="submit" class="pill pri" disabled={!n}>{t('replace')}{n ? ` · ${n}` : ''}</button>
    </form>
  );
}

function CueList({ list }: { list: TextItem[] }) {
  const open = useSignal<Id>(''), next = useRef<{ id: Id; at: number } | null>(null); // the line with tools under it, and where the cursor goes after one was used
  const time = thePlayer()?.time.value ?? 0, box = useRef<HTMLDivElement>(null), cur = list.find((c) => time >= c.start && time < c.start + c.dur)?.id;
  useEffect(() => { if (cur && !box.current?.contains(document.activeElement)) box.current?.querySelector(`[data-c="${cur}"]`)?.scrollIntoView({ block: 'nearest' }); }, [cur]);
  const words = (id: Id) => box.current?.querySelector<HTMLTextAreaElement>(`[data-c="${id}"] textarea`);
  useEffect(() => { const w = next.current, el = w && words(w.id); if (!el) return; next.current = null; el.focus(); el.setSelectionRange(w.at, w.at); });
  const cut = (c: TextItem) => { const s = splitLine(project.peek()!, c.id, words(c.id)?.selectionStart ?? 0); if (!s) return say('cap_split_hint'); seal(); edit(s.p); next.current = { id: s.right, at: 0 }; };
  const join = (c: TextItem, n: TextItem) => { seal(); edit((p) => joinLines(p, c.id, n.id)); next.current = { id: c.id, at: c.text.trim().length }; };
  return (
    <div class="cues" ref={box}>
      {list.map((c, k) => (
        <div key={c.id} data-c={c.id} class={c.id === cur ? 'on' : ''}>
          <button type="button" onClick={() => thePlayer()?.seek(c.start + 0.02)}>{tenths(c.start)}</button>
          <textarea class="in" dir={wayOf(c.text)} rows={c.text.split('\n').length} value={c.text} aria-label={t('text')} onBlur={seal}
            onFocus={(e) => { const row = e.currentTarget.parentElement; open.value = c.id; thePlayer()?.seek(c.start + 0.02); setTimeout(() => row?.scrollIntoView({ block: 'nearest' }), 350); /* once the keyboard is up */ }}
            onInput={(e) => { const v = e.currentTarget.value; edit((p) => patch<TextItem>(p, c.id, (x) => ({ ...x, text: v, marks: keepMarks(x.text, v, x.marks) })), 'cue' + c.id); }} />
          {/* the words keep the keyboard while these are touched */}
          {open.value === c.id && (
            <div class="wrap" onMouseDown={(e) => e.preventDefault()}>
              <button type="button" class="pill" onClick={() => cut(c)}><Icon n="split" s={17} />{t('cap_split')}</button>
              {list[k + 1] && <button type="button" class="pill" onClick={() => join(c, list[k + 1])}><Icon n="combine" s={17} />{t('cap_join')}</button>}
              <button type="button" class="pill" aria-label={t('delete')} onClick={() => { seal(); edit((p) => remove(p, [c.id])); }}><Icon n="trash" s={17} /></button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** Plays from the line; every tap starts the next line. */
function Tapper({ lines, done }: { lines: string[]; done(c: Cue[]): void }) {
  const n = useSignal(0), starts = useRef<number[]>([]), pl = thePlayer()!, box = useRef<HTMLButtonElement>(null);
  useEffect(() => { box.current?.focus(); void pl.play(); return () => pl.pause(); }, []);
  const finish = () => {
    const s = starts.current, end = Math.max(duration(project.peek()!), (s.at(-1) ?? 0) + 3);
    done(s.map((a, i) => ({ start: a, end: Math.min(s[i + 1] ?? Math.min(end, a + 5), a + 9), text: lines[i] })));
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
      <div class="row acts">
        <button type="button" class="pill" onClick={() => { starts.current.pop(); n.value = Math.max(0, n.value - 1); pl.seek(Math.max(0, (starts.current.at(-1) ?? now()) - 0.5)); void pl.play(); }}><Icon n="undo" s={17} />{t('undo')}</button>
        <button type="button" class="pill" onClick={() => pl.toggle()}><Icon n={pl.playing.value ? 'pause' : 'play'} s={16} /></button>
        <button type="button" class="pill pri" onClick={finish}><Icon n="check" s={17} />{t('done')}</button>
      </div>
    </div>
  );
}
