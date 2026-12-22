/** Thrown when the person stops a long job. */
export class Cancelled extends Error {}
/** Lets the screen catch up during long work. */
export const breathe = () => new Promise<void>((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
/** Gives up on something that may never answer. */
export function within<T>(ms: number, job: Promise<T>): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([job, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error('no answer')), ms); })]).finally(() => clearTimeout(t));
}
