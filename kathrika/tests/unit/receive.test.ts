/** What another app hands over: "Share" with Kathrika chosen, or "Open with". */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { assets, deleteAsset } from '@/engine/media/assets';
import { newMedia, newProject, newText, type Project } from '@/engine/model';
import { addLayer, insertMain } from '@/engine/ops';
import { db } from '@/lib/db';
import { exporting, failed, unsaved } from '@/ui/export';
import { backup, forOthers, packGift } from '@/ui/parcel';
import { asTemplate, changeTemplates, ownTemplates, type OwnTemplate } from '@/ui/projects';
import { receive } from '@/ui/receive';
import { openFile } from '@/ui/share';
import { ask, busy, project, screen, toast } from '@/ui/state';

/** A tone of a second. */
const song = (name = 'song.wav') => {
  const n = 16000, b = new DataView(new ArrayBuffer(44 + n)), word = (at: number, s: string) => { [...s].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0))); }, u16 = (at: number, x: number) => b.setUint16(at, x, true), u32 = (at: number, x: number) => b.setUint32(at, x, true);
  word(0, 'RIFF'); u32(4, 36 + n); word(8, 'WAVEfmt '); u32(16, 16); u16(20, 1); u16(22, 1); u32(24, 8000); u32(28, 16000); u16(32, 2); u16(34, 16); word(36, 'data'); u32(40, n);
  return new File([b.buffer], name, { type: 'audio/wav' });
};
const film = (name: string): Project => addLayer(insertMain(newProject({ id: `p${name}`, name }), [newMedia('scene:sunset', 3)], 0), newText(name, 0, 2));
const template = async (name: string) => { const x: OwnTemplate = { id: `t${name}`, name, p: asTemplate(film(name), new Set()) }; return new File([await packGift(await forOthers(x), 'Anu')], `Kathrika template ${name}.zip`); };
const here = () => ownTemplates.value.map((x) => x.name).sort(), kept = async () => (await db.keys('projects')).map(String).sort(), wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const said: string[] = [];

beforeEach(async () => {
  vi.stubGlobal('window', { setTimeout: () => 0, scrollTo() {} }); vi.stubGlobal('document', { baseURI: 'http://x/', querySelectorAll: () => [] }); vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {});
  for (const id of [...assets.peek().keys()]) await deleteAsset(id);
  for (const id of await db.keys('projects')) await db.del('projects', id);
  await changeTemplates(() => []); project.value = null; exporting.value = false; unsaved.value = failed.value = null; busy.value = null; toast.value = null;
  const off = toast.subscribe((x) => { if (x) said.push(x.text); }); said.length = 0;
  return off;
});

describe('what another app hands over', () => {
  it('is taken in as a whole, also when it is several templates, and a song beside them', async () => {
    const all = await Promise.all(['Eid', 'Onam', 'Vishu'].map(template)); await changeTemplates(() => []);
    await receive(async () => all); expect(here()).toEqual(['Eid', 'Onam', 'Vishu']); expect(busy.value).toBeNull();
    await changeTemplates(() => []); await receive(async () => [all[0], song(), all[1]]);
    expect(here()).toEqual(['Eid', 'Onam']); expect(assets.value.get(project.value!.audio[0].asset)?.name).toBe('song'); expect(screen.value).toBe('edit');
  });
  it('asks about each backup by itself, and names what could not be opened', async () => {
    for (const n of ['A', 'B']) await db.put('projects', `p${n}`, film(n));
    const [a, b] = await Promise.all(['pA', 'pB'].map(async (id) => new File([(await backup([id], () => {})).file], `${id}.zip`))); for (const id of ['pA', 'pB']) await db.del('projects', id);
    const job = receive(async () => [a, new File([b.slice(0, b.size * 0.6)], 'half.zip'), b]); let asked = 0;
    const answers = [true, false]; while (asked < 2) { await vi.waitFor(() => expect(ask.value).toBeTruthy()); const q = ask.value!; ask.value = null; q.done(answers[asked++] ? '' : null); await wait(0); }
    await job; expect(await kept()).toEqual(['pA']); expect(said.at(-1)).toMatch(/^half\.zip: Not all of this file/);
  });
  it('waits for a film that is being made, and says so', async () => {
    let made = false, read = 0; exporting.value = true; unsaved.value = () => !made; project.value = film('mine');
    const job = receive(async () => { read++; return [song()]; }); await wait(700);
    expect([read, said]).toEqual([0, ['What you shared opens when you save this or close it']]); expect(exporting.value).toBe(true);
    made = true; await job; // it is made and kept, and only its page is still open
    expect([read, exporting.value, project.value!.audio.length, project.value!.link, project.value!.name === 'mine']).toEqual([1, false, 1, false, false]); expect(await kept()).toContain('pmine'); // in a lyric video everything goes by the song
  });
  it('waits until somebody has read that the film could not be made', async () => {
    let runs = true; exporting.value = true; unsaved.value = () => runs; failed.value = () => !runs; project.value = film('mine');
    const job = receive(async () => [song()]); await wait(100); runs = false; await wait(1300);
    expect([exporting.value, project.value!.name]).toEqual([true, 'mine']); exporting.value = false; await job; expect(project.value!.audio).toHaveLength(1);
  });
  it('says of a backup that cannot be read just now that it may be tried again, and leaves what is open', async () => {
    project.value = film('mine'); await receive(async () => [new File([], 'Kathrika backup 2026-12-26.zip')]);
    expect(said).toEqual(['Kathrika backup 2026-12-26.zip: The file could not be opened just now. Please try once more.']); expect(project.value!.name).toBe('mine');
    expect(await openFile(new File([], 'Kathrika backup.zip'))).toBe('open_failed');
  });
});
