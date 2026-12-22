/** Pictures for the live preview: plays and seeks real <video> elements and hands their frames to the compositor. */
import { clamp, inner, shown, speedNow, srcTime, type Id, type MediaItem, type Project, type Shown } from '../model';
import type { FrameIn, FrameProvider } from '../gl/compositor';
import { assetOf, bitmapOf, loopOf, stripOf, urlOf } from './assets';
import { picAt } from './loops';
import { readings } from './watch';

interface Slot {
  el: HTMLVideoElement; asset: Id; item: Id;
  /** Goes up with every new picture. */
  ver: number;
  /** Time in the file of the picture on show, where the browser tells. */
  at?: number;
  seeking: boolean; next: number | null;
  /** Nothing usable for this clip yet. */
  fresh: boolean;
  used: number; broken: boolean;
  /** Too fast to be played: goes from picture to picture. `seen` is the last one that was drawn. */
  hop?: boolean; seen?: number;
}

const IOS = typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const MAX = IOS ? 4 : 6;
const LEAD = 1.4;
type VF = HTMLVideoElement & { requestVideoFrameCallback?(f: (now: number, meta: { mediaTime: number }) => void): number };

let host: HTMLElement | null = null;
/** Some phones only decode videos that are part of the page. */
function shelf(): HTMLElement {
  if (!host) {
    host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;overflow:hidden;opacity:.01;pointer-events:none;z-index:-1';
    document.body.append(host);
  }
  return host;
}

const flat = new Map<string, HTMLCanvasElement>();
function swatch(c: string): HTMLCanvasElement {
  let s = flat.get(c);
  if (!s) { s = document.createElement('canvas'); s.width = s.height = 4; const x = s.getContext('2d')!; x.fillStyle = c; x.fillRect(0, 0, 4, 4); flat.set(c, s); }
  return s;
}

/** Stills, colours, scenes and combined clips need no decoding and look the same in preview and export. */
export function stillFrame(p: { w: number; h: number }, m: MediaItem, srcT: number, ready: () => void): FrameIn | null | undefined {
  if (m.sub) return { key: m.asset, w: m.sub.w, h: m.sub.h, sub: { p: inner(m), t: srcT } };
  if (m.asset.startsWith('scene:')) {
    const [id, q] = m.asset.slice(6).split('?');
    const turned = (m.crop?.turn ?? 0) % 2 === 1;
    const w = p.w * (m.frame?.[0] ?? 1), h = p.h * (m.frame?.[1] ?? 1);
    return { key: m.asset, w: turned ? h : w, h: turned ? w : h, scene: { id, t: srcT, seed: 1, colors: q ? q.split(',').map((c) => '#' + c) : undefined } };
  }
  if (m.asset.startsWith('color:')) return { key: m.asset, w: p.w, h: p.h, src: swatch(m.asset.slice(6)), ver: 1 };
  const a = assetOf(m.asset), l = a?.loop ? loopOf(m.asset, ready) : null;
  if (l) { const n = picAt(l, srcT); return { key: 'g:' + m.id, w: a!.w, h: a!.h, src: l.pic(n, m.id), ver: `${m.asset}:${n}` }; }
  if (a?.kind === 'image') { const b = bitmapOf(m.asset, ready); return b && { key: m.asset, w: b.w, h: b.h, src: b.src, ver: 1, still: true }; }
  return a?.kind === 'video' ? undefined : null;
}

export class LiveFrames {
  private slots: Slot[] = [];
  private tick = 0;
  private playing = false;
  constructor(private redraw: () => void) {}

