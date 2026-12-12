<?php
// 2026-12-12 / 1.2.1: HTTP 503 z předpovědního zdroje předává dobu čekání.
// 2026-12-11 / 1.1.9: Zachování prodlevy Open-Meteo a stručné provozní logy.
// 2026-12-11 / 1.1.7: ALADIN předává prodlevu bez varování při očekávaném omezení.

// HTTP rozhraní předpovědi a meteorologických map.
// Typové předpony: s = řetězec, n = číslo, b = bool, a = pole, o = objekt.
// 2026-12-11 / 1.1.1: Sjednocení typových předpon a českého popisu smluv funkcí.

declare(strict_types=1);

namespace OCA\HcWeather\Controller;

use OCA\HcWeather\AppInfo\Application;
use OCA\HcWeather\Service\ForecastBackoff;
use OCA\HcWeather\Service\WeatherService;
use OCA\HcWeather\Http\RadarTileResponse;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\IL10N;
use OCP\IRequest;
use Psr\Log\LoggerInterface;

class WeatherController extends Controller {
    /**
     * Připraví controller meteorologických tras.
     * Vstupy: $oRequest, $oWeather, $oLogger, $oL10n — HTTP požadavek, služba, logger a překlady.
     * Výstup: instance controlleru.
     * Vedlejší účinky: inicializuje rodičovský controller.
     */
    public function __construct(IRequest $oRequest, private WeatherService $oWeather, private LoggerInterface $oLogger, private readonly IL10N $oL10n) {
        parent::__construct(Application::APP_ID, $oRequest);
    }

    /**
     * Vrátí předpověď pro vybrané místo.
     * Vstupy: $lat, $lon, $timezone — lat a lon ve stupních, časová zóna IANA nebo auto.
     * Výstup: DataResponse bodové předpovědi nebo chyba.
     * Vedlejší účinky: používá síť a cache prostřednictvím služby.
     */
    #[NoAdminRequired]
    #[UserRateLimit(limit: 45, period: 60)]
    public function forecast(float $lat, float $lon, string $timezone = 'auto'): DataResponse {
        try {
            return new DataResponse($this->oWeather->forecast($lat, $lon, $timezone));
        } catch (\Throwable $oError) {
            return $this->providerError($oError);
        }
    }

    /**
     * Vrátí dostupná metadata radaru.
     * Vstupy: žádné.
     * Výstup: DataResponse s přehledem radarových snímků nebo chyba.
     * Vedlejší účinky: může načíst data poskytovatele a uložit cache.
     */
    #[NoAdminRequired]
    #[UserRateLimit(limit: 30, period: 60)]
    public function radar(): DataResponse {
        try {
            return new DataResponse($this->oWeather->radarFrames());
        } catch (\Throwable $oError) {
            return $this->providerError($oError);
        }
    }

    /**
     * Vrátí PNG dlaždici povoleného radarového snímku.
     * Vstupy: $time, $z, $x, $y — čas snímku a indexy z/x/y.
     * Výstup: RadarTileResponse nebo chybová odpověď.
     * Vedlejší účinky: může stáhnout dlaždici, uložit ji a zapsat technické hlášení.
     */
    #[NoAdminRequired]
    #[NoCSRFRequired]
    #[UserRateLimit(limit: 360, period: 60)]
    public function radarTile(int $time, int $z, int $x, int $y): RadarTileResponse|DataResponse {
        try { return new RadarTileResponse($this->oWeather->radarTile($time, $z, $x, $y)); }
        catch (\InvalidArgumentException $oError) { return new DataResponse(['error' => $oError->getMessage()], 400); }
        catch (\RuntimeException $oError) {
            if ($oError->getCode() === 429) {
                $oResponse = new DataResponse(['error' => $oError->getMessage()], 429);
                $oResponse->addHeader('Retry-After', '180');
                return $oResponse;
            }
            $this->oLogger->warning('Weather radar tile could not be loaded.', ['exception' => $oError, 'z' => $z, 'x' => $x, 'y' => $y]);
            return new DataResponse(['error' => 'Radar tile is temporarily unavailable'], 502);
        }
        catch (\Throwable $oError) {
            $this->oLogger->warning('Weather radar tile could not be loaded.', ['exception' => $oError, 'z' => $z, 'x' => $x, 'y' => $y]);
            return new DataResponse(['error' => 'Radar tile is temporarily unavailable'], 502);
        }
    }

    /**
     * Vrátí mřížku vrstev větru a bouřek.
     * Vstupy: $lat, $lon, $radius — střed lat/lon a poloměr v km.
     * Výstup: DataResponse s časy a vzorky nebo chyba.
     * Vedlejší účinky: může volat poskytovatele a doplnit cache.
     */
    #[NoAdminRequired]
    #[UserRateLimit(limit: 20, period: 60)]
    public function mapField(float $lat = 49.0, float $lon = 15.0, int $radius = 200): DataResponse {
        try {
            return new DataResponse($this->oWeather->mapField($lat, $lon, $radius));
        } catch (\Throwable $oError) {
            return $this->providerError($oError);
        }
    }

