/**
 * The video that the phone tests edit: six seconds of a test picture. A voice says a sentence in it where the machine has one (espeak-ng), so that
 * the step with captions from speech has something to write down. Without a voice it has a tone, for which the app rightly finds no speech.
 *
 * Run: node tests/phones/clip.mjs <clip.mp4> [voice]      Needs ffmpeg. With `voice` it fails when the machine has no voice.
 */
import { execFileSync } from 'node:child_process';
import { realpathSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** What the voice says, and words of it that the small speech model writes down from this voice. It gets "Monday" and "morning" wrong at times, as it would from a person who mumbles. */
export const SAYS = 'Good morning. Today is Monday. Thank you very much.', HEARD = /\b(today|thank you|very much)\b/i;

/** Makes the clip, and says whether somebody talks in it. */
export function makeClip(file) {
  const voice = `${file}.voice.wav`, picture = ['-f', 'lavfi', '-i', 'testsrc2=s=720x1280:r=30:d=6'], as = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '60', '-c:a', 'aac', '-ar', '48000'];
  let talks = true;
  try { execFileSync('espeak-ng', ['-v', 'en-us', '-s', '140', '-g', '4', '-w', voice, SAYS], { stdio: 'ignore' }); } catch (e) {
    talks = false;
    if (e.code !== 'ENOENT') console.error('espeak-ng is on this machine and failed:', String(e.message).split('\n')[0]); // not being there is the usual case, and said by whoever asked
  }
  try {
    // the voice is over before the picture is, and silence follows it to the end
    if (talks) execFileSync('ffmpeg', ['-v', 'error', '-y', ...picture, '-i', voice, '-af', 'apad', '-t', '6', ...as, file]);
    else execFileSync('ffmpeg', ['-v', 'error', '-y', ...picture, '-f', 'lavfi', '-i', 'sine=f=440:d=6:r=48000', ...as, '-shortest', file]);
  } finally { rmSync(voice, { force: true }); }
  return talks;
}

// through a linked folder the two names of this file differ, and without the look at the real one the script would do nothing and say nothing
if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const [file, voice] = process.argv.slice(2);
  if (!file) { console.error('node tests/phones/clip.mjs <clip.mp4> [voice]'); process.exit(2); }
  const talks = makeClip(file);
  console.log(talks ? `In ${file} a voice says: ${SAYS}` : `${file} has a tone and no voice: espeak-ng is not on this machine, or it failed (see above)`);
  if (voice && !talks) process.exit(1);
}
