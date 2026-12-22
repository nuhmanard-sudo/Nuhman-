#!/usr/bin/env python3
"""Finds Malayalam syllables that a bundled font draws with letters missing.

Some older fonts have mistakes in their joining rules: a syllable such as യ്തു comes out as a bare ു.
Every syllable of the word list is shaped with HarfBuzz (what browsers use). A letter is lost when a syllable
looks exactly like the same syllable without that letter, or when the font has no glyph for it.

  pip install fonttools brotli uharfbuzz
  python3 tools/check-fonts.py            # report
  python3 tools/check-fonts.py --write    # also writes src/data/fontGaps.gen.json, which the text engine reads
"""
import io, json, re, sys
from collections import Counter
from pathlib import Path
import uharfbuzz as hb
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
V, ZWNJ = '\u0d4d', '\u200c'
SYL = re.compile('[\u0d15-\u0d3a](?:\u0d4d[\u0d15-\u0d3a])*[\u0d3e-\u0d4c\u0d57]*\u0d4d?')


def syllables(limit=1):
    count = Counter()
    for line in (ROOT / 'public/data/ml-words.txt').read_text('utf-8').splitlines():
        for word in re.findall('[\u0d00-\u0d7f\u200c\u200d]+', line):
            count.update(SYL.findall(word))
    return [s for s, n in count.most_common() if n >= limit and V in s[:-1]]


def reduced(s):
    """The syllable with one letter of its cluster taken out, once for each letter."""
    m = re.match('((?:[\u0d15-\u0d3a]\u0d4d)*[\u0d15-\u0d3a])(.*)', s)
    parts, tail = m.group(1).split(V), m.group(2)
    out = [V.join(parts[:i] + parts[i + 1:]) + tail for i in range(len(parts))] if len(parts) > 1 else []
    return [o for o in out if o != s] + [tail] if tail else [o for o in out if o != s]


def main():
    fonts = json.loads((ROOT / 'src/data/fonts.gen.json').read_text('utf-8'))
    syl, gaps = syllables(), {}
    print(len(syl), 'joined syllables')
    for f in fonts:
        if f['script'] != 'ml':
            continue
        bad = set()
        for file in dict.fromkeys(f['files'].values()):
            t = TTFont(ROOT / 'public/fonts' / file)
            t.flavor = None
            b = io.BytesIO()
            t.save(b)
            font, cache = hb.Font(hb.Face(b.getvalue())), {}

            def shape(s):
                if s not in cache:
                    buf = hb.Buffer()
                    buf.add_str(s)
                    buf.guess_segment_properties()
                    hb.shape(font, buf, {})
                    cache[s] = tuple(g.codepoint for g in buf.glyph_infos)
                return cache[s]
            for s in syl:
                g = shape(s)
                if 0 in g or not g or any(shape(r) == g for r in reduced(s)):
                    bad.add(s)
        # a written-out form (with the crescent) has to be complete for the way round to help
        whole = [s for s in sorted(bad)]
        if whole:
            gaps[f['id']] = whole
            print(f"{f['id']:22} {len(whole):5}  {' '.join(whole[:14])}")
        else:
            print(f"{f['id']:22}    ok")
    if '--write' in sys.argv:
        (ROOT / 'src/data/fontGaps.gen.json').write_text(json.dumps(gaps, ensure_ascii=False, separators=(',', ':')) + '\n', 'utf-8')


main()
