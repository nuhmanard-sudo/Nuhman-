#!/usr/bin/env bash
# Fetches a simulated Android phone and makes it: the one that emulator.sh switches on. For GitHub's machines, whose tools it uses.
# Run in kathrika: IMAGE='system-images;android-36;google_apis;x86_64' bash tests/phones/get.sh     Needs ANDROID_HOME and ANDROID_AVD_HOME.
set -eu
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules
sudo udevadm control --reload-rules
sudo udevadm trigger --name-match=kvm
tools=$ANDROID_HOME/cmdline-tools/latest/bin
all=$("$tools/sdkmanager" --list 2> /dev/null | grep -oE 'system-images;[^ ]+' | sort -u)
# not every version is there with Google's services
if ! grep -qxF "$IMAGE" <<< "$all"; then echo "$IMAGE cannot be had"; IMAGE=${IMAGE/google_apis/default}; fi
echo "The phone: $IMAGE"
# The app is built for Android 17. Said in every run, so that somebody sees when a newer one can be had
echo "Phones newer than that which could be had: $(grep -E 'android-(3[89]|[4-9][0-9])[^;]*;google_apis;x86_64$' <<< "$all" | tr '\n' ' ')"
(yes || true) | "$tools/sdkmanager" --install platform-tools emulator "$IMAGE" > /dev/null
mkdir -p "$ANDROID_AVD_HOME"
echo no | "$tools/avdmanager" create avd --name phone --package "$IMAGE" --device pixel_7
# GitHub's machine has less room than a new phone asks for
sed -i '/^disk.dataPartition.size/d' "$ANDROID_AVD_HOME/phone.avd/config.ini"
echo 'disk.dataPartition.size=3G' >> "$ANDROID_AVD_HOME/phone.avd/config.ini"
df -h "$ANDROID_AVD_HOME"
echo "$ANDROID_HOME/platform-tools" >> "$GITHUB_PATH"
echo "$ANDROID_HOME/emulator" >> "$GITHUB_PATH"
