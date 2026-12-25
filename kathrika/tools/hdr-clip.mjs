#!/usr/bin/env node
/**
 * Makes src/engine/media/hdr.gen.ts: a film of 6 pictures and about 1000 bytes with more light than a screen shows (HLG, 10 bits), once as phones record it (HEVC) and once for browsers
 * without that (VP9). It shows four upright bars whose numbers are known, so that the app can find out what a browser makes of them (src/engine/media/hdr.ts).
 * Needs ffmpeg with libx265 and libvpx. Run: node tools/hdr-clip.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** White paper, the red of ordinary screens, middle grey, and the brightest light there is. */
const BARS = [[0.751, 0.751, 0.751], [0.7, 0.27, 0.14], [0.47, 0.47, 0.47], [1, 1, 1]], W = 256, H = 144, N = 6, KR = 0.2627, KB = 0.0593, wide = W / BARS.length;
const plane = (w, h, of) => { const y = new Uint16Array(w * h); for (let i = 0; i < y.length; i++) y[i] = of(Math.floor(((i % w) / w) * BARS.length)); return Buffer.from(y.buffer); };
const yuv = BARS.map(([r, g, b]) => { const y = KR * r + (1 - KR - KB) * g + KB * b; return [(16 + 219 * y) * 4, (128 + (112 * (b - y)) / (1 - KB)) * 4, (128 + (112 * (r - y)) / (1 - KR)) * 4].map(Math.round); });
const picture = Buffer.concat([plane(W, H, (b) => yuv[b][0]), plane(W / 2, H / 2, (b) => yuv[b][1]), plane(W / 2, H / 2, (b) => yuv[b][2])]);
const says = ['-color_range', 'tv', '-color_primaries', 'bt2020', '-color_trc', 'arib-std-b67', '-colorspace', 'bt2020nc'], dir = mkdtempSync(join(tmpdir(), 'kathrika-hdr-'));
const ways = {
  hevc: ['-c:v', 'libx265', '-preset', 'veryslow', '-crf', '8', '-tag:v', 'hvc1', '-x265-params', 'log-level=error:keyint=6:bframes=0:colorprim=bt2020:transfer=arib-std-b67:colormatrix=bt2020nc:range=limited:info=0:repeat-headers=0'],
  vp9: ['-c:v', 'libvpx-vp9', '-profile:v', '2', '-b:v', '0', '-crf', '4', '-cpu-used', '0', '-lag-in-frames', '0', '-auto-alt-ref', '0'],
};
try {
  const lines = Object.entries(ways).map(([name, way]) => {
    const file = join(dir, `${name}.mp4`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'yuv420p10le', '-s', `${W}x${H}`, '-r', '30', ...says, '-i', '-', ...way, '-pix_fmt', 'yuv420p10le', ...says, '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-movflags', '+faststart', file], { input: Buffer.concat(Array(N).fill(picture)) });
    const back = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'yuv420p10le', '-'], { maxBuffer: 1e8 }), y = new Uint16Array(back.buffer, back.byteOffset, W * H), off = Math.max(...BARS.map((_, b) => Math.abs(y[(H / 2) * W + b * wide + wide / 2] - yuv[b][0])));
    if (back.length !== picture.length * N || off > 4) throw new Error(`${name}: ${back.length} bytes come back, brightness ${off} of 1023 off`);
    const b = readFileSync(file);
    console.log(`${name}: ${b.length} bytes, brightness at most ${off} of 1023 off`);
    return `  ${name}: '${b.toString('base64')}',`;
  });
  writeFileSync(new URL('../src/engine/media/hdr.gen.ts', import.meta.url), `/** A film of four bars with more light than a screen shows, and the numbers in it, from 0 to 1. Written by tools/hdr-clip.mjs. */\nexport const CLIPS = {\n${lines.join('\n')}\n};\nexport const BARS = ${JSON.stringify(BARS)};\n`);
} finally { rmSync(dir, { recursive: true, force: true }); }
