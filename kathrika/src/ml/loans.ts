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
johnson ജോൺസൺ|wilson വിൽസൺ|elizabeth എലിസബത്ത്|michael മൈക്കിൾ|charles ചാൾസ്|robert റോബർട്ട്|jackson ജാക്സൺ|martin മാർട്ടിൻ|alex അലക്സ്|albert ആൽബർട്ട്|ashraf അഷ്റഫ്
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
theater തിയേറ്റർ|busstand ബസ്സ്റ്റാൻഡ്|biker ബൈക്കർ|bigboss ബിഗ്ബോസ്|bigil ബിഗിൽ|leg ലെഗ്|villager വില്ലേജർ|vinegar വിനെഗർ|rageesh രാഗേഷ്|ragendu രാഗേന്ദു
nambiar നമ്പ്യാർ|operating ഓപ്പറേറ്റിംഗ്|client ക്ലയന്റ്|helium ഹീലിയം|potassium പൊട്ടാസ്യം|forum ഫോറം|laser ലേസർ|operator ഓപ്പറേറ്റർ|rail റെയിൽ|shuttle ഷട്ടിൽ
excise എക്സൈസ്|folklore ഫോക്ലോർ|banner ബാനർ|persian പേർഷ്യൻ|novels നോവൽസ്|scanner സ്കാനർ|router റൂട്ടർ|cable കേബിൾ|trolley ട്രോളി|cashier കാഷ്യർ|bill ബിൽ
installation ഇൻസ്റ്റലേഷൻ|repair റിപ്പയർ|spare സ്പെയർ|textile ടെക്സ്റ്റൈൽ|boutique ബുട്ടീക്ക്|homeo ഹോമിയോ|nursery നഴ്സറി|playschool പ്ലേസ്കൂൾ|canteen കാന്റീൻ
auditorium ഓഡിറ്റോറിയം|convention കൺവെൻഷൻ|orchestra ഓർക്കസ്ട്ര|anchor ആങ്കർ|costume കോസ്റ്റ്യൂം|platinum പ്ലാറ്റിനം|bracelet ബ്രേസ്ലെറ്റ്|earring ഇയർറിംഗ്|chappal ചപ്പൽ
sandals സാൻഡൽസ്|cosmetics കോസ്മെറ്റിക്സ്|image ഇമേജ്|am ആം|turn ടേൺ|rule റൂൾ|goa ഗോവ|audi ഓഡി|gail ഗെയിൽ
`;
/** Malayalam words that would be read as others in the way they are mostly typed: "kasu" as കേസ്. */
const own = `nanni നന്ദി|sheri ശരി|seri ശരി|evde എവിടെ|ivde ഇവിടെ|avde അവിടെ|njn ഞാൻ|kunje കുഞ്ഞേ|kasu കാശ്|kurachu കുറച്ച്|pettu പെട്ടു|edi എടീ|podi പോടീ|vadi വാടീ|evdey എവിടെ
janal ജനൽ|swamiye സ്വാമിയേ|sangadana സംഘടന|yesu യേശു|galata ഗലാട്ട|galatta ഗലാട്ട|radhadevi രാധാദേവി|aa ആ|ee ഈ|bhariya ഭാര്യ|albudham അത്ഭുതം|prethekam പ്രത്യേകം|kayicho കഴിച്ചോ|vidyarthikal വിദ്യാർത്ഥികൾ
vere വേറെ|mati മതി|agadham അഗാധം|vaishagam വൈശാഖം`;
/** Short forms that are read letter by letter and have a place of their own in Malayalam texts: mla എംഎൽഎ. */
const forms = `ac atm bbc bjp bsc bsnl cbi cbse cctv cd ceo cpi cpm dj dvd dyfi ecg emi fb fm gps gst hss ias icse icu id ipl ips isl isro jcb kfc kseb ksrtc ksu ldf led lic
mba mbbs mla mri msc nda ngo nri ott pdf phd psc pvc pwd rbi sbi sfi sms sslc tv uae udf uk upi usa usb vip`;
const NAMES = 'എ ബി സി ഡി ഇ എഫ് ജി എച്ച് ഐ ജെ കെ എൽ എം എൻ ഒ പി ക്യു ആർ എസ് ടി യു വി ഡബ്ല്യു എക്സ് വൈ സെഡ്'.split(' ');
/** A word by the names of its letters. */
export const spelt = (w: string): string => [...w.toLowerCase()].map((c) => NAMES[c.charCodeAt(0) - 97]).join('');
const pairs = (s: string) => s.trim().split(/[|\n]/).map((e) => e.trim().split(' ') as [string, string]), words = pairs(table);
/** The plural of an English word: ബുക്ക് becomes ബുക്സ്, സർവീസ് സർവീസസ്, എഡിറ്റർ എഡിറ്റേഴ്സ്, സ്റ്റാർ സ്റ്റാർസ്, സ്റ്റോറി സ്റ്റോറീസ്, ഹോളിഡേ ഹോളിഡേയ്സ്. */
const plural = ([w, m]: [string, string]): [string, string] => {
  if (/[^aeiou]y$/.test(w)) return [w.slice(0, -1) + 'ies', m.replace(/ി$/, 'ീ') + 'സ്'];
  if (/[സജചഷശ]്$/.test(m)) return [w + (/(?:s|x|ch|sh)$/.test(w) ? 'es' : 's'), m.slice(0, -1) + 'സ്'];
  if (/[ക-ഹ]ർ$/.test(m) && /(?:[^o][eo]r|[uy]re|[eo][au]r)$/.test(w)) return [w + 's', m.slice(0, -1) + 'േഴ്സ്'];
  if (/ay$/.test(w) && m.endsWith('േ')) return [w + 's', m + 'യ്സ്'];
  return [w + 's', m.replace(/([ക-ഹ])്\1്$/, (d, c) => ('ടറ'.includes(c) ? d : c + '്')) + 'സ്'];
};
// what stands in the lists themselves goes before what the rule makes of them
export const LOANS: ReadonlyMap<string, string> = new Map([...words.filter(([w]) => w.length > 2 && !/[^s]s$/.test(w)).map(plural), ...words, ...pairs(own), ...forms.split(/\s/).map((w): [string, string] => [w, spelt(w)])]);
