/**
 * "Test this phone": draws every look, makes a film from a clip whose pictures say which ones they are and whose sound beeps every second, and reads that film back.
 * Every phone has chips of its own, so this is how to find out what one of them does differently. What comes out stands in "Report a problem".
 */
import { signal } from '@preact/signals';
import { AudioBufferSink, BufferTarget, EncodedAudioPacketSource, EncodedPacketSink, MkvOutputFormat, Mp4OutputFormat, Output, type InputAudioTrack, type VideoSample } from 'mediabunny';
import { SR } from '@/engine/audio/pcm';
import { estimate, exportProject, type ExportOpts, type Result } from '@/engine/export/export';
import { letGo } from '@/engine/export/filmFile';
import { deleteAsset, importFile, openInput, videoIn } from '@/engine/media/assets';
import { samplesIn } from '@/engine/media/pictures';
import { newMedia, newProject, type Project } from '@/engine/model';
import { breathe, Cancelled, onScreen, steadily, within } from '@/engine/stop';
import { ownFile } from '@/lib/own';
import { condition, goOnBehind, native, stayAwake, type Condition } from '@/platform';
import { clock, size } from '@/ui/clock';
import { t } from '@/ui/i18n';
import { measure, tooFar, wrong } from './compare';
import { beepsIn, FPS, offBy, picturesIn, some, strip, testFilm } from './film';

export type Step = 'looks' | 'film' | 'read' | 'pace';
export interface Part { id: 'looks' | 'film' | 'pictures' | 'sound' | 'heat' | 'pace'; ok: boolean; /** For the screen: a number, or the name of a word. */ says: string; /** All of it, for the report. */ more: string; /** The same in numbers. */ n?: Record<string, number> }
/** Without `took` it is still going on, or the app was closed in the middle of it. */
export interface Trial { at: number; secs: number; step: Step; done: number; took?: number; parts: Part[] }

const KEY = 'kathrika.trial';
const read = (): Trial | null => { try { const x = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Trial | null; return x && typeof x.at === 'number' && Array.isArray(x.parts) ? x : null; } catch { return null; } };
/** The last test. */
export const trial = signal<Trial | null>(read());
export const testing = signal(false);
function keep(x: Trial | null) { trial.value = x; try { if (x) localStorage.setItem(KEY, JSON.stringify(x)); else localStorage.removeItem(KEY); } catch { /* then only until the app is closed */ } }

const OPTS: ExportOpts = { kind: 'video', short: 1080, fps: FPS, quality: 'normal' };
/** Whoever tries the app out can have the test film written with its pictures on their side, as the app does for a chip that takes them only so. */
const asked = (what: string) => { try { return localStorage.getItem(`kathrika.trial.${what}`) === 'always'; } catch { return false; } };
/** How much room a film of so many seconds takes on the phone while it is made. */
export const needs = (secs: number) => estimate(newProject({ w: 1080, h: 1920, main: [newMedia('', secs)] }), OPTS) * 1.1 + 1e8;
const secs1 = (ms: number) => (ms / 1000).toFixed(1);

