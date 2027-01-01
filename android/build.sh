#!/usr/bin/env bash
# Execute from the repository root. Use absolute SDK and signing paths.
set -euo pipefail
B="${ANDROID_BT:-${ANDROID_HOME:-}/build-tools/35.0.0}"
J="${ANDROID_JAR:-${ANDROID_HOME:-}/platforms/android-35/android.jar}"
WEB="${WEB:-.}"
OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT
mkdir -p "$OUT"/{generated,classes,dex,assets}
cp "$WEB"/{index.html,icone-192.png,icone-512.png,icone-adaptavel.png,manifest.webmanifest} "$OUT/assets/"
mkdir -p "$OUT/assets/navegacao"
cp "$WEB/navegacao"/{rotas-9.js,guia-9.js,guia-9.css,vias-9.json} "$OUT/assets/navegacao/"
cp -R android/res "$OUT/res"
cp "$WEB/icone-192.png" "$OUT/res/drawable/logo.png"
"$B/aapt2" compile --dir "$OUT/res" -o "$OUT/resources.zip"
"$B/aapt2" link -I "$J" --manifest android/AndroidManifest.xml --java "$OUT/generated" -o "$OUT/base.apk" -A "$OUT/assets" "$OUT/resources.zip"
if [[ -n "${ECJ:-}" ]]; then compiler=(java -jar "$ECJ"); else compiler=(javac); fi
"${compiler[@]}" -encoding UTF-8 -proc:none -source 1.8 -target 1.8 -bootclasspath "$J:$B/core-lambda-stubs.jar" -d "$OUT/classes" android/java/*.java "$OUT/generated/br/com/teleentulho/equipe/R.java"
"$B/d8" --lib "$J" --min-api 26 --output "$OUT/dex" "$OUT/classes/br/com/teleentulho/equipe/"*.class
python3 - "$OUT" <<'PY'
import sys,zipfile
with zipfile.ZipFile(sys.argv[1]+'/base.apk','a') as z:
    z.write(sys.argv[1]+'/dex/classes.dex','classes.dex',zipfile.ZIP_DEFLATED)
PY
"$B/zipalign" -f 4 "$OUT/base.apk" "$OUT/aligned.apk"
if [[ -z "${KEYSTORE:-}" ]]; then
  dest=$(mktemp --suffix=.apk)
  cp "$OUT/aligned.apk" "$dest"
  echo "Pacote sem assinatura para testes em $dest"
  exit 0
fi
apk=Tele-Entulho-Android.apk
"$B/apksigner" sign --ks "$KEYSTORE" --ks-key-alias tele --ks-pass "file:$PASS_FILE" --v4-signing-enabled false --out "$OUT/$apk" "$OUT/aligned.apk"
"$B/apksigner" verify --verbose --print-certs "$OUT/$apk"
"$B/zipalign" -c 4 "$OUT/$apk"
cp "$OUT/$apk" "$apk"
