<?php

// 2026-12-12 / 1.2.1: Předání prodlevy Open-Meteo mezi službou a HTTP rozhraním.
// Typové předpony: n = číslo.

declare(strict_types=1);

namespace OCA\HcWeather\Service;

final class ForecastBackoff extends \RuntimeException {
    /**
     * Vytvoří typovanou výjimku pro dočasné omezení předpovědního endpointu.
     * Vstupy: $nRetryAfter — zbývající prodleva v sekundách, $nStatus — HTTP stav 429 nebo 503.
     * Výstup: instance výjimky s odpovídajícím HTTP kódem. Vedlejší účinky: žádné.
     */
    public function __construct(public readonly int $nRetryAfter, int $nStatus) {
        parent::__construct('Open-Meteo forecast requests are temporarily paused.', $nStatus);
    }
}
