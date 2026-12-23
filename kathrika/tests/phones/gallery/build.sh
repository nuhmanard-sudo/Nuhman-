#!/bin/sh
# Makes the gallery for the simulated phone, without Gradle:  sh tests/phones/gallery/build.sh <gallery.apk>
# Needs a JDK, zip, and ANDROID_HOME with build tools and a platform in it, as GitHub's machines have.
set -e
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
tools=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -n 1)
android=$(ls -d "$ANDROID_HOME"/platforms/android-* | sort -V | tail -n 1)/android.jar
echo "with $tools and $android"
mkdir "$work/classes" "$work/dex"
javac --release 17 -Xlint:-options -cp "$android" -d "$work/classes" "$here/Pick.java"
"$tools/d8" --min-api 26 --lib "$android" --output "$work/dex" $(find "$work/classes" -name '*.class')
"$tools/aapt2" link -o "$work/bare.apk" -I "$android" --manifest "$here/AndroidManifest.xml" --min-sdk-version 26 --target-sdk-version 36
(cd "$work/dex" && zip -q "$work/bare.apk" classes.dex)
"$tools/zipalign" -f 4 "$work/bare.apk" "$work/aligned.apk"
keytool -genkeypair -keystore "$work/key" -storepass android -keypass android -alias key -keyalg RSA -keysize 2048 -validity 30 -dname CN=test > /dev/null 2>&1
"$tools/apksigner" sign --ks "$work/key" --ks-pass pass:android --key-pass pass:android --out "$1" "$work/aligned.apk"
rm -rf "$work"
ls -l "$1"
