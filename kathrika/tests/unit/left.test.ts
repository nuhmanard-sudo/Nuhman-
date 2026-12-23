import { beforeEach, describe, expect, it, vi } from 'vitest';

/** The phone's own store. A new start of the app reads it anew. */
const kept = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
const start = async () => { vi.resetModules(); return { ...(await import('@/ui/left')), ...(await import('@/lib/notes')) }; };
beforeEach(() => kept.clear());

describe('what was open', () => {
  it('is offered at the next start, and not after it was closed', async () => {
    let a = await start();
    expect(a.left.peek()).toBeNull();
    a.isOpen({ id: 'p1', name: 'ഓണം', at: 3.5 });
    expect(a.left.peek()).toBeNull(); // it is on the screen, there is nothing to offer
    a = await start();
    expect(a.left.peek()).toEqual({ id: 'p1', name: 'ഓണം', at: 3.5 });
    a = await start();
    expect(a.left.peek()?.id).toBe('p1'); // still there: nobody has decided yet
    a.isOpen(null);
    expect(a.left.peek()).toBeNull();
    expect((await start()).left.peek()).toBeNull();
  });
  it('remembers a film that was being made, until it is over', async () => {
    let a = await start();
    a.isOpen({ id: 'p1', name: 'x', at: 0 }); a.making({ short: 2160, fps: 60, done: 0.42 });
    a.isOpen({ id: 'p1', name: 'x', at: 1 }); // saved meanwhile, or sent behind another app
    a = await start();
    expect(a.left.peek()).toEqual({ id: 'p1', name: 'x', at: 1, film: { short: 2160, fps: 60, done: 0.42 } });
    expect(a.notes('start').at(-1)?.text).toContain('42 % of a film, 2160p 60');
    a.isOpen({ id: 'p1', name: 'x', at: 1 }); a.making({ short: 720, fps: 30, done: 0.9 }); a.making();
    expect((await start()).left.peek()).toEqual({ id: 'p1', name: 'x', at: 1 });
  });
  it('makes nothing of a line that makes no sense', async () => {
    const { readLeft } = await start();
    for (const s of [null, '', '{', '[]', '7', '{"id":7}', 'null']) expect(readLeft(s)).toBeNull();
    expect(readLeft('{"id":"a","at":"x","film":{"short":0}}')).toEqual({ id: 'a', name: '', at: 0 });
    expect(readLeft('{"id":"a","at":-4,"film":{"short":480,"fps":30,"done":9}}')).toEqual({ id: 'a', name: '', at: 0, film: { short: 480, fps: 30, done: 1 } });
  });
});

describe('notes of faults', () => {
  it('count one that comes again, and keep only the last ones', async () => {
    const a = await start();
    for (let i = 0; i < 500; i++) a.note('fault', 'the same  thing\nagain');
    expect(a.notes('fault')).toMatchObject([{ text: 'the same thing again', n: 500 }]);
    for (let i = 0; i < 40; i++) a.note('fault', `another ${i}`);
    expect(a.notes('fault').length).toBe(14); expect(a.notes('fault').at(-1)?.text).toBe('another 39');
    for (let i = 0; i < 9; i++) a.note('film', 'the same'); // films are not counted together: each one is a line of its own
    expect(a.notes('film').length).toBe(6); expect(a.notes('fault').length).toBe(14);
  });
  it('are there at the next start', async () => {
    const a = await start();
    a.note('fault', 'one');
    expect((await start()).notes('fault').map((x) => x.text)).toEqual(['one']);
    kept.set('kathrika.notes', '{"at":1}'); expect((await start()).notes('fault')).toEqual([]);
    kept.set('kathrika.notes', '[null,{"at":1,"kind":"toString","text":"x"},{"at":1,"kind":"fault","text":"y","n":1}]'); expect((await start()).notes('fault').map((x) => x.text)).toEqual(['y']);
  });
  it('say where in the code it was, without the address of the page', async () => {
    const { wordsOf } = await start(), e = new TypeError('x is not a function');
    e.stack = 'TypeError: x is not a function\n    at draw (https://localhost/assets/index-Ab1.js:3:4567)\n    at https://localhost/assets/index-Ab1.js:1:99';
    expect(wordsOf(['this encoder', { codec: 'avc' }, e])).toBe('this encoder {"codec":"avc"} TypeError: x is not a function [draw assets/index-Ab1.js:3:4567 < assets/index-Ab1.js:1:99]');
    e.stack = 'draw@capacitor://localhost/assets/index-Ab1.js:3:4567\n@capacitor://localhost/assets/index-Ab1.js:1:99';
    expect(wordsOf([e])).toBe('TypeError: x is not a function [draw@assets/index-Ab1.js:3:4567 < @assets/index-Ab1.js:1:99]');
    expect(wordsOf([undefined, null, 3])).toBe('undefined null 3');
  });
});
