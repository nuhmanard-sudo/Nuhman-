/** Stickers, drawn in code. Box: 100 high, 100 * ar wide, centred on 0,0. `t` is seconds since the sticker appeared. */
import type { StickerDef } from './types';

const out: StickerDef[] = [];
let cat = '';
const k = (id: string, name: string, ml: string, draw: StickerDef['draw'], o: Partial<StickerDef> = {}) => out.push({ id, name, ml, cat, draw, ...o });

cat = 'emoji';
k('emoji', 'Emoji', 'ഇമോജി', (c, _t, o) => { c.font = '78px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(o.text || '😍', 0, 4); }, { text: '😍' });

export const STICKERS = out;
export const STICKER_CATS: [id: string, en: string, ml: string][] = [['emoji', 'Emoji', 'ഇമോജി']];
