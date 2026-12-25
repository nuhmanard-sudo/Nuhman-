#!/usr/bin/env python3
"""Builds public/data/ml-words.txt, the word list behind Manglish typing.

Usage: python3 -I tools/build-words.py [<ml-words.txt> [count]]

The source is a frequency list ("word<TAB>count" per line) derived from the Swathanthra Malayalam Computing corpus,
CC BY-SA 4.0. The output is a trimmed, regrouped version under the same licence (see public/data/LICENSE-words.md).
Without a source it starts from the list that is there: enough after words were added here, in tools/everyday-words.txt or in
tools/title-words.txt.
"""
import math
import sys
from pathlib import Path

# Everyday words that a news and encyclopaedia corpus under-counts but video captions need. These count as much as the
# most common words; the many in tools/everyday-words.txt (festivals, weddings, shops, food, family ...) as common ones.
SPOKEN = """
അടിപൊളി പൊളി പൊളിച്ചു കിടിലൻ കിടു സൂപ്പർ മച്ചാനെ മച്ചാൻ ചേട്ടാ ചേട്ടൻ ചേച്ചി അളിയാ അളിയൻ മോനെ മോളെ ചങ്ക് ചങ്കേ ചങ്ങാതി കൂട്ടുകാരെ കൂട്ടുകാർ
സുഹൃത്തുക്കളെ സുഹൃത്തേ നമസ്കാരം സ്വാഗതം നന്ദി ഹായ് ഹലോ ലൈക്ക് ഷെയർ കമന്റ് സബ്സ്ക്രൈബ് വീഡിയോ ചാനൽ റീൽ റീൽസ് സ്റ്റാറ്റസ് ട്രെൻഡിംഗ് വൈറൽ മിസ്സ്
സ്നേഹം സ്നേഹത്തോടെ പ്രണയം ഇഷ്ടം ഇഷ്ടമാണ് ഇഷ്ടപ്പെട്ടു ഓർമ്മ ഓർമ്മകൾ ഓർമ്മയുണ്ടോ വേദന മൗനം കാത്തിരിപ്പ് യാത്ര യാത്രകൾ മഴ പുഴ കടൽ തിരമാല നിലാവ് രാത്രി പ്രഭാതം
ശുഭദിനം ശുഭരാത്രി സുപ്രഭാതം ജന്മദിനാശംസകൾ പിറന്നാൾ പിറന്നാളാശംസകൾ വിവാഹം വിവാഹാശംസകൾ വാർഷികം ആശംസകൾ ആശംസ ഓണം ഓണാശംസകൾ വിഷു വിഷുദിനാശംസകൾ വിഷുആശംസകൾ
പെരുന്നാൾ ഈദ് മുബാറക് റമദാൻ ക്രിസ്മസ് പുതുവത്സരാശംസകൾ തിരുവാതിര പൂരം ചെണ്ടമേളം വള്ളംകളി പൂക്കളം സദ്യ പായസം മാവേലി മഹാബലി കേരളപ്പിറവി
എനിക്ക് നിനക്ക് നിന്നെ എന്നെ നീ ഞാൻ നമ്മൾ നമ്മുടെ നമുക്ക് നിങ്ങൾ നിങ്ങളുടെ ഞങ്ങൾ ഞങ്ങളുടെ അവൾ അവളെ അവളുടെ അവനെ അവന്റെ എന്റെ നിന്റെ ആരാ എന്ത് എന്താ എന്തിനാ എവിടെ എപ്പോൾ എങ്ങനെ എന്തുകൊണ്ട്
വാ വരൂ വരാം പോകാം പോവാം പോയി വന്നു കണ്ടു കാണാം കാണൂ കേൾക്കൂ പറയൂ പറഞ്ഞു അറിയാം അറിയില്ല വേണം വേണ്ട ഉണ്ട് ഇല്ല ശരി അതെ അല്ല കുഴപ്പമില്ല സാരമില്ല ചിരി ചിരിക്കൂ കരയരുത്
അമ്മ അച്ഛൻ അമ്മേ അച്ഛാ മോൻ മോൾ മോനു അപ്പു കുട്ടി കുട്ടികൾ വീട് നാട് നാട്ടിൽ ജീവിതം സ്വപ്നം സ്വപ്നങ്ങൾ ഹൃദയം മനസ്സ് മനസ്സിൽ കണ്ണ് കണ്ണുകൾ പുഞ്ചിരി സന്തോഷം സങ്കടം സമാധാനം
ഭക്ഷണം ചായ ചോറ് കറി മീൻ ബിരിയാണി പൊറോട്ട ബീഫ് പുട്ട് കടല ദോശ സാമ്പാർ രുചി പാചകം റെസിപ്പി ഓഫർ വിലക്കുറവ് ഇന്ന് നാളെ ഇന്നലെ ഇപ്പോൾ ഇപ്പൊ പിന്നെ വേഗം
""".split()

