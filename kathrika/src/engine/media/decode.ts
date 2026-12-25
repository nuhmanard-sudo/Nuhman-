/** Exact frames for export, decoded in order. Falls back to seeking a <video> when the browser cannot decode the file directly. */
import { EncodedPacketSink, VideoSampleSink, type InputVideoTrack, type VideoSample } from 'mediabunny';
import { covers, every, shown, srcTime, TF0, type Background, type Id, type MediaItem, type Project } from '../model';
import { cutAll, cutAt, cutClips, cutMoment } from '../cut/cut';
import type { FrameIn, FrameProvider } from '../gl/compositor';
import { assetOf, blobOf, ensureBitmap, ensureLut, hdrIn, held, LIVE_SIDE, openInput, seekTo, videoElement, videoIn } from './assets';
import { stillFrame } from './live';
import { hdrOf, lightOf, untouched, type Hdr } from './hdr';
import { route, Sides } from './sides';
import { OWN, ownCan, type By } from './pictures';
import { needsWatching, readings, watchClip, type Job } from './watch';
import { sceneById } from '@/data';
import { Cancelled, Dead, lent, NoAnswer, onScreen, within } from '../stop';

/** Asked for a moment later than the frame begins, so rounding never picks the one before. */
const SLIP = 2e-4;
/** Photos are read this long before they are seen, in seconds of the film. */
const SOON = 0.7;

/** Numbers every picture ever read, so a newly opened reader is never mistaken for an earlier one of the same clip. */
let serial = 0;

interface Reader { next(srcT: number): Promise<void>; frame(): FrameIn | null; /** Time in the file of the picture on show. */ at(): number; close(): void; /** Reads with a player of the page, which stands still while the app is not on the screen. */ slow?: boolean; /** How the clip is read, for the report of a problem. */ how: string }

/** What a clip is, for the report: its kind, its size and how many pictures a second it has. A clip of 60 a second has twice as many to decode as one of 30. */
const called = (m: MediaItem, kind: string, w: number, h: number, hdr?: Hdr | false) => { const fps = assetOf(m.asset)?.fps; return `${kind} ${w}x${h}${fps ? ` of ${Math.round(fps)} a second` : ''}${hdr ? ` in ${hdr.toUpperCase()}` : ''}`; };

/** From when on a file has pictures. One that was cut out of a longer film without care begins with some that need an earlier one, which is not there: nobody can read those, whatever the file says about them. */
const firstPicture = async (track: InputVideoTrack) => (await new EncodedPacketSink(track).getFirstKeyPacket({ verifyKeyPackets: true }).catch(() => null))?.timestamp ?? (await track.getFirstTimestamp());
/** Which way up and which way round the file says that its pictures are. */
const turned = (s: VideoSample) => ({ rot: ((s.rotation / 90) % 4) as 0 | 1 | 2 | 3, mirror: s.flip });

/** The pictures of a clip for a decoder, or null when there is none for it. */
async function trackFor(m: MediaItem, by: By): Promise<InputVideoTrack | null> {
  const track = await videoIn(openInput(await blobOf(m.asset)));
  return track && (await (by ? ownCan(await track.getDecoderConfig()) : track.canDecode())) ? track : null;
}
const decodedBy = (by: By) => (by ? 'decoded by the program' : 'decoded');
/** What there is to do with the numbers of a decoded picture. One that the library had to paint has gone through the browser's hands already. */
const kindOf = async (track: InputVideoTrack) => { const hdr = await hdrOf(track), raw = !!hdr && (await untouched()); return { hdr, of: (pic: unknown) => (raw && pic instanceof VideoFrame ? { hdr } : {}) }; };

