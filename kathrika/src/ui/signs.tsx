/** What is on a layer, told on the timeline: movement where it happens and for as long as it lasts, everything else as small signs. */
import { assetOf } from '@/engine/media/assets';
import type { AnyItem, AudioItem, MediaItem, TextItem } from '@/engine/model';
import { hasKeys, keyTimes } from '@/engine/ops';
import { t, type Str } from './i18n';
import { Icon, type IconName } from './icons';

export interface Sign {
  n: IconName;
  /** The tool it comes from. */
  w: Str;
  /** What it is called, where that is not the name of the tool. */
  s?: Str;
  /** Said in letters and not with a picture. */
  v?: string;
}
type Any = Partial<Omit<MediaItem, 'kind'> & Omit<TextItem, 'kind'> & Omit<AudioItem, 'kind'>>;

/** Everything that somebody has put on a layer, the most telling first. */
export function signsOf(i: AnyItem): Sign[] {
  const q = i as Any, out: Sign[] = [], put = (on: unknown, n: IconName, w: Str, more?: Partial<Sign>) => { if (on) out.push({ n, w, ...more }); };
  put(q.curve || (q.speed ?? 1) !== 1, 'speed', 'speed', { v: q.curve ? `~ ${t('curve')}` : `${+(q.speed ?? 1).toFixed(2)}×` });
  put(q.muted && (i.kind === 'audio' || assetOf(q.asset!)?.audio), 'mute', 'volume', { s: 'sound_off' });
  put(q.anim?.in || q.anim?.out || q.anim?.loop, 'anim', 'animation');
  put(q.karaoke, 'hilite', 'karaoke');
  put(q.marks?.length, 'words', 'words');
  if (i.kind !== 'fx') put(q.fx?.length, 'fx', 'effects');
  if (i.kind === 'media') put(q.filter || q.lut, 'filter', 'filters');
  if (i.kind === 'media' || (i.kind === 'adjust' && i.filter)) put(q.adj, 'adjust', 'adjust');
  put(q.cut, 'cutout', 'cutout');
  put(q.chroma, 'chroma', 'chroma');
  if (i.kind === 'fx' || i.kind === 'adjust') put(q.mask, 'area', 'area'); else put(q.mask, 'mask', 'mask');
  put(q.blend && q.blend !== 'normal', 'blend', 'blend');
  put(q.edge, 'border', 'border');
  put(q.crop, 'crop', 'crop');
  put(q.steady, 'steady', 'steady');
  put(q.mblur, 'mblur', 'mblur');
  put(q.bg, 'bg', 'background');
  put(q.voice, 'voice', 'voice');
  put(q.eq || q.pitch || q.even, 'eq', 'eq');
  put(q.denoise, 'denoise', 'denoise');
  if (i.kind === 'media') put(q.fadeIn || q.fadeOut, 'fade', 'volume', { s: q.fadeIn ? 'fade_in' : 'fade_out' });
  put('kf' in i && hasKeys(i), 'keyon', 'ease', { s: 'keyframe' });
  return out;
}

/** All of them in words, for somebody who hears the timeline: what is inside an item is not read out, only the name that it has there. */
export const signsSaid = (i: AnyItem): string[] => signsOf(i).map((s) => (s.v ? `${t(s.w)} ${s.v}` : t(s.s ?? s.w)));

/** As many of the signs as fit into `room` pixels. */
export function Signs({ i, room }: { i: AnyItem; room: number }) {
  const l = signsOf(i), shown: Sign[] = [];
  for (const s of l) { room -= s.v ? 8 + s.v.length * 6 : 15; if (room < 0) break; shown.push(s); }
  if (!shown.length) return null;
  return <span class="sg" role="img" aria-label={signsSaid(i).join(', ')}>{shown.map((s) => (s.v ? <em key={s.n}>{s.v}</em> : <Icon key={s.n} n={s.n} s={12} />))}</span>;
}

/** Whether there is a wave along the bottom of it. */
export const waves = (i: AnyItem): boolean => !!(i as Any).anim?.loop;

const GO = 'C45 100 55 0 100 0', LINE = 'L100 0';
/** A rising line for as long as something comes in, a falling one while it goes, and a wave where it keeps moving. `a` and `b` are the part of it that can be seen, in pixels. */
export function Motion({ i, w, k, a, b, keys }: { i: AnyItem; w: number; k: number; a: number; b: number; keys: boolean }) {
  const { anim } = i as Any, sound = i.kind === 'audio' ? i : null, from = Math.max(0, a), to = Math.min(w, b);
  const ramp = (d: number | undefined, way: 'l' | 'r', how: string) => !!d && (
    <svg key={way} class={`rmp ${way}`} style={{ width: Math.min(w, Math.max(5, Math.min(d, i.dur) * k)) }} viewBox="0 0 100 100" preserveAspectRatio="none"><path class="dim" d={`M0 0V100${how}z`} /><path d={`M0 100${how}`} /></svg>
  );
  let wave = null;
  if (anim?.loop && to > from) {
    // drawn as long as one round takes, but never so flat or so narrow that it is no wave any more
    let p = Math.max(0.05, anim.loop.dur) * k;
    while (p > 30) p /= 2;
    while (p < 10) p *= 2;
    const x = Math.floor(from / p) * p, n = Math.ceil((to - x) / p);
    wave = <svg class="wav" style={{ left: x, width: n * p }} viewBox={`0 0 ${n * p} 8`}><path d={`M0 4q${p / 4} -5 ${p / 2} 0${`t${p / 2} 0`.repeat(n * 2 - 1)}`} /></svg>;
  }
  const times = keys && 'kf' in i && i.kf ? keyTimes(i).filter((s) => s >= -0.01 && s <= i.dur + 0.01 && s * k > a - 9 && s * k < b + 9).slice(0, 80) : [];
  return <>{wave}{ramp(sound ? sound.fadeIn : anim?.in?.dur, 'l', sound ? LINE : GO)}{ramp(sound ? sound.fadeOut : anim?.out?.dur, 'r', sound ? LINE : GO)}{times.map((s, n) => <i key={n} class="kd" style={{ left: s * k }} />)}</>;
}
