<?php
// 2026-12-16 / 1.2.6: Přepínání podkladů, letecká mapa s popisky a digitální přiblížení.
// 2026-12-11 / 1.1.6: Obnovení osobních voleb zobrazení a mapy.

// 2026-12-11 / 1.1.4: Osobní viditelnost a pozice paletek mapy.
// Čtení a validovaný zápis uživatelských a správních předvoleb.
// Typové předpony: s = řetězec, n = číslo, b = bool, a = pole, o = objekt.
// 2026-12-11 / 1.1.1: Sjednocení typových předpon a českého popisu smluv funkcí.

declare(strict_types=1);

namespace OCA\HcWeather\Controller;

use OCA\HcWeather\AppInfo\Application;
use OCA\HcWeather\Service\WeatherService;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\DataResponse;
use OCP\IConfig;
use OCP\IGroupManager;
use OCP\IRequest;
use OCP\IL10N;
use OCP\IUserSession;

class SettingsController extends Controller {
    private const MAP_WINDOWS = ['wind', 'storms', 'aladin', 'synoptic', 'point'];
    private const WORKSPACE_CHOICES = [
        'tab' => ['overview', 'map', 'warnings'],
        'digitalZoom' => [true, false],
        'style' => ['osm', 'osm-light', 'osm-dark', 'mapy-basic', 'mapy-outdoor', 'mapy-aerial', 'mapy-names-overlay', 'mapy-aerial-labels', 'mapy-winter'],
        'windLevel' => ['10m', '80m', '120m', '180m', 'all'],
        'aladinMetric' => ['precipitation', 'temperature'],
    ];
    private const MAP_LAYERS = ['radar', 'wind', 'storms', 'aladin', 'synoptic'];
    private const SYNOPTIC_OPTIONS = ['temperature', 'pressure', 'fronts'];

    //** -------------------------------------------------------------------
    /**
     * Připraví controller aplikačních voleb.
     * Vstupy: $oRequest, $oConfig, $oUserSession, $oGroupManager, $oL10n — HTTP požadavek, konfigurace, relace, skupiny a překlady.
     * Výstup: instance controlleru.
     * Vedlejší účinky: inicializuje rodičovský controller.
     */
    public function __construct(
        IRequest $oRequest,
        private IConfig $oConfig,
        private IUserSession $oUserSession,
        private IGroupManager $oGroupManager,
        private readonly IL10N $oL10n,
    ) {
        parent::__construct(Application::APP_ID, $oRequest);
    }

    //** -------------------------------------------------------------------
    /**
     * Zjistí identifikátor uživatele relace.
     * Vstupy: žádné.
     * Výstup: UID nebo prázdný řetězec.
     * Vedlejší účinky: čte aktivní relaci.
     */
    private function uid(): string {
        return $this->oUserSession->getUser()?->getUID() ?? '';
    }

    //** -------------------------------------------------------------------
    /**
     * Ověří správce pro uživatele relace.
     * Vstupy: žádné.
     * Výstup: boolean.
     * Vedlejší účinky: čte skupiny uživatele.
     */
    private function isAdmin(): bool {
        $sUid = $this->uid();
        return $sUid !== '' && $this->oGroupManager->isAdmin($sUid);
    }

    //** -------------------------------------------------------------------
    /**
     * Připraví odpověď pro nepovolený správní přístup.
     * Vstupy: žádné.
     * Výstup: odpověď 403 nebo null pro správce.
     * Vedlejší účinky: čte oprávnění.
     */
    private function requireAdmin(): ?DataResponse {
        if ($this->isAdmin()) {
            return null;
        }
        return new DataResponse(['error' => 'Administrator privileges are required.'], 403);
    }

    //** -------------------------------------------------------------------
    /**
     * Získá textovou konfigurační hodnotu.
     * Vstupy: $sKey, $sDefault — klíč a výchozí řetězec.
     * Výstup: uložená nebo výchozí hodnota.
     * Vedlejší účinky: čte konfiguraci aplikace.
     */
    private function app(string $sKey, string $sDefault): string {
        return (string)$this->oConfig->getAppValue(Application::APP_ID, $sKey, $sDefault);
    }

