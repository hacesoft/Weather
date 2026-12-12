#!/bin/sh
# Vývojové nasazení Počasí do kontejneru Nextcloudu.
# Předpony: s = text nebo cesta, n = číslo či stavový kód, b = příznak 0/1.
# 2026-12-11 / 1.1.2: Živý výpis 19 kroků, kontrolní součty a diagnostika při obnově.
# 2026-12-11 / 1.1.1: Dokumentace funkcí a ověření instalačního postupu.
set -eu

sProjectDir="$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)"
sAppDir="$sProjectDir/src"
sInfo="$sAppDir/appinfo/info.xml"
sAppId=hc_weather
sCoreAppId=hc_shared_app_core
sLegacyAppId=weatherplus
sRuntimeItems='appinfo css img js l10n lib templates'
sRuntimeAssets='css/style.css js/app.js js/dashboard.js js/synoptic.js img/app.svg'
sTargetDir="/var/www/html/custom_apps/$sAppId"
sLockDir="/tmp/$sAppId-install.lock"
sWebContainer=
sCronContainer=
sTmpLocal=
sProbePath=
bLock=0
bTransaction=0
bLegacyChange=0
nStep=0
nStepTotal=19
bStepActive=0
sInstallLog="$(mktemp)"
exec 3>&1 4>&2

# Vypíše důvod chyby a ukončí skript.
# Vstupy: text chyby v argumentech. Výstup: kód 1.
# Vedlejší účinky: zapíše diagnostiku, spustí EXIT trap.
die() {
    printf 'ERROR: %s\n' "$*" >&2
    exit 1
}

# Zobrazí název kroku ještě před spuštěním práce.
# Vstupy: název kroku v $1. Výstup: 0 nebo chyba pořadí.
# Vedlejší účinky: zvýší čítač a odkloní podrobný výstup do logu.
step_begin() {
    [ "$bStepActive" -eq 0 ] && [ "$nStep" -lt "$nStepTotal" ] || die 'Invalid installation step sequence.'
    nStep=$((nStep + 1))
    printf '[%02d/%02d] %s ..... ' "$nStep" "$nStepTotal" "$1" >&3
    bStepActive=1
    exec >>"$sInstallLog" 2>&1
}

# Uzavře krok a obnoví standardní výstup terminálu.
# Vstupy: stav kroku v $1. Výstup: kód printf.
# Vedlejší účinky: resetuje stav kroku a doplní jeho řádek.
step_end() {
    exec 1>&3 2>&4
    bStepActive=0
    printf '%s\n' "$1"
}

# Zavolá OCC ve webovém kontejneru.
# Vstupy: argumenty OCC. Výstup: výstup a návratový kód OCC.
# Vedlejší účinky: provede vyžádaný příkaz v kontejneru.
occ() {
    docker exec -u www-data "$sWebContainer" php /var/www/html/occ "$@"
}

# Při ukončení vypíše chybu, případně obnoví kód a odstraní staging.
# Vstupy: stav ukončení a evidence instalace. Výstup: původní návratový kód.
# Vedlejší účinky: může obnovit kód a stav aplikací, odstraní dočasné soubory.
install_finish() {
    nStatus=$?
    trap - EXIT HUP INT TERM
    if [ "$nStatus" -ne 0 ] && [ "$bStepActive" -eq 1 ]; then
        step_end FAIL
    fi
    if [ -n "$sProbePath" ]; then
        docker exec "$sWebContainer" rm -f "$sProbePath" >/dev/null 2>&1 || true
    fi
    if [ "$nStatus" -ne 0 ]; then
        if [ "$bTransaction" -eq 1 ]; then
            hc_tx_restore || true
        fi
        if [ "$bLegacyChange" -eq 1 ]; then
            occ app:enable "$sLegacyAppId" >&2 || printf 'ERROR: Legacy app re-enable failed.\n' >&2
        fi
        if [ -s "$sInstallLog" ]; then
            printf '%s\n' '--- Podrobnosti instalace ---' >&2
            tail -n 50 "$sInstallLog" >&2 || true
        fi
    else
        grep '^WARNING:' "$sInstallLog" >&2 || true
    fi
    if command -v hc_cleanup_install_stage >/dev/null 2>&1; then
        hc_cleanup_install_stage || true
    fi
    if [ -n "$sTmpLocal" ]; then
        rm -rf -- "$sTmpLocal" || true
    fi
    if [ "$bLock" -eq 1 ]; then
        rmdir "$sLockDir" || true
    fi
    rm -f -- "$sInstallLog" || true
    exit "$nStatus"
}
trap install_finish EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