# What is said of a thing: "ishtamano", "sheriyalle", "thirakkayirunnu".
NOUNS = """
ഇഷ്ടമ സുഖമ സത്യമ ഉറക്കമ കല്യാണമ വിഷമമ സങ്കടമ സന്തോഷമ സ്നേഹമ പ്രണയമ ഭയമ ദേഷ്യമ നാണമ ക്ഷീണമ പാവമ ആവശ്യമ എളുപ്പമ കഷ്ടമ രസമ പ്രശ്നമ കാര്യമ സമയമ ദൂരമ മോശമ മനോഹരമ സ്വപ്നമ പുണ്യമ ഭാഗ്യമ
ഭംഗിയ മടിയ പേടിയ ശരിയ തമാശയ നുണയ സുന്ദരിയ കുട്ടിയ വീട്ടില നാട്ടില എവിടെയ അവിടെയ ഇവിടെയ എങ്ങനെയ അങ്ങനെയ ഇങ്ങനെയ എന്ത ഇത അത ആര എപ്പോഴ ഇപ്പോഴ അപ്പോഴ ഞാന നീയ അവന അവള അവര നമ്മള നിങ്ങള ഇന്ന നാളെയ ഇന്നലെയ എല്ലാമ തിരക്ക ഉറപ്പ തണുപ്പ ചൂട വെറുപ്പ അത്ഭുതമ നല്ലത വലുത ചെറുത പുതിയത എന്റേത നിന്റേത നമ്മുടേത
"""
STATE = "ാണ് ാണോ ാണല്ലോ ാണല്ലേ ാണെങ്കിൽ ാവും ാവുമോ ായി ായോ ായിരുന്നു ായിരുന്നോ ല്ല ല്ലേ ല്ലല്ലോ".split()

