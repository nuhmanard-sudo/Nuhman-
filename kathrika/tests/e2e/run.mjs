#!/usr/bin/env node
/**
 * Runs all browser tests side by side, a few at a time, and says which failed. Run: npm run e2e   Only some: npm run e2e -- engine phone:camera
 * LANES=2 runs two at a time and not three: for a machine with few or slow cores, where films take so long beside each other that waits run out.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const here = new URL('.', import.meta.url).pathname;
// long ones first, so that nothing waits alone at the end
const ALL = [['phone:fits', 'phone.mjs', 'fits'], ['phone:light', 'phone.mjs', 'light'], ['tools', 'tools.mjs'], ['engine', 'engine.mjs'], ['smooth', 'smooth.mjs'], ['offline', 'offline.mjs'], ['gone', 'gone.mjs'], ['phone:edit', 'phone.mjs', 'edit'], ['phone:make', 'phone.mjs', 'photo', 'templates', 'given', 'fresh'], ['phone:keep', 'phone.mjs', 'backup', 'camera', 'behind', 'closed', 'full'], ['phone:hands', 'phone.mjs', 'sound', 'touch', 'carry', 'sheets', 'voice'], ['phone:langs', 'phone.mjs', 'langs', 'code', 'online', 'fetched', 'send', 'safari'], ['phone:ads', 'phone.mjs', 'ads'], ['phone:gallery', 'phone.mjs', 'gallery'], ['cutout', 'cutout.mjs'], ['looks', 'looks.mjs'], ['sounds', 'sounds.mjs'], ['odd', 'odd.mjs'], ['phone:trial', 'phone.mjs', 'trial'], ['phone:speech', 'phone.mjs', 'speech'], ['phone:cutout', 'phone.mjs', 'cutout']];
const want = process.argv.slice(2).filter((a) => !a.startsWith('-')), none = [], list = want.length ? want.flatMap((w) => { const m = ALL.filter(([n]) => n === w || n.split(':')[0] === w); if (!m.length && !w.startsWith('phone:')) none.push(w); return m.length ? m : w.startsWith('phone:') ? [[w, 'phone.mjs', w.slice(6)]] : []; }) : ALL;
// one name that is not there stops it all: the others would run alone, and the last line would say that everything passed
if (none.length) { console.log(`There is no ${none.join(' and no ')}. There are: ${ALL.map(([n]) => n).join(', ')}, and phone:<name>`); process.exit(2); }

const one = ([name, file, ...args]) => new Promise((done) => {
  // clips of its own: tests that run at once must not write into each other's files
  const dir = mkdtempSync(join(tmpdir(), 'kathrika-e2e-')), t0 = Date.now(), p = spawn(process.execPath, [join(here, file), ...args], { env: { ...process.env, KATHRIKA_TMP: dir } });
  let out = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; });
  p.on('close', (code, signal) => {
    rmSync(dir, { recursive: true, force: true });
    // a test that was ended from outside, or by Node itself when the memory ran out, has no code at all: it never got to its last check
    const good = (out.match(/^ok /gm) ?? []).length, broke = code !== 0;
    console.log(`${broke ? 'FAIL' : 'ok  '} ${name}: ${good} checks, ${((Date.now() - t0) / 1000).toFixed(0)}s${signal ? `, ended by ${signal}` : ''}`);
    if (broke) console.log(out.split('\n').filter((l) => !/^ok |GL Driver/.test(l)).join('\n').slice(-3000));
    done(broke);
  });
});
const queue = [...list], bad = [], next = async () => { for (let t = queue.shift(); t; t = queue.shift()) if (await one(t)) bad.push(t[0]); };
await Promise.all(Array.from({ length: Math.min(Math.max(1, Math.floor(+process.env.LANES) || 3), list.length) }, next));
console.log(bad.length ? `Failed: ${bad.join(', ')}` : 'All browser tests passed');
process.exit(bad.length ? 1 : 0);
