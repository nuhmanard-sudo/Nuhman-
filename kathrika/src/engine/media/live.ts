/** Pictures for the live preview: plays and seeks real <video> elements and hands their frames to the compositor. */
import { clamp, inner, shown, speedNow, srcTime, type Id, type MediaItem, type Project, type Shown } from '../model';
import { hex } from '../color/lut';
import type { FrameIn, FrameProvider } from '../gl/compositor';
import type { Light } from './hdr';
import { cutAt } from '../cut/cut';
import { assetOf, bitmapOf, LIVE_SIDE, loopOf, stripOf } from './assets';
import { playUrl } from './light';
import { picAt } from './loops';
import { Sides } from './sides';
import { readings } from './watch';

interface Slot {
  el: HTMLVideoElement; asset: Id; item: Id;
  /** Goes up with every new picture. */
  ver: number;
  /** Time in the file of the picture on show, where the browser tells. */
  at?: number;
  /** That picture follows the one shown before it in the file. After a jump it does not, and the two must not fade into each other. */
  after?: boolean;
  seeking: boolean;
  /** Where to go once its file can be read. */
  next: number | null;
  /** Where to go once the picture it stands at is drawn. */
  then?: number;
  /** When it got to its place, and whether its picture has come since it set out. Safari hands that out a moment after it says that the video is there. */
  got?: number; came?: boolean;
  /** It was made ready somewhat before the beginning of its clip, to be in full motion at the cut. Another scene may be there. */
  early?: boolean;
  /** Nothing usable for this clip yet. */
  fresh: boolean;
  used: number; broken: boolean;
  /** Too fast to be played: goes from picture to picture. */
  hop?: boolean;
  /** When it was told to play, until its first picture comes. */
  asked?: number;
  /** When it was asked for its next picture the last time. */
  wish: number;
  /** Was started from a tap once, and may start by itself from then on. */
  free?: boolean;
  /** Plays the small copy. */
  light?: boolean;
  /** It has more light than a screen shows: how its pictures come. */
  hdr?: Light;
  /** What is on the screen, its time in the file, and the draw it was there in. It stays while the video jumps, or the element changes to another copy of it. One that has not been there for some draws may have been let go. */
  last?: FrameIn; place?: number; on?: number;
}

const IOS = typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const MAX = IOS ? 4 : 6;
const LEAD = 1.4;
/** A clip that comes next runs this long before it is seen, so that it is in full motion at the cut. */
const RUN = 0.25; // rather a picture ahead than one behind: what comes before the cut may be another scene
type VF = HTMLVideoElement & { requestVideoFrameCallback?(f: (now: number, meta: { mediaTime: number }) => void): number; cancelVideoFrameCallback(n: number): void };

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

const flat = new Map<string, ImageData>();
/** A picture of one colour. It lies in the page's own memory: a canvas is empty when the phone has taken the graphics chip away for a moment, and stays so. */
function swatch(c: string): ImageData {
  let s = flat.get(c);
  if (!s) { const [r, g, b] = hex(c); s = new ImageData(new Uint8ClampedArray(64).map((_, i) => [r, g, b, 1][i % 4] * 255), 4, 4); flat.set(c, s); }
  return s;
}

