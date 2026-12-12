#!/bin/sh
# Vývojové odebrání Počasí z Nextcloudu.
# Předpony: s = text nebo cesta, n = hodnota či stavový kód, b = příznak 0/1.
# 2026-12-11 / 1.1.1: Dokumentace funkcí a ověření instalačního postupu.
set -eu

sProjectDir="$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)"
sInfo="$sProjectDir/src/appinfo/info.xml"
sAppId="hc_weather"
if [ -f "$sInfo" ]; then
  sFoundId="$(sed -n 's:.*<id>\([^<]*\)</id>.*:\1:p' "$sInfo" | head -n 1)"
  [ "$sFoundId" = "$sAppId" ] || { echo "ERROR: Unexpected Weather app id in info.xml" >&2; exit 1; }
fi

bPurgeSettings=0
case "${1:-}" in
  "") ;;
  --purge-settings) bPurgeSettings=1 ;;
  -h|--help)
    echo "Usage: sudo sh uninstall.sh [--purge-settings]"
    echo "Without --purge-settings the application code is removed but Weather settings are kept for a later reinstall."
    echo "With --purge-settings administrator and per-user Weather settings are removed too."
    exit 0
    ;;
  *) echo "ERROR: Unknown option: $1" >&2; exit 1 ;;
esac

# Vypíše zprávu o průběhu.
# Vstupy: text z argumentů. Výstup: kód výpisu.
# Vedlejší účinky: zapisuje na stdout.
say(){ printf '%s\n' "$*"; }
# Ukončí neúspěšnou odinstalaci.
# Vstupy: text chyby. Výstup: ukončí proces s kódem 1.
# Vedlejší účinky: zapisuje na stderr.
die(){ printf 'ERROR: %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Run with: sudo sh uninstall.sh"
chmod 755 "$0" 2>/dev/null || true
command -v docker >/dev/null 2>&1 || die "Docker was not found."

# Zjistí dostupnost OCC v kontejneru.
# Vstupy: název kontejneru v $1. Výstup: 0 pokud OCC existuje, jinak nenulový kód.
# Vedlejší účinky: volá Docker.
container_has_occ(){ docker exec "$1" sh -c 'test -f /var/www/html/occ' >/dev/null 2>&1; }
sWebContainer=""
sCronContainer=""
if docker ps --format '{{.Names}}' | grep -qx 'nextcloud-app' && container_has_occ nextcloud-app; then sWebContainer=nextcloud-app; fi
if docker ps --format '{{.Names}}' | grep -qx 'nextcloud-cron' && container_has_occ nextcloud-cron; then sCronContainer=nextcloud-cron; fi
if [ -z "$sWebContainer" ]; then
  for sContainer in $(docker ps --format '{{.Names}}' | grep -Ei 'nextcloud' || true); do
    case "$sContainer" in *cron*) continue;; esac
    if container_has_occ "$sContainer"; then sWebContainer="$sContainer"; break; fi
  done
fi
if [ -z "$sCronContainer" ]; then
  for sContainer in $(docker ps --format '{{.Names}}' | grep -Ei 'nextcloud.*cron|cron.*nextcloud' || true); do
    if container_has_occ "$sContainer"; then sCronContainer="$sContainer"; break; fi
  done
fi
[ -n "$sWebContainer" ] || die "Could not find the Nextcloud web container."

say "Nextcloud web container: $sWebContainer"
[ -n "$sCronContainer" ] && say "Nextcloud cron container: $sCronContainer"
say "Application: $sAppId"

# Disable first. It is safe when the app is already disabled or absent.
if docker exec -u www-data "$sWebContainer" php /var/www/html/occ app:list --enabled 2>/dev/null | grep -q -- "- $sAppId:"; then
  say "Disabling $sAppId..."
  docker exec -u www-data "$sWebContainer" php /var/www/html/occ app:disable "$sAppId"
else
  say "$sAppId is already disabled or not registered."
fi

if [ "$bPurgeSettings" -eq 1 ]; then
  say "Removing administrator settings..."
  # Výslovný režim purge smaže jen konfigurační hodnoty Počasí.
  docker exec -u www-data "$sWebContainer" php /var/www/html/occ config:app:delete "$sAppId"
  say "Removing per-user Weather settings..."
  docker exec -u www-data "$sWebContainer" php -r '
      require "/var/www/html/lib/base.php";
      \OC::$server->get(\OCP\IConfig::class)->deleteAppFromAllUsers($argv[1]);
  ' "$sAppId"
fi

sTarget="/var/www/html/custom_apps/$sAppId"
say "Removing application files..."
docker exec "$sWebContainer" rm -rf "$sTarget" "$sTarget.new" >/dev/null 2>&1 || true
if [ -n "$sCronContainer" ] && [ "$sCronContainer" != "$sWebContainer" ]; then
  docker exec "$sCronContainer" rm -rf "$sTarget" "$sTarget.new" >/dev/null 2>&1 || true
fi

# Clear web PHP OPcache after removing PHP classes.
say "Restarting Nextcloud web container..."
docker restart "$sWebContainer" >/dev/null
bReady=0; nAttempt=0
while [ "$nAttempt" -lt 60 ]; do
  if docker exec -u www-data "$sWebContainer" php /var/www/html/occ status >/dev/null 2>&1; then bReady=1; break; fi
  nAttempt=$((nAttempt + 1)); sleep 2
done
[ "$bReady" -eq 1 ] || die "Nextcloud web container did not become ready after restart."

if docker exec "$sWebContainer" sh -c "test -e '$sTarget'"; then
  die "Application directory still exists: $sTarget"
fi

say "Uninstall finished successfully."
if [ "$bPurgeSettings" -eq 0 ]; then
  say "Weather settings were preserved. For a complete cleanup use: sudo sh uninstall.sh --purge-settings"
else
  say "Application code and Weather settings were removed."
fi
