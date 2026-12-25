import { describe, expect, it } from 'vitest';
import { captionsOf, countWords, joinLines, lineAfter, lookAlike, replaceWords, splitLine, toTheEnd, withoutCaptions } from '@/engine/captions';
import { duration, newAudio, newMedia, newProject, newText, type Project, type TextItem } from '@/engine/model';
import { addAudio, addLayer, copyOut, duplicate, insertMain, pasteIn, patch, split } from '@/engine/ops';

const with3 = (): Project => [['one two three four', 1, 4], ['അഞ്ച് ആറ്', 5, 2], ['um', 8, 1]].reduce((p, [text, start, dur], n) => addLayer(p, newText(text as string, start as number, dur as number, { id: `t${n}`, cap: true })), newProject());
const lines = (p: Project) => captionsOf(p).map((l) => [l.text, +l.start.toFixed(2), +l.dur.toFixed(2)]);

describe('caption lines', () => {
  it('are cut at a letter, the time shared out by length', () => {
    const p = with3(), s = splitLine(p, 't0', 7)!;
    // "one two" and "three four": 9 and 12 parts of four seconds
    expect(lines(s.p).slice(0, 2)).toEqual([['one two', 1, 1.71], ['three four', 2.71, 2.29]]);
    expect(captionsOf(s.p)[1].id).toBe(s.right);
    expect(captionsOf(s.p).every((l) => l.cap)).toBe(true);
    for (const at of [0, 18, 99]) expect(splitLine(p, 't0', at)).toBeNull();
  });
  it('keep animation and the look of single words when cut', () => {
    const p0 = with3(), anim = { in: { id: 'fade', dur: 0.4 } }, marks = [{ a: 1, b: 3, c: '#ff0000' }], p = { ...p0, layers: p0.layers.map((l) => (l.id === 't0' ? ({ ...l, anim, marks } as TextItem) : l)) };
    const [a, b] = captionsOf(splitLine(p, 't0', 7)!.p);
    expect([a.anim, b.anim]).toEqual([anim, anim]);
    expect([a.marks, b.marks]).toEqual([[{ a: 1, b: 2, c: '#ff0000' }], [{ a: 0, b: 1, c: '#ff0000' }]]);
    // the same words again, and a cut inside a word
    const q = { ...p0, layers: p0.layers.map((l) => (l.id === 't0' ? ({ ...l, text: 'la la la la', marks: [{ a: 3, b: 4, c: '#ff0000' }] } as TextItem) : l)) };
    expect(captionsOf(splitLine(q, 't0', 5)!.p).slice(0, 2).map((l) => l.marks)).toEqual([undefined, [{ a: 1, b: 2, c: '#ff0000' }]]);
    expect(captionsOf(splitLine(q, 't0', 10)!.p).slice(0, 2).map((l) => [l.text, l.marks])).toEqual([['la la la l', [{ a: 3, b: 4, c: '#ff0000' }]], ['a', [{ a: 0, b: 1, c: '#ff0000' }]]]);
  });
  it('are joined with the next one', () => {
    const p0 = with3(), p = { ...p0, layers: p0.layers.map((l) => (l.id === 't1' ? ({ ...l, marks: [{ a: 1, b: 2, c: '#00ff00' }] } as TextItem) : l)) }, q = joinLines(p, 't0', 't1');
    expect(lines(q)).toEqual([['one two three four അഞ്ച് ആറ്', 1, 6], ['um', 8, 1]]);
    expect(captionsOf(q)[0].marks).toEqual([{ a: 5, b: 6, c: '#00ff00' }]);
    // it knows which ones are in it. A new line after it does not, nor do the two that it is cut into: each has only a part
    expect([captionsOf(q)[0].has, captionsOf(joinLines(q, 't0', 't2'))[0].has, captionsOf(joinLines(joinLines(p, 't1', 't2'), 't0', 't1'))[0].has, captionsOf(lineAfter(q, 't0')!.p)[1].has, ...captionsOf(splitLine(q, 't0', 7)!.p).map((l) => l.has)]).toEqual([['t1'], ['t1', 't2'], ['t1', 't2'], undefined, undefined, undefined, undefined]);
  });
  it('that were joined are in one of them only, whatever is copied: a copy says their words, but they did not go there', () => {
    const q = joinLines(with3(), 't0', 't1'), has = (p: Project) => captionsOf(p).map((l) => [l.text, l.has]).sort(), joined = 'one two three four അഞ്ച് ആറ്';
    const twice = [['um', undefined], [joined, ['t1']], [joined, undefined]].sort();
    for (const p of [duplicate(q, 't0')!.p, pasteIn(q, copyOut(q, ['t0']), 9).p, split(q, 't0', 3)!.p]) expect(captionsOf(p).map((l) => [l.text, l.id === 't0' ? l.has : l.has ?? 'none'])).toEqual(expect.arrayContaining([[joined, ['t1']], [joined, 'none']]));
    expect(has(duplicate(q, 't0')!.p)).toEqual(twice); expect(has(split(q, 't0', 3)!.p)).toEqual(twice);
  });
  it('make room for a text that stands between them', () => {
    const p = addLayer(with3(), newText('between', 7.1, 0.5, { id: 'b' })), q = joinLines(p, 't1', 't2'), at = (id: string) => q.layers.find((l) => l.id === id)!;
    expect(at('t1').dur).toBeCloseTo(4);
    expect(at('t1').lane).not.toBe(at('b').lane);
  });
  it('get a new one after them: in the pause, or in the second half of their time', () => {
    const p = with3(), after = (id: string) => lines(lineAfter(p, id)!.p);
    expect(after('t1')).toEqual([['one two three four', 1, 4], ['അഞ്ച് ആറ്', 5, 2], ['', 7, 1], ['um', 8, 1]]);
    expect(after('t0').slice(0, 3)).toEqual([['one two three four', 1, 2], ['', 3, 2], ['അഞ്ച് ആറ്', 5, 2]]);
    expect(after('t2').slice(2)).toEqual([['um', 8, 0.5], ['', 8.5, 0.5]]);
    const q = lineAfter(p, 't1')!, [a, b] = [captionsOf(q.p)[1], captionsOf(q.p)[2]];
    expect([b.id, b.cap, b.style, b.lane]).toEqual([q.id, true, a.style, a.lane]);
    expect(new Set(captionsOf(q.p).map((l) => l.id)).size).toBe(4);
  });
  it('have words replaced in all of them; empty lines go', () => {
    const p = with3(), all = captionsOf(p), ids = all.map((l) => l.id);
    expect([countWords(all, 'T'), countWords(all, 'ആറ്'), countWords(all, '.'), countWords(all, '')]).toEqual([2, 1, 0, 0]);
    expect(lines(replaceWords(p, ids, 'TWO', '$& 2')).map((l) => l[0])).toEqual(['one $& 2 three four', 'അഞ്ച് ആറ്', 'um']);
    expect(lines(replaceWords(p, ids, 'um', '')).map((l) => l[0])).toEqual(['one two three four', 'അഞ്ച് ആറ്']);
    expect(replaceWords(p, ids, '', 'x')).toBe(p);
  });
  it('all get the look, the movement and the place of one of them, and nothing else', () => {
    const p0 = addLayer(with3(), newText('a title', 0, 2, { id: 'title' })), marks = [{ a: 0, b: 1, c: '#00ff00' }];
    const now = { style: { ...captionsOf(p0)[1].style, font: 'chilanka' }, blend: 'screen' as const, karaoke: { c: '#ffd23f', mode: 'box' as const }, anim: { in: { id: 'fade', dur: 0.4 } }, tf: { x: 0.1, y: -0.2, scale: 1.5, rot: 8, opacity: 0.9 } };
    const p = { ...p0, layers: p0.layers.map((l) => (l.id === 't1' ? ({ ...l, ...now } as TextItem) : l.id === 't0' ? ({ ...l, marks } as TextItem) : l)) }, q = lookAlike(p, 't1');
    expect(captionsOf(q).map(({ style, blend, karaoke, anim, tf }) => ({ style, blend, karaoke, anim, tf }))).toEqual([now, now, now]);
    expect([lines(q), captionsOf(q).map((l) => l.marks), q.layers.find((l) => l.id === 'title')]).toEqual([lines(p), [marks, undefined, undefined], p.layers.find((l) => l.id === 'title')]);
    // from a title, or from something that is not there, nothing is handed on
    expect([lookAlike(p, 'title'), lookAlike(p, 'gone')]).toEqual([p, p]);
  });
  it('keep their movement when something else was changed: a line that was cut in two moves in at its first part and out at its second', () => {
    const p0 = with3(), fade = { id: 'fade', dur: 0.4 }, moves = (q: Project) => captionsOf(q).map((l) => [l.anim?.in?.id, l.anim?.out?.id]);
    const { p, right } = split({ ...p0, layers: p0.layers.map((l) => ({ ...l, anim: { in: fade, out: fade } } as TextItem)) }, 't0', 3)!, change = (x: Partial<TextItem>) => lookAlike(patch<TextItem>(p, right, (i) => ({ ...i, ...x })), right, p);
    const q = change({ style: { ...captionsOf(p)[0].style, font: 'chilanka' } });
    expect([moves(p), moves(q), captionsOf(q).map((l) => l.style.font)]).toEqual([[['fade', undefined], [undefined, 'fade'], ['fade', 'fade'], ['fade', 'fade']], moves(p), Array(4).fill('chilanka')]);
    // another movement is for all of them, and "Apply to all" hands on what the line has
    expect([moves(change({ anim: { in: { id: 'pop', dur: 0.3 } } })), moves(lookAlike(p, right))]).toEqual([Array(4).fill(['pop', undefined]), Array(4).fill([undefined, 'fade'])]);
  });
  it('end with the film when they are new, which they do not make longer', () => {
    const p = insertMain(newProject(), [newMedia('color:#123456', 10)], 0), new5 = [[0, 5], [5, 10], [7, 14], [9.9, 12], [11, 13]].map(([start, end]) => ({ start, end, text: 'x' })), put = (q: Project, l: typeof new5) => l.reduce((r, c) => addLayer(r, newText(c.text, c.start, Math.max(0.3, c.end - c.start), { cap: true })), q);
    const l = toTheEnd(new5, p);
    expect(l.map((c) => [c.start, c.end])).toEqual([[0, 5], [5, 10], [7, 10], [9.7, 10], [9.7, 10]]); // none is lost, and each can be seen
    expect([duration(put(p, new5)), duration(put(p, l))]).toEqual([14, 10]);
    // the file of a longer film: what comes later stays for what is still to come, instead of all lying in one heap at the end
    expect(toTheEnd(new5, p, true).map((c) => [c.start, c.end])).toEqual([[0, 5], [5, 10], [7, 10], [9.9, 12], [11, 13]]);
    // the lines that were there before are about to go, so they make room for nothing; and where there is nothing but lines, nothing ends
    expect(toTheEnd(new5, put(p, [{ start: 8, end: 30, text: 'old' }]))).toEqual(l);
    expect(duration(withoutCaptions(put(p, [{ start: 8, end: 30, text: 'old' }])))).toBe(10);
    expect(toTheEnd(new5, put(newProject(), new5))).toEqual(new5);
  });
  it('over a song or a voice alone leave it as long as it is', () => {
    const song = newProject({ audio: [newAudio('voice', 'Voice 1', 0, 30)] }), line = [{ start: 10, end: 12, text: 'x' }], p = toTheEnd(line, song).reduce((r, c) => addLayer(r, newText(c.text, c.start, c.end - c.start, { cap: true })), song);
    expect([duration(song), duration(p)]).toEqual([30, 30]);
    // with pictures the song has nothing to say about it, also where they only lie over each other, as inside a split screen
    expect(duration(insertMain(p, [newMedia('color:#123456', 11)], 0))).toBe(12);
    expect(duration(addLayer(song, newMedia('color:#123456', 4)))).toBe(4);
  });
  it('go on until the song is over in a film without a clip, and not only until its title is', () => {
    const song = addAudio(newProject(), newAudio('song', 'song', 0, 30)), l = [[1, 6], [6, 28], [28, 33]].map(([start, end]) => ({ start, end, text: 'x' }));
    for (const title of [newText('Title', 0, 4), newMedia('color:#123456', 4)]) expect(toTheEnd(l, addLayer(song, title)).map((c) => [c.start, c.end])).toEqual([[1, 6], [6, 28], [28, 30]]);
    // with a clip, that is how long the film is
    expect(toTheEnd(l, insertMain(song, [newMedia('color:#123456', 10)], 0)).at(-1)!.end).toBe(10);
  });
});
