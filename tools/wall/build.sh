#!/bin/sh
# Builds src/walljar.js from Wall.java. Needs a JDK, Google's r8.jar and an android.jar (SDK platform 31):
#   tools/wall/build.sh /path/to/r8.jar /path/to/android.jar
# Only needed after changing Wall.java; the result is kept in git. test/wall-test.mjs fails when the two do not match.
set -e
here=$(cd "$(dirname "$0")" && pwd); out=$(mktemp -d)
javac -nowarn -source 8 -target 8 -bootclasspath "$2" -d "$out/cls" "$here/Wall.java"
echo '-keep class Wall { public static void main(java.lang.String[]); }' > "$out/keep.pro"
java -cp "$1" com.android.tools.r8.R8 --release --min-api 23 --lib "$2" --output "$out/wall.jar" --pg-conf "$out/keep.pro" "$out"/cls/*.class
{ echo "// Made by tools/wall/build.sh from tools/wall/Wall.java (what it does is written there). Do not edit"
  echo "export const WALL_SRC = \"$(sha256sum "$here/Wall.java" | cut -c1-64)\";"
  echo "export const WALL_JAR = \"$(base64 -w0 "$out/wall.jar")\";"; } > "$here/../../src/walljar.js"
echo "src/walljar.js: $(wc -c < "$out/wall.jar") bytes"