/** Every look beside how it should be. Chips reckon in their own ways, and every phone draws letters in its own way, so only what is far off counts as wrong. */
async function looks(on: (done: number) => void, stop: AbortSignal): Promise<Part> {
  const [{ names, draw, end, GAVE_UP }, want] = await Promise.all([import('./looks'), import('./looks.json')]), got: Record<string, string> = {}, all = names(), t0 = performance.now(), AT = 12;
  const next = async (i: number) => { await onScreen(); if (stop.aborted) throw new Cancelled(); return within(120000, draw(i, AT), 'the graphics chip'); };
  let gone = 0;
  try {
    for (let i = 0; i < all.length && performance.now() - t0 < 1800e3; i += AT) {
      let l = await next(i);
      // a graphics chip that gives up takes with it all that it was drawing. The editor gets it back and draws that anew, and so does the test. What makes it give up every time stays wrong
      for (let again = 1; again <= 3 && Object.values(l).includes(GAVE_UP); again++) { gone++; await new Promise((r) => setTimeout(r, again * 1000)); l = await next(i); }
      Object.assign(got, l);
      on(Math.min(1, (i + AT) / all.length));
      await breathe();
    }
  } finally { end(); }
  const seen = measure(want.default, got), n = seen.length, bad = seen.filter(wrong), at = (share: number) => seen[Math.min(n - 1, Math.floor(n * (1 - share)))]?.apart ?? 0;
  const tell = (l: typeof seen) => l.map((x) => `${x.id} (${x.why})`).join('; '), off = seen.filter((x) => !bad.includes(x) && (x.apart > 0.5 || x.most > 4)).slice(0, 8);
  return {
    id: 'looks', ok: !bad.length && n === all.length, says: `${n - bad.length} / ${all.length}`,
    more: `${n - bad.length} of ${all.length} looks are as they should be, drawn in ${secs1(performance.now() - t0)} s${n < all.length ? `, ${all.length - n} not tried` : ''}${gone ? `. The graphics chip gave up ${gone} time${gone > 1 ? 's' : ''}, and what it was drawing was drawn again` : ''}. Apart: ${at(0.5).toFixed(2)} in the middle, ${at(0.99).toFixed(2)} for 99 of a hundred${bad.length ? `. Wrong: ${tell(bad.slice(0, 40))}` : ''}${off.length ? `. The furthest${bad.length ? ' of the others' : ''}: ${tell(off)}` : ''}`,
    n: { all: all.length, drawn: n, wrong: bad.length, close: n - seen.filter(tooFar(4, 20)).length, middle: at(0.5), most: seen[0]?.apart ?? 0, secs: (performance.now() - t0) / 1000, gone },
  };
}

async function pictures(film: Blob, p: Project, secs: number, on: (done: number) => void, stop: AbortSignal): Promise<Part> {
  const v = await videoIn(openInput(film));
  if (!v) return { id: 'pictures', ok: false, says: '', more: 'the film has no pictures' };
  const l = some(picturesIn(p), 120), want = Math.round(secs * FPS), there = (await v.computePacketStats()).packetCount, c = document.createElement('canvas'), bad: string[] = [];
  // The whole picture, small: its top eighth is the strip that says which picture it is. An iPhone's browser draws nothing when only a part of a film's
  // picture is asked for, so all of it is drawn, the plain way, as the check of what an encoder wrote does it. A film that lies on its side in its file
  // is turned here as its mark says
  c.width = 64; c.height = 192;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  const drawn = (s: VideoSample) => {
    const lying = s.rotation % 180 !== 0;
    x.save();
    x.translate(32, 96); x.rotate((s.rotation * Math.PI) / 180);
    x.drawImage(s.toCanvasImageSource(), lying ? -96 : -32, lying ? -32 : -96, lying ? 192 : 64, lying ? 64 : 192);
    x.restore();
  };
  let k = 0, right = 0, beside = 0, far = 0;
  for await (const s of samplesIn(v).at(l.map((m) => (m.i + 0.5) / FPS))) {
    if (stop.aborted) { s?.close(); throw new Cancelled(); }
    const m = l[k++];
    if (!s) { bad.push(`none at ${(m.i / FPS).toFixed(2)} s`); continue; }
    drawn(s); s.close();
    const { n, tones } = strip(x.getImageData(0, 0, 64, 24).data);
    if (n !== null && Math.abs(n - m.want) <= 1) { right++; if (n !== m.want) beside++; } else bad.push(`${n ?? 'something else'} instead of ${m.want} at ${(m.i / FPS).toFixed(2)} s`);
    if (m.plain && n !== null) far = Math.max(far, offBy(tones));
    on(k / l.length);
    await breathe();
  }
  c.width = 0;
  return {
    id: 'pictures', ok: Math.abs(there - want) <= 1 && k === l.length && !bad.length && far < 28, says: `${right} / ${l.length}`,
    more: `${there} pictures (${want} wanted), ${k} of them looked at, ${right} right${beside ? `, ${beside} of these one beside` : ''}, colours at most ${far.toFixed(0)} of 255 off${bad.length ? `. Wrong: ${bad.slice(0, 12).join('; ')}` : ''}`,
    n: { there, want, looked: k, right, beside, colours: far },
  };
}

