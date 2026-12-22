/**
 * The sound-effect library. Every effect is made in code from noise, tones and filters, so nothing here is a recording.
 * Each file in ./sfx holds a few related categories.
 */
import type { SfxDef } from './types';
import { FUN } from './sfx/fun';
import { HITS } from './sfx/hits';
import { KERALA } from './sfx/kerala';
import { SCREEN } from './sfx/screen';
import { WORLD } from './sfx/world';

/** [id, English, Malayalam], in the order shown. */
export const SFX_CATS: [id: string, en: string, ml: string][] = [
  ['kerala', 'Kerala', 'കേരളം'],
  ['whoosh', 'Whoosh', 'വൂഷ്'],
  ['impact', 'Impact', 'ഇടി'],
  ['transition', 'Transition', 'മാറ്റം'],
  ['riser', 'Riser', 'കയറ്റം'],
  ['ui', 'Clicks & alerts', 'ക്ലിക്കും അറിയിപ്പും'],
  ['cartoon', 'Cartoon', 'കാർട്ടൂൺ'],
  ['comedy', 'Comedy', 'തമാശ'],
  ['crowd', 'Crowd', 'ആൾക്കൂട്ടം'],
  ['nature', 'Nature', 'പ്രകൃതി'],
  ['ambience', 'Places & vehicles', 'സ്ഥലങ്ങളും വണ്ടികളും'],
  ['kitchen', 'Kitchen', 'അടുക്കള'],
  ['magic', 'Magic', 'മാജിക്'],
  ['scifi', 'Sci-fi', 'സയൻസ് ഫിക്ഷൻ'],
  ['body', 'Body', 'ശരീരം'],
  ['money', 'Money', 'പണം'],
  ['clock', 'Clock', 'സമയം'],
  ['sports', 'Sports', 'കളിക്കളം'],
];
const order = new Map(SFX_CATS.map(([id], i) => [id, i]));
export const SFX: SfxDef[] = [...HITS, ...KERALA, ...SCREEN, ...FUN, ...WORLD].sort((a, b) => (order.get(a.cat) ?? 99) - (order.get(b.cat) ?? 99));
