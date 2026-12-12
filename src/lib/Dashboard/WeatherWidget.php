<?php

// Položky Počasí pro Nextcloud Dashboard.
// Typové předpony: s = řetězec, n = číslo, b = bool, a = pole, o = objekt.
// 2026-12-12 / 1.2.4: Barevná identifikační ikona v záhlaví Dashboardu.
// 2026-12-11 / 1.1.1: Sjednocení typových předpon a českého popisu smluv funkcí.

declare(strict_types=1);

namespace OCA\HcWeather\Dashboard;

use OCA\HcWeather\AppInfo\Application;
use OCA\HcWeather\Service\WeatherService;
use OCP\Dashboard\IAPIWidget;
use OCP\Dashboard\IIconWidget;
use OCP\Dashboard\Model\WidgetItem;
use OCP\IConfig;
use OCP\IL10N;
use OCP\IURLGenerator;
use OCP\Util;

class WeatherWidget implements IAPIWidget, IIconWidget {
    /**
     * Připraví obsluhu widgetu.
     * Vstupy: $oL10n, $oConfig, $oUrl, $oWeather — překlady, konfigurace, URL služba a meteorologická služba.
     * Výstup: instance widgetu.
     * Vedlejší účinky: uloží předané závislosti.
     */
    public function __construct(
        private IL10N $oL10n,
        private IConfig $oConfig,
        private IURLGenerator $oUrl,
        private WeatherService $oWeather,
    ) {}

    /**
     * Vrátí trvalé ID widgetu.
     * Vstupy: žádné.
     * Výstup: ID Počasí.
     * Vedlejší účinky: bez zápisu.
     */
    public function getId(): string { return Application::APP_ID; }
    /**
     * Vrátí lokalizovaný název widgetu.
     * Vstupy: žádné.
     * Výstup: přeložený název.
     * Vedlejší účinky: čte překlad.
     */
    public function getTitle(): string { return $this->oL10n->t('Weather'); }
    /**
     * Určí pořadí při výběru widgetu.
     * Vstupy: žádné.
     * Výstup: číslo pořadí.
     * Vedlejší účinky: bez zápisu.
     */
    public function getOrder(): int { return 20; }
    /**
     * Vrátí vlastní CSS ikonu aplikace pro webový Dashboard.
     * Vstupy: žádné.
     * Výstup: název CSS třídy.
     * Vedlejší účinky: bez zápisu.
     */
    public function getIconClass(): string { return 'icon-hc-weather-dashboard'; }
    /**
     * Vrátí URL původní ikony aplikace pro klienty Dashboard API.
     * Vstupy: žádné.
     * Výstup: absolutní URL.
     * Vedlejší účinky: čte URL službu.
     */
    public function getIconUrl(): string {
        return $this->oUrl->getAbsoluteURL($this->oUrl->imagePath(Application::APP_ID, 'app.svg'));
    }
    /**
     * Vrátí URL stránky při otevření widgetu.
     * Vstupy: žádné.
     * Výstup: absolutní URL aplikace.
     * Vedlejší účinky: čte URL službu.
     */
    public function getUrl(): ?string { return $this->oUrl->linkToRouteAbsolute('hc_weather.page.index'); }

    /**
     * Registruje skripty a styl widgetu.
     * Vstupy: žádné.
     * Výstup: void.
     * Vedlejší účinky: přidá Core a assety do výstupu Nextcloudu.
     */
    public function load(): void {
        // Preserve the graphical widget in Nextcloud's browser Dashboard.
        Util::addScript('hc_shared_app_core', 'hc_shared_app_core');
        Util::addScript(Application::APP_ID, 'dashboard');
        Util::addStyle(Application::APP_ID, 'style');
    }

