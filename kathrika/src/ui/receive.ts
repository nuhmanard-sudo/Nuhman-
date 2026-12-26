/** "Share" in the phone's gallery or another app, or "Open with", with Kathrika chosen. */
import { importAll, lyricsFor, newFromAssets, SEEN } from './actions';
import { filming } from './camera';
import { exporting } from './export';
import { wanted } from './files';
import { t } from './i18n';
import { openFile } from './share';
import { hearing } from './speech';
import { busy, closeProject, project } from './state';

const isZip = async (f: Blob) => { const b = new Uint8Array(await f.slice(0, 4).arrayBuffer()); return b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4; };

/** Videos and pictures open as a new video, with a sound that came along under them. A sound alone becomes a lyric video. A template or a backup is taken in. */
export async function receive(read: () => Promise<File[]>) {
  while (exporting.peek() || filming.peek() || busy.peek() || hearing.peek()) await new Promise((r) => setTimeout(r, 500)); // what is going on is finished first
  const slow = setTimeout(() => { busy.value ??= { text: t('importing') }; }, 300), files = await read();
  clearTimeout(slow);
  for (const f of files) if (await isZip(f)) { busy.value = null; wanted.peek()?.done([]); if (project.peek()) await closeProject(); return openFile(f, true); }
  const got = await importAll(files, [...SEEN, 'audio']), seen = got.filter((a) => a.kind === 'video' || a.kind === 'image'), sound = got.find((a) => a.kind === 'audio');
  if (!seen.length && !sound) return;
  wanted.peek()?.done([]); // whoever was choosing something chose it for what is closed now
  if (project.peek()) await closeProject(); // it stays in the drafts
  if (seen.length) newFromAssets(seen, sound);
  else lyricsFor(sound!);
}
