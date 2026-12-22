/** Ready-made videos with places for the person's own clips. The files below add to one list, in the order the gallery shows them. */
import './templates/festival';
import './templates/reels';
import './templates/wedding';
import './templates/family';
import './templates/greetings';
import './templates/lyrics';
import './templates/travel';
import './templates/business';
import './templates/cinema';
import './templates/info';
import './templates/channel';
import './templates/collage';

export { TEMPLATES, type TemplateDef } from './templates/kit';
export const TEMPLATE_CATS: [id: string, en: string, ml: string][] = [
  ['fest', 'Festivals', 'ഉത്സവങ്ങൾ'], ['reel', 'Reels', 'റീൽസ്'], ['wed', 'Wedding', 'കല്യാണം'], ['fam', 'Birthday & family', 'പിറന്നാൾ, കുടുംബം'], ['greet', 'Greetings & quotes', 'ആശംസകൾ'], ['lyric', 'Lyrics & status', 'പാട്ട്, സ്റ്റാറ്റസ്'],
  ['travel', 'Travel', 'യാത്ര'], ['biz', 'Business', 'ബിസിനസ്'], ['cine', 'Cinema', 'സിനിമ'], ['news', 'News & info', 'വാർത്ത, അറിവ്'], ['tube', 'Channel', 'ചാനൽ'], ['grid', 'Collage', 'കൊളാഷ്'],
];
