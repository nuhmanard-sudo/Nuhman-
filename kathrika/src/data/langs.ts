/** Languages whose fonts can be added beside Malayalam, English and Arabic. */
import type { ScriptId } from '@/engine/text/scripts';

export interface Lang {
  id: string; en: string; ml: string;
  /** Its name as its speakers write it. */
  own: string;
  /** What a font has to be able to write. */
  need: ScriptId;
  /** A greeting, to show the fonts with. */
  say: string;
}
export type Region = 'in' | 'me' | 'eu' | 'as';
export const REGIONS: [Region, string, string][] = [['in', 'India and its neighbours', 'ഇന്ത്യയും അയൽരാജ്യങ്ങളും'], ['me', 'Middle East', 'മധ്യപൂർവേഷ്യ'], ['as', 'East Asia and Africa', 'കിഴക്കൻ ഏഷ്യ, ആഫ്രിക്ക'], ['eu', 'Europe', 'യൂറോപ്പ്']];

type Row = [id: string, en: string, ml: string, own: string, need: ScriptId, say: string];
const list = (rows: Row[]): Lang[] => rows.map(([id, en, ml, own, need, say]) => ({ id, en, ml, own, need, say }));

/** Always there. */
export const BASE: Lang[] = list([['ml', 'Malayalam', 'മലയാളം', 'മലയാളം', 'ml', 'മലയാളം'], ['en', 'English', 'ഇംഗ്ലീഷ്', 'English', 'latin', ''], ['ar', 'Arabic', 'അറബി', 'العربية', 'ar', 'السلام عليكم']]);