    //** -------------------------------------------------------------------
    /**
     * Vrátí osobní volby a výchozí nastavení aplikace.
     * Vstupy: žádné.
     * Výstup: DataResponse s polohou, místy, widgetem a paletkami.
     * Vedlejší účinky: čte relaci a konfiguraci.
     */
    #[NoAdminRequired]
    public function get(): DataResponse {
        $sUid = $this->uid();
        $sMode = $this->oConfig->getUserValue($sUid, Application::APP_ID, 'location_mode', 'admin');
        $aLocations = json_decode($this->oConfig->getUserValue($sUid, Application::APP_ID, 'saved_locations', '[]'), true);
        $aFields = json_decode($this->oConfig->getUserValue($sUid, Application::APP_ID, 'widget_fields', '["condition","temperature","nearTerm","sun"]'), true);
        $aHiddenWindows = json_decode($this->oConfig->getUserValue($sUid, Application::APP_ID, 'map_windows_hidden', '[]'), true);
        $aWindowPositions = [];
        foreach (self::MAP_WINDOWS as $sWindow) {
            $aPosition = json_decode($this->oConfig->getUserValue($sUid, Application::APP_ID, 'map_window_' . $sWindow, 'null'), true);
            if (is_array($aPosition) && self::validMapWindowFraction($aPosition['x'] ?? null) && self::validMapWindowFraction($aPosition['y'] ?? null)) {
                $aWindowPositions[$sWindow] = ['x' => $aPosition['x'], 'y' => $aPosition['y']];
            }
        }
        $aWorkspace = [];
        foreach ([...array_keys(self::WORKSPACE_CHOICES), 'layers', 'synopticOptions', 'viewport'] as $sSetting) {
            $oValue = json_decode($this->oConfig->getUserValue($sUid, Application::APP_ID, 'workspace_' . $sSetting, 'null'), true);
            $oNormalized = self::normalizeWorkspacePreference($sSetting, $oValue);
            if ($oNormalized !== null) {
                $aWorkspace[$sSetting] = $oNormalized;
            }
        }
        return new DataResponse([
            'requiredCoreVersion' => (string)Application::coreContract()['requiredVersion'],
            'locationMode' => in_array($sMode, ['admin', 'manual', 'device'], true) ? $sMode : 'admin',
            'locationName' => $this->oConfig->getUserValue($sUid, Application::APP_ID, 'location_name', ''),
            'latitude' => $this->oConfig->getUserValue($sUid, Application::APP_ID, 'latitude', ''),
            'longitude' => $this->oConfig->getUserValue($sUid, Application::APP_ID, 'longitude', ''),
            'timezone' => $this->oConfig->getUserValue($sUid, Application::APP_ID, 'timezone', 'auto'),
            'savedLocations' => is_array($aLocations) ? array_values(array_filter($aLocations, 'is_array')) : [],
            'widgetFields' => is_array($aFields) ? array_values(array_filter($aFields, 'is_string')) : [],
            'adminDefault' => [
                'name' => $this->app('default_location_name', 'Praha'),
                'latitude' => (float)$this->app('default_latitude', '50.0755'),
                'longitude' => (float)$this->app('default_longitude', '14.4378'),
                'timezone' => $this->app('default_timezone', 'Europe/Prague'),
            ],
            'hiddenMapWindows' => is_array($aHiddenWindows) ? array_values(array_intersect(self::MAP_WINDOWS, array_filter($aHiddenWindows, 'is_string'))) : [],
            'mapWindowPositions' => (object)$aWindowPositions,
            'workspace' => (object)$aWorkspace,
            'mapyApiConfigured' => false,
            'userMapyApiConfigured' => false,
            'adminMapyApiConfigured' => false,
        ]);
    }

