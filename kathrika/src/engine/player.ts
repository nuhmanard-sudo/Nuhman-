/** Preview transport. The sound card's clock leads and the picture follows it, so lips stay in sync. */
import { signal } from '@preact/signals';
import { STILL_AT } from './collage';
import { clamp, duration, type Project } from './model';
import { Compositor, type RenderOpts } from './gl/compositor';
import { LiveFrames } from './media/live';
import { lutOf } from './media/assets';
import { fontVersion } from './text/fonts';
import { watched } from './media/watch';
import { pcmVersion, SR } from './audio/pcm';
import { mix, prepareSounds, sameSounds, sounds, soundsReady } from './audio/mix';

const CHUNK = Math.round(SR * 0.4), AHEAD = 1.1;

export class Player {
  readonly time = signal(0);
  readonly playing = signal(false);
  /** True while sound for the current project is still being prepared. */
  readonly loading = signal(false);
  readonly comp: Compositor;
  readonly frames: LiveFrames;
  opts: RenderOpts = {};
  loop = false;
  /** Stops here instead of at the end, for previewing one item. */
  until: number | null = null;
  onFrame?: () => void;
  /** Plays without sound, for speaking over the picture. */
  set silent(on: boolean) { this.hush = on; if (this.out) this.out.gain.value = on ? 0 : 1; }
  private hush = false;

  private p: Project | null = null;
  private raf = 0;
  private dirty = false;
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private nodes = new Set<AudioBufferSourceNode>();
  private t0 = 0; private c0 = 0; private w0 = 0;
  private audioClock = false;
  private sent = 0;
  private list: ReturnType<typeof sounds> = [];
  private retry = 0;
  private quality = 1; private slow = 0; private lastDraw = 0;
  private box = { w: 360, h: 640 };
  private off: (() => void)[] = [];

  /** `size` fixes the picture size for recording instead of fitting the screen. */
  constructor(canvas: HTMLCanvasElement, private fixed: { size?: [number, number] } = {}) {
    this.comp = new Compositor(canvas);
    this.frames = new LiveFrames(() => this.redraw());
    this.off.push(fontVersion.subscribe(() => this.redraw()), watched.subscribe(() => this.redraw()), pcmVersion.subscribe(() => { if (this.playing.peek()) this.reschedule(); this.check(); }));
    document.addEventListener('visibilitychange', this.hidden);
  }
  private hidden = () => { if (document.hidden) this.pause(); else this.redraw(); };

  /* ------------------------------------------------------------ project and size */

  setProject(p: Project | null) {
    this.p = p;
    if (!p) return this.pause();
    const end = duration(p);
    if (p.photo) this.time.value = STILL_AT;
    else if (this.time.peek() > end) this.time.value = end;
    this.resize();
    const list = sounds(p);
    // most edits do not touch sound, and restarting it for them would be heard
    if (!sameSounds(list, this.list)) {
      this.list = list;
      this.check();
      if (this.playing.peek()) this.reschedule();
    }
    this.redraw();
  }
  get project() { return this.p; }

  private check() {
    const p = this.p;
    if (!p) return;
    const ok = soundsReady(p);
    this.loading.value = !ok;
    if (!ok) void prepareSounds(p);
  }

  /** Size of the preview on screen, in CSS pixels. */
  setBox(w: number, h: number) { this.box = { w, h }; this.resize(); this.redraw(); }
  private resize() {
    const p = this.p;
    if (this.fixed.size) return this.comp.resize(...this.fixed.size);
    if (!p) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const fit = Math.min(this.box.w / p.w, this.box.h / p.h) * dpr;
    const short = Math.min(p.w, p.h) * fit;
    const k = fit * Math.min(1, 760 / short) * (this.playing.peek() ? this.quality : 1);
    this.comp.resize(Math.max(64, p.w * k), Math.max(64, p.h * k));
  }

  /* ------------------------------------------------------------ transport */

