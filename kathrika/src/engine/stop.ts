/** Thrown when the person stops a long job. */
export class Cancelled extends Error {}
/** Lets the screen catch up during long work. */
export const breathe = () => new Promise<void>((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
/** An iPhone lets no app use the graphics chip that is not on the screen, and after some seconds it does not run at all. There, long jobs wait here until the app is back. */
let screenOnly = false;
export const needsScreen = (on: boolean) => { screenOnly = on; };
/** `always`: on other phones as well, for what does not work behind other apps anywhere. */
export async function onScreen(always = false) { while ((always || screenOnly) && document.hidden) await new Promise<void>((r) => document.addEventListener('visibilitychange', () => r(), { once: true })); }
/** What the phone is doing now: 'wait' while it plays, 'stop' while it needs its video chip for a film of its own. Work behind the scenes asks before every step. */
let duty: () => 'wait' | 'stop' | '' = () => '';
export const dutyIs = (f: typeof duty) => { duty = f; };
export const onDuty = () => duty();
let away = 0;
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) away++; });
/** How often the app has left the screen until now. What fails after that may be worth another try. */
export const timesAway = () => away;
/** Gives up on something that may never answer. */
export function within<T>(ms: number, job: Promise<T>): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([job, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error('no answer')), ms); })]).finally(() => clearTimeout(t));
}
