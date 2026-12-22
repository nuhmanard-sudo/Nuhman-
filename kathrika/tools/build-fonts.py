#!/usr/bin/env python3
"""Fetches and compresses the fonts, and writes src/data/fonts.gen.json and public/fonts/LICENSES.txt.

Usage: python3 -I tools/build-fonts.py <kalkandam-checkout>/fonts/unicode <folder for downloads> [--again id,id…]

The Malayalam fonts come from a checkout of Kalkandam, all others as whole files from Google Fonts. tools/fonts.lock.json
remembers the address of every file, so that a later run gets the same version. Files that are already in public/fonts
are left alone; --again makes them anew.

Only openly licensed fonts (SIL OFL 1.1 / Apache 2.0) are included. Files are compressed, never subset or edited, so
reserved font names stay valid, and no font has only one half of a pair of brackets. Needs: pip install fonttools brotli
"""
import json
import re
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from fontTools.ttLib.woff2 import compress

ROOT = Path(__file__).resolve().parent.parent
OUT, LOCK = ROOT / "public" / "fonts", ROOT / "tools" / "fonts.lock.json"
SCRIPTS = json.loads((ROOT / "src" / "data" / "scripts.json").read_text("utf8"))

# id, family label, Malayalam label, style tag, folder, {weight: file}
MALAYALAM = [
    ("anek", "Anek", "അനേക്", "clean", "Anek-Malayalam", {"100 800": "AnekMalayalam[wdth,wght].ttf"}),
    ("manjari", "Manjari", "മഞ്ജരി", "clean", "Manjari", {"100": "Manjari-Thin.otf", "400": "Manjari-Regular.otf", "700": "Manjari-Bold.otf"}),
    ("noto-sans", "Noto Sans", "നോട്ടോ സാൻസ്", "clean", "Noto-Sans-Malayalam", {"400": "NotoSansMalayalam-Regular.ttf", "700": "NotoSansMalayalam-Bold.ttf", "900": "NotoSansMalayalam-Black.ttf"}),
    ("gayathri", "Gayathri", "ഗായത്രി", "clean", "Gayathri", {"400": "Gayathri-Regular.otf", "700": "Gayathri-Bold.otf"}),
    ("nupuram", "Nupuram", "നൂപുരം", "clean", "Nupuram", {"300": "Nupuram-Light.ttf", "400": "Nupuram-Regular.ttf", "700": "Nupuram-Bold.ttf", "900": "Nupuram-Black.ttf"}),
    ("malini", "Malini", "മാലിനി", "clean", "Malini", {"400": "Malini-Regular.ttf", "700": "Malini-Bold.ttf", "900": "Malini-Black.ttf"}),
    ("meera", "Meera New", "മീര", "clean", "RIT-Meera-New", {"400": "RIT-MeeraNew.ttf"}),
    ("baloo", "Baloo Chettan", "ബാലു ചേട്ടൻ", "round", "Baloo-Chettan-2", {"400 800": "BalooChettan2[wght].ttf"}),
    ("arima", "Arima", "അരിമ", "round", "Arima", {"100 700": "Arima[wght].ttf"}),
    ("rachana", "Rachana", "രചന", "book", "RIT-Rachana", {"400": "RIT-Rachana-Regular.ttf", "700": "RIT-Rachana-Bold.ttf"}),
    ("noto-serif", "Noto Serif", "നോട്ടോ സെരിഫ്", "book", "Noto-Serif-Malayalam", {"400": "NotoSerifMalayalam-Regular.ttf", "700": "NotoSerifMalayalam-Bold.ttf", "900": "NotoSerifMalayalam-Black.ttf"}),
    ("anjali", "Anjali", "അഞ്ജലി", "book", "Anjali-Old-Lipi", {"400": "AnjaliOldLipi-Regular.ttf"}),
    ("panmana", "Panmana", "പന്മന", "book", "RIT-Panmana", {"400": "RIT-Panmana-Regular.ttf"}),
    ("tnjoy", "TN Joy", "ടി എൻ ജോയ്", "title", "RIT-TNJoy", {"400": "RIT-tnjoy-regular.ttf", "700": "RIT-tnjoy-bold.ttf", "800": "RIT-tnjoy-extrabold.ttf"}),
    ("sundar", "Sundar", "സുന്ദർ", "title", "RIT-Sundar", {"400": "RIT-Sundar.ttf"}),
    ("uroob", "Uroob", "ഉറൂബ്", "title", "RIT-Uroob", {"400": "RIT-Uroob.ttf"}),
    ("keraleeyam", "Keraleeyam", "കേരളീയം", "title", "RIT-Keraleeyam", {"700": "RIT-Keraleeyam-Bold.ttf"}),
    ("dyuthi", "Dyuthi", "ദ്യുതി", "title", "Dyuthi", {"400": "Dyuthi-Regular.ttf"}),
    ("bahadur", "Bahadur", "ബഹദൂർ", "title", "RIT-Bahadur", {"700": "RIT-Bahadur-Bold.ttf"}),
    ("kutty", "Kutty", "കുട്ടി", "title", "RIT-Kutty", {"700": "RIT-Kutty-Bold.ttf"}),
    ("indira", "Indira", "ഇന്ദിര", "title", "RIT-Indira", {"700": "RIT-Indira-Bold.ttf"}),
    ("keram", "Keram", "കേരം", "title", "RIT-Keram", {"700": "RIT-Keram-Bold.ttf"}),
    ("chingam", "Chingam", "ചിങ്ങം", "title", "RIT-Chingam", {"400": "RITChingam.ttf"}),
    ("nupuram-display", "Nupuram Display", "നൂപുരം ഡിസ്പ്ലേ", "title", "Nupuram-Display", {"400": "Nupuram-Display.ttf"}),
    ("nupuram-dots", "Nupuram Dots", "നൂപുരം ഡോട്ട്സ്", "fancy", "Nupuram-Dots", {"400": "Nupuram-Dots.ttf"}),
    ("nupuram-color", "Nupuram Color", "നൂപുരം കളർ", "fancy", "Nupuram-Color", {"400": "Nupuram-Color.colrv0.ttf"}),
    ("ala", "Ala", "അല", "fancy", "RIT-Ala", {"400": "RIT-Ala.ttf"}),
    ("lasya", "Lasya", "ലാസ്യ", "fancy", "RIT-Lasya", {"400": "RIT-Lasya.ttf"}),
    ("thaara", "Thaara", "താര", "fancy", "RIT-Thaara", {"400": "RIT-Thaara.ttf"}),
    ("chilanka", "Chilanka", "ചിലങ്ക", "hand", "Chilanka", {"400": "Chilanka-Regular.ttf"}),
    ("ezhuthu", "Ezhuthu", "എഴുത്ത്", "hand", "RIT-Ezhuthu", {"400": "RIT-Ezhuthu-Regular.ttf"}),
    ("karuna", "Karuna", "കരുണ", "hand", "RIT-Karuna", {"700": "RIT-Karuna-Bold.ttf"}),
    ("karumbi", "Karumbi", "കറുമ്പി", "hand", "Karumbi", {"400": "Karumbi-Regular.ttf"}),
    ("lekha", "Lekha", "ലേഖ", "hand", "RIT-Lekha", {"400": "RIT-Lekha.ttf"}),
    ("nupuram-calligraphy", "Nupuram Calligraphy", "നൂപുരം കാലിഗ്രഫി", "hand", "Nupuram-Calligraphy", {"400": "Nupuram-Calligraphy-Regular.ttf", "700": "Nupuram-Calligraphy-Bold.ttf"}),
]

