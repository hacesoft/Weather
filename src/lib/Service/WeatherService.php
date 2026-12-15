<?php
// 2026-12-14 / 1.2.5: Výpadky spojení, záložní mapová pole a geografický filtr ALADIN.
// 2026-12-12 / 1.2.1: Sdílená prodleva také při dočasné nedostupnosti Open-Meteo.
// 2026-12-11 / 1.1.9: Sdílená prodleva předpovědí, ověření mřížek a volitelný reverzní geokodér.
// 2026-12-11 / 1.1.7: Sdílená prodleva ALADIN po omezení poskytovatelem.

// Meteorologičtí poskytovatelé, geokódování a cache.
// Typové předpony: s = řetězec, n = číslo, b = bool, a = pole, o = objekt.
// 2026-12-11 / 1.1.1: Sjednocení typových předpon a českého popisu smluv funkcí.

declare(strict_types=1);

namespace OCA\HcWeather\Service;

use OCA\HcWeather\AppInfo\Application;
use OCP\Http\Client\IClientService;
use OCP\ICache;
use OCP\ICacheFactory;
use OCP\IConfig;
use OCP\Lock\ILockingProvider;
use OCP\Lock\LockedException;
use RuntimeException;

class WeatherService {
    private const FORECAST_BACKOFF = 'aladin_provider_retry_at'; // Zachová probíhající prodlevu z verze 1.1.7.
    private const FORECAST_UNAVAILABLE = 'forecast_provider_unavailable_until';
    private const ALADIN_LOCK = Application::APP_ID . '/aladin-provider';
    private ICache $oCache;
    private readonly bool $bSharedCache;

    /**
     * Připraví klienta, cache a zámky služby.
     * Vstupy: $oClientService, $oCacheFactory, $oLockingProvider, $oConfig — HTTP klient, továrna cache, zámky a konfigurace Nextcloudu.
     * Výstup: instance služby.
     * Vedlejší účinky: inicializuje distribuovanou cache.
     */
    public function __construct(
        private IClientService $oClientService,
        ICacheFactory $oCacheFactory,
        private readonly ILockingProvider $oLockingProvider,
        private readonly IConfig $oConfig,
    ) {
        $this->oCache = $oCacheFactory->createDistributed(Application::APP_ID);
        $this->bSharedCache = $oCacheFactory->isAvailable();
    }

    /**
     * Načte desetidenní předpověď pro jeden bod.
     * Vstupy: $nLat, $nLon, $sTimezone — šířka, délka a časová zóna.
     * Výstup: pole current/hourly/daily s metadaty cache.
     * Vedlejší účinky: čte data Open-Meteo a mění cache.
     */
    public function forecast(float $nLat, float $nLon, string $sTimezone = 'auto'): array {
        self::validateCoordinates($nLat, $nLon);
        $sTimezone = self::validateTimezone($sTimezone);
        $nLat = round($nLat, 4);
        $nLon = round($nLon, 4);
        $sKey = 'forecast:' . sha1(sprintf('%.4f|%.4f|%s', $nLat, $nLon, $sTimezone));
        $sCached = $this->oCache->get($sKey);
        if (is_string($sCached) && $sCached !== '') {
            $aDecoded = json_decode($sCached, true);
            if (is_array($aDecoded)) {
                $aDecoded['_cache'] = 'hit';
                return $aDecoded;
            }
        }

        $sQuery = http_build_query([
            'latitude' => $nLat,
            'longitude' => $nLon,
            'timezone' => $sTimezone,
            'forecast_days' => 10,
            'current' => implode(',', [
                'temperature_2m','apparent_temperature','relative_humidity_2m','precipitation',
                'rain','weather_code','cloud_cover','surface_pressure','wind_speed_10m',
                'wind_direction_10m','wind_gusts_10m','is_day',
            ]),
            'hourly' => implode(',', [
                'temperature_2m','apparent_temperature','precipitation_probability','precipitation',
                'rain','weather_code','cloud_cover','visibility','wind_speed_10m','wind_direction_10m',
                'wind_gusts_10m','surface_pressure','uv_index','cape',
            ]),
            'daily' => implode(',', [
                'weather_code','temperature_2m_max','temperature_2m_min','apparent_temperature_max',
                'apparent_temperature_min','sunrise','sunset','daylight_duration','sunshine_duration',
                'uv_index_max','precipitation_sum','precipitation_probability_max','wind_speed_10m_max',
                'wind_gusts_10m_max',
            ]),
        ]);

        $sUrl = 'https://api.open-meteo.com/v1/forecast?' . $sQuery;
        [$nStatus, $sBody] = $this->requestForecast($sUrl, 12, 1048576);
        if ($nStatus !== 200) {
            throw new RuntimeException('Weather provider returned an error.', $nStatus);
        }
        $aData = json_decode($sBody, true);
        if (!is_array($aData) || !isset($aData['current'], $aData['hourly'], $aData['daily'])) {
            throw new RuntimeException('Weather provider returned an invalid response.');
        }

        $aData['_provider'] = 'Open-Meteo';
        $aData['_cache'] = 'miss';
        $this->oCache->set($sKey, json_encode($aData, JSON_UNESCAPED_SLASHES), 600);
        return $aData;
    }

