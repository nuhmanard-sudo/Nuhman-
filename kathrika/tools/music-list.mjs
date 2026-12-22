#!/usr/bin/env node
/**
 * Writes the list of Kevin MacLeod's music (incompetech.com, CC BY 4.0) that the Music tab shows to public/data/incompetech.txt.
 *
 *   pip download --no-deps free-music-library-mcp==0.4.5     (in an empty folder; unpack it there)
 *   node tools/music-list.mjs <that folder>/music_mcp/catalogs/incompetech.json
 */
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname, [from] = process.argv.slice(2);
if (!from) { console.error('node tools/music-list.mjs <incompetech.json>'); process.exit(1); }
const BASE = 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/';
const GENRES = { 2: 'African', 3: 'Blues', 4: 'Classical', 5: 'Contemporary', 6: 'Disco', 7: 'Electronica', 8: 'Funk', 9: 'Holiday', 10: 'Horror', 11: 'Jazz', 12: 'Latin', 13: 'Modern', 15: 'Polka', 16: 'Pop', 18: 'Reggae', 19: 'Rock', 20: 'Silent Film', 21: 'Ska', 22: 'Soundtrack', 23: 'Stings', 25: 'World', 26: 'Pop' };
/** Which groups of the Music tab (MUSIC_CATS) a piece belongs to. `f` asks for one of several moods, `g` for one of several genres. */
const GROUPS = {
  happy: ({ f, g }) => f('Bright Uplifting') && !f('Dark Eerie Unnerving Somber Suspenseful') && !g(9, 10, 20, 23),
  festive: ({ g }) => g(9),
  romantic: ({ f, g, w, x }) => f('Calming Calm Relaxed') && f('Bright Uplifting') && !f('Dark Eerie Unnerving Humorous Bouncy Driving Action Aggressive Intense Grooving') && /piano|guitar|harp|violin|cello|strings|flute/.test(w) && !/kit|drum/.test(w) && !g(9, 23) && x.sec > 50,
  sad: ({ f }) => f('Somber') && !f('Grooving Humorous Bouncy'),
  calm: ({ f }) => f('Calming Calm') || (f('Relaxed') && !f('Grooving Bouncy Dark Driving Intense')),
  lofi: ({ f, g }) => f('Relaxed') && f('Grooving') && g(5, 7, 8, 11, 16, 22, 24, 26),
  dance: ({ f, g }) => (f('Grooving') && g(6, 7, 8, 16, 26)) || g(6),
  cinematic: ({ f, g }) => g(22) && !f('Humorous Bouncy'),
  epic: ({ f }) => f('Epic'),
  action: ({ f }) => f('Action Aggressive') || (f('Driving') && f('Intense')),
  horror: ({ f, g }) => g(10) || f('Eerie Unnerving'),
  mystery: ({ f }) => f('Mysterious Mystical Suspenseful'),
  funny: ({ f }) => f('Humorous'),
  kids: ({ f }) => f('Bouncy') && f('Bright') && !f('Dark Eerie Unnerving Somber Suspenseful Intense Aggressive Grooving Driving'),
  corporate: ({ f }) => f('Bright Uplifting') && f('Driving Grooving') && !f('Dark Eerie Unnerving Somber Suspenseful Aggressive Humorous Bouncy Epic Action'),
  classical: ({ g, w }) => g(4, 13) || (g(5) && /piano|strings|violin/.test(w)),
  jazz: ({ g }) => g(3, 11),
  rock: ({ g }) => g(19),
  electro: ({ g }) => g(7),
  world: ({ g }) => g(2, 12, 15, 18, 21, 25),
  oldfilm: ({ g }) => g(20),
  sting: ({ g, x }) => g(23) || (x.sec > 0 && x.sec <= 20),
};
/** Pieces that many videos use. They come first in their moods. */
const KNOWN = `Carefree|Monkeys Spinning Monkeys|Sneaky Snitch|Fluffing a Duck|Wallpaper|Life of Riley|Local Forecast - Elevator|Local Forecast|Scheming Weasel (faster version)|Investigations|Cipher|Inspired|Merry Go|Pixel Peeker Polka - faster|Happy Boy End Theme|Hidden Agenda|Sneaky Adventure|Quirky Dog|Hyperfun|Itty Bitty 8 Bit|Overworld|Darkest Child|Impact Moderato|Impact Prelude|Volatile Reaction|Thief in the Night|Bossa Antigua|George Street Shuffle|The Builder|Barroom Ballet|Comic Plodding|Run Amok|Wagon Wheel - Electronic|Marty Gots a Plan|Amazing Plan|Spy Glass|Cool Vibes|Backbay Lounge|Deuces|I Knew a Guy|Lobby Time|Airport Lounge|Call to Adventure|Heroic Age|Five Armies|Crusade|Clash Defiant|Achilles|Take a Chance|Rynos Theme|Prelude and Action|The Descent|Movement Proposition|Killers|Echoes of Time v2|All This|Almost in F|Anamalie|At Rest|Easy Lemon|Enchanted Valley|Windswept|Healing|Meditation Impromptu 01|Meditation Impromptu 02|Meditation Impromptu 03|Relaxing Piano Music|Dreamer|Dreamy Flashback|Heartbreaking|Despair and Triumph|Lightless Dawn|Gymnopedie No. 1|Gymnopedie No. 2|Gymnopedie No. 3|Canon in D Major|Danse Macabre|Hall of the Mountain King|Ghost Story|Unseen Horrors|Gathering Darkness|Hitman|Vanishing|Crypto|Decisions|Giant Wyrm|Night of Chaos|Dark Fog|Mesmerize|Morning|Perspectives|Beach Party|Latin Industries|CumbiaNoFrills|Tango de Manzana|Bummin on Tremelo|Ice Flow|Cyborg Ninja|Ouroboros|Blip Stream|Chill Wave|Digital Lemonade|EDM Detection Mode|Funkorama|Funk Game Loop|Cut and Run|Half Mystery|Harmful or Fatal|Fast Talkin|Covert Affair|Faster Does It|Hot Swing|Hep Cats|Maple Leaf Rag|The Entertainer|River Valley Breakdown|Kool Kats|Protofunk|Aces High|Heavy Interlude|Iron Bacon|Metalmania|Brittle Rille|Carpe Diem|Dub Feral|Evening Fall (Harp)|Ethernight Club|Eternal Hope|Eyes Gone Wrong|Fairytale Waltz|Fig Leaf Times Two|Finding the Balance|Folk Round|Frost Waltz|Frozen Star|Galactic Rap|Getting it Done|Glitter Blast|Groove Grove|Guts and Bourbon|Guiton Sketch|Happy Alley|Happy Bee|Happy Happy Game Show|Hustle|Jingle Bells|Jaunty Gumption|Kick Shock|Leopard Print Elevator|Lord of the Land|Magic Forest|Master of the Feast|Midnight Tale|Minima|Mining by Moonlight|Mischief Maker|Mystery Bazaar|New Friendly|New Hero in Town|Newer Wave|Nowhere Land|Open Those Bright Eyes|Our Story Begins|Padanaya Blokov|Parisian|Peppy Pepe|Pinball Spring|Pleasant Porridge|Plucky Daisy|Porch Swing Days - faster|Pump|Raving Energy|Raving Energy (faster)|Reformat|Rising Tide|Rocket Power|Rollin at 5|Shades of Spring|Slow Burn|Smoking Gun|Space Fighter Loop|Spazzmatica Polka|Strength of the Titans|Sunshine|Super Friendly|Take the Lead|Tech Live|Tenebrous Brothers Carnival - Act One|The Cannery|The Complex|The Show Must Be Go|The Snow Queen|There It Is|Thunder Dreams|Ultralounge|Undaunted|Upbeat Forever|Vibe Ace|Vicious|Voxel Revolution|Welcome to HorrorLand|Werq|What You Want|Who Likes to Party|Wholesome|Winner Winner!|With a Creation|Zigzag|Zap Beat`.split('|');

