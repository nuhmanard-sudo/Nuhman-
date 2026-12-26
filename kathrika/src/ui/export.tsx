/** Export: choose what comes out, watch it render, save or share. Everything happens on the phone. */
import { signal, useSignal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { duration, type Project } from '@/engine/model';
import { mediaBox } from '@/engine/gl/compositor';
import { assetOf } from '@/engine/media/assets';
import { coverShot } from '@/engine/cover';
import { bitrateFor, canHevc, Cancelled, easier, estimate, exportFrame, exportProject, sizeFor, wayOf, type ExportOpts, type Result } from '@/engine/export/export';
import { letGo } from '@/engine/export/filmFile';
import { inMp4 } from '@/engine/export/ways';
import { NoRoom, timesAway } from '@/engine/stop';
import { freeBytes, waiting } from '@/lib/db';
import { note as keepNote } from '@/lib/notes';
import { canShare, goOnBehind, haptic, isIOS, native, room, saveFile, shareFile, stayAwake, type SaveResult } from '@/platform';
import { adAfterFilm, adWaits, dropAd, showAd } from './ads';
import { Credits } from './credits';
import { Icon, type IconName } from './icons';
import { ofRoom, t } from './i18n';
import { cutShort, making } from './left';
import { reporting } from './report';
import { confirmBox, coverOf, hush, mayStop, now, project, sayKept, saveNow, thePlayer, unless } from './state';
import { dropThumbs } from './thumbs';
import { clock } from './timeline';
import { Seg, Slider, Toggle } from './widgets';

export const exporting = signal(false);
/** Closes this page the way its own button does. For the phone's back button. */
export const leaveExport = signal<(() => void) | null>(null);
/** Whether it has a film that is not ready yet, or that nobody has yet. */
export const unsaved = signal<(() => boolean) | null>(null);
/** Whether it says that a film could not be made. Nobody hears of that anywhere else, so it stays until somebody closes it. */
export const failed = signal<(() => boolean) | null>(null);
type Kind = 'video' | 'gif' | 'audio' | 'photo' | 'text';
const size = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(b > 2e7 ? 0 : 1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
const memo = (k: string, v?: string) => { try { if (v) localStorage.setItem('kathrika.x.' + k, v); return localStorage.getItem('kathrika.x.' + k); } catch { return null; } };

/** Free room that is needed until a file is in the gallery, in times its size, unless the phone knows better: once here, once on its way there and once in it. */
const COPIES = 3;
const SIZES = [480, 720, 1080, 1440, 2160], sizeName = (s: number) => (s === 2160 ? '4K' : s === 1440 ? '2K' : `${s}p`), filmName = (s: number, fps: number, both = fps > 30) => (both ? `${sizeName(s)}\u00a0${fps}` : sizeName(s));

/** Short side at which every point of the sharpest photo or video in it is still seen. 0 without any. */
function detail(p: Project, videos: boolean): number {
  let best = 0;
  for (const m of [...p.main, ...p.layers]) {
    const a = m.kind === 'media' ? assetOf(m.asset) : undefined;
    if (m.kind !== 'media' || !a?.w || !(a.kind === 'image' || (videos && a.kind === 'video'))) continue;
    const b = mediaBox(m, a.w, a.h, p.w, p.h);
    best = Math.max(best, (Math.min(p.w, p.h) * b.cw) / (b.w * m.tf.scale));
  }
  return best;
}
/** Short side at which nothing of the original pictures is lost, within what phones can draw. A single photo keeps its own size, small ones too. */
function wholeSide(p: Project): number {
  const best = Math.max(detail(p, false), p.main.length === 1 && !p.layers.some((l) => l.kind === 'media') ? 0 : 1080);
  const most = 4096 * Math.min(1, Math.min(p.w, p.h) / Math.max(p.w, p.h));
  return Math.round(Math.min(best || 1080, most) / 2) * 2;
}

/** The picture that stands for what comes out: the cover for a film, this moment for a photo, only the words for a text.
 *  `ready` is done when nothing is being drawn for it any more. */
function usePicture(p: Project, k: Kind, at: number) {
  const pic = useSignal(''), made = useRef(''), ready = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    if (k === 'audio') return;
    let on = true;
    const film = k === 'video', s = (film && coverShot(p)) || { p, at: film ? Math.min(duration(p) * 0.3, 1.2) : at };
    if (!pic.peek() && film) { const c = coverOf?.(p); if (c?.whole) pic.value = c.url; }
    ready.current = exportFrame(s.p, s.at, 540, k === 'text', k === 'text' ? 'image/png' : 'image/jpeg').then((b) => { if (!on) return; const old = made.current; pic.value = made.current = URL.createObjectURL(b); if (old) setTimeout(() => URL.revokeObjectURL(old), 1500); }, () => { /* the small one stays */ });
    return () => { on = false; };
  }, [p, k]);
  useEffect(() => () => { if (made.current) URL.revokeObjectURL(made.current); }, []);
  return { pic: pic.value, ready };
}

