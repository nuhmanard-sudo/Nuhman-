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
| [TensorFlow.js](https://github.com/tensorflow/tfjs) | Apache 2.0 | Runs the three networks below on the phone |
| MediaPipe [Selfie Segmentation](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MediaPipe%20Selfie%20Segmentation.pdf) and [MagicTouch](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MagicTouch.pdf) by Google | Apache 2.0 | Find people, and what is tapped, to cut them out: `public/nets/people.net` and `tap.net`. Put into another file format by `tools/nets.py` |
| U²-Netp by Xuebin Qin and others, as packed by [@planby-tech/rmbg-webgpu](https://www.npmjs.com/package/@planby-tech/rmbg-webgpu) | Apache 2.0 | Finds what stands out in a picture: `public/nets/thing.net`. Put into another file format by `tools/nets.py` |
| [RNNoise](https://gitlab.xiph.org/xiph/rnnoise) by Jean-Marc Valin and others, as packed by [@jitsi/rnnoise-wasm](https://www.npmjs.com/package/@jitsi/rnnoise-wasm) | BSD-3-Clause, the package Apache 2.0 | Keeps a voice and takes noise away (Clean sound) |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime) | MIT | Runs the speech models for captions on the phone. Its WebAssembly part also holds Eigen (MPL-2.0), protobuf (BSD), Abseil (Apache 2.0) and more, see its ThirdPartyNotices.txt |
| [shruti-onnx](https://www.npmjs.com/package/shruti-onnx) by Udgam Labs | Apache 2.0 | Turns what the speech model Shruti says into text |
| [onnx-asr](https://pypi.org/project/onnx-asr/) by Ilya Stupakov | MIT | `public/speech/nemo80.onnx`, which prepares sound for the speech model Koyal, and the way that model's answers are read |
| [free-music-library-mcp](https://pypi.org/project/free-music-library-mcp/) by Surendran B | MIT | The list of the music on incompetech.com, `public/data/incompetech.txt` |
| 312 font families, the Malayalam ones from Kalkandam, the others from [Google Fonts](https://fonts.google.com) | SIL OFL 1.1, Apache 2.0 | Listed with their licences in [public/fonts/LICENSES.txt](public/fonts/LICENSES.txt) |

FFmpeg's encoder comes under the LGPL, which wants people to be able to put a changed encoder into the app that they got. The package
`@mediabunny/aac-encoder` says how the encoder is built, and this folder holds everything else that the apps are built from. Two things belong to
that, and they are for the owner to settle before the apps go to a store: this repository has to stay readable for everybody (or the files have
to be offered in another way), and the licence that is still to be chosen for the editor has to let people build the app for their own use.

The two phone apps also contain Google's [Mobile Ads SDK](https://developers.google.com/admob) and
[User Messaging Platform](https://developers.google.com/admob/ump), which show [ads](docs/PACKAGING.md#ads) and ask about privacy. They are not open source: Google
gives them out under its own terms, and whoever publishes the apps accepts those in AdMob. The web page does not have them.

## What the app loads when somebody wants it

None of this is part of the app or of this folder.

- **Music by Kevin MacLeod** (1,442 pieces, [incompetech.com](https://incompetech.com)), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Whoever
  publishes a video with it has to name the piece, its maker and the licence. The app keeps these with the piece and shows them on the export screen, ready to copy.
- **Search results from [Wikimedia Commons](https://commons.wikimedia.org) and [Openverse](https://openverse.org).** Only works in the public domain or under CC0 and CC BY are offered.
  Kathrika is not endorsed by either of them.

- **Two speech models for captions**, from [Hugging Face](https://huggingface.co), each fetched once when somebody chooses it:
  [Koyal Malayalam ASR 120M](https://huggingface.co/adalat-ai/koyal-ml-120m-1.0) by Adalat AI under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), in the form its
  makers prepared for ONNX Runtime, unchanged (its encoder started from AI4Bharat's MahaDhwani, MIT); and [Shruti](https://huggingface.co/udgamlabs/Shruti-ONNX) for Malayalam by
  Udgam Labs under Apache 2.0, a changed [Cactus Whistle](https://huggingface.co/Cactus-Compute/whistle), with its NOTICE at that address. The app names both under Settings.
  Kathrika is not endorsed by either of them.

Pixabay, Mixkit and similar sites do not allow their music inside other apps. The app links to them, and people add the files they have saved there.

No FML or ML-TT font is included, because their licences do not allow it or are not known. People add their own font files in the app.
