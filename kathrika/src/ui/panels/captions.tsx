/** Lyrics and captions: paste the lines, then tap along with the song. Reads SRT, VTT, LRC and ASS, writes SRT. */
import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { duration, type TextItem } from '@/engine/model';
import { patch, remove } from '@/engine/ops';
import { parseCues, toSrt, type Cue } from '@/lib/cues';
import { isMalayalam } from '@/ml/script';
import { haptic, hosted, saveFile } from '@/platform';
import { captionsOf, setCaptions } from '../actions';
import { Icon } from '../icons';
import { t } from '../i18n';
import { fromPasted } from '../malayalam';
import { edit, now, panel, project, say, seal, sel, thePlayer } from '../state';
import { clock } from '../timeline';
import { chooseFiles, Sheet } from '../widgets';

export function CaptionsPanel() {
  const p = project.value!, list = captionsOf(p), page = useSignal<'list' | 'write' | 'tap'>(list.length ? 'list' : 'write'), text = useSignal('');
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
          <textarea class="in ta tallta" value={text.value} placeholder={t('cap_paste')} aria-label={t('captions')} onInput={(e) => { text.value = e.currentTarget.value; }}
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
            <button type="button" class="pill" onClick={() => { edit((q) => remove(q, list.map((c) => c.id))); page.value = 'write'; }}><Icon n="trash" s={17} />{t('clear')}</button>
          </div>
          <CueList list={list} />
        </>
      )}
    </Sheet>
  );
}

function CueList({ list }: { list: TextItem[] }) {
  const time = thePlayer()?.time.value ?? 0, box = useRef<HTMLDivElement>(null), cur = list.find((c) => time >= c.start && time < c.start + c.dur)?.id;
  useEffect(() => { if (cur && !box.current?.contains(document.activeElement)) box.current?.querySelector(`[data-c="${cur}"]`)?.scrollIntoView({ block: 'nearest' }); }, [cur]);
  return <div class="cues" ref={box}>{list.map((c) => <div key={c.id} data-c={c.id} class={c.id === cur ? 'on' : ''}><button type="button" onClick={() => thePlayer()?.seek(c.start + 0.02)}>{clock(c.start)}</button><textarea class="in" rows={c.text.split('\n').length} value={c.text} aria-label={t('text')} onFocus={() => thePlayer()?.seek(c.start + 0.02)} onInput={(e) => { const v = e.currentTarget.value; edit((p) => patch<TextItem>(p, c.id, (x) => ({ ...x, text: v })), 'cue' + c.id); }} onBlur={seal} /></div>)}</div>;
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
