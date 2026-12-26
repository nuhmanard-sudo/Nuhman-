/** Preview transport. The sound card's clock leads and the picture follows it, so lips stay in sync. */
import { signal } from '@preact/signals';
import { STILL_AT } from './collage';
import { clamp, duration, type Project } from './model';
import { Compositor, type RenderOpts } from './gl/compositor';
import { LiveFrames } from './media/live';
import { decodeAnew, lutOf, moved } from './media/assets';
import { lightened } from './media/light';
import { fontVersion } from './text/fonts';
import { watched } from './media/watch';
import { cutVersion } from './cut/cut';
import { hold, pcmVersion, release, SR } from './audio/pcm';
import { mix, prepareSounds, sameSounds, soundReady, sounds, soundsReady } from './audio/mix';
import { speaker } from './audio/session';
import { moments, Pace, type Moment } from './ahead';

/** Sound is mixed in pieces of this many samples: at once as far as `SOON` seconds from now, then a piece with every picture until `AHEAD` is reached. */
const CHUNK = Math.round(SR * 0.15), SOON = 0.4, AHEAD = 1.3;
/** So quiet that nobody hears it, but not silent: it keeps the speaker awake. */
const HUSH = 1e-5;

export type Quality = 'auto' | 'low' | 'medium' | 'high';
/** The most points on the short side of the preview, its share of what fits on the screen, and the points of the screen that count for one of CSS. */
const QUALITY: Record<Quality, [number, number, number]> = { auto: [760, 1, 2.5], low: [360, 0.55, 2.5], medium: [540, 0.78, 2.5], high: [1440, 1, 4] };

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
  /** Plays without sound, for speaking over the picture. It needs no sound card then: the line goes by the page's own clock, and nothing that happens to the sound of the phone holds it. */
  set silent(on: boolean) { this.hush = on; if (this.out) this.out.gain.value = on ? 0 : 1; }
  private hush = false;

  private p: Project | null = null;
  private raf = 0;
  private dirty = false;
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private nodes = new Set<AudioBufferSourceNode>();
  /** The line's second `t0` is heard when the clock of the sound shows `c0`, and lies at `w0` of the page's own clock. Before `from`, where playing began, the line never goes. */
  private t0 = 0; private c0 = 0; private w0 = 0; private from = 0;
  private audioClock = false;
  /** Where the clock of the sound stood when it was last seen to move, when that was, and when somebody looked last. `leap`: so many seconds it goes in one step, on some phones a fraction of a picture and with some earphones maybe several. */
  private beat = -1; private beatAt = 0; private seen = 0; private leap = 0;
  /** The start of playing for which the sound card was made anew. */
  private other = 0;
  /** When the speaker got something to play last, and what the clock of the sound has to show until it goes for good. */
  private loud = 0; private sure = 0;
  private taped = false;
  private sent = 0;
  private list: ReturnType<typeof sounds> = [];
  private retry = 0;
  private pace = new Pace(); private drawn = 0;
  private sharp: Quality = 'auto';
  /** What has been made ready for later, and when to look again if something was still missing. */
  private ready = new Map<Moment, number>();
  private resting = 0;
  private box = { w: 360, h: 640 };
  private off: (() => void)[] = [];

  /** `size` fixes the picture size for recording instead of fitting the screen. */
  constructor(canvas: HTMLCanvasElement, private fixed: { size?: [number, number] } = {}) {
    this.comp = new Compositor(canvas);
    this.frames = new LiveFrames(() => this.redraw());
    if (fixed.size) { this.frames.size = fixed.size; this.comp.resize(...fixed.size); }
    const { g } = this.comp, { onRestore } = g;
    g.onRestore = () => { onRestore?.(); decodeAnew(); this.redraw(); }; // the canvas is empty when the graphics chip was taken away and comes back
    this.off.push(fontVersion.subscribe(() => this.redraw()), watched.subscribe(() => this.redraw()), cutVersion.subscribe(() => this.redraw()), ...[lightened, moved].map((s) => s.subscribe((x) => { if (x) this.frames.renew(x.id); })), pcmVersion.subscribe(() => { if (this.playing.peek()) this.reschedule(); this.check(); }));
    document.addEventListener('visibilitychange', this.hidden);
    document.addEventListener('pointerdown', this.rouse, true);
  }
  private hidden = () => { if (document.hidden) this.pause(); else this.redraw(); };

  /* ------------------------------------------------------------ project and size */

  setProject(p: Project | null) {
    const opened = p?.id !== this.p?.id;
    this.p = p;
    if (!p) return this.pause();
    const end = duration(p);
    if (p.photo) this.time.value = STILL_AT;
    else if (this.time.peek() > end) this.time.value = end;
    const list = sounds(p);
    // most edits do not touch sound, and restarting it for them would be heard
    if (!sameSounds(list, this.list)) {
      this.list = list;
      hold(this, list);
      this.check(opened ? 'opened' : 'edited');
      if (this.playing.peek()) this.reschedule();
    }
    this.ready.clear();
    this.redraw();
  }
  get project() { return this.p; }

  /** When the sounds were last changed, and what waits for the finger to rest. */
  private edited = 0; private asking = 0;
  /** What could not be read is only tried again when a project is opened: each failure would ask for the next, and playing would begin anew every time. */
  private check(why: 'opened' | 'edited' | 'read' = 'read') {
    const p = this.p, now = performance.now();
    if (!p) return;
    const ok = soundsReady(p), go = () => { this.asking = 0; if (this.p) void prepareSounds(this.p, undefined, why === 'opened'); };
    this.loading.value = !ok;
    if (why === 'read' && this.asking) return;
    clearTimeout(this.asking); this.asking = 0;
    // while a finger moves a slider nothing is prepared that the next moment throws away
    if (!ok) { if (why === 'edited' && now - this.edited < 250) this.asking = window.setTimeout(go, 250); else go(); }
    if (why !== 'read') this.edited = now;
  }
  /** Whether this item can be heard already, or never will be. */
  heard(id: string): boolean { const s = this.list.find((x) => x.id === id); return !s || soundReady(s); }

  /** How sharp the preview is. 'auto' measures what the phone can do while it plays. */
  set quality(q: Quality) { this.sharp = q; this.redraw(); }
  /** Share of the full size that the phone turned out to manage, to begin with it the next time. */
  get speed() { return this.pace.k; }
  set speed(k: number) { this.pace.k = Math.min(1, Math.max(0.5, k || 1)); }

  /** Size of the preview on screen, in CSS pixels. */
  setBox(w: number, h: number) { this.box = { w, h }; this.redraw(); }
  /** Only just before drawing: another size empties the canvas, and until the next picture the preview would be dark. */
  private resize() {
    const p = this.p;
    if (!p || this.fixed.size) return;
    const [most, share, dots] = QUALITY[this.sharp], side = Math.min(p.w, p.h);
    const fit = Math.min(this.box.w / p.w, this.box.h / p.h) * Math.min(window.devicePixelRatio || 1, dots);
    const full = fit * Math.min(share, most / (side * fit)), k = Math.max(64 / side, full * (this.sharp === 'auto' && this.playing.peek() ? this.pace.k : 1)), [w, h] = this.frames.size; // 64: a stage can be very low, as beside the keyboard of a phone that lies on its side
    if (Math.abs(w - p.w * full) > 1 || Math.abs(h - p.h * full) > 1) this.frames.size = [p.w * full, p.h * full];
    this.comp.resize(p.w * k, p.h * k);
  }

  /* ------------------------------------------------------------ transport */

  /** Counts how often playing was started. */
  private turn = 0;
  /** Whether that start is the one that plays now. While it waited, somebody may have paused and begun elsewhere. */
  private on(turn: number) { return this.playing.peek() && this.turn === turn; }

  async play(from = this.time.peek()) {
    const p = this.p;
    if (!p || p.photo || this.playing.peek()) return;
    if (document.hidden) { this.until = null; return; } // work was finished while another app is on the screen: nobody there wants to hear it
    const end = this.until ?? duration(p);
    if (from >= end - 0.03) from = 0;
    const turn = ++this.turn;
    this.audioClock = false; // the times of the last playback count no longer: a sound that is ready before this one begins would come from there
    this.playing.value = true;
    this.time.value = from;
    clearTimeout(this.resting);
    this.pace.begin();
    this.ready.clear();
    this.frames.sync(p, from, false);
    this.frames.prime();
    if (!this.hush) this.wake();
    // give freshly shown videos a moment so sound does not run ahead of the picture. One that is still on its way to where a finger was before goes on from there
    for (let i = 0; i < 25 && this.on(turn) && this.frames.waiting(p, from); i++) { await sleep(40); if (this.on(turn)) this.frames.sync(p, from, false); }
    if (!this.on(turn)) return;
    await this.start(from);
    if (!this.on(turn)) return;
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.step);
  }

  private wake() {
    this.stuck(performance.now(), 1400); // here somebody has just tapped, and another one may start. Earphones that wake up let the clock wait too: they get their time, or quick taps would cost them their sound card
    if (!this.ctx) {
      try {
        speaker();
        this.ctx = new AudioContext({ sampleRate: SR, latencyHint: 'interactive' });
        this.out = this.ctx.createGain();
        this.out.gain.value = this.hush ? 0 : 1;
        this.out.connect(this.ctx.destination);
      } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
    this.rouse();
  }
  /**
   * A phone lets its speaker sleep when nothing was heard for half a minute, and wireless earphones do the same. The next sound has to wake them, which takes up to half a second: the clock of
   * the sound goes on for a moment, and stands then until they are awake. A film would begin and stop again at once. So a finger that touches the screen wakes them already, with something
   * that nobody can hear, and mostly they are awake when it taps "play".
   */
  private rouse = () => {
    const { ctx } = this, ms = performance.now();
    if (!ctx || !this.p) return;
    if (ctx.state !== 'running' || ms - this.loud > 25000) this.sure = ctx.currentTime + 0.1;
    if (ctx.state !== 'running' || this.taped || ms - this.loud < 5000) return;
    const b = ctx.createBuffer(1, 1, SR), n = ctx.createBufferSource();
    b.getChannelData(0)[0] = HUSH;
    n.buffer = b; n.connect(ctx.destination); n.start();
    this.loud = ms;
  };
  /** Waits until the sound card is awake: it says so a while before its clock goes, and nothing is heard until then. False when nobody needs it any more. */
  private async awake(ctx: AudioContext, turn: number): Promise<boolean> {
    if (ctx.state !== 'running') await ctx.resume();
    for (const c = Math.max(ctx.currentTime, this.sure); this.on(turn) && this.ctx === ctx; await sleep(4)) { this.look(performance.now()); if (ctx.currentTime > c) return true; }
    return false;
  }

  /** Sound of this player as a track, for recording. Silent on the speakers. */
  tap(): MediaStreamTrack | null {
    this.wake();
    if (!this.ctx || !this.out) return null;
    const d = this.ctx.createMediaStreamDestination();
    this.taped = true;
    this.out.disconnect();
    this.out.connect(d);
    return d.stream.getAudioTracks()[0] ?? null;
  }

  private async start(from: number) {
    this.stopNodes();
    if (this.hush) return this.begin(from);
    const { ctx, turn } = this, up = ctx ? this.awake(ctx, turn).catch(() => false) : Promise.resolve(false);
    // a film that is recorded waits longer, or its first sounds would be missing
    const ok = await Promise.race([up, sleep(this.taped ? 5000 : 500)]);
    if (!this.on(turn)) return;
    // some earphones take longer: the picture goes on, and the sound joins it when it can
    if (!ok) this.join(up);
    this.begin(from, false, !!ok);
  }
  /** The picture goes on without its sound. That comes in as soon as its card is awake. */
  private join(up: Promise<boolean>) {
    const { turn } = this;
    void up.then((ok) => { if (ok && this.on(turn) && !this.audioClock) this.begin(this.now(), true, true); }, () => {});
  }
  /**
   * Goes on from here, with sound when the sound card is awake. The line stands still until the first sound comes out of the speaker, and the videos with it: they are told how long.
   * `goes`: the picture is under way already. Then the sound begins where the line will be at that moment, and nothing stands still.
   */
  private begin(from: number, goes = false, awake = !this.hush && this.ctx?.state === 'running' && this.ctx.currentTime > this.sure) {
    const { ctx } = this;
    this.stopNodes();
    this.audioClock = awake;
    const wait = 0.05 + (this.audioClock ? this.lag : 0);
    this.from = from;
    this.t0 = goes ? from + wait : from;
    this.c0 = (ctx?.currentTime ?? 0) + 0.05;
    this.w0 = performance.now() + wait * 1000;
    this.look(performance.now());
    this.beatAt = this.seen;
    this.sent = Math.round(this.t0 * SR);
    this.feed();
    if (this.p) this.frames.sync(this.p, from, true, this.still);
  }
  /** When the line is at this second, in ms of the page's own clock. Only right while it plays. */
  passes(t: number): number { return this.w0 + (t - this.t0) * 1000; }
  /** Seconds until the line begins to move, or goes on. While the clock of the sound stands nobody knows. */
  private get still(): number { return this.asleep ? 1 : Math.max(0, (this.w0 - performance.now()) / 1000 + this.from - this.t0); }
  /** Notes where the clock of the sound is. */
  private look(ms: number) {
    const c = this.ctx?.currentTime ?? 0;
    if (c !== this.beat) {
      if (this.beat >= 0) this.leap = Math.max(Math.min(0.25, c - this.beat - (ms - this.seen) / 1000), this.leap * 0.9);
      this.beat = c; this.beatAt = ms;
    }
    this.seen = ms;
  }
  /** The sound card says that it runs, but its clock stands, as when the phone changes over from its speaker to earphones. */
  private get asleep(): boolean { return this.audioClock && performance.now() - this.beatAt > 120 + this.leap * 1000; }
  /** How late a sound comes out of the speaker, as with wireless earphones. The line waits for it. Nobody waits for a sound that goes into a recorder. */
  private get lag(): number { return this.taped ? 0 : this.ctx?.outputLatency || this.ctx?.baseLatency || 0; }
  /**
   * The clock of the sound can stand still although the phone says that it runs, as when the system has ended the part of the phone that plays. Nothing is heard from such a sound card any
   * more. It is given up here when its clock has stood for so long (`after`, in ms), and this says true. A phone that says that it has taken the sound away, for a call or because the
   * earphones were pulled out, gives it back to this very card, and the line waits with it: another card might need a tap first. A recording stays as it is: its sound comes from this card.
   * `gap`: ms since the last picture. Where the whole page stood still, the clock may have stood with it.
   */
  private stuck(ms: number, after: number, gap = 0): boolean {
    const { ctx } = this;
    if (!ctx) return false;
    this.look(ms);
    if (gap > 500 || ctx.state !== 'running') this.beatAt = ms;
    if (this.taped || ms - this.beatAt < after) return false;
    console.warn('the clock of the sound stands still');
    this.stopNodes();
    this.ctx = this.out = null;
    void ctx.close().catch(() => {});
    return true;
  }
  /** While it plays the line would stand still with that clock for good. The picture goes on by itself then, and the sound joins it with another sound card. If that one stands still too, there is no sound until somebody taps "play" again. */
  private listen(ms: number, gap: number) {
    if (this.hush || !this.stuck(ms, 2000, gap)) return;
    const { turn } = this;
    this.audioClock = false; this.t0 = this.from = this.time.peek(); this.w0 = ms;
    if (this.other === turn) return;
    this.other = turn;
    this.wake();
    const card = this.ctx as AudioContext | null;
    if (card) this.join(this.awake(card, turn));
  }

  private now(): number {
    const ms = performance.now(), wall = () => this.t0 + (ms - this.w0) / 1000;
    if (this.audioClock && this.ctx) {
      const err = this.t0 + (this.ctx.currentTime - this.c0) - this.lag - wall();
      // the audio clock moves in steps, and with some earphones in coarse ones; glide on the wall clock and lean towards it
      this.w0 -= err * (Math.abs(err) > 0.12 + this.leap || this.asleep ? 1000 : 40);
    }
    return Math.max(this.from, wall());
  }

  private feed() {
    const { ctx, out, p } = this;
    if (!ctx || !out || !p || !this.audioClock) return;
    const total = Math.round((this.until ?? duration(p)) * SR), heard = this.t0 + (ctx.currentTime - this.c0);
    const soon = Math.round((heard + SOON) * SR), upto = Math.min(total, Math.round((heard + AHEAD) * SR));
    for (let first = true; this.sent < upto && (first || this.sent < soon); first = false) {
      const n = Math.min(CHUNK, total - this.sent);
      const at = this.c0 + this.sent / SR - this.t0;
      const [l, r] = mix(this.list, this.sent, n);
      const b = ctx.createBuffer(2, n, SR);
      b.copyToChannel(l as Float32Array<ArrayBuffer>, 0); b.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
      if (!this.taped) { b.getChannelData(0)[0] += HUSH; this.loud = performance.now(); } // a film can be silent for a while, and must not stop where its sound begins again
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
    const now = performance.now(), gap = now - this.drawn;
    if (gap < 10) return; // sixty pictures a second are plenty, on screens that show twice as many too
    const end = this.until ?? duration(p);
    this.listen(now, gap);
    // the phone has taken the sound away for a while: line and picture stand where they are until it gives it back, and an edit is seen all the same
    if (this.audioClock && this.ctx?.state !== 'running') { const at = this.time.peek(); this.w0 = now - (at - this.t0) * 1000; this.drawn = now; return this.draw(at, false); }
    const t = this.now();
    if (t >= end) {
      if (this.loop && end > 0.2) { this.begin(0); this.time.value = 0; return; }
      this.time.value = end;
      this.pause();
      return;
    }
    this.drawn = now;
    this.time.value = this.from = t; // it never goes back: when the sound comes later than it was thought, line and picture wait for it where they are
    this.feed();
    if (this.sharp === 'auto') this.pace.add(gap);
    this.draw(t, true);
    this.prepare(t, 1.8);
  };

  /** Makes one thing ready that comes on screen within `far` seconds. False when there is nothing left to do. */
  private prepare(t: number, far: number): boolean {
    const p = this.p, now = performance.now();
    if (!p || this.comp.g.lost) return false;
    if (this.comp.work()) return true;
    let left = false;
    for (const m of moments(p)) {
      if (m.at > t + far) break;
      const again = this.ready.get(m) ?? 0;
      if (m.look <= t || again === Infinity) continue;
      left = true;
      if (again > now) continue;
      this.ready.set(m, this.comp.rehearse(p, m.look, this.frames.later, { lut: lutOf, ...this.opts }) ? Infinity : now + 150);
      return true;
    }
    return left;
  }

  /** While nothing else happens, the next seconds are made ready, so that playing starts without a halt. */
  private rest(wait = 350) {
    clearTimeout(this.resting);
    this.resting = window.setTimeout(() => { if (!this.playing.peek() && !document.hidden && this.prepare(this.shownTime(), 5)) this.rest(30); }, wait);
  }

  pause() {
    if (!this.playing.peek()) return;
    this.playing.value = false;
    this.until = null;
    cancelAnimationFrame(this.raf);
    this.stopNodes();
    this.frames.pauseAll();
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
    this.resize();
    this.frames.sync(p, t, playing, playing ? this.still : 0, true);
    let ok = false;
    try { ok = this.comp.render(p, t, this.frames.provider, { lut: lutOf, lazy: playing, ...this.opts }); } catch (e) { console.error(e); ok = true; }
    this.onFrame?.();
    this.frames.drawn();
    clearTimeout(this.retry);
    if (!ok && !playing) this.retry = window.setTimeout(this.redraw, 90);
    if (!playing) this.rest();
  }

  dispose() {
    this.pause();
    this.p = null; // the picture that this has just asked for would make new videos, and look for them for ever
    release(this);
    this.off.forEach((f) => f());
    document.removeEventListener('visibilitychange', this.hidden);
    document.removeEventListener('pointerdown', this.rouse, true);
    clearTimeout(this.retry);
    clearTimeout(this.resting);
    clearTimeout(this.asking);
    this.frames.dispose();
    this.comp.dispose();
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