# Zjistí dostupnost OCC v kontejneru.
# Vstupy: kontejner v $1. Výstup: 0, pokud soubor OCC existuje.
# Vedlejší účinky: volá Docker.
container_has_occ() {
    docker exec "$1" test -f /var/www/html/occ
}

# Vrátí verzi evidovanou Nextcloudem pro zadanou aplikaci.
# Vstupy: App ID v $1. Výstup: zapsaná verze nebo prázdný řetězec.
# Vedlejší účinky: čte konfiguraci pomocí OCC.
installed_version() {
    occ config:app:get "$1" installed_version --default-value=
}

# Porovná kontrolní součty souborů s ověřeným manifestem.
# Vstupy: kontejner v $1, adresář v $2. Výstup: kód vzdálené kontroly.
# Vedlejší účinky: čte soubory v kontejneru a lokální manifest.
verify_runtime_hashes() {
    docker exec -i "$1" sh -c 'cd "$1" && sha256sum -c -' sh "$2" < "$sChecksums"
}

# Šetrně obnoví webové PHP po výměně kódu.
# Vstupy: vybraný webový kontejner. Výstup: 0 nebo chyba instalace.
# Vedlejší účinky: vyžádá obnovení Apache nebo PHP-FPM.
refresh_web_runtime() {
    if docker exec "$sWebContainer" sh -c 'command -v apache2ctl >/dev/null 2>&1'; then
        docker exec "$sWebContainer" apache2ctl -k graceful
    elif docker exec "$sWebContainer" sh -c 'command -v httpd >/dev/null 2>&1'; then
        docker exec "$sWebContainer" httpd -k graceful
    elif docker exec "$sWebContainer" sh -c 'test -r /proc/1/comm && grep -qi php-fpm /proc/1/comm'; then
        docker exec "$sWebContainer" kill -USR2 1
    else
        printf '%s\n' 'WARNING: Web PHP reload unavailable; refresh the web service if it continues to serve old assets.'
    fi
}

step_begin 'Kontrola prava spravce a Dockeru'
[ "$(id -u)" -eq 0 ] || die 'Run this installer with: sudo sh install.sh'
command -v docker >/dev/null 2>&1 || die 'Docker was not found.'
command -v sha256sum >/dev/null 2>&1 || die 'sha256sum was not found.'
mkdir "$sLockDir" || die "Another Weather installation may be running: $sLockDir"
bLock=1
step_end OK

step_begin 'Vyhledani kontejneru Nextcloud'
sContainers="$(docker ps --format '{{.Names}}')"
for sContainer in nextcloud-app nextcloud-cron $sContainers; do
    printf '%s\n' "$sContainers" | grep -Fxq -- "$sContainer" || continue
    case "$sContainer" in
        *nextcloud*cron*|*cron*nextcloud*)
            if [ -z "$sCronContainer" ] && container_has_occ "$sContainer"; then sCronContainer="$sContainer"; fi ;;
        *nextcloud*)
            if [ -z "$sWebContainer" ] && container_has_occ "$sContainer"; then sWebContainer="$sContainer"; fi ;;
    esac
done
[ -n "$sWebContainer" ] || die 'Could not find the Nextcloud web container.'
printf 'Nextcloud web: %s\nNextcloud cron: %s\n' "$sWebContainer" "${sCronContainer:-nenalezen}"
step_end OK

