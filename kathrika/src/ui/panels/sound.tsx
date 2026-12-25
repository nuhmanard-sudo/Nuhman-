/** Sound tools that shape a whole recording: the equaliser and taking out silences. */
import { useSignal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { EQ_BANDS } from '@/engine/audio/dsp';
import { loudest, spoken } from '@/engine/audio/match';
import { ensurePcm, type Pcm } from '@/engine/audio/pcm';
import { srcSpan, srcTime, type AudioItem, type MediaItem } from '@/engine/model';
import { keepOnly, patch } from '@/engine/ops';
import { haptic } from '@/platform';
import { Icon } from '../icons';
import { lang, t } from '../i18n';
import { edit, panel, project, say, selected, thePlayer } from '../state';
import { repaint } from '../thumbs';
import { Chips, Sheet, Slider, Strip } from '../widgets';

type Sounding = MediaItem | AudioItem;

const TUNES: { id: string; en: string; ml: string; eq: number[] }[] = [
  { id: 'voice', en: 'Clear voice', ml: 'തെളിഞ്ഞ ശബ്ദം', eq: [-6, -1, 2, 5, 2] }, { id: 'bass', en: 'More bass', ml: 'കൂടുതൽ ബാസ്', eq: [8, 5, 0, 0, 0] }, { id: 'less', en: 'Less boom', ml: 'മുഴക്കം കുറച്ച്', eq: [-9, -5, 0, 1, 0] }, { id: 'bright', en: 'Bright', ml: 'തെളിച്ചം', eq: [0, -1, 0, 4, 7] },
  { id: 'warm', en: 'Warm', ml: 'ഊഷ്മളം', eq: [3, 4, 1, -2, -4] }, { id: 'soft', en: 'Less hiss', ml: 'ഇരപ്പ് കുറച്ച്', eq: [0, 0, 0, -3, -9] }, { id: 'music', en: 'Lively music', ml: 'ഉണർവുള്ള സംഗീതം', eq: [5, 2, -2, 2, 5] }, { id: 'phone', en: 'Telephone', ml: 'ഫോൺ', eq: [-12, -8, 6, 3, -12] },
];
const hz = (f: number) => (f < 1000 ? `${f} Hz` : `${+(f / 1000).toFixed(1)} kHz`);
export function EqPanel() {
  const i = selected.value as Sounding | null;
  if (!i || !('vol' in i)) return null;
  const eq = i.eq ?? EQ_BANDS.map(() => 0), same = TUNES.find((x) => x.eq.every((v, k) => v === eq[k]))?.id ?? '';
  const put = (v: number[], tag = '') => edit((p) => patch<Sounding>(p, i.id, (x) => ({ ...x, eq: v.some((n) => n) ? v : undefined })), tag && tag + i.id);
  return (
    <Sheet title={t('eq')} onReset={i.eq ? () => put([]) : undefined}>
      <Chips opts={TUNES.map((x) => [x.id, lang.value === 'ml' ? x.ml : x.en] as [string, string])} value={same} onPick={(id) => put(TUNES.find((x) => x.id === id)!.eq)} />
      {EQ_BANDS.map((f, k) => <Slider key={f} label={hz(f)} value={eq[k]} min={-12} max={12} step={0.5} unit=" dB" onInput={(v) => put(eq.map((o, n) => (n === k ? v : o)), 'eq' + k)} />)}
      <Strip class="row acts"><button type="button" class="pill" onClick={() => { const pl = thePlayer(); if (!pl) return; if (pl.playing.peek()) pl.pause(); else { pl.until = i.start + Math.min(i.dur, 8); void pl.play(i.start + 0.001); } }}><Icon n={thePlayer()?.playing.value ? 'pause' : 'play'} s={16} />{t('listen')}</button></Strip>
    </Sheet>
  );
}

const STEP = 0.02;
export function SilencePanel() {
  const i = selected.value as Sounding | null, pcm = useSignal<Pcm | null>(null), bad = useSignal(false), level = useSignal(30), min = useSignal(0.5), pad = useSignal(0.1), cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => { let on = true; if (i) ensurePcm(i.asset).then((p) => { if (on) pcm.value = p; }, () => { if (on) bad.value = true; }); return () => { on = false; }; }, [i?.asset]);
  // the louder side of every moment, or a voice on the right side alone would count as silence
  const db = useMemo(() => (pcm.value && i ? loudest(pcm.value.ch, pcm.value.sr, i.in, i.in + srcSpan(i), STEP) : null), [pcm.value, i?.asset, i?.in, i?.dur, i?.speed]);
  // stretches to keep, in seconds from the start of the item as it plays
  const keep = useMemo(() => {
    if (!db || !i) return null;
    // `few`: a clip that is silent nearly all the way has its few words kept, and the rest taken out
    const l = spoken(db, STEP, { level: level.value / 100, min: min.value, pad: pad.value, few: true }), at = (s: number) => { let a = 0, b = i.dur; for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (srcTime(i, m) - i.in < s) a = m; else b = m; } return (a + b) / 2; };
    return l.map(([a, b]) => [at(a), at(b)] as [number, number]);
  }, [db, level.value, min.value, pad.value]);
  const lost = keep && i ? i.dur - keep.reduce((s, [a, b]) => s + b - a, 0) : 0, gaps = keep && i ? keep.length + 1 - +(keep[0]?.[0] < 0.05) - +(keep[keep.length - 1]?.[1] > i.dur - 0.05) : 0, can = !!keep?.length && lost > 0.05;
  void repaint.value; // painted anew also when the chip was taken away
  useEffect(() => {
    const c = cv.current;
    if (!c || !db || !i) return;
    const w = c.clientWidth, h = c.clientHeight, k = devicePixelRatio, x = c.getContext('2d')!;
    c.width = w * k; c.height = h * k; x.scale(k, k);
    for (let px = 0; px < w; px += 2) {
      const at = (px / w) * i.dur, s = (srcTime(i, at) - i.in) / STEP, v = db[Math.min(db.length - 1, Math.max(0, Math.floor(s)))] ?? -80, y = Math.max(1, ((v + 60) / 60) * h), on = keep?.some(([a, b]) => at >= a && at <= b);
      x.fillStyle = on ? '#f3ece0' : '#e5482d';
      x.globalAlpha = on ? 0.9 : 0.75;
      x.fillRect(px, (h - y) / 2, 1.5, y);
    }
  });
  if (!i || !('vol' in i)) return null;
  return (
    <Sheet title={t('silence')}>
      {bad.value ? <p class="hint bad">{t('err_codec')}</p> : <canvas class="scope wv" ref={cv} onClick={(e) => thePlayer()?.seek(i.start + (e.offsetX / e.currentTarget.clientWidth) * i.dur)} />}
      <p class="hint">{!keep ? t('preparing_sound') : can ? `${gaps} × · ${lost.toFixed(1)}s ${t('silence_off')}` : t('silence_0')}</p>
      <Slider label={t('quiet_level')} value={level.value} min={0} max={100} def={30} onInput={(v) => { level.value = v; }} />
      <Slider label={t('quiet_min')} value={min.value} min={0.15} max={3} step={0.05} def={0.5} unit="s" onInput={(v) => { min.value = v; }} />
      <Slider label={t('quiet_pad')} value={pad.value} min={0} max={0.5} step={0.02} def={0.1} unit="s" onInput={(v) => { pad.value = v; }} />
      <button type="button" class="btn pri big" disabled={!can} onClick={() => { haptic(14); edit(keepOnly(project.peek()!, i.id, keep!)); panel.value = null; thePlayer()?.seek(i.start + 0.001); say(`${lost.toFixed(1)}s ${t('silence_done')}`); }}><Icon n="cut" s={20} />{t('cut_now')}</button>
    </Sheet>
  );
}