    /**
     * Získá dostupné snímky radaru a ověří jejich adresy.
     * Vstupy: žádné.
     * Výstup: host, snímky, čas generování a poskytovatel.
     * Vedlejší účinky: čte RainViewer a mění cache.
     */
    public function radarFrames(): array {
        $sKey = 'radar:frames';
        $sCached = $this->oCache->get($sKey);
        if (is_string($sCached) && $sCached !== '') {
            $aDecoded = json_decode($sCached, true);
            if (is_array($aDecoded)) { return $aDecoded; }
        }
        [$nStatus, $sBody] = $this->request('https://api.rainviewer.com/public/weather-maps.json', 10, 65536);
        if ($nStatus !== 200) {
            throw new RuntimeException('Radar provider returned an error.', $nStatus);
        }
        $aData = json_decode($sBody, true);
        $sHost = (string)($aData['host'] ?? '');
        $aParsedHost = parse_url($sHost);
        $sHostname = strtolower((string)($aParsedHost['host'] ?? ''));
        if (!is_array($aParsedHost) || ($aParsedHost['scheme'] ?? '') !== 'https'
            || ($sHostname !== 'rainviewer.com' && !str_ends_with($sHostname, '.rainviewer.com'))
            || isset($aParsedHost['user']) || isset($aParsedHost['pass']) || isset($aParsedHost['port'])
            || isset($aParsedHost['path']) || isset($aParsedHost['query']) || isset($aParsedHost['fragment'])) {
            throw new RuntimeException('Radar provider returned an invalid tile host.');
        }
        $aFrames = [];
        foreach ((array)($aData['radar']['past'] ?? []) as $aFrame) {
            if (!isset($aFrame['time'], $aFrame['path'])) { continue; }
            $sPath = (string)$aFrame['path'];
            if (!preg_match('~^/[a-zA-Z0-9/_-]+$~D', $sPath)) continue;
            if (count($aFrames) >= 30) { break; }
            $aFrames[] = ['time' => (int)$aFrame['time'], 'path' => $sPath];
        }
        if ($sHost === '' || $aFrames === []) {
            throw new RuntimeException('Radar provider returned no usable frames.');
        }
        $aOutput = ['host' => $sHost, 'frames' => $aFrames, 'generated' => (int)($aData['generated'] ?? time()), 'provider' => 'RainViewer'];
        $this->oCache->set($sKey, json_encode($aOutput, JSON_UNESCAPED_SLASHES), 240);
        return $aOutput;
    }

    /**
     * Vyhledá a načte konkrétní radarovou dlaždici.
     * Vstupy: $nTime, $nZoom, $nX, $nY — čas snímku a indexy zoom/x/y.
     * Výstup: bajty PNG nebo výjimka.
     * Vedlejší účinky: čte RainViewer, aktualizuje rozpočet, cache a případný odklad.
     */
    public function radarTile(int $nTime, int $nZoom, int $nX, int $nY): string {
        if ($nZoom < 1 || $nZoom > 7 || $nX < 0 || $nY < 0 || $nX >= 2 ** $nZoom || $nY >= 2 ** $nZoom) {
            throw new \InvalidArgumentException('Invalid radar tile coordinates');
        }
        $aMetadata = $this->radarFrames(); // Validates the HTTPS host and frame paths.
        $sPath = null;
        foreach ($aMetadata['frames'] as $aFrame) {
            if ($aFrame['time'] === $nTime) { $sPath = $aFrame['path']; break; }
        }
        if ($sPath === null) throw new \InvalidArgumentException('Radar frame is no longer available');
        $sKey = 'radar:tile-v2:' . sha1($sPath . '|' . $nZoom . '|' . $nX . '|' . $nY);
        $sCached = $this->oCache->get($sKey);
        if (is_string($sCached) && str_starts_with($sCached, "\x89PNG\r\n\x1a\n")) return $sCached;
        if ((int)$this->oCache->get('radar:provider-backoff') > time()) {
            throw new RuntimeException('Radar provider is temporarily rate limiting requests.', 429);
        }
        // Shared per NAS; cached tiles never count against the upstream request budget.
        $this->reserveRequest('radar:request-budget', 72, 60);
        $sUrl = $aMetadata['host'] . $sPath . '/256/' . $nZoom . '/' . $nX . '/' . $nY . '/2/1_1.png';
        [$nStatus, $sContent] = $this->request($sUrl, 8, 1048576);
        if ($nStatus === 429) {
            $this->oCache->set('radar:provider-backoff', (string)(time() + 180), 180);
            throw new RuntimeException('Radar provider is temporarily rate limiting requests.', 429);
        }
        $aDimensions = $nStatus === 200 && str_starts_with($sContent, "\x89PNG\r\n\x1a\n") ? @getimagesizefromstring($sContent) : false;
        if ($nStatus !== 200 || $aDimensions === false || $aDimensions[0] !== 256 || $aDimensions[1] !== 256
            || $aDimensions[2] !== IMAGETYPE_PNG) {
            throw new RuntimeException('Radar provider did not return a valid PNG tile');
        }
        $this->oCache->set($sKey, $sContent, 7200);
        return $sContent;
    }

