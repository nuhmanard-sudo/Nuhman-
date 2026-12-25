/**
 * Films with more light than a screen shows (HDR), as iPhones and the better Android phones record them. Their numbers mean something else than those of other films. Every browser turns
 * them into ordinary ones in its own way, and in another way for the graphics chip than for a small picture: such a clip became darker as soon as its small copy was played, a bright sky
 * was plain white, or all of it was pale. So the app takes the numbers as they are in the file and does it itself (`hdrSource`), in the same way everywhere.
 * Whether a browser hands them out untouched is found out once, with a film of four bars whose numbers are known. Where it does not, its own colours are used, and the same ones everywhere.
 */
import { BlobSource, Input, MP4, VideoSampleSink, type InputVideoTrack, type VideoSample } from 'mediabunny';
import { Gl, type Tex } from '../gl/gl';
import { pictureMap } from '../gl/map';
import { hdrSource, type Hdr } from '../gl/shaders';
import { lent, onDuty, onScreen, timesAway, within } from '../stop';
import { BARS, CLIPS } from './hdr.gen';

export type { Hdr };
/** How the pictures of such a film come from a player: with the numbers of the file, which are of this kind, or `flat`, as the browser paints them. */
export type Light = Hdr | 'flat';

/** Whether these are the pictures of such a film, and of which kind. */
export const hdrOf = async (v: InputVideoTrack): Promise<Hdr | undefined> => { const t = (await v.getColorSpace().catch(() => undefined))?.transfer as string | null | undefined; return t === 'hlg' || t === 'pq' ? t : undefined; };

/**
 * Has the pictures of such a film decoded as if their numbers were those of an ordinary screen, so that nobody makes others of them on the way: on Android the library paints every
 * picture on a small canvas before it hands it out. What the numbers stand for is still known from the file.
 */
export function plainly<V extends InputVideoTrack>(v: V): V {
  const get = v.getDecoderConfig.bind(v);
  v.getDecoderConfig = async () => { const c = await get(); return c && { ...c, colorSpace: { primaries: 'bt709', transfer: 'iec61966-2-1', matrix: 'bt2020-ncl' as VideoMatrixCoefficients, fullRange: c.colorSpace?.fullRange ?? false } }; };
  return v;
}

/** One canvas for all pictures that are not part of a film: covers, small copies, clips that are turned round. It is put away when nobody needs it any more. */
let easel: Gl | null = null, pic: Tex | undefined, rest: ReturnType<typeof setTimeout>;
const away = () => { if (easel) { easel.dispose(); easel.canvas.width = easel.canvas.height = 0; } easel = null; pic = undefined; };
/** Draws a picture on it, `w` x `h` large. `raw`: with its numbers as they are, of which `kind` then makes ordinary ones. */
function paint(src: TexImageSource, [sw, sh]: number[], w: number, h: number, raw: boolean, kind?: Hdr, rot = 0, mirror = false): Gl {
  clearTimeout(rest);
  if (easel?.gone) away();
  const g = (easel ??= new Gl(document.createElement('canvas'), { once: true })), { canvas } = g;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; g.forget(); }
  g.begin();
  pic = g.upload(pic, src, sw, sh, 0, sw * sh > 2.3 * w * h && w * h > 4, raw);
  const to = g.target(w, h);
  g.draw(g.program(`hdr:${kind}`, () => hdrSource(kind)), to, { uTex: pic.tex, uMap: pictureMap({ x: 0, y: 0, w: 1, h: 1 }, sw, sh, { rot, mirror }) });
  g.show(to);
  g.release(to);
  rest = setTimeout(away, 8000);
  return g;
}
/** A picture of such a film, decoded or on show in a player, as an ordinary one: upright and `w` x `h` large. All share one canvas, so `take` has to copy it before anything else happens. */
export async function ordinary<T>(s: VideoSample | HTMLVideoElement, kind: Hdr, w: number, h: number, take: (c: HTMLCanvasElement) => T): Promise<T> {
  const el = s instanceof HTMLVideoElement, light = await lightOf(kind);
  for (let n = 0; ; n++) {
    await onScreen();
    const f = el ? (light === 'flat' ? flat(s) : s) : (s.toCanvasImageSource() as TexImageSource), own = light === kind && (el || f instanceof VideoFrame), as = own ? kind : undefined;
    const g = el ? paint(f, [s.videoWidth, s.videoHeight], w, h, own, as) : paint(f, [s.squarePixelWidth, s.squarePixelHeight], w, h, own, as, s.rotation / 90, s.flip);
    if (!g.gone) return take(g.canvas as HTMLCanvasElement);
    if (n) throw new Error('the graphics chip gave up');
  }
}

/* ------------------------------------------------------------------ what the browser makes of the numbers */