/** Stills, colours, scenes and combined clips need no decoding and look the same in preview and export. `side` is how large a photo has to be. */
export function stillFrame(p: { w: number; h: number }, m: MediaItem, srcT: number, ready: () => void, side = LIVE_SIDE): FrameIn | null | undefined {
  if (m.sub) return { key: m.asset, w: m.sub.w, h: m.sub.h, sub: { p: inner(m), t: srcT } };
  if (m.asset.startsWith('scene:')) {
    const [id, q] = m.asset.slice(6).split('?');
    const turned = (m.crop?.turn ?? 0) % 2 === 1;
    const w = p.w * (m.frame?.[0] ?? 1), h = p.h * (m.frame?.[1] ?? 1);
    return { key: m.asset, w: turned ? h : w, h: turned ? w : h, scene: { id, t: srcT, seed: 1, colors: q ? q.split(',').map((c) => '#' + c) : undefined } };
  }
  if (m.asset.startsWith('color:')) return { key: m.asset, w: p.w, h: p.h, src: swatch(m.asset.slice(6)), ver: 1 };
  const a = assetOf(m.asset), l = a?.loop ? loopOf(m.asset, ready) : null;
  if (l) { const n = picAt(l, srcT); return { key: 'g:' + m.id, w: a!.w, h: a!.h, src: l.pic(n, m.id), ver: `${m.asset}:${n}`, cut: cutAt(m, srcT) }; }
  if (a?.kind === 'image') { const b = bitmapOf(m.asset, ready, side); return b && { key: `${m.asset}|${b.w}`, w: a.w, h: a.h, real: b.w / a.w, src: b.src, ver: 1, still: true, exact: !b.short, cut: cutAt(m, 0) }; }
  return a?.kind === 'video' ? undefined : null;
}

export class LiveFrames {
  private slots: Slot[] = [];
  private tick = 0;
  private playing = false;
  /** Seconds from telling a video to play until its first picture comes. Learnt from every start. */
  private lag = 0.09;
  constructor(private redraw: () => void) {}

  /** Points of the preview when it is drawn in full. Photos are read for this size. */
  size: readonly [w: number, h: number] = [760, 1350];
  private sides: Sides | null = null;
  /** The small picture of the timeline that is nearest to this place in the file, its time there, and whether it is the last word: they are made one after the other, and a nearer one may still come. */
  private small(asset: Id, srcT: number) {
    const st = stripOf(asset), i = st ? clamp(Math.floor(srcT / st.step), 0, st.frames.length - 1) : 0;
    for (let d = 0; st && d < st.frames.length; d++) for (const k of [i - d, i + d]) { const src = st.frames[k]; if (src) return { k, src, at: (k + 0.5) * st.step, last: !d }; }
    return null;
  }
  private side(m: MediaItem): number { return this.sides && assetOf(m.asset)?.kind === 'image' ? Math.min(LIVE_SIDE, this.sides.of(m)) : LIVE_SIDE; }

  readonly provider: FrameProvider = (m, srcT, p) => {
    const still = stillFrame(p, m, srcT, this.redraw, this.side(m));
    if (still !== undefined) return still;
    const a = assetOf(m.asset);
    if (!a) return null;
    const s = this.slots.find((x) => x.item === m.id), on = !!s?.last && this.draws - s.on! < 4;
    // While the real picture is on its way a small one from the strip in the timeline beats a black flash. But it is a blur: one of the video that is not quite right yet beats it, when it is
    // about as near. The first has to be nearer than those that follow it, so that sharp ones and blurs do not take turns under a finger
    let small: ReturnType<LiveFrames['small']> = null;
    const near = (at: number, room: number) => { small = this.small(m.asset, srcT); return Math.abs(at - srcT) <= Math.max(room, Math.abs((small?.at ?? Infinity) - srcT)); };
    if (s && !s.fresh && s.el.readyState >= 2 && (s.hop || (!s.seeking && this.here(s)))) {
      const place = s.el.paused && !s.seeking ? s.el.currentTime : s.at ?? s.el.currentTime, there = !s.seeking && s.then === undefined;
      if (there || s.hop || (!s.early && near(place, on ? 0.8 : 0.25))) {
        const f: FrameIn = s.light ? { key: 'v:' + m.id, w: a.w, h: a.h, real: s.el.videoWidth / a.w } : { key: 'v:' + m.id, w: s.el.videoWidth || a.w, h: s.el.videoHeight || a.h, hdr: s.hdr };
        for (const x of this.slots) if (x.last?.key === f.key) x.last = undefined; // this one is kept in the place of what another element had there
        s.last = f; s.place = place; s.on = this.draws; f.src = s.el; f.ver = `${s.asset}:${s.ver}`; f.exact = there;
        if (m.steady || m.flicker) Object.assign(f, readings(m, s.at ?? srcT));
        if (m.cut) f.cut = cutAt(m, s.at ?? place);
        // the coming picture is already here, so the fade runs one picture behind
        if (m.smooth && this.playing && s.after && s.at !== undefined && s.el.playbackRate < 0.95) f.mix = clamp((srcT - s.at) * (a.fps ?? 30), 0, 1);
        return f;
      }
    }
    // the one on the screen stays, as at every pause. Where a clip was split, or something was cut out of it, that is still the one of the piece before
    if (on && !s!.broken && (s!.hop || near(s!.place!, 0.8))) { s!.on = this.draws; return { ...s!.last!, src: undefined, exact: false }; }
    small ??= this.small(m.asset, srcT);
    if (small) return { key: `st:${m.asset}:${small.k}`, w: a.w, h: a.h, src: small.src, ver: 1, exact: s ? s.broken : small.last, cut: cutAt(m, small.at) }; // where more videos lie side by side than there are elements, nothing better comes for the last ones
    return { key: 'none', w: a.w, h: a.h, exact: false };
  };

