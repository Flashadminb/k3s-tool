#!/bin/sh
# Builds src/sayjar.js from Say.java. Needs a JDK, Google's r8.jar (or d8.jar of the build-tools) and an android.jar (SDK platform 31):
#   tools/say/build.sh /path/to/r8.jar /path/to/android.jar
# Only needed after changing Say.java; the result is kept in git. test/wall-test.mjs fails when the two do not match.
set -e
here=$(cd "$(dirname "$0")" && pwd); out=$(mktemp -d)
javac -nowarn -source 8 -target 8 -bootclasspath "$2" -d "$out/cls" "$here/Say.java"
echo '-keep class Say { public static void main(java.lang.String[]); }' > "$out/keep.pro"
java -cp "$1" com.android.tools.r8.R8 --release --min-api 23 --lib "$2" --output "$out/say.jar" --pg-conf "$out/keep.pro" "$out"/cls/*.class
{ echo "// Made by tools/say/build.sh from tools/say/Say.java (what it does is written there). Do not edit"
  echo "export const SAY_SRC = \"$(sha256sum "$here/Say.java" | cut -c1-64)\";"
  echo "export const SAY_JAR = \"$(base64 -w0 "$out/say.jar")\";"; } > "$here/../../src/sayjar.js"
echo "src/sayjar.js: $(wc -c < "$out/say.jar") bytes"
