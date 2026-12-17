#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p build
preview="$PWD/build/preview"
mkdir -p "$preview"
# Use a fresh source directory to avoid packaging assets from earlier versions.
src=$(mktemp -d "$preview/src.XXXXXX")
cp -R assets java res build.sh "$src/"
sed 's/package="fm.giro.plus"/package="fm.giro.personal.preview"/;s/android:label="Giro 4"/android:label="Giro 4.1 Teste"/' AndroidManifest.xml > "$src/AndroidManifest.xml"
if [[ -z "${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}" ]]; then
  ln -sfn "$PWD/../android" "$preview/android"
fi
mkdir -p "$preview/artifacts"
ln -s "$preview/artifacts" "$src/build"
bash "$src/build.sh"
cp "$src/build/Giro.apk" build/Giro-4.1-teste.apk