    /**
     * Vzorkuje model na pravidelné mřížce mapy.
     * Vstupy: $nLat, $nLon, $nRadiusKm, $bSynoptic — střed, poloměr v km a volba synoptických veličin.
     * Výstup: pole bodů, časů, středu a zdroje.
     * Vedlejší účinky: čte Open-Meteo a mění oddělené cache.
     */
    public function mapField(float $nLat, float $nLon, int $nRadiusKm = 200, bool $bSynoptic = false): array {
        self::validateCoordinates($nLat, $nLon);
        $nLat = max(-80.0, min(80.0, $nLat));
        $nLon = max(-180.0, min(180.0, $nLon));
        $nRadiusKm = max(100, min(5000, $nRadiusKm));

        // The field is always centred on the user's active position. This makes the same
        // controls useful in Czechia, the USA, Australia, or anywhere else instead of
        // hard-coding a European overview. 63 points keep one multi-location API request.
        $nLatSpan = min(45.0, $nRadiusKm / 111.0);
        $nCosLat = max(0.20, cos(deg2rad($nLat)));
        $nLonSpan = min(100.0, $nRadiusKm / (111.0 * $nCosLat));
        $aPoints = [];
        for ($nRow = -3; $nRow <= 3; $nRow++) {
            for ($nColumn = -4; $nColumn <= 4; $nColumn++) {
                $nPointLat = max(-80.0, min(80.0, $nLat + ($nRow / 3.0) * $nLatSpan));
                $nPointLon = $nLon + ($nColumn / 4.0) * $nLonSpan;
                while ($nPointLon > 180.0) { $nPointLon -= 360.0; }
                while ($nPointLon < -180.0) { $nPointLon += 360.0; }
                $aPoints[] = ['lat' => round($nPointLat, 3), 'lon' => round($nPointLon, 3)];
            }
        }
        $nZoom = $nRadiusKm <= 250 ? 7 : ($nRadiusKm <= 800 ? 6 : ($nRadiusKm <= 2500 ? 5 : 4));
        $nCenterLat = $nLat;
        $nCenterLon = $nLon;

        $sKey = ($bSynoptic ? 'synoptic-field-v2:' : 'map-field-v5:') . sha1(sprintf('%.1f|%.1f|%d', $nLat, $nLon, $nRadiusKm));
        $aCached = $this->cachedField($sKey);
        if ($aCached !== null) {
            return $aCached;
        }

        $sLatitudes = implode(',', array_column($aPoints, 'lat'));
        $sLongitudes = implode(',', array_column($aPoints, 'lon'));
        $sQuery = http_build_query([
            'latitude' => $sLatitudes,
            'longitude' => $sLongitudes,
            'timezone' => 'UTC',
            'forecast_hours' => 30,
            'hourly' => $bSynoptic
                ? 'temperature_2m,pressure_msl,surface_pressure,temperature_850hPa,wind_speed_850hPa,wind_direction_850hPa'
                : implode(',', [
                'wind_speed_10m','wind_direction_10m','wind_speed_80m','wind_direction_80m',
                'wind_speed_120m','wind_direction_120m','wind_speed_180m','wind_direction_180m','wind_gusts_10m',
                'cape','precipitation_probability','precipitation','weather_code',
            ]),
        ]);
        // http_build_query escapes commas. Open-Meteo accepts them either way, but an unescaped
        // list keeps the request substantially shorter for the 63-point European grid.
        $sQuery = str_replace('%2C', ',', $sQuery);
        $sUrl = 'https://api.open-meteo.com/v1/forecast?' . $sQuery;

        try {
            [$nStatus, $sBody] = $this->requestForecast($sUrl, 18, 4194304);
        } catch (ForecastBackoff $oError) {
            return $this->cachedField($sKey, $oError) ?? throw $oError;
        }
        if ($nStatus !== 200) {
            throw new RuntimeException('Map weather provider returned an error.', $nStatus);
        }
        $aData = json_decode($sBody, true);
        if (!is_array($aData)) {
            throw new RuntimeException('Map weather provider returned an invalid response.');
        }
        // A single location is an object, multiple locations are a list. We always request multiple.
        $aRows = array_is_list($aData) ? $aData : [$aData];
        if (count($aRows) !== count($aPoints)) {
            throw new RuntimeException('Map weather provider returned an incomplete grid.');
        }
        $aOutputPoints = [];
        $aTimes = [];
        foreach ($aRows as $nIndex => $aRow) {
            $aHour = is_array($aRow) ? ($aRow['hourly'] ?? null) : null;
            $aRowTimes = is_array($aHour) ? ($aHour['time'] ?? null) : null;
            if (!is_array($aRowTimes) || $aRowTimes === [] || count($aRowTimes) > 30 || ($aTimes !== [] && $aRowTimes !== $aTimes)) {
                throw new RuntimeException('Map weather grid times do not match.');
            }
            $aTimes = $aRowTimes;
            if ($bSynoptic) {
                $aPoint = $aPoints[$nIndex];
                foreach ([
                    'temperature' => 'temperature_2m', 'pressure' => 'pressure_msl',
                    'surfacePressure' => 'surface_pressure', 'temperature850' => 'temperature_850hPa',
                    'speed850' => 'wind_speed_850hPa', 'direction850' => 'wind_direction_850hPa',
                ] as $sField => $sVariable) {
                    $aValues = $aHour[$sVariable] ?? [];
                    $aPoint[$sField] = is_array($aValues) && count($aValues) === count($aTimes) ? $aValues : [];
                }
                $aOutputPoints[] = $aPoint;
                continue;
            }
            $aFallback = $aPoints[$nIndex];
            $aOutputPoints[] = [
                'lat' => (float)($aRow['latitude'] ?? $aFallback['lat']),
                'lon' => (float)($aRow['longitude'] ?? $aFallback['lon']),
                'wind' => $aHour['wind_speed_10m'] ?? [],
                'direction' => $aHour['wind_direction_10m'] ?? [],
                'wind10' => $aHour['wind_speed_10m'] ?? [],
                'direction10' => $aHour['wind_direction_10m'] ?? [],
                'wind80' => $aHour['wind_speed_80m'] ?? [],
                'direction80' => $aHour['wind_direction_80m'] ?? [],
                'wind120' => $aHour['wind_speed_120m'] ?? [],
                'direction120' => $aHour['wind_direction_120m'] ?? [],
                'wind180' => $aHour['wind_speed_180m'] ?? [],
                'direction180' => $aHour['wind_direction_180m'] ?? [],
                'gust' => $aHour['wind_gusts_10m'] ?? [],
                'cape' => $aHour['cape'] ?? [],
                'probability' => $aHour['precipitation_probability'] ?? [],
                'precipitation' => $aHour['precipitation'] ?? [],
                'code' => $aHour['weather_code'] ?? [],
            ];
        }
        if ($aOutputPoints === [] || $aTimes === [] || ($bSynoptic && count($aOutputPoints) !== count($aPoints))) {
            throw new RuntimeException('Map weather provider returned no usable grid data.');
        }

        $aOutput = [
            'radiusKm' => $nRadiusKm,
            'center' => ['lat' => $nCenterLat, 'lon' => $nCenterLon, 'zoom' => $nZoom],
            'times' => $aTimes,
            'points' => $aOutputPoints,
            'provider' => 'Open-Meteo',
        ];
        $this->oCache->set($sKey, json_encode(['expires' => time() + 3600, 'freshUntil' => time() + 900, 'field' => $aOutput], JSON_UNESCAPED_SLASHES), 3600);
        return $aOutput;
    }

