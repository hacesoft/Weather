/*
 * 2026-12-11 / 1.1.7: Opakované použití pole při zoomu a společná prodleva po HTTP 429.
 * Regresní zkouška časové osy a vykreslení ALADIN.
 * Předpony: s = text, n = číslo, b = bool, a = pole, o = objekt, h = prvek DOM, fn = funkce.
 * 2026-12-11 / 1.1.1: Sjednocení typových předpon a české dokumentace funkcí.
 */
const oAssert = require('node:assert/strict');
const oFs = require('node:fs');
const oVm = require('node:vm');
const sPath = require('node:path');
const oEvents = {
  draws: 0,
  calls: []
};
/** Vytvoří testovací implementaci CSS tříd.
 * Vstupy: žádné.
 * Výstup: objekt metod pro správu tříd. Vedlejší účinky: inicializuje lokální množinu.
 */
function classList() {
  const oValues = new Set();
  return {
    add: /** Přidá třídu do testovací množiny. Vstupy: nX (číslo). Výstup: množina CSS tříd. Vedlejší účinky: mění testovací množinu. */nX => oValues.add(nX),
    remove: /** Odebere třídu z testovací množiny. Vstupy: nX (číslo). Výstup: boolean. Vedlejší účinky: mění testovací množinu. */nX => oValues.delete(nX),
    contains: /** Ověří členství třídy v testovací množině. Vstupy: nX (číslo). Výstup: boolean. Vedlejší účinky: bez zápisu. */nX => oValues.has(nX),
    toggle: /** Nastaví členství třídy v testovací množině. Vstupy: nX (číslo), bYes (příznak). Výstup: void. Vedlejší účinky: mění testovací množinu. */(nX, bYes) => {
      if (bYes) oValues.add(nX);else oValues.delete(nX);
    }
  };
}
/** Vytvoří testovací prvek.
 * Vstupy: oExtra — dodatečné vlastnosti prvku.
 * Výstup: objekt prvku. Vedlejší účinky: bez externích účinků.
 */