  async play(from = this.time.peek()) {
    const p = this.p;
    if (!p || p.photo || this.playing.peek()) return;
    const end = this.until ?? duration(p);
    if (from >= end - 0.03) from = 0;
    this.playing.value = true;
    this.time.value = from;
    this.slow = 0;
    this.frames.sync(p, from, true);
    this.frames.prime();
    this.wake();
    // give freshly shown videos a moment so sound does not run ahead of the picture
    for (let i = 0; i < 25 && this.playing.peek() && this.frames.waiting(p, from); i++) { this.frames.sync(p, from, false); this.redraw(); await sleep(40); }
    if (!this.playing.peek()) return;
    await this.start(from);
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.step);
  }

  private wake() {
    if (!this.ctx) {
      try {
        const nav = navigator as Navigator & { audioSession?: { type: string } };
        if (nav.audioSession) nav.audioSession.type = 'playback'; // heard even with the iPhone's silent switch on
        this.ctx = new AudioContext({ sampleRate: SR, latencyHint: 'interactive' });
        this.out = this.ctx.createGain();
        this.out.gain.value = this.hush ? 0 : 1;
        this.out.connect(this.ctx.destination);
      } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
  }

  /** Sound of this player as a track, for recording. Silent on the speakers. */
  tap(): MediaStreamTrack | null {
    this.wake();
    if (!this.ctx || !this.out) return null;
    const d = this.ctx.createMediaStreamDestination();
    this.out.disconnect();
    this.out.connect(d);
    return d.stream.getAudioTracks()[0] ?? null;
  }

  private async start(from: number) {
    this.stopNodes();
    const { ctx } = this;
    if (ctx && ctx.state !== 'running') await Promise.race([ctx.resume().catch(() => {}), sleep(350)]);
    this.audioClock = ctx?.state === 'running';
    this.t0 = from;
    this.c0 = (ctx?.currentTime ?? 0) + 0.05;
    this.w0 = performance.now() + 50;
    this.sent = Math.round(from * SR);
    this.feed();
  }

  private now(): number {
    const wall = this.t0 + (performance.now() - this.w0) / 1000;
    if (!this.audioClock || !this.ctx) return Math.max(this.t0, wall);
    const lag = this.ctx.outputLatency || this.ctx.baseLatency || 0;
    const heard = this.t0 + (this.ctx.currentTime - this.c0) - lag;
    // the audio clock moves in steps; glide on the wall clock and lean towards it
    const err = heard - wall;
    if (Math.abs(err) > 0.12) this.w0 -= err * 1000; else this.w0 -= err * 40;
    return Math.max(this.t0, this.t0 + (performance.now() - this.w0) / 1000);
  }

  private feed() {
    const { ctx, out, p } = this;
    if (!ctx || !out || !p || !this.audioClock) return;
    const total = Math.round((this.until ?? duration(p)) * SR);
    const upto = Math.min(total, Math.round((this.t0 + (ctx.currentTime - this.c0) + AHEAD) * SR));
    while (this.sent < upto) {
      const n = Math.min(CHUNK, total - this.sent);
      const at = this.c0 + this.sent / SR - this.t0;
      const [l, r] = mix(this.list, this.sent, n);
      const b = ctx.createBuffer(2, n, SR);
      b.copyToChannel(l as Float32Array<ArrayBuffer>, 0); b.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
      const node = ctx.createBufferSource();
      node.buffer = b;
      node.connect(out);
      const late = ctx.currentTime - at;
      if (late < n / SR) node.start(Math.max(at, 0), Math.max(0, late));
      node.onended = () => { node.disconnect(); this.nodes.delete(node); };
      this.nodes.add(node);
      this.sent += n;
    }
  }
  private stopNodes() { for (const n of this.nodes) { n.onended = null; try { n.stop(); } catch { /* not started */ } n.disconnect(); } this.nodes.clear(); }

  /** After an edit during playback: drops queued sound and mixes again from here. */
  private reschedule() {
    if (!this.audioClock || !this.ctx) return;
    this.stopNodes();
    this.sent = Math.max(0, Math.round((this.t0 + (this.ctx.currentTime - this.c0) + 0.03) * SR));
    this.feed();
  }

  private step = () => {
    const p = this.p;
    if (!this.playing.peek() || !p) return;
    this.raf = requestAnimationFrame(this.step);
    const end = this.until ?? duration(p);
    const t = this.now();
    if (t >= end) {
      if (this.loop && end > 0.2) { void this.start(0); this.time.value = 0; return; }
      this.time.value = end;
      this.pause();
      return;
    }
    this.time.value = t;
    this.feed();
    this.draw(t, true);
    this.pace();
  };

  /** Lowers the preview resolution on phones that cannot keep up. */
  private pace() {
    const now = performance.now(), gap = now - this.lastDraw;
    this.lastDraw = now;
    if (gap > 500) return;
    this.slow = clamp(this.slow + (gap > 44 ? 1 : gap < 28 ? -0.4 : 0), 0, 30);
    if (this.slow >= 24 && this.quality > 0.45) { this.quality = Math.max(0.45, this.quality * 0.78); this.slow = 0; this.resize(); }
  }

  pause() {
    if (!this.playing.peek()) return;
    this.playing.value = false;
    this.until = null;
    cancelAnimationFrame(this.raf);
    this.stopNodes();
    this.frames.pauseAll();
    this.resize();
    this.redraw();
  }
  toggle() { if (this.playing.peek()) this.pause(); else void this.play(); }

  seek(t: number) {
    const p = this.p;
    if (!p) return;
    this.pause();
    this.time.value = p.photo ? STILL_AT : clamp(t, 0, Math.max(0, duration(p)));
    this.redraw();
  }

  /** Short bit of sound while scrubbing or auditioning a library sound. */
  async audition(l: Float32Array, r: Float32Array) {
    this.wake();
    const { ctx, out } = this;
    if (!ctx || !out) return null;
    if (ctx.state !== 'running') await ctx.resume().catch(() => {});
    const b = ctx.createBuffer(2, l.length, SR);
    b.copyToChannel(l as Float32Array<ArrayBuffer>, 0); b.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
    const n = ctx.createBufferSource();
    n.buffer = b; n.connect(out); n.start();
    return n;
  }

  /* ------------------------------------------------------------ drawing */

  redraw = () => {
    if (this.playing.peek() || this.dirty) return;
    this.dirty = true;
    requestAnimationFrame(() => { this.dirty = false; if (!this.playing.peek()) this.draw(this.shownTime(), false); });
  };

  /** At the very end there is no frame left, so the last one is shown. */
  private shownTime(): number {
    const p = this.p!;
    if (!p) return 0;
    const end = duration(p), t = this.time.peek();
    return t >= end - 1e-3 ? Math.max(0, end - 0.5 / p.fps) : t;
  }

  private draw(t: number, playing: boolean) {
    const p = this.p;
    if (!p) return;
    this.frames.sync(p, t, playing);
    let ok = false;
    try { ok = this.comp.render(p, t, this.frames.provider, { lut: lutOf, ...this.opts }); } catch (e) { console.error(e); ok = true; }
    this.onFrame?.();
    clearTimeout(this.retry);
    if (!ok && !playing) this.retry = window.setTimeout(this.redraw, 90);
  }

  dispose() {
    this.pause();
    this.off.forEach((f) => f());
    document.removeEventListener('visibilitychange', this.hidden);
    clearTimeout(this.retry);
    this.frames.dispose();
    this.comp.dispose();
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