  readonly provider: FrameProvider = (m, srcT, p) => {
    const still = stillFrame(p, m, srcT, this.redraw);
    if (still !== undefined) return still;
    const a = assetOf(m.asset);
    if (!a) return null;
    const s = this.slots.find((x) => x.item === m.id);
    if (s && !s.fresh && (s.el.readyState >= 2 || (s.hop && s.seen === s.ver))) {
      s.seen = s.ver;
      const f: FrameIn = { key: 'v:' + m.id, w: s.el.videoWidth || a.w, h: s.el.videoHeight || a.h, src: s.el, ver: `${s.asset}:${s.ver}`, exact: !s.seeking };
      if (m.steady || m.flicker) Object.assign(f, readings(m, s.at ?? srcT));
      // the coming picture is already here, so the fade runs one picture behind
      if (m.smooth && this.playing && s.at !== undefined && s.el.playbackRate < 0.95) f.mix = clamp((srcT - s.at) * (a.fps ?? 30), 0, 1);
      return f;
    }
    // a small frame from the timeline strip beats a black flash while the real one loads
    const st = stripOf(m.asset);
    if (st) {
      const i = clamp(Math.floor(srcT / st.step), 0, st.frames.length - 1);
      for (let d = 0; d < st.frames.length; d++) for (const k of [i - d, i + d]) { const f = st.frames[k]; if (f) return { key: `st:${m.asset}:${k}`, w: a.w, h: a.h, src: f, ver: 1, exact: !!s?.broken }; }
    }
    return { key: 'none', w: a.w, h: a.h, exact: false };
  };

  /** Lines the video elements up with the timeline. Call before every draw. */
  sync(p: Project, t: number, playing: boolean) {
    this.tick++;
    this.playing = playing;
    const all = shown(p, t, LEAD).filter((s) => assetOf(s.m.asset)?.kind === 'video'), now = all.filter((s) => !s.wait), ids = new Set(now.map((s) => s.m.id));
    for (const { m, at, k } of now) {
      const s = this.slot(m, srcTime(m, at), ids, true);
      if (s) this.drive(s, m, at, k, playing);
    }
    for (const { m, wait } of all.filter((s) => s.wait).sort((a, b) => a.wait - b.wait)) {
      // the second half of a split clip carries on in the element that is already playing
      const carry = now.find((n: Shown) => n.m.asset === m.asset && Math.abs((n.m.dur - n.at) / n.k - wait) < 0.05 && Math.abs(srcTime(n.m, n.m.dur) - m.in) < 0.06);
      if (carry) continue;
      const s = this.slot(m, m.in, ids, false);
      if (s) { if (!s.el.paused) s.el.pause(); this.seek(s, m.in); }
    }
    for (const s of this.slots) if (s.used !== this.tick && !s.el.paused) s.el.pause();
  }

  /** Videos on screen that still show an older frame. */
  waiting(p: Project, t: number): boolean {
    return shown(p, t).some((s) => this.late(s.m));
  }
  private late(m: MediaItem): boolean {
    if (assetOf(m.asset)?.kind !== 'video') return false;
    const s = this.slots.find((x) => x.item === m.id);
    return !s || (!s.broken && (s.fresh || s.el.readyState < 2));
  }

  /** Phones only let videos start inside a tap, so every element is started once from there. */
  prime() {
    for (const s of this.slots) if (s.el.paused && !s.broken) s.el.play().then(() => { if (s.used !== this.tick) s.el.pause(); }, () => {});
  }

  private slot(m: MediaItem, at: number, now: ReadonlySet<Id>, must: boolean): Slot | null {
    let s = this.slots.find((x) => x.item === m.id && x.asset === m.asset);
    if (!s) {
      const free = this.slots.filter((x) => x.used !== this.tick && !now.has(x.item));
      s = free.find((x) => x.asset === m.asset && !x.fresh && Math.abs(x.el.currentTime - at) < 0.12);
      if (s) s.item = m.id;
      else {
        s = free.find((x) => x.asset === m.asset);
        if (!s && this.slots.length < MAX) s = this.create();
        s ??= free.sort((a, b) => a.used - b.used)[0];
        if (!s && must) s = this.slots.find((x) => !now.has(x.item));
        if (!s) return null;
        s.item = m.id; s.fresh = true; s.next = null;
        if (s.asset !== m.asset) {
          s.asset = m.asset; s.seeking = false; s.broken = false; s.at = undefined;
          const { el } = s, want = m.asset, slot = s;
          urlOf(m.asset).then((u) => { if (slot.asset === want) { el.src = u; el.load(); } }, () => { slot.broken = true; });
        }
      }
    }
    s.used = this.tick;
    return s;
  }

