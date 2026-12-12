/*
 * Výpočet izolinií a modelových teplotních rozhraní.
 * Předpony: s = text, n = číslo, b = bool, a = pole, o = objekt, h = prvek DOM, fn = funkce.
 * 2026-12-11 / 1.1.2: Spojení hran buněk do souvislých čar.
 * 2026-12-11 / 1.1.1: Sjednocení typových předpon a české dokumentace funkcí.
 */
(/** Zpřístupní výpočetní funkce Synoptiky rozhraní Počasí. Vstupy: žádné. Výstup: void. Vedlejší účinky: registruje objekt Synoptiky na window. */() => {
  'use strict';

  const nColumns = 9;
  const nRows = 7;

  /**
   * Vrátí úsečky izolinií v pixelech pro projektované body a jednotlivé hodnoty.
   * @param {object[]} aPoints Souřadnice x/y po řádcích od jihozápadu.
   * @param {?number[]} aValues Hodnoty veličiny, null značí chybějící data.
   * @param {number} nStep Odstup izolinií v jednotce dané veličiny.
   * @returns {Map<number, object[]>} Hladiny a dvojice pixelových konců. Bez zápisu do vstupů.
   */
  /** Odvodí úsečky izolinií interpolací pravidelné mřížky
   * Vstupy: aPoints, aValues, nStep — projektované body, hodnoty a krok hladiny.
   * Výstup: mapa hladin a dvojic konců úseček. Vedlejší účinky: bez zápisu.
   */
  function contours(aPoints, aValues, nStep) {
    const oLevels = new Map();
    for (let nRow = 0; nRow < nRows - 1; nRow++) {
      for (let nCol = 0; nCol < nColumns - 1; nCol++) {
        const nFirst = nRow * nColumns + nCol;
        const aCorners = [nFirst, nFirst + 1, nFirst + nColumns + 1, nFirst + nColumns];
        const aCell = aCorners.map(/** Převede položku do výstupního pole. Vstupy: nIndex (číslo). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */nIndex => aPoints[nIndex]);
        const aNumbers = aCorners.map(/** Převede položku do výstupního pole. Vstupy: nIndex (číslo). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */nIndex => aValues[nIndex]);
        if (aNumbers.some(/** Rozpozná vzorek splňující podmínku. Vstupy: nValue (číslo). Výstup: boolean. Vedlejší účinky: bez zápisu. */nValue => !Number.isFinite(nValue)) || Math.abs(aCell[1].x - aCell[0].x) > aCell[0].worldWidth / 2 || Math.abs(aCell[3].y - aCell[0].y) < 0.01) continue;
        const nLow = Math.min(...aNumbers);
        const nHigh = Math.max(...aNumbers);
        for (let nLevel = Math.ceil(nLow / nStep) * nStep; nLevel < nHigh; nLevel += nStep) {
          const aEdges = [];
          for (let nEdge = 0; nEdge < 4; nEdge++) {
            const nNext = (nEdge + 1) % 4;
            if (aNumbers[nEdge] > nLevel === aNumbers[nNext] > nLevel) continue;
            const nMix = (nLevel - aNumbers[nEdge]) / (aNumbers[nNext] - aNumbers[nEdge]);
            const oStart = aCell[nEdge],
              oEnd = aCell[nNext];
            aEdges.push({
              x: oStart.x + (oEnd.x - oStart.x) * nMix,
              y: oStart.y + (oEnd.y - oStart.y) * nMix
            });
          }
          if (aEdges.length === 4) {
            const nA = aNumbers[0] - nLevel,
              nB = aNumbers[1] - nLevel;
            const nC = aNumbers[2] - nLevel,
              nD = aNumbers[3] - nLevel;
            if (nA * nC < nB * nD) aEdges.push(aEdges.shift());
          }
          const aSegments = oLevels.get(nLevel) || [];
          for (let nEdge = 0; nEdge < aEdges.length; nEdge += 2) {
            aSegments.push([aEdges[nEdge], aEdges[nEdge + 1]]);
          }
          oLevels.set(nLevel, aSegments);
        }
      }
    }
    return oLevels;
  }

  /**
   * Vrátí úsečky s třídou a směrem proudění na výrazných teplotních rozhraních.
   * @param {object[]} aGrid Vzorky lat/lon s časy 850 hPa a povrchového tlaku.
   * @param {object[]} aPoints Projektované body shodné s aGrid.
   * @param {number} nHour Index hodiny.
   * @param {Function} fnValue Čte číselnou hodnotu z bodu, chybějící vrací null.
   * @returns {object[]} Rozhraní, jeho normála a typ. Nemění vstupy.
   */
  /** Odhadne teplotní hranice a příčný směr proudění
   * Vstupy: aGrid, aPoints, nHour, fnValue — geografická mřížka, projekce, hodina a čtečka veličiny.
   * Výstup: pole orientovaných segmentů s typem. Vedlejší účinky: bez zápisu.
   */
  function fronts(aGrid, aPoints, nHour, fnValue) {
    const aTemp = aGrid.map(/** Převede položku do výstupního pole. Vstupy: oPoint (objekt nebo vzorek). Výstup: odvozená položka. Vedlejší účinky: bez externího zápisu. */oPoint => {
      const nPressure = fnValue(oPoint, 'surfacePressure', nHour);
      return nPressure === null || nPressure <= 850 ? null : fnValue(oPoint, 'temperature850', nHour);
    });
    const aGradients = [];
    for (let nRow = 1; nRow < nRows - 1; nRow++) {
      for (let nCol = 1; nCol < nColumns - 1; nCol++) {
        const nIndex = nRow * nColumns + nCol;
        const nWest = nIndex - 1,
          nEast = nIndex + 1,
          nSouth = nIndex - nColumns,
          nNorth = nIndex + nColumns;
        if ([nIndex, nWest, nEast, nSouth, nNorth].some(/** Rozpozná vzorek splňující podmínku. Vstupy: nNeighbor (číslo). Výstup: boolean. Vedlejší účinky: bez zápisu. */nNeighbor => !Number.isFinite(aTemp[nNeighbor]))) continue;
        const nLonDelta = (aGrid[nEast].lon - aGrid[nWest].lon + 540) % 360 - 180;
        const nDx = nLonDelta * 111.2 * Math.cos(aGrid[nIndex].lat * Math.PI / 180);
        const nDy = (aGrid[nNorth].lat - aGrid[nSouth].lat) * 111.2;
        if (nDx < 1 || nDy < 1) continue;
        const nEastGradient = (aTemp[nEast] - aTemp[nWest]) / nDx;
        const nNorthGradient = (aTemp[nNorth] - aTemp[nSouth]) / nDy;
        aGradients[nIndex] = {
          east: nEastGradient,
          north: nNorthGradient,
          magnitude: Math.hypot(nEastGradient, nNorthGradient)
        };
      }
    }
    const aFronts = [];
    aGradients.forEach(/** Zpracuje právě procházenou položku. Vstupy: oGradient (objekt nebo vzorek), nIndex (číslo). Výstup: void. Vedlejší účinky: může změnit stav, DOM nebo evidenci nadřazené operace. */(oGradient, nIndex) => {
      // 2 °C / 100 km, s lokálním maximem napříč rozhraním.
      if (oGradient.magnitude < 0.02) return;
      const nAxis = Math.abs(oGradient.east) >= Math.abs(oGradient.north) ? 1 : nColumns;
      const nBefore = aGradients[nIndex - nAxis]?.magnitude;
      const nAfter = aGradients[nIndex + nAxis]?.magnitude;
      if (nBefore === undefined || nAfter === undefined || oGradient.magnitude < nBefore || oGradient.magnitude <= nAfter) return;
      const nSpeed = fnValue(aGrid[nIndex], 'speed850', nHour);
      const nDirection = fnValue(aGrid[nIndex], 'direction850', nHour);
      if (nSpeed === null || nDirection === null) return;
      const nRadians = nDirection * Math.PI / 180;
      const nNormalSpeed = -nSpeed * (Math.sin(nRadians) * oGradient.east + Math.cos(nRadians) * oGradient.north) / oGradient.magnitude;
      if (Math.abs(nNormalSpeed) < 5) return;
      const nDirectionSign = Math.sign(nNormalSpeed);
      const oCenter = aPoints[nIndex];
      const nHalfLength = Math.min(Math.abs(aPoints[nIndex + 1].x - oCenter.x), Math.abs(aPoints[nIndex + nColumns].y - oCenter.y)) * 0.48;
      aFronts.push({
        x: oCenter.x,
        y: oCenter.y,
        halfLength: nHalfLength,
        dx: nDirectionSign * oGradient.east / oGradient.magnitude,
        dy: -nDirectionSign * oGradient.north / oGradient.magnitude,
        kind: nNormalSpeed > 0 ? 'cold' : 'warm'
      });
    });
    return aFronts;
  }
  /**
   * Spojí úsečky jedné hladiny přes jejich společné konce.
   * Vstupy: aSegments — dvojice bodů v pixelech.
   * Výstup: pole souvislých čar se dvěma či více body. Vedlejší účinky: žádné.
   */
  function joinContourSegments(aSegments) {
    const oNodes = new Map();
    const aEdges = [];

    /**
     * Vrátí uzel pro danou polohu s tolerancí na chybu interpolace.
     * Vstupy: oPoint — pixelové souřadnice. Výstup: uzel a evidence hran.
     * Vedlejší účinky: přidá chybějící uzel do lokálního grafu.
     */
    function contourNode(oPoint) {
      const sKey = Math.round(oPoint.x * 10000) + ':' + Math.round(oPoint.y * 10000);
      if (!oNodes.has(sKey)) oNodes.set(sKey, { point: oPoint, edges: [] });
      return oNodes.get(sKey);
    }

    for (const [oStart, oEnd] of aSegments) {
      const oFirst = contourNode(oStart);
      const oLast = contourNode(oEnd);
      if (oFirst === oLast) continue;
      const oEdge = { first: oFirst, last: oLast, used: false };
      aEdges.push(oEdge);
      oFirst.edges.push(oEdge);
      oLast.edges.push(oEdge);
    }

    /**
     * Projde nevyužité hrany až k zakončení, rozvětvení nebo uzavření smyčky.
     * Vstupy: počáteční uzel a hrana. Výstup: body jedné čáry.
     * Vedlejší účinky: označí projité hrany.
     */
    function traceContour(oStart, oFirstEdge) {
      const aPoints = [oStart.point];
      let oNode = oStart;
      let oEdge = oFirstEdge;
      while (oEdge && !oEdge.used) {
        oEdge.used = true;
        oNode = oEdge.first === oNode ? oEdge.last : oEdge.first;
        aPoints.push(oNode.point);
        if (oNode === oStart || oNode.edges.length !== 2) break;
        oEdge = oNode.edges[0] === oEdge ? oNode.edges[1] : oNode.edges[0];
      }
      return aPoints;
    }

    const aPaths = [];
    // Nejprve otevřené čáry, potom uzavřené smyčky. Rozvětvení se nekříží.
    for (const oNode of oNodes.values()) {
      if (oNode.edges.length === 2) continue;
      for (const oEdge of oNode.edges) {
        if (!oEdge.used) aPaths.push(traceContour(oNode, oEdge));
      }
    }
    for (const oEdge of aEdges) {
      if (!oEdge.used) aPaths.push(traceContour(oEdge.first, oEdge));
    }
    return aPaths;
  }

  window.HcWeatherSynoptic = Object.freeze({
    contours,
    joinContourSegments,
    fronts,
    gridSize: nColumns * nRows
  });
})();
