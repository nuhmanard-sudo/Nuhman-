# What Kathrika is made with

The editor, its templates, effects, stickers, 302 of its sound effects and its built-in music were made for this project, by code in this folder. No
licence has been chosen for them yet, so they belong to the owner of this repository.

These parts come from others. Their licences are in [public/licenses.txt](public/licenses.txt), which is also part of the app, under
**Settings → Fonts and software used**.

| Part | Licence | What for |
| --- | --- | --- |
| [Mediabunny](https://github.com/Vanilagy/mediabunny) | MPL-2.0 | Reading and writing video and sound files |
| [FFmpeg](https://ffmpeg.org)'s AAC encoder, as packed by `@mediabunny/aac-encoder` | LGPL-2.1 or later | Sound in exported videos where the phone has no encoder of its own |
| [Preact](https://preactjs.com), Preact Signals, [fflate](https://github.com/101arrowz/fflate), [Capacitor](https://capacitorjs.com) | MIT | Screens, zip files, the two phone apps |
| [Swathanthra Malayalam Computing corpus](https://gitlab.com/smc/corpus), adapted from the word list of [Kalkandam](https://github.com/Dexters-Hub/kalkandam) | CC BY-SA 4.0 | The word list for typing with English letters, `public/data/ml-words.txt`. The changed list is under the same licence, see [LICENSE-words.md](public/data/LICENSE-words.md) |
| [Kalkandam](https://github.com/Dexters-Hub/kalkandam) | MIT | Its letter tables helped to check those for FML fonts |
| [ml-ascii-fontmaps](https://github.com/indic-archive/ml-ascii-fontmaps) | CC0 1.0 | Its letter tables helped to check those for ML-TT fonts |
| [earshot](https://github.com/Leonxlnx/earshot) by Leon Lin | MIT | 922 recorded sound effects in `public/sounds` |
| [SFX Kit](https://github.com/wyzowl/sfx-kit) by Wyzowl | CC0 1.0 | 320 recorded sound effects in `public/sounds` |
| 312 font families, the Malayalam ones from Kalkandam, the others from [Google Fonts](https://fonts.google.com) | SIL OFL 1.1, Apache 2.0 | Listed with their licences in [public/fonts/LICENSES.txt](public/fonts/LICENSES.txt) |

No FML or ML-TT font is included, because their licences do not allow it or are not known. People add their own font files in the app.