async function sampleReader(m: MediaItem, times: number[], by: By): Promise<Reader | null> {
  const track = await trackFor(m, by);
  if (!track) return null;
  const first = await firstPicture(track), kind = await kindOf(track);
  const it = new VideoSampleSink(track, by).samplesAtTimestamps(times.map((t) => Math.max(first, t) + SLIP));
  let cur: VideoSample | null = null, pic: ReturnType<VideoSample['toCanvasImageSource']> | null = null, ver = 0;
  const drop = () => { if (pic instanceof VideoFrame) pic.close(); pic = null; cur?.close(); cur = null; };
  return {
    async next() {
      const r = await it.next();
      if (r.done || !r.value) return; // past the last frame: hold it
      drop();
      cur = r.value; pic = cur.toCanvasImageSource(); ver = ++serial;
    },
    frame() {
      if (!cur || !pic) return null;
      return { key: 'x:' + m.id, w: cur.squarePixelWidth, h: cur.squarePixelHeight, src: pic as TexImageSource, ver, ...turned(cur), ...kind.of(pic) };
    },
    at: () => cur?.timestamp ?? 0,
    close() { drop(); it.return().catch(() => {}); },
    how: `${called(m, track.codec ?? 'video', track.displayWidth, track.displayHeight, kind.hdr)}, ${decodedBy(by)}`,
  };
}

/** Two neighbouring frames at a time, for slow motion that fades from one to the next. */
async function pairReader(m: MediaItem, start: number, by: By): Promise<Reader | null> {
  const track = await trackFor(m, by);
  if (!track) return null;
  const kind = await kindOf(track);
  type One = { s: VideoSample; pic: ReturnType<VideoSample['toCanvasImageSource']>; n: number; ver: number };
  const it = new VideoSampleSink(track, by).samples(Math.max(await firstPicture(track), start));
  let a: One | null = null, b: One | null = null, n = 0, now = start, over = false;
  const drop = (o: One | null) => { if (o?.pic instanceof VideoFrame) o.pic.close(); o?.s.close(); };
  const more = async () => { const r = await it.next(); if (r.done || !r.value) { over = true; return null; } return { s: r.value, pic: r.value.toCanvasImageSource(), n: ++n, ver: ++serial }; };
  return {
    async next(t) {
      now = t;
      a ??= await more();
      if (!b && !over) b = await more();
      while (b && b.s.timestamp <= t + SLIP) { drop(a); a = b; b = over ? null : await more(); }
    },
    frame() {
      if (!a) return null;
      // two names in turn, so that each frame is sent to the graphics chip only once
      const f: FrameIn = { key: `x:${m.id}:${a.n % 2}`, w: a.s.squarePixelWidth, h: a.s.squarePixelHeight, src: a.pic as TexImageSource, ver: a.ver, ...turned(a.s), ...kind.of(a.pic) };
      if (b) { f.then = { key: `x:${m.id}:${b.n % 2}`, src: b.pic as TexImageSource, ver: b.ver }; f.mix = Math.max(0, Math.min(1, (now - a.s.timestamp) / Math.max(1e-4, b.s.timestamp - a.s.timestamp))); }
      return f;
    },
    at: () => a?.s.timestamp ?? 0,
    close() { drop(a); drop(b); a = b = null; it.return().catch(() => {}); },
    how: `${called(m, track.codec ?? 'video', track.displayWidth, track.displayHeight, kind.hdr)}, ${decodedBy(by)}, in pairs`,
  };
}

async function elementReader(m: MediaItem): Promise<Reader> {
  const el = await videoElement(m.asset), hdr = await hdrIn(m.asset), light = await lightOf(hdr);
  let ver = 0;
  return {
    async next(t) { await seekTo(el, Math.min(t, Math.max(0, el.duration - 0.02)), true); ver = ++serial; },
    frame: () => ({ key: 'x:' + m.id, w: el.videoWidth, h: el.videoHeight, src: el, ver, hdr: light }),
    at: () => el.currentTime,
    close() { el.removeAttribute('src'); el.load(); },
    slow: true,
    // picture by picture with the page's own player: many times slower than decoding, and all that is left where a phone cannot decode the file
    how: `${called(m, 'video', el.videoWidth, el.videoHeight, hdr)}, sought with the phone's player (slow)`,
  };
}

/** Time in the file at time `t` of the timeline, or null when the picture is not on screen. */
const through = (r: MediaItem[], t: number): number | null => { for (const m of r) { if (!covers(m, t)) return null; t = srcTime(m, t - m.start); } return t; };

/** Whether there is anything to show of a clip: its file, or what the app draws itself. */
const hasPicture = (m: MediaItem) => !!m.sub || m.asset.startsWith('color:') || (m.asset.startsWith('scene:') ? !!sceneById(m.asset.slice(6).split('?')[0]) : ['video', 'image'].includes(assetOf(m.asset)?.kind ?? ''));