/** Whether this phone decodes sound piece by piece. iPhones learned that with iOS 26. */
const inPieces = () => typeof AudioDecoder !== 'undefined';
/** The sound of a stretch: when each part of it begins, and its samples. Where sound cannot be decoded piece by piece, the stretch becomes a small file of its own, which every phone decodes as a whole. */
async function heard(a: InputAudioTrack, from: number, to: number): Promise<{ at: number; sr: number; d: Float32Array }[]> {
  const l: { at: number; sr: number; d: Float32Array }[] = [];
  if (inPieces()) {
    for await (const { buffer: b, timestamp } of steadily(30000, new AudioBufferSink(a).buffers(from, to), 'the sound decoder')) l.push({ at: timestamp, sr: b.sampleRate, d: b.getChannelData(0) });
    return l;
  }
  const codec = (await a.getCodec())!, sink = new EncodedPacketSink(a), src = new EncodedAudioPacketSource(codec), decoderConfig = (await a.getDecoderConfig()) ?? undefined;
  const out = new Output({ format: codec === 'aac' || codec === 'mp3' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new MkvOutputFormat(), target: new BufferTarget() });
  out.addAudioTrack(src);
  await out.start();
  let first: number | undefined;
  for await (const p of steadily(30000, sink.packets((await sink.getPacket(from)) ?? undefined), 'the film')) {
    if (p.timestamp >= to) break;
    first ??= p.timestamp;
    await src.add(p.clone({ timestamp: p.timestamp - first }), { decoderConfig });
  }
  await out.finalize();
  if (first === undefined) return l;
  const b = await within(30000, new OfflineAudioContext(1, 1, SR).decodeAudioData(out.target.buffer!), 'the sound decoder');
  return [{ at: first, sr: b.sampleRate, d: b.getChannelData(0) }];
}

/** How many milliseconds after each of these moments the beep begins that belongs there. `none`: where there is no beep. */
export async function beepsAt(file: Blob, times: number[], stop?: AbortSignal): Promise<{ late: number[]; none: number[]; long: number } | null> {
  const a = await openInput(file).getPrimaryAudioTrack(), AROUND = 0.15, late: number[] = [], none: number[] = [];
  if (!a) return null;
  for (const at of times) {
    if (stop?.aborted) throw new Cancelled();
    let first: number | undefined;
    for (const { at: t0, sr, d } of await heard(a, Math.max(0, at - AROUND), at + AROUND)) {
      const i = first === undefined ? d.findIndex((y, k) => Math.abs(y) > 0.25 && Math.abs(t0 + k / sr - at) < AROUND) : -1;
      if (i >= 0) first = t0 + i / sr;
    }
    if (first === undefined) none.push(at); else late.push((first - at) * 1000);
    await breathe();
  }
  return { late, none, long: await a.computeDuration() };
}

async function sound(film: Blob, p: Project, secs: number, stop: AbortSignal): Promise<Part> {
  const l = some(beepsIn(p), 60), x = await beepsAt(film, l, stop);
  if (!x) return { id: 'sound', ok: false, says: '', more: 'the film has no sound' };
  const { late, none, long } = x, lo = Math.min(...late), hi = Math.max(...late), off = late.length ? Math.max(Math.abs(lo), Math.abs(hi)) : 0;
  // 45 ms is what people begin to notice. Decoded as a whole file, all of it may lie a little earlier or later, so there it counts how far the beeps are from each other
  const near = inPieces() ? off < 45 : off < 70 && hi - lo < 34;
  return {
    id: 'sound', ok: !none.length && near && Math.abs(long - secs) < 0.1, says: late.length ? `${Math.round(off)} ms` : '',
    more: `${late.length} of ${l.length} beeps found${late.length ? `, ${lo.toFixed(1)} to ${hi.toFixed(1)} ms after their pictures (the first ${late[0].toFixed(1)}, the last ${late.at(-1)!.toFixed(1)})` : ''}, ${long.toFixed(2)} s long${inPieces() ? '' : ', decoded as small files'}${none.length ? `. None at ${none.slice(0, 12).map((t) => `${t.toFixed(2)} s`).join(', ')}` : ''}`,
    n: { beeps: l.length, found: late.length, off, long },
  };
}