function element(oExtra = {}) {
  return {
    classList: classList(),
    /** Přijme testovací nastavení atributu.
     * Vstupy: žádné.
     * Výstup: void. Vedlejší účinky: bez účinků.
     */
    setAttribute() {},
    ...oExtra
  };
}
const oCanvasContext = {
  /** Přijme transformaci testovacího kontextu.
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: bez účinků.
   */
  setTransform() {},
  /** Přijme vymazání testovacího kontextu.
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: bez účinků.
   */
  clearRect() {},
  /** Vytvoří zapisovatelná obrazová data testu.
   * Vstupy: nWidth, nHeight — šířka a výška v pixelech.
   * Výstup: objekt s polem RGBA. Vedlejší účinky: alokuje paměť.
   */
  createImageData(nWidth, nHeight) {
    return {
      data: new Uint8ClampedArray(nWidth * nHeight * 4)
    };
  },
  /** Zapamatuje si vykreslené pixely.
   * Vstupy: oImageData — obrazová data RGBA.
   * Výstup: void. Vedlejší účinky: mění evidenci testu.
   */
  putImageData(oImageData) {
    oEvents.lastPixels = oImageData.data;
  },
  /** Zapíše volání vykreslení do testu.
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: zvýší počítadlo vykreslení.
   */
  drawImage() {
    oEvents.draws++;
  }
};
const hCanvas = element({
  width: 0,
  height: 0,
  hidden: false,
  getBoundingClientRect: /** Vrátí rozměry testovacího prvku. Vstupy: žádné. Výstup: objekt rozměrů. Vedlejší účinky: bez zápisu. */() => ({
    width: 450,
    height: 340
  }),
  getContext: /** Vrátí testovací kreslicí kontext. Vstupy: žádné. Výstup: testovací kontext. Vedlejší účinky: bez zápisu. */() => oCanvasContext
});
const hMap = element({
  clientWidth: 450,
  clientHeight: 340
});
const oNodes = {
  'wp-weather-map': hMap,
  'wp-aladin-canvas': hCanvas,
  'wp-aladin-slider': element({
    value: '0',
    max: '0'
  }),
  'wp-aladin-status': element({
    textContent: ''
  }),
  'wp-aladin-time': element({
    textContent: ''
  }),
  'wp-aladin-detail-title': element({
    textContent: ''
  }),
  'wp-aladin-scale': element({
    textContent: ''
  }),
  'wp-aladin-colorbar': element(),
  'wp-aladin-detail-source': element({
    textContent: ''
  }),
  'wp-aladin-play': element({
    dataset: {},
    innerHTML: ''
  })
};
const oDocument = {
  readyState: 'loading',
  /** Přijme registraci události v testovacím prostředí.
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: bez účinků.
   */
  addEventListener() {},
  getElementById: /** Najde testovací prvek. Vstupy: sId (řetězec). Výstup: prvek nebo null. Vedlejší účinky: bez zápisu. */sId => oNodes[sId] || null,
  querySelectorAll: /** Vrátí prázdný výsledek simulovaného hledání. Vstupy: žádné. Výstup: prázdné pole. Vedlejší účinky: bez zápisu. */() => [],
  createElement: /** Vytvoří testovací prvek pro zadaný tag. Vstupy: sTag (řetězec). Výstup: objekt simulovaného prvku. Vedlejší účinky: bez externího zápisu. */sTag => sTag === 'canvas' ? {
    width: 0,
    height: 0,
    getContext: /** Vrátí testovací kreslicí kontext. Vstupy: žádné. Výstup: testovací kontext. Vedlejší účinky: bez zápisu. */() => oCanvasContext
  } : element()
};
const oWindow = {
  devicePixelRatio: 1,
  /** Přijme registraci události v testovacím prostředí.
   * Vstupy: žádné.
   * Výstup: void. Vedlejší účinky: bez účinků.
   */
  addEventListener() {}
};
let oTest;
/** Simuluje odpověď ALADIN pro testovací výřez.
 * Vstupy: sUrl — požadovaná URL.
 * Výstup: Promise s testovací HTTP odpovědí. Vedlejší účinky: zapíše URL do historie testu.
 */