step_begin 'Kontrola duplicitnich kopii aplikaci'
# shellcheck source=scripts/custom-apps-safety.sh
. "$sProjectDir/scripts/custom-apps-safety.sh"
hc_clean_custom_apps "$sAppId" "$sWebContainer" "$sCronContainer" || die 'Could not safely move duplicate Weather copies.'
step_end OK

step_begin 'Kontrola kompatibility Nextcloud'
[ -f "$sInfo" ] || die "Missing app metadata: $sInfo"
sNcStatus="$(occ status --output=json)" || die 'Could not read Nextcloud status.'
sNcVersion="$(printf '%s\n' "$sNcStatus" | sed -n 's/.*"versionstring"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')"
nNcMajor="${sNcVersion%%.*}"
case "$nNcMajor" in ''|*[!0-9]*) die 'Could not determine Nextcloud major version.';; esac
nMinNcMajor="$(sed -n 's:.*<nextcloud[^>]*min-version="\([0-9][0-9]*\)".*:\1:p' "$sInfo" | head -n 1)"
nMaxNcMajor="$(sed -n 's:.*<nextcloud[^>]*max-version="\([0-9][0-9]*\)".*:\1:p' "$sInfo" | head -n 1)"
[ -n "$nMinNcMajor" ] && [ -n "$nMaxNcMajor" ] || die 'Missing Nextcloud compatibility range.'
[ "$nNcMajor" -ge "$nMinNcMajor" ] && [ "$nNcMajor" -le "$nMaxNcMajor" ] || die "Unsupported Nextcloud version: $sNcVersion"
printf '%s\n' "$sNcStatus" | grep -Eq '"maintenance"[[:space:]]*:[[:space:]]*false' || die 'Nextcloud is in maintenance mode or its status is unavailable.'
printf '%s\n' "$sNcStatus" | grep -Eq '"needsDbUpgrade"[[:space:]]*:[[:space:]]*false' || die 'Nextcloud database upgrade is pending or its status is unavailable.'
step_end OK

step_begin 'Kontrola uplnosti aplikacnich zdroju'
sDeclaredId="$(sed -n 's:.*<id>\([^<]*\)</id>.*:\1:p' "$sInfo" | head -n 1)"
[ "$sDeclaredId" = "$sAppId" ] || die 'Unexpected Weather app ID.'
sAppName="$(sed -n 's:.*<name>\([^<]*\)</name>.*:\1:p' "$sInfo" | head -n 1)"
sSourceVersion="$(sed -n 's:.*<version>\([^<]*\)</version>.*:\1:p' "$sInfo" | head -n 1)"
printf '%s\n' "$sSourceVersion" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$' || die 'Invalid Weather version in info.xml.'
for sItem in $sRuntimeItems; do
    [ -d "$sAppDir/$sItem" ] || die "Missing source directory: $sItem"
done
for sItem in $sRuntimeAssets; do
    [ -f "$sAppDir/$sItem" ] || die "Missing source asset: $sItem"
done
step_end OK

step_begin 'Kontrola existujici verze a zachovani dat'
sInstalledVersion="$(installed_version "$sAppId")" || die 'Could not read the previous Weather version.'
sEnabledApps="$(occ app:list --enabled)" || die 'Could not read the list of enabled apps.'
bPreviousEnabled=0
bLegacyEnabled=0
if printf '%s\n' "$sEnabledApps" | grep -Fq -- "- $sAppId:"; then bPreviousEnabled=1; fi
if printf '%s\n' "$sEnabledApps" | grep -Fq -- "- $sLegacyAppId:"; then bLegacyEnabled=1; fi
if [ -n "$sInstalledVersion" ]; then
    docker exec "$sWebContainer" php -r 'exit(version_compare($argv[1], $argv[2], ">=") ? 0 : 1);' "$sSourceVersion" "$sInstalledVersion" || die 'Weather downgrade is not supported.'