const HEAT = ['fine', 'light', 'moderate', 'severe', 'critical', 'emergency', 'shutdown'], CELLS = ['fine', 'fair', 'serious', 'critical'];
/** How warm the phone became: Android tells the battery's degrees and a level of 0 to 6, an iPhone only a level of 0 to 3. Too warm is where the phone itself slows down, or a battery of 48 degrees. */
function warmth(l: Condition[]): Part[] {
  const a = l[0], b = l.at(-1);
  if (!a || !b) return [];
  const ios = native() === 'ios', words = ios ? CELLS : HEAT, most = Math.max(...l.map((x) => x.battery ?? 0)), heat = Math.max(...l.map((x) => x.heat ?? 0)), low = Math.min(...l.map((x) => x.free ?? Infinity));
  return [{
    id: 'heat', ok: heat < (ios ? 2 : 3) && most < 48, says: a.battery ? `${a.battery.toFixed(0)}° → ${most.toFixed(0)}°` : `warm_${Math.min(3, heat)}`,
    more: [
      a.battery ? `battery ${a.battery.toFixed(1)}° before, at most ${most.toFixed(1)}°` : '', a.heat === undefined ? '' : `the phone calls its warmth ${words[a.heat]} before, ${words[heat]} at most`,
      a.level === undefined ? '' : `battery ${a.level} % full, then ${b.level} %${b.plugged ? ', on a charger' : ''}`, Number.isFinite(low) ? `${size(a.free ?? 0)} of ${size(a.memory ?? 0)} memory free before, at least ${size(low)}` : a.memory ? `${size(a.memory)} memory` : '',
    ].filter(Boolean).join('; '),
    n: { battery: a.battery ?? -1, hottest: most, heat },
  }];
}

async function film(secs: number, on: (step: Step, done: number) => void, stop: AbortSignal): Promise<Part[]> {
  const feels: Condition[] = [], feel = () => condition().then((c) => { if (c) feels.push(c); }, () => {}), tenths: number[] = [], t0 = performance.now(), since = () => (performance.now() - t0) / 1000;
  const behind = goOnBehind(t('trial_film'), t('trial'));
  let r: Result | undefined, done = 0, clip = '';
  await feel();
  const timer = setInterval(() => void feel(), 5000);
  try {
    clip = (await importFile(new File([await ownFile('data/trial.mp4')], 'trial.mp4', { type: 'video/mp4' }), 'trial.mp4', {}, false)).id;
    const p = testFilm(clip, secs);
    r = await exportProject(p, asked('side') ? { ...OPTS, side: true } : OPTS, (x) => {
      done = x.stage === 'sound' ? x.done * 0.05 : x.stage === 'finish' ? 1 : x.stage === 'cut' ? done : 0.05 + x.done * 0.95;
      if (x.stage === 'render') while (tenths.length <= Math.floor(x.done * 10)) tenths.push(since());
      behind?.tell(done);
      on('film', done);
    }, stop);
    const took = since();
    if (tenths.length === 10) tenths.push(took); // the last picture may not have been told
    const tenth = (i: number) => tenths[i + 1] - tenths[i], lost = [...r.missing, ...(r.silent ?? [])].length;
    const l: Part[] = [{
      id: 'film', ok: !lost, says: clock(took),
      more: `${r.w} x ${r.h}, ${FPS} fps, ${secs} s, made in ${took.toFixed(1)} s${secs >= 120 && tenths.length > 10 ? ` (its first tenth in ${tenth(0).toFixed(1)} s, its last in ${tenth(9).toFixed(1)} s)` : ''} with ${r.way ?? 'the recorder'}, ${size(r.blob.size)}${r.pace ? `; ${r.pace}` : ''}${lost ? ', files missing' : ''}`,
      n: { took, bytes: r.blob.size, first: tenths.length > 10 ? tenth(0) : 0, last: tenths.length > 10 ? tenth(9) : 0 },
    }];
    on('read', 0);
    for (const [id, look] of [['pictures', () => pictures(r!.blob, p, secs, (d) => on('read', d * 0.7), stop)], ['sound', () => sound(r!.blob, p, secs, stop)]] as const) {
      try { l.push(await look()); } catch (e) { if (e instanceof Cancelled) throw e; console.warn('the test film cannot be read back', e); l.push({ id, ok: false, says: '', more: `cannot be read back: ${(e as Error).message}` }); }
      on('read', id === 'pictures' ? 0.7 : 1);
    }
    await feel();
    return [...l, ...warmth(feels)];
  } catch (e) {
    if (e instanceof Cancelled) throw e;
    console.warn('the test film', e);
    return [{ id: 'film', ok: false, says: '', more: `${secs} s, failed after ${since().toFixed(1)} s, ${Math.round(done * 100)} %: ${(e as Error).message}` }, ...warmth(feels)];
  } finally { clearInterval(timer); behind?.end(); if (r) void letGo(r.blob); if (clip) void deleteAsset(clip); }
}

