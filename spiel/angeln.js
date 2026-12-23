/* angeln.js - Angelmechanik ohne Anzeige: welcher Fisch beißt, wie lange es dauert, der Drill mit Balance-Balken
 * (je schwerer der Fisch, desto schwerer der Drill).
 * Braucht regeln.js. Setzt globalThis.ANGELN. Später entscheidet damit der Koop-Server. */
(function (root) {
  'use strict';
  const R = root.REGELN, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // Häufigkeit der Arten je Angelplatz (id aus maps.js zone())
  const VORKOMMEN = {
    wasserfall: { rotlachs: 5, silberlachs: 4, koenigslachs: 2, regenbogen: 3 },
    see: { regenbogen: 5, rotlachs: 3, silberlachs: 2, cutthroat: 3, koenigslachs: 1 },
    insel: { regenbogen: 4, koenigslachs: 3, rotlachs: 3 },
    abfluss: { regenbogen: 4, cutthroat: 4, silberlachs: 2, aesche: 2 },
    schnell: { aesche: 6, regenbogen: 3, cutthroat: 3 },
    still: { bachsaibling: 6, cutthroat: 3, regenbogen: 1 },
    tief: { bachsaibling: 3, koenigslachs: 3, silberlachs: 4 },
    fluss: { regenbogen: 4, cutthroat: 3, aesche: 3, silberlachs: 1 }
  };
  // Eigenheiten im Drill: zug = Stärke, tempo = wie oft die Richtung wechselt, ruck = plötzliche Ausbrüche
  const ART = {
    regenbogen: { zug: 1, tempo: 1.1, ruck: 0.35 }, cutthroat: { zug: 0.98, tempo: 1, ruck: 0.2 }, bachsaibling: { zug: 0.93, tempo: 1.2, ruck: 0.15 },
    aesche: { zug: 0.93, tempo: 1.4, ruck: 0.25 }, koenigslachs: { zug: 1.1, tempo: 0.7, ruck: 0.5 }, silberlachs: { zug: 1.05, tempo: 1.1, ruck: 0.55 }, rotlachs: { zug: 1.05, tempo: 0.9, ruck: 0.35 }
  };
  const SHINY = 1 / 300;
  const ORTE = { wasserfall: 'Wasserfall', see: 'Bergsee', insel: 'Kieferninsel', abfluss: 'Seeabfluss', schnell: 'Silberrinne', still: 'Schilfarm', tief: 'Schattenarm', fluss: 'Fluss' };
  // Bester erreichbarer Platz für eine Art, für die Hinweise im Fangbuch
  function besterOrt(art) { let ort = '', b = 0; for (const z in VORKOMMEN) { if (z === 'insel') continue; const v = VORKOMMEN[z], n = (v[art] || 0) / Object.values(v).reduce((x, y) => x + y, 0); if (n > b) { b = n; ort = ORTE[z]; } } return ort; }

  const wurfweite = (w, kraft) => 4 + clamp(kraft, 0, 1) * (6 + w.wurf * 2.6);

  function waehle(zone, s, zufall) {
    const w = R.werte(s), k = R.finde(R.KOEDER, s.ausruestung.koeder), v = VORKOMMEN[zone] || VORKOMMEN.fluss;
    const liste = Object.entries(v).map(([a, n]) => [a, n * (k.mag.includes(a) ? 2.2 : 0.5) * (root.WETTER && s.welt ? root.WETTER.mag(s, a) : 1)]);
    let x = zufall() * liste.reduce((t, e) => t + e[1], 0), art = liste[0][0];
    for (const [a, n] of liste) { art = a; if ((x -= n) <= 0) break; }
    return R.fisch(art, zufall, zufall() < SHINY * w.glueck);
  }
  // Sekunden bis zum Biss, davor zupft der Fisch ein- bis dreimal
  const wartezeit = (w, zufall) => (5 + zufall() * 10) / Math.max(0.4, w.biss);
  const BISSFENSTER = 1.3;

  /* Drill: x ist die Marke auf dem Balken (-1 bis 1), zone die halbe Breite des grünen Bereichs.
   * In der Mitte kommt der Fisch näher (fang bis 1), am Rand steigt die Spannung (bis 1, dann reißt die Schnur).
   * Mit dem Gewicht wird alles stetig ein bisschen schwerer (schwere): grüner Bereich schmaler, Zug stärker, Richtungswechsel
   * schneller, Ausbrüche häufiger und länger, Spannung steigt schneller und fällt langsamer, der Drill dauert länger.
   * Dagegen hilft Ausrüstung: Gefühl macht den grünen Bereich breiter, Schnurkraft bremst die Spannung, der Kescher verkürzt den Drill. */
  const LENKUNG = 3.6;    // Beschleunigung durch A und D; der Zug bleibt außer bei Ausbrüchen darunter
  const RISS_MAX = 0.55;  // so schnell steigt die Spannung höchstens (je Sekunde), damit die Schnur nie plötzlich reißt
  const SCHRITT = 1 / 120; // feste Obergrenze je Rechenschritt, damit der Drill bei jeder Bildrate gleich schwer ist
  // 0,5 kg: 0,12; 2 kg: 0,34; 8 kg: 0,74; 15 kg: 1; 25 kg: 1,27. Darüber (nur Berühmtheiten) steigt es viel flacher, sonst wäre Erwin nicht zu fangen
  const schwere = kg => { const k = Math.min(kg, 25); return Math.log2(1 + k) / 5 + k / 75 + (kg - k) / 400; };
  function drill(f, s, zufall) {
    const w = R.werte(s), a = ART[f.art], g = schwere(f.kg);
    return {
      f, x: 0, v: 0, zug: 0, ziel: 0, wechsel: 1.1, ruck: 0, fang: 0.12, spannung: 0, zeit: 0, ende: null, schwere: g,
      zone: clamp(0.189 + 0.025 * w.gefuehl - 0.036 * g, 0.14, 0.5),
      staerke: (1.18 + 0.05 * g) * a.zug * (f.shiny ? 1.12 : f.promi ? 1.03 : 1), tempo: a.tempo * (1.09 + 0.07 * g), ruckig: a.ruck * (0.5 + 0.15 * g),
      halt: clamp(1.1 + 0.13 * w.kraft, 1, 3) / (1.53 + 0.12 * g), dauer: (9.2 + g * 9) * (f.promi ? 1.1 : 1) * (1 - w.netz)
    };
  }
  // eingabe: -1 links, 0, 1 rechts
  function schritt(d, dt, eingabe, zufall) {
    const n = Math.max(1, Math.ceil(dt / SCHRITT - 1e-6));
    for (let i = 0; i < n && !d.ende; i++) teilschritt(d, dt / n, eingabe, zufall);
    return d;
  }
  function teilschritt(d, dt, eingabe, zufall) {
    d.zeit += dt; d.wechsel -= dt; d.ruck = Math.max(0, d.ruck - dt);
    if (d.wechsel <= 0) {
      const seite = zufall() < 0.68 ? -Math.sign(d.ziel || zufall() - 0.5) : Math.sign(d.ziel || 1);
      d.ziel = seite * (0.45 + zufall() * 0.55); d.wechsel = (0.9 + zufall() * 1.5) / d.tempo;
      if (d.zeit > 2.5 && zufall() < d.ruckig) d.ruck = 0.42 + 0.12 * d.schwere;
    }
    d.zug += (d.ziel - d.zug) * (1 - Math.exp(-3.2 * dt));
    const ausdauer = 1 - 0.25 * d.fang; // müder Fisch zieht schwächer
    d.v += (d.zug * d.staerke * ausdauer * (d.ruck > 0 ? 1.55 : 1) * 1.9 + eingabe * LENKUNG) * dt;
    d.v *= Math.exp(-2.6 * dt);
    d.x += d.v * dt;
    if (Math.abs(d.x) > 1) { d.x = Math.sign(d.x); d.v *= -0.15; }
    const aussen = Math.abs(d.x) - d.zone;
    if (aussen <= 0) { d.fang += dt / d.dauer * (1.15 - 0.35 * Math.abs(d.x) / d.zone); d.spannung -= dt * (0.32 - 0.06 * d.schwere); }
    else { d.fang -= dt * 0.018; d.spannung += dt * Math.min(RISS_MAX, (0.16 + aussen * 0.75) / d.halt); }
    d.spannung = clamp(d.spannung, 0, 1); d.fang = clamp(d.fang, 0, 1);
    if (d.spannung >= 1) d.ende = 'gerissen'; else if (d.fang >= 1) d.ende = 'gefangen';
  }

  root.ANGELN = { besterOrt, VORKOMMEN, SHINY, BISSFENSTER, wurfweite, waehle, wartezeit, drill, schritt };
})(typeof globalThis !== 'undefined' ? globalThis : this);
