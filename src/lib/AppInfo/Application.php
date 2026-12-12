<?php

// Spuštění aplikace, registrace widgetu a verze v Nextcloudu.
// Typové předpony: s = řetězec, n = číslo, b = bool, a = pole, o = objekt.
// 2026-12-11 / 1.1.1: Sjednocení typových předpon a českého popisu smluv funkcí.

declare(strict_types=1);

namespace OCA\HcWeather\AppInfo;

use OCA\HcWeather\Dashboard\WeatherWidget;
use OCP\AppFramework\App;
use OCP\IConfig;
use OCP\AppFramework\Bootstrap\IBootContext;
use OCP\AppFramework\Bootstrap\IBootstrap;
use OCP\AppFramework\Bootstrap\IRegistrationContext;

class Application extends App implements IBootstrap {
    public const APP_ID = 'hc_weather';
    /**
     * Načte veřejnou smlouvu integračního rozhraní Core.
     * Vstupy: žádné.
     * Výstup: pole klíčů z JSON manifestu nebo výjimka při poškozených metadatech.
     * Vedlejší účinky: čte soubor aplikace.
     */
    public static function coreContract(): array {
        return json_decode(
            (string)file_get_contents(__DIR__ . '/../../appinfo/hc_shared_app_core.json'),
            true,
            512,
            JSON_THROW_ON_ERROR
        );
    }

    /**
     * Zjistí verzi Počasí evidovanou Nextcloudem.
     * Vstupy: $oConfig — konfigurace Nextcloudu.
     * Výstup: verze nebo prázdný řetězec.
     * Vedlejší účinky: čte konfiguraci.
     */
    public static function installedVersion(IConfig $oConfig): string {
        return $oConfig->getAppValue(self::APP_ID, 'installed_version', '');
    }

    /**
     * Inicializuje aplikaci s jejím stabilním ID.
     * Vstupy: žádné.
     * Výstup: instance aplikace.
     * Vedlejší účinky: inicializuje rodičovskou třídu Nextcloudu.
     */
    public function __construct() {
        parent::__construct(self::APP_ID);
    }

    /**
     * Registruje widget Počasí v bootstrapu Nextcloudu.
     * Vstupy: $oContext — registrační kontext.
     * Výstup: void.
     * Vedlejší účinky: přidá definici widgetu.
     */
    public function register(IRegistrationContext $oContext): void {
        $oContext->registerDashboardWidget(WeatherWidget::class);
    }

    /**
     * Splní rozhraní spouštění aplikace Nextcloudu.
     * Vstupy: $oContext — kontext spuštění.
     * Výstup: void.
     * Vedlejší účinky: bez dalších akcí.
     */
    public function boot(IBootContext $oContext): void {
    }
}
