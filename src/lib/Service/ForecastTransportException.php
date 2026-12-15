<?php
// 2026-12-14 / 1.2.5: Oddělení přerušeného přenosu od chyby formátu či limitu.
// Typové předpony: soubor neobsahuje proměnné.
declare(strict_types=1);

namespace OCA\HcWeather\Service;

final class ForecastTransportException extends \RuntimeException {
}
