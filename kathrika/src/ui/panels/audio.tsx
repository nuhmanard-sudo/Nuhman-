/** Sounds to put under a video: built-in music and effects, works by others from the internet, own files, and recording. */
import { signal, useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { commonsUrl, mustName, openverseUrl, readCommons, readOpenverse, type CommonsAnswer, type OpenverseAnswer, type Work } from '@/data/audio/online';
import { ensurePcm, soundLibrary, type SoundInfo, type SoundLibrary } from '@/engine/audio/pcm';
import { assets, deleteAsset, type Asset, importFile } from '@/engine/media/assets';
import { startRecording, type Recording } from '@/engine/media/tools';
import { duration } from '@/engine/model';
import { canRecord, fetchJson, haptic, NetError, stayAwake } from '@/platform';
import { addSound, chooseSound, isMute, SOUNDS } from '../actions';
import { Icon } from '../icons';
import { lang, nameOf, t, type Str } from '../i18n';
import { heard, hearFrom, hearing, hearLen, hearWait, hush, listen, soundError } from '../listen';
import { have, loadSongs, songs, stuck, take } from '../online';
import { inUse } from '../projects';
import { Long, star, starred, used, useShelf } from '../shelf';
import { calm, confirmBox, now, panel, project, say, thePlayer } from '../state';
import { clock } from '../timeline';
import { Chips, chooseFiles, Sheet, Strip } from '../widgets';

type Tab = 'music' | 'sfx' | 'net' | 'mine' | 'rec';
type Song = SoundInfo | Work;
const isWork = (s: Song): s is Work => 'credit' in s;

export function SoundPanel() {
  const tab = useSignal<Tab>((panel.value?.tab as Tab) ?? 'music'), lib = useSignal<SoundLibrary | null>(null), words = useSignal('');
  const l = lib.value, all: Song[] = [...(l?.music ?? []), ...songs.value], playing = thePlayer()?.playing.value;
  const music = useShelf<Song>('music', all, (l?.musicCats ?? []).filter((c) => all.some((s) => ('cat' in s && s.cat === c[0]) || ('cats' in s && s.cats?.includes(c[0]))))), hits = useShelf<SoundInfo>('sfx', l?.sfx ?? [], l?.sfxCats ?? []);
  useEffect(() => { void soundLibrary().then((x) => { lib.value = x; }); void loadSongs(); return hush; }, []);
  useEffect(() => { if (playing) hush(); }, [playing]);
  const kind = tab.value, go = (v: Tab) => { hush(); tab.value = v; };
  const put = (id: string, name: string, dur: number) => { hush(); addSound(id, name, dur); panel.value = null; };
  const use = async (id: string, name: string, dur?: number) => { let d = dur; if (!d) { try { const p = await ensurePcm(id); d = p.len / p.sr; } catch (e) { return say(soundError(e)); } } put(id, name, d); };
  const useWork = async (w: Work) => { hush(); const a = await take(w); if (!a) return; put(a.id, a.name, a.dur); if (mustName(w.credit)) say('name_maker', undefined, 5000); };
  const open = async (accept: string) => { hush(); const got = await chooseSound(accept); if (got) put(got.id, got.name, got.dur); };
  const online = (q: string) => (q ? <button type="button" class="pill seek" onClick={() => { words.value = q; go('net'); }}><Icon n="globe" s={17} />{t('find_net')}: {q}</button> : null);
  const shelf = kind === 'sfx' ? hits : music, first = kind === 'music' ? music.items.findIndex(isWork) : -1;
  return (
    <Sheet title={t('sound')} tall tabs={<Chips opts={[['music', t('music')], ['sfx', t('sfx')], ['net', t('net')], ['mine', t('mine')], ['rec', t('record')]]} value={kind} onPick={go} />}>
      {(kind === 'music' || kind === 'sfx') && (
        <>
          {l ? shelf.tabs : <p class="hint">{t('loading')}</p>}
          {shelf.field}
          <div class="snds">
            <Long<Song> key={kind + shelf.at} items={shelf.items} row={(s, i) => {
              if (isWork(s)) return <>{i === first && <p class="hint songs-n" key="note">{t('songs_note')}</p>}<WorkRow key={s.id} w={s} fav use={() => { used('music', s.id); void useWork(s); }} /></>;
              const id = `${kind}:${s.id}`;
              return <SoundRow key={id} id={id} fav={[starred(kind, s.id), () => star(kind, s.id)]} name={nameOf(s)} note={[s.bpm && `${s.bpm} BPM`, s.dur && short(s.dur)].filter(Boolean).join(' · ')} hear={() => listen(id)} use={() => { used(kind, s.id); void use(id, nameOf(s), s.dur); }} />;
            }} />
          </div>
          {online(shelf.q)}
        </>
      )}
      {kind === 'net' && <Online words={words.value} use={(w) => void useWork(w)} saved={() => void open(SOUNDS)} />}
      {kind === 'mine' && <Mine open={(accept) => void open(accept)} use={(a) => put(a.id, a.name, a.dur)} />}
      {kind === 'rec' && <Recorder />}
      {stuck.value && <Stuck />}
    </Sheet>
  );
}

const short = (s: number) => (s < 10 ? `${Math.max(0.1, s).toFixed(1)}s` : s < 60 ? `${Math.round(s)}s` : clock(s));

function SoundRow({ id, name, note, hear, use, fav, drop }: { id: string; name: string; note: ComponentChildren; hear(): void; use(): void; fav?: [boolean, () => void]; drop?: () => void }) {
  const on = hearing.value === id;
  return (
    <div class={`snd ${on ? 'on' : ''}`}>
      <button type="button" class="snd-p" aria-label={`${t('sound')}: ${name}`} onClick={hear}>{on && hearWait.value ? <i class="spin" /> : <Icon n={on ? 'stop' : 'play'} s={18} />}</button>
      <button type="button" class="snd-n" onClick={hear}><b>{name}</b><small>{on ? <Played /> : note}</small></button>
      {fav && <button type="button" class={`ib fav ${fav[0] ? 'on' : ''}`} aria-label={`${t('favs')}: ${name}`} aria-pressed={fav[0]} onClick={fav[1]}><Icon n="star" s={18} /></button>}
      {drop && <button type="button" class="ib fav" aria-label={`${t('delete')}: ${name}`} onClick={drop}><Icon n="trash" s={18} /></button>}
      <button type="button" class="ib add" aria-label={`${t('add')}: ${name}`} onClick={use}><Icon n="plus" s={22} /></button>
      {on && <Bar />}
    </div>
  );
}
const Played = () => <>{clock(heard.value)}{hearLen.value ? ` / ${clock(hearLen.value)}` : ''}</>;
/** How far it has played. Drag it to hear another part. */
function Bar() {
  const len = hearLen.value;
  return len > 3 ? <input class="snd-b" type="range" min={0} max={len} step={0.1} value={heard.value} aria-label={t('position')} style={{ '--at': `${(heard.value / len) * 100}%` }} onInput={(e) => hearFrom(+e.currentTarget.value)} /> : null;
}

/** A work by someone else. The cloud says that it is loaded from the internet. */
function WorkRow({ w, use, fav }: { w: Work; use(): void; fav?: boolean }) {
  const mine = have(w), by = fav ? '' : w.credit.by;
  return <SoundRow id={mine?.id ?? w.id} name={w.name} fav={fav ? [starred('music', w.id), () => star('music', w.id)] : undefined} hear={() => listen(mine?.id ?? w.id, mine ? undefined : w.url, w.dur)} use={use}
    note={<><Icon n={mine ? 'check' : 'cloud'} s={14} />{[w.dur && short(w.dur), w.bpm && `${w.bpm} BPM`, w.credit.lic, by].filter(Boolean).join(' · ')}</>} />;
}

/* ------------------------------------------------------------------ own files */

function Mine({ open, use }: { open(accept: string): void; use(a: Asset): void }) {
  const mine = [...assets.value.values()].filter((a) => a.kind === 'audio' && !a.gone).sort((a, b) => b.created - a.created);
  const drop = async (a: Asset) => {
    if (await inUse(a.id)) return say('file_used', undefined, 5000);
    if (await confirmBox(`${t('delete')}: ${a.name}?`, t('delete'), true)) { if (hearing.peek() === a.id) hush(); await deleteAsset(a.id); }
  };
  return (
    <>
      <Strip class="row acts"><button type="button" class="pill" onClick={() => open(SOUNDS)}><Icon n="music" s={18} />{t('from_phone')}</button><button type="button" class="pill" onClick={() => open('video/*')}><Icon n="extract" s={18} />{t('from_video')}</button></Strip>
      {!mine.length && <p class="hint">{t('mine_empty')}</p>}
      <div class="snds"><Long items={mine} row={(a) => <SoundRow key={a.id} id={a.id} name={a.name} note={[clock(a.dur), a.credit?.by].filter(Boolean).join(' · ')} hear={() => listen(a.id, undefined, a.dur)} use={() => use(a)} drop={() => void drop(a)} />} /></div>
    </>
  );
}

/* ------------------------------------------------------------------ searching the internet */

const IDEAS: [string, string, string][] = [['temple bell', 'Temple bell', 'അമ്പലമണി'], ['river', 'River', 'പുഴ'], ['frogs', 'Frogs', 'തവളകൾ'], ['elephant', 'Elephant', 'ആന'], ['train', 'Train', 'തീവണ്ടി'], ['market', 'Market', 'ചന്ത'], ['violin', 'Violin', 'വയലിൻ'], ['veena', 'Veena', 'വീണ'], ['tabla', 'Tabla', 'തബല'], ['Chopin', 'Chopin', 'ഷോപ്പാൻ'], ['Beethoven', 'Beethoven', 'ബീഥോവൻ'], ['waltz', 'Waltz', 'വാൾട്സ്']];
const SITES: [string, string, Str][] = [['Pixabay', 'https://pixabay.com/music/', 'site_both'], ['Mixkit', 'https://mixkit.co/free-stock-music/', 'site_both'], ['YouTube Audio Library', 'https://www.youtube.com/audiolibrary', 'site_yt'], ['Freesound', 'https://freesound.org/', 'site_fs'], ['Free Music Archive', 'https://freemusicarchive.org/', 'site_fma']];

interface Found { q: string; works: Work[]; busy: boolean; err?: string; commons?: number; ov?: number; asked?: boolean }
/** Stays while the panel is closed, so that a second sound from the same search is quick. */
const found = signal<Found | null>(null);
let turn = 0;
async function search(q: string, where: 'commons' | 'ov', more = false) {
  const mine = ++turn, had = found.peek(), old = more && had?.q === q ? had : null;
  found.value = { q, works: old?.works ?? [], commons: old?.commons, ov: old?.ov, asked: old?.asked, busy: true };
  const f = found.peek()!, add = (w: Work[]) => { const urls = new Set<string>(); return [...f.works, ...w].filter((x) => !urls.has(x.url) && urls.add(x.url)); };
  try {
    if (where === 'ov') {
      const r = readOpenverse(await fetchJson<OpenverseAnswer>(openverseUrl(q, f.ov ?? 1)));
      if (mine === turn) found.value = { ...f, works: add(r.works), ov: r.next, asked: true, busy: false };
      return;
    }
    // most of what is found may not be used in every video, so this may look through some pages
    let from = f.commons ?? 0, got: Work[] = [], next: number | undefined;
    for (let k = 0; k < 4 && got.length < 12; k++) {
      const r = readCommons(await fetchJson<CommonsAnswer>(commonsUrl(q, from)));
      if (mine !== turn) return;
      got = [...got, ...r.works]; next = r.next;
      if (next === undefined) break;
      from = next;
    }
    found.value = { ...f, works: add(got), commons: next, busy: false };
  } catch (e) { if (mine === turn) { if (!(e instanceof NetError)) console.error(e); found.value = { ...f, busy: false, err: soundError(e) }; } } // a network that fails is no fault of the app
}

function Online({ words, use, saved }: { words: string; use(w: Work): void; saved(): void }) {
  const f = found.value, text = useSignal(words || f?.q || '');
  const ask = (q: string) => { const v = q.trim(); if (!v) return; text.value = q; hush(); void search(v, 'commons'); };
  useEffect(() => { if (words && words !== found.peek()?.q) ask(words); }, []);
  return (
    <>
      <form class="row net-f" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); ask(text.value); }}>
        <label class="find"><Icon n="search" s={17} /><input class="in" type="search" enterkeyhint="search" placeholder={t('net_find')} aria-label={t('net_find')} value={text.value} onInput={(e) => { text.value = e.currentTarget.value; }} /></label>
        <button type="submit" class="btn pri" disabled={!text.value.trim()}>{t('search')}</button>
      </form>
      <p class="hint">{t('net_words')}</p>
      {!f && <Strip class="row acts ideas">{IDEAS.map(([q, en, ml]) => <button type="button" key={q} class="pill" onClick={() => ask(q)}>{lang.value === 'ml' ? ml : en}</button>)}</Strip>}
      {f && (
        <>
          <div class="snds"><Long key={f.q} items={f.works} row={(w) => <WorkRow key={w.id} w={w} use={() => use(w)} />} /></div>
          {f.busy && <p class="hint net-w"><i class="spin" />{t('loading')}</p>}
          {f.err && <p class="hint bad">{t(f.err as Str)}</p>}
          {!f.busy && !f.err && !f.works.length && <p class="hint">{t('none_found')}</p>}
          {!f.busy && (
            <Strip class="row acts">
              {(f.commons !== undefined || f.ov !== undefined) && <button type="button" class="pill" onClick={() => void search(f.q, f.ov !== undefined ? 'ov' : 'commons', true)}>{t('more')}</button>}
              {!f.asked && <button type="button" class="pill" onClick={() => void search(f.q, 'ov', true)}><Icon n="globe" s={17} />{t('net_ov')}</button>}
            </Strip>
          )}
          {!f.busy && !f.asked && <p class="hint">{t('net_ov_hint')}</p>}
        </>
      )}
      <h3>{t('sites')}</h3>
      <p class="hint">{t('sites_hint')}</p>
      <div class="sites">{SITES.map(([name, url, what]) => <a key={name} href={url} target="_blank" rel="noopener noreferrer"><span><b>{name}</b><small>{t(what)}</small></span><Icon n="out" s={18} /></a>)}</div>
      <Strip class="row acts"><button type="button" class="pill" onClick={saved}><Icon n="plus" s={18} />{t('add_saved')}</button></Strip>
      <p class="hint net-e">{t('net_not')}</p>
    </>
  );
}