export const LANGS: Record<Region, Lang[]> = {
  in: list([
    ['hi', 'Hindi', 'ഹിന്ദി', 'हिन्दी', 'deva', 'नमस्ते'], ['ta', 'Tamil', 'തമിഴ്', 'தமிழ்', 'taml', 'வணக்கம்'], ['kn', 'Kannada', 'കന്നഡ', 'ಕನ್ನಡ', 'knda', 'ನಮಸ್ಕಾರ'], ['te', 'Telugu', 'തെലുങ്ക്', 'తెలుగు', 'telu', 'నమస్కారం'],
    ['ur', 'Urdu', 'ഉറുദു', 'اردو', 'urd', 'خوش آمدید'], ['bn', 'Bengali', 'ബംഗാളി', 'বাংলা', 'beng', 'নমস্কার'], ['mr', 'Marathi', 'മറാഠി', 'मराठी', 'deva', 'नमस्कार'], ['gu', 'Gujarati', 'ഗുജറാത്തി', 'ગુજરાતી', 'gujr', 'નમસ્તે'],
    ['pa', 'Punjabi', 'പഞ്ചാബി', 'ਪੰਜਾਬੀ', 'guru', 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ'], ['pnb', 'Punjabi (Shahmukhi)', 'പഞ്ചാബി (ഷാമുഖി)', 'پنجابی', 'urd', 'جی آیاں نوں'], ['or', 'Odia', 'ഒഡിയ', 'ଓଡ଼ିଆ', 'orya', 'ନମସ୍କାର'], ['as', 'Assamese', 'അസമിയ', 'অসমীয়া', 'beng', 'নমস্কাৰ'],
    ['tcy', 'Tulu', 'തുളു', 'ತುಳು', 'knda', 'ನಮಸ್ಕಾರ'], ['kok', 'Konkani', 'കൊങ്കണി', 'कोंकणी', 'deva', 'देव बरें करूं'], ['sa', 'Sanskrit', 'സംസ്കൃതം', 'संस्कृतम्', 'deva', 'नमो नमः'], ['sd', 'Sindhi', 'സിന്ധി', 'سنڌي', 'snd', 'ڀليڪار'],
    ['ks', 'Kashmiri', 'കശ്മീരി', 'کٲشُر', 'urd', 'السلام علیکم'], ['ne', 'Nepali', 'നേപ്പാളി', 'नेपाली', 'deva', 'नमस्ते'], ['mai', 'Maithili', 'മൈഥിലി', 'मैथिली', 'deva', 'प्रणाम'], ['bho', 'Bhojpuri', 'ഭോജ്പുരി', 'भोजपुरी', 'deva', 'प्रणाम'],
    ['doi', 'Dogri', 'ഡോഗ്രി', 'डोगरी', 'deva', 'नमस्ते'], ['brx', 'Bodo', 'ബോഡോ', 'बड़ो', 'deva', 'बरायबाय'], ['sat', 'Santali', 'സന്താളി', 'ᱥᱟᱱᱛᱟᱲᱤ', 'olck', 'ᱡᱚᱦᱟᱨ'], ['mni', 'Manipuri', 'മണിപ്പൂരി', 'ꯃꯩꯇꯩꯂꯣꯟ', 'mtei', 'ꯈꯨꯔꯨꯝꯖꯔꯤ'],
    ['si', 'Sinhala', 'സിംഹള', 'සිංහල', 'sinh', 'ආයුබෝවන්'], ['dv', 'Dhivehi', 'ദിവെഹി', 'ދިވެހި', 'thaa', 'މަރުޙަބާ'], ['bo', 'Tibetan', 'ടിബറ്റൻ', 'བོད་ཡིག', 'tibt', 'བཀྲ་ཤིས་བདེ་ལེགས'], ['dz', 'Dzongkha', 'സോങ്ക', 'རྫོང་ཁ', 'tibt', 'བཀྲ་ཤིས་བདེ་ལེགས'],
  ]),
  me: list([
    ['fa', 'Persian', 'പേർഷ്യൻ', 'فارسی', 'fas', 'خوش آمدید'], ['tr', 'Turkish', 'ടർക്കിഷ്', 'Türkçe', 'latx', 'Hoş geldiniz'], ['he', 'Hebrew', 'ഹീബ്രു', 'עברית', 'hebr', 'שלום לכולם'], ['ps', 'Pashto', 'പഷ്തോ', 'پښتو', 'pus', 'ښه راغلاست'],
    ['ckb', 'Kurdish (Sorani)', 'കുർദിഷ് (സൊറാനി)', 'کوردی', 'ckb', 'بەخێربێن'], ['ku', 'Kurdish (Kurmanji)', 'കുർദിഷ് (കുർമാൻജി)', 'Kurdî', 'latx', 'Bi xêr hatî'], ['syr', 'Syriac', 'സുറിയാനി', 'ܣܘܪܝܝܐ', 'syrc', 'ܫܠܡܐ'], ['az', 'Azerbaijani', 'അസർബൈജാനി', 'Azərbaycan', 'aze', 'Xoş gəldiniz'],
    ['hy', 'Armenian', 'അർമേനിയൻ', 'Հայերեն', 'armn', 'Բարև ձեզ'], ['ka', 'Georgian', 'ജോർജിയൻ', 'ქართული', 'geor', 'გამარჯობა'],
  ]),
  as: list([
    ['zh', 'Chinese (Simplified)', 'ചൈനീസ് (ലളിതം)', '简体中文', 'hans', '你好世界'], ['zh-Hant', 'Chinese (Traditional)', 'ചൈനീസ് (പരമ്പരാഗതം)', '繁體中文', 'hant', '你好世界'], ['ja', 'Japanese', 'ജാപ്പനീസ്', '日本語', 'jpan', 'こんにちは'], ['ko', 'Korean', 'കൊറിയൻ', '한국어', 'kore', '안녕하세요'],
    ['id', 'Indonesian', 'ഇന്തോനേഷ്യൻ', 'Bahasa Indonesia', 'latin', 'Selamat datang'], ['ms', 'Malay', 'മലായ്', 'Bahasa Melayu', 'latin', 'Selamat datang'], ['th', 'Thai', 'തായ്', 'ไทย', 'thai', 'สวัสดี'], ['vi', 'Vietnamese', 'വിയറ്റ്നാമീസ്', 'Tiếng Việt', 'viet', 'Xin chào bạn'],
    ['fil', 'Filipino', 'ഫിലിപ്പിനോ', 'Filipino', 'west', 'Kumusta ka'], ['my', 'Burmese', 'ബർമീസ്', 'မြန်မာ', 'mymr', 'မင်္ဂလာပါ'], ['km', 'Khmer', 'ഖമർ', 'ខ្មែរ', 'khmr', 'សួស្តី'], ['lo', 'Lao', 'ലാവോ', 'ລາວ', 'laoo', 'ສະບາຍດີ'],
    ['kk', 'Kazakh', 'കസാഖ്', 'Қазақша', 'cyrx', 'Қош келдіңіз'], ['uz', 'Uzbek', 'ഉസ്ബെക്', 'Oʻzbekcha', 'latin', 'Xush kelibsiz'], ['mn', 'Mongolian', 'മംഗോളിയൻ', 'Монгол', 'cyrx', 'Сайн байна уу'], ['sw', 'Swahili', 'സ്വാഹിലി', 'Kiswahili', 'latin', 'Karibu sana'],
    ['am', 'Amharic', 'അംഹാരിക്', 'አማርኛ', 'ethi', 'ሰላም ለሁሉም'], ['ti', 'Tigrinya', 'ടിഗ്രിന്യ', 'ትግርኛ', 'ethi', 'ሰላም'], ['so', 'Somali', 'സൊമാലി', 'Soomaali', 'latin', 'Soo dhawoow'], ['ber', 'Tamazight', 'തമസിഗ്ത്', 'ⵜⴰⵎⴰⵣⵉⵖⵜ', 'tfng', 'ⴰⵣⵓⵍ'], ['af', 'Afrikaans', 'ആഫ്രിക്കാൻസ്', 'Afrikaans', 'west', 'Môre almal'],
  ]),
  eu: list([
    ['fr', 'French', 'ഫ്രഞ്ച്', 'Français', 'west', 'Bonne fête'], ['de', 'German', 'ജർമൻ', 'Deutsch', 'west', 'Schöne Grüße'], ['es', 'Spanish', 'സ്പാനിഷ്', 'Español', 'west', '¡Buenos días!'], ['pt', 'Portuguese', 'പോർച്ചുഗീസ്', 'Português', 'west', 'Olá, irmãos'],
    ['it', 'Italian', 'ഇറ്റാലിയൻ', 'Italiano', 'west', 'Perché no?'], ['ru', 'Russian', 'റഷ്യൻ', 'Русский', 'cyrl', 'Привет, мир'], ['uk', 'Ukrainian', 'യുക്രേനിയൻ', 'Українська', 'ukr', 'Привіт, світе'], ['pl', 'Polish', 'പോളിഷ്', 'Polski', 'latx', 'Cześć, świecie'],
    ['nl', 'Dutch', 'ഡച്ച്', 'Nederlands', 'west', 'Goedendag'], ['el', 'Greek', 'ഗ്രീക്ക്', 'Ελληνικά', 'grek', 'Καλημέρα'], ['sv', 'Swedish', 'സ്വീഡിഷ്', 'Svenska', 'west', 'Välkommen'], ['no', 'Norwegian', 'നോർവീജിയൻ', 'Norsk', 'west', 'Så hyggelig'],
    ['da', 'Danish', 'ഡാനിഷ്', 'Dansk', 'west', 'Tillykke på dagen'], ['fi', 'Finnish', 'ഫിന്നിഷ്', 'Suomi', 'west', 'Hyvää päivää'], ['is', 'Icelandic', 'ഐസ്‌ലാൻഡിക്', 'Íslenska', 'west', 'Góðan daginn'], ['ga', 'Irish', 'ഐറിഷ്', 'Gaeilge', 'west', 'Fáilte'],
    ['cs', 'Czech', 'ചെക്ക്', 'Čeština', 'latx', 'Dobrý večer'], ['sk', 'Slovak', 'സ്ലൊവാക്', 'Slovenčina', 'latx', 'Dobrý deň'], ['hu', 'Hungarian', 'ഹംഗേറിയൻ', 'Magyar', 'latx', 'Jó reggelt'], ['ro', 'Romanian', 'റൊമാനിയൻ', 'Română', 'latx', 'Bună ziua'],
    ['bg', 'Bulgarian', 'ബൾഗേറിയൻ', 'Български', 'cyrl', 'Здравейте'], ['sr', 'Serbian', 'സെർബിയൻ', 'Српски', 'srb', 'Здраво свима'], ['hr', 'Croatian', 'ക്രൊയേഷ്യൻ', 'Hrvatski', 'latx', 'Čestitke'], ['sl', 'Slovenian', 'സ്ലൊവേനിയൻ', 'Slovenščina', 'latx', 'Dobrodošli'],
    ['sq', 'Albanian', 'അൽബേനിയൻ', 'Shqip', 'west', 'Përshëndetje'], ['lt', 'Lithuanian', 'ലിത്വാനിയൻ', 'Lietuvių', 'latx', 'Sveiki atvykę'], ['lv', 'Latvian', 'ലാത്വിയൻ', 'Latviešu', 'latx', 'Laipni lūdzam'], ['et', 'Estonian', 'എസ്റ്റോണിയൻ', 'Eesti', 'latx', 'Tere tulemast'],
  ]),
};
export const EVERY_LANG: Lang[] = [...BASE, ...Object.values(LANGS).flat()];
