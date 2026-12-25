/**
 * English words and names that Malayalam speakers write in Malayalam letters, where the English spelling gives no clue to the sound ("page" is
 * പേജ്). Only those that the decoder would get wrong, or not surely right, in the spelling that is most common in the corpus of the word list.
 * An English word that is also how a common Malayalam one is typed does not belong here: "engine" is എങ്ങിനെ.
 */
const table = `
video വീഡിയോ|audio ഓഡിയോ|photo ഫോട്ടോ|like ലൈക്ക്|share ഷെയർ|subscribe സബ്സ്ക്രൈബ്|comment കമന്റ്|channel ചാനൽ|status സ്റ്റാറ്റസ്|story സ്റ്റോറി|reel റീൽ|shorts ഷോർട്സ്
viral വൈറൽ|trending ട്രെൻഡിംഗ്|trend ട്രെൻഡ്|troll ട്രോൾ|vlog വ്ലോഗ്|vlogger വ്ലോഗർ|whatsapp വാട്സ്ആപ്പ്|youtube യൂട്യൂബ്|youtuber യൂട്യൂബർ|instagram ഇൻസ്റ്റഗ്രാം
facebook ഫേസ്ബുക്ക്|telegram ടെലിഗ്രാം|google ഗൂഗിൾ|live ലൈവ്|page പേജ്|follow ഫോളോ|support സപ്പോർട്ട്|message മെസേജ്|click ക്ലിക്ക്|save സേവ്|send സെൻഡ്|join ജോയിൻ
button ബട്ടൺ|link ലിങ്ക്|group ഗ്രൂപ്പ്|admin അഡ്മിൻ|media മീഡിയ|social സോഷ്യൽ|digital ഡിജിറ്റൽ|online ഓൺലൈൻ|app ആപ്പ്|internet ഇന്റർനെറ്റ്|website വെബ്സൈറ്റ്
email ഇമെയിൽ|password പാസ്വേഡ്|download ഡൗൺലോഡ്|update അപ്ഡേറ്റ്|computer കമ്പ്യൂട്ടർ|laptop ലാപ്ടോപ്പ്|phone ഫോൺ|mobile മൊബൈൽ|camera ക്യാമറ|battery ബാറ്ററി|charger ചാർജർ
technology ടെക്നോളജി|system സിസ്റ്റം|machine മെഷീൻ|smart സ്മാർട്ട്|watch വാച്ച്|editing എഡിറ്റിംഗ്|edit എഡിറ്റ്|editor എഡിറ്റർ|template ടെംപ്ലേറ്റ്|sticker സ്റ്റിക്കർ
filter ഫിൽട്ടർ|motion മോഷൻ|effect ഇഫക്ട്|background ബാക്ക്ഗ്രൗണ്ട്|cover കവർ|music മ്യൂസിക്|song സോങ്ങ്|dance ഡാൻസ്|remix റീമിക്സ്|lyrics ലിറിക്സ്|album ആൽബം|sound സൗണ്ട്
singer സിംഗർ|radio റേഡിയോ|record റെക്കോർഡ്|screen സ്ക്രീൻ|light ലൈറ്റ്|movie മൂവി|cinema സിനിമ|film ഫിലിം|trailer ട്രെയിലർ|teaser ടീസർ|poster പോസ്റ്റർ|release റിലീസ്
theatre തിയേറ്റർ|stage സ്റ്റേജ്|show ഷോ|studio സ്റ്റുഡിയോ|shooting ഷൂട്ടിംഗ്|action ആക്ഷൻ|comedy കോമഡി|climax ക്ലൈമാക്സ്|hero ഹീറോ|heroine ഹീറോയിൻ|villain വില്ലൻ
director ഡയറക്ടർ|producer പ്രൊഡ്യൂസർ|production പ്രൊഡക്ഷൻ|entertainment എന്റർടൈൻമെന്റ്|photography ഫോട്ടോഗ്രഫി|photographer ഫോട്ടോഗ്രാഫർ|videography വീഡിയോഗ്രഫി
cameraman ക്യാമറാമാൻ|episode എപ്പിസോഡ്|part പാർട്ട്|picture പിക്ചർ|dialogue ഡയലോഗ്|review റിവ്യൂ|unboxing അൺബോക്സിംഗ്|tutorial ട്യൂട്ടോറിയൽ|interview ഇന്റർവ്യൂ|fans ഫാൻസ്
star സ്റ്റാർ|mass മാസ്|super സൂപ്പർ|love ലവ്|lover ലവർ|happy ഹാപ്പി|birthday ബർത്ത്ഡേ|good ഗുഡ്|morning മോർണിംഗ്|night നൈറ്റ്|hello ഹലോ|hi ഹായ്|bye ബൈ|ok ഓക്കെ|bro ബ്രോ
boss ബോസ്|please പ്ലീസ്|sorry സോറി|welcome വെൽക്കം|new ന്യൂ|year ഇയർ|best ബെസ്റ്റ്|top ടോപ്പ്|full ഫുൾ|half ഹാഫ്|small സ്മോൾ|nice നൈസ്|cute ക്യൂട്ട്|cool കൂൾ|fresh ഫ്രഷ്
beautiful ബ്യൂട്ടിഫുൾ|easy ഈസി|simple സിമ്പിൾ|funny ഫണ്ണി|level ലെവൽ|special സ്പെഷ്യൽ|real റിയൽ|feel ഫീൽ|mood മൂഡ്|smile സ്മൈൽ|dream ഡ്രീം|heart ഹാർട്ട്|moon മൂൺ|sun സൺ
sky സ്കൈ|angel എയ്ഞ്ചൽ|queen ക്വീൻ|king കിംഗ്|princess പ്രിൻസസ്|life ലൈഫ്|style സ്റ്റൈൽ|friend ഫ്രണ്ട്|family ഫാമിലി|mother മദർ|father ഫാദർ|brother ബ്രദർ|sister സിസ്റ്റർ
uncle അങ്കിൾ|aunty ആന്റി|auntie ആന്റി|baby ബേബി|sir സർ|madam മാഡം|ladies ലേഡീസ്|gents ജെന്റ്സ്|guest ഗസ്റ്റ്|christmas ക്രിസ്മസ്|xmas ക്രിസ്മസ്|merry മെറി|eid ഈദ്
mubarak മുബാറക്|ramadan റമദാൻ|bakrid ബക്രീദ്|allah അല്ലാഹ്|allahu അല്ലാഹു|alhamdulillah അൽഹംദുലില്ലാഹ്|insha ഇൻഷാ|masha മാഷാ|inshallah ഇൻഷാഅല്ലാഹ്|mashallah മാഷാഅല്ലാഹ്
subhanallah സുബ്ഹാനല്ലാഹ്|bismillah ബിസ്മില്ലാഹ്|assalamu അസ്സലാമു|alaikum അലൈക്കും|ameen ആമീൻ|amen ആമേൻ|wedding വെഡ്ഡിംഗ്|weds വെഡ്സ്|engagement എൻഗേജ്മെന്റ്
reception റിസപ്ഷൻ|anniversary ആനിവേഴ്സറി|mehndi മെഹന്ദി|bride ബ്രൈഡ്|groom ഗ്രൂം|couple കപ്പിൾ|makeup മേക്കപ്പ്|beauty ബ്യൂട്ടി|parlour പാർലർ|offer ഓഫർ|sale സെയിൽ
free ഫ്രീ|discount ഡിസ്കൗണ്ട്|price പ്രൈസ്|rate റേറ്റ്|cash ക്യാഷ്|delivery ഡെലിവറി|booking ബുക്കിംഗ്|call കോൾ|contact കോണ്ടാക്ട്|number നമ്പർ|address അഡ്രസ്സ്
location ലൊക്കേഷൻ|shop ഷോപ്പ്|showroom ഷോറൂം|opening ഓപ്പണിംഗ്|supermarket സൂപ്പർമാർക്കറ്റ്|market മാർക്കറ്റ്|marketing മാർക്കറ്റിംഗ്|business ബിസിനസ്|company കമ്പനി
service സർവീസ്|quality ക്വാളിറ്റി|design ഡിസൈൻ|collection കളക്ഷൻ|fashion ഫാഷൻ|dress ഡ്രസ്സ്|saree സാരി|size സൈസ്|color കളർ|colour കളർ|gold ഗോൾഡ്|golden ഗോൾഡൻ|silver സിൽവർ
diamond ഡയമണ്ട്|jewellery ജ്വല്ലറി|furniture ഫർണിച്ചർ|gift ഗിഫ്റ്റ്|coupon കൂപ്പൺ|lottery ലോട്ടറി|bumper ബമ്പർ|prize പ്രൈസ്|winner വിന്നർ|black ബ്ലാക്ക്|white വൈറ്റ്
blue ബ്ലൂ|home ഹോം|kitchen കിച്ചൺ|bedroom ബെഡ്റൂം|garden ഗാർഡൻ|table ടേബിൾ|chair ചെയർ|fridge ഫ്രിഡ്ജ്|water വാട്ടർ|current കറന്റ്|electric ഇലക്ട്രിക്|interior ഇന്റീരിയർ
construction കൺസ്ട്രക്ഷൻ|builders ബിൽഡേഴ്സ്|cement സിമന്റ്|paint പെയിന്റ്|tiles ടൈൽസ്|pump പമ്പ്|motors മോട്ടോഴ്സ്|farm ഫാം|food ഫുഡ്|recipe റെസിപ്പി|taste ടേസ്റ്റ്
tasty ടേസ്റ്റി|hotel ഹോട്ടൽ|restaurant റെസ്റ്റോറന്റ്|bakery ബേക്കറി|breakfast ബ്രേക്ക്ഫാസ്റ്റ്|lunch ലഞ്ച്|dinner ഡിന്നർ|tea ടീ|coffee കോഫി|cake കേക്ക്|juice ജ്യൂസ്
ice ഐസ്|cream ക്രീം|chicken ചിക്കൻ|curry കറി|meencurry മീൻകറി|rice റൈസ്|fry ഫ്രൈ|fried ഫ്രൈഡ്|soup സൂപ്പ്|noodles നൂഡിൽസ്|chocolate ചോക്ലേറ്റ്|pizza പിസ|burger ബർഗർ
mandi മന്തി|travel ട്രാവൽ|tour ടൂർ|trip ട്രിപ്പ്|resort റിസോർട്ട്|beach ബീച്ച്|river റിവർ|hill ഹിൽ|view വ്യൂ|bridge ബ്രിഡ്ജ്|island ഐലൻഡ്|temple ടെമ്പിൾ|church ചർച്ച്
museum മ്യൂസിയം|rain റെയിൻ|car കാർ|bus ബസ്|bike ബൈക്ക്|auto ഓട്ടോ|scooter സ്കൂട്ടർ|train ട്രെയിൻ|air എയർ|flight ഫ്ലൈറ്റ്|airport എയർപോർട്ട്|station സ്റ്റേഷൻ
ticket ടിക്കറ്റ്|passport പാസ്പോർട്ട്|license ലൈസൻസ്|driver ഡ്രൈവർ|driving ഡ്രൈവിംഗ്|ride റൈഡ്|rider റൈഡർ|diesel ഡീസൽ|traffic ട്രാഫിക്|accident ആക്സിഡന്റ്|town ടൗൺ
junction ജങ്ഷൻ|center സെന്റർ|centre സെന്റർ|school സ്കൂൾ|college കോളേജ്|class ക്ലാസ്|teacher ടീച്ചർ|student സ്റ്റുഡന്റ്|course കോഴ്സ്|tuition ട്യൂഷൻ|training ട്രെയിനിംഗ്
admission അഡ്മിഷൻ|exam എക്സാം|result റിസൾട്ട്|certificate സർട്ടിഫിക്കറ്റ്|project പ്രോജക്ട്|office ഓഫീസ്|salary സാലറി|bank ബാങ്ക്|account അക്കൗണ്ട്|power പവർ
police പൊലീസ്|doctor ഡോക്ടർ|hospital ഹോസ്പിറ്റൽ|medical മെഡിക്കൽ|medicine മെഡിസിൻ|blood ബ്ലഡ്|emergency എമർജൻസി|fire ഫയർ|force ഫോഴ്സ്|health ഹെൽത്ത്|gym ജിം|diet ഡയറ്റ്
hair ഹെയർ|skin സ്കിൻ|care കെയർ|event ഇവന്റ്|program പ്രോഗ്രാം|programme പ്രോഗ്രാം|camp ക്യാമ്പ്|club ക്ലബ്ബ്|party പാർട്ടി|festival ഫെസ്റ്റിവൽ|time ടൈം|today ടുഡേ
holiday ഹോളിഡേ|vacation വെക്കേഷൻ|weekend വീക്കെൻഡ്|season സീസൺ|summer സമ്മർ|election ഇലക്ഷൻ|minister മിനിസ്റ്റർ|congress കോൺഗ്രസ്|report റിപ്പോർട്ട്|reporter റിപ്പോർട്ടർ
motivation മോട്ടിവേഷൻ|adventure അഡ്വഞ്ചർ|success സക്സസ്|team ടീം|goal ഗോൾ|match മാച്ച്|cup കപ്പ്|league ലീഗ്|final ഫൈനൽ|world വേൾഡ്|cricket ക്രിക്കറ്റ്|football ഫുട്ബോൾ
player പ്ലെയർ|captain ക്യാപ്റ്റൻ|game ഗെയിം|gaming ഗെയിമിംഗ്|challenge ചലഞ്ച്|champion ചാമ്പ്യൻ|tournament ടൂർണമെന്റ്|stadium സ്റ്റേഡിയം|score സ്കോർ|point പോയിന്റ്
messi മെസ്സി|neymar നെയ്മർ|dhoni ധോണി|sunday സൺഡേ|monday മൺഡേ|january ജനുവരി|february ഫെബ്രുവരി|march മാർച്ച്|april ഏപ്രിൽ|june ജൂൺ|july ജൂലൈ|august ഓഗസ്റ്റ്
september സെപ്റ്റംബർ|october ഒക്ടോബർ|november നവംബർ|december ഡിസംബർ|india ഇന്ത്യ|indian ഇന്ത്യൻ|delhi ഡൽഹി|bangalore ബാംഗ്ലൂർ|ernakulam എറണാകുളം|shoranur ഷൊർണൂർ|gulf ഗൾഫ്
dubai ദുബായ്|qatar ഖത്തർ|kuwait കുവൈത്ത്|london ലണ്ടൻ|australia ഓസ്ട്രേലിയ|john ജോൺ|joseph ജോസഫ്|george ജോർജ്|mary മേരി|paul പോൾ|peter പീറ്റർ|david ഡേവിഡ്|mathew മാത്യു
kurian കുര്യൻ|mohammed മുഹമ്മദ്|ahmed അഹമ്മദ്|nair നായർ|pillai പിള്ള|varun വരുൺ|sabu സാബു|remya രമ്യ|dulquer ദുൽഖർ|one വൺ|two ടു|to ടു|four ഫോർ|five ഫൈവ്|seven സെവൻ
eight എയ്റ്റ്|hundred ഹൻഡ്രഡ്|thousand തൗസൻഡ്|zero സീറോ|double ഡബിൾ|single സിംഗിൾ|triple ട്രിപ്പിൾ|lakh ലാഖ്|crore ക്രോർ|first ഫസ്റ്റ്|second സെക്കൻഡ്|third തേർഡ്
minute മിനിറ്റ്|min മിനിറ്റ്|mins മിനിറ്റ്|hour അവർ|day ഡേ|weeks വീക്ക്സ്|month മന്ത്|evening ഈവനിംഗ്|afternoon ആഫ്റ്റർനൂൺ|tomorrow ടുമോറോ|yesterday യെസ്റ്റർഡേ|now നൗ
soon സൂൺ|early ഏർലി|late ലേറ്റ്|meter മീറ്റർ|metre മീറ്റർ|liter ലിറ്റർ|litre ലിറ്റർ|kilometer കിലോമീറ്റർ|kilometre കിലോമീറ്റർ|acre ഏക്കർ|square സ്ക്വയർ|percent പെർസെന്റ്
percentage പെർസെന്റേജ്|dozen ഡസൻ|rupees റുപ്പീസ്|rupee റുപ്പി|my മൈ|your യുവർ|our ഔർ|we വി|you യു|me മീ|that ദാറ്റ്|what വാട്ട്|why വൈ|when വെൻ|where വെയർ|who ഹൂ
which വിച്ച്|the ദി|but ബട്ട്|also ഓൾസോ|all ഓൾ|any എനി|some സം|many മെനി|much മച്ച്|more മോർ|less ലെസ്|very വെരി|too ടൂ|just ജസ്റ്റ്|even ഈവൻ|ever എവർ|never നെവർ|by ബൈ
of ഓഫ്|is ഈസ്|on ഓൺ|was വാസ്|will വിൽ|let ലെറ്റ്|get ഗെറ്റ്|open ഓപ്പൺ|closed ക്ലോസ്ഡ്|pause പോസ്|try ട്രൈ|dry ഡ്രൈ|fly ഫ്ലൈ|cry ക്രൈ|buy ബൈ|guy ഗൈ|high ഹൈ|low ലോ
large ലാർജ്|little ലിറ്റിൽ|young യങ്|warm വാം|bright ബ്രൈറ്റ്|wide വൈഡ്|poor പുവർ|fast ഫാസ്റ്റ്|slow സ്ലോ|quick ക്വിക്ക്|ready റെഡി|busy ബിസി|heavy ഹെവി|healthy ഹെൽത്തി
yellow യെല്ലോ|orange ഓറഞ്ച്|purple പർപ്പിൾ|violet വയലറ്റ്|maroon മെറൂൺ|apple ആപ്പിൾ|mango മാംഗോ|grape ഗ്രേപ്പ്|lemon ലെമൺ|onion ഒനിയൻ|tomato ടൊമാറ്റോ|potato പൊട്ടറ്റോ
carrot കാരറ്റ്|mutton മട്ടൺ|prawns പ്രോൺസ്|biryani ബിരിയാണി|alfaham അൽഫാം|chapati ചപ്പാത്തി|butter ബട്ടർ|bread ബ്രെഡ്|biscuit ബിസ്കറ്റ്|honey ഹണി|kebab കബാബ്
snacks സ്നാക്സ്|shake ഷേക്ക്|lime ലൈം|salad സാലഡ്|sauce സോസ്|spicy സ്പൈസി|meals മീൽസ്|cafe കഫേ|catering കാറ്ററിംഗ്|shirt ഷർട്ട്|shirts ഷർട്സ്|pant പാന്റ്|tshirt ടീഷർട്ട്
shoe ഷൂ|cap ക്യാപ്|chain ചെയിൻ|bangle ബാങ്കിൾ|necklace നെക്ലേസ്|mattress മാട്രസ്|pillow പില്ലോ|curtain കർട്ടൻ|door ഡോർ|window വിൻഡോ|roof റൂഫ്|roofing റൂഫിംഗ്|wall വാൾ
cotton കോട്ടൺ|silk സിൽക്ക്|wear വെയർ|fancy ഫാൻസി|footwear ഫൂട്ട്വെയർ|glass ഗ്ലാസ്|steel സ്റ്റീൽ|plastic പ്ലാസ്റ്റിക്|wood വുഡ്|house ഹൗസ്|nurse നഴ്സ്|nursing നഴ്സിംഗ്
engineer എഞ്ചിനീയർ|engineering എഞ്ചിനീയറിംഗ്|lawyer ലോയർ|manager മാനേജർ|worker വർക്കർ|cleaner ക്ലീനർ|cleaning ക്ലീനിംഗ്|chef ഷെഫ്|tailor ടെയ്ലർ|tailoring ടെയ്ലറിംഗ്
painter പെയിന്റർ|painting പെയിന്റിംഗ്|carpenter കാർപെന്റർ|plumber പ്ലംബർ|plumbing പ്ലംബിംഗ്|electrician ഇലക്ട്രീഷ്യൻ|electrical ഇലക്ട്രിക്കൽ|electronics ഇലക്ട്രോണിക്സ്
welding വെൽഡിംഗ്|owner ഓണർ|partner പാർട്ണർ|customer കസ്റ്റമർ|dealer ഡീലർ|agent ഏജന്റ്|agency ഏജൻസി|staff സ്റ്റാഫ്|salesman സെയിൽസ്മാൻ|supervisor സൂപ്പർവൈസർ
security സെക്യൂരിറ്റി|helper ഹെൽപ്പർ|help ഹെൽപ്പ്|study സ്റ്റഡി|learn ലേൺ|learning ലേണിംഗ്|academy അക്കാദമി|institute ഇൻസ്റ്റിറ്റ്യൂട്ട്|university യൂണിവേഴ്സിറ്റി
campus ക്യാമ്പസ്|library ലൈബ്രറി|hostel ഹോസ്റ്റൽ|scholarship സ്കോളർഷിപ്പ്|degree ഡിഗ്രി|plus പ്ലസ്|science സയൻസ്|commerce കൊമേഴ്സ്|maths മാത്സ്|physics ഫിസിക്സ്
chemistry കെമിസ്ട്രി|biology ബയോളജി|history ഹിസ്റ്ററി|book ബുക്ക്|note നോട്ട്|principal പ്രിൻസിപ്പൽ|question ക്വസ്റ്റ്യൻ|answer ആൻസർ|syllabus സിലബസ്|semester സെമസ്റ്റർ
entrance എൻട്രൻസ്|batch ബാച്ച്|session സെഷൻ|joining ജോയിനിംഗ്|vacancy വേക്കൻസി|apply അപ്ലൈ|application ആപ്ലിക്കേഷൻ|experience എക്സ്പീരിയൻസ്|fresher ഫ്രഷർ|work വർക്ക്
working വർക്കിംഗ്|timing ടൈമിംഗ്|hurry ഹറി|limited ലിമിറ്റഡ്|available അവൈലബിൾ|order ഓർഡർ|courier കൊറിയർ|payment പേയ്മെന്റ്|invoice ഇൻവോയ്സ്|guarantee ഗ്യാരന്റി
function ഫംഗ്ഷൻ|workshop വർക്ക്ഷോപ്പ്|conference കോൺഫറൻസ്|urgent അർജന്റ്|wanted വാണ്ടഡ്|direct ഡയറക്ട്|detail ഡീറ്റെയിൽ|register രജിസ്റ്റർ|registration രജിസ്ട്രേഷൻ
form ഫോം|daughter ഡോട്ടർ|husband ഹസ്ബൻഡ്|wife വൈഫ്|girl ഗേൾ|child ചൈൽഡ്|children ചിൽഡ്രൻ|cousin കസിൻ|mummy മമ്മി|daddy ഡാഡി|mom മോം|dad ഡാഡ്|man മാൻ|woman വുമൺ|women വിമൻ
men മെൻ|human ഹ്യൂമൻ|people പീപ്പിൾ|son സൺ|lovely ലവ്ലി|loving ലവിംഗ്|kiss കിസ്|hug ഹഗ്|handsome ഹാൻഡ്സം|amazing അമേസിംഗ്|awesome ഓസം|wonderful വണ്ടർഫുൾ|wonder വണ്ടർ
excellent എക്സലന്റ്|fantastic ഫന്റാസ്റ്റിക്|sad സാഡ്|alone എലോൺ|lonely ലോൺലി|broken ബ്രോക്കൺ|breakup ബ്രേക്കപ്പ്|break ബ്രേക്ക്|jesus ജീസസ്|christ ക്രൈസ്റ്റ്
feeling ഫീലിംഗ്|memory മെമ്മറി|forever ഫോറെവർ|together ടുഗെദർ|lucky ലക്കി|romantic റൊമാന്റിക്|crazy ക്രേസി|magic മാജിക്|magical മാജിക്കൽ|date ഡേറ്റ്|invitation ഇൻവിറ്റേഷൻ
invite ഇൻവൈറ്റ്|blessing ബ്ലെസ്സിംഗ്|wish വിഷ്|celebration സെലിബ്രേഷൻ|candle കാൻഡിൽ|balloon ബലൂൺ|surprise സർപ്രൈസ്|followers ഫോളോവേഴ്സ്|following ഫോളോയിംഗ്
subscriber സബ്സ്ക്രൈബർ|caption ക്യാപ്ഷൻ|content കണ്ടന്റ്|creator ക്രിയേറ്റർ|creative ക്രിയേറ്റീവ്|creation ക്രിയേഷൻ|influencer ഇൻഫ്ലുവൻസർ|blog ബ്ലോഗ്|blogger ബ്ലോഗർ
capcut ക്യാപ്കട്ട്|premiere പ്രീമിയർ|premium പ്രീമിയം|grading ഗ്രേഡിംഗ്|grade ഗ്രേഡ്|transition ട്രാൻസിഷൻ|layer ലെയർ|timeline ടൈംലൈൻ|render റെൻഡർ|preview പ്രിവ്യൂ
thumbnail തമ്പ്നെയിൽ|cut കട്ട്|cutting കട്ടിംഗ്|clip ക്ലിപ്പ്|overlay ഓവർലേ|animation അനിമേഷൻ|voice വോയ്സ്|volume വോളിയം|speed സ്പീഡ്|reverse റിവേഴ്സ്|zoom സൂം
frame ഫ്രെയിം|import ഇംപോർട്ട്|tool ടൂൾ|feature ഫീച്ചർ|setting സെറ്റിംഗ്|trick ട്രിക്ക്|tips ടിപ്സ്|professional പ്രൊഫഷണൽ|basic ബേസിക്|beginner ബിഗിനർ
software സോഫ്റ്റ്വെയർ|designer ഡിസൈനർ|designing ഡിസൈനിംഗ്|graphic ഗ്രാഫിക്|ocean ഓഷ്യൻ|lake ലേക്ക്|forest ഫോറസ്റ്റ്|mountain മൗണ്ടൻ|flower ഫ്ലവർ|lotus ലോട്ടസ്|bird ബേർഡ്
cat ക്യാറ്റ്|cow കൗ|elephant എലിഫന്റ്|tiger ടൈഗർ|lion ലയൺ|snake സ്നേക്ക്|nature നേച്ചർ|village വില്ലേജ്|city സിറ്റി|gear ഗിയർ|tyre ടയർ|brake ബ്രേക്ക്|pollution പൊല്യൂഷൻ
vehicle വെഹിക്കിൾ|lorry ലോറി|jeep ജീപ്പ്|ambulance ആംബുലൻസ്|helmet ഹെൽമെറ്റ്|bikes ബൈക്ക്സ്|used യൂസ്ഡ്|injection ഇഞ്ചക്ഷൻ|operation ഓപ്പറേഷൻ|surgery സർജറി|fever ഫീവർ
cancer കാൻസർ|diabetes ഡയബറ്റിസ്|pressure പ്രഷർ|cholesterol കൊളസ്ട്രോൾ|weight വെയ്റ്റ്|loss ലോസ്|gain ഗെയിൻ|fitness ഫിറ്റ്നസ്|workout വർക്കൗട്ട്|covid കോവിഡ്|virus വൈറസ്
vaccine വാക്സിൻ|patient പേഷ്യന്റ്|dental ഡെന്റൽ|therapy തെറാപ്പി|ayurvedic ആയുർവേദിക്|volleyball വോളിബോൾ|badminton ബാഡ്മിന്റൺ|carrom കാരം|jersey ജേഴ്സി
worldcup വേൾഡ്കപ്പ്|argentina അർജന്റീന|portugal പോർച്ചുഗൽ|france ഫ്രാൻസ്|germany ജർമ്മനി|spain സ്പെയിൻ|england ഇംഗ്ലണ്ട്|blasters ബ്ലാസ്റ്റേഴ്സ്|trophy ട്രോഫി
coach കോച്ച്|sports സ്പോർട്സ്|kohli കോഹ്ലി|america അമേരിക്ക|canada കാനഡ|saudi സൗദി|oman ഒമാൻ|bahrain ബഹ്റൈൻ|europe യൂറോപ്പ്|republic റിപ്പബ്ലിക്|independence ഇൻഡിപെൻഡൻസ്
valentine വാലന്റൈൻ|congrats കൺഗ്രാറ്റ്സ്|congratulation കൺഗ്രാജുലേഷൻ|thank താങ്ക്|thankyou താങ്ക്യൂ|dear ഡിയർ|everyone എവരിവൺ|easter ഈസ്റ്റർ|court കോർട്ട്|judge ജഡ്ജ്
advocate അഡ്വക്കേറ്റ്|president പ്രസിഡന്റ്|secretary സെക്രട്ടറി|treasurer ട്രഷറർ|member മെമ്പർ|leader ലീഡർ|committee കമ്മിറ്റി|union യൂണിയൻ|unit യൂണിറ്റ്
association അസോസിയേഷൻ|society സൊസൈറ്റി|trust ട്രസ്റ്റ്|foundation ഫൗണ്ടേഷൻ|donation ഡൊണേഷൻ|collector കലക്ടർ|councillor കൗൺസിലർ|panchayat പഞ്ചായത്ത്|panchayath പഞ്ചായത്ത്
chairman ചെയർമാൻ|combo കോംബോ|store സ്റ്റോർ|stores സ്റ്റോഴ്സ്|mart മാർട്ട്|mall മാൾ|wholesale ഹോൾസെയിൽ|retail റീട്ടെയിൽ|branch ബ്രാഞ്ച്|near നിയർ|opposite ഓപ്പോസിറ്റ്
building ബിൽഡിംഗ്|complex കോംപ്ലക്സ്|tower ടവർ|parking പാർക്കിംഗ്|brand ബ്രാൻഡ്|branded ബ്രാൻഡഡ്|original ഒറിജിനൽ|duplicate ഡ്യൂപ്ലിക്കേറ്റ്|local ലോക്കൽ
clearance ക്ലിയറൻസ്|mega മെഗാ|jewellers ജ്വല്ലേഴ്സ്|jewelry ജ്വല്ലറി|hardware ഹാർഡ്വെയർ|traders ട്രേഡേഴ്സ്|trading ട്രേഡിംഗ്|enterprises എന്റർപ്രൈസസ്|groups ഗ്രൂപ്പ്സ്
solution സൊല്യൂഷൻ|right റൈറ്റ്|lane ലെയിൻ|bypass ബൈപാസ്|highway ഹൈവേ|inside ഇൻസൈഡ്|outside ഔട്ട്സൈഡ്|side സൈഡ്|map മാപ്പ്|route റൂട്ട്|railway റെയിൽവേ|android ആൻഡ്രോയിഡ്
iphone ഐഫോൺ|samsung സാംസങ്|oppo ഓപ്പോ|realme റിയൽമി|oneplus വൺപ്ലസ്|headset ഹെഡ്സെറ്റ്|earphone ഇയർഫോൺ|speaker സ്പീക്കർ|bluetooth ബ്ലൂടൂത്ത്|wifi വൈഫൈ|recharge റീചാർജ്
network നെറ്റ്വർക്ക്|display ഡിസ്പ്ലേ|storage സ്റ്റോറേജ്|error എറർ|file ഫയൽ|folder ഫോൾഡർ|print പ്രിന്റ്|printing പ്രിന്റിംഗ്|press പ്രസ്|copy കോപ്പി|browser ബ്രൗസർ
server സെർവർ|gallery ഗാലറി|idea ഐഡിയ|area ഏരിയ|problem പ്രോബ്ലം|issue ഇഷ്യൂ|change ചേഞ്ച്|chance ചാൻസ്|tension ടെൻഷൻ|serious സീരിയസ്|normal നോർമൽ|actually ആക്ച്വലി
already ഓൾറെഡി|confirm കൺഫേം|cancel ക്യാൻസൽ|check ചെക്ക്|use യൂസ്|user യൂസർ|face ഫേസ്|body ബോഡി|hand ഹാൻഡ്|head ഹെഡ്|line ലൈൻ|type ടൈപ്പ്|typing ടൈപ്പിംഗ്|name നെയിം
place പ്ലേസ്|person പേഴ്സൺ|personal പേഴ്സണൽ|private പ്രൈവറ്റ്|public പബ്ലിക്|national നാഷണൽ|international ഇന്റർനാഷണൽ|general ജനറൽ|central സെൻട്രൽ|state സ്റ്റേറ്റ്
district ഡിസ്ട്രിക്ട്|government ഗവൺമെന്റ്|safe സേഫ്|safety സേഫ്റ്റി|natural നാച്ചുറൽ|organic ഓർഗാനിക്|pure പ്യുവർ|herbal ഹെർബൽ|soap സോപ്പ്|shampoo ഷാംപൂ|perfume പെർഫ്യൂം
facial ഫേഷ്യൽ|spa സ്പാ|salon സലൂൺ|saloon സലൂൺ|royal റോയൽ|classic ക്ലാസിക്|modern മോഡേൺ|luxury ലക്ഷ്വറി|actor ആക്ടർ|writer റൈറ്റർ|script സ്ക്രിപ്റ്റ്|scene സീൻ
series സീരീസ്|serial സീരിയൽ|character ക്യാരക്ടർ|role റോൾ|documentary ഡോക്യുമെന്ററി|artist ആർട്ടിസ്റ്റ്|art ആർട്ട്|arts ആർട്സ്|drawing ഡ്രോയിംഗ്|craft ക്രാഫ്റ്റ്
band ബാൻഡ്|guitar ഗിറ്റാർ|mike മൈക്ക്|mic മൈക്ക്|drama ഡ്രാമ|fight ഫൈറ്റ്|dancer ഡാൻസർ|decoration ഡെക്കറേഷൻ|memorial മെമ്മോറിയൽ|thomas തോമസ്|james ജെയിംസ്|jose ജോസ്
antony ആന്റണി|sebastian സെബാസ്റ്റ്യൻ|francis ഫ്രാൻസിസ്|xavier സേവ്യർ|philip ഫിലിപ്പ്|abraham എബ്രഹാം|jacob ജേക്കബ്|simon സൈമൺ|stephen സ്റ്റീഫൻ|daniel ഡാനിയൽ|samuel സാമുവൽ
johnson ജോൺസൺ|wilson വിൽസൺ|elizabeth എലിസബത്ത്|michael മൈക്കിൾ|charles ചാൾസ്|robert റോബർട്ട്|jackson ജാക്സൺ|martin മാർട്ടിൻ|alex അലക്സ്|albert ആൽബർട്ട്|ashraf അഷ്റഫ്|raju രാജു|chandu ചന്തു|annie ആനി|molly മോളി|johny ജോണി|kishore കിഷോർ|thresia ത്രേസ്യ|kuriakose കുര്യാക്കോസ്|varkey വർക്കി|paulose പൗലോസ്|pathrose പത്രോസ്|zachariah സക്കറിയ|moideen മൊയ്തീൻ|kader ഖാദർ|nasser നാസർ|mansoor മൻസൂർ|hyder ഹൈദർ|ismayil ഇസ്മായിൽ|webinar വെബിനാർ
ibrahim ഇബ്രാഹിം|abdul അബ്ദുൽ|abdulla അബ്ദുല്ല|abdullah അബ്ദുല്ല|khan ഖാൻ|khader ഖാദർ|fathima ഫാത്തിമ|ayisha ആയിഷ|aisha ആയിഷ|yusuf യൂസഫ്|salman സൽമാൻ|mammootty മമ്മൂട്ടി
mohanlal മോഹൻലാൽ|prithviraj പൃഥ്വിരാജ്|fahad ഫഹദ്|nivin നിവിൻ|tovino ടൊവിനോ|vijay വിജയ്|ajith അജിത്|suriya സൂര്യ|rajinikanth രജനീകാന്ത്|dileep ദിലീപ്|jayaram ജയറാം
parvathy പാർവതി|kavya കാവ്യ|yesudas യേശുദാസ്|chithra ചിത്ര|russia റഷ്യ|russian റഷ്യൻ|japanese ജാപ്പനീസ്|asia ഏഷ്യ|asian ഏഷ്യൻ|european യൂറോപ്യൻ|german ജർമൻ|french ഫ്രഞ്ച്
britain ബ്രിട്ടൻ|ireland അയർലൻഡ്|singapore സിംഗപ്പൂർ|malaysia മലേഷ്യ|indonesia ഇന്തോനേഷ്യ|thailand തായ്ലൻഡ്|iraq ഇറാഖ്|palestine പലസ്തീൻ|turkey തുർക്കി
newzealand ന്യൂസിലൻഡ്|paris പാരീസ്|rome റോം|tamil തമിഴ്|tamilnadu തമിഴ്നാട്|telugu തെലുങ്ക്|sanskrit സംസ്കൃതം|mysore മൈസൂർ|punjab പഞ്ചാബ്|punjabi പഞ്ചാബി|bombay ബോംബെ
newdelhi ന്യൂഡൽഹി|ooty ഊട്ടി|kodaikanal കൊടൈക്കനാൽ|coimbatore കോയമ്പത്തൂർ|madurai മധുര|sharjah ഷാർജ|jeddah ജിദ്ദ|mecca മക്ക|makkah മക്ക|madinah മദീന|jerusalem ജറുസലേം
trivandrum ട്രിവാൻഡ്രം|calicut കാലിക്കറ്റ്|alleppey ആലപ്പി|kumarakom കുമരകം|vagamon വാഗമൺ|kalpetta കൽപ്പറ്റ|taliparamba തളിപ്പറമ്പ്|irinjalakuda ഇരിങ്ങാലക്കുട
vadasserikkara വടശ്ശേരിക്കര|vaikom വൈക്കം|peermade പീരുമേട്|television ടെലിവിഷൻ|mission മിഷൻ|commission കമ്മീഷൻ|management മാനേജ്മെന്റ്|exhibition എക്സിബിഷൻ
corporation കോർപ്പറേഷൻ|parliament പാർലമെന്റ്|governor ഗവർണർ|pension പെൻഷൻ|executive എക്സിക്യൂട്ടീവ്|tourism ടൂറിസം|directory ഡയറക്ടറി|geography ജിയോഗ്രഫി|culture കൾച്ചർ
cultural കൾച്ചറൽ|education എഡ്യൂക്കേഷൻ|educational എഡ്യൂക്കേഷണൽ|magazine മാഗസിൻ|mile മൈൽ|carbon കാർബൺ|hydrogen ഹൈഡ്രജൻ|nitrogen നൈട്രജൻ|rubber റബ്ബർ|iron അയൺ
circus സർക്കസ്|bishop ബിഷപ്പ്|pope പോപ്പ്|saint സെന്റ്|christian ക്രിസ്ത്യൻ|law ലോ|navy നേവി|airforce എയർഫോഴ്സ്|colonel കേണൽ|major മേജർ|communist കമ്മ്യൂണിസ്റ്റ്
community കമ്മ്യൂണിറ്റി|deputy ഡെപ്യൂട്ടി|mayor മേയർ|organisation ഓർഗനൈസേഷൻ|organization ഓർഗനൈസേഷൻ|championship ചാമ്പ്യൻഷിപ്പ്|hockey ഹോക്കി|running റണ്ണിംഗ്
cycle സൈക്കിൾ|bicycle ബൈസിക്കിൾ|truck ട്രക്ക്|gas ഗ്യാസ്|energy എനർജി|bottle ബോട്ടിൽ|plate പ്ലേറ്റ്|toilet ടോയ്ലറ്റ്|bathroom ബാത്ത്റൂം|gate ഗേറ്റ്|mosque മോസ്ക്
waterfalls വാട്ടർഫാൾസ്|snow സ്നോ|tags ടാഗ്സ്|hashtag ഹാഷ്ടാഗ്|logs ലോഗ്സ്|jogging ജോഗിംഗ്|give ഗിവ്|ragi റാഗി|golgappa ഗോൽഗപ്പ|gang ഗ്യാങ്|gangster ഗ്യാങ്സ്റ്റർ
graduation ഗ്രാജ്വേഷൻ|graduate ഗ്രാജ്വേറ്റ്|grill ഗ്രിൽ|garage ഗാരേജ്|gamer ഗെയിമർ|guide ഗൈഡ്|glamour ഗ്ലാമർ|age ഏജ്|vintage വിന്റേജ്|language ലാംഗ്വേജ്|package പാക്കേജ്
garbage ഗാർബേജ്|marriage മാര്യേജ്|average ആവറേജ്|luggage ലഗേജ്|cottage കോട്ടേജ്|allergy അലർജി|gel ജെൽ|gems ജെംസ്|generation ജനറേഷൻ|gentle ജെന്റിൽ|gentleman ജെന്റിൽമാൻ
genius ജീനിയസ്|genuine ജെനുവിൻ|giant ജയന്റ്|ginger ജിഞ്ചർ|offline ഓഫ്ലൈൻ|version വേർഷൻ|upload അപ്ലോഡ്|slowmotion സ്ലോമോഷൻ|drone ഡ്രോൺ|tripod ട്രൈപോഡ്|gimbal ഗിംബൽ
microphone മൈക്രോഫോൺ|headphone ഹെഡ്ഫോൺ|keyboard കീബോർഡ്|monitor മോണിറ്റർ|privacy പ്രൈവസി|profile പ്രൊഫൈൽ|notification നോട്ടിഫിക്കേഷൻ|prank പ്രാങ്ക്|reaction റിയാക്ഷൻ
explore എക്സ്പ്ലോർ|sunset സൺസെറ്റ്|sunrise സൺറൈസ്|monsoon മൺസൂൺ|weather വെതർ|mask മാസ്ക്|pregnancy പ്രെഗ്നൻസി|pregnant പ്രെഗ്നന്റ്|parent പേരന്റ്|married മാരീഡ്
proposal പ്രൊപ്പോസൽ|emotional ഇമോഷണൽ|emotion ഇമോഷൻ|attitude ആറ്റിറ്റ്യൂഡ്|inspiration ഇൻസ്പിരേഷൻ|failure ഫെയിലർ|believe ബിലീവ്|promise പ്രോമിസ്|hate ഹേറ്റ്
friendship ഫ്രണ്ട്ഷിപ്പ്|relationship റിലേഷൻഷിപ്പ്|relation റിലേഷൻ|bestie ബെസ്റ്റി|in ഇൻ|at അറ്റ്|from ഫ്രം|here ഹിയർ|she ഷി|he ഹി|be ബി|do ഡു|can ക്യാൻ|may മെയ്
need നീഡ്|want വാണ്ട്|know നോ|say സേ|look ലുക്ക്|make മേക്ക്|made മെയ്ഡ്|take ടേക്ക്|come കം|going ഗോയിംഗ്|again എഗെയ്ൻ|always ഓൾവേയ്സ്|every എവരി|nothing നത്തിംഗ്
only ഓൺലി|other അതർ|another അനദർ|because ബിക്കോസ്|before ബിഫോർ|between ബിറ്റ്വീൻ|under അണ്ടർ|into ഇൻടു|same സെയിം|different ഡിഫറന്റ്|yes യെസ്|up അപ്പ്|down ഡൗൺ
william വില്യം|edward എഡ്വേർഡ്|anthony ആന്റണി|victor വിക്ടർ|singh സിംഗ്|napoleon നെപ്പോളിയൻ|columbus കൊളംബസ്|quran ഖുർആൻ|bible ബൈബിൾ|shah ഷാ|kasaragod കാസർകോട്
kasargod കാസർകോട്|newton ന്യൂട്ടൺ|maldives മാലിദ്വീപ്|ukraine ഉക്രൈൻ|washington വാഷിങ്ടൺ|california കാലിഫോർണിയ|hollywood ഹോളിവുഡ്|bollywood ബോളിവുഡ്|mollywood മോളിവുഡ്
raagi റാഗി|clubs ക്ലബ്ബുകൾ|translation ട്രാൻസ്ലേഷൻ|coaching കോച്ചിംഗ്|mark മാർക്ക്|rank റാങ്ക്|topper ടോപ്പർ|btech ബിടെക്|mtech എംടെക്|bcom ബികോം|mcom എംകോം|bpharm ബിഫാം
mpharm എംഫാം|mphil എംഫിൽ|pharmacy ഫാർമസി|neet നീറ്റ്|paytm പേടിഎം|danger ഡേഞ്ചർ|passenger പാസഞ്ചർ|teenager ടീനേജർ|teenage ടീനേജ്|hunger ഹംഗർ|courage കറേജ്|coverage കവറേജ്
psychology സൈക്കോളജി|ragging റാഗിംഗ്|blogging ബ്ലോഗിംഗ്|vlogging വ്ലോഗിംഗ്|tagging ടാഗിംഗ്|sunglass സൺഗ്ലാസ്|georgia ജോർജിയ|geneva ജനീവ|stylish സ്റ്റൈലിഷ്|stuff സ്റ്റഫ്
giveaway ഗിവ്എവേ|gateway ഗേറ്റ്വേ|vypin വൈപ്പിൻ|magician മജീഷ്യൻ|hanger ഹാംഗർ|ranger റേഞ്ചർ|engaged എൻഗേജ്ഡ്|massage മസാജ്|cage കേജ്|sponge സ്പോഞ്ച്|surgeon സർജൻ
genelia ജനീലിയ|sulthanbathery സുൽത്താൻബത്തേരി|kuttiady കുറ്റ്യാടി|palarivattom പാലാരിവട്ടം|fortkochi ഫോർട്ട്കൊച്ചി|mattancherry മട്ടാഞ്ചേരി|marinedrive മറൈൻഡ്രൈവ്
technopark ടെക്നോപാർക്ക്|nedumkandam നെടുങ്കണ്ടം|kumily കുമളി|vandanmedu വണ്ടൻമേട്|kodencherry കോടഞ്ചേരി|kozhencherry കോഴഞ്ചേരി|vadakkencherry വടക്കഞ്ചേരി|beypore ബേപ്പൂർ
kuthuparamba കൂത്തുപറമ്പ്|kanhangad കാഞ്ഞങ്ങാട്|nileshwar നീലേശ്വരം|payyoli പയ്യോളി|changaramkulam ചങ്ങരംകുളം|ragesh രാഗേഷ്|innocent ഇന്നസെന്റ്|basil ബേസിൽ
abhijith അഭിജിത്ത്|nabeel നബീൽ|rafeeq റഫീഖ്|shafeeq ഷഫീഖ്|siddique സിദ്ദിഖ്|jincy ജിൻസി|merin മെറിൻ|tintu ടിന്റു|eidmubarak ഈദ്മുബാറക്|diwali ദീപാവലി|idli ഇഡ്ഡലി|oh ഓ
georgekutty ജോർജ്കുട്ടി|budget ബജറ്റ്|badge ബാഡ്ജ്|gadget ഗാഡ്ജറ്റ്|lounge ലോഞ്ച്|strange സ്ട്രേഞ്ച്|swing സ്വിംഗ്|hangout ഹാങ്ഔട്ട്|hangover ഹാങ്ങോവർ|gun ഗൺ
aniversary ആനിവേഴ്സറി|theater തിയേറ്റർ|busstand ബസ്സ്റ്റാൻഡ്|biker ബൈക്കർ|bigboss ബിഗ്ബോസ്|bigil ബിഗിൽ|leg ലെഗ്|villager വില്ലേജർ|vinegar വിനെഗർ|rageesh രാഗേഷ്|ragendu രാഗേന്ദു
nambiar നമ്പ്യാർ|operating ഓപ്പറേറ്റിംഗ്|client ക്ലയന്റ്|helium ഹീലിയം|potassium പൊട്ടാസ്യം|forum ഫോറം|laser ലേസർ|operator ഓപ്പറേറ്റർ|rail റെയിൽ|shuttle ഷട്ടിൽ
excise എക്സൈസ്|folklore ഫോക്ലോർ|banner ബാനർ|persian പേർഷ്യൻ|novels നോവൽസ്|scanner സ്കാനർ|router റൂട്ടർ|cable കേബിൾ|trolley ട്രോളി|cashier കാഷ്യർ|bill ബിൽ
installation ഇൻസ്റ്റലേഷൻ|repair റിപ്പയർ|spare സ്പെയർ|textile ടെക്സ്റ്റൈൽ|boutique ബുട്ടീക്ക്|homeo ഹോമിയോ|nursery നഴ്സറി|playschool പ്ലേസ്കൂൾ|canteen കാന്റീൻ
auditorium ഓഡിറ്റോറിയം|convention കൺവെൻഷൻ|orchestra ഓർക്കസ്ട്ര|anchor ആങ്കർ|costume കോസ്റ്റ്യൂം|platinum പ്ലാറ്റിനം|bracelet ബ്രേസ്ലെറ്റ്|earring ഇയർറിംഗ്|chappal ചപ്പൽ
sandals സാൻഡൽസ്|cosmetics കോസ്മെറ്റിക്സ്|image ഇമേജ്|am ആം|turn ടേൺ|rule റൂൾ|goa ഗോവ|audi ഓഡി|gail ഗെയിൽ
mode മോഡ്|rent റെന്റ്|rental റെന്റൽ|stand സ്റ്റാൻഡ്|standing സ്റ്റാൻഡിംഗ്|standard സ്റ്റാൻഡേർഡ്|snack സ്നാക്ക്|mess മെസ്സ്|tip ടിപ്പ്|cell സെൽ|sea സീ|tell ടെൽ|sell സെൽ|selling സെല്ലിംഗ്
well വെൽ|bell ബെൽ|shell ഷെൽ|pepper പെപ്പർ|split സ്പ്ലിറ്റ്|zone സോൺ|stone സ്റ്റോൺ|bone ബോൺ|tone ടോൺ|done ഡൺ|horse ഹോഴ്സ്|base ബേസ്|case കേസ്|had ഹാഡ്|way വേ|still സ്റ്റിൽ|own ഓൺ|run റൺ
runner റണ്ണർ|united യുണൈറ്റഡ്|information ഇൻഫർമേഷൻ|control കൺട്രോൾ|death ഡെത്ത്|true ട്രൂ|past പാസ്റ്റ്|wait വെയിറ്റ്|waiting വെയിറ്റിംഗ്|million മില്യൺ|billion ബില്യൺ
development ഡെവലപ്മെന്റ്|developer ഡെവലപ്പർ|front ഫ്രണ്ട്|word വേഡ്|clear ക്ലിയർ|main മെയിൻ|mainly മെയിൻലി|department ഡിപ്പാർട്ട്മെന്റ്|fine ഫൈൻ|mine മൈൻ|wine വൈൻ|shine ഷൈൻ|sign സൈൻ
site സൈറ്റ്|common കോമൺ|dead ഡെഡ്|return റിട്ടേൺ|higher ഹയർ|middle മിഡിൽ|added ആഡഡ്|add ആഡ്|performance പെർഫോമൻസ്|perform പെർഫോം|source സോഴ്സ്|resource റിസോഴ്സ്|official ഒഫീഷ്യൽ
country കൺട്രി|countries കൺട്രീസ്|forward ഫോർവേഡ്|key കീ|economic ഇക്കണോമിക്|economics ഇക്കണോമിക്സ്|economy ഇക്കോണമി|article ആർട്ടിക്കിൾ|born ബോൺ|financial ഫിനാൻഷ്യൽ|finance ഫിനാൻസ്
foreign ഫോറിൻ|die ഡൈ|died ഡൈഡ്|writing റൈറ്റിംഗ്|write റൈറ്റ്|earth എർത്ത്|build ബിൽഡ്|built ബിൽറ്റ്|century സെഞ്ചുറി|eye ഐ|addition അഡിഷൻ|additional അഡീഷണൽ|potential പൊട്ടൻഷ്യൽ
western വെസ്റ്റേൺ|eastern ഈസ്റ്റേൺ|northern നോർത്തേൺ|southern സതേൺ|focus ഫോക്കസ്|region റീജിയൺ|regional റീജിയണൽ|section സെക്ഷൻ|fair ഫെയർ|move മൂവ്|movement മൂവ്മെന്റ്|moving മൂവിംഗ്
search സെർച്ച്|research റിസർച്ച്|approach അപ്രോച്ച്|commercial കൊമേഴ്സ്യൽ|multiple മൾട്ടിപ്പിൾ|multi മൾട്ടി|secret സീക്രട്ട്|senior സീനിയർ|junior ജൂനിയർ|touch ടച്ച്|planning പ്ലാനിംഗ്
professor പ്രൊഫസർ|sit സിറ്റ്|crime ക്രൈം|male മെയിൽ|female ഫീമെയിൽ|reality റിയാലിറ്റി|nation നേഷൻ|theory തിയറി|condition കണ്ടീഷൻ|division ഡിവിഷൻ|freedom ഫ്രീഡം|exchange എക്സ്ചേഞ്ച്
fat ഫാറ്റ്|powerful പവർഫുൾ|protection പ്രൊട്ടക്ഷൻ|structure സ്ട്രക്ചർ|infrastructure ഇൻഫ്രാസ്ട്രക്ചർ|count കൗണ്ട്|counter കൗണ്ടർ|scale സ്കെയിൽ|throw ത്രോ|fund ഫണ്ട്|louis ലൂയിസ്
authority അതോറിറ്റി|chris ക്രിസ്|prime പ്രൈം|soul സോൾ|waste വേസ്റ്റ്|edition എഡിഷൻ|method മെത്തേഡ്|option ഓപ്ഷൻ|item ഐറ്റം|joe ജോ|journal ജേണൽ|tough ടഫ്|treat ട്രീറ്റ്
treatment ട്രീറ്റ്മെന്റ്|violence വയലൻസ്|violent വയലന്റ്|youth യൂത്ത്|bay ബേ|core കോർ|guard ഗാർഡ്|lee ലീ|nuclear ന്യൂക്ലിയർ|harry ഹാരി|quarter ക്വാർട്ടർ|shape ഷേപ്പ്|upper അപ്പർ|valley വാലി
advance അഡ്വാൻസ്|advanced അഡ്വാൻസ്ഡ്|industry ഇൻഡസ്ട്രി|industrial ഇൻഡസ്ട്രിയൽ|beer ബിയർ|command കമാൻഡ്|commander കമാൻഡർ|intelligence ഇന്റലിജൻസ്|intelligent ഇന്റലിജന്റ്
republican റിപ്പബ്ലിക്കൻ|suit സ്യൂട്ട്|minimum മിനിമം|maximum മാക്സിമം|supreme സുപ്രീം|survey സർവേ|stuck സ്റ്റക്ക്|device ഡിവൈസ്|platform പ്ലാറ്റ്ഫോം|schedule ഷെഡ്യൂൾ|scientific സയന്റിഫിക്
scientist സയന്റിസ്റ്റ്|squad സ്ക്വാഡ്|hole ഹോൾ|whole ഹോൾ|pack പാക്ക്|packet പാക്കറ്റ്|sharing ഷെയറിംഗ്|storm സ്റ്റോം|sub സബ്|property പ്രോപ്പർട്ടി|properties പ്രോപ്പർട്ടീസ്|taylor ടെയ്ലർ
urban അർബൻ|conflict കോൺഫ്ലിക്റ്റ്|corporate കോർപറേറ്റ്|revenue റവന്യൂ|vision വിഷൻ|crisis ക്രൈസിസ്|kingdom കിംഗ്ഡം|minor മൈനർ|selection സെലക്ഷൻ|selected സെലക്ടഡ്|theme തീം|wave വേവ്
alcohol ആൽക്കഹോൾ|medium മീഡിയം|extreme എക്സ്ട്രീം|extremely എക്സ്ട്രീംലി|reserve റിസർവ്|blow ബ്ലോ|random റാൻഡം|chemical കെമിക്കൽ|fruit ഫ്രൂട്ട്|depression ഡിപ്രഷൻ|grace ഗ്രേസ്
pattern പാറ്റേൺ|promote പ്രൊമോട്ട്|promotion പ്രൊമോഷൻ|circle സർക്കിൾ|factory ഫാക്ടറി|empire എംപയർ|quit ക്വിറ്റ്|quiet ക്വയറ്റ്|quite ക്വൈറ്റ്|wet വെറ്റ്|protein പ്രോട്ടീൻ|sample സാമ്പിൾ
sydney സിഡ്നി|pilot പൈലറ്റ്|aim എയിം|fee ഫീ|fees ഫീസ്|musical മ്യൂസിക്കൽ|document ഡോക്യുമെന്റ്|hanging ഹാംഗിംഗ്|formation ഫോർമേഷൻ|philosophy ഫിലോസഫി|universal യൂണിവേഴ്സൽ
practical പ്രാക്ടിക്കൽ|rape റേപ്പ്|supply സപ്ലൈ|supplies സപ്ലൈസ്|mirror മിറർ|process പ്രോസസ്|processing പ്രോസസിംഗ്|superior സുപ്പീരിയർ|bonus ബോണസ്|discovery ഡിസ്കവറി|duke ഡ്യൂക്ക്
hungry ഹംഗ്രി|publication പബ്ലിക്കേഷൻ|publisher പബ്ലിഷർ|publishing പബ്ലിഷിംഗ്|fiction ഫിക്ഷൻ|harris ഹാരിസ്|ideal ഐഡിയൽ|passion പാഷൻ|charlie ചാർളി|commissioner കമ്മീഷണർ|confident കോൺഫിഡന്റ്
confidence കോൺഫിഡൻസ്|horror ഹൊറർ|label ലേബൽ|welfare വെൽഫെയർ|wire വയർ|wireless വയർലെസ്|alright ഓൾറൈറ്റ്|moscow മോസ്കോ|walk വാക്ക്|walking വാക്കിംഗ്|walker വാക്കർ|arthur ആർതർ|bureau ബ്യൂറോ
dragon ഡ്രാഗൺ|dutch ഡച്ച്|remote റിമോട്ട്|telephone ടെലിഫോൺ|columbia കൊളംബിയ|rugby റഗ്ബി|disney ഡിസ്നി|angle ആംഗിൾ|mill മിൽ|currency കറൻസി|hook ഹുക്ക്|hunt ഹണ്ട്|hunter ഹണ്ടർ
hunting ഹണ്ടിംഗ്|programming പ്രോഗ്രാമിംഗ്|heritage ഹെറിറ്റേജ്|ambassador അംബാസഡർ|corruption കറപ്ഷൻ|heroes ഹീറോസ്|impression ഇംപ്രഷൻ|wolf വുൾഫ്|agriculture അഗ്രികൾച്ചർ
agricultural അഗ്രികൾച്ചറൽ|commonwealth കോമൺവെൽത്ത്|fame ഫെയിം|came കെയിം|progress പ്രോഗ്രസ്|progressive പ്രോഗ്രസീവ്|conservation കൺസർവേഷൻ|mechanic മെക്കാനിക്|mechanical മെക്കാനിക്കൽ
mechanism മെക്കാനിസം|satellite സാറ്റലൈറ്റ്|santa സാന്താ|frozen ഫ്രോസൺ|punch പഞ്ച്|tissue ടിഷ്യു|virtual വെർച്വൽ|bite ബൈറ്റ്|jazz ജാസ്|laboratory ലബോറട്ടറി|agenda അജണ്ട|cape കേപ്പ്|summit സമ്മിറ്റ്
warrior വാരിയർ|carrier കാരിയർ|career കരിയർ|fool ഫൂൾ|philippines ഫിലിപ്പീൻസ്|ton ടൺ|knight നൈറ്റ്|slip സ്ലിപ്പ്|firing ഫയറിംഗ്|quest ക്വസ്റ്റ്|request റിക്വസ്റ്റ്|radiation റേഡിയേഷൻ
barry ബാരി|cooper കൂപ്പർ|federation ഫെഡറേഷൻ|guardian ഗാർഡിയൻ|spectrum സ്പെക്ട്രം|aids എയ്ഡ്സ്|danny ഡാനി|inspector ഇൻസ്പെക്ടർ|inspection ഇൻസ്പെക്ഷൻ|carl കാൾ|copyright കോപ്പിറൈറ്റ്
divine ഡിവൈൻ|nelson നെൽസൺ|neutral ന്യൂട്രൽ|treasury ട്രഷറി|baker ബേക്കർ|baking ബേക്കിംഗ്|brush ബ്രഷ്|casual കാഷ്വൽ|discipline ഡിസിപ്ലിൻ|mario മാരിയോ|syndrome സിൻഡ്രോം|ultra അൾട്രാ|bobby ബോബി
canal കനാൽ|christopher ക്രിസ്റ്റഫർ|cruise ക്രൂയിസ്|detective ഡിറ്റക്ടീവ്|duck ഡക്ക്|highlight ഹൈലൈറ്റ്|robinson റോബിൻസൺ|chronic ക്രോണിക്|would വുഡ്|could കുഡ്|should ഷുഡ്|really റിയലി
being ബീയിംഗ്|through ത്രൂ|something സംതിംഗ്|someone സംവൺ|somebody സംബഡി|sometimes സംടൈംസ്|somewhere സംവേർ|everything എവരിതിംഗ്|everybody എവരിബഡി|everywhere എവരിവേർ|anything എനിതിംഗ്
anyone എനിവൺ|anyway എനിവേ|both ബോത്ത്|around എറൗണ്ട്|find ഫൈൻഡ്|finding ഫൈൻഡിംഗ്|does ഡസ്|thing തിംഗ്|things തിംഗ്സ്|think തിങ്ക്|thinking തിങ്കിംഗ്|thought തോട്ട്|thoughts തോട്ട്സ്
found ഫൗണ്ട്|founder ഫൗണ്ടർ|sure ഷുവർ|keep കീപ്പ്|keeping കീപ്പിംഗ്|money മണി|away എവേ|doing ഡൂയിംഗ്|few ഫ്യൂ|getting ഗെറ്റിംഗ്|looking ലുക്കിംഗ്|enough ഇനഫ്|making മേക്കിംഗ്|maker മേക്കർ
yet യെറ്റ്|once വൺസ്|later ലേറ്റർ|trying ട്രൈയിംഗ്|using യൂസിംഗ്|kind കൈൻഡ്|least ലീസ്റ്റ്|able ഏബിൾ|talk ടോക്ക്|talking ടോക്കിംഗ്|given ഗിവൺ|giving ഗിവിംഗ്|become ബികം|coming കമിംഗ്
started സ്റ്റാർട്ടഡ്|starting സ്റ്റാർട്ടിംഗ്|start സ്റ്റാർട്ട്|taking ടേക്കിംഗ്|taken ടേക്കൺ|wrong റോങ്ങ്|else എൽസ്|pretty പ്രെറ്റി|remember റിമംബർ|playing പ്ലേയിംഗ്
understand അണ്ടർസ്റ്റാൻഡ്|understanding അണ്ടർസ്റ്റാൻഡിംഗ്|underground അണ്ടർഗ്രൗണ്ട്|possible പോസിബിൾ|impossible ഇംപോസിബിൾ|due ഡ്യൂ|saw സോ|future ഫ്യൂച്ചർ|reason റീസൺ|yourself യുവർസെൽഫ്
behind ബിഹൈൻഡ്|bring ബ്രിംഗ്|example എക്സാമ്പിൾ|gave ഗേവ്|hear ഹിയർ|hearing ഹിയറിംഗ്|especially എസ്പെഷ്യലി|period പിരീഡ്|position പൊസിഷൻ|gone ഗോൺ|interest ഇന്ററസ്റ്റ്|interested ഇന്ററസ്റ്റഡ്
interesting ഇന്ററസ്റ്റിംഗ്|exactly എക്സാക്റ്റ്ലി|value വാല്യൂ|evidence എവിഡൻസ്|whatever വാട്ടെവർ|eat ഈറ്റ്|eating ഈറ്റിംഗ്|paid പെയ്ഡ്|range റേഞ്ച്|attention അറ്റൻഷൻ|complete കംപ്ലീറ്റ്
completely കംപ്ലീറ്റ്ലി|completed കംപ്ലീറ്റഡ്|oil ഓയിൽ|title ടൈറ്റിൽ|decision ഡിസിഷൻ|decide ഡിസൈഡ്|situation സിറ്റുവേഷൻ|continue കണ്ടിന്യൂ|race റേസ്|racer റേസർ|daily ഡെയ്ലി
difficult ഡിഫിക്കൽറ്റ്|figure ഫിഗർ|huge ഹ്യൂജ്|listen ലിസൺ|listening ലിസണിംഗ്|create ക്രിയേറ്റ്|creations ക്രിയേഷൻസ്|creators ക്രിയേറ്റേഴ്സ്|recently റീസന്റ്ലി|recent റീസന്റ്
capital ക്യാപിറ്റൽ|population പോപ്പുലേഷൻ|campaign ക്യാമ്പയിൻ|individual ഇൻഡിവിജ്വൽ|leading ലീഡിംഗ്|previous പ്രീവിയസ്|absolutely അബ്സല്യൂട്ട്ലി|leaving ലീവിംഗ്|favorite ഫേവറിറ്റ്
favourite ഫേവറിറ്റ്|income ഇൻകം|statement സ്റ്റേറ്റ്മെന്റ്|calling കോളിംഗ്|knowledge നോളജ്|subject സബ്ജക്ട്|object ഒബ്ജക്റ്റ്|wow വൗ|author ഓതർ|fear ഫിയർ|fit ഫിറ്റ്|generally ജനറലി
material മെറ്റീരിയൽ|opportunity ഓപ്പർച്യൂണിറ്റി|product പ്രൊഡക്ട്|products പ്രൊഡക്ട്സ്|regular റെഗുലർ|annual ആനുവൽ|battle ബാറ്റിൽ|brain ബ്രെയിൻ|hurt ഹർട്ട്|opinion ഒപ്പീനിയൻ
seriously സീരിയസ്ലി|successful സക്സസ്ഫുൾ|administration അഡ്മിനിസ്ട്രേഷൻ|direction ഡയറക്ഷൻ|directly ഡയറക്ട്ലി|directed ഡയറക്റ്റഡ്|fighting ഫൈറ്റിംഗ്|imagine ഇമാജിൻ|latest ലേറ്റസ്റ്റ്
competition കോമ്പറ്റീഷൻ|literally ലിറ്ററലി|speaking സ്പീക്കിംഗ്|damage ഡാമേജ്|doubt ഡൗട്ട്|advice അഡ്വൈസ്|purpose പർപ്പസ്|drug ഡ്രഗ്|environment എൻവയോൺമെന്റ്|meaning മീനിംഗ്|mean മീൻ
trial ട്രയൽ|claim ക്ലെയിം|accept അക്സെപ്റ്റ്|actual ആക്ച്വൽ|religious റിലീജിയസ്|religion റിലീജിയൻ|serve സെർവ്|bottom ബോട്ടം|famous ഫേമസ്|traditional ട്രഡീഷണൽ|tradition ട്രഡീഷൻ|twice ട്വൈസ്
missed മിസ്ഡ്|realise റിയലൈസ്|realize റിയലൈസ്|separate സെപ്പറേറ്റ്|faith ഫെയ്ത്ത്|draw ഡ്രോ|dude ഡ്യൂഡ്|obviously ഒബ്വിയസ്ലി|dangerous ഡേഞ്ചറസ്|handle ഹാൻഡിൽ|trouble ട്രബിൾ
advantage അഡ്വാന്റേജ്|aware അവെയർ|awareness അവയർനെസ്|influence ഇൻഫ്ലുവൻസ്|produce പ്രൊഡ്യൂസ്|proud പ്രൗഡ്|rare റെയർ|connection കണക്ഷൻ|connect കണക്ട്|wake വേക്ക്|conversation കോൺവർസേഷൻ
technical ടെക്നിക്കൽ|technician ടെക്നീഷ്യൻ|technique ടെക്നിക്|tech ടെക്|unique യുണീക്|variety വെറൈറ്റി|weapon വെപ്പൺ|appreciate അപ്രീഷിയേറ്റ്|excited എക്സൈറ്റഡ്|mad മാഡ്|strategy സ്ട്രാറ്റജി
audience ഓഡിയൻസ്|description ഡിസ്ക്രിപ്ഷൻ|honest ഓണസ്റ്റ്|solid സോളിഡ്|clothes ക്ലോത്ത്സ്|clothing ക്ലോത്തിംഗ്|fuel ഫ്യുവൽ|initial ഇനീഷ്യൽ|pair പെയർ|plane പ്ലെയിൻ|proper പ്രോപ്പർ
useful യൂസ്ഫുൾ|alternative ആൾട്ടർനേറ്റീവ്|cheap ചീപ്പ്|discussion ഡിസ്കഷൻ|discuss ഡിസ്കസ്|drinking ഡ്രിങ്കിംഗ്|drink ഡ്രിങ്ക്|policy പോളിസി|terrible ടെറിബിൾ|tired ടയേർഡ്|element എലമെന്റ്
labour ലേബർ|labor ലേബർ|profit പ്രോഫിറ്റ്|launch ലോഞ്ച്|launching ലോഞ്ചിംഗ്|suddenly സഡൻലി|communication കമ്മ്യൂണിക്കേഷൻ|exercise എക്സർസൈസ്|flow ഫ്ലോ|girlfriend ഗേൾഫ്രണ്ട്
boyfriend ബോയ്ഫ്രണ്ട്|joke ജോക്ക്|smoke സ്മോക്ക്|smoking സ്മോക്കിംഗ്|mistake മിസ്റ്റേക്ക്|angry ആംഗ്രി|candidate കാൻഡിഡേറ്റ്|comfort കംഫർട്ട്|comfortable കംഫർട്ടബിൾ|strike സ്ട്രൈക്ക്
equal ഈക്വൽ|fake ഫേക്ക്|hit ഹിറ്റ്|journey ജേർണി|aircraft എയർക്രാഫ്റ്റ്|fault ഫോൾട്ട്|temperature ടെമ്പറേച്ചർ|basically ബേസിക്കലി|blame ബ്ലെയിം|bowl ബൗൾ|experienced എക്സ്പീരിയൻസ്ഡ്
inspired ഇൻസ്പയേർഡ്|unfortunately അൺഫോർച്യുണേറ്റ്ലി|combination കോമ്പിനേഷൻ|essential എസൻഷ്യൽ|fail ഫെയിൽ|perfectly പെർഫെക്റ്റ്ലി|recommend റെക്കമെൻഡ്|newspaper ന്യൂസ്പേപ്പർ|switch സ്വിച്ച്
adult അഡൽട്ട്|careful കെയർഫുൾ|deserve ഡിസേർവ്|warning വാണിംഗ്|definition ഡെഫനിഷൻ|represent റെപ്രസെന്റ്|sentence സെന്റൻസ്|category കാറ്റഗറി|permanent പെർമനന്റ്|personally പേഴ്സണലി
personality പേഴ്സണാലിറ്റി|pleasure പ്ലഷർ|tight ടൈറ്റ്|combat കോംബാറ്റ്|expert എക്സ്പെർട്ട്|hopefully ഹോപ്ഫുള്ളി|perspective പെർസ്പെക്ടീവ്|revolution റെവല്യൂഷൻ|severe സിവിയർ|concert കൺസേർട്ട്
crash ക്രാഷ്|dirty ഡേർട്ടി|expression എക്സ്പ്രഷൻ|expressions എക്സ്പ്രഷൻസ്|manner മാനർ|maintenance മെയിന്റനൻസ്|existence എക്സിസ്റ്റൻസ്|shame ഷെയിം|absolute അബ്സല്യൂട്ട്
advertising അഡ്വർടൈസിംഗ്|advertisement അഡ്വർടൈസ്മെന്റ്|baseball ബേസ്ബോൾ|basketball ബാസ്കറ്റ്ബോൾ|calm കാം|exciting എക്സൈറ്റിംഗ്|sight സൈറ്റ്|height ഹൈറ്റ്|raw റോ|marine മറൈൻ|suffer സഫർ
suffering സഫറിംഗ്|ultimate അൾട്ടിമേറ്റ്|decade ഡെക്കേഡ്|introduction ഇൻട്രൊഡക്ഷൻ|shipping ഷിപ്പിംഗ്|tall ടോൾ|exact എക്സാക്റ്റ്|defeat ഡിഫീറ്റ്|quote ക്വോട്ട്|quotes ക്വോട്ട്സ്|tie ടൈ
valuable വാല്യുബിൾ|approval അപ്രൂവൽ|burning ബേണിംഗ്|operate ഓപ്പറേറ്റ്|outstanding ഔട്ട്സ്റ്റാൻഡിംഗ്|permission പെർമിഷൻ|reply റിപ്ലൈ|shoulder ഷോൾഡർ|shower ഷവർ|wheel വീൽ
celebrate സെലിബ്രേറ്റ്|celebrity സെലിബ്രിറ്റി|repeat റിപ്പീറ്റ്|settlement സെറ്റിൽമെന്റ്|meal മീൽ|rescue റെസ്ക്യൂ|temporary ടെമ്പററി|circuit സർക്യൂട്ട്|confused കൺഫ്യൂസ്ഡ്|confusion കൺഫ്യൂഷൻ
everyday എവരിഡേ|reputation റെപ്യൂട്ടേഷൻ|situations സിറ്റുവേഷൻസ്|strongly സ്ട്രോങ്ങ്ലി|assessment അസസ്മെന്റ്|atmosphere അറ്റ്മോസ്ഫിയർ|contrast കോൺട്രാസ്റ്റ്|brightness ബ്രൈറ്റ്നസ്
extension എക്സ്റ്റൻഷൻ|loose ലൂസ്|soldier സോൾജിയർ|charity ചാരിറ്റി|compare കമ്പയർ|trail ട്രെയിൽ|horrible ഹൊറിബിൾ|procedure പ്രൊസീജിയർ|retired റിട്ടയേർഡ്|shadow ഷാഡോ|tape ടേപ്പ്|wage വേജ്
wing വിംഗ്|avenue അവന്യൂ|boring ബോറിംഗ്|commitment കമ്മിറ്റ്മെന്റ്|custom കസ്റ്റം|electricity ഇലക്ട്രിസിറ്റി|locked ലോക്ക്ഡ്|plain പ്ലെയിൻ|anger ആംഗർ|architecture ആർക്കിടെക്ചർ
architect ആർക്കിടെക്റ്റ്|capture ക്യാപ്ചർ|captured ക്യാപ്ചേർഡ്|ceremony സെറിമണി|nervous നെർവസ്|prayer പ്രയർ|stomach സ്റ്റൊമക്ക്|studying സ്റ്റഡിയിംഗ്|boost ബൂസ്റ്റ്|dust ഡസ്റ്റ്
evolution എവല്യൂഷൻ|institution ഇൻസ്റ്റിറ്റ്യൂഷൻ|knife നൈഫ്|priority പ്രയോറിറ്റി|decent ഡീസന്റ്|elite എലൈറ്റ്|landing ലാൻഡിംഗ്|spiritual സ്പിരിച്വൽ|sudden സഡൻ|bother ബോതർ|citizen സിറ്റിസൺ
damaged ഡാമേജ്ഡ്|idiot ഇഡിയറ്റ്|lifetime ലൈഫ്ടൈം|liquid ലിക്വിഡ്|narrow നാരോ|roger റോജർ|efficiency എഫിഷ്യൻസി|experiment എക്സ്പെരിമെന്റ്|valid വാലിഡ്|funeral ഫ്യൂണറൽ|honour ഓണർ
instruction ഇൻസ്ട്രക്ഷൻ|introduce ഇൻട്രൊഡ്യൂസ്|matthew മാത്യു|routine റുട്ടീൻ|scary സ്കെയറി|survival സർവൈവൽ|achievement അച്ചീവ്മെന്റ്|divorce ഡിവോഴ്സ്|headquarters ഹെഡ്ക്വാർട്ടേഴ്സ്
objective ഒബ്ജക്റ്റീവ്|tube ട്യൂബ്|exception എക്സെപ്ഷൻ|gorgeous ഗോർജിയസ്|johnny ജോണി|leather ലെതർ|absence ആബ്സൻസ്|athlete അത്ലറ്റ്|contribution കോൺട്രിബ്യൂഷൻ|delicious ഡെലീഷ്യസ്
monitoring മോണിറ്ററിംഗ്|principle പ്രിൻസിപ്പിൾ|punishment പണിഷ്മെന്റ്|tail ടെയിൽ|arena അരീന|boots ബൂട്ട്സ്|compensation കോമ്പൻസേഷൻ|elementary എലിമെന്ററി|guidance ഗൈഡൻസ്|infection ഇൻഫെക്ഷൻ
precious പ്രഷ്യസ്|preparation പ്രിപ്പറേഷൻ|residential റസിഡൻഷ്യൽ|resident റസിഡന്റ്|reward റിവാർഡ്|shore ഷോർ|uniform യൂണിഫോം|cure ക്യൂർ|faculty ഫാക്കൽറ്റി|humanity ഹ്യുമാനിറ്റി
innovation ഇന്നൊവേഷൻ|manual മാനുവൽ|versus വേഴ്സസ്|announcement അനൗൺസ്മെന്റ്|arrange അറേഞ്ച്|arrangement അറേഞ്ച്മെന്റ്|arrangements അറേഞ്ച്മെന്റ്സ്|footage ഫൂട്ടേജ്|midnight മിഡ്നൈറ്റ്
presentation പ്രസന്റേഷൻ|symbol സിംബൽ|cooperation കോഓപ്പറേഷൻ|enable ഇനേബിൾ|fortune ഫോർച്യൂൺ|goodbye ഗുഡ്ബൈ|regime റെജീം|slide സ്ലൈഡ്|talented ടാലന്റഡ്|talent ടാലന്റ്|touched ടച്ച്ഡ്
touching ടച്ചിംഗ്|alien ഏലിയൻ|estimate എസ്റ്റിമേറ്റ്|execution എക്സിക്യൂഷൻ|lifestyle ലൈഫ്സ്റ്റൈൽ|lighting ലൈറ്റിംഗ്|lightning ലൈറ്റ്നിംഗ്|relax റിലാക്സ്|relaxation റിലാക്സേഷൻ
sacrifice സാക്രിഫൈസ്|volunteer വോളന്റിയർ|bloody ബ്ലഡി|dual ഡ്യുവൽ|feeding ഫീഡിംഗ്|mature മെച്യൂർ|peaceful പീസ്ഫുൾ|prevention പ്രിവൻഷൻ|promoting പ്രൊമോട്ടിംഗ്|revenge റിവഞ്ച്
satisfied സാറ്റിസ്ഫൈഡ്|specialist സ്പെഷ്യലിസ്റ്റ്|stranger സ്ട്രേഞ്ചർ|surprising സർപ്രൈസിംഗ്|auction ഓക്ഷൻ|bond ബോണ്ട്|challenging ചലഞ്ചിംഗ്|cleveland ക്ലീവ്ലാൻഡ്|counting കൗണ്ടിംഗ്
hilarious ഹിലേറിയസ്|improvement ഇംപ്രൂവ്മെന്റ്|improve ഇംപ്രൂവ്|parallel പാരലൽ|passage പാസേജ്|traveling ട്രാവലിംഗ്|travelling ട്രാവലിംഗ്|tune ട്യൂൺ|announce അനൗൺസ്|autumn ഓട്ടം|border ബോർഡർ
cameron കാമറൂൺ|controversy കോൺട്രവേഴ്സി|examination എക്സാമിനേഷൻ|mutual മ്യൂച്വൽ|requirement റിക്വയർമെന്റ്|venture വെഞ്ച്വർ|virtually വെർച്വലി|employer എംപ്ലോയർ|employee എംപ്ലോയി
guidelines ഗൈഡ്ലൈൻസ്|inquiry എൻക്വയറി|enquiry എൻക്വയറി|mercy മേഴ്സി|rating റേറ്റിംഗ്|signature സിഗ്നേച്ചർ|tracking ട്രാക്കിംഗ്|tribute ട്രിബ്യൂട്ട്|venue വെന്യൂ|artificial ആർട്ടിഫിഷ്യൽ
deposit ഡെപ്പോസിറ്റ്|destination ഡെസ്റ്റിനേഷൻ|functional ഫങ്ഷണൽ|habit ഹാബിറ്റ്|jealous ജെലസ്|lazy ലേസി|popularity പോപ്പുലാരിറ്റി|spy സ്പൈ|suggestion സജഷൻ|suspense സസ്പെൻസ്|tunnel ടണൽ
complaint കംപ്ലയിന്റ്|dominant ഡോമിനന്റ്|legendary ലെജൻഡറി|legend ലെജൻഡ്|palm പാം|affordable അഫോർഡബിൾ|eagle ഈഗിൾ|explosion എക്സ്പ്ലോഷൻ|imagination ഇമാജിനേഷൻ|portrait പോർട്രെയ്റ്റ്
unity യൂണിറ്റി|viewers വ്യൂവേഴ്സ്|viewer വ്യൂവർ|backup ബാക്കപ്പ്|clever ക്ലെവർ|dish ഡിഷ്|fence ഫെൻസ്|transaction ട്രാൻസാക്ഷൻ|transformation ട്രാൻസ്ഫോർമേഷൻ|veteran വെറ്ററൻ|cave കേവ്
cheating ചീറ്റിംഗ്|cheat ചീറ്റ്|constructor കൺസ്ട്രക്ടർ|contractor കോൺട്രാക്ടർ|contract കോൺട്രാക്ട്|juli ജൂലി|zeba സെബ|jency ജെൻസി|nadiya നാദിയ|nadia നാദിയ
how ഹൗ|him ഹിം|did ഡിഡ്|those ദോസ്|while വൈൽ|such സച്ച്|better ബെറ്റർ|since സിൻസ്|must മസ്റ്റ്|might മൈറ്റ്|until അൺടിൽ|called കോൾഡ്|having ഹാവിംഗ്|told ടോൾഡ്|based ബേസ്ഡ്|though ദോ|maybe മേയ്ബി|within വിത്തിൻ|ago എഗോ|often ഓഫൺ|pay പേ|almost ഓൾമോസ്റ്റ്|known നോൺ|along എലോംഗ്|saying സേയിംഗ്|yeah യാ|cause കോസ്|ask ആസ്ക്|either ഈതർ
rather റാതർ|among എമംഗ്|myself മൈസെൽഫ്|asked ആസ്ക്ഡ്|fun ഫൺ|gonna ഗോണ|former ഫോർമർ|heard ഹേർഡ്|across അക്രോസ്|held ഹെൽഡ്|moment മൊമെന്റ്|played പ്ലേയ്ഡ്|term ടേം|goes ഗോസ്|killed കിൽഡ്|above എബവ്|knew ന്യൂ|likely ലൈക്ക്ലി|happen ഹാപ്പൻ|hold ഹോൾഡ്|needed നീഡഡ്|guess ഗസ്|longer ലോംഗർ|tried ട്രൈഡ്|worked വർക്ക്ഡ്|worth വർത്ത്
became ബികെയിം|amount എമൗണ്ട്|felt ഫെൽറ്റ്|upon അപ്പോൺ|looked ലുക്ക്ഡ്|hell ഹെൽ|itself ഇറ്റ്സെൽഫ്|enjoy എൻജോയ്|entire എന്റയർ|kill കിൽ|turned ടേൺഡ്|choice ചോയ്സ്|simply സിംപ്ലി|whose ഹൂസ്|forget ഫോർഗെറ്റ്|okay ഓക്കേ|below ബിലോ|sleep സ്ലീപ്പ്|seeing സീയിംഗ്|visit വിസിറ്റ്|wrote റോട്ട്|growth ഗ്രോത്ത്|speak സ്പീക്ക്
except എക്സെപ്റ്റ്|spent സ്പെന്റ്|ahead എഹെഡ്|allow അലൗ|expect എക്സ്പെക്റ്റ്|moved മൂവ്ഡ്|plan പ്ലാൻ|kept കെപ്റ്റ്|loved ലവ്ഡ്|nearly നിയർലി|unless അൺലെസ്|post പോസ്റ്റ്|posted പോസ്റ്റഡ്|sold സോൾഡ്|spend സ്പെൻഡ്|asking ആസ്കിംഗ്|cost കോസ്റ്റ്|gotta ഗോട്ട|named നെയിംഡ്|nobody നോബഡി|meant മെന്റ്|stupid സ്റ്റുപ്പിഡ്|none നൺ
trump ട്രംപ്|worst വേഴ്സ്റ്റ്|effort എഫർട്ട്|end എൻഡ്|ended എൻഡഡ്|ending എൻഡിംഗ്|older ഓൾഡർ|oldest ഓൾഡസ്റ്റ്|passed പാസ്ഡ്|bought ബോട്ട്|choose ചൂസ്|easily ഈസിലി|thus ദസ്|caught കോട്ട്|gay ഗേ|glad ഗ്ലാഡ്|shown ഷോൺ|fully ഫുള്ളി|highly ഹൈലി|worse വേഴ്സ്|caused കോസ്ഡ്|helped ഹെൽപ്ഡ്|lived ലിവ്ഡ്|lot ലോട്ട്|avoid അവോയ്ഡ്
catch ക്യാച്ച്|truly ട്രൂലി|murder മർഡർ|showed ഷോഡ്|appear അപ്പിയർ|broke ബ്രോക്ക്|fell ഫെൽ|losing ലൂസിംഗ്|opened ഓപ്പൺഡ്|placed പ്ലേസ്ഡ്|prior പ്രയോർ|signed സൈൻഡ്|whom ഹൂം|agreed എഗ്രീഡ്|begin ബിഗിൻ|begun ബിഗൺ|lie ലൈ|lying ലൈയിംഗ്|raised റെയ്സ്ഡ്|worry വറി|forced ഫോഴ്സ്ഡ്|fourth ഫോർത്ത്|fifth ഫിഫ്ത്ത്|sixth സിക്സ്ത്ത്
mostly മോസ്റ്റ്ലി|remain റിമെയിൻ|arm ആം|armed ആംഡ്|failed ഫെയിൽഡ്|larger ലാർജർ|push പുഷ്|pushed പുഷ്ഡ്|seemed സീംഡ്|basis ബേസിസ്|served സെർവ്ഡ്|spread സ്പ്രെഡ്|weird വിയേഡ്|prison പ്രിസൺ|firm ഫേം|indeed ഇൻഡീഡ്|leaves ലീവ്സ്|till ടിൽ|apart അപ്പാർട്ട്|birth ബർത്ത്|onto ഓൺടു|prove പ്രൂവ്|proved പ്രൂവ്ഡ്|proven പ്രൂവൺ|skill സ്കിൽ
alive എലൈവ്|card കാർഡ്|easier ഈസിയർ|fellow ഫെലോ|liked ലൈക്ക്ഡ്|owned ഓൺഡ്|aid എയ്ഡ്|buying ബയിംഗ്|fix ഫിക്സ്|fixed ഫിക്സ്ഡ്|paying പേയിംഗ്|bigger ബിഗ്ഗർ|evil ഈവിൾ|injury ഇഞ്ചുറി|model മോഡൽ|stated സ്റ്റേറ്റഡ്|closer ക്ലോസർ|exist എക്സിസ്റ്റ്|issued ഇഷ്യൂഡ്|joined ജോയിൻഡ്|jones ജോൺസ്|reduce റെഡ്യൂസ്|step സ്റ്റെപ്പ്|fact ഫാക്ട്
picked പിക്ക്ഡ്|pick പിക്ക്|piece പീസ്|plenty പ്ലെന്റി|toward ടുവാർഡ്|duty ഡ്യൂട്ടി|duties ഡ്യൂട്ടീസ്|plant പ്ലാന്റ്|remove റിമൂവ്|afraid അഫ്രെയ്ഡ്|enemy എനിമി|ensure എൻഷുവർ|fill ഫിൽ|filled ഫിൽഡ്|limit ലിമിറ്റ്|win വിൻ|debt ഡെറ്റ്|grew ഗ്രൂ|grown ഗ്രോൺ|honor ഓണർ|jump ജംപ്|jumped ജംപ്ഡ്|list ലിസ്റ്റ്|listed ലിസ്റ്റഡ്
noted നോട്ടഡ്|tree ട്രീ|formed ഫോംഡ്|taught ടോട്ട്|adding ആഡിംഗ്|boston ബോസ്റ്റൺ|factor ഫാക്ടർ|hope ഹോപ്പ്|hoped ഹോപ്പ്ഡ്|hoping ഹോപ്പിംഗ്|pulled പുൾഡ്|saved സേവ്ഡ്|saving സേവിംഗ്|test ടെസ്റ്റ്|tested ടെസ്റ്റഡ്|walked വാക്ക്ഡ്|abuse അബ്യൂസ്|laugh ലാഫ്|sector സെക്ടർ|tax ടാക്സ്|act ആക്ട്|acted ആക്റ്റഡ്|faster ഫാസ്റ്റർ|lay ലേ
secure സെക്യൂർ|troop ട്രൂപ്പ്|vote വോട്ട്|voted വോട്ടഡ്|voter വോട്ടർ|dying ഡൈയിംഗ്|fired ഫയേഡ്|forgot ഫോർഗോട്ട്|scored സ്കോർഡ്|shot ഷോട്ട്|slowly സ്ലോലി|talked ടോക്ക്ഡ്|tiny ടൈനി|usual യൂഷ്വൽ|chosen ചോസൺ|chose ചോസ്|desire ഡിസയർ|drunk ഡ്രങ്ക്|guilty ഗിൽറ്റി|jewish ജ്യൂയിഷ്|ohio ഒഹായോ|paper പേപ്പർ|spoke സ്പോക്ക്|spoken സ്പോക്കൺ
unable അണേബിൾ|upset അപ്സെറ്റ്|hang ഹാംഗ്|info ഇൻഫോ|row റോ|scared സ്കെയേർഡ്|threat ത്രെറ്റ്|affect അഫക്ട്|deal ഡീൽ|empty എംപ്റ്റി|folk ഫോക്ക്|kinda കൈൻഡ|ryan റയാൻ|admit അഡ്മിറ്റ്|favor ഫേവർ|favour ഫേവർ|heaven ഹെവൻ|teeth ടീത്ത്|afford അഫോർഡ്|assume അസ്യൂം|bunch ബഞ്ച്|harder ഹാർഡർ|prefer പ്രിഫർ|scheme സ്കീം|stood സ്റ്റുഡ്
tend ടെൻഡ്|unlike അൺലൈക്ക്|asset അസറ്റ്|crying ക്രൈയിംഗ്|excuse എക്സ്ക്യൂസ്|latter ലാറ്റർ|room റൂം|victim വിക്ടിം|attend അറ്റൻഡ്|depth ഡെപ്ത്ത്|earn ഏൺ|earned ഏൺഡ്|headed ഹെഡഡ്|nearby നിയർബൈ|noise നോയ്സ്|origin ഒറിജിൻ|ship ഷിപ്പ്|surely ഷുവർലി|drive ഡ്രൈവ്|driven ഡ്രിവൺ|drove ഡ്രോവ്|dumb ഡം|linked ലിങ്ക്ഡ്|manage മാനേജ്
widely വൈഡ്ലി|wider വൈഡർ|burn ബേൺ|burned ബേൺഡ്|drawn ഡ്രോൺ|haha ഹഹ|hardly ഹാർഡ്ലി|hidden ഹിഡൻ|hiding ഹൈഡിംഗ്|pound പൗണ്ട്|put പുട്ട്|reform റിഫോം|seat സീറ്റ്|stay സ്റ്റേ|stayed സ്റ്റേയ്ഡ്|ball ബോൾ|breath ബ്രെത്ത്|brief ബ്രീഫ്|debut ഡെബ്യൂ|grab ഗ്രാബ്|fed ഫെഡ്|loan ലോൺ|nose നോസ്|swear സ്വെയർ|wealth വെൽത്ത്|yard യാർഡ്|aged ഏജ്ഡ്
egg എഗ്ഗ്|facing ഫേസിംഗ്|faced ഫേസ്ഡ്|fairly ഫെയർലി|marked മാർക്ക്ഡ്|visual വിഷ്വൽ|barely ബെയർലി|filed ഫയൽഡ്|fought ഫോട്ട്|gained ഗെയിൻഡ്|rough റഫ്|smell സ്മെൽ|sought സോട്ട്|topic ടോപ്പിക്|ignore ഇഗ്നോർ|sarah സാറ|stable സ്റ്റേബിൾ|brian ബ്രയാൻ|defend ഡിഫൻഡ്|extent എക്സ്റ്റന്റ്|extend എക്സ്റ്റൻഡ്|gap ഗ്യാപ്|gotten ഗോട്ടൺ|harm ഹാം
jew ജ്യൂ|lesson ലെസ്സൺ|occur ഒക്കർ|tear ടിയർ|tied ടൈഡ്|argue ആർഗ്യൂ|argued ആർഗ്യൂഡ്|awful ഓഫുൾ|belief ബിലീഫ്|bound ബൗണ്ട്|jason ജേസൺ|moral മോറൽ|thick തിക്ക്|bar ബാർ|castle കാസിൽ|formal ഫോർമൽ|mind മൈൻഡ്|pass പാസ്|track ട്രാക്ക്|badly ബാഡ്ലി|deeply ഡീപ്ലി|deeper ഡീപ്പർ|muscle മസിൽ|thread ത്രെഡ്|bag ബാഗ്|block ബ്ലോക്ക്
denied ഡിനൈഡ്|pitch പിച്ച്|rear റിയർ|reveal റിവീൽ|assist അസിസ്റ്റ്|behalf ബിഹാഫ്|cop കോപ്പ്|handed ഹാൻഡഡ്|jane ജെയ്ൻ|newly ന്യൂലി|odd ഓഡ്|racist റേസിസ്റ്റ്|racism റേസിസം|racial റേഷ്യൽ|rarely റെയർലി|solve സോൾവ്|struck സ്ട്രക്ക്|trash ട്രാഷ്|ugly അഗ്ലി|vegas വേഗസ്|aspect ആസ്പെക്ട്|banned ബാൻഡ്|crack ക്രാക്ക്|hire ഹയർ|hired ഹയേഡ്
hiring ഹയറിംഗ്|lately ലേറ്റ്ലി|lowest ലോവസ്റ്റ്|mum മം|stole സ്റ്റോൾ|stolen സ്റ്റോളൻ|buried ബറീഡ്|insane ഇൻസെയ്ൻ|obtain ഒബ്ടെയിൻ|pot പോട്ട്|pray പ്രേ|recall റീകോൾ|smooth സ്മൂത്ത്|stop സ്റ്റോപ്പ്|stopped സ്റ്റോപ്പ്ഡ്|thrown ത്രോൺ|abroad അബ്രോഡ്|fallen ഫോളൻ|refuse റെഫ്യൂസ്|silly സില്ലി|belong ബിലോംഗ്|hence ഹെൻസ്|kicked കിക്ക്ഡ്
rock റോക്ക്|shaped ഷേപ്പ്ഡ്|thirty തേർട്ടി|fifty ഫിഫ്റ്റി|whilst വൈൽസ്റ്റ്|fraud ഫ്രോഡ്|gordon ഗോർഡൻ|land ലാൻഡ്|landed ലാൻഡഡ്|merely മിയർലി|ratio റേഷ്യോ|regret റിഗ്രറ്റ്|remind റിമൈൻഡ്|settle സെറ്റിൽ|spell സ്പെൽ|sword സോർഡ്|tongue ടംഗ്|asleep അസ്ലീപ്പ്|cent സെന്റ്|ear ഇയർ|engage എൻഗേജ്|gene ജീൻ|meet മീറ്റ്|regard റിഗാർഡ്
breast ബ്രസ്റ്റ്|expand എക്സ്പാൻഡ്|inch ഇഞ്ച്|knock നോക്ക്|lip ലിപ്പ്|ought ഓട്ട്|ranked റാങ്ക്ഡ്|risk റിസ്ക്|twelve ട്വൽവ്|bear ബെയർ|box ബോക്സ്|flood ഫ്ലഡ്|rally റാലി|text ടെക്സ്റ്റ്|boom ബൂം|column കോളം|commit കമ്മിറ്റ്|drop ഡ്രോപ്പ്|ethnic എത്നിക്|fleet ഫ്ലീറ്റ്|iowa അയോവ|knee നീ|priest പ്രീസ്റ്റ്|ring റിംഗ്|spot സ്പോട്ട്
wooden വുഡൺ|ads ആഡ്സ്|blast ബ്ലാസ്റ്റ്|invest ഇൻവെസ്റ്റ്|board ബോർഡ്|dare ഡെയർ|define ഡിഫൈൻ|domain ഡൊമൈൻ|edited എഡിറ്റഡ്|grave ഗ്രേവ്|packed പാക്ക്ഡ്|ruin റൂയിൻ|ruined റൂയിൻഡ്|steady സ്റ്റെഡി|treaty ട്രീറ്റി|viewed വ്യൂഡ്|affair അഫയർ|bow ബോ|equity ഇക്വിറ്റി|nut നട്ട്|partly പാർട്ട്ലി|phrase ഫ്രേസ്|rated റേറ്റഡ്|round റൗണ്ട്
ruled റൂൾഡ്|ruling റൂളിംഗ്|throat ത്രോട്ട്|wisdom വിസ്ഡം|cited സൈറ്റഡ്|dated ഡേറ്റഡ്|funded ഫണ്ടഡ്|rely റിലൈ|sole സോൾ|wore വോർ|worn വോൺ|worthy വർത്തി|alarm അലാറം|intent ഇന്റന്റ്|seed സീഡ്|space സ്പേസ്|submit സബ്മിറ്റ്|allies അലൈസ്|chaos കേയോസ്|dawn ഡോൺ|margin മാർജിൻ|sized സൈസ്ഡ്|tank ടാങ്ക്|vessel വെസൽ|anime ആനിമെ
backed ബാക്ക്ഡ്|coin കോയിൻ|fiscal ഫിസ്കൽ|nope നോപ്പ്|panic പാനിക്|pursue പർസ്യൂ|scope സ്കോപ്പ്|terror ടെറർ|waited വെയിറ്റഡ്|aimed എയിംഡ്|boat ബോട്ട്|brick ബ്രിക്ക്|host ഹോസ്റ്റ്|hosted ഹോസ്റ്റഡ്|load ലോഡ്|loaded ലോഡഡ്|poem പോയം|read റീഡ്|reading റീഡിംഗ്|refer റെഫർ|rude റൂഡ്|sooner സൂണർ|toy ടോയ്|gather ഗാദർ|laura ലോറ|mama മാമ
noble നോബിൾ|relate റിലേറ്റ്|toxic ടോക്സിക്|wound വൂണ്ട്|burden ബർഡൻ|essay എസ്സേ|pub പബ്|strict സ്ട്രിക്റ്റ്|task ടാസ്ക്|usage യൂസേജ്|utah യൂട്ടാ|beat ബീറ്റ്|beaten ബീറ്റൺ|climb ക്ലൈംബ്|delete ഡിലീറ്റ്|dig ഡിഗ്|fluid ഫ്ലൂയിഡ്|nasty നാസ്റ്റി|outfit ഔട്ട്ഫിറ്റ്|safely സേഫ്ലി|slight സ്ലൈറ്റ്|sue സ്യൂ|twist ട്വിസ്റ്റ്|wind വിൻഡ്
woke വോക്ക്|bitter ബിറ്റർ|blown ബ്ലോൺ|chip ചിപ്പ്|chips ചിപ്സ്|excess എക്സസ്|hawaii ഹവായ്|holder ഹോൾഡർ|hung ഹംഗ്|quoted ക്വോട്ടഡ്|rolled റോൾഡ്|skip സ്കിപ്പ്|snap സ്നാപ്പ്|sort സോർട്ട്|swim സ്വിം|bored ബോർഡ്|bronze ബ്രോൺസ്|caring കെയറിംഗ്|dealt ഡെൽറ്റ്|sana സന|zoo സൂ|quiz ക്വിസ്|enter എന്റർ|play പ്ലേ|this ദിസ്|these ദീസ്
there ദെയർ|with വിത്ത്|without വിത്തൗട്ട്|have ഹാവ്|their ദെയർ|them ദെം|about എബൗട്ട്|against എഗെയ്ൻസ്റ്റ്|most മോസ്റ്റ്|each ഈച്ച്|last ലാസ്റ്റ്|next നെക്സ്റ്റ്|back ബാക്ക്|leave ലീവ്|left ലെഫ്റ്റ്|long ലോംഗ്|short ഷോർട്ട്|truth ട്രൂത്ത്|south സൗത്ത്|north നോർത്ത്|close ക്ലോസ്|watching വാച്ചിംഗ്|see സീ|dog ഡോഗ്|set സെറ്റ്|laid ലെയ്ഡ്|cannot ക്യാനോട്ട്
`;
/** Malayalam words that would be read as others in the way they are mostly typed: "kasu" as കേസ്. And endings that stand by themselves, as they do behind a name: "KSRTC bus il". */
const own = `nanni നന്ദി|sheri ശരി|seri ശരി|evde എവിടെ|ivde ഇവിടെ|avde അവിടെ|njn ഞാൻ|kunje കുഞ്ഞേ|kasu കാശ്|kurachu കുറച്ച്|pettu പെട്ടു|edi എടീ|evdey എവിടെ
janal ജനൽ|swamiye സ്വാമിയേ|sangadana സംഘടന|yesu യേശു|galata ഗലാട്ട|galatta ഗലാട്ട|radhadevi രാധാദേവി|aa ആ|ee ഈ|bhariya ഭാര്യ|albudham അത്ഭുതം|prethekam പ്രത്യേകം|kayicho കഴിച്ചോ|vidyarthikal വിദ്യാർത്ഥികൾ
vere വേറെ|mati മതി|agadham അഗാധം|vaishagam വൈശാഖം|jai ജയ്|jaihind ജയ്ഹിന്ദ്|pwoli പൊളി|powli പൊളി|pwolichu പൊളിച്ചു|chunk ചങ്ക്|chunke ചങ്കേ|chunks ചങ്ക്സ്|il ഇൽ|ile ഇലെ|nu ന്|inu ഇന്|ude ഉടെ|um ഉം`;
/** Short forms that are read letter by letter and have a place of their own in Malayalam texts: mla എംഎൽഎ. */
const forms = `ac atm bbc bjp bsc bsnl cbi cbse cctv cd ceo cpi cpm dj dna dvd dyfi ecg emi fb fm gps gst hss ias icse icu id ipl ips isl isro jcb kfc kseb ksrtc ksu ldf led lic
mba mbbs mla mri msc nda ngo nri ott pdf phd psc pvc pwd rbi sbi sfi sms sslc tv uae udf uk upi usa usb vip`;
const NAMES = 'എ ബി സി ഡി ഇ എഫ് ജി എച്ച് ഐ ജെ കെ എൽ എം എൻ ഒ പി ക്യു ആർ എസ് ടി യു വി ഡബ്ല്യു എക്സ് വൈ സെഡ്'.split(' ');
/** A word by the names of its letters. */
export const spelt = (w: string): string => [...w.toLowerCase()].map((c) => NAMES[c.charCodeAt(0) - 97]).join('');
const pairs = (s: string) => s.trim().split(/[|\n]/).map((e) => e.trim().split(' ') as [string, string]), words = pairs(table);
/** The plural of an English word: ബുക്ക് becomes ബുക്സ്, സർവീസ് സർവീസസ്, എഡിറ്റർ എഡിറ്റേഴ്സ്, സ്റ്റാർ സ്റ്റാർസ്, സ്റ്റോറി സ്റ്റോറീസ്, മൂവി മൂവീസ്, ഹോളിഡേ ഹോളിഡേയ്സ്. */
const plural = ([w, m]: [string, string]): [string, string] => {
  m = m.replace(/ി$/, 'ീ'); if (/[^aeiou]y$/.test(w)) return [w.slice(0, -1) + 'ies', m + 'സ്'];
  if (/[സജചഷശ]്$/.test(m)) return [w + (/(?:s|x|ch|sh)$/.test(w) ? 'es' : 's'), m.slice(0, -1) + 'സ്'];
  if (/[ക-ഹ]ർ$/.test(m) && /(?:[^o][eo]r|[uy]re|[eo][au]r)$/.test(w)) return [w + 's', m.slice(0, -1) + 'േഴ്സ്'];
  if (/ay$/.test(w) && m.endsWith('േ')) return [w + 's', m + 'യ്സ്'];
  return [w + 's', m.replace(/([ക-ഹ])്\1്$/, (d, c) => ('ടറ'.includes(c) ? d : c + '്')) + 'സ്'];
};
// what stands in the lists themselves goes before what the rule makes of them
export const LOANS: ReadonlyMap<string, string> = new Map([...words.filter(([w]) => w.length > 2 && !/[^s]s$/.test(w)).map(plural), ...words, ...pairs(own), ...forms.split(/\s/).map((w): [string, string] => [w, spelt(w)])]);
