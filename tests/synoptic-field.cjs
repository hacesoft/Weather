/*
 * Regresní zkouška izolinií a modelových front.
 * Předpony: s = text, n = číslo, b = bool, a = pole, o = objekt, h = prvek DOM, fn = funkce.
 * 2026-12-11 / 1.1.1: Sjednocení typových předpon a české dokumentace funkcí.
 */
const oAssert = require('node:assert/strict');
global.window = {};
require('../src/js/synoptic.js');
const oSynoptic = window.HcWeatherSynoptic;
const aPoints = Array.from({
  length: 63
}, /** Vytvoří odvozenou položku pole. Vstupy: oIgnoredError (objekt nebo vzorek), nIndex (číslo). Výstup: hodnota pro zadaný index. Vedlejší účinky: bez externího zápisu. */(oIgnoredError, nIndex) => ({
  x: nIndex % 9 * 25,
  y: -Math.floor(nIndex / 9) * 25,
  worldWidth: 4096
}));
const aTemperatures = aPoints.map(/** Převede položku do výstupního pole. Vstupy: oPoint (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oPoint => oPoint.x / 25);
const aPressures = aPoints.map(/** Převede položku do výstupního pole. Vstupy: oPoint (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oPoint => 1000 - oPoint.y / 5);
const oIsotherms = oSynoptic.contours(aPoints, aTemperatures, 2);
oAssert.equal(oIsotherms.get(4).length, 6);
oAssert.ok(oIsotherms.get(4).flat().every(/** Ověří podmínku pro položku. Vstupy: oPoint (objekt nebo vzorek). Výstup: boolean. Vedlejší účinky: bez zápisu. */oPoint => oPoint.x === 100));
const oIsobars = oSynoptic.contours(aPoints, aPressures, 4);
oAssert.ok(oIsobars.get(1004).flat().every(/** Ověří podmínku pro položku. Vstupy: oPoint (objekt nebo vzorek). Výstup: boolean. Vedlejší účinky: bez zápisu. */oPoint => oPoint.y === -20));
const aMissing = aTemperatures.slice();
aMissing[3 * 9 + 4] = null;
oAssert.equal(oSynoptic.contours(aPoints, aMissing, 2).get(4).length, 4);
const aSeam = aPoints.map(/** Převede položku do výstupního pole. Vstupy: oPoint (objekt nebo vzorek), nIndex (číslo). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */(oPoint, nIndex) => nIndex % 9 < 5 ? oPoint : {
  ...oPoint,
  x: oPoint.x - 4096
});
oAssert.equal(oSynoptic.contours(aSeam, aTemperatures, 2).get(4)?.length ?? 0, 0);

// Prudký přechod od chladného západu k teplému východu.
const aGrid = aPoints.map(/** Převede položku do výstupního pole. Vstupy: oPoint (objekt nebo vzorek), nIndex (číslo). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */(oPoint, nIndex) => ({
  lat: 46 + Math.floor(nIndex / 9),
  lon: 12 + nIndex % 9,
  surfacePressure: 1000,
  temperature850: [-6, -6, -6, -5, 2, 8, 8, 8, 8][nIndex % 9],
  speed850: 32,
  direction850: 270
}));
/** Čte veličinu z testovacího bodu.
 * Vstupy: oPoint, sField — bod a název veličiny.
 * Výstup: číselná hodnota nebo null. Vedlejší účinky: bez účinků.
 */
const fnValue = (oPoint, sField) => oPoint[sField] ?? null;
const aCold = oSynoptic.fronts(aGrid, aPoints, 0, fnValue);
oAssert.ok(aCold.length > 0);
oAssert.ok(aCold.every(/** Ověří podmínku pro položku. Vstupy: oFront (objekt nebo vzorek). Výstup: boolean. Vedlejší účinky: bez zápisu. */oFront => oFront.kind === 'cold' && oFront.dx > 0));
const aWarmGrid = aGrid.map(/** Převede položku do výstupního pole. Vstupy: oPoint (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oPoint => ({
  ...oPoint,
  direction850: 90
}));
const aWarm = oSynoptic.fronts(aWarmGrid, aPoints, 0, fnValue);
oAssert.ok(aWarm.length > 0);
oAssert.ok(aWarm.every(/** Ověří podmínku pro položku. Vstupy: oFront (objekt nebo vzorek). Výstup: boolean. Vedlejší účinky: bez zápisu. */oFront => oFront.kind === 'warm' && oFront.dx < 0));
oAssert.equal(oSynoptic.fronts(aGrid.map(/** Převede položku do výstupního pole. Vstupy: oPoint (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oPoint => ({
  ...oPoint,
  surfacePressure: 820
})), aPoints, 0, fnValue).length, 0);
oAssert.equal(oSynoptic.fronts(aGrid.map(/** Převede položku do výstupního pole. Vstupy: oPoint (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oPoint => ({
  ...oPoint,
  direction850: 0
})), aPoints, 0, fnValue).length, 0);
console.log('Synoptic contours and classification OK');

// 2026-12-11 / 1.1.2: Spojení hran, uzavřené křivky a zachování mezer.
// Hrany mohou přijít v opačném směru a s drobnou chybou zaokrouhlení.
const oWest = { x: 0, y: 0 };
const oCorner = { x: 40, y: 20 };
const oEast = { x: 80, y: 5 };
const oIslandStart = { x: 140, y: 0 };
const oIslandEnd = { x: 160, y: 10 };
const aOpenPaths = oSynoptic.joinContourSegments([
  [oEast, oCorner], [{ x: 40.0000002, y: 20 }, oWest], [oIslandStart, oIslandEnd]
]);
oAssert.equal(aOpenPaths.length, 2);
oAssert.deepEqual(aOpenPaths[0], [oEast, oCorner, oWest]);
oAssert.deepEqual(aOpenPaths[1], [oIslandStart, oIslandEnd]);

const aClosedPaths = oSynoptic.joinContourSegments([
  [oWest, oCorner], [oEast, oCorner], [oEast, oWest], [oEast, oEast]
]);
oAssert.equal(aClosedPaths.length, 1);
oAssert.equal(aClosedPaths[0].length, 4);
oAssert.equal(aClosedPaths[0][0], aClosedPaths[0][3]);
console.log('Spojité a uzavřené izolinie: OK');