/** For browsers that may play a file from another site but not read it. */
function Stuck() {
  const { work: w, done } = stuck.value!;
  useEffect(() => () => stuck.peek()?.done(null), []);
  const saved = async () => {
    const f = (await chooseFiles(SOUNDS, false))[0];
    if (!f) return;
    try {
      const a = await importFile(f, `${w.name}${/\.\w{2,5}$/.exec(f.name)?.[0] ?? ''}`, { credit: w.credit });
      if (a.kind === 'audio' || a.audio) done(a); else { void deleteAsset(a.id); say('err_here', undefined, 5000); }
    } catch { say('err_unreadable'); }
  };
  return (
    <div class="veil" onClick={(e) => { if (e.target === e.currentTarget) done(null); }}><div class="box" role="dialog" aria-label={w.name}>
      <p>{w.name}<small>{t('stuck')}</small></p>
      <a class="btn" href={w.url} target="_blank" rel="noopener noreferrer"><Icon n="out" s={18} />{t('open_file')}</a>
      <div class="box-b"><button type="button" class="btn" onClick={() => done(null)}>{t('cancel')}</button><button type="button" class="btn pri" onClick={() => void saved()}>{t('add_saved')}</button></div>
    </div></div>
  );
}

/* ------------------------------------------------------------------ recording */

