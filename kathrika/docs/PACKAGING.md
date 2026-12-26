# Building and publishing the Kathrika apps

Kathrika is one editor in three forms: a web page, an Android app and an iPhone/iPad app. The two apps are a thin shell around the
web page. Everything you change in the editor ends up in both, once you build them again.

You do not need to be a developer for this. Take your time the first time; after that it is the same few steps again.

## Just try it on an Android phone

GitHub builds a test app after every change. You need no tools for this, only a GitHub login.

1. On GitHub, open the repository, then **Actions → Kathrika apps**, and open the newest run with a green tick.
2. At the bottom, under **Artifacts**, tap **Kathrika-test.apk**. (Test apps are kept for 14 days.)
3. Open the file on the phone. Android asks whether the browser may install apps: allow it, then **Install**. If Play Protect says it does
   not know the app, choose **More details → Install anyway**.

If Android says "App not installed", an older test app with a different key is in the way. **Uninstalling it deletes everything that is stored
in the app**, so open the old app first and choose **Settings → Back up everything**. That puts one file into the phone's folder
Download/Kathrika. Then uninstall the old app, install the new one, and bring everything back with **Settings → Open project file**.

The app from Google Play is in the same case: it carries another signature than a test app, so the Play Store cannot put it over one. On a phone
that has a test app, back everything up as above, uninstall the test app, and only then install from Play. (Above 4 GB the app says that it does
not fit into one file: save the projects one by one then.) People who are to test the Play version should never get the test app from GitHub.

**Actions → Kathrika for iPhone** makes **Kathrika-simulator.zip**, the iPhone app for the simulator on a Mac. It does not run on a real
iPhone. Apple only allows that for signed apps, see below.

## Find out what a phone does with it

No two kinds of phone have the same graphics chip and encoders, and the phones that GitHub simulates have none of them. So try every new version
on real ones: at least a cheap or old phone and a good one.

1. Charge the phone to more than half, take it off the charger and close other apps.
2. In the app: **Settings → Test this phone → Short test**. It takes a minute or two and must end with "Everything that was tested is right."
3. Then **With a 10-minute video**. Leave the app open and the phone alone until it is done. On a cheap phone that can take half an hour.
4. Write down what it shows, or send the text under **Report a problem**, which holds all of it:
   - how many of the looks are right. One that is wrong is named in the report, with how far it is off,
   - how long the video took. The report also has the time for its first and its last tenth: when the last one took much longer, the phone
     slowed down because it became hot,
   - whether its pictures are the right ones, and how many milliseconds the sound is from them. Up to 45 nobody notices,
   - how warm the phone became,
   - whether the app was closed in the middle. Then the test has no result, and the next start says how far it had come. On Android the
     report also says why the phone closed the app.

What the test cannot find out: whether the video looks good to the eye, whether the phone's own player and the apps people share to play
it, how a long recording with the camera goes, and whether phones of some makers stop an export when another app is opened meanwhile.
Those need a person: make a short video with a few effects and words, export it in 1080p, watch it in the gallery and send it to somebody.

## What you need on your computer