  /** Stands in for `provider` when a later picture is only gone through: tells what a clip will look like without playing it. */
  readonly later: FrameProvider = (m, srcT, p) => {
    const a = assetOf(m.asset);
    if (a?.loop && !m.sub) return loopOf(m.asset, () => {}) && { key: 'g:' + m.id, w: a.w, h: a.h, cut: cutAt(m, srcT, 0, true) };
    const still = stillFrame(p, m, srcT, () => {}, this.side(m));
    if (still !== undefined) return still;
    if (!a) return null;
    const s = this.slots.find((x) => x.item === m.id), f: FrameIn = { key: 'v:' + m.id, w: a.w, h: a.h, hdr: s?.hdr, ...(s?.light && s.el.videoWidth && { real: s.el.videoWidth / a.w }) };
    if (m.steady || m.flicker) Object.assign(f, readings(m, srcT));
    if (m.cut) f.cut = cutAt(m, srcT, 0, true);
    if (m.smooth) { f.mix = 0.5; f.then = { key: '', src: null as unknown as TexImageSource, ver: 0 }; }
    return f;
  };

  /**
   * Lines the video elements up with the timeline. Call before every draw. `still`: seconds until the line begins to move, which waits for a sound that comes late out of the speaker.
   * `draws`: a picture is drawn now, and `drawn` is called after it.
   */
  sync(p: Project, t: number, playing: boolean, still = 0, draws = false) {
    this.tick++; if (draws) this.draws++;
    this.playing = playing;
    if (this.sides?.p !== p || this.sides.size !== this.size) this.sides = new Sides(p, this.size);
    if (!playing && this.old.size) { for (const s of this.slots) if (this.old.has(s.asset)) this.load(s); this.old.clear(); }
    const all = shown(p, t, LEAD).filter((s) => assetOf(s.m.asset)?.kind === 'video'), now = all.filter((s) => !s.wait), ids = new Set(now.map((s) => s.m.id));
    for (const { m, at, k } of now) {
      const s = this.slot(m, srcTime(m, at), ids, true);
      if (s) this.drive(s, m, at, k, playing, still, draws);
    }
    // While somebody pulls the timeline the picture under the finger comes first. Each time it has got somewhere one of the clips that follow may go to its beginning, so that it is there at the cut
    const passed = new Set<Shown>(), pulled = playing ? [] : this.slots.filter((s) => (s.seeking || s.then !== undefined) && ids.has(s.item));
    let turn = !this.slots.some((s) => s.seeking) && pulled.some((s) => performance.now() - s.got! < 100);
    for (const { m, wait, k } of all.filter((s) => s.wait).sort((a, b) => a.wait - b.wait)) {
      // The second half of a split clip carries on in the element that plays the first, also when that one is not on the screen yet. Not behind a fast piece, where a video is up to a few pictures
      // away from the line. An element that was made ready for it before, or showed it the last time, stands somewhere else in the file, and must not come on the screen at the cut
      const carry = all.find((n) => !passed.has(n) && n.m !== m && n.m.asset === m.asset && speedNow(n.m, n.m.dur) * n.k < 2 && Math.abs(n.wait + (n.m.dur - n.at) / n.k - wait) < 0.05 && Math.abs(srcTime(n.m, n.m.dur) - m.in) < 0.06);
      if (carry) {
        passed.add(carry); // to one heir: a copy that lies over it needs an element of its own
        for (const s of this.slots) if (s.item === m.id) s.item = '';
        continue;
      }
      const s = this.slot(m, m.in, ids, false);
      if (!s) continue;
      // it runs up to the cut. Where playing begins less than that before it, the way is as long as the time that is left
      const v = speedNow(m, 0) * k, run = v > 16 ? 0 : Math.min(m.in, RUN * v), up = clamp(m.in - s.el.currentTime, 0, run);
      if (playing && v <= 16 && wait + still <= up / v + this.lag + 0.04) { this.rate(s, v); this.start(s); } else {
        if (!s.el.paused) s.el.pause();
        if (!pulled.length) this.seek(s, m.in - Math.min(run, wait * v), true); else if (turn && (s.fresh || this.way(s, m.in).far)) { this.seek(s, m.in); turn = false; }
      }
    }
    for (const s of this.slots) if (s.used !== this.tick && !s.el.paused) s.el.pause();
  }