    /**
     * Sestaví až zadaný počet položek widgetu.
     * Vstupy: $userId, $since, $limit — UID, kompatibilní parametr since a limit.
     * Výstup: pole WidgetItem se stavem, hodinami a dny.
     * Vedlejší účinky: čte polohu a může načíst předpověď.
     */
    public function getItems(string $userId, ?string $since = null, int $limit = 7): array {
        // Názvy parametrů této metody tvoří smlouvu Nextcloud Dashboard.
        $sUserId = $userId;
        $nLimit = $limit;
        if ($sUserId === '' || $nLimit <= 0) {
            return [];
        }

        // Weather is a snapshot: always send the full small list, even after a reload.
        $aLocation = $this->locationFor($sUserId);
        $sLink = $this->getUrl() ?? '';

        try {
            $aForecast = $this->oWeather->forecast($aLocation['lat'], $aLocation['lon'], $aLocation['timezone']);
        } catch (\Throwable) {
            return [new WidgetItem(
                '🌡️ ' . $this->oL10n->t('Weather could not be loaded.'),
                $aLocation['name'],
                $sLink,
                $this->imageUrl('unknown'),
            )];
        }

        $aCurrent = $aForecast['current'] ?? [];
        if (!is_array($aCurrent) || !is_numeric($aCurrent['temperature_2m'] ?? null)) {
            return [];
        }

        $nCode = (int)($aCurrent['weather_code'] ?? -1);
        $nTemperature = (int)round((float)$aCurrent['temperature_2m']);
        $sPlace = trim(explode(',', $aLocation['name'], 2)[0]);
        $sSubtitle = $this->condition($nCode);
        if ($aLocation['fallback']) {
            $sSubtitle .= ' · ' . $this->oL10n->t('Default');
        }
        if (is_numeric($aCurrent['apparent_temperature'] ?? null)) {
            $sSubtitle .= ' · ' . $this->oL10n->t('Feels like') . ' ' .
                (int)round((float)$aCurrent['apparent_temperature']) . ' °C';
        }
        if (is_numeric($aCurrent['wind_speed_10m'] ?? null)) {
            $sSubtitle .= ' · ' . $this->oL10n->t('Wind') . ' ' .
                (int)round((float)$aCurrent['wind_speed_10m']) . ' km/h';
        }

        $sVersion = Application::installedVersion($this->oConfig);
        $aItems = [new WidgetItem(
            $this->conditionSymbol($nCode, (int)($aCurrent['is_day'] ?? 1)) . ' ' .
                $nTemperature . ' °C · ' . ($sVersion !== '' ? 'v' . $sVersion . ' · ' : '') .
                ($sPlace !== '' ? $sPlace : $aLocation['name']),
            $sSubtitle,
            $sLink,
            $this->conditionIcon($nCode, (int)($aCurrent['is_day'] ?? 1)),
        )];

        $aHourly = $aForecast['hourly'] ?? [];
        $aDaily = is_array($aForecast['daily'] ?? null) ? $aForecast['daily'] : [];
        $aTimes = is_array($aHourly['time'] ?? null) ? $aHourly['time'] : [];
        $sNow = (string)($aCurrent['time'] ?? '');
        $nFirst = 0;
        if ($sNow !== '') {
            foreach ($aTimes as $nIndex => $sTime) {
                if ((string)$sTime > $sNow) {
                    $nFirst = $nIndex;
                    break;
                }
            }
        }

        for ($nIndex = $nFirst; $nIndex < min($nFirst + 4, count($aTimes)) && count($aItems) < $nLimit; $nIndex++) {
            $nHourTemperature = $aHourly['temperature_2m'][$nIndex] ?? null;
            if (!is_numeric($nHourTemperature)) {
                continue;
            }
            $nHourCode = (int)($aHourly['weather_code'][$nIndex] ?? -1);
            $nProbability = $aHourly['precipitation_probability'][$nIndex] ?? null;
            $sHourSubtitle = $this->condition($nHourCode);
            if (is_numeric($nProbability)) {
                $sHourSubtitle .= ' · ' . $this->oL10n->t('Precipitation') . ' ' .
                    (int)round((float)$nProbability) . ' %';
            }
            $sTime = (string)$aTimes[$nIndex];
            $aItems[] = new WidgetItem(
                $this->conditionSymbol($nHourCode, $this->daylightAt($sTime, $aDaily)) .
                    ' ' . substr($sTime, 11, 5) . ' · ' . (int)round((float)$nHourTemperature) . ' °C',
                $sHourSubtitle,
                $sLink,
                $this->conditionIcon($nHourCode, $this->daylightAt($sTime, $aDaily)),
            );
        }

        // The Android client renders one fixed row per item. Add two short
        // daily summaries when there is room; compact widgets simply scroll.
        $aDays = is_array($aDaily['time'] ?? null) ? $aDaily['time'] : [];
        $sToday = substr($sNow, 0, 10);
        $nFirstDay = array_search($sToday, $aDays, true);
        if ($nFirstDay !== false) {
            for ($nOffset = 0; $nOffset < 2 && count($aItems) < $nLimit; $nOffset++) {
                $nIndex = $nFirstDay + $nOffset;
                $nMax = $aDaily['temperature_2m_max'][$nIndex] ?? null;
                $nMin = $aDaily['temperature_2m_min'][$nIndex] ?? null;
                if (!is_numeric($nMax) || !is_numeric($nMin)) {
                    continue;
                }
                $nDayCode = (int)($aDaily['weather_code'][$nIndex] ?? -1);
                $sDayLabel = $this->oL10n->t($nOffset === 0 ? 'Today' : 'Tomorrow');
                $sDaySubtitle = $this->condition($nDayCode);
                $nProbability = $aDaily['precipitation_probability_max'][$nIndex] ?? null;
                if (is_numeric($nProbability)) {
                    $sDaySubtitle .= ' · ' . $this->oL10n->t('Precipitation') . ' ' .
                        (int)round((float)$nProbability) . ' %';
                }
                $aItems[] = new WidgetItem(
                    $this->conditionSymbol($nDayCode, 1) . ' ' . $sDayLabel . ' · ↑' .
                        (int)round((float)$nMax) . ' °C ↓' . (int)round((float)$nMin) . ' °C',
                    $sDaySubtitle,
                    $sLink,
                    $this->conditionIcon($nDayCode, 1),
                );
            }
        }

        return array_slice($aItems, 0, $nLimit);
    }

