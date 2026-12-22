/** Getting things in: photos, videos, moving backgrounds, music, sound effects, voice recording, and beats. */
import { useSignal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { SCENES } from '@/data';
import { SCENE_CATS } from '@/data/scenes';
import { ensurePcm, pcmNow, soundLibrary, SR, type Pcm, type SoundInfo, type SoundLibrary } from '@/engine/audio/pcm';
import { assetOf, assets, deleteAsset, importFile, type Asset } from '@/engine/media/assets';
import { startRecording } from '@/engine/media/tools';
import { duration, type AudioItem } from '@/engine/model';
import { assetIds, patch } from '@/engine/ops';
import { db } from '@/lib/db';
import type { Project } from '@/engine/model';
import { canRecord, haptic } from '@/platform';
import { addMain, addOver, addSound, cutMainToBeats, findBeatsSel, importAll, PICTURES, replaceWith, SOUNDS } from '../actions';
import { startFilming } from '../camera';
import { Icon } from '../icons';
import { lang, nameOf, t } from '../i18n';
import { confirmBox, edit, now, panel, project, say, selected, thePlayer, whole } from '../state';
import { Item, Long, star, starred, used, useShelf } from '../shelf';
import { Thumb } from '../thumbs';
import { clock } from '../timeline';
import { Cell, chooseFiles, Chips, Seg, Sheet, SWATCHES } from '../widgets';
import { setBg } from './clip';
import { demo } from './library';

const STOCK = SCENES.filter((s) => s.stock), STOCK_CATS = SCENE_CATS.filter((c) => STOCK.some((s) => s.cat === c[0]));

/* ------------------------------------------------------------------ photos and videos */

export function MediaPanel() {
  const to = panel.value?.tab ?? 'main', tab = useSignal<'mine' | 'stock' | 'color'>('mine'), shelf = useShelf('scene', STOCK, STOCK_CATS, [['all', t('all')]]), many = to === 'main' || to === 'over', picked = useSignal<string[]>([]);
  const list = [...assets.value.values()].filter((a) => (a.kind === 'video' || (a.kind === 'image' )) && ((to !== 'bg' && to !== 'cover') || a.kind === 'image')).sort((a, b) => b.created - a.created);
  const use = (l: Asset[]) => {
    if (!l.length) return;
    if (to === 'over') addOver(l);
    else if (to === 'replace') replaceWith(l[0]);
    else if (to === 'bg') { setBg({ t: 'image', asset: l[0].id }); panel.value = { id: 'canvas', tab: 'bg' }; }
    else if (to === 'cover') { edit((p) => ({ ...p, cover: { t: 0, asset: l[0].id } })); panel.value = { id: 'cover' }; }
    else addMain(l);
  };
  const open = async () => use((await importAll(await chooseFiles(to === 'bg' || to === 'cover' ? 'image/*' : PICTURES, many))).filter((a) => a.kind === 'video' || a.kind === 'image'));
  const tap = (id: string) => { if (!many) return use([assetOf(id)!]); picked.value = picked.value.includes(id) ? picked.value.filter((x) => x !== id) : [...picked.value, id]; };
  const drop = async (a: Asset) => {
    const used = (await db.all<Project>('projects').catch(() => [])).some((p) => assetIds(p).has(a.id)) || (whole() && assetIds(whole()!).has(a.id));
    if (!used && (await confirmBox(`${t('delete')}: ${a.name}?`, t('delete'), true))) await deleteAsset(a.id);
  };
  const scenes = useMemo(() => new Map(SCENES.map((s) => [s.id, demo('scene:' + s.id, {}, 6)])), []);
  return (
    <Sheet title={to === 'replace' ? t('replace') : to === 'cover' ? t('cover') : to === 'bg' ? t('background') : t('add')} tall tabs={to === 'bg' || to === 'cover' ? undefined : <Seg small opts={[['mine', t('mine')], ['stock', t('stock')], ['color', t('colors')]]} value={tab.value} onPick={(v) => { tab.value = v; }} />}>
      {tab.value === 'mine' && (
        <div class="grid big">
          <button type="button" class="cell pickbig" onClick={open}><span class="cell-p"><Icon n="plus" s={30} /></span><span class="cell-n">{t('choose_files')}</span></button>
          <button type="button" class="cell pickbig cam-i" onClick={() => startFilming((l) => use(to === 'bg' || to === 'cover' ? l.filter((a) => a.kind === 'image') : l))}><span class="cell-p"><Icon n="camera" s={27} /></span><span class="cell-n">{t('camera')}</span></button>
          {list.map((a) => <Cell key={a.id} on={picked.value.includes(a.id)} onClick={() => tap(a.id)} hold={() => drop(a)}><img src={a.thumb} alt="" loading="lazy" />{a.kind === 'video' && <em>{clock(a.dur)}</em>}{picked.value.includes(a.id) && <b>{picked.value.indexOf(a.id) + 1}</b>}</Cell>)}
        </div>
      )}
      {tab.value === 'stock' && <>{shelf.tabs}{shelf.field}<div class="grid big">{shelf.items.map((s) => <Item key={s.id} lib="scene" d={s} onClick={() => use([assetOf('scene:' + s.id)!])}><Thumb p={scenes.get(s.id)!} w={92} h={92} loop={6} /></Item>)}</div></>}
      {tab.value === 'color' && <div class="grid">{SWATCHES.map((c) => <Cell key={c} onClick={() => use([assetOf('color:' + c)!])}><i class="fillc" style={{ background: c }} /></Cell>)}</div>}
      {!!picked.value.length && <button type="button" class="btn pri float" onClick={() => use(picked.value.map((id) => assetOf(id)!).filter(Boolean))}>{t('add')} ({picked.value.length})</button>}
    </Sheet>
  );
}

/* ------------------------------------------------------------------ sounds */

/** The web version loads a recorded sound when it is first heard. */
const soundError = (e: unknown) => ((e as Error).message === 'no-net' ? 'no_net' : 'err_unreadable');
const stereo = (p: Pcm, from: number, sec: number): [Float32Array, Float32Array] => {
  const n = Math.max(1, Math.round(Math.min(sec, p.len / p.sr - from) * SR)), k = p.sr / SR, a = Math.round(from * p.sr);
  return [0, 1].map((c) => { const s = p.ch[Math.min(c, p.ch.length - 1)], o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = (s[a + Math.floor(i * k)] ?? 0) / 32768; return o; }) as [Float32Array, Float32Array];
};

export function SoundPanel() {
  const tab = useSignal<'music' | 'sfx' | 'mine' | 'rec'>((panel.value?.tab as 'sfx') ?? 'music'), lib = useSignal<SoundLibrary | null>(null), on = useSignal('');
  const songs = useShelf<SoundInfo>('music', lib.value?.music ?? [], lib.value?.musicCats ?? []), hits = useShelf<SoundInfo>('sfx', lib.value?.sfx ?? [], lib.value?.sfxCats ?? []);
  const node = useRef<AudioBufferSourceNode | null>(null), ask = useRef(0);
  useEffect(() => { void soundLibrary().then((l) => { lib.value = l; }); return () => stop(); }, []);
  const stop = () => { ask.current++; try { node.current?.stop(); } catch { /* ended already */ } node.current = null; on.value = ''; };
  /** Plays a sound from the library, or stops it on a second tap. */
  const hear = async (id: string) => {
    if (on.peek() === id) return stop();
    stop();
    const mine = ++ask.current;
    on.value = id;
    thePlayer()?.pause();
    try {
      const p = await ensurePcm(id);
      if (mine !== ask.current) return;
      const n = await thePlayer()?.audition(...stereo(p, 0, 45));
      if (mine !== ask.current) { n?.stop(); return; }
      if (n) { node.current = n; n.onended = () => { if (mine === ask.current) on.value = ''; }; }
    } catch (e) { on.value = ''; say(soundError(e)); }
  };
  const l = lib.value, kind = tab.value, shelf = kind === 'sfx' ? hits : songs;
  const use = async (id: string, name: string, dur?: number) => { stop(); let d = dur; if (!d) { try { const p = await ensurePcm(id); d = p.len / p.sr; } catch (e) { return say(soundError(e)); } } addSound(id, name, d); panel.value = null; };
  const mine = [...assets.value.values()].filter((a) => a.kind === 'audio').sort((a, b) => b.created - a.created);
  const open = async (accept: string) => { const got = (await importAll(await chooseFiles(accept, false)))[0]; if (!got) return; if (got.kind === 'video' ? !got.audio : got.kind !== 'audio') return say('err_unknown'); addSound(got.id, got.name, got.dur); panel.value = null; };
  return (
    <Sheet title={t('sound')} tall tabs={<Chips opts={[['music', t('music')], ['sfx', t('sfx')], ['mine', t('mine')], ['rec', t('record')]]} value={tab.value} onPick={(v) => { stop(); tab.value = v; }} />}>
      {(kind === 'music' || kind === 'sfx') && (
        <>
          {l ? shelf.tabs : <p class="hint">{t('loading')}</p>}
          {shelf.field}
          <div class="snds"><Long key={kind + shelf.at} items={shelf.items} row={(s) => { const id = `${kind}:${s.id}`; return <SoundRow key={id} id={id} fav={[starred(kind, s.id), () => star(kind, s.id)]} name={lang.value === 'ml' ? s.ml : s.name} note={[s.bpm && `${s.bpm} BPM`, s.dur && `${s.dur < 10 ? Math.max(0.1, s.dur).toFixed(1) : Math.round(s.dur)}s`].filter(Boolean).join(' · ')} on={on.value === id} hear={() => hear(id)} use={() => { used(kind, s.id); void use(id, lang.peek() === 'ml' ? s.ml : s.name, s.dur); }} />; }} /></div>
        </>
      )}
      {kind === 'mine' && (
        <>
          <div class="row acts"><button type="button" class="pill" onClick={() => open(SOUNDS)}><Icon n="music" s={18} />{t('from_phone')}</button><button type="button" class="pill" onClick={() => open('video/*')}><Icon n="extract" s={18} />{t('from_video')}</button></div>
          <div class="snds">{mine.map((a) => <SoundRow key={a.id} id={a.id} name={a.name} note={clock(a.dur)} on={on.value === a.id} hear={() => hear(a.id)} use={() => use(a.id, a.name, a.dur)} />)}</div>
        </>
      )}
      {kind === 'rec' && <Recorder />}
    </Sheet>
  );
}

function SoundRow({ id, name, note, on, hear, use, fav }: { id: string; name: string; note: string; on: boolean; hear(): void; use(): void; fav?: [boolean, () => void] }) {
  const p = on ? pcmNow(id) : undefined;
  return (
    <div class={`snd ${on ? 'on' : ''}`}>
      <button type="button" class="snd-p" aria-label={`${t('sound')}: ${name}`} onClick={hear}><Icon n={on ? 'stop' : 'play'} s={18} /></button>
      <button type="button" class="snd-n" onClick={hear}>{name}<small>{note}</small>{on && !p && <i class="spin" />}</button>
      {fav && <button type="button" class={`ib fav ${fav[0] ? 'on' : ''}`} aria-label={`${t('favs')}: ${name}`} aria-pressed={fav[0]} onClick={fav[1]}><Icon n="star" s={18} /></button>}
      <button type="button" class="ib add" aria-label={`${t('add')}: ${name}`} onClick={use}><Icon n="plus" s={22} /></button>
    </div>
  );
}

function Recorder() {
  const rec = useRef<Awaited<ReturnType<typeof startRecording>> | null>(null), on = useSignal(false), level = useSignal(0), from = useRef(0), sec = useSignal(0);
  useEffect(() => () => { rec.current?.cancel(); rec.current = null; const pl = thePlayer(); if (pl) { pl.silent = false; pl.pause(); } }, []);
  useEffect(() => { if (!on.value) return; const b = performance.now(), k = setInterval(() => { sec.value = (performance.now() - b) / 1000; }, 100); return () => clearInterval(k); }, [on.value]);
  if (!canRecord()) return <p class="hint">{t('no_mic')}</p>;
  const toggle = async () => {
    haptic(16);
    const pl = thePlayer()!;
    if (!on.peek()) {
      try { rec.current = await startRecording((v) => { level.value = v; }); } catch { return say('no_mic'); }
      from.current = now(); on.value = true;
      if (duration(project.peek()!) - from.current > 0.2) { pl.silent = true; void pl.play(from.current); }
      return;
    }
    const r = rec.current!;
    rec.current = null; on.value = false;
    pl.pause(); pl.silent = false;
    const b = await r.stop();
    try {
      const n = [...assets.peek().values()].filter((a) => /^(Voice|ശബ്ദം) \d+$/.test(a.name)).length + 1, a = await importFile(b, `${lang.peek() === 'ml' ? 'ശബ്ദം' : 'Voice'} ${n}`);
      pl.seek(from.current);
      addSound(a.id, a.name, a.dur || sec.peek(), { fadeOut: undefined, vol: 1 });
      panel.value = null;
    } catch { say('err_unreadable'); }
  };
  return (
    <div class="rec">
      <button type="button" class={on.value ? 'on' : ''} aria-label={t('record')} onClick={toggle} style={{ boxShadow: `0 0 0 ${4 + level.value * 26}px rgba(229,72,45,.22)` }}><i /></button>
      <p>{on.value ? `${t('recording')} ${clock(sec.value)}` : t('tap_record')}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ beats */

export function BeatsPanel() {
  const i = selected.value as AudioItem | null, bpm = useSignal<number | null>(null);
  void thePlayer()?.time.value;
  if (i?.kind !== 'audio') return null;
  const at = i.in + (now() - i.start) * i.speed, beats = i.beats ?? [], near = beats.find((b) => Math.abs(b - at) < 0.07 * i.speed);
  const set = (b: number[] | undefined) => edit((p) => patch<AudioItem>(p, i.id, (x) => ({ ...x, beats: b?.length ? b : undefined })));
  return (
    <Sheet title={t('beats')} onReset={beats.length ? () => set(undefined) : undefined}>
      <div class="row acts">
        <button type="button" class="pill" onClick={async () => { bpm.value = await findBeatsSel(); }}><Icon n="beat" s={18} />{t('find_beats')}</button>
        <button type="button" class="pill" onClick={() => { haptic(10); set(near !== undefined ? beats.filter((b) => b !== near) : [...beats, at].sort((a, b) => a - b)); }}><Icon n={near !== undefined ? 'minus' : 'plus'} s={18} />{near !== undefined ? t('del_beat') : t('add_beat')}</button>
        <button type="button" class="pill" onClick={() => thePlayer()?.toggle()}><Icon n={thePlayer()?.playing.value ? 'pause' : 'play'} s={16} /></button>
      </div>
      {!!bpm.value && <p class="hint">{Math.round(bpm.value)} {t('beats_found')}</p>}
      {beats.length > 1 && project.value!.main.length > 1 && <><h3>{t('cut_to_beat')}</h3><div class="row acts">{([[1, 'every_beat'], [2, 'every_2'], [4, 'every_4']] as const).map(([n, k]) => <button type="button" key={n} class="pill" onClick={() => cutMainToBeats(n)}>{t(k)}</button>)}</div></>}
    </Sheet>
  );
}
