/** Colour looks. Every one is a recipe for the grading engine, so strength is adjustable and nothing is downloaded. */
import type { FilterDef } from './types';
import type { Recipe } from '@/engine/color/lut';

const out: FilterDef[] = [];
let cat = '';
const f = (id: string, name: string, ml: string, r: Recipe) => out.push({ id, name, ml, cat, r });

cat = 'natural';
f('clear', 'Clear', 'തെളിമ', { con: 12, vib: 22, wh: 10, bl: -6, clar: 14 });
f('fresh', 'Fresh', 'ഫ്രഷ്', { exp: 8, vib: 28, temp: -6, sh: 14, hsl: { green: [-6, 12, 6] } });
f('daylight', 'Daylight', 'പകൽവെളിച്ചം', { exp: 12, con: 8, temp: 6, vib: 16, hi: -14 });
f('vivid', 'Vivid', 'വർണ്ണശബളം', { con: 18, sat: 22, vib: 24, clar: 10 });
f('soft', 'Soft light', 'മൃദുവെളിച്ചം', { con: -14, sh: 22, hi: -16, vib: 10, glow: 12 });
f('crisp', 'Crisp', 'ക്രിസ്പ്', { con: 16, sharp: 26, clar: 22, wh: 12 });
f('morning', 'Morning', 'പ്രഭാതം', { exp: 10, temp: 14, fade: 10, split: { hi: ['#ffd9a0', 0.16], sh: ['#7aa0c8', 0.1] } });
f('monsoon', 'Monsoon', 'മഴക്കാലം', { con: 10, sat: -12, temp: -14, tint: -4, hsl: { green: [8, 22, -8] }, split: { sh: ['#2d5560', 0.2] }, clar: 14 });

cat = 'kerala';
f('backwater', 'Backwater', 'കായൽ', { con: 10, vib: 20, hsl: { green: [6, 24, -4], aqua: [0, 26, 0] }, split: { sh: ['#0d5a58', 0.22], hi: ['#ffe2ac', 0.14] } });
f('kasavu', 'Kasavu gold', 'കസവ്', { exp: 8, con: 8, temp: 12, hsl: { yellow: [-10, 24, 6], orange: [4, 12, 4] }, split: { hi: ['#ffd27a', 0.22], sh: ['#5c3d1c', 0.12] } });
f('tharavadu', 'Tharavadu', 'തറവാട്', { con: 14, temp: 16, sat: -8, fade: 12, split: { sh: ['#4a2c18', 0.3], hi: ['#f3cf94', 0.2] }, grain: 10 });
f('teahills', 'Tea hills', 'തേയിലക്കുന്ന്', { exp: 6, vib: 14, temp: -8, hsl: { green: [-14, 26, 8], yellow: [16, 10, 4] }, sh: 14 });
f('theyyam', 'Theyyam', 'തെയ്യം', { con: 26, vib: 10, temp: 14, bl: -16, hsl: { red: [-4, 34, -4], orange: [-12, 24, 0], blue: [0, -30, -10] }, vig: 26 });
f('chandrika', 'Moonlight', 'നിലാവ്', { exp: -14, con: 12, temp: -30, sat: -18, split: { sh: ['#122a5c', 0.42], hi: ['#a9c6ff', 0.2] }, glow: 14 });
f('sandhya', 'Dusk', 'സന്ധ്യ', { con: 12, temp: 20, split: { sh: ['#5a2a6e', 0.34], hi: ['#ffb070', 0.3] }, vib: 14 });
f('sadya', 'Banana leaf', 'വാഴയില', { exp: 8, vib: 24, hsl: { green: [-4, 26, 2], yellow: [-4, 18, 4], red: [0, 16, 0] }, clar: 12 });
f('beach', 'Kovalam', 'കോവളം', { exp: 10, temp: 6, vib: 18, hsl: { aqua: [-8, 30, 8], blue: [-14, 20, 6] }, split: { hi: ['#ffeec8', 0.14] } });
f('pooram', 'Pooram night', 'പൂരം', { con: 22, vib: 20, bl: -10, split: { sh: ['#101a44', 0.3], hi: ['#ffbf5e', 0.3] }, glow: 20 });