A, B, C = "400", "400 700", "400 700 900"
# script: (id, label, tag, weights, family where it is called differently). The first of a script sets the size of the others,
# and the first of a style is the partner for fonts of that style that cannot write the script.
GOOGLE = {
    "latin": [
        ("poppins", "Poppins", "clean", C), ("montserrat", "Montserrat", "clean", C), ("inter", "Inter", "clean", C), ("raleway", "Raleway", "clean", C),
        ("league-spartan", "League Spartan", "clean", C), ("barlow", "Barlow Condensed", "clean", C), ("josefin", "Josefin Sans", "clean", B), ("space-grotesk", "Space Grotesk", "clean", B),
        ("anton", "Anton", "title", A), ("bebas", "Bebas Neue", "title", A), ("oswald", "Oswald", "title", B), ("archivo-black", "Archivo Black", "title", A), ("alfa-slab", "Alfa Slab", "title", A, "Alfa Slab One"),
        ("bungee", "Bungee", "title", A), ("teko", "Teko", "title", B), ("russo", "Russo One", "title", A), ("staatliches", "Staatliches", "title", A), ("passion-one", "Passion One", "title", C),
        ("fugaz", "Fugaz One", "title", A), ("rubik-mono", "Rubik Mono", "title", A, "Rubik Mono One"), ("sigmar", "Sigmar", "title", A, "Sigmar One"),
        ("righteous", "Righteous", "round", A), ("fredoka", "Fredoka", "round", B), ("shrikhand", "Shrikhand", "round", A), ("quicksand", "Quicksand", "round", B), ("nunito", "Nunito", "round", C),
        ("comfortaa", "Comfortaa", "round", B), ("lilita", "Lilita One", "round", A), ("titan", "Titan One", "round", A),
        ("bangers", "Bangers", "fancy", A), ("monoton", "Monoton", "fancy", A), ("orbitron", "Orbitron", "fancy", "400 900"), ("press-start", "Press Start", "fancy", A, "Press Start 2P"), ("black-ops", "Black Ops", "fancy", A, "Black Ops One"),
        ("creepster", "Creepster", "fancy", A), ("limelight", "Limelight", "fancy", A), ("luckiest-guy", "Luckiest Guy", "fancy", A), ("bungee-shade", "Bungee Shade", "fancy", A), ("audiowide", "Audiowide", "fancy", A),
        ("rubik-glitch", "Rubik Glitch", "fancy", A), ("rubik-wet", "Rubik Wet Paint", "fancy", A), ("faster-one", "Faster One", "fancy", A), ("metal-mania", "Metal Mania", "fancy", A), ("nosifer", "Nosifer", "fancy", A),
        ("vt323", "VT323", "fancy", A), ("rye", "Rye", "fancy", A), ("unifraktur", "Unifraktur", "fancy", A, "UnifrakturMaguntia"),
        ("playfair", "Playfair Display", "book", C), ("abril", "Abril Fatface", "book", A), ("cinzel", "Cinzel", "book", B), ("special-elite", "Special Elite", "book", A), ("dm-serif", "DM Serif Display", "book", A),
        ("lora", "Lora", "book", B), ("cormorant", "Cormorant Garamond", "book", B), ("yeseva", "Yeseva One", "book", A), ("bodoni", "Bodoni Moda", "book", C), ("cinzel-deco", "Cinzel Decorative", "book", B),
        ("pacifico", "Pacifico", "hand", A), ("lobster", "Lobster", "hand", A), ("dancing", "Dancing Script", "hand", B), ("great-vibes", "Great Vibes", "hand", A), ("caveat", "Caveat", "hand", B), ("permanent-marker", "Permanent Marker", "hand", A),
        ("satisfy", "Satisfy", "hand", A), ("sacramento", "Sacramento", "hand", A), ("kaushan", "Kaushan Script", "hand", A), ("allura", "Allura", "hand", A), ("parisienne", "Parisienne", "hand", A), ("indie-flower", "Indie Flower", "hand", A),
        ("shadows", "Shadows Into Light", "hand", A), ("amatic", "Amatic SC", "hand", B), ("patrick", "Patrick Hand", "hand", A), ("courgette", "Courgette", "hand", A), ("yellowtail", "Yellowtail", "hand", A), ("rock-salt", "Rock Salt", "hand", A), ("playball", "Playball", "hand", A),
    ],
    "ar": [
        ("cairo", "Cairo", "clean", C), ("tajawal", "Tajawal", "clean", C), ("almarai", "Almarai", "clean", B), ("plex-arabic", "Plex Sans Arabic", "clean", B, "IBM Plex Sans Arabic"), ("noto-arabic", "Noto Sans Arabic", "clean", C),
        ("readex", "Readex Pro", "clean", B), ("alexandria", "Alexandria", "clean", C), ("vazirmatn", "Vazirmatn", "clean", C), ("mada", "Mada", "clean", B), ("fustat", "Fustat", "clean", B), ("beiruti", "Beiruti", "clean", B),
        ("zain", "Zain", "clean", B), ("estedad", "Estedad", "clean", B), ("rubik", "Rubik", "clean", C),
        ("baloo-arabic", "Baloo Bhaijaan", "round", B, "Baloo Bhaijaan 2"), ("marhey", "Marhey", "round", B), ("lemonada", "Lemonada", "round", B),
        ("lalezar", "Lalezar", "title", A), ("reem-kufi", "Reem Kufi", "title", B), ("noto-kufi", "Noto Kufi", "title", C, "Noto Kufi Arabic"), ("changa", "Changa", "title", B), ("kufam", "Kufam", "title", B), ("el-messiri", "El Messiri", "title", B),
        ("jomhuria", "Jomhuria", "title", A), ("rakkas", "Rakkas", "title", A), ("katibeh", "Katibeh", "title", A), ("badeen", "Badeen", "title", A, "Badeen Display"),
        ("amiri", "Amiri", "book", B), ("scheherazade", "Scheherazade", "book", B, "Scheherazade New"), ("noto-naskh", "Noto Naskh", "book", B, "Noto Naskh Arabic"), ("markazi", "Markazi", "book", B, "Markazi Text"), ("harmattan", "Harmattan", "book", B),
        ("lateef", "Lateef", "book", B), ("mirza", "Mirza", "book", B), ("parastoo", "Parastoo", "book", B), ("alkalami", "Alkalami", "book", A), ("amiri-quran", "Amiri Quran", "book", A),
        ("aref-ruqaa", "Aref Ruqaa", "hand", B), ("noto-nastaliq", "Noto Nastaliq", "hand", B, "Noto Nastaliq Urdu"), ("gulzar", "Gulzar", "hand", A), ("playpen-arabic", "Playpen Arabic", "hand", B, "Playpen Sans Arabic"), ("ruwudu", "Ruwudu", "hand", B), ("vibes", "Vibes", "hand", A),
        ("blaka", "Blaka", "fancy", A), ("blaka-hollow", "Blaka Hollow", "fancy", A), ("qahiri", "Qahiri", "fancy", A), ("handjet", "Handjet", "fancy", B),
        ("blaka-ink", "Blaka Ink", "fancy", A), ("reem-kufi-ink", "Reem Kufi Ink", "fancy", A), ("aref-ruqaa-ink", "Aref Ruqaa Ink", "fancy", B), ("cairo-play", "Cairo Play", "fancy", "700"),
    ],
    "deva": [
        ("noto-deva", "Noto Sans", "clean", C, "Noto Sans Devanagari"), ("hind", "Hind", "clean", B), ("akshar", "Akshar", "title", B), ("khand", "Khand", "title", "700"), ("yatra", "Yatra One", "title", A), ("rozha", "Rozha One", "title", A),
        ("baloo-deva", "Baloo", "round", B, "Baloo 2"), ("martel", "Martel", "book", B), ("tiro-deva", "Tiro", "book", A, "Tiro Devanagari Hindi"), ("modak", "Modak", "fancy", A), ("sarpanch", "Sarpanch", "fancy", "400 900"), ("tillana", "Tillana", "fancy", A),
        ("kalam", "Kalam", "hand", "400"), ("amita", "Amita", "hand", A),
    ],
    "taml": [
        ("noto-taml", "Noto Sans", "clean", C, "Noto Sans Tamil"), ("catamaran", "Catamaran", "clean", C), ("anek-taml", "Anek", "clean", B, "Anek Tamil"), ("hind-taml", "Hind Madurai", "clean", B), ("pavanam", "Pavanam", "clean", A), ("meera-inimai", "Meera Inimai", "clean", A),
        ("coiny", "Coiny", "title", A), ("baloo-taml", "Baloo Thambi", "round", B, "Baloo Thambi 2"), ("noto-serif-taml", "Noto Serif", "book", C, "Noto Serif Tamil"), ("tiro-taml", "Tiro", "book", A, "Tiro Tamil"), ("kavivanar", "Kavivanar", "hand", A),
    ],
    "telu": [
        ("noto-telu", "Noto Sans", "clean", C, "Noto Sans Telugu"), ("hind-telu", "Hind Guntur", "clean", B), ("ntr", "NTR", "clean", A), ("ramabhadra", "Ramabhadra", "title", A), ("suravaram", "Suravaram", "title", A), ("ramaraja", "Ramaraja", "title", A),
        ("baloo-telu", "Baloo Tammudu", "round", B, "Baloo Tammudu 2"), ("noto-serif-telu", "Noto Serif", "book", C, "Noto Serif Telugu"), ("gurajada", "Gurajada", "book", A), ("ravi-prakash", "Ravi Prakash", "fancy", A), ("tenali", "Tenali Ramakrishna", "fancy", A), ("lakki-reddy", "Lakki Reddy", "hand", A),
    ],
    "knda": [
        ("noto-knda", "Noto Sans", "clean", C, "Noto Sans Kannada"), ("anek-knda", "Anek", "title", B, "Anek Kannada"), ("baloo-knda", "Baloo Tamma", "round", B, "Baloo Tamma 2"), ("noto-serif-knda", "Noto Serif", "book", C, "Noto Serif Kannada"), ("tiro-knda", "Tiro", "book", A, "Tiro Kannada"),
        ("benne", "Benne", "book", A), ("akaya", "Akaya", "fancy", A, "Akaya Kanadaka"), ("hubballi", "Hubballi", "hand", A),
    ],
    "beng": [
        ("noto-beng", "Noto Sans", "clean", C, "Noto Sans Bengali"), ("hind-beng", "Hind Siliguri", "clean", B), ("mina", "Mina", "clean", B), ("anek-beng", "Anek", "title", B, "Anek Bangla"), ("baloo-beng", "Baloo Da", "round", B, "Baloo Da 2"),
        ("noto-serif-beng", "Noto Serif", "book", B, "Noto Serif Bengali"), ("tiro-beng", "Tiro", "book", A, "Tiro Bangla"), ("atma", "Atma", "fancy", B), ("galada", "Galada", "hand", A),
    ],
    "gujr": [
        ("noto-gujr", "Noto Sans", "clean", C, "Noto Sans Gujarati"), ("hind-gujr", "Hind Vadodara", "clean", B), ("kumar", "Kumar One", "title", A), ("baloo-gujr", "Baloo Bhai", "round", B, "Baloo Bhai 2"), ("noto-serif-gujr", "Noto Serif", "book", B, "Noto Serif Gujarati"),
        ("rasa", "Rasa", "book", B), ("mogra", "Mogra", "fancy", A), ("farsan", "Farsan", "hand", A),
    ],
    "guru": [
        ("noto-guru", "Noto Sans", "clean", C, "Noto Sans Gurmukhi"), ("mukta-guru", "Mukta Mahee", "clean", B), ("anek-guru", "Anek", "title", B, "Anek Gurmukhi"), ("baloo-guru", "Baloo Paaji", "round", B, "Baloo Paaji 2"), ("noto-serif-guru", "Noto Serif", "book", C, "Noto Serif Gurmukhi"),
        ("tiro-guru", "Tiro", "book", A, "Tiro Gurmukhi"), ("langar", "Langar", "fancy", A),
    ],
    "orya": [("noto-orya", "Noto Sans", "clean", C, "Noto Sans Oriya"), ("anek-orya", "Anek", "title", B, "Anek Odia"), ("baloo-orya", "Baloo Bhaina", "round", B, "Baloo Bhaina 2"), ("noto-serif-orya", "Noto Serif", "book", B, "Noto Serif Oriya")],
    "sinh": [
        ("noto-sinh", "Noto Sans", "clean", C, "Noto Sans Sinhala"), ("gemunu", "Gemunu Libre", "title", B), ("stick-no-bills", "Stick No Bills", "fancy", B), ("yaldevi", "Yaldevi", "clean", B), ("abhaya", "Abhaya Libre", "book", B), ("noto-serif-sinh", "Noto Serif", "book", C, "Noto Serif Sinhala"),
    ],
    "olck": [("noto-olck", "Noto Sans", "clean", B, "Noto Sans Ol Chiki")],
    "mtei": [("noto-mtei", "Noto Sans", "clean", C, "Noto Sans Meetei Mayek")],
    "thaa": [("noto-thaa", "Noto Sans", "clean", C, "Noto Sans Thaana")],
    "syrc": [("noto-syrc", "Noto Sans", "clean", C, "Noto Sans Syriac"), ("noto-syrc-east", "Eastern", "book", B, "Noto Sans Syriac Eastern"), ("noto-syrc-west", "Western", "book", B, "Noto Sans Syriac Western")],
    "tibt": [("noto-tibt", "Noto Serif", "book", B, "Noto Serif Tibetan")],
    "tfng": [("noto-tfng", "Noto Sans", "clean", A, "Noto Sans Tifinagh")],
    "hebr": [
        ("heebo", "Heebo", "clean", C), ("assistant", "Assistant", "clean", B), ("secular", "Secular One", "title", A), ("karantina", "Karantina", "title", B), ("varela", "Varela Round", "round", A), ("frank-ruhl", "Frank Ruhl Libre", "book", C), ("suez", "Suez One", "book", A),
    ],
    "grek": [
        ("commissioner", "Commissioner", "clean", B), ("play", "Play", "clean", B), ("advent", "Advent Pro", "title", C), ("roboto-slab", "Roboto Slab", "book", C), ("alegreya", "Alegreya", "book", B), ("gfs-didot", "GFS Didot", "book", A), ("mynerve", "Mynerve", "hand", A),
    ],
    "thai": [
        ("noto-thai", "Noto Sans", "clean", C, "Noto Sans Thai"), ("kanit", "Kanit", "clean", C), ("prompt", "Prompt", "clean", B), ("sarabun", "Sarabun", "clean", B), ("chonburi", "Chonburi", "title", A), ("mitr", "Mitr", "round", B), ("noto-serif-thai", "Noto Serif", "book", C, "Noto Serif Thai"),
        ("pattaya", "Pattaya", "fancy", A), ("srisakdi", "Srisakdi", "fancy", B), ("itim", "Itim", "hand", A), ("sriracha", "Sriracha", "hand", A), ("mali", "Mali", "hand", B), ("charm", "Charm", "hand", B),
    ],
    "khmr": [
        ("noto-khmr", "Noto Sans", "clean", C, "Noto Sans Khmer"), ("koulen", "Koulen", "title", A), ("bokor", "Bokor", "title", A), ("battambang", "Battambang", "book", C), ("hanuman", "Hanuman", "book", C), ("noto-serif-khmr", "Noto Serif", "book", B, "Noto Serif Khmer"), ("moul", "Moul", "fancy", A),
        ("dangrek", "Dangrek", "fancy", A), ("fasthand", "Fasthand", "hand", A),
    ],
    "laoo": [("noto-laoo", "Noto Sans", "clean", C, "Noto Sans Lao"), ("noto-serif-laoo", "Noto Serif", "book", C, "Noto Serif Lao")],
    "mymr": [("noto-mymr", "Noto Sans", "clean", C, "Noto Sans Myanmar"), ("padauk", "Padauk", "round", B), ("noto-serif-mymr", "Noto Serif", "book", B, "Noto Serif Myanmar")],
    "ethi": [("noto-ethi", "Noto Sans", "clean", C, "Noto Sans Ethiopic"), ("noto-serif-ethi", "Noto Serif", "book", B, "Noto Serif Ethiopic"), ("abyssinica", "Abyssinica", "hand", A, "Abyssinica SIL")],
    "geor": [("noto-geor", "Noto Sans", "clean", C, "Noto Sans Georgian"), ("noto-serif-geor", "Noto Serif", "book", C, "Noto Serif Georgian")],
    # every phone has plain letters for these, and whole fonts are large: only a few with a character of their own
    "kore": [
        ("gowun", "Gowun Dodum", "clean", A), ("black-han", "Black Han Sans", "title", A), ("do-hyeon", "Do Hyeon", "title", A), ("jua", "Jua", "round", A), ("dongle", "Dongle", "round", B), ("nanum-myeongjo", "Nanum Myeongjo", "book", "700"),
        ("gugi", "Gugi", "fancy", A), ("gaegu", "Gaegu", "hand", B), ("nanum-pen", "Nanum Pen", "hand", A, "Nanum Pen Script"),
    ],
    "jpan": [("rocknroll", "RocknRoll One", "round", A), ("dela", "Dela Gothic", "title", A, "Dela Gothic One"), ("dotgothic", "DotGothic16", "fancy", A), ("yusei", "Yusei Magic", "hand", A)],
    "hans": [("zcool-kuaile", "ZCOOL KuaiLe", "round", A), ("zcool-huangyou", "ZCOOL HuangYou", "title", A, "ZCOOL QingKe HuangYou")],
    "armn": [("noto-armn", "Noto Sans", "clean", C, "Noto Sans Armenian"), ("noto-serif-armn", "Noto Serif", "book", C, "Noto Serif Armenian")],
}