    /**
     * Rozpozná platný signál služby o poloze mimo pokrytí.
     * Vstupy: $nStatus, $sBody — HTTP stav a text odpovědi.
     * Výstup: boolean.
     * Vedlejší účinky: bez zápisu.
     */
    private function isAladinNoDataResponse(int $nStatus, string $sBody): bool {
        if ($nStatus !== 400) { return false; }
        $aBody = json_decode($sBody, true);
        return is_array($aBody)
            && ($aBody['error'] ?? null) === true
            && ($aBody['reason'] ?? null) === 'No data is available for this location';
    }

    /**
     * Uloží přechodnou informaci o nedostupnosti ALADIN.
     * Vstupy: $sKey — klíč cache modelového pole, null pro vzdálenou oblast bez zápisu.
     * Výstup: pole s available=false a identitou zdroje.
     * Vedlejší účinky: zapisuje krátkodobou cache.
     */
    private function cacheAladinNoData(?string $sKey): array {
        $aResult = [
            'available' => false,
            'reason' => 'no-data',
            'times' => [],
            'points' => [],
            'provider' => 'CHMI ALADIN via Open-Meteo',
            'model' => 'chmi_aladin_seamless',
        ];
        if ($sKey !== null) {
            $this->oCache->set($sKey, json_encode(['expires' => time() + 3600, 'freshUntil' => time() + 300, 'field' => $aResult]), 300);
        }
        return $aResult;
    }

    /**
     * Vzorkuje model ČHMÚ ALADIN pro zadanou oblast.
     * Vstupy: $nLat, $nLon, $nRadiusKm — střed a poloměr v km.
     * Výstup: modelové pole nebo informace o nedostupnosti.
     * Vedlejší účinky: čte Open-Meteo a mění cache.
     */
    public function aladinField(float $nLat, float $nLon, int $nRadiusKm): array {
        if (!is_finite($nLat) || !is_finite($nLon) || abs($nLat) > 80 || abs($nLon) > 180
            || !in_array($nRadiusKm, [20, 40, 80, 160, 320, 640], true)) {
            throw new \InvalidArgumentException('Invalid ALADIN map area.');
        }
        // Široká obálka Evropy s rezervou. Při průniku rozhoduje model, ne střed mapy.
        $nLatSpan = $nRadiusKm / 111.0;
        $nLonSpan = $nLatSpan / max(.25, cos(deg2rad($nLat)));
        if ($nLat + $nLatSpan < 30 || $nLat - $nLatSpan > 72
            || $nLon + $nLonSpan < -20 || $nLon - $nLonSpan > 50) {
            return $this->cacheAladinNoData(null);
        }
        $sKey = 'aladin-field-v2:' . sha1(sprintf('%.4f|%.4f|%d', $nLat, $nLon, $nRadiusKm));
        $aCached = $this->cachedField($sKey);
        if ($aCached !== null) {
            return $aCached;
        }
        $aBackoff = $this->aladinProviderBackoff($sKey);
        if ($aBackoff !== null) {
            return $aBackoff;
        }
        try {
            $this->oLockingProvider->acquireLock(self::ALADIN_LOCK, ILockingProvider::LOCK_EXCLUSIVE);
        } catch (LockedException) {
            return ['available' => false, 'reason' => 'busy', 'retryAfter' => 3];
        }
        try {
            return $this->cachedField($sKey) ?? $this->aladinProviderBackoff($sKey)
                ?? $this->requestAladinField($sKey, $nLat, $nLon, $nRadiusKm);
        } finally {
            $this->oLockingProvider->releaseLock(self::ALADIN_LOCK, ILockingProvider::LOCK_EXCLUSIVE);
        }
    }

