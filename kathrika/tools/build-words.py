#!/usr/bin/env python3
"""Builds public/data/ml-words.txt, the word list behind Manglish typing.

Usage: python3 -I tools/build-words.py [<ml-words.txt> [count]]

The source is a frequency list ("word<TAB>count" per line) derived from the Swathanthra Malayalam Computing corpus,
CC BY-SA 4.0. The output is a trimmed, regrouped version under the same licence (see public/data/LICENSE-words.md).
Without a source it starts from the list that is there: enough after words were added here or in tools/everyday-words.txt.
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
അമ്മ അച്ഛൻ അമ്മേ അച്ഛാ മോൻ മോൾ കുട്ടി കുട്ടികൾ വീട് നാട് നാട്ടിൽ ജീവിതം സ്വപ്നം സ്വപ്നങ്ങൾ ഹൃദയം മനസ്സ് മനസ്സിൽ കണ്ണ് കണ്ണുകൾ പുഞ്ചിരി സന്തോഷം സങ്കടം സമാധാനം
ഭക്ഷണം ചായ ചോറ് കറി മീൻ ബിരിയാണി പൊറോട്ട ബീഫ് പുട്ട് കടല ദോശ സാമ്പാർ രുചി പാചകം റെസിപ്പി ഓഫർ വിലക്കുറവ് ഇന്ന് നാളെ ഇന്നലെ ഇപ്പോൾ ഇപ്പൊ പിന്നെ വേഗം
""".split()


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
    groups: dict[str, list[str]] = {}
    for word, f in sorted(freq.items(), key=lambda kv: -kv[1]):
        groups.setdefault(f"{round(f * 2) / 2:g}", []).append(word)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(f"*{f}\n{' '.join(ws)}" for f, ws in groups.items()) + "\n", encoding="utf8")
    print(f"{len(freq)} words, {out.stat().st_size / 1024:.0f} KB -> {out}")


if __name__ == "__main__":
    main()
