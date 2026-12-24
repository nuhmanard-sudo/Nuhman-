import { expect, it } from 'vitest';
import { newAudio, newMedia, newProject, newText } from '@/engine/model';
import { settle } from '@/engine/ops';
import { shapeOf, without } from '@/ui/report';

it('a report tells what a project is made of, but none of its names and words', () => {
  const raw = newProject({ name: 'Ammu’s wedding', w: 1080, h: 1920, main: [newMedia('scene:backwater', 4), newMedia('scene:sunset', 4, { fx: [{ id: 'blur', amt: 1, speed: 1 }] })], layers: [newText('രഹസ്യം', 0, 2)], audio: [newAudio('music:x', 'Secret song', 0, 5)] }), p = settle(raw, raw);
  expect(shapeOf(p)).toBe('1080 x 1920, 8 s, 2 scene, 1 effect, 1 text, 1 sound');
  expect(shapeOf(newProject({}))).toContain('empty');
});
it('names of files and projects are taken out of a message, the longest first', () => {
  expect(without('no copy of Ammu 2.mp4 (Ammu)', ['Ammu', 'Ammu 2.mp4', '', ' ', 'mp'])).toBe('no copy of (name) ((name))');
  expect(without('a.b*c', ['.b*'])).toBe('a(name)c'); // no pattern, only letters
});
it('nor do they stand in it as names of saved files, which are made from them', () => {
  const name = 'Anu & Vivek: wedding 12/05', said = 'The file could not be handled: /data/user/0/app.kathrika.editor/cache/out/Anu & Vivek  wedding 12 05 202605121930.mp4: open failed: ENOENT';
  expect(without(said, [])).toBe('The file could not be handled: /data/user/0/app.kathrika.editor/cache/out/(file).mp4: open failed: ENOENT'); // the project may have been renamed or deleted since
  expect(without('"Anu & Vivek  wedding 12 05 cover.jpg" is not there', [name])).not.toMatch(/Anu|wedding/);
  expect(without('Kathrika project Anu  Vivek wedding 1205.zip', [name])).not.toMatch(/Anu|wedding/);
  expect(without('out/Anu & Vivek_ wedding 12_05', [name])).not.toMatch(/Anu|wedding/);
  expect(without('/storage/emulated/0/Pictures/അമ്മു.jpeg (No such file)', [])).toBe('/storage/emulated/0/Pictures/(file).jpeg (No such file)');
});
it('but what the app itself could not load is still named', () => {
  for (const x of ['https://localhost/sounds/horn.mp3: 404', 'https://localhost/fonts/anek.woff2', 'largest: video 1920 x 1080 30 fps video/mp4', 'https://localhost/assets/index-B1.js:3:14']) expect(without(x, [])).toBe(x);
});
