/** Shared by the browser tests: dev server, browser, synthetic clips. */
import { createServer } from 'vite';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const play = createRequire(import.meta.url)('playwright'), other = process.env.CHROME ? { executablePath: process.env.CHROME } : {};
export const { devices } = play;
/** The installed browser, or with CHROME=<path> another one: an old one, for example, as phones have it that get no updates. */
export const chromium = { launch: (o) => play.chromium.launch({ ...other, ...o }), launchPersistentContext: (dir, o) => play.chromium.launchPersistentContext(dir, { ...other, ...o }) };
export const root = new URL('../..', import.meta.url).pathname;

/** `also`: more files that are looked through for packages at the start. Those that only a worker uses are found too late otherwise. */
export async function serve(also = []) {
  const cacheDir = mkdtempSync(join(tmpdir(), 'kathrika-vite-')); // its own, so that several tests can run side by side
  const server = await createServer({ root, cacheDir, server: { port: 0, hmr: false, watch: null }, logLevel: 'error', ...(also.length && { optimizeDeps: { entries: ['index.html', 'tests/e2e/engine.html', ...also] } }) });
  await server.listen();
  return { url: `http://localhost:${server.httpServer.address().port}`, close: async () => { await server.close(); rmSync(cacheDir, { recursive: true, force: true }); } };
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
/** Footage for the tools that measure movement: a shaky camera, flickering light, three shots in a row, something to follow. */
export function footage(dir) {
  const at = (n) => join(dir, n), x264 = ['-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p'], ground = 'color=c=gray:s=900x560:r=30:d=3,noise=alls=100:allf=a,gblur=sigma=3.2,eq=contrast=5:saturation=0';
  if (!existsSync(at('cuts.mp4'))) {
    ff('-f', 'lavfi', '-i', ground, '-vf', `crop=640:360:x='120+20*t+9*sin(n*1.7)+6*sin(n*2.9)':y='100+8*cos(n*2.1)+5*sin(n*3.3)'`, ...x264, at('shaky.mp4'));
    ff('-f', 'lavfi', '-i', ground, '-vf', `crop=640:360:100:100,eq=brightness='0.12*sin(n*2.1)':eval=frame`, ...x264, at('flicker.mp4'));
    ff('-f', 'lavfi', '-i', ground, '-f', 'lavfi', '-i', 'testsrc=s=90x90:r=30:d=3', '-filter_complex', `[0]crop=640:360:x='60+30*t':y=80[b];[1]trim=end_frame=1,loop=90:1,setpts=N/30/TB[s];[b][s]overlay=x='100+100*t':y='150+60*sin(2*t)'`, '-frames:v', '90', ...x264, at('thing.mp4'));
    ff('-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=1', '-f', 'lavfi', '-i', 'smptebars=s=640x360:r=30:d=1.4', '-f', 'lavfi', '-i', 'mandelbrot=s=640x360:r=30', '-filter_complex', '[2]trim=duration=1[m];[0][1][m]concat=n=3', ...x264, at('cuts.mp4'));
  }
}
/** Sound as songs and phones have it: 44100 samples a second, a film with six channels whose voice is in the middle, and a film whose sound begins half a second after its picture. */
export function tones(dir) {
  const at = (n) => join(dir, n), sine = (hz, sr, secs) => ['-f', 'lavfi', '-i', `aevalsrc='0.5*sin(2*PI*${hz}*t)|0.5*sin(2*PI*${hz}*t)':s=${sr}:d=${secs}`];
  if (!existsSync(at('late.mp4'))) {
    ff(...sine(5000, 44100, 4), '-c:a', 'aac', '-b:a', '256k', at('tone.m4a'));
    ff(...sine(5000, 44100, 4), '-c:a', 'libmp3lame', '-b:a', '320k', at('tone.mp3'));
    ff('-f', 'lavfi', '-i', "aevalsrc='0|0|0.5*sin(2*PI*440*t)|0|0|0':s=48000:d=2:c=5.1", '-c:a', 'aac', '-b:a', '384k', at('middle.m4a'));
    ff('-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=30:d=3', '-itsoffset', '0.5', '-f', 'lavfi', '-i', "aevalsrc='0.5*sin(2*PI*440*t)':s=44100:d=2.5", '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', at('late.mp4'));
  }
}
/**
 * Files as other apps and cameras write them. `mirror` and `selfie`: red and green halves, and a mark that they are to be shown mirrored. `headless`: cut out of a longer film between
 * two key pictures. `fast`: 240 pictures a second. `latepic`: the picture begins a second after the sound, and only the first one can be jumped to. `calm`: a recording of a screen,
 * 5 pictures a second and then 30. All but the halves show their number as `count.mp4` does, with ten bits. `sticker0` to `sticker5`: moving stickers of 512 x 512 with 40 pictures.
 */
export function odd(dir) {
  const at = (n) => join(dir, n), x264 = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p'];
  const number = (w, h) => `drawbox=x=${w * 0.02}:y=${h * 0.8}:w=${w * 0.5}:h=${h * 0.14}:color=black:t=fill,${[...Array(10).keys()].map((b) => `drawbox=x=${w * (0.03 + b * 0.047)}:y=${h * 0.83}:w=${w * 0.047}:h=${h * 0.08}:color=white:t=fill:enable='gte(mod(floor(n/${2 ** b}),2),1)'`).join(',')}`;
  const film = (w, h, r, d) => ['-f', 'lavfi', '-i', `testsrc2=s=${w}x${h}:r=${r}:d=${d}`], beeps = (d) => ['-f', 'lavfi', '-i', `sine=f=440:d=${d}:r=48000`];
  if (!existsSync(at('sticker5.png'))) {
    ff('-f', 'lavfi', '-i', 'color=red:s=640x360:r=30:d=1', '-vf', 'drawbox=x=320:y=0:w=320:h=360:color=lime:t=fill,drawbox=x=0:y=0:w=640:h=60:color=blue:t=fill', ...x264, at('halves.mp4'));
    ff('-display_hflip', '-i', at('halves.mp4'), '-c', 'copy', at('mirror.mov'));
    ff('-display_rotation', '90', '-display_hflip', '-i', at('halves.mp4'), '-c', 'copy', at('selfie.mov'));
    ff(...film(640, 360, 30, 3), '-vf', number(640, 360), ...x264, '-g', '30', '-keyint_min', '30', '-sc_threshold', '0', '-bf', '0', at('whole.mp4'));
    ff('-i', at('whole.mp4'), '-c', 'copy', '-bsf:v', "noise=drop='lt(n,1)'", at('headless.mp4'));
    // the flags of its kind the wrong way round in its description, as Chrome writes them on some Android phones
    ff(...film(640, 360, 30, 1), '-vf', number(640, 360), ...x264, '-profile:v', 'baseline', '-movflags', '+faststart', at('flags.mp4'));
    const flags = readFileSync(at('flags.mp4')), k = flags.indexOf('avcC') + 6; if (flags[k] !== 0xc0) throw new Error('another description than expected'); flags[k] = 3; writeFileSync(at('flags.mp4'), flags);
    ff(...film(540, 960, 240, 1), '-vf', number(540, 960), ...x264, '-g', '240', at('fast.mp4'));
    ff('-itsoffset', '1', ...film(640, 360, 30, 5), ...beeps(6), '-map', '0:v', '-map', '1:a', '-vf', number(640, 360), ...x264, '-g', '999', '-keyint_min', '999', '-sc_threshold', '0', '-c:a', 'aac', at('latepic.mp4'));
    ff(...film(640, 360, 30, 30), '-vf', `${number(640, 360)},select='if(lt(n,750),not(mod(n,6)),1)'`, '-fps_mode', 'vfr', ...x264, '-g', '60', '-preset', 'veryfast', at('calm.mp4'));
    for (let k = 0; k < 6; k++) ff('-f', 'lavfi', '-i', `testsrc=s=512x512:r=20:d=2`, '-vf', `hue=h=${k * 60}`, '-c:v', 'apng', '-plays', '0', '-f', 'apng', at(`sticker${k}.png`));
  }
}
/** Files that do not say which colours they use: a small one, as messengers send them on, and one for the web. */
export function untold(dir) {
  const at = (n) => join(dir, n);
  if (!existsSync(at('small.webm'))) {
    ff('-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', at('small.mp4'));
    ff('-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=1', '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8', '-pix_fmt', 'yuv420p', at('small.webm'));
  }
}
/**
 * A film with more light than a screen shows (HLG, 10 bits), stored as the front camera of a phone does it: lying on its side, and to be seen in a mirror. Under a black edge it has four
 * upright bars: white paper, the red of ordinary screens, middle grey, and the brightest light there is (tools/hdr-clip.mjs). `dawn.mp4`: a grey that gets lighter with every picture.
 */
export function bright(dir) {
  const at = (n) => join(dir, n), says = 'setparams=range=tv:color_primaries=bt2020:color_trc=arib-std-b67:colorspace=bt2020nc'; // as options for the file newer versions of FFmpeg forget them
  const bars = (l, w) => l.reduceRight((rest, v, i) => (i === l.length - 1 ? `${v}` : `if(lt(X,${(i + 1) * w}),${v},${rest})`), '');
  if (!existsSync(at('bright.mp4'))) {
    ff('-f', 'lavfi', '-i', `color=black:s=640x360:r=30:d=1.2,format=yuv420p10le,geq=lum='if(lt(Y,90),64,${bars([722, 393, 476, 940], 160)})':cb='if(lt(Y,45),512,${bars([512, 400, 512, 512], 80)})':cr='if(lt(Y,45),512,${bars([512, 709, 512, 512], 80)})',transpose=1,hflip,${says}`,
      '-c:v', 'libvpx-vp9', '-profile:v', '2', '-crf', '8', '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '6', '-pix_fmt', 'yuv420p10le', at('bright-flat.mp4'));
    ff('-display_rotation', '-90', '-display_hflip', '-i', at('bright-flat.mp4'), '-c', 'copy', at('bright.mp4'));
  }
  if (!existsSync(at('dawn.mp4'))) ff('-f', 'lavfi', '-i', `color=black:s=320x180:r=30:d=1.2,format=yuv420p10le,geq=lum='180+N*14':cb=512:cr=512,${says}`, '-c:v', 'libvpx-vp9', '-profile:v', '2', '-crf', '8', '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '6', '-pix_fmt', 'yuv420p10le', at('dawn.mp4'));
}
/** The frame counter as a file that is hard to search through: filmed sideways, and with a single picture that can be jumped to. */
export function heavy(dir) {
  const at = (n) => join(dir, n);
  if (!existsSync(at('heavy.mov'))) {
    ff('-i', at('count.mp4'), '-vf', 'transpose=2', '-c:v', 'libx264', '-g', '999', '-keyint_min', '999', '-sc_threshold', '0', '-bf', '2', '-pix_fmt', 'yuv420p', '-c:a', 'copy', at('heavy-flat.mp4'));
    ff('-display_rotation', '-90', '-i', at('heavy-flat.mp4'), '-c', 'copy', at('heavy.mov'));
  }
}
export const probe = (file, ...a) => execFileSync('ffprobe', ['-v', 'error', '-of', 'json', ...a, file]).toString();
/** What the background removal uses. */
export const NETS = ['net', 'gpu', 'cpu'].map((n) => `src/engine/cut/${n}.ts`);
/** Frame `n` of a file as raw RGB. */
export const rgb = (file, t, w, h) => execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', `scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 });
export const pcm = (file, sr = 48000) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 1e9 }); return new Float32Array(b.buffer, b.byteOffset, b.length / 4); };

let failed = 0;
export function check(ok, what, extra = '') { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${extra !== '' ? '  ' + extra : ''}`); if (!ok) failed++; }
export const finish = () => { console.log(failed ? `${failed} check(s) failed` : 'all checks passed'); process.exit(failed ? 1 : 0); };
