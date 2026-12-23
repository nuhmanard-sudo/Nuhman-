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