    /**
     * Přečte přesný výřez. Starší data připustí jen při nedostupnosti služby.
     * Vstupy: $sKey — klíč pole, $oBackoff — případná prodleva poskytovatele.
     * Výstup: pole nebo null. Vedlejší účinky: čtení cache bez prodloužení platnosti.
     */
    private function cachedField(string $sKey, ?ForecastBackoff $oBackoff = null): ?array {
        $sCached = $this->oCache->get($sKey);
        $aCached = is_string($sCached) ? json_decode($sCached, true) : null;
        $aField = $aCached['field'] ?? null;
        if (!is_array($aField) || ($aCached['expires'] ?? 0) <= time()) {
            return null;
        }
        if (($aCached['freshUntil'] ?? 0) > time()) {
            return $aField;
        }
        if ($oBackoff?->getCode() !== 503 || empty($aField['points'])) {
            return null;
        }
        return $aField + ['stale' => true, 'refreshAfter' => min($oBackoff->nRetryAfter, max(1, $aCached['expires'] - time()))];
    }

    /**
     * Vybere záložní pole nebo odpověď o prodlevě.
     * Vstupy: $sKey — klíč výřezu. Výstup: pole nebo null bez prodlevy.
     * Vedlejší účinky: čtení konfigurace a cache.
     */
    private function aladinProviderBackoff(string $sKey): ?array {
        $oBackoff = $this->forecastBackoff();
        return $oBackoff ? ($this->cachedField($sKey, $oBackoff) ?? $this->aladinBackoffResponse($oBackoff)) : null;
    }

    /**
     * Převede prodlevu do formátu API vrstvy ALADIN.
     * Vstupy: $oBackoff — stav a zbývající sekundy. Výstup: pole pro HTTP odpověď.
     * Vedlejší účinky: žádné.
     */
    private function aladinBackoffResponse(ForecastBackoff $oBackoff): array {
        return [
            'available' => false,
            'reason' => $oBackoff->getCode() === 429 ? 'rate-limit' : 'unavailable',
            'retryAfter' => $oBackoff->nRetryAfter,
        ];
    }

    /**
     * Zjistí platnou prodlevu předpovědního endpointu. Omezení má přednost před nedostupností.
     * Vstupy: žádné. Výstup: stav prodlevy nebo null. Vedlejší účinky: čte konfiguraci.
     */
    private function forecastBackoff(): ?ForecastBackoff {
        $nNow = time();
        foreach ([429 => self::FORECAST_BACKOFF, 503 => self::FORECAST_UNAVAILABLE] as $nStatus => $sKey) {
            $nRemaining = (int)$this->oConfig->getAppValue(Application::APP_ID, $sKey, '0') - $nNow;
            if ($nRemaining > 0) {
                return new ForecastBackoff($nRemaining, $nStatus);
            }
        }
        return null;
    }

    /**
     * Stáhne předpověď, pokud neplatí omezení stejného endpointu pro celou instanci.
     * Vstupy: $sUrl, $nTimeout, $nLimit — URL předpovědi, časový limit a velikostní limit.
     * Výstup: HTTP stav a tělo. Vedlejší účinky: síťový požadavek a uložení Retry-After při HTTP 429 nebo 503.
     */
    private function requestForecast(string $sUrl, int $nTimeout, int $nLimit): array {
        $oBackoff = $this->forecastBackoff();
        if ($oBackoff !== null) {
            throw $oBackoff;
        }
        try {
            [$nStatus, $sBody, $sRetryAfter] = $this->request($sUrl, $nTimeout, $nLimit);
        } catch (\GuzzleHttp\Exception\ConnectException | ForecastTransportException $oError) {
            // Stejná prodleva jako u HTTP 503. Technické detaily neposíláme do klienta.
            [$nStatus, $sBody, $sRetryAfter] = [503, '', '60'];
        }
        if ($nStatus !== 429 && $nStatus !== 503) {
            return [$nStatus, $sBody];
        }

        $nNow = time();
        $sRetryAfter = trim($sRetryAfter);
        if (ctype_digit($sRetryAfter)) {
            $nDelay = (int)$sRetryAfter;
        } else {
            $oRetryAt = \DateTimeImmutable::createFromFormat(\DateTimeInterface::RFC7231, $sRetryAfter, new \DateTimeZone('GMT'));
            $nDelay = $oRetryAt ? $oRetryAt->getTimestamp() - $nNow : ($nStatus === 503 ? 60 : 300);
        }
        $sKey = $nStatus === 429 ? self::FORECAST_BACKOFF : self::FORECAST_UNAVAILABLE;
        $nRetryAt = max(
            (int)$this->oConfig->getAppValue(Application::APP_ID, $sKey, '0'),
            $nNow + min(PHP_INT_MAX - $nNow, max(1, $nDelay)),
        );
        $this->oConfig->setAppValue(Application::APP_ID, $sKey, (string)$nRetryAt);
        throw new ForecastBackoff($nRetryAt - $nNow, $nStatus);
    }

