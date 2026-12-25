/** How the page asks for files. The file input of the browser is played here. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chooseFiles } from '@/ui/files';
import { busy } from '@/ui/state';

interface Input { style: object; onchange?(): void; files?: File[]; said?(): void; click(): void; remove(): void; addEventListener(what: string, f: () => void): void }
const open: Input[] = [];
let now = 5000;
vi.stubGlobal('performance', { now: () => now });
vi.stubGlobal('document', {
  body: { append() {} },
  createElement: () => { const i: Input = { style: {}, click: () => void open.push(i), remove() {}, addEventListener: (_, f) => { i.said = f; } }; return i; },
});
const song = () => new File([new Uint8Array(4)], 'song.mp3', { type: 'audio/mpeg' });

describe('asking for files', () => {
  beforeEach(() => { open.length = 0; now += 5000; });
  it('opens the list of the phone once for a double tap, and again as soon as the first one is over', async () => {
    const first = chooseFiles('audio/*'); now += 300;
    expect(await chooseFiles('audio/*')).toEqual([]); expect(open).toHaveLength(1);
    open[0].files = [song()]; open[0].onchange!();
    expect((await first).map((f) => f.name)).toEqual(['song.mp3']);
    const next = chooseFiles('audio/*'); expect(open).toHaveLength(2);
    open[1].said!(); expect(await next).toEqual([]); // closed without a choice
  });
  it('can ask again later when the phone never says that the list was closed', async () => {
    void chooseFiles('audio/*'); now += 900;
    const next = chooseFiles('audio/*'); expect(open).toHaveLength(2);
    open[1].files = [song()]; open[1].onchange!();
    expect(await next).toHaveLength(1); expect(busy.value).toBe(null);
  });
});