/** How loud a finished sound is from its beginning to its end, as bars. */
async function barsOf(b: Blob, n = 72): Promise<number[]> {
  const pcm = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await b.arrayBuffer()), c = pcm.getChannelData(0), w = c.length / n, l: number[] = [];
  for (let i = 0; i < n; i++) { let m = 0; for (let k = Math.floor(i * w), e = Math.floor((i + 1) * w), step = Math.max(1, Math.floor(w / 400)); k < e; k += step) m = Math.max(m, Math.abs(c[k])); l.push(m); }
  const top = Math.max(0.001, ...l);
  return l.map((v) => v / top);
}

/** The finished film or sound: tapped, it plays. The line below searches in it. */
function Watch({ r, url, ratio, pic }: { r: Result; url: string; ratio: number; pic: string }) {
  const el = useRef<HTMLVideoElement>(null), on = useSignal(false), at = useSignal(0), len = useSignal(0), bars = useSignal<number[]>([]), film = r.mime.startsWith('video');
  const flip = () => { const m = el.current; if (!m) return; haptic(8); if (m.paused) void m.play().catch(() => {}); else m.pause(); };
  useEffect(() => { if (!on.value) return; let id = 0; const tick = () => { at.value = el.current?.currentTime ?? 0; id = requestAnimationFrame(tick); }; tick(); return () => cancelAnimationFrame(id); }, [on.value]);
  useEffect(() => { let here = true; if (!film) barsOf(r.blob).then((l) => { if (here) bars.value = l; }, () => { /* only the line then */ }); return () => { here = false; }; }, [r]);
  const live = { ref: el, src: url, onPlay: () => { on.value = true; }, onPause: () => { on.value = false; }, onEnded: () => { at.value = 0; }, onDurationChange: (e: Event) => { const d = (e.currentTarget as HTMLMediaElement).duration; if (Number.isFinite(d)) len.value = d; } };
  const share = `${len.value ? (at.value / len.value) * 100 : 0}%`, line = useMemo(() => bars.value.map((v, i) => `M${i * 4 + 2} ${50 - Math.max(1.5, v * 44)}V${50 + Math.max(1.5, v * 44)}`).join(''), [bars.value]);
  return (
    <>
      <div class={film ? 'xp-v' : 'xp-v xp-w'} style={{ aspectRatio: String(film ? ratio : 3), '--at': share }} onClick={flip}>
        {film ? <video {...live} poster={pic || undefined} playsInline loop preload="auto" /> : <><audio {...live} preload="auto" /><svg viewBox="0 0 288 100" preserveAspectRatio="none" aria-hidden="true"><path d={line} /><path d={line} class="p" /></svg></>}
        {film && !on.value && <i class="xp-o"><Icon n="play" s={34} /></i>}
      </div>
      <div class="xp-l">
        <button type="button" class="ib" aria-label={t(on.value ? 'pause' : 'play')} onClick={flip}><Icon n={on.value ? 'pause' : 'play'} s={26} /></button>
        <input type="range" class="line" min={0} max={len.value || 1} step="any" value={at.value} style={{ '--at': share }} aria-label={t('time')} onInput={(e) => { at.value = +e.currentTarget.value; if (el.current) el.current.currentTime = at.value; }} />
        <span>{clock(at.value)} / {clock(len.value)}</span>
      </div>
    </>
  );
}