type By = 'player' | 'decoder';
interface Seen { clip: string; px: number[]; same: boolean }
const W = 256, H = 144;
/** On a new texture: a player that has no picture yet leaves what is there, and that would be the bars of the decoder. Null when the chip was taken away meanwhile: that says nothing about the numbers. */
function read(src: TexImageSource): number[] | null {
  if (pic) easel?.gl.deleteTexture(pic.tex);
  pic = undefined;
  const g = paint(src, [W, H], BARS.length, 1, true), { gl } = g, px = new Uint8Array(BARS.length * 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, BARS.length, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return g.gone ? null : BARS.flatMap((_, i) => [...px.subarray(i * 4, i * 4 + 3)]);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const by: Record<By, (file: Blob) => Promise<number[] | null>> = {
  async player(file) {
    const el = document.createElement('video'), url = URL.createObjectURL(file);
    el.muted = true; el.playsInline = true; el.preload = 'auto'; el.disableRemotePlayback = true;
    for (const a of ['playsinline', 'muted', 'aria-hidden']) el.setAttribute(a, a === 'aria-hidden' ? 'true' : '');
    el.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-1'; // some phones only decode what is part of the page
    document.body.append(el);
    try {
      await within(5000, new Promise((ok, no) => { el.onloadeddata = ok; el.onerror = no; el.src = url; el.load(); }));
      // Safari has the picture a moment after it says so
      for (let i = 0; i < 20; i++) { const px = read(el); if (px && px[9] > 200 && px[0] > 90) return px; if (i % 5 === 1) el.currentTime = 0.05 + i / 200; await sleep(50); }
      return null;
    } finally { el.removeAttribute('src'); el.load(); el.remove(); URL.revokeObjectURL(url); }
  },
  async decoder(file) {
    const v = await new Input({ source: new BlobSource(file), formats: [MP4] }).getPrimaryVideoTrack();
    if (!v || !(await within(5000, v.canDecode()))) return null;
    const s = await lent(5000, new VideoSampleSink(plainly(v)).getSample(0.1), (x) => x?.close()), f = s?.toCanvasImageSource();
    try { return f instanceof VideoFrame ? read(f) : null; } finally { s?.close(); }
  },
};
const seen = new Map<By, Promise<Seen | null>>();
/** What the player answered the last time, in this version of the browser. */
const TOLD = 'kathrika.hdr';
const told = (): Seen | null => { try { const r = JSON.parse(localStorage.getItem(TOLD) ?? 'null'); return r?.by === navigator.userAgent ? r : null; } catch { return null; } };
/** Shows it the bars. One that cannot play them now, because the phone's decoders are all taken, may be asked again after a while. */
async function look(who: By): Promise<Seen | null> {
  // Behind another app a player shows nothing: there counts what it answered the last time. If it never did, a film that is being saved goes on without it. Everybody else waits: what they make of the clip stays with it
  if (who === 'player' && document.hidden && !seen.has(who)) { const was = told(); if (was || onDuty() === 'stop') return was; await onScreen(true); }
  let job = seen.get(who);
  if (!job) {
    const n = timesAway();
    seen.set(who, (job = (async () => {
      await onScreen();
      for (const [clip, data] of Object.entries(CLIPS)) {
        const px = await by[who](new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'video/mp4' })).catch(() => null);
        if (!px) continue;
        const r = { clip, px, same: px.every((v, i) => Math.abs(v / 255 - BARS[Math.floor(i / 3)][i % 3]) < 0.045) };
        if (who === 'player') try { localStorage.setItem(TOLD, JSON.stringify({ ...r, by: navigator.userAgent })); } catch { /* it is asked anew the next time */ }
        return r;
      }
      const was = who === 'player' ? told() : null;
      if (who === 'player' && !was && n !== timesAway()) { seen.delete(who); return look(who); } // the app was left meanwhile, and a player shows nothing then: that says nothing about it
      return was;
    })()));
    void job.then((r) => { if (!r) setTimeout(() => seen.delete(who), 60000); });
  }
  return job;
}
/**
 * Whether the numbers of a film reach the graphics chip as they are in the file, from the player and from the decoder: the preview shows the one, the finished film is made with the
 * other, and both have to look the same. Where one of them cannot be tried, the other one tells.
 */
export const untouched = async (): Promise<boolean> => { const l = (await Promise.all([look('player'), look('decoder')])).filter((x) => x !== null); return !!l.length && l.every((x) => x.same); };

/** On these phones the library paints decoded pictures (`copyFrameIfNeeded` in media-sink.ts), and the browser makes other colours there than it does for the graphics chip. */
const PAINTS = typeof navigator !== 'undefined' && /Android/.test(navigator.userAgent) && (/Google Inc/.test(navigator.vendor) || /Chrome/.test(navigator.userAgent));
/** How the pictures of a film of this kind have to be taken from a player here. Undefined: like those of any other film. */
export const lightOf = async (kind?: Hdr): Promise<Light | undefined> => (!kind ? undefined : (await untouched()) ? kind : PAINTS ? 'flat' : undefined);
let paper: CanvasRenderingContext2D | null = null;
/** Paints the picture of a player as the library does it with decoded ones. All share one canvas, so it has to be used at once. */
export function flat(el: HTMLVideoElement): HTMLCanvasElement {
  const x = (paper ??= document.createElement('canvas').getContext('2d', { alpha: false })!), c = x.canvas, w = el.videoWidth, h = el.videoHeight;
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  x.drawImage(el, 0, 0, w, h);
  return c;
}

/** For the report of a problem. */
export async function hdrFacts(): Promise<string> {
  const say = async (who: By) => { const r = await look(who); return `the ${who} ${r ? `${r.same ? 'leaves them' : 'changes them'} (${r.clip}: ${BARS.map((_, i) => r.px.slice(i * 3, i * 3 + 3).join(' ')).join(', ')})` : 'plays none'}`; };
  return `${await say('player')}, ${await say('decoder')}`;
}
