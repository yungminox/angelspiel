/* glueck.js - Regeln des Spielautomaten "Anglerglück" ohne Anzeige, nur für Spielgeld. Setzt globalThis.GLUECK.
 * Alle drei Walzen sind gleich und unabhängig. Im Schnitt kommen rund 97 % der Einsätze zurück (94 % direkt, 3 % über den Topf).
 * Spielstand s.automat = {topf, offen, drehs, bester}; offen ist ein Gewinn, der noch nicht ausgezahlt wurde */
(function (root) {
  'use strict';
  // haeufig: Felder je Walze (zusammen 16); drei und zwei: Gewinn als Vielfaches des Einsatzes
  const SYMBOLE = [
    { id: 'stiefel', name: 'Stiefel', haeufig: 3, drei: 4 }, { id: 'wurm', name: 'Wurm', haeufig: 5, drei: 5, zwei: 1 }, { id: 'forelle', name: 'Forelle', haeufig: 3, drei: 16 },
    { id: 'lachs', name: 'Lachs', haeufig: 2, drei: 40 }, { id: 'stern', name: 'Shiny-Stern', haeufig: 2, drei: 60, zwei: 2 }, { id: 'krone', name: 'Lachskrone', haeufig: 1, drei: 250, zwei: 10 }
  ];
  const EINSAETZE = [1, 5, 25, 100], TOPF_START = 500, ANTEIL = 0.03, FELDER = SYMBOLE.reduce((a, x) => a + x.haeufig, 0);
  const walze = zufall => { let x = zufall() * FELDER; for (let i = 0; i < SYMBOLE.length; i++) if ((x -= SYMBOLE[i].haeufig) < 0) return i; return 0; };

  function laden(s, roh) {
    const a = roh && roh.automat, n = (v, d) => Number.isFinite(v) && v >= 0 ? v : d;
    s.automat = { topf: n(a && a.topf, TOPF_START), offen: 0, drehs: n(a && a.drehs, 0), bester: n(a && a.bester, 0) };
    if (a) s.geld += Math.round(n(a.offen, 0)); // beim Schließen liefen die Walzen noch
  }
  function gewinn(w) {
    const [a, b, c] = w; if (a === b && b === c) return { faktor: SYMBOLE[a].drei, zahl: 3, sym: a };
    const p = a === b || a === c ? a : b === c ? b : -1; return p >= 0 && SYMBOLE[p].zwei ? { faktor: SYMBOLE[p].zwei, zahl: 2, sym: p } : { faktor: 0, zahl: 0, sym: -1 };
  }
  // Nimmt den Einsatz und würfelt. Der Gewinn liegt bis auszahlen() in offen
  function drehe(s, einsatz, zufall) {
    const q = s.automat; if (!EINSAETZE.includes(einsatz) || einsatz > s.geld || q.offen) return null;
    s.geld -= einsatz; q.drehs++; q.topf += einsatz * ANTEIL;
    const walzen = [walze(zufall), walze(zufall), walze(zufall)], g = gewinn(walzen), haupt = g.zahl === 3 && g.sym === 5; let summe = einsatz * g.faktor;
    if (haupt) { const teil = Math.floor(q.topf * einsatz / EINSAETZE[EINSAETZE.length - 1]); summe += teil; q.topf = Math.max(TOPF_START, q.topf - teil); }
    q.offen = summe; q.bester = Math.max(q.bester, summe - einsatz);
    return { walzen, summe, haupt, stufe: haupt ? 3 : g.faktor >= 14 ? 2 : g.faktor > 1 ? 1 : 0, ...g };
  }
  function auszahlen(s) { const n = s.automat.offen; s.geld += n; s.automat.offen = 0; return n; }
  root.GLUECK = { SYMBOLE, EINSAETZE, FELDER, laden, drehe, auszahlen, gewinn };
})(typeof globalThis !== 'undefined' ? globalThis : this);