# These files do not say it themselves; checked against the packages of Fontsource.
LICENCE = {"Monoton": "OFL-1.1", "Nanum Myeongjo": "OFL-1.1", "Yatra One": "OFL-1.1", "Yellowtail": "Apache-2.0"}
TITLES = {"OFL-1.1": "SIL Open Font License, Version 1.1", "Apache-2.0": "Apache License, Version 2.0"}


def get(url: str) -> bytes:
    for n in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "curl/8"}), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError:
            raise
        except OSError:
            if n == 3:
                raise
    raise OSError(url)


def fetch(family: str, weights: list[str], lock: dict[str, str], store: Path) -> dict[str, Path]:
    """Whole files, not the parts for single scripts that browsers get."""
    if any(f"{family} {w}" not in lock for w in weights):
        css = get(f"https://fonts.googleapis.com/css?family={urllib.parse.quote_plus(family)}:{','.join(weights)}&subset=all").decode()
        for w, url in re.findall(r"font-style: normal;\s*font-weight: (\d+);.*?url\((https://fonts\.gstatic\.com/[^)]+)\)", css, re.S):
            lock.setdefault(f"{family} {w}", url)
    out = {}
    for w in weights:
        url = lock[f"{family} {w}"]
        out[w] = store / f"{family.replace(' ', '')}-{w}{Path(url).suffix}"
        if not out[w].exists():
            out[w].write_bytes(get(url))
    return out


