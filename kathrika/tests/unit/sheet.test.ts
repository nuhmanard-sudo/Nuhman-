import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A canvas that notes what is done with it. As in a browser it is empty when it gets another size. */
const did: string[] = [], canvas = () => {
  let width = 300, height = 150;
  const e = { get width() { return width; }, set width(v) { width = v; did.push('new size'); }, get height() { return height; }, set height(v) { height = v; did.push('new size'); }, getContext: () => pen }, pen = { canvas: e, save() {}, restore() {}, clearRect: (...a: number[]) => did.push(`emptied ${a}`) };
  return e;
};
beforeEach(() => { did.length = 0; vi.resetModules(); vi.stubGlobal('document', { createElement: canvas, addEventListener() {} }); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('the sheet for words that Safari draws wrongly', () => {
  it('is empty as a whole before something is drawn, also beside the part that is asked for', async () => {
    const { sheet } = await import('@/engine/text/sheet'), draw = () => did.push('drawn');
    const e = sheet(900, 400, draw);
    expect([e.width, e.height, did.at(-1), did.includes('new size')]).toEqual([900, 400, 'drawn', true]);
    did.length = 0; sheet(60, 40, draw); expect(did).toEqual(['emptied 0,0,900,400', 'drawn']);
    did.length = 0; sheet(60, 500, draw); expect([e.width, e.height]).toEqual([900, 500]); expect(did.at(-1)).toBe('drawn'); expect(did[0]).toBe('new size');
  });
  it('gives back the room of a large one only', async () => {
    const { putAway, sheet } = await import('@/engine/text/sheet');
    putAway(); // there is none yet
    const e = sheet(900, 400, () => {}); putAway(); expect([e.width, e.height]).toEqual([900, 400]);
    sheet(3000, 1500, () => {}); putAway(); expect([e.width, e.height]).toEqual([1, 1]);
    did.length = 0; sheet(60, 40, () => {}); expect([e.width, e.height]).toEqual([60, 40]);
  });
  it('is for all browsers but those with the engine of Chrome', async () => {
    const { beside } = await import('@/engine/text/sheet'), say = (userAgent: string) => { vi.stubGlobal('navigator', { userAgent }); return beside(); };
    expect(say('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1')).toBe(true);
    expect(say('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.7499.40 Mobile/15E148 Safari/604.1')).toBe(true); // Chrome on an iPhone is Safari inside
    expect(say('Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36')).toBe(false);
  });
});
