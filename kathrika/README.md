# Kathrika കത്രിക

A video editor for Android phones and iPhones, made for people who write Malayalam. *Kathrika* means scissors.

It runs as a web page, as an Android app and as an iPhone/iPad app, all from the code in this folder. Videos, photos and recordings are
edited on the phone itself. Nothing is uploaded, and there are no accounts. The phone apps can show Google's ads outside the editor, once their owner
[enters the numbers for them](docs/PACKAGING.md#ads). Until then the finished apps have none, and test builds show Google's test ads.

**To try it on an Android phone:** see [Just try it on an Android phone](docs/PACKAGING.md#just-try-it-on-an-android-phone).
**To build, sign and publish the apps:** [docs/PACKAGING.md](docs/PACKAGING.md).

## What it can do

| | |
| --- | --- |
| **Cutting** | Split, trim (also to the playhead), join, reorder, freeze, reverse, replace, overlays, select many, group, combine clips into one and open them again, copy and paste clips or only their look, markers, split at scene changes, remove silences, sync a separate sound |
| **Speed** | 0.1× to 100×, curves with presets or your own points, ramps on the beat, smooth slow motion, motion blur |
| **Picture** | Crop, turn, mirror, straighten, correct perspective, borders, masks (shapes, pen, brush, text), chroma key, blend modes, opacity, steady shaky video, remove flicker and noise, motion tracking, hide or blur an area |
| **Background removal** | People, animals and things are cut out on the phone itself, in photos and in videos: found by the app, or tapped on. A brush puts back or takes away what it got wrong. Behind them: nothing, blur, grey, dark, a colour, or the clips below. It works on while the editing goes on, and can be stopped and taken up again |
| **Colour** | 20 adjustments, HSL, curves, colour wheels, LUT files (.cube), match the colour of another clip, auto, scopes, 104 filters, also for one area only |
| **Animation** | Keyframes for place, volume, strength and masks with ready or own easing, 117 clip animations, 158 transitions and a maker for your own, 194 effects |
| **Text** | 131 looks, 115 animations, 54 titles, karaoke, vertical and curved text, a look per word, stickers, speech bubbles, drawing by hand, your own stickers |
| **Captions** | From the speech in the video (Malayalam, also mixed with English, and English), by typing, tapping along or from a file (SRT, VTT, LRC, ASS); split, join and move lines, find and replace words; saved as SRT |
| **Sound** | 1,544 sound effects in 34 groups (1,242 recorded ones with an open licence, 302 made by the app itself), 46 pieces of music made by the app, 1,442 more by Kevin MacLeod to load from the internet, search for free sounds on Wikimedia Commons and Openverse, the words to name their makers with, voice recording, 21 voices, pitch, equaliser, even loudness, noise reduction (one way for voices, one for music and nature), fades, ducking, beat finding |
| **Photos and videos** | On Android the app shows the photos and videos of the phone itself, with their folders: several at once, in the order in which they are tapped, large or playing before they are chosen. It asks for that once. The phone's own gallery and its files are always there as well, and need no permission. On the iPhone Apple's own list opens inside the app |
| **Quick ways** | 141 templates, beat video, slideshow, lyric video, collage (80 layouts), split screen, photo editor, camera with takes, timer, live filters and teleprompter. In an Android phone's gallery, *Share* opens videos and photos straight in the app; on the iPhone, *Open in* and *Copy to* from Files and other apps do |
| **Timeline** | Every layer shows what it has on it: how long it animates in and out, keyframes, effects, filters, highlights, speed. Sound shows its waves, the beat can be marked |
| **Preview** | Runs on across cuts, because the next clips, words and effects are made ready before they are seen. While a phone cannot keep up, the picture gets a little smaller instead of halting. Videos that are heavy to edit (4K, or files that can only be searched in steps of seconds) get a small copy in the background, which can be switched off in the settings. The finished video always comes from the originals |
| **Saving** | MP4 in 480p, 720p, 1080p, 2K and 4K with up to 60 frames a second, own bitrate, GIF, sound only, photo, text as a see-through PNG. When an encoder, a decoder or the graphics chip fails on the way, the export goes on with another one by itself. When nothing helps it says so, and offers a smaller size with one tap |
| **Keeping** | Drafts save themselves, recently deleted, own templates and looks, a backup of everything in one file |
| **Own templates** | Any project becomes a template with its maker's name on it, and can be sent to others as one file. The maker decides which pictures stay in it, such as a logo or a frame. All others are taken out, and so are the place and other details that phones write into photos and videos. Whoever gets the file opens it with Kathrika, by *Share* or *Open with* on the phone, or under *My templates* |

Left out on purpose: text to speech and retouching, which need large AI models or a server, and a library of licensed songs.

### Malayalam

- The phone's own Malayalam keyboard works, and there is a built-in one. With *Manglish*, `ente keralam` becomes എന്റെ കേരളം; short forms, names and addresses (`5 kg`, `LED`, `@name`) stay as they are typed.
- **FML, ML-TT and ML-KV fonts need no converter.** Add the font file, type ordinary Malayalam, and it appears in that font.
- Text copied from an FML converter is recognised when it is pasted or chosen from the keyboard's own clipboard strip, and turned back into Malayalam: `tIcfw`
  becomes കേരളം. Code that is typed by hand becomes Malayalam with a tap on *FML* beside the keyboards. The *FML text* page goes the other way, for use in
  other programs.
- 35 Malayalam fonts are included. All keep joined letters together in animations and karaoke.

### Other languages

- 312 font families are included, among them 76 for English and 51 for Arabic. All have an open licence.
- Text can be in any language. A word with letters that the chosen font does not have is written by a font of the same kind that has them, whole words at a time.
- *Add a language* puts the fonts for one of 87 more languages beside the Malayalam, English and Arabic ones. A language that is not in the list can be added with its
  name, a word and a font file.
- Arabic, Urdu, Hebrew and other languages that run from right to left are highlighted and animated in the order they are read.

## Working on it

Needs [Node.js](https://nodejs.org) 22 or newer (24 for the phone apps).

```
npm ci
npm run dev          # the editor on http://localhost:5199, also for phones on the same Wi-Fi
npm run typecheck
npm test             # unit tests, a few seconds
npm run e2e          # browser tests, about a quarter of an hour on four cores; only some: npm run e2e -- engine phone:camera
npm run build        # the finished web page, in dist/
npx vite build --mode page    # the same for a claude.ai page, in dist-page/
```

`phone:speech` tries captions from speech without the models, which are not in this repository. With them it lets both listen to a recording:
`SPEECH=<folder> npm run e2e -- phone:speech`, where the folder holds `koyal/` and `shruti/` with the files that `src/engine/recognise/models.ts` names, a recording
`sample.wav` (16 kHz, mono, 8 to 24 seconds long, with somebody talking in its first 4 seconds but not in its first quarter of a second, and enough said
for three lines of captions) and what is said in it as `sample.txt`.

When something is meant to look different from now on, or there is something new to choose from: `KEEP=1 npm run e2e -- looks` takes the looks of today as the new measure
(`src/trial/looks.json`). The difference in that file shows what has changed: only what was meant to may be in it.

The browser tests need [Playwright](https://playwright.dev) with Chromium, and ffmpeg. Phones only allow the camera and the microphone on pages with https.
Three of them run at a time. On a machine with few or slow cores films are then made so slowly that a wait runs out, a different one each time:
`LANES=2 npm run e2e` runs two at a time, as GitHub's machines do.

The Android app runs in the web view of the phone, which is often an older Chrome. `CHROME=<path to its program> npm run e2e` runs the browser tests in one: Google keeps every version at
`https://storage.googleapis.com/chrome-for-testing-public/<version>/linux64/chrome-linux64.zip`. Version 133.0.6943.141, for one, showed two faults that newer ones do not have.

| Folder | What is in it |
| --- | --- |
| `src/engine` | The project format (`model.ts`), all editing steps (`ops.ts`), drawing with WebGL2 (`gl/`), video and sound (`media/`, `audio/`), cutting out people and things (`cut/`), export |
| `src/ml` | Malayalam: FML and ML-TT code, Manglish, reading font files |
| `src/data` | Everything to choose from: templates, effects, transitions, filters, animations, stickers, sounds, music, fonts, languages. `scripts.json` says which letters each writing needs |
| `src/ui` | The screens. All words in English and Malayalam are in `i18n.ts` |
| `src/platform` | What differs between a phone app, a web page and a claude.ai page |
| `src/engine/recognise` | Captions from speech: the two models and where they come from (`models.ts`), the sound as they want it and the words as lines (`hear.ts`), the worker that runs them (`worker.ts`) |
| `src/trial` | "Test this phone": every look drawn small (`looks.ts`) beside how it should be (`looks.json`), and a film whose pictures and sound are read back (`film.ts`, `trial.ts`) |
| `android`, `ios` | The two apps around the web page |
| `tests` | `unit` runs in Node, `e2e` in a real browser. `phone.mjs` uses the app like a person, on phone screens. `phones` does the same with the finished apps, on an Android phone or a simulated one and on a simulated iPhone, see [PACKAGING.md](docs/PACKAGING.md). The last step on the phones is the app's own "Test this phone". `android` tries the Android app's own code where no phone is needed. On GitHub, **Kathrika apps** runs all of them but the iPhone part after every push, and uses the build for the Play Store on a second simulated phone |
| `tools` | Helpers, below |

A project is plain data: every editing step takes one and returns a new one. The preview, the small pictures and the export draw it with the same code, so
what you see is what you get.

| Tool | What it does |
| --- | --- |
| `node tools/sheet.mjs template out.png` | A picture of many templates at once, to look at. Also for `fx`, `trans`, `anim`, `textanim`, `filter`, `sticker`, `scene`, `textpreset`, `title` |
| `node tools/sound-lengths.mjs` | Measures the sound effects. Run it after adding or changing one |
| `node tools/icons.mjs` | Draws the app icons and start pictures |
| `node tools/trial-clip.mjs` | Makes `public/data/trial.mp4`, the clip that "Test this phone" cuts its film from: its pictures say which ones they are, and it beeps every second. Needs ffmpeg |
| `node tools/hdr-clip.mjs` | Makes `src/engine/media/hdr.gen.ts`, the tiny HDR film with which the app finds out what a browser makes of such clips. Needs ffmpeg with libx265 and libvpx |
| `node tools/sounds.mjs <SFX Kit> <earshot>` | Packs the recorded sound effects into `public/sounds`. Their names in both languages are in `tools/sounds/names.txt`: run it after changing them. Where the two folders come from is written in the tool |
| `node tools/music-list.mjs <incompetech.json>` | Writes the list of the online music. Where that file comes from is written in the tool |
| `python3 -I tools/nets.py <folder> public/nets` | Turns the networks that find people and things in a picture into the small files the app reads. Where they come from is written in the tool |
| `node tools/licenses.mjs` | Collects the licences of everything others made. Run it after changing packages |
| `python3 -I tools/build-fonts.py <Kalkandam>/fonts/unicode <folder>` | Fetches the fonts named in it, compresses them, checks their licences and finds out what each can write. `<folder>` keeps the downloads |
| `python3 tools/check-fonts.py` | Finds Malayalam letters that a bundled font draws wrongly |
| `python3 -I tools/build-words.py` | Makes the word list for Manglish, `public/data/ml-words.txt`. The words and names people use every day are in `tools/everyday-words.txt`; those that the source does not have (feasts, dishes, pet names, many names of people) are in `tools/title-words.txt`: run it after changing them |

The Python tools say at their top which packages they need.

## Good to know

- The built-in music and 302 of the sound effects are made by code and free to use in published videos. So are the recorded sound effects: 320 are in the public domain (CC0), 922 are under the MIT licence, whose text has to stay with copies of the sounds themselves and is part of the app.
- Cutting out (`src/engine/cut/`) runs three small networks with TensorFlow.js, 6 MB together, which are loaded when they are first needed. A clip is worked through once, or once for each moment at which something was tapped on, and the result is kept, about 5 KB a picture. Edges are best where somebody stands clear of what is behind them. Something held right in front of another person or animal can be taken along; tapping and the brush put that right.
- Online music and sounds (`src/data/audio/online.ts`, `src/ui/online.ts`) need the internet once. Afterwards a piece is a file of the app like any other. Works under CC BY need their maker named: the export screen shows the words.
- Older iPhones: the app needs iOS 16.4 or newer. On Android it needs a WebView from 2023 or newer, which the Play Store keeps up to date.
- On Android an export goes on while another app is open, and puts the video into the gallery by itself. On the iPhone it waits. When the phone takes its encoder or its graphics chip away in the middle, a new one goes on behind the last finished second (`src/engine/export/reel.ts`). When a phone cannot finish a video at all, the export screen offers the next smaller size.
- A phone may close the app at any time. What is open is written down after every change (`src/ui/left.ts`), so the next start offers to go on at the same place, or to make a video again that was cut short. What went wrong lately stays on the phone (`src/lib/notes.ts`) and is shown under "Report a problem" (`src/ui/report.tsx`).
- On a phone without room left a browser breaks off in the middle of writing, and a web view may clear everything that a page has stored. So the storage (`src/lib/db.ts`) leaves the last of the room alone, keeps in memory what does not fit until it does, and the app says so as long as that lasts (`src/ui/room.tsx`). The Android app also has its projects marked as to be kept, which a page cannot do there, and puts 16 MB aside for the last changes (`Keep.java`, `reserve` in `KathrikaPlugin.java`).
- Long films, small copies and long recordings are written into a file of the page while they are made (`src/engine/export/filmFile.ts`): what a page keeps in the ordinary way lies in memory on an iPhone, and on a simulated Android phone more than 168 MB could not be read back. Whoever holds such a film calls `letGo` when it is stored somewhere else or not needed any more. Where a browser has no such files, or when one breaks, the film is made in the ordinary way.
- Every phone has a graphics chip, a video encoder and a sound encoder of its own, and each of them can do something differently. "Test this phone" (Settings, or "Report a problem") finds that out on the phone itself: it draws all 1,521 looks and compares them with `src/trial/looks.json`, makes a film of 16 seconds or of 10 minutes, counts its pictures, reads the number that stands in each one it looks at, measures how far the beeps are from their pictures, and notes the time and how warm the phone became. The result goes into the report, nothing into the gallery.
- How fast a film is made differs much from phone to phone, and so does the reason. Every film therefore leaves a line in the report (`spent` in `src/engine/export/export.ts`): how many pictures a second were made, and how many milliseconds of each picture went into waiting for the clips' own pictures, into drawing, into taking the picture off the graphics chip, into the encoder and into the sound, and how each clip was read. A clip that the phone cannot decode is sought picture by picture with the page's player, which is many times slower: the line says that too. "Test this phone" also measures three ways of handing a drawn picture to the encoder (`src/trial/handover.ts`): the one that films take today, one that hands the picture over without a copy, and one in which the graphics chip turns the picture into the encoder's own colours. Then it measures the encoder by itself, with pictures from memory: as films ask for it, on the phone's encoder chip, on the chip with the pictures lying on their side, and with the encoder program. A browser takes the program without a word where the chip says no to a size, and the program is several times slower; the film's own line says whether there is a chip for its size (`onChip` in `src/engine/export/ways.ts`). It only measures: which way films should take on which phone is decided from what phones report. On a simulated phone, whose graphics chip is played by the processor, it leaves that out. One thing the app does by itself: many encoder chips say no to upright pictures of a size and yes to the same pictures lying on their side. Where that is so, the film is written on its side (`Way.side`: the last pass of the compositor turns each picture a quarter against the clock, the chip alone is asked, and the MP4 says that its pictures are to be turned, as a phone's camera writes an upright video). If the chip does not take them after all, or the film does not look right, the next way makes it upright as before. Nothing changes where the chip takes the film as it is, or where there is none. `localStorage` `kathrika.trial.side = always` has "Test this phone" write its film that way where no chip asks for it, and `kathrika.trial.pace = always` has it measure on a simulated phone as well: both are for tests.
- Captions from speech (`src/engine/recognise`, `src/ui/speech.ts`) are written on the phone, by one of two models that are fetched once from Hugging Face and kept: Koyal (Adalat AI, CC BY 4.0, 201 MB) for Malayalam, and Shruti (Udgam Labs, Apache 2.0, 53 MB) for phones with less memory, for Malayalam mixed with English, and for English. On the 400 Malayalam test recordings of FLEURS, marks left out, Koyal got 17 % of the words and 4 % of the letters wrong, Shruti 35 % and 16 %; Whisper, which most apps use, is far worse in Malayalam. ONNX Runtime runs them in WebAssembly on one thread: on one core of a server a minute of speech took Koyal about 16 seconds and Shruti about 5, with 0.8 and 0.4 GB of memory. The speech is cut at pauses into pieces of at most 8 seconds, because the memory grows with the length of a piece. Where somebody talks in the clips, a sound file that goes on under that counts as the song to it and gets no lines; the app says which one it left out, and writes that too when asked to. Over silent or noisy clips, over clips that are turned down below it, and when it waits until they are through, it is the voice. Each file is compared with its SHA-256 before it is kept. `HUB` in `models.ts` is the one place to change when the files move to a server of your own; on a phone, `localStorage['kathrika.speech.at']` names another place for a trial. A claude.ai page may fetch nothing from other sites, so there it says that this works in the app.
- The privacy policy is inside the app, as Google Play wants it: Settings, About, in both languages (`pp_…` in `src/ui/i18n.ts`). Who publishes the app writes their name and an address for questions into `src/data/maker.ts`, see [PACKAGING.md](docs/PACKAGING.md).
- The app for the Play Store is not the test app with another signature: its code is shrunk and renamed, and without ad numbers it has no ads and does not ask for the advertising ID (`android/app/src/noads`). GitHub builds it after every push and uses it on a simulated phone, signed with the key of test apps; `KATHRIKA_TRIAL=1` in `capacitor.config.ts` is what lets the phone test look into that build.
- After a flick the timeline or a list glides on for up to a second. Chrome takes a finger that comes down meanwhile, wherever that is, for the one that stops the glide, and never says that it was a tap. `src/ui/glide.ts` makes the taps beside it good, and those on what stays in its place within it, such as the head of a page (`STAYS`). In a test nothing glides unless the flick comes with times of its own (`timestamp` of `Input.dispatchTouchEvent`), as in `tests/e2e/phone.mjs`.
- The rows of tools (`src/ui/toolbar.tsx`) go from what everybody needs to what takes more care, and Delete is one of the first three in each: the browser tests check on narrow phones, in both languages, that it is on the screen without a swipe.
- The Android app has a gallery of its own (`src/ui/gallery.tsx`; on the phone's side `PhotosPlugin.java`, and `Photos.java`, which asks Android for the list). It needs the right to see the phone's photos and videos, for which the app asks when somebody opens it for the first time. Only the tiles on the screen are there as elements, whatever the phone holds, and small pictures are made by the phone when they come into sight. What is chosen reaches the page the way every file does: the page opens an ordinary file field and names the chosen ones in its `accept` (`.here-v123`), and `FilePicker.java` answers at once with exactly these, so that no film is copied. Photos that web views cannot show (HEIC and raw ones) are made into JPEG on the way (`Shown.java`), wherever they come from. `kathrika.gallery=false` in `android/gradle.properties` makes an app without the gallery and without the right: see [PACKAGING.md](docs/PACKAGING.md#the-apps-own-gallery).
- Whoever does not allow that, or likes it better, takes photos and videos from the gallery that came with the phone, not from Android's photo picker (`Gallery.java`, `FilePicker.java`, `src/ui/files.ts`). Which app that is and how it wants to be asked differs from maker to maker, so the search is tried on played phones (`tests/android`), together with galleries that answer oddly or cannot be opened, and on the simulated phone with a small gallery of the test's own (`tests/phones/gallery`). The app starts a gallery itself and reads its answer itself (`FilePicker.java`), and falls back to Android's picker whenever a gallery fails. A file that a gallery hands over without an ending to its name and without a kind is told by its first bytes (`kindWithin` in `src/engine/media/assets.ts`).
- Shaders reckon in float only. With whole numbers (tables of `int`, `%`, `>>`, `&`) and with `textureSize` the chip of the simulated Android phone gave other results than every computer, and real phones are known for the same. What needs whole numbers goes through `idiv` and `imod` (`src/engine/gl/shaders.ts`), and a picture's size comes in as a uniform. Squares are written `sqr(x)`, as it is up to the chip what `pow` makes of a negative number. `tests/unit/shaders.test.ts` keeps it that way.
- The preview is smaller than the film (`QUALITY` in `src/engine/player.ts`). "Auto" finds out while it plays how large the phone can draw it. The pictures in the timeline are made once and kept (`Strip` in `src/engine/media/assets.ts`), and sounds that the open project does not need give their memory back (`hold` in `src/engine/audio/pcm.ts`).
- Clips filmed in HDR (HLG and PQ), which is what iPhones and many better Android phones record unless told otherwise, are turned into ordinary pictures by the app itself (`src/engine/media/hdr.ts`, `hdrSource` in `src/engine/gl/shaders.ts`). A browser does it in one way for the graphics chip and in another for a small canvas, so the preview, the small copy, a still and a clip played backwards all had another light. Whether a browser hands out a film's own numbers is measured once with a tiny film; where it does not, its own colours are used, everywhere alike. The report of a problem says which it is.
- Making a video uses the phone's own encoder. Every size can be chosen on every phone. Where its encoder does not write 2K or 4K as MP4, the video becomes a WebM, and the export screen says so beforehand (`src/engine/export/ways.ts`).

What comes from others, and its licences: [NOTICE.md](NOTICE.md).
