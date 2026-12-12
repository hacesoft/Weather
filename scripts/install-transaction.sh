#!/bin/sh
# Záloha a obnova vývojového nasazení.
# Předpony: s = text nebo cesta, n = hodnota či stavový kód, b = příznak 0/1.
# 2026-12-11 / 1.1.1: Dokumentace funkcí a ověření instalačního postupu.
# Záloha leží v datovém adresáři Nextcloudu, nikdy v custom_apps.

# Zahájí evidenci výměny kódu.
# Vstupy: web/cron kontejner, ID, cíl, záloha, stará verze a stav aktivity v $1 až $7. Výstup: kód posledního nastavení.
# Vedlejší účinky: nastaví stav transakce instalátoru.
hc_tx_begin() {
    sHcTxWeb=$1 sHcTxCron=$2 sHcTxId=$3 sHcTxTarget=$4
    sHcTxBackup=$5 sHcTxOldVersion=$6 bHcTxOldEnabled=$7
    bHcTxWebBackup=0 bHcTxWebNew=0 bHcTxCronBackup=0 bHcTxCronNew=0
    bHcTxTouched=0
}

# Deaktivuje dosud aktivní Weather kvůli výměně kódu.
# Vstupy: rozpracovaná transakce instalace. Výstup: 0 nebo kód OCC.
# Vedlejší účinky: může změnit stav aplikace.
hc_tx_disable_web() {
    if [ "$bHcTxOldEnabled" -eq 1 ]; then
        bHcTxTouched=1
        docker exec -u www-data "$sHcTxWeb" php /var/www/html/occ app:disable "$sHcTxId"
    fi
}

# Zazálohuje webovou kopii aplikace.
# Vstupy: rozpracovaná transakce a cesty. Výstup: 0 nebo kód Dockeru.
# Vedlejší účinky: přesune stávající kód do zálohy.
hc_tx_backup_web() {
    if docker exec "$sHcTxWeb" test -d "$sHcTxTarget"; then
        docker exec "$sHcTxWeb" mkdir -p "$sHcTxBackup"
        docker exec "$sHcTxWeb" mv "$sHcTxTarget" "$sHcTxBackup/runtime"
        bHcTxWebBackup=1 bHcTxTouched=1
    fi
}

# Připojí připravenou webovou kopii.
# Vstupy: cesta ke stagingu v $1. Výstup: 0 nebo kód Dockeru.
# Vedlejší účinky: přesune kód a nastaví vlastníka.
hc_tx_place_web() {
    docker exec "$sHcTxWeb" mv "$1" "$sHcTxTarget"
    bHcTxWebNew=1 bHcTxTouched=1
    docker exec "$sHcTxWeb" chown -R www-data:www-data "$sHcTxTarget"
}

# Zazálohuje oddělenou kopii aplikace pro cron.
# Vstupy: rozpracovaná transakce a cesty. Výstup: 0 nebo kód Dockeru.
# Vedlejší účinky: přesune stávající kód do zálohy.
hc_tx_backup_cron() {
    if docker exec "$sHcTxCron" test -d "$sHcTxTarget"; then
        docker exec "$sHcTxCron" mkdir -p "$sHcTxBackup"
        docker exec "$sHcTxCron" mv "$sHcTxTarget" "$sHcTxBackup/cron-runtime"
        bHcTxCronBackup=1
    fi
}

# Připojí připravenou kopii pro cron.
# Vstupy: cesta ke stagingu v $1. Výstup: 0 nebo kód Dockeru.
# Vedlejší účinky: přesune kód a nastaví vlastníka.
hc_tx_place_cron() {
    docker exec "$sHcTxCron" mv "$1" "$sHcTxTarget"
    bHcTxCronNew=1
    docker exec "$sHcTxCron" chown -R www-data:www-data "$sHcTxTarget"
}

# Vrátí starý kód a evidovanou verzi po chybě.
# Vstupy: rozpracovaná transakce a záloha. Výstup: 0 po obnově nebo 1 při chybě.
# Vedlejší účinky: mění cílový adresář, verzi a stav aktivace.
hc_tx_restore() {
    [ "${bHcTxTouched:-0}" -eq 1 ] || [ "${bHcTxCronBackup:-0}" -eq 1 ] || [ "${bHcTxCronNew:-0}" -eq 1 ] || return 0
    printf 'Instalace selhala; obnovuji předchozí kód aplikace.\n' >&2
    bHcTxFailed=0

    # Cron může mít vlastní custom_apps. Obnoví se dříve než web a původní úloha.
    if [ "${bHcTxCronNew:-0}" -eq 1 ]; then
        docker exec "$sHcTxCron" rm -rf "$sHcTxTarget" || bHcTxFailed=1
    fi
    if [ "${bHcTxCronBackup:-0}" -eq 1 ]; then
        docker exec "$sHcTxCron" cp -a "$sHcTxBackup/cron-runtime" "$sHcTxTarget" || bHcTxFailed=1
    fi

    docker exec -u www-data "$sHcTxWeb" php /var/www/html/occ app:disable "$sHcTxId" >/dev/null 2>&1 || true
    if [ "${bHcTxWebNew:-0}" -eq 1 ]; then
        docker exec "$sHcTxWeb" rm -rf "$sHcTxTarget" || bHcTxFailed=1
    fi
    if [ "${bHcTxWebBackup:-0}" -eq 1 ]; then
        docker exec "$sHcTxWeb" cp -a "$sHcTxBackup/runtime" "$sHcTxTarget" || bHcTxFailed=1
    fi
    if [ "$bHcTxFailed" -eq 0 ]; then
        # updateApp může změnit jen číslo verze; po vrácení kódu vraťme i tuto hodnotu.
        docker exec -u www-data "$sHcTxWeb" php -r 'require "/var/www/html/lib/base.php"; $sContainer=\OC::$server->get(\OCP\IConfig::class); if ($argv[2] === "") { $sContainer->deleteAppValue($argv[1], "installed_version"); } else { $sContainer->setAppValue($argv[1], "installed_version", $argv[2]); }' "$sHcTxId" "$sHcTxOldVersion" || bHcTxFailed=1
        if [ "$bHcTxOldEnabled" -eq 1 ] && docker exec "$sHcTxWeb" test -d "$sHcTxTarget"; then
            docker exec -u www-data "$sHcTxWeb" php /var/www/html/occ app:enable "$sHcTxId" || bHcTxFailed=1
        fi
        # Po vrácení souborů obnovit také PHP cache webového procesu bez restartu kontejneru.
        if docker exec "$sHcTxWeb" sh -c 'command -v apache2ctl >/dev/null 2>&1'; then
            docker exec "$sHcTxWeb" apache2ctl -k graceful >/dev/null 2>&1 || bHcTxFailed=1
        elif docker exec "$sHcTxWeb" sh -c 'test -r /proc/1/comm && grep -qi php-fpm /proc/1/comm'; then
            docker exec "$sHcTxWeb" kill -USR2 1 >/dev/null 2>&1 || bHcTxFailed=1
        fi
    fi
    if [ "$bHcTxFailed" -ne 0 ]; then
        printf 'ERROR: Automatická obnova se nezdařila; záloha kódu zůstává v %s.\n' "$sHcTxBackup" >&2
        return 1
    fi
    printf 'Předchozí kód a stav aplikace byly obnoveny; záloha zůstává v %s.\n' "$sHcTxBackup" >&2
}