cat = 'portrait';
f('glowskin', 'Glow', 'തിളക്കം', { exp: 10, con: -8, sh: 16, hsl: { orange: [2, -8, 16], red: [6, -10, 8] }, glow: 14 });
f('peach', 'Peach', 'പീച്ച്', { exp: 8, temp: 8, tint: 6, hsl: { orange: [-6, 6, 10] }, split: { hi: ['#ffc9b0', 0.18] }, fade: 6 });
f('porcelain', 'Porcelain', 'പോർസലൈൻ', { exp: 14, con: -4, sat: -12, hsl: { orange: [4, -16, 20] }, temp: -6 });
f('honey', 'Honey', 'തേൻ', { temp: 20, con: 8, hsl: { orange: [2, 14, 6], yellow: [-14, 6, 0] }, split: { sh: ['#5b3416', 0.18] } });
f('blush', 'Blush', 'ബ്ലഷ്', { exp: 8, tint: 12, hsl: { red: [-6, 10, 8], magenta: [0, 14, 6] }, fade: 8, split: { hi: ['#ffd5dd', 0.14] } });
f('bronze', 'Bronze', 'വെങ്കലം', { con: 16, temp: 18, sat: -6, hsl: { orange: [-4, 22, -8] }, clar: 14, split: { sh: ['#3a2010', 0.24] } });
f('studio', 'Studio', 'സ്റ്റുഡിയോ', { con: 14, wh: 14, bl: -8, vib: 8, clar: 8, sharp: 14 });
f('bridal', 'Bridal', 'വധു', { exp: 12, con: -4, temp: 8, hsl: { red: [0, 22, 0], yellow: [-8, 20, 6] }, glow: 22, split: { hi: ['#fff0d2', 0.18] } });

cat = 'cinema';
f('tealorange', 'Teal & orange', 'ടീൽ ഓറഞ്ച്', { con: 16, split: { sh: ['#00525e', 0.46], hi: ['#ffab6a', 0.32] }, hsl: { orange: [0, 16, 2], blue: [-26, 0, -6], green: [24, -20, -6] } });
f('block', 'Blockbuster', 'ബ്ലോക്ക്ബസ്റ്റർ', { con: 26, sat: -8, bl: -8, clar: 18, split: { sh: ['#0a4250', 0.5], hi: ['#ffc07c', 0.34] }, vig: 20 });
f('noirblue', 'Night drive', 'രാത്രിയാത്ര', { exp: -8, con: 20, temp: -20, split: { sh: ['#06264e', 0.55], hi: ['#8fd4ff', 0.2] }, hsl: { red: [0, 24, 0] } });
f('desert', 'Desert', 'മരുഭൂമി', { con: 14, temp: 24, sat: -10, hsl: { blue: [-20, -30, -4], yellow: [-12, 10, 0] }, split: { sh: ['#5e4020', 0.3] } });
f('drama', 'Drama', 'ഡ്രാമ', { con: 32, sat: -26, clar: 34, bl: -10, vig: 28 });
f('bleach', 'Bleach', 'ബ്ലീച്ച്', { con: 38, sat: -48, wh: 10, clar: 16 });
f('greenroom', 'Green code', 'പച്ച കോഡ്', { con: 20, sat: -16, split: { sh: ['#0a3a18', 0.5], mid: ['#3b8a4a', 0.2], hi: ['#d8ffcf', 0.18] } });
f('romance', 'Romance', 'പ്രണയം', { exp: 6, con: -6, temp: 12, tint: 8, fade: 14, split: { sh: ['#6b2f52', 0.24], hi: ['#ffd3b0', 0.22] }, glow: 16 });
f('thriller', 'Thriller', 'ത്രില്ലർ', { exp: -12, con: 26, sat: -34, temp: -12, split: { sh: ['#0c2a30', 0.42] }, vig: 34, grain: 10 });
f('epic', 'Epic', 'ഇതിഹാസം', { con: 22, clar: 26, vib: 14, split: { sh: ['#1c2c4c', 0.34], hi: ['#ffd08a', 0.26] }, vig: 18 });
f('mollywood', 'New wave', 'ന്യൂ വേവ്', { con: 6, sat: -14, fade: 18, hsl: { green: [16, -14, -6] }, split: { sh: ['#24483f', 0.3], hi: ['#ffe0b0', 0.18] }, grain: 8 });
f('gold70', 'Golden age', 'സുവർണ്ണകാലം', { con: 10, temp: 22, fade: 16, split: { sh: ['#4c2a10', 0.34], hi: ['#ffcf80', 0.32] }, grain: 16, vig: 16 });

