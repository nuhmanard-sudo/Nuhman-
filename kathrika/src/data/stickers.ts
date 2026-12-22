/** Stickers, drawn in code. Box: 100 high, 100 * ar wide, centred on 0,0. `t` is seconds since the sticker appeared. */
import type { StickerDef } from './types';
import arrows from './stickers/arrows';
import celebration from './stickers/celebration';
import food from './stickers/food';
import fun from './stickers/fun';
import greetings from './stickers/greetings';
import kerala from './stickers/kerala';
import { FONTS, INK, Pen } from './stickers/kit';
import labels from './stickers/labels';
import love from './stickers/love';
import malayalam from './stickers/malayalam';
import nature from './stickers/nature';
import shapes from './stickers/shapes';
import slang from './stickers/slang';
import social from './stickers/social';
import speech from './stickers/speech';
import tech from './stickers/tech';
import travel from './stickers/travel';

/** Any emoji, or a few of them, or letters. */
const emoji: StickerDef = {
  id: 'emoji', name: 'Emoji', ml: 'ഇമോജി', cat: 'emoji', text: '😍',
  draw: (c, _t, o) => { const words = /[\p{L}\p{N}]/u.test(o.text); c.save(); c.lineJoin = 'round'; new Pen(c).word(o.text || '😍', { w: 96, h: 94, max: 86, font: 'baloo', fill: '#ffffff', line: words ? INK : undefined, lw: 7 }); c.restore(); },
};

export const STICKERS: StickerDef[] = [emoji, ...malayalam, ...slang, ...greetings, ...kerala, ...arrows, ...shapes, ...speech, ...labels, ...social, ...celebration, ...love, ...fun, ...food, ...travel, ...nature, ...tech];
export const STICKER_CATS: [id: string, en: string, ml: string][] = [
  ['emoji', 'Emoji', 'ഇമോജി'], ['malayalam', 'Malayalam', 'മലയാളം'], ['kerala', 'Kerala', 'കേരളം'], ['arrows', 'Arrows and marks', 'അമ്പടയാളങ്ങൾ'], ['shapes', 'Shapes', 'രൂപങ്ങൾ'],
  ['speech', 'Speech bubbles', 'സംസാര കുമിളകൾ'], ['labels', 'Labels', 'ലേബലുകൾ'], ['social', 'Social', 'സോഷ്യൽ'], ['celebration', 'Celebration', 'ആഘോഷം'], ['love', 'Love', 'പ്രണയം'],
  ['fun', 'Fun', 'തമാശ'], ['food', 'Food', 'ഭക്ഷണം'], ['travel', 'Travel', 'യാത്ര'], ['nature', 'Nature', 'പ്രകൃതി'], ['tech', 'Tech and time', 'ടെക്, സമയം'],
];
/** Every font the stickers are lettered in, as `loadFonts` takes them. */
export const STICKER_FONTS: { id: string; weight: number }[] = Object.entries(FONTS).map(([id, weight]) => ({ id, weight }));