const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').replace(/ {2,}/g, ' ').trim();
const rows = JSON.parse(readFileSync(from, 'utf8')).tracks.map((x) => {
  if (!x.audio_url.startsWith(BASE)) throw new Error(`other folder: ${x.audio_url}`);
  const file = decodeURIComponent(x.audio_url.slice(BASE.length)).replace(/\.mp3$/i, ''), feels = (x.feel ?? '').split(',').map((f) => f.trim()).filter(Boolean), genre = +x.genre || 0;
  const r = { title: clean(x.title), file, sec: Math.round(x.duration || 0), bpm: Math.round(+x.bpm || 0), isrc: clean(x.isrc), day: x.uploaded ?? '', words: clean([x.instruments, ...feels, GENRES[genre]].filter(Boolean).join(', ')).toLowerCase() };
  const about = { x: r, w: clean(x.instruments).toLowerCase(), f: (l) => l.split(' ').some((n) => feels.includes(n)), g: (...l) => l.includes(genre) };
  return { ...r, in: Object.keys(GROUPS).filter((k) => GROUPS[k](about)) };
});
const count = new Map();
for (const r of rows) count.set(r.title, (count.get(r.title) ?? 0) + 1);
// two recordings of one piece are told apart by the name of their file
for (const r of rows) if (count.get(r.title) > 1 && r.file !== r.title) r.title = r.file;
if (new Set(rows.map((r) => r.file)).size !== rows.length) throw new Error('a file is in the list twice');
const rank = new Map(KNOWN.map((n, i) => [n.toLowerCase(), i])), place = (r) => rank.get(r.title.toLowerCase()) ?? 999;
rows.sort((a, b) => place(a) - place(b) || (a.day < b.day ? 1 : a.day > b.day ? -1 : a.title < b.title ? -1 : 1));
const odd = rows.filter((r) => !r.in.length);
for (const r of odd) r.in = ['cinematic'];
writeFileSync(`${root}public/data/incompetech.txt`, `# Music by Kevin MacLeod, https://incompetech.com, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)
# title, file if it is called differently, seconds, beats a minute, groups, ISRC, words to find it by. Written by tools/music-list.mjs.
${rows.map((r) => [r.title, r.file === r.title ? '' : r.file, r.sec || '', r.bpm || '', r.in.join(' '), r.isrc, r.words].join('\t')).join('\n')}
`);
console.log(`${rows.length} pieces. In no group of their own: ${odd.map((r) => r.title).join(', ')}`);
console.log(`Well-known ones that are not there: ${KNOWN.filter((n) => !rows.some((r) => r.title.toLowerCase() === n.toLowerCase())).join(', ') || 'none'}`);
for (const k of Object.keys(GROUPS)) { const l = rows.filter((r) => r.in.includes(k)); console.log(`${k} ${l.length}: ${l.slice(0, 9).map((r) => r.title).join(', ')}`); }