cat = 'film';
f('film200', 'Film 200', 'ഫിലിം 200', { con: 10, fade: 12, hsl: { green: [10, -10, 0], blue: [-10, 6, 0] }, split: { sh: ['#22474a', 0.16], hi: ['#ffe6b4', 0.16] }, grain: 14 });
f('film400', 'Film 400', 'ഫിലിം 400', { con: 14, sat: 6, fade: 8, temp: 6, split: { sh: ['#3a3458', 0.16], hi: ['#ffdca8', 0.18] }, grain: 22 });
f('film800', 'Film 800', 'ഫിലിം 800', { con: 18, fade: 14, temp: -6, tint: -6, split: { sh: ['#0f3b46', 0.3], hi: ['#ffc896', 0.22] }, grain: 34, glow: 12 });
f('chrome', 'Chrome', 'ക്രോം', { con: 22, sat: 16, hsl: { red: [-4, 14, -4], blue: [4, 16, -10] }, clar: 8 });
f('negative', 'Pastel neg', 'പാസ്റ്റൽ', { exp: 12, con: -16, sat: -8, fade: 16, hsl: { orange: [2, -4, 8] }, split: { hi: ['#fff1d6', 0.16], sh: ['#6d8fa0', 0.18] } });
f('cross', 'Cross process', 'ക്രോസ്', { con: 26, curves: { r: [[0, 0], [0.3, 0.2], [0.7, 0.86], [1, 1]], g: [[0, 0.02], [0.5, 0.56], [1, 0.96]], b: [[0, 0.18], [1, 0.8]] } });
f('halation', 'Halation', 'ഹാലേഷൻ', { con: 12, glow: 40, split: { hi: ['#ff9a72', 0.24], sh: ['#1c2f4c', 0.2] }, grain: 16 });
f('expired', 'Expired', 'കാലഹരണം', { con: -10, fade: 28, sat: -14, tint: 14, split: { sh: ['#5a4a8a', 0.24], hi: ['#ffe9a0', 0.26] }, grain: 26 });
f('dust', 'Attic', 'അട്ടം', { con: 4, fade: 22, temp: 10, sat: -20, grain: 30, vig: 22 });

cat = 'vintage';
f('v60', 'Sixties', 'അറുപതുകൾ', { con: -4, fade: 26, temp: 18, sat: -14, split: { sh: ['#5a3c50', 0.24], hi: ['#ffe39a', 0.3] }, vig: 20, grain: 12 });
f('v80', 'Eighties', 'എൺപതുകൾ', { con: 14, sat: 18, tint: 12, split: { sh: ['#3a1f6e', 0.32], hi: ['#ffb4c4', 0.22] }, fade: 10 });
f('v90', 'Nineties', 'തൊണ്ണൂറുകൾ', { con: 8, sat: -6, fade: 18, tint: -8, split: { sh: ['#1f4438', 0.24], hi: ['#fff0c4', 0.16] }, grain: 18 });
f('polaroid', 'Instant', 'ഇൻസ്റ്റന്റ്', { exp: 8, con: 6, fade: 24, temp: 10, split: { sh: ['#2f5a6a', 0.3], hi: ['#ffe8bc', 0.24] }, vig: 14 });
f('sepia', 'Sepia', 'സെപ്പിയ', { mono: [0.35, 0.5, 0.15], map: ['#1c0f06', '#a07848', '#fff0d4'], con: 6 });
f('oldphoto', 'Old photo', 'പഴയ ഫോട്ടോ', { mono: [0.4, 0.45, 0.15], map: ['#2c2018', '#a38f72', '#efe2c4'], fade: 14, grain: 30, vig: 30 });
f('postcard', 'Postcard', 'പോസ്റ്റ്കാർഡ്', { con: 10, sat: 10, fade: 16, hsl: { aqua: [-8, 20, 6], red: [6, 14, 4] }, split: { hi: ['#fff0c0', 0.24] } });
f('calendar', 'Calendar art', 'കലണ്ടർ', { con: 16, sat: 34, exp: 6, glow: 16, hsl: { yellow: [-8, 16, 4] } });

