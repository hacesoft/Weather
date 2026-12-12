<?php

// HTTP odpověď s radarovou dlaždicí PNG.
// Typové předpony: s = řetězec, n = číslo, b = bool, a = pole, o = objekt.
// 2026-12-11 / 1.1.1: Sjednocení typových předpon a českého popisu smluv funkcí.

declare(strict_types=1);

namespace OCA\HcWeather\Http;

use OCP\AppFramework\Http\Response;

final class RadarTileResponse extends Response {
    /**
     * Nastaví typ a mezipaměť odpovědi s dlaždicí.
     * Vstupy: $sPng — bajtový obsah PNG.
     * Výstup: instance HTTP odpovědi.
     * Vedlejší účinky: nastaví lokální hlavičky odpovědi.
     */
    public function __construct(private string $sPng) {
        parent::__construct();
        $this->addHeader('Content-Type', 'image/png');
        $this->addHeader('Content-Length', (string)strlen($sPng));
        $this->addHeader('Cache-Control', 'private, max-age=1800');
        $this->addHeader('X-Content-Type-Options', 'nosniff');
    }

    /**
     * Vrátí obsah obrázku pro Nextcloud.
     * Vstupy: žádné.
     * Výstup: bajty PNG.
     * Vedlejší účinky: bez externího zápisu.
     */
    public function render(): string { return $this->sPng; }
}