  private draws = 0;
  /** Comes after every draw: whatever waited until its picture was on the screen goes on to its next place. */
  drawn() {
    for (const s of this.slots) if (s.then !== undefined && this.here(s)) { const t = s.then; s.then = undefined; this.seek(s, t); }
  }
  /** Whether a video that has got to its place has the picture of it, too. In Safari it is the one from before for a moment. Where no word comes about the new one, it is there by then. */
  private here(s: Slot) { return s.came || !(s.el as VF).requestVideoFrameCallback || !(performance.now() - s.got! < 50); }

  /** Videos on screen that still show an older frame. */
  waiting(p: Project, t: number): boolean {
    return shown(p, t).some((s) => this.late(s.m));
  }
  private late(m: MediaItem): boolean {
    if (assetOf(m.asset)?.kind !== 'video') return false;
    const s = this.slots.find((x) => x.item === m.id);
    return !!s && !s.broken && (s.fresh || s.seeking || s.then !== undefined || s.el.readyState < 2);
  }

  /** Phones only let videos start inside a tap, so every element is started once from there. It stops at once, and does not move from its place. */
  prime() {
    // an iPhone that saves power only plays those that were started from a tap once
    if (IOS) while (this.slots.length < MAX) this.create();
    for (const s of this.slots) if (!s.free && s.el.paused && !s.broken) { s.el.play().then(() => { s.free = true; }, (e) => { s.free = e?.name !== 'NotAllowedError'; }); s.el.pause(); }
  }

