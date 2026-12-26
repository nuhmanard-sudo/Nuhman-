/** A sound from the phone: under the film, or as the music that the pictures change to. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { goodProject } from '@/engine/check';
import { assets, type Asset } from '@/engine/media/assets';
import { duration, newMedia, newProject } from '@/engine/model';
import { insertMain } from '@/engine/ops';
import { beatVideo, chooseSound } from '@/ui/actions';
import { project, toast } from '@/ui/state';

const hand = vi.hoisted(() => ({ files: [] as File[] }));
vi.mock('@/ui/files', async (real) => ({ ...(await real<object>()), chooseFiles: async () => hand.files }));
vi.mock('@/engine/audio/pcm', async (real) => ({ ...(await real<object>()), beatsOf: async () => ({ bpm: 0, beats: [] }) }));
// what the import finds out about a film is only played: nothing here can open one
vi.mock('@/engine/media/assets', async (real) => {
  const m = await real<typeof import('@/engine/media/assets')>();
  return { ...m, importFile: async (f: File) => { const a: Asset = { id: `x${f.name}`, kind: /mp3$/.test(f.name) ? 'audio' : 'video', name: f.name, mime: f.type, size: f.size, w: 640, h: 360, dur: 3, audio: !/silent/.test(f.name), created: 0 }; m.assets.value = new Map([...m.assets.peek(), [a.id, a]]); return a; } };
});
const have = (id: string, kind: Asset['kind'], dur: number) => [id, { id, kind, name: id, mime: '', size: 1, w: 1080, h: 1920, dur, audio: kind === 'video', created: 0 }] as const;
beforeEach(() => { vi.stubGlobal('window', { setTimeout: () => 0 }); vi.stubGlobal('document', { baseURI: 'http://x/', hidden: true, fonts: { add() {} }, createElement: () => ({ getContext: () => ({}) }) }); assets.value = new Map([have('one', 'image', 0), have('two', 'image', 0), have('film', 'video', 10)]); toast.value = null; });

describe('a sound from the phone', () => {
  it('may be a film that has one. A silent one is no sound: that is said, and it does not stay in the library', async () => {
    const choose = async (name: string) => { hand.files = [new File(['x'], name)]; return (await chooseSound())?.name; };
    expect([await choose('song.mp3'), await choose('talk.mp4'), toast.value]).toEqual(['song.mp3', 'talk.mp4', null]);
    expect(await choose('silent.mp4')).toBeUndefined(); expect(toast.value?.text).toBe('There is no sound in this video'); await vi.waitFor(() => expect([...assets.value.keys()].some((id) => /silent/.test(id))).toBe(false));
    hand.files = []; toast.value = null; expect(await chooseSound()).toBeUndefined(); expect(toast.value).toBeNull();
  });
  it('makes a beat video with pictures in it, however short it is and whether or not it has a beat', async () => {
    for (const dur of [0.3, 1.2, 1.9, 2.4, 4, 30]) for (const pace of [0, 1, 2, 4]) for (const clips of [['one'], ['one', 'two', 'film']]) {
      assets.value = new Map([...assets.value, have('ping', 'audio', dur)]); project.value = insertMain(newProject(), [newMedia('one', 3)], 0);
      await beatVideo({ music: 'ping', pace, join: 'mix', clips, seed: 0 }); const p = project.value!, says = `${dur} s, pace ${pace}, ${clips.length} clips`;
      expect(p.main.length, says).toBeGreaterThan(0); expect(duration(p), says).toBeGreaterThan(0.4); expect(p.audio[0].dur, says).toBeGreaterThan(0.1); expect(goodProject(JSON.parse(JSON.stringify(p))), says).toEqual(JSON.parse(JSON.stringify(p)));
    }
  });
});