cat = 'mood';
f('dreamy', 'Dreamy', 'സ്വപ്നം', { exp: 10, con: -20, glow: 44, fade: 10, tint: 6, split: { hi: ['#ffe0f0', 0.18] } });
f('melancholy', 'Blue hour', 'നീല മണിക്കൂർ', { exp: -6, sat: -18, temp: -26, fade: 14, split: { sh: ['#1e2f66', 0.34] } });
f('cozy', 'Cozy', 'ഊഷ്മളം', { temp: 26, con: -4, sh: 10, fade: 10, split: { sh: ['#4c2614', 0.26] }, glow: 8 });
f('dark', 'Dark mood', 'ഇരുണ്ട', { exp: -22, con: 24, sat: -22, sh: -10, vig: 34 });
f('faded', 'Faded', 'മങ്ങിയ', { con: -18, fade: 38, sat: -16 });
f('hope', 'Hope', 'പ്രതീക്ഷ', { exp: 14, temp: 14, vib: 14, glow: 24, split: { hi: ['#fff0b8', 0.22] } });
f('lonely', 'Lonely', 'ഏകാന്തം', { exp: -8, sat: -40, temp: -14, fade: 16, con: 8, grain: 12 });
f('violet', 'Violet haze', 'വയലറ്റ്', { con: 6, split: { sh: ['#3d1f7a', 0.5], hi: ['#ffc4e6', 0.26] }, fade: 10 });
f('rose', 'Rose', 'റോസ്', { exp: 6, tint: 18, sat: -4, split: { sh: ['#5e2440', 0.26], hi: ['#ffd0dc', 0.24] } });
f('forest', 'Deep forest', 'കാട്', { exp: -8, con: 14, hsl: { green: [18, 6, -18], yellow: [30, -6, -10] }, split: { sh: ['#0c2e22', 0.4] } });

cat = 'food';
f('tasty', 'Tasty', 'രുചി', { exp: 6, con: 12, temp: 10, vib: 26, hsl: { red: [0, 20, 2], orange: [-4, 22, 4] }, clar: 12 });
f('spicy', 'Spicy', 'എരിവ്', { con: 18, temp: 16, hsl: { red: [-4, 34, 0], orange: [-10, 26, 2], green: [0, 16, -4] }, sharp: 14 });
f('cafe', 'Cafe', 'കഫേ', { con: 8, temp: 14, sat: -14, fade: 16, split: { sh: ['#3b2416', 0.26] } });
f('juicy', 'Juicy', 'ജ്യൂസി', { exp: 10, sat: 26, vib: 20, wh: 12, sharp: 16 });
f('organic', 'Organic', 'ജൈവം', { exp: 8, vib: 12, hsl: { green: [-6, 18, 8] }, temp: 4, fade: 6 });

cat = 'night';
f('neon', 'Neon', 'നിയോൺ', { con: 24, vib: 34, split: { sh: ['#2a0a5e', 0.46], hi: ['#ff8ae2', 0.18] }, glow: 26 });
f('cyber', 'Cyber', 'സൈബർ', { con: 26, hsl: { blue: [-20, 34, 0], magenta: [10, 34, 0], yellow: [40, -20, -10] }, split: { sh: ['#04324e', 0.5], hi: ['#ff7ad0', 0.24] }, glow: 18 });
f('tungsten', 'Tungsten', 'ടങ്സ്റ്റൺ', { con: 14, temp: -34, hsl: { orange: [0, 24, 6] }, split: { sh: ['#0c2450', 0.4] } });
f('clean', 'Clean night', 'തെളിഞ്ഞ രാത്രി', { exp: 14, sh: 24, hi: -24, bl: -10, vib: 12, dehaze: 12 });
f('streetlamp', 'Street lamp', 'തെരുവുവിളക്ക്', { con: 16, temp: 30, split: { sh: ['#101c38', 0.4], hi: ['#ffa040', 0.32] }, glow: 22, vig: 24 });
f('club', 'Club', 'ക്ലബ്', { con: 30, sat: 20, hue: 12, split: { sh: ['#4a004e', 0.5], hi: ['#4af0ff', 0.26] } });

cat = 'mono';
f('bw', 'Black & white', 'കറുപ്പും വെളുപ്പും', { mono: [0.3, 0.59, 0.11], con: 10 });
f('noir', 'Noir', 'നോയർ', { mono: [0.4, 0.5, 0.1], con: 46, bl: -14, vig: 34, grain: 18 });
f('silver', 'Silver', 'വെള്ളി', { mono: [0.3, 0.6, 0.1], con: -4, fade: 18, clar: 26 });
f('ink', 'Ink', 'മഷി', { mono: [0.2, 0.7, 0.1], con: 80, wh: 20, bl: -20 });
f('bwsoft', 'Soft mono', 'മൃദു മോണോ', { mono: [0.5, 0.4, 0.1], con: -18, glow: 24, exp: 8 });
f('selenium', 'Selenium', 'സെലീനിയം', { mono: [0.33, 0.5, 0.17], map: ['#0c0a14', '#7a7488', '#f4f2f6'], con: 14 });
f('cyano', 'Blueprint', 'ബ്ലൂപ്രിന്റ്', { mono: [0.3, 0.6, 0.1], map: ['#04163a', '#3f7bb0', '#f0f8ff'], con: 14 });
f('redroom', 'Darkroom', 'ഡാർക്ക്റൂം', { mono: [0.3, 0.6, 0.1], map: ['#120000', '#a8140c', '#ffd0b8'], con: 14 });
f('keepred', 'Only red', 'ചുവപ്പ് മാത്രം', { hsl: { orange: [0, -82, 0], yellow: [0, -100, 0], green: [0, -100, 0], aqua: [0, -100, 0], blue: [0, -100, 0], purple: [0, -100, 0], magenta: [0, -50, 0], red: [0, 24, 0] }, con: 10 });
f('keepblue', 'Only blue', 'നീല മാത്രം', { hsl: { red: [0, -100, 0], orange: [0, -100, 0], yellow: [0, -100, 0], green: [0, -100, 0], magenta: [0, -100, 0], blue: [0, 24, 0] }, con: 10 });
f('keepgreen', 'Only green', 'പച്ച മാത്രം', { hsl: { red: [0, -100, 0], orange: [0, -100, 0], blue: [0, -100, 0], purple: [0, -100, 0], magenta: [0, -100, 0], green: [0, 24, 0] }, con: 10 });