  private slot(m: MediaItem, at: number, now: ReadonlySet<Id>, must: boolean): Slot | null {
    let s = this.slots.find((x) => x.item === m.id && x.asset === m.asset);
    if (!s) {
      // the clip shows another file now: the element with the old one is free for others
      for (const x of this.slots) if (x.item === m.id) x.item = '';
      const free = this.slots.filter((x) => x.used !== this.tick && !now.has(x.item));
      const far = (x: Slot) => Math.abs(x.el.currentTime - at);
      s = free.filter((x) => x.asset === m.asset && !x.fresh && far(x) < 0.12).sort((x, y) => far(x) - far(y))[0];
      if (s) s.item = m.id;
      else {
        s = free.find((x) => x.asset === m.asset);
        if (!s && this.slots.length < MAX) s = this.create();
        s ??= free.sort((a, b) => a.used - b.used)[0];
        if (!s && must) s = this.slots.find((x) => !now.has(x.item));
        if (!s) return null;
        s.item = m.id; s.fresh = true; s.next = null; s.then = undefined;
        if (s.asset !== m.asset) {
          s.asset = m.asset; s.seeking = false; s.broken = false; s.at = s.last = undefined;
          this.load(s);
        }
      }
    }
    s.used = this.tick;
    return s;
  }

  private load(s: Slot) {
    const { el, asset } = s;
    playUrl(asset).then(({ url, light, hdr }) => {
      if (s.asset !== asset || (s.light === light && el.src === url)) return;
      s.light = light; s.hdr = hdr; s.seeking = false; s.fresh = true; s.broken = false;
      el.src = url; el.load();
      this.redraw();
    }, () => { s.broken = true; });
  }
  /** Another copy of this video is to be played from now on. While something plays, nothing changes. */
  renew(id: Id) { this.old.add(id); this.redraw(); }
  private old = new Set<Id>();

  private create(): Slot {
    const el = document.createElement('video') as VF;
    el.muted = true; el.playsInline = true; el.preload = 'auto'; el.disableRemotePlayback = true;
    el.setAttribute('playsinline', ''); el.setAttribute('muted', '');
    el.style.cssText = 'width:2px;height:2px;position:absolute';
    const s: Slot = { el, asset: '', item: '', ver: 0, seeking: false, next: null, fresh: true, used: 0, wish: 0, broken: false };
    let call = 0;
    const news = () => { s.ver++; if (el.paused) this.redraw(); };
    const loop = (_: number, meta?: { mediaTime: number }) => {
      const at = meta?.mediaTime, last = s.at;
      // while it jumps this may still be about the picture from before, or about the first one of a file that has just been read. In Safari that one would come on the screen for a moment
      if (!s.seeking || at === undefined || Math.abs(at - el.currentTime) < 1) s.came = true;
      if (at !== last) { s.after = at !== undefined && last !== undefined && at > last && at < last + 8 / (assetOf(s.asset)?.fps ?? 30); s.at = at; }
      if (s.asked && !el.paused) { const d = (performance.now() - s.asked) / 1000; s.asked = 0; if (d < 0.6 && el.playbackRate > 0.7) this.lag += (clamp(d, 0.02, 0.3) - this.lag) * 0.3; }
      news();
      call = el.requestVideoFrameCallback!(loop);
    };
    if (el.requestVideoFrameCallback) call = el.requestVideoFrameCallback(loop); else el.addEventListener('timeupdate', news);
    el.addEventListener('seeked', () => {
      s.seeking = s.fresh = false; s.got = performance.now();
      news();
      // where no word comes about the new picture it is there by now
      setTimeout(news, 60);
    });
    // a phone that has ended the process that plays loads its videos once more by itself. No word comes any more about a jump that was under way, the picture
    // that was drawn is gone although the video stands where it stood, and whoever waits for the next one may have been forgotten
    for (const k of ['emptied', 'loadstart']) el.addEventListener(k, () => { s.seeking = false; });
    el.addEventListener('loadeddata', () => {
      if (el.requestVideoFrameCallback) { el.cancelVideoFrameCallback(call); call = el.requestVideoFrameCallback(loop); }
      if (s.next != null) { const n = s.next; s.next = null; this.seek(s, n); } else { s.ver++; this.redraw(); setTimeout(news, 60); }
    });
    el.addEventListener('error', () => { if (el.src) { s.broken = true; s.seeking = false; this.redraw(); } });
    shelf().append(el);
    this.slots.push(s);
    return s;
  }

