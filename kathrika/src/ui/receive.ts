/** "Share" in the phone's gallery or another app, with Kathrika chosen. */
import { importAll, lyricsFor, newFromAssets } from './actions';
import { filming } from './camera';
import { exporting } from './export';
import { busy, closeProject, project } from './state';

/** Videos and pictures open as a new video, with a sound that came along under them. A sound alone becomes a lyric video. */
export async function receive(files: File[]) {
  while (exporting.peek() || filming.peek() || busy.peek()) await new Promise((r) => setTimeout(r, 500)); // what is going on is finished first
  const got = await importAll(files), seen = got.filter((a) => a.kind === 'video' || a.kind === 'image'), sound = got.find((a) => a.kind === 'audio');
  if (!seen.length && !sound) return;
  if (project.peek()) await closeProject(); // it stays in the drafts
  if (seen.length) newFromAssets(seen, sound);
  else lyricsFor(sound!);
}