cat = 'duo';
const duo = (id: string, name: string, ml: string, ...map: string[]) => f(id, name, ml, { map, con: 12 });
duo('d-saffron', 'Saffron', 'കുങ്കുമം', '#2a0a3c', '#e2502e', '#ffe08a');
duo('d-sea', 'Sea', 'കടൽ', '#04203a', '#1b8a94', '#eafff0');
duo('d-plum', 'Plum', 'പ്ലം', '#1a0a2e', '#c23a7a', '#ffd9c8');
duo('d-leaf', 'Leaf', 'ഇല', '#062018', '#3f8f3c', '#f6ffc4');
duo('d-coral', 'Coral', 'പവിഴം', '#12264a', '#ff6a5a', '#fff2d8');
duo('d-mint', 'Mint', 'പുതിന', '#1c1c3c', '#39b89a', '#f4fff2');
duo('d-cocoa', 'Cocoa', 'കൊക്കോ', '#1c0e0a', '#9a5a34', '#ffecd0');
duo('d-pop', 'Pop art', 'പോപ്പ് ആർട്ട്', '#1c1470', '#ff2f6e', '#ffe83a');
duo('d-heat', 'Heat map', 'ഹീറ്റ് മാപ്പ്', '#05003a', '#7a00a0', '#ff3a1c', '#ffd000', '#ffffff');

cat = 'creative';
f('invert', 'Negative', 'നെഗറ്റീവ്', { curves: { m: [[0, 1], [1, 0]] } });
f('solar', 'Solarise', 'സോളാറൈസ്', { curves: { m: [[0, 0], [0.5, 1], [1, 0.1]] } });
f('hueshift', 'Alien', 'അന്യഗ്രഹം', { hue: 50, con: 10, sat: 12 });
f('redsky', 'Infrared', 'ഇൻഫ്രാറെഡ്', { mix: [0.1, 1.1, -0.2, 0.5, 0.2, 0.3, 0.1, 0.2, 0.7], con: 10 });
f('swap', 'Channel swap', 'വർണ്ണമാറ്റം', { mix: [0, 0, 1, 0, 1, 0, 1, 0, 0] });
f('acid', 'Acid', 'ആസിഡ്', { con: 24, sat: 60, hue: -14, curves: { g: [[0, 0], [0.5, 0.62], [1, 1]] } });
f('frost', 'Frost', 'മഞ്ഞ്', { exp: 14, temp: -34, sat: -24, wh: 14, split: { hi: ['#dff2ff', 0.2] }, glow: 14 });
f('ember', 'Ember', 'കനൽ', { exp: -6, con: 22, temp: 30, split: { sh: ['#3c0604', 0.46], hi: ['#ffb84a', 0.32] }, vig: 24 });

export const FILTERS = out;
export const FILTER_CATS: [id: string, en: string, ml: string][] = [
  ['natural', 'Natural', 'സ്വാഭാവികം'], ['kerala', 'Kerala', 'കേരളം'], ['portrait', 'Portrait', 'മുഖം'], ['cinema', 'Cinema', 'സിനിമ'], ['film', 'Film', 'ഫിലിം'],
  ['vintage', 'Vintage', 'പഴമ'], ['mood', 'Mood', 'ഭാവം'], ['food', 'Food', 'ഭക്ഷണം'], ['night', 'Night', 'രാത്രി'], ['mono', 'B&W', 'മോണോ'], ['duo', 'Duotone', 'ഡ്യുവോ'], ['creative', 'Creative', 'ക്രിയേറ്റീവ്'],
];
