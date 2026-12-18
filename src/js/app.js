/* 2026-12-17 / 1.2.8: Digitální přiblížení v osobním nastavení mapy. */
/* 2026-12-16 / 1.2.7: Typ mapy a digitální přiblížení v horní části nabídky na všech kartách. */
/* 2026-12-16 / 1.2.6: Přepínání podkladů, letecká mapa s popisky a digitální přiblížení. */
/* 2026-12-14 / 1.2.5: Označení starších polí a obnova po výpadku spojení. */
/* 2026-12-12 / 1.2.3: Při posunu a zoomu se nejprve hledá čerstvé pole pokrývající mapu. */
/* 2026-12-12 / 1.2.1: Mapové vrstvy respektují společnou prodlevu po HTTP 503. */
/* 2026-12-12 / 1.2.0: Sbalitelné a přesouvatelné legendy mapových vrstev. */
/* 2026-12-11 / 1.1.9: Odkazy na poskytovatele zobrazených mapových dat. */
/* 2026-12-11 / 1.1.7: ALADIN čeká po omezení napříč mapovými výřezy. */
/* 2026-12-11 / 1.1.6: Ovládání v nabídce a obnova osobních voleb mapy. */
/* 2026-12-11 / 1.1.5: Domů v postranní nabídce a přiblížení mapy gesty či klávesnicí. */
/* 2026-12-11 / 1.1.4: Osobní viditelnost a uložené pozice mapových paletek. */
/* 2026-12-11 / 1.1.3: Levé ouško, průsvitná hlavička a přesouvatelné detaily mapy. */
/* 2026-12-11 / 1.1.2: Nabídka výsuvná zprava, spojité izolinie a hustší popisky. */
/*
 * Rozhraní Počasí, předpověď, mapy, nastavení a About.
 * Předpony: s = text, n = číslo, b = bool, a = pole, o = objekt, h = prvek DOM, fn = funkce.
 * 2026-12-11 / 1.1.1: Sjednocení typových předpon a české dokumentace funkcí.
 */
