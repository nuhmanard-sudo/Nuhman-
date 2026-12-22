/**
 * The sound effects made in code, from noise, tones and filters. Each file in ./sfx holds a few related groups.
 * The recorded ones are listed in ./recorded.gen.ts and share the categories below.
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
  ['whoosh', 'Whoosh & swish', 'വൂഷ്'],
  ['transition', 'Transition', 'മാറ്റം'],
  ['impact', 'Impact', 'ഇടി'],
  ['riser', 'Risers & drops', 'കയറ്റവും ഇറക്കവും'],
  ['glitch', 'Glitch & digital', 'ഗ്ലിച്ചും ഡിജിറ്റലും'],
  ['logo', 'Logo & reveal', 'ലോഗോ'],
  ['pop', 'Pops & bubbles', 'പോപ്പും കുമിളയും'],
  ['ui', 'Clicks & taps', 'ക്ലിക്കും തട്ടും'],
  ['alert', 'Alerts & success', 'അറിയിപ്പും വിജയവും'],
  ['type', 'Typing & writing', 'ടൈപ്പിങ്ങും എഴുത്തും'],
  ['phone', 'Phone & camera', 'ഫോണും ക്യാമറയും'],
  ['cartoon', 'Cartoon', 'കാർട്ടൂൺ'],
  ['comedy', 'Comedy', 'തമാശ'],
  ['body', 'People & body', 'ആളുകളും ശരീരവും'],
  ['crowd', 'Crowd', 'ആൾക്കൂട്ടം'],
  ['animals', 'Animals & birds', 'മൃഗങ്ങളും പക്ഷികളും'],
  ['nature', 'Nature', 'പ്രകൃതി'],
  ['ambience', 'Places', 'സ്ഥലങ്ങൾ'],
  ['vehicles', 'Vehicles', 'വണ്ടികൾ'],
  ['home', 'Doors & home', 'വാതിലും വീടും'],
  ['things', 'Everyday things', 'സാധനങ്ങൾ'],
  ['kitchen', 'Kitchen', 'അടുക്കള'],
  ['tools', 'Tools & metal', 'പണിയായുധങ്ങൾ'],
  ['steps', 'Footsteps', 'കാലൊച്ച'],
  ['fight', 'Fights & blasts', 'പോരാട്ടവും പൊട്ടലും'],
  ['game', 'Video game', 'വീഡിയോ ഗെയിം'],
  ['magic', 'Magic', 'മാജിക്'],
  ['scifi', 'Sci-fi', 'സയൻസ് ഫിക്ഷൻ'],
  ['money', 'Money', 'പണം'],
  ['clock', 'Clock', 'സമയം'],
  ['sports', 'Sports', 'കളിക്കളം'],
  ['drums', 'Drums & percussion', 'ഡ്രംസും താളവും'],
  ['notes', 'Notes & chords', 'സ്വരങ്ങൾ'],
];
/** Effects shown under another category than the group they are made in, which also sets their loudness. */
const SHOWN: Record<string, string> = Object.fromEntries(Object.entries({
  glitch: 'glitch glitch-long stutter static radio',
  logo: 'news-sting',
  pop: 'pop bubble-pop',
  alert: 'notify-1 notify-2 notify-3 notify-veena success error warning msg-sent msg-in like bell-icon ding counter-bell',
  type: 'type-key typewriter typing writing',
  phone: 'shutter shutter-burst phone-buzz phone-ring',
  animals: 'birds frog crow koel vishu-bird rooster owl dog cat cow goat elephant bee mosquito',
  vehicles: 'train train-horn bus auto auto-pass bike car-pass boat cycle-bell double-bell horn air-horn',
  fight: 'punch punch-combo slap explosion sword',
  home: 'door-slam knock',
  steps: 'steps-gravel steps-wood running',
  game: 'power-up level-up',
  things: 'match',
}).flatMap(([cat, ids]) => ids.split(' ').map((id) => [id, cat])));
const order = new Map(SFX_CATS.map(([id], i) => [id, i]));
export const SFX: SfxDef[] = [...HITS, ...KERALA, ...SCREEN, ...FUN, ...WORLD].map((s) => (SHOWN[s.id] ? { ...s, cat: SHOWN[s.id] } : s)).sort((a, b) => (order.get(a.cat) ?? 99) - (order.get(b.cat) ?? 99));
