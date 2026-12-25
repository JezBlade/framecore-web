/* FrameCore · la cuenta de la calculadora de escaleras.
 *
 * Es la misma cuenta de la app FrameCore: los risers, el tread, el run, el stringer y la garganta,
 * y las medidas como las escribe la app (al dieciseisavo; el dieciseisavo non va con su «+»:
 * 8+" es 8 1/16", y sin pulgadas enteras va 0+"). Se coteja caso por caso contra la app.
 */
(function (root) {
  'use strict';

  // Los números de la app.
  var MAX_RISER = 7.75;            // maxRiserHeight
  var MIN_THROAT = 3.5;            // minThroat: el mínimo que aguanta el stringer (framing)
  var IDEAL_THROAT = 5.0;          // idealThroat
  var MIN_HEADROOM = 80.0;         // 6' 8", a plomo desde la línea de las noses
  var MAX_FINISHED_VARIATION = 0.375;
  var RISER_IDEAL = { desde: 7.0, hasta: 7.5 };   // el riser cómodo; el código nomás pone el máximo
  var NOSE_DEL_PISO = 1.125;       // lo que vuela la nose del piso de arriba adentro del hueco
  var PISO_DE_ARRIBA = 14 + 0.875 + 0.5;          // joist de 14", OSB de 7/8" y sheetrock de 1/2"
  var PELITO = 1e-6;               // lo que se le perdona a la cuenta contra un mínimo exacto

  function gcd(a, b) { return b ? gcd(b, a % b) : a; }

  /** La medida en pulgadas, como la escribe la app: al dieciseisavo, con su «+» y su «0+"». */
  function inchFraction(inches, denom) {
    denom = denom || 16;
    var total = Math.round(Math.abs(inches) * denom);
    var neg = inches < 0 && total !== 0 ? '-' : '';
    var whole = Math.floor(total / denom);
    var num = total % denom;
    if (num === 0) return neg + whole + '"';
    if (denom === 16 && num % 2 === 1) {
      var baseNum = num - 1;
      var plusStr;
      if (baseNum === 0) {
        plusStr = '+';
      } else {
        var g0 = gcd(baseNum, 16);
        plusStr = (baseNum / g0) + '/' + (16 / g0) + '+';
      }
      if (whole === 0 && baseNum === 0) return neg + '0+"';   // sin pulgadas enteras: 0+"
      return whole > 0
        ? neg + whole + (baseNum === 0 ? '' : ' ') + plusStr + '"'
        : neg + plusStr + '"';
    }
    var g = gcd(num, denom);
    return whole > 0
      ? neg + whole + ' ' + (num / g) + '/' + (denom / g) + '"'
      : neg + (num / g) + '/' + (denom / g) + '"';
  }

  /** Pies y pulgadas desde un pie para arriba; abajo, nomás pulgadas (como la app). */
  function fmtFt(totalInches, denom) {
    denom = denom || 16;
    var neg = totalInches < 0 ? '-' : '';
    var units = Math.round(Math.abs(totalInches) * denom);
    var perFoot = 12 * denom;
    if (units >= perFoot) {
      var ft = Math.floor(units / perFoot);
      var inch = (units % perFoot) / denom;
      var iStr = inchFraction(inch, denom).replace(/"/g, '');
      return iStr === '0' ? neg + ft + "'" : neg + ft + "' " + iStr + '"';
    }
    return inchFraction(totalInches, denom);
  }

  /** Contra un tope, el redondeo va del lado que no engaña: lo que se pide, pa' arriba; lo que falta, pa' abajo. */
  function alDieciseisavoDeArriba(x) { return Math.ceil(x * 16 - 1e-6) / 16; }
  function alDieciseisavoDeAbajo(x) { return Math.floor(x * 16 + 1e-6) / 16; }

  /** La garganta como se pinta: abajo de 5" va al dieciseisavo de abajo, pa' que 4.9887" no salga «5"». */
  function gargantaAPintar(throat) { return throat < IDEAL_THROAT ? alDieciseisavoDeAbajo(throat) : throat; }

  function headroomEscrito(x) { return fmtFt(alDieciseisavoDeAbajo(Math.max(0, x))); }

  /** El riser como se lee en la cinta, al dieciseisavo. */
  function enLaCinta(rise, n) { return Math.round(rise / n * 16) / 16; }

  /**
   * Cuántos risers lleva cada una de las dos escaleras buenas de un rise.
   *  - ideal: la del riser entre 7" y 7 1/2", la más cercana a 7 1/2". Null si no cabe ninguna.
   *  - ahorra: la de menos risers que deja el código.
   */
  function lasDosEscaleras(rise) {
    var ahorra = Math.max(1, Math.ceil(rise / MAX_RISER));
    var n = ahorra;
    while (enLaCinta(rise, n) > RISER_IDEAL.hasta) n++;
    return { ideal: enLaCinta(rise, n) >= RISER_IDEAL.desde ? n : null, ahorra: ahorra };
  }

  /** La que va marcada: del riser ideal, 7 1/2", pa' arriba, hasta los 7 3/4" del código. */
  function laRecomendada(rise, dos) {
    return dos.ideal != null && enLaCinta(rise, dos.ideal) >= RISER_IDEAL.hasta ? dos.ideal : dos.ahorra;
  }

  /** Las marcas acumuladas desde un mismo cero, en dieciseisavos enteros. */
  function marcasAcumuladas16(rise, n) {
    var t = Math.round(rise * 16), marcas = [];
    for (var k = 0; k <= n; k++) marcas.push(Math.floor((2 * k * t + n) / (2 * n)));
    return marcas;
  }

  function variacionTerminada(marcas, extraPrimero) {
    var alto = -Infinity, bajo = Infinity;
    for (var k = 1; k < marcas.length; k++) {
      var r = (marcas[k] - marcas[k - 1]) / 16 + (k === 1 ? extraPrimero : 0);
      alto = Math.max(alto, r); bajo = Math.min(bajo, r);
    }
    return alto - bajo;
  }

  function bandaDeLaGarganta(throat) {
    return throat >= IDEAL_THROAT ? 'ideal' : throat >= MIN_THROAT ? 'aguas' : 'corta';
  }

  /**
   * La escalera, con la cuenta de la app. Todo en pulgadas.
   * Cuántos risers salen: los de `risers`, tal cual; si no, los que pide `targetRiser`, sin pasar de
   * 7 3/4"; y sin ninguno de los dos, los de la recomendada.
   * @param {{totalRise:number, risers?:number, targetRiser?:number, treadDepth?:number, openingLength?:number,
   *   headerHeight?:number, flooringDeltaTop?:number, flooringDeltaBottom?:number,
   *   treadThickness?:number, droppedStringer?:boolean, boardDepth?:number,
   *   topLandingFlush?:boolean}} o
   */
  function calcStairs(o) {
    var totalRise = o.totalRise;
    var treadDepth = o.treadDepth == null ? null : o.treadDepth;
    var dTop = o.flooringDeltaTop || 0;
    var dBottom = o.flooringDeltaBottom || 0;
    var treadThickness = o.treadThickness || 0;
    var dropped = o.droppedStringer == null ? true : !!o.droppedStringer;
    var boardDepth = o.boardDepth == null ? null : o.boardDepth;
    var flush = !!o.topLandingFlush;

    // La escalera TERMINADA es pareja: la cuenta corre sobre el rise terminado.
    var finishedRise = totalRise + dTop - dBottom;
    var nRisers;
    if (o.risers != null) {
      nRisers = Math.max(1, o.risers);
    } else if (o.targetRiser != null) {
      nRisers = Math.min(999, Math.max(1, Math.round(finishedRise / o.targetRiser)));
      while (finishedRise / nRisers > MAX_RISER && nRisers < 200) nRisers++;
    } else {
      nRisers = laRecomendada(finishedRise, lasDosEscaleras(finishedRise));
    }
    var riser = finishedRise / nRisers;
    var codeOk = riser <= MAX_RISER;

    var pos = {};
    [2, 3, 4].forEach(function (d) {
      for (var k = 1; k < d; k++) {
        var s = Math.round(nRisers * k / d);
        if (s > 0 && s < nRisers) pos[s] = true;
      }
    });
    // Cada landing cae en su marca, no en una multiplicación redondeada.
    var marcas = marcasAcumuladas16(finishedRise, nRisers);
    var landingHeights = {};
    Object.keys(pos).map(Number).sort(function (a, b) { return a - b; })
      .forEach(function (s) { landingHeights[s] = marcas[s] / 16; });

    var alternatives = [];
    for (var n = Math.max(1, nRisers - 2); n <= nRisers + 3; n++) {
      var r = finishedRise / n;
      alternatives.push({ n: n, riser: r, ok: r <= MAX_RISER });
    }

    // La llegada arriba pone cuántas huellas se cortan.
    var treadsCut = flush ? nRisers : nRisers - 1;
    var totalRun = null, stringer = null;
    if (treadDepth != null) {
      totalRun = treadsCut * treadDepth;
      stringer = Math.sqrt(totalRun * totalRun + finishedRise * finishedRise);
    }

    var firstRough = riser + dBottom - (dropped ? treadThickness : 0);
    var lastRough = riser - dTop;

    var throat = null, throatOk = null, throatBand = null;
    if (boardDepth != null && treadDepth != null && treadDepth > 0) {
      var notchPerp = riser * treadDepth / Math.sqrt(riser * riser + treadDepth * treadDepth);
      throat = boardDepth - notchPerp;
      throatOk = throat >= MIN_THROAT;
      throatBand = bandaDeLaGarganta(throat);
    }

    var headroom = null, minOpening = null, headroomOk = null;
    var piso = o.headerHeight == null ? PISO_DE_ARRIBA : o.headerHeight;
    if (treadDepth != null && treadDepth > 0) {
      // La línea sale de la nose del piso de arriba; con la llegada al ras, de la nose del último tread.
      var hastaLaNose = NOSE_DEL_PISO + (flush ? treadDepth : 0);
      minOpening = (MIN_HEADROOM + piso) * treadDepth / riser + hastaLaNose;
      if (o.openingLength != null) {
        // Un hueco que pasa del pie de la escalera se mide desde el piso de abajo: no hay más headroom que techo.
        headroom = Math.min((o.openingLength - hastaLaNose) * riser / treadDepth - piso, finishedRise - piso);
        headroomOk = headroom >= MIN_HEADROOM - PELITO;
      }
    }

    var finishedVariationIn = variacionTerminada(marcas, !dropped && treadThickness > 0 ? treadThickness : 0.0);
    return {
      totalRise: totalRise,
      numRisers: nRisers,
      riserHeight: riser,
      treadDepth: treadDepth,
      totalRun: totalRun,
      stringerLength: stringer,
      codeOk: codeOk,
      landingHeights: landingHeights,
      alternatives: alternatives,
      headroom: headroom,
      minOpening: minOpening,
      headroomOk: headroomOk,
      pisoDeArriba: piso,
      // Si de piso a piso no hay 6' 8", ningún largo de hueco lo arregla.
      cabeDePisoAPiso: finishedRise - piso >= MIN_HEADROOM - PELITO,
      finishedTotalRise: finishedRise,
      firstRoughRise: firstRough,
      lastRoughRise: lastRough,
      throat: throat,
      throatOk: throatOk,
      throatBand: throatBand,
      treadsCut: treadsCut,
      finishedVariationIn: finishedVariationIn,
      finishedVariationOk: finishedVariationIn <= MAX_FINISHED_VARIATION + 1e-9
    };
  }

  var api = {
    calcStairs: calcStairs, inchFraction: inchFraction, fmtFt: fmtFt,
    lasDosEscaleras: lasDosEscaleras, laRecomendada: laRecomendada,
    gargantaAPintar: gargantaAPintar, headroomEscrito: headroomEscrito,
    alDieciseisavoDeArriba: alDieciseisavoDeArriba
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FrameCoreEscaleras = api;
})(typeof window !== 'undefined' ? window : globalThis);