(/** Inicializuje samostatný rozsah rozhraní Počasí. Vstupy: žádné. Výstup: void. Vedlejší účinky: registruje spuštění a úklid aplikace. */() => {
  'use strict';

  const APP = 'hc_weather';
  const WEATHER_LAYERS = ['radar', 'wind', 'storms', 'aladin', 'synoptic'];
  const MAP_WINDOW_DEFAULTS = {
    wind: { title: 'Wind', x: 0, y: 0.12 },
    storms: { title: 'Storm potential', x: 1, y: 0.12 },
    aladin: { title: 'ALADIN legend', x: 1, y: 1 },
    synoptic: { title: 'Synoptic legend', x: 0, y: 1 },
    point: { title: 'Selected point', x: 0.5, y: 0.12 }
  };
  const WEATHER_APP_INFO = Object.freeze({
    id: 'hc_weather',
    name: document.getElementById('wp-app')?.dataset.appName || 'Weather',
    repository: 'https://github.com/hacesoft/Weather',
    releaseNotes: 'https://github.com/hacesoft/Weather/tree/HEAD/release',
    documentation: 'https://github.com/hacesoft/Weather#readme'
  });
  let oCoreApi = null;
  let fnStartupCleanup = null;

  //** -------------------------------------------------------------------
  /** Vyhledá prvek Počasí podle ID
   * Vstupy: sId — ID DOM.
   * Výstup: prvek nebo null. Vedlejší účinky: čte DOM.
   */
  const fnElement = sId => document.getElementById(sId);

  //** -------------------------------------------------------------------
  /** Najde kořen aplikace
   * Vstupy: žádné.
   * Výstup: kořen Počasí nebo null. Vedlejší účinky: čte DOM.
   */
  function getAppRoot() {
    return document.getElementById('wp-app');
  }

  //** -------------------------------------------------------------------
  /** Získá minimální verzi Core z atributu kořene
   * Vstupy: žádné.
   * Výstup: řetězec verze. Vedlejší účinky: čte DOM.
   */
  function requiredCoreVersion() {
    return getAppRoot()?.dataset.requiredCoreVersion || '';
  }

  //** -------------------------------------------------------------------
  /** Získá požadovanou verzi veřejného API Core
   * Vstupy: žádné.
   * Výstup: číslo verze API. Vedlejší účinky: čte DOM.
   */
  function requiredCoreApiVersion() {
    return Number(getAppRoot()?.dataset.requiredCoreApiVersion || 1);
  }

  //** -------------------------------------------------------------------
  /** Zobrazí chybu spuštění a odkaz na Core
   * Vstupy: hRoot, sTitle, sDetail — kořen, nadpis a důvod chyby.
   * Výstup: void. Vedlejší účinky: nahradí obsah kořene.
   */
  function showStartupError(hRoot, sTitle, sDetail) {
    if (!hRoot) return;
    hRoot.className = 'hc-app-startup-error';
    hRoot.replaceChildren();
    const hHeading = document.createElement('h2');
    hHeading.textContent = sTitle;
    const hMessage = document.createElement('p');
    hMessage.textContent = sDetail;
    const sDownload = hRoot.dataset.coreDownloadUrl || 'https://github.com/hacesoft/core/tree/HEAD/release';
    const hActions = document.createElement('p');
    const hLink = document.createElement('a');
    hLink.href = sDownload;
    hLink.target = '_blank';
    hLink.rel = 'noopener noreferrer';
    hLink.textContent = fnWeatherTranslate('Download Shared App Core');
    hActions.append(hLink);
    hRoot.append(hHeading, hMessage, hActions);
  }

  //** -------------------------------------------------------------------
  /** Registruje identitu Počasí v modulu About
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění registraci Core, chybu zapisuje do konzole.
   */
  function registerCoreAbout() {
    if (!oCoreApi?.about?.register) return;
    try {
      oCoreApi.about.register(WEATHER_APP_INFO);
    } catch (oError) {
      console.warn('[Weather] Core about registration failed:', oError);
    }
  }

  //** -------------------------------------------------------------------
  /** Vloží do kořene HTML šablonu Počasí
   * Vstupy: žádné.
   * Výstup: void, při chybě výjimka. Vedlejší účinky: klonuje šablonu a mění DOM.
   */
  function prepareWeatherMarkup() {
    const hRoot = getAppRoot();
    const hTemplate = document.getElementById('wp-app-template');
    if (!hRoot) throw new Error(fnWeatherTranslate('Weather application root was not found.'));
    if (!hTemplate) throw new Error(fnWeatherTranslate('Weather application template was not found.'));
    if (hRoot.querySelector('.wp-header')) return;
    const hFragment = hTemplate.content ? hTemplate.content.cloneNode(true) : document.createRange().createContextualFragment(hTemplate.innerHTML);
    hRoot.replaceChildren(hFragment);
  }

  //** -------------------------------------------------------------------
  /** Přeloží aplikační klíč přes Nextcloud
   * Vstupy: sText — anglický klíč.
   * Výstup: lokalizovaný text nebo klíč. Vedlejší účinky: bez zápisu.
   */
  const fnWeatherTranslate = sText => typeof t === 'function' ? t(APP, sText) : sText;

  //** -------------------------------------------------------------------
  /** Zakóduje znaky citlivé v HTML
   * Vstupy: sText — hodnota vkládaná jako text.
   * Výstup: řetězec bezpečný pro HTML text a uvozované atributy. Vedlejší účinky: bez zápisu.
   */
  const fnEscape = sText => String(sText ?? '').replace(/[&<>'"]/g, /** Vybere kódování znaku pro HTML. Vstupy: sCharacter (řetězec). Výstup: náhradní řetězec. Vedlejší účinky: bez zápisu. */sCharacter => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;'
  })[sCharacter]);
  let nForecastUnavailableUntil = 0;
  let oForecastUnavailableError = null;

  //** -------------------------------------------------------------------
  /** Rozpozná společnou nedostupnost předpovědního zdroje.
   * Vstupy: oError — chyba API. Výstup: boolean. Vedlejší účinky: žádné.
   */
  function isForecastUnavailable(oError) {
    return oError?.status === 503 && oError.reason === 'unavailable';
  }

  //** -------------------------------------------------------------------
  /** Odešle požadavek na serverovou trasu Počasí
   * Vstupy: sPath, oOptions — relativní cesta a volby fetch, pokud jsou podporované.
   * Výstup: Promise s JSON odpovědí, při HTTP chybě výjimka. Vedlejší účinky: síťový požadavek s CSRF tokenem.
   */
  const fnWeatherApi = async (sPath, oOptions = {}) => {
    const bMapForecast = /^\/api\/(?:map-field|synoptic-field|aladin-field)(?:\?|$)/.test(sPath);
    if (bMapForecast && Date.now() < nForecastUnavailableUntil) throw oForecastUnavailableError;
    const oResponse = await fetch(OC.generateUrl('/apps/' + APP + sPath), {
      cache: 'no-store',
      ...oOptions,
      headers: {
        requesttoken: OC.requestToken,
        'Content-Type': 'application/json',
        ...(oOptions.headers || {})
      }
    });
    const sText = await oResponse.text();
    let oData = {};
    try {
      oData = sText ? JSON.parse(sText) : {};
    } catch (oIgnoredError) {
      oData = {};
    }
    if (!oResponse.ok) {
      const oError = new Error(oData.error || oResponse.statusText || 'HTTP ' + oResponse.status);
      oError.status = oResponse.status;
      oError.reason = oData.reason;
      oError.retryAfter = Number(oResponse.headers?.get('Retry-After') || oData.retryAfter);
      if (isForecastUnavailable(oError)) {
        const nWait = Number.isFinite(oError.retryAfter) && oError.retryAfter > 0 ? oError.retryAfter : 60;
        nForecastUnavailableUntil = Math.max(nForecastUnavailableUntil, Date.now() + nWait * 1000);
        oForecastUnavailableError = oError;
      }
      throw oError;
    }
    if (bMapForecast && oData?.stale === true) {
      const nDelay = Math.min(3600, Math.max(1, Number(oData.refreshAfter) || 60)) * 1000;
      oData.refreshAt = Date.now() + nDelay;
      setTimeout(/** Po prodlevě znovu prověří viditelné vrstvy. Vstupy: žádné. Výstup: void. Vedlejší účinky: plánuje načítání. */() => {
        scheduleMapFields();
        scheduleSynopticField();
        scheduleAladinFieldLoad();
      }, nDelay + 50);
    }
    return oData;
  };
  const oState = {
    core: null,
    coreStatus: null,
    settings: null,
    weather: null,
    currentLocation: null,
    savedLocations: [],
    selectedManual: null,
    activeTab: 'overview',
    activeMapLayer: 'radar',
    layerVisible: {
      radar: true,
      wind: false,
      storms: false,
      aladin: false,
      synoptic: false
    },
    radar: null,
    radarIndex: 0,
    radarTimer: null,
    radarFetchedAt: 0,
    radarBlockedUntil: 0,
    radarRetryTimer: null,
    radarTileQueue: [],
    radarTileActive: 0,
    radarTileFailures: 0,
    radarTileRetryAt: new Map(),
    settingsTab: 'location',
    mapFields: {},
    mapRanges: {
      radar: 200,
      wind: 200,
      storms: 200,
      aladin: 200
    },
    mapViews: {
      weather: null,
      radar: null,
      wind: null,
      storms: null,
      aladin: null
    },
    digitalZoom: true,
    mapStyles: {
      weather: 'osm',
      radar: 'osm',
      wind: 'osm',
      storms: 'osm',
      aladin: 'osm'
    },
    pickedMapPoint: null,
    mapWindowPositions: {},
    mapInfoMode: 'active',
    mapDrag: null,
    windIndex: 0,
    windTimer: null,
    windRaf: null,
    windParticles: {},
    windLevel: '10m',
    stormIndex: 0,
    stormTimer: null,
    aladinFields: {},
    aladinRequests: {},
    aladinFailedUntil: {},
    aladinBlockedUntil: 0,
    aladinRateLimited: false,
    aladinDisplayedField: null,
    aladinIndex: null,
    aladinTime: null,
    aladinTimer: null,
    aladinLoadTimer: null,
    aladinMetric: 'precipitation',
    layoutController: null,
    layoutViewControllers: [],
    layoutResizeTimer: null,
    coreMapMounting: false,
    mapRenderRaf: null,
    mapDataTimer: null,
    mapDataRequests: {},
    radarRequest: null,
    locationAutoStarted: false,
    coreMapControllers: {},
    coreMapDrivers: {},
    coreMapRotations: {
      radar: 0,
      wind: 0,
      storms: 0,
      aladin: 0
    },
    floatingLocationAnchor: null,
    mapBaseTileKey: '',
    coreWeatherLayersRegistered: false,
    coreTileLoader: null,
    coreTileAbortController: null,
    coreTileObjectUrls: [],
    locationTracker: null,
    locationFollow: null,
    locationAbortController: null,
    deviceLocationSample: null,
    locationTrackingError: null
  };
  const oCodes = {
    0: ['Clear sky', '☀️', '🌙'],
    1: ['Mainly clear', '🌤️', '🌙'],
    2: ['Partly cloudy', '⛅', '☁️'],
    3: ['Overcast', '☁️', '☁️'],
    45: ['Fog', '🌫️', '🌫️'],
    48: ['Rime fog', '🌫️', '🌫️'],
    51: ['Light drizzle', '🌦️', '🌦️'],
    53: ['Drizzle', '🌦️', '🌦️'],
    55: ['Heavy drizzle', '🌧️', '🌧️'],
    56: ['Light freezing drizzle', '🌨️', '🌨️'],
    57: ['Freezing drizzle', '🌨️', '🌨️'],
    61: ['Light rain', '🌦️', '🌧️'],
    63: ['Rain', '🌧️', '🌧️'],
    65: ['Heavy rain', '🌧️', '🌧️'],
    66: ['Light freezing rain', '🌨️', '🌨️'],
    67: ['Heavy freezing rain', '🌨️', '🌨️'],
    71: ['Light snow', '🌨️', '🌨️'],
    73: ['Snow', '🌨️', '🌨️'],
    75: ['Heavy snow', '❄️', '❄️'],
    77: ['Snow grains', '❄️', '❄️'],
    80: ['Light showers', '🌦️', '🌧️'],
    81: ['Showers', '🌧️', '🌧️'],
    82: ['Heavy showers', '🌧️', '🌧️'],
    85: ['Snow showers', '🌨️', '🌨️'],
    86: ['Heavy snow showers', '❄️', '❄️'],
    95: ['Thunderstorm', '⛈️', '⛈️'],
    96: ['Thunderstorm with hail', '⛈️', '⛈️'],
    99: ['Severe thunderstorm with hail', '⛈️', '⛈️']
  };

  //** -------------------------------------------------------------------
  /** Najde štítek a denní/noční symbol WMO
   * Vstupy: nCode — WMO kód.
   * Výstup: trojice klíč a dva symboly. Vedlejší účinky: bez zápisu.
   */
  const fnDesc = nCode => oCodes[nCode] || ['Unknown weather', '🌡️', '🌡️'];

  //** -------------------------------------------------------------------
  /** Vybere symbol počasí pro daný WMO kód
   * Vstupy: nCode, nIsDay — WMO kód, u hlavní aplikace i příznak dne.
   * Výstup: emoji. Vedlejší účinky: bez zápisu.
   */
  const fnIcon = (nCode, nIsDay = 1) => fnDesc(Number(nCode))[Number(nIsDay) ? 1 : 2];

  //** -------------------------------------------------------------------
  /** Přeloží slovní popis WMO kódu
   * Vstupy: nCode — WMO kód.
   * Výstup: lokalizovaný popis počasí. Vedlejší účinky: bez zápisu.
   */
  const fnText = nCode => fnWeatherTranslate(fnDesc(Number(nCode))[0]);

  //** -------------------------------------------------------------------
  /** Zaokrouhlí hodnotu pro zobrazení
   * Vstupy: nValue, nDecimals — číslo nebo číselný řetězec a počet desetinných míst.
   * Výstup: formátovaný řetězec nebo pomlčky. Vedlejší účinky: bez zápisu.
   */
  const fnRound = (nValue, nDecimals = 0) => Number.isFinite(Number(nValue)) ? Number(nValue).toFixed(nDecimals) : '--';

  //** -------------------------------------------------------------------
  /** Naformátuje čas podle jazyka prohlížeče
   * Vstupy: sText — řetězec data a času.
   * Výstup: hodiny a minuty nebo pomlčky. Vedlejší účinky: bez zápisu.
   */
  const fnFmtTime = sText => {
    if (!sText) return '--:--';
    const oDate = new Date(sText);
    return oDate.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  //** -------------------------------------------------------------------
  /** Připraví popisek kalendářního dne
   * Vstupy: sText — datum ISO bez času.
   * Výstup: název dne a datum. Vedlejší účinky: bez zápisu.
   */
  const fnFmtDay = sText => new Date(sText + 'T12:00:00').toLocaleDateString([], {
    weekday: 'short',
    day: 'numeric',
    month: 'numeric'
  });

  //** -------------------------------------------------------------------
  /** Převede délku dne na text
   * Vstupy: nSeconds — sekundy.
   * Výstup: hodiny a minuty. Vedlejší účinky: bez zápisu.
   */
  const fnDuration = nSeconds => {
    const nMinutes = Math.round(Number(nSeconds || 0) / 60);
    return Math.floor(nMinutes / 60) + ' h ' + String(nMinutes % 60).padStart(2, '0') + ' min';
  };

  //** -------------------------------------------------------------------
  /** Přiřadí světovou stranu vstupnímu směru větru
   * Vstupy: nDegrees — meteorologický směr ve stupních.
   * Výstup: přeložená zkratka světové strany. Vedlejší účinky: bez zápisu.
   */
  const fnWindDir = nDegrees => [fnWeatherTranslate('N'), fnWeatherTranslate('NE'), fnWeatherTranslate('E'), fnWeatherTranslate('SE'), fnWeatherTranslate('S'), fnWeatherTranslate('SW'), fnWeatherTranslate('W'), fnWeatherTranslate('NW')][Math.round((Number(nDegrees) || 0) / 45) % 8];

  //** -------------------------------------------------------------------
  /** Přepne indikátor načítání
   * Vstupy: bEnabled — příznak načítání.
   * Výstup: void. Vedlejší účinky: mění viditelnost indikátoru a hlášení.
   */
  function setLoading(bEnabled) {
    fnElement('wp-loading').hidden = !bEnabled;
    if (bEnabled) fnElement('wp-error').hidden = true;
  }

  //** -------------------------------------------------------------------
  /** Zobrazí aplikační chybu jako prostý text
   * Vstupy: oEvent — objekt chyby.
   * Výstup: void. Vedlejší účinky: ukončí indikátor načítání a zobrazí hlášení.
   */
  function showError(oEvent) {
    setLoading(false);
    fnElement('wp-error').textContent = oEvent.message || String(oEvent);
    fnElement('wp-error').hidden = false;
  }
  const sFocusableSelector = 'button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  let hReturnFocus = null;

  //** -------------------------------------------------------------------
  /** Změří aktuálně viditelnou plochu
   * Vstupy: žádné.
   * Výstup: obdélník okna prohlížeče. Vedlejší účinky: čte rozměry z prohlížeče.
   */
  function viewportBox() {
    const oVv = window.visualViewport;
    return oVv ? {
      left: oVv.offsetLeft,
      top: oVv.offsetTop,
      width: oVv.width,
      height: oVv.height
    } : {
      left: 0,
      top: 0,
      width: window.innerWidth,
      height: window.innerHeight
    };
  }

  //** -------------------------------------------------------------------
  /** Zpřístupní rozměry zobrazení mapě a dialogům
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: nastaví CSS proměnné a přepočte plovoucí panely.
   */
  function updateViewportVars() {
    const hApp = fnElement('wp-app');
    if (!hApp) return;
    const oVp = viewportBox();
    hApp.style.setProperty('--wp-vv-height', oVp.height + 'px');
    hApp.style.setProperty('--wp-vv-width', oVp.width + 'px');
    hApp.style.setProperty('--wp-vv-top', oVp.top + 'px');
    hApp.style.setProperty('--wp-vv-left', oVp.left + 'px');
    const hHeader = hApp.querySelector('.wp-header');
    if (hHeader) {
      const oHeaderRect = hHeader.getBoundingClientRect();
      hApp.style.setProperty('--wp-map-header-height', oHeaderRect.height + 'px');
      const nMenuTop = Math.max(oVp.top, Math.min(oHeaderRect.bottom, oVp.top + oVp.height - 44));
      const nMenuLeft = Math.max(oVp.left, hApp.getBoundingClientRect().left);
      hApp.style.setProperty('--wp-menu-top', nMenuTop + 'px');
      hApp.style.setProperty('--wp-menu-left', nMenuLeft + 'px');
      hApp.style.setProperty('--wp-menu-height', oVp.top + oVp.height - nMenuTop + 'px');
    }
    if (!fnElement('wp-location-popover')?.hidden) positionLocationPopover();
    if (!fnElement('wp-floating-location-results')?.hidden) positionFloatingLocationResults();
  }

  //** -------------------------------------------------------------------
  /** Získá rozhraní rozvržení Core
   * Vstupy: žádné.
   * Výstup: objekt API nebo null. Vedlejší účinky: bez zápisu.
   */
  function coreLayoutApi() {
    return oCoreApi?.layout || null;
  }

  //** -------------------------------------------------------------------
  /** Doplní výchozí CSS třídy o názvy z Core
   * Vstupy: žádné.
   * Výstup: objekt se jmény tříd rozvržení. Vedlejší účinky: bez zápisu.
   */
  function coreLayoutClasses() {
    const oLayoutApi = coreLayoutApi();
    return Object.assign({
      appLayout: 'hc-shared-app-core-layout',
      header: 'hc-shared-app-core-layout__header',
      toolbar: 'hc-shared-app-core-layout__toolbar',
      content: 'hc-shared-app-core-layout__content',
      view: 'hc-shared-app-core-view',
      panel: 'hc-shared-app-core-panel',
      surface: 'hc-shared-app-core-surface',
      scrollArea: 'hc-shared-app-core-scroll-area'
    }, oLayoutApi?.classes || {});
  }

  //** -------------------------------------------------------------------
  /** Nastaví CSS třídy na předaném prvku
   * Vstupy: hElement, sClasses — prvek a seznam tříd oddělený mezerami.
   * Výstup: void. Vedlejší účinky: mění classList.
   */
  function addClass(hElement, sClasses) {
    if (hElement && sClasses) String(sClasses).split(/\s+/).filter(Boolean).forEach(/** Zpracuje právě procházenou položku. Vstupy: sClass (řetězec). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */sClass => hElement.classList.add(sClass));
  }

  //** -------------------------------------------------------------------
  /** Přiřadí společné třídy Core částem aplikace
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění classList prvků.
   */
  function applyCoreLayoutPrimitives() {
    const oClasses = coreLayoutClasses();
    addClass(fnElement('wp-app'), oClasses.appLayout);
    addClass(document.querySelector('.wp-header'), oClasses.header);
    addClass(document.querySelector('.wp-tabs'), oClasses.toolbar);
    addClass(document.querySelector('.wp-main'), oClasses.content);
    document.querySelectorAll('.wp-view').forEach(/** Zpracuje právě procházenou položku. Vstupy: hView (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hView => addClass(hView, oClasses.view));
    ['wp-tab-overview', 'wp-tab-warnings'].forEach(/** Zpracuje právě procházenou položku. Vstupy: sId (řetězec). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */sId => addClass(fnElement(sId), oClasses.scrollArea));
    document.querySelectorAll('.wp-section,.wp-card,.wp-hero,.wp-forecast-board,.wp-map-section,.wp-weather-map').forEach(/** Zpracuje právě procházenou položku. Vstupy: hElement (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hElement => addClass(hElement, oClasses.surface));
  }

  //** -------------------------------------------------------------------
  /** Rozpozná kartu Mapy
   * Vstupy: sTab — identifikátor karty.
   * Výstup: boolean. Vedlejší účinky: bez zápisu.
   */
  function isWeatherMapTab(sTab) {
    return sTab === 'map';
  }

  //** -------------------------------------------------------------------
  /** Zjistí zvolenou vrstvu otevřené mapy
   * Vstupy: žádné.
   * Výstup: identifikátor vrstvy nebo null. Vedlejší účinky: čte stav aplikace.
   */
  function activeMapKind() {
    return oState.activeTab === 'map' ? oState.activeMapLayer : null;
  }

  //** -------------------------------------------------------------------
  /** Aktualizuje rozměry a naplánuje vykreslení vrstvy
   * Vstupy: sReason — důvod změny rozvržení.
   * Výstup: void. Vedlejší účinky: mění CSS a plán kreslení.
   */
  function renderActiveAfterCoreLayout(sReason = 'resize') {
    updateViewportVars();
    if (activeMapKind()) scheduleMapRender(true);
  }

  //** -------------------------------------------------------------------
  /** Předá požadavek na přepočet řadičům Core
   * Vstupy: sReason — důvod přepočtu.
   * Výstup: void. Vedlejší účinky: mění rozvržení a plán kreslení.
   */
  function refreshActiveLayout(sReason = 'manual') {
    updateViewportVars();
    try {
      oState.layoutController?.refresh?.(sReason);
    } catch (oIgnoredError) {
      try {
        oState.layoutController?.refresh?.();
      } catch (oFallbackError) {}
    }
    for (const oController of oState.layoutViewControllers) {
      try {
        oController?.refresh?.(sReason);
      } catch (oIgnoredError) {
        try {
          oController?.refresh?.();
        } catch (oFallbackError) {}
      }
    }
    renderActiveAfterCoreLayout(sReason);
  }

  //** -------------------------------------------------------------------
  /** Sloučí opakované požadavky na přepočet rozvržení
   * Vstupy: sReason — důvod přepočtu.
   * Výstup: void. Vedlejší účinky: nahrazuje časovač.
   */
  function scheduleCoreLayoutRefresh(sReason = 'resize') {
    clearTimeout(oState.layoutResizeTimer);
    oState.layoutResizeTimer = setTimeout(/** Vyvolá odloženou aktualizaci. Vstupy: žádné. Výstup: void. Vedlejší účinky: aktualizuje UI. */() => renderActiveAfterCoreLayout(sReason), 80);
  }

  //** -------------------------------------------------------------------
  /** Nastaví pozorování rozvržení a karet přes Core
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: niči staré a vytváří nové řadiče a posluchače.
   */
  function initCoreLayout() {
    applyCoreLayoutPrimitives();
    const oLayoutApi = coreLayoutApi();
    if (!oLayoutApi?.observe) throw new Error(fnWeatherTranslate('Shared App Core layout API is not available.'));
    const hApp = fnElement('wp-app');
    if (!hApp) return;
    try {
      oState.layoutController?.destroy?.();
    } catch (oIgnoredError) {}
    oState.layoutViewControllers.forEach(/** Zpracuje právě procházenou položku. Vstupy: hContent (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hContent => {
      try {
        hContent?.destroy?.();
      } catch (oIgnoredError) {}
    });
    oState.layoutViewControllers = [];

    //** -------------------------------------------------------------------
    /** Zpracuje nové rozměry pracovní plochy
     * Vstupy: oMetrics — metriky dodané Core.
     * Výstup: void. Vedlejší účinky: uloží režim do datového atributu a plánuje přepočet.
     */
    const fnOnResize = oMetrics => {
      if (oMetrics?.mode) hApp.dataset.weatherLayoutMode = oMetrics.mode;
      scheduleCoreLayoutRefresh('core-layout');
    };
    oState.layoutController = oLayoutApi.observe(hApp, {
      topOffset: 50,
      onResize: fnOnResize
    });
    document.querySelectorAll('.wp-view').forEach(/** Zpracuje právě procházenou položku. Vstupy: hView (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hView => {
      try {
        oState.layoutViewControllers.push(oLayoutApi.observe(hView, {
          heightMode: 'container',
          topOffset: 0,
          onResize: /** Předá změnu rozměrů do plánovače. Vstupy: žádné. Výstup: void. Vedlejší účinky: naplánuje nové rozvržení. */() => scheduleCoreLayoutRefresh('core-view')
        }));
      } catch (oEvent) {
        console.warn('[Weather] Core view layout observe failed:', oEvent);
      }
    });
    refreshActiveLayout('core-init');
  }

  //** -------------------------------------------------------------------
  /** Otevře nebo sbalí levou nabídku.
   * Vstupy: bOpen — požadovaný stav otevření.
   * Výstup: void. Vedlejší účinky: posune panel s ouškem, upraví přístupnost a případně vrátí fokus.
   */
  function setWeatherMobileNav(bOpen) {
    const hPanel = fnElement('wp-mobile-nav');
    const hButton = fnElement('wp-mobile-menu');
    const hDock = fnElement('wp-weather-menu-dock');
    if (!hPanel || !hButton || !hDock) return;
    if (!bOpen && hPanel.contains(document.activeElement)) hButton.focus({ preventScroll: true });
    hPanel.inert = !bOpen;
    if (bOpen) hPanel.scrollTop = 0;
    hDock.classList.toggle('is-open', bOpen);
    hButton.textContent = bOpen ? '‹' : '›';
    hButton.setAttribute('aria-expanded', String(bOpen));
    const sLabel = fnWeatherTranslate(bOpen ? 'Close' : 'Open menu');
    hButton.setAttribute('aria-label', sLabel);
    hButton.title = sLabel;
  }

  //** -------------------------------------------------------------------
  /** Přesune ovladače mapy a připraví levou výsuvnou nabídku.
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: přesune ovladače do panelu a připojí posluchače.
   */
  function prepareWeatherControls() {
    const hApp = fnElement('wp-app');
    const hHeader = hApp?.querySelector('.wp-header');
    const hTabs = hHeader?.querySelector('.wp-tabs');
    const hActions = hHeader?.querySelector('.wp-header-actions');
    if (hApp && hTabs && hActions) {
      const hDock = document.createElement('div');
      hDock.id = 'wp-weather-menu-dock';
      const hRail = document.createElement('div');
      hRail.className = 'wp-weather-menu-rail';
      const hButton = document.createElement('button');
      hButton.type = 'button';
      hButton.id = 'wp-mobile-menu';
      hButton.setAttribute('aria-controls', 'wp-mobile-nav');

      const hPanel = document.createElement('aside');
      hPanel.id = 'wp-mobile-nav';
      const hHeading = document.createElement('h3');
      hHeading.id = 'wp-weather-menu-title';
      hHeading.textContent = fnWeatherTranslate('Menu');
      hPanel.setAttribute('aria-labelledby', hHeading.id);
      const hHome = fnElement('wp-map-home');
      const hBackground = fnElement('wp-background-settings');
      hPanel.append(hHeading, hBackground, hHome, hTabs, hActions);
      hBackground.hidden = false;
      hRail.append(hButton, hPanel);
      hDock.append(hRail);
      hHeader.after(hDock);
      setWeatherMobileNav(false);

      /** Přepne nabídku. Vstupy: žádné. Výstup: void. Vedlejší účinky: otevře nebo zavře panel. */
      hButton.onclick = () => setWeatherMobileNav(!hDock.classList.contains('is-open'));
      /** Zavře otevřený panel klávesou Escape. Vstup: událost klávesy. Výstup: void. Vedlejší účinky: mění stav panelu a fokus. */
      hDock.addEventListener('keydown', oEvent => {
        if (oEvent.key !== 'Escape' || !hDock.classList.contains('is-open')) return;
        oEvent.preventDefault();
        setWeatherMobileNav(false);
      });
      /** Sbalí nabídku při kliknutí mimo panel. Vstup: událost ukazatele. Výstup: void. Vedlejší účinky: případně sbalí panel. */
      hApp.addEventListener('pointerdown', oEvent => {
        if (hDock.classList.contains('is-open') && !hDock.contains(oEvent.target)) setWeatherMobileNav(false);
      });
    }
    const hMap = fnElement('wp-weather-map'),
      hControls = document.querySelector('.wp-map-headline-controls');
    if (hMap && hControls) {
      const hMapMenu = hControls.querySelector('#wp-map-menu');
      fnElement('wp-mobile-nav')?.append(hMapMenu);
      for (const [sKind, sSelector] of [['wind', '.wp-wind-levels'], ['aladin', '.wp-aladin-metrics'], ['synoptic', '.wp-synoptic-options']]) {
        const hOptions = hControls.querySelector(sSelector);
        hOptions.dataset.mapLayerOptions = sKind;
        hOptions.hidden = true;
        hMapMenu.append(hOptions);
      }
      hControls.querySelectorAll('.wp-layer-controls').forEach(/** Zpracuje právě procházenou položku. Vstupy: hElement (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hElement => {
        const hButton2 = document.createElement('button');
        hButton2.type = 'button';
        hButton2.className = 'wp-compact-tools-toggle';
        hButton2.textContent = '⋯';
        hButton2.setAttribute('aria-label', fnWeatherTranslate('Show timeline and levels'));
        hButton2.setAttribute('title', fnWeatherTranslate('Show timeline and levels'));
        hButton2.setAttribute('aria-expanded', 'false');
        hButton2.addEventListener('click',
        /** Obslouží registrovanou událost ovládání
         * Vstupy: žádné.
         * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
         */
        () => {
          const bOpen = !hElement.classList.contains('is-expanded');
          hElement.classList.toggle('is-expanded', bOpen);
          hButton2.setAttribute('aria-expanded', String(bOpen));
          hButton2.setAttribute('aria-label', fnWeatherTranslate(bOpen ? 'Hide timeline and levels' : 'Show timeline and levels'));
          hButton2.title = fnWeatherTranslate(bOpen ? 'Hide timeline and levels' : 'Show timeline and levels');
        });
        hElement.append(hButton2);
        hMap.append(hElement);
      });
      const hPicker = fnElement('wp-basemap-picker');
      const hQuick = fnElement('wp-menu-style').cloneNode(true);
      hQuick.id = 'wp-quick-style';
      hQuick.title = fnWeatherTranslate('Choose map background');
      hPicker.append(hQuick);
      prepareMapWindows(hMap);
    }
  }

  //** -------------------------------------------------------------------
  /** Vytvoří samostatnou vrstvu oken nad mapou a přesune do ní detaily vrstev.
   * Vstupy: hMap — mapa.
   * Výstup: void. Vedlejší účinky: přesune obsah a připojí posluchače.
   */
  function prepareMapWindows(hMap) {
    const hSection = hMap.closest('.wp-weather-map-section');
    const hOverlay = document.createElement('div');
    hOverlay.id = 'wp-map-windows';
    hMap.after(hOverlay);
    const oObserver = new ResizeObserver(syncMapWindows);
    oObserver.observe(hOverlay);

    hSection.querySelectorAll('.wp-map-layer-detail').forEach(/** Připraví detail vrstvy. Vstupy: hDetail — původní sekce. Výstup: void. Vedlejší účinky: přesune legendu a detail. */hDetail => {
      const sKind = hDetail.dataset.layerDetail;
      hDetail.id = 'wp-tendency-' + sKind;
      const hLegend = hMap.querySelector('.wp-map-legend[data-layer-detail="' + sKind + '"]');
      if (hLegend) {
        hLegend.classList.remove('wp-map-legend');
        hLegend.classList.add('wp-map-window-legend');
        hLegend.hidden = false;
        hDetail.append(hLegend);
      }
      hOverlay.append(hDetail);
      setupMapWindow(hDetail, sKind);
    });
  }

  //** -------------------------------------------------------------------
  /** Přidá společnou lištu, sbalení legendy či zavření bodu a přesun okna myší, dotykem i klávesnicí.
   * Vstupy: hWindow — okno, sKind — identifikátor paletky, fnClose — volitelná obsluha zavření bodu. Bez ní vznikne sbalitelná legenda.
   * Výstup: prvek s obsahem. Vedlejší účinky: mění DOM a registruje posluchače.
   */
  function setupMapWindow(hWindow, sKind, fnClose) {
    const hOverlay = hWindow.parentElement;
    const hBody = document.createElement('div');
    hBody.className = 'wp-map-window-body';
    hBody.append(...hWindow.childNodes);
    const hHeading = document.createElement('div');
    hHeading.className = 'wp-map-window-heading';
    const bLegend = !fnClose;
    const hTitle = document.createElement(bLegend ? 'button' : 'strong');
    hTitle.id = hWindow.id + '-title';
    hTitle.textContent = fnWeatherTranslate(MAP_WINDOW_DEFAULTS[sKind].title);
    const hHandle = bLegend ? document.createElement('button') : hTitle;
    hHandle.className = 'wp-map-window-handle';
    hHeading.append(hTitle);
    if (bLegend) {
      hWindow.classList.add('wp-map-legend-window');
      hBody.id = hWindow.id + '-body';
      hBody.hidden = true;
      hTitle.type = 'button';
      hTitle.className = 'wp-legend-disclosure';
      hTitle.setAttribute('aria-controls', hBody.id);
      hTitle.setAttribute('aria-expanded', 'false');
      hTitle.addEventListener('click', /** Přepne obsah legendy. Vstupy: žádné. Výstup: void. Vedlejší účinky: změní viditelnost a rozměry okna. */() => {
        hBody.hidden = !hBody.hidden;
        hTitle.setAttribute('aria-expanded', String(!hBody.hidden));
        fnPosition();
      });
      hHandle.type = 'button';
      hHandle.classList.add('wp-legend-move');
      hHandle.textContent = '✥';
      hHandle.title = fnWeatherTranslate('Move legend');
      hHandle.setAttribute('aria-label', hHandle.title);
      hHeading.append(hHandle);
    } else {
      hHandle.tabIndex = 0;
      const hClose = document.createElement('button');
      hClose.type = 'button';
      hClose.textContent = '×';
      hClose.className = 'wp-map-window-close';
      hClose.title = fnWeatherTranslate('Close');
      hClose.setAttribute('aria-label', hClose.title);
      hClose.addEventListener('click', fnClose);
      hHeading.append(hClose);
    }
    hWindow.append(hHeading, hBody);
    hWindow.classList.add('wp-map-info-window');
    hWindow.setAttribute('role', 'group');
    hWindow.setAttribute('aria-labelledby', hTitle.id);

    let oDrag = null;
    let oWrite = Promise.resolve();

    //** -------------------------------------------------------------------
    /** Vypočte prostor, kterým může okno cestovat. Vstupy: žádné. Výstup: šířka a výška v pixelech. Vedlejší účinky: čte rozměry. */
    const fnTravel = () => ({
      nWidth: Math.max(0, hOverlay.clientWidth - hWindow.offsetWidth - 16),
      nHeight: Math.max(0, hOverlay.clientHeight - hWindow.offsetHeight - 16)
    });

    //** -------------------------------------------------------------------
    /** Přepočte uložené poměry na pixely. Vstupy: žádné. Výstup: void. Vedlejší účinky: posune okno do viditelných hranic mapy. */
    const fnPosition = () => {
      if (hWindow.hidden || !hWindow.offsetWidth) return;
      const oPosition = oState.mapWindowPositions[sKind] || MAP_WINDOW_DEFAULTS[sKind];
      const { nWidth, nHeight } = fnTravel();
      // Legenda používá kotvu nezávislou na velikosti obsahu. U okrajů se pouze dočasně přisune dovnitř.
      hWindow.style.left = (8 + Math.min(nWidth, (bLegend ? hOverlay.clientWidth - 16 : nWidth) * oPosition.x)) + 'px';
      hWindow.style.top = (8 + Math.min(nHeight, (bLegend ? hOverlay.clientHeight - 16 : nHeight) * oPosition.y)) + 'px';
    };

    //** -------------------------------------------------------------------
    /** Převede posun na poměrnou pozici. Vstupy: nLeft a nTop — souřadnice v pixelech. Výstup: void. Vedlejší účinky: aktualizuje pozici v paměti i DOM. */
    const fnMove = (nLeft, nTop) => {
      const oPrevious = oState.mapWindowPositions[sKind] || MAP_WINDOW_DEFAULTS[sKind];
      const { nWidth, nHeight } = fnTravel();
      const nX = nWidth && nLeft !== hWindow.offsetLeft
        ? Math.max(0, Math.min(nWidth, nLeft - 8)) / (bLegend ? hOverlay.clientWidth - 16 : nWidth) : oPrevious.x;
      const nY = nHeight && nTop !== hWindow.offsetTop
        ? Math.max(0, Math.min(nHeight, nTop - 8)) / (bLegend ? hOverlay.clientHeight - 16 : nHeight) : oPrevious.y;
      if (nX === oPrevious.x && nY === oPrevious.y) return;
      oState.mapWindowPositions[sKind] = { x: nX, y: nY };
      fnPosition();
    };

    //** -------------------------------------------------------------------
    /** Zařadí poslední přesun k zápisu. Vstupy: žádné. Výstup: void. Vedlejší účinky: serializuje požadavky této paletky. */
    const fnSave = () => {
      const oPosition = oState.mapWindowPositions[sKind];
      if (!oPosition) return;
      oWrite = oWrite.then(/** Uloží pozici. Vstupy: žádné. Výstup: Promise. Vedlejší účinky: zapíše osobní konfiguraci. */() => fnWeatherApi('/api/map-window-position', {
        method: 'PUT',
        body: JSON.stringify({ window: sKind, ...oPosition })
      })).catch(showError);
    };

    //** -------------------------------------------------------------------
    /** Přenese okno do popředí. Vstupy: žádné. Výstup: void. Vedlejší účinky: mění pořadí vykreslení oken. */
    const fnRaise = () => {
      const nTopOrder = Number(hOverlay.dataset.windowOrder || 0) + 1;
      hOverlay.dataset.windowOrder = String(nTopOrder);
      hWindow.style.zIndex = String(nTopOrder);
      syncMapWindows();
    };
    const oObserver = new ResizeObserver(fnPosition);
    oObserver.observe(hOverlay);
    oObserver.observe(hWindow);
    hWindow.addEventListener('focusin', fnRaise);
    hWindow.addEventListener('pointerdown', fnRaise);
    hWindow.addEventListener('wp-position-map-window', fnPosition);
    hHandle.addEventListener('pointerdown', /** Zahájí přesun okna. Vstupy: oEvent — událost ukazatele. Výstup: void. Vedlejší účinky: zachytí ukazatel a uloží výchozí pozici. */oEvent => {
      if (oEvent.button !== 0 || oDrag) return;
      oDrag = {
        oPosition: oState.mapWindowPositions[sKind],
        nId: oEvent.pointerId,
        nLeft: hWindow.offsetLeft,
        nTop: hWindow.offsetTop,
        nX: oEvent.clientX,
        nY: oEvent.clientY
      };
      hHandle.setPointerCapture(oEvent.pointerId);
    });
    hHandle.addEventListener('pointermove', /** Posune tažené okno. Vstupy: oEvent — aktuální pozice ukazatele. Výstup: void. Vedlejší účinky: aktualizuje souřadnice. */oEvent => {
      if (oDrag?.nId !== oEvent.pointerId) return;
      fnMove(oDrag.nLeft + oEvent.clientX - oDrag.nX, oDrag.nTop + oEvent.clientY - oDrag.nY);
    });
    hHandle.addEventListener('lostpointercapture', /** Dokončí přesun. Vstupy: žádné. Výstup: void. Vedlejší účinky: uloží pozici po skončení tažení. */() => {
      if (oDrag && oDrag.oPosition !== oState.mapWindowPositions[sKind]) fnSave();
      oDrag = null;
    });
    hHandle.addEventListener('keydown', /** Posune okno šipkou. Vstupy: oEvent — stisk klávesy. Výstup: void. Vedlejší účinky: aktualizuje souřadnice a potlačí posuv stránky. */oEvent => {
      const aStep = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[oEvent.key];
      if (!Array.isArray(aStep)) return;
      oEvent.preventDefault();
      const oPosition = oState.mapWindowPositions[sKind];
      fnMove(hWindow.offsetLeft + aStep[0], hWindow.offsetTop + aStep[1]);
      if (oPosition !== oState.mapWindowPositions[sKind]) fnSave();
    });
    hWindow.addEventListener('wp-reveal-map-window', /** Připraví právě otevřené okno. Vstupy: žádné. Výstup: void. Vedlejší účinky: nastaví pozici a pořadí. */() => {
      fnRaise();
      fnPosition();
    });
    return hBody;
  }

  //** -------------------------------------------------------------------
  /** Otevře nebo přenese do popředí mapové okno.
   * Vstupy: hWindow — detail vrstvy nebo bodu.
   * Výstup: void. Vedlejší účinky: zpřístupní a přemístí okno.
   */
  function revealMapDetail(hWindow) {
    hWindow.hidden = false;
    hWindow.dataset.opened = '1';
    hWindow.dispatchEvent(new Event('wp-reveal-map-window'));
  }

  //** -------------------------------------------------------------------
  /** Ověří, zda má uživatel paletku povolenou.
   * Vstupy: sKind — identifikátor paletky. Výstup: boolean. Vedlejší účinky: žádné.
   */
  function isMapWindowEnabled(sKind) {
    return !oState.settings?.hiddenMapWindows?.includes(sKind);
  }

  //** -------------------------------------------------------------------
  /** Na omezené ploše zobrazí vždy jen paletku v popředí.
   * Vstupy: žádné. Výstup: void. Vedlejší účinky: přepočte viditelnost paletek.
   */
  function syncMapWindows() {
    const hOverlay = fnElement('wp-map-windows');
    if (!hOverlay?.clientWidth) return;
    const bCompact = hOverlay.clientWidth < 790 || hOverlay.clientHeight < 420;
    hOverlay.classList.toggle('is-compact', bCompact);
    const aOpen = [...hOverlay.querySelectorAll('.wp-map-info-window:not([hidden])')];
    const hFront = bCompact ? aOpen.sort(/** Seřadí podle pořadí vykreslení. Vstupy: hFirst a hSecond — paletky. Výstup: číselný rozdíl. Vedlejší účinky: žádné. */(hFirst, hSecond) => Number(hSecond.style.zIndex) - Number(hFirst.style.zIndex))[0] : null;
    for (const hWindow of hOverlay.children) hWindow.classList.toggle('is-background-window', Boolean(hFront && hWindow !== hFront));
  }

  //** -------------------------------------------------------------------
  /** Promítne viditelnost vrstev a osobní předvolby do otevřených paletek.
   * Vstupy: sSelected — vybraná vrstva nebo null, bRaise — příznak změny aktivní vrstvy.
   * Výstup: void. Vedlejší účinky: zavře zakázané paletky a podle potřeby zobrazí vybraný detail.
   */
  function syncLayerWindows(sSelected, bRaise = false) {
    for (const hDetail of document.querySelectorAll('#wp-map-windows [data-layer-detail]')) {
      const sKind = hDetail.dataset.layerDetail;
      if (!oState.layerVisible[sKind] || !isMapWindowEnabled(sKind)) {
        hDetail.hidden = true;
        delete hDetail.dataset.opened;
      } else if (sKind === sSelected && (!hDetail.dataset.opened || (bRaise && !hDetail.hidden))) {
        revealMapDetail(hDetail);
      }
    }
    if (!isMapWindowEnabled('point')) {
      oState.pickedMapPoint = null;
      const hPoint = fnElement('wp-map-point-window');
      const hMarker = fnElement('wp-weather-map')?.querySelector('.wp-picked-marker');
      if (hPoint) hPoint.hidden = true;
      if (hMarker) hMarker.hidden = true;
    }
    syncMapWindows();
  }

  const oWorkspaceWrites = new Map();

  //** -------------------------------------------------------------------
  /** Uloží změněnou osobní volbu na server bez přepsání ostatních nastavení.
   * Vstupy: sSetting — klíč předvolby, oValue — její hodnota.
   * Výstup: void. Vedlejší účinky: řadí zápisy stejného klíče a oznamuje chybu.
   */
  function saveWorkspacePreference(sSetting, oValue) {
    const sBody = JSON.stringify({ setting: sSetting, value: oValue });
    const oPrevious = oWorkspaceWrites.get(sSetting);
    if (oPrevious?.body === sBody) return;
    const oNext = { body: sBody, pending: null };
    oNext.pending = (oPrevious?.pending || Promise.resolve()).then(
      /** Zapíše poslední čekající hodnotu. Vstupy: žádné. Výstup: Promise nebo void. Vedlejší účinky: síťový požadavek s CSRF. */
      () => {
        if (oWorkspaceWrites.get(sSetting) === oNext) return fnWeatherApi('/api/workspace-preference', { method: 'PUT', keepalive: true, body: sBody });
      }
    ).catch(/** Ohlásí chybu zápisu. Vstupy: oError — chyba API. Výstup: void. Vedlejší účinky: umožní opakovat zápis. */oError => {
      if (oWorkspaceWrites.get(sSetting) !== oNext) return;
      oWorkspaceWrites.delete(sSetting);
      if (oCoreApi?.notifications?.error) oCoreApi.notifications.error(fnWeatherTranslate('Could not save map preferences.'));
      console.warn('[Weather] Workspace preference failed:', oError);
    });
    oWorkspaceWrites.set(sSetting, oNext);
  }

  //** -------------------------------------------------------------------
  /** Obnoví osobní volby před prvním vykreslením.
   * Vstupy: oWorkspace — ověřené předvolby z Nextcloudu. Výstup: void.
   * Vedlejší účinky: mění kartu, stav mapy a ovládací prvky.
   */
  function restoreWorkspace(oWorkspace) {
    if (oWorkspace.tab && !oWorkspaceWrites.has('tab')) oState.activeTab = oWorkspace.tab;
    if (oWorkspace.layers && !oWorkspaceWrites.has('layers')) {
      oState.activeMapLayer = oWorkspace.layers.active;
      for (const sKind of WEATHER_LAYERS) oState.layerVisible[sKind] = oWorkspace.layers.enabled.includes(sKind);
    }
    oState.digitalZoom = oWorkspace.digitalZoom !== false;
    if (oWorkspace.style && !oWorkspaceWrites.has('style')) oState.mapStyles.weather = oWorkspace.style;
    refreshMapProviderOptions();
    if (oWorkspace.windLevel && !oWorkspaceWrites.has('windLevel')) setWindLevel(oWorkspace.windLevel);
    if (oWorkspace.aladinMetric && !oWorkspaceWrites.has('aladinMetric')) setAladinMetric(oWorkspace.aladinMetric);
    if (oWorkspace.synopticOptions && !oWorkspaceWrites.has('synopticOptions')) {
      for (const hControl of document.querySelectorAll('[data-synoptic-option]')) hControl.checked = oWorkspace.synopticOptions.includes(hControl.dataset.synopticOption);
    }
    if (oWorkspace.viewport && !oWorkspaceWrites.has('viewport')) oState.mapViews.weather = oWorkspace.viewport;
    if (oWorkspace.tab === 'map' || oWorkspace.viewport) oState.locationAutoStarted = true;
  }

  //** -------------------------------------------------------------------
  /** Uloží ručně nastavený pohled bez průběžných vzorků geolokace.
   * Vstupy: žádné. Výstup: void. Vedlejší účinky: ukládá střed a přiblížení mapy.
   */
  function saveWorkspaceViewport() {
    const oView = oState.mapViews.weather;
    if (!oView || oState.locationFollow?.isEnabled?.()) return;
    saveWorkspacePreference('viewport', {
      lat: Number(fnRound(oView.lat, 7)),
      lon: ((oView.lon + 540) % 360 + 360) % 360 - 180,
      zoom: oView.zoom
    });
  }

  //** -------------------------------------------------------------------
  /** Spustí ovládání, rozvržení, nastavení a první předpověď
   * Vstupy: žádné.
   * Výstup: Promise<void>. Vedlejší účinky: váže události, čte nastavení a předpověď ze serveru, mění UI.
   */
  async function init() {
    prepareWeatherControls();
    updateViewportVars();
    bind();
    initCoreLayout();
    try {
      oState.settings = await fnWeatherApi('/api/settings');
      oState.mapWindowPositions = oState.settings.mapWindowPositions || {};
      document.querySelectorAll('#wp-map-windows .wp-map-info-window').forEach(/** Obnoví uloženou pozici paletky. Vstupy: hWindow — paletka. Výstup: void. Vedlejší účinky: vyvolá přepočet polohy. */hWindow => hWindow.dispatchEvent(new Event('wp-position-map-window')));
      syncLayerWindows(activeMapKind());
      await refreshCoreMapProviderState();
      restoreWorkspace(oState.settings.workspace || {});
      oState.savedLocations = oState.settings.savedLocations || [];
      renderSettings();
      await resolveLocationAndLoad();
      if (!oState.currentLocation) openTab(oState.activeTab);
      loadAdminSettings();
    } catch (oEvent) {
      showError(oEvent);
    }
  }

  //** -------------------------------------------------------------------
  /** Připojí posluchače interakcí aplikace
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: registruje události na DOM a okně.
   */
  function bind() {
    document.querySelectorAll('.wp-tabs button').forEach(/** Zpracuje právě procházenou položku. Vstupy: hTab (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hTab => hTab.addEventListener('click', /** Předá událost ovládání do funkce Počasí. Vstupy: žádné. Výstup: void nebo Promise<void>. Vedlejší účinky: může změnit DOM, stav nebo požádat o data. */() => {
      openTab(hTab.dataset.tab);
      saveWorkspacePreference('tab', oState.activeTab);
    }));
    fnElement('wp-settings-button')?.addEventListener('click', openSettings);
    fnElement('wp-settings-x')?.addEventListener('click', closeSettings);
    fnElement('wp-open-admin-location')?.addEventListener('click', /** Předá událost ovládání do funkce Počasí. Vstupy: žádné. Výstup: void nebo Promise<void>. Vedlejší účinky: může změnit DOM, stav nebo požádat o data. */() => openSettingsTab('admin'));
    document.querySelectorAll('[data-open-core-map-cache]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => hButton.addEventListener('click', openCoreMapCacheSettings));
    initSettingsDialogDrag();
    const hOverlay = fnElement('wp-settings-overlay'),
      hModal = hOverlay?.querySelector('.wp-modal');
    hOverlay?.addEventListener('click',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      if (oEvent.target === hOverlay) closeSettings();
    });
    hOverlay?.addEventListener('keydown',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      if (oEvent.key === 'Escape') {
        oEvent.preventDefault();
        closeSettings();
        return;
      }
      if (oEvent.key !== 'Tab' || !hModal) return;
      const aItems = [...hModal.querySelectorAll(sFocusableSelector)].filter(/** Rozhodne o ponechání položky. Vstupy: hElement (prvek DOM). Výstup: boolean. Vedlejší účinky: bez zápisu. */hElement => hElement.offsetParent !== null);
      if (!aItems.length) return;
      const hFirst = aItems[0],
        hLast = aItems[aItems.length - 1];
      if (oEvent.shiftKey && document.activeElement === hFirst) {
        oEvent.preventDefault();
        hLast.focus();
      } else if (!oEvent.shiftKey && document.activeElement === hLast) {
        oEvent.preventDefault();
        hFirst.focus();
      }
    });
    fnElement('wp-save-settings')?.addEventListener('click', saveActiveSettings);
    fnElement('wp-location-button')?.addEventListener('click', toggleLocationPopover);
    fnElement('wp-location-search')?.addEventListener('input', debounce(searchLocations, 250));
    fnElement('wp-save-current-location')?.addEventListener('click', saveCurrentLocation);
    fnElement('wp-admin-use-current')?.addEventListener('click', saveAdminFromCurrent);
    fnElement('wp-admin-location-search')?.addEventListener('input', debounce(searchAdminLocations, 250));
    fnElement('wp-radar-play')?.addEventListener('click', toggleRadarPlay);
    fnElement('wp-radar-slider')?.addEventListener('input',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      stopRadar();
      showRadarFrame(Number(oEvent.target.value));
    });
    fnElement('wp-wind-play')?.addEventListener('click', toggleWindPlay);
    fnElement('wp-wind-slider')?.addEventListener('input',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      stopWindPlay();
      oState.windIndex = Number(oEvent.target.value);
      renderWindMap(false);
      renderWind();
    });
    document.querySelectorAll('[data-wind-level]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => hButton.addEventListener('click', /** Předá událost ovládání do funkce Počasí. Vstupy: žádné. Výstup: void nebo Promise<void>. Vedlejší účinky: může změnit DOM, stav nebo požádat o data. */() => {
      setWindLevel(hButton.dataset.windLevel);
      saveWorkspacePreference('windLevel', oState.windLevel);
    }));
    fnElement('wp-storm-play')?.addEventListener('click', toggleStormPlay);
    fnElement('wp-storm-slider')?.addEventListener('input',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      stopStormPlay();
      oState.stormIndex = Number(oEvent.target.value);
      renderStormMapFrame();
      renderStorms();
    });
    fnElement('wp-aladin-play')?.addEventListener('click', toggleAladinPlay);
    fnElement('wp-aladin-slider')?.addEventListener('input',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      stopAladinPlay();
      oState.aladinIndex = Number(oEvent.target.value);
      renderAladinMapFrame();
    });
    bindSynopticControls();
    document.querySelectorAll('[data-aladin-metric]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => hButton.addEventListener('click', /** Předá událost ovládání do funkce Počasí. Vstupy: žádné. Výstup: void nebo Promise<void>. Vedlejší účinky: může změnit DOM, stav nebo požádat o data. */() => {
      setAladinMetric(hButton.dataset.aladinMetric);
      saveWorkspacePreference('aladinMetric', oState.aladinMetric);
    }));
    document.querySelectorAll('[data-detail-toggle]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => hButton.addEventListener('click',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: žádné.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    () => {
      const hDetail = hButton.closest('.wp-map-layer-detail'),
        bOpen = !hDetail.classList.contains('is-expanded');
      hDetail.classList.toggle('is-expanded', bOpen);
      hButton.setAttribute('aria-expanded', String(bOpen));
      refreshActiveLayout('detail-toggle');
    }));
    document.querySelectorAll('[data-map-zoom-in]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => hButton.addEventListener('click', /** Předá událost ovládání do funkce Počasí. Vstupy: žádné. Výstup: void nebo Promise<void>. Vedlejší účinky: může změnit DOM, stav nebo požádat o data. */() => changeMapZoom(hButton.dataset.mapZoomIn, 1)));
    document.querySelectorAll('[data-map-zoom-out]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => hButton.addEventListener('click', /** Předá událost ovládání do funkce Počasí. Vstupy: žádné. Výstup: void nebo Promise<void>. Vedlejší účinky: může změnit DOM, stav nebo požádat o data. */() => changeMapZoom(hButton.dataset.mapZoomOut, -1)));
    document.querySelectorAll('[data-map-reset]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => hButton.addEventListener('click', /** Předá událost ovládání do funkce Počasí. Vstupy: žádné. Výstup: void nebo Promise<void>. Vedlejší účinky: může změnit DOM, stav nebo požádat o data. */() => resetMapView(hButton.dataset.mapReset, true)));
    for (const hSelect of document.querySelectorAll('[data-map-style]')) {
      hSelect.addEventListener('change', changeWeatherBackground);
    }
    document.querySelectorAll('[data-external-map]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hLink (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hLink => hLink.addEventListener('click',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      oEvent.preventDefault();
      openMapProvider(hLink.dataset.externalMap, hLink.dataset.mapKind);
    }));
    bindUnifiedMapInteractions();
    document.querySelectorAll('input[name="location-mode"]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hRadio (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hRadio => hRadio.addEventListener('change',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: žádné.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    () => {
      toggleManual();
      updateUserDefaultSummary();
    }));
    document.querySelectorAll('[data-settings-tab]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => hButton.addEventListener('click', /** Předá událost ovládání do funkce Počasí. Vstupy: žádné. Výstup: void nebo Promise<void>. Vedlejší účinky: může změnit DOM, stav nebo požádat o data. */() => openSettingsTab(hButton.dataset.settingsTab)));
    document.addEventListener('keydown',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      if (oEvent.key === 'Escape') {
        const hPopover = fnElement('wp-location-popover');
        if (hPopover && !hPopover.hidden) {
          hideLocationPopover(true);
        }
      }
    });
    document.addEventListener('click',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      const hPopover = fnElement('wp-location-popover');
      if (hPopover && !hPopover.hidden && !hPopover.contains(oEvent.target) && oEvent.target !== fnElement('wp-location-button')) hideLocationPopover(false);
      const hResults = fnElement('wp-floating-location-results');
      if (hResults && !hResults.hidden && !hResults.contains(oEvent.target) && oState.floatingLocationAnchor !== oEvent.target) hideFloatingLocationResults();
    });
    const fnOnViewport = debounce(/** Spustí odloženou reakci na změnu rozměrů. Vstupy: žádné. Výstup: void. Vedlejší účinky: upraví rozvržení nebo plán kreslení. */() => {
      refreshActiveLayout('window');
    }, 120);
    window.addEventListener('resize', fnOnViewport);
    window.visualViewport?.addEventListener('resize', fnOnViewport);
    window.visualViewport?.addEventListener('scroll', /** Předá událost ovládání do funkce Počasí. Vstupy: žádné. Výstup: void nebo Promise<void>. Vedlejší účinky: může změnit DOM, stav nebo požádat o data. */() => scheduleCoreLayoutRefresh('viewport-scroll'));
  }

  //** -------------------------------------------------------------------
  /** Posune nabídku tak, aby byla vybraná karta vidět
   * Vstupy: hButton — tlačítko karty.
   * Výstup: void. Vedlejší účinky: mění pozici posuvu.
   */
  function centerActiveTabButton(hButton) {
    const hTabs = hButton?.closest?.('.wp-tabs');
    if (!hButton || !hTabs) return;
    try {
      const nLeft = hButton.offsetLeft - (hTabs.clientWidth - hButton.offsetWidth) / 2;
      hTabs.scrollTo({
        left: Math.max(0, nLeft),
        behavior: 'smooth'
      });
    } catch (oIgnoredError) {
      try {
        hTabs.scrollLeft = Math.max(0, hButton.offsetLeft - (hTabs.clientWidth - hButton.offsetWidth) / 2);
      } catch (oFallbackError) {}
    }
  }

  //** -------------------------------------------------------------------
  /** Přepne kartu a obsluhu mapových vrstev
   * Vstupy: sTab — identifikátor karty.
   * Výstup: void. Vedlejší účinky: mění UI, časovače a stav, může číst data a požádat o polohu.
   */
  function openTab(sTab) {
    oState.activeTab = sTab;
    fnElement('wp-app')?.classList.toggle('is-weather-map', sTab === 'map');
    const hMapMenu = fnElement('wp-map-menu');
    if (hMapMenu) hMapMenu.hidden = sTab !== 'map';
    const hHome = fnElement('wp-map-home');
    if (hHome) hHome.hidden = sTab !== 'map';
    setWeatherMobileNav(false);
    document.querySelectorAll('.wp-tabs button').forEach(/** Zpracuje právě procházenou položku. Vstupy: hTab (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hTab => {
      const bActive = hTab.dataset.tab === sTab;
      hTab.classList.toggle('active', bActive);
      if (bActive) centerActiveTabButton(hTab);
    });
    const sView = sTab === 'map' ? 'weather-map' : sTab;
    document.querySelectorAll('.wp-view').forEach(/** Zpracuje právě procházenou položku. Vstupy: hView (prvek DOM). Výstup: výsledek uvedeného výrazu. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hView => hView.hidden = hView.dataset.view !== sView);
    const oApp = fnElement('wp-app');
    if (oApp && window.matchMedia('(max-width:760px), (orientation:landscape) and (max-height:620px)').matches) oApp.scrollTop = 0;
    refreshActiveLayout('tab-before-load');
    if (sTab === 'map') {
      const sLayer = oState.activeMapLayer || 'radar';
      setWeatherMapLayer(sLayer, false);
      for (const sKind of WEATHER_LAYERS) if (oState.layerVisible[sKind]) ensureActiveMapLayerData(sKind);
      renderMapKind(sLayer, true);
      // The first Map click authorizes the browser location prompt. A denied
      // or unavailable location leaves the selected/default map usable.
      if (!oState.locationAutoStarted) {
        oState.locationAutoStarted = true;
        startLocationTracking(true);
      }
    } else {
      stopRadar();
      stopWindPlay();
      stopStormPlay();
      stopAladinPlay();
      stopSynoptic();
      stopWindAnimation();
      clearTimeout(oState.mapDataTimer);
      clearTimeout(oState.aladinLoadTimer);
    }
    requestAnimationFrame(/** Naváže stav rozhraní po vykreslení. Vstupy: žádné. Výstup: void. Vedlejší účinky: mění zaměření nebo rozvržení. */() => refreshActiveLayout('tab-after-load'));
  }

  //** -------------------------------------------------------------------
  /** Určí společný klíč mapového podkladu
   * Vstupy: sKind — identifikátor mapy nebo vrstvy.
   * Výstup: klíč mapy. Vedlejší účinky: bez zápisu.
   */
  function sharedMapKey(sKind) {
    return ['weather', 'map'].includes(sKind) || WEATHER_LAYERS.includes(sKind) ? 'weather' : sKind;
  }

  //** -------------------------------------------------------------------
  /** Určí existující aktivní vrstvu
   * Vstupy: sKind — požadovaný identifikátor vrstvy.
   * Výstup: platný klíč vrstvy. Vedlejší účinky: čte stav.
   */
  function sharedMapLayer(sKind) {
    return WEATHER_LAYERS.includes(sKind) ? sKind : oState.activeMapLayer || 'radar';
  }

  //** -------------------------------------------------------------------
  /** Najde mapu zadané vrstvy
   * Vstupy: sKind — identifikátor vrstvy.
   * Výstup: prvek mapy nebo null. Vedlejší účinky: čte DOM.
   */
  function mapElement(sKind) {
    return fnElement('wp-weather-map') || fnElement(`wp-${sKind === 'storms' ? 'storm' : sKind}-map`);
  }

  //** -------------------------------------------------------------------
  /** Najde kontejner dlaždic podkladu
   * Vstupy: sKind — identifikátor vrstvy.
   * Výstup: prvek podkladu nebo null. Vedlejší účinky: čte DOM.
   */
  function mapBaseElement(sKind) {
    return fnElement('wp-weather-base-layer') || fnElement(`wp-${sKind === 'storms' ? 'storm' : sKind}-base`) || fnElement('wp-osm-layer');
  }

  //** -------------------------------------------------------------------
  /** Najde značku polohy na mapě
   * Vstupy: sKind — identifikátor vrstvy.
   * Výstup: prvek značky nebo null. Vedlejší účinky: čte DOM.
   */
  function mapMarkerElement(sKind) {
    return fnElement('wp-weather-marker') || fnElement(`wp-${sKind === 'storms' ? 'storm' : sKind}-marker`);
  }

  //** -------------------------------------------------------------------
  /** Překreslí aktivní meteorologické vrstvy
   * Vstupy: bReset — příznak obnovy.
   * Výstup: void. Vedlejší účinky: mění mapu a plánuje načítání.
   */
  function renderActiveWeatherLayer(bReset = false) {
    const sLayer = activeMapKind() || oState.activeMapLayer || 'radar';
    renderMapKind(sLayer, bReset);
  }

  //** -------------------------------------------------------------------
  /** Rozhodne, zda je daná vrstva právě vidět
   * Vstupy: sKind — identifikátor vrstvy.
   * Výstup: boolean. Vedlejší účinky: čte stav.
   */
  function layerIsVisible(sKind) {
    return oState.activeTab === 'map' && Boolean(oState.layerVisible[sKind]);
  }

  //** -------------------------------------------------------------------
  /** Spustí načtení dat zvolené vrstvy
   * Vstupy: sLayer — identifikátor vrstvy.
   * Výstup: void. Vedlejší účinky: může spustit síťový požadavek nebo časovač.
   */
  function ensureActiveMapLayerData(sLayer) {
    if (sLayer === 'radar') ensureRadar();else if (sLayer === 'wind') ensureWindMap();else if (sLayer === 'storms') ensureStormMap();else if (sLayer === 'aladin') ensureAladinMap();else if (sLayer === 'synoptic') scheduleSynopticField();
  }

  //** -------------------------------------------------------------------
  /** Přepne vrstvu a její ovládání
   * Vstupy: sKind, bRender — identifikátor vrstvy a příznak interaktivního přepnutí.
   * Výstup: void. Vedlejší účinky: mění aktivní vrstvu, stav DOM, časovače a načítání.
   */
  function setWeatherMapLayer(sKind, bRender = true) {
    const sLayer = WEATHER_LAYERS.includes(sKind) ? sKind : 'radar';
    const sPrevious = oState.activeMapLayer;
    if (bRender && (!oState.layerVisible[sLayer] || sPrevious === sLayer)) oState.layerVisible[sLayer] = !oState.layerVisible[sLayer];
    if (oState.layerVisible[sLayer]) oState.activeMapLayer = sLayer;else if (sPrevious === sLayer) oState.activeMapLayer = WEATHER_LAYERS.find(/** Rozpozná hledanou položku. Vstupy: sLayer2 (řetězec). Výstup: boolean. Vedlejší účinky: bez zápisu. */sLayer2 => oState.layerVisible[sLayer2]) || sLayer;
    const sSelected = oState.layerVisible[oState.activeMapLayer] ? oState.activeMapLayer : null;
    document.querySelectorAll('[data-weather-layer]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => {
      const bEnabled = Boolean(oState.layerVisible[hButton.dataset.weatherLayer]);
      hButton.classList.toggle('active', bEnabled);
      hButton.classList.toggle('selected', bEnabled && hButton.dataset.weatherLayer === sSelected);
      hButton.setAttribute('aria-pressed', String(bEnabled));
    });
    document.querySelectorAll('[data-layer-controls]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hPanel (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hPanel => {
      hPanel.hidden = hPanel.dataset.layerControls !== sSelected;
    });
    for (const hOptions of document.querySelectorAll('[data-map-layer-options]')) hOptions.hidden = !oState.layerVisible[hOptions.dataset.mapLayerOptions];
    if (bRender) saveWorkspacePreference('layers', { active: oState.activeMapLayer, enabled: WEATHER_LAYERS.filter(sKey => oState.layerVisible[sKey]) });
    syncLayerWindows(oState.activeTab === 'map' ? sSelected : null, sSelected !== sPrevious);
    document.querySelectorAll('.wp-compact-tools-toggle').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => {
      const hPanel = hButton.closest('.wp-layer-controls');
      if (hPanel?.dataset.layerControls !== sSelected) {
        hPanel?.classList.remove('is-expanded');
        hButton.setAttribute('aria-expanded', 'false');
      }
    });
    const hRadarLayer = fnElement('wp-radar-layer'),
      hWindCanvas = fnElement('wp-wind-canvas'),
      hStormCanvas = fnElement('wp-storm-canvas'),
      hAladinCanvas = fnElement('wp-aladin-canvas');
    if (hRadarLayer) hRadarLayer.hidden = !oState.layerVisible.radar;
    if (hWindCanvas) hWindCanvas.hidden = !oState.layerVisible.wind;
    if (hStormCanvas) hStormCanvas.hidden = !oState.layerVisible.storms;
    if (hAladinCanvas) hAladinCanvas.hidden = !oState.layerVisible.aladin;
    fnElement('wp-synoptic-canvas').hidden = !oState.layerVisible.synoptic;
    if (!oState.layerVisible.synoptic) stopSynoptic();
    if (!oState.layerVisible.radar) stopRadar();
    if (!oState.layerVisible.wind) {
      stopWindPlay();
      stopWindAnimation();
    }
    if (!oState.layerVisible.storms) stopStormPlay();
    if (!oState.layerVisible.aladin) {
      stopAladinPlay();
      clearTimeout(oState.aladinLoadTimer);
    }
    refreshMapProviderOptions();
    if (oState.activeTab === 'map') {
      setupCoreMap(oState.activeMapLayer);
      if (bRender && oState.layerVisible[sLayer]) ensureActiveMapLayerData(sLayer);
      if (bRender) renderMapKind(oState.activeMapLayer, false);
    }
    updateLocationFollowUi();
  }

  //** -------------------------------------------------------------------
  /** Zapojí kliknutí, posun, zoom a dotyková gesta mapy
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: registruje mapové posluchače.
   */
  function bindUnifiedMapInteractions() {
    const hMap = mapElement('weather');
    if (!hMap || hMap.dataset.weatherUnifiedBound === '1') return;
    hMap.dataset.weatherUnifiedBound = '1';
    let oDrag = null,
      nRaf = 0;
    const oPointers = new Map();
    let oPinch = null;
    // Two-finger map zoom is isolated to the map; page gestures stay native.
    hMap.addEventListener('pointerdown',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      if (oEvent.pointerType !== 'touch' || oEvent.target.closest('button,a,input,select,textarea')) return;
      oPointers.set(oEvent.pointerId, {
        x: oEvent.clientX,
        y: oEvent.clientY
      });
      if (oPointers.size === 2) {
        const [oFirstTouch, oSecondTouch] = [...oPointers.values()];
        oPinch = {
          distance: Math.hypot(oFirstTouch.x - oSecondTouch.x, oFirstTouch.y - oSecondTouch.y),
          zoom: getMapSpec(activeMapKind() || 'radar').zoom
        };
        oDrag = null;
        hMap.classList.remove('wp-dragging');
      }
    });
    hMap.addEventListener('pointermove',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      if (!oPointers.has(oEvent.pointerId)) return;
      oPointers.set(oEvent.pointerId, {
        x: oEvent.clientX,
        y: oEvent.clientY
      });
      if (oPointers.size !== 2 || !oPinch || !oPinch.distance) return;
      const [oFirstTouch, oSecondTouch] = [...oPointers.values()],
        sKind = activeMapKind() || 'radar';
      const nTarget = Math.round(oPinch.zoom + Math.log2(Math.hypot(oFirstTouch.x - oSecondTouch.x, oFirstTouch.y - oSecondTouch.y) / oPinch.distance));
      const nDelta = nTarget - getMapSpec(sKind).zoom;
      if (nDelta) zoomMapAt(sKind, nDelta, (oFirstTouch.x + oSecondTouch.x) / 2, (oFirstTouch.y + oSecondTouch.y) / 2);
    });

    //** -------------------------------------------------------------------
    /** Ukončí zpracování dotyku nad mapou
     * Vstupy: oEvent — koncová událost ukazatele.
     * Výstup: void. Vedlejší účinky: mění evidenci dotyků a ukončuje pohyb mapy.
     */
    const fnEndTouch = oEvent => {
      oPointers.delete(oEvent.pointerId);
      if (oPinch) {
        oPinch = null;
        oDrag = null;
        saveWorkspaceViewport();
      }
    };
    hMap.addEventListener('pointerup', fnEndTouch);
    hMap.addEventListener('pointercancel', fnEndTouch);
    hMap.addEventListener('pointerdown',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      if (oPointers.size > 1 || oEvent.button !== 0 || oEvent.target.closest('button,a,input,select,textarea')) return;
      const sLayer = activeMapKind() || 'radar',
        oSpec = {
          ...getMapSpec(sLayer)
        },
        oTile = tileXY(oSpec.lat, oSpec.lon, oSpec.zoom);
      oDrag = {
        id: oEvent.pointerId,
        x: oEvent.clientX,
        y: oEvent.clientY,
        t: oTile,
        z: oSpec.zoom,
        moved: false,
        manualNotified: false,
        layer: sLayer
      };
      hMap.setPointerCapture?.(oEvent.pointerId);
      hMap.classList.add('wp-dragging');
    });
    hMap.addEventListener('pointermove',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      if (!oDrag || oDrag.id !== oEvent.pointerId) return;
      const nDx = oEvent.clientX - oDrag.x,
        nDy = oEvent.clientY - oDrag.y;
      if (Math.hypot(nDx, nDy) > 6) {
        oDrag.moved = true;
        if (!oDrag.manualNotified) {
          oDrag.manualNotified = true;
          notifyManualMapPan(oDrag.layer || activeMapKind() || 'radar');
        }
      }
      const oCenter = tileLonLat(oDrag.t.x - nDx / 256, oDrag.t.y - nDy / 256, oDrag.z);
      oState.mapViews.weather = {
        lat: oCenter.lat,
        lon: oCenter.lon,
        zoom: oDrag.z
      };
      if (!nRaf) nRaf = requestAnimationFrame(
      /** Zpracuje naplánovaný snímek rozhraní
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: mění aktuální rozvržení nebo kresbu.
       */
      () => {
        nRaf = 0;
        renderActiveWeatherLayer(true);
      });
    });

    //** -------------------------------------------------------------------
    /** Zachytí ukončení posunu před navazujícím zpracováním
     * Vstupy: oEvent — událost ukazatele.
     * Výstup: void. Vedlejší účinky: mění evidenci dotyků, posunu nebo výběru.
     */
    const fnStop = oEvent => {
      if (!oDrag) return;
      const bMoved = oDrag.moved,
        nClickX = oEvent?.clientX,
        nClickY = oEvent?.clientY,
        sLayer = oDrag.layer || activeMapKind() || 'radar';
      oDrag = null;
      hMap.classList.remove('wp-dragging');
      if (!bMoved && Number.isFinite(nClickX) && Number.isFinite(nClickY)) selectMapPoint(sLayer, hMap, nClickX, nClickY);else if (bMoved) {
        emitWeatherMapDriver(sLayer, 'moveend');
        saveWorkspaceViewport();
      }
    };
    hMap.addEventListener('pointerup', fnStop);
    hMap.addEventListener('pointercancel',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: žádné.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    () => {
      oDrag = null;
      hMap.classList.remove('wp-dragging');
    });
    hMap.addEventListener('keydown', /** Změní měřítko mapy klávesnicí. Vstupy: oEvent — stisk klávesy. Výstup: void. Vedlejší účinky: překreslí mapu. */oEvent => {
      if (oEvent.target !== hMap || oEvent.ctrlKey || oEvent.metaKey || oEvent.altKey) return;
      const nDelta = { '+': 1, '=': 1, '-': -1, '−': -1 }[oEvent.key];
      if (!Number.isInteger(nDelta)) return;
      oEvent.preventDefault();
      changeMapZoom(activeMapKind() || 'radar', nDelta);
      saveWorkspaceViewport();
    });
    hMap.addEventListener('wheel',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      if (oEvent.target.closest?.('#wp-basemap-picker')) return;
      oEvent.preventDefault();
      zoomMapAt(activeMapKind() || 'radar', oEvent.deltaY < 0 ? 1 : -1, oEvent.clientX, oEvent.clientY, true, true);
      saveWorkspaceViewport();
    }, {
      passive: false
    });
    document.querySelectorAll('[data-weather-layer]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => hButton.addEventListener('click', /** Předá událost ovládání do funkce Počasí. Vstupy: žádné. Výstup: void nebo Promise<void>. Vedlejší účinky: může změnit DOM, stav nebo požádat o data. */() => setWeatherMapLayer(hButton.dataset.weatherLayer)));
    fnElement('wp-map-home')?.addEventListener('click', /** Vrátí střed mapy na aktivní místo. Vstupy: žádné. Výstup: void. Vedlejší účinky: změní střed a zavře nabídku. */() => {
      const oDriver = oState.coreMapDrivers.weather;
      notifyManualMapPan(activeMapKind() || 'radar');
      oDriver?.setView(currentCenter());
      saveWorkspaceViewport();
      setWeatherMobileNav(false);
    });
    fnElement('wp-map-follow')?.addEventListener('click', /** Předá událost ovládání do funkce Počasí. Vstupy: žádné. Výstup: void nebo Promise<void>. Vedlejší účinky: může změnit DOM, stav nebo požádat o data. */() => startLocationTracking(true));
  }

  //** -------------------------------------------------------------------
  /** Otevře sdílené nastavení mapové cache
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: inicializuje panel Core v nastavení.
   */
  function openCoreMapCacheSettings() {
    const oCore = oCoreApi || window.HcSharedAppCore;
    try {
      oCore?.assertCompatible?.(requiredCoreVersion());
    } catch (oError) {
      const sMessage = oError?.message || String(oError);
      if (oCore?.notifications?.error) oCore.notifications.error(sMessage);else alert(sMessage);
      return;
    }
    const oCacheApi = oCore?.maps?.cache;
    if (!oCacheApi?.openSettings) {
      const sMessage = fnWeatherTranslate('Shared App Core map cache settings are not available.');
      if (oCore?.notifications?.warning) oCore.notifications.warning(sMessage);else alert(sMessage);
      return;
    }
    try {
      oCacheApi.openSettings();
    } catch (oError) {
      const sMessage = oError?.message || String(oError);
      if (oCore?.notifications?.error) oCore.notifications.error(sMessage);else alert(sMessage);
    }
  }

  //** -------------------------------------------------------------------
  /** Předá klíč Mapy.com správě poskytovatelů Core
   * Vstupy: sMapyApiKey, bActivate — text klíče a příznak aktivace.
   * Výstup: Promise s výsledkem podle Core. Vedlejší účinky: volá Core a může uložit konfiguraci poskytovatele.
   */
  async function offerMapyKeyToCore(sMapyApiKey, bActivate = true) {
    const sKey = String(sMapyApiKey || '').trim();
    if (!sKey) return null;
    const oProvidersApi = oCoreApi?.maps?.providers;
    if (!oProvidersApi?.offerKey) throw new Error(fnWeatherTranslate('Shared App Core provider key API is not available.'));
    return await oProvidersApi.offerKey({
      provider: 'mapy',
      sourceApp: APP,
      key: sKey,
      activate: bActivate
    });
  }

  //** -------------------------------------------------------------------
  /** Aktualizuje dostupnost mapových poskytovatelů
   * Vstupy: žádné.
   * Výstup: Promise<void>. Vedlejší účinky: načte konfiguraci Core a přepíše stav v paměti.
   */
  async function refreshCoreMapProviderState() {
    const oProvidersApi = oCoreApi?.maps?.providers;
    if (!oProvidersApi?.list) return;
    try {
      const aProviders = await oProvidersApi.list();
      const oMapy = Array.isArray(aProviders) ? aProviders.find(/** Rozpozná hledanou položku. Vstupy: oItem (objekt nebo vzorek). Výstup: boolean. Vedlejší účinky: bez zápisu. */oItem => oItem?.id === 'mapy') : null;
      if (!oState.settings) oState.settings = {};
      oState.settings.coreMapProviders = Array.isArray(aProviders) ? aProviders : [];
      oState.settings.coreMapyProvider = oMapy || null;
      oState.settings.coreMapyApiConfigured = Boolean(oMapy?.enabled !== false && oMapy?.configured);
      oState.settings.coreMapyEnabled = Boolean(oMapy && oMapy.enabled !== false);
    } catch (oError) {
      console.warn('[Weather] Core map provider status failed:', oError);
    }
  }

  //** -------------------------------------------------------------------
  /** Zjistí dostupnost nakonfigurovaného Mapy.com
   * Vstupy: žádné.
   * Výstup: boolean. Vedlejší účinky: čte stav aplikace.
   */
  function coreMapProviderConfigured() {
    return Boolean(oState.settings?.coreMapyApiConfigured);
  }

  /**
   * CZ: Připojí výhradně administrátorskou volbu viditelnosti About této aplikace.
   * @param {HTMLElement} hHost Cílová sekce nastavení (mimo formulář běžných voleb).
   * @param {object} oSharedCore Veřejné rozhraní Core 0.20.9+.
   * @param {string} sAppId Pevné ID této aplikace, nikoliv uživatelský vstup.
   * @param {Function} fnTranslate Lokalizuje anglický klíč.
   * @returns {Promise<void>} Načte politiku a případně vytvoří ovladač; změna ihned zapíše pouze konfiguraci této aplikace.
   */

  //** -------------------------------------------------------------------
  /** Připojí administrátorskou volbu omezení About
   * Vstupy: hHost, oSharedCore, sAppId, fnTranslate — cílový prvek, Core, ID aplikace a překladová funkce.
   * Výstup: Promise<void>. Vedlejší účinky: čte politiku Core, registruje ovladač a při změně zapisuje do aplikačního API.
   */
  async function fnMountAppAboutPreference(hHost, oSharedCore, sAppId, fnTranslate) {
    if (!hHost || hHost.querySelector('[data-hc-about-preference]') || hHost.dataset.hcAboutLoading === '1') return;
    hHost.dataset.hcAboutLoading = '1';
    try {
      const oPolicy = await oSharedCore.about.getPolicy(sAppId);
      if (!hHost.isConnected || !oPolicy.canManage || !oPolicy.visibility) return;
      const hSection = document.createElement('section');
      hSection.className = 'hc-app-settings-group hc-app-about-preference';
      hSection.dataset.hcAboutPreference = '1';
      const hHeading = document.createElement('h3');
      hHeading.textContent = fnTranslate('Administration');
      const hLabel = document.createElement('label');
      hLabel.className = 'hc-app-settings-check';
      const hToggle = document.createElement('input');
      hToggle.type = 'checkbox';
      hToggle.checked = oPolicy.visibility.about === 'admin';
      hLabel.append(hToggle, document.createTextNode(fnTranslate('Restrict About to administrators')));
      const hHint = document.createElement('small');
      hHint.textContent = fnTranslate('Saved immediately. Applies only to this application.');
      const hStatus = document.createElement('div');
      hStatus.className = 'hc-app-settings-status';
      hStatus.setAttribute('role', 'status');
      hSection.append(hHeading, hLabel, hHint, hStatus);
      hHost.append(hSection);
      /** CZ: Uloží požadovanou hodnotu přes vlastní admin endpoint; vstup: stav checkboxu; výstup: Promise<void>. Při odmítnutí vrátí checkbox, po zápisu obnoví politiku Core. */
      hToggle.addEventListener('change',
      /** Obslouží registrovanou událost ovládání
       * Vstupy: žádné.
       * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
       */
      async () => {
        const bRestricted = hToggle.checked;
        hToggle.disabled = true;
        hStatus.textContent = '';
        try {
          const oResponse = await fetch(OC.generateUrl('/apps/' + sAppId + '/api/about/visibility'), {
            method: 'PUT',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: {
              'Content-Type': 'application/json',
              requesttoken: OC.requestToken
            },
            body: JSON.stringify({
              visibility: bRestricted ? 'admin' : 'all'
            })
          });
          if (!oResponse.ok) throw new Error('About visibility write rejected');
          const oSaved = await oResponse.json();
          if (oSaved.visibility !== (bRestricted ? 'admin' : 'all')) throw new Error('Unexpected About visibility response');
        } catch (oError) {
          hToggle.checked = !bRestricted;
          hStatus.textContent = fnTranslate('Could not save About visibility.');
          hToggle.disabled = false;
          return;
        }
        try {
          const oRefreshed = await oSharedCore.about.refreshPolicy(sAppId);
          if (oRefreshed.canManage && oRefreshed.visibility) hToggle.checked = oRefreshed.visibility.about === 'admin';
          hStatus.textContent = fnTranslate('Saved.');
        } catch (oError) {
          hStatus.textContent = fnTranslate('Saved. Reload the page to refresh About.');
        } finally {
          hToggle.disabled = false;
        }
      });
    } catch (oError) {
      // CZ: Při chybě čtení politiky ovladač nezpřístupňujeme.
      console.warn('About policy unavailable', oError);
    } finally {
      delete hHost.dataset.hcAboutLoading;
    }
  }

  //** -------------------------------------------------------------------
  /** Otevře nastavení na kartě polohy
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění modální stav, zaměření a načte správní údaje.
   */
  function openSettings() {
    setWeatherMobileNav(false);
    hideLocationPopover(false);
    hideFloatingLocationResults();
    const hOverlay = fnElement('wp-settings-overlay'),
      hModal = hOverlay?.querySelector('.wp-modal');
    if (!hOverlay) return;
    hReturnFocus = fnElement('wp-mobile-menu');
    resetSettingsDialogPosition();
    hOverlay.hidden = false;
    hOverlay.setAttribute('aria-hidden', 'false');
    fnElement('wp-app')?.classList.add('wp-modal-open');
    renderSettings();
    loadAdminSettings();
    openSettingsTab('location');
    updateViewportVars();
    requestAnimationFrame(/** Naváže stav rozhraní po vykreslení. Vstupy: žádné. Výstup: void. Vedlejší účinky: mění zaměření nebo rozvržení. */() => hModal?.querySelector(sFocusableSelector)?.focus());
  }

  //** -------------------------------------------------------------------
  /** Zavře nastavení a vrátí zaměření do aplikace
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění DOM a zaměření.
   */
  function closeSettings() {
    hideFloatingLocationResults();
    const hOverlay = fnElement('wp-settings-overlay');
    if (!hOverlay || hOverlay.hidden) return;
    hOverlay.hidden = true;
    hOverlay.setAttribute('aria-hidden', 'true');
    fnElement('wp-app')?.classList.remove('wp-modal-open');
    hReturnFocus?.focus?.();
    hReturnFocus = null;
  }
  /** Připojí kartu About do nastavení. Bez parametrů a návratové hodnoty. Uloží vazbu pro úklid. */

  //** -------------------------------------------------------------------
  /** Připojí společnou kartu About v nastavení
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění stav karty, Core načte aplikační metadata.
   */
  function mountAboutInSettings() {
    const hHost = fnElement('wp-settings-about-core');
    if (!hHost || oState.aboutSettingsMount) return;
    if (!oCoreApi?.about?.mount) {
      hHost.textContent = fnWeatherTranslate('Shared App Core About module is not available.');
      return;
    }
    try {
      oState.aboutSettingsMount = oCoreApi.about.mount(hHost, {
        app: WEATHER_APP_INFO,
        heading: fnWeatherTranslate('About application')
      });
    } catch (oError) {
      hHost.textContent = fnWeatherTranslate('Shared App Core About module is not available.');
      console.warn('[Weather] About could not be mounted:', oError);
    }
  }

  //** -------------------------------------------------------------------
  /** Přizpůsobí patičku a uložení otevřené kartě
   * Vstupy: sTab — identifikátor karty nastavení.
   * Výstup: void. Vedlejší účinky: mění DOM.
   */
  function updateSettingsFooter(sTab) {
    const hSave = fnElement('wp-save-settings');
    const hNote = document.querySelector('#wp-settings-overlay .wp-modal-footer .wp-about');
    const bReadOnlyTab = sTab === 'about' || sTab === 'mapcache';
    if (hSave) {
      hSave.hidden = bReadOnlyTab;
      hSave.textContent = fnWeatherTranslate('Save settings');
    }
    if (hNote) hNote.hidden = bReadOnlyTab;
  }

  //** -------------------------------------------------------------------
  /** Vrátí dialog do výchozího umístění
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: odstraní vlastní styl a resetuje stav tažení.
   */
  function resetSettingsDialogPosition() {
    const hModal = document.querySelector('#wp-settings-overlay .wp-modal');
    if (!hModal) return;
    hModal.style.position = '';
    hModal.style.left = '';
    hModal.style.top = '';
    hModal.style.margin = '';
    hModal.style.transform = '';
    hModal.dataset.dragged = '0';
  }

  //** -------------------------------------------------------------------
  /** Připojí tažení dialogu myší
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: registruje události ukazatele.
   */
  function initSettingsDialogDrag() {
    const hOverlay = fnElement('wp-settings-overlay'),
      hModal = hOverlay?.querySelector('.wp-modal'),
      hHandle = hModal?.querySelector('.wp-modal-title');
    if (!hOverlay || !hModal || !hHandle || hHandle.dataset.dragBound === '1') return;
    hHandle.dataset.dragBound = '1';
    let oDrag = null;

    //** -------------------------------------------------------------------
    /** Omezí číslo na rozsah
     * Vstupy: nValue, nMin, nMax — hodnota, dolní a horní mez.
     * Výstup: omezené číslo. Vedlejší účinky: bez zápisu.
     */
    const fnClamp = (nValue, nMin, nMax) => Math.max(nMin, Math.min(nMax, nValue));
    hHandle.addEventListener('pointerdown',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      if (oEvent.button !== 0) return;
      if (oEvent.target.closest('button,a,input,select,textarea')) return;
      if (window.matchMedia('(max-width: 760px)').matches) return;
      const oRect = hModal.getBoundingClientRect(),
        oVp = viewportBox();
      oDrag = {
        dx: oEvent.clientX - oRect.left,
        dy: oEvent.clientY - oRect.top,
        width: oRect.width,
        height: oRect.height,
        vp: oVp
      };
      hModal.style.position = 'fixed';
      hModal.style.width = oRect.width + 'px';
      hModal.style.left = oRect.left + 'px';
      hModal.style.top = oRect.top + 'px';
      hModal.style.margin = '0';
      hModal.dataset.dragged = '1';
      hHandle.setPointerCapture?.(oEvent.pointerId);
      oEvent.preventDefault();
    });
    hHandle.addEventListener('pointermove',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      if (!oDrag) return;
      const oVp = viewportBox(),
        nMargin = 8;
      const nLeft = fnClamp(oEvent.clientX - oDrag.dx, oVp.left + nMargin, oVp.left + oVp.width - oDrag.width - nMargin);
      const nTop = fnClamp(oEvent.clientY - oDrag.dy, oVp.top + nMargin, oVp.top + oVp.height - 80);
      hModal.style.left = nLeft + 'px';
      hModal.style.top = nTop + 'px';
    });
    hHandle.addEventListener('pointerup',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      oDrag = null;
      try {
        hHandle.releasePointerCapture?.(oEvent.pointerId);
      } catch (oIgnoredError) {}
    });
    hHandle.addEventListener('pointercancel',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: žádné.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    () => {
      oDrag = null;
    });
  }

  //** -------------------------------------------------------------------
  /** Zobrazí zvolenou kartu nastavení
   * Vstupy: sTab — identifikátor karty.
   * Výstup: void. Vedlejší účinky: mění DOM a podle karty načte administraci nebo About.
   */
  function openSettingsTab(sTab) {
    oState.settingsTab = sTab;
    document.querySelectorAll('[data-settings-tab]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hTab (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hTab => hTab.classList.toggle('active', hTab.dataset.settingsTab === sTab));
    document.querySelectorAll('[data-settings-pane]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hPane (prvek DOM). Výstup: výsledek uvedeného výrazu. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hPane => hPane.hidden = hPane.dataset.settingsPane !== sTab);
    updateSettingsFooter(sTab);
    if (sTab === 'admin') {
      loadAdminSettings();
      void fnMountAppAboutPreference(fnElement('wp-admin-section'), oCoreApi, APP, fnWeatherTranslate);
    }
    if (sTab === 'about') mountAboutInSettings();
  }

  //** -------------------------------------------------------------------
  /** Zobrazí aktuálně zvolený zdroj polohy
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: aktualizuje text souhrnu.
   */
  function updateUserDefaultSummary() {
    const oSettings = oState.settings || {},
      sMode = document.querySelector('input[name="location-mode"]:checked')?.value || oSettings.locationMode || 'admin';
    let sName = '--',
      sDetail = '';
    if (sMode === 'manual') {
      const oSelectedPlace = oState.selectedManual || {};
      sName = oSelectedPlace.label || oSelectedPlace.name || oSettings.locationName || fnWeatherTranslate('My location');
      sDetail = oSelectedPlace.latitude !== undefined && oSelectedPlace.longitude !== undefined ? `${fnRound(oSelectedPlace.latitude, 4)}, ${fnRound(oSelectedPlace.longitude, 4)}` : '';
    } else if (sMode === 'device') {
      sName = fnWeatherTranslate('Current device location');
      sDetail = fnWeatherTranslate('The location is obtained from the browser when weather is loaded.');
    } else {
      sName = oSettings.adminDefault?.name || fnWeatherTranslate('Administrator default location');
      sDetail = fnWeatherTranslate('Administrator fallback location');
    }
    if (fnElement('wp-user-default-summary')) fnElement('wp-user-default-summary').textContent = sName;
    if (fnElement('wp-user-default-detail')) fnElement('wp-user-default-detail').textContent = sDetail;
  }

  //** -------------------------------------------------------------------
  /** Zapne nebo utlumí ovládání ruční polohy
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: nastaví třídu sekce ruční polohy.
   */
  function toggleManual() {
    const sMode = document.querySelector('input[name="location-mode"]:checked')?.value || 'admin';
    fnElement('wp-manual-location').classList.toggle('disabled', sMode !== 'manual');
  }

  //** -------------------------------------------------------------------
  /** Naplní formulář aktuálním uživatelským nastavením
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění DOM a výběr ruční polohy.
   */
  function renderSettings() {
    fnElement('wp-digital-zoom').checked = oState.digitalZoom;
    const oSettings = oState.settings || {};
    Array.from(document.querySelectorAll('input[name="location-mode"]')).find(/** Rozpozná hledanou položku. Vstupy: hOption (prvek DOM). Výstup: boolean. Vedlejší účinky: bez zápisu. */hOption => hOption.value === oSettings.locationMode)?.click();
    fnElement('wp-admin-default-label').textContent = oSettings.adminDefault ? '(' + oSettings.adminDefault.name + ')' : '';
    oState.selectedManual = oSettings.locationName && oSettings.latitude !== '' ? {
      name: oSettings.locationName,
      label: oSettings.locationName,
      latitude: Number(oSettings.latitude),
      longitude: Number(oSettings.longitude),
      timezone: oSettings.timezone || 'auto'
    } : oState.selectedManual;
    renderSelectedManual();
    document.querySelectorAll('[data-widget-field]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hCheckbox (prvek DOM). Výstup: výsledek uvedeného výrazu. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hCheckbox => hCheckbox.checked = (oSettings.widgetFields || []).includes(hCheckbox.value));
    document.querySelectorAll('[data-map-window-preference]').forEach(/** Načte osobní viditelnost. Vstupy: hCheckbox — ovladač paletky. Výstup: void. Vedlejší účinky: nastaví zaškrtnutí. */hCheckbox => {
      hCheckbox.checked = isMapWindowEnabled(hCheckbox.value);
    });
    renderSavedLocations();
    renderUserMapySettings();
    toggleManual();
    updateUserDefaultSummary();
  }

  //** -------------------------------------------------------------------
  /** Určí polohu z režimu nastavení a načte předpověď
   * Vstupy: žádné.
   * Výstup: Promise<void>. Vedlejší účinky: může požádat o geolokaci, čte předpověď a mění stav.
   */
  async function resolveLocationAndLoad() {
    setLoading(true);
    const oSettings = oState.settings;
    let oLocation;
    if (oSettings.locationMode === 'device') {
      try {
        oLocation = await deviceLocation();
      } catch (oEvent) {
        oLocation = {
          ...oSettings.adminDefault,
          source: 'admin',
          name: oSettings.adminDefault.name + ' (' + fnWeatherTranslate('default') + ')'
        };
      }
    } else if (oSettings.locationMode === 'manual' && oSettings.latitude !== '' && oSettings.longitude !== '') {
      oLocation = {
        name: oSettings.locationName || fnWeatherTranslate('My location'),
        latitude: Number(oSettings.latitude),
        longitude: Number(oSettings.longitude),
        timezone: oSettings.timezone || 'auto',
        source: 'manual'
      };
    } else {
      oLocation = {
        ...oSettings.adminDefault,
        source: 'admin'
      };
    }
    await loadWeather(oLocation);
  }

  //** -------------------------------------------------------------------
  /** Získá jednorázovou polohu zařízení přes Core
   * Vstupy: žádné.
   * Výstup: Promise s polohou. Vedlejší účinky: čte geolokaci a ukončuje pozorování.
   */
  function deviceLocation() {
    const oLastSample = oState.locationTracker?.getLast?.();
    if (oLastSample?.point) return Promise.resolve({
      name: fnWeatherTranslate('Current location'),
      latitude: oLastSample.point.lat,
      longitude: oLastSample.point.lon,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'auto',
      source: 'device'
    });
    return new Promise(
    /** Spustí a dokončí asynchronní operaci
     * Vstupy: fnResolve, fnReject — funkce resolve a případně reject.
     * Výstup: void. Vedlejší účinky: navazuje požadavek na polohu nebo časovač na příslib.
     */
    (fnResolve, fnReject) => {
      const fnWatch = oCoreApi?.maps?.watchLocation;
      if (typeof fnWatch !== 'function') {
        fnReject(new Error(fnWeatherTranslate('Shared App Core location tracking is not available.')));
        return;
      }
      let oTracker = null,
        bPendingDestroy = false,
        bSettled = false;

      //** -------------------------------------------------------------------
      /** Ukončí jednorázové sledování polohy.
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: uvolní sledování nebo označí nutnost ho uvolnit po jeho založení.
       */
      const fnFinish = () => {
        if (oTracker) oTracker.destroy();else bPendingDestroy = true;
      };
      try {
        oTracker = fnWatch({
          enableHighAccuracy: false,
          timeoutMs: 10000,
          maximumAgeMs: 300000,
          /** Zpracuje polohu vrácenou modulem Core
           * Vstupy: oSample — vzorek s bodem, přesností a časem podle Core.
           * Výstup: void. Vedlejší účinky: aktualizuje polohu nebo dokončí požadavek.
           */
          onPosition(oSample) {
            if (bSettled) return;
            bSettled = true;
            fnFinish();
            fnResolve({
              name: fnWeatherTranslate('Current location'),
              latitude: oSample.point.lat,
              longitude: oSample.point.lon,
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'auto',
              source: 'device'
            });
          },
          /** Zpracuje chybu vrácenou modulem Core
           * Vstupy: oError — objekt nebo kód chyby polohy.
           * Výstup: void. Vedlejší účinky: propíše chybu do stavu UI nebo do odmítnutého příslibu.
           */
          onError(oError) {
            if (bSettled) return;
            bSettled = true;
            fnFinish();
            fnReject(new Error(oError?.message || fnWeatherTranslate('Device location is unavailable.')));
          }
        });
        if (bPendingDestroy) oTracker.destroy();
      } catch (oError) {
        bSettled = true;
        fnFinish();
        fnReject(oError);
      }
    });
  }

  //** -------------------------------------------------------------------
  /** Načte předpověď a nastaví aktivní polohu
   * Vstupy: oLocation — objekt polohy se souřadnicemi a zónou.
   * Výstup: Promise<void>. Vedlejší účinky: volá API, obnovuje mapu a přehled.
   */
  async function loadWeather(oLocation) {
    setLoading(true);
    try {
      const sQuery = `?lat=${encodeURIComponent(oLocation.latitude)}&lon=${encodeURIComponent(oLocation.longitude)}&timezone=${encodeURIComponent(oLocation.timezone || 'auto')}`;
      const oData = await fnWeatherApi('/api/weather' + sQuery);
      const oPreviousLocation = oState.currentLocation;
      const bKeepViewport = !oPreviousLocation || (Number(oPreviousLocation.latitude) === Number(oLocation.latitude)
        && Number(oPreviousLocation.longitude) === Number(oLocation.longitude));
      oState.currentLocation = oLocation;
      oState.weather = oData;
      oState.mapFields = {};
      oState.aladinFields = {};
      oState.aladinDisplayedField = null;
      oState.mapViews = {
        weather: bKeepViewport ? oState.mapViews.weather : null,
        radar: null,
        wind: null,
        storms: null,
        aladin: null
      };
      oState.mapBaseTileKey = '';
      resetCoreMapsForHome();
      renderWeather();
      renderAdminCurrent();
      refreshMapProviderOptions();
      setLoading(false);
      openTab(oState.activeTab);
    } catch (oEvent) {
      showError(oEvent);
    }
  }

  //** -------------------------------------------------------------------
  /** Převede řady poskytovatele na záznamy po hodinách
   * Vstupy: žádné.
   * Výstup: pole hodinových hodnot. Vedlejší účinky: čte uloženou předpověď.
   */
  function hourlyRows() {
    const oForecast = oState.weather || {},
      oHourly = oForecast.hourly || {},
      aTimes = oHourly.time || [];
    const nNow = new Date(oForecast.current?.time || Date.now()).getTime();
    let nIndex = aTimes.findIndex(/** Rozpozná požadovaný index. Vstupy: nX (číslo). Výstup: boolean. Vedlejší účinky: bez zápisu. */nX => new Date(nX).getTime() >= nNow);
    if (nIndex < 0) nIndex = 0;
    return aTimes.map(/** Převede položku do výstupního pole. Vstupy: sTime (řetězec), nIndex2 (číslo). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */(sTime, nIndex2) => ({
      time: sTime,
      temperature: oHourly.temperature_2m?.[nIndex2],
      apparent: oHourly.apparent_temperature?.[nIndex2],
      prob: oHourly.precipitation_probability?.[nIndex2],
      precip: oHourly.precipitation?.[nIndex2],
      code: oHourly.weather_code?.[nIndex2],
      wind: oHourly.wind_speed_10m?.[nIndex2],
      windDir: oHourly.wind_direction_10m?.[nIndex2],
      gust: oHourly.wind_gusts_10m?.[nIndex2],
      pressure: oHourly.surface_pressure?.[nIndex2],
      uv: oHourly.uv_index?.[nIndex2],
      visibility: oHourly.visibility?.[nIndex2],
      cloud: oHourly.cloud_cover?.[nIndex2],
      cape: oHourly.cape?.[nIndex2]
    })).slice(nIndex);
  }

  //** -------------------------------------------------------------------
  /** Převede denní řady na záznamy po dnech
   * Vstupy: žádné.
   * Výstup: pole denních předpovědí. Vedlejší účinky: čte uloženou předpověď.
   */
  function dailyRows() {
    const oDaily = oState.weather?.daily || {};
    return (oDaily.time || []).map(/** Převede položku do výstupního pole. Vstupy: sTime (řetězec), nIndex (číslo). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */(sTime, nIndex) => ({
      time: sTime,
      code: oDaily.weather_code?.[nIndex],
      max: oDaily.temperature_2m_max?.[nIndex],
      min: oDaily.temperature_2m_min?.[nIndex],
      sunrise: oDaily.sunrise?.[nIndex],
      sunset: oDaily.sunset?.[nIndex],
      daylight: oDaily.daylight_duration?.[nIndex],
      sunshine: oDaily.sunshine_duration?.[nIndex],
      uv: oDaily.uv_index_max?.[nIndex],
      precip: oDaily.precipitation_sum?.[nIndex],
      prob: oDaily.precipitation_probability_max?.[nIndex],
      wind: oDaily.wind_speed_10m_max?.[nIndex],
      gust: oDaily.wind_gusts_10m_max?.[nIndex]
    }));
  }

  //** -------------------------------------------------------------------
  /** Vykreslí přehled aktivní předpovědi
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění DOM přehledu a souvisejících panelů.
   */
  function renderWeather() {
    const oForecast = oState.weather,
      oCurrent = oForecast.current || {},
      aHours = hourlyRows(),
      aDays = dailyRows(),
      oDay = aDays[0] || {};
    fnElement('wp-location-subtitle').textContent = oState.currentLocation?.name || '--';
    fnElement('wp-current-icon').textContent = fnIcon(oCurrent.weather_code, oCurrent.is_day);
    fnElement('wp-current-temp').textContent = fnRound(oCurrent.temperature_2m) + '°';
    fnElement('wp-current-condition').textContent = fnText(oCurrent.weather_code);
    fnElement('wp-current-feels').textContent = fnWeatherTranslate('Feels like') + ' ' + fnRound(oCurrent.apparent_temperature) + ' °C';
    fnElement('wp-now-details').innerHTML = [
      detail('💧', fnWeatherTranslate('Humidity'), fnRound(oCurrent.relative_humidity_2m) + ' %'),
      detail('🔵', fnWeatherTranslate('Surface pressure'), fnRound(oCurrent.surface_pressure) + ' hPa'),
      detail('🧭', fnWeatherTranslate('Wind'), fnRound(oCurrent.wind_speed_10m) + ' km/h ' + fnWindDir(oCurrent.wind_direction_10m)),
      detail('💨', fnWeatherTranslate('Gusts'), fnRound(oCurrent.wind_gusts_10m) + ' km/h'),
      detail('🌧️', fnWeatherTranslate('Precipitation'), fnRound(oCurrent.precipitation, 1) + ' mm'),
      detail('☁️', fnWeatherTranslate('Cloud cover'), fnRound(oCurrent.cloud_cover) + ' %')
    ].join('');
    fnElement('wp-sun-details').innerHTML = [
      detail('🌅', fnWeatherTranslate('Sunrise'), fnFmtTime(oDay.sunrise)),
      detail('🌇', fnWeatherTranslate('Sunset'), fnFmtTime(oDay.sunset)),
      detail('☀️', fnWeatherTranslate('Day length'), fnDuration(oDay.daylight)),
      detail('🌞', fnWeatherTranslate('Sunshine duration'), fnDuration(oDay.sunshine))
    ].join('');
    updateSun(oDay.sunrise, oDay.sunset);
    renderCompactForecast(aHours, aDays);
    renderWind();
    renderStorms();
    if (oState.radar) renderRadarBase();
    fnElement('wp-error').hidden = true;
  }

  //** -------------------------------------------------------------------
  /** Sestaví součást detailu počasí
   * Vstupy: sIcon, sLabel, sValue — symbol, popisek a hodnota.
   * Výstup: řetězec HTML. Vedlejší účinky: bez zápisu.
   */
  function detail(sIcon, sLabel, sValue) {
    return `<div class="wp-detail"><span>${sIcon}</span><small>${fnEscape(sLabel)}</small><strong>${fnEscape(sValue)}</strong></div>`;
  }

  //** -------------------------------------------------------------------
  /** Aktualizuje ukazatel polohy slunce v průběhu dne
   * Vstupy: sSunrise, sSunset — časy východu a západu.
   * Výstup: void. Vedlejší účinky: nastavuje polohu prvku v DOM.
   */
  function updateSun(sSunrise, sSunset) {
    const hElement = fnElement('wp-sun-position');
    if (!sSunrise || !sSunset || !hElement) return;
    const nSunrise = new Date(sSunrise).getTime(),
      nSunset = new Date(sSunset).getTime(),
      nNow = Date.now();
    const nDayFraction = Math.max(0, Math.min(1, (nNow - nSunrise) / (nSunset - nSunrise)));
    hElement.style.left = nDayFraction * 100 + '%';
    hElement.classList.toggle('night', nNow < nSunrise || nNow > nSunset);
  }

  //** -------------------------------------------------------------------
  /** Vybere hodinové kroky pro stručnou předpověď
   * Vstupy: aHours — pole hodin.
   * Výstup: pole vybraných hodin. Vedlejší účinky: bez zápisu.
   */
  function compactHours(aHours) {
    const aIndexes = [0, 1, 2, 3, 5, 7, 9, 12, 15, 18, 21];
    return aIndexes.map(/** Převede položku do výstupního pole. Vstupy: nIndex (číslo). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */nIndex => aHours[nIndex]).filter(Boolean);
  }

  //** -------------------------------------------------------------------
  /** Vykreslí stručnou hodinovou a denní předpověď
   * Vstupy: aHours, aDays — hodinové a denní záznamy.
   * Výstup: void. Vedlejší účinky: mění obsah DOM.
   */
  function renderCompactForecast(aHours, aDays) {
    const aHourSample = compactHours(aHours);
    const hHourly = fnElement('wp-hourly-compact'),
      hDaily = fnElement('wp-daily-compact');
    if (hHourly) hHourly.innerHTML = aHourSample.map(/** Převede položku do výstupního pole. Vstupy: oHour (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oHour => `<article class="wp-hour-mini"><time>${fnFmtTime(oHour.time)}</time><div class="wp-mini-icon">${fnIcon(oHour.code, 1)}</div><strong>${fnRound(oHour.temperature)}°</strong><small>🌧 ${fnRound(oHour.prob)}%</small></article>`).join('');
    if (hDaily) hDaily.innerHTML = aDays.slice(0, 7).map(/** Převede položku do výstupního pole. Vstupy: oDay (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oDay => `<article class="wp-day-mini"><time>${fnEscape(fnFmtDay(oDay.time))}</time><div class="wp-mini-icon">${fnIcon(oDay.code, 1)}</div><strong>${fnRound(oDay.max)}°/${fnRound(oDay.min)}°</strong><small>🌧 ${fnRound(oDay.prob)}% · 💨 ${fnRound(oDay.wind)} km/h</small></article>`).join('');
    renderTemperatureTrend(aHourSample);
  }

  //** -------------------------------------------------------------------
  /** Vykreslí křivku průběhu teploty
   * Vstupy: aRows — hodinové záznamy.
   * Výstup: void. Vedlejší účinky: mění obsah grafu v DOM.
   */
  function renderTemperatureTrend(aRows) {
    const hSvg = fnElement('wp-temperature-trend');
    if (!hSvg || !aRows.length) return;
    const aValues = aRows.map(/** Převede položku do výstupního pole. Vstupy: oRow (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oRow => Number(oRow.temperature)).filter(Number.isFinite);
    if (!aValues.length) {
      hSvg.innerHTML = '';
      return;
    }
    const nMin = Math.min(...aValues),
      nMax = Math.max(...aValues),
      nRange = Math.max(2, nMax - nMin),
      nLeft = 28,
      nRight = 972,
      nTop = 18,
      nBottom = 98;
    const aPoints = aRows.map(/** Převede položku do výstupního pole. Vstupy: oRow (objekt nebo vzorek), nIndex (číslo). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */(oRow, nIndex) => {
      const nX = nLeft + (nRight - nLeft) * (nIndex / Math.max(1, aRows.length - 1)),
        nY = nBottom - (Number(oRow.temperature) - nMin) / nRange * (nBottom - nTop);
      return {
        x: nX,
        y: nY,
        t: Number(oRow.temperature),
        label: fnFmtTime(oRow.time)
      };
    });
    const sPath = aPoints.map(/** Převede položku do výstupního pole. Vstupy: oPoint (objekt nebo vzorek), nIndex (číslo). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */(oPoint, nIndex) => (nIndex ? 'L' : 'M') + oPoint.x.toFixed(1) + ' ' + oPoint.y.toFixed(1)).join(' ');
    const sArea = `M ${aPoints[0].x} ${nBottom} ` + aPoints.map(/** Převede položku do výstupního pole. Vstupy: oPoint (objekt nebo vzorek), nIndex (číslo). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */(oPoint, nIndex) => (nIndex ? 'L' : 'L') + oPoint.x.toFixed(1) + ' ' + oPoint.y.toFixed(1)).join(' ') + ` L ${aPoints[aPoints.length - 1].x} ${nBottom} Z`;
    hSvg.innerHTML = `<path d="${sArea}" fill="color-mix(in srgb, var(--color-primary-element) 20%, transparent)"></path><path d="${sPath}" fill="none" stroke="var(--color-primary-element)" stroke-width="3" vector-effect="non-scaling-stroke"></path>${aPoints.map(/** Převede položku do výstupního pole. Vstupy: oPoint (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oPoint => `<circle cx="${oPoint.x}" cy="${oPoint.y}" r="3.2" fill="var(--color-primary-element)"></circle><text x="${oPoint.x}" y="${Math.max(12, oPoint.y - 8)}" text-anchor="middle" font-size="12" fill="currentColor">${fnRound(oPoint.t)}°</text>`).join('')}`;
    if (fnElement('wp-trend-range')) fnElement('wp-trend-range').textContent = `${fnRound(nMin)}–${fnRound(nMax)} °C · ${fnWeatherTranslate('1 h → 2–3 h steps')}`;
  }

  //** -------------------------------------------------------------------
  /** Najde plovoucí seznam výsledků hledání
   * Vstupy: žádné.
   * Výstup: prvek seznamu nebo null. Vedlejší účinky: čte DOM.
   */
  function floatingLocationBox() {
    return fnElement('wp-floating-location-results');
  }

  //** -------------------------------------------------------------------
  /** Skryje výsledky vyhledávání
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění DOM a ruší uložené ukotvení.
   */
  function hideFloatingLocationResults() {
    const hResults = floatingLocationBox();
    if (!hResults) return;
    hResults.hidden = true;
    hResults.setAttribute('aria-hidden', 'true');
    hResults.innerHTML = '';
    oState.floatingLocationAnchor = null;
  }

  //** -------------------------------------------------------------------
  /** Umístí výsledky k vyhledávacímu poli v mezích okna
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: měří a mění CSS souřadnice.
   */
  function positionFloatingLocationResults() {
    const hResults = floatingLocationBox(),
      hAnchor = oState.floatingLocationAnchor;
    if (!hResults || hResults.hidden || !hAnchor) return;
    const oRect = hAnchor.getBoundingClientRect(),
      oVp = viewportBox(),
      nMargin = 10;
    const nWidth = Math.min(Math.max(oRect.width, 320), Math.max(220, oVp.width - nMargin * 2));
    let nLeft = Math.max(oVp.left + nMargin, Math.min(oRect.left, oVp.left + oVp.width - nWidth - nMargin));
    const nBelow = oRect.bottom + 6,
      nAbove = oRect.top - 6;
    const nMaxBelow = Math.max(120, oVp.top + oVp.height - nBelow - nMargin);
    const nDesired = Math.min(300, Math.max(120, hResults.scrollHeight || 180));
    let nTop = nBelow,
      nMaxHeight = nMaxBelow;
    if (nMaxBelow < 160 && nAbove - oVp.top > nMaxBelow) {
      nMaxHeight = Math.max(120, nAbove - oVp.top - nMargin);
      nTop = Math.max(oVp.top + nMargin, nAbove - Math.min(nDesired, nMaxHeight));
    }
    hResults.style.left = nLeft + 'px';
    hResults.style.top = nTop + 'px';
    hResults.style.width = nWidth + 'px';
    hResults.style.maxHeight = Math.min(300, nMaxHeight) + 'px';
  }

  //** -------------------------------------------------------------------
  /** Zobrazí plovoucí seznam
   * Vstupy: hAnchor, sHtml — ukotvující prvek a již sestavený HTML obsah.
   * Výstup: void. Vedlejší účinky: mění DOM a ukládá ukotvení.
   */
  function showFloatingLocationResults(hAnchor, sHtml) {
    const hResults = floatingLocationBox();
    if (!hResults || !hAnchor) return;
    oState.floatingLocationAnchor = hAnchor;
    hResults.innerHTML = sHtml;
    hResults.hidden = false;
    hResults.setAttribute('aria-hidden', 'false');
    positionFloatingLocationResults();
  }

  //** -------------------------------------------------------------------
  /** Vyhledá města pro uživatelské nastavení
   * Vstupy: žádné.
   * Výstup: Promise<void>. Vedlejší účinky: volá geokódování a vykreslí výsledky.
   */
  async function searchLocations() {
    const oInput = fnElement('wp-location-search'),
      hInline = fnElement('wp-location-results');
    if (!oInput) return;
    const sQuery = oInput.value.trim();
    if (hInline) hInline.innerHTML = '';
    if (sQuery.length < 2) {
      hideFloatingLocationResults();
      return;
    }
    try {
      const oResults = await fnWeatherApi('/api/geocode?q=' + encodeURIComponent(sQuery) + '&lang=' + encodeURIComponent(navigator.language || 'en'));
      const sHtml = (oResults.results || []).map(/** Převede položku do výstupního pole. Vstupy: oResult (objekt nebo vzorek), nIndex (číslo). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */(oResult, nIndex) => `<button type="button" data-location-index="${nIndex}"><strong>${fnEscape(oResult.name)}</strong><small>${fnEscape(oResult.label)}</small></button>`).join('') || '<div class="wp-muted">' + fnEscape(fnWeatherTranslate('Nothing found')) + '</div>';
      showFloatingLocationResults(oInput, sHtml);
      floatingLocationBox()?.querySelectorAll('button').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM), nIndex (číslo). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */(hButton, nIndex) => hButton.addEventListener('click', /** Předá událost ovládání do funkce Počasí. Vstupy: žádné. Výstup: void nebo Promise<void>. Vedlejší účinky: může změnit DOM, stav nebo požádat o data. */() => selectManual(oResults.results[nIndex])));
    } catch (oEvent) {
      showFloatingLocationResults(oInput, '<div class="wp-error-inline">' + fnEscape(oEvent.message) + '</div>');
    }
  }

  //** -------------------------------------------------------------------
  /** Vybere ruční uživatelskou polohu
   * Vstupy: nX — záznam vybraného místa.
   * Výstup: void. Vedlejší účinky: mění formulář a dočasný výběr.
   */
  function selectManual(nX) {
    oState.selectedManual = nX;
    fnElement('wp-location-search').value = '';
    fnElement('wp-location-results').innerHTML = '';
    hideFloatingLocationResults();
    document.querySelector('input[name="location-mode"][value="manual"]').checked = true;
    renderSelectedManual();
    toggleManual();
  }

  //** -------------------------------------------------------------------
  /** Vyhledá města pro výchozí polohu správce
   * Vstupy: žádné.
   * Výstup: Promise<void>. Vedlejší účinky: volá geokódování a vykreslí výsledky.
   */
  async function searchAdminLocations() {
    const oInput = fnElement('wp-admin-location-search'),
      hBox = fnElement('wp-admin-location-results');
    if (!oInput) return;
    const sQuery = oInput.value.trim();
    if (hBox) hBox.innerHTML = '';
    if (sQuery.length < 2) {
      hideFloatingLocationResults();
      return;
    }
    try {
      const oResults = await fnWeatherApi('/api/geocode?q=' + encodeURIComponent(sQuery) + '&lang=' + encodeURIComponent(navigator.language || 'en'));
      const sHtml = (oResults.results || []).map(/** Převede položku do výstupního pole. Vstupy: oResult (objekt nebo vzorek), nIndex (číslo). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */(oResult, nIndex) => `<button type="button" data-admin-location-index="${nIndex}"><strong>${fnEscape(oResult.name)}</strong><small>${fnEscape(oResult.label)}</small></button>`).join('') || '<div class="wp-muted">' + fnEscape(fnWeatherTranslate('Nothing found')) + '</div>';
      showFloatingLocationResults(oInput, sHtml);
      floatingLocationBox()?.querySelectorAll('button').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM), nIndex (číslo). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */(hButton, nIndex) => hButton.addEventListener('click', /** Předá událost ovládání do funkce Počasí. Vstupy: žádné. Výstup: void nebo Promise<void>. Vedlejší účinky: může změnit DOM, stav nebo požádat o data. */() => selectAdminLocation(oResults.results[nIndex])));
    } catch (oEvent) {
      showFloatingLocationResults(oInput, '<div class="wp-error-inline">' + fnEscape(oEvent.message) + '</div>');
    }
  }

  //** -------------------------------------------------------------------
  /** Přenese výsledek geokódování do správcovského formuláře
   * Vstupy: nX — záznam vybraného místa.
   * Výstup: void. Vedlejší účinky: vyplní jméno, souřadnice a zónu.
   */
  function selectAdminLocation(oPlace) {
    if (!oPlace) return;
    fnElement('wp-admin-name').value = oPlace.label || oPlace.name || fnWeatherTranslate('Default location');
    fnElement('wp-admin-lat').value = oPlace.latitude;
    fnElement('wp-admin-lon').value = oPlace.longitude;
    fnElement('wp-admin-timezone').value = oPlace.timezone || 'auto';
    const oInput = fnElement('wp-admin-location-search'),
      hBox = fnElement('wp-admin-location-results');
    if (oInput) oInput.value = '';
    if (hBox) hBox.innerHTML = '';
    hideFloatingLocationResults();
    renderAdminCurrent();
  }

  //** -------------------------------------------------------------------
  /** Vykreslí vybranou ruční polohu
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění DOM a souhrn.
   */
  function renderSelectedManual() {
    updateUserDefaultSummary();
    if (!oState.selectedManual) {
      fnElement('wp-selected-location').innerHTML = '<span class="wp-muted">' + fnEscape(fnWeatherTranslate('Search and select your own location.')) + '</span>';
      return;
    }
    const oSelectedPlace = oState.selectedManual;
    fnElement('wp-selected-location').innerHTML = `<strong>📍 ${fnEscape(oSelectedPlace.label || oSelectedPlace.name)}</strong><small>${fnRound(oSelectedPlace.latitude, 4)}, ${fnRound(oSelectedPlace.longitude, 4)}</small><button type="button" class="wp-map-link">🗺️ ${fnEscape(fnWeatherTranslate('Show on map'))}</button>`;
    fnElement('wp-selected-location').querySelector('.wp-map-link')?.addEventListener('click', /** Předá událost ovládání do funkce Počasí. Vstupy: žádné. Výstup: void nebo Promise<void>. Vedlejší účinky: může změnit DOM, stav nebo požádat o data. */() => openExternalMap(oSelectedPlace));
  }

  //** -------------------------------------------------------------------
  /** Zobrazí stav poskytovatele Mapy.com pro uživatele
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění DOM.
   */
  function renderUserMapySettings() {
    if (fnElement('wp-user-mapy-key-status')) {
      const sStatus = oState.settings?.coreMapyApiConfigured ? fnWeatherTranslate('Shared App Core has a working Mapy.com API key.') : fnWeatherTranslate('Mapy.com API key is not configured in Shared App Core.');
      fnElement('wp-user-mapy-key-status').textContent = sStatus;
    }
  }

  //** -------------------------------------------------------------------
  /** Uloží volby na právě otevřené kartě
   * Vstupy: žádné.
   * Výstup: Promise<void>. Vedlejší účinky: volá serverový zápis a obnoví zobrazení.
   */
  async function saveActiveSettings() {
    if (oState.settingsTab === 'admin') return saveAdmin();
    return saveSettings();
  }

  //** -------------------------------------------------------------------
  /** Uloží osobní polohu, uložená místa a předvolby widgetu i mapy
   * Vstupy: žádné.
   * Výstup: Promise<void>. Vedlejší účinky: čte formulář, zapisuje uživatelské volby a znovu načte předpověď.
   */
  async function saveSettings() {
    const bDigitalZoom = fnElement('wp-digital-zoom').checked;
    const sMode = document.querySelector('input[name="location-mode"]:checked')?.value || 'admin';
    const oLocation = oState.selectedManual || {};
    const oBody = {
      locationMode: sMode,
      locationName: oLocation.label || oLocation.name || '',
      latitude: oLocation.latitude !== undefined ? String(oLocation.latitude) : '',
      longitude: oLocation.longitude !== undefined ? String(oLocation.longitude) : '',
      timezone: oLocation.timezone || 'auto',
      savedLocations: oState.savedLocations,
      hiddenMapWindows: [...document.querySelectorAll('[data-map-window-preference]:not(:checked)')].map(/** Získá identifikátor skryté paletky. Vstupy: hCheckbox — nezaškrtnutá volba. Výstup: identifikátor. Vedlejší účinky: žádné. */hCheckbox => hCheckbox.value),
      widgetFields: [...document.querySelectorAll('[data-widget-field]:checked')].map(/** Převede položku do výstupního pole. Vstupy: oItem (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oItem => oItem.value)
    };
    try {
      await fnWeatherApi('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(oBody)
      });
      if (bDigitalZoom !== oState.digitalZoom) await saveDigitalZoom(bDigitalZoom);
      oState.settings = await fnWeatherApi('/api/settings');
      syncLayerWindows(activeMapKind());
      await refreshCoreMapProviderState();
      renderUserMapySettings();
      refreshMapProviderOptions();
      closeSettings();
      await resolveLocationAndLoad();
    } catch (oError) {
      showError(oError);
    }
  }

  //** -------------------------------------------------------------------
  /** Připraví aktivní místo k uložení pod zadaným názvem
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: zobrazí výzvu a změní pracovní seznam.
   */
  function saveCurrentLocation() {
    const oLocation = oState.currentLocation;
    if (!oLocation) return;
    const sLabel = prompt(fnWeatherTranslate('Saved place name:'), oLocation.name || fnWeatherTranslate('My place'));
    if (!sLabel) return;
    oState.savedLocations.push({
      name: sLabel,
      latitude: oLocation.latitude,
      longitude: oLocation.longitude,
      timezone: oLocation.timezone || 'auto'
    });
    oState.savedLocations = oState.savedLocations.slice(0, 20);
    renderSavedLocations();
  }

  //** -------------------------------------------------------------------
  /** Vykreslí seznam uložených míst a jejich akce
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění DOM a registruje ovladače míst.
   */
  function renderSavedLocations() {
    fnElement('wp-saved-locations').innerHTML = oState.savedLocations.length ? oState.savedLocations.map(/** Převede položku do výstupního pole. Vstupy: oPlace (objekt nebo vzorek), nIndex (číslo). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */(oPlace, nIndex) => `<div class="wp-saved-row"><button type="button" data-map-saved="${nIndex}" title="${fnEscape(fnWeatherTranslate('Show on map'))}">📍 <strong>${fnEscape(oPlace.name)}</strong></button><button type="button" data-use-saved="${nIndex}" title="${fnEscape(fnWeatherTranslate('Use this location'))}">${fnEscape(fnWeatherTranslate('Use'))}</button><button type="button" data-remove-saved="${nIndex}" aria-label="${fnEscape(fnWeatherTranslate('Remove'))}">×</button></div>`).join('') : '<div class="wp-muted">' + fnEscape(fnWeatherTranslate('You have no saved locations yet.')) + '</div>';
    fnElement('wp-saved-locations').querySelectorAll('[data-map-saved]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => hButton.addEventListener('click', /** Předá událost ovládání do funkce Počasí. Vstupy: žádné. Výstup: void nebo Promise<void>. Vedlejší účinky: může změnit DOM, stav nebo požádat o data. */() => openExternalMap(oState.savedLocations[Number(hButton.dataset.mapSaved)])));
    fnElement('wp-saved-locations').querySelectorAll('[data-use-saved]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => hButton.addEventListener('click',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: žádné.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    () => {
      oState.selectedManual = oState.savedLocations[Number(hButton.dataset.useSaved)];
      document.querySelector('input[name="location-mode"][value="manual"]').checked = true;
      renderSelectedManual();
      toggleManual();
      updateUserDefaultSummary();
    }));
    fnElement('wp-saved-locations').querySelectorAll('[data-remove-saved]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => hButton.addEventListener('click',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: žádné.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    () => {
      oState.savedLocations.splice(Number(hButton.dataset.removeSaved), 1);
      renderSavedLocations();
    }));
  }

  //** -------------------------------------------------------------------
  /** Umístí plovoucí nabídku poloh k ovladači
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění CSS pozici nabídky.
   */
  function positionLocationPopover() {
    const hPopover = fnElement('wp-location-popover'),
      hAnchor = fnElement('wp-mobile-menu');
    if (!hPopover || hPopover.hidden || !hAnchor) return;
    const oRect = hAnchor.getBoundingClientRect(),
      oVp = viewportBox(),
      nMargin = 10,
      nWidth = Math.min(360, Math.max(220, oVp.width - nMargin * 2)),
      nLeft = Math.max(oVp.left + nMargin, Math.min(oRect.right - nWidth, oVp.left + oVp.width - nWidth - nMargin)),
      nEstimated = Math.min(420, Math.max(120, hPopover.offsetHeight || 220)),
      nTop = Math.max(oVp.top + nMargin, Math.min(oRect.bottom + 8, oVp.top + oVp.height - nEstimated - nMargin));
    hPopover.style.width = nWidth + 'px';
    hPopover.style.left = nLeft + 'px';
    hPopover.style.top = nTop + 'px';
  }

  //** -------------------------------------------------------------------
  /** Skryje plovoucí nabídku poloh
   * Vstupy: bRestore — příznak obnovy zaměření.
   * Výstup: void. Vedlejší účinky: mění viditelnost a případně zaměření.
   */
  function hideLocationPopover(bRestore = false) {
    const hPopover = fnElement('wp-location-popover');
    if (!hPopover) return;
    hPopover.hidden = true;
    hPopover.setAttribute('aria-hidden', 'true');
    if (bRestore) fnElement('wp-mobile-menu')?.focus();
  }

  //** -------------------------------------------------------------------
  /** Otevře nebo zavře nabídku výběru polohy
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění DOM a váže akce výběru.
   */
  function toggleLocationPopover() {
    const hPopover = fnElement('wp-location-popover');
    if (!hPopover) return;
    if (!hPopover.hidden) {
      hideLocationPopover(false);
      return;
    }
    setWeatherMobileNav(false);
    const aRows = [`<button type="button" data-location-kind="default">🏠 ${fnEscape(oState.settings?.adminDefault?.name || fnWeatherTranslate('Default'))}</button>`, `<button type="button" data-location-kind="device">📍 ${fnEscape(fnWeatherTranslate('Current device location'))}</button>`, ...oState.savedLocations.map(/** Převede položku do výstupního pole. Vstupy: oPlace (objekt nebo vzorek), nIndex (číslo). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */(oPlace, nIndex) => `<button type="button" data-saved="${nIndex}">⭐ ${fnEscape(oPlace.name)}</button>`)];
    hPopover.innerHTML = aRows.join('');
    hPopover.hidden = false;
    hPopover.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(positionLocationPopover);
    hPopover.querySelector('[data-location-kind="default"]')?.addEventListener('click',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: žádné.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    () => {
      hideLocationPopover(false);
      loadWeather({
        ...oState.settings.adminDefault,
        source: 'admin'
      });
    });
    hPopover.querySelector('[data-location-kind="device"]')?.addEventListener('click',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: žádné.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    async () => {
      hideLocationPopover(false);
      try {
        await loadWeather(await deviceLocation());
      } catch (oEvent) {
        showError(oEvent);
      }
    });
    hPopover.querySelectorAll('[data-saved]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => hButton.addEventListener('click',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: žádné.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    () => {
      hideLocationPopover(false);
      loadWeather({
        ...oState.savedLocations[Number(hButton.dataset.saved)],
        source: 'saved'
      });
    }));
  }

  //** -------------------------------------------------------------------
  /** Načte výchozí konfiguraci správce
   * Vstupy: žádné.
   * Výstup: Promise<void>. Vedlejší účinky: volá API a mění dostupnost správcovské karty a obsah formuláře.
   */
  async function loadAdminSettings() {
    try {
      const oAdmin = await fnWeatherApi('/api/admin/settings');
      fnElement('wp-admin-section').hidden = oState.settingsTab !== 'admin';
      fnElement('wp-settings-admin-tab').hidden = false;
      if (fnElement('wp-open-admin-location')) {
        fnElement('wp-open-admin-location').hidden = false;
      }
      fnElement('wp-admin-name').value = oAdmin.name || '';
      fnElement('wp-admin-lat').value = oAdmin.latitude ?? '';
      fnElement('wp-admin-lon').value = oAdmin.longitude ?? '';
      fnElement('wp-admin-timezone').value = oAdmin.timezone || 'auto';
      if (fnElement('wp-mapy-key-status')) fnElement('wp-mapy-key-status').textContent = oState.settings?.coreMapyApiConfigured || oAdmin.mapyApiConfigured ? fnWeatherTranslate('Mapy.com API key is configured in Shared App Core.') : fnWeatherTranslate('Mapy.com API key is not configured.');
      if (fnElement('wp-admin-mapy-key')) fnElement('wp-admin-mapy-key').value = '';
      if (fnElement('wp-admin-mapy-clear')) fnElement('wp-admin-mapy-clear').checked = false;
      renderAdminCurrent();
    } catch (oIgnoredError) {
      fnElement('wp-admin-section').hidden = true;
      if (fnElement('wp-settings-admin-tab')) fnElement('wp-settings-admin-tab').hidden = true;
      if (fnElement('wp-open-admin-location')) fnElement('wp-open-admin-location').hidden = true;
    }
  }

  //** -------------------------------------------------------------------
  /** Zobrazí aktivní polohu v administraci
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění DOM.
   */
  function renderAdminCurrent() {
    const hElement = fnElement('wp-admin-current-location');
    if (!hElement) return;
    const oLocation = oState.currentLocation;
    if (!oLocation) {
      hElement.textContent = fnWeatherTranslate('Current location is not loaded.');
      return;
    }
    hElement.textContent = `${oLocation.name || fnWeatherTranslate('Current location')} · ${fnRound(oLocation.latitude, 5)}, ${fnRound(oLocation.longitude, 5)}`;
  }

  //** -------------------------------------------------------------------
  /** Odešle zvolenou výchozí polohu
   * Vstupy: oPayload — objekt s názvem, souřadnicemi, zónou a podporovanými volbami.
   * Výstup: Promise<void>. Vedlejší účinky: zapisuje správní nastavení a obnovuje jeho kopii v paměti.
   */
  async function saveAdminPayload(oPayload) {
    await fnWeatherApi('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(oPayload)
    });
    oState.settings = await fnWeatherApi('/api/settings');
    await refreshCoreMapProviderState();
    fnElement('wp-admin-default-label').textContent = '(' + oState.settings.adminDefault.name + ')';
  }

  //** -------------------------------------------------------------------
  /** Přečte a uloží správcovský formulář
   * Vstupy: žádné.
   * Výstup: Promise<void>. Vedlejší účinky: zapisuje nastavení, případně předá klíč do Core a obnoví předpověď.
   */
  async function saveAdmin() {
    const sMapyApiKey = fnElement('wp-admin-mapy-key')?.value || '';
    try {
      if (sMapyApiKey.trim()) await offerMapyKeyToCore(sMapyApiKey, true);
      await saveAdminPayload({
        name: fnElement('wp-admin-name').value || fnWeatherTranslate('Default location'),
        latitude: Number(fnElement('wp-admin-lat').value),
        longitude: Number(fnElement('wp-admin-lon').value),
        timezone: fnElement('wp-admin-timezone').value || 'auto',
        mapyApiKey: sMapyApiKey,
        clearMapyApiKey: Boolean(fnElement('wp-admin-mapy-clear')?.checked)
      });
      if (fnElement('wp-admin-mapy-key')) fnElement('wp-admin-mapy-key').value = '';
      if (fnElement('wp-admin-mapy-clear')) fnElement('wp-admin-mapy-clear').checked = false;
      await loadAdminSettings();
      renderUserMapySettings();
      refreshMapProviderOptions();
      closeSettings();
      await resolveLocationAndLoad();
    } catch (oError) {
      alert(oError.message);
    }
  }

  //** -------------------------------------------------------------------
  /** Použije aktivní místo jako výchozí pro aplikaci
   * Vstupy: žádné.
   * Výstup: Promise<void>. Vedlejší účinky: zapisuje správní volbu a aktualizuje UI.
   */
  async function saveAdminFromCurrent() {
    const oLocation = oState.currentLocation;
    if (!oLocation) {
      alert(fnWeatherTranslate('Load the requested location first.'));
      return;
    }
    try {
      await saveAdminPayload({
        name: oLocation.name || fnWeatherTranslate('Default location'),
        latitude: Number(oLocation.latitude),
        longitude: Number(oLocation.longitude),
        timezone: oLocation.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'auto',
        mapyApiKey: '',
        clearMapyApiKey: false
      });
      fnElement('wp-admin-name').value = oLocation.name || fnWeatherTranslate('Default location');
      fnElement('wp-admin-lat').value = oLocation.latitude;
      fnElement('wp-admin-lon').value = oLocation.longitude;
      fnElement('wp-admin-timezone').value = oLocation.timezone || 'auto';
      await loadAdminSettings();
      updateUserDefaultSummary();
      alert(fnWeatherTranslate('The active location was set as the default for all users without their own settings.'));
    } catch (oEvent) {
      alert(oEvent.message);
    }
  }

  //** -------------------------------------------------------------------
  /** Zobrazí konkrétní místo v externí mapě
   * Vstupy: oLocation — místo se souřadnicemi.
   * Výstup: void. Vedlejší účinky: otevře kartu prohlížeče.
   */
  function openExternalMap(oLocation) {
    if (!oLocation) return;
    const nLat = Number(oLocation.latitude),
      nLon = Number(oLocation.longitude);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLon)) return;
    window.open(`https://www.openstreetmap.org/?mlat=${encodeURIComponent(nLat)}&mlon=${encodeURIComponent(nLon)}#map=14/${encodeURIComponent(nLat)}/${encodeURIComponent(nLon)}`, '_blank', 'noopener,noreferrer');
  }

  //** -------------------------------------------------------------------
  /** Otevře mapu poskytovatele na požadované vrstvě
   * Vstupy: sProvider, sKind — identifikátor poskytovatele a vrstvy.
   * Výstup: void. Vedlejší účinky: může otevřít externí kartu.
   */
  function openMapProvider(sProvider, sKind) {
    sKind = sKind === 'weather' ? activeMapKind() || 'radar' : sKind;
    const oView = getMapSpec(sKind),
      nLat = Number(oView.lat),
      nLon = Number(oView.lon),
      nZoom = Math.max(2, Math.min(20, Math.round(oView.zoom || 10)));
    if (!Number.isFinite(nLat) || !Number.isFinite(nLon)) return;
    if (sProvider !== 'mapy') return;
    const sUrl = `https://mapy.com/fnc/v1/showmap?mapset=basic&center=${encodeURIComponent(nLon + ',' + nLat)}&zoom=${nZoom}&marker=true`;
    window.open(sUrl, '_blank', 'noopener,noreferrer');
  }
  const RANGE_ZOOM = {
    200: 7,
    700: 6,
    2000: 5,
    5000: 4
  };
  const NATIVE_MAP_ZOOM = 19;
  const DIGITAL_MAP_ZOOM = 22;
  const RADAR_NATIVE_ZOOM = {
    min: 1,
    max: 7
  };

  //** -------------------------------------------------------------------
  /** Určí souřadnice aktivní polohy
   * Vstupy: žádné.
   * Výstup: objekt lat/lon s výchozími hodnotami. Vedlejší účinky: čte stav.
   */
  function currentCenter() {
    const nLat = Number(oState.currentLocation?.latitude),
      nLon = Number(oState.currentLocation?.longitude);
    return {
      lat: Number.isFinite(nLat) ? nLat : 49,
      lon: Number.isFinite(nLon) ? nLon : 15
    };
  }

  //** -------------------------------------------------------------------
  /** Přenastaví domovské místo u běžících mapových řadičů
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění stav Core.
   */
  function resetCoreMapsForHome() {
    stopLocationTracking();
    try {
      oState.coreMapControllers.weather?.destroy?.();
    } catch (oIgnoredError) {}
    oState.coreMapControllers = {};
    oState.coreWeatherLayersRegistered = false;
    oState.coreMapDrivers = {};
  }

  //** -------------------------------------------------------------------
  /** Sestaví domovskou polohu a zoom pro Core
   * Vstupy: žádné.
   * Výstup: objekt polohy a měřítka nebo null. Vedlejší účinky: čte stav.
   */
  function getHomeLocation() {
    const oCenter = currentCenter();
    return {
      lat: oCenter.lat,
      lon: oCenter.lon,
      zoom: Math.max(7, Number(getMapSpec(oState.activeMapLayer || 'radar')?.zoom) || 7)
    };
  }

  //** -------------------------------------------------------------------
  /** Vrátí střed a zoom mapy na aktivní místo
   * Vstupy: sKind, bRender — identifikátor vrstvy a příznak překreslení.
   * Výstup: void. Vedlejší účinky: mění pohled a případně spustí vykreslení.
   */
  function resetMapView(sKind, bRender = false) {
    const oCenter = currentCenter(),
      nRadius = oState.mapRanges[sKind] || 200;
    oState.mapViews.weather = {
      lat: oCenter.lat,
      lon: oCenter.lon,
      zoom: RANGE_ZOOM[nRadius] || 6
    };
    if (bRender) {
      renderMapKind(sKind, true);
      emitWeatherMapDriver(sKind, 'moveend');
    }
  }

  //** -------------------------------------------------------------------
  /** Omezí přiblížení na podporovaný rozsah
   * Vstupy: sKind, nZoom — identifikátor vrstvy a požadovaný zoom.
   * Výstup: platný číselný zoom. Vedlejší účinky: bez zápisu.
   */
  function clampMapZoom(sKind, nZoom) {
    const nLimit = oState.digitalZoom ? DIGITAL_MAP_ZOOM : NATIVE_MAP_ZOOM;
    const nLevel = Number.isFinite(Number(nZoom)) ? Math.round(Number(nZoom)) : 6;
    return Math.max(sKind === 'synoptic' ? 2 : 3, Math.min(nLimit, nLevel));
  }

  //** -------------------------------------------------------------------
  /** Vrátí inicializovaný pohled pro danou vrstvu
   * Vstupy: sKind — identifikátor vrstvy.
   * Výstup: objekt středu a zoomu. Vedlejší účinky: může inicializovat nebo omezit sdílený pohled.
   */
  function getMapSpec(sKind) {
    if (!oState.mapViews.weather) resetMapView(sKind, false);
    oState.mapViews.weather.zoom = clampMapZoom(sKind, oState.mapViews.weather.zoom);
    return oState.mapViews.weather;
  }

  //** -------------------------------------------------------------------
  /** Nastaví dosah vrstvy v kilometrech
   * Vstupy: sKind, nRadius — vrstva a požadovaný dosah.
   * Výstup: void. Vedlejší účinky: mění ovládání a pohled, může obnovit mapová data.
   */
  function setMapRange(sKind, nRadius) {
    nRadius = [200, 700, 2000, 5000].includes(Number(nRadius)) ? Number(nRadius) : 200;
    oState.mapRanges[sKind] = nRadius;
    document.querySelectorAll(`[data-map-range-group="${sKind}"] [data-map-range]`).forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => hButton.classList.toggle('active', Number(hButton.dataset.mapRange) === nRadius));
    resetMapView(sKind, false);
    if (sKind === 'wind' || sKind === 'storms') {
      oState.mapFields = {};
      if (sKind === 'wind') {
        stopWindPlay();
        ensureWindMap(true);
      } else {
        stopStormPlay();
        ensureStormMap(true);
      }
    } else {
      renderMapKind(sKind, true);
      emitWeatherMapDriver(sKind, 'moveend');
    }
  }

  //** -------------------------------------------------------------------
  /** Posune zoom o zadaný krok
   * Vstupy: sKind, nDelta, bNotify — vrstva, krok a příznak oznámení.
   * Výstup: void. Vedlejší účinky: mění pohled, kreslí mapu a může oznámit událost.
   */
  function changeMapZoom(sKind, nDelta, bNotify = true) {
    sKind = sharedMapLayer(sKind);
    const oView = getMapSpec(sKind),
      nNext = clampMapZoom(sKind, oView.zoom + nDelta);
    if (nNext === oView.zoom) return;
    oView.zoom = nNext;
    renderMapKind(sKind, true);
    if (bNotify) emitWeatherMapDriver(sKind, 'zoomend');
  }

  //** -------------------------------------------------------------------
  /** Přiblíží mapu kolem ukazatele
   * Vstupy: sKind, nDelta, nClientX, nClientY, bNotify, bFocusPointer — vrstva, krok, souřadnice ukazatele a příznaky oznámení a zaostření.
   * Výstup: void. Vedlejší účinky: mění pohled a kreslí mapu.
   */
  function zoomMapAt(sKind, nDelta, nClientX, nClientY, bNotify = true, bFocusPointer = false) {
    sKind = sharedMapLayer(sKind);
    const hMap = mapElement(sKind),
      oView = getMapSpec(sKind),
      nNext = clampMapZoom(sKind, oView.zoom + nDelta);
    if (nNext === oView.zoom) return;
    const oRect = hMap?.getBoundingClientRect();
    if (!oRect?.width || !oRect?.height || !Number.isFinite(nClientX) || !Number.isFinite(nClientY)) {
      changeMapZoom(sKind, nDelta, bNotify);
      return;
    }
    const nDx = nClientX - oRect.left - oRect.width / 2,
      nDy = nClientY - oRect.top - oRect.height / 2;
    const oTile = tileXY(oView.lat, oView.lon, oView.zoom),
      nScale = 2 ** (nNext - oView.zoom);
    // The mouse wheel moves the pointed place to the center; pinch keeps its midpoint in place.
    const oCenter = bFocusPointer ? tileLonLat(oTile.x + nDx / 256, oTile.y + nDy / 256, oView.zoom) : tileLonLat((oTile.x + nDx / 256) * nScale - nDx / 256, (oTile.y + nDy / 256) * nScale - nDy / 256, nNext);
    notifyManualMapPan(sKind);
    oState.mapViews.weather = {
      ...oCenter,
      zoom: nNext
    };
    renderMapKind(sKind, true);
    if (bNotify) {
      emitWeatherMapDriver(sKind, 'zoomend');
      emitWeatherMapDriver(sKind, 'moveend');
    }
  }

  //** -------------------------------------------------------------------
  /** Převede souřadnice dlaždice na zeměpisnou polohu
   * Vstupy: nX, nY, nZoom — x, y a zoom.
   * Výstup: zeměpisná šířka a délka. Vedlejší účinky: bez zápisu.
   */
  function tileLonLat(nX, nY, nZoom) {
    const nTileCount = 2 ** nZoom,
      nLon = nX / nTileCount * 360 - 180,
      nLat = Math.atan(Math.sinh(Math.PI * (1 - 2 * nY / nTileCount))) * 180 / Math.PI;
    return {
      lat: Math.max(-85, Math.min(85, nLat)),
      lon: (nLon + 540) % 360 - 180
    };
  }

  //** -------------------------------------------------------------------
  /** Vypočte hranice viditelné části mapy
   * Vstupy: oView, hMap — pohled a prvek mapy.
   * Výstup: sever, jih, východ a západ. Vedlejší účinky: čte rozměry mapy.
   */
  function weatherMapBounds(oView, hMap) {
    const nWidth = hMap?.clientWidth || 900,
      nHeight = hMap?.clientHeight || 420,
      oCenterTile = tileXY(oView.lat, oView.lon, oView.zoom);
    const oNw = tileLonLat(oCenterTile.x - nWidth / 512, oCenterTile.y - nHeight / 512, oView.zoom),
      oSe = tileLonLat(oCenterTile.x + nWidth / 512, oCenterTile.y + nHeight / 512, oView.zoom);
    return {
      north: oNw.lat,
      south: oSe.lat,
      east: oSe.lon,
      west: oNw.lon
    };
  }

  //** -------------------------------------------------------------------
  /** Předá událost ovladači sdílené mapy
   * Vstupy: sKind, oEvent — identifikátor vrstvy a název události.
   * Výstup: void. Vedlejší účinky: může vyvolat registrované posluchače.
   */
  function emitWeatherMapDriver(sKind, oEvent) {
    const oDriver = oState.coreMapDrivers.weather || oState.coreMapDrivers[sKind];
    if (!oDriver) return;
    oDriver.emit(oEvent);
  }

  //** -------------------------------------------------------------------
  /** Vytvoří adaptér mapy pro rozhraní Core
   * Vstupy: hMap — prvek mapy.
   * Výstup: objekt mapového ovladače. Vedlejší účinky: vytváří evidenci posluchačů.
   */
  function createWeatherMapDriver(sKind, hMap) {
    const oListeners = {
      movestart: new Set(),
      moveend: new Set(),
      zoomstart: new Set(),
      zoomend: new Set()
    };
    const oDriver = {

      //** -------------------------------------------------------------------
      /** Vrátí střed sdílené mapy
       * Vstupy: žádné.
       * Výstup: souřadnice lat/lon. Vedlejší účinky: může inicializovat mapový pohled.
       */
      getCenter() {
        const oView = getMapSpec(activeMapKind() || sKind);
        return {
          lat: Number(oView.lat) || 0,
          lon: Number(oView.lon) || 0
        };
      },

      //** -------------------------------------------------------------------
      /** Vrátí platný zoom sdílené mapy
       * Vstupy: žádné.
       * Výstup: číslo zoomu. Vedlejší účinky: může upravit počáteční pohled.
       */
      getZoom() {
        return Number(getMapSpec(activeMapKind() || sKind).zoom) || 6;
      },

      //** -------------------------------------------------------------------
      /** Vrátí viditelnou zeměpisnou oblast
       * Vstupy: žádné.
       * Výstup: čtyři zeměpisné meze. Vedlejší účinky: čte rozměry a pohled mapy.
       */
      getBounds() {
        return weatherMapBounds(getMapSpec(activeMapKind() || sKind), hMap);
      },

      //** -------------------------------------------------------------------
      /** Nastaví střed a zoom ovladače Core
       * Vstupy: oCenter, nZoom — nový střed a zoom.
       * Výstup: void. Vedlejší účinky: mění mapový stav, plánuje vykreslení a hlásí změnu.
       */
      setView(oCenter, nZoom) {
        const sLayer = activeMapKind() || sKind;
        const oNext = {
          lat: Number(oCenter.lat),
          lon: Number(oCenter.lon),
          zoom: clampMapZoom(sLayer, Number.isFinite(Number(nZoom)) ? Number(nZoom) : getMapSpec(sLayer).zoom)
        };
        oState.mapViews.weather = oNext;
        scheduleMapRender(true);
        oDriver.emit('moveend');
      },

      //** -------------------------------------------------------------------
      /** Přiblíží sdílenou mapu o krok
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: mění zoom a vysílá události.
       */
      zoomIn() {
        oDriver.emit('zoomstart');
        changeMapZoom(activeMapKind() || sKind, 1, false);
        oDriver.emit('zoomend');
      },

      //** -------------------------------------------------------------------
      /** Oddálí sdílenou mapu o krok
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: mění zoom a vysílá události.
       */
      zoomOut() {
        oDriver.emit('zoomstart');
        changeMapZoom(activeMapKind() || sKind, -1, false);
        oDriver.emit('zoomend');
      },

      //** -------------------------------------------------------------------
      /** Vyžádá překreslení po změně velikosti mapy
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: naplánuje vykreslení.
       */
      invalidateSize() {
        scheduleMapRender(true);
      },

      //** -------------------------------------------------------------------
      /** Předá natáčení mapy rozvržení
       * Vstupy: nDegrees — úhel ve stupních.
       * Výstup: void. Vedlejší účinky: mění stav a CSS proměnnou.
       */
      setRotation(nDegrees) {
        oState.coreMapRotations.weather = Number(nDegrees) || 0;
        hMap?.style?.setProperty('--wp-map-rotation', String(oState.coreMapRotations.weather));
      },

      //** -------------------------------------------------------------------
      /** Připojí posluchač vybrané mapové události
       * Vstupy: oEvent, fnListener — typ události a posluchač.
       * Výstup: void. Vedlejší účinky: mění registr posluchačů.
       */
      on(oEvent, fnListener) {
        oListeners[oEvent]?.add(fnListener);
      },

      //** -------------------------------------------------------------------
      /** Odpojí posluchač mapové události
       * Vstupy: oEvent, fnListener — typ události a posluchač.
       * Výstup: void. Vedlejší účinky: mění registr posluchačů.
       */
      off(oEvent, fnListener) {
        oListeners[oEvent]?.delete(fnListener);
      },

      //** -------------------------------------------------------------------
      /** Upozorní posluchače mapové události
       * Vstupy: oEvent — typ události.
       * Výstup: void. Vedlejší účinky: volá registrované funkce.
       */
      emit(oEvent) {
        for (const fnAction of oListeners[oEvent] || []) try {
          fnAction();
        } catch (oEvent2) {
          console.warn('[Weather] Core map driver listener failed:', oEvent2);
        }
      },

      //** -------------------------------------------------------------------
      /** Uvolní prostředky této části mapy
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: může zrušit registrované posluchače nebo animaci dané vrstvy.
       */
      destroy() {
        Object.values(oListeners).forEach(/** Zpracuje právě procházenou položku. Vstupy: oListenerSet (objekt nebo vzorek). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */oListenerSet => oListenerSet.clear());
      }
    };
    return oDriver;
  }

  //** -------------------------------------------------------------------
  /** Nabídne meteorologické vrstvy mapovému řadiči Core
   * Vstupy: oController — řadič mapy.
   * Výstup: void. Vedlejší účinky: registruje vrstvy v Core.
   */
  function registerCoreWeatherLayers(oController) {
    if (!oController || oState.coreWeatherLayersRegistered) return;
    const aLayers = [{
      id: 'hc_weather:radar',

      //** -------------------------------------------------------------------
      /** Přijme oznámení o připojení vrstvy
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: bez zápisu.
       */
      attach() {},

      //** -------------------------------------------------------------------
      /** Zareaguje na aktualizaci vrstvy z Core
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: může naplánovat kreslení aktivní vrstvy.
       */
      update() {
        if (layerIsVisible('radar') && oState.radar) {
          scheduleMapRender();
        }
      },

      //** -------------------------------------------------------------------
      /** Přijme oznámení o odpojení vrstvy
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: bez zápisu.
       */
      detach() {},

      //** -------------------------------------------------------------------
      /** Uvolní prostředky této části mapy
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: může zrušit registrované posluchače nebo animaci dané vrstvy.
       */
      destroy() {}
    }, {
      id: 'hc_weather:wind',

      //** -------------------------------------------------------------------
      /** Přijme oznámení o připojení vrstvy
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: bez zápisu.
       */
      attach() {},

      //** -------------------------------------------------------------------
      /** Zareaguje na aktualizaci vrstvy z Core
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: může naplánovat kreslení aktivní vrstvy.
       */
      update() {
        if (layerIsVisible('wind')) scheduleMapRender();
      },

      //** -------------------------------------------------------------------
      /** Přijme oznámení o odpojení vrstvy
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: bez zápisu.
       */
      detach() {},

      //** -------------------------------------------------------------------
      /** Uvolní prostředky této části mapy
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: může zrušit registrované posluchače nebo animaci dané vrstvy.
       */
      destroy() {
        stopWindAnimation();
      }
    }, {
      id: 'hc_weather:storms',

      //** -------------------------------------------------------------------
      /** Přijme oznámení o připojení vrstvy
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: bez zápisu.
       */
      attach() {},

      //** -------------------------------------------------------------------
      /** Zareaguje na aktualizaci vrstvy z Core
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: může naplánovat kreslení aktivní vrstvy.
       */
      update() {
        if (layerIsVisible('storms')) scheduleMapRender();
      },

      //** -------------------------------------------------------------------
      /** Přijme oznámení o odpojení vrstvy
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: bez zápisu.
       */
      detach() {},

      //** -------------------------------------------------------------------
      /** Uvolní prostředky této části mapy
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: může zrušit registrované posluchače nebo animaci dané vrstvy.
       */
      destroy() {
        stopStormPlay();
      }
    }, {
      id: 'hc_weather:aladin',

      //** -------------------------------------------------------------------
      /** Přijme oznámení o připojení vrstvy
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: bez zápisu.
       */
      attach() {},

      //** -------------------------------------------------------------------
      /** Zareaguje na aktualizaci vrstvy z Core
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: může naplánovat kreslení aktivní vrstvy.
       */
      update() {
        if (layerIsVisible('aladin')) scheduleMapRender();
      },

      //** -------------------------------------------------------------------
      /** Přijme oznámení o odpojení vrstvy
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: bez zápisu.
       */
      detach() {},

      //** -------------------------------------------------------------------
      /** Uvolní prostředky této části mapy
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: může zrušit registrované posluchače nebo animaci dané vrstvy.
       */
      destroy() {
        stopAladinPlay();
      }
    }, {
      id: 'hc_weather:synoptic',

      //** -------------------------------------------------------------------
      /** Přijme oznámení o připojení vrstvy
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: bez zápisu.
       */
      attach() {},

      //** -------------------------------------------------------------------
      /** Zareaguje na aktualizaci vrstvy z Core
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: může naplánovat kreslení aktivní vrstvy.
       */
      update() {
        if (layerIsVisible('synoptic')) scheduleMapRender();
      },

      //** -------------------------------------------------------------------
      /** Přijme oznámení o odpojení vrstvy
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: bez zápisu.
       */
      detach() {},

      //** -------------------------------------------------------------------
      /** Uvolní prostředky této části mapy
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: může zrušit registrované posluchače nebo animaci dané vrstvy.
       */
      destroy() {
        stopSynoptic();
      }
    }];
    aLayers.forEach(/** Zpracuje právě procházenou položku. Vstupy: oLayer (objekt nebo vzorek). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */oLayer => {
      try {
        Promise.resolve(oController.addLayer?.(oLayer)).catch(/** Zpracuje chybu příslibu. Vstupy: oError (objekt nebo vzorek). Výstup: náhradní hodnota nebo void. Vedlejší účinky: může zapsat technické hlášení. */oError => console.warn('[Weather] Core layer failed:', oLayer.id, oError));
      } catch (oError) {
        console.warn('[Weather] Core map layer registration failed:', oLayer.id, oError);
      }
    });
    oState.coreWeatherLayersRegistered = true;
  }

  //** -------------------------------------------------------------------
  /** Synchronizuje ovladač sledování polohy se stavem Core
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění text, třídy a dostupnost UI.
   */
  function updateLocationFollowUi() {
    const hButton = fnElement('wp-map-follow');
    if (!hButton) return;
    const bTracking = !!oState.locationTracker;
    const bFollowing = !!oState.locationFollow?.isEnabled?.();
    hButton.classList.toggle('active', bFollowing);
    hButton.dataset.tracking = bTracking ? '1' : '0';
    hButton.setAttribute('aria-pressed', bFollowing ? 'true' : 'false');
    if (oState.locationTrackingError) {
      hButton.title = fnWeatherTranslate('Location tracking error') + ': ' + oState.locationTrackingError;
    } else if (bFollowing) {
      hButton.title = fnWeatherTranslate('Following my location. Drag the map to stop following; zoom keeps following enabled.');
    } else if (bTracking) {
      hButton.title = fnWeatherTranslate('Location tracking is active. Click to follow my location again.');
    } else {
      hButton.title = fnWeatherTranslate('Follow my location');
    }
  }

  //** -------------------------------------------------------------------
  /** Vybere poslední aktuální nebo nastavenou polohu
   * Vstupy: žádné.
   * Výstup: souřadnice s označením zdroje nebo null. Vedlejší účinky: čte stav aplikace.
   */
  function locationMarkerPoint() {
    const oLivePoint = oState.deviceLocationSample?.point;
    if (oLivePoint && Number.isFinite(Number(oLivePoint.lat)) && Number.isFinite(Number(oLivePoint.lon))) return {
      lat: Number(oLivePoint.lat),
      lon: Number(oLivePoint.lon),
      live: true
    };
    if (oState.currentLocation) return {
      lat: Number(oState.currentLocation.latitude),
      lon: Number(oState.currentLocation.longitude),
      live: false
    };
    return null;
  }

  //** -------------------------------------------------------------------
  /** Překreslí značku aktuální polohy
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění umístění značky v mapě.
   */
  function refreshLiveLocationMarker() {
    if (oState.activeTab !== 'map') return;
    const sLayer = oState.activeMapLayer || 'radar',
      hMap = mapElement(sLayer),
      hMarker = mapMarkerElement(sLayer);
    if (hMap && hMarker) positionUserMarker(hMap, hMarker, getMapSpec(sLayer));
  }

  //** -------------------------------------------------------------------
  /** Přeloží a zobrazí chybu sledování
   * Vstupy: oError — objekt chyby.
   * Výstup: void. Vedlejší účinky: ukládá důvod a aktualizuje ovládání mapy.
   */
  function showLocationTrackingError(oError) {
    const nCode = oError?.code || 'position_unavailable';
    const sMessage = oError?.message || fnWeatherTranslate('Device location is unavailable.');
    const bDuplicate = oState.locationTrackingError === nCode + ': ' + sMessage;
    oState.locationTrackingError = nCode + ': ' + sMessage;
    updateLocationFollowUi();
    if (bDuplicate) return;
    const sText = fnWeatherTranslate('Location tracking failed') + ': ' + sMessage;
    if (oCoreApi?.notifications?.error) oCoreApi.notifications.error(sText);else console.warn('[Weather]', sText);
  }

  //** -------------------------------------------------------------------
  /** Ukončí sledování a uvolní prostředky Core
   * Vstupy: bKeepError — příznak ponechání poslední chyby.
   * Výstup: void. Vedlejší účinky: zastavuje geolokaci, ruší požadavek a mění UI.
   */
  function stopLocationTracking(bKeepError = false) {
    const oPreviousError = oState.locationTrackingError;
    try {
      oState.locationFollow?.destroy?.();
    } catch (oError) {
      console.warn('[Weather] Location follow cleanup failed:', oError);
    }
    oState.locationFollow = null;
    try {
      oState.locationAbortController?.abort?.();
    } catch (oIgnoredError) {}
    oState.locationAbortController = null;
    try {
      oState.locationTracker?.destroy?.();
    } catch (oError) {
      console.warn('[Weather] Location tracker cleanup failed:', oError);
    }
    oState.locationTracker = null;
    oState.deviceLocationSample = null;
    oState.locationTrackingError = bKeepError ? oPreviousError : null;
    updateLocationFollowUi();
  }

  //** -------------------------------------------------------------------
  /** Spustí aktualizace polohy přes Core
   * Vstupy: bRecenter — příznak prvního vycentrování.
   * Výstup: void. Vedlejší účinky: spouští geolokaci a aktualizuje mapu a stav.
   */
  function startLocationTracking(bRecenter = true) {
    const oMaps = oCoreApi?.maps;
    if (typeof oMaps?.watchLocation !== 'function' || typeof oMaps?.followLocation !== 'function') {
      showLocationTrackingError({
        code: 'unsupported',
        message: fnWeatherTranslate('Shared App Core location tracking is not available.')
      });
      return null;
    }
    const oController = setupCoreMap(oState.activeMapLayer || 'radar');
    if (!oController) {
      showLocationTrackingError({
        code: 'position_unavailable',
        message: fnWeatherTranslate('Map controller is not available.')
      });
      return null;
    }
    if (oState.locationTracker && oState.locationFollow) {
      oState.locationTrackingError = null;
      if (bRecenter) oState.locationFollow.enable();
      updateLocationFollowUi();
      refreshLiveLocationMarker();
      return oState.locationFollow;
    }
    stopLocationTracking();
    const oAbortController = new AbortController();
    oState.locationAbortController = oAbortController;
    try {
      let oTracker = null;
      oTracker = oMaps.watchLocation({
        enableHighAccuracy: true,
        timeoutMs: 10000,
        maximumAgeMs: 5000,
        minIntervalMs: 1000,
        minDistanceM: 2,
        signal: oAbortController.signal,
        /** Zpracuje polohu vrácenou modulem Core
         * Vstupy: oSample — vzorek s bodem, přesností a časem podle Core.
         * Výstup: void. Vedlejší účinky: aktualizuje polohu nebo dokončí požadavek.
         */
        onPosition(oSample) {
          oState.deviceLocationSample = oSample;
          oState.locationTrackingError = null;
          refreshLiveLocationMarker();
          updateLocationFollowUi();
        },
        /** Zpracuje chybu vrácenou modulem Core
         * Vstupy: oError — objekt nebo kód chyby polohy.
         * Výstup: void. Vedlejší účinky: propíše chybu do stavu UI nebo do odmítnutého příslibu.
         */
        onError(oError) {
          showLocationTrackingError(oError);
          if (oError?.code === 'permission_denied' || oError?.code === 'unsupported') queueMicrotask(/** Dokončí přechod režimu po skončení běžící operace. Vstupy: žádné. Výstup: void. Vedlejší účinky: může aktualizovat stav geolokace. */() => {
            if (oState.locationTracker === oTracker) stopLocationTracking(true);
          });
        }
      });
      oState.locationTracker = oTracker;
      oState.locationFollow = oMaps.followLocation(oController, oTracker, {
        keepZoom: true,
        disableOnManualPan: true,
        recenterOnStart: true
      });
      if (bRecenter) oState.locationFollow.enable();
      updateLocationFollowUi();
      return oState.locationFollow;
    } catch (oError) {
      stopLocationTracking();
      showLocationTrackingError({
        code: 'position_unavailable',
        message: oError instanceof Error ? oError.message : String(oError)
      });
      return null;
    }
  }

  //** -------------------------------------------------------------------
  /** Oznámí ruční přesunutí pohledu na mapě
   * Vstupy: sKind — identifikátor vrstvy.
   * Výstup: void. Vedlejší účinky: mění režim sledování v Core.
   */
  function notifyManualMapPan(sKind) {
    const oController = oState.coreMapControllers.weather || oState.coreMapControllers[sKind];
    try {
      oController?.notifyManualPan?.();
    } catch (oError) {
      console.warn('[Weather] Core manual pan notification failed:', oError);
    }
    updateLocationFollowUi();
  }

  //** -------------------------------------------------------------------
  /** Připraví společnou mapu a její ovladače
   * Vstupy: sKind — identifikátor vrstvy.
   * Výstup: řadič mapy nebo null. Vedlejší účinky: připojí Core k DOM a registruje vrstvy.
   */
  function setupCoreMap(sKind) {
    const oMapsApi = oCoreApi?.maps;
    const sLayer = sharedMapLayer(sKind);
    if (!oMapsApi?.mount) return null;
    const hMap = mapElement(sLayer);
    if (!hMap) return null;
    if (oState.coreMapControllers.weather) return oState.coreMapControllers.weather;
    if (oState.coreMapMounting) return null;
    const oView = getMapSpec(sLayer),
      oDriver = createWeatherMapDriver(sLayer, hMap);
    oState.coreMapDrivers.weather = oDriver;
    oState.coreMapMounting = true;
    try {
      const oController = oMapsApi.mount(hMap, {
        driver: oDriver,
        center: {
          lat: oView.lat,
          lon: oView.lon
        },
        zoom: oView.zoom,
        controls: {
          zoom: false,
          home: false,
          gps: false,
          compass: false
        },
        compassOverlay: false
      });
      oState.coreMapControllers.weather = oController;
      registerCoreWeatherLayers(oController);
      oController.on?.('viewportChanged',
      /** Předá událost z Core do mapy Počasí
       * Vstupy: oMetrics — údaje události od Core.
       * Výstup: void. Vedlejší účinky: mění mapový stav, plán vykreslení nebo DOM.
       */
      oMetrics => {
        oState.coreMapRotations.weather = Number(oMetrics?.rotationDeg) || 0;
      });
      oController.on?.('headingChanged',
      /** Předá událost z Core do mapy Počasí
       * Vstupy: hHeading — údaje události od Core.
       * Výstup: void. Vedlejší účinky: mění mapový stav, plán vykreslení nebo DOM.
       */
      hHeading => {
        if (hHeading?.mapRotation !== undefined) hMap.style.setProperty('--wp-map-rotation', String(hHeading.mapRotation));
      });
      updateLocationFollowUi();
      return oController;
    } catch (oEvent) {
      oDriver.destroy();
      delete oState.coreMapDrivers.weather;
      console.warn('[Weather] Core Maps mount failed:', oEvent);
      return null;
    } finally {
      oState.coreMapMounting = false;
    }
  }

  //** -------------------------------------------------------------------
  /** Připraví sdílený řadič mapy
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: registruje aktivní mapu.
   */
  function setupAllCoreMaps() {
    setupCoreMap(activeMapKind() || 'radar');
  }

  // Driver callbacks must never mount Core: mount itself calls driver.setView().
  // One queued paint coalesces setView, resize and Core layer updates.
  let bMapResetPending = false;

  //** -------------------------------------------------------------------
  /** Sloučí požadavky na vykreslení mapy
   * Vstupy: bReset — příznak obnovy vrstev.
   * Výstup: void. Vedlejší účinky: plánuje animační snímek.
   */
  function scheduleMapRender(bReset = false) {
    bMapResetPending = bMapResetPending || bReset;
    if (oState.mapRenderRaf !== null || !activeMapKind()) return;
    oState.mapRenderRaf = requestAnimationFrame(
    /** Zpracuje naplánovaný snímek rozhraní
     * Vstupy: žádné.
     * Výstup: void. Vedlejší účinky: mění aktuální rozvržení nebo kresbu.
     */
    () => {
      oState.mapRenderRaf = null;
      const bReset2 = bMapResetPending;
      bMapResetPending = false;
      const sKind = activeMapKind();
      if (sKind) renderMapKind(sKind, bReset2);
    });
  }

  //** -------------------------------------------------------------------
  /** Vykreslí mapový podklad a zapnuté vrstvy
   * Vstupy: sKind, bReset — určující vrstva a příznak obnovy.
   * Výstup: void. Vedlejší účinky: mění DOM a kreslí plátna, případně plánuje načtení dat.
   */
  function renderMapKind(sKind, bReset = false) {
    if (activeMapKind() !== sKind) return;
    renderOsmBase(mapElement(sKind), mapBaseElement(sKind), getMapSpec(sKind), sKind);
    positionUserMarker(mapElement(sKind), mapMarkerElement(sKind), getMapSpec(sKind));
    if (layerIsVisible('radar')) {
      if (oState.radar) showRadarFrame(oState.radarIndex);else if (!oState.radarRequest) void ensureRadar();
    }
    if (layerIsVisible('wind')) renderWindMap(bReset);
    if (layerIsVisible('storms')) renderStormMapFrame();
    if (layerIsVisible('aladin')) renderAladinMapFrame();
    if (layerIsVisible('synoptic')) {
      renderSynoptic();
      scheduleSynopticField();
    }
    scheduleMapFields();
    if (layerIsVisible('aladin') && !aladinCachedField()) scheduleAladinFieldLoad();
  }

  //** -------------------------------------------------------------------
  /** Naplánuje načtení chybějících polí větru a bouřek.
   * Vstupy: žádné. Výstup: void. Vedlejší účinky: nastaví časovač s ohledem na čekání poskytovatele.
   */
  function scheduleMapFields() {
    if (['wind', 'storms'].some(/** Rozpozná vzorek splňující podmínku. Vstupy: sLayer (řetězec). Výstup: boolean. Vedlejší účinky: bez zápisu. */sLayer => layerIsVisible(sLayer) && !cachedMapField(sLayer))) {
      clearTimeout(oState.mapDataTimer);
      oState.mapDataTimer = setTimeout(
      /** Vykoná odložený krok aplikace
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: provede obnovu, načtení nebo aktualizaci ovládání.
       */
      () => {
        for (const sLayer of ['wind', 'storms']) if (layerIsVisible(sLayer) && !cachedMapField(sLayer)) ensureActiveMapLayerData(sLayer);
      }, Math.min(2147483647, Math.max(400, nForecastUnavailableUntil - Date.now())));
    }
  }

  //** -------------------------------------------------------------------
  /** Nastaví styl podkladových dlaždic
   * Vstupy: hBase, sKind — prvek podkladu a vrstva.
   * Výstup: void. Vedlejší účinky: mění CSS třídy.
   */
  function applyMapStyle(hBase, sKind) {
    if (!hBase) return;
    hBase.classList.remove('wp-map-light', 'wp-map-dark');
    const sMapStyle = oState.mapStyles[sharedMapKey(sKind)] || oState.mapStyles[sKind] || 'osm';
    if (sMapStyle === 'osm-light') hBase.classList.add('wp-map-light');
    if (sMapStyle === 'osm-dark') hBase.classList.add('wp-map-dark');
  }

  //** -------------------------------------------------------------------
  /** Promítne zeměpisný bod do pixelů mapy
   * Vstupy: nLat, nLon, oView, nWidth, nHeight — šířka, délka, pohled a velikost plochy.
   * Výstup: pixelové x/y. Vedlejší účinky: bez zápisu.
   */
  function projectPoint(nLat, nLon, oView, nWidth, nHeight) {
    const oCenterTile = tileXY(oView.lat, oView.lon, oView.zoom),
      oPointTile = tileXY(nLat, nLon, oView.zoom);
    const nTileCount = 2 ** oView.zoom,
      nDx = ((oPointTile.x - oCenterTile.x + nTileCount / 2) % nTileCount + nTileCount) % nTileCount - nTileCount / 2;
    return {
      x: nWidth / 2 + nDx * 256,
      y: nHeight / 2 + (oPointTile.y - oCenterTile.y) * 256
    };
  }

  //** -------------------------------------------------------------------
  /** Vyplní šablonu dlaždic konkrétními souřadnicemi
   * Vstupy: sTemplate, nZoom, nX, nY — šablona URL, zoom, x a y.
   * Výstup: URL dlaždice. Vedlejší účinky: bez zápisu.
   */
  function fillTileTemplate(sTemplate, nZoom, nX, nY) {
    return String(sTemplate).replace('{z}', encodeURIComponent(String(nZoom))).replace('{x}', encodeURIComponent(String(nX))).replace('{y}', encodeURIComponent(String(nY)));
  }

  //** -------------------------------------------------------------------
  /** Ověří dostupnost mapové sady v Core
   * Vstupy: sProvider, sMapset — identifikátor poskytovatele a mapové sady.
   * Výstup: boolean. Vedlejší účinky: čte konfiguraci poskytovatelů.
   */
  function isCoreMapProviderUsable(sProvider, sMapset) {
    if (sProvider !== 'mapy') return true;
    const oMapy = oState.settings?.coreMapyProvider || null;
    const aMapsets = Array.isArray(oMapy?.mapsets) ? oMapy.mapsets : [];
    return !!(oMapy?.enabled && oMapy?.configured && (!aMapsets.length || aMapsets.includes(sMapset)));
  }

  //** -------------------------------------------------------------------
  /** Získá šablonu adresy dlaždic veřejným API Core
   * Vstupy: sProvider, sMapset — identifikátor poskytovatele a mapové sady.
   * Výstup: šablona nebo prázdný výsledek. Vedlejší účinky: čte Core.
   */
  function coreTileTemplate(sProvider, sMapset) {
    const oCore = oCoreApi || window.HcSharedAppCore;
    const fnTemplate = oCore?.maps?.tileTemplate;
    if (typeof fnTemplate !== 'function') throw new Error('Core maps.tileTemplate is not available.');
    oCore?.assertCompatible?.(requiredCoreVersion());
    const sTemplate = fnTemplate(sProvider, sMapset, 256);
    if (!sTemplate) throw new Error('Core tileTemplate returned an empty URL template.');
    return String(sTemplate);
  }

  //** -------------------------------------------------------------------
  /** Získá nebo vytvoří obsluhu dlaždic Core
   * Vstupy: žádné.
   * Výstup: objekt stahovače nebo null. Vedlejší účinky: inicializuje stav obsluhy.
   */
  function ensureCoreTileLoader() {
    const oCore = oCoreApi || window.HcSharedAppCore;
    if (!oState.coreTileLoader) {
      if (typeof oCore?.maps?.createTileLoader !== 'function') throw new Error('Core maps.createTileLoader is not available.');
      oState.coreTileLoader = oCore.maps.createTileLoader();
    }
    return oState.coreTileLoader;
  }
  // Each visible tile owns its request. Moving the viewport preserves overlapping tiles.
  const oBaseTiles = new Map();

  //** -------------------------------------------------------------------
  /** Odebere dlaždici a uvolní její objektovou URL
   * Vstupy: sKey, oTile — klíč a záznam dlaždice.
   * Výstup: void. Vedlejší účinky: mění cache a DOM.
   */
  function releaseBaseTile(sKey, oTile) {
    oTile.abort.abort();
    if (oTile.blobUrl) URL.revokeObjectURL(oTile.blobUrl);
    oTile.img.remove();
    oBaseTiles.delete(sKey);
  }

  //** -------------------------------------------------------------------
  /** Zruší čekající požadavky dlaždic podkladu
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: ruší síťové požadavky a evidenci.
   */
  function clearBaseTileRequests() {
    for (const [sKey, oTile] of oBaseTiles) releaseBaseTile(sKey, oTile);
  }

  //** -------------------------------------------------------------------
  /** Sestaví URL podkladové dlaždice
   * Vstupy: sStyle, nZoom, nX, nY — podklad a indexy zoom/x/y.
   * Výstup: URL nebo prázdný výsledek. Vedlejší účinky: čte Core a nastavení.
   */
  function tileUrl(sStyle, nZoom, nX, nY) {
    const sProvider = sStyle.startsWith('mapy-') ? 'mapy' : 'osm';
    const sMapset = sProvider === 'mapy' ? sStyle.slice(5) : 'basic';
    try {
      if (!isCoreMapProviderUsable(sProvider, sMapset)) throw new Error('Map provider is disabled or not configured in Shared App Core.');
      const sTemplate = coreTileTemplate(sProvider, sMapset);
      const sUrl = fillTileTemplate(sTemplate, nZoom, nX, nY);
      if (!sUrl.includes('/apps/hc_shared_app_core/api/v1/maps/tile/')) throw new Error('Tile URL does not use the Shared App Core map proxy.');
      if (/api\.mapy\.com|tile\.openstreetmap\.org|apikey=/i.test(sUrl)) throw new Error('Unsafe external tile URL returned by Core.');
      return sUrl;
    } catch (oError) {
      console.warn('[Weather] Core tile template failed:', oError);
      return 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
    }
  }

  //** -------------------------------------------------------------------
  /** Připraví a doplní dlaždice do zobrazené oblasti
   * Vstupy: hMap, hBase, oView, sKind — mapa, podklad, pohled a vrstva.
   * Výstup: void. Vedlejší účinky: řídí síťovou frontu, evidenci dlaždic a DOM.
   */
  function renderOsmBase(hMap, hBase, oView, sKind) {
    if (!hMap || !hBase || !hMap.clientWidth || !hMap.clientHeight) return;
    applyMapStyle(hBase, sKind);
    const nZoom = Math.min(oView.zoom, NATIVE_MAP_ZOOM);
    const nFactor = 2 ** (oView.zoom - nZoom);
    const nSize = 256 * nFactor;
    const hZoom = fnElement('wp-map-zoom-value');
    if (hZoom) hZoom.textContent = nFactor > 1 ? 'Z' + oView.zoom + ' · ' + nFactor + '×' : 'Z' + nZoom;
    const oCenter = tileXY(oView.lat, oView.lon, nZoom);
    const nWidth = hMap.clientWidth;
    const nHeight = hMap.clientHeight;
    const nCount = 2 ** nZoom;
    const nLeft = oCenter.x - nWidth / (2 * nSize);
    const nTop = oCenter.y - nHeight / (2 * nSize);
    const nEndX = Math.ceil(oCenter.x + nWidth / (2 * nSize));
    const nEndY = Math.min(nCount, Math.ceil(oCenter.y + nHeight / (2 * nSize)));
    const oWanted = new Set();
    const aPending = [];
    for (const sStyle of backgroundSources(oState.mapStyles.weather)) {
      for (let nY = Math.max(0, Math.floor(nTop)); nY < nEndY; nY++) {
        for (let nRawX = Math.floor(nLeft); nRawX < nEndX; nRawX++) {
          const nX = (nRawX % nCount + nCount) % nCount;
          const sUrl = tileUrl(sStyle, nZoom, nX, nY);
          const sKey = sUrl + ':' + nRawX;
          oWanted.add(sKey);
          let oTile = oBaseTiles.get(sKey);
          if (!oTile) {
            const hImg = document.createElement('img');
            hImg.alt = '';
            hImg.draggable = false;
            hImg.dataset.coreTileUrl = sUrl;
            hImg.style.zIndex = sStyle === 'mapy-names-overlay' ? '1' : '0';
            oTile = { img: hImg, abort: new AbortController(), blobUrl: null };
            oBaseTiles.set(sKey, oTile);
            hBase.appendChild(hImg);
            aPending.push({
              tile: oTile, sUrl,
              distance: (nRawX + .5 - oCenter.x) ** 2 + (nY + .5 - oCenter.y) ** 2
            });
          }
          const oStyle = oTile.img.style;
          oStyle.left = Math.round((nRawX - nLeft) * nSize) + 'px';
          oStyle.top = Math.round((nY - nTop) * nSize) + 'px';
          oStyle.width = oStyle.height = nSize + 'px';
        }
      }
    }
    for (const [sKey, oTile] of oBaseTiles) if (!oWanted.has(sKey)) releaseBaseTile(sKey, oTile);
    // Center tiles first; Core controls concurrency and Retry-After handling.
    aPending.sort(/** Porovná dvě hodnoty pro seřazení. Vstupy: oFirstTile (objekt nebo vzorek), oSecondTile (objekt nebo vzorek). Výstup: číselné pořadí. Vedlejší účinky: bez zápisu. */(oFirstTile, oSecondTile) => oFirstTile.distance - oSecondTile.distance).forEach(/** Zpracuje právě procházenou položku. Vstupy: {tile:oTile,sUrl}. Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */({
      tile: oTile,
      sUrl
    }) => {
      const oLoader = ensureCoreTileLoader();
      oLoader.load(sUrl, {
        signal: oTile.abort.signal,
        onWait: /** Předá čekání požadované poskytovatelem. Vstupy: nSeconds (číslo). Výstup: void. Vedlejší účinky: mění stav načítání dlaždic. */nSeconds => {
          hBase.dataset.retryAfter = String(nSeconds);
        }
      }).then(
      /** Zpracuje úspěšný výsledek asynchronní operace
       * Vstupy: oBlob — výsledek příslibu, pokud je potřeba.
       * Výstup: navazující výsledek nebo void. Vedlejší účinky: může aktualizovat cache, stav nebo zobrazení.
       */
      oBlob => {
        if (oTile.abort.signal.aborted) return;
        oTile.blobUrl = URL.createObjectURL(oBlob);
        oTile.img.src = oTile.blobUrl;
        oTile.img.dataset.loaded = '1';
      }).catch(
      /** Zpracuje odmítnutí asynchronní operace
       * Vstupy: oError — chyba, pokud ji obsluha potřebuje.
       * Výstup: náhradní hodnota nebo propagovaná chyba. Vedlejší účinky: může zaznamenat chybu nebo aktualizovat stav.
       */
      oError => {
        if (oError?.name !== 'AbortError') {
          oTile.img.dataset.error = oError.message;
          console.warn('[Weather] Tile failed:', oError);
        }
      });
    });
    renderMapAttribution(sKind, hMap);
    renderMapPick(sKind, hMap, oView);
  }

  //** -------------------------------------------------------------------
  /** Zobrazí zdroje mapy a překryvů
   * Vstupy: hMap — prvek mapy.
   * Výstup: void. Vedlejší účinky: mění DOM.
   */
  function renderMapAttribution(sKind, hMap) {
    let hElement = hMap.querySelector('.wp-map-attribution');
    if (!hElement) {
      hElement = document.createElement('div');
      hElement.className = 'wp-map-attribution';
      hMap.appendChild(hElement);
    }
    const sMapStyle = oState.mapStyles[sharedMapKey(sKind)] || oState.mapStyles[sKind] || 'osm';
    if (sMapStyle.startsWith('mapy-')) hElement.innerHTML = '<a href="https://mapy.com" target="_blank" rel="noopener noreferrer">Mapy.com</a> · © Seznam.cz · © OpenStreetMap contributors';else hElement.innerHTML = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>';
    if (layerIsVisible('radar')) hElement.innerHTML += ' · <a href="https://www.rainviewer.com/" target="_blank" rel="noopener noreferrer">RainViewer</a>';
    if (layerIsVisible('aladin')) hElement.innerHTML += ' · <a href="https://www.chmi.cz/predpoved-pocasi/aladin/srazky" target="_blank" rel="noopener noreferrer">ČHMÚ ALADIN</a>';
    if (['wind', 'storms', 'aladin', 'synoptic'].some(layerIsVisible)) hElement.innerHTML += ' · <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>';
  }

  //** -------------------------------------------------------------------
  /** Umístí nebo skryje značku polohy
   * Vstupy: hMap, hMarker, oView — mapa, značka a pohled.
   * Výstup: void. Vedlejší účinky: mění umístění, viditelnost a popis značky.
   */
  function positionUserMarker(hMap, hMarker, oView) {
    if (!hMap || !hMarker) return;
    const oPoint = locationMarkerPoint();
    if (!oPoint) {
      hMarker.hidden = true;
      return;
    }
    const oPosition = projectPoint(oPoint.lat, oPoint.lon, oView, hMap.clientWidth || 900, hMap.clientHeight || 420);
    hMarker.style.left = oPosition.x + 'px';
    hMarker.style.top = oPosition.y + 'px';
    hMarker.hidden = oPosition.x < -20 || oPosition.x > hMap.clientWidth + 20 || oPosition.y < -20 || oPosition.y > hMap.clientHeight + 20;
    hMarker.classList.toggle('wp-location-marker-live', oPoint.live);
    hMarker.title = oPoint.live ? fnWeatherTranslate('Current device location') : fnWeatherTranslate('Selected location');
  }

  //** -------------------------------------------------------------------
  /** Pro sStyle vrátí podklad a případné průhledné popisky. Stav nemění. */
  function backgroundSources(sStyle) {
    return sStyle === 'mapy-aerial-labels' ? ['mapy-aerial', 'mapy-names-overlay'] : [sStyle];
  }

  //** -------------------------------------------------------------------
  /** Bez vstupů a návratové hodnoty sjednotí oba výběry podle dostupných sad v Core. */
  function refreshMapProviderOptions() {
    const hHint = fnElement('wp-provider-hint');
    if (hHint) hHint.hidden = coreMapProviderConfigured() || !oState.settings?.coreMapyEnabled;
    if (oState.mapStyles.weather === 'mapy-names-overlay') oState.mapStyles.weather = 'mapy-aerial-labels';
    for (const hSelect of document.querySelectorAll('[data-map-style]')) {
      for (const hOption of hSelect.querySelectorAll('option[data-requires-mapy]')) {
        hOption.disabled = backgroundSources(hOption.value).some(
          /** Pro sSource vrátí nedostupnost mapové sady bez změny stavu. */
          sSource => !isCoreMapProviderUsable('mapy', sSource.slice(5))
        );
        if (hOption.disabled && hOption.value === oState.mapStyles.weather) oState.mapStyles.weather = 'osm';
      }
      hSelect.value = oState.mapStyles.weather;
    }
  }

  //** -------------------------------------------------------------------
  /** Vstup: oEvent z výběru podkladu. Výstup: void. Uloží volbu a překreslí pouze podklad. */
  function changeWeatherBackground(oEvent) {
    oState.mapStyles.weather = oEvent.currentTarget.value;
    refreshMapProviderOptions();
    saveWorkspacePreference('style', oState.mapStyles.weather);
    if (oState.activeTab !== 'map') return;
    const sKind = activeMapKind() || 'radar';
    renderOsmBase(mapElement(sKind), mapBaseElement(sKind), getMapSpec(sKind), sKind);
  }

  //** -------------------------------------------------------------------
  /** Uloží volbu digitálního přiblížení pod původním klíčem účtu.
   * Vstup: bEnabled — povolení úrovní 20 až 22. Výstup: Promise<void>.
   * Vedlejší účinky: po potvrzení serveru upraví limit a případně uloží pohled na úrovni 19.
   */
  async function saveDigitalZoom(bEnabled) {
    await fnWeatherApi('/api/workspace-preference', {
      method: 'PUT',
      body: JSON.stringify({ setting: 'digitalZoom', value: bEnabled })
    });
    oState.digitalZoom = bEnabled;
    if (!oState.digitalZoom && oState.mapViews.weather?.zoom > NATIVE_MAP_ZOOM) {
      getMapSpec(activeMapKind() || 'radar');
      if (oState.activeTab === 'map') renderActiveWeatherLayer(true);
      saveWorkspaceViewport();
    }
  }

  //** -------------------------------------------------------------------
  /** Převede kliknutí na zeměpisný bod a vybere ho
   * Vstupy: sKind, hMap, nClientX, nClientY — vrstva, mapa a souřadnice ukazatele.
   * Výstup: void. Vedlejší účinky: mění stav výběru a překreslí mapu.
   */
  function selectMapPoint(sKind, hMap, nClientX, nClientY) {
    if (!isMapWindowEnabled('point')) return;
    const oRect = hMap.getBoundingClientRect(),
      oView = getMapSpec(sKind),
      oCenterTile = tileXY(oView.lat, oView.lon, oView.zoom),
      nTx = oCenterTile.x + (nClientX - oRect.left - oRect.width / 2) / 256,
      nTy = oCenterTile.y + (nClientY - oRect.top - oRect.height / 2) / 256,
      oPoint = tileLonLat(nTx, nTy, oView.zoom);
    fnElement('wp-map-point-window')?.removeAttribute('aria-busy');
    oState.pickedMapPoint = {
      lat: oPoint.lat,
      lon: oPoint.lon,
      name: '',
      weather: null,
      source: 'map-click'
    };
    oState.mapInfoMode = 'picked';
    renderMapKind(sKind, true);
    const hPoint = fnElement('wp-map-point-window');
    if (hPoint) revealMapDetail(hPoint);
  }

  //** -------------------------------------------------------------------
  /** Připraví značku a kartu vybraného bodu
   * Vstupy: hMap — prvek mapy.
   * Výstup: objekt značky a karty. Vedlejší účinky: podle potřeby vytváří DOM a posluchače.
   */
  function ensureMapPickUi(hMap) {
    let hMarker = hMap.querySelector('.wp-picked-marker');
    if (!hMarker) {
      hMarker = document.createElement('div');
      hMarker.className = 'wp-picked-marker';
      hMarker.textContent = '🎯';
      hMap.appendChild(hMarker);
    }
    let hCard = fnElement('wp-map-point-window');
    if (!hCard) {
      hCard = document.createElement('div');
      hCard.id = 'wp-map-point-window';
      hCard.hidden = true;
      fnElement('wp-map-windows').append(hCard);
      setupMapWindow(hCard, 'point',
        /** Zavře detail bodu a zruší výběr. Vstupy: žádné. Výstup: void. Vedlejší účinky: skryje detail i značku. */() => {
          oState.pickedMapPoint = null;
          oState.mapInfoMode = 'active';
          hCard.hidden = true;
          hMarker.hidden = true;
          syncMapWindows();
          hMap.focus({ preventScroll: true });
        });
    }
    return { marker: hMarker, card: hCard, body: hCard.querySelector('.wp-map-window-body') };
  }

  //** -------------------------------------------------------------------
  /** Sestaví malý přehled počasí na vybraném bodě
   * Vstupy: oForecast — objekt předpovědi.
   * Výstup: HTML počasí. Vedlejší účinky: bez zápisu.
   */
  function weatherMini(oForecast) {
    const oCurrent = oForecast?.current || {};
    return `<span>🌡️ <strong>${fnRound(oCurrent.temperature_2m)}°C</strong></span><span>💧 ${fnRound(oCurrent.relative_humidity_2m)} %</span><span>💨 ${fnRound(oCurrent.wind_speed_10m)} km/h ${fnWindDir(oCurrent.wind_direction_10m)}</span><span>🌧️ ${fnRound(oCurrent.precipitation, 1)} mm</span>`;
  }

  //** -------------------------------------------------------------------
  /** Vykreslí stav vybraného bodu a jeho akce
   * Vstupy: sKind, hMap, oView — vrstva, prvek mapy a pohled.
   * Výstup: void. Vedlejší účinky: mění kartu, značku a jejich posluchače.
   */
  function renderMapPick(sKind, hMap, oView) {
    if (!hMap) return;
    const oUi = ensureMapPickUi(hMap),
      oPickedPoint = oState.pickedMapPoint;
    if (!oPickedPoint) {
      oUi.marker.hidden = true;
      oUi.card.hidden = true;
      return;
    }
    const oPosition = projectPoint(oPickedPoint.lat, oPickedPoint.lon, oView, hMap.clientWidth || 900, hMap.clientHeight || 420);
    oUi.marker.style.left = oPosition.x + 'px';
    oUi.marker.style.top = oPosition.y + 'px';
    oUi.marker.hidden = oPosition.x < -20 || oPosition.x > hMap.clientWidth + 20 || oPosition.y < -20 || oPosition.y > hMap.clientHeight + 20;
    if (oUi.card.hidden) revealMapDetail(oUi.card);
    const bActive = oState.mapInfoMode === 'active',
      oShownForecast = bActive ? oState.weather : oPickedPoint.weather;
    const sActiveName = oState.currentLocation?.name || fnWeatherTranslate('Configured location');
    const sPickedName = oPickedPoint.name || `${fnRound(oPickedPoint.lat, 5)}, ${fnRound(oPickedPoint.lon, 5)}`;
    oUi.body.innerHTML = `<div class="wp-map-pick-heading"><div class="wp-map-pick-switch"><button type="button" data-pick-mode="active" class="${bActive ? 'active' : ''}">📍 ${fnEscape(fnWeatherTranslate('Configured location'))}</button><button type="button" data-pick-mode="picked" class="${!bActive ? 'active' : ''}">🎯 ${fnEscape(fnWeatherTranslate('Selected point'))}</button></div></div><strong>${fnEscape(bActive ? sActiveName : sPickedName)}</strong><small>${bActive ? `${fnRound(oState.currentLocation?.latitude, 5)}, ${fnRound(oState.currentLocation?.longitude, 5)}` : `${fnRound(oPickedPoint.lat, 5)}, ${fnRound(oPickedPoint.lon, 5)}`}</small>${oShownForecast ? `<div class="wp-map-pick-weather">${weatherMini(oShownForecast)}</div>` : !bActive ? `<button type="button" class="primary" data-load-picked-weather>${fnEscape(fnWeatherTranslate('Load weather here'))}</button>` : ''}`;
    oUi.card.querySelectorAll('[data-pick-mode]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => hButton.addEventListener('click',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      oEvent.stopPropagation();
      oState.mapInfoMode = hButton.dataset.pickMode;
      renderMapPick(sKind, hMap, oView);
    }));
    oUi.card.querySelector('[data-load-picked-weather]')?.addEventListener('click',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      oEvent.stopPropagation();
      loadPickedWeather(sKind);
    });
  }

  //** -------------------------------------------------------------------
  /** Doplní počasí a název vybraného bodu
   * Vstupy: sKind — identifikátor vrstvy.
   * Výstup: Promise<void>. Vedlejší účinky: volá předpověď a reverzní geokódování, mění kartu a uložený bod.
   */
  async function loadPickedWeather(sKind) {
    const oPickedPoint = oState.pickedMapPoint;
    if (!oPickedPoint || oPickedPoint.loading) return;
    oPickedPoint.loading = true;
    const hMap = mapElement(sKind),
      hCard = fnElement('wp-map-point-window');
    if (hCard) hCard.setAttribute('aria-busy', 'true');
    try {
      const [oForecast, oAddress] = await Promise.all([fnWeatherApi(`/api/weather?lat=${encodeURIComponent(oPickedPoint.lat)}&lon=${encodeURIComponent(oPickedPoint.lon)}&timezone=auto`), fnWeatherApi(`/api/reverse?lat=${encodeURIComponent(oPickedPoint.lat)}&lon=${encodeURIComponent(oPickedPoint.lon)}`).catch(/** Zpracuje chybu příslibu. Vstupy: žádné. Výstup: náhradní hodnota nebo void. Vedlejší účinky: může zapsat technické hlášení. */() => ({}))]);
      if (oState.pickedMapPoint !== oPickedPoint) return;
      oPickedPoint.weather = oForecast;
      oPickedPoint.name = oAddress.label || oAddress.name || '';
      oState.mapInfoMode = 'picked';
      const sActiveLayer = activeMapKind() || sKind;
      renderMapPick(sActiveLayer, hMap, getMapSpec(sActiveLayer));
    } catch (oEvent) {
      if (oState.pickedMapPoint === oPickedPoint) showError(oEvent);
    } finally {
      oPickedPoint.loading = false;
      if (!oState.pickedMapPoint?.loading) hCard?.removeAttribute('aria-busy');
    }
  }

  //** -------------------------------------------------------------------
  /** Nastaví popisek a stav ovladače animace
   * Vstupy: sId, bPlaying — ID tlačítka a stav animace.
   * Výstup: void. Vedlejší účinky: mění DOM a ARIA.
   */
  function setPlaybackButton(sId, bPlaying) {
    const hButton = fnElement(sId);
    if (!hButton) return;
    hButton.dataset.playing = bPlaying ? '1' : '0';
    hButton.classList.toggle('active', Boolean(bPlaying));
    hButton.innerHTML = bPlaying ? '⏸️ ' + fnEscape(fnWeatherTranslate('Pause')) : '▶️ ' + fnEscape(fnWeatherTranslate('Play'));
    const sBaseTitle = sId === 'wp-radar-play' ? fnWeatherTranslate('Play or pause radar animation') : sId === 'wp-wind-play' ? fnWeatherTranslate('Play or pause wind forecast') : sId === 'wp-aladin-play' ? fnWeatherTranslate('Play or pause ALADIN forecast') : sId === 'wp-synoptic-play' ? fnWeatherTranslate('Play or pause synoptic forecast') : fnWeatherTranslate('Play or pause storm forecast');
    hButton.title = sBaseTitle;
    hButton.setAttribute('aria-label', sBaseTitle);
  }

  //** -------------------------------------------------------------------
  /** Spočítá hodinové kroky pole
   * Vstupy: oField — modelové pole.
   * Výstup: počet kroků. Vedlejší účinky: bez zápisu.
   */
  function fieldLength(oField) {
    return Array.isArray(oField?.times) ? oField.times.length : 0;
  }

  //** -------------------------------------------------------------------
  /** Vybere následující index cyklu
   * Vstupy: nCurrent, nTotal — aktuální index a počet kroků.
   * Výstup: číselný index. Vedlejší účinky: bez zápisu.
   */
  function safeNextIndex(nCurrent, nTotal) {
    return nTotal > 0 ? (Number(nCurrent) + 1) % nTotal : 0;
  }

  //** -------------------------------------------------------------------
  /** Načte nebo obnoví seznam radarových snímků
   * Vstupy: bForce — příznak vynucení obnovy.
   * Výstup: Promise<void>. Vedlejší účinky: volá API, mění radarová data a časovou osu.
   */
  async function ensureRadar(bForce = false) {
    if (oState.radarRequest) return oState.radarRequest;
    if (oState.radar && !bForce && Date.now() - oState.radarFetchedAt < 180000) {
      renderRadarBase();
      showRadarFrame(oState.radarIndex);
      return oState.radar;
    }
    const hStatus = fnElement('wp-radar-status');
    if (hStatus) {
      hStatus.textContent = fnWeatherTranslate('Loading radar…');
      hStatus.classList.remove('is-error');
    }
    oState.radarRequest = (/** Obnoví seznam radarových snímků. Vstupy: žádné. Výstup: Promise<void>. Vedlejší účinky: volá API a aktualizuje cache radaru. */async () => {
      try {
        const oPrevious = oState.radar?.frames?.[oState.radarIndex],
          bWasLatest = oState.radarIndex === (oState.radar?.frames?.length || 0) - 1;
        const oData = await fnWeatherApi('/api/radar');
        if (!Array.isArray(oData.frames) || !oData.frames.length) throw new Error(fnWeatherTranslate('No radar frames are available.'));
        oState.radar = oData;
        oState.radarFetchedAt = Date.now();
        const nSelected = oPrevious && !bWasLatest ? oData.frames.findIndex(/** Rozpozná požadovaný index. Vstupy: oFrame (objekt nebo vzorek). Výstup: boolean. Vedlejší účinky: bez zápisu. */oFrame => oFrame.time === oPrevious.time) : -1;
        oState.radarIndex = nSelected >= 0 ? nSelected : oData.frames.length - 1;
        const hSlider = fnElement('wp-radar-slider');
        if (hSlider) {
          hSlider.max = oData.frames.length - 1;
          hSlider.value = oState.radarIndex;
        }
        renderRadarBase();
        showRadarFrame(oState.radarIndex);
        if (hStatus) {
          hStatus.textContent = fnWeatherTranslate('Last 2 hours · 10 min step');
          hStatus.classList.remove('is-error');
        }
        return oData;
      } catch (oError) {
        oState.radarFetchedAt = Date.now();
        if (hStatus) {
          hStatus.textContent = fnWeatherTranslate('Could not load radar:') + ' ' + oError.message;
          hStatus.classList.add('is-error');
        }
        return null;
      }
    })().finally(
    /** Dokončí úklid po skončení příslibu
     * Vstupy: žádné.
     * Výstup: void. Vedlejší účinky: uvolní příznak probíhající operace nebo zdroje požadavku.
     */
    () => {
      oState.radarRequest = null;
    });
    return oState.radarRequest;
  }

  //** -------------------------------------------------------------------
  /** Převede zeměpisný bod do souřadnic dlaždic projekce Web Mercator
   * Vstupy: nLat, nLon, nZoom — šířka, délka a zoom.
   * Výstup: souřadnice x/y. Vedlejší účinky: bez zápisu.
   */
  function tileXY(nLat, nLon, nZoom) {
    nLat = Math.max(-85.05112878, Math.min(85.05112878, Number(nLat)));
    const nTileCount = 2 ** nZoom;
    const nX = (nLon + 180) / 360 * nTileCount;
    const nRadians = nLat * Math.PI / 180;
    const nY = (1 - Math.asinh(Math.tan(nRadians)) / Math.PI) / 2 * nTileCount;
    return {
      x: nX,
      y: nY
    };
  }

  //** -------------------------------------------------------------------
  /** Vykreslí podklad radaru a jeho značku polohy
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění zobrazení mapy.
   */
  function renderRadarBase() {
    if (!layerIsVisible('radar')) return;
    const hMap = mapElement('radar'),
      oBase = mapBaseElement('radar'),
      oView = getMapSpec('radar');
    renderOsmBase(hMap, oBase, oView, 'radar');
    positionUserMarker(hMap, mapMarkerElement('radar'), oView);
  }

  //** -------------------------------------------------------------------
  /** Přeruší načítání radarových dlaždic po omezení poskytovatelem
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: odloží nové požadavky a nastaví časovač obnovy.
   */
  function pauseRadarRequests() {
    if (Date.now() < oState.radarBlockedUntil) return;
    oState.radarBlockedUntil = Date.now() + 60000;
    oState.radarTileQueue = [];
    stopRadar();
    const hStatus = fnElement('wp-radar-status');
    if (hStatus) {
      hStatus.textContent = fnWeatherTranslate('Radar image could not be loaded.') + ' ' + fnWeatherTranslate('Retry in 1 minute.');
      hStatus.classList.add('is-error');
    }
    clearTimeout(oState.radarRetryTimer);
    oState.radarRetryTimer = setTimeout(
    /** Vykoná odložený krok aplikace
     * Vstupy: žádné.
     * Výstup: void. Vedlejší účinky: provede obnovu, načtení nebo aktualizaci ovládání.
     */
    () => {
      oState.radarBlockedUntil = 0;
      oState.radarTileFailures = 0;
      oState.radarTileRetryAt.clear();
      if (layerIsVisible('radar')) void ensureRadar(true);
    }, 60000);
  }

  //** -------------------------------------------------------------------
  /** Spustí následující úlohy radarových dlaždic do limitu
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: obsluhuje frontu, síťová načtení a obrázky.
   */
  function pumpRadarTiles() {
    if (Date.now() < oState.radarBlockedUntil) return;
    while (oState.radarTileActive < 2 && oState.radarTileQueue.length) {
      const oJob = oState.radarTileQueue.shift(),
        hImage = oJob.img;
      if (!hImage.isConnected || hImage.dataset.tileKey !== oJob.key) continue;
      oState.radarTileActive++;
      let bFinished = false;

      //** -------------------------------------------------------------------
      /** Ukončí jednorázové sledování polohy.
       * Vstupy: bFailed, bCanceled — —.
       * Výstup: void. Vedlejší účinky: uvolní sledování nebo označí nutnost ho uvolnit po jeho založení.
       */
      const fnFinish = (bFailed, bCanceled = false) => {
        if (bFinished) return;
        bFinished = true;
        hImage._radarFinish = null;
        hImage.onload = null;
        hImage.onerror = null;
        oState.radarTileActive = Math.max(0, oState.radarTileActive - 1);
        if (bFailed) {
          hImage.remove();
          oState.radarTileRetryAt.set(oJob.key, Date.now() + 15000);
          if (++oState.radarTileFailures >= 3) pauseRadarRequests();else {
            const hStatus = fnElement('wp-radar-status');
            if (hStatus) {
              hStatus.textContent = fnWeatherTranslate('Radar image could not be loaded.') + ' ' + fnWeatherTranslate('Retrying…');
              hStatus.classList.add('is-error');
            }
            clearTimeout(oState.radarRetryTimer);
            oState.radarRetryTimer = setTimeout(
            /** Vykoná odložený krok aplikace
             * Vstupy: žádné.
             * Výstup: void. Vedlejší účinky: provede obnovu, načtení nebo aktualizaci ovládání.
             */
            () => {
              if (layerIsVisible('radar')) showRadarFrame(oState.radarIndex);
            }, 15000);
          }
        } else if (!bCanceled) {
          oState.radarTileFailures = 0;
          oState.radarTileRetryAt.delete(oJob.key);
          const hStatus = fnElement('wp-radar-status');
          if (hStatus?.classList.contains('is-error')) {
            hStatus.textContent = fnWeatherTranslate('Last 2 hours · 10 min step');
            hStatus.classList.remove('is-error');
          }
        }
        pumpRadarTiles();
      };
      /** Předá uzavření rozpracované radarové úlohy. Vstupy: žádné. Výstup: void. Vedlejší účinky: uvolní slot fronty dlaždic. */
      hImage._radarFinish = () => fnFinish(false, true);
      /** Dokončí úspěšné načtení radarové dlaždice. Vstupy: žádné. Výstup: void. Vedlejší účinky: uvolní slot fronty dlaždic. */
      hImage.onload = () => fnFinish(false);
      /** Dokončí neúspěšné načtení radarové dlaždice. Vstupy: žádné. Výstup: void. Vedlejší účinky: uvolní slot fronty dlaždic. */
      hImage.onerror = () => fnFinish(true);
      hImage.src = oJob.url;
    }
  }

  //** -------------------------------------------------------------------
  /** Zruší a odstraní dlaždici radaru
   * Vstupy: hImage — prvek obrázku.
   * Výstup: void. Vedlejší účinky: ruší načítání a mění DOM.
   */
  function discardRadarTile(hImage) {
    hImage._radarFinish?.();
    hImage.onload = null;
    hImage.onerror = null;
    hImage.removeAttribute('src');
    hImage.remove();
  }

  //** -------------------------------------------------------------------
  /** Zobrazí požadovaný radarový snímek
   * Vstupy: nIndex — index snímku.
   * Výstup: void. Vedlejší účinky: mění časovou osu, popisky a sadu dlaždic.
   */
  function showRadarFrame(nIndex) {
    if (!layerIsVisible('radar') || !oState.radar || !oState.currentLocation) return;
    if (Date.now() - oState.radarFetchedAt >= 180000) {
      if (!oState.radarRequest) void ensureRadar(true);
      return;
    }
    const aFrames = oState.radar.frames || [];
    if (!aFrames.length) return;
    nIndex = Math.max(0, Math.min(aFrames.length - 1, nIndex));
    oState.radarIndex = nIndex;
    const oFrame = aFrames[nIndex],
      hMap = mapElement('radar'),
      hRadarLayer = fnElement('wp-radar-layer'),
      oView = getMapSpec('radar');
    if (!hMap || !hRadarLayer) return;
    const nMapZoom = Number(oView.zoom) || 6;
    // One lower-resolution image covers four former tile requests at overview zoom.
    const nRadarZoom = Math.max(RADAR_NATIVE_ZOOM.min, Math.min(RADAR_NATIVE_ZOOM.max, Math.round(nMapZoom) - 2));
    const nScale = Math.pow(2, nMapZoom - nRadarZoom);
    const nTileSize = 256 * nScale;
    const oCenterTile = tileXY(oView.lat, oView.lon, nRadarZoom),
      nWidth = hMap.clientWidth || 900,
      nHeight = hMap.clientHeight || 420;
    const nTileCount = 2 ** nRadarZoom,
      oWanted = new Set();
    const oExisting = new Map([...hRadarLayer.children].map(/** Převede položku do výstupního pole. Vstupy: hImg (prvek DOM). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */hImg => [hImg.dataset.tileKey, hImg]));
    oState.radarTileQueue = [];
    for (let nY = Math.floor(oCenterTile.y - nHeight / (2 * nTileSize)); nY <= Math.floor(oCenterTile.y + nHeight / (2 * nTileSize)); nY++) {
      if (nY < 0 || nY >= nTileCount) continue;
      for (let nRawX = Math.floor(oCenterTile.x - nWidth / (2 * nTileSize)); nRawX <= Math.floor(oCenterTile.x + nWidth / (2 * nTileSize)); nRawX++) {
        const nX = (nRawX % nTileCount + nTileCount) % nTileCount,
          sKey = `${oFrame.path}:${nRadarZoom}:${nRawX}:${nY}`;
        oWanted.add(sKey);
        let hImg = oExisting.get(sKey);
        if (!hImg) {
          hImg = document.createElement('img');
          hImg.alt = '';
          hImg.draggable = false;
          hImg.dataset.tileKey = sKey;
          hRadarLayer.appendChild(hImg);
        }
        if (!hImg.hasAttribute('src') && !hImg._radarFinish && Date.now() >= oState.radarBlockedUntil && Date.now() >= (oState.radarTileRetryAt.get(sKey) || 0)) {
          oState.radarTileQueue.push({
            img: hImg,
            key: sKey,
            url: OC.generateUrl(`/apps/hc_weather/api/radar/tile/${oFrame.time}/${nRadarZoom}/${nX}/${nY}`)
          });
        }
        hImg.style.left = nWidth / 2 + (nRawX - oCenterTile.x) * nTileSize + 'px';
        hImg.style.top = nHeight / 2 + (nY - oCenterTile.y) * nTileSize + 'px';
        // Radar má vlastní mřížku. Zachováme malý obrázek i při velkém zvětšení.
        hImg.style.width = hImg.style.height = '256px';
        hImg.style.transformOrigin = '0 0';
        hImg.style.transform = 'scale(' + nScale + ')';
      }
    }
    for (const [sKey, hImg] of oExisting) if (!oWanted.has(sKey)) discardRadarTile(hImg);
    pumpRadarTiles();
    const oDate = new Date(oFrame.time * 1000);
    fnElement('wp-radar-time').textContent = oDate.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    });
    fnElement('wp-radar-slider').value = nIndex;
    positionUserMarker(hMap, mapMarkerElement('radar'), oView);
  }

  //** -------------------------------------------------------------------
  /** Vybere snímky radarové animace
   * Vstupy: nTotal — počet snímků.
   * Výstup: pole indexů. Vedlejší účinky: bez zápisu.
   */
  function radarPlaybackIndices(nTotal) {
    const nCount = Math.min(3, nTotal),
      aIndices = [];
    for (let nIndex = 0; nIndex < nCount; nIndex++) aIndices.push(Math.round(nIndex * (nTotal - 1) / (nCount - 1)));
    return aIndices;
  }

  //** -------------------------------------------------------------------
  /** Přepne přehrávání radaru
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění časovač, tlačítko a může načíst radar.
   */
  function toggleRadarPlay() {
    if (oState.radarTimer) {
      stopRadar();
      return;
    }
    if (Date.now() < oState.radarBlockedUntil) return;
    if (!oState.radar) {
      ensureRadar().then(
      /** Zpracuje úspěšný výsledek asynchronní operace
       * Vstupy: žádné.
       * Výstup: navazující výsledek nebo void. Vedlejší účinky: může aktualizovat cache, stav nebo zobrazení.
       */
      () => {
        if (fieldLength({
          times: oState.radar?.frames
        }) > 1) toggleRadarPlay();
      });
      return;
    }
    const nTotal = Array.isArray(oState.radar?.frames) ? oState.radar.frames.length : 0;
    if (nTotal < 2) return;
    const aIndices = radarPlaybackIndices(nTotal);
    setPlaybackButton('wp-radar-play', true);
    oState.radarTimer = setInterval(
    /** Vykoná krok právě běžící animace
     * Vstupy: žádné.
     * Výstup: void. Vedlejší účinky: posune časový krok a mění kresbu mapy.
     */
    () => {
      const nNext = aIndices.find(/** Rozpozná hledanou položku. Vstupy: nIndex (číslo). Výstup: boolean. Vedlejší účinky: bez zápisu. */nIndex => nIndex > oState.radarIndex) ?? aIndices[0];
      showRadarFrame(nNext);
    }, 2500);
  }

  //** -------------------------------------------------------------------
  /** Zastaví radarovou animaci
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: ruší časovač a aktualizuje tlačítko.
   */
  function stopRadar() {
    if (oState.radarTimer) {
      clearInterval(oState.radarTimer);
      oState.radarTimer = null;
    }
    setPlaybackButton('wp-radar-play', false);
  }

  //** -------------------------------------------------------------------
  /** Interpretuje modelový čas s podporou UTC
   * Vstupy: sText — text data a času.
   * Výstup: objekt Date. Vedlejší účinky: bez zápisu.
   */
  function parseMapTime(sText) {
    if (!sText) return new Date();
    return new Date(/[zZ]|[+-]\d\d:\d\d$/.test(sText) ? sText : sText + 'Z');
  }

  //** -------------------------------------------------------------------
  /** Odvodí výřez modelového pole z viditelné mapy
   * Vstupy: sKind — identifikátor vrstvy.
   * Výstup: střed, poloměr a klíč cache. Vedlejší účinky: čte pohled a rozměry.
   */
  function mapFieldRequest(sKind) {
    const oView = getMapSpec(sKind),
      hMap = mapElement(sKind);
    const oBounds = weatherMapBounds(oView, hMap);
    const nExtent = Math.max(Math.abs(oBounds.north - oView.lat), Math.abs(oView.lat - oBounds.south)) * 111;
    const nWidthKm = (hMap?.clientWidth || 900) / 256 * 360 / 2 ** oView.zoom * 111 * Math.cos(oView.lat * Math.PI / 180) / 2;
    const nRadius = [200, 700, 2000, 5000].find(/** Rozpozná hledanou položku. Vstupy: nRange (číslo). Výstup: boolean. Vedlejší účinky: bez zápisu. */nRange => nRange >= 1.2 * Math.max(nExtent, nWidthKm)) || 5000;
    const nLat = Number(oView.lat.toFixed(1)),
      nLon = Number(oView.lon.toFixed(1));
    return {
      lat: nLat,
      lon: nLon,
      radius: nRadius,
      key: `${nRadius}:${nLat}:${nLon}`
    };
  }

  //** -------------------------------------------------------------------
  /** Vybere čerstvé pole pro aktuální výřez, případně jemnější pole, které ho celé pokrývá.
   * Vstupy: sKind — vrstva. Výstup: modelové pole nebo null.
   * Vedlejší účinky: čte paměť vrstvy, čas a rozměry mapy.
   */
  function cachedMapField(sKind) {
    const oRequested = mapFieldRequest(sKind);
    const bSynoptic = sKind === 'synoptic';
    const oCache = bSynoptic ? oSynoptic.fields : oState.mapFields;
    const oExact = bSynoptic ? oCache.get(oRequested.key) : oCache[oRequested.key];
    const nFreshSince = Date.now() - (bSynoptic ? 600000 : 900000);
    if (oExact?.field.stale ? oExact.field.refreshAt > Date.now() : oExact?.loadedAt > nFreshSince) return oExact.field;

    const oView = getMapSpec(sKind);
    const hMap = mapElement(sKind);
    const oBounds = weatherMapBounds(oView, hMap);
    const nHalfLongitude = (hMap?.clientWidth || 900) * 180 / (256 * 2 ** oView.zoom);
    let oBest = null;
    for (const oEntry of bSynoptic ? oCache.values() : Object.values(oCache)) {
      const oField = oEntry.field;
      const nRadius = oField.radiusKm;
      if (oField.stale || oEntry.loadedAt <= nFreshSince || !oField.center || !Number.isFinite(nRadius)
        || nRadius > 2 * oRequested.radius) continue;

      const { lat: nLat, lon: nLon } = oField.center;
      if (!Number.isFinite(nLat) || !Number.isFinite(nLon)) continue;
      const nLatSpan = Math.min(45, nRadius / 111);
      const nLonSpan = Math.min(100, nRadius / (111 * Math.max(.2, Math.cos(nLat * Math.PI / 180))));
      const nLonOffset = Math.abs(((oView.lon - nLon + 540) % 360 + 360) % 360 - 180);
      if (oBounds.north > Math.min(80, nLat + nLatSpan) || oBounds.south < Math.max(-80, nLat - nLatSpan)
        || nLonOffset + nHalfLongitude > nLonSpan) continue;

      if (!oBest || nRadius < oBest.field.radiusKm
        || (nRadius === oBest.field.radiusKm && oEntry.loadedAt > oBest.loadedAt)) oBest = oEntry;
    }
    return oBest?.field ?? null;
  }

  //** -------------------------------------------------------------------
  /** Načte vzorky větru a bouřkového potenciálu
   * Vstupy: sKind — identifikátor vrstvy.
   * Výstup: Promise s polem vzorků. Vedlejší účinky: volá API, omezuje a mění cache.
   */
  async function loadMapField(sKind) {
    const oCached = cachedMapField(sKind);
    if (oCached) return oCached;
    const {
      key: sKey,
      lat: nLat,
      lon: nLon,
      radius: nRadius
    } = mapFieldRequest(sKind);
    if (!oState.mapDataRequests[sKey]) {
      oState.mapDataRequests[sKey] = fnWeatherApi(`/api/map-field?lat=${encodeURIComponent(nLat)}&lon=${encodeURIComponent(nLon)}&radius=${nRadius}`).then(
      /** Zpracuje úspěšný výsledek asynchronní operace
       * Vstupy: oData — výsledek příslibu, pokud je potřeba.
       * Výstup: navazující výsledek nebo void. Vedlejší účinky: může aktualizovat cache, stav nebo zobrazení.
       */
      oData => {
        delete oState.mapFields[sKey];
        oState.mapFields[sKey] = { field: oData, loadedAt: Date.now() };
        // Keep a small working set even during a long trip.
        const oKeys = Object.keys(oState.mapFields);
        while (oKeys.length > 6) delete oState.mapFields[oKeys.shift()];
        return oData;
      }).catch(/** Předá chybu volajícímu a při výpadku odloží další načtení. Vstupy: oError — chyba API. Výstup: výjimka. Vedlejší účinky: může naplánovat obnovu. */oError => {
        if (isForecastUnavailable(oError)) scheduleMapFields();
        throw oError;
      }).finally(
      /** Dokončí úklid po skončení příslibu
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: uvolní příznak probíhající operace nebo zdroje požadavku.
       */
      () => {
        delete oState.mapDataRequests[sKey];
      });
    }
    return oState.mapDataRequests[sKey];
  }

  //** -------------------------------------------------------------------
  /** Najde první krok nejméně tak nový jako aktuální čas
   * Vstupy: oField — modelové pole s časy.
   * Výstup: index hodiny. Vedlejší účinky: čte aktuální čas.
   */
  function initialFieldIndex(oField) {
    const aTimes = oField?.times || [];
    let nIndex = aTimes.findIndex(/** Rozpozná požadovaný index. Vstupy: sTime (řetězec). Výstup: boolean. Vedlejší účinky: bez zápisu. */sTime => parseMapTime(sTime).getTime() >= Date.now());
    return nIndex < 0 ? 0 : Math.min(nIndex, aTimes.length - 1);
  }

  //** -------------------------------------------------------------------
  /** Najde číselnou hodnotu veličiny v bodě a čase
   * Vstupy: oPoint, sKey, nIndex — vzorek, klíč veličiny a index hodiny.
   * Výstup: číslo nebo null. Vedlejší účinky: bez zápisu.
   */
  function fieldPointRaw(oPoint, sKey, nIndex) {
    const aValues = oPoint?.[sKey];
    if (!Array.isArray(aValues) || aValues[nIndex] === null || aValues[nIndex] === undefined || aValues[nIndex] === '') return null;
    const nValue = Number(aValues[nIndex]);
    return Number.isFinite(nValue) ? nValue : null;
  }

  //** -------------------------------------------------------------------
  /** Čte veličinu s výchozí nulou
   * Vstupy: oPoint, sKey, nIndex — vzorek, klíč veličiny a index hodiny.
   * Výstup: číslo. Vedlejší účinky: bez zápisu.
   */
  function fieldPointValue(oPoint, sKey, nIndex) {
    return fieldPointRaw(oPoint, sKey, nIndex) ?? 0;
  }

  //** -------------------------------------------------------------------
  /** Připraví časovou osu a pole větru
   * Vstupy: bReset — příznak obnovy indexu.
   * Výstup: Promise<void>. Vedlejší účinky: může volat API, kreslí mapu a mění ovládání.
   */
  async function ensureWindMap(bReset = false) {
    const hStatus = fnElement('wp-wind-status');
    if (hStatus) hStatus.textContent = fnWeatherTranslate('Loading wind field…');
    try {
      const oField = await loadMapField('wind');
      if (!layerIsVisible('wind') || cachedMapField('wind') !== oField) return;
      if (bReset || !Number.isFinite(oState.windIndex)) oState.windIndex = initialFieldIndex(oField);
      const hSlider = fnElement('wp-wind-slider');
      hSlider.max = Math.max(0, oField.times.length - 1);
      hSlider.value = oState.windIndex;
      if (hStatus) hStatus.textContent = `${fnWeatherTranslate('model')} Open‑Meteo`;
      renderWindMap(true);
      renderWind();
    } catch (oEvent) {
      if (hStatus) hStatus.textContent = fnWeatherTranslate('Could not load wind:') + ' ' + oEvent.message;
    }
  }

  //** -------------------------------------------------------------------
  /** Připraví canvas pro rozměry a hustotu pixelů
   * Vstupy: hCanvas — prvek canvas.
   * Výstup: kontext a rozměry v CSS pixelech. Vedlejší účinky: nastaví rozměry a transformaci kontextu.
   */
  function resizeCanvas(hCanvas) {
    const oRect = hCanvas.getBoundingClientRect(),
      nDpr = Math.min(window.devicePixelRatio || 1, 2),
      nWidth = Math.max(1, Math.round(oRect.width * nDpr)),
      nHeight = Math.max(1, Math.round(oRect.height * nDpr));
    if (hCanvas.width !== nWidth || hCanvas.height !== nHeight) {
      hCanvas.width = nWidth;
      hCanvas.height = nHeight;
    }
    const oContext = hCanvas.getContext('2d');
    oContext.setTransform(nDpr, 0, 0, nDpr, 0, 0);
    return {
      ctx: oContext,
      w: oRect.width,
      h: oRect.height
    };
  }
  const WIND_LEVELS = {
    '10m': {
      label: '10 m',
      speed: 'wind10',
      direction: 'direction10',
      color: '#29b6f6'
    },
    '80m': {
      label: '80 m',
      speed: 'wind80',
      direction: 'direction80',
      color: '#66bb6a'
    },
    '120m': {
      label: '120 m',
      speed: 'wind120',
      direction: 'direction120',
      color: '#ffb74d'
    },
    '180m': {
      label: '180 m',
      speed: 'wind180',
      direction: 'direction180',
      color: '#ef5350'
    }
  };

  //** -------------------------------------------------------------------
  /** Vybere výškovou hladinu vykreslení větru
   * Vstupy: sLevel — identifikátor hladiny.
   * Výstup: void. Vedlejší účinky: mění nastavení vrstvy, legendu a animaci.
   */
  function setWindLevel(sLevel) {
    oState.windLevel = sLevel === 'all' || WIND_LEVELS[sLevel] ? sLevel : '10m';
    document.querySelectorAll('[data-wind-level]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => {
      const bActive = hButton.dataset.windLevel === oState.windLevel;
      hButton.classList.toggle('active', bActive);
      hButton.setAttribute('aria-pressed', String(bActive));
    });
    oState.windParticles = {};
    renderWindMap(true);
    updateWindLegend();
  }

  //** -------------------------------------------------------------------
  /** Převádí modelovaný vítr na projektované vektory
   * Vstupy: oField, hMap, oView, nIndex, sLevel — pole, mapa, pohled, hodina a hladina.
   * Výstup: pole vektorů. Vedlejší účinky: čte rozměry mapy.
   */
  function buildWindVectors(oField, hMap, oView, nIndex, sLevel = '10m') {
    const oLevelConfig = WIND_LEVELS[sLevel] || WIND_LEVELS['10m'],
      nWidth = hMap.clientWidth || 900,
      nHeight = hMap.clientHeight || 500;
    return (oField.points || []).map(/** Převede položku do výstupního pole. Vstupy: oPoint (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oPoint => {
      const oPosition = projectPoint(Number(oPoint.lat), Number(oPoint.lon), oView, nWidth, nHeight);
      let nSpeed = fieldPointRaw(oPoint, oLevelConfig.speed, nIndex),
        nDirection = fieldPointRaw(oPoint, oLevelConfig.direction, nIndex);
      // Compatibility fallback for older cached 10 m payloads only. Never invent upper-level data.
      if (sLevel === '10m') {
        if (nSpeed === null) nSpeed = fieldPointRaw(oPoint, 'wind', nIndex);
        if (nDirection === null) nDirection = fieldPointRaw(oPoint, 'direction', nIndex);
      }
      if (nSpeed === null || nDirection === null) return null;
      return {
        x: oPosition.x,
        y: oPosition.y,
        speed: nSpeed,
        dir: nDirection,
        gust: fieldPointValue(oPoint, 'gust', nIndex)
      };
    }).filter(Boolean);
  }
  // Open-Meteo returns a sparse grid. Interpolate vector components so that
  // particles do not change direction abruptly at the midpoint of two cells.

  //** -------------------------------------------------------------------
  /** Interpoluje vektor z blízkých vzorků
   * Vstupy: nX, nY, aVectors — x/y a seznam vektorů.
   * Výstup: odhad složek větru. Vedlejší účinky: bez zápisu.
   */
  function interpolateWindVector(nX, nY, aVectors) {
    if (!aVectors.length) return null;
    const aNearest = [];
    for (const oVector of aVectors) {
      const nSquaredDistance = (nX - oVector.x) ** 2 + (nY - oVector.y) ** 2;
      let nIndex = aNearest.findIndex(/** Rozpozná požadovaný index. Vstupy: oNeighbor (objekt nebo vzorek). Výstup: boolean. Vedlejší účinky: bez zápisu. */oNeighbor => nSquaredDistance < oNeighbor.d);
      if (nIndex < 0) nIndex = aNearest.length;
      if (nIndex < 4) {
        aNearest.splice(nIndex, 0, {
          v: oVector,
          d: nSquaredDistance
        });
        if (aNearest.length > 4) aNearest.pop();
      }
    }
    let nSum = 0,
      nVx = 0,
      nVy = 0;
    for (const {
      v: oVector,
      d: nSquaredDistance
    } of aNearest) {
      const nWeight = 1 / (nSquaredDistance + 256),
        nAngle = (oVector.dir + 180) * Math.PI / 180;
      nVx += Math.sin(nAngle) * oVector.speed * nWeight;
      nVy -= Math.cos(nAngle) * oVector.speed * nWeight;
      nSum += nWeight;
    }
    return {
      vx: nVx / nSum,
      vy: nVy / nSum
    };
  }

  //** -------------------------------------------------------------------
  /** Sestaví mřížku pro animaci proudění
   * Vstupy: aVectors, nWidth, nHeight — vzorkované vektory a šířka a výška.
   * Výstup: objekt mřížky. Vedlejší účinky: bez zápisu.
   */
  function windFlowGrid(aVectors, nWidth, nHeight) {
    const nStep = 32,
      nCols = Math.ceil(nWidth / nStep) + 1,
      nRows = Math.ceil(nHeight / nStep) + 1,
      aValues = [];
    for (let nY = 0; nY < nRows; nY++) for (let nX = 0; nX < nCols; nX++) aValues.push(interpolateWindVector(nX * nStep, nY * nStep, aVectors));
    return {
      step: nStep,
      cols: nCols,
      rows: nRows,
      values: aValues
    };
  }

  //** -------------------------------------------------------------------
  /** Najde interpolovaný vektor na ploše
   * Vstupy: oGrid, nX, nY — mřížka a x/y.
   * Výstup: vodorovná a svislá složka. Vedlejší účinky: bez zápisu.
   */
  function windFlowAt(oGrid, nX, nY) {
    const nGx = Math.max(0, Math.min(oGrid.cols - 1 - 1e-6, nX / oGrid.step)),
      nGy = Math.max(0, Math.min(oGrid.rows - 1 - 1e-6, nY / oGrid.step));
    const nIndex = Math.floor(nGx),
      nRow = Math.floor(nGy),
      nFx = nGx - nIndex,
      nFy = nGy - nRow,
      nIndex2 = nRow * oGrid.cols + nIndex;
    const oTopLeft = oGrid.values[nIndex2],
      oTopRight = oGrid.values[nIndex2 + 1],
      oBottomLeft = oGrid.values[nIndex2 + oGrid.cols],
      oBottomRight = oGrid.values[nIndex2 + oGrid.cols + 1];
    return {
      vx: (oTopLeft.vx * (1 - nFx) + oTopRight.vx * nFx) * (1 - nFy) + (oBottomLeft.vx * (1 - nFx) + oBottomRight.vx * nFx) * nFy,
      vy: (oTopLeft.vy * (1 - nFx) + oTopRight.vy * nFx) * (1 - nFy) + (oBottomLeft.vy * (1 - nFx) + oBottomRight.vy * nFx) * nFy
    };
  }

  //** -------------------------------------------------------------------
  /** Vytvoří počáteční částice větru pro plátno
   * Vstupy: nWidth, nHeight, sLevel — šířka, výška a modelová hladina.
   * Výstup: pole částic. Vedlejší účinky: bez zápisu.
   */
  function seedWindParticles(nWidth, nHeight, sLevel) {
    const bMobile = window.matchMedia?.('(max-width: 760px)').matches ?? window.innerWidth <= 760;
    const bAll = oState.windLevel === 'all';
    // v0.8.3: denser adaptive field. Single-level desktop maps deliberately use
    // many more particles; all-level mode reduces each layer to preserve readability.
    const nDivisor = bMobile ? bAll ? 3200 : 1450 : bAll ? 1550 : 650;
    const nMin = bMobile ? bAll ? 90 : 190 : bAll ? 180 : 480;
    const nMax = bMobile ? bAll ? 240 : 560 : bAll ? 520 : 1600;
    const nCount = Math.max(nMin, Math.min(nMax, Math.round(nWidth * nHeight / nDivisor)));
    const nSeed = {
      '10m': 17,
      '80m': 31,
      '120m': 47,
      '180m': 67
    }[sLevel] || 17;
    oState.windParticles[sLevel] = Array.from({
      length: nCount
    }, /** Vytvoří odvozenou položku pole. Vstupy: oIgnoredError (objekt nebo vzorek), nIndex (číslo). Výstup: hodnota pro zadaný index. Vedlejší účinky: bez externího zápisu. */(oIgnoredError, nIndex) => ({
      x: (nIndex * 83.17 + nSeed * 13) % nWidth,
      y: (nIndex * 47.31 + nSeed * 19) % nHeight,
      life: 70 + (nIndex * 29 + nSeed) % 180,
      cache: null,
      tick: 0
    }));
  }

  //** -------------------------------------------------------------------
  /** Připraví barvu částice podle hladiny
   * Vstupy: sLevel, nAlpha — hladina a průhlednost.
   * Výstup: řetězec CSS RGBA. Vedlejší účinky: bez zápisu.
   */
  function windParticleColor(sLevel, nAlpha = .88) {
    const sHex = (WIND_LEVELS[sLevel] || WIND_LEVELS['10m']).color.replace('#', '');
    const nRed = parseInt(sHex.slice(0, 2), 16),
      nGreen = parseInt(sHex.slice(2, 4), 16),
      nBlue = parseInt(sHex.slice(4, 6), 16);
    return `rgba(${nRed},${nGreen},${nBlue},${nAlpha})`;
  }

  //** -------------------------------------------------------------------
  /** Zobrazí legendu aktivních hladin větru
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění DOM.
   */
  function updateWindLegend() {
    const hLegend = fnElement('wp-wind-legend');
    if (!hLegend) return;
    if (oState.windLevel === 'all') {
      hLegend.innerHTML = `<strong>${fnEscape(fnWeatherTranslate('Altitude levels'))}</strong><div class="wp-wind-level-legend">${Object.entries(WIND_LEVELS).map(/** Převede položku do výstupního pole. Vstupy: [sKey,oLevel]. Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */([sKey, oLevel]) => `<span><i style="background:${oLevel.color}"></i>${oLevel.label}</span>`).join('')}</div><small>${fnEscape(fnWeatherTranslate('Wind speed controls particle movement speed, not line length.'))}</small>`;
    } else {
      const oLevel = WIND_LEVELS[oState.windLevel] || WIND_LEVELS['10m'];
      hLegend.innerHTML = `<strong><i class="wp-legend-dot" style="background:${oLevel.color}"></i> ${fnEscape(fnWeatherTranslate('Wind'))} ${oLevel.label}</strong><small>${fnEscape(fnWeatherTranslate('Direction = movement direction · stronger wind = faster movement.'))}</small>`;
    }
  }

  //** -------------------------------------------------------------------
  /** Připraví pole větru a animaci částic
   * Vstupy: bResetParticles — příznak nového rozmístění částic.
   * Výstup: void. Vedlejší účinky: mění plátno, částice a snímkový časovač.
   */
  function renderWindMap(bResetParticles = false) {
    if (!layerIsVisible('wind')) return;
    const oField = cachedMapField('wind');
    if (!oField) {
      stopWindAnimation();
      const hCanvas2 = fnElement('wp-wind-canvas');
      if (hCanvas2) {
        const oCanvasSize = resizeCanvas(hCanvas2);
        oCanvasSize.ctx.clearRect(0, 0, oCanvasSize.w, oCanvasSize.h);
      }
      return;
    }
    const hMap = mapElement('wind'),
      oBase = mapBaseElement('wind'),
      hCanvas = fnElement('wp-wind-canvas'),
      hMarker = mapMarkerElement('wind');
    if (!hMap || !oBase || !hCanvas) return;
    const oView = getMapSpec('wind');
    const oDim = resizeCanvas(hCanvas),
      oRequestedLevels = oState.windLevel === 'all' ? Object.keys(WIND_LEVELS) : [oState.windLevel];
    const oVectorSets = {};
    oRequestedLevels.forEach(/** Zpracuje právě procházenou položku. Vstupy: sLevel (řetězec). Výstup: výsledek uvedeného výrazu. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */sLevel => oVectorSets[sLevel] = buildWindVectors(oField, hMap, oView, oState.windIndex, sLevel));
    const oLevels = oRequestedLevels.filter(/** Rozhodne o ponechání položky. Vstupy: sLevel (řetězec). Výstup: boolean. Vedlejší účinky: bez zápisu. */sLevel => oVectorSets[sLevel].length > 0);
    const oFlowGrids = {};
    oLevels.forEach(/** Zpracuje právě procházenou položku. Vstupy: sLevel (řetězec). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */sLevel => {
      oFlowGrids[sLevel] = windFlowGrid(oVectorSets[sLevel], oDim.w, oDim.h);
    });
    if (bResetParticles) oState.windParticles = {};
    oLevels.forEach(/** Zpracuje právě procházenou položku. Vstupy: sLevel (řetězec). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */sLevel => {
      if (!oState.windParticles[sLevel]?.length) seedWindParticles(oDim.w, oDim.h, sLevel);
    });
    fnElement('wp-wind-slider').value = oState.windIndex;
    fnElement('wp-wind-time').textContent = parseMapTime(oField.times[oState.windIndex]).toLocaleString([], {
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
    const hStatus = fnElement('wp-wind-status');
    if (hStatus) hStatus.textContent = oField.stale ? fnWeatherTranslate('Older forecast. Retrying automatically.') : oLevels.length ? (oState.windLevel === 'all' ? `${oLevels.length} ${fnWeatherTranslate('levels')}` : `${fnWeatherTranslate('wind')} ${WIND_LEVELS[oState.windLevel].label}`) + ' · Open‑Meteo' : fnWeatherTranslate('Data for the selected level are not available');
    updateWindLegend();
    stopWindAnimation();
    const oContext = oDim.ctx;
    oContext.clearRect(0, 0, oDim.w, oDim.h);
    if (!oLevels.length) return;
    let nLast = performance.now();

    //** -------------------------------------------------------------------
    /** Nakreslí následující snímek animace větru
     * Vstupy: nNow — čas animačního snímku.
     * Výstup: void. Vedlejší účinky: vykresluje plátno a plánuje další snímek.
     */
    function frame(nNow) {
      if (!layerIsVisible('wind')) return;
      const nDt = Math.min(2.2, Math.max(.45, (nNow - nLast) / 16.67));
      nLast = nNow;
      oContext.clearRect(0, 0, oDim.w, oDim.h);
      oContext.lineCap = 'round';
      for (const sLevel of oLevels) {
        const oGrid = oFlowGrids[sLevel],
          aParticles = oState.windParticles[sLevel] || [],
          sColor = windParticleColor(sLevel, oState.windLevel === 'all' ? .88 : .94);
        for (const oParticle of aParticles) {
          const oVelocity = windFlowAt(oGrid, oParticle.x, oParticle.y),
            nSpeed = Math.hypot(oVelocity.vx, oVelocity.vy);
          if (nSpeed < .05) continue;
          // Short, nearly constant glyph length. Speed is encoded by travel velocity.
          const nVisualLen = oState.windLevel === 'all' ? 7 : 9,
            nVelocity = Math.max(.45, Math.min(5.4, .28 + nSpeed * .11)),
            nDx = oVelocity.vx / nSpeed,
            nDy = oVelocity.vy / nSpeed;
          oContext.beginPath();
          oContext.moveTo(oParticle.x - nDx * nVisualLen * .45, oParticle.y - nDy * nVisualLen * .45);
          oContext.lineTo(oParticle.x + nDx * nVisualLen * .55, oParticle.y + nDy * nVisualLen * .55);
          oContext.lineWidth = oState.windLevel === 'all' ? 1.8 : 2.2;
          oContext.strokeStyle = 'rgba(0,0,0,.38)';
          oContext.stroke();
          oContext.beginPath();
          oContext.moveTo(oParticle.x - nDx * nVisualLen * .45, oParticle.y - nDy * nVisualLen * .45);
          oContext.lineTo(oParticle.x + nDx * nVisualLen * .55, oParticle.y + nDy * nVisualLen * .55);
          oContext.lineWidth = oState.windLevel === 'all' ? 1.05 : 1.35;
          oContext.strokeStyle = sColor;
          oContext.stroke();
          oParticle.x += nDx * nVelocity * nDt;
          oParticle.y += nDy * nVelocity * nDt;
          oParticle.life -= nDt;
          if (oParticle.life < 0 || oParticle.x < -20 || oParticle.x > oDim.w + 20 || oParticle.y < -20 || oParticle.y > oDim.h + 20) {
            oParticle.x = Math.random() * oDim.w;
            oParticle.y = Math.random() * oDim.h;
            oParticle.life = 80 + Math.random() * 170;
            oParticle.cache = null;
          }
        }
      }
      oState.windRaf = requestAnimationFrame(frame);
    }
    oState.windRaf = requestAnimationFrame(frame);
  }

  //** -------------------------------------------------------------------
  /** Zastaví snímky větrných částic
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: ruší requestAnimationFrame.
   */
  function stopWindAnimation() {
    if (oState.windRaf) {
      cancelAnimationFrame(oState.windRaf);
      oState.windRaf = null;
    }
  }

  //** -------------------------------------------------------------------
  /** Přepne přehrávání časové osy větru
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění časovač a může načíst pole.
   */
  function toggleWindPlay() {
    if (oState.windTimer) {
      stopWindPlay();
      return;
    }
    const oField = cachedMapField('wind');
    if (!oField) {
      ensureWindMap().then(
      /** Zpracuje úspěšný výsledek asynchronní operace
       * Vstupy: žádné.
       * Výstup: navazující výsledek nebo void. Vedlejší účinky: může aktualizovat cache, stav nebo zobrazení.
       */
      () => {
        const oField2 = cachedMapField('wind');
        if (fieldLength(oField2) > 1) toggleWindPlay();
      });
      return;
    }
    const nTotal = fieldLength(oField);
    if (nTotal < 2) return;
    setPlaybackButton('wp-wind-play', true);
    oState.windTimer = setInterval(
    /** Vykoná krok právě běžící animace
     * Vstupy: žádné.
     * Výstup: void. Vedlejší účinky: posune časový krok a mění kresbu mapy.
     */
    () => {
      oState.windIndex = safeNextIndex(oState.windIndex, nTotal);
      renderWindMap(false);
      renderWind();
    }, 950);
  }

  //** -------------------------------------------------------------------
  /** Zastaví časovou osu větru
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: ruší časovač a mění tlačítko.
   */
  function stopWindPlay() {
    if (oState.windTimer) {
      clearInterval(oState.windTimer);
      oState.windTimer = null;
    }
    setPlaybackButton('wp-wind-play', false);
  }

  //** -------------------------------------------------------------------
  /** Vykreslí odhad větru v aktivním místě
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění obsah DOM.
   */
  function renderWind() {
    if (!oState.weather) return;
    const oCurrent = oState.weather.current || {},
      aHours = hourlyRows().slice(0, 12),
      hBox = fnElement('wp-wind-current'),
      hList = fnElement('wp-wind-hours');
    if (!hBox || !hList) return;
    hBox.innerHTML = `<div class="wp-wind-arrow" style="transform:rotate(${Number(oCurrent.wind_direction_10m) || 0}deg)">↑</div><div><strong>${fnRound(oCurrent.wind_speed_10m)} km/h</strong><span>10 m · ${fnWindDir(oCurrent.wind_direction_10m)} · ${fnEscape(fnWeatherTranslate('gusts'))} ${fnRound(oCurrent.wind_gusts_10m)} km/h</span></div>`;
    hList.innerHTML = aHours.map(/** Převede položku do výstupního pole. Vstupy: oHour (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oHour => `<div><time>${fnFmtTime(oHour.time)}</time><span class="wp-mini-arrow" style="transform:rotate(${Number(oHour.windDir) || 0}deg)">↑</span><strong>${fnRound(oHour.wind)} km/h</strong><small>${fnEscape(fnWeatherTranslate('gust'))} ${fnRound(oHour.gust)}</small></div>`).join('');
  }

  //** -------------------------------------------------------------------
  /** Vypočte orientační skóre bouřek
   * Vstupy: oHour — hodinový vzorek s CAPE, srážkami, nárazy a WMO kódem.
   * Výstup: skóre v intervalu 0–1. Vedlejší účinky: bez zápisu.
   */
  function stormPotential(oHour) {
    if ([95, 96, 99].includes(Number(oHour.code))) return 1;
    const nCape = Math.max(0, Number(oHour.cape) || 0),
      nProbability = Math.max(0, Math.min(100, Number(oHour.prob) || 0));
    // Gusts or a chance of ordinary rain alone do not imply a thunderstorm.
    if (nCape < 100) return 0;
    return Math.min(1, (nCape - 100) / 1250 * (.3 + .7 * nProbability / 100));
  }

  //** -------------------------------------------------------------------
  /** Určí slovní třídu bouřkového potenciálu
   * Vstupy: oHour — hodinový vzorek.
   * Výstup: trojice štítek, třída a symbol. Vedlejší účinky: bez zápisu.
   */
  function stormRisk(oHour) {
    const nScore = stormPotential(oHour);
    if (nScore >= .72) return [fnWeatherTranslate('High'), 'high', '⛈️'];
    if (nScore >= .38) return [fnWeatherTranslate('Elevated'), 'medium', '🌩️'];
    if (nScore >= .1) return [fnWeatherTranslate('Low'), 'low', '🌦️'];
    return [fnWeatherTranslate('Minimal'), 'none', '☁️'];
  }

  //** -------------------------------------------------------------------
  /** Určí bouřkový potenciál bodu
   * Vstupy: oPoint, nIndex — vzorek mřížky a index času.
   * Výstup: trojice rizika. Vedlejší účinky: bez zápisu.
   */
  function pointStormRisk(oPoint, nIndex) {
    return stormRisk({
      cape: fieldPointValue(oPoint, 'cape', nIndex),
      gust: fieldPointValue(oPoint, 'gust', nIndex),
      prob: fieldPointValue(oPoint, 'probability', nIndex),
      code: fieldPointValue(oPoint, 'code', nIndex)
    });
  }

  //** -------------------------------------------------------------------
  /** Připraví bouřkovou vrstvu a časovou osu
   * Vstupy: bReset — příznak obnovy indexu.
   * Výstup: Promise<void>. Vedlejší účinky: může volat API, mění mapu a popisky.
   */
  async function ensureStormMap(bReset = false) {
    const hStatus = fnElement('wp-storm-status');
    if (hStatus) hStatus.textContent = fnWeatherTranslate('Loading storm map…');
    try {
      const oField = await loadMapField('storms');
      if (!layerIsVisible('storms') || cachedMapField('storms') !== oField) return;
      if (bReset || !Number.isFinite(oState.stormIndex)) oState.stormIndex = initialFieldIndex(oField);
      const hSlider = fnElement('wp-storm-slider');
      hSlider.max = Math.max(0, oField.times.length - 1);
      hSlider.value = oState.stormIndex;
      if (hStatus) hStatus.textContent = oField.stale ? fnWeatherTranslate('Older forecast. Retrying automatically.') : `CAPE + ${fnWeatherTranslate('precipitation')} + ${fnWeatherTranslate('Thunderstorm')}`;
      renderStormMapFrame();
      renderStorms();
    } catch (oEvent) {
      if (hStatus) hStatus.textContent = fnWeatherTranslate('Could not load storm map:') + ' ' + oEvent.message;
    }
  }

  //** -------------------------------------------------------------------
  /** Odhadne typický rozestup bodů mřížky
   * Vstupy: aPoints — pole projektovaných bodů.
   * Výstup: rozestup v pixelech. Vedlejší účinky: bez zápisu.
   */
  function stormSampleSpacing(aPoints) {
    const aDistances = aPoints.map(/** Převede položku do výstupního pole. Vstupy: oPoint (objekt nebo vzorek), nIndex (číslo). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */(oPoint, nIndex) => {
      let nNearest = Infinity;
      for (let nOtherIndex = 0; nOtherIndex < aPoints.length; nOtherIndex++) {
        if (nIndex === nOtherIndex) continue;
        const nDx = oPoint.x - aPoints[nOtherIndex].x,
          nDy = oPoint.y - aPoints[nOtherIndex].y,
          nDistance = Math.hypot(nDx, nDy);
        if (nDistance > 1 && nDistance < nNearest) nNearest = nDistance;
      }
      return nNearest;
    }).filter(Number.isFinite).sort(/** Porovná dvě hodnoty pro seřazení. Vstupy: nFirst (číslo), nSecond (číslo). Výstup: číselné pořadí. Vedlejší účinky: bez zápisu. */(nFirst, nSecond) => nFirst - nSecond);
    return aDistances.length ? aDistances[Math.floor(aDistances.length / 2)] : 0;
  }

  //** -------------------------------------------------------------------
  /** Interpoluje bouřkové skóre na ploše
   * Vstupy: nX, nY, aPoints, nSpacing — x/y, body a rozestup.
   * Výstup: skóre nebo chybějící hodnota. Vedlejší účinky: bez zápisu.
   */
  function interpolateStormSignal(nX, nY, aPoints, nSpacing) {
    if (!aPoints.length || nSpacing <= 0) return null;
    const aNearest = [];
    for (const oPoint of aPoints) {
      const nD2 = (oPoint.x - nX) ** 2 + (oPoint.y - nY) ** 2;
      if (aNearest.length < 4) {
        aNearest.push({
          d2: nD2,
          value: oPoint.value
        });
        aNearest.sort(/** Porovná dvě hodnoty pro seřazení. Vstupy: oFirst (objekt nebo vzorek), oSecond (objekt nebo vzorek). Výstup: číselné pořadí. Vedlejší účinky: bez zápisu. */(oFirst, oSecond) => oFirst.d2 - oSecond.d2);
      } else if (nD2 < aNearest[3].d2) {
        aNearest[3] = {
          d2: nD2,
          value: oPoint.value
        };
        aNearest.sort(/** Porovná dvě hodnoty pro seřazení. Vstupy: oFirst (objekt nebo vzorek), oSecond (objekt nebo vzorek). Výstup: číselné pořadí. Vedlejší účinky: bez zápisu. */(oFirst, oSecond) => oFirst.d2 - oSecond.d2);
      }
    }
    const nDistance = Math.sqrt(aNearest[0].d2);
    if (nDistance > nSpacing * 1.9) return null;
    const nSmooth = (nSpacing * .25) ** 2;
    let nSum = 0,
      nWeight = 0;
    for (const oPoint of aNearest) {
      const nWidth = 1 / (oPoint.d2 + nSmooth);
      nSum += oPoint.value * nWidth;
      nWeight += nWidth;
    }
    return {
      value: nSum / nWeight,
      coverage: Math.max(0, Math.min(1, (nSpacing * 1.9 - nDistance) / (nSpacing * .8)))
    };
  }

  //** -------------------------------------------------------------------
  /** Nakreslí aktuální krok vrstvy bouřek
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění plátno, čas a souhrn rizika.
   */
  function renderStormMapFrame() {
    if (!layerIsVisible('storms')) return;
    const oField = cachedMapField('storms'),
      hCanvas = fnElement('wp-storm-canvas');
    if (!oField) {
      if (hCanvas) {
        const oCanvasSize = resizeCanvas(hCanvas);
        oCanvasSize.ctx.clearRect(0, 0, oCanvasSize.w, oCanvasSize.h);
      }
      return;
    }
    const hMap = mapElement('storms'),
      oBase = mapBaseElement('storms'),
      hMarker = mapMarkerElement('storms');
    if (!hMap || !oBase || !hCanvas) return;
    const oView = getMapSpec('storms');
    const {
      ctx: oContext,
      w: nWidth,
      h: nHeight
    } = resizeCanvas(hCanvas);
    oContext.clearRect(0, 0, nWidth, nHeight);
    const aPoints = (oField.points || []).map(/** Převede položku do výstupního pole. Vstupy: oPoint (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oPoint => {
      const oProjected = projectPoint(Number(oPoint.lat), Number(oPoint.lon), oView, nWidth, nHeight);
      return {
        ...oProjected,
        value: stormPotential({
          cape: fieldPointValue(oPoint, 'cape', oState.stormIndex),
          prob: fieldPointValue(oPoint, 'probability', oState.stormIndex),
          code: fieldPointValue(oPoint, 'code', oState.stormIndex)
        })
      };
    });
    const nSpacing = stormSampleSpacing(aPoints),
      nStep = 9,
      nSw = Math.max(1, Math.ceil(nWidth / nStep)),
      nSh = Math.max(1, Math.ceil(nHeight / nStep));
    if (nSpacing > 0 && nWidth > 0 && nHeight > 0) {
      const hSmall = document.createElement('canvas');
      hSmall.width = nSw;
      hSmall.height = nSh;
      const oSmallCtx = hSmall.getContext('2d'),
        oPixels = oSmallCtx.createImageData(nSw, nSh);
      for (let nY = 0; nY < nSh; nY++) for (let nX = 0; nX < nSw; nX++) {
        const oSample = interpolateStormSignal((nX + .5) * nWidth / nSw, (nY + .5) * nHeight / nSh, aPoints, nSpacing);
        if (!oSample || oSample.value < .1) continue;
        const nValue = oSample.value,
          nIndex = (nY * nSw + nX) * 4;
        oPixels.data[nIndex] = nValue < .6 ? 246 : Math.round(246 - (nValue - .6) * 70);
        oPixels.data[nIndex + 1] = Math.round(200 - 165 * nValue);
        oPixels.data[nIndex + 2] = Math.round(48 - 20 * nValue);
        oPixels.data[nIndex + 3] = Math.round((.13 + .54 * nValue) * oSample.coverage * 255);
      }
      oSmallCtx.putImageData(oPixels, 0, 0);
      oContext.imageSmoothingEnabled = true;
      oContext.drawImage(hSmall, 0, 0, nWidth, nHeight);
    }
    const nActive = aPoints.filter(/** Rozhodne o ponechání položky. Vstupy: oPoint (objekt nebo vzorek). Výstup: boolean. Vedlejší účinky: bez zápisu. */oPoint => oPoint.value >= .38).length,
      nHigh = aPoints.filter(/** Rozhodne o ponechání položky. Vstupy: oPoint (objekt nebo vzorek). Výstup: boolean. Vedlejší účinky: bez zápisu. */oPoint => oPoint.value >= .72).length;
    fnElement('wp-storm-slider').value = oState.stormIndex;
    fnElement('wp-storm-time').textContent = parseMapTime(oField.times[oState.stormIndex]).toLocaleString([], {
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
    const hActivity = fnElement('wp-storm-map-activity');
    if (hActivity) hActivity.textContent = nHigh ? `${nHigh} ${fnWeatherTranslate('areas with high potential')}` : nActive ? `${nActive} ${fnWeatherTranslate('areas with elevated potential')}` : fnWeatherTranslate('No significant storm activity in the loaded area');
  }

  //** -------------------------------------------------------------------
  /** Přepne přehrávání bouřek
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění časovač a může načíst pole.
   */
  function toggleStormPlay() {
    if (oState.stormTimer) {
      stopStormPlay();
      return;
    }
    const oField = cachedMapField('storms');
    if (!oField) {
      ensureStormMap().then(
      /** Zpracuje úspěšný výsledek asynchronní operace
       * Vstupy: žádné.
       * Výstup: navazující výsledek nebo void. Vedlejší účinky: může aktualizovat cache, stav nebo zobrazení.
       */
      () => {
        const oField2 = cachedMapField('storms');
        if (fieldLength(oField2) > 1) toggleStormPlay();
      });
      return;
    }
    const nTotal = fieldLength(oField);
    if (nTotal < 2) return;
    setPlaybackButton('wp-storm-play', true);
    oState.stormTimer = setInterval(
    /** Vykoná krok právě běžící animace
     * Vstupy: žádné.
     * Výstup: void. Vedlejší účinky: posune časový krok a mění kresbu mapy.
     */
    () => {
      oState.stormIndex = safeNextIndex(oState.stormIndex, nTotal);
      renderStormMapFrame();
      renderStorms();
    }, 1000);
  }

  //** -------------------------------------------------------------------
  /** Zastaví přehrávání bouřek
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: ruší časovač a mění tlačítko.
   */
  function stopStormPlay() {
    if (oState.stormTimer) {
      clearInterval(oState.stormTimer);
      oState.stormTimer = null;
    }
    setPlaybackButton('wp-storm-play', false);
  }

  //** -------------------------------------------------------------------
  /** Vykreslí bodové bouřkové riziko podle hodin
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění DOM.
   */
  function renderStorms() {
    if (!oState.weather) return;
    const aHours = hourlyRows().slice(0, 24),
      hSummary = fnElement('wp-storm-summary'),
      hList = fnElement('wp-storm-hours');
    if (!hSummary || !hList) return;
    let oBest = {
      score: -1,
      h: null,
      r: null
    };
    aHours.forEach(/** Zpracuje právě procházenou položku. Vstupy: oHour (objekt nebo vzorek). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */oHour => {
      const aRisk = stormRisk(oHour),
        nScore = {
          none: 0,
          low: 1,
          medium: 2,
          high: 3
        }[aRisk[1]];
      if (nScore > oBest.score) oBest = {
        score: nScore,
        h: oHour,
        r: aRisk
      };
    });
    hSummary.innerHTML = oBest.h ? `<div class="wp-storm-level ${oBest.r[1]}"><span>${oBest.r[2]}</span><div><small>${fnEscape(fnWeatherTranslate('Highest estimate in the next 24 h for the selected location'))}</small><strong>${fnEscape(oBest.r[0])}</strong><em>${fnFmtTime(oBest.h.time)} · CAPE ${fnRound(oBest.h.cape)} J/kg · ${fnEscape(fnWeatherTranslate('precipitation'))} ${fnRound(oBest.h.prob)} % · ${fnEscape(fnWeatherTranslate('gusts'))} ${fnRound(oBest.h.gust)} km/h</em></div></div>` : '';
    hList.innerHTML = aHours.map(/** Převede položku do výstupního pole. Vstupy: oHour (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oHour => {
      const aRisk = stormRisk(oHour);
      return `<div class="wp-storm-hour ${aRisk[1]}"><time>${fnFmtTime(oHour.time)}</time><span>${aRisk[2]}</span><strong>${fnEscape(aRisk[0])}</strong><small>CAPE ${fnRound(oHour.cape)} · 🌧️ ${fnRound(oHour.prob)}% · 💨 ${fnRound(oHour.gust)}</small></div>`;
    }).join('');
  }

  // A viewport-sized sample grid keeps ALADIN requests bounded and improves detail
  // when zooming in. The map is interpolated from samples, not the native 1 km raster.

  //** -------------------------------------------------------------------
  /** Odvodí oblast vzorkování ALADIN
   * Vstupy: žádné.
   * Výstup: střed, poloměr a klíč cache. Vedlejší účinky: čte pohled a rozměry.
   */
  function aladinFieldRequest() {
    const oView = getMapSpec('aladin'),
      hMap = mapElement('aladin');
    const nHalfPixels = Math.max(hMap?.clientWidth || 900, hMap?.clientHeight || 420) / 2;
    const nHalfKm = nHalfPixels * 156.543 * Math.max(.25, Math.cos(oView.lat * Math.PI / 180)) / 2 ** oView.zoom;
    const nRadius = [20, 40, 80, 160, 320, 640].find(/** Rozpozná hledanou položku. Vstupy: nValue (číslo). Výstup: boolean. Vedlejší účinky: bez zápisu. */nValue => nValue >= nHalfKm * 1.35) || 640;
    const nStep = Math.max(.02, nRadius / 500);
    const nLat = Number((Math.round(oView.lat / nStep) * nStep).toFixed(4));
    const nLon = Number((Math.round(oView.lon / nStep) * nStep).toFixed(4));
    return {
      lat: nLat,
      lon: nLon,
      radius: nRadius,
      key: `${nRadius}:${nLat}:${nLon}`
    };
  }

  //** -------------------------------------------------------------------
  /** Vybere čerstvé pole ALADIN pro stejný výřez nebo pro překrývající se výřez v blízkém měřítku.
   * Vstupy: žádné. Výstup: pole nebo null. Vedlejší účinky: čte cache a pohled mapy.
   */
  function aladinCachedField() {
    const oRequested = aladinFieldRequest();
    const oExact = oState.aladinFields[oRequested.key];
    const nNow = Date.now();
    if (oExact?.stale && oExact.refreshAt > nNow) return oExact;
    if (oExact && !oExact.stale && nNow - oExact.loadedAt < (oExact.available === false ? 300000 : 1200000)) return oExact;
    const oView = getMapSpec('aladin');
    const hMap = mapElement('aladin');
    const oBounds = weatherMapBounds(oView, hMap);
    const nHalfLongitude = (hMap?.clientWidth || 900) * 180 / (256 * 2 ** oView.zoom);
    let oBest = null;
    for (const oField of Object.values(oState.aladinFields)) {
      const oArea = oField.request;
      if (!oArea || oField.stale || oField.available === false || nNow - oField.loadedAt >= 1200000 || oArea.radius > 2 * oRequested.radius) continue;
      const nLatitudeSpan = oArea.radius / 111;
      const nLongitudeSpan = oArea.radius / (111 * Math.max(.25, Math.cos(oArea.lat * Math.PI / 180)));
      const nLongitudeOffset = Math.abs(((oView.lon - oArea.lon + 540) % 360 + 360) % 360 - 180);
      if (oBounds.north > Math.min(80, oArea.lat + nLatitudeSpan) || oBounds.south < Math.max(-80, oArea.lat - nLatitudeSpan)
        || nLongitudeOffset + nHalfLongitude > nLongitudeSpan) continue;
      if (!oBest || oArea.radius < oBest.request.radius || (oArea.radius === oBest.request.radius && oField.loadedAt > oBest.loadedAt)) oBest = oField;
    }
    return oBest;
  }

  //** -------------------------------------------------------------------
  /** Zobrazí stav nedostupnosti dat v oblasti
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: aktualizuje stav vrstvy a překreslí ji.
   */
  function showAladinNoData() {
    const hStatus = fnElement('wp-aladin-status');
    if (hStatus) {
      hStatus.textContent = fnWeatherTranslate('ALADIN forecast has no data for this area.');
      hStatus.title = '';
      hStatus.classList.remove('is-error');
    }
  }

  //** -------------------------------------------------------------------
  /** Synchronizuje čas a stav při výměně zobrazeného pole ALADIN.
   * Vstupy: oField — dostupné modelové pole. Výstup: void.
   * Vedlejší účinky: přenese vybraný čas na novou osu a změní stav vrstvy.
   */
  function syncAladinField(oField) {
    const nPreviousTime = oState.aladinTime;
    const nNearest = nPreviousTime === null ? -1 : oField.times.findIndex(/** Najde stejný nebo navazující čas. Vstupy: sTime — čas. Výstup: boolean. Vedlejší účinky: žádné. */sTime => parseMapTime(sTime).getTime() >= nPreviousTime);
    oState.aladinIndex = nNearest >= 0 ? nNearest : initialFieldIndex(oField);
    oState.aladinDisplayedField = oField;
    fnElement('wp-aladin-slider').max = oField.times.length - 1;
    const hStatus = fnElement('wp-aladin-status');
    if (hStatus) {
      hStatus.textContent = oField.stale ? fnWeatherTranslate('Older forecast. Retrying automatically.') : 'ČHMÚ ALADIN · Open‑Meteo';
      hStatus.title = '';
      hStatus.classList.remove('is-error');
    }
  }

  //** -------------------------------------------------------------------
  /** Zobrazí pole z cache včetně případného stavu bez dat.
   * Vstupy: oField — položka cache. Výstup: dostupné pole nebo null.
   * Vedlejší účinky: přepočte plátno a stav.
   */
  function showAladinField(oField) {
    renderAladinMapFrame();
    return oField.available === false ? null : oField;
  }

  //** -------------------------------------------------------------------
  /** Naplánuje soustředěné načítání při pohybu mapy
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: nastavuje časovač načtení.
   */
  function scheduleAladinFieldLoad() {
    const sKey = aladinFieldRequest().key;
    if (!layerIsVisible('aladin') || aladinCachedField() || Object.keys(oState.aladinRequests).length) return;
    const nWait = Math.max(nForecastUnavailableUntil, oState.aladinBlockedUntil, oState.aladinFailedUntil[sKey] || 0) - Date.now();
    clearTimeout(oState.aladinLoadTimer);
    oState.aladinLoadTimer = setTimeout(
    /** Znovu vybere aktuální výřez po době čekání. Vstupy: žádné. Výstup: void. Vedlejší účinky: může načíst modelové pole. */
    () => {
      if (layerIsVisible('aladin') && !aladinCachedField()) void ensureAladinMap();
    }, Math.min(2147483647, Math.max(750, nWait)));
  }

  //** -------------------------------------------------------------------
  /** Načte vzorky ALADIN a nastaví časovou osu
   * Vstupy: žádné.
   * Výstup: Promise s polem nebo null. Vedlejší účinky: volá API, obnovuje cache a kresbu.
   */
  async function ensureAladinMap() {
    const oRequest = aladinFieldRequest(),
      {
        key: sKey,
        lat: nLat,
        lon: nLon,
        radius: nRadius
      } = oRequest,
      hStatus = fnElement('wp-aladin-status');
    const oCachedField = aladinCachedField();
    if (oCachedField) return showAladinField(oCachedField);
    if (Date.now() < oState.aladinBlockedUntil) {
      if (hStatus && oState.aladinRateLimited) {
        hStatus.textContent = fnWeatherTranslate('ALADIN is temporarily rate limited. Retrying automatically.');
        hStatus.title = '';
        hStatus.classList.add('is-error');
      }
      scheduleAladinFieldLoad();
      return null;
    }
    if (Date.now() < (oState.aladinFailedUntil[sKey] || 0)) return null;
    if (!oState.aladinRequests[sKey] && Object.keys(oState.aladinRequests).length) return null;
    if (!oState.aladinRequests[sKey]) {
      if (hStatus) {
        hStatus.textContent = fnWeatherTranslate('Loading ALADIN forecast…');
        hStatus.classList.remove('is-error');
      }
      oState.aladinRequests[sKey] = fnWeatherApi(`/api/aladin-field?lat=${encodeURIComponent(nLat)}&lon=${encodeURIComponent(nLon)}&radius=${nRadius}`).then(
      /** Zpracuje úspěšný výsledek asynchronní operace
       * Vstupy: oField — výsledek příslibu, pokud je potřeba.
       * Výstup: navazující výsledek nebo void. Vedlejší účinky: může aktualizovat cache, stav nebo zobrazení.
       */
      oField => {
        const bNoData = oField?.available === false && oField?.reason === 'no-data';
        if (!bNoData && (!Array.isArray(oField?.times) || !oField.times.length || !Array.isArray(oField.points) || !oField.points.length)) {
          throw new Error(fnWeatherTranslate('ALADIN forecast has no data for this area.'));
        }
        oField.loadedAt = Date.now();
        oField.request = oRequest;
        delete oState.aladinFields[sKey];
        oState.aladinFields[sKey] = oField;
        const aKeys = Object.keys(oState.aladinFields);
        if (aKeys.length > 8) delete oState.aladinFields[aKeys[0]];
        return oField;
      }).catch(
      /** Zpracuje odmítnutí asynchronní operace
       * Vstupy: oError — chyba, pokud ji obsluha potřebuje.
       * Výstup: náhradní hodnota nebo propagovaná chyba. Vedlejší účinky: může zaznamenat chybu nebo aktualizovat stav.
       */
      oError => {
        if (oError.status === 429 || oError.reason === 'busy') {
          const bRateLimited = oError.status === 429;
          const nSeconds = Number.isFinite(oError.retryAfter) && oError.retryAfter > 0
            ? oError.retryAfter : (bRateLimited ? 300 : 3);
          oState.aladinBlockedUntil = Date.now() + nSeconds * 1000;
          oState.aladinRateLimited = bRateLimited;
          throw oError;
        }
        if (!isForecastUnavailable(oError)) oState.aladinFailedUntil[sKey] = Date.now() + 60000;
        throw oError;
      }).finally(
      /** Dokončí úklid po skončení příslibu
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: uvolní příznak probíhající operace nebo zdroje požadavku.
       */
      () => {
        delete oState.aladinRequests[sKey];
        if (Date.now() < oState.aladinBlockedUntil || sKey !== aladinFieldRequest().key) scheduleAladinFieldLoad();
      });
    }
    try {
      await oState.aladinRequests[sKey];
      const oCurrent = layerIsVisible('aladin') ? aladinCachedField() : null;
      return oCurrent ? showAladinField(oCurrent) : null;
    } catch (oError) {
      if (isForecastUnavailable(oError)) {
        if (layerIsVisible('aladin') && !aladinCachedField() && hStatus) {
          hStatus.textContent = fnWeatherTranslate('Weather data is temporarily unavailable.');
          hStatus.title = '';
          hStatus.classList.add('is-error');
        }
        scheduleAladinFieldLoad();
        return null;
      }
      if (oError.status === 429 || oError.reason === 'busy') {
        if (layerIsVisible('aladin') && !aladinCachedField() && hStatus && oState.aladinRateLimited) {
          hStatus.textContent = fnWeatherTranslate('ALADIN is temporarily rate limited. Retrying automatically.');
          hStatus.title = '';
          hStatus.classList.add('is-error');
        }
        return null;
      }
      if (layerIsVisible('aladin') && sKey === aladinFieldRequest().key && hStatus) {
        hStatus.textContent = fnWeatherTranslate('ALADIN service is temporarily unavailable. Retry in 1 minute.');
        hStatus.title = oError.message;
        hStatus.classList.add('is-error');
      }
      return null;
    }
  }

  //** -------------------------------------------------------------------
  /** Změní zobrazovanou veličinu ALADIN
   * Vstupy: sMetric — identifikátor srážek nebo teploty.
   * Výstup: void. Vedlejší účinky: mění tvary ovládání, legendu a vykreslení.
   */
  function setAladinMetric(sMetric) {
    oState.aladinMetric = sMetric === 'temperature' ? 'temperature' : 'precipitation';
    document.querySelectorAll('[data-aladin-metric]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hButton (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hButton => {
      const bSelected = hButton.dataset.aladinMetric === oState.aladinMetric;
      hButton.classList.toggle('active', bSelected);
      hButton.setAttribute('aria-pressed', String(bSelected));
    });
    const hDetail = fnElement('wp-aladin-detail-title'),
      hScale = fnElement('wp-aladin-scale'),
      hColorbar = fnElement('wp-aladin-colorbar');
    if (hDetail) hDetail.textContent = fnWeatherTranslate(oState.aladinMetric === 'temperature' ? 'ALADIN temperature forecast' : 'ALADIN precipitation forecast');
    if (hScale) hScale.textContent = fnWeatherTranslate(oState.aladinMetric === 'temperature' ? 'Temperature (°C)' : 'Precipitation per hour (mm)');
    hColorbar?.classList.toggle('is-temperature', oState.aladinMetric === 'temperature');
    renderAladinMapFrame();
  }

  //** -------------------------------------------------------------------
  /** Přiřadí měřené veličině RGBA na stupnici
   * Vstupy: nValue, sMetric — hodnota a identifikátor veličiny.
   * Výstup: složky barvy nebo null. Vedlejší účinky: bez zápisu.
   */
  function aladinColor(nValue, sMetric) {
    if (sMetric === 'precipitation') {
      if (nValue < .08) return null;
      if (nValue < .3) return [55, 175, 246, 95];
      if (nValue < 1) return [24, 124, 232, 135];
      if (nValue < 3) return [88, 65, 206, 165];
      if (nValue < 8) return [220, 45, 97, 190];
      return [254, 150, 32, 205];
    }
    const aStops = [[-25, [77, 48, 142]], [-10, [51, 109, 203]], [0, [84, 206, 229]], [10, [81, 190, 115]], [20, [249, 216, 67]], [30, [236, 90, 45]], [40, [163, 35, 61]]];
    for (let nIndex = 1; nIndex < aStops.length; nIndex++) if (nValue <= aStops[nIndex][0]) {
      const aLowerStop = aStops[nIndex - 1],
        aUpperStop = aStops[nIndex],
        nRatio = Math.max(0, Math.min(1, (nValue - aLowerStop[0]) / (aUpperStop[0] - aLowerStop[0])));
      return aLowerStop[1].map(/** Převede položku do výstupního pole. Vstupy: nChannel (číslo), nOtherIndex (číslo). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */(nChannel, nOtherIndex) => Math.round(nChannel + (aUpperStop[1][nOtherIndex] - nChannel) * nRatio)).concat(135);
    }
    return [...aStops.at(-1)[1], 135];
  }

  //** -------------------------------------------------------------------
  /** Vykreslí zvolený čas vrstvy ALADIN
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: aktualizuje plátno, čas, legendu a stav.
   */
  function renderAladinMapFrame() {
    if (!layerIsVisible('aladin')) return;
    const hCanvas = fnElement('wp-aladin-canvas');
    if (!hCanvas) return;
    const {
      ctx: oContext,
      w: nWidth,
      h: nHeight
    } = resizeCanvas(hCanvas);
    oContext.clearRect(0, 0, nWidth, nHeight);
    const oField = aladinCachedField(),
      hMap = mapElement('aladin');
    if (!oField || oField.available === false || !hMap || !nWidth || !nHeight) {
      oState.aladinDisplayedField = null;
      if (oField?.available === false) showAladinNoData();
      return;
    }
    if (oField !== oState.aladinDisplayedField) syncAladinField(oField);
    const nIndex = Math.max(0, Math.min(oField.times.length - 1, Number(oState.aladinIndex) || 0));
    oState.aladinIndex = nIndex;
    oState.aladinTime = parseMapTime(oField.times[nIndex]).getTime();
    const sMetric = oState.aladinMetric,
      oView = getMapSpec('aladin');
    const aPoints = oField.points.map(/** Převede položku do výstupního pole. Vstupy: oPoint (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oPoint => {
      const nValue = fieldPointRaw(oPoint, sMetric, nIndex);
      return nValue === null ? null : {
        ...projectPoint(Number(oPoint.lat), Number(oPoint.lon), oView, nWidth, nHeight),
        value: nValue
      };
    }).filter(Boolean);
    if (aPoints.length > 3) {
      const nSpacing = stormSampleSpacing(aPoints),
        nPixelStep = 7,
        nSw = Math.ceil(nWidth / nPixelStep),
        nSh = Math.ceil(nHeight / nPixelStep);
      if (nSpacing > 0) {
        const hSmall = document.createElement('canvas');
        hSmall.width = nSw;
        hSmall.height = nSh;
        const oSmallCtx = hSmall.getContext('2d'),
          oPixels = oSmallCtx.createImageData(nSw, nSh);
        for (let nY = 0; nY < nSh; nY++) for (let nX = 0; nX < nSw; nX++) {
          const oSample = interpolateStormSignal((nX + .5) * nWidth / nSw, (nY + .5) * nHeight / nSh, aPoints, nSpacing);
          if (!oSample) continue;
          const sColor = aladinColor(oSample.value, sMetric);
          if (!sColor) continue;
          const nAt = (nY * nSw + nX) * 4;
          for (let nChannel = 0; nChannel < 3; nChannel++) oPixels.data[nAt + nChannel] = sColor[nChannel];
          oPixels.data[nAt + 3] = Math.round(sColor[3] * oSample.coverage);
        }
        oSmallCtx.putImageData(oPixels, 0, 0);
        oContext.imageSmoothingEnabled = true;
        oContext.drawImage(hSmall, 0, 0, nWidth, nHeight);
      }
    }
    const hSlider = fnElement('wp-aladin-slider');
    if (hSlider) hSlider.value = nIndex;
    const hTime = fnElement('wp-aladin-time');
    if (hTime) hTime.textContent = parseMapTime(oField.times[nIndex]).toLocaleString([], {
      weekday: 'short',
      day: 'numeric',
      month: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    const hSource = fnElement('wp-aladin-detail-source');
    if (hSource) hSource.textContent = `${fnWeatherTranslate('CHMI ALADIN via Open-Meteo; sampled grid spacing approximately')} ${oField.sampleSpacingKm} km. ${fnWeatherTranslate('Interpolated map; forecast, not radar measurement.')}`;
    const hStatus = fnElement('wp-aladin-status');
    if (hStatus && !aPoints.length) {
      hStatus.textContent = fnWeatherTranslate('ALADIN has no values for the selected hour.');
      hStatus.classList.add('is-error');
    } else if (hStatus?.classList.contains('is-error')) {
      hStatus.textContent = oField.stale ? fnWeatherTranslate('Older forecast. Retrying automatically.') : 'ČHMÚ ALADIN · Open‑Meteo';
      hStatus.classList.remove('is-error');
    }
  }

  //** -------------------------------------------------------------------
  /** Přepne přehrávání hodin ALADIN
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění časovač a případně načítá pole.
   */
  function toggleAladinPlay() {
    if (oState.aladinTimer) {
      stopAladinPlay();
      return;
    }
    const oField = aladinCachedField();
    if (!oField) {
      void ensureAladinMap().then(
      /** Zpracuje úspěšný výsledek asynchronní operace
       * Vstupy: oResult — výsledek příslibu, pokud je potřeba.
       * Výstup: navazující výsledek nebo void. Vedlejší účinky: může aktualizovat cache, stav nebo zobrazení.
       */
      oResult => {
        if (oResult && layerIsVisible('aladin') && aladinCachedField()) toggleAladinPlay();
      });
      return;
    }
    if (oField.times.length < 2) return;
    setPlaybackButton('wp-aladin-play', true);
    oState.aladinTimer = setInterval(
    /** Vykoná krok právě běžící animace
     * Vstupy: žádné.
     * Výstup: void. Vedlejší účinky: posune časový krok a mění kresbu mapy.
     */
    () => {
      oState.aladinIndex = safeNextIndex(oState.aladinIndex, oField.times.length);
      renderAladinMapFrame();
    }, 1100);
  }

  //** -------------------------------------------------------------------
  /** Zastaví přehrávání ALADIN
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: ruší časovač a upraví tlačítko.
   */
  function stopAladinPlay() {
    if (oState.aladinTimer) {
      clearInterval(oState.aladinTimer);
      oState.aladinTimer = null;
    }
    setPlaybackButton('wp-aladin-play', false);
  }
  const oSynoptic = {
    displayedField: null,
    fields: new Map(),
    pending: null,
    timer: null,
    playback: null,
    time: null,
    retryAt: 0,
    index: 0
  };

  /** Připojí události vrstvy k časové ose a přepínačům. Bez vstupů a návratové hodnoty. */

  //** -------------------------------------------------------------------
  /** Naváže ovladače veličin a času Synoptiky
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: registruje posluchače.
   */
  function bindSynopticControls() {
    fnElement('wp-synoptic-play').addEventListener('click',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: žádné.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    () => {
      if (oSynoptic.playback) {
        stopSynopticPlayback();
        return;
      }
      const oField = synopticField();
      if (!oField || oField.times.length < 2) return;
      setPlaybackButton('wp-synoptic-play', true);
      oSynoptic.playback = setInterval(
      /** Vykoná krok právě běžící animace
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: posune časový krok a mění kresbu mapy.
       */
      () => {
        const oCurrent = synopticField();
        if (!oCurrent) {
          stopSynopticPlayback();
          return;
        }
        oSynoptic.index = safeNextIndex(oSynoptic.index, oCurrent.times.length);
        renderSynoptic();
      }, 1050);
    });
    fnElement('wp-synoptic-slider').addEventListener('input',
    /** Obslouží registrovanou událost ovládání
     * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
     * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
     */
    oEvent => {
      stopSynopticPlayback();
      oSynoptic.index = Number(oEvent.target.value);
      renderSynoptic();
    });
    document.querySelectorAll('[data-synoptic-option]').forEach(/** Zpracuje právě procházenou položku. Vstupy: hOption (prvek DOM). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */hOption => hOption.addEventListener('change', /** Uloží zvolené značky synoptiky. Vstupy: žádné. Výstup: void. Vedlejší účinky: uloží volbu a překreslí vrstvu. */() => {
      const aEnabled = [...document.querySelectorAll('[data-synoptic-option]:checked')].map(/** Získá klíč volby. Vstupy: hControl — přepínač. Výstup: klíč. Vedlejší účinky: žádné. */hControl => hControl.dataset.synopticOption);
      saveWorkspacePreference('synopticOptions', aEnabled);
      renderSynoptic();
    }));
  }

  /** Vrátí aktuální nezastaralé pole z cache v prohlížeči. Bez vstupů a zápisu. */

  //** -------------------------------------------------------------------
  /** Vyhledá aktuální synoptické pole v cache
   * Vstupy: žádné.
   * Výstup: pole nebo null. Vedlejší účinky: čte cache a pohled mapy.
   */
  function synopticField() {
    return cachedMapField('synoptic');
  }

  /** Odloží načtení po pohybu mapy. Bez vstupu a návratové hodnoty, mění plán požadavku. */

  //** -------------------------------------------------------------------
  /** Odloží načtení po změně mapového výřezu
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění časovač.
   */
  function scheduleSynopticField() {
    if (!layerIsVisible('synoptic') || synopticField() || oSynoptic.pending) return;
    clearTimeout(oSynoptic.timer);
    const nWait = Math.max(oSynoptic.retryAt, nForecastUnavailableUntil) - Date.now();
    oSynoptic.timer = setTimeout(loadSynopticField, Math.min(2147483647, Math.max(400, nWait)));
  }

  /** Načte pole pro aktuální oblast a obnoví plátno. Vrací Promise<void>, používá síť a cache. */

  //** -------------------------------------------------------------------
  /** Načte synoptickou mřížku pro aktuální výřez
   * Vstupy: žádné.
   * Výstup: Promise<void>. Vedlejší účinky: volá API, mění omezenou cache, stav a plátno.
   */
  async function loadSynopticField() {
    if (!layerIsVisible('synoptic') || synopticField() || oSynoptic.pending) return;
    const {
      key: sKey,
      lat: nLat,
      lon: nLon,
      radius: nRadius
    } = mapFieldRequest('synoptic');
    const hStatus = fnElement('wp-synoptic-status');
    hStatus.textContent = fnWeatherTranslate('Loading synoptic forecast…');
    hStatus.classList.remove('is-error');
    const oController = new AbortController();
    oSynoptic.pending = oController;
    try {
      const oField = await fnWeatherApi('/api/synoptic-field?' + new URLSearchParams({
        lat: nLat,
        lon: nLon,
        radius: nRadius
      }), {
        signal: oController.signal
      });
      if (!Array.isArray(oField.times) || !oField.times.length || oField.points?.length !== window.HcWeatherSynoptic.gridSize) {
        throw new Error('Invalid synoptic forecast.');
      }
      oSynoptic.fields.delete(sKey);
      oSynoptic.fields.set(sKey, {
        field: oField,
        loadedAt: Date.now()
      });
      if (oSynoptic.fields.size > 4) oSynoptic.fields.delete(oSynoptic.fields.keys().next().value);
      if (layerIsVisible('synoptic') && synopticField()) renderSynoptic();
    } catch (oError) {
      if (oError.name === 'AbortError') return;
      oSynoptic.retryAt = isForecastUnavailable(oError) ? nForecastUnavailableUntil : Date.now() + 30000;
      if (layerIsVisible('synoptic')) {
        hStatus.textContent = fnWeatherTranslate('Synoptic forecast is temporarily unavailable.');
        hStatus.classList.add('is-error');
      }
    } finally {
      if (oSynoptic.pending === oController) oSynoptic.pending = null;
      scheduleSynopticField();
    }
  }

  /** Zastaví přehrávání. Bez vstupů a návratové hodnoty, aktualizuje tlačítko. */

  //** -------------------------------------------------------------------
  /** Zastaví přehrávání Synoptiky
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: ruší časovač a aktualizuje tlačítko.
   */
  function stopSynopticPlayback() {
    clearInterval(oSynoptic.playback);
    oSynoptic.playback = null;
    setPlaybackButton('wp-synoptic-play', false);
  }

  /** Zastaví časovače a požadavek při vypnutí vrstvy. Bez vstupů a návratové hodnoty. */

  //** -------------------------------------------------------------------
  /** Uvolní přehrávání a čekající načítání Synoptiky
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: ruší časovače a síťový požadavek.
   */
  function stopSynoptic() {
    stopSynopticPlayback();
    clearTimeout(oSynoptic.timer);
    oSynoptic.pending?.abort();
    oSynoptic.pending = null;
  }

  /** Vykreslí aktivní veličiny a aktualizuje čas. Bez vstupů a návratové hodnoty, mění plátno a ovládání. */

  //** -------------------------------------------------------------------
  /** Vykreslí zapnuté synoptické veličiny pro zvolený čas
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: mění plátno, časovou osu a stav dostupnosti dat.
   */
  function renderSynoptic() {
    if (!layerIsVisible('synoptic')) return;
    const hCanvas = fnElement('wp-synoptic-canvas');
    const {
      ctx: oContext,
      w: nWidth,
      h: nHeight
    } = resizeCanvas(hCanvas);
    oContext.clearRect(0, 0, nWidth, nHeight);
    const oField = synopticField();
    const hSlider = fnElement('wp-synoptic-slider');
    hSlider.disabled = !oField || oField.times.length < 2;
    fnElement('wp-synoptic-play').disabled = hSlider.disabled;
    if (!oField) {
      fnElement('wp-synoptic-time').textContent = '';
      return;
    }
    if (oSynoptic.displayedField !== oField) {
      const nPrevious = oField.times.indexOf(oSynoptic.time);
      oSynoptic.index = nPrevious < 0 ? initialFieldIndex(oField) : nPrevious;
      oSynoptic.displayedField = oField;
    }
    const nHour = Math.max(0, Math.min(oSynoptic.index, oField.times.length - 1));
    const oSpec = getMapSpec('synoptic');
    const aPoints = oField.points.map(/** Převede položku do výstupního pole. Vstupy: oPoint (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oPoint => ({
      ...projectPoint(oPoint.lat, oPoint.lon, oSpec, nWidth, nHeight),
      worldWidth: 256 * 2 ** oSpec.zoom
    }));
    const aLabels = [];
    let bMissing = false;
    for (const oMetric of [{
      key: 'temperature',
      step: 2,
      unit: '°C'
    }, {
      key: 'pressure',
      step: 4,
      unit: 'hPa'
    }]) {
      if (!document.querySelector('[data-synoptic-option="' + oMetric.key + '"]').checked) continue;
      const aValues = oField.points.map(/** Převede položku do výstupního pole. Vstupy: oPoint (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oPoint => {
        const nValue = fieldPointRaw(oPoint, oMetric.key, nHour);
        return oMetric.key === 'pressure' ? nValue >= 800 && nValue <= 1100 ? nValue : null : nValue !== null && nValue >= -100 && nValue <= 70 ? nValue : null;
      });
      bMissing ||= aValues.every(/** Ověří podmínku pro položku. Vstupy: nValue (číslo). Výstup: boolean. Vedlejší účinky: bez zápisu. */nValue => nValue === null);
      const oLevels = window.HcWeatherSynoptic.contours(aPoints, aValues, oMetric.step);
      drawSynopticContours(oContext, oLevels, oMetric.unit, aLabels, nWidth, nHeight);
    }
    if (document.querySelector('[data-synoptic-option="fronts"]').checked) {
      bMissing ||= !oField.points.some(/** Rozpozná vzorek splňující podmínku. Vstupy: oPoint (objekt nebo vzorek). Výstup: boolean. Vedlejší účinky: bez zápisu. */oPoint => fieldPointRaw(oPoint, 'temperature850', nHour) !== null && fieldPointRaw(oPoint, 'speed850', nHour) !== null && fieldPointRaw(oPoint, 'direction850', nHour) !== null && fieldPointRaw(oPoint, 'surfacePressure', nHour) > 850);
      drawSynopticFronts(oContext, window.HcWeatherSynoptic.fronts(oField.points, aPoints, nHour, fieldPointRaw));
    }
    oSynoptic.time = oField.times[nHour];
    hSlider.max = oField.times.length - 1;
    hSlider.value = nHour;
    fnElement('wp-synoptic-time').textContent = parseMapTime(oSynoptic.time).toLocaleString([], {
      weekday: 'short',
      day: 'numeric',
      month: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    fnElement('wp-synoptic-status').textContent = oField.stale ? fnWeatherTranslate('Older forecast. Retrying automatically.') : bMissing ? fnWeatherTranslate('Some synoptic data is unavailable for this hour.') : 'Open-Meteo';
    fnElement('wp-synoptic-status').classList.toggle('is-error', bMissing);
  }

  //** -------------------------------------------------------------------
  /**
   * Doplní do cesty zaoblenou izolinií. Oblouk zůstává u původního zlomu.
   * Vstupy: oContext — canvas, aPath — body spojených úseček.
   * Výstup: void. Vedlejší účinky: rozšíří aktuální cestu canvasu.
   */
  function traceRoundedContour(oContext, aPath) {
    const nLast = aPath.length - 1;
    const bClosed = nLast >= 3 && aPath[0] === aPath[nLast];
    const oStart = aPath[0];
    const oNext = aPath[1];

    if (bClosed) {
      oContext.moveTo(oStart.x + (oNext.x - oStart.x) * .22, oStart.y + (oNext.y - oStart.y) * .22);
    } else {
      oContext.moveTo(oStart.x, oStart.y);
    }
    for (let nIndex = 1; nIndex < nLast + Number(bClosed); nIndex++) {
      const oFrom = aPath[nIndex - 1];
      const oCorner = aPath[nIndex];
      const oTo = aPath[nIndex + 1] || oNext;
      oContext.lineTo(oCorner.x + (oFrom.x - oCorner.x) * .22, oCorner.y + (oFrom.y - oCorner.y) * .22);
      oContext.quadraticCurveTo(oCorner.x, oCorner.y,
        oCorner.x + (oTo.x - oCorner.x) * .22, oCorner.y + (oTo.y - oCorner.y) * .22);
    }
    if (bClosed) {
      oContext.closePath();
    } else {
      oContext.lineTo(aPath[nLast].x, aPath[nLast].y);
    }
  }

  //** -------------------------------------------------------------------
  /**
   * Umístí opakované popisky na rovné části čáry v aktuálním výřezu.
   * Vstupy: aPath — body čáry, aLabels — obsazené pozice, nWidth a nHeight — velikost plátna.
   * Výstup: nové pozice popisků. Vedlejší účinky: přidá pozice do aLabels.
   */
  function contourLabelPositions(aPath, aLabels, nWidth, nHeight) {
    const aPositions = [];
    for (let nIndex = 1; nIndex < aPath.length; nIndex++) {
      const oStart = aPath[nIndex - 1], oEnd = aPath[nIndex];
      const nDx = oEnd.x - oStart.x, nDy = oEnd.y - oStart.y;
      const nCount = Math.max(1, Math.min(20, Math.ceil(Math.hypot(nDx, nDy) / 190)));
      for (let nLabel = 0; nLabel < nCount; nLabel++) {
        const nRatio = .24 + .52 * (nLabel + .5) / nCount;
        const nX = oStart.x + nDx * nRatio, nY = oStart.y + nDy * nRatio;
        if (nX < 36 || nX > nWidth - 36 || nY < 20 || nY > nHeight - 55) continue;
        /** Ověří volné místo. Vstup: pozice popisku. Výstup: boolean. Vedlejší účinky: žádné. */
        const fnHasSpace = oLabel => Math.hypot(nX - oLabel.x, (nY - oLabel.y) * 2.5) > 74;
        if (!aLabels.every(fnHasSpace)) continue;
        const oPosition = { x: nX, y: nY };
        aPositions.push(oPosition);
        aLabels.push(oPosition);
      }
    }
    return aPositions;
  }

  //** -------------------------------------------------------------------
  /**
   * Vykreslí spojité izolinie a čitelné popisky jejich hodnot.
   * Vstupy: kontext, hladiny a úsečky, jednotka, obsazené pozice a rozměry.
   * Výstup: void. Vedlejší účinky: mění plátno a seznam popisků.
   */
  function drawSynopticContours(oContext, oLevels, sUnit, aLabels, nWidth, nHeight) {
    const bPressure = sUnit === 'hPa';
    const aCaptions = [];
    oContext.save();
    oContext.font = 'bold 13px system-ui, sans-serif';
    oContext.textAlign = 'center';
    oContext.textBaseline = 'middle';
    oContext.lineCap = 'round';
    oContext.lineJoin = 'round';
    for (const [nLevel, aSegments] of oLevels) {
      const sColor = bPressure ? '#56309c' : nLevel <= 0 ? '#056d98' : '#9d4b0d';
      const sText = (bPressure || nLevel <= 0 ? '' : '+') + nLevel + ' ' + sUnit;
      oContext.beginPath();
      for (const aPath of window.HcWeatherSynoptic.joinContourSegments(aSegments)) {
        traceRoundedContour(oContext, aPath);
        const aPositions = contourLabelPositions(aPath, aLabels, nWidth, nHeight);
        for (const oPosition of aPositions) aCaptions.push({ point: oPosition, text: sText, color: sColor });
      }
      oContext.setLineDash(bPressure ? [5, 4] : []);
      oContext.strokeStyle = '#ffffffdf';
      oContext.lineWidth = 3.4;
      oContext.stroke();
      oContext.strokeStyle = sColor;
      oContext.lineWidth = 1.7;
      oContext.stroke();
    }
    oContext.setLineDash([]);
    oContext.strokeStyle = '#fff';
    oContext.lineWidth = 4;
    for (const oCaption of aCaptions) {
      oContext.strokeText(oCaption.text, oCaption.point.x, oCaption.point.y);
      oContext.fillStyle = oCaption.color;
      oContext.fillText(oCaption.text, oCaption.point.x, oCaption.point.y);
    }
    oContext.restore();
  }

  /** Vykreslí směrové symboly modelového rozhraní do canvasu. Funkce vrací void, mění jen kresbu. */

  //** -------------------------------------------------------------------
  /** Vykreslí odhadnutá teplotní rozhraní a směrové znaky
   * Vstupy: oContext, aFronts — kontext a seznam orientovaných rozhraní.
   * Výstup: void. Vedlejší účinky: mění plátno.
   */
  function drawSynopticFronts(oContext, aFronts) {
    for (const oFront of aFronts) {
      if (oFront.halfLength < 6) continue;
      const bCold = oFront.kind === 'cold';
      oContext.save();
      oContext.translate(oFront.x, oFront.y);
      oContext.rotate(Math.atan2(oFront.dy, oFront.dx) + Math.PI / 2);
      oContext.beginPath();
      oContext.moveTo(-oFront.halfLength, 0);
      oContext.lineTo(oFront.halfLength, 0);
      oContext.strokeStyle = '#fff';
      oContext.lineWidth = 4;
      oContext.stroke();
      oContext.strokeStyle = bCold ? '#005bd1' : '#cd1f38';
      oContext.fillStyle = oContext.strokeStyle;
      oContext.lineWidth = 2.5;
      oContext.stroke();
      oContext.beginPath();
      if (bCold) {
        oContext.moveTo(-6, 0);
        oContext.lineTo(0, -9);
        oContext.lineTo(6, 0);
      } else {
        oContext.arc(0, 0, 6, Math.PI, 2 * Math.PI);
      }
      oContext.closePath();
      oContext.fill();
      oContext.restore();
    }
  }

  //** -------------------------------------------------------------------
  /** Sloučí rychle za sebou jdoucí volání do jednoho
   * Vstupy: fnAction, nDelayMs — funkce a prodleva v ms.
   * Výstup: funkce s časovačem. Vedlejší účinky: časovač se mění při volání vrácené funkce.
   */
  function debounce(fnAction, nDelayMs) {
    let nTimer;
    return (
      /** Obnoví odloženou obsluhu po rychle opakované události
       * Vstupy: žádné.
       * Výstup: void. Vedlejší účinky: zruší předchozí čekání a založí časovač.
       */
      () => {
        clearTimeout(nTimer);
        nTimer = setTimeout(fnAction, nDelayMs);
      }
    );
  }

  //** -------------------------------------------------------------------
  /** Vytvoří příslib čekání
   * Vstupy: nDelayMs — délka čekání v ms.
   * Výstup: Promise<void>. Vedlejší účinky: nastaví časovač.
   */
  function sleep(nDelayMs) {
    return new Promise(
    /** Spustí a dokončí asynchronní operaci
     * Vstupy: fnResolve — funkce resolve a případně reject.
     * Výstup: void. Vedlejší účinky: navazuje požadavek na polohu nebo časovač na příslib.
     */
    fnResolve => setTimeout(fnResolve, nDelayMs));
  }

  //** -------------------------------------------------------------------
  /** Uvolní zdroje aplikace při opuštění stránky
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: ruší animace a časovače, zastavuje geolokaci a odpojuje řadiče.
   */
  function cleanupWeatherApplication() {
    stopRadar();
    stopWindPlay();
    stopStormPlay();
    stopAladinPlay();
    stopSynoptic();
    stopWindAnimation();
    clearTimeout(oState.layoutResizeTimer);
    clearTimeout(oState.mapDataTimer);
    clearTimeout(oState.aladinLoadTimer);
    if (oState.mapRenderRaf !== null) cancelAnimationFrame(oState.mapRenderRaf);
    oState.mapRenderRaf = null;
    try {
      oState.layoutController?.destroy?.();
    } catch (oError) {
      console.warn('[Weather] Layout cleanup failed:', oError);
    }
    oState.layoutController = null;
    oState.layoutViewControllers.forEach(/** Zpracuje právě procházenou položku. Vstupy: oController (objekt nebo vzorek). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */oController => {
      try {
        oController?.destroy?.();
      } catch (oError) {
        console.warn('[Weather] View layout cleanup failed:', oError);
      }
    });
    oState.layoutViewControllers = [];
    stopLocationTracking();
    oState.aboutSettingsMount?.destroy?.();
    oState.aboutSettingsMount = null;
    Object.values(oState.coreMapControllers || {}).forEach(/** Zpracuje právě procházenou položku. Vstupy: oController (objekt nebo vzorek). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */oController => {
      try {
        oController?.destroy?.();
      } catch (oError) {
        console.warn('[Weather] Map cleanup failed:', oError);
      }
    });
    oState.coreMapControllers = {};
    oState.coreWeatherLayersRegistered = false;
    oState.coreMapDrivers = {};
    clearBaseTileRequests();
    try {
      oState.coreTileLoader?.destroy?.();
    } catch (oError) {
      console.warn('[Weather] Tile loader cleanup failed:', oError);
    }
    oState.coreTileLoader = null;
    const hRoot = getAppRoot();
    if (hRoot) {
      hRoot.classList.remove('wp-app', 'hc-weather-app', 'wp-modal-open');
      delete hRoot.dataset.weatherMounted;
    }
  }

  //** -------------------------------------------------------------------
  /** Připojí aplikaci k rozhraní Core
   * Vstupy: hRoot, oCore — kořen a veřejné API Core.
   * Výstup: Promise s úklidovou funkcí. Vedlejší účinky: mění DOM, registruje About a načítá data.
   */
  async function mountApplication(hRoot, oCore) {
    oCoreApi = oCore;
    hRoot.classList.add('wp-app', 'hc-weather-app');
    hRoot.dataset.weatherMounted = 'true';
    prepareWeatherMarkup();
    oState.core = oCoreApi;
    registerCoreAbout();
    setLoading(true);
    await init();
    return cleanupWeatherApplication;
  }

  //** -------------------------------------------------------------------
  /** Ověří Core a spustí aplikaci
   * Vstupy: žádné.
   * Výstup: Promise<void>. Vedlejší účinky: inicializuje UI nebo zobrazí chybu kompatibility.
   */
  async function startWeatherBootstrap() {
    const hRoot = getAppRoot();
    if (!hRoot || hRoot.dataset.weatherMounted === 'true') return;
    const oCore = window.HcSharedAppCore;
    if (!oCore) {
      showStartupError(hRoot, fnWeatherTranslate('Shared App Core is unavailable'), fnWeatherTranslate('Install and enable Shared App Core 0.20.9 or newer.'));
      return;
    }
    try {
      oCore.assertCompatible(requiredCoreVersion());
      if (Number(oCore.apiVersion) !== requiredCoreApiVersion()) throw new Error(fnWeatherTranslate('Unsupported Shared App Core API version.'));
      fnStartupCleanup = await mountApplication(hRoot, oCore);
    } catch (oError) {
      cleanupWeatherApplication();
      showStartupError(hRoot, fnWeatherTranslate('Could not start Weather'), oError instanceof Error ? oError.message : String(oError));
    }
  }
  window.addEventListener('pagehide',
  /** Obslouží registrovanou událost ovládání
   * Vstupy: oEvent — událost DOM, pokud ji obsluha používá.
   * Výstup: void nebo Promise<void>. Vedlejší účinky: předá akci příslušnému ovladači, může měnit stav nebo DOM.
   */
  oEvent => {
    if (oEvent.persisted) return;
    if (typeof fnStartupCleanup === 'function') fnStartupCleanup();
    fnStartupCleanup = null;
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startWeatherBootstrap, {
    once: true
  });else startWeatherBootstrap();
})();
