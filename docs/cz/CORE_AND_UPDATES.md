**Česky** | [English](../en/CORE_AND_UPDATES.md)

# Core a kontrola verzí

**[Shared App Core 0.20.9 nebo novější](https://github.com/hacesoft/core) je povinný.** Závislost určuje manifest `src/appinfo/hc_shared_app_core.json`. Nejprve nainstalujte Core. Chybějící nebo nekompatibilní Core se oznámí při spuštění; aktualizace aplikace Core automaticky neaktualizuje.

About, hlavička a mobilní Dashboard používají údaj `installed_version` evidovaný Nextcloudem. Verze v `src/appinfo/info.xml` určuje verzi vydávaného balíčku. Při ručním kopírování souborů může obsah nasazení předběhnout stav evidovaný Nextcloudem. Ověřte oba údaje a dokončete standardní aktualizaci aplikace.

Na NASu s kontejnerem `nextcloud-app` lze oba údaje zjistit bez zápisu:

```sh
docker exec -u www-data nextcloud-app php /var/www/html/occ config:app:get hc_weather installed_version
docker exec -u www-data nextcloud-app php -r 'require "/var/www/html/lib/base.php"; $p = \OC::$server->get(\OCP\App\IAppManager::class)->getAppPath("hc_weather"); echo simplexml_load_file($p . "/appinfo/info.xml")->version, PHP_EOL;'
```

Dostupnost vydání sledujte ve správě aplikací Nextcloudu. Výchozí režim About je plný. Správce může v **Nastavení → Administrace** omezit plnou kartu pouze pro aplikaci Počasí. Ostatním uživatelům zůstane dostupná omezená karta s informací o zamčení a poděkováním.

## Jazyky rozhraní

čeština (`cs`), angličtina (`en`), němčina (`de`), španělština (`es`), francouzština (`fr`), italština (`it`), nizozemština (`nl`), polština (`pl`), portugalština (`pt`), slovenština (`sk`) a ukrajinština (`uk`). Anglické zdrojové texty slouží jako výchozí pro nepodporované jazyky a chybějící překlady. V `src/l10n/` jsou shodné JSON a JavaScript katalogy. `python3 scripts/check-languages.py` ověřuje klíče, zástupné hodnoty a registraci v Nextcloudu. Dokumentace je pouze CZ/EN. Dialogy sdílených služeb patří do Core a používají jeho vlastní překlady.