/** Puts what was said into the film at the moment it was said, also when the screen it was recorded on has been closed by then. */
async function keepVoice(b: Blob, x: Voice) {
  const { r, film, from, moves } = x;
  try {
    const n = [...assets.peek().values()].filter((a) => /^(Voice|ശബ്ദം) \d+$/.test(a.name)).length + 1, a = await importFile(b, `${lang.peek() === 'ml' ? 'ശബ്ദം' : 'Voice'} ${n}`);
    await calm();
    if (project.peek()?.id !== film) return; // it lies with the person's own sounds
    // so many seconds were recorded before the film began to play, or after it where that is less than nothing
    const ahead = moves ? (moves - r.first(a.dur)) / 1000 : 0, skip = ahead > 0 && a.dur - ahead > 0.3 ? ahead : 0;
    if (!speaking.peek() || speaking.peek() === x) thePlayer()?.seek(from); // while somebody speaks again already, the film goes on
    addSound(a.id, a.name, a.dur - skip, { in: skip, start: from + Math.max(0, -ahead), dur: a.dur - skip, fadeOut: undefined, vol: 1 }); // all of it, also what a song would lose at the end of the film
    return true;
  } catch { say('err_unreadable'); }
}
/** The voice that somebody is speaking into the microphone, or that is still on its way into the film. */
export const speaking = signal<object | null>(null);
/** `plays`: the film goes along with it. `moves`: when it left the second `from`, in ms of the page's own clock. */
interface Voice { r: Recording; film: string; from: number; plays?: boolean; moves?: number }
function Recorder() {
  const rec = useRef<Voice | null>(null), busy = useRef(false), here = useRef(true), on = useSignal(false), level = useSignal(0), sec = useSignal(0);
  /** The recording ends and is kept: at the button, when the microphone is gone, and when the person closes the screen because they have said everything. */
  const finish = async () => {
    const x = rec.current, pl = thePlayer(), done = () => { if (speaking.peek() === x) speaking.value = null; };
    if (!x) return;
    rec.current = null; on.value = false;
    if (pl) { pl.pause(); pl.silent = false; }
    if (performance.now() - x.r.began < 400) { done(); return x.r.cancel(); } // touched by mistake
    busy.current = true; // the second tap of a double tap must not begin another one
    const late = setTimeout(done, 6000); // nobody is held here by a phone that never answers
    try { if ((await keepVoice(await x.r.stop(), x)) && here.current) panel.value = null; } finally { clearTimeout(late); done(); busy.current = false; }
  };
  useEffect(() => () => { here.current = false; void finish(); }, []);
  useEffect(() => {
    if (!on.value) return;
    const b = performance.now(), k = setInterval(() => { sec.value = (performance.now() - b) / 1000; }, 100), sleep = stayAwake();
    // behind another app, or with the screen off, a phone gives nothing but silence, and the film to which somebody speaks stands still
    const hide = () => { if (document.hidden && rec.current) { document.addEventListener('visibilitychange', () => say('mic_cut', undefined, 6000), { once: true }); void finish(); } };
    document.addEventListener('visibilitychange', hide);
    // The voice goes along with the film. When somebody stops that before its end, or lets it begin anew, the voice ends there: whatever comes after it would lie where it was not said
    const pl = thePlayer(); let over = false;
    const halt = pl?.playing.subscribe((v) => {
      const p = project.peek();
      if (!rec.current || !p || document.hidden) return;
      if (v ? over : rec.current.plays && pl.time.peek() < duration(p) - 0.05) void finish(); else over = !v;
    });
    return () => { clearInterval(k); sleep(); document.removeEventListener('visibilitychange', hide); halt?.(); };
  }, [on.value]);
  if (!canRecord()) return <p class="hint">{t('no_mic')}</p>;
  const toggle = async () => {
    haptic(16);
    if (rec.current) return finish();
    if (busy.current) return; // the phone still asks, or wakes the microphone, or the last one is being kept
    busy.current = true;
    // A film that plays goes on without its sound once the microphone is there, from where it was at this tap. One that is over begins anew, like with the button for playing, and is made ready until then
    const film = project.peek(); if (film && isMute(film)) thePlayer()?.seek(0); else thePlayer()?.pause();
    let r: Recording;
    try { r = await startRecording((v) => { level.value = v; }); } catch { return say('no_mic'); } finally { busy.current = false; }
    const p = project.peek(), pl = thePlayer();
    if (!here.current || !p || !pl || document.hidden) return r.cancel(); // or the person is gone
    const x: Voice = (rec.current = { r, film: p.id, from: isMute(p) ? 0 : now() });
    speaking.value = x; on.value = true;
    void r.done.then(() => { if (rec.current === x) { say('mic_cut', undefined, 6000); void finish(); } });
    if (duration(p) - x.from > 0.2) { pl.pause(); pl.silent = x.plays = true; await pl.play(x.from); if (pl.playing.peek()) x.moves = pl.passes(x.from); }
  };
  return (
    <div class="rec">
      <button type="button" class={on.value ? 'on' : ''} aria-label={t('record')} onClick={toggle} style={{ boxShadow: `0 0 0 ${4 + level.value * 26}px rgba(229,72,45,.22)` }}><i /></button>
      <p>{on.value ? `${t('recording')} ${clock(sec.value)}` : t('tap_record')}</p>
    </div>
  );
}
