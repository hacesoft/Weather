[Dokumentace](README.md) · [English](../en/INSTALLATION.md)

# Instalace a aktualizace

## Požadavky

- Nextcloud 35 a PHP 8.3 nebo novější, které vaše verze Nextcloudu podporuje.
- Zapnutý [HC Shared App Core](https://apps.nextcloud.com/apps/hc_shared_app_core) verze 0.20.9 nebo novější.
- Síťový přístup k meteorologickým a mapovým službám podle [přehledu dat](DATA_A_ZALOHY.md).

## Instalace a kontrola

1. V administraci Nextcloudu zapněte HC Shared App Core.
2. V administraci aplikací nainstalujte a zapněte [Weather](https://apps.nextcloud.com/apps/hc_weather). Novou verzi nainstalujte stejným způsobem přes dostupnou aktualizaci.
3. Otevřete **Počasí** a v **Nastavení → O aplikaci** zkontrolujte verzi aplikace i Core.
4. Vyzkoušejte svou uloženou polohu a mapu. Při nesouladu verze nebo chybě spuštění postupujte podle [ověření verze](CORE_AND_UPDATES.md).

Počasí uchovává volby v konfiguraci Nextcloudu. Další informace o zálohách jsou v [přehledu dat](DATA_A_ZALOHY.md).

## Volitelné pojmenování bodů v mapě

Ve výchozím stavu se u vybraného bodu zobrazí souřadnice. Správce může připojit vlastní nebo smluvně zajištěnou službu s HTTPS endpointem kompatibilním s Nominatim `/reverse`. Základní URL bez části `/reverse` nastaví v konfiguraci Nextcloudu.

```sh
php occ config:app:set hc_weather reverse_geocoder_base_url --value 'https://geocoder.example.org'
```

Hodnota musí odpovídat vaší skutečné službě. Odstraněním volby pomocí `php occ config:app:delete hc_weather reverse_geocoder_base_url` se vrátí zobrazení souřadnic. Předpověď vybraného bodu je dostupná v obou případech. Veřejný server OpenStreetMap má [vlastní pravidla provozu](https://operations.osmfoundation.org/policies/nominatim/).

## Vývojové testování

Pro lokální sestavení ve zdrojovém adresáři použijte `sh build-release.sh`. Vyžaduje Python 3, Node.js, zip a běžné nástroje systému. Na testovacím NASu lze použít `sudo sh ./install.sh`. Tato cesta vyžaduje Docker a provede kontrolu verze Core i nasazených souborů. Během instalace průběžně zobrazuje 19 kroků. Při chybě zobrazí `FAIL` u příslušného kroku a podrobnosti.

Běžné odebrání spravujte v Nextcloudu. U vývojového skriptu zachová `sudo sh ./uninstall.sh` nastavení. Volba `--purge-settings` je určena pro výslovné odstranění nastavení aplikace po záloze.
