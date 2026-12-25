import { beforeAll, describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { known } from '../../src/ml/endings';
import { LOANS } from '../../src/ml/loans';
import { keptIn, MalayalamModel, manglishToMalayalam, staysEnglish, suggest, type Kept } from '../../src/ml/manglish';

let model: MalayalamModel;
beforeAll(() => { model = MalayalamModel.parse(readFileSync(new URL('../../public/data/ml-words.txt', import.meta.url), 'utf8')); });

/** How people really type, with doubling and long vowels as it comes: everyday words, and words that the list does not have. */
const [EVERYDAY, UNKNOWN] = readFileSync(new URL('typed.txt', import.meta.url), 'utf8').split(/^#.*\n/m).slice(1).map((s) => s.trim().split('\n').map((l) => { const [typed, meant] = l.split(' '); return { typed, meant: meant.split('/') }; }));
/** The share of words whose first suggestions, so many of them, have the right one. Those that miss it are named. */
const right = (words: typeof EVERYDAY, among: number) => {
  const miss = words.filter((w) => !suggest(w.typed, model, among).some((s) => w.meant.includes(s)));
  return { share: 1 - miss.length / words.length, miss: miss.map((w) => `${w.typed}: ${suggest(w.typed, model, 3).join(' ')}, not ${w.meant[0]}`) };
};

describe('Manglish typing', () => {
  test('everyday words come out right, and nearly always at once', () => {
    const first = right(EVERYDAY, 1), five = right(EVERYDAY, 5);
    expect(first.share, first.miss.join('\n')).toBeGreaterThan(0.98);
    expect(five.share, five.miss.join('\n')).toBeGreaterThan(0.99);
  });
  test('words that the list does not have come out right as well, most of them', () => {
    expect(UNKNOWN.filter((w) => w.meant.some((m) => model.words.has(m)))).toEqual([]);
    const first = right(UNKNOWN, 1), five = right(UNKNOWN, 5);
    expect(first.share, first.miss.join('\n')).toBeGreaterThan(0.6);
    expect(five.share, five.miss.join('\n')).toBeGreaterThan(0.86);
  });
  test('sounds are heard that people write without their h, with another one or shorter', () => {
    const wanted = 'kadha കഥ|adhava അഥവാ|sugam സുഖം|sugham സുഖം|megam മേഘം|akhosham ആഘോഷം|adikam അധികം|budi ബുദ്ധി|avasta അവസ്ഥ|albhutham അത്ഭുതം|njagal ഞങ്ങൾ|ashamsagal ആശംസകൾ'.split('|').map((s) => s.split(' '));
    expect(wanted.map(([typed]) => [typed, suggest(typed, model, 1)[0]])).toEqual(wanted);
  });
  const reads = (list: string) => { const wanted = list.split('|').map((s) => s.split(' ')); expect(wanted.map(([typed]) => [typed, suggest(typed, model, 1)[0]])).toEqual(wanted); };
  test('g is ഗ, ജ only before e, i and y, and ക, ഖ or ങ്ങ only between vowels', () => {
    reads('garam ഗരം|tags ടാഗ്സ്|vlogs വ്ലോഗ്സ്|hashtag ഹാഷ്ടാഗ്|dogs ഡോഗ്സ്|grab ഗ്രാബ്|gaadi ഗാഡി|mounaragam മൗനരാഗം|vadasserikkara വടശ്ശേരിക്കര|jalagam ജാലകം|angane അങ്ങനെ|gireesh ഗിരീഷ്|geetha ഗീത');
    expect(suggest('gelosi', model, 5).some((w) => w[0] === 'ജ')).toBe(true);
    expect(['galosi', 'gloosi', 'pagsi'].flatMap((w) => suggest(w, model, 5)).filter((w) => /ജ|^[കഖങ]|[കഖങ]്/.test(w))).toEqual([]);
  });
  test('between two vowels stands യ, after a rounded one വ, and an e at the end is no അ', () => {
    reads('priyam പ്രിയം|poi പോയി|radioil റേഡിയോയിൽ|koil കോവിൽ|nagarkoil നാഗർകോവിൽ|poam പോവാം|goa ഗോവ|srilankayilumaye ശ്രീലങ്കയിലുമായി');
  });
  test('verbs and what is said of a thing, as they are spoken', () => {
    reads('nadakkatte നടക്കട്ടെ|parayatte പറയട്ടെ|varatte വരട്ടെ|marakkalle മറക്കല്ലേ|pedikkenda പേടിക്കേണ്ട|kazhicho കഴിച്ചോ|kandittundo കണ്ടിട്ടുണ്ടോ|poyallo പോയല്ലോ|cheytholu ചെയ്തോളൂ|sugano സുഖാണോ|ishtamano ഇഷ്ടമാണോ|sathyamano സത്യമാണോ|enthada എന്താടാ|engottu എങ്ങോട്ട്');
    // also those that the list does not have
    expect(['നൃത്തമാണോ', 'കുഴിക്കട്ടെ', 'മുങ്ങല്ലേ'].filter((w) => model.words.has(w))).toEqual([]);
    reads('nrithamano നൃത്തമാണോ|kuzhikkatte കുഴിക്കട്ടെ|mungalle മുങ്ങല്ലേ');
  });
  test('a form that was made for the list by a rule stands behind a more usual word', () => {
    reads('ariyamo അറിയാമോ|arinjilla അറിഞ്ഞില്ല|arinjo അറിഞ്ഞോ|arinjal അറിഞ്ഞാൽ|ariyatte അറിയട്ടെ|ariyum അറിയും|kettilla കേട്ടില്ല|enthano എന്താണോ|athano അതാണോ|njanano ഞാനാണോ|vere വേറെ|mati മതി|agadham അഗാധം|vaishagam വൈശാഖം|snehasammanam സ്നേഹസമ്മാനം');
    // and teaches little of how other words are spelt
    reads('vaidikante വൈദികന്റെ|anila അനില|madhulika മധുലിക|aduthariyaam അടുത്തറിയാം|mattarudeyum മറ്റാരുടെയും');
  });
  test('an English word takes a Malayalam ending, and is found in the plural', () => {
    reads('schoolil സ്കൂളിൽ|busil ബസിൽ|phoneil ഫോണിൽ|caril കാറിൽ|filmil ഫിലിമിൽ|videoyil വീഡിയോയിൽ|videoil വീഡിയോയിൽ|likeum ലൈക്കും|shareum ഷെയറും|collegil കോളേജിൽ|collegeil കോളേജിൽ|officeil ഓഫീസിൽ|indiayude ഇന്ത്യയുടെ|editorude എഡിറ്ററുടെ|messageukal മെസേജുകൾ|googleil ഗൂഗിളിൽ');
    reads('videos വീഡിയോസ്|books ബുക്സ്|classes ക്ലാസസ്|services സർവീസസ്|editors എഡിറ്റേഴ്സ്|pictures പിക്ചേഴ്സ്|stories സ്റ്റോറീസ്|movies മൂവീസ്|recipes റെസിപ്പീസ്|biryanis ബിരിയാണീസ്|employees എംപ്ലോയീസ്|journeys ജേർണീസ്|holidays ഹോളിഡേയ്സ്|bikes ബൈക്ക്സ്|storiesil സ്റ്റോറീസിൽ|friendsinte ഫ്രണ്ട്സിന്റെ|videosinu വീഡിയോസിന്');
  });
  test('English words and names are written as they sound', () => {
    const all = [...LOANS], some = all.filter((_, i) => i % 7 === 0);
    expect([all.length > 5000, some.filter(([en, ml]) => suggest(en[0].toUpperCase() + en.slice(1), model, 1)[0] !== ml), all.filter(([en, ml]) => !/^[a-z]+$/.test(en) || !/^[\u0D00-\u0D7F]+$/.test(ml))]).toEqual([true, [], []]);
  });
  test('common English words are not taken for a Malayalam one, or for another English one', () => {
    reads('mode മോഡ്|rent റെന്റ്|stand സ്റ്റാൻഡ്|snack സ്നാക്ക്|tip ടിപ്പ്|cell സെൽ|sea സീ|tell ടെൽ|pepper പെപ്പർ|zone സോൺ|main മെയിൻ|fine ഫൈൻ|common കോമൺ|focus ഫോക്കസ്|canal കനാൽ|information ഇൻഫർമേഷൻ|department ഡിപ്പാർട്ട്മെന്റ്|modes മോഡ്സ്|standil സ്റ്റാൻഡിൽ|nadiya നാദിയ|juli ജൂലി|jency ജെൻസി');
    // and these are Malayalam ones first
    reads('engine എങ്ങിനെ|nine നിന്നെ|podi പൊടി|vadi വടി|chunk ചങ്ക്|jai ജയ്|jaihind ജയ്ഹിന്ദ്|vijai വിജയ്');
  });
  test('endings may stand by themselves, as they do behind a name', () => {
    reads('il ഇൽ|ile ഇലെ|nu ന്|ude ഉടെ|um ഉം|illa ഇല്ല|nte ന്റെ|aanu ആണ്|yude യുടെ');
  });
  test('titles of films of children, feasts and families', () => {
    reads('muthumani മുത്തുമണി|ponnonam പൊന്നോണം|tharattu താരാട്ട്|chakkarakutty ചക്കരക്കുട്ടി|unnikannan ഉണ്ണിക്കണ്ണൻ|valyachan വല്യച്ഛൻ|ettante ഏട്ടന്റെ|ilayamma ഇളയമ്മ|yathramangalam യാത്രാമംഗളം|ayurarogyam ആയുരാരോഗ്യം|mylanchi മൈലാഞ്ചി');
  });
  test('names as people type them, by themselves and with an ending', () => {
    reads('Nisha നിഷ|Rashida റഷീദ|Minu മിനു|Anila അനില|Mithila മിഥില|Raju രാജു|Deepu ദീപു|Chandu ചന്തു|Rizwan റിസ്വാൻ|Shihab ഷിഹാബ്|Bhavya ഭവ്യ|Niranjana നിരഞ്ജന');
    reads('Nishayude നിഷയുടെ|Shafiyude ഷാഫിയുടെ|Imrante ഇമ്രാന്റെ|Sandhyayum സന്ധ്യയും|Deepuvinte ദീപുവിന്റെ|Mithilayude മിഥിലയുടെ|Shihabinte ഷിഹാബിന്റെ|Jayakumarinte ജയകുമാറിന്റെ|Athirakku ആതിരക്ക്');
    // but five and the mist stay what they are
    reads('anju അഞ്ച്|manju മഞ്ഞ്');
    // she is not him with an ending, and he is not her
    reads('Sujithayum സുജിതയും|sujithum സുജിത്തും|Neeraja നീരജ|neerajaye നീരജയെ|neerajinte നീരജിന്റെ|Aneeshaykku അനീഷയ്ക്ക്|aneeshinu അനീഷിന്|jineesh ജിനീഷ്|vimalaykku വിമലയ്ക്ക്|Naseera നസീറ|naseer നസീർ|sebin സെബിൻ');
    reads('ponnuvinte പൊന്നുവിന്റെ|ponnuvine പൊന്നുവിനെ|ponninte പൊന്നിന്റെ|ponnumol പൊന്നുമോൾ');
  });
  test('the words of such titles do not teach how others are spelt', () => {
    // a few of a kind would win over many: endings like ഇരുപത്തെട്ട്, beginnings like നാട്ടുവഴി, കണിക്കൊന്ന and കലിപ്പ്
    reads('moshtikkappettu മോഷ്ടിക്കപ്പെട്ടു|chathikkappettu ചതിക്കപ്പെട്ടു|marakkappettu മറക്കപ്പെട്ടു|snehikkappettu സ്നേഹിക്കപ്പെട്ടു|nattupidippichu നട്ടുപിടിപ്പിച്ചു|nattuchaykku നട്ടുച്ചയ്ക്ക്|kalippikkunnu കളിപ്പിക്കുന്നു|kalippattangalude കളിപ്പാട്ടങ്ങളുടെ');
    reads('kanikkunnathaanu കാണിക്കുന്നതാണ്|kanikkukayanu കാണിക്കുകയാണ്|kanikkananu കാണിക്കാനാണ്|koottukari കൂട്ടുകാരി|maran മാറാൻ|maaran മാറാൻ|thiruthananu തിരുത്താനാണ്|ulppeduthananu ഉൾപ്പെടുത്താനാണ്|parichayappeduthanundu പരിചയപ്പെടുത്താനുണ്ട്');
    // and such a word is there with its endings, not only by itself
    reads('nattukarante നാട്ടുകാരന്റെ|nattuvazhiyil നാട്ടുവഴിയിൽ|kalippanu കലിപ്പാണ്|pirannalukariyude പിറന്നാളുകാരിയുടെ|karkkidakathil കർക്കിടകത്തിൽ|hrudayathode ഹൃദയത്തോടെ|hrudayathodu ഹൃദയത്തോട്|nattinpurathe നാട്ടിൻപുറത്തെ|nattinpurathu നാട്ടിൻപുറത്ത്');
    // so the list says of them that nobody has counted them. What the everyday words are, it says as of any other
    const own = (f: string) => readFileSync(new URL(`../../tools/${f}-words.txt`, import.meta.url), 'utf8').trim().split(/\s+/), at = (f: string) => new Set(own(f).map((w) => model.words.get(w)! * 10 % 10));
    expect([own('title').length > 400, [...at('title')], [...at('everyday')].sort()]).toEqual([true, [9], [0, 5]]);
  });
  test('a word that the app knows is known with its endings too', () => {
    // family, feasts and food, with what the list does not have of them
    reads('molum മോളും|monum മോനും|monte മോന്റെ|monu മോനു|molkku മോൾക്ക്|aniyanum അനിയനും|ettante ഏട്ടന്റെ|ettanaanu ഏട്ടനാണ്|nattukarkkum നാട്ടുകാർക്കും|pirannalaanu പിറന്നാളാണ്|sammanathinte സമ്മാനത്തിന്റെ|sandhyayude സന്ധ്യയുടെ|thiruvathirayude തിരുവാതിരയുടെ|kaliyundu കളിയുണ്ട്|ruchiyano രുചിയാണോ|mazhakkala മഴക്കാല|labhamano ലാഭമാണോ');
    // a verb by one of its forms
    reads('marikkatha മരിക്കാത്ത|snehikkatha സ്നേഹിക്കാത്ത|kazhikkatha കഴിക്കാത്ത|nilkkatha നിൽക്കാത്ത|kittiyappol കിട്ടിയപ്പോൾ|paranjalum പറഞ്ഞാലും|cheythavarum ചെയ്തവരും|vannayal വന്നയാൾ|marichennu മരിച്ചെന്ന്|undayennu ഉണ്ടായെന്ന്|kananayilla കാണാനായില്ല|vannayirunnu വന്നായിരുന്നു|urangukayanu ഉറങ്ങുകയാണ്');
    // people and places go on with ര, things with റ
    reads('bheekararude ഭീകരരുടെ|nattukaraanu നാട്ടുകാരാണ്|nairude നായരുടെ|mysoreil മൈസൂരിൽ|payarum പയറും|serverile സെർവറിലെ|manikkoorum മണിക്കൂറും|nadimarude നടിമാരുടെ');
    // what somebody has, but not what has been done; and what is doubled before an ending
    reads('Dhoniyude ധോണിയുടെ|Maryude മേരിയുടെ|ajithinte അജിത്തിന്റെ|sharathinte ശരത്തിന്റെ|rohithinte രോഹിതിന്റെ|suniline സുനിലിനെ|manil മണ്ണിൽ|mooninu മൂന്നിന്|nalukal നാളുകൾ');
    // by whom, and when: ാൽ
    reads('mizhikalal മിഴികളാൽ|snehathal സ്നേഹത്താൽ|daivakripayal ദൈവകൃപയാൽ|rathriyayal രാത്രിയായാൽ');
    // an ending counts where it was typed to its end, but for ആണ് behind what has no ൻ, and for ന് and എന്ന്
    reads('kozhikkodan കോഴിക്കോടൻ|pradeepan പ്രദീപൻ|premalu പ്രേമലു|achanan അച്ഛനാണ്|pirannalan പിറന്നാളാണ്|kazhinjathan കഴിഞ്ഞതാണ്|rahulin രാഹുലിന്');
    // and for "aan", but what somebody does or is called ends in ാൻ
    reads('superaan സൂപ്പറാണ്|adipoliyaan അടിപൊളിയാണ്|chechiyaan ചേച്ചിയാണ്|reelaan റീലാണ്|pokaan പോകാൻ|kaanaan കാണാൻ|ariyaan അറിയാൻ|machaan മച്ചാൻ|sulthaan സുൽത്താൻ');
    // half letters as they are spoken, and no ending on what takes none: വീട്ടിൽ, എന്ന
    reads('molu മോള്|avalu അവള്|vannathaa വന്നതാ|kattilinte കട്ടിലിന്റെ|enaye ഇണയെ');
    const none = 'മോളും മോനും നാട്ടുകാർക്കും പിറന്നാളാണ് മരിക്കാത്ത പയറും മോള്'.split(' ');
    expect([none.filter((w) => model.words.has(w)), ['പയരും', 'നാട്ടുകാറും', 'വീട്ടിലിന്റെ', 'എന്നയെ', 'സാമ്പാറൂ', 'മാറിയുടെ', 'അജിതിന്റെ', 'മൺിൽ', 'മണിൽ', 'വന്നായാൽ'].filter((w) => known(model.words, w) !== undefined)]).toEqual([[], []]);
    // it is rarer than the word alone, and with a rare ending rarer still
    const [alone, usual, rare] = ['പിറന്നാൾ', 'പിറന്നാളാണ്', 'പിറന്നാളാക്കി'].map((w) => known(model.words, w)!);
    expect([usual < alone, rare < usual]).toEqual([true, true]);
  });
  test('an English word of the table keeps its spelling before an ending', () => {
    reads('ideayanu ഐഡിയയാണ്|beachile ബീച്ചിലെ|emailile ഇമെയിലിലെ|hostelanu ഹോസ്റ്റലാണ്|cameraykku ക്യാമറയ്ക്ക്|santa സാന്താ');
    // a short one doubles its last letter, as our own do, and so does one in ിക്
    reads('billil ബില്ലിൽ|gyminte ജിമ്മിന്റെ|runinu റണ്ണിന്|sikkimil സിക്കിമിൽ|trafficil ട്രാഫിക്കിൽ|musicinte മ്യൂസിക്കിന്റെ|clinicile ക്ലിനിക്കിലെ');
    // it is the one that was typed, also without its silent e, and none that sounds like it
    reads('bankil ബാങ്കിൽ|bankilanu ബാങ്കിലാണ്|cupil കപ്പിൽ|officil ഓഫീസിൽ|audiencil ഓഡിയൻസിൽ');
    // and it does not take the place of a word of ours that is typed alike
    reads('khanum ഖാനും|appu അപ്പു|manu മനു|sonu സോനു');
  });
  test('any word can be typed, also one that has a meaning for the program', () => {
    for (const w of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', 'proto']) expect(suggest(w, model, 5)[0], w).toMatch(/^[\u0D00-\u0D7F]+$/);
  });
  test('short forms, names and addresses stay as they are typed, and a title in capitals is read all the same', () => {
    const read = (w: string) => suggest(w, model, 1)[0];
    const write = (t: string) => t.replace(/[A-Za-z]+(?:['’][A-Za-z]+)*/g, (w, at: number) => (staysEnglish(w, t.slice(0, at), t.slice(at + w.length, at + w.length + 3), read) ? w : read(w)));
    for (const s of ['5 kg 200 ml 12 km', 'Rs. 500', 'Dr. MBBS, MD', 'LED USB 10 AM - 5 pm', '10 am', 'A+ O- AB+ve o+ve C++ 4K 10A', 'K. J. M.A B.Tech Ph.D No. 1', 'A/C Q&A', 'O N V', 'Q & A', 'Mob: 98 Tel: 04', 'SSLC CBSE KSRTC', '1st 2nd 3rd',
      '#kerala_vibes @kerala.vibes me@onam.in www.onam.in https://onam.in/a?b=c', 'onam2025 @onam kerala_', "don't it’s", 'café']) expect(write(s)).toBe(s);
    expect(write('ente 2 kg ari, Rs 100')).toBe('എന്റെ 2 kg അരി, Rs 100');
    expect(write('Dr. Anil, A. R. Rahman')).toBe('Dr. അനിൽ, A. R. റഹ്മാൻ');
    expect(write('A R Rahman, U A Khader, vitamin A, nee E lokam, A kutty')).toBe('A R റഹ്മാൻ, U A ഖാദർ, വിറ്റാമിൻ A, നീ ഈ ലോകം, ആ കുട്ടി');
    expect(write('E Sreedharan, A Vijayaraghavan')).toBe('E ശ്രീധരൻ, A വിജയരാഘവൻ');
    expect(write('I love you, I Love You, I LOVE YOU')).toBe('ഐ ലവ് യു, ഐ ലവ് യു, ഐ ലവ് യു');
    expect(write('a, e, i, o, u, E, U')).toBe('ആ, ഈ, ഐ, ഓ, യു, E, U');
    expect(write('EP JAYARAJAN, EK NAYANAR, AN SHAMSEER, AM ARIFF')).toBe('EP ജയരാജൻ, EK നായനാർ, AN ഷംസീർ, AM ആരിഫ്');
    expect(write('MADE IN KERALA, REST IN PEACE, PO MONE, VA MONE, NO ENTRY, I AM HAPPY, ഐ AM HAPPY')).toBe('മെയ്ഡ് ഇൻ കേരള, റെസ്റ്റ് ഇൻ പീസ്, പോ മോനെ, വാ മോനെ, നോ എൻട്രി, ഐ ആം ഹാപ്പി, ഐ ആം ഹാപ്പി');
    expect(write('COD undu, SIP thudangam, WHO munnariyippu, KADAVANTHRA PO')).toBe('COD ഉണ്ട്, SIP തുടങ്ങാം, WHO മുന്നറിയിപ്പ്, കടവന്ത്ര PO');
    expect(write('CAA PROTEST, SIT ANWESHANAM, ADM NAVEEN, CITU SAMMELANAM, DI SHAJI, POV WHEN')).toBe('CAA പ്രൊടെസ്റ്റ്, SIT അന്വേഷണം, ADM നവീൻ, CITU സമ്മേളനം, DI ഷാജി, POV വെൻ');
    expect(write('AIR INDIA, NEET AIR 45, CAT 2026, LIFE IS BEAUTIFUL, HAPPY BIRTHDAY SIR, GATE EXAM')).toBe('എയർ ഇന്ത്യ, നീറ്റ് AIR 45, CAT 2026, ലൈഫ് ഈസ് ബ്യൂട്ടിഫുൾ, ഹാപ്പി ബർത്ത്ഡേ സർ, ഗേറ്റ് എക്സാം');
    expect(write('BLACK CAT, FRESH AIR, LIVE ON AIR 🔴, “CAT”, CAT - PART 2, CAT & DOG, AIR 1, AIR: 12, DNA TEST, SEA VIEW')).toBe('ബ്ലാക്ക് ക്യാറ്റ്, ഫ്രഷ് എയർ, ലൈവ് ഓൺ എയർ 🔴, “ക്യാറ്റ്”, ക്യാറ്റ് - പാർട്ട് 2, ക്യാറ്റ് & ഡോഗ്, AIR 1, AIR: 12, DNA ടെസ്റ്റ്, സീ വ്യൂ');
    expect(['', ' ', ': ', ' |'].map((after) => staysEnglish('AIR', 'NEET ', after, read))).toEqual([false, true, true, false]); // a number may still come
    expect(write('WHO IS THIS, WHO AM I, HOW TO MAKE, DON BOSCO, PRICE LIST, OPENING SOON')).toBe('ഹൂ ഈസ് ദിസ്, ഹൂ ആം ഐ, ഹൗ ടു മേക്ക്, ഡോൺ ബോസ്കോ, പ്രൈസ് ലിസ്റ്റ്, ഓപ്പണിംഗ് സൂൺ');
    expect(write('sslc, mla Mla MLA, tv TV')).toBe('എസ്എസ്എൽസി, എംഎൽഎ എംഎൽഎ MLA, ടിവി TV');
    expect(write('ONAM ASHAMSAKAL, GRAND OPENING')).toBe('ഓണം ആശംസകൾ, ഗ്രാൻഡ് ഓപ്പണിംഗ്');
    expect(write('ACHANUM AMMAYUM MOLUM, MOLKKU ORU UMMA')).toBe('അച്ഛനും അമ്മയും മോളും, മോൾക്ക് ഒരു ഉമ്മ');
    expect(write('EE SONGIL NJAN, NALLA MOODIL, BANKIL POYI, EXAMIL THOTTU, ABIN')).toBe('ഈ സോങ്ങിൽ ഞാൻ, നല്ല മൂഡിൽ, ബാങ്കിൽ പോയി, എക്സാമിൽ തൊട്ടു, ABIN');
    expect(write('ORU NALLA DIVASAM, EE MAZHA, HAPPY NEW YEAR, BUY ONE GET ONE FREE')).toBe('ഒരു നല്ല ദിവസം, ഈ മഴ, ഹാപ്പി ന്യൂ ഇയർ, ബൈ വൺ ഗെറ്റ് വൺ ഫ്രീ');
    expect(write('LED TV, IT PARK, UP SCHOOL, KERALA PSC, oru LED veliccham, NEW!')).toBe('LED TV, IT പാർക്ക്, UP സ്കൂൾ, കേരള PSC, ഒരു LED വെളിച്ചം, ന്യൂ!');
    expect(write('nalla+veedu ente/keralam “nalla” njn')).toBe('നല്ല+വീട് എന്റെ/കേരളം “നല്ല” ഞാൻ');
    // what is offered for them first is how they are said
    expect(['kg', 'KSRTC', 'LED', 'upi', 'OMG', 'NEW'].map(read)).toEqual(['കെജി', 'കെഎസ്ആർടിസി', 'എൽഇഡി', 'യുപിഐ', 'ഒഎംജി', 'ന്യൂ']);
    expect([...EVERYDAY, ...UNKNOWN].map((w) => w.typed).filter((w) => staysEnglish(w, '', ' ', read))).toEqual([]);
  });
  test('learns how words are spelt in small steps, or at once when it is asked before that', () => {
    const steps = MalayalamModel.parse('*8\nകേരളം മലയാളം\n*5\nകേരളത്തിൽ\n' + '*4\n' + [...model.words.keys()].slice(0, 3000).join(' ')), whole = MalayalamModel.parse('*8\nകേരളം മലയാളം');
    let n = 0;
    while (steps.learn(0)) n++;
    expect([n > 20, steps.learn(0)]).toEqual([true, false]);
    expect(whole.odd('കേരളം')).toBeLessThan(whole.odd('ളംരകേ') / 2);
    expect(whole.learn(0)).toBe(false);
  });
  test('sentences keep numbers, punctuation and Malayalam', () => {
    const s = manglishToMalayalam('ente keralam, 2024! മഴ', model);
    expect(s).toBe('എന്റെ കേരളം, 2024! മഴ');
  });
  test('fast enough to run on each key press', () => {
    const t0 = performance.now();
    for (let i = 0; i < 40; i++) suggest('thiruvananthapuram', model, 5);
    const ms = (performance.now() - t0) / 40;
    expect(ms).toBeLessThan(60);
  });
});

describe('English words among typed ones', () => {
  /** A field: `|` is the caret of the text it opens with. A key adds letters, `<` deletes, `paste` puts something in. Gives the English words that would turn into Malayalam. */
  const field = (open: string) => {
    let v = open.replace('|', ''), c = open.includes('|') ? open.indexOf('|') : v.length, kept: Kept = [[0, v.length]];
    const to = (now: string, at: number, pasted?: boolean) => { kept = keptIn(kept, v, now, at, pasted); v = now; c = at; };
    const me = {
      key: (s: string) => { to(v.slice(0, c) + s + v.slice(c), c + s.length); return me; },
      type: (s: string) => { for (const k of s) if (k === '<') to(v.slice(0, c - 1) + v.slice(c), c - 1); else me.key(k); return me; },
      paste: (s: string) => { to(v.slice(0, c) + s + v.slice(c), c + s.length, true); return me; },
      go: (at: number) => { c = at; return me; },
      typed: () => [...v.matchAll(/[A-Za-z]+/g)].filter((m) => !kept.some(([a, b]) => a < m.index + m[0].length && b > m.index)).map((m) => m[0]),
    };
    return me;
  };
  test('what was there before stays, whatever is typed behind, before or into it', () => {
    expect(field('Happy Onam').type(' 2026').typed()).toEqual([]);
    expect(field('Happy Onam!').type('<').typed()).toEqual([]);
    expect(field('Happy Onem').type('<<am').typed()).toEqual([]);
    expect(field('Happy| Onam').type(' new').typed()).toEqual(['new']);
    expect(field('|Onam').type('nalla ').typed()).toEqual(['nalla']);
    expect(field('Happy Onam').type(' ente').go(3).type('<<x').typed()).toEqual(['ente']);
  });
  test('what is pasted stays, also when the keyboard hands it over like something typed', () => {
    expect(field('').paste('www.youtube.com').typed()).toEqual([]);
    expect(field('ente ').paste('John').type(' oru').typed()).toEqual(['oru']);
    expect(field('').key('www.youtube.com').typed()).toEqual([]);
    expect(field('').key('നമസ്കാരം Kochi').typed()).toEqual([]);
  });
  test('words that are typed become Malayalam, also one that already stands there in English', () => {
    expect(field('').type('ente keralam').typed()).toEqual(['ente', 'keralam']);
    expect(field('amma').type(' amma ').typed()).toEqual(['amma']);
    expect(field('a|a').type('a ').typed()).toEqual([]);
    expect(field('Onam').type('<<<<ente').typed()).toEqual(['ente']);
    expect(field('').key('njan ').key('varum ').typed()).toEqual(['njan', 'varum']); // drawn over the keys, a word at a time
  });
});
