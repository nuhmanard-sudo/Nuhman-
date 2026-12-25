import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { lent, needsScreen, NoAnswer, within } from '../../src/engine/stop';

describe('what the phone lends for a moment', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }); });
  afterEach(() => { vi.useRealTimers(); });
  const after = <T>(ms: number, x: T) => new Promise<T>((r) => { setTimeout(() => r(x), ms); });

  test('is given back when it comes after its time is up, and only then', async () => {
    const back = vi.fn(), good = vi.fn(), late = vi.fn();
    void lent(5000, after(4000, 'in time'), back).then(good);
    void lent(5000, after(7000, 'too late'), back).catch(late);
    await vi.advanceTimersByTimeAsync(5100);
    expect(good).toHaveBeenCalledWith('in time');
    expect(late.mock.calls[0][0]).toBeInstanceOf(NoAnswer);
    expect(back).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);
    expect(back.mock.calls).toEqual([['too late']]);
  });

  test('and one that fails says why, once', async () => {
    const back = vi.fn(), why = vi.fn();
    void lent(5000, Promise.reject(new Error('the file ends here')), back).catch(why);
    await vi.advanceTimersByTimeAsync(9000);
    expect(String(why.mock.calls[0][0])).toContain('the file ends here');
    expect(back).not.toHaveBeenCalled();
  });
});

test('on an iPhone nothing is given up while the app is not on the screen, and after that it has its full time', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  const page = { hidden: true }, good = vi.fn(), late = vi.fn();
  vi.stubGlobal('document', page); needsScreen(true);
  try {
    void within(5000, new Promise((r) => { setTimeout(() => r('a picture'), 51500); })).then(good); void within(5000, new Promise(() => {}), 'the decoder').catch(late);
    await vi.advanceTimersByTimeAsync(47000); page.hidden = false; await vi.advanceTimersByTimeAsync(4600);
    expect([good.mock.calls, late.mock.calls.length]).toEqual([[['a picture']], 0]);
    await vi.advanceTimersByTimeAsync(4000); expect(String(late.mock.calls[0]?.[0])).toContain('no answer from the decoder');
    needsScreen(false); page.hidden = true; void within(5000, new Promise(() => {}), 'an Android decoder').catch(late); // there an app goes on behind others, and so does the clock
    await vi.advanceTimersByTimeAsync(5100); expect(late).toHaveBeenCalledTimes(2);
  } finally { needsScreen(false); vi.unstubAllGlobals(); vi.useRealTimers(); }
});
