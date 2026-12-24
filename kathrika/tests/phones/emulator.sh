#!/usr/bin/env bash
# Switches the simulated Android phone "phone" on and waits until it is up. What it says goes into the folder phone: emulator.txt, log.txt (the phone's
# warnings) and memory.txt (how much memory it takes on this machine), which are read when it goes away in the middle of a test.
# Run in kathrika: bash tests/phones/emulator.sh [fresh]     fresh: as it came from the factory, for a second try after its own program fell over.
# Needs adb and emulator on the PATH, and a phone made with: avdmanager create avd --name phone ...
set -eu
mkdir -p phone
nohup emulator -avd phone ${1:+-wipe-data} -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -camera-back emulated -camera-front emulated -memory 4096 -cores 4 > phone/emulator.txt 2>&1 &
phone=$!
began=$(date +%s)
until [ "$(adb shell getprop sys.boot_completed 2> /dev/null | tr -d '\r')" = 1 ]; do
  if [ $(($(date +%s) - began)) -gt 600 ] || ! kill -0 $phone; then tail -n 60 phone/emulator.txt; exit 1; fi
  sleep 3
done
echo "On after $(($(date +%s) - began)) seconds"
emulator -version 2> /dev/null | grep -m1 version || true
for s in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global $s 0; done
adb shell settings put secure show_ime_with_hard_keyboard 1
adb shell svc power stayon true
adb shell input keyevent 82
nohup adb logcat -v time '*:W' > phone/log.txt 2>&1 &
(while kill -0 $phone 2> /dev/null; do echo "$(date +%T) $(ps -o rss=,pcpu= -p $phone) free $(free -m | awk '/^Mem/{print $7}')"; sleep 2; done) > phone/memory.txt 2>&1 &
sleep 20