# Verbs as they are spoken and written in captions: "nadakkatte", "parayalle", "kazhicho", "kandittundo". Of these a newspaper
# has few, so every form of the verbs below is made here: what the present is made of, and the past.
VERBS = """
പറയ പറഞ്ഞ|നടക്ക നടന്ന|ഇരിക്ക ഇരുന്ന|നോക്ക നോക്കി|കേൾക്ക കേട്ട|കാണ കണ്ട|പോക പോയി|പോവ പോയി|വര വന്ന|ചെയ്യ ചെയ്ത|കഴിക്ക കഴിച്ച|കുടിക്ക കുടിച്ച|ഉറങ്ങ ഉറങ്ങി|ഉണര ഉണർന്ന
എഴുന്നേൽക്ക എഴുന്നേറ്റ|കൊടുക്ക കൊടുത്ത|എടുക്ക എടുത്ത|വാങ്ങ വാങ്ങി|വിൽക്ക വിറ്റ|കിട്ട കിട്ടി|വിളിക്ക വിളിച്ച|പഠിക്ക പഠിച്ച|പഠിപ്പിക്ക പഠിപ്പിച്ച|എഴുത എഴുതി|വായിക്ക വായിച്ച
പാട പാടി|കളിക്ക കളിച്ച|ചിരിക്ക ചിരിച്ച|ചിരിപ്പിക്ക ചിരിപ്പിച്ച|കരയ കരഞ്ഞ|കരയിപ്പിക്ക കരയിപ്പിച്ച|സ്നേഹിക്ക സ്നേഹിച്ച|ആഗ്രഹിക്ക ആഗ്രഹിച്ച|ശ്രമിക്ക ശ്രമിച്ച|തുടങ്ങ തുടങ്ങി
നിർത്ത നിർത്തി|തുറക്ക തുറന്ന|അടയ്ക്ക അടച്ച|കൂട്ട കൂട്ടി|ചോദിക്ക ചോദിച്ച|മറക്ക മറന്ന|ഓർക്ക ഓർത്ത|അറിയ അറിഞ്ഞ|അറിയിക്ക അറിയിച്ച|വിശ്വസിക്ക വിശ്വസിച്ച|പേടിക്ക പേടിച്ച
വിഷമിക്ക വിഷമിച്ച|ദേഷ്യപ്പെട ദേഷ്യപ്പെട്ട|ഇഷ്ടപ്പെട ഇഷ്ടപ്പെട്ട|കഷ്ടപ്പെട കഷ്ടപ്പെട്ട|രക്ഷപ്പെട രക്ഷപ്പെട്ട|വിജയിക്ക വിജയിച്ച|ജയിക്ക ജയിച്ച|തോൽക്ക തോറ്റ|ജീവിക്ക ജീവിച്ച
മരിക്ക മരിച്ച|ജനിക്ക ജനിച്ച|വളര വളർന്ന|വളർത്ത വളർത്തി|കാത്തിരിക്ക കാത്തിരുന്ന|താമസിക്ക താമസിച്ച|പ്രാർത്ഥിക്ക പ്രാർത്ഥിച്ച|അനുഗ്രഹിക്ക അനുഗ്രഹിച്ച|ക്ഷമിക്ക ക്ഷമിച്ച
സഹായിക്ക സഹായിച്ച|സംസാരിക്ക സംസാരിച്ച|ചിന്തിക്ക ചിന്തിച്ച|ആലോചിക്ക ആലോചിച്ച|തീരുമാനിക്ക തീരുമാനിച്ച|ഉപയോഗിക്ക ഉപയോഗിച്ച|വേവിക്ക വേവിച്ച|മുറിക്ക മുറിച്ച
ഇളക്ക ഇളക്കി|ചേർക്ക ചേർത്ത|ഒഴിക്ക ഒഴിച്ച|വറുക്ക വറുത്ത|പൊരിക്ക പൊരിച്ച|കഴുക കഴുകി|അരയ്ക്ക അരച്ച|വയ്ക്ക വച്ച|വെക്ക വെച്ച|ഇട ഇട്ട|കളയ കളഞ്ഞ|ഓട ഓടി|ചാട ചാടി|നീന്ത നീന്തി
കയറ കയറി|ഇറങ്ങ ഇറങ്ങി|എത്ത എത്തി|മടങ്ങ മടങ്ങി|നിൽക്ക നിന്ന|പിടിക്ക പിടിച്ച|അടിക്ക അടിച്ച|തല്ല തല്ലി|ഇടിക്ക ഇടിച്ച|പൊട്ട പൊട്ടി|പൊളിക്ക പൊളിച്ച|തകർക്ക തകർത്ത|കെട്ട കെട്ടി
അയയ്ക്ക അയച്ച|അയക്ക അയച്ച|കാണിക്ക കാണിച്ച|നൽക നൽകി|തര തന്ന|മാറ മാറി|മാറ്റ മാറ്റി|നേട നേടി|തേട തേടി|തൊട തൊട്ട|വിട വിട്ട|സമ്മതിക്ക സമ്മതിച്ച|പ്രതീക്ഷിക്ക പ്രതീക്ഷിച്ച
ആഘോഷിക്ക ആഘോഷിച്ച|ആസ്വദിക്ക ആസ്വദിച്ച|പങ്കെടുക്ക പങ്കെടുത്ത|പങ്കുവയ്ക്ക പങ്കുവച്ച|പങ്കുവെക്ക പങ്കുവെച്ച|ഉണ്ടാക്ക ഉണ്ടാക്കി|ഒരുക്ക ഒരുക്കി|അലങ്കരിക്ക അലങ്കരിച്ച|കുളിക്ക കുളിച്ച
ഉടുക്ക ഉടുത്ത|ധരിക്ക ധരിച്ച|നനയ നനഞ്ഞ|വിശക്ക വിശന്ന|ദാഹിക്ക ദാഹിച്ച|മടുക്ക മടുത്ത|തളര തളർന്ന|പിണങ്ങ പിണങ്ങി|ഒളിക്ക ഒളിച്ച|കൊതിക്ക കൊതിച്ച|കൊതിപ്പിക്ക കൊതിപ്പിച്ച
മനസ്സിലാക്ക മനസ്സിലാക്കി|മനസ്സിലാവ മനസ്സിലായി|മനസ്സിലാക മനസ്സിലായി|ആവ ആയി|സംഭവിക്ക സംഭവിച്ച|മിണ്ട മിണ്ടി|കുടുങ്ങ കുടുങ്ങി|പറ്റ പറ്റി|മുടങ്ങ മുടങ്ങി|ഞെട്ട ഞെട്ടി|കളിയാക്ക കളിയാക്കി
ചതിക്ക ചതിച്ച|പറ്റിക്ക പറ്റിച്ച|സഹിക്ക സഹിച്ച|നിറയ നിറഞ്ഞ|വിടര വിടർന്ന|പെയ്യ പെയ്ത|വീഴ വീണ|അണിയ അണിഞ്ഞ|കൊണ്ടുവര കൊണ്ടുവന്ന|കൊണ്ടുപോക കൊണ്ടുപോയി|തിരിച്ചുവര തിരിച്ചുവന്ന
കേറ കേറി|നീള നീണ്ട|തീര തീർന്ന|ഉയര ഉയർന്ന|തള്ള തള്ളി|വലിക്ക വലിച്ച|അഭിനയിക്ക അഭിനയിച്ച|പകർത്ത പകർത്തി|തിരിക്ക തിരിച്ച|വഴക്കിട വഴക്കിട്ട|പരിചയപ്പെട പരിചയപ്പെട്ട|പരിചയപ്പെടുത്ത പരിചയപ്പെടുത്തി
"""
PRESENT = "ുന്നു ുന്നത് ുന്നുണ്ട് ുന്നുണ്ടോ ുന്നില്ല ുന്നില്ലേ ുമ്പോൾ ും ുമോ ുമല്ലോ ില്ല ില്ലേ ില്ലല്ലോ ുക ൂ ാം ാമോ ാൻ ാതെ ാറുണ്ട് ാറില്ല ണം ണോ ണ്ട േണ്ട ട്ടെ ല്ലേ രുത്".split()
PAST = " ോ ോളൂ ോട്ടെ ില്ല ില്ലേ ില്ലല്ലോ ല്ലോ ിട്ടുണ്ട് ിട്ടുണ്ടോ ിട്ടില്ല ിരുന്നു പ്പോൾ ാൽ ത്".split(" ")


