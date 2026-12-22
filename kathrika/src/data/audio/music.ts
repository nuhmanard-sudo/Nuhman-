/** The built-in music. Every track is made on the device from written notes, loops without a gap and keeps one steady beat from the first sample. */
import type { MusicDef } from './types';
import { KERALA_SONGS } from './music/kerala';
import { WARM_SONGS } from './music/warm';
import { BRIGHT_SONGS } from './music/bright';
import { DANCE_SONGS } from './music/dance';
import { DRAMA_SONGS } from './music/drama';

export const MUSIC_CATS: [id: string, en: string, ml: string][] = [
  ['kerala', 'Kerala', 'കേരളം'],
  ['happy', 'Happy', 'സന്തോഷം'],
  ['festive', 'Festivals & parties', 'ആഘോഷം'],
  ['romantic', 'Romantic', 'പ്രണയം'],
  ['sad', 'Sad', 'സങ്കടം'],
  ['calm', 'Calm', 'ശാന്തം'],
  ['devotional', 'Devotional', 'ഭക്തി'],
  ['lofi', 'Lo-fi', 'ലോ-ഫൈ'],
  ['travel', 'Travel', 'യാത്ര'],
  ['dance', 'Dance & beats', 'ഡാൻസ്'],
  ['cinematic', 'Cinematic', 'സിനിമാറ്റിക്'],
  ['epic', 'Epic', 'വീരം'],
  ['action', 'Action', 'ആക്ഷൻ'],
  ['horror', 'Horror & suspense', 'പേടിയും ഉദ്വേഗവും'],
  ['mystery', 'Mystery', 'നിഗൂഢത'],
  ['funny', 'Funny', 'തമാശ'],
  ['kids', 'Kids', 'കുട്ടികൾ'],
  ['corporate', 'Business, news & quiz', 'ബിസിനസ്സ്, വാർത്ത, ക്വിസ്'],
  // only filled by the online music
  ['classical', 'Classical & piano', 'ക്ലാസിക്കൽ, പിയാനോ'],
  ['jazz', 'Jazz & blues', 'ജാസ്, ബ്ലൂസ്'],
  ['rock', 'Rock', 'റോക്ക്'],
  ['electro', 'Electronic', 'ഇലക്ട്രോണിക്'],
  ['world', 'Around the world', 'ലോകസംഗീതം'],
  ['oldfilm', 'Old films', 'പഴയ സിനിമ'],
  ['sting', 'Short stings', 'ചെറു ഈണങ്ങൾ'],
];
const order = new Map(MUSIC_CATS.map(([id], i) => [id, i]));
export const MUSIC: MusicDef[] = [...KERALA_SONGS, ...WARM_SONGS, ...BRIGHT_SONGS, ...DANCE_SONGS, ...DRAMA_SONGS].sort((a, b) => (order.get(a.cat) ?? 99) - (order.get(b.cat) ?? 99));
