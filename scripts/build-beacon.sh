#!/bin/sh
# Rebuilds src/beacon.dex from beacon-app/Beacon.java. Needs the Android SDK (ANDROID_HOME) with platforms;android-34 and build-tools.
# The result is kept in the repository so that "npm run build" works without the Android tools: run this after changing the Java file.
set -e
cd "$(dirname "$0")/.."
S="${ANDROID_HOME:?set ANDROID_HOME}"; BT=$(ls -d "$S"/build-tools/* | sort -V | tail -1); T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
javac --release 8 -Xlint:-options -cp "$S/platforms/android-34/android.jar" -d "$T/c" beacon-app/Beacon.java
"$BT/d8" --release --min-api 23 --lib "$S/platforms/android-34/android.jar" --output "$T" "$T"/c/*.class
cp "$T/classes.dex" src/beacon.dex
ls -l src/beacon.dex