const KINDS: [Kind, IconName, 'as_video' | 'as_gif' | 'as_audio' | 'as_photo' | 'text'][] = [['video', 'film', 'as_video'], ['gif', 'gif', 'as_gif'], ['audio', 'music', 'as_audio'], ['photo', 'image', 'as_photo'], ['text', 'text', 'text']];

export function ExportScreen() {
  const was = useRef(cutShort.peek()).current; // the app was closed over this one
  const p = project.value!, still = !!p.photo, full = still ? wholeSide(p) : 0, side = useSignal(Math.min(full, +(memo('side') ?? 9999))), png = useSignal(memo('png') === '1'), kind = useSignal<Kind>(still ? 'photo' : 'video'), short = useSignal(was?.short ?? +(memo('short') ?? 1080)), fps = useSignal(was?.fps ?? +(memo('fps') ?? 30)), q = useSignal((memo('q') as 'normal' | 'own') ?? 'normal'); const way = useSignal<{ mp4: boolean; hevc: boolean; at30: boolean } | null>(null), most = useMemo(() => detail(p, true), [p]), mbps = useSignal(+(memo('mbps') ?? 12)), hevc = useSignal<boolean | null>(null), front = useSignal(memo('cov') !== '0');
  const run = useSignal<{ done: number; left?: number; cut?: boolean } | null>(null), res = useSignal<Result | null>(null), bad = useSignal<{ short: number; fps: number; why: string; closed?: boolean } | null>(was && { ...was, why: `${filmName(was.short, was.fps)} · ${Math.round(was.done * 100)}%`, closed: true }), took = useSignal(0), url = useSignal(''), saved = useSignal(''), moving = useSignal<{ to: 'save' | 'share'; done?: number } | null>(null), going = useRef<Promise<unknown> | null>(null), stop = useRef<AbortController | null>(null), here = useRef(true), leaving = useRef(false), at = useRef(now()), passed = useRef(false), fell = useRef(false), began = useRef(0);
  useEffect(() => { cutShort.value = null; void canHevc(p).then((ok) => { if (ok) hevc.value = memo('hevc') === '1'; }); return () => { stop.current?.abort(); here.current = false; dropAd(); }; }, []);
  useEffect(() => {
    if (!res.value) return;
    const r = res.value, u = URL.createObjectURL(r.blob);
    url.value = u;
    return () => {
      URL.revokeObjectURL(u); url.value = '';
      // its file goes with it, but not while it is on its way, and a browser may still be copying it when it has said yes
      void Promise.resolve(going.current).then(() => setTimeout(() => void letGo(r.blob), native() ? 0 : 300e3));
    };
  }, [res.value]);
  const k = kind.value, shot = usePicture(p, k, at.current), end = duration(p), gifFrom = Math.min(at.current, Math.max(0, end - 0.5));
  const opts: ExportOpts = k === 'gif' ? { kind: 'gif', short: Math.min(short.value, 480), fps: 15, quality: 'normal', from: gifFrom, to: Math.min(end, gifFrom + 6) } : { kind: k === 'audio' ? 'audio' : 'video', short: short.value, fps: fps.value, quality: q.value === 'own' ? 'normal' : q.value, mbps: q.value === 'own' ? mbps.value : undefined, hevc: hevc.value || undefined, cover: front.value && !!p.cover };
  const free = useSignal<number | undefined>(undefined), copies = useSignal(COPIES);
  useEffect(() => {
    const look = () => { if (!document.hidden && !run.peek()) void freeBytes().then((n) => { free.value = n; }); };
    void room().then((r) => { copies.value = r?.copies ?? COPIES; }, () => {});
    look();
    document.addEventListener('visibilitychange', look); // back from the gallery or the phone's settings, perhaps with more room
    return () => document.removeEventListener('visibilitychange', look);
  }, [!!run.value]);
  // what this phone makes of the chosen size
  useEffect(() => {
    if (k !== 'video') return;
    let on = true;
    void (async () => {
      const w = await wayOf(p, opts), mp4 = !!w && inMp4(w), slow = w && !mp4 && opts.fps > 30 ? await wayOf(p, { ...opts, fps: 30 }) : null;
      if (on) way.value = w && { mp4, hevc: w.codec === 'hevc', at30: !!slow && inMp4(slow) };
    })();
    return () => { on = false; };
  }, [k, short.value, fps.value, q.value, mbps.value, hevc.value]);
  const go = async (other?: { short: number; fps: number }) => {
    if (other) { short.value = other.short; fps.value = other.fps; }
    memo('short', String(short.value)); if (still) { memo('side', side.value >= full ? '9999' : String(side.value)); memo('png', png.value ? '1' : '0'); } memo('fps', String(fps.value)); memo('q', q.value); memo('mbps', String(mbps.value)); memo('cov', front.value ? '1' : '0'); if (hevc.value !== null) memo('hevc', hevc.value ? '1' : '0');
    bad.value = null; fell.current = false; saved.value = ''; passed.current = false; began.current = performance.now(); run.value = { done: 0 };
    stop.current = new AbortController();
    thePlayer()?.pause();
    const film = k === 'video', from = performance.now(), aways = timesAway(), behind = k === 'photo' || k === 'text' ? null : goOnBehind(t(film ? 'exporting' : 'exporting_file'), p.name || t('untitled'));
    await Promise.all([saveNow(), Promise.race([shot.ready.current, new Promise((r) => setTimeout(r, 2500))])]);
    dropThumbs();
    const sleep = stayAwake(), mark = (done: number) => { if (film) making({ short: short.peek(), fps: fps.peek(), done }); };
    let marked = 0, end = '';
    mark(0);
    try {
      if (k === 'photo' || k === 'text') {
        const s = still ? side.value : Math.min(2160, Math.max(short.value, 1080)), flat = k === 'photo' && !(still && png.value), missing: string[] = [], blob = await exportFrame(p, at.current, s, k === 'text', flat ? 'image/jpeg' : 'image/png', k === 'text', missing), [w, h] = sizeFor(p, s);
        res.value = { blob, ext: flat ? 'jpg' : 'png', mime: blob.type, w, h, missing };
      } else {
        const made = await exportProject(p, other && film ? { ...opts, ...other } : opts, (x) => {
          run.value = x.stage === 'cut' ? { done: x.done, cut: true } : { done: x.stage === 'sound' ? x.done * 0.05 : x.stage === 'finish' ? 1 : 0.05 + x.done * 0.95, left: x.left };
          behind?.tell(run.value.done);
          if (Math.abs(run.value.done - marked) >= 0.02) mark(marked = run.value.done);
        }, stop.current.signal);
        const unread = made.missing.some(Boolean) && !!waiting.peek(); // on a full phone even what is there cannot be read. A file that is gone for good has no name any more
        if (!here.current || unread) void letGo(made.blob);
        if (!here.current) throw new Cancelled(); // stopped at the very end: nobody hears of a film that is not there
        if (unread) throw new NoRoom();
        took.value = (performance.now() - from) / 1000;
        const r = (res.value = made), less = ([[r.missing, 'files missing'], [r.silent, 'sounds missing'], [r.uncut, 'kept the background']] as const).filter(([l]) => l?.length).map(([l, what]) => `, ${l!.length} ${what}`).join('');
        end = `made in ${took.value.toFixed(1)} s with ${r.way ?? 'the recorder'}, ${size(r.blob.size)}${less}${r.pace ? `; ${r.pace}` : ''}`;
        if (film) void adAfterFilm();
        // whoever is in another app finds the film in the gallery, whatever becomes of this one until they are back
        if (behind && document.hidden) await Promise.race([save(true), new Promise((r) => setTimeout(r, 240000))]);
      }
      try { navigator.vibrate?.([30, 60, 30]); } catch { /* no motor */ }
    } catch (e) {
      const at = `${((performance.now() - from) / 1000).toFixed(1)} s, ${Math.round((run.peek()?.done ?? 0) * 100)} %`;
      if (e instanceof Cancelled) end = `stopped by hand after ${at}`;
      else { console.error(e); fell.current = true; bad.value = { short: short.value, fps: fps.value, why: (e as Error).message || 'error' }; if (e instanceof NoRoom) hush(); end = `failed after ${at}: ${bad.value.why}`; }
    }
    sleep(); making();
    if (k !== 'photo' && k !== 'text') keepNote('film', `${film ? `${short.peek()}p ${fps.peek()}` : k}, ${Math.round(duration(p))} s long, ${end}${timesAway() > aways ? ', partly behind another app' : ''}`);
    behind?.end(res.value || bad.value ? { title: t(bad.value ? 'export_failed' : film ? 'film_ready' : 'export_done'), text: `${p.name || t('untitled')}${saved.value ? ` · ${t('in_gallery')}` : ''}` } : undefined);
    run.value = null; stop.current = null;
  };
  const name = () => `${(p.name || 'Kathrika').replace(/[\\/:*?"<>|]+/g, ' ').trim()} ${new Date().toLocaleString('sv').slice(0, 16).replace(/[-: ]/g, '')}.${res.value!.ext}`;
  /** A long film takes a while to get there, and the button counts along. */
  const move = async (to: 'save' | 'share', safe = false): Promise<SaveResult | null> => {
    if (moving.peek()) return null;
    const since = performance.now(), tell = (done: number) => { if (performance.now() - since > 300) moving.value = { to, done }; };
    moving.value = { to };
    // a large film takes a minute, and a phone may close an app that has gone behind another one: then nothing of it would be there. While it is being made that is taken care of already
    const f = res.value!.blob, behind = !safe && f.size > 30e6 ? goOnBehind(t('saving'), name()) : null, sleep = stayAwake();
    const way = (to === 'save' ? saveFile : shareFile)(f, name(), (done) => { tell(done); behind?.tell(done); });
    going.current = way.catch(() => {});
    let r: SaveResult | undefined;
    try { return (r = await way); } finally { moving.value = null; sleep(); behind?.end(r === 'saved' ? { title: t(k === 'video' ? 'film_ready' : 'export_done'), text: `${p.name || t('untitled')} · ${t('in_gallery')}` } : undefined); }
  };
  /** Whether that film is still the one on this page. Somebody may have gone on to the next one while it was on its way. */
  const shown = (b?: Blob) => res.peek()?.blob === b;
  const save = async (safe = false) => { const b = res.peek()?.blob, r = await move('save', safe); if (r && sayKept(r) && shown(b)) saved.value = r; };
  // in the phone apps nobody hears whether something was chosen in the sheet, or it was closed again
  const share = async () => { const b = res.peek()?.blob, r = await move('share'); if (r === 'shared') { if (!native() && shown(b)) passed.current = true; } else if (r) sayKept(r); };
  const saveCover = async () => { const s = coverShot(p); if (!s) return; const b = await exportFrame(s.p, s.at, Math.min(2160, Math.max(short.value, 1080)), false, 'image/jpeg'), o = await saveFile(b, name().replace(/\.\w+$/, ' cover.jpg')); sayKept(o); };
  const loses = () => k !== 'photo' && k !== 'text' && !!(run.peek() || (res.peek() && !saved.peek() && !passed.current));
  /** Minutes of work: neither the phone's back button nor a slip of the finger throws them away. True when there is nothing to lose, or the person says so. */
  const mayGo = async () => {
    if (leaving.current || !loses()) return true;
    return run.peek() ? mayStop(run) : unless(confirmBox(t('leave_film'), t('leave_it'), true), () => (saved.value ? true : undefined)); // it may be on its way to the gallery
  };
  const close = async () => {
    if (!(await mayGo())) return;
    stop.current?.abort();
    if (adWaits() && !leaving.current) { // pressed once more, it closes at once
      leaving.current = true;
      for (const m of document.querySelectorAll<HTMLMediaElement>('.xp video, .xp audio')) m.pause();
      await showAd();
      if (!here.current) return;
    }
    exporting.value = false; thePlayer()?.redraw();
  };
  useLayoutEffect(() => { leaveExport.value = () => void close(); unsaved.value = loses; failed.value = () => fell.current || !!bad.peek(); }); // something else may have been chosen under the message since
  const r = res.value, ratio = p.w / p.h, names = k === 'video' || k === 'audio';
  // after a failure: once more, or in one tap the next easier size, unless another one was chosen meanwhile
  const b = bad.value, noRoom = b?.why === new NoRoom().message, again = b && (k !== 'video' || (b.short === short.value && b.fps === fps.value)), less = again && k === 'video' ? easier(b.short, b.fps) : null;
  // what comes out, in two short lines
  const px = (s: number) => sizeFor(p, s).join(' × '), facts = k === 'video' ? [`${px(short.value)}${way.value ? ` · ${way.value.mp4 ? 'MP4' : 'WebM'}` : ''}`, `${clock(end)} · ${t('about')} ${size(estimate(p, opts))}`] : k === 'gif' ? [`${px(opts.short)} · GIF`, `${clock(opts.to! - opts.from!)} · ${t('about')} ${size(estimate(p, opts))}`] : k === 'audio' ? [t('as_audio'), `${clock(end)} · ${t('about')} ${size(estimate(p, opts))}`] : [`${px(still ? side.value : Math.min(2160, Math.max(short.value, 1080)))} · ${k === 'photo' && !(still && png.value) ? 'JPG' : 'PNG'}`, still ? '' : `${t('time')} ${clock(at.current)}`];
  const need = k === 'photo' || k === 'text' ? 0 : estimate(p, opts) * copies.value + 20e6, sent = (to: 'save' | 'share') => (moving.value?.to === to && moving.value.done !== undefined ? `${Math.round(moving.value.done * 100)}%` : null);
  const note = () => {
    const w = way.value, enough = SIZES.find((s) => s > most * 0.9);
    if (w && !w.mp4) return ` ${t('size_webm')}${w.at30 ? ` ${t('size_30')}` : ''}`;
    if (w?.hevc && !hevc.value) return ` ${t('size_hevc')}`;
    return most && enough && short.value > 1080 && enough < short.value ? ` ${t('size_enough').replace('{n}', sizeName(enough))}` : '';
  };
  return (
    <div class="xp" role="dialog" aria-label={t('export')}>
      <header class="top"><button type="button" class="ib" aria-label={t('close')} onClick={() => void close()} disabled={!!run.value}><Icon n="close" /></button><b>{r ? t('export_done') : run.value ? t(k === 'video' ? 'exporting' : 'exporting_file') : t('export')}</b></header>
      {r ? (
        <>
          <div class="xp-b">
            {!url.value ? null : r.mime.startsWith('image') ? <div class={`xp-v ${k === 'text' ? 'see' : ''}`} style={{ aspectRatio: String(ratio) }}><img src={url.value} alt="" /></div> : <Watch r={r} url={url.value} ratio={ratio} pic={shot.pic} />}
            <p class="hint">{r.w ? `${r.w} × ${r.h} · ` : ''}{size(r.blob.size)} · {r.ext.toUpperCase()}{k === 'video' && took.value > 0 && <><br />{t('took').replace('{n}', clock(took.value))}</>}</p>
            {!!r.missing.length && <p class="hint bad">{t('missing_files')}: {r.missing.map((n) => n || t('file_unknown')).join(', ')}</p>}
            {!!r.silent?.length && <p class="hint bad">{t('sound_lost')}: {r.silent.join(', ')}</p>}
            {!!r.uncut?.length && <p class="hint bad">{t('cut_left')}: {r.uncut.join(', ')}</p>}
            {names && <Credits p={p} made />}
            <div class="xp-m">
              {k === 'video' && p.cover && <button type="button" class="pill" onClick={() => void saveCover()}><Icon n="image" s={18} />{t('save_cover')}</button>}
              <button type="button" class="tx" onClick={() => void mayGo().then((ok) => { if (ok) { dropAd(); res.value = null; } })}>{t('change_it')}</button>
            </div>
          </div>
          <footer class="xp-f xp-a">
            {canShare(r.blob, name()) && <button type="button" class="btn big" disabled={!!moving.value} onClick={() => void share()}><Icon n="share" s={21} />{sent('share') ?? t('share')}</button>}
            <button type="button" class="btn pri big" disabled={!!moving.value} onClick={() => void save()}><Icon n={saved.value ? 'check' : 'download'} s={21} />{sent('save') ?? t(saved.value ? 'saved' : 'save_phone')}</button>
          </footer>
        </>
      ) : run.value ? (
        <>
          <div class="xp-b xp-r">
            <div class={`xp-v xp-d ${k === 'text' ? 'see' : ''}`} style={{ aspectRatio: String(k === 'audio' ? 3 : ratio), '--at': `${run.value.done * 100}%` }}>
              {k !== 'audio' && shot.pic ? <><img src={shot.pic} alt="" /><img src={shot.pic} alt="" class="p" /></> : <Icon n={k === 'audio' ? 'music' : 'film'} s={44} />}
            </div>
            <b>{Math.round(run.value.done * 100)}%</b>
            <p>{run.value.cut ? t('cutting') : run.value.left !== undefined ? `${clock(run.value.left)} ${t('left')}` : ' '}</p>
            <p class="hint">{t(native() === 'android' ? 'go_behind' : isIOS ? 'go_wait' : 'keep_open')}</p>
          </div>
          {/* it has come up where the button was that began all this: the second tap of a double tap is not meant for it */}
          <footer class="xp-f"><button type="button" class="btn big" onClick={() => { if (performance.now() - began.current > 1000) stop.current?.abort(); }}>{t('cancel')}</button></footer>
        </>
      ) : (
        <>
          <div class="xp-b">
            {b && (
              <div class="xp-e" role="alert">
                <Icon n="warn" s={22} />
                <div><b>{b.closed ? t('cut_short') : noRoom ? t(ofRoom('no_space')) : k === 'video' ? t('too_much').replace('{n}', filmName(b.short, b.fps)) : t('export_failed')}</b><span>{t(b.closed ? 'safe_again' : noRoom ? ofRoom('no_space_film') : b.why.startsWith('no answer') ? 'try_restart' : 'try_lower')}</span><small>{noRoom ? free.value !== undefined && free.value >= need && t('room_left').replace('{n}', size(free.value)) : b.why}</small><button type="button" class="tx" onClick={() => { reporting.value = true; }}>{t('report')}</button></div>
              </div>
            )}
            <div class="xp-h">
              <div class={`xp-i ${k === 'text' ? 'see' : ''}`} style={{ aspectRatio: String(k === 'audio' ? 1 : ratio) }}>{k === 'audio' ? <Icon n="music" s={30} /> : shot.pic && <img src={shot.pic} alt="" />}</div>
              <div><b dir="auto">{p.name || t('untitled')}</b>{facts.map((x) => x && <span key={x}>{x}</span>)}</div>
            </div>
            {(free.value ?? Infinity) < need && <p class="hint bad">{t(ofRoom('room_short')).replace('{n}', size(need)).replace('{m}', size(free.value!))}</p>}
            <div class="xp-k"><Seg opts={KINDS.filter((x) => !still || x[0] === 'photo' || x[0] === 'text').map(([v, n, l]) => [v, <><Icon n={n} s={22} />{t(l)}</>, t(l)] as const)} value={k} onPick={(v) => { kind.value = v; bad.value = null; }} /></div>
            {still && k === 'photo' && (
              <>
                <h3>{t('resolution')}</h3><Seg opts={[...SIZES.slice(1).filter((s) => s < full * 0.95), full, ...(full < 1000 ? [1080] : [])].map((s) => { const [w, h] = sizeFor(p, s); return [String(s), <span class="px2">{s === full ? t('own_px') : sizeName(s)}<small>{w}×{h}</small></span>] as const; })} value={String(side.value)} onPick={(v) => { side.value = +v; }} />
                <h3>{t('file_type')}</h3><Seg opts={[['jpg', 'JPG'], ['png', 'PNG']]} value={png.value ? 'png' : 'jpg'} onPick={(v) => { png.value = v === 'png'; }} />
              </>
            )}
            {k === 'video' && (
              <>
                <h3>{t('resolution')}</h3><Seg opts={SIZES.map((s) => [String(s), sizeName(s)] as const)} value={String(short.value)} onPick={(v) => { short.value = +v; }} />
                {note() && <p class="hint">{note()}</p>}
                <h3>{t('fps')}</h3><Seg opts={[24, 25, 30, 50, 60].map((s) => [String(s), String(s)] as const)} value={String(fps.value)} onPick={(v) => { fps.value = +v; }} />
                <h3>{t('quality')}</h3><Seg opts={[['small', t('q_small')], ['normal', t('q_normal')], ['high', t('q_high')], ['own', t('q_own')]]} value={q.value as 'small'} onPick={(v) => { if (v === 'own' && q.value !== 'own') { const [w, h] = sizeFor(p, short.value); mbps.value = Math.max(1, Math.round(bitrateFor(w, h, fps.value, q.value) / 1e6)); } q.value = v as 'normal'; }} />
                {q.value === 'own' && <Slider label={t('mbps')} value={mbps.value} min={1} max={100} def={12} onInput={(v) => { mbps.value = v; }} />}
                {hevc.value !== null && <Toggle label={t('hevc')} hint={t('hevc_hint')} on={hevc.value} onSet={(v) => { hevc.value = v; }} />}
                {!!p.cover && <Toggle label={t('cover_first')} hint={t('cover_first_hint')} on={front.value} onSet={(v) => { front.value = v; }} />}
              </>
            )}
            {k === 'gif' && <p class="hint">{t('gif_hint')}</p>}
            {k === 'photo' && !still && <p class="hint">{t('photo_hint')}</p>}
            {k === 'text' && <p class="hint">{t('text_png_hint')}</p>}
            {names && <Credits p={p} />}
          </div>
          <footer class="xp-f xp-t">
            <button type="button" class={less ? 'btn big' : 'btn pri big'} onClick={() => void go()}>{t(again ? 'try_again' : 'export')}</button>
            {less && <button type="button" class="btn pri big" onClick={() => void go(less)}>{t('try_in').replace('{n}', filmName(less.short, less.fps, b!.fps > 30))}</button>}
          </footer>
        </>
      )}
    </div>
  );
}
