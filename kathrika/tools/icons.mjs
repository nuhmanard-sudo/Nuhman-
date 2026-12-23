#!/usr/bin/env node
/**
 * Draws every app icon and launch picture from the one brand mark below (development aid; the results are committed).
 *   node tools/icons.mjs
 * Writes public/icons/*, the Android icon and launch drawing, and the iOS icon and launch pictures.
 * When the mark changes, change `Logo` in src/ui/icons.tsx too.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { crc32, deflateSync } from 'node:zlib';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = fileURLToPath(new URL('..', import.meta.url));
const NIGHT = '#141415', IVORY = '#f3ece0', RED = '#e5482d';

// The mark, on a field of 48 × 48. Android reads path data more strictly than browsers do: keep the two flags of each arc apart.
const ring = (cy) => `M4.7,${cy} a6.3,6.3 0 1 0 12.6,0 a6.3,6.3 0 1 0 -12.6,0 z`;
const MARK = [
  { fill: IVORY, d: 'M17.5,17.8 L43,32.5 a2.2,2.2 0 0 1 -1.1,4.1 c-1.4,0 -2.8,-0.4 -4,-1.1 L15.3,22.4 z' },
  { fill: RED, d: 'M17.5,30.2 L43,15.5 a2.2,2.2 0 0 0 -1.1,-4.1 c-1.4,0 -2.8,0.4 -4,1.1 L15.3,25.6 z' },
  { stroke: IVORY, d: ring(14.5) },
  { stroke: RED, d: ring(33.5) },
];
const MIDDLE = [23.85, 24], WIDTH = 42.7, LINE = 4.4;

/** The mark in the middle of a square of `size`, `part` of it wide. */
const place = (size, part) => {
  const s = (size * part) / WIDTH;
  return { s: +s.toFixed(4), x: +(size / 2 - MIDDLE[0] * s).toFixed(3), y: +(size / 2 - MIDDLE[1] * s).toFixed(3) };
};
const svg = (size, part, plate) => {
  const { s, x, y } = place(size, part);
  const shapes = MARK.map((m) => (m.fill ? `<path fill="${m.fill}" d="${m.d}"/>` : `<path fill="none" stroke="${m.stroke}" stroke-width="${LINE}" d="${m.d}"/>`)).join('\n    ');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">
  ${plate}
  <g transform="translate(${x} ${y}) scale(${s})">
    ${shapes}
  </g>
</svg>
`;
};
const vector = (size, part, about, one) => {
  const { s, x, y } = place(size, part);
  const shapes = MARK.map((m) => (m.fill
    ? `        <path android:fillColor="${one ?? m.fill}" android:pathData="${m.d}" />`
    : `        <path android:strokeColor="${one ?? m.stroke}" android:strokeWidth="${LINE}" android:pathData="${m.d}" />`)).join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Made by tools/icons.mjs. ${about} -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${size}dp"
    android:height="${size}dp"
    android:viewportWidth="${size}"
    android:viewportHeight="${size}">
    <group
        android:scaleX="${s}"
        android:scaleY="${s}"
        android:translateX="${x}"
        android:translateY="${y}">
${shapes}
    </group>
</vector>
`;
};

const save = (file, data) => {
  const to = join(root, file);
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, data);
  console.log(file, data.length);
};

const browser = await chromium.launch();
const page = await browser.newPage();
const pixels = async (px, source) => Buffer.from(await page.evaluate(async ([px, source]) => {
  const img = new Image();
  img.src = 'data:image/svg+xml,' + encodeURIComponent(source.replace('<svg ', `<svg width="${px}" height="${px}" `));
  await img.decode();
  const c = new OffscreenCanvas(px, px).getContext('2d');
  c.drawImage(img, 0, 0);
  let s = '';
  for (const v of c.getImageData(0, 0, px, px).data) s += String.fromCharCode(v);
  return btoa(s);
}, [px, source]), 'base64');
/** The App Store refuses an icon with an alpha channel, and a browser always writes one: so the PNG is put together here. */
const png = async (px, source, opaque) => {
  const from = await pixels(px, source), n = opaque ? 3 : 4, line = px * n + 1, rows = Buffer.alloc(line * px);
  const at = (x, y, i) => (y < 0 ? 0 : from[(y * px + x) * 4 + i]);
  for (let y = 0; y < px; y++) {
    rows[y * line] = 2; // each row is kept as its difference from the one above
    for (let x = 0; x < px; x++) for (let i = 0; i < n; i++) rows[y * line + 1 + x * n + i] = at(x, y, i) - at(x, y - 1, i);
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, opaque ? 2 : 6, 0, 0, 0]);
  head.writeUInt32BE(px, 0);
  head.writeUInt32BE(px, 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('sRGB', Buffer.from([0])), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
};

const full = `<rect width="512" height="512" fill="${NIGHT}"/>`, round = `<rect width="512" height="512" rx="112" fill="${NIGHT}"/>`;
const badge = svg(512, 0.72, round), square = svg(512, 0.66, full);

save('public/icons/icon.svg', badge);
save('public/icons/icon-192.png', await png(192, badge));
save('public/icons/icon-512.png', await png(512, badge));
save('public/icons/icon-180.png', await png(180, square, true));
// Android may cut this one to any shape: the mark stays inside the middle circle that is always kept (80 % of the width).
save('public/icons/maskable-512.png', await png(512, square, true));

const drawable = 'android/app/src/main/res/drawable';
save(`${drawable}/ic_launcher_foreground.xml`, vector(108, 0.45, 'The launcher shows the middle 72 of these 108; its themed icon and the launch screen use this drawing too.'));
save(`${drawable}/ic_message.xml`, vector(24, 0.92, 'For the messages about an export. Android only looks at its shape and colours it itself.', '#ffffff'));

const ios = 'ios/App/App/Assets.xcassets';
save(`${ios}/AppIcon.appiconset/AppIcon-512@2x.png`, await png(1024, square, true));
for (const [n, name] of [[1, 'splash.png'], [2, 'splash@2x.png'], [3, 'splash@3x.png']]) save(`${ios}/Splash.imageset/${name}`, await png(160 * n, svg(160, 0.82, '')));

await browser.close();