    /**
     * Vybere uloženou polohu pro serverové vytvoření widgetu.
     * Vstupy: $sUserId — UID.
     * Výstup: pole názvu, souřadnic, zóny a příznaku výchozí polohy.
     * Vedlejší účinky: čte konfiguraci.
     */
    private function locationFor(string $sUserId): array {
        $sAppId = Application::APP_ID;
        $sAdminName = $this->oConfig->getAppValue($sAppId, 'default_location_name', 'Praha');
        $nAdminLat = $this->oConfig->getAppValue($sAppId, 'default_latitude', '50.0755');
        $nAdminLon = $this->oConfig->getAppValue($sAppId, 'default_longitude', '14.4378');
        $sAdminTimezone = $this->oConfig->getAppValue($sAppId, 'default_timezone', 'Europe/Prague');
        $sMode = $this->oConfig->getUserValue($sUserId, $sAppId, 'location_mode', 'admin');

        $nLat = $this->oConfig->getUserValue($sUserId, $sAppId, 'latitude', '');
        $nLon = $this->oConfig->getUserValue($sUserId, $sAppId, 'longitude', '');
        $bValidManual = $sMode === 'manual' && is_numeric($nLat) && is_numeric($nLon)
            && (float)$nLat >= -90 && (float)$nLat <= 90
            && (float)$nLon >= -180 && (float)$nLon <= 180;

        if ($bValidManual) {
            return [
                'name' => trim($this->oConfig->getUserValue($sUserId, $sAppId, 'location_name', '')) ?: $this->oL10n->t('My location'),
                'lat' => (float)$nLat,
                'lon' => (float)$nLon,
                'timezone' => $this->oConfig->getUserValue($sUserId, $sAppId, 'timezone', 'auto') ?: 'auto',
                'fallback' => false,
            ];
        }

        // The server API cannot read the Android phone's GPS. In device mode
        // explicitly mark that the administrator's default place was used.
        return [
            'name' => trim((string)$sAdminName) ?: $this->oL10n->t('Weather'),
            'lat' => is_numeric($nAdminLat) ? (float)$nAdminLat : 50.0755,
            'lon' => is_numeric($nAdminLon) ? (float)$nAdminLon : 14.4378,
            'timezone' => trim((string)$sAdminTimezone) ?: 'auto',
            'fallback' => $sMode === 'device',
        ];
    }

