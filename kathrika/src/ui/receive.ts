/** "Share" in the phone's gallery or another app, or "Open with", with Kathrika chosen. */
import { importAll, lyricsFor, newFromAssets, SEEN } from './actions';
import { filming } from './camera';
import { exporting, failed, unsaved } from './export';
import { wanted } from './files';
import { addFault, faultsOf, t, type Faults } from './i18n';
import { openFile } from './share';
import { hearing } from './speech';
import { ask, busy, closeProject, project, say } from './state';
import { chosen } from './templates';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** One that cannot be read is left to the import, which says so. */
const isZip = async (f: Blob) => { const b = new Uint8Array(await f.slice(0, 4).arrayBuffer().catch(() => new ArrayBuffer(0))); return b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4; };

/** Whether something is going on that has to be finished first. The page of a film that was made and kept is no such thing: it only stands open. */
const going = () => (exporting.peek() && (unsaved.peek()?.() !== false || failed.peek()?.())) || filming.peek() || busy.peek() || hearing.peek();
/** What is open makes room and stays in the drafts, and so does whoever was choosing something for it. */
const makeRoom = async () => { wanted.peek()?.done([]); exporting.value = false; if (project.peek()) await closeProject(); };

/** Videos and pictures open as a new video, with a sound that came along under them. A sound alone becomes a lyric video. Templates and backups are taken in one after the other. */
export async function receive(read: () => Promise<File[]>) {
  for (let i = 0; going(); i++) { if (i === 1) say(exporting.peek() ? 'shared_page' : 'shared_waits', undefined, 6000); await wait(500); }
  const slow = setTimeout(() => { busy.value ??= { text: t('importing') }; }, 300), files = await read();
  clearTimeout(slow);
  const zips: File[] = [], rest: File[] = [], bad: Faults = new Map();
  for (const f of files) (await isZip(f) ? zips : rest).push(f);
  if (zips.length) {
    busy.value = null; await makeRoom();
    for (const f of zips) {
      const why = await openFile(f, true);
      if (why) addFault(bad, why, f.name);
      while (ask.peek()) await wait(300); // what is missing in it is read first
    }
    if (zips.length > 1) { chosen.value = null; if (bad.size) say(faultsOf(bad), undefined, 6000); } // the list shows them all
    if (!rest.length) return;
  }
  const got = await importAll(rest, [...SEEN, 'audio']), seen = got.filter((a) => a.kind === 'video' || a.kind === 'image'), sound = got.find((a) => a.kind === 'audio');
  if (!seen.length && !sound) return;
  await makeRoom();
  if (seen.length) newFromAssets(seen, sound);
  else lyricsFor(sound!);
}
