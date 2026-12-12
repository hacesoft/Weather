/* 2026-12-11 / 1.1.9: Odkaz na zdroj dat widgetu. */
/*
 * Zobrazení Počasí na webovém Dashboardu.
 * Předpony: s = text, n = číslo, b = bool, a = pole, o = objekt, h = prvek DOM, fn = funkce.
 * 2026-12-11 / 1.1.1: Sjednocení typových předpon a české dokumentace funkcí.
 */
(/** Inicializuje samostatný rozsah webového widgetu. Vstupy: žádné. Výstup: void. Vedlejší účinky: registruje widget v Nextcloudu. */() => {
  'use strict';

  const APP = 'hc_weather';
  /** Přeloží aplikační klíč přes Nextcloud
   * Vstupy: sKey — anglický klíč.
   * Výstup: lokalizovaný text nebo klíč. Vedlejší účinky: bez zápisu.
   */
  const fnWeatherTranslate = sKey => typeof t === 'function' ? t(APP, sKey) : sKey;
  /** Zakóduje znaky citlivé v HTML
   * Vstupy: sText — hodnota vkládaná jako text.
   * Výstup: řetězec bezpečný pro HTML text a uvozované atributy. Vedlejší účinky: bez zápisu.
   */
  const fnEscape = sText => String(sText ?? '').replace(/[&<>"']/g, /** Vybere kódování znaku pro HTML. Vstupy: sCharacter (řetězec). Výstup: náhradní řetězec. Vedlejší účinky: bez zápisu. */sCharacter => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[sCharacter]);
  /** Vybere symbol počasí pro daný WMO kód
   * Vstupy: nCode — číselný WMO kód.
   * Výstup: emoji. Vedlejší účinky: bez zápisu.
   */
  const fnIcon = nCode => ({
    0: '☀️',
    1: '🌤️',
    2: '⛅',
    3: '☁️',
    45: '🌫️',
    48: '🌫️',
    51: '🌦️',
    53: '🌦️',
    55: '🌧️',
    61: '🌦️',
    63: '🌧️',
    65: '🌧️',
    71: '🌨️',
    73: '🌨️',
    75: '❄️',
    80: '🌦️',
    81: '🌧️',
    82: '🌧️',
    95: '⛈️',
    96: '⛈️',
    99: '⛈️'
  })[Number(nCode)] || '🌡️';
  /** Odešle požadavek na serverovou trasu Počasí
   * Vstupy: sPath — relativní cesta.
   * Výstup: Promise s JSON odpovědí, při HTTP chybě výjimka. Vedlejší účinky: síťový požadavek s CSRF tokenem.
   */
  const fnWeatherApi = async sPath => {
    const oResponse = await fetch(OC.generateUrl('/apps/' + APP + sPath), {
      cache: 'no-store',
      headers: {
        requesttoken: OC.requestToken
      }
    });
    if (!oResponse.ok) throw new Error(oResponse.statusText);
    return oResponse.json();
  };
  /** Požádá Core o jednorázovou polohu pro widget
   * Vstupy: sRequiredCoreVersion — minimum Core z nastavení aplikace.
   * Výstup: Promise se souřadnicemi nebo chyba. Vedlejší účinky: spouští a ukončuje sledování polohy.
   */
  function coreDeviceLocation(sRequiredCoreVersion) {
    const oCore = window.HcSharedAppCore;
    if (!oCore) return Promise.reject(new Error('Shared App Core is unavailable.'));
    oCore.assertCompatible(sRequiredCoreVersion);
    if (typeof oCore.maps?.watchLocation !== 'function') return Promise.reject(new Error('Shared App Core location tracking is unavailable.'));
    return new Promise(
    /** Spustí a dokončí asynchronní operaci
     * Vstupy: fnResolve, fnReject — funkce resolve a případně reject.
     * Výstup: void. Vedlejší účinky: navazuje požadavek na polohu nebo časovač na příslib.
     */
    (fnResolve, fnReject) => {
      let oTracker = null;
      let bDestroyPending = false;
      let bSettled = false;
      /** Ukončí jednorázové sledování polohy.
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: uvolní sledování nebo označí nutnost ho uvolnit po jeho založení.
       */
      const fnFinish = () => {
        if (oTracker) oTracker.destroy();else bDestroyPending = true;
      };
      try {
        oTracker = oCore.maps.watchLocation({
          enableHighAccuracy: false,
          timeoutMs: 5000,
          maximumAgeMs: 300000,
          minIntervalMs: 0,
          minDistanceM: 0,
          /** Zpracuje polohu vrácenou modulem Core
           * Vstupy: oSample — vzorek s bodem, přesností a časem podle Core.
           * Výstup: void. Vedlejší účinky: aktualizuje polohu nebo dokončí požadavek.
           */
          onPosition(oSample) {
            if (bSettled) return;
            bSettled = true;
            fnFinish();
            fnResolve(oSample.point);
          },
          /** Zpracuje chybu vrácenou modulem Core
           * Vstupy: oError — objekt nebo kód chyby polohy.
           * Výstup: void. Vedlejší účinky: propíše chybu do stavu UI nebo do odmítnutého příslibu.
           */
          onError(oError) {
            if (bSettled) return;
            bSettled = true;
            fnFinish();
            fnReject(new Error(oError?.message || String(oError?.code || 'Location unavailable')));
          }
        });
        if (bDestroyPending) oTracker.destroy();
      } catch (oError) {
        bSettled = true;
        fnFinish();
        fnReject(oError);
      }
    });
  }
  OCA.Dashboard.register(APP,
  /** Vykreslí přehled pro nativní Nextcloud Dashboard
   * Vstupy: hElement — cílový prvek widgetu.
   * Výstup: Promise<void>. Vedlejší účinky: volá API polohy a předpovědi a aktualizuje obsah widgetu.
   */
  async hElement => {
    hElement.innerHTML = '<div class="wp-widget wp-widget-loading">' + fnEscape(fnWeatherTranslate('Loading weather…')) + '</div>';
    try {
      const oSettings = await fnWeatherApi('/api/settings');
      let oLocation = oSettings.adminDefault;
      if (oSettings.locationMode === 'manual' && oSettings.latitude !== '' && oSettings.longitude !== '') oLocation = {
        name: oSettings.locationName || fnWeatherTranslate('My location'),
        latitude: Number(oSettings.latitude),
        longitude: Number(oSettings.longitude),
        timezone: oSettings.timezone || 'auto'
      };
      if (oSettings.locationMode === 'device') {
        try {
          const oPoint = await coreDeviceLocation(oSettings.requiredCoreVersion);
          oLocation = {
            name: fnWeatherTranslate('Current location'),
            latitude: oPoint.lat,
            longitude: oPoint.lon,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'auto'
          };
        } catch (oIgnoredError) {}
      }
      const oForecast = await fnWeatherApi(`/api/weather?lat=${encodeURIComponent(oLocation.latitude)}&lon=${encodeURIComponent(oLocation.longitude)}&timezone=${encodeURIComponent(oLocation.timezone || 'auto')}`);
      const oCurrent = oForecast.current || {},
        oHourly = oForecast.hourly || {},
        aTimes = oHourly.time || [];
      const nNow = new Date(oCurrent.time || Date.now()).getTime();
      let nIndex = aTimes.findIndex(/** Rozpozná požadovaný index. Vstupy: sTime (řetězec). Výstup: boolean. Vedlejší účinky: bez zápisu. */sTime => new Date(sTime).getTime() >= nNow);
      if (nIndex < 0) nIndex = 0;
      const aFields = oSettings.widgetFields || [];
      const sNear = [1, 2, 3].map(/** Převede položku do výstupního pole. Vstupy: nOffset (číslo). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */nOffset => {
        const nIndex2 = nIndex + nOffset;
        return `<div><small>${new Date(aTimes[nIndex2]).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit'
        })}</small><b>${fnIcon(oHourly.weather_code?.[nIndex2])}</b><strong>${Math.round(oHourly.temperature_2m?.[nIndex2] ?? 0)}°</strong></div>`;
      }).join('');
      const sSunrise = oForecast.daily?.sunrise?.[0],
        sSunset = oForecast.daily?.sunset?.[0],
        nBaseTemperature = Number(oCurrent.temperature_2m ?? oHourly.temperature_2m?.[nIndex] ?? 0),
        nFuture = Number(oHourly.temperature_2m?.[nIndex + 3] ?? nBaseTemperature),
        nDelta = nFuture - nBaseTemperature,
        sArrow = nDelta > 0.6 ? '↗' : nDelta < -0.6 ? '↘' : '→',
        sTrend = nDelta > 0.6 ? fnWeatherTranslate('Rising') : nDelta < -0.6 ? fnWeatherTranslate('Falling') : fnWeatherTranslate('Stable');
      hElement.innerHTML = `<a class="wp-widget" href="${OC.generateUrl('/apps/hc_weather/')}"><div class="wp-widget-top"><div class="wp-widget-icon">${fnIcon(oCurrent.weather_code)}</div><div class="wp-widget-summary"><small class="wp-widget-location">${fnEscape(oLocation.name || fnWeatherTranslate('Weather'))}</small><div class="wp-widget-temp-line"><strong>${Math.round(oCurrent.temperature_2m ?? 0)}°</strong><span>${aFields.includes('wind') ? '💨 ' + Math.round(oCurrent.wind_speed_10m ?? 0) + ' km/h' : ''}</span></div><div class="wp-widget-trend"><b>${sArrow}</b><span>${fnEscape(fnWeatherTranslate('Temperature tendency'))}: ${fnEscape(sTrend)} ${nDelta ? (nDelta > 0 ? '+' : '') + nDelta.toFixed(1) + '° / 3 h' : ''}</span></div></div></div>${aFields.includes('nearTerm') ? `<div class="wp-widget-near">${sNear}</div>` : ''}${aFields.includes('sun') ? `<div class="wp-widget-sun">🌅 ${sSunrise ? new Date(sSunrise).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      }) : '--'} &nbsp; 🌇 ${sSunset ? new Date(sSunset).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      }) : '--'}</div>` : ''}</a><small class="wp-source-credit"><a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a></small>`;
    } catch (oEvent) {
      hElement.innerHTML = `<a class="wp-widget" href="${OC.generateUrl('/apps/hc_weather/')}"><strong>${fnEscape(fnWeatherTranslate('Weather'))}</strong><span>${fnEscape(fnWeatherTranslate('Weather could not be loaded.'))}</span></a>`;
    }
  });
})();