    /**
     * Stáhne pole ALADIN a uloží výsledek nebo prodlevu po odpovědi 429 nebo 503.
     * Vstupy: $sKey — klíč výřezu, $nLat, $nLon, $nRadiusKm — střed a poloměr.
     * Výstup: vzorky nebo stav nedostupnosti. Vedlejší účinky: síťový požadavek a zápis cache či konfigurace.
     */
    private function requestAladinField(string $sKey, float $nLat, float $nLon, int $nRadiusKm): array {
        $nLatSpan = min(30.0, $nRadiusKm / 111.0);
        $nLonSpan = min(65.0, $nRadiusKm / (111.0 * max(.25, cos(deg2rad($nLat)))));
        $aPoints = [];
        for ($nY = -4; $nY <= 4; $nY++) {
            for ($nX = -5; $nX <= 5; $nX++) {
                $nPointLat = max(-80.0, min(80.0, $nLat + $nY * $nLatSpan / 4));
                $nPointLon = $nLon + $nX * $nLonSpan / 5;
                while ($nPointLon > 180.0) { $nPointLon -= 360.0; }
                while ($nPointLon < -180.0) { $nPointLon += 360.0; }
                $aPoints[] = ['lat' => round($nPointLat, 4), 'lon' => round($nPointLon, 4)];
            }
        }
        $sQuery = http_build_query([
            'latitude' => implode(',', array_column($aPoints, 'lat')),
            'longitude' => implode(',', array_column($aPoints, 'lon')),
            'hourly' => 'precipitation,temperature_2m',
            'models' => 'chmi_aladin_seamless',
            'timezone' => 'UTC',
            'forecast_hours' => 48,
        ]);
        $sUrl = 'https://api.open-meteo.com/v1/forecast?' . str_replace('%2C', ',', $sQuery);
        try {
            [$nStatus, $sBody] = $this->requestForecast($sUrl, 20, 4194304);
        } catch (ForecastBackoff $oError) {
            return $this->cachedField($sKey, $oError) ?? $this->aladinBackoffResponse($oError);
        }
        if ($this->isAladinNoDataResponse($nStatus, $sBody)) {
            return $this->cacheAladinNoData($sKey);
        }
        if ($nStatus !== 200) {
            throw new RuntimeException('ALADIN provider returned an error.', $nStatus);
        }
        $aData = json_decode($sBody, true);
        $aRows = is_array($aData) ? (array_is_list($aData) ? $aData : [$aData]) : [];
        if (count($aRows) !== count($aPoints)) {
            throw new RuntimeException('ALADIN provider returned an incomplete field.');
        }
        $aTimes = [];
        $aSampled = [];
        $nNonNull = 0;
        foreach ($aRows as $nIndex => $aRow) {
            $aHourly = is_array($aRow) ? ($aRow['hourly'] ?? null) : null;
            if (!is_array($aHourly) || !is_array($aHourly['time'] ?? null)) { continue; }
            if ($aTimes === []) { $aTimes = $aHourly['time']; }
            if ($aHourly['time'] !== $aTimes) { continue; }
            $aRain = is_array($aHourly['precipitation'] ?? null) ? $aHourly['precipitation'] : [];
            $aTemperature = is_array($aHourly['temperature_2m'] ?? null) ? $aHourly['temperature_2m'] : [];
            if (count($aRain) !== count($aTimes) || count($aTemperature) !== count($aTimes)) { continue; }
            foreach ($aRain as $nValue) { if (is_numeric($nValue) && is_finite((float)$nValue)) { $nNonNull++; break; } }
            $aSampled[] = [
                // Requested positions remain a regular grid; returned model coordinates may be snapped.
                'lat' => $aPoints[$nIndex]['lat'],
                'lon' => $aPoints[$nIndex]['lon'],
                'precipitation' => $aRain,
                'temperature' => $aTemperature,
            ];
        }
        if ($aTimes === [] || $nNonNull === 0) {
            return $this->cacheAladinNoData($sKey);
        }
        $aOutput = [
            'times' => $aTimes,
            'points' => $aSampled,
            'sampleSpacingKm' => round($nRadiusKm / 4, 1),
            'provider' => 'CHMI ALADIN via Open-Meteo',
            'model' => 'chmi_aladin_seamless',
        ];
        $this->oCache->set($sKey, json_encode(['expires' => time() + 3600, 'freshUntil' => time() + 1200, 'field' => $aOutput], JSON_UNESCAPED_SLASHES), 3600);
        return $aOutput;
    }