const fnFetch = async sUrl => {
  oEvents.calls.push(sUrl);
  if (oTest.state.mapViews.weather.lat === 44) return {
    ok: false,
    status: 503,
    headers: new Headers({ 'Retry-After': '37' }),
    text: /** Vrátí modelový výpadek. Vstupy: žádné. Výstup: JSON. Vedlejší účinky: žádné. */async () => '{"reason":"unavailable"}'
  };
  if (oTest.state.mapViews.weather.lat === 42) return {
    ok: false,
    status: 429,
    headers: new Headers({ 'Retry-After': '37' }),
    text: /** Vrátí simulované omezení. Vstupy: žádné. Výstup: JSON. Vedlejší účinky: žádné. */async () => '{"reason":"rate-limit"}'
  };
  if (oTest.state.mapViews.weather.lat === 41) return {
    ok: false,
    statusText: 'Unavailable',
    text: /** Sestaví tělo simulované HTTP odpovědi. Vstupy: žádné. Výstup: Promise s textem JSON. Vedlejší účinky: bez zápisu. */async () => JSON.stringify({
      error: 'Provider outage'
    })
  };
  if (oTest.state.mapViews.weather.lat < 40) return {
    ok: true,
    text: /** Sestaví tělo simulované HTTP odpovědi. Vstupy: žádné. Výstup: Promise s textem JSON. Vedlejší účinky: bez zápisu. */async () => JSON.stringify({
      available: false,
      reason: 'no-data',
      times: [],
      points: []
    })
  };
  const oRequest = oTest.aladinFieldRequest();
  const aTimes = Array.from({
    length: 3
  }, /** Vytvoří odvozenou položku pole. Vstupy: oIgnoredError (objekt nebo vzorek), nIndex (číslo). Výstup: hodnota pro zadaný index. Vedlejší účinky: bez externího zápisu. */(oIgnoredError, nIndex) => new Date(Date.now() + (nIndex + 1) * 3600000).toISOString().slice(0, 16));
  const aPoints = [];
  for (let nY = -4; nY <= 4; nY++) for (let nX = -5; nX <= 5; nX++) aPoints.push({
    lat: oRequest.lat + nY * oRequest.radius / 111 / 4,
    lon: oRequest.lon + nX * oRequest.radius / 111 / 5,
    precipitation: [1, 0, 4],
    temperature: [16, 17, 18]
  });
  return {
    ok: true,
    text: /** Sestaví tělo simulované HTTP odpovědi. Vstupy: žádné. Výstup: Promise s textem JSON. Vedlejší účinky: bez zápisu. */async () => JSON.stringify({
      times: aTimes,
      points: aPoints,
      sampleSpacingKm: oRequest.radius / 4
    })
  };
};
const oContext = oVm.createContext({
  window: oWindow,
  document: oDocument,
  fetch: fnFetch,
  console,
  setTimeout: /** Uloží časovač bez blokování procesu. Vstupy: fnCallback a nDelay. Výstup: časovač. Vedlejší účinky: zaznamená prodlevu. */(fnCallback, nDelay) => {
    oEvents.delay = nDelay;
    return setTimeout(fnCallback, nDelay).unref();
  },
  clearTimeout,
  setInterval,
  clearInterval,
  Date,
  Math,
  URL,
  Uint8ClampedArray,
  OC: {
    generateUrl: /** Vrátí cestu beze změny v testu. Vstupy: sInput (řetězec). Výstup: vstupní řetězec. Vedlejší účinky: bez zápisu. */sInput => sInput,
    requestToken: 'test'
  }
});
const sBundle = oFs.readFileSync(sPath.join(__dirname, '../src/js/app.js'), 'utf8');
const sCode = sBundle.replace(/\}\)\(\);\s*$/, 'window.__aladinTest={state:oState,fnWeatherApi,aladinFieldRequest,ensureAladinMap,renderAladinMapFrame,setAladinMetric,stopAladinPlay};\n})();');
oAssert.notEqual(sCode, sBundle, 'test hook inserted');
oVm.runInContext(sCode, oContext);
oTest = oWindow.__aladinTest;
oTest.state.activeTab = 'map';
oTest.state.activeMapLayer = 'aladin';
oTest.state.layerVisible.aladin = true;
oTest.state.mapViews.weather = {
  lat: 49.1,
  lon: 16.2,
  zoom: 9
};
(/** Spustí regresní scénáře s testovací předpovědí. Vstupy: žádné. Výstup: Promise<void>. Vedlejší účinky: vyhodnotí testovací podmínky a zaznamená výsledek. */async () => {
  const oWideRequest = oTest.aladinFieldRequest();
  oTest.state.mapViews.weather.zoom = 10;
  const oCloseRequest = oTest.aladinFieldRequest();
  oAssert.ok(oCloseRequest.radius < oWideRequest.radius, 'zooming requests finer spatial samples');
  oTest.state.mapViews.weather.zoom = 9;
  const oField = await oTest.ensureAladinMap();
  oAssert.ok(oField);
  oAssert.equal(oEvents.calls.length, 1);
  oAssert.match(oEvents.calls[0], /\/api\/aladin-field\?/);
  oAssert.ok(oEvents.draws > 0, 'the sampled precipitation is painted');
  oAssert.ok([...oEvents.lastPixels].some(/** Rozpozná vzorek splňující podmínku. Vstupy: nPixel (číslo), nIndex (číslo). Výstup: boolean. Vedlejší účinky: bez zápisu. */(nPixel, nIndex) => nIndex % 4 === 3 && nPixel > 0));
  oAssert.equal(oNodes['wp-aladin-slider'].max, 2);
  oTest.state.mapViews.weather.zoom = 10;
  oAssert.strictEqual(await oTest.ensureAladinMap(), oField, 'zoom-in within coverage reuses the downloaded field');
  oAssert.equal(oEvents.calls.length, 1);
  oTest.state.mapViews.weather.zoom = 9;
  const nDraws = oEvents.draws;
  oTest.setAladinMetric('temperature');
  oAssert.ok(oEvents.draws > nDraws);
  oAssert.match(oNodes['wp-aladin-detail-title'].textContent, /temperature/);
  oAssert.ok(oNodes['wp-aladin-colorbar'].classList.contains('is-temperature'));
  oTest.state.mapViews.weather.lat = 20;
  oAssert.equal(await oTest.ensureAladinMap(), null);
  oAssert.match(oNodes['wp-aladin-status'].textContent, /no data/);
  oAssert.equal(oNodes['wp-aladin-status'].classList.contains('is-error'), false);
  oAssert.equal(oEvents.calls.length, 2);
  oAssert.equal(await oTest.ensureAladinMap(), null);
  oAssert.equal(oEvents.calls.length, 2, 'no-data is cached');
  oTest.state.mapViews.weather.lat = 41;
  oAssert.equal(await oTest.ensureAladinMap(), null);
  oAssert.match(oNodes['wp-aladin-status'].textContent, /temporarily unavailable/);
  oAssert.equal(oNodes['wp-aladin-status'].classList.contains('is-error'), true);
  oAssert.equal(await oTest.ensureAladinMap(), null);
  oAssert.equal(oEvents.calls.length, 3, 'provider outage is backed off');
  oTest.state.mapViews.weather.lat = 49.1;
  oAssert.ok(await oTest.ensureAladinMap(), 'returning to the model domain restores the cached forecast');
  oAssert.equal(oNodes['wp-aladin-status'].classList.contains('is-error'), false);
  oTest.state.mapViews.weather.lat = 42;
  oAssert.equal(await oTest.ensureAladinMap(), null);
  oAssert.match(oNodes['wp-aladin-status'].textContent, /rate limited/);
  oAssert.ok(oEvents.delay >= 36000 && oEvents.delay <= 37000, 'Retry-After is respected');
  oTest.state.mapViews.weather.lat = 43;
  oTest.state.mapViews.weather.zoom = 10;
  oAssert.equal(await oTest.ensureAladinMap(), null);
  oAssert.equal(oEvents.calls.length, 4, 'moving and zooming to another viewport cannot bypass the wait');
  oTest.state.mapViews.weather.lat = 49.1;
  oAssert.strictEqual(await oTest.ensureAladinMap(), oField, 'valid cache still works during the wait');
  oAssert.equal(oEvents.calls.length, 4);
  oTest.state.aladinBlockedUntil = Date.now() - 1;
  oTest.state.mapViews.weather.lat = 43;
  oAssert.ok(await oTest.ensureAladinMap(), 'uncached view can load again after the wait');
  oAssert.equal(oEvents.calls.length, 5);
  oTest.state.mapViews.weather.lat = 44;
  oAssert.equal(await oTest.ensureAladinMap(), null);
  oAssert.ok(oEvents.delay >= 36000 && oEvents.delay <= 37000, '503 waits until Retry-After');
  await oAssert.rejects(oTest.fnWeatherApi('/api/synoptic-field?lat=44'), { status: 503, reason: 'unavailable' });
  await oAssert.rejects(oTest.fnWeatherApi('/api/map-field?lat=44'), { status: 503, reason: 'unavailable' });
  oAssert.equal(oEvents.calls.length, 6, 'neither model layer sends another request during the shared wait');
  clearTimeout(oTest.state.aladinLoadTimer);
  oTest.stopAladinPlay();
  console.log('ALADIN browser flow OK');
})().catch(
/** Zpracuje odmítnutí asynchronní operace
 * Vstupy: oError — chyba, pokud ji obsluha potřebuje.
 * Výstup: náhradní hodnota nebo propagovaná chyba. Vedlejší účinky: může zaznamenat chybu nebo aktualizovat stav.
 */
oError => {
  console.error(oError);
  process.exitCode = 1;
});
