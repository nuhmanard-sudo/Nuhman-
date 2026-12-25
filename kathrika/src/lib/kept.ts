/**
 * A list that is stored as a whole, such as the person's own templates. Another window may have changed it meanwhile, and after a start on a full phone it may not have been
 * readable at all. So a change is not the list as this window knows it but a step, and the steps are taken with what is stored at that moment.
 */
import { effect, signal, type Signal } from '@preact/signals';
import { db, renewed, shut } from './db';

export interface Kept<T> {
  /** As far as it is known. */
  now: Signal<T>;
  /** `step` may be asked more than once, and has to give the same each time. False when the change could not be stored: then it is there until the app is closed, and is tried again. */
  change(step: (old: T) => T): Promise<boolean>;
  /** As it is stored now. Fails when it cannot be read: then `now` may lack something. */
  whole(): Promise<T>;
}

export function kept<T>(key: string, none: T, read = (v: T): T => v): Kept<T> {
  const now = signal(none);
  let steps: ((old: T) => T)[] = [], known = false, vain = 0, line: Promise<void> = Promise.resolve();
  const take = async () => {
    const v = await db.get<T>('kv', key), todo = steps;
    now.value = todo.reduce((l, f) => f(l), v === undefined ? none : read(v));
    known = true; vain = 0;
    if (!todo.length) return;
    steps = [];
    await db.put('kv', key, now.peek()).catch((e: unknown) => { steps = [...todo, ...steps]; throw e; });
  };
  const next = () => { const job = line.then(take); line = job.catch(() => {}); return job; };
  // Reading a damaged list makes the storage open anew each time, which is what this waits for: so it asks three times and then leaves it until somebody needs the list
  effect(() => { void renewed.value; if (!shut.value && (!known || steps.length) && vain < 3) { vain++; void next().catch(() => {}); } });
  return { now, change: (step) => { steps.push(step); now.value = step(now.peek()); return next().then(() => true, () => false); }, whole: () => next().then(() => now.peek()) };
}
