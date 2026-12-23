#!/bin/sh
# Tries the Android app's search for the phone's gallery (Gallery.java) on played phones of many makers:  sh tests/android/run.sh <android-all.jar>
# The jar is Android itself as it runs on a computer, from Maven: org.robolectric:android-all (the workflow kathrika-apps.yml names the one it takes).
# Needs a JDK. No phone, no Gradle.
set -e
[ -f "$1" ] || { echo "sh tests/android/run.sh <android-all.jar>"; exit 2; }
here=$(cd "$(dirname "$0")" && pwd)
out=$(mktemp -d)
# the clock of this folder goes first: the real one needs a phone
javac -nowarn -d "$out" -cp "$1" "$here/android/os/SystemClock.java" "$here/../../android/app/src/main/java/app/kathrika/editor/Gallery.java" "$here/app/kathrika/editor/Phones.java"
java -cp "$out:$1" app.kathrika.editor.Phones
rm -rf "$out"