fi
printf 'Install previous version: %s\n' "${sInstalledVersion:-nova instalace}"
step_end OK

step_begin 'Overeni HC Shared App Core'
sCoreMinVersion="$(sed -n 's/.*"requiredVersion"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$sAppDir/appinfo/hc_shared_app_core.json" | head -n 1)"
[ -n "$sCoreMinVersion" ] || die 'Missing Core requirement in the Weather manifest.'
sCoreVersion="$(installed_version "$sCoreAppId")" || die 'Could not read the installed Core version.'
[ -n "$sCoreVersion" ] || die "Install HC Shared App Core $sCoreMinVersion or newer first."
docker exec "$sWebContainer" php -r 'exit(version_compare($argv[1], $argv[2], ">=") ? 0 : 1);' "$sCoreVersion" "$sCoreMinVersion" || die "HC Shared App Core $sCoreVersion is older than $sCoreMinVersion."
if ! printf '%s\n' "$sEnabledApps" | grep -Fq -- "- $sCoreAppId:"; then
    occ app:enable "$sCoreAppId" || die 'Could not enable HC Shared App Core.'
fi
step_end OK

step_begin 'Priprava izolovane instalacni kopie'
sTmpLocal="$(mktemp -d)"
sStage="$sTmpLocal/$sAppId"
sChecksums="$sTmpLocal/runtime.sha256"
sNewDir="/tmp/$sAppId.new.$$"
sRemoteTmp="/tmp/$sAppId.install.$$"
mkdir "$sStage"
for sItem in $sRuntimeItems; do
    cp -R "$sAppDir/$sItem" "$sStage/"
done
(
    cd "$sAppDir"
    # Záměrné rozdělení pevného seznamu cest na argumenty find.
    # shellcheck disable=SC2086
    find $sRuntimeItems -type f -exec sha256sum {} +
) >"$sChecksums"
[ -s "$sChecksums" ] || die 'Runtime checksum manifest is empty.'
(cd "$sStage" && sha256sum -c "$sChecksums") || die 'Local staging checksum verification failed.'
docker exec "$sWebContainer" mkdir -p /var/www/html/custom_apps "$sRemoteTmp"
docker cp "$sStage/." "$sWebContainer:$sRemoteTmp/"
docker exec "$sWebContainer" mv "$sRemoteTmp" "$sNewDir"
docker exec "$sWebContainer" chown -R www-data:www-data "$sNewDir"
verify_runtime_hashes "$sWebContainer" "$sNewDir" || die 'Remote staging checksum verification failed.'
step_end OK

step_begin 'Syntaxe PHP v nove kopii'
docker exec "$sWebContainer" sh -c 'find "$1" -type f -name "*.php" -exec sh -c '"'"'for sFile do php -l "$sFile" || exit 1; done'"'"' sh {} +' sh "$sNewDir" || die 'Staged PHP validation failed.'
step_end OK

