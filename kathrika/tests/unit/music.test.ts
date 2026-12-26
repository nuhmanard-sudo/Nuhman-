/** A sound from the phone. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { assets, type Asset } from '@/engine/media/assets';
import { chooseSound } from '@/ui/actions';
import { toast } from '@/ui/state';

const hand = vi.hoisted(() => ({ files: [] as File[] }));
vi.mock('@/ui/files', async (real) => ({ ...(await real<object>()), chooseFiles: async () => hand.files }));
// what the import finds out about a film is only played: nothing here can open one
vi.mock('@/engine/media/assets', async (real) => {
  const m = await real<typeof import('@/engine/media/assets')>();
  return { ...m, importFile: async (f: File) => { const a: Asset = { id: `x${f.name}`, kind: /mp3$/.test(f.name) ? 'audio' : 'video', name: f.name, mime: f.type, size: f.size, w: 640, h: 360, dur: 3, audio: !/silent/.test(f.name), created: 0 }; m.assets.value = new Map([...m.assets.peek(), [a.id, a]]); return a; } };
});
beforeEach(() => { vi.stubGlobal('window', { setTimeout: () => 0 }); vi.stubGlobal('document', { baseURI: 'http://x/', hidden: true, fonts: { add() {} }, createElement: () => ({ getContext: () => ({}) }) }); assets.value = new Map(); toast.value = null; });

describe('a sound from the phone', () => {
  it('may be a film that has one. A silent one is no sound: that is said, and it does not stay in the library', async () => {
    const choose = async (name: string) => { hand.files = [new File(['x'], name)]; return (await chooseSound())?.name; };
    expect([await choose('song.mp3'), await choose('talk.mp4'), toast.value]).toEqual(['song.mp3', 'talk.mp4', null]);
    expect(await choose('silent.mp4')).toBeUndefined(); expect(toast.value?.text).toBe('There is no sound in this video'); await vi.waitFor(() => expect([...assets.value.keys()].some((id) => /silent/.test(id))).toBe(false));
    hand.files = []; toast.value = null; expect(await chooseSound()).toBeUndefined(); expect(toast.value).toBeNull();
  });
});