    /**
     * Vyhledá místa podle názvu.
     * Vstupy: $sQuery, $nCount, $sLanguage — dotaz, limit výsledků a jazyk.
     * Výstup: pole kandidátů s názvem, souřadnicemi a zónou.
     * Vedlejší účinky: čte geokódování Open-Meteo a mění cache.
     */
    public function geocode(string $sQuery, int $nCount = 8, string $sLanguage = 'en'): array {
        $sQuery = trim($sQuery);
        if (strlen($sQuery) > 480 || !mb_check_encoding($sQuery, 'UTF-8')) {
            throw new \InvalidArgumentException('Invalid place name.');
        }
        if (mb_strlen($sQuery) < 2) {
            return [];
        }
        $nCount = max(1, min(10, $nCount));
        $sLanguage = strtolower(substr(trim($sLanguage), 0, 2));
        $sLanguage = in_array($sLanguage, ['en','cs','sk','de','pl','fr','es','it','nl','pt','uk'], true) ? $sLanguage : 'en';
        $sKey = 'geocode:' . sha1(mb_strtolower($sQuery) . '|' . $nCount . '|' . $sLanguage);
        $sCached = $this->oCache->get($sKey);
        if (is_string($sCached) && $sCached !== '') {
            $aDecoded = json_decode($sCached, true);
            if (is_array($aDecoded)) {
                return $aDecoded;
            }
        }

        $sUrl = 'https://geocoding-api.open-meteo.com/v1/search?' . http_build_query([
            'name' => $sQuery,
            'count' => $nCount,
            'language' => $sLanguage,
            'format' => 'json',
        ]);
        [$nStatus, $sBody] = $this->request($sUrl, 10, 262144);
        if ($nStatus !== 200) {
            throw new RuntimeException('Geocoding provider returned an error.', $nStatus);
        }
        $aData = json_decode($sBody, true);
        $aResults = [];
        foreach (array_slice((array)($aData['results'] ?? []), 0, $nCount) as $aRow) {
            if (!isset($aRow['latitude'], $aRow['longitude'])) {
                continue;
            }
            $aParts = array_values(array_filter([
                $aRow['name'] ?? '', $aRow['admin1'] ?? '', $aRow['country'] ?? '',
            ], /** Vstup: část názvu místa. Výstup: zda zůstane v popisu. Vedlejší účinky: žádné. */
                static fn($sPart): bool => trim((string)$sPart) !== ''));
            $aResults[] = [
                'id' => (string)($aRow['id'] ?? sha1(json_encode($aRow))),
                'name' => (string)($aRow['name'] ?? $sQuery),
                'label' => implode(', ', array_unique($aParts)),
                'latitude' => (float)$aRow['latitude'],
                'longitude' => (float)$aRow['longitude'],
                'timezone' => (string)($aRow['timezone'] ?? 'auto'),
                'countryCode' => (string)($aRow['country_code'] ?? ''),
            ];
        }
        $this->oCache->set($sKey, json_encode($aResults, JSON_UNESCAPED_UNICODE), 86400);
        return $aResults;
    }

    /**
     * Vyhledá název a popis bodu.
     * Vstupy: $nLat, $nLon — šířka a délka.
     * Výstup: pole s popisem, jménem a souřadnicemi nebo prázdný výsledek.
     * Vedlejší účinky: s povoleným poskytovatelem čte jeho API, mění cache a společný limit.
     */
    public function reverseGeocode(float $nLat, float $nLon): array {
        self::validateCoordinates($nLat, $nLon);
        $sBaseUrl = rtrim(trim($this->oConfig->getAppValue(Application::APP_ID, 'reverse_geocoder_base_url', '')), '/');
        if ($sBaseUrl === '') {
            return [];
        }
        $aUrl = parse_url($sBaseUrl);
        if (!is_array($aUrl) || ($aUrl['scheme'] ?? '') !== 'https' || !isset($aUrl['host'])
            || isset($aUrl['user']) || isset($aUrl['pass']) || isset($aUrl['query']) || isset($aUrl['fragment'])
            || filter_var($sBaseUrl, FILTER_VALIDATE_URL) === false
            || strtolower(rtrim($aUrl['host'], '.')) === 'nominatim.openstreetmap.org') {
            throw new \InvalidArgumentException('Invalid reverse geocoding service configuration.');
        }
        $sKey = 'reverse:v2:' . sha1($sBaseUrl . '|' . sprintf('%.5f|%.5f', $nLat, $nLon));
        $sCached = $this->oCache->get($sKey);
        if (is_string($sCached) && $sCached !== '') {
            $aDecoded = json_decode($sCached, true);
            if (is_array($aDecoded)) { return $aDecoded; }
        }
        $sUrl = $sBaseUrl . '/reverse?' . http_build_query([
            'format' => 'jsonv2', 'lat' => $nLat, 'lon' => $nLon, 'zoom' => 12, 'addressdetails' => 1,
        ]);
        $this->reserveRequest('reverse:request-budget', 1, 1);
        [$nStatus, $sBody] = $this->request($sUrl, 10, 262144);
        if ($nStatus !== 200) {
            throw new RuntimeException('Reverse geocoding provider returned an error.', $nStatus);
        }
        $aData = json_decode($sBody, true);
        if (!is_array($aData)) { return []; }
        $aAddress = is_array($aData['address'] ?? null) ? $aData['address'] : [];
        $sName = (string)($aAddress['city'] ?? $aAddress['town'] ?? $aAddress['village'] ?? $aAddress['municipality'] ?? $aData['name'] ?? '');
        $sLabel = (string)($aData['display_name'] ?? $sName);
        $aOutput = ['name' => $sName, 'label' => $sLabel, 'latitude' => $nLat, 'longitude' => $nLon];
        $this->oCache->set($sKey, json_encode($aOutput, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), 86400);
        return $aOutput;
    }

    /**
     * Zkontroluje rozsah souřadnic.
     * Vstupy: $nLat, $nLon — šířka a délka jako čísla.
     * Výstup: void nebo výjimka InvalidArgumentException.
     * Vedlejší účinky: bez zápisu.
     */
    public static function validateCoordinates(float $nLat, float $nLon): void {
        if (!is_finite($nLat) || !is_finite($nLon) || abs($nLat) > 90 || abs($nLon) > 180) {
            throw new \InvalidArgumentException('Invalid coordinates.');
        }
    }

