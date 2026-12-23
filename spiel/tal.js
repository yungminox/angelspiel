/* tal.js - Besonderes im Tal ohne Anzeige: die sieben Talberühmtheiten mit Hinweisen, Strandgut nach Unwettern, springende Fische.
 * Nach regeln.js, wetter.js und auftraege.js laden. Setzt globalThis.TAL. Später entscheidet damit der Gastgeber.
 * Spielstand s.tal = {promis:{id:{hinweise,zahl,cm,kg,pech}}, gut:[{id,art,x,z}], gutRest, funde:[Art], nr} */
(function (root) {
  'use strict';
  const R = root.REGELN, W = root.WETTER, A = root.AUFTRAEGE;
  const PROMIS = [
    { id: 'berta', name: 'Bunte Berta', art: 'regenbogen', ort: 'see', zeit: 'morgen', wetter: ['wolken', 'regen'], geld: 120, text: 'Hält sich für den schönsten Fisch im Tal. Zu Recht.' },
    { id: 'rudi', name: 'Roter Rudi', art: 'cutthroat', ort: 'abfluss', zeit: 'tag', wetter: ['klar'], geld: 120, text: 'Streitet sich mit jedem, sogar mit Steinen.' },
    { id: 'mathilde', name: 'Moos-Mathilde', art: 'bachsaibling', ort: 'still', zeit: 'nacht', wetter: ['nebel', 'wolken'], geld: 180, text: 'So alt, dass auf ihr schon Pilze wachsen.' },
    { id: 'siggi', name: 'Segel-Siggi', art: 'aesche', ort: 'schnell', zeit: 'abend', wetter: ['klar'], geld: 200, text: 'Segelt mit seiner Flosse gegen jede Strömung.' },
    { id: 'bernd', name: 'Blitz-Bernd', art: 'silberlachs', ort: 'fluss', zeit: 'morgen', wetter: ['regen', 'gewitter'], geld: 300, text: 'Wurde dreimal vom Blitz getroffen und fand es gut.' },
    { id: 'frieda', name: 'Feuer-Frieda', art: 'rotlachs', ort: 'wasserfall', zeit: 'abend', wetter: ['wolken'], geld: 300, text: 'Springt den Wasserfall hoch, nur um wieder herunterzurutschen.' },
    { id: 'erwin', name: 'Einauge Erwin', art: 'koenigslachs', ort: 'tief', zeit: 'nacht', wetter: ['regen', 'gewitter'], geld: 500, text: 'Hat mehr Haken gesammelt als mancher Angler.' }
  ];
  const ORT = { wasserfall: 'am Wasserfall', see: 'im Bergsee', abfluss: 'am Seeabfluss', schnell: 'in der Silberrinne', still: 'im Schilfarm', tief: 'im Schattenarm', fluss: 'im Fluss' };
  const ZEIT = { morgen: 'morgens', tag: 'mittags', abend: 'abends', nacht: 'nachts' }, WETTER = { klar: 'klarem Himmel', wolken: 'Wolken', regen: 'Regen', nebel: 'Nebel', gewitter: 'Gewitter' };
  const HINWEISE = 3, ALLE_SIEBEN = 2000, GUT_DAUER = 300;
  // Strandgut: kunde = gehört diesem Kunden, geld = Finderlohn
  const GUT = {
    flasche: { name: 'Flaschenpost' }, kiste: { name: 'Kleine Schatzkiste' }, dose: { name: 'Köderdose' }, stiefel: { name: 'Alter Stiefel' },
    loeffel: { name: 'Oma Hildes Kochlöffel', kunde: 'hilde', geld: 60 }, kelle: { name: 'Wirt Brunos Schöpfkelle', kunde: 'bruno', geld: 60 }, pfeife: { name: 'Kapitän Jansens Pfeife', kunde: 'jansen', geld: 100 },
    messer: { name: 'Köchin Amiras Gewürzdose', kunde: 'amira', geld: 140 }, lupe: { name: 'Professorin Lindes Lupe', kunde: 'linde', geld: 180 }, monokel: { name: 'Graf von Perlmutts Monokel', kunde: 'graf', geld: 300 }
  };
  const promi = id => PROMIS.find(p => p.id === id), stand = (s, id) => s.tal.promis[id] || (s.tal.promis[id] = { hinweise: 0, zahl: 0, cm: 0, kg: 0, pech: 0 });

  /* ---------- Talberühmtheiten ---------- */
  const da = (s, zone) => PROMIS.find(p => p.ort === zone && p.zeit === W.zeitraum(s) && p.wetter.includes(W.lage(s)));
  // Beißt jetzt eine Berühmtheit? Mit jedem Versuch am richtigen Ort steigt die Chance
  function beisst(s, zone, zufall) {
    const p = da(s, zone); if (!p) return null; const q = stand(s, p.id);
    if (zufall() >= (q.zahl ? 0.05 : 0.18 + 0.12 * q.pech)) { q.pech++; return null; }
    const f = R.FISCHE[p.art], cm = Math.round(f.cm[1] * (1.12 + zufall() * 0.1));
    return { typ: 'fisch', art: p.art, cm, kg: Math.round(f.form * 1.08 * cm ** 3 / 1000) / 100, shiny: false, promi: p.id };
  }
  // Gefangen: Er schwimmt danach zurück. Beim ersten Mal gibt es Geld, für alle sieben noch einmal
  function gefangen(s, f) {
    const p = promi(f.promi), q = stand(s, p.id), erst = !q.zahl; q.zahl++; q.pech = 0; q.hinweise = HINWEISE; q.cm = Math.max(q.cm, f.cm); q.kg = Math.max(q.kg, f.kg);
    const alle = erst && PROMIS.every(x => stand(s, x.id).zahl), geld = erst ? p.geld + (alle ? ALLE_SIEBEN : 0) : 0; s.geld += geld; return { erst, alle, geld, promi: p };
  }
  const satz = (p, n) => [`${p.name} lebt ${ORT[p.ort]}`, `${p.name} beißt nur ${ZEIT[p.zeit]}`, `${p.name} kommt nur bei ${p.wetter.map(w => WETTER[w]).join(' oder ')}`][n];
  const bekannt = (s, p) => [`Ort: ${ORT[p.ort]}`, `Zeit: ${ZEIT[p.zeit]}`, `Wetter: ${p.wetter.map(w => WETTER[w]).join(' oder ')}`].map((t, i) => i < stand(s, p.id).hinweise ? t : t.split(':')[0] + ': ?');
  // Verrät etwas Neues; angefangene Spuren zuerst. null: Es gibt nichts mehr zu verraten
  function hinweis(s, zufall) {
    const offen = PROMIS.filter(p => { const q = stand(s, p.id); return !q.zahl && q.hinweise < HINWEISE; }); if (!offen.length) return null;
    const an = offen.filter(p => stand(s, p.id).hinweise), l = an.length ? an : offen.slice(0, 3), p = l[Math.floor(zufall() * l.length)], q = stand(s, p.id);
    return { promi: p, text: satz(p, q.hinweise++) + '.' };
  }

  /* ---------- Strandgut ---------- */
  // Nach dem Wetterwechsel: Welche Stücke treiben an? Leere Liste: keine
  function strandgut(s, vorher, jetzt, zufall) {
    const n = vorher === 'gewitter' ? 5 : vorher === 'regen' && jetzt !== 'gewitter' && zufall() < 0.4 ? 2 : 0; if (!n) return [];
    const kunden = Object.keys(GUT).filter(g => GUT[g].kunde && !s.tal.funde.includes(g) && !s.tal.zurueck.includes(g) && A.kommt(s, A.kunde(GUT[g].kunde))), l = ['flasche'];
    if (kunden.length) l.push(kunden[Math.floor(zufall() * kunden.length)]);
    while (l.length < n) l.push(['kiste', 'kiste', 'dose', 'dose', 'stiefel'][Math.floor(zufall() * 5)]);
    return l.slice(0, n);
  }
  function anschwemmen(s, arten, plaetze) { s.tal.gut = plaetze.slice(0, arten.length).map((p, i) => ({ id: ++s.tal.nr, art: arten[i], x: p.x, z: p.z })); s.tal.gutRest = GUT_DAUER; }
  // true: Das übrige Strandgut ist gerade abgetrieben
  function zeit(s, sek) { if (!s.tal.gut.length || (s.tal.gutRest -= sek) > 0) return false; s.tal.gut = []; return true; }
  function bergen(s, id, zufall) {
    const k = s.tal.gut.findIndex(g => g.id === id); if (k < 0) return null; const { art } = s.tal.gut.splice(k, 1)[0], g = GUT[art], e = { art, name: g.name };
    if (g.kunde) { s.tal.funde.push(art); e.text = 'Bring das Stück am Fischstand unter „Kundschaft“ zurück. Es gibt Finderlohn.'; }
    else if (art === 'flasche') { const h = hinweis(s, zufall); if (h) { e.text = `Darin steckt ein Zettel: „${h.text}“`; e.hinweis = true; } else { s.geld += 40; e.text = 'Darin steckt ein nasser Geldschein: 40 $.'; } }
    else if (art === 'kiste') { const n = Math.round((25 + zufall() * 45) * (root.AUSBAU ? root.AUSBAU.stufe(s) : 1)); s.geld += n; e.text = `Voller alter Münzen: ${n} $.`; }
    else if (art === 'dose') { const l = R.KOEDER.filter(x => x.preis), x = l[Math.floor(zufall() * l.length)], n = 5 + Math.floor(zufall() * 6); s.koeder[x.id] = (s.koeder[x.id] || 0) + n; e.text = `Noch gut verschlossen: ${n}x ${x.name}.`; }
    else { s.geld += 1; e.text = 'Er riecht. Im Schuh klemmt immerhin 1 $.'; }
    return e;
  }
  const fundVon = (s, kunde) => s.tal.funde.find(g => GUT[g].kunde === kunde);
  function zurueck(s, kunde, zufall) {
    const g = fundVon(s, kunde); if (!g) return null; s.tal.funde.splice(s.tal.funde.indexOf(g), 1); s.tal.zurueck.push(g); s.geld += GUT[g].geld;
    return { name: GUT[g].name, geld: GUT[g].geld, hinweis: hinweis(s, zufall) };
  }
  const sprungPause = zufall => 25 + zufall() * 35;

  function laden(s, roh) {
    s.tal = { promis: {}, gut: [], gutRest: 0, funde: [], zurueck: [], nr: 0 }; const t = roh && roh.tal; if (!t) return;
    const n = (v, max) => Math.max(0, Math.min(max, +v || 0));
    for (const p of PROMIS) { const q = (t.promis || {})[p.id]; if (q) s.tal.promis[p.id] = { hinweise: Math.floor(n(q.hinweise, HINWEISE)), zahl: Math.floor(n(q.zahl, 1e6)), cm: n(q.cm, 500), kg: n(q.kg, 500), pech: Math.floor(n(q.pech, 99)) }; }
    for (const k of ['funde', 'zurueck']) if (Array.isArray(t[k])) s.tal[k] = [...new Set(t[k])].filter(g => GUT[g] && GUT[g].kunde);
    s.tal.nr = Math.floor(n(t.nr, 1e9)); s.tal.gutRest = n(t.gutRest, GUT_DAUER);
    if (Array.isArray(t.gut) && s.tal.gutRest) s.tal.gut = t.gut.filter(g => g && GUT[g.art] && Number.isFinite(g.x) && Number.isFinite(g.z) && Number.isInteger(g.id)).slice(0, 6);
  }
  root.TAL = { PROMIS, GUT, HINWEISE, promi, stand, da, beisst, gefangen, bekannt, hinweis, strandgut, anschwemmen, zeit, bergen, fundVon, zurueck, sprungPause, laden };
})(typeof globalThis !== 'undefined' ? globalThis : this);