| For | You need |
| --- | --- |
| Both | [Node.js](https://nodejs.org) 24 or newer |
| Android | [Android Studio](https://developer.android.com/studio), on Windows, Mac or Linux |
| iPhone and iPad | A Mac with Xcode 26 or newer, from the App Store |

Once, in a terminal, in the folder `kathrika`:

```
npm ci
npx cap telemetry off
```

The second line is optional. It stops the app builder (Capacitor) from sending usage data to its makers.

## Android

**Build.** In the folder `kathrika`:

```
npm run android
npx cap open android
```

The first line builds the editor and copies it into the Android project. **Do this before every build**, or the app keeps the old editor. The
second line opens Android Studio. The first time it downloads what it needs, which takes a while.

To try the app, connect a phone with USB debugging switched on and press the green ▶ button. In a terminal, `./gradlew assembleDebug` in the
folder `android` (on Windows `.\gradlew assembleDebug`) makes the same test app: `android/app/build/outputs/apk/debug/app-debug.apk`.

**Sign.** A store app carries your signature. In Android Studio choose **Build → Generate Signed App Bundle or APK → Android App Bundle**.

1. The first time, choose **Create new** and save the key file **outside** the project folder. Never put it on GitHub.
2. Keep the key file and its passwords in two safe places. Every update must be signed with the same key.
3. Choose **release** and finish. The result is an `.aab` file. Android Studio shows where it is.

To hand the app to someone directly, choose **APK** instead of **Android App Bundle**. Such an app carries your key and the one from Play
carries Google's, so whoever has yours cannot update from Play later without uninstalling it first.

GitHub makes this very build after every change as well, and uses it on a simulated phone: in **Actions → Kathrika apps**, the job **Use the store
build of the Android app on a simulated phone**. It is signed with the key of test apps there, so it is a trial of the build and nothing to hand out.
Beside it runs **store build with ads**: the same build with Google's public sample numbers in `ads.xcconfig`, written on GitHub's machine and never
committed. That is the app as it will be once your numbers are in: shrunk, with Google's ad library started and the advertising ID asked for.

**Publish.** Open a [Google Play developer account](https://play.google.com/console) (paid once). Create the app, fill in the forms (the list is
[below](#what-the-play-console-asks)), and upload the `.aab` file under **Testing → Internal testing** first. When that works on your phone, it goes on.

A personal account that was opened after 13 November 2023 gets **Production** only after a **closed test**: at least 12 people who have joined it
and stayed in for 14 days without a break. The internal test does not count for this, so start the closed one at once: **Testing → Closed testing**,
take the release that is already in the internal test, add the people by their Google addresses and send them the link to join. After the 14 days,
apply for production on the **Dashboard**. An account of an organisation does not need this test.

### What the Play Console asks

Under **Monitor and improve → App content**, every page has to be answered before a release can go to review. For the app as it is built here:

| Page | Answer |
| --- | --- |
| **Privacy policy** | The address of your page, see [below](#the-privacy-policy). The same text is inside the app, under **Settings → Privacy policy** |
| **Ads** | No, as long as `ads.xcconfig` is empty. Yes from the first build with numbers |
| **Advertising ID** | No, as long as `ads.xcconfig` is empty: such a build does not carry the permission for it. With numbers: yes, for advertising |
| **Data safety** | Without ads see [the privacy policy](#the-privacy-policy), with ads see [Ads](#ads) |
| **App access** | Everything can be used without a login |
| **Target audience** | 13 and older. Apps for children have rules of their own |
| **Foreground services** | See [Exports behind other apps](#exports-behind-other-apps) |
| **Photo and video permissions** | A declaration for the app's own gallery, see [below](#the-apps-own-gallery). Nothing to declare for a build without it |
| **Content rating**, **News**, **Government**, **Financial features**, **Health** | The questionnaire for the rating; none of the others applies |

**Are you a trader?** Google asks this of every account; those that exist already have to answer by 1 February 2027. Read
[Google's page about it](https://support.google.com/googleplay/android-developer/answer/17594752) before you answer. In short: a trader is somebody who acts for
their trade, business, craft or profession. One of the signs that Google names is earning from apps regularly, also with ads. Whoever sells something with the
help of the app, such as a course, has to ask themselves the same. The store then shows a trader's **address and phone number** to everybody, from 1 March 2027
on in all countries and not only in Europe. So decide which address and which number may stand there before the app gets ads. The rule was much criticised in
November 2026 and may change: what applies is what stands on that page now.

## iPhone and iPad

**Build.** On the Mac, in the folder `kathrika`:

```
npm run ios
npx cap open ios
```

As with Android, the first line comes before every build. The second line opens Xcode.

**Sign.** In Xcode, click **App** at the top of the list on the left, then **Signing & Capabilities**, and choose your **Team**. That is your Apple
account (add it under **Xcode → Settings → Accounts**). Xcode does the rest. If you want to publish later, use that account from the start: the
app's ID belongs to the account that uses it first.

- With a free Apple account you can run the app on your own iPhone: connect it, choose it at the top, press ▶. It works for seven days,
  then you press ▶ again.
- To give the app to others you need the [Apple Developer Program](https://developer.apple.com/programs/) (paid yearly).

**Publish.**

1. On [App Store Connect](https://appstoreconnect.apple.com), create the app with the bundle ID `app.kathrika.editor`.
2. In Xcode, choose **Any iOS Device** at the top, then **Product → Archive**.
3. In the window that opens, choose **Distribute App → App Store Connect**.
4. Try the uploaded version with **TestFlight** first, then send it to Apple for review.

### What App Store Connect asks

| What | Answer |
| --- | --- |
| **Trader status** | The law of the European Union wants to know whether you sell or earn as a business. Everybody has to answer, and without an answer an app is [taken out of the stores in the EU](https://developer.apple.com/news/upcoming-requirements/). [Apple's page](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/) names what speaks for a yes, among it earning with ads. The address (or a P.O. box), the phone number and the e-mail address of a trader stand on the app's page in the store |
| **Age rating** | The questions about violence, gambling and so on: none of it is in the app. It shows ads when `ads.xcconfig` has numbers. [An app without a rating cannot be published](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions) |
| **App Privacy** | Without ads see [the privacy policy](#the-privacy-policy), with ads see [Ads](#ads) |
| **Privacy policy**, **Support** | The addresses of two web pages: the policy, and a page on which people find out how to reach you. One page can do both |
| **Category**, **Copyright** | *Photo & Video*; the year and your name |
| **Pictures** | One to ten for the iPhone and as many for the iPad, because the app runs on both, as JPEG or PNG without see-through parts. Upright 1206 × 2622 or 1179 × 2556 for the iPhone (and 1320 × 2868 from a large one, if you are asked for it), 2064 × 2752 or 2048 × 2732 for the iPad ([all sizes](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications)) |
| **Encryption** | Not asked: the answer is in `ios/App/App/Info.plist` (`ITSAppUsesNonExemptEncryption`) |

## Camera and microphone

The editor records clips and voices itself, so the phone asks its owner for the camera and the microphone the first time. Someone who said no can
change that in the phone's settings, under **Apps → Kathrika**. Phones without a camera, a flash or a microphone can install the app too.

- **iPhone:** the question shows a sentence that says why. The English one is in `ios/App/App/Info.plist`, the Malayalam one in
  `ios/App/App/ml.lproj/InfoPlist.strings`. Apple turns apps down when this sentence is missing or vague.
- **Android:** the phone words the question itself. The permissions are listed in `android/app/src/main/AndroidManifest.xml`.

## Where photos and videos come from

- **Android:** the app shows the photos and videos of the phone itself, once its owner allows that. See [the next section](#the-apps-own-gallery).
  Whoever does not allow it, or chooses so in the settings, takes them from elsewhere: a page that asks for pictures gets Android's own photo picker, which looks like
  Google Photos and shows only a few of the phone's folders. People look for their clips in the gallery that came with the phone, so the app asks that one (`Gallery.java`, `FilePicker.java`): Samsung's, Xiaomi's, Oppo's and so on.
  Where a phone has no gallery of its own, as those with Google Photos alone, Android's picker opens as before. It also opens when the gallery cannot be opened,
  and for photos and videos together where a phone has several galleries and none of them can be told to be its own: Android could only be asked for both with a
  made-up kind, which some galleries take for photos alone. **Files** in the list for adding opens Android's file browser with every folder, and in the settings
  somebody can choose Android's picker. A gallery that hands over only one file a visit cannot fill a collage or a split screen: when only one file
  comes for one of them, the app says that two or more are needed, and names the choice in the settings that takes several: **In the app**, or
  **Android's picker** in a build without a gallery of its own. "Report a problem" names the app that answered.
  The app needs no permission for any of these ways: it gets only what somebody chooses.
- **iPhone:** the phone's own list opens, with the photo library, the camera and Files. It opens inside the app, shows the albums and takes several at once, all without
  asking for a permission. Apple wants apps to use it wherever that is possible (App Review Guidelines, 5.1.1), so the app has no gallery of its own there.

## The app's own gallery

On Android the app asks for the right to see the phone's photos and videos (`READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`, on older phones `READ_EXTERNAL_STORAGE`). It asks when
somebody opens the gallery for the first time, after a page that says what for. From Android 14 on people can also pick single ones for the app; the gallery then shows these and
says so. After a no everything still works, with the phone's own gallery.

**Google Play wants a declaration for that**, and somebody there reads it: in the Play Console under **Monitor and improve → App content → Photo and video permissions**. Google
gives the right only to apps whose main purpose needs photos and videos again and again, most often to galleries and to apps that manage photos and videos. A list of its own for
choosing is not enough of a reason by itself: Google wants to know why Android's photo picker does not do. So it can say no. Read
[Google's own page](https://support.google.com/googleplay/android-developer/answer/14115180) before you answer, because these rules change. The words below are true for the app as it is:

> Kathrika is a video editor. Its main purpose is to put together and edit the videos and photos that are on the phone. People open the list of them for every project, and
> again and again while they edit: to add clips, to replace one, to lay one over another. Android's photo picker is not enough for that. It does not show all folders of the
> phone, and people keep their clips in the folders of messengers, screen recorders and other cameras. It also starts at its beginning each time, while somebody who edits needs the same
> folder again. In the app they go through all folders, play videos before they choose, and choose many at once in the order in which these are to appear in the video.
> Everything happens on the phone. The app uploads none of the photos and videos, and copies none that was not chosen.

Google goes by what an app says of itself, so the description in the store has to name it as well, for example: *See all videos and photos of your phone with their folders,
and choose many at once, in the order in which you want them.* If Google wants a video of it, record the screen of a phone: open the app, tap **New project**, allow the photos and
videos, open the list of folders, choose three clips, tap **Add**, cut something and export.

**If Google says no**, or you do not want to wait for an answer: write `kathrika.gallery=false` into `android/gradle.properties`, [raise the version](#a-new-version), build and upload. Put the new version into every track that has the old one, also those for tests: Google looks at all of them.
That app does not ask for the right any more, and nothing has to be declared. It notices that by itself: the phone's gallery opens in place of its own, and the settings and the
privacy policy inside the app no longer speak of it. GitHub tries that switch after every push.

In **Data safety** the gallery changes nothing: photos and videos are neither collected nor shared, because they do not leave the phone.

## Exports behind other apps

- **Android** lets an app work on while another one is open only if it says so in a notification (`ExportService.java`). At the first export the phone asks whether
  Kathrika may show notifications. The export goes on after a no, too, but then nobody sees how far it is. The Play Console asks what such work is for, in the
  declaration about foreground services under **Monitor and improve → App content**: it is **media processing**, on Android 14 **data sync**. "The person starts
  the export of a video and waits for it" is the reason. Google wants a short video with it: an export that goes on while another app is open.
- **iPhone:** Apple lets no app draw while it is not on the screen. The export waits and goes on when the person comes back.

## When somebody reports a problem

"Report a problem" (in the settings, and wherever something fails) shows a text: the phone, its graphics chip and encoders, the last films with their size and
time, the last faults, and on Android when and why the phone closed the app. Nothing is sent by itself. The person reads it and sends it to whom they like. It
holds no names, words or pictures from projects.

## The privacy policy

Because of the camera and the microphone, both stores want a **privacy policy**: a public web page of your own, and Google Play wants the policy
inside the app as well, with somebody to ask. The app has it under **Settings → Privacy policy**, in both languages (the words `privacy` and
`pp_…` in `src/ui/i18n.ts`). Before you build for a store, write your name, an e-mail address for questions and the address of your page into
`src/data/maker.ts`: the app then names them under the policy. If you change what the app does with people's data, change the page and these
words together. As the app is now, this is true and can go into the page:

- Videos, photos and recordings are edited on the phone and stay there. The app has no accounts, and sends nothing to its makers.
- Someone who looks for online music sends the words to Openverse and Wikimedia Commons, and gets the pieces that they listen to or add from the sites
  that keep them. As with anything on the internet, these sites learn the internet address of the phone and what kind of phone it is. Nothing of the
  videos, photos and projects goes along.
- Captions from speech are written on the phone. The app fetches the model for that once from huggingface.co, as any download. What is said in a video goes nowhere.
- The camera and the microphone are only used while the camera of the app is open or a voice is recorded in it.
- A problem report goes only to the person you send it to yourself.
- The same is true of templates. A template that is sent on holds only those pictures and sounds of its maker that the page before sending lists.
- On Android the app shows the photos and videos of the phone in its own gallery, if you allow that. It uses only those that you choose, and neither copies nor sends
  the others. (For a build without the gallery: the app sees only the photos and videos that you choose.)
- On the iPhone the app only adds finished videos and pictures to Photos. It sees only those that you choose.
- What the app keeps is on the phone. People can delete projects and files in the app at any time, and removing the app removes all of it. Films and
  backups that were saved to the phone stay where they were saved. You as the maker hold nothing of theirs, so you have nothing to keep, to protect or to
  delete. A backup of an iPhone that its owner makes (iCloud or a computer) holds the app's files too; on Android the app keeps them out of Google's backup.

Without ads, you as the maker collect nothing. What is left to answer in Google's **Data safety** form and Apple's **App Privacy** form is the search for
online music, whose words go to those two sites when somebody taps on it. Both forms explain when such a search has to be named. If the app ever
starts to send more, these answers have to change first. That is so as soon as it has ads: see [below](#ads).

Apple also wants to know why an app asks how much of the phone is free. The answers are in `ios/App/App/PrivacyInfo.xcprivacy`: to see whether a film fits, to say so,
and for the problem report. If you ever compile in something else that Apple's upload names as missing there, this is the file.

## Ads

The two phone apps can show ads from Google AdMob. There are two kinds, and no others:

- a small one at the bottom of the first page and of the list of templates. It has a room of its own and covers nothing;
- one over the whole screen when somebody leaves the page of a finished film. It never comes by itself, never while somebody edits, and never on tapping
  *New project* or *Export*. Google Play forbids such surprises.

The web page has none. As long as `ads.xcconfig` is empty, the finished apps have none either.

**Your numbers.**

1. Open an account at [AdMob](https://admob.google.com). Under **Apps**, add Kathrika twice, for Android and for iOS.
2. In each of them make two **ad units**: a **Banner**, and an **Interstitial** (that is the one over the whole screen).
3. Copy the six numbers into `kathrika/ads.xcconfig`: the number of each app (with a `~`) and of each ad (with a `/`). They are no secrets, everybody who has the
   app can read them. If one is left out, that kind of ad is left out. `npm test` finds a mixed-up number, and `npm run android` and
   `npm run ios` look at the numbers before they build. An ad needs the number of its app as well: without it the Android build stops and says so.
4. Build as above. Only finished builds show your ads: a **signed bundle** or **APK** in *release* on Android, an **Archive** in Xcode. Test builds always have Google's
   test ads, with the words "Test Ad" on them: `Kathrika-test.apk` from GitHub is such a build. Google wants test ads gone from what is published, and they are:
   a finished build never asks for one. Never tap on your own ads, Google closes accounts for that.

New numbers may bring no ads for some hours. Google also wants to look at an app, and at a file `app-ads.txt` on the web page that you name in the store, before it
shows ads in full. AdMob says what goes into that file.

**What else belongs to it.**

| Where | What |
| --- | --- |
| Play Console, **App content** | **Ads**: yes, the app contains ads. **Advertising ID**: yes, for advertising |
| Play Console, **Data safety** | What Google's part collects and shares: [Google's list for Android](https://developers.google.com/admob/android/next-gen/privacy/play-data-disclosure). In short: the internet address, which tells roughly where somebody is; the advertising ID and similar marks of the phone; that the app was opened and an ad was seen or tapped; and how well it all runs |
| App Store Connect, **App Privacy** | The same for the iPhone: [Google's list for iOS](https://developers.google.com/admob/ios/privacy/data-disclosure) |
| Your privacy policy | One more line: *The app shows ads from Google. For these, Google gets the internet address of the phone and IDs that tell the phone or this app on it apart (on Android the advertising ID is one of them), and learns when the app is opened, which ads are seen and tapped, and how well that works. It gets nothing of your videos, photos and projects. Google keeps what it gets by its own rules.* Link to [Google's own page](https://policies.google.com/technologies/partner-sites) |
| AdMob, **Privacy & messaging** | Make the message for **European regulations**, and the one for US states if you want. People in those countries are then asked on the first page before there are any ads, and can change their answer in the settings of the app. Without that message they are not asked, and Google may show them no ads. No message for "IDFA": the app does not follow people on iPhones and does not ask for it |
| The age of your audience, in both stores | 13 and older. Ads for children have rules of their own. The app only asks for ads that suit everybody |
| AdMob, the Interstitial, **Advanced settings** | **Frequency capping**: here you set how often one person may see it, for example twice an hour |

Apple gives the makers of ads a count of installed apps, without names. For this, Google's own mark stands in `ios/App/App/Info.plist` under `SKAdNetworkItems`. The other
companies that buy through Google have marks too: [the list](https://developers.google.com/admob/ios/privacy/strategies). They can be added there, and may bring better paid ads.

## A new version

1. Raise the `"version"` in `kathrika/package.json`, for example from `1.0.0` to `1.0.1`. Android takes its version from there. Google needs a
   higher one for every upload. The second and third number must stay below 100.
2. For the iPhone, enter the same version in Xcode under **App → General → Version**. Raise **Build** by one for every upload.
3. Build, sign and upload as above.

The ID `app.kathrika.editor` can never change once the app is in a store.

## The web version

`npm run build` puts the finished web page into the folder `dist`. Its content goes on any web host with **https** (without it, phones block the
camera, the microphone and installing). People can add it to their home screen from the browser menu. After the first visit it also starts
without internet, and it updates itself the next time it is opened with a connection.

## When something does not work

| You see | Do this |
| --- | --- |
| The Capacitor CLI requires NodeJS >=24.0.0 | Install Node.js 24 or newer |
| The app shows an old editor, or a build says that `public` or `capacitor.config.json` is missing | Run `npm run android` or `npm run ios` again |
| SDK location not found | Open the project in Android Studio once; it writes down where the Android tools are |
| Something about Java 21 | Android Studio → Settings → Build Tools → Gradle → choose JDK 21 |
| Signing for "App" requires a development team | Choose your Team in Xcode, see above |

## For whoever changes the shells

| What | Where |
| --- | --- |
| Settings that both apps share, such as the background | `capacitor.config.ts` |
| Name, ID and version | `package.json` (version), `android/app/build.gradle`, `android/app/src/main/res/values/strings.xml`, and **App → General** in Xcode |
| Saving, sharing, touch feedback | `android/app/src/main/java/app/kathrika/editor/KathrikaPlugin.java`, `ios/App/App/KathrikaPlugin.swift` |
| Videos, photos, songs and templates that other apps hand over with *Share* or *Open with* | The `intent-filter`s in `android/app/src/main/AndroidManifest.xml`, `CFBundleDocumentTypes` in `ios/App/App/Info.plist`. Both end in `src/ui/receive.ts` |
| Ads | `AdsPlugin.java` and `AdsPlugin.swift` in the same folders fetch and show them. When and where there may be one is decided in `src/ui/ads.tsx`. The numbers: `ads.xcconfig`; checked by `tests/unit/ads.test.ts` |
| Start picture, back button, file picker (Android) | `MainActivity.java` in the same folder |
| Keeping the projects on a phone that is nearly full (Android) | `Keep.java` in the same folder. It changes one number in a file of the web view, whose makers may change that file one day. Then it leaves it alone, and "Report a problem" shows "may be cleared when the phone is full" behind `Storage` |
| Icons and start pictures | Drawn by `node tools/icons.mjs` |
| Installing and working offline (web) | `public/manifest.webmanifest`, `public/sw.js`; checked by `node tests/e2e/offline.mjs` |
| The test apps on GitHub | `../.github/workflows/kathrika-apps.yml` (Android), `../.github/workflows/kathrika-iphone.yml` |
| Using the finished Android app on a phone, step by step | `node tests/phones/android.mjs <app.apk> <folder for pictures> [gallery.apk]` |
| Starting it on Android 8, the oldest that it can be installed on: it has to stay open there, and to say what the phone needs | `node tests/phones/oldest.mjs <folder for pictures> <app.apk> …` |
| Switching the simulated Android phone on for these, and waiting until it is up | `bash tests/phones/emulator.sh [fresh]` (needs `adb`, `emulator` and a phone named `phone`, which `tests/phones/get.sh` makes on GitHub: Android 16, 17 and 14 for the whole test, 8 for the start; `fresh`: as it came from the factory). On GitHub the simulated phone's own program falls over now and then in the middle of heavy drawing: then, and only then, the workflow runs the whole test once more on a fresh one |
| A gallery for a simulated phone, which has none of a phone maker's: the app is to find it and ask it for photos and videos | `sh tests/phones/gallery/build.sh <gallery.apk>` (needs `ANDROID_HOME` and a JDK, no Gradle) |
| The app's search for the phone's gallery, on played phones of many makers (Samsung, Xiaomi, Oppo, a phone with Google Photos alone …), what it makes of galleries that answer oddly or cannot be opened, and what its own gallery gets to know of a phone | `sh tests/android/run.sh <android-all.jar>` (needs a JDK; the jar is `org.robolectric:android-all` from Maven) |
| The photo that the Android test puts on the phone, in the format of many newer phones (HEIC), which web views cannot show | `tests/phones/photo.heic`: four plain colours, made with Pillow and pillow-heif |
| The same on a simulated iPhone, on a Mac. It also ends the process that draws and plays for the page, as an iPhone does when it needs the memory: the project has to look as before without a finger on it, and to play as before (in a browser: `npm run e2e -- gone`) | `node tests/phones/iphone.mjs <App.app> <clip.mp4> <folder for pictures>` |
| The video that both edit: a test picture in which a voice says a sentence, for the captions from speech | `node tests/phones/clip.mjs <clip.mp4>` (needs `ffmpeg`; `espeak-ng` for the voice, else the clip has a tone) |

`icons.mjs` and `offline.mjs` need Playwright with its Chromium browser. `android.mjs` needs `adb` and `ffmpeg`,
`iphone.mjs` needs Xcode and a running [Appium](https://appium.io) with its driver for iPhones. The last part of `android.mjs`, which fills the phone
to the brim to see that the projects stay, runs on a simulated phone only: on a real one it would take the room from every other app for minutes
(`FULL=1` asks for it there too). More switches of `android.mjs`, all off unless set to 1: `VOICE` (the clip must have its voice, for the captions from
speech), `ACCURATE` (also the accurate model for Malayalam: 201 MB to fetch), `PACE` ("Test this phone" measures its ways to the encoder on a simulated
phone too) and `SIDE` ("Test this phone" writes its film with the pictures on their side, see the README on how fast a film is made); `ADS=small` or
`ADS=none` says what ads the build is meant to have. Both ask the app what ads the build has: one without ad numbers must show none and keep no room for one. On GitHub both run on simulated phones after every
change. Their pictures are kept under **Artifacts** as `kathrika-android-phone` and `kathrika-iphone-phone`.