    /**
     * Normalizuje a ověří časovou zónu.
     * Vstupy: $sTimezone — název zóny IANA nebo auto.
     * Výstup: ověřený řetězec nebo výjimka.
     * Vedlejší účinky: bez zápisu.
     */
    public static function validateTimezone(string $sTimezone): string {
        $sTimezone = trim($sTimezone) ?: 'auto';
        if (strlen($sTimezone) > 100) {
            throw new \InvalidArgumentException('Invalid time zone.');
        }
        if ($sTimezone !== 'auto' && !in_array($sTimezone, \DateTimeZone::listIdentifiers(\DateTimeZone::ALL_WITH_BC), true)) {
            throw new \InvalidArgumentException('Invalid time zone.');
        }
        return $sTimezone;
    }

    /**
     * Rezervuje jedno volání poskytovatele v časovém okně.
     * Vstupy: $sKey, $nLimit, $nPeriod — klíč, limit a délka okna v sekundách.
     * Výstup: void nebo výjimka 429.
     * Vedlejší účinky: zapisuje čítač pod zámkem do cache nebo konfigurace.
     */
    private function reserveRequest(string $sKey, int $nLimit, int $nPeriod): void {
        $sLock = Application::APP_ID . '/' . $sKey;
        try {
            $this->oLockingProvider->acquireLock($sLock, ILockingProvider::LOCK_EXCLUSIVE);
        } catch (LockedException $oError) {
            throw new RuntimeException('Weather request budget is busy.', 429, $oError);
        }
        try {
            $nNow = microtime(true);
            $sBudgetKey = $sKey . ':v2';
            $sStored = $this->bSharedCache
                ? (string)$this->oCache->get($sBudgetKey)
                : $this->oConfig->getAppValue(Application::APP_ID, $sBudgetKey);
            $aBudget = (array)json_decode($sStored, true);
            if (($aBudget['until'] ?? 0) <= $nNow) {
                $aBudget = ['until' => $nNow + $nPeriod, 'used' => 0];
            }
            if ($aBudget['used'] >= $nLimit) {
                throw new RuntimeException('Weather request budget exhausted.', 429);
            }
            $aBudget['used']++;
            $sEncoded = json_encode($aBudget, JSON_THROW_ON_ERROR);
            if ($this->bSharedCache) {
                if (!$this->oCache->set($sBudgetKey, $sEncoded, $nPeriod + 5)) {
                    throw new RuntimeException('Weather request budget is unavailable.', 429);
                }
            } else {
                $this->oConfig->setAppValue(Application::APP_ID, $sBudgetKey, $sEncoded);
            }
        } finally {
            $this->oLockingProvider->releaseLock($sLock, ILockingProvider::LOCK_EXCLUSIVE);
        }
    }

    /**
     * Stáhne odpověď poskytovatele s omezením počtu bajtů a času.
     * Vstupy: $sUrl, $nTimeout, $nLimit — pevně sestavená URL, časový limit v sekundách a velikostní limit v bajtech.
     * Výstup: HTTP stav, tělo a hodnota Retry-After nebo výjimka.
     * Vedlejší účinky: otevře a uzavře síťový stream.
     */
    private function request(string $sUrl, int $nTimeout, int $nLimit): array {
        $oResponse = $this->oClientService->newClient()->get($sUrl, [
            'timeout' => $nTimeout,
            'connect_timeout' => min(5, $nTimeout),
            'allow_redirects' => false,
            'http_errors' => false,
            'stream' => true,
            'read_timeout' => min(5, $nTimeout),
            'headers' => ['User-Agent' => 'HaCeSOFT-Nextcloud-Weather (https://github.com/hacesoft/Weather)'],
        ]);
        $nStatus = $oResponse->getStatusCode();
        $sRetryAfter = $oResponse->getHeader('Retry-After');
        $oBody = $oResponse->getBody();
        if ($nStatus === 429 || $nStatus === 503) {
            if (is_resource($oBody)) {
                fclose($oBody);
            }
            return [$nStatus, '', $sRetryAfter];
        }
        if (is_resource($oBody)) {
            try {
                if ((int)$oResponse->getHeader('Content-Length') > $nLimit) {
                    throw new RuntimeException('Weather provider response is too large.');
                }
                // Omezíme celkový čas i při pomalém přísunu po malých blocích.
                $nDeadline = microtime(true) + $nTimeout;
                $sBody = '';
                while (!feof($oBody) && strlen($sBody) <= $nLimit) {
                    $sChunk = fread($oBody, min(16384, $nLimit + 1 - strlen($sBody)));
                    if ($sChunk === false || microtime(true) > $nDeadline ||
                        ($sChunk === '' && !feof($oBody))) {
                        throw new ForecastTransportException('Weather provider stream could not be read.');
                    }
                    $sBody .= $sChunk;
                }
            } finally {
                fclose($oBody);
            }
        } else {
            if (!is_string($oBody)) {
                throw new RuntimeException('Invalid weather provider response.');
            }
            $sBody = $oBody;
        }
        if (strlen($sBody) > $nLimit) {
            throw new RuntimeException('Weather provider response is too large.');
        }
        return [$nStatus, $sBody, $sRetryAfter];
    }
}
