/** Export: choose what comes out, watch it render, save or share. Everything happens on the phone. */
import { signal, useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { duration } from '@/engine/model';
import { Cancelled, estimate, exportFrame, exportProject, maxShort, sizeFor, type ExportOpts, type Result } from '@/engine/export/export';
import { canShare, saveFile, shareFile, stayAwake } from '@/platform';
import { Icon } from './icons';
import { t } from './i18n';
import { now, project, say, saveNow, thePlayer } from './state';
import { dropThumbs } from './thumbs';
import { clock } from './timeline';
import { Seg } from './widgets';

export const exporting = signal(false);
type Kind = 'video' | 'gif' | 'audio' | 'photo' | 'text';
const size = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(b > 2e7 ? 0 : 1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
const memo = (k: string, v?: string) => { try { if (v) localStorage.setItem('kathrika.x.' + k, v); return localStorage.getItem('kathrika.x.' + k); } catch { return null; } };

export function ExportScreen() {
  const p = project.value!, kind = useSignal<Kind>('video'), short = useSignal(+(memo('short') ?? 1080)), fps = useSignal(+(memo('fps') ?? 30)), q = useSignal((memo('q') as 'normal') ?? 'normal'), top = useSignal(2160);
  const run = useSignal<{ done: number; left?: number } | null>(null), res = useSignal<Result | null>(null), err = useSignal(''), url = useSignal(''), saved = useSignal(''), stop = useRef<AbortController | null>(null), at = useRef(now());
  useEffect(() => { void maxShort(p).then((m) => { top.value = m; if (short.peek() > m) short.value = m; }); return () => stop.current?.abort(); }, []);
  useEffect(() => { if (!res.value) return; const u = URL.createObjectURL(res.value.blob); url.value = u; return () => URL.revokeObjectURL(u); }, [res.value]);
  const k = kind.value, end = duration(p), gifFrom = Math.min(at.current, Math.max(0, end - 0.5));
  const opts: ExportOpts = k === 'gif' ? { kind: 'gif', short: Math.min(short.value, 480), fps: 15, quality: 'normal', from: gifFrom, to: Math.min(end, gifFrom + 6) } : { kind: k === 'audio' ? 'audio' : 'video', short: short.value, fps: fps.value, quality: q.value };
  const go = async () => {
    memo('short', String(short.value)); memo('fps', String(fps.value)); memo('q', q.value);
    err.value = ''; saved.value = ''; run.value = { done: 0 };
    stop.current = new AbortController();
    thePlayer()?.pause();
    await saveNow();
    dropThumbs();
    const sleep = await stayAwake();
    try {
      if (k === 'photo' || k === 'text') {
        const s = Math.min(2160, Math.max(short.value, 1080)), blob = await exportFrame(p, at.current, s, k === 'text', k === 'text' ? 'image/png' : 'image/jpeg'), [w, h] = sizeFor(p, s);
        res.value = { blob, ext: k === 'text' ? 'png' : 'jpg', mime: blob.type, w, h, missing: [] };
      } else res.value = await exportProject(p, opts, (x) => { run.value = { done: x.stage === 'sound' ? x.done * 0.05 : x.stage === 'finish' ? 1 : 0.05 + x.done * 0.95, left: x.left }; }, stop.current.signal);
      try { navigator.vibrate?.([30, 60, 30]); } catch { /* no motor */ }
    } catch (e) { if (!(e instanceof Cancelled)) { console.error(e); err.value = (e as Error).message || 'error'; } }
    sleep();
    run.value = null; stop.current = null;
  };
  const name = () => `${(p.name || 'Kathrika').replace(/[\\/:*?"<>|]+/g, ' ').trim()} ${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.${res.value!.ext}`;
  const save = async () => { const r = await saveFile(res.value!.blob, name()); if (r === 'saved' || r === 'shared') { saved.value = r; say('saved'); } else if (r !== 'cancelled') say(r === 'too_big' ? 'too_big' : 'save_failed', undefined, 5000); };
  const close = () => { stop.current?.abort(); exporting.value = false; thePlayer()?.redraw(); };
  const r = res.value, ratio = p.w / p.h;
  return (
    <div class="xp" role="dialog" aria-label={t('export')}>
      <header class="top"><button type="button" class="ib" aria-label={t('close')} onClick={close} disabled={!!run.value}><Icon n="close" /></button><b>{r ? t('export_done') : run.value ? t('exporting') : t('export')}</b></header>
      <div class="xp-b">
        {r ? (
          <>
            <div class="xp-v" style={{ aspectRatio: String(r.w ? ratio : 2.4) }}>
              {r.mime.startsWith('video') ? <video src={url.value} controls playsInline loop /> : r.mime.startsWith('audio') ? <audio src={url.value} controls /> : <img src={url.value} alt="" class={k === 'text' ? 'see' : ''} />}
            </div>
            <p class="hint">{r.w ? `${r.w} × ${r.h} · ` : ''}{size(r.blob.size)} · {r.ext.toUpperCase()}</p>
            {!!r.missing.length && <p class="hint bad">{t('missing_files')}: {r.missing.join(', ')}</p>}
            <div class="xp-a">
              <button type="button" class="btn pri big" onClick={save}><Icon n={saved.value ? 'check' : 'download'} s={21} />{saved.value ? t('saved') : t('save_phone')}</button>
              {canShare(r.blob, name()) && <button type="button" class="btn big" onClick={async () => { if ((await shareFile(r.blob, name())) === 'failed') say('save_failed'); }}><Icon n="share" s={21} />{t('share')}</button>}
              <button type="button" class="tx" onClick={() => { res.value = null; }}>{t('back')}</button>
            </div>
          </>
        ) : run.value ? (
          <div class="xp-r">
            <div class="ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" /><circle cx="60" cy="60" r="52" class="p" stroke-dasharray={`${run.value.done * 326.7} 400`} /></svg><b>{Math.round(run.value.done * 100)}%</b></div>
            <p>{run.value.left !== undefined ? `${clock(run.value.left)} ${t('left')}` : ' '}</p>
            <p class="hint">{t('keep_open')}</p>
            <button type="button" class="btn" onClick={() => stop.current?.abort()}>{t('cancel')}</button>
          </div>
        ) : (
          <>
            <Seg opts={[['video', t('as_video')], ['gif', t('as_gif')], ['audio', t('as_audio')], ['photo', t('as_photo')], ['text', t('as_text')]]} value={k} onPick={(v) => { kind.value = v; err.value = ''; }} />
            {(k === 'video') && (
              <>
                <h3>{t('resolution')}</h3><Seg opts={([480, 720, 1080, 1440, 2160] as const).filter((s) => s <= top.value).map((s) => [String(s), s === 2160 ? '4K' : s === 1440 ? '2K' : `${s}p`] as const)} value={String(short.value)} onPick={(v) => { short.value = +v; }} />
                <h3>{t('fps')}</h3><Seg opts={[24, 25, 30, 50, 60].map((s) => [String(s), String(s)] as const)} value={String(fps.value)} onPick={(v) => { fps.value = +v; }} />
                <h3>{t('quality')}</h3><Seg opts={[['small', t('q_small')], ['normal', t('q_normal')], ['high', t('q_high')]]} value={q.value as 'small'} onPick={(v) => { q.value = v as 'normal'; }} />
              </>
            )}
            {k === 'gif' && <p class="hint">{t('gif_hint')}</p>}
            {k === 'photo' && <p class="hint">{t('photo_hint')}: {clock(at.current)}</p>}
            {k === 'text' && <p class="hint">{t('text_png_hint')}</p>}
            {err.value && <p class="hint bad">{t('export_failed')}. {t('try_lower')}<small>{err.value}</small></p>}
            <button type="button" class="btn pri big" onClick={go}>{t('export')}</button>
            {k !== 'photo' && k !== 'text' && <p class="hint">{t('about')} {size(estimate(p, opts))} · {clock(k === 'gif' ? opts.to! - opts.from! : end)}</p>}
          </>
        )}
      </div>
    </div>
  );
}
