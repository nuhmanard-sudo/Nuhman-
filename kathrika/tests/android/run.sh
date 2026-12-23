#!/bin/sh
# Tries the Android app's search for the phone's gallery (Gallery.java) on played phones of many makers, and what the app makes of galleries that
# answer oddly or cannot be opened (FilePicker.java):  sh tests/android/run.sh <android-all.jar>
# The jar is Android itself as it runs on a computer, from Maven: org.robolectric:android-all (the workflow kathrika-apps.yml names the one it takes).
# Needs a JDK. No phone, no Gradle.
set -e
[ -f "$1" ] || { echo "sh tests/android/run.sh <android-all.jar>"; exit 2; }
here=$(cd "$(dirname "$0")" && pwd)
app="$here/../../android/app/src/main/java/app/kathrika/editor"
out=$(mktemp -d)
# the clock of this folder goes first: the real one needs a phone. What FilePicker.java uses of Capacitor and AndroidX is found in this folder too
javac -nowarn -d "$out" -cp "$1" -sourcepath "$here" "$here/android/os/SystemClock.java" "$app/Gallery.java" "$app/FilePicker.java" "$here/app/kathrika/editor/Phones.java" "$here/app/kathrika/editor/Answers.java"
java -cp "$out:$1" app.kathrika.editor.Phones
java -cp "$out:$1" app.kathrika.editor.Answers
rm -rf "$out"
