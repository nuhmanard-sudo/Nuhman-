/**
 * English words and names that Malayalam speakers write in Malayalam letters, where the English spelling gives no clue to the sound ("page" is
 * പേജ്). Only those that the decoder would get wrong, or not surely right, in the spelling that is most common in the corpus of the word list.
 */
const table = `
video വീഡിയോ|videos വീഡിയോസ്|audio ഓഡിയോ|photo ഫോട്ടോ|photos ഫോട്ടോസ്|like ലൈക്ക്|likes ലൈക്സ്|share ഷെയർ|subscribe സബ്സ്ക്രൈബ്|comment കമന്റ്|channel ചാനൽ
status സ്റ്റാറ്റസ്|story സ്റ്റോറി|reel റീൽ|reels റീൽസ്|shorts ഷോർട്സ്|viral വൈറൽ|trending ട്രെൻഡിംഗ്|trend ട്രെൻഡ്|troll ട്രോൾ|vlog വ്ലോഗ്|vlogger വ്ലോഗർ
whatsapp വാട്സ്ആപ്പ്|youtube യൂട്യൂബ്|youtuber യൂട്യൂബർ|instagram ഇൻസ്റ്റഗ്രാം|facebook ഫേസ്ബുക്ക്|telegram ടെലിഗ്രാം|google ഗൂഗിൾ|live ലൈവ്|news ന്യൂസ്|views വ്യൂസ്
page പേജ്|follow ഫോളോ|support സപ്പോർട്ട്|message മെസേജ്|click ക്ലിക്ക്|save സേവ്|send സെൻഡ്|join ജോയിൻ|button ബട്ടൺ|link ലിങ്ക്|group ഗ്രൂപ്പ്|admin അഡ്മിൻ|media മീഡിയ
social സോഷ്യൽ|digital ഡിജിറ്റൽ|online ഓൺലൈൻ|app ആപ്പ്|internet ഇന്റർനെറ്റ്|website വെബ്സൈറ്റ്|email ഇമെയിൽ|password പാസ്വേഡ്|download ഡൗൺലോഡ്|update അപ്ഡേറ്റ്
computer കമ്പ്യൂട്ടർ|laptop ലാപ്ടോപ്പ്|phone ഫോൺ|mobile മൊബൈൽ|camera ക്യാമറ|battery ബാറ്ററി|charger ചാർജർ|technology ടെക്നോളജി|system സിസ്റ്റം|machine മെഷീൻ|smart സ്മാർട്ട്|watch വാച്ച്|tv ടിവി
editing എഡിറ്റിംഗ്|edit എഡിറ്റ്|editor എഡിറ്റർ|template ടെംപ്ലേറ്റ്|sticker സ്റ്റിക്കർ|filter ഫിൽട്ടർ|motion മോഷൻ|effect ഇഫക്ട്|effects ഇഫക്ട്സ്|background ബാക്ക്ഗ്രൗണ്ട്|cover കവർ
music മ്യൂസിക്|song സോങ്ങ്|dance ഡാൻസ്|remix റീമിക്സ്|lyrics ലിറിക്സ്|album ആൽബം|sound സൗണ്ട്|singer സിംഗർ|radio റേഡിയോ|record റെക്കോർഡ്|screen സ്ക്രീൻ|light ലൈറ്റ്
movie മൂവി|cinema സിനിമ|film ഫിലിം|films ഫിലിംസ്|trailer ട്രെയിലർ|teaser ടീസർ|poster പോസ്റ്റർ|release റിലീസ്|theatre തിയേറ്റർ|stage സ്റ്റേജ്|show ഷോ|studio സ്റ്റുഡിയോ
shooting ഷൂട്ടിംഗ്|action ആക്ഷൻ|comedy കോമഡി|climax ക്ലൈമാക്സ്|hero ഹീറോ|heroine ഹീറോയിൻ|villain വില്ലൻ|director ഡയറക്ടർ|producer പ്രൊഡ്യൂസർ|production പ്രൊഡക്ഷൻ
productions പ്രൊഡക്ഷൻസ്|entertainment എന്റർടൈൻമെന്റ്|entertainments എന്റർടൈൻമെന്റ്സ്|photography ഫോട്ടോഗ്രഫി|photographer ഫോട്ടോഗ്രാഫർ|videography വീഡിയോഗ്രഫി
cameraman ക്യാമറാമാൻ|episode എപ്പിസോഡ്|part പാർട്ട്|picture പിക്ചർ|pictures പിക്ചേഴ്സ്|dialogue ഡയലോഗ്|review റിവ്യൂ|unboxing അൺബോക്സിംഗ്|tutorial ട്യൂട്ടോറിയൽ|interview ഇന്റർവ്യൂ|fans ഫാൻസ്|star സ്റ്റാർ|mass മാസ്
super സൂപ്പർ|love ലവ്|lover ലവർ|happy ഹാപ്പി|birthday ബർത്ത്ഡേ|good ഗുഡ്|morning മോർണിംഗ്|night നൈറ്റ്|hello ഹലോ|hi ഹായ്|bye ബൈ|ok ഓക്കെ|bro ബ്രോ|boss ബോസ്|please പ്ലീസ്|thanks താങ്ക്സ്|sorry സോറി
welcome വെൽക്കം|congratulations കൺഗ്രാജുലേഷൻസ്|new ന്യൂ|year ഇയർ|best ബെസ്റ്റ്|top ടോപ്പ്|full ഫുൾ|half ഹാഫ്|small സ്മോൾ|nice നൈസ്|cute ക്യൂട്ട്|cool കൂൾ|fresh ഫ്രഷ്|beautiful ബ്യൂട്ടിഫുൾ
easy ഈസി|simple സിമ്പിൾ|funny ഫണ്ണി|level ലെവൽ|special സ്പെഷ്യൽ|real റിയൽ|feel ഫീൽ|mood മൂഡ്|smile സ്മൈൽ|dream ഡ്രീം|heart ഹാർട്ട്|moon മൂൺ|sun സൺ|sky സ്കൈ|angel എയ്ഞ്ചൽ|queen ക്വീൻ|king കിംഗ്|princess പ്രിൻസസ്|life ലൈഫ്|style സ്റ്റൈൽ
friend ഫ്രണ്ട്|friends ഫ്രണ്ട്സ്|family ഫാമിലി|mother മദർ|father ഫാദർ|brother ബ്രദർ|sister സിസ്റ്റർ|uncle അങ്കിൾ|aunty ആന്റി|auntie ആന്റി|baby ബേബി|sir സർ|madam മാഡം|ladies ലേഡീസ്|gents ജെന്റ്സ്|guest ഗസ്റ്റ്
christmas ക്രിസ്മസ്|xmas ക്രിസ്മസ്|merry മെറി|eid ഈദ്|mubarak മുബാറക്|ramadan റമദാൻ|bakrid ബക്രീദ്|allah അല്ലാഹ്|allahu അല്ലാഹു|alhamdulillah അൽഹംദുലില്ലാഹ്|insha ഇൻഷാ|masha മാഷാ
inshallah ഇൻഷാഅല്ലാഹ്|mashallah മാഷാഅല്ലാഹ്|subhanallah സുബ്ഹാനല്ലാഹ്|bismillah ബിസ്മില്ലാഹ്|assalamu അസ്സലാമു|alaikum അലൈക്കും|ameen ആമീൻ|amen ആമേൻ|nanni നന്ദി|sheri ശരി|seri ശരി
wedding വെഡ്ഡിംഗ്|engagement എൻഗേജ്മെന്റ്|reception റിസപ്ഷൻ|anniversary ആനിവേഴ്സറി|mehndi മെഹന്ദി|bride ബ്രൈഡ്|groom ഗ്രൂം|couple കപ്പിൾ|makeup മേക്കപ്പ്|beauty ബ്യൂട്ടി|parlour പാർലർ
offer ഓഫർ|sale സെയിൽ|free ഫ്രീ|discount ഡിസ്കൗണ്ട്|price പ്രൈസ്|rate റേറ്റ്|cash ക്യാഷ്|delivery ഡെലിവറി|booking ബുക്കിംഗ്|call കോൾ|contact കോണ്ടാക്ട്|number നമ്പർ|address അഡ്രസ്സ്
location ലൊക്കേഷൻ|shop ഷോപ്പ്|showroom ഷോറൂം|opening ഓപ്പണിംഗ്|supermarket സൂപ്പർമാർക്കറ്റ്|market മാർക്കറ്റ്|marketing മാർക്കറ്റിംഗ്|business ബിസിനസ്|company കമ്പനി|service സർവീസ്
quality ക്വാളിറ്റി|design ഡിസൈൻ|collection കളക്ഷൻ|fashion ഫാഷൻ|textiles ടെക്സ്റ്റൈൽസ്|dress ഡ്രസ്സ്|saree സാരി|size സൈസ്|color കളർ|colour കളർ|gold ഗോൾഡ്|golden ഗോൾഡൻ|silver സിൽവർ
diamond ഡയമണ്ട്|jewellery ജ്വല്ലറി|furniture ഫർണിച്ചർ|gift ഗിഫ്റ്റ്|coupon കൂപ്പൺ|lottery ലോട്ടറി|bumper ബമ്പർ|prize പ്രൈസ്|winner വിന്നർ|black ബ്ലാക്ക്|white വൈറ്റ്|blue ബ്ലൂ|home ഹോം|kitchen കിച്ചൺ|bedroom ബെഡ്റൂം|garden ഗാർഡൻ|table ടേബിൾ|chair ചെയർ|fridge ഫ്രിഡ്ജ്|water വാട്ടർ
current കറന്റ്|electric ഇലക്ട്രിക്|interior ഇന്റീരിയർ|construction കൺസ്ട്രക്ഷൻ|builders ബിൽഡേഴ്സ്|cement സിമന്റ്|paint പെയിന്റ്|tiles ടൈൽസ്|pump പമ്പ്|motors മോട്ടോഴ്സ്|farm ഫാം
food ഫുഡ്|recipe റെസിപ്പി|taste ടേസ്റ്റ്|tasty ടേസ്റ്റി|hotel ഹോട്ടൽ|restaurant റെസ്റ്റോറന്റ്|bakery ബേക്കറി|breakfast ബ്രേക്ക്ഫാസ്റ്റ്|lunch ലഞ്ച്|dinner ഡിന്നർ|tea ടീ|coffee കോഫി|cake കേക്ക്
juice ജ്യൂസ്|ice ഐസ്|cream ക്രീം|chicken ചിക്കൻ|curry കറി|meencurry മീൻകറി|rice റൈസ്|fry ഫ്രൈ|fried ഫ്രൈഡ്|soup സൂപ്പ്|noodles നൂഡിൽസ്|chocolate ചോക്ലേറ്റ്|pizza പിസ|burger ബർഗർ|mandi മന്തി
travel ട്രാവൽ|travels ട്രാവൽസ്|tour ടൂർ|trip ട്രിപ്പ്|resort റിസോർട്ട്|beach ബീച്ച്|river റിവർ|hill ഹിൽ|hills ഹിൽസ്|view വ്യൂ|bridge ബ്രിഡ്ജ്|island ഐലൻഡ്|temple ടെമ്പിൾ|church ചർച്ച്|museum മ്യൂസിയം|rain റെയിൻ|car കാർ|bus ബസ്|bike ബൈക്ക്|auto ഓട്ടോ|scooter സ്കൂട്ടർ|train ട്രെയിൻ|flight ഫ്ലൈറ്റ്
airport എയർപോർട്ട്|station സ്റ്റേഷൻ|ticket ടിക്കറ്റ്|passport പാസ്പോർട്ട്|license ലൈസൻസ്|driver ഡ്രൈവർ|driving ഡ്രൈവിംഗ്|ride റൈഡ്|rider റൈഡർ|riders റൈഡേഴ്സ്|diesel ഡീസൽ|traffic ട്രാഫിക്|accident ആക്സിഡന്റ്|town ടൗൺ|junction ജങ്ഷൻ|center സെന്റർ|centre സെന്റർ
school സ്കൂൾ|college കോളേജ്|class ക്ലാസ്|teacher ടീച്ചർ|student സ്റ്റുഡന്റ്|students സ്റ്റുഡന്റ്സ്|course കോഴ്സ്|tuition ട്യൂഷൻ|training ട്രെയിനിംഗ്|admission അഡ്മിഷൻ|exam എക്സാം|result റിസൾട്ട്
certificate സർട്ടിഫിക്കറ്റ്|project പ്രോജക്ട്|office ഓഫീസ്|salary സാലറി|bank ബാങ്ക്|account അക്കൗണ്ട്|power പവർ|police പൊലീസ്|doctor ഡോക്ടർ|hospital ഹോസ്പിറ്റൽ|medical മെഡിക്കൽ|medicine മെഡിസിൻ|blood ബ്ലഡ്|emergency എമർജൻസി|fire ഫയർ|force ഫോഴ്സ്|health ഹെൽത്ത്
gym ജിം|diet ഡയറ്റ്|hair ഹെയർ|skin സ്കിൻ|care കെയർ|event ഇവന്റ്|program പ്രോഗ്രാം|programme പ്രോഗ്രാം|camp ക്യാമ്പ്|club ക്ലബ്ബ്|party പാർട്ടി|festival ഫെസ്റ്റിവൽ|time ടൈം|today ടുഡേ|holiday ഹോളിഡേ|vacation വെക്കേഷൻ|weekend വീക്കെൻഡ്|season സീസൺ|summer സമ്മർ
election ഇലക്ഷൻ|minister മിനിസ്റ്റർ|congress കോൺഗ്രസ്|report റിപ്പോർട്ട്|reporter റിപ്പോർട്ടർ|motivation മോട്ടിവേഷൻ|adventure അഡ്വഞ്ചർ|success സക്സസ്
team ടീം|goal ഗോൾ|match മാച്ച്|cup കപ്പ്|league ലീഗ്|final ഫൈനൽ|world വേൾഡ്|cricket ക്രിക്കറ്റ്|football ഫുട്ബോൾ|player പ്ലെയർ|captain ക്യാപ്റ്റൻ|game ഗെയിം|games ഗെയിംസ്|gaming ഗെയിമിംഗ്|challenge ചലഞ്ച്|champion ചാമ്പ്യൻ|champions ചാമ്പ്യൻസ്
tournament ടൂർണമെന്റ്|stadium സ്റ്റേഡിയം|score സ്കോർ|point പോയിന്റ്|points പോയിന്റ്സ്|messi മെസ്സി|neymar നെയ്മർ|dhoni ധോണി
sunday സൺഡേ|monday മൺഡേ|january ജനുവരി|february ഫെബ്രുവരി|march മാർച്ച്|april ഏപ്രിൽ|june ജൂൺ|july ജൂലൈ|august ഓഗസ്റ്റ്|september സെപ്റ്റംബർ|october ഒക്ടോബർ|november നവംബർ|december ഡിസംബർ
india ഇന്ത്യ|indian ഇന്ത്യൻ|delhi ഡൽഹി|bangalore ബാംഗ്ലൂർ|ernakulam എറണാകുളം|shoranur ഷൊർണൂർ|gulf ഗൾഫ്|dubai ദുബായ്|qatar ഖത്തർ|kuwait കുവൈത്ത്|uae യുഎഇ|london ലണ്ടൻ|australia ഓസ്ട്രേലിയ
john ജോൺ|joseph ജോസഫ്|george ജോർജ്|mary മേരി|paul പോൾ|peter പീറ്റർ|david ഡേവിഡ്|mathew മാത്യു|kurian കുര്യൻ|mohammed മുഹമ്മദ്|ahmed അഹമ്മദ്|nair നായർ|pillai പിള്ള|varun വരുൺ|sabu സാബു
remya രമ്യ|dulquer ദുൽഖർ
`;
export const LOANS: ReadonlyMap<string, string> = new Map(table.trim().split(/[|\n]/).map((e) => e.trim().split(' ') as [string, string]));