/** A photo as the background, the way the compositor asks for it. */
const behind = (asset: Id): MediaItem => ({ kind: 'media', id: 'bg', asset, start: 0, dur: 1e9, lane: 0, in: 0, speed: 1, keepPitch: true, vol: 0, fit: 'fill', tf: TF0 });

export class ExportFrames {
  private readers = new Map<Id, Reader>();
  private failed = new Set<Id>();
  private sides: Sides;
  /** Photos that are needed all the time, and those that are kept for now. */
  private always: Id[] = [];
  private kept = new Set<Id>();
  /** Files that could not be read at all, by name, and since when. One that is not in the library any more has no name. */
  readonly missing = new Map<string, number>();
  private t = 0;
  /** Clips that were read well. */
  private fine = new Set<Id>();
  /** How often a phone's decoder did not answer while the next way of reading did. */
  private mute = { chip: 0, own: 0 };
  /** Files whose background could not be taken away. */
  readonly uncut = new Set<string>();
  /** The ways in which clips were read, for the report of a problem: a film is slow to make when a clip has to be sought picture by picture. */
  readonly how = new Set<string>();
  /** `size` is that of the finished picture, which photos are read for. */
  constructor(private p: Project, private fps: number, private from: number, private to: number, size: [w: number, h: number] = [p.w, p.h]) { this.sides = new Sides(p, size, 1.25); }

  readonly provider: FrameProvider = (m, srcT, p) => {
    const s = stillFrame(p, m, srcT, () => {}, assetOf(m.asset)?.kind === 'image' ? this.sides.of(m) : 0);
    if (s !== undefined) return s;
    const r = this.readers.get(m.id), f = r?.frame();
    if (f && (m.steady || m.flicker)) Object.assign(f, readings(m, r!.at()));
    if (f && m.cut) f.cut = cutAt(m, r!.at(), f.mix);
    return f ?? null;
  };

  private async photo(m: MediaItem) {
    if (this.failed.has(m.asset)) return;
    try { return await within(20000, ensureBitmap(m.asset, this.sides.of(m)), 'a photo'); } catch { this.sides.most(m, LIVE_SIDE); }
    try { await within(20000, ensureBitmap(m.asset), 'a photo'); } catch { this.failed.add(m.asset); this.miss(m); }
  }
  private miss(m: MediaItem) { const name = assetOf(m.asset)?.name ?? ''; if (!this.missing.has(name)) this.missing.set(name, this.t); }

  /** Loads what is needed all the time. Photos come when it is their turn: those of a long slideshow would not fit into a phone's memory together. */
  async stills(job: Job = { on: () => {}, stop: new AbortController().signal }, cut = true) {
    const need = new Set<Id>(), luts = new Set<Id>(), files = new Set<Id>(), shaky: MediaItem[] = [];
    const back = (b: Background | undefined) => { if (b?.t === 'image') need.add(b.asset); };
    back(this.p.bg);
    every(this.p, (m, q) => {
      back(q.bg);
      if ('lut' in m && m.lut) luts.add(m.lut.asset);
      if (m.kind !== 'media') return;
      if (m.sub) back(m.bg); else files.add(m.asset);
      if (needsWatching(m)) shaky.push(m);
    });
    this.always = [...need];
    this.keep([]);
    // the player tells it only while the app is on the screen, and that may be behind another one by the time such a clip comes
    for (const id of files) if (await hdrIn(id)) { await untouched(); break; }
    for (const m of shaky) await watchClip(m, { ...job, on: () => {} }).catch(() => {}); // normally known already
    if (cut) await this.cutouts(job);
    if (job.stop.aborted) throw new Cancelled();
    await Promise.all([...[...need].map((id) => this.photo(behind(id))), ...[...luts].map((id) => ensureLut(id).catch(() => {}))]);
  }

  /** Finds out what is still not known of the clips that lose their background. */
  private async cutouts(job: Job) {
    const lost = (m: MediaItem) => this.uncut.add(assetOf(m.asset)?.name ?? m.asset);
    if (this.to - this.from < 1.5 / this.fps) { // a single picture
      for (const { m, at, wait } of shown(this.p, this.from, 0)) if (m.cut && !wait) await cutMoment(m, srcTime(m, at), job.stop).catch((e) => { if (!(e instanceof Cancelled)) { console.error(e); lost(m); } });
      return;
    }
    const seen = <T extends { start: number; dur: number }>(l: T[]) => l.filter((i) => i.start < this.to && i.start + i.dur > this.from);
    await cutAll(cutClips({ ...this.p, main: seen(this.p.main), layers: seen(this.p.layers) }), job, lost);
  }

