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

**Actions → Kathrika for iPhone** makes **Kathrika-simulator.zip**, the iPhone app for the simulator on a Mac. It does not run on a real
iPhone. Apple only allows that for signed apps, see below.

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

To hand the app to someone directly, choose **APK** instead of **Android App Bundle**.

**Publish.** Open a [Google Play developer account](https://play.google.com/console) (paid once). Create the app, fill in the forms, and upload the
`.aab` file under **Testing → Internal testing** first. When that works on your phone, send it on to **Production**. Google asks new
personal accounts to run a test with a group of people first; the Play Console says how many and for how long.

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
4. Try the uploaded version with **TestFlight** first, then send it to Apple for review. Pictures of the app on an iPhone and on an iPad are needed.

## Camera and microphone

The editor records clips and voices itself, so the phone asks its owner for the camera and the microphone the first time. Someone who said no can
change that in the phone's settings, under **Apps → Kathrika**. Phones without a camera, a flash or a microphone can install the app too.

- **iPhone:** the question shows a sentence that says why. The English one is in `ios/App/App/Info.plist`, the Malayalam one in
  `ios/App/App/ml.lproj/InfoPlist.strings`. Apple turns apps down when this sentence is missing or vague.
- **Android:** the phone words the question itself. The permissions are listed in `android/app/src/main/AndroidManifest.xml`.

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

Because of the camera and the microphone, both stores want a **privacy policy**: a public web page of your own. As the app is now, this is true and can go into it:

- Videos, photos and recordings are edited on the phone and stay there. The app has no accounts, ads or trackers, and sends nothing to its makers.
- Someone who looks for online music sends the words to Openverse and Wikimedia Commons, and gets the pieces from the sites that keep them. Nothing else goes along.
- The camera and the microphone are only used while you record in the app.
- A problem report goes only to the person you send it to yourself.
- The same is true of templates. A template that is sent on holds only those pictures and sounds of its maker that the page before sending lists.
- On the iPhone the app only adds finished videos and pictures to Photos. It sees only those that you choose.

With that, you as the maker collect nothing. What is left to answer in Google's **Data safety** form and Apple's **App Privacy** form is the search for
online music, whose words go to those two sites when somebody taps on it. Both forms explain when such a search has to be named. If the app ever
starts to send more, these answers have to change first.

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
| Start picture, back button, file picker (Android) | `MainActivity.java` in the same folder |
| Icons and start pictures | Drawn by `node tools/icons.mjs` |
| Installing and working offline (web) | `public/manifest.webmanifest`, `public/sw.js`; checked by `node tests/e2e/offline.mjs` |
| The test apps on GitHub | `../.github/workflows/kathrika-apps.yml` (Android), `../.github/workflows/kathrika-iphone.yml` |
| Using the finished Android app on a phone, step by step | `node tests/phones/android.mjs <app.apk> <folder for pictures>` |
| The same on a simulated iPhone, on a Mac | `node tests/phones/iphone.mjs <App.app> <clip.mp4> <folder for pictures>` |

`icons.mjs` and `offline.mjs` need Playwright with its Chromium browser. `android.mjs` needs `adb` and `ffmpeg`,
`iphone.mjs` needs Xcode and a running [Appium](https://appium.io) with its driver for iPhones. On GitHub both run on simulated phones after every
change. Their pictures are kept under **Artifacts** as `kathrika-android-phone` and `kathrika-iphone-phone`.
