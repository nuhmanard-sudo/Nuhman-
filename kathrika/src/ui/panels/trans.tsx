/** What joins two clips: the ready transitions, and one to put together from its parts. */
import { useSignal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { TRANSITIONS, transById } from '@/data';
import { HOWS, OWN0, ownRandom, TRANSITION_CATS } from '@/data/transitions';
import { newProject, transDur, type MediaItem, type OwnTrans, type Project, type TransRef } from '@/engine/model';
import { patch, setTransAll } from '@/engine/ops';
import { Icon } from '../icons';
import { nameOf, t, type Str } from '../i18n';
import { dropLook, keepLook, myLooks } from '../mine';
import { Item, useShelf } from '../shelf';
import { chooseNone, edit, panel, project, say, seal, sel, thePlayer } from '../state';
import { endOf, Thumb } from '../thumbs';
import { Cell, Chips, ColorRow, NoneCell, Sheet, Slider, Strip, TileName } from '../widgets';
import { EaseRow } from './clip';

const S = 68;
/** The parts with a slider: what it changes, its name, the least and the most, and how many steps make one. */
const PARTS: [key: 'move' | 'zoom' | 'turn' | 'blur' | 'soft' | 'shake' | 'split' | 'flash', name: Str, min: number, max: number, one: number, unit?: string][] = [
  ['move', 'distance', 0, 100, 100], ['zoom', 'zoom', -100, 100, 100], ['turn', 'rotation', -360, 360, 1, '°'], ['blur', 'blur', 0, 100, 100], ['soft', 'feather', 0, 100, 100],
  ['shake', 'shake', 0, 100, 100], ['split', 'split_colors', 0, 100, 100], ['flash', 'flash', 0, 100, 100],
];
const DIRS = [180, 225, 270, 315, 0, 45, 90, 135];

export function TransPanel() {
  const p = project.value!, at = p.main.findIndex((m) => m.id === sel.value), a = p.main[at], b = p.main[at + 1], cur = a?.trans;
  const shelf = useShelf('trans', TRANSITIONS, TRANSITION_CATS, [['own', t('q_own')]], (cur && transById(cur.id)?.cat) ?? TRANSITION_CATS[0][0]);
  /** A small project that shows a transition between the two clips. */
  const demo = useMemo(() => {
    const x = a && endOf(a, 'end'), y = b && endOf(b, 'start');
    return (trans: Omit<TransRef, 'dur'>): Project => newProject({ w: 320, h: 320, main: [{ ...x!, id: 'a', dur: 1.5, trans: { ...trans, dur: 0.9 } }, { ...y!, id: 'b', start: 0.6, dur: 1.6 }] });
  }, [a?.id, b?.id]);
  // the clip was only chosen to get here; left chosen, it would cover the join, and the transition could not be tapped again
  useEffect(() => () => { if (!panel.peek()) chooseNone(); }, []);
  const demos = useMemo(() => new Map(a && b ? TRANSITIONS.map((d) => [d.id, demo({ id: d.id })]) : []), [demo]);
  if (!a || !b) { queueMicrotask(() => { panel.value = null; }); return null; }
  const show = () => { const pl = thePlayer(), q = project.peek()!, m = q.main[at]; if (!pl || !m) return; const d = transDur(m, q.main[at + 1]), end = m.start + m.dur; pl.pause(); pl.until = end + 0.45; void pl.play(Math.max(0, end - d - 0.45)); };
  const put = (f: Omit<TransRef, 'dur'> & { dur?: number } | null) => { edit((q) => patch<MediaItem>(q, a.id, (x) => ({ ...x, trans: f ? { ...f, dur: f.dur ?? x.trans?.dur ?? transById(f.id)?.dur ?? 0.6 } : undefined }))); if (f) show(); };
  return (
    <Sheet title={t('transition')} tabs={shelf.tabs} onAll={p.main.length > 2 ? () => { edit((q) => setTransAll(q, cur)); say('applied_all'); } : undefined}>
      {cur && <Slider label={t('duration')} value={cur.dur} min={0.1} max={3} step={0.1} def={transById(cur.id)?.dur ?? 0.6} unit="s" onInput={(v) => edit((q) => patch<MediaItem>(q, a.id, (x) => ({ ...x, trans: x.trans && { ...x.trans, dur: v } })), 'trans')} />}
      {shelf.field}
      {shelf.at === 'own' ? (
        <>
          {cur?.own && <Maker key={a.id} id={a.id} tr={cur} own={cur.own} demo={demo} show={show} />}
          <div class="grid">
            <NoneCell on={!cur} onClick={() => put(null)} />
            <button type="button" class="cell pickbig" onClick={() => put({ id: 'own', own: OWN0 })}><span class="cell-p"><Icon n="plus" s={26} /></span><TileName name={t('make_own')} /></button>
            {myLooks.value.trans.map((l) => <Saved key={l.id} p={demo} own={l.own} name={l.name} on={cur?.own === l.own} onClick={() => put({ id: 'own', own: l.own, dur: l.dur })} hold={() => void dropLook('trans', l.id)} />)}
          </div>
          <p class="hint">{t('own_trans_hint')}</p>
        </>
      ) : (
        <div class="grid">
          <NoneCell on={!cur} onClick={() => put(null)} />
          {shelf.items.map((d) => <Item key={d.id} lib="trans" d={d} on={cur?.id === d.id} onClick={() => put({ id: d.id })}><Thumb p={demos.get(d.id)!} w={S} h={S} from={0.3} loop={1.5} /></Item>)}
        </div>
      )}
    </Sheet>
  );
}

function Saved({ p, own, ...cell }: { p: (tr: Omit<TransRef, 'dur'>) => Project; own: OwnTrans; name: string; on: boolean; onClick(): void; hold(): void }) {
  const small = useMemo(() => p({ id: 'own', own }), [p, own]);
  return <Cell {...cell}><Thumb p={small} w={S} h={S} from={0.3} loop={1.5} /></Cell>;
}

/** Everything about a transition of one's own. The picture stands in its middle while a slider moves; when the finger rests, it plays. */
function Maker({ id, tr, own, demo, show }: { id: string; tr: TransRef; own: OwnTrans; demo: (tr: Omit<TransRef, 'dur'>) => Project; show(): void }) {
  const wait = useRef(0), seen = useSignal(own);
  useEffect(() => () => clearTimeout(wait.current), []);
  const small = useMemo(() => HOWS.map((how) => demo({ id: 'own', own: { ...seen.value, how } })), [demo, seen.value]);
  const write = (f: Partial<OwnTrans>, tag: string) => edit((q) => patch<MediaItem>(q, id, (x) => ({ ...x, trans: x.trans && { ...x.trans, own: { ...(x.trans.own ?? OWN0), ...f } } })), tag);
  const rest = () => { const m = project.peek()?.main.find((x) => x.id === id); if (m?.trans?.own) seen.value = m.trans.own; show(); };
  const slide = (f: Partial<OwnTrans>, tag: string) => {
    write(f, tag);
    const q = project.peek()!, n = q.main.findIndex((x) => x.id === id), m = q.main[n];
    if (m) thePlayer()?.seek(m.start + m.dur - transDur(m, q.main[n + 1]) * 0.55);
    clearTimeout(wait.current);
    wait.current = window.setTimeout(rest, 600);
  };
  const tap = (f: Partial<OwnTrans>) => { clearTimeout(wait.current); write(f, ''); seal(); rest(); };
  return (
    <div class="maker">
      <Strip class="row acts">
        <button type="button" class="btn" onClick={() => tap(ownRandom())}><Icon n="shuffle" s={18} />{t('surprise')}</button>
        <button type="button" class="btn" onClick={() => void keepLook('trans', { dur: tr.dur, own })}><Icon n="save" s={18} />{t('save')}</button>
      </Strip>
      <Strip class="hows">{HOWS.map((how, n) => <Cell key={how} on={own.how === how} name={t(`h_${how}` as Str)} onClick={() => tap({ how })}><Thumb p={small[n]} w={S} h={S} from={0.3} loop={1.5} /></Cell>)}</Strip>
      <div class="row"><span class="sl-l">{t('direction')}</span><Chips value={String(own.dir)} onPick={(v) => tap({ dir: +v })} opts={DIRS.map((d) => [String(d), <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style={{ transform: `rotate(${d}deg)` }}><path d="M4 12h15M13 6l6 6-6 6" /></svg>, `${t('direction')} ${d}°`] as const)} /></div>
      {PARTS.map(([k, name, min, max, one, unit]) => <Slider key={k} label={t(name)} value={Math.round(own[k] * one)} min={min} max={max} step={one === 1 ? 5 : 1} def={0} unit={unit} onInput={(v) => slide({ [k]: v / one }, 'own-' + k)} />)}
      {own.flash > 0 && <ColorRow value={own.color} onPick={(color) => slide({ color }, 'own-color')} />}
      <h3>{t('ease')}</h3>
      <EaseRow v={own.e} onV={(e, tag) => (tag ? slide({ e }, 'own-e') : tap({ e }))} />
    </div>
  );
}