    /**
     * Vrátí vzorky teploty, tlaku a pole hladiny 850 hPa.
     * Vstupy: $lat, $lon, $radius — střed lat/lon a poloměr v km.
     * Výstup: DataResponse s časy a vzorky nebo chyba.
     * Vedlejší účinky: může volat poskytovatele a doplnit cache.
     */
    #[NoAdminRequired]
    #[UserRateLimit(limit: 20, period: 60)]
    public function synopticField(float $lat = 49.0, float $lon = 15.0, int $radius = 200): DataResponse {
        try {
            return new DataResponse($this->oWeather->mapField($lat, $lon, $radius, true));
        } catch (\Throwable $oError) {
            return $this->providerError($oError);
        }
    }

    /**
     * Vrátí vzorky modelu ČHMÚ ALADIN.
     * Vstupy: $lat, $lon, $radius — střed lat/lon a poloměr v km.
     * Výstup: DataResponse s časy, vzorky nebo stavem nedostupnosti.
     * Vedlejší účinky: může volat poskytovatele a doplnit cache.
     */
    #[NoAdminRequired]
    #[UserRateLimit(limit: 20, period: 60)]
    public function aladinField(float $lat = 49.0, float $lon = 15.0, int $radius = 80): DataResponse {
        try {
            $aField = $this->oWeather->aladinField($lat, $lon, $radius);
            if (isset($aField['retryAfter'])) {
                $nStatus = $aField['reason'] === 'rate-limit' ? 429 : 503;
                return new DataResponse($aField, $nStatus, ['Retry-After' => (string)$aField['retryAfter'], 'Cache-Control' => 'no-store']);
            }
            return new DataResponse($aField);
        } catch (\InvalidArgumentException $oError) {
            return new DataResponse(['error' => $oError->getMessage()], 400);
        } catch (\Throwable $oError) {
            $this->oLogger->warning('ALADIN forecast field could not be loaded.', ['type' => $oError::class, 'code' => $oError->getCode()]);
            return new DataResponse(['error' => 'ALADIN forecast is temporarily unavailable for this area.'], 503);
        }
    }

    /**
     * Vyhledá názvy míst.
     * Vstupy: $q, $lang — dotaz q a jazyk lang.
     * Výstup: DataResponse s místy a souřadnicemi nebo chyba.
     * Vedlejší účinky: může volat geokódování a doplnit cache.
     */
    #[NoAdminRequired]
    #[UserRateLimit(limit: 60, period: 60)]
    public function geocode(string $q = '', string $lang = 'en'): DataResponse {
        try {
            return new DataResponse(['results' => $this->oWeather->geocode($q, 8, $lang)]);
        } catch (\Throwable $oError) {
            return $this->providerError($oError);
        }
    }

    /**
     * Najde popis zadané polohy.
     * Vstupy: $lat, $lon — lat a lon ve stupních.
     * Výstup: DataResponse s popisem místa nebo chyba.
     * Vedlejší účinky: může volat reverzní geokódování a doplnit cache.
     */
    #[NoAdminRequired]
    #[UserRateLimit(limit: 30, period: 60)]
    public function reverse(float $lat, float $lon): DataResponse {
        try { return new DataResponse($this->oWeather->reverseGeocode($lat, $lon)); }
        catch (\Throwable $oError) { return $this->providerError($oError); }
    }

    /**
     * Převede technickou výjimku na chybovou odpověď API.
     * Vstupy: $oError — původní výjimka.
     * Výstup: lokalizovaná DataResponse 400, 429, 502 nebo 503.
     * Vedlejší účinky: může zaprotokolovat typ chyby a její kód bez interní URL.
     */
    private function providerError(\Throwable $oError): DataResponse {
        if ($oError instanceof \InvalidArgumentException) {
            return new DataResponse(['error' => $this->oL10n->t('Invalid weather request.')], 400);
        }
        if ($oError instanceof ForecastBackoff) {
            $nStatus = $oError->getCode();
            $sMessage = $nStatus === 429
                ? $this->oL10n->t('Too many weather requests.')
                : $this->oL10n->t('Weather data is temporarily unavailable.');
            return new DataResponse(
                ['error' => $sMessage, 'reason' => $nStatus === 429 ? 'rate-limit' : 'unavailable'],
                $nStatus,
                ['Retry-After' => (string)$oError->nRetryAfter, 'Cache-Control' => 'no-store'],
            );
        }
        if ($oError->getCode() === 429) {
            return new DataResponse(['error' => $this->oL10n->t('Too many weather requests.')], 429, ['Retry-After' => '1']);
        }
        $this->oLogger->warning('Weather provider request failed.', ['type' => $oError::class, 'code' => $oError->getCode()]);
        return new DataResponse(['error' => $this->oL10n->t('Weather data is temporarily unavailable.')], 502);
    }
}
