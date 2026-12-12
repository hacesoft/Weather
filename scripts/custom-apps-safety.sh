#!/bin/sh
# Ochrana živé instalace a úklid dočasných souborů Počasí.
# Předpony: s = text nebo cesta, n = hodnota či stavový kód, b = příznak 0/1.
# 2026-12-11 / 1.1.1: Dokumentace funkcí a ověření instalačního postupu.
# aplikace pod přesným App ID; ostatní kopie patří do záloh mimo tento adresář.
# Přesune jen duplicitní kopie Počasí do karantény mimo custom_apps.
# Vstupy: ID aplikace a názvy kontejnerů. Výstup: 0 nebo 1 při chybě.
# Vedlejší účinky: může přesunout zdrojové adresáře bez mazání dat.
hc_clean_custom_apps() {
    sHcAppId="$1"
    shift
    for sHcContainer in "$@"; do
        [ -n "$sHcContainer" ] || continue
        docker exec "$sHcContainer" sh -c '
            set -eu
            sRoot=/var/www/html/custom_apps
            sAppId=$1
            [ -d "$sRoot" ] || exit 0
            sDataDir=$(php -r '\''$CONFIG=[]; require "/var/www/html/config/config.php"; echo $CONFIG["datadirectory"] ?? "";'\'')
            case "$sDataDir" in
                /*) ;;
                *) echo "ERROR: Cannot find the Nextcloud data directory for application backup." >&2; exit 1 ;;
            esac
            case "$sDataDir" in "$sRoot"|"$sRoot"/*)
                echo "ERROR: Deployment backups may not reside under custom_apps." >&2; exit 1 ;;
            esac
            sQuarantine="$sDataDir/hc-core-deployment-backups/custom-apps-quarantine"
            for sCandidate in "$sRoot"/*; do
                [ -f "$sCandidate/appinfo/info.xml" ] || continue
                sName=${sCandidate##*/}
                sDeclared=$(sed -n "s:.*<id>\\([^<]*\\)</id>.*:\\1:p" "$sCandidate/appinfo/info.xml" | head -n 1)
                [ -n "$sDeclared" ] || continue
                [ "$sName" != "$sDeclared" ] || continue
                [ "$sDeclared" = "$sAppId" ] || continue
                mkdir -p "$sQuarantine"
                sDestination="$sQuarantine/$sDeclared.$(date +%Y%m%d%H%M%S).$$.$sName"
                nCounter=0
                while [ -e "$sDestination" ]; do
                    nCounter=$((nCounter + 1))
                    sDestination="$sQuarantine/$sDeclared.$(date +%Y%m%d%H%M%S).$$.$nCounter.$sName"
                done
                mv "$sCandidate" "$sDestination" || exit 1
                echo "WARNING: Moved duplicate $sCandidate outside custom_apps to $sDestination"
            done
        ' sh "$sHcAppId" || return 1
    done
}

# Volá se z EXIT trap instalátoru. Uklízí jen vlastní cesty v /tmp;
# zálohy starého kódu mimo custom_apps zůstávají.
# Odstraní dočasné adresáře této instalace.
# Vstupy: cesty stagingu a kontejnery uložené v instalátoru. Výstup: 0.
# Vedlejší účinky: odstraní pouze kontrolované dočasné cesty.
hc_cleanup_install_stage() {
    if [ -n "${sWebContainer:-}" ]; then
        for sHcTemp in "${sRemoteTmp:-}" "${sNewDir:-}" "${LINT_STAGE:-}" "${REMOTE_TEST:-}"; do
            case "$sHcTemp" in
                /tmp/*) docker exec "$sWebContainer" rm -rf -- "$sHcTemp" >/dev/null 2>&1 || true ;;
            esac
        done
    fi
    if [ -n "${sCronContainer:-}" ] && [ "$sCronContainer" != "${sWebContainer:-}" ]; then
        for sHcTemp in "${sCronTmp:-}" "${sCronNew:-}"; do
            case "$sHcTemp" in
                /tmp/*) docker exec "$sCronContainer" rm -rf -- "$sHcTemp" >/dev/null 2>&1 || true ;;
            esac
        done
    fi
    return 0
}