  private create(): Slot {
    const el = document.createElement('video') as VF;
    el.muted = true; el.playsInline = true; el.preload = 'auto'; el.disableRemotePlayback = true;
    el.setAttribute('playsinline', ''); el.setAttribute('muted', '');
    el.style.cssText = 'width:2px;height:2px;position:absolute';
    const s: Slot = { el, asset: '', item: '', ver: 0, seeking: false, next: null, fresh: true, used: 0, broken: false };
    const news = () => { s.ver++; if (el.paused) this.redraw(); };
    if (el.requestVideoFrameCallback) { const loop = (_: number, meta?: { mediaTime: number }) => { s.at = meta?.mediaTime; news(); el.requestVideoFrameCallback!(loop); }; el.requestVideoFrameCallback(loop); }
    else el.addEventListener('timeupdate', news);
    el.addEventListener('seeked', () => {
      s.seeking = false;
      if (s.next != null) { const n = s.next; s.next = null; if (Math.abs(n - el.currentTime) > 0.012) return this.seek(s, n); }
      s.fresh = false;
      news();
      // Safari hands out the new picture a moment after it says the seek is done
      setTimeout(news, 60);
    });
    el.addEventListener('loadeddata', () => { if (s.next != null) { const n = s.next; s.next = null; this.seek(s, n); } else this.redraw(); });
    el.addEventListener('error', () => { if (el.src) { s.broken = true; s.seeking = false; this.redraw(); } });
    shelf().append(el);
    this.slots.push(s);
    return s;
  }

  private seek(s: Slot, t: number) {
    const { el } = s;
    if (s.broken) return;
    if (el.readyState < 1) { s.next = t; return; }
    t = clamp(t, 0, Math.max(0, (el.duration || 1e9) - 0.02));
    if (s.seeking) { s.next = t; return; }
    if (Math.abs(el.currentTime - t) < 0.012 && el.readyState >= 2) { if (s.fresh) { s.fresh = false; s.ver++; this.redraw(); } return; }
    s.seeking = true;
    s.next = null;
    el.currentTime = t + 0.0005;
  }

  private drive(s: Slot, m: MediaItem, local: number, k: number, playing: boolean) {
    const { el } = s, at = srcTime(m, local), real = speedNow(m, local) * k;
    s.hop = playing && real > 16;
    if (!playing) { if (!el.paused) el.pause(); this.seek(s, at); return; }
    if (el.readyState < 1 || s.broken) { s.next = at; return; }
    const sp = clamp(real, 0.07, 16), off = el.currentTime - at;
    // no browser plays this fast: jump from picture to picture, each a little ahead for the time the jump takes
    if (s.hop) { if (!el.paused) el.pause(); if (!s.seeking && (s.fresh || s.seen === s.ver)) this.seek(s, Math.min(at + 0.05 * real, srcTime(m, m.dur))); return; }
    if (s.fresh || Math.abs(off) > 0.28 * Math.max(1, sp)) { if (!s.seeking) this.seek(s, at + (s.fresh ? 0 : 0.04 * sp)); }
    // small drifts are caught up by running slightly faster or slower
    const nudge = Math.abs(off) > 0.045 * Math.max(1, sp) ? clamp(-off * 1.2, -0.18, 0.18) : 0;
    const rate = Math.round(clamp(sp * (1 + nudge), 0.0625, 16) * 50) / 50;
    if (Math.abs(el.playbackRate - rate) > 0.015) { try { el.playbackRate = rate; } catch { /* outside what this browser allows */ } }
    if (el.paused && !el.ended) el.play().catch(() => {});
  }

  pauseAll() { for (const s of this.slots) if (!s.el.paused) s.el.pause(); }
  dispose() { for (const s of this.slots) { s.el.pause(); s.el.removeAttribute('src'); s.el.load(); s.el.remove(); } this.slots = []; }
}