    //** -------------------------------------------------------------------
    /**
     * Uloží vlastní nastavení aktuálního uživatele.
     * Vstupy: $locationMode, $locationName, $latitude, $longitude, $timezone, $savedLocations, $widgetFields, $mapyApiKey, $clearMapyApiKey, $hiddenMapWindows — smluvní klíče režimu, polohy, míst, widgetu, odstranění starého klíče a skrytých paletek.
     * Výstup: DataResponse s potvrzením nebo 400.
     * Vedlejší účinky: zapisuje uživatelské volby po validaci.
     */
    #[NoAdminRequired]
    public function save(
        string $locationMode = 'admin',
        string $locationName = '',
        string $latitude = '',
        string $longitude = '',
        string $timezone = 'auto',
        array $savedLocations = [],
        array $widgetFields = [],
        string $mapyApiKey = '',
        bool $clearMapyApiKey = false,
        ?array $hiddenMapWindows = null,
    ): DataResponse {
        if ($hiddenMapWindows !== null && (!array_is_list($hiddenMapWindows) || count($hiddenMapWindows) > count(self::MAP_WINDOWS))) {
            return new DataResponse(['error' => $this->oL10n->t('Invalid map panel settings.')], 400);
        }
        foreach ($hiddenMapWindows ?? [] as $sWindow) {
            if (!in_array($sWindow, self::MAP_WINDOWS, true)) {
                return new DataResponse(['error' => $this->oL10n->t('Invalid map panel settings.')], 400);
            }
        }
        if (!in_array($locationMode, ['admin', 'manual', 'device'], true)) {
            $locationMode = 'admin';
        }
        try {
            $sName = self::validateName($locationName);
            $sTimezone = WeatherService::validateTimezone($timezone);
            $sLatitude = trim($latitude);
            $sLongitude = trim($longitude);
            if ($locationMode === 'manual' || $sLatitude !== '' || $sLongitude !== '') {
                self::validateLocation($sLatitude, $sLongitude);
            }
            $aLocations = [];
            foreach (array_slice($savedLocations, 0, 20) as $aLocation) {
                if (!is_array($aLocation)) {
                    throw new \InvalidArgumentException('Invalid saved place.');
                }
                $aCoordinates = self::validateLocation($aLocation['latitude'] ?? null, $aLocation['longitude'] ?? null);
                $aLocations[] = [
                    'name' => self::validateName($aLocation['name'] ?? ''),
                    'latitude' => $aCoordinates[0],
                    'longitude' => $aCoordinates[1],
                    'timezone' => WeatherService::validateTimezone(self::validateName($aLocation['timezone'] ?? 'auto')),
                ];
            }
            $sEncodedLocations = json_encode($aLocations, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
            if (strlen($sEncodedLocations) > 32768) {
                throw new \InvalidArgumentException('Saved locations are too large.');
            }
        } catch (\InvalidArgumentException | \JsonException) {
            return new DataResponse(['error' => $this->oL10n->t('Invalid location settings.')], 400);
        }
        $aAllowed = ['condition', 'temperature', 'nearTerm', 'sun', 'wind', 'precipitation'];
        $aFields = array_values(array_intersect($aAllowed, array_filter($widgetFields, 'is_string')));
        $sUid = $this->uid();
        $this->oConfig->setUserValue($sUid, Application::APP_ID, 'location_mode', $locationMode);
        $this->oConfig->setUserValue($sUid, Application::APP_ID, 'location_name', $sName);
        $this->oConfig->setUserValue($sUid, Application::APP_ID, 'latitude', $sLatitude);
        $this->oConfig->setUserValue($sUid, Application::APP_ID, 'longitude', $sLongitude);
        $this->oConfig->setUserValue($sUid, Application::APP_ID, 'timezone', $sTimezone);
        $this->oConfig->setUserValue($sUid, Application::APP_ID, 'saved_locations', $sEncodedLocations);
        $this->oConfig->setUserValue($sUid, Application::APP_ID, 'widget_fields', json_encode($aFields));
        if ($hiddenMapWindows !== null) {
            $aHiddenWindows = array_values(array_intersect(self::MAP_WINDOWS, $hiddenMapWindows));
            $this->oConfig->setUserValue($sUid, Application::APP_ID, 'map_windows_hidden', json_encode($aHiddenWindows, JSON_THROW_ON_ERROR));
        }
        // Map provider keys are owned by HC Shared App Core. Weather no longer stores them.
        if ($clearMapyApiKey) {
            $this->oConfig->deleteUserValue($sUid, Application::APP_ID, 'mapy_api_key');
        }
        return new DataResponse(['ok' => true]);
    }

    //** -------------------------------------------------------------------
    /**
     * Uloží jednu předvolbu pracovního prostoru přihlášeného uživatele.
     * Vstupy: $setting — podporovaný klíč, $value — hodnota z JSON.
     * Výstup: potvrzení nebo DataResponse s chybou 400.
     * Vedlejší účinky: zapisuje jediný klíč do konfigurace uživatele.
     */
    #[NoAdminRequired]
    public function saveWorkspacePreference(mixed $setting = null, mixed $value = null): DataResponse {
        $oNormalized = is_string($setting) ? self::normalizeWorkspacePreference($setting, $value) : null;
        if ($oNormalized === null) {
            return new DataResponse(['error' => $this->oL10n->t('Invalid map panel settings.')], 400);
        }
        $this->oConfig->setUserValue($this->uid(), Application::APP_ID, 'workspace_' . $setting, json_encode($oNormalized, JSON_THROW_ON_ERROR));
        return new DataResponse(['ok' => true]);
    }

    //** -------------------------------------------------------------------
    /**
     * Ověří a zjednoduší předvolbu do podporovaného tvaru.
     * Vstupy: $sSetting — klíč, $oValue — hodnota z JSON nebo uložené konfigurace.
     * Výstup: ověřená hodnota, případně null při neplatné hodnotě.
     * Vedlejší účinky: žádné.
     */
    private static function normalizeWorkspacePreference(string $sSetting, mixed $oValue): mixed {
        if (isset(self::WORKSPACE_CHOICES[$sSetting])) {
            return in_array($oValue, self::WORKSPACE_CHOICES[$sSetting], true) ? $oValue : null;
        }
        if ($sSetting === 'synopticOptions') {
            return self::workspaceSelection($oValue, self::SYNOPTIC_OPTIONS);
        }
        if ($sSetting === 'layers' && is_array($oValue)) {
            $aEnabled = self::workspaceSelection($oValue['enabled'] ?? null, self::MAP_LAYERS);
            $sActive = $oValue['active'] ?? null;
            if ($aEnabled === null || !in_array($sActive, self::MAP_LAYERS, true) || ($aEnabled && !in_array($sActive, $aEnabled, true))) {
                return null;
            }
            return ['active' => $sActive, 'enabled' => $aEnabled];
        }
        if ($sSetting === 'viewport' && is_array($oValue)) {
            $nLatitude = $oValue['lat'] ?? null;
            $nLongitude = $oValue['lon'] ?? null;
            $nZoom = $oValue['zoom'] ?? null;
            if ((is_int($nLatitude) || is_float($nLatitude)) && abs($nLatitude) <= 90
                && (is_int($nLongitude) || is_float($nLongitude)) && abs($nLongitude) <= 180
                && is_int($nZoom) && $nZoom >= 2 && $nZoom <= 22) {
                return ['lat' => round($nLatitude, 7), 'lon' => round($nLongitude, 7), 'zoom' => $nZoom];
            }
        }
        return null;
    }

    //** -------------------------------------------------------------------
    /**
     * Ověří seznam povolených voleb a zachová jejich kanonické pořadí.
     * Vstupy: $oValue — seznam z JSON, $aAllowed — povolené řetězce.
     * Výstup: ověřený seznam nebo null.
     * Vedlejší účinky: žádné.
     */
    private static function workspaceSelection(mixed $oValue, array $aAllowed): ?array {
        if (!is_array($oValue) || !array_is_list($oValue) || count($oValue) > count($aAllowed)) {
            return null;
        }
        foreach ($oValue as $sChoice) {
            if (!in_array($sChoice, $aAllowed, true)) {
                return null;
            }
        }
        return array_values(array_intersect($aAllowed, $oValue));
    }

    //** -------------------------------------------------------------------
    /**
     * Uloží pozici jedné paletky v osobním nastavení uživatele relace.
     * Vstupy: $window — identifikátor paletky, $x a $y — čísla od 0 do 1.
     * Výstup: DataResponse s potvrzením nebo chybou 400.
     * Vedlejší účinky: zapisuje samostatný klíč paletky a nezasahuje do ostatních nastavení.
     */
    #[NoAdminRequired]
    public function saveMapWindowPosition(mixed $window = null, mixed $x = null, mixed $y = null): DataResponse {
        if (!in_array($window, self::MAP_WINDOWS, true) || !self::validMapWindowFraction($x) || !self::validMapWindowFraction($y)) {
            return new DataResponse(['error' => $this->oL10n->t('Invalid map panel settings.')], 400);
        }
        $this->oConfig->setUserValue(
            $this->uid(),
            Application::APP_ID,
            'map_window_' . $window,
            json_encode(['x' => round($x, 6), 'y' => round($y, 6)], JSON_THROW_ON_ERROR),
        );
        return new DataResponse(['ok' => true]);
    }

    //** -------------------------------------------------------------------
    /**
     * Ověří poměrnou pozici na jedné ose mapy.
     * Vstupy: $oValue — hodnota z JSON.
     * Výstup: true pro konečné číslo v intervalu 0 až 1.
     * Vedlejší účinky: žádné.
     */
    private static function validMapWindowFraction(mixed $oValue): bool {
        return (is_int($oValue) || is_float($oValue))
            && is_finite($oValue) && $oValue >= 0 && $oValue <= 1;
    }

    //** -------------------------------------------------------------------
    /**
     * Vrátí správní výchozí nastavení.
     * Vstupy: žádné.
     * Výstup: DataResponse s polohou nebo 403.
     * Vedlejší účinky: čte konfiguraci a oprávnění.
     */
    public function getAdmin(): DataResponse {
        if (($oResponse = $this->requireAdmin()) !== null) {
            return $oResponse;
        }
        return new DataResponse([
            'name' => $this->app('default_location_name', 'Praha'),
            'latitude' => (float)$this->app('default_latitude', '50.0755'),
            'longitude' => (float)$this->app('default_longitude', '14.4378'),
            'timezone' => $this->app('default_timezone', 'Europe/Prague'),
            'mapyApiConfigured' => false,
            'userMapyApiConfigured' => false,
            'adminMapyApiConfigured' => false,
        ]);
    }

    //** -------------------------------------------------------------------
    /**
     * Uloží výchozí polohu pro aplikaci.
     * Vstupy: $name, $latitude, $longitude, $timezone, $mapyApiKey, $clearMapyApiKey — smluvní název, souřadnice, časová zóna a volby starého klíče.
     * Výstup: DataResponse s potvrzením nebo 400/403.
     * Vedlejší účinky: zapisuje správní nastavení a případně čistí starý klíč.
     */
    public function saveAdmin(string $name, float $latitude, float $longitude, string $timezone = 'auto', string $mapyApiKey = '', bool $clearMapyApiKey = false): DataResponse {
        if (($oResponse = $this->requireAdmin()) !== null) {
            return $oResponse;
        }
        try {
            $sName = self::validateName($name);
            $sTimezone = WeatherService::validateTimezone($timezone);
            WeatherService::validateCoordinates($latitude, $longitude);
        } catch (\InvalidArgumentException) {
            return new DataResponse(['error' => $this->oL10n->t('Invalid location settings.')], 400);
        }
        $this->oConfig->setAppValue(Application::APP_ID, 'default_location_name', $sName ?: 'Default location');
        $this->oConfig->setAppValue(Application::APP_ID, 'default_latitude', (string)$latitude);
        $this->oConfig->setAppValue(Application::APP_ID, 'default_longitude', (string)$longitude);
        $this->oConfig->setAppValue(Application::APP_ID, 'default_timezone', $sTimezone);
        // Map provider keys are owned by HC Shared App Core. Weather only deletes legacy copies.
        if ($clearMapyApiKey) {
            $this->oConfig->deleteAppValue(Application::APP_ID, 'mapy_api_key');
        }
        return new DataResponse(['ok' => true, 'mapyApiConfigured' => false]);
    }

    //** -------------------------------------------------------------------
    /**
     * Normalizuje textový údaj uloženého místa.
     * Vstupy: $sValue — text k ověření.
     * Výstup: ořezaný řetězec nebo výjimka.
     * Vedlejší účinky: bez zápisu.
     */
    private static function validateName(mixed $sValue): string {
        if (!is_string($sValue) || strlen($sValue) > 1024 || !mb_check_encoding($sValue, 'UTF-8')) {
            throw new \InvalidArgumentException('Invalid location name.');
        }
        return trim($sValue);
    }

    //** -------------------------------------------------------------------
    /**
     * Ověří dvě souřadnice.
     * Vstupy: $nLat, $nLon — číselná nebo textová šířka a délka.
     * Výstup: dvojice čísel nebo výjimka.
     * Vedlejší účinky: bez zápisu.
     */
    private static function validateLocation(mixed $nLat, mixed $nLon): array {
        if (!is_numeric($nLat) || !is_numeric($nLon)) {
            throw new \InvalidArgumentException('Invalid coordinates.');
        }
        WeatherService::validateCoordinates((float)$nLat, (float)$nLon);
        return [(float)$nLat, (float)$nLon];
    }
}
