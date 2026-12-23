#!/usr/bin/env node
/**
 * Writes the licences of everything in the app that others made (fonts have their own file) to public/licenses.txt. The app shows it under Settings.
 * Also copies the engine that comes with TensorFlow.js to public/nets. Run after changing packages: node tools/licenses.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname, mod = (p) => join(root, 'node_modules', p), text = (f) => readFileSync(f, 'utf8').replaceAll('\r\n', '\n').trim(), version = (p) => JSON.parse(readFileSync(join(mod(p), 'package.json'), 'utf8')).version;
const MIT = (who) => text(join(mod('preact'), 'LICENSE')).replace(/^Copyright .*$/m, `Copyright (c) ${who}`);
const pack = (p, name, url, what) => ({ name: `${name} ${version(p)}`, url, what, body: text(join(mod(p), 'LICENSE')) });
const list = [
  pack('mediabunny', 'Mediabunny', 'https://github.com/Vanilagy/mediabunny', 'Reads and writes video and sound files. Used unchanged; its source code is at the address above.'),
  { name: `FFmpeg (AAC encoder, inside @mediabunny/aac-encoder ${version('@mediabunny/aac-encoder')})`, url: 'https://github.com/FFmpeg/FFmpeg/commit/60a2818f76dcd1fee3155b1791304af104a0fc1b', what: 'Makes the sound of a video on phones that have no encoder of their own. Used unchanged, in a file of its own. How to build it from the source code: https://github.com/Vanilagy/mediabunny/tree/main/packages/aac-encoder', body: text(join(mod('@mediabunny/aac-encoder'), 'licenses/ffmpeg/COPYING.LGPLv2.1')) },
  pack('preact', 'Preact', 'https://github.com/preactjs/preact', 'Draws the screens.'),
  pack('@preact/signals', 'Preact Signals', 'https://github.com/preactjs/signals', 'Keeps the screens up to date.'),
  pack('fflate', 'fflate', 'https://github.com/101arrowz/fflate', 'Packs and opens zip files.'),
  pack('@capacitor/core', 'Capacitor', 'https://github.com/ionic-team/capacitor', 'Turns the web page into the Android and the iPhone app.'),
  { name: 'Kalkandam', url: 'https://github.com/Dexters-Hub/kalkandam', what: 'Its letter tables for FML fonts helped to check the ones used here, and its word list is the base of the one used here.', body: MIT('2024-2026 Alwin John (Dexters-Hub)') },
  { name: 'ml-ascii-fontmaps', url: 'https://github.com/indic-archive/ml-ascii-fontmaps', what: 'Letter tables for ML-TT fonts, used to check the ones used here.', body: 'CC0 1.0 Universal: dedicated to the public domain.\nhttps://creativecommons.org/publicdomain/zero/1.0/' },
  { name: 'Malayalam word list', url: 'https://gitlab.com/smc/corpus', what: 'For typing Malayalam with English letters. Derived from the text corpus of Swathanthra Malayalam Computing: the 45,000 most frequent words, regrouped, a few dozen added.', body: 'Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)\nhttps://creativecommons.org/licenses/by-sa/4.0/' },
  { name: 'earshot 1.0.0', url: 'https://github.com/Leonxlnx/earshot', what: '922 of the recorded sound effects (their ids begin with e-), unchanged. Some are based on recordings that their makers gave to the public domain (CC0).', body: MIT('2026 Leon Lin') },
  { name: 'List of the music on incompetech.com', url: 'https://pypi.org/project/free-music-library-mcp/', what: 'Titles, lengths, moods and addresses of the pieces by Kevin MacLeod that the Music tab offers (public/data/incompetech.txt). The music itself is not part of the app: it is loaded from https://incompetech.com and licensed under CC BY 4.0, https://creativecommons.org/licenses/by/4.0/', body: MIT('2026 Surendran B') },
  { name: 'SFX Kit by Wyzowl 1.0.0', url: 'https://github.com/wyzowl/sfx-kit', what: '320 of the recorded sound effects (their ids begin with w-), packed as MP3.', body: 'CC0 1.0 Universal: dedicated to the public domain.\nhttps://creativecommons.org/publicdomain/zero/1.0/' },
  { name: `TensorFlow.js ${version('@tensorflow/tfjs-core')}`, url: 'https://github.com/tensorflow/tfjs', what: 'Runs the three networks below on the phone. Only the parts they need are included (public/nets/engine.wasm is one of them, unchanged).', body: `Copyright Google LLC. All Rights Reserved.\nLicensed under the Apache License, Version 2.0:\n\n${text(join(root, 'tools/licences/Apache-2.0.txt'))}` },
  { name: 'MediaPipe Selfie Segmentation and MagicTouch', url: 'https://storage.googleapis.com/mediapipe-models/', what: 'Two networks that find people, and whatever is tapped, for cutting them out of photos and videos (public/nets/people.net and tap.net). Changed: put into another file format, the second one with 8-bit numbers.', body: 'Copyright Google LLC\nLicensed under the Apache License, Version 2.0, which is printed above under TensorFlow.js.' },
  { name: 'U2-Net (the small version, U2-Netp)', url: 'https://www.npmjs.com/package/@planby-tech/rmbg-webgpu', what: 'A network that finds what stands out in a picture, for cutting it out (public/nets/thing.net). By Xuebin Qin, Zichen Zhang, Chenyang Huang, Masood Dehghan, Osmar R. Zaiane and Martin Jagersand. Changed: put into another file format with 16-bit numbers.', body: 'Licensed under the Apache License, Version 2.0, which is printed above under TensorFlow.js.' },
  { name: `RNNoise (inside @jitsi/rnnoise-wasm ${version('@jitsi/rnnoise-wasm')})`, url: 'https://gitlab.xiph.org/xiph/rnnoise', what: 'A small network that keeps a voice and takes noise away ("Clean sound"). Used unchanged. The package around it, https://github.com/jitsi/rnnoise-wasm, is licensed under the Apache License, Version 2.0, which is printed above under TensorFlow.js.', body: text(join(root, 'tools/licences/RNNoise.txt')) },
  { name: 'AndroidX libraries (Android app only)', url: 'https://developer.android.com/jetpack/androidx', what: 'Parts of the Android app.', body: 'Copyright The Android Open Source Project\nLicensed under the Apache License, Version 2.0\nhttps://www.apache.org/licenses/LICENSE-2.0' },
];
const line = '='.repeat(78);
writeFileSync(join(root, 'public/licenses.txt'), `What Kathrika is made with, and the licence of each part. The licences of the fonts are in fonts/LICENSES.txt.\n\n${list.map((x) => `${line}\n${x.name}\n${x.url}\n${x.what}\n${line}\n\n${x.body}\n`).join('\n\n')}`);
// the engine for the networks that cut people out has to be of the same version as the package
writeFileSync(join(root, 'public/nets/engine.wasm'), readFileSync(join(mod('@tensorflow/tfjs-backend-wasm'), 'wasm-out/tfjs-backend-wasm-simd.wasm')));
console.log(`${list.length} parts written to public/licenses.txt`);