# Nobody has counted how often these forms are used. The number they get tells the app so, as every number does that ends in 9
# (src/ml/manglish.ts), and it learns little from them of how words are spelt: with all their endings 170 verbs would say more
# than the endings of every noun.
MADE = 4.9

# The same for the words of tools/title-words.txt: names of dishes, festivals and people, pet names, what stands on a wedding film. They
# are found like the everyday ones. But if the app learned as much from them, a few of a kind would win over many others:
# "moshtikkappettu" ended like ഇരുപത്തെട്ട്, and "nattupidippichu" began like നാട്ടുവഴി.
TITLE = 6.9


def spoken() -> list[str]:
    forms = [noun + end for noun in NOUNS.split() for end in STATE]
    for verb in VERBS.strip().replace("\n", "|").split("|"):
        now, past = verb.split()
        forms += [now + end for end in PRESENT]
        # തുടങ്ങി, തുടങ്ങിയോ, തുടങ്ങിക്കോളൂ; പോയി, പോയോ, പോയ്ക്കോളൂ; പറഞ്ഞു, പറഞ്ഞോ, പറഞ്ഞോളൂ
        went, done = past.endswith("യി"), past.endswith("ി")
        root = past[:-1] if went else past + "യ" if done else past
        forms += [past if done else past + "ു"] + [root + end for end in PAST if not (done and end in ("ോളൂ", "ോട്ടെ"))]
        if done and not went:
            forms += [past + end for end in ("ക്കോ", "ക്കോളൂ", "ക്കോട്ടെ")]
    return forms


def counted(src: Path, count: int) -> dict[str, float]:
    freq: dict[str, float] = {}
    for line in src.read_text(encoding="utf8").splitlines()[: count]:
        word, n = line.split("\t")
        # single letters and initials ("കെ", "പി") would outrank real words. The short words that are real are in the lists
        if len(word) >= 3:
            freq[word] = math.log(int(n))
    return freq


def present(out: Path) -> dict[str, float]:
    freq: dict[str, float] = {}
    f = 0.0
    for line in out.read_text(encoding="utf8").splitlines():
        if line.startswith("*"):
            f = float(line[1:])
        else:
            freq.update((word, f) for word in line.split())
    return freq


def main() -> None:
    here = Path(__file__).resolve().parent
    out = here.parent / "public" / "data" / "ml-words.txt"
    freq = counted(Path(sys.argv[1]), int(sys.argv[2]) if len(sys.argv) > 2 else 45000) if len(sys.argv) > 1 else present(out)
    for words, least in ((SPOKEN, 8.5), ((here / "everyday-words.txt").read_text(encoding="utf8").split(), 7)):
        for word in words:
            freq[word] = max(freq.get(word, 0), least)
    for word in (here / "title-words.txt").read_text(encoding="utf8").split():
        freq[word] = max(freq[word], 7) if freq.get(word, TITLE) not in (TITLE, MADE) else TITLE
    for word in spoken():
        freq[word] = max(freq[word], 5) if freq.get(word, MADE) != MADE else MADE
    groups: dict[str, list[str]] = {}
    for word, f in sorted(freq.items(), key=lambda kv: -kv[1]):
        groups.setdefault(f"{f if f in (MADE, TITLE) else round(f * 2) / 2:g}", []).append(word)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(f"*{f}\n{' '.join(ws)}" for f, ws in groups.items()) + "\n", encoding="utf8")
    print(f"{len(freq)} words, {out.stat().st_size / 1024:.0f} KB -> {out}")


if __name__ == "__main__":
    main()
