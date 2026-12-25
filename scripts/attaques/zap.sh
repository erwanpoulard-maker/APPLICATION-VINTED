#!/usr/bin/env bash
# Lance OWASP ZAP contre la copie démarrée par lancer.sh, puis fait le bilan.
set -euo pipefail
cd "$(dirname "$0")/../.."
W="${ATTAQUES_DIR:-/tmp/attaques}"
V=2.17.1
if [ ! -x "$W/ZAP_$V/zap.sh" ]; then
  curl -sSfL -o "$W/zap.tgz" "https://github.com/zaproxy/zaproxy/releases/download/v$V/ZAP_${V}_Linux.tar.gz"
  echo "422ef5424c291a6ed7154894e83df3f4e6fbad511465c0ceaf0fc47b0eb24a58  $W/zap.tgz" | sha256sum -c
  tar xzf "$W/zap.tgz" -C "$W"
fi
rm -rf "$W/zap.json" "$W/zap-home"
ZAP_AUTH_HEADER=Cookie ZAP_AUTH_HEADER_VALUE="$(cat "$W/cookie")" ZAP_AUTH_HEADER_SITE=localhost RAPPORT_DIR="$W" \
  "$W/ZAP_$V/zap.sh" -cmd -silent -dir "$W/zap-home" -port 8099 -autorun "$PWD/scripts/attaques/zap.yaml" > "$W/zap.log" 2>&1 || true
[ -f "$W/zap.json" ] || { tail -20 "$W/zap.log"; exit 1; }
node scripts/attaques/bilan-zap.mjs "$W/zap.json" "$W/zap-home/zap.log"
