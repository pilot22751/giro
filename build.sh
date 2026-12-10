#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

sdk="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
legacy_sdk="$PWD/../android"
if [[ -n "$sdk" ]]; then
  tools="$sdk/build-tools/35.0.0"
  android="$sdk/platforms/android-35/android.jar"
else
  tools="$legacy_sdk/android-15"
  android="$legacy_sdk/android-35/android.jar"
fi
if [[ ! -x "$tools/aapt2" || ! -f "$android" ]]; then
  printf '%s\n' "Instale Android SDK Platform 35 e Build-Tools 35.0.0 e defina ANDROID_SDK_ROOT." >&2
  exit 1
fi

mkdir -p build
rm -rf build/classes build/dex
mkdir -p build/classes build/dex
mapfile -t sources < <(find java -type f -name '*.java' | sort)
"$tools/aapt2" compile --dir res -o build/resources.zip
"$tools/aapt2" link -I "$android" --manifest AndroidManifest.xml -A assets -o build/resources.apk build/resources.zip
if command -v javac >/dev/null; then
  javac -encoding UTF-8 -source 8 -target 8 -classpath "$android" -d build/classes "${sources[@]}"
else
  java -jar "$legacy_sdk/ecj.jar" -encoding UTF-8 -proc:none -source 1.8 -target 1.8 -nowarn \
    -classpath "$android" -d build/classes "${sources[@]}"
fi
jar_file="$PWD/build/classes.jar"
rm -f "$jar_file"
(cd build/classes && zip -qr "$jar_file" .)
"$tools/d8" --min-api 26 --lib "$android" --output build/dex "$jar_file"
cp build/resources.apk build/unsigned.apk
(cd build/dex && zip -q ../unsigned.apk classes.dex)
"$tools/zipalign" -f 4 build/unsigned.apk build/aligned.apk

keystore="${GIRO_KEYSTORE:-build/giro-key.p12}"
password_file="${GIRO_KEY_PASSWORD_FILE:-build/key-password}"
alias_name="${GIRO_KEY_ALIAS:-giro}"
if [[ ! -f "$keystore" && "$keystore" == build/giro-key.p12 && "$password_file" == build/key-password ]]; then
  (umask 077 && openssl rand -hex 24 > "$password_file")
  keytool -genkeypair -keystore "$keystore" -storetype PKCS12 -storepass:file "$password_file" \
    -alias "$alias_name" -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Giro"
fi
"$tools/apksigner" sign --ks "$keystore" --ks-key-alias "$alias_name" --ks-pass "file:$password_file" \
  --out build/Giro.apk build/aligned.apk
"$tools/apksigner" verify --verbose build/Giro.apk
