/** Thrown when the person stops a long job. */
export class Cancelled extends Error {}
let steps = 0, limited = 0;
/** A long job tells that it still gets somewhere. */
export const alive = () => { steps++; };
/** Lets the screen catch up during long work. */
export const breathe = () => new Promise<void>((r) => { alive(); const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
/** An iPhone lets no app use the graphics chip that is not on the screen, and after some seconds it does not run at all. There, long jobs wait here until the app is back. */
let screenOnly = false;
export const needsScreen = (on: boolean) => { screenOnly = on; };
/** `always`: on other phones as well, for what does not work behind other apps anywhere. */
export async function onScreen(always = false) {
  limited++;
  try { while ((always || screenOnly) && document.hidden) await new Promise<void>((r) => document.addEventListener('visibilitychange', () => r(), { once: true })); } finally { limited--; }
}
/** What the phone is doing now: 'wait' while it plays, 'stop' while it needs its video chip for a film of its own. Work behind the scenes asks before every step. */
let duty: () => 'wait' | 'stop' | '' = () => '';
export const dutyIs = (f: typeof duty) => { duty = f; };
export const onDuty = () => duty();
let away = 0;
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) away++; });
/** How often the app has left the screen until now. What fails after that may be worth another try. */
export const timesAway = () => away;
let dark = 0;
/** The graphics chip was taken away: whatever lay on a canvas or was kept decoded is empty now, and no error says so. */
export const wentDark = () => { dark++; };
/** How often that has happened until now. */
export const timesDark = () => dark;
/**
 * For what is kept for good and is made of such pictures: when the chip was taken away on the way it is made once more. `drop` gets what is of no use then.
 * The app hears of it a moment after it has happened, and waits so long for that (`after`, in ms).
 */
export async function lit<T>(make: () => Promise<T>, drop: (x: T) => void = () => {}, after = 150): Promise<T> {
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
  for (let n = 0; ; n++) {
    const was = dark, [got] = await Promise.allSettled([make()]);
    await pause(after);
    if (got.status === 'rejected') { if (was === dark || n || got.reason instanceof Cancelled) throw got.reason; } else if (was === dark) return got.value; else { drop(got.value); if (n) throw new Error('gpu'); }
    await pause(1500); // until the chip is back, what is painted comes to nothing
  }
}
/**
 * A canvas that is wiped and painted on again and again. It is taken away together with the chip, and then takes nothing for half a second, in Chromes from 2025 for three: what is made of it
 * meanwhile is empty, and no error says so either. Another one takes its place, which works at once. Not every browser can say that it is gone, so one from before is not used any more.
 */
export function slate(o?: CanvasRenderingContext2DSettings): () => CanvasRenderingContext2D {
  let c: CanvasRenderingContext2D | undefined, was = 0;
  return () => { if (!c || was !== dark || c.isContextLost?.()) { was = dark; c = document.createElement('canvas').getContext('2d', o)!; } return c; };
}
/** The phone is too full for it. */
export class NoRoom extends Error { constructor() { super('no room'); } }
/** Something in the phone never answered: a chip that hangs, or a program of the phone that is gone. */
export class NoAnswer extends Error { constructor(who = '') { super(`no answer${who && ` from ${who}`}`); } }
/** The same, and nothing else that could be tried would get any further. */
export class Dead extends NoAnswer {}
/** Gives up on something that may never answer. `who` that is stands in the report of a problem. */
export function within<T>(ms: number, job: Promise<T>, who = ''): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  limited++;
  const late = new Promise<never>((_, no) => {
    // A phone that puts the whole app to sleep stops this clock as well: what was asked gets its time once more when it wakes up. An iPhone may do nothing at all while the app is not on
    // the screen (`onScreen`): there only a time counts in which it was there from the beginning to the end
    const wait = (once: boolean) => {
      const t0 = performance.now(), off = screenOnly && document.hidden, n = away;
      t = setTimeout(() => (screenOnly && (off || document.hidden || n !== away) ? wait(true) : once && performance.now() - t0 > ms + 5000 ? wait(false) : no(new NoAnswer(who))), ms);
    };
    wait(true);
  });
  return Promise.race([job, late]).finally(() => { clearTimeout(t); limited--; alive(); });
}
/** The same for something that has to be given back: what comes after its time is up goes to `late`, or it would stay taken. */
export async function lent<T>(ms: number, job: Promise<T>, late: (x: T) => void, who = ''): Promise<T> {
  try { return await within(ms, job, who); } catch (e) { void job.then(late, () => {}); throw e; }
}
/** Goes through what `it` gives, and ends it when the next one does not come: a decoder that hangs says nothing. */
export async function* steadily<T>(ms: number, it: AsyncIterableIterator<T>, who = ''): AsyncGenerator<T, void> {
  try { for (;;) { const r = await within(ms, it.next(), who); if (r.done) return; yield r.value; } } finally { void it.return?.().catch(() => {}); }
}
/** The last safety net for a long job: ends it when nothing at all has gone on for so many seconds. What has a limit of its own does not count, nor does waiting for the screen, nor the time in which the phone lets no clock run. */
export function attended<T>(secs: number, job: Promise<T>): Promise<T> {
  let t: ReturnType<typeof setInterval>;
  return Promise.race([job, new Promise<never>((_, no) => {
    let seen = steps, still = 0;
    t = setInterval(() => { if (seen !== steps || limited) { seen = steps; still = 0; } else if ((still += 5) >= secs) no(new NoAnswer()); }, 5000);
  })]).finally(() => clearInterval(t));
}