/**
 * How many pictures a second reach this phone's encoder, in three ways (./handover). It only tells and is never wrong: a film is slow to make for another
 * reason on every phone, and these numbers say which way the app should take here.
 */
async function pace(on: (done: number) => void, stop: AbortSignal): Promise<Part> {
  try {
    // Where a phone's graphics chip is only played by its processor, as on simulated phones, the numbers say nothing about a phone, and three more ways
    // of using that chip are three more chances for a simulated one to fall over. There it is measured only where somebody asks for it, as the tests do
    if (!asked('pace') && !(await import('@/engine/cut/gpu')).chip()) return { id: 'pace', ok: true, says: '–', more: 'not measured: the graphics chip of this phone is played by its processor' };
    const x = await (await import('./handover')).handOver(on, stop);
    return { id: 'pace', ok: true, says: x.says, more: x.text, n: x.n };
  } catch (e) {
    if (e instanceof Cancelled) throw e;
    console.warn('the way to the encoder', e);
    return { id: 'pace', ok: true, says: '', more: `could not be measured: ${(e as Error).message}` };
  }
}

/** Goes through all of it. Where it is stands in `trial`, and also what came out. When it is stopped, the test before counts again. */
export async function test(secs: number, stop: AbortSignal): Promise<void> {
  const was = trial.peek(), t0 = performance.now(), now: Trial = { at: Date.now(), secs, step: 'looks', done: 0, parts: [] }, sleep = stayAwake();
  const on = (step: Step, done: number) => { if (step === now.step && done < now.done + 0.01 && done < 1) return; now.step = step; now.done = done; keep({ ...now }); };
  testing.value = true;
  keep({ ...now });
  try {
    now.parts = [await looks((d) => on('looks', d), stop).catch((e): Part => { if (e instanceof Cancelled) throw e; console.warn('the looks', e); return { id: 'looks', ok: false, says: '', more: `stopped at ${Math.round(now.done * 100)} %: ${(e as Error).message}` }; })];
    on('film', 0);
    now.parts = [...now.parts, ...(await film(secs, on, stop))];
    on('pace', 0);
    now.parts = [...now.parts, await pace((d) => on('pace', d), stop)];
    keep({ ...now, took: (performance.now() - t0) / 1000 });
  } catch (e) { keep(was?.took === undefined ? null : was); if (!(e instanceof Cancelled)) throw e; } finally { sleep(); testing.value = false; }
}

/** What the last test says, for the report. */
export function trialFacts(): string[] {
  const x = trial.peek();
  if (!x) return [];
  const where = `${Math.round(x.done * 100)} % of ${{ looks: 'the looks', film: `the film of ${x.secs} s`, read: 'reading the film back', pace: 'measuring the way to the encoder' }[x.step]}`;
  return [...x.parts.map((p) => `  ${p.ok ? 'ok   ' : 'WRONG'}  ${p.id}: ${p.more}`), x.took === undefined ? (testing.peek() ? `  still going on, at ${where}` : `  WRONG  the app was closed at ${where}`) : `  all of it took ${x.took.toFixed(0)} s`];
}
