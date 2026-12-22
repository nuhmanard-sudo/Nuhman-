#!/usr/bin/env python3
"""Compresses the bundled fonts to WOFF2 and writes src/data/fonts.gen.json plus public/fonts/LICENSES.txt.

Usage: python3 -I tools/build-fonts.py <kalkandam-checkout>/fonts/unicode <node_modules>

Only openly licensed fonts (SIL OFL 1.1 / Apache 2.0) are included. Files are compressed, never subset or edited, so
reserved font names stay valid. Needs: pip install fonttools brotli
"""
import json
import re
import shutil
import sys
from pathlib import Path

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "fonts"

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

# id, label, tag, npm package, [weights], subset
OTHER = [
    ("poppins", "Poppins", "clean", "poppins", [400, 700, 900], "latin"),
    ("montserrat", "Montserrat", "clean", "montserrat", [400, 700, 900], "latin"),
    ("anton", "Anton", "title", "anton", [400], "latin"),
    ("bebas", "Bebas Neue", "title", "bebas-neue", [400], "latin"),
    ("oswald", "Oswald", "title", "oswald", [400, 700], "latin"),
    ("archivo-black", "Archivo Black", "title", "archivo-black", [400], "latin"),
    ("alfa-slab", "Alfa Slab", "title", "alfa-slab-one", [400], "latin"),
    ("righteous", "Righteous", "round", "righteous", [400], "latin"),
    ("fredoka", "Fredoka", "round", "fredoka", [400, 700], "latin"),
    ("shrikhand", "Shrikhand", "round", "shrikhand", [400], "latin"),
    ("bangers", "Bangers", "fancy", "bangers", [400], "latin"),
    ("monoton", "Monoton", "fancy", "monoton", [400], "latin"),
    ("orbitron", "Orbitron", "fancy", "orbitron", [400, 900], "latin"),
    ("press-start", "Press Start", "fancy", "press-start-2p", [400], "latin"),
    ("black-ops", "Black Ops", "fancy", "black-ops-one", [400], "latin"),
    ("creepster", "Creepster", "fancy", "creepster", [400], "latin"),
    ("limelight", "Limelight", "fancy", "limelight", [400], "latin"),
    ("playfair", "Playfair Display", "book", "playfair-display", [400, 700, 900], "latin"),
    ("abril", "Abril Fatface", "book", "abril-fatface", [400], "latin"),
    ("cinzel", "Cinzel", "book", "cinzel", [400, 700], "latin"),
    ("special-elite", "Special Elite", "book", "special-elite", [400], "latin"),
    ("pacifico", "Pacifico", "hand", "pacifico", [400], "latin"),
    ("lobster", "Lobster", "hand", "lobster", [400], "latin"),
    ("dancing", "Dancing Script", "hand", "dancing-script", [400, 700], "latin"),
    ("great-vibes", "Great Vibes", "hand", "great-vibes", [400], "latin"),
    ("caveat", "Caveat", "hand", "caveat", [400, 700], "latin"),
    ("permanent-marker", "Permanent Marker", "hand", "permanent-marker", [400], "latin"),
    ("amiri", "Amiri", "book", "amiri", [400, 700], "arabic"),
    ("reem-kufi", "Reem Kufi", "title", "reem-kufi", [400, 700], "arabic"),
]


def main() -> None:
    src, modules = Path(sys.argv[1]), Path(sys.argv[2])
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    fonts, licences, total = [], [], 0
    for fid, name, ml, tag, folder, faces in MALAYALAM:
        files = {}
        for weight, fn in faces.items():
            font = TTFont(src / folder / fn)
            font.flavor = "woff2"
            dst = OUT / f"{fid}-{weight.split()[0] if ' ' not in weight else 'var'}.woff2"
            font.save(dst)
            files[weight] = dst.name
            total += dst.stat().st_size
        lic = next(p for p in (src / folder).iterdir() if p.name in {"OFL.txt", "LICENSE.txt"})
        text = lic.read_text(encoding="utf8", errors="replace").strip()
        assert re.search(r"SIL Open Font License|OPEN FONT LICENSE", text, re.I), folder
        licences.append((f"{name} ({folder})", text))
        fonts.append({"id": fid, "name": name, "ml": ml, "tag": tag, "script": "ml", "files": files})
    for fid, name, tag, pkg, weights, subset in OTHER:
        base = modules / "@fontsource" / pkg
        files = {}
        for w in weights:
            s = base / "files" / f"{pkg}-{subset}-{w}-normal.woff2"
            dst = OUT / f"{fid}-{w}.woff2"
            shutil.copyfile(s, dst)
            files[str(w)] = dst.name
            total += dst.stat().st_size
        licences.append((name, (base / "LICENSE").read_text(encoding="utf8").strip()))
        fonts.append({"id": fid, "name": name, "tag": tag, "script": "ar" if subset == "arabic" else "latin", "files": files})
    (ROOT / "src" / "data").mkdir(parents=True, exist_ok=True)
    (ROOT / "src" / "data" / "fonts.gen.json").write_text(json.dumps(fonts, ensure_ascii=False, indent=1), encoding="utf8")

    # one copy of each distinct licence body, with every family's own copyright notice kept
    with (OUT / "LICENSES.txt").open("w", encoding="utf8") as f:
        f.write("Fonts bundled with Kathrika. Each family keeps its own licence, reproduced below.\n")
        for name, text in licences:
            f.write(f"\n\n{'=' * 78}\n{name}\n{'=' * 78}\n{text}\n")
    print(f"{len(fonts)} families, {sum(len(x['files']) for x in fonts)} files, {total / 1e6:.2f} MB")
    for p in sorted(OUT.glob('*.woff2'), key=lambda p: -p.stat().st_size)[:12]:
        print(f"  {p.stat().st_size / 1024:7.0f} KB {p.name}")


if __name__ == "__main__":
    main()
