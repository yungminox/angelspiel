/* wetter.js - Uhrzeit und Wetter ohne Anzeige, dazu die Beißzeiten der Fische. Braucht regeln.js.
 * Setzt globalThis.WETTER. Später rechnet das der Gastgeber, damit alle dasselbe Wetter haben.
 * Spielstand s.welt = {uhr: Stunde 0..24, art, rest: Sekunden, ist: {wolken, regen, wind, nebel, gewitter}} */
(function (root) {
  'use strict';
  const STUNDE = 60; // eine Spielstunde dauert so viele Sekunden, ein Tag also 24 Minuten
  const FELDER = ['wolken', 'regen', 'wind', 'nebel', 'gewitter'];
  // werte in der Reihenfolge von FELDER, dauer in Sekunden, danach: mögliche Folgen mit Gewicht
  const ARTEN = {
    klar: { name: 'Klar', symbol: 'sonne', werte: [0.15, 0, 0.25, 0, 0], dauer: [200, 420], danach: { heiter: 5, wind: 2 } },
    heiter: { name: 'Heiter', symbol: 'sonne', werte: [0.4, 0, 0.3, 0, 0], dauer: [150, 320], danach: { klar: 4, wolken: 4, wind: 1 } },
    wolken: { name: 'Bewölkt', symbol: 'wolke', werte: [0.8, 0, 0.35, 0.05, 0], dauer: [110, 240], danach: { heiter: 3, niesel: 3, regen: 3, wind: 1 } },
    wind: { name: 'Windig', symbol: 'wind', werte: [0.5, 0, 0.85, 0, 0], dauer: [110, 220], danach: { heiter: 3, wolken: 3, regen: 1 } },
    niesel: { name: 'Nieselregen', symbol: 'regen', werte: [0.85, 0.3, 0.3, 0.2, 0], dauer: [90, 200], danach: { regen: 3, wolken: 3, nebel: 1 } },
    regen: { name: 'Regen', symbol: 'regen', werte: [0.95, 0.7, 0.5, 0.15, 0], dauer: [120, 260], danach: { niesel: 3, gewitter: 4, wolken: 2 } },
    gewitter: { name: 'Gewitter', symbol: 'gewitter', werte: [1, 1, 0.9, 0.1, 1], dauer: [110, 200], danach: { regen: 3, niesel: 3 } },
    nebel: { name: 'Nebel', symbol: 'nebel', werte: [0.5, 0, 0.1, 0.9, 0], dauer: [120, 240], danach: { heiter: 3, wolken: 2 } }
  };
  const ZEITEN = { morgen: 'morgens', tag: 'mittags', abend: 'abends', nacht: 'nachts' };
  const LAGEN = { klar: 'bei klarem Himmel', wolken: 'unter Wolken', regen: 'bei Regen', nebel: 'bei Nebel', gewitter: 'bei Gewitter' };
  // Lieblingszeit und Lieblingswetter. Gefangen werden kann jede Art immer, dann aber häufiger
  const MAG = {
    regenbogen: ['morgen', 'regen'], cutthroat: ['tag', 'klar'], bachsaibling: ['nacht', 'nebel'], aesche: ['abend', 'klar'],
    koenigslachs: ['abend', 'gewitter'], silberlachs: ['morgen', 'regen'], rotlachs: ['tag', 'wolken']
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), zwischen = (l, z) => l[0] + (l[1] - l[0]) * z();
  const ziel = art => Object.fromEntries(FELDER.map((f, i) => [f, ARTEN[art].werte[i]]));

  function laden(s, roh) {
    s.welt = { uhr: 9, art: 'heiter', rest: 200, blitz: 8, ist: ziel('heiter') };
    const w = roh && roh.welt; if (!w || !ARTEN[w.art]) return;
    if (Number.isFinite(w.uhr)) s.welt.uhr = clamp(w.uhr, 0, 23.99);
    s.welt.art = w.art; s.welt.rest = clamp(+w.rest || 0, 0, 600); s.welt.ist = ziel(w.art); if (ARTEN[w.naechst]) s.welt.naechst = w.naechst;
  }
  const zeitraum = s => { const h = s.welt.uhr; return h >= 5 && h < 10 ? 'morgen' : h >= 10 && h < 17 ? 'tag' : h >= 17 && h < 21.5 ? 'abend' : 'nacht'; };
  const lage = s => ({ heiter: 'klar', wind: 'wolken', niesel: 'regen' }[s.welt.art] || s.welt.art);
  function folge(s, zufall) {
    const l = Object.entries(ARTEN[s.welt.art].danach); if (s.welt.uhr >= 3 && s.welt.uhr < 8) l.push(['nebel', 3]);
    let x = zufall() * l.reduce((a, e) => a + e[1], 0); for (const [a, n] of l) if ((x -= n) <= 0) return a; return l[0][0];
  }
  // Meldet {wechsel: art} beim Umschwung und {blitz: 0..1, entfernung: Sekunden bis zum Donner}
  function zeit(s, sek, zufall) {
    const w = s.welt, e = {}; if (!(sek > 0)) return e;
    w.uhr = (w.uhr + sek / STUNDE) % 24; w.rest -= sek;
    if (w.rest <= 0) { const n = w.naechst || folge(s, zufall); if (n !== w.art) { e.wechsel = n; e.vorher = w.art; } w.art = n; w.naechst = null; w.rest = zwischen(ARTEN[n].dauer, zufall); }
    if (!w.naechst) w.naechst = folge(s, zufall); // steht vorher fest, die Wetterstation zeigt es an
    const z = ziel(w.art), k = 1 - Math.exp(-sek / 14); for (const f of FELDER) w.ist[f] += (z[f] - w.ist[f]) * k;
    if (w.ist.gewitter > 0.45 && (w.blitz -= sek) <= 0) { w.blitz = 5 + zufall() * 13; e.entfernung = zufall() ** 1.4 * 5; e.blitz = 1 - e.entfernung / 7; }
    return e;
  }
  const mag = (s, art) => { const m = MAG[art]; return m ? (m[0] === zeitraum(s) ? 1.8 : 1) * (m[1] === lage(s) ? 1.8 : 1) : 1; };
  const magText = art => `Beißt am liebsten ${ZEITEN[MAG[art][0]]} und ${LAGEN[MAG[art][1]]}`;
  // Wie beißfreudig alle Fische gerade sind: Dämmerung und Regen sind gut, pralle Mittagssonne etwas träge
  const beisslaune = s => ({ morgen: 1.15, tag: 1, abend: 1.2, nacht: 0.95 }[zeitraum(s)]) * ({ regen: 1.15, gewitter: 1.25, nebel: 1.1 }[lage(s)] || 1);
  const glueck = s => s.welt.art === 'gewitter' ? 1 : 0; // zusätzlich zur Shiny-Chance
  const uhrText = s => { const m = Math.floor(s.welt.uhr * 6) * 10; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
  const vorschau = s => s.welt.naechst ? { name: ARTEN[s.welt.naechst].name, symbol: 'ui:' + ARTEN[s.welt.naechst].symbol } : null;
  const symbol = s => { const a = ARTEN[s.welt.art].symbol, h = s.welt.uhr; return 'ui:' + (a === 'sonne' && (h >= 21 || h < 5.5) ? 'mond' : a); };
  root.WETTER = { ARTEN, STUNDE, laden, zeit, zeitraum, lage, mag, magText, beisslaune, glueck, uhrText, symbol, vorschau };
})(typeof globalThis !== 'undefined' ? globalThis : this);
