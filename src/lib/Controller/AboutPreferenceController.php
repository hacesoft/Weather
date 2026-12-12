<?php

// Správcovská volba viditelnosti About.
// Typové předpony: s = řetězec, n = číslo, b = bool, a = pole, o = objekt.
// 2026-12-11 / 1.1.1: Sjednocení typových předpon a českého popisu smluv funkcí.

declare(strict_types=1);

/**
 * Per-aplikační nastavení viditelnosti About; ukládá se jen v konfiguraci vlastní aplikace.
 * typová legenda proměnných – Maďarská notace: o = objekt, s = řetězec; veřejný parametr visibility je smluvní klíč JSON.
 * Historie: 2026-12-03 / 1.0.2 – samostatný administrátorský endpoint pro Core 0.20.9+.
 */
namespace OCA\HcWeather\Controller;

use OCA\HcWeather\AppInfo\Application;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IConfig;
use OCP\IRequest;

final class AboutPreferenceController extends Controller {
    /**
     * Připraví správní controller pro About.
     * Vstupy: $oRequest, $oConfig — HTTP požadavek a konfigurace.
     * Výstup: instance controlleru.
     * Vedlejší účinky: inicializuje rodičovský controller.
     */
    public function __construct(IRequest $oRequest, private readonly IConfig $oConfig) {
        parent::__construct(Application::APP_ID, $oRequest);
    }

    /**
     * Nastaví viditelnost About aplikace Počasí.
     * Vstupy: $visibility — smluvní klíč visibility s hodnotou all nebo admin.
     * Výstup: JSON s uloženou hodnotou nebo 400.
     * Vedlejší účinky: zapíše jedinou volbu do konfigurace aplikace.
     */
    public function save(mixed $visibility = null): JSONResponse {
        if (!is_string($visibility) || !in_array($visibility, ['all', 'admin'], true)) {
            return new JSONResponse(['error' => 'Unsupported About visibility.'], 400);
        }
        $sVisibility = $visibility;
        $this->oConfig->setAppValue(Application::APP_ID, 'core_about_visibility', $sVisibility);
        return new JSONResponse(['visibility' => $sVisibility]);
    }
}
