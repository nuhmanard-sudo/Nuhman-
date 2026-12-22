/** Export: choose what comes out, watch it render, save or share. Everything happens on the phone. */
import { signal, useSignal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { duration, type Project } from '@/engine/model';
import { mediaBox } from '@/engine/gl/compositor';
import { assetOf } from '@/engine/media/assets';
import { coverShot } from '@/engine/cover';
import { bitrateFor, canHevc, Cancelled, estimate, exportFrame, exportProject, sizeFor, wayOf, type ExportOpts, type Result } from '@/engine/export/export';
import { inMp4 } from '@/engine/export/ways';
import { canShare, native, saveFile, shareFile, stayAwake } from '@/platform';
import { Credits } from './credits';
import { Icon } from './icons';
import { t } from './i18n';
import { now, project, say, saveNow, thePlayer } from './state';
import { dropThumbs } from './thumbs';
import { clock } from './timeline';
import { Seg, Slider, Toggle } from './widgets';

export const exporting = signal(false);
type Kind = 'video' | 'gif' | 'audio' | 'photo' | 'text';
const size = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(b > 2e7 ? 0 : 1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
const memo = (k: string, v?: string) => { try { if (v) localStorage.setItem('kathrika.x.' + k, v); return localStorage.getItem('kathrika.x.' + k); } catch { return null; } };

const SIZES = [480, 720, 1080, 1440, 2160], sizeName = (s: number) => (s === 2160 ? '4K' : s === 1440 ? '2K' : `${s}p`);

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

export function ExportScreen() {
  const p = project.value!, still = !!p.photo, full = still ? wholeSide(p) : 0, side = useSignal(Math.min(full, +(memo('side') ?? 9999))), png = useSignal(memo('png') === '1'), kind = useSignal<Kind>(still ? 'photo' : 'video'), short = useSignal(+(memo('short') ?? 1080)), fps = useSignal(+(memo('fps') ?? 30)), q = useSignal((memo('q') as 'normal' | 'own') ?? 'normal'); const way = useSignal<{ mp4: boolean; hevc: boolean; at30: boolean } | null>(null), most = useMemo(() => detail(p, true), [p]), mbps = useSignal(+(memo('mbps') ?? 12)), hevc = useSignal<boolean | null>(null), front = useSignal(memo('cov') !== '0');
  const run = useSignal<{ done: number; left?: number; cut?: boolean } | null>(null), res = useSignal<Result | null>(null), err = useSignal(''), url = useSignal(''), saved = useSignal(''), stop = useRef<AbortController | null>(null), at = useRef(now());
  useEffect(() => { void canHevc(p).then((ok) => { if (ok) hevc.value = memo('hevc') === '1'; }); return () => stop.current?.abort(); }, []);
  useEffect(() => { if (!res.value) return; const u = URL.createObjectURL(res.value.blob); url.value = u; return () => { URL.revokeObjectURL(u); url.value = ''; }; }, [res.value]);
  const k = kind.value, end = duration(p), gifFrom = Math.min(at.current, Math.max(0, end - 0.5));
  const opts: ExportOpts = k === 'gif' ? { kind: 'gif', short: Math.min(short.value, 480), fps: 15, quality: 'normal', from: gifFrom, to: Math.min(end, gifFrom + 6) } : { kind: k === 'audio' ? 'audio' : 'video', short: short.value, fps: fps.value, quality: q.value === 'own' ? 'normal' : q.value, mbps: q.value === 'own' ? mbps.value : undefined, hevc: hevc.value || undefined, cover: front.value && !!p.cover };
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
  const go = async () => {
    memo('short', String(short.value)); if (still) { memo('side', side.value >= full ? '9999' : String(side.value)); memo('png', png.value ? '1' : '0'); } memo('fps', String(fps.value)); memo('q', q.value); memo('mbps', String(mbps.value)); memo('cov', front.value ? '1' : '0'); if (hevc.value !== null) memo('hevc', hevc.value ? '1' : '0');
    err.value = ''; saved.value = ''; run.value = { done: 0 };
    stop.current = new AbortController();
    thePlayer()?.pause();
    await saveNow();
    dropThumbs();
    const sleep = await stayAwake();
    try {
      if (k === 'photo' || k === 'text') {
        const s = still ? side.value : Math.min(2160, Math.max(short.value, 1080)), flat = k === 'photo' && !(still && png.value), blob = await exportFrame(p, at.current, s, k === 'text', flat ? 'image/jpeg' : 'image/png'), [w, h] = sizeFor(p, s);
        res.value = { blob, ext: flat ? 'jpg' : 'png', mime: blob.type, w, h, missing: [] };
      } else res.value = await exportProject(p, opts, (x) => { run.value = x.stage === 'cut' ? { done: x.done, cut: true } : { done: x.stage === 'sound' ? x.done * 0.05 : x.stage === 'finish' ? 1 : 0.05 + x.done * 0.95, left: x.left }; }, stop.current.signal);
      try { navigator.vibrate?.([30, 60, 30]); } catch { /* no motor */ }
    } catch (e) { if (!(e instanceof Cancelled)) { console.error(e); err.value = (e as Error).message || 'error'; } }
    sleep();
    run.value = null; stop.current = null;
  };
  const name = () => `${(p.name || 'Kathrika').replace(/[\\/:*?"<>|]+/g, ' ').trim()} ${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.${res.value!.ext}`;
  const save = async () => { const r = await saveFile(res.value!.blob, name()); if (r === 'saved' || r === 'shared') { saved.value = r; say('saved'); } else if (r !== 'cancelled') say(r === 'too_big' ? 'too_big' : 'save_failed', undefined, 5000); };
  const saveCover = async () => { const s = coverShot(p); if (!s) return; const b = await exportFrame(s.p, s.at, Math.min(2160, Math.max(short.value, 1080)), false, 'image/jpeg'), o = await saveFile(b, name().replace(/\.\w+$/, ' cover.jpg')); if (o === 'saved' || o === 'shared') say('saved'); else if (o !== 'cancelled') say('save_failed', undefined, 5000); };
  const close = () => { stop.current?.abort(); exporting.value = false; thePlayer()?.redraw(); };
  const r = res.value, ratio = p.w / p.h, names = k === 'video' || k === 'audio';
  const note = () => {
    const w = way.value, enough = SIZES.find((s) => s > most * 0.9);
    if (w && !w.mp4) return ` ${t('size_webm')}${w.at30 ? ` ${t('size_30')}` : ''}`;
    if (w?.hevc && !hevc.value) return ` ${t('size_hevc')}`;
    return most && enough && short.value > 1080 && enough < short.value ? ` ${t('size_enough').replace('{n}', sizeName(enough))}` : '';
  };
  return (
    <div class="xp" role="dialog" aria-label={t('export')}>
      <header class="top"><button type="button" class="ib" aria-label={t('close')} onClick={close} disabled={!!run.value}><Icon n="close" /></button><b>{r ? t('export_done') : run.value ? t('exporting') : t('export')}</b></header>
      <div class="xp-b">
        {r ? (
          <>
            <div class="xp-v" style={{ aspectRatio: String(r.w ? ratio : 2.4) }}>
              {!url.value ? null : r.mime.startsWith('video') ? <video src={url.value} controls controlsList={native() === 'android' ? 'nofullscreen' : undefined} playsInline loop /> : r.mime.startsWith('audio') ? <audio src={url.value} controls /> : <img src={url.value} alt="" class={k === 'text' ? 'see' : ''} />}
            </div>
            <p class="hint">{r.w ? `${r.w} × ${r.h} · ` : ''}{size(r.blob.size)} · {r.ext.toUpperCase()}</p>
            {!!r.missing.length && <p class="hint bad">{t('missing_files')}: {r.missing.join(', ')}</p>}
            {!!r.uncut?.length && <p class="hint bad">{t('cut_left')}: {r.uncut.join(', ')}</p>}
            <div class="xp-a">
              <button type="button" class="btn pri big" onClick={save}><Icon n={saved.value ? 'check' : 'download'} s={21} />{saved.value ? t('saved') : t('save_phone')}</button>
              {canShare(r.blob, name()) && <button type="button" class="btn big" onClick={async () => { if ((await shareFile(r.blob, name())) === 'failed') say('save_failed'); }}><Icon n="share" s={21} />{t('share')}</button>}
              {k === 'video' && p.cover && <button type="button" class="btn big" onClick={() => void saveCover()}><Icon n="image" s={21} />{t('save_cover')}</button>}
            </div>
            {names && <Credits p={p} />}
            <button type="button" class="tx" onClick={() => { res.value = null; }}>{t('back')}</button>
          </>
        ) : run.value ? (
          <div class="xp-r">
            <div class="ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" /><circle cx="60" cy="60" r="52" class="p" stroke-dasharray={`${run.value.done * 326.7} 400`} /></svg><b>{Math.round(run.value.done * 100)}%</b></div>
            <p>{run.value.cut ? t('cutting') : run.value.left !== undefined ? `${clock(run.value.left)} ${t('left')}` : ' '}</p>
            <p class="hint">{t('keep_open')}</p>
            <button type="button" class="btn" onClick={() => stop.current?.abort()}>{t('cancel')}</button>
          </div>
        ) : (
          <>
            {still ? <Seg opts={[['photo', t('as_photo')], ['text', t('as_text')]]} value={k as 'photo'} onPick={(v) => { kind.value = v; err.value = ''; }} /> : <Seg opts={[['video', t('as_video')], ['gif', t('as_gif')], ['audio', t('as_audio')], ['photo', t('as_photo')], ['text', t('as_text')]]} value={k} onPick={(v) => { kind.value = v; err.value = ''; }} />}
            {still && k === 'photo' && (
              <>
                <h3>{t('resolution')}</h3><Seg opts={[...SIZES.slice(1).filter((s) => s < full * 0.95), full, ...(full < 1000 ? [1080] : [])].map((s) => { const [w, h] = sizeFor(p, s); return [String(s), <span class="px2">{s === full ? t('own_px') : sizeName(s)}<small>{w}×{h}</small></span>] as const; })} value={String(side.value)} onPick={(v) => { side.value = +v; }} />
                <h3>{t('file_type')}</h3><Seg opts={[['jpg', 'JPG'], ['png', 'PNG']]} value={png.value ? 'png' : 'jpg'} onPick={(v) => { png.value = v === 'png'; }} />
              </>
            )}
            {(k === 'video') && (
              <>
                <h3>{t('resolution')}</h3><Seg opts={SIZES.map((s) => [String(s), sizeName(s)] as const)} value={String(short.value)} onPick={(v) => { short.value = +v; }} />
                <p class="hint xp-s"><b>{sizeFor(p, short.value).join(' × ')}{way.value ? ` · ${way.value.mp4 ? 'MP4' : 'WebM'}` : ''}</b>{note()}</p>
                <h3>{t('fps')}</h3><Seg opts={[24, 25, 30, 50, 60].map((s) => [String(s), String(s)] as const)} value={String(fps.value)} onPick={(v) => { fps.value = +v; }} />
                <h3>{t('quality')}</h3><Seg opts={[['small', t('q_small')], ['normal', t('q_normal')], ['high', t('q_high')], ['own', t('q_own')]]} value={q.value as 'small'} onPick={(v) => { if (v === 'own' && q.value !== 'own') { const [w, h] = sizeFor(p, short.value); mbps.value = Math.max(1, Math.round(bitrateFor(w, h, fps.value, q.value) / 1e6)); } q.value = v as 'normal'; }} />
                {q.value === 'own' && <Slider label={t('mbps')} value={mbps.value} min={1} max={100} def={12} onInput={(v) => { mbps.value = v; }} />}
                {hevc.value !== null && <Toggle label={t('hevc')} hint={t('hevc_hint')} on={hevc.value} onSet={(v) => { hevc.value = v; }} />}
                {!!p.cover && <Toggle label={t('cover_first')} hint={t('cover_first_hint')} on={front.value} onSet={(v) => { front.value = v; }} />}
              </>
            )}
            {k === 'gif' && <p class="hint">{t('gif_hint')}</p>}
            {k === 'photo' && !still && <p class="hint">{t('photo_hint')}: {clock(at.current)}</p>}
            {k === 'text' && <p class="hint">{t('text_png_hint')}</p>}
            {names && <Credits p={p} />}
            {err.value && <p class="hint bad">{t('export_failed')}. {t('try_lower')}<small>{err.value}</small></p>}
            <button type="button" class="btn pri big" onClick={go}>{t('export')}</button>
            {k !== 'photo' && k !== 'text' && <p class="hint">{t('about')} {size(estimate(p, opts))} · {clock(k === 'gif' ? opts.to! - opts.from! : end)}</p>}
          </>
        )}
      </div>
    </div>
  );
}
