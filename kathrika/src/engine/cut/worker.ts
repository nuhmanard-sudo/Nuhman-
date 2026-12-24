/** Finds what is to be cut out, away from the main thread. One picture after the other. */
import { Finder, type Shot, type Wish } from './find';
import type { Way } from './net';

export type Ask =
  | { op: 'start'; at: string; way: Way | null; gpu: boolean }
  | { op: 'find'; shot: Shot; wish: Wish }
  | { op: 'about'; shot: Shot }
  | { op: 'trial' };
/** Said before every step: what comes next, and how long each kind took the last time. */
export interface Step { step: string; took: Record<string, number> }

let finder: Finder, line: Promise<unknown> = Promise.resolve();
async function answer(r: Ask): Promise<unknown> {
  if (r.op === 'start') { finder = new Finder(r.at, r.way, r.gpu, (step, took) => (self as unknown as Worker).postMessage({ step, took } satisfies Step)); return null; }
  if (!finder) throw new Error('the helper was asked for something before it was started');
  if (r.op === 'trial') return { way: await finder.trial(), lost: finder.lost };
  if (r.op === 'about') return finder.about(r.shot);
  return { ...(await finder.find(r.shot, r.wish)), way: finder.way, lost: finder.lost, open: finder.open };
}
self.onmessage = (e: MessageEvent<Ask & { id: number }>) => {
  const { id, ...r } = e.data;
  line = line.then(() => answer(r as Ask)).then(
    (out) => { const m = (out as { mask?: Uint8Array } | null)?.mask; (self as unknown as Worker).postMessage({ id, out, took: finder.took }, m ? [m.buffer] : []); },
    (x) => (self as unknown as Worker).postMessage({ id, err: String((x as Error)?.message ?? x), took: finder?.took ?? {} }),
  );
};