  private keep(soon: Id[]) { for (const id of this.kept) held.delete(id); this.kept = new Set([...this.always, ...soon]); for (const id of this.kept) held.add(id); }

  /** Decodes what is visible at time t. */
  async prepare(t: number) {
    this.t = t;
    const near = shown(this.p, t, SOON), now = near.filter((s) => !s.wait), vids = now.filter((s) => assetOf(s.m.asset)?.kind === 'video'), on = new Set(vids.map((s) => s.m.id));
    const photos = (l: typeof near) => l.flatMap(({ m }) => [...(assetOf(m.asset)?.kind === 'image' ? [m] : []), ...(m.bg?.t === 'image' ? [behind(m.bg.asset)] : [])]), soon = photos(near);
    this.keep(soon.map((m) => m.asset));
    for (const { m } of now) if (!hasPicture(m)) this.miss(m); // named at the end, and nobody waits for it
    await Promise.all([...this.always.map(behind), ...photos(now)].map((m) => this.photo(m))); // those that are always needed are there, unless the graphics chip was taken away (`decodeAnew`)
    for (const m of soon) void this.photo(m);
    for (const [id, r] of this.readers) if (!on.has(id)) { r.close(); this.readers.delete(id); }
    await Promise.all(vids.filter((s) => !this.failed.has(s.m.id)).map(async ({ m, at: local }) => {
      const at = srcTime(m, local), had = this.readers.get(m.id), show = async (r: Reader) => { this.readers.set(m.id, r); if (r.slow) await onScreen(true); await within(20000, r.next(at), 'the video decoder'); this.how.add(r.how); };
      const open = async (by?: By) => {
        const times: number[] = [], way = route(this.p, m.id)!;
        for (let k = Math.round((t - this.from) * this.fps); ; k++) { const x = this.from + k / this.fps, s = x < this.to ? through(way, x) : null; if (s === null) break; times.push(s); }
        return (m.smooth ? await pairReader(m, at, by).catch(() => null) : null) ?? (await sampleReader(m, times.length ? times : [at], by).catch(() => null));
      };
      // One broken frame, or a decoder that never answers, must not end the whole export. One that did its work until now was taken away by another app, and a new one goes on from here;
      // where a chip fails from the start the web view decodes by itself, if it can, and what that cannot read either is read the slowest way. Null: that way is not there for this clip.
      const ways: ['had' | 'chip' | 'own' | 'player', () => Promise<Reader | null>][] = [['chip', () => open()], ['own', () => open(OWN)], ['player', () => elementReader(m)]], silent: string[] = [];
      let tried = 0;
      if (had) ways.unshift(['had', async () => had]);
      for (const [who, way] of ways) {
        if ((who === 'chip' || who === 'own') && this.mute[who] > 1) continue;
        try {
          if (who === 'player' && (await blobOf(m.asset).catch(() => null))) await onScreen(true); // behind another app it shows nothing. For a file that is gone nobody has to come back
          const r = await lent(25000, way(), (x) => x?.close(), 'the video decoder');
          if (!r) continue;
          await show(r);
          this.fine.add(m.id);
          for (const s of silent) if (s === 'chip' || s === 'own') this.mute[s]++;
          return;
        } catch (e) {
          this.readers.get(m.id)?.close(); this.readers.delete(m.id);
          if (e instanceof NoAnswer) silent.push(who);
        }
        tried++;
      }
      // Nobody said that anything is wrong with this clip, and it did well until now, or it is the first one of all: then it is the phone that has stopped reading videos, and the film would be black.
      if (silent.length === tried && (this.fine.has(m.id) || !this.fine.size)) throw new Dead('the video decoder');
      this.failed.add(m.id); this.miss(m);
    }));
  }
  /** The next picture may be an earlier one, and what failed gets another chance. */
  rewind() { for (const r of this.readers.values()) r.close(); this.readers.clear(); this.failed.clear(); this.missing.clear(); }
  close() { for (const r of this.readers.values()) r.close(); this.readers.clear(); this.always = []; this.keep([]); }
}
