/**
 * Makes public/data/trial.mp4, the clip that "Test this phone" works with (src/trial). It lasts 8 seconds and says of itself what it shows:
 * along its top edge 8 fields give the number of the picture, the first field counting 1, the next 2, then 4 (white = yes), below them the opposite, and below
 * those the 8 colours of COLOURS in src/trial/trial.ts. A beep of 40 ms starts with every second.
 * Needs ffmpeg. Run: node tools/trial-clip.mjs
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const COLOURS = ['c53030', '2f855a', '2b6cb0', 'd69e2e', 'c98f6b', '808080', '6b46c1', 'f4f1ea'], SECS = 8, F = `r=30:d=${SECS}`;
/** One of the colours' three parts, chosen by the column. */
const part = (k) => COLOURS.reduceRight((rest, c, i) => `if(eq(X,${i}),${parseInt(c.slice(k * 2, k * 2 + 2), 16)},${rest})`, '0'), beep = '0.5*sin(2*PI*1000*t)*lt(mod(t,1),0.04)';
const row = (y) => `if(eq(Y,2),${part(y)},16+219*mod(floor(N/pow(2,X))+Y,2))`;
execFileSync('ffmpeg', [
  '-v', 'error', '-y',
  '-f', 'lavfi', '-i', `gradients=s=270x480:${F}:c0=0x2b6cb0:c1=0xf6ad55:c2=0x3f7d46:c3=0xc53030:n=4:speed=0.03:seed=7,scale=1080:1920:flags=bicubic:out_color_matrix=bt709,format=yuv420p`,
  '-f', 'lavfi', '-i', `testsrc2=s=480x480:${F},format=yuv420p`,
  '-f', 'lavfi', '-i', `color=black:s=8x3:${F},format=gbrp,geq=r='${row(0)}':g='${row(1)}':b='${row(2)}',scale=1080:240:flags=neighbor:out_color_matrix=bt709:out_range=tv,format=yuv420p`,
  '-f', 'lavfi', '-i', `aevalsrc='${beep}|${beep}':s=48000:d=${SECS}`,
  '-filter_complex', "[0][1]overlay=x='300+280*sin(t*1.7)':y='900+300*cos(t*1.3)':format=yuv420[a];[a][2]overlay=0:0:format=yuv420,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv[v]",
  '-map', '[v]', '-map', '3:a', '-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', '-level', '4.0', '-crf', '32', '-g', '60', '-bf', '2', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k',
  '-movflags', '+faststart', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact', fileURLToPath(new URL('../public/data/trial.mp4', import.meta.url)),
], { stdio: 'inherit' });