    /**
     * Zjistí denní nebo noční režim hodinového kroku.
     * Vstupy: $sTime, $aDaily — čas předpovědi a denní údaje východu a západu.
     * Výstup: 0 nebo 1.
     * Vedlejší účinky: bez zápisu.
     */
    private function daylightAt(string $sTime, array $aDaily): int {
        $sDate = substr($sTime, 0, 10);
        foreach (($aDaily['time'] ?? []) as $nIndex => $sDay) {
            if ((string)$sDay !== $sDate) {
                continue;
            }
            $sSunrise = (string)($aDaily['sunrise'][$nIndex] ?? '');
            $sSunset = (string)($aDaily['sunset'][$nIndex] ?? '');
            return $sSunrise !== '' && $sSunset !== '' && ($sTime < $sSunrise || $sTime >= $sSunset) ? 0 : 1;
        }
        return 1;
    }

    /**
     * Přeloží slovní stav počasí z WMO kódu.
     * Vstupy: $nCode — číselný WMO kód.
     * Výstup: lokalizovaný text.
     * Vedlejší účinky: čte překlady.
     */
    private function condition(int $nCode): string {
        $aLabels = [
            0 => 'Clear sky', 1 => 'Mainly clear', 2 => 'Partly cloudy', 3 => 'Overcast',
            45 => 'Fog', 48 => 'Rime fog', 51 => 'Light drizzle', 53 => 'Drizzle',
            55 => 'Heavy drizzle', 56 => 'Light freezing drizzle', 57 => 'Freezing drizzle',
            61 => 'Light rain', 63 => 'Rain', 65 => 'Heavy rain',
            66 => 'Light freezing rain', 67 => 'Heavy freezing rain',
            71 => 'Light snow', 73 => 'Snow', 75 => 'Heavy snow', 77 => 'Snow grains',
            80 => 'Light showers', 81 => 'Showers', 82 => 'Heavy showers',
            85 => 'Snow showers', 86 => 'Heavy snow showers',
            95 => 'Thunderstorm', 96 => 'Thunderstorm with hail', 99 => 'Severe thunderstorm with hail',
        ];
        return $this->oL10n->t($aLabels[$nCode] ?? 'Unknown weather');
    }

    /**
     * Vybere URL ikony podle počasí a denní doby.
     * Vstupy: $nCode, $nIsDay — číselný WMO kód a příznak dne.
     * Výstup: URL ikony.
     * Vedlejší účinky: čte URL službu.
     */
    private function conditionIcon(int $nCode, int $nIsDay): string {
        return $this->imageUrl($this->conditionType($nCode, $nIsDay));
    }

    /**
     * Vybere symbol počasí podle kódu a denní doby.
     * Vstupy: $nCode, $nIsDay — číselný WMO kód a příznak dne.
     * Výstup: emoji.
     * Vedlejší účinky: bez zápisu.
     */
    private function conditionSymbol(int $nCode, int $nIsDay): string {
        return match ($this->conditionType($nCode, $nIsDay)) {
            'clear' => '☀️',
            'night' => '🌙',
            'partly' => '🌤️',
            'cloudy' => '☁️',
            'fog' => '🌫️',
            'rain' => '🌧️',
            'snow' => '❄️',
            'storm' => '⛈️',
            default => '🌡️',
        };
    }

    /**
     * Přiřadí WMO kód typu ikony.
     * Vstupy: $nCode, $nIsDay — číselný kód a příznak dne.
     * Výstup: identifikátor typu.
     * Vedlejší účinky: bez zápisu.
     */
    private function conditionType(int $nCode, int $nIsDay): string {
        return match (true) {
            $nCode === 0 => $nIsDay === 1 ? 'clear' : 'night',
            $nCode === 1, $nCode === 2 => $nIsDay === 1 ? 'partly' : 'night',
            $nCode === 3 => 'cloudy',
            $nCode === 45, $nCode === 48 => 'fog',
            $nCode >= 51 && $nCode <= 67, $nCode >= 80 && $nCode <= 82 => 'rain',
            $nCode >= 71 && $nCode <= 77, $nCode === 85, $nCode === 86 => 'snow',
            $nCode >= 95 && $nCode <= 99 => 'storm',
            default => 'unknown',
        };
    }

    /**
     * Sestaví absolutní cestu k ikoně widgetu.
     * Vstupy: $sType — identifikátor typu.
     * Výstup: URL obrázku.
     * Vedlejší účinky: použije URL službu.
     */
    private function imageUrl(string $sType): string {
        return $this->oUrl->getAbsoluteURL($this->oUrl->imagePath(Application::APP_ID, 'widget-' . $sType . '.png'));
    }
}
