/**
 * Films with more light than a screen shows (HDR), as iPhones and the better Android phones record them. Their numbers mean something else than those of other films. Every browser turns
 * them into ordinary ones in its own way, and in another way for the graphics chip than for a small picture: such a clip became darker as soon as its small copy was played, a bright sky
 * was plain white, or all of it was pale. So the app takes the numbers as they are in the file and does it itself (`hdrSource`), in the same way everywhere.
 * Whether a browser hands them out untouched is found out once, with a film of four bars whose numbers are known.
 */
import { BlobSource, Input, MP4, VideoSampleSink, type InputVideoTrack, type VideoSample } from 'mediabunny';
import { Gl, type Tex } from '../gl/gl';
import { pictureMap } from '../gl/map';
import { hdrSource, type Hdr } from '../gl/shaders';
import { lent, onScreen, within } from '../stop';
import { BARS, CLIPS } from './hdr.gen';

export type { Hdr };

/** Whether these are the pictures of such a film, and of which kind. */
export const hdrOf = async (v: InputVideoTrack): Promise<Hdr | undefined> => { const t = (await v.getColorSpace().catch(() => undefined))?.transfer as string | null | undefined; return t === 'hlg' || t === 'pq' ? t : undefined; };

/** One canvas for all pictures that are not part of a film: covers, small copies, clips that are turned round. It is put away when nobody needs it any more. */
let easel: Gl | null = null, pic: Tex | undefined, rest: ReturnType<typeof setTimeout>;
const away = () => { if (easel) { easel.dispose(); easel.canvas.width = easel.canvas.height = 0; } easel = null; pic = undefined; };
/** Draws a picture on it, `w` x `h` large. `raw`: with its numbers as they are, of which `kind` then makes ordinary ones. */
function paint(src: TexImageSource, [sw, sh]: number[], w: number, h: number, raw: boolean, kind?: Hdr, rot = 0, mirror = false): Gl {
  clearTimeout(rest);
  if (easel?.gl.isContextLost()) away();
  const g = (easel ??= new Gl(document.createElement('canvas'))), { canvas } = g;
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
  const el = s instanceof HTMLVideoElement, raw = await untouched(el ? 'player' : 'decoder');
  for (let n = 0; ; n++) {
    await onScreen();
    const f = el ? s : (s.toCanvasImageSource() as TexImageSource), own = raw && (el || f instanceof VideoFrame), as = own ? kind : undefined;
    const g = el ? paint(f, [s.videoWidth, s.videoHeight], w, h, own, as) : paint(f, [s.squarePixelWidth, s.squarePixelHeight], w, h, own, as, s.rotation / 90, s.flip);
    if (!g.gl.isContextLost()) return take(g.canvas as HTMLCanvasElement);
    if (n) throw new Error('the graphics chip gave up');
  }
}

/* ------------------------------------------------------------------ what the browser makes of the numbers */

type By = 'player' | 'decoder';
interface Seen { clip: string; px: number[]; same: boolean }
const W = 256, H = 144;
const read = (src: TexImageSource): number[] => { const { gl } = paint(src, [W, H], BARS.length, 1, true), px = new Uint8Array(BARS.length * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, BARS.length, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return BARS.flatMap((_, i) => [...px.subarray(i * 4, i * 4 + 3)]); };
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
      for (let i = 0; i < 20; i++) { const px = read(el); if (px[9] > 200 && px[0] > 90) return px; if (i % 5 === 1) el.currentTime = 0.05 + i / 200; await sleep(50); }
      return null;
    } finally { el.removeAttribute('src'); el.load(); el.remove(); URL.revokeObjectURL(url); }
  },
  async decoder(file) {
    const v = await new Input({ source: new BlobSource(file), formats: [MP4] }).getPrimaryVideoTrack();
    if (!v || !(await within(5000, v.canDecode()))) return null;
    const s = await lent(5000, new VideoSampleSink(v).getSample(0.1), (x) => x?.close()), f = s?.toCanvasImageSource();
    try { return f instanceof VideoFrame ? read(f) : null; } finally { s?.close(); }
  },
};
const seen = new Map<By, Promise<Seen | null>>();
/** Shows it the bars. One that cannot play them now, because the phone's decoders are all taken, may be asked again after a while. */
function look(who: By): Promise<Seen | null> {
  let job = seen.get(who);
  if (!job) {
    seen.set(who, (job = (async () => {
      await onScreen(who === 'player');
      for (const [clip, data] of Object.entries(CLIPS)) {
        const px = await by[who](new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'video/mp4' })).catch(() => null);
        if (px) return { clip, px, same: px.every((v, i) => Math.abs(v / 255 - BARS[Math.floor(i / 3)][i % 3]) < 0.07) };
      }
      return null;
    })()));
    void job.then((r) => { if (!r) setTimeout(() => seen.delete(who), 60000); });
  }
  return job;
}
/** Whether the numbers of a film reach the graphics chip as they are in the file. Where one way to it cannot be tried, the other one tells. */
export const untouched = async (who: By): Promise<boolean> => !!((await look(who)) ?? (await look(who === 'player' ? 'decoder' : 'player')))?.same;

/** For the report of a problem. */
export async function hdrFacts(): Promise<string> {
  const say = async (who: By) => { const r = await look(who); return `the ${who} ${r ? `${r.same ? 'leaves them' : 'changes them'} (${r.clip}: ${BARS.map((_, i) => r.px.slice(i * 3, i * 3 + 3).join(' ')).join(', ')})` : 'plays none'}`; };
  return `${await say('player')}, ${await say('decoder')}`;
}
