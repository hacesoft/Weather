#!/bin/sh
# Lokální sestavení runtime a zdrojového archivu Počasí.
# Předpony: s = text nebo cesta, n = hodnota či stavový kód, b = příznak 0/1.
# 2026-12-11 / 1.1.1: Dokumentace funkcí a ověření instalačního postupu.
set -eu
# Historie: 2026-12-03 / 1.0.2 – stálé názvy CSS/JS bez mazání.
# 2026-12-11 / 1.1.0: Kontrola statické vazby synoptické vrstvy.

sRoot="$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)"
sSrc="$sRoot/src"
python3 "$sRoot/scripts/check-languages.py"
sInfo="$sSrc/appinfo/info.xml"

[ -f "$sInfo" ] || { echo "ERROR: $sInfo not found" >&2; exit 1; }
sAppId="$(sed -n 's:.*<id>\([^<]*\)</id>.*:\1:p' "$sInfo" | head -n 1)"
sVersion="$(sed -n 's:.*<version>\([^<]*\)</version>.*:\1:p' "$sInfo" | head -n 1)"
[ -n "$sAppId" ] || { echo "ERROR: app id not found" >&2; exit 1; }
[ -n "$sVersion" ] || { echo "ERROR: version not found" >&2; exit 1; }

for sItem in appinfo css img js l10n lib templates; do
    [ -e "$sSrc/$sItem" ] || { echo "ERROR: missing src/$sItem" >&2; exit 1; }
done
for sFile in \
    "$sSrc/js/app.js" \
    "$sSrc/js/synoptic.js" \
    "$sSrc/js/dashboard.js" \
    "$sSrc/css/style.css"; do
    [ -f "$sFile" ] || { echo "ERROR: missing stable runtime asset: $sFile" >&2; exit 1; }
done

grep -Rq "addScript('hc_weather', 'synoptic')" "$sSrc/templates" || { echo "ERROR: static bootstrap does not load synoptic map" >&2; exit 1; }
grep -Rq "addScript('hc_weather', 'app')" "$sSrc/templates" || { echo "ERROR: static bootstrap does not load app bundle" >&2; exit 1; }
grep -Rq "addStyle('hc_shared_app_core', 'workspace')" "$sSrc/templates" || { echo "ERROR: static bootstrap does not load Core CSS" >&2; exit 1; }
grep -Rq "addStyle('hc_weather', 'style')" "$sSrc/templates" || { echo "ERROR: static bootstrap does not load app CSS" >&2; exit 1; }
grep -Rq "addScript('hc_shared_app_core', 'hc_shared_app_core')" "$sSrc/templates" || { echo "ERROR: static bootstrap does not load Core JS" >&2; exit 1; }
grep -q "addScript('hc_shared_app_core', 'hc_shared_app_core')" "$sSrc/lib/Dashboard/WeatherWidget.php" || { echo "ERROR: WeatherWidget does not load Core JS before using Core location services" >&2; exit 1; }
grep -q "'dashboard'" "$sSrc/lib/Dashboard/WeatherWidget.php" || { echo "ERROR: WeatherWidget does not reference dashboard.js" >&2; exit 1; }
grep -q "'style'" "$sSrc/lib/Dashboard/WeatherWidget.php" || { echo "ERROR: WeatherWidget does not reference style.css" >&2; exit 1; }

sBuild="$sRoot/.build"
sApp="$sBuild/$sAppId"
sRelease="$sRoot/release"
rm -rf "$sBuild"
mkdir -p "$sApp" "$sRelease"

# Copy stable runtime sources without modifying the project.
for sItem in appinfo css img js l10n lib templates; do cp -R "$sSrc/$sItem" "$sApp/$sItem"; done
cp "$sRoot/LICENSE" "$sApp/LICENSE"
cp "$sRoot/CHANGELOG.md" "$sApp/CHANGELOG.md"

(
    cd "$sBuild"
    tar -czf "$sRelease/$sAppId-$sVersion.tar.gz" "$sAppId"
    if command -v zip >/dev/null 2>&1; then
        zip -qr "$sRelease/$sAppId-$sVersion.zip" "$sAppId"
    fi
)
sSource="$sBuild/hc_weather-$sVersion"
mkdir -p "$sSource"
(cd "$sRoot" && tar -cf - .gitignore LICENSE CHANGELOG.md CHANGELOG.cs.md README.md README_CZ.md install.sh uninstall.sh build-release.sh scripts tests docs package.json src) | (cd "$sSource" && tar -xf -)
(cd "$sBuild" && zip -qr "$sRelease/hc_weather-$sVersion-full-source.zip" "hc_weather-$sVersion")
rm -rf "$sBuild"
echo "Built release/$sAppId-$sVersion.tar.gz"
[ -f "$sRelease/$sAppId-$sVersion.zip" ] && echo "Built release/$sAppId-$sVersion.zip"

echo "Built release/hc_weather-$sVersion-full-source.zip"