step_begin 'Priprava zaloh a transakce'
sDataDirectory="$(occ config:system:get datadirectory)"
case "$sDataDirectory" in /*) ;; *) die 'Cannot locate Nextcloud data directory for backup.';; esac
case "$sDataDirectory" in /var/www/html/custom_apps|/var/www/html/custom_apps/*) die 'Backups cannot reside in custom_apps.';; esac
sBackupDir="${sDataDirectory}/hc-core-deployment-backups/$sAppId.$(date +%Y%m%d%H%M%S).$$"
# shellcheck source=scripts/install-transaction.sh
. "$sProjectDir/scripts/install-transaction.sh"
hc_tx_begin "$sWebContainer" "$sCronContainer" "$sAppId" "$sTargetDir" "$sBackupDir" "$sInstalledVersion" "$bPreviousEnabled"
bTransaction=1
step_end OK

step_begin 'Pozastaveni predchozi aplikace'
hc_tx_disable_web
step_end OK

step_begin 'Nahrani nove aplikace do weboveho kontejneru'
hc_tx_backup_web
hc_tx_place_web "$sNewDir"
step_end OK

step_begin 'Kontrola synchronizace s cron kontejnerem'
if [ -n "$sCronContainer" ] && [ "$sCronContainer" != "$sWebContainer" ]; then
    sProbePath="$sTargetDir/.hc-weather-deploy-probe-$$"
    docker exec "$sWebContainer" touch "$sProbePath"
    if ! docker exec "$sCronContainer" test -f "$sProbePath"; then
        sCronTmp="/tmp/$sAppId.install.$$"
        docker exec "$sCronContainer" mkdir -p /var/www/html/custom_apps "$sCronTmp"
        docker cp "$sStage/." "$sCronContainer:$sCronTmp/"
        docker exec "$sCronContainer" chown -R www-data:www-data "$sCronTmp"
        verify_runtime_hashes "$sCronContainer" "$sCronTmp" || die 'Cron staging checksum verification failed.'
        hc_tx_backup_cron
        hc_tx_place_cron "$sCronTmp"
    fi
    docker exec "$sWebContainer" rm -f "$sProbePath"
    sProbePath=
fi
step_end OK

step_begin 'Obnoveni PHP a webove cache'
refresh_web_runtime || die 'Web PHP reload failed.'
step_end OK

step_begin 'Zapnuti aplikace a nativni aktualizace'
occ app:enable "$sAppId"
sConfigVersion="$(installed_version "$sAppId")"
if [ "$sConfigVersion" != "$sSourceVersion" ]; then
    docker exec -u www-data "$sWebContainer" php -r 'require "/var/www/html/lib/base.php"; if (!\OC::$server->get(\OCP\App\IAppManager::class)->upgradeApp($argv[1])) { throw new \RuntimeException("Application update failed"); }' "$sAppId" || die 'Targeted Weather app update failed.'
fi
step_end OK

step_begin 'Overeni instalovane verze a DB schematu'
sConfigVersion="$(installed_version "$sAppId")"
[ "$sConfigVersion" = "$sSourceVersion" ] || die "Nextcloud recorded $sConfigVersion instead of $sSourceVersion."
sEnabledApps="$(occ app:list --enabled)"
printf '%s\n' "$sEnabledApps" | grep -Fq -- "- $sAppId:" || die 'Weather is not enabled after installation.'
printf '%s\n' 'DB_NOT_REQUIRED: Weather has no dedicated application tables.'
step_end OK

step_begin 'Kontrola zachovani stareho App ID'
# Původní WeatherPlus lze deaktivovat, jeho kód a volby se nemažou.
if [ "$bLegacyEnabled" -eq 1 ]; then
    bLegacyChange=1
    occ app:disable "$sLegacyAppId"
fi
step_end OK

step_begin 'Zaverecna kontrola souboru a kontejneru'
for sContainer in "$sWebContainer" "$sCronContainer"; do
    [ -n "$sContainer" ] || continue
    verify_runtime_hashes "$sContainer" "$sTargetDir" || die "Final runtime verification failed in $sContainer."
done
step_end OK

step_begin 'Dokonceni instalace a souhrn'
sSizeOutput="$(docker exec "$sWebContainer" du -sk "$sTargetDir")"
nSizeKib="$(printf '%s\n' "$sSizeOutput" | awk 'NR==1 {print $1}')"
case "$nSizeKib" in ''|*[!0-9]*) die 'Could not determine installation size.';; esac
[ "$nStep" -eq "$nStepTotal" ] || die 'Incomplete installation steps.'
step_end OK
printf 'Aplikace: %s\nVerze: %s -> %s\nVelikost instalace: %s KiB\nHotovo.\n' "${sAppName:-$sAppId}" "${sInstalledVersion:-nova instalace}" "$sConfigVersion" "$nSizeKib"