def squeeze(job: tuple[Path, Path]) -> None:
    compress(str(job[0]), str(job[1]))


def look(job: tuple[str, list[Path], str]) -> dict:
    """What a family can write, how large it draws, and what it says about its licence."""
    script, files, family = job
    fonts = [TTFont(f, lazy=True) for f in files]
    maps = [f.getBestCmap() for f in fonts]
    has = lambda s: all(ord(c) in m for m in maps for c in s)
    for a, b in ("()", "[]", "{}", "«»"):
        if has(a) != has(b) or any(ord(a) in m for m in maps) != any(ord(b) in m for m in maps):
            print(f"  {family} has only one of {a}{b}")
            assert script == "ml", "the other one would come from another font, and in Arabic the wrong way round"
    f, m, names = fonts[0], maps[0], fonts[0]["name"]
    said = " ".join(names.getDebugName(i) or "" for i in (13, 14))
    kind = LICENCE.get(family) or ("OFL-1.1" if re.search(r"open ?font ?licen[sc]e|/OFL\b", said, re.I) else "Apache-2.0" if re.search("apache", said, re.I) else None)
    size = 0.0
    if script not in ("ml", "latin"):
        glyphs, boxes = f.getGlyphSet(), []
        for c in SCRIPTS[script]["test"]:
            if ord(c) in m and c.isalpha():
                pen = BoundsPen(glyphs)
                glyphs[m[ord(c)]].draw(pen)
                if pen.bounds:
                    boxes.append((pen.bounds[3] - pen.bounds[1], glyphs[m[ord(c)]].width))
        if len(boxes) > 5:
            size = (sum(h for h, _ in boxes) * sum(w for _, w in boxes)) ** 0.5 / len(boxes) / f["head"].unitsPerEm
    return {"can": [k for k, s in SCRIPTS.items() if k != "ml" and has(s["test"])], "licence": kind, "copy": (names.getDebugName(0) or "").strip(), "size": size, "own": script == "ml" or has(SCRIPTS[script]["test"])}


