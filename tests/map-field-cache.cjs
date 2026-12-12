/*
 * 2026-12-12 / 1.2.3: Zkouška opakovaného použití předpovědních polí.
 * Předpony: n = číslo, o = objekt, s = text.
 */
const oAssert = require('node:assert/strict');
const oFs = require('node:fs');
const oPath = require('node:path');
const oVm = require('node:vm');

const sApp = oFs.readFileSync(oPath.join(__dirname, '../src/js/app.js'), 'utf8');
const sFunctions = sApp.slice(sApp.indexOf('  function mapFieldRequest('), sApp.indexOf('  function initialFieldIndex('));
const oSession = oVm.createContext({ URLSearchParams, console });
oVm.runInContext(sFunctions + `
  const oState = { mapFields: {}, mapDataRequests: {} };
  const oSynoptic = { fields: new Map() };
  const oView = { lat: 49, lon: 16.6, zoom: 6 };
  let nNow = 1700000000000;
  let nRequests = 0;
  Date.now = () => nNow;
  /** Vrátí aktuální testovací pohled. Výstup: objekt souřadnic. Vedlejší účinky: žádné. */
  const getMapSpec = () => oView;
  /** Vrátí rozměr testovací mapy. Výstup: objekt šířky. Vedlejší účinky: žádné. */
  const mapElement = () => ({ clientWidth: 700 });
  /** Vstup: pohled. Výstup: hranice testovací mapy. Vedlejší účinky: žádné. */
  const weatherMapBounds = oView => ({ north: oView.lat + 3, south: oView.lat - 3 });
  /** Vstup: URL předpovědi. Výstup: modelové pole. Vedlejší účinky: počítá požadavky. */
  const fnWeatherApi = async sUrl => {
    nRequests += 1;
    const oParams = new URLSearchParams(sUrl.split('?')[1]);
    return {
      center: { lat: Number(oParams.get('lat')), lon: Number(oParams.get('lon')) },
      radiusKm: Number(oParams.get('radius'))
    };
  };
  globalThis.oTest = {
    oView, oSynoptic, loadMapField, cachedMapField, mapFieldRequest,
    /** Výstup: počet požadavků. Vedlejší účinky: žádné. */
    requests: () => nRequests,
    /** Vstup: milisekundy. Výstup: nový testovací čas. Vedlejší účinky: posune čas. */
    advance: nMs => nNow += nMs
  };
`, oSession);

const { oTest } = oSession;

/** Ověří posun, zoom, změnu oblasti a expirovaná data. Výstup: příslib. Vedlejší účinky: mění testovací pohled a cache. */
async function run() {
  const oRequest = oTest.mapFieldRequest('wind');
  const oWind = await oTest.loadMapField('wind');
  oTest.oSynoptic.fields.set(oRequest.key, { field: oWind, loadedAt: 1700000000000 });
  oTest.oView.lon = 17;
  oAssert.notEqual(oTest.mapFieldRequest('wind').key, oRequest.key);
  oAssert.strictEqual(await oTest.loadMapField('storms'), oWind);
  oAssert.strictEqual(oTest.cachedMapField('synoptic'), oWind);
  oTest.oView.zoom = 6.25;
  oAssert.strictEqual(await oTest.loadMapField('wind'), oWind);
  oAssert.equal(oTest.requests(), 1);
  oTest.advance(600001);
  oAssert.equal(oTest.cachedMapField('synoptic'), null);
  oAssert.strictEqual(oTest.cachedMapField('wind'), oWind);
  oTest.oView.lon = 25;
  oAssert.equal(oTest.cachedMapField('wind'), null);
  await oTest.loadMapField('wind');
  oTest.oView.lon = 17;
  oTest.advance(300000);
  oAssert.equal(oTest.cachedMapField('wind'), null);
  oAssert.equal(oTest.requests(), 2);

  oTest.oView.lon = 179.5;
  const oDateLine = await oTest.loadMapField('wind');
  oTest.oView.lon = -179.9;
  oAssert.strictEqual(await oTest.loadMapField('storms'), oDateLine);
  oAssert.equal(oTest.requests(), 3);
  console.log('Počasí: cache pokrytého výřezu, změna oblasti, expirace a datová hranice OK');
}

run().catch(/** Vstup: chyba. Výstup: void. Vedlejší účinky: vypíše chybu testu. */ oError => {
  console.error(oError);
  process.exitCode = 1;
});