  /** How far a video is from this place in its file, and where it has to go for that: its last picture is a little before its end. */
  private way({ el }: Slot, t: number) { const to = clamp(t, 0, Math.max(0, (el.duration || 1e9) - 0.02)); return { to, far: Math.abs(el.currentTime - to) >= 0.012 }; }
  private seek(s: Slot, t: number, early = false) {
    const { el } = s;
    if (s.broken) return;
    if (el.readyState < 1) { s.next = t; return; }
    if (s.seeking) return;
    const { to, far } = this.way(s, t);
    s.next = null;
    if (!far && el.readyState >= 2) { if (s.fresh) { s.fresh = false; s.ver++; this.redraw(); } return; }
    s.seeking = true;
    s.after = s.came = false; s.early = early;
    el.currentTime = to + 0.0005;
  }

  private drive(s: Slot, m: MediaItem, local: number, k: number, playing: boolean, still: number, draws: boolean) {
    const { el } = s, at = srcTime(m, local), real = speedNow(m, local) * k, sp = clamp(real, 0.07, 16), off = el.currentTime - at, near = Math.max(1, sp);
    s.hop = playing && real > 16; s.then = undefined;
    // While the line waits for its sound, a video that went on would have to be slowed down afterwards, or would jump back: it starts as much earlier than the line as it needs to get going.
    // Where it is a few pictures ahead, because nobody knew that the sound comes late, it stays there until the line comes
    if (!playing || (still && still + Math.max(0, off) / sp > this.lag)) {
      if (!el.paused) el.pause();
      // Under a finger that pulls the timeline each place is wanted no more when the video gets there. Its picture is drawn all the same, or nobody would see a sharp one until the finger rests
      if (!playing && draws && !s.broken && this.way(s, at).far) s.then = at;
      else if (!playing || s.fresh || off < -0.03 * near || off > 0.2 * near) this.seek(s, at);
      return;
    }
    if (el.readyState < 1 || s.broken) { s.next = at; return; }
    // no browser plays this fast: jump from picture to picture, each a little ahead for the time the jump takes
    if (s.hop) { if (!el.paused) el.pause(); s.then = Math.min(at + 0.05 * real, srcTime(m, m.dur)); return; }
    if (s.fresh || Math.abs(off) > 0.28 * near) { if (!s.seeking) this.seek(s, at + (s.fresh ? 0 : 0.04 * sp)); }
    // small drifts are caught up by running slightly faster or slower
    const nudge = Math.abs(off) > 0.045 * near ? clamp(-off * 1.2, -0.18, 0.18) : 0;
    this.rate(s, sp * (1 + nudge));
    this.start(s);
  }
  private rate({ el }: Slot, v: number) {
    const rate = Math.round(clamp(v, 0.0625, 16) * 50) / 50;
    if (Math.abs(el.playbackRate - rate) > 0.015) { try { el.playbackRate = rate; } catch { /* outside what this browser allows */ } }
  }
  private start(s: Slot) {
    const { el } = s, ms = performance.now(), stood = el.paused && !el.ended;
    // A video that nobody sees gets four pictures a second from Chrome, until somebody asks for its next one, and that is forgotten after a second without any. So it is asked for anew with
    // every start, or the picture would hang for a quarter of a second after each pause, and a clip that is to follow would be started so much too early. And again and again while it plays:
    // the recording of a screen has no new picture for seconds where nothing moves
    if (stood || ms - s.wish > 400) { s.wish = ms; (el as VF).requestVideoFrameCallback?.(() => {}); }
    if (!stood) return;
    s.asked = s.seeking || el.readyState < 3 ? 0 : ms;
    el.play().catch(() => {});
  }

  pauseAll() { for (const s of this.slots) if (!s.el.paused) s.el.pause(); }
  dispose() { for (const s of this.slots) { s.el.pause(); s.el.removeAttribute('src'); s.el.load(); s.el.remove(); } this.slots = []; }
}
