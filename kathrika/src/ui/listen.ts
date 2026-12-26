/** Listening to a sound in a list before it is used. One at a time, and never together with the video. */
import { signal } from '@preact/signals';
import { ensurePcm, SR, type Pcm } from '@/engine/audio/pcm';
import { urlOf } from '@/engine/media/assets';
import { hosted } from '@/platform';
import { lit, say, thePlayer } from './state';

/** What plays: an id from the list, or ''. */
export const hearing = signal('');
/** It is still on its way. */
export const hearWait = signal(false);
/** Seconds played, and in all. */
export const heard = signal(0), hearLen = signal(0);

/** Longest piece that is handed to the speaker at once. */
const PIECE = 45;
let turn = 0, node: AudioBufferSourceNode | null = null, tape: HTMLAudioElement | null = null, pcm: Pcm | null = null, clock = 0;

const stereo = (p: Pcm, from: number, sec: number): [Float32Array, Float32Array] => {
  const n = Math.max(1, Math.round(Math.min(sec, p.len / p.sr - from) * SR)), k = p.sr / SR, a = Math.round(from * p.sr), g = (p.gain ?? 1) / 32768;
  return [0, 1].map((c) => { const s = p.ch[Math.min(c, p.ch.length - 1)], o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = (s[a + Math.floor(i * k)] ?? 0) * g; return o; }) as [Float32Array, Float32Array];
};
function quiet() {
  turn++;
  clearInterval(clock);
  if (node) { node.onended = null; try { node.stop(); } catch { /* ended already */ } node = null; }
  if (tape) { tape.onended = tape.onerror = null; tape.pause(); tape.removeAttribute('src'); tape.load(); tape = null; }
}
export function hush() { quiet(); pcm = null; hearing.value = ''; hearWait.value = false; heard.value = 0; hearLen.value = 0; }

/** The web version loads a recorded sound when it is first heard, and works by others always. */
export const soundError = (e: unknown) => { const m = (e as Error).message; return m === 'no-net' ? 'no_net' : m === 'limit' ? 'net_limit' : m === 'blocked' ? 'net_blocked' : m === 'gone' ? 'net_gone' : 'err_unreadable'; };

/** Plays it from the beginning, or stops it on a second tap. `url`: a file on another site. */
export async function listen(id: string, url?: string, dur = 0) {
  if (hearing.peek() === id) return hush();
  hush();
  const mine = ++turn;
  hearing.value = id; hearWait.value = true; hearLen.value = dur;
  thePlayer()?.pause();
  if (url) return play(url, mine);
  if (!/^(sfx|music):/.test(id)) return urlOf(id).then((u) => { if (mine === turn) play(u, mine, id); }, () => { if (mine === turn) { hush(); say('err_unreadable'); } });
  return decoded(id, mine);
}
async function decoded(id: string, mine: number) {
  try {
    const p = await ensurePcm(id);
    if (mine !== turn) return;
    pcm = p; hearLen.value = p.len / p.sr;
    await from(0);
  } catch (e) { if (mine === turn) { hush(); say(soundError(e)); } }
}
/** Plays decoded samples from a moment on, piece after piece. */
async function from(at: number) {
  const p = pcm!, end = p.len / p.sr;
  quiet();
  const mine = turn;
  hearWait.value = false; heard.value = at;
  const n = await thePlayer()?.audition(...stereo(p, at, PIECE)).catch(() => null), t0 = performance.now();
  if (mine !== turn || !n) { try { n?.stop(); } catch { /* ended already */ } if (mine === turn) hush(); return; }
  node = n;
  clock = window.setInterval(() => { heard.value = Math.min(end, at + (performance.now() - t0) / 1000); }, 100);
  n.onended = () => { if (mine !== turn) return; if (at + PIECE < end - 0.05) void from(at + PIECE); else hush(); };
}
/** Plays a file as it is. `own`: a file of the app, which it can also decode by itself where the browser cannot play it. */
function play(url: string, mine: number, own?: string) {
  const a = new Audio();
  tape = a;
  const fail = () => {
    if (mine !== turn) return;
    if (own) { tape = null; void decoded(own, mine); return; }
    hush();
    say(navigator.onLine === false ? 'no_net' : hosted() ? 'net_blocked' : 'net_gone');
  };
  a.onerror = fail;
  a.onplaying = () => { if (mine === turn) hearWait.value = false; };
  a.onwaiting = () => { if (mine === turn) hearWait.value = true; };
  a.ondurationchange = () => { if (mine === turn && Number.isFinite(a.duration)) hearLen.value = a.duration; };
  a.ontimeupdate = () => { if (mine === turn) heard.value = a.currentTime; };
  a.onended = a.onpause = () => { if (mine === turn) hush(); }; // over, or the phone has stopped it, as when the earphones are pulled out
  a.src = url;
  // a phone that did not let it start says so here; a second tap then plays it
  a.play().catch((e: Error) => { if (mine === turn && e.name === 'NotAllowedError') hush(); });
}
/** Goes to another moment of what is playing. */
export function hearFrom(at: number) {
  const t = Math.max(0, Math.min(at, hearLen.peek() - 0.1));
  heard.value = t;
  if (tape) tape.currentTime = t; else if (pcm) void from(t);
}
lit(() => !!hearing.value);
// a phone lets the sound of an app go on behind the next one
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });
