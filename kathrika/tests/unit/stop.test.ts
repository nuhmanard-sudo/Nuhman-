import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Cancelled, lent, lit, needsScreen, NoAnswer, timesDark, wentDark, within } from '../../src/engine/stop';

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

describe('what is kept for good, and is made of pictures that go with the graphics chip', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });
  afterEach(() => { vi.useRealTimers(); });
  /** Makes it, `dark` ms after each of these beginnings the chip is taken away. */
  const made = async (dark: (number | null)[], work: (n: number) => Promise<string> = (n) => new Promise((r) => { setTimeout(() => r(`film ${n}`), 100); })) => {
    let n = 0; const drop = vi.fn(), end = vi.fn(), was = timesDark();
    void lit(() => { const ms = dark[n]; if (ms != null) setTimeout(wentDark, ms); return work(++n); }, drop).then((x) => end(x), (e) => end(e instanceof Error ? e.message || e.name : e));
    await vi.advanceTimersByTimeAsync(9000);
    return { n, end: end.mock.calls[0]?.[0], dropped: drop.mock.calls.map(([x]) => x), lost: timesDark() - was };
  };
  test('is made once when nothing happens', async () => { expect(await made([])).toEqual({ n: 1, end: 'film 1', dropped: [], lost: 0 }); });
  test('is made once more when the chip was taken away meanwhile, also when the news comes a moment late', async () => {
    expect(await made([50])).toEqual({ n: 2, end: 'film 2', dropped: ['film 1'], lost: 1 });
    expect(await made([130])).toEqual({ n: 2, end: 'film 2', dropped: ['film 1'], lost: 1 });
    expect(await made([500])).toEqual({ n: 1, end: 'film 1', dropped: [], lost: 1 }); // that was after it
  });
  test('is given up when that happens every time', async () => { expect(await made([50, 50])).toEqual({ n: 2, end: 'gpu', dropped: ['film 1', 'film 2'], lost: 2 }); });
  test('gets a second try for an error only when the chip has to do with it', async () => {
    const fails = (what: Error) => async (n: number) => { await new Promise((r) => { setTimeout(r, 100); }); if (n === 1) throw what; return `film ${n}`; };
    expect(await made([50], fails(new Error('the encoder')))).toEqual({ n: 2, end: 'film 2', dropped: [], lost: 1 });
    expect(await made([], fails(new Error('the encoder')))).toEqual({ n: 1, end: 'the encoder', dropped: [], lost: 0 });
    expect((await made([50], fails(new Cancelled()))).n).toBe(1);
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
