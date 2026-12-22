/** Shared by the browser tests: dev server, browser, synthetic clips. */
import { createServer } from 'vite';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
export const { chromium, devices } = createRequire(import.meta.url)('playwright');
export const root = new URL('../..', import.meta.url).pathname;

export async function serve() {
  const gone = ['sfx', 'music'].filter((n) => !existsSync(join(root, `src/data/audio/${n}.ts`))); // TEMP
  const stub = { name: 'stub', enforce: 'pre', resolveId: (id) => gone.some((n) => id.endsWith('data/audio/' + n)) ? '\0' + id : null, load: (id) => id.startsWith('\0') && id.includes('data/audio') ? 'export const SFX=[],SFX_CATS=[],MUSIC=[],MUSIC_CATS=[]' : null }; // TEMP
  const server = await createServer({ root, server: { port: 0, hmr: false, watch: null }, logLevel: 'error', plugins: [stub] });
  await server.listen();
  return { url: `http://localhost:${server.httpServer.address().port}`, close: () => server.close() };
}

const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);
/** Makes the test clips once per run: a frame counter with a beep every second, a sideways phone clip, a photo and a song. */
export function clips(dir = process.env.KATHRIKA_TMP || mkdtempSync(join(tmpdir(), 'kathrika-'))) {
  mkdirSync(dir, { recursive: true });
  const at = (n) => join(dir, n);
  if (!existsSync(at('song.mp3'))) {
    // 4 x 8 cells in the lower left hold the frame number in binary, so tests can read it back from pixels
    const bits = [...Array(8).keys()].map((b) => `drawbox=x=${40 + b * 60}:y=600:w=60:h=60:color=white:t=fill:enable='gte(mod(floor(n/${2 ** b}),2),1)'`).join(',');
    ff('-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=6', '-f', 'lavfi', '-i', "aevalsrc='if(lt(mod(t,1),0.1),0.6*sin(2*PI*1000*t),0)|if(lt(mod(t,1),0.1),0.6*sin(2*PI*1000*t),0)':s=44100:d=6",
      '-vf', `drawbox=x=20:y=580:w=520:h=100:color=black:t=fill,${bits}`, '-c:v', 'libx264', '-g', '60', '-bf', '2', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', at('count.mp4'));
    ff('-f', 'lavfi', '-i', 'color=c=0x2050c0:s=1080x1920:r=30:d=4', '-f', 'lavfi', '-i', 'sine=f=300:d=4:r=48000', '-vf', 'drawbox=x=0:y=0:w=1080:h=400:color=red:t=fill,transpose=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', at('flat.mp4'));
    ff('-display_rotation', '-90', '-i', at('flat.mp4'), '-c', 'copy', at('phone.mov'));
    ff('-f', 'lavfi', '-i', 'color=c=0x20a060:s=1500x1000:d=1', '-frames:v', '1', at('photo.jpg'));
    ff('-f', 'lavfi', '-i', 'sine=f=220:d=12', '-c:a', 'libmp3lame', at('song.mp3'));
  }
  return { dir, at, b64: (n) => readFileSync(at(n)).toString('base64') };
}
export const probe = (file, ...a) => execFileSync('ffprobe', ['-v', 'error', '-of', 'json', ...a, file]).toString();
/** Frame `n` of a file as raw RGB. */
export const rgb = (file, t, w, h) => execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', `scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 });
export const pcm = (file, sr = 48000) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 1e9 }); return new Float32Array(b.buffer, b.byteOffset, b.length / 4); };

let failed = 0;
export function check(ok, what, extra = '') { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${extra !== '' ? '  ' + extra : ''}`); if (!ok) failed++; }
export const finish = () => { console.log(failed ? `${failed} check(s) failed` : 'all checks passed'); process.exit(failed ? 1 : 0); };
