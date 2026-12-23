/** A speech model at work in its own thread. One at a time: the larger one alone takes half a gigabyte. */
import { NoAnswer, within } from '../stop';
import type { Word } from './hear';
import type { ModelId } from './models';
import type { Ask } from './worker';

export class Listener {
  private w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private waits = new Map<number, { ok(v: unknown): void; no(e: Error): void }>();
  private n = 0;

  constructor() {
    this.w.onmessage = (e: MessageEvent<{ id: number; out?: unknown; err?: string }>) => { const p = this.waits.get(e.data.id); this.waits.delete(e.data.id); if (e.data.err !== undefined) p?.no(new Error(e.data.err)); else p?.ok(e.data.out); };
    this.w.onerror = (e) => { for (const p of this.waits.values()) p.no(new Error(e.message || 'the speech model stopped')); this.waits.clear(); };
  }
  private ask<T>(r: Ask, ms: number, move: Transferable[] = []): Promise<T> {
    const id = ++this.n;
    return within(ms, new Promise<T>((ok, no) => { this.waits.set(id, { ok: ok as (v: unknown) => void, no }); this.w.postMessage({ id, ...r }, move); }), 'the speech model').catch((e: unknown) => { this.waits.delete(id); if (e instanceof NoAnswer) this.end(); throw e; });
  }
  /** Loads the model from its files. `pre`: what prepares the sound for Koyal. */
  start(model: ModelId, files: Record<string, Blob>, pre?: ArrayBuffer): Promise<void> { return this.ask({ op: 'start', model, files, pre }, 240000); }
  /** The words in up to eight seconds of sound at 16,000 samples a second, with their times in seconds from its start. */
  hear(wav: Float32Array, english = false): Promise<Word[]> { return this.ask({ op: 'hear', wav, english }, 240000, [wav.buffer]); }
  /** Gives the memory back. */
  end() { this.w.terminate(); for (const p of this.waits.values()) p.no(new Error('stopped')); this.waits.clear(); }
}