def main() -> None:
    src, store = Path(sys.argv[1]), Path(sys.argv[2])
    again = set(sys.argv[4].split(",")) if len(sys.argv) > 4 and sys.argv[3] == "--again" else set()
    store.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    lock = json.loads(LOCK.read_text("utf8")) if LOCK.exists() else {}

    fonts, jobs, looks = [], [], []
    for fid, name, ml, tag, folder, faces in MALAYALAM:
        files = {w: f"{fid}-{'var' if ' ' in w else w}.woff2" for w in faces}
        jobs += [(src / folder / fn, OUT / files[w]) for w, fn in faces.items()]
        looks.append(("ml", [src / folder / fn for fn in faces.values()], folder))
        fonts.append({"id": fid, "name": name, "ml": ml, "tag": tag, "script": "ml", "files": files})
    rest = [(script, *f) for script, l in GOOGLE.items() for f in l]
    with ThreadPoolExecutor(12) as ex:
        got = list(ex.map(lambda x: fetch(x[5] if len(x) > 5 else x[2], x[4].split(), lock, store), rest))
    for (script, fid, name, tag, _, *family), files in zip(rest, got):
        jobs += [(p, OUT / f"{fid}-{w}.woff2") for w, p in files.items()]
        looks.append((script, list(files.values()), family[0] if family else name))
        fonts.append({"id": fid, "name": name, "tag": tag, "script": script, "files": {w: f"{fid}-{w}.woff2" for w in files}})
    assert len({f["id"] for f in fonts}) == len(fonts), "an id is used twice"
    LOCK.write_text(json.dumps(dict(sorted(lock.items())), indent=0, ensure_ascii=False) + "\n", "utf8")

    wanted = {j[1] for j in jobs}
    for p in OUT.glob("*.woff2"):
        if p not in wanted:
            p.unlink()
    with ProcessPoolExecutor() as ex:
        list(ex.map(squeeze, [j for j in jobs if not j[1].exists() or j[1].stem.rsplit("-", 1)[0] in again], chunksize=2))
        seen = list(ex.map(look, looks, chunksize=4))

    unknown = [family for f, s, (_, _, family) in zip(fonts, seen, looks) if f["script"] != "ml" and not s["licence"]]
    assert not unknown, f"which licence? {unknown}"
    first: dict[str, float] = {}
    for f, s, (_, _, family) in zip(fonts, seen, looks):
        assert s["own"], f"{family} cannot write all of {f['script']}"
        f["can"] = " ".join(s["can"])
        if s["size"] > 0.05:
            k = first.setdefault(f["script"], s["size"]) / s["size"]
            f["k"] = round(max(0.7, min(1.9, k)), 2)
    lines = [json.dumps({k: v for k, v in f.items() if k != "k" or v != 1}, ensure_ascii=False) for f in fonts]
    (ROOT / "src" / "data" / "fonts.gen.json").write_text("[\n " + ",\n ".join(lines) + "\n]\n", "utf8")

    with (OUT / "LICENSES.txt").open("w", encoding="utf8") as out:
        out.write("Fonts bundled with Kathrika. Each family keeps its own licence. None of them was changed, only compressed.\n")
        for kind, title in TITLES.items():
            out.write(f"\n\n{'=' * 78}\n{title}\n{'=' * 78}\n")
            for f, s, (script, _, family) in sorted(zip(fonts, seen, looks), key=lambda x: x[2][2].lower()):
                if script != "ml" and s["licence"] == kind:
                    out.write(f"{family}: {s['copy'] or 'see fonts.google.com/specimen/' + family.replace(' ', '+')}\n")
            out.write("\n" + (ROOT / "tools" / "licences" / f"{kind}.txt").read_text("utf8").strip() + "\n")
        for _, name, _, _, folder, _ in MALAYALAM:
            lic = next(p for p in (src / folder).iterdir() if p.name in {"OFL.txt", "LICENSE.txt"})
            text = lic.read_text("utf8", errors="replace").strip()
            assert re.search(r"SIL Open Font License|OPEN FONT LICENSE", text, re.I), folder
            out.write(f"\n\n{'=' * 78}\n{name} ({folder})\n{'=' * 78}\n{text}\n")

    total = sum(p.stat().st_size for p in wanted)
    print(f"{len(fonts)} families, {len(wanted)} files, {total / 1e6:.2f} MB")
    for script in dict.fromkeys(f["script"] for f in fonts):
        l = [f for f in fonts if f["script"] == script]
        print(f"  {script:6} {len(l):3} families {sum((OUT / n).stat().st_size for f in l for n in f['files'].values()) / 1e6:6.2f} MB   can also be written with {sum(script in f['can'].split() for f in fonts) - (len(l) if script != 'ml' else 0)} others")


if __name__ == "__main__":
    main()
