/* ausbau.js - Ausbau der Anglerhütte ohne Anzeige: Bauteile, Hüttenstufe, Räucherofen, Trophäenwand, Sperren im Laden.
 * Vor regeln.js laden (regeln.js fragt hier nach). Setzt globalThis.AUSBAU. Später entscheidet damit der Gastgeber.
 * Spielstand s.huette = {teile:[Kennung], ofen:[Fisch|null], wand:[Fisch|null]}; ein Fisch im Ofen hat garzeit in Sekunden */
(function (root) {
  'use strict';
  // stufe: so weit muss die Hütte sein, um das Teil zu bauen. braucht: erst dieses Teil
  const TEILE = [
    { id: 'ofen', stufe: 1, preis: 120, name: 'Räucherofen', text: 'Drei Haken zum Räuchern. Geräucherter Fisch bringt 60 % mehr Geld.' },
    { id: 'kuehl', stufe: 1, preis: 90, name: 'Eisschrank', text: 'Neun Fächer mehr in der Kühlbox.' },
    { id: 'wand', stufe: 1, preis: 150, name: 'Trophäenwand', text: 'Platz für drei Shinys. Jede ausgestellte Art bringt am Stand 3 % mehr Geld.' },
    { id: 'gewuerz', stufe: 2, preis: 300, name: 'Gewürzregal', text: 'Der grüne Bereich beim Kochen ist breiter, Boosts halten 25 % länger.' },
    { id: 'ofen2', stufe: 2, preis: 350, name: 'Zweite Räucherkammer', text: 'Sechs statt drei Haken im Räucherofen.', braucht: 'ofen' },
    { id: 'werkbank', stufe: 2, preis: 400, name: 'Werkbank', text: 'Gepflegte Ruten: +1 Gefühl im Drill.' },
    { id: 'wand2', stufe: 3, preis: 900, name: 'Große Trophäenwand', text: 'Sieben Plätze, einer für jede Fischart.', braucht: 'wand' },
    { id: 'markt', stufe: 3, preis: 1100, name: 'Marktstand mit Markise', text: '10 % mehr Geld für jeden verkauften Fisch.' },
    { id: 'wetter', stufe: 3, preis: 800, name: 'Wetterstation', text: 'Zeigt dir oben rechts, welches Wetter als Nächstes kommt.' },
    { id: 'edelrauch', stufe: 4, preis: 2500, name: 'Edelholz-Rauch', text: 'Räuchern geht schneller, und der Fisch bringt doppelt so viel wie roh.', braucht: 'ofen2' },
    { id: 'kamin', stufe: 4, preis: 3000, name: 'Kaminecke', text: 'Drei statt zwei Boosts gleichzeitig.' },
    { id: 'hecht', stufe: 4, preis: 5000, name: 'Goldener Hecht auf dem Dach', text: 'Bringt Glück: Shinys beißen anderthalbmal so oft.' }
  ];
  const MAX = 5, NAMEN = ['', 'Einfache Hütte', 'Gemütliche Hütte', 'Anglerhaus', 'Meisterhütte', 'Legendäre Hütte'];
  const ZEIT = 120, ZEIT_EDEL = 75, RAUCHWERT = [1, 1.6, 2], HOLZ = 'holzspaene';
  const hat = (s, id) => !!s.huette && s.huette.teile.includes(id);
  const von = stufe => TEILE.filter(t => t.stufe === stufe);
  function stufe(s) { let n = 1; while (n < MAX && von(n).every(t => hat(s, t.id))) n++; return n; }

  // Ab welcher Hüttenstufe liefert der Krämerladen das?
  const EINZELN = { 'zutat:honig': 2, 'rute:spinn': 2, 'rute:lachs': 3, 'schnur:stark': 2, 'koeder:lachsei': 2 };
  const ab = w => EINZELN[w.key] || (w.stufe === undefined ? 1 : w.preis >= 5000 && w.key !== 'skin:drache' ? 5 : w.stufe + 1);

  // null: geht (noch) nicht, sonst {teil, stufe: neue Hüttenstufe oder 0}
  function grund(s, t) {
    if (hat(s, t.id)) return 'Schon gebaut'; if (t.stufe > stufe(s)) return `Ab Hüttenstufe ${t.stufe}`;
    if (t.braucht && !hat(s, t.braucht)) return `Erst ${TEILE.find(x => x.id === t.braucht).name} bauen`;
    return t.preis > s.geld ? 'Zu wenig Geld' : '';
  }
  function bauen(s, id) {
    const t = TEILE.find(x => x.id === id); if (!t || grund(s, t)) return null;
    const vorher = stufe(s); s.geld -= t.preis; s.huette.teile.push(id); passeAn(s);
    const n = stufe(s); return { teil: t, stufe: n > vorher ? n : 0 };
  }
  const haken = s => hat(s, 'ofen2') ? 6 : hat(s, 'ofen') ? 3 : 0, plaetze = s => hat(s, 'wand2') ? 7 : hat(s, 'wand') ? 3 : 0;
  // Fächer an den Ausbau anpassen, Inhalt bleibt
  function passeAn(s) { const n = 27 + (hat(s, 'kuehl') ? 9 : 0); while (s.kuehlbox.length < n) s.kuehlbox.push(null); while (s.huette.ofen.length < haken(s)) s.huette.ofen.push(null); while (s.huette.wand.length < plaetze(s)) s.huette.wand.push(null); }

  /* ---------- Räuchern ---------- */
  const raeucherbar = i => !!i && i.typ === 'fisch' && !i.shiny && !i.rauch && !i.promi;
  const dauer = s => hat(s, 'edelrauch') ? ZEIT_EDEL : ZEIT;
  // Hängt den Fisch auf, wenn ein Haken frei ist und Späne da sind. lager: wo nach Spänen gesucht wird
  function aufhaengen(s, fisch, lager) {
    const p = s.huette.ofen.indexOf(null); if (p < 0) return 'voll'; if (!raeucherbar(fisch)) return 'fisch';
    for (const l of lager) { const k = l.findIndex(i => i && i.typ === 'zutat' && i.id === HOLZ); if (k < 0) continue;
      l[k] = l[k].zahl > 1 ? { ...l[k], zahl: l[k].zahl - 1 } : null; s.huette.ofen[p] = { ...fisch, garzeit: dauer(s) }; return ''; }
    return 'holz';
  }
  // Liefert, wie viele Fische gerade fertig geworden sind
  function zeit(s, sek) {
    let n = 0; const edel = hat(s, 'edelrauch');
    for (const f of s.huette.ofen) if (f && f.garzeit > 0 && (f.garzeit -= sek) <= 0) { delete f.garzeit; f.rauch = edel ? 2 : 1; n++; }
    return n;
  }
  const raucht = s => s.huette.ofen.some(f => f && f.garzeit > 0);
  const rauchWert = f => RAUCHWERT[f.rauch] || 1;

  /* ---------- Trophäen und Wirkung auf die Werte ---------- */
  const trophaeFaehig = i => !!i && i.typ === 'fisch' && !!i.shiny;
  const ruhm = s => new Set((s.huette ? s.huette.wand : []).filter(Boolean).map(f => f.art)).size * 0.03;
  function wirkung(s, w) {
    if (hat(s, 'werkbank')) w.gefuehl += 1; if (hat(s, 'hecht')) w.glueck += 0.5;
    w.frisch += ruhm(s) + (hat(s, 'markt') ? 0.1 : 0);
  }
  const boosts = s => hat(s, 'kamin') ? 3 : 2, boostDauer = s => hat(s, 'gewuerz') ? 1.25 : 1;

  function laden(s, roh, gueltig) {
    s.huette = { teile: [], ofen: [], wand: [] }; const h = roh && roh.huette; if (!h) return;
    for (const t of TEILE) if (Array.isArray(h.teile) && h.teile.includes(t.id)) s.huette.teile.push(t.id);
    passeAn(s);
    const o = s.huette; o.ofen = o.ofen.map((_, i) => { const f = (h.ofen || [])[i]; return gueltig(f) && f.typ === 'fisch' ? f : null; });
    o.wand = o.wand.map((_, i) => { const f = (h.wand || [])[i]; return gueltig(f) && trophaeFaehig(f) ? f : null; });
  }
  root.AUSBAU = { TEILE, MAX, NAMEN, hat, von, stufe, ab, grund, bauen, haken, plaetze, raeucherbar, dauer, aufhaengen, zeit, raucht, rauchWert, trophaeFaehig, ruhm, wirkung, boosts, boostDauer, laden };
})(typeof globalThis !== 'undefined' ? globalThis : this);
