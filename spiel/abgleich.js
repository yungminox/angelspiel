/* abgleich.js - Koop ohne Anzeige: gemeinsamer Spielstand, Unterschiede, Aufträge der Gäste. Setzt globalThis.ABGLEICH.
 * Nach ausbau.js, regeln.js, wetter.js, auftraege.js und tal.js laden. Vertrag: KOOP.md.
 *
 * Unterschiede (ops) sind kleine Listen: ['geld',von,nach] ['teil',id] ['kuehlbox'|'wagen'|'ofen'|'wand',platz,von,nach] ['kunde',id,von,nach]
 *   ['auftrag',kunde,von,nach] ['gut',id,Stück|null] ['fund'|'zurueck',art,true|false] ['bestellung',von,nach] ['nr',n]
 *   Uhren: ['welt',{}] ['naechster',s] ['gutRest',s] ['rest',s] ['gar',platz,s]
 *
 * So arbeitet der Gast: Er führt ein Tagebuch aus Schritten (gemeinsame Änderung + persönlicher Teil davor und danach).
 * Bestätigtes wandert in den Grundstand, alles andere wird nach jeder Nachricht neu darauf gerechnet. Fällt ein Schritt aus
 * (abgelehnt, oder jemand war schneller), werden die übrigen ohne ihn noch einmal gerechnet: Ein inzwischen gefangener Fisch, Hunger
 * und Fangbuch bleiben. Was auf dem ausgefallenen Schritt aufbaut (den nie bekommenen Fisch essen oder verkaufen), fällt mit aus,
 * weil der Gegenstand fehlt. Ist nirgends Platz für etwas, geht es verloren; verdoppelt wird nie.
 *
 * Verbindungsabbruch: Ein Auftrag behält seine nr und wird wörtlich wiederholt. Der Gastgeber merkt sich je Gast (wer) die letzte nr mit
 * Antwort und führt keine nr zweimal aus. Die Einbindung muss nur:
 *   Gastgeber, bei {t:'welt?', wer} von einem Gast:  sende({t:'welt', weltId, ...gastgeber.beitritt(von, wer)}, von)
 *   Gast, bei {t:'welt', ...}:                       gast.empfange(m)   (dasselbe wie gast.neuerStand(m))
 * Nach einer Welt fragt der Gast selbst: am Anfang, wenn stand.nr oder uhren.nr nicht passt (auch nach einem Neustart des Gastgebers) und wenn 5 s lang keine Antwort kommt.
 * Fenster neu gestartet: gast.sichern() liefert den persönlichen Teil samt Tagebuch zum Speichern, makeGast({gesichert}) macht damit weiter.
 * speichere() wird vor jedem Senden gerufen und muss sofort schreiben, sonst kann ein Absturz etwas verdoppeln. */
(function (root) {
  'use strict';
  const R = root.REGELN, H = root.AUSBAU, W = root.WETTER, A = root.AUFTRAEGE, T = root.TAL;
  const GEMEINSAM = ['geld', 'huette', 'kuehlbox', 'kunden', 'auftraege', 'naechster', 'bestellung', 'wagen', 'welt', 'tal.gut', 'tal.gutRest', 'tal.nr', 'tal.funde', 'tal.zurueck'];
  const OBEN = new Set(GEMEINSAM.filter(k => !k.includes('.')));
  const MAX_OPS = 400, MAX_GELD = 1e12, MAX_BETRAG = 1e7, TAKT = 0.15, UHREN = 1, GEDULD = 5, MAX_GAESTE = 64;
  const WELTFELDER = ['wolken', 'regen', 'wind', 'nebel', 'gewitter'];

  /* ---------- Kleine Helfer ---------- */
  const hat = (o, k) => Object.prototype.hasOwnProperty.call(o, k), objekt = o => !!o && typeof o === 'object' && !Array.isArray(o);
  const zahl = (v, a, b) => typeof v === 'number' && v >= a && v <= b, ganz = (v, a, b) => zahl(v, a, b) && Number.isInteger(v);
  function kopie(o) {
    if (!o || typeof o !== 'object') return o; if (Array.isArray(o)) return o.map(kopie);
    const r = {}; for (const k of Object.keys(o)) if (k !== '__proto__') r[k] = kopie(o[k]); return r;
  }
  const leer = n => Array(n).fill(null), gleichJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const KATALOG = new Map(R.KATALOG.map(w => [w.key, w])), TEIL = new Map(H.TEILE.map(t => [t.id, t])), WAGEN = Math.ceil(R.KATALOG.length / 9) * 9;

  // Ein Gegenstand in Reinform oder undefined, wenn etwas daran nicht stimmt. Neue Felder an Gegenständen hier eintragen
  function gegenstand(i) {
    if (!objekt(i)) return undefined;
    if (i.typ === 'fisch') {
      if (typeof i.art !== 'string' || !hat(R.FISCHE, i.art) || !zahl(i.cm, 1, 500) || !zahl(i.kg, 0.001, 500)) return undefined;
      const f = { typ: 'fisch', art: i.art, cm: i.cm, kg: i.kg, shiny: i.shiny === true };
      if (i.promi !== undefined) { if (!T.promi(i.promi)) return undefined; f.promi = i.promi; }
      if (i.rauch !== undefined && i.rauch !== 0) { if (i.rauch !== 1 && i.rauch !== 2) return undefined; f.rauch = i.rauch; }
      if (i.garzeit !== undefined) { if (!zahl(i.garzeit, 1e-9, 1000) || f.rauch) return undefined; f.garzeit = i.garzeit; }
      return f;
    }
    if (i.typ === 'gericht') return ['perfekt', 'gut', 'angebrannt'].includes(i.guete) && R.gueltig(i) ? { typ: 'gericht', id: i.id, guete: i.guete } : undefined;
    if (i.typ === 'zutat') return R.gueltig(i) ? { typ: 'zutat', id: i.id, zahl: i.zahl } : undefined;
    if (i.typ === 'ware') return ganz(i.zahl, 1, 5) && KATALOG.has(i.kat + ':' + i.id) && typeof i.id === 'string' && R.gueltig(i) ? { typ: 'ware', kat: i.kat, id: i.id, zahl: i.zahl } : undefined;
    return undefined;
  }
  // Vergleichstext; die garzeit ist eine Uhr und zählt nicht, wohl aber, dass der Fisch noch gart
  const text = i => !i ? '' : i.typ === 'fisch' ? `f|${i.art}|${i.cm}|${i.kg}|${i.shiny ? 1 : 0}|${i.promi || ''}|${i.rauch || 0}|${i.garzeit > 0 ? 1 : 0}` : i.typ === 'gericht' ? `g|${i.id}|${i.guete}` : `${i.typ}|${i.kat || ''}|${i.id}|${i.zahl}`;
  const gleich = (a, b) => a === b || text(a) === text(b);

  const KUNDE0 = { stufe: 1, punkte: 0, erledigt: 0 }, kundeText = k => { k = k || KUNDE0; return k.stufe + '|' + k.punkte + '|' + k.erledigt; };
  function kundeRein(k) { return objekt(k) && ganz(k.stufe, 1, A.MAX_STUFE) && ganz(k.punkte, 0, 99) && ganz(k.erledigt, 0, 1e6) ? { stufe: k.stufe, punkte: k.punkte, erledigt: k.erledigt } : null; }
  function auftragRein(a) {
    if (!objekt(a) || typeof a.kunde !== 'string' || !A.kunde(a.kunde) || !Array.isArray(a.posten) || !a.posten.length || a.posten.length > 9 || !ganz(a.lohn, 0, 1e6) || !ganz(a.wert, 0, 1e7) || !ganz(a.spruch, 0, 9)) return null;
    const posten = []; for (const p of a.posten) {
      if (!objekt(p) || !ganz(p.zahl, 1, 20) || !ganz(p.da, 0, p.zahl) || !zahl(p.abKg, 0, 500) || typeof p.shiny !== 'boolean' || !(p.art === null ? p.shiny : typeof p.art === 'string' && hat(R.FISCHE, p.art))) return null;
      posten.push({ art: p.art, zahl: p.zahl, abKg: p.abKg, shiny: p.shiny, da: p.da });
    }
    return { kunde: a.kunde, posten, lohn: a.lohn, wert: a.wert, spruch: a.spruch };
  }
  const wunsch = a => a ? a.lohn + '|' + a.spruch + '|' + a.posten.map(p => `${p.art},${p.zahl},${p.abKg},${p.shiny ? 1 : 0}`).join(';') : '', auftragText = a => a ? wunsch(a) + '#' + a.wert + '|' + a.posten.map(p => p.da).join() : '';
  // Derselbe Auftrag, nur weiter: gleiche Wünsche, nichts wieder weggenommen
  const weiter = (a, b) => wunsch(a) === wunsch(b) && b.wert >= a.wert && b.posten.every((p, i) => p.da >= a.posten[i].da);
  function bestellungRein(b) {
    if (!objekt(b) || !objekt(b.waren) || typeof b.da !== 'boolean' || !zahl(b.rest, 0, 1000)) return null;
    const waren = {}, l = Object.keys(b.waren); if (!l.length || l.length > KATALOG.size) return null;
    for (const k of l) { const w = KATALOG.get(k); if (!w || !ganz(b.waren[k], 1, w.max)) return null; waren[k] = b.waren[k]; }
    return { waren, rest: b.rest, da: b.da };
  }
  const bestellText = b => b ? (b.da ? 'da|' : 'weg|') + Object.keys(b.waren).sort().map(k => k + '=' + b.waren[k]).join() : '';
  const gutRein = (g, id) => objekt(g) && g.id === id && typeof g.art === 'string' && hat(T.GUT, g.art) && zahl(g.x, -1e5, 1e5) && zahl(g.z, -1e5, 1e5) ? { id, art: g.art, x: g.x, z: g.z } : null;
  function weltRein(w) {
    if (!objekt(w) || !zahl(w.uhr, 0, 24) || typeof w.art !== 'string' || !hat(W.ARTEN, w.art) || !zahl(w.rest, -1e4, 1e4) || !objekt(w.ist)) return null;
    const ist = {}; for (const f of WELTFELDER) { if (!zahl(w.ist[f], -0.01, 1.01)) return null; ist[f] = w.ist[f]; }
    return { uhr: w.uhr, art: w.art, rest: w.rest, blitz: zahl(w.blitz, -1e4, 1e4) ? w.blitz : 8, ist, naechst: typeof w.naechst === 'string' && hat(W.ARTEN, w.naechst) ? w.naechst : null };
  }

  /* ---------- Gemeinsamer und persönlicher Teil ---------- */
  const FAECHER = { kuehlbox: g => g.kuehlbox, wagen: g => g.wagen, ofen: g => g.huette.ofen, wand: g => g.huette.wand };
  const laengen = g => ({ kuehlbox: R.PLAETZE + (H.hat(g, 'kuehl') ? 9 : 0), wagen: WAGEN, ofen: H.haken(g), wand: H.plaetze(g) });
  // Ausbauten bringen Fächer. Belegte Fächer verschwinden nie
  function passeAn(g) { const n = laengen(g); for (const k in FAECHER) { const l = FAECHER[k](g); while (l.length < n[k]) l.push(null); while (l.length > n[k] && !l[l.length - 1]) l.pop(); } }
  const leererStand = () => ({ geld: 0, huette: { teile: [], ofen: [], wand: [] }, kuehlbox: leer(R.PLAETZE), kunden: {}, auftraege: [], naechster: 0, bestellung: null, wagen: leer(WAGEN), welt: { uhr: 9, art: 'heiter', rest: 200, blitz: 8, ist: Object.fromEntries(WELTFELDER.map((f, i) => [f, W.ARTEN.heiter.werte[i]])), naechst: null }, tal: { gut: [], gutRest: 0, nr: 0, funde: [], zurueck: [] } });
  function gemeinsam(s) {
    const kunden = {}; for (const k of A.KUNDEN) if (kundeText(s.kunden[k.id]) !== kundeText()) kunden[k.id] = kopie(s.kunden[k.id]);
    return { geld: s.geld, huette: { teile: H.TEILE.filter(t => s.huette.teile.includes(t.id)).map(t => t.id), ofen: kopie(s.huette.ofen), wand: kopie(s.huette.wand) }, kuehlbox: kopie(s.kuehlbox), kunden, auftraege: kopie(s.auftraege), naechster: s.naechster, bestellung: kopie(s.bestellung), wagen: kopie(s.wagen), welt: kopie(s.welt),
      tal: { gut: kopie(s.tal.gut), gutRest: s.tal.gutRest, nr: s.tal.nr, funde: s.tal.funde.slice(), zurueck: s.tal.zurueck.slice() } };
  }
  function persoenlich(s) { const p = {}; for (const k of Object.keys(s)) if (!OBEN.has(k) && k !== 'tal') p[k] = kopie(s[k]); p.tal = { promis: kopie(s.tal.promis) }; return p; }
  const fuelle = (l, neu) => { l.length = neu.length; for (let i = 0; i < neu.length; i++) l[i] = neu[i]; };
  function angleichen(o, neu) { for (const k of Object.keys(o)) if (!hat(neu, k)) delete o[k]; for (const k of Object.keys(neu)) { const a = o[k], b = neu[k]; if (objekt(a) && objekt(b)) angleichen(a, b); else if (Array.isArray(a) && Array.isArray(b)) fuelle(a, kopie(b)); else o[k] = kopie(b); } }
  // Schreibt den persönlichen Teil p in s, in place. Felder, die p nicht kennt, bleiben
  function persoenlichEinsetzen(s, p) {
    for (const k of Object.keys(p)) {
      if (OBEN.has(k) || k === '__proto__') continue;
      if (k === 'tal') { if (objekt(p.tal) && objekt(p.tal.promis)) angleichen(s.tal.promis, p.tal.promis); continue; }
      const a = s[k], b = p[k]; if (Array.isArray(a) && Array.isArray(b)) fuelle(a, kopie(b)); else if (objekt(a) && objekt(b)) angleichen(a, b); else if (!Array.isArray(a) && !objekt(a) || b === null && k !== 'rucksack') s[k] = kopie(b);
    }
  }
  // Nur die Uhren. Der Fisch am Haken muss derselbe sein
  function uhrenSetzen(s, g) {
    if (s.welt) angleichen(s.welt, g.welt); else s.welt = kopie(g.welt); s.naechster = g.naechster; s.tal.gutRest = g.tal.gutRest;
    if (s.bestellung && g.bestellung && bestellText(s.bestellung) === bestellText(g.bestellung)) s.bestellung.rest = g.bestellung.rest;
    g.huette.ofen.forEach((f, p) => { const x = s.huette.ofen[p]; if (f && f.garzeit > 0 && x && x !== f && gleich(x, f)) x.garzeit = f.garzeit; });
  }
  // Schreibt den gemeinsamen Teil g in s. Vorhandene Listen und unveränderte Einträge bleiben dieselben Objekte
  function einsetzen(s, g, { uhren = true } = {}) {
    s.geld = g.geld; if (s.huette.teile.length !== g.huette.teile.length || !g.huette.teile.every(t => s.huette.teile.includes(t))) fuelle(s.huette.teile, g.huette.teile);
    for (const k in FAECHER) { const l = FAECHER[k](s), n = FAECHER[k](g); fuelle(l, n.map((i, p) => l[p] && gleich(l[p], i) ? l[p] : kopie(i))); }
    for (const k of Object.keys(s.kunden)) if (!hat(g.kunden, k)) delete s.kunden[k];
    for (const k of Object.keys(g.kunden)) if (s.kunden[k]) Object.assign(s.kunden[k], g.kunden[k]); else s.kunden[k] = kopie(g.kunden[k]);
    fuelle(s.auftraege, g.auftraege.map(a => { const x = s.auftraege.find(q => q.kunde === a.kunde && wunsch(q) === wunsch(a)); if (!x) return kopie(a); x.wert = a.wert; a.posten.forEach((p, i) => { x.posten[i].da = p.da; }); return x; }));
    if (bestellText(s.bestellung) !== bestellText(g.bestellung)) s.bestellung = kopie(g.bestellung);
    fuelle(s.tal.gut, g.tal.gut.map(e => s.tal.gut.find(q => q.id === e.id && gleichJson(q, e)) || kopie(e)));
    for (const k of ['funde', 'zurueck']) fuelle(s.tal[k], g.tal[k]); s.tal.nr = g.tal.nr;
    if (uhren) uhrenSetzen(s, g);
  }

  /* ---------- Unterschiede ---------- */
  function uhrOps(g) {
    const o = [['welt', kopie(g.welt)], ['naechster', g.naechster], ['gutRest', g.tal.gutRest]]; if (g.bestellung) o.push(['rest', g.bestellung.rest]);
    g.huette.ofen.forEach((f, p) => { if (f && f.garzeit > 0) o.push(['gar', p, f.garzeit]); }); return o;
  }
  // alt und neu: Ergebnis von gemeinsam() oder ein ganzer Spielstand
  function unterschied(alt, neu, { uhren = false } = {}) {
    const o = [], weg = [], a = alt.huette.teile, n = neu.huette.teile;
    if (alt.geld !== neu.geld) o.push(['geld', alt.geld, neu.geld]);
    for (const t of n) if (!a.includes(t)) o.push(['teil', t]); for (const t of a) if (!n.includes(t)) weg.push(['teilweg', t]);
    for (const k in FAECHER) { const x = FAECHER[k](alt), y = FAECHER[k](neu), l = Math.max(x.length, y.length); for (let p = 0; p < l; p++) { const i = x[p] || null, j = y[p] || null; if (!gleich(i, j)) o.push([k, p, kopie(i), kopie(j)]); } }
    for (const k of A.KUNDEN) { const x = alt.kunden[k.id], y = neu.kunden[k.id]; if (kundeText(x) !== kundeText(y)) o.push(['kunde', k.id, kopie(x || KUNDE0), kopie(y || KUNDE0)]); }
    const von = q => alt.auftraege.find(x => x.kunde === q) || null; // erst was wegfällt, dann in der neuen Reihenfolge
    for (const x of alt.auftraege) if (!neu.auftraege.some(y => y.kunde === x.kunde)) o.push(['auftrag', x.kunde, kopie(x), null]);
    for (const y of neu.auftraege) if (auftragText(von(y.kunde)) !== auftragText(y)) o.push(['auftrag', y.kunde, kopie(von(y.kunde)), kopie(y)]);
    if (bestellText(alt.bestellung) !== bestellText(neu.bestellung)) o.push(['bestellung', kopie(alt.bestellung), kopie(neu.bestellung)]);
    const g = alt.tal, h = neu.tal;
    for (const x of g.gut) if (!h.gut.some(y => y.id === x.id)) o.push(['gut', x.id, null]);
    for (const y of h.gut) { const x = g.gut.find(q => q.id === y.id); if (!x || x.art !== y.art || x.x !== y.x || x.z !== y.z) o.push(['gut', y.id, kopie(y)]); }
    for (const k of ['funde', 'zurueck']) { const w = k === 'funde' ? 'fund' : k; for (const x of g[k]) if (!h[k].includes(x)) o.push([w, x, false]); for (const y of h[k]) if (!g[k].includes(y)) o.push([w, y, true]); }
    if (g.nr !== h.nr) o.push(['nr', h.nr]);
    o.push(...weg); if (uhren) o.push(...uhrOps(neu)); return o;
  }

  // Führt eine Änderung an g aus. '' oder Grund; bei einem Grund ist g unverändert. merk: was derselbe Auftrag schon getan hat
  function eine(g, op, streng, merk) {
    if (!Array.isArray(op) || op.length > 5 || typeof op[0] !== 'string') return 'Unlesbar'; const [was, x, y, z] = op, falsch = 'Ungültig: ' + was.slice(0, 20);
    if (hat(FAECHER, was)) {
      const l = FAECHER[was](g), von = y === null ? null : gegenstand(y), nach = z === null ? null : gegenstand(z);
      if (!ganz(x, 0, l.length - 1) || von === undefined || nach === undefined) return falsch;
      if (nach && (was === 'wand' && !H.trophaeFaehig(nach) || was === 'ofen' && nach.typ !== 'fisch' || was !== 'wagen' && nach.typ === 'ware' || was !== 'ofen' && nach.garzeit)) return 'Das gehört dort nicht hin';
      if (streng) {
        if (!gleich(l[x], von)) return 'Jemand war schneller';
        if (nach && was === 'ofen') { const { garzeit, ...roh } = nach; if (von || !garzeit || !H.raeucherbar(roh)) return 'Hier kommen nur rohe Fische hinein'; nach.garzeit = H.dauer(g); }
        if (was === 'ofen' && !nach && von && von.garzeit) return 'Der Fisch räuchert noch';
        if (was === 'wagen' && nach && (nach.typ !== 'zutat' || !g.bestellung || !g.bestellung.da || von && von.typ === 'ware')) return 'Der Lieferwagen nimmt das nicht';
      }
      l[x] = nach; return '';
    }
    switch (was) {
      case 'geld': {
        if (!ganz(x, 0, MAX_GELD) || !ganz(y, 0, MAX_GELD)) return falsch; if (!streng) { g.geld = y; return ''; }
        const n = g.geld + y - x; if (Math.abs(y - x) > MAX_BETRAG || n > MAX_GELD) return falsch; if (n < 0) return 'Zu wenig Geld'; g.geld = n; return '';
      }
      case 'teil': {
        const t = TEIL.get(x); if (!t) return falsch; const da = H.hat(g, x);
        if (streng) { if (da) return 'Schon gebaut'; if (t.stufe > H.stufe(g) || t.braucht && !H.hat(g, t.braucht)) return 'Noch nicht möglich'; }
        if (!da) { g.huette.teile.push(x); g.huette.teile = H.TEILE.filter(q => g.huette.teile.includes(q.id)).map(q => q.id); } passeAn(g); return '';
      }
      case 'teilweg': if (streng || !TEIL.has(x)) return falsch; g.huette.teile = g.huette.teile.filter(t => t !== x); passeAn(g); return '';
      case 'kunde': {
        if (typeof x !== 'string' || !A.kunde(x)) return falsch; const von = kundeRein(y), nach = kundeRein(z), alt = hat(g.kunden, x) ? g.kunden[x] : KUNDE0; if (!von || !nach) return falsch;
        if (streng) { if (kundeText(alt) !== kundeText(von)) return 'Jemand war schneller'; if (nach.erledigt <= von.erledigt || nach.erledigt > von.erledigt + 9 || nach.stufe < von.stufe || nach.stufe > von.stufe + 1 || !merk.fertig.has(x) && !merk.vorab) return falsch; }
        if (kundeText(nach) === kundeText()) delete g.kunden[x]; else g.kunden[x] = nach; return '';
      }
      case 'auftrag': {
        if (typeof x !== 'string' || !A.kunde(x)) return falsch; const von = y === null ? null : auftragRein(y), nach = z === null ? null : auftragRein(z), k = g.auftraege.findIndex(a => a.kunde === x);
        if (y !== null && !von || z !== null && (!nach || nach.kunde !== x)) return falsch;
        if (streng) { if (!von || k < 0 || auftragText(g.auftraege[k]) !== auftragText(von)) return 'Jemand war schneller'; if (nach && !weiter(von, nach)) return falsch; }
        if (!nach) { if (k >= 0) g.auftraege.splice(k, 1); merk.fertig.add(x); return ''; }
        if (k >= 0 && wunsch(g.auftraege[k]) === wunsch(nach)) g.auftraege[k] = nach; else { if (k >= 0) g.auftraege.splice(k, 1); if (g.auftraege.length >= A.KUNDEN.length) return falsch; g.auftraege.push(nach); } return '';
      }
      case 'bestellung': {
        const nach = y === null ? null : bestellungRein(y); if (y !== null && !nach || x !== null && !bestellungRein(x)) return falsch;
        if (streng) { if (!nach || x !== null || nach.da || nach.rest > 60) return falsch; if (g.bestellung) return 'Es ist schon eine Lieferung unterwegs'; for (const k in nach.waren) if (R.gesperrt(g, KATALOG.get(k))) return 'Noch gesperrt'; }
        g.bestellung = nach; return '';
      }
      case 'gut': {
        if (!ganz(x, 0, 1e10)) return falsch; const k = g.tal.gut.findIndex(q => q.id === x), nach = y === null ? null : gutRein(y, x); if (y !== null && !nach) return falsch;
        if (streng) { if (nach) return falsch; if (k < 0) return 'Jemand war schneller'; merk.geborgen.push(g.tal.gut[k].art); }
        if (k >= 0) g.tal.gut.splice(k, 1); if (nach) { if (g.tal.gut.length > 50) return falsch; g.tal.gut.push(nach); } return '';
      }
      case 'fund': case 'zurueck': {
        if (typeof x !== 'string' || !hat(T.GUT, x) || !T.GUT[x].kunde || typeof y !== 'boolean') return falsch; const l = was === 'fund' ? g.tal.funde : g.tal.zurueck, k = l.indexOf(x);
        if (streng) {
          if (was === 'fund' && y) { if (k >= 0 || g.tal.zurueck.includes(x) || !merk.geborgen.includes(x)) return falsch; }
          else if (was === 'fund') { if (k < 0) return 'Jemand war schneller'; merk.abgegeben.push(x); }
          else if (!y || k >= 0 || !merk.abgegeben.includes(x)) return falsch;
        }
        if (y && k < 0) l.push(x); else if (!y && k >= 0) l.splice(k, 1); return '';
      }
    }
    if (streng) return falsch; // ab hier nur, was der Gastgeber sagt
    switch (was) {
      case 'nr': if (!ganz(x, 0, 1e10)) return falsch; g.tal.nr = x; return '';
      case 'welt': { const w = weltRein(x); if (!w) return falsch; g.welt = w; return ''; }
      case 'naechster': if (!zahl(x, -1e4, 1e4)) return falsch; g.naechster = x; return '';
      case 'gutRest': if (!zahl(x, -1e4, 1e4)) return falsch; g.tal.gutRest = x; return '';
      case 'rest': if (!zahl(x, 0, 1000)) return falsch; if (g.bestellung) g.bestellung.rest = x; return '';
      case 'gar': { if (!ganz(x, 0, 99) || !zahl(y, 0, 1000)) return falsch; const f = g.huette.ofen[x]; if (f && f.garzeit > 0) f.garzeit = Math.max(0.01, y); return ''; }
    }
    return falsch;
  }
  const merkzettel = () => ({ fertig: new Set(), geborgen: [], abgegeben: [], vorab: false });
  // Alles oder nichts, wirft nie. g: Ergebnis von gemeinsam()
  function anwenden(g, ops, { streng = false } = {}) {
    try {
      if (!Array.isArray(ops) || ops.length > MAX_OPS * (streng ? 1 : 3)) return 'Unlesbar'; if (!ops.length) return '';
      const neu = kopie(g), merk = merkzettel(); if (streng) for (const op of ops) if (Array.isArray(op) && op[0] === 'auftrag' && op[3] === null) merk.vorab = true; // die Kundenstufe steht vor dem Auftrag
      for (const op of ops) { const e = eine(neu, op, streng, merk); if (e) return e; }
      if (merk.vorab) for (const op of ops) if (op[0] === 'kunde' && !merk.fertig.has(op[1])) return 'Ungültig: kunde';
      for (const k of Object.keys(neu)) g[k] = neu[k]; return '';
    } catch (e) { return 'Unlesbar'; }
  }
  // Vorschau für einen Auftrag, der noch unterwegs ist: was nicht mehr passt, wird übersprungen
  function vorschau(g, ops) { const merk = merkzettel(); merk.vorab = true; for (const op of ops) eine(g, op, true, merk); }
  const namen = ops => [...new Set(ops.map(o => o[0]))];

  /* ---------- Gastgeber ----------
   * s: sein Spielstand, sende(m): an alle Gäste. geaendert(namen, von): Ein Gast hat s geändert, also speichern und neu zeichnen (vor der Antwort).
   * letzte: Merkliste aus dem Spielstand (gastgeber.letzte), damit auch nach einem Neustart nichts doppelt zählt. */
  function makeGastgeber({ s, sende, geaendert, letzte: gemerkt } = {}) {
    let gesendet = gemeinsam(s), nr = 0, t = 0, tu = 0, ok = {}, nein = {}, offen = false; const letzte = new Map();
    if (Array.isArray(gemerkt)) for (const e of gemerkt.slice(-MAX_GAESTE)) if (Array.isArray(e) && typeof e[0] === 'string' && Number.isSafeInteger(e[1])) letzte.set(e[0], { nr: e[1], ok: e[2] === true });
    const kennung = (von, wer) => typeof wer === 'string' && wer.length > 3 && wer.length <= 40 ? wer : 'platz ' + String(von).slice(0, 40);
    function schicke() {
      const ops = unterschied(gesendet, s); if (!ops.length && !offen) return; if (ops.length) gesendet = gemeinsam(s);
      const m = { t: 'stand', nr: ++nr, ops, ok, nein }; ok = {}; nein = {}; offen = false; t = 0; try { sende(m); } catch (e) { /* wer fehlt, fragt nach der Welt */ }
    }
    function auftrag(von, n, ops, wer) {
      if (!Number.isSafeInteger(n) || n < 1) return 'Unlesbar'; const k = kennung(von, wer), alt = letzte.get(k); if (alt && n < alt.nr) return 'Veraltet';
      let grund = ''; const e = alt && n === alt.nr ? alt : { nr: n, ok: false };
      if (e !== alt) {
        const g = gemeinsam(s), vorher = A.erledigt(s); grund = Array.isArray(ops) && ops.length ? anwenden(g, ops, { streng: true }) : 'Unlesbar'; e.ok = !grund;
        if (e.ok) { // die Pause bis zum nächsten Kunden setzt sonst auftraege.js
          if (g.auftraege.length < s.auftraege.length) { const jetzt = A.erledigt(g); g.naechster = jetzt === vorher ? 60 : Math.min(g.naechster, A.KUNDEN.some(q => q.ab > vorher && q.ab <= jetzt) ? 8 : 40); }
          einsetzen(s, g);
        }
        letzte.delete(k); letzte.set(k, e); if (letzte.size > MAX_GAESTE) letzte.delete(letzte.keys().next().value);
        if (e.ok && geaendert) try { geaendert(namen(ops), von); } catch (x) { root.console && root.console.error(x); }
      }
      Object.defineProperty(e.ok ? ok : nein, String(von), { value: n, enumerable: true, configurable: true, writable: true }); offen = true; schicke(); return e.ok ? '' : grund || 'Abgelehnt';
    }
    function takt(dt) {
      t += dt; tu += dt; if (t >= TAKT) { t = 0; schicke(); }
      if (tu >= UHREN) { tu = 0; schicke(); try { sende({ t: 'uhren', nr, ops: uhrOps(s) }); } catch (e) { /* die nächste kommt gleich */ } }
    }
    // Welt für einen neuen oder zurückgekehrten Gast. Alle anderen sind danach auf demselben Stand
    function beitritt(von, wer) { schicke(); const l = letzte.get(kennung(von, wer)); return { nr, stand: gemeinsam(s), letzte: l ? { nr: l.nr, ok: l.ok } : { nr: 0, ok: false } }; }
    return { auftrag, takt, beitritt, geaendert() { schicke(); }, get letzte() { return [...letzte].map(([k, e]) => [k, e.nr, e.ok]); } };
  }

  /* ---------- Persönlichen Teil neu rechnen ---------- */
  const TASCHEN = ['rucksack', 'stand', 'topf'];
  const inhalt = p => [...TASCHEN.flatMap(k => (p[k] || []).map((i, n) => [k, n, i])), ['ergebnis', 0, p.ergebnis]];
  const lege = (p, k, n, i) => { if (k === 'ergebnis') p.ergebnis = i; else p[k][n] = i; }, liegt = (p, k, n) => k === 'ergebnis' ? p.ergebnis : p[k] && p[k][n];
  // Wie viel von jedem Ding; Zutaten zählen je Stück
  function bestand(p) { const m = new Map(); for (const [, , i] of inhalt(p)) if (i) { const k = i.typ === 'zutat' ? 'z|' + i.id : text(i), e = m.get(k) || { i, n: 0 }; e.n += i.typ === 'zutat' ? i.zahl : 1; m.set(k, e); } return m; }
  function entnimm(p, k, n) {
    for (const [l, q, i] of inhalt(p)) { if (!n) break; if (!i) continue; if (i.typ === 'zutat' ? 'z|' + i.id !== k : text(i) !== k) continue; const m = i.typ === 'zutat' ? Math.min(n, i.zahl) : 1; n -= m; lege(p, l, q, i.typ === 'zutat' && i.zahl > m ? { ...i, zahl: i.zahl - m } : null); }
    return !n;
  }
  function packe(p, i, n) { // zuerst Rucksack, dann die Ablage am Stand und die Kochstelle; von dort räumt das Menü beim Schließen auf
    if (i.typ === 'zutat') { while (n > 0) { const m = Math.min(n, R.STAPEL); if (!TASCHEN.some(k => R.einlagern(p[k], { typ: 'zutat', id: i.id, zahl: m }))) return false; n -= m; } return true; }
    while (n-- > 0) if (!TASCHEN.some(k => R.einlagern(p[k], kopie(i)))) return false; return true;
  }
  /* Rechnet einen Schritt (von -> nach) auf einen anderen persönlichen Stand p um. null: geht nicht, weil etwas fehlt.
   * nurWeg: nur abziehen, was der Schritt gekostet hat (wenn unklar ist, ob er gilt). Hunger und Boosts macht rueckgaengig() */
  function umrechnen(p, { von, nach }, nurWeg) {
    const q = kopie(p), wechsel = inhalt(nach).filter(([k, n, i]) => !gleich(liegt(von, k, n), i));
    if (!nurWeg && wechsel.every(([k, n]) => gleich(liegt(p, k, n), liegt(von, k, n)))) for (const [k, n, i] of wechsel) lege(q, k, n, kopie(i));
    else {
      const a = bestand(von), b = bestand(nach); let fehlt = false;
      for (const [k, e] of a) { const n = e.n - (b.has(k) ? b.get(k).n : 0); if (n > 0 && !entnimm(q, k, n)) fehlt = true; }
      if (fehlt && !nurWeg) return null;
      if (!nurWeg) for (const [k, e] of b) { const n = e.n - (a.has(k) ? a.get(k).n : 0); if (n > 0 && !packe(q, e.i, n)) return null; }
    }
    for (const k of new Set([...Object.keys(von.koeder), ...Object.keys(nach.koeder)])) { const d = (nach.koeder[k] || 0) - (von.koeder[k] || 0); if (!d || nurWeg && d > 0) continue; const n = (q.koeder[k] || 0) + d; if (n < 0 && !nurWeg) return null; if (n > 0) q.koeder[k] = n; else delete q.koeder[k]; }
    const x = von.automat, y = nach.automat; if (x && y && q.automat) { const n = q.automat.offen + (nurWeg ? Math.min(0, y.offen - x.offen) : y.offen - x.offen); if (n < 0 && !nurWeg) return null; for (const k of Object.keys(y)) if (y[k] !== x[k] && k !== 'offen') q.automat[k] = y[k]; q.automat.offen = Math.max(0, n); }
    if (nurWeg) return q;
    for (const k of nach.besitz) if (!von.besitz.includes(k) && !q.besitz.includes(k)) q.besitz.push(k);
    for (const [kat, fest] of [['ausruestung', []], ['aussehen', Object.keys(R.KLEIDER)]]) for (const k of Object.keys(nach[kat])) if (nach[kat][k] !== von[kat][k] && (kat === 'aussehen' && !fest.includes(k) || nach[kat][k] === null || R.besitzt(q, k, nach[kat][k]))) q[kat][k] = nach[kat][k];
    const zaehle = (ziel, a, b, null0) => { for (const k of Object.keys(b)) { const v = a[k] || null0, n = b[k]; if (gleichJson(v, n)) continue; const e = ziel[k] || (ziel[k] = { ...null0 }); for (const f of Object.keys(n)) e[f] = f === 'cm' || f === 'kg' ? Math.max(e[f] || 0, n[f]) : f === 'pech' ? n[f] : Math.max(0, (e[f] || 0) + n[f] - (v[f] || 0)); } };
    zaehle(q.fangbuch, von.fangbuch, nach.fangbuch, { zahl: 0, kg: 0, cm: 0, shiny: 0 }); zaehle(q.tal.promis, von.tal.promis, nach.tal.promis, { hinweise: 0, zahl: 0, cm: 0, kg: 0, pech: 0 });
    for (const e of Object.values(q.tal.promis)) e.hinweise = Math.min(T.HINWEISE, e.hinweise);
    const BEKANNT = [...TASCHEN, 'ergebnis', 'koeder', 'automat', 'besitz', 'ausruestung', 'aussehen', 'fangbuch', 'tal', 'hunger', 'boosts'];
    for (const k of Object.keys(nach)) if (!BEKANNT.includes(k) && !gleichJson(von[k], nach[k])) q[k] = kopie(nach[k]); // spätere, noch unbekannte Felder
    return q;
  }
  // Nimmt Sättigung und Boosts ausgefallener Schritte aus dem jetzigen Stand wieder heraus
  function rueckgaengig(p, { essen: [von, nach] }, hoechstens) {
    const d = nach.hunger - von.hunger; if (d > 0) p.hunger = Math.max(0, p.hunger - d); const alt = id => von.boosts.find(b => b.id === id);
    for (const b of nach.boosts) { const a = alt(b.id); if (a && b.rest <= a.rest) continue; const k = p.boosts.findIndex(x => x.id === b.id); if (k < 0) continue; if (a) p.boosts[k] = { ...a }; else p.boosts.splice(k, 1); }
    for (const a of von.boosts) if (a.rest > 1 && !nach.boosts.some(b => b.id === a.id) && !p.boosts.some(b => b.id === a.id) && p.boosts.length < hoechstens) p.boosts.unshift({ ...a });
  }
  // Ausgerüstet sein darf nur, was einem gehört
  function ausruestungPruefen(p) {
    const a = p.ausruestung; if (!R.besitzt(p, 'rute', a.rute)) a.rute = 'allround'; if (!R.besitzt(p, 'schnur', a.schnur)) a.schnur = 'normal'; if (!R.besitzt(p, 'koeder', a.koeder)) a.koeder = 'wurm'; if (a.skin && !R.besitzt(p, 'skin', a.skin)) a.skin = 'bambus';
    for (const k in R.KLEIDER) if (!R.besitzt(p, k, p.aussehen[k])) p.aussehen[k] = R.KLEIDER[k].find(x => x.preis === 0).id;
  }

  /* ---------- Gast ----------
   * s: sein Spielstand, sende(m), ich: eigene Kennung beim Relais (oder Funktion, die sie liefert).
   * abgelehnt(grund): Etwas wurde zurückgedreht. geaendert(namen): Der gemeinsame Teil in s ist neu, offenes Menü sofort neu zeichnen.
   * speichere(): sofort gast.sichern() ablegen. gesichert: was sichern() früher lieferte. */
  function makeGast({ s, sende, ich, abgelehnt, geaendert, speichere, gesichert } = {}) {
    let basis = null, basisNr = 0, gesehen = null, pBasis = null, pLetzt = null, pText = '', schritte = [], unterwegs = null, antwort = null, nr = 0, nrFertig = 0, einzeln = 0, neu = false, luecke = false, warte = 0, frage = 0, haelt = false;
    let wer = ''; while (wer.length < 16) wer += Math.floor(Math.random() * 36).toString(36);
    const meinPlatz = () => String(typeof ich === 'function' ? ich() : ich), rufe = (f, ...a) => { if (f) try { f(...a); } catch (e) { root.console && root.console.error(e); } };
    const sicherSende = m => { try { sende(m); } catch (e) { /* getrennt: wird wiederholt */ } };
    const essenz = p => JSON.stringify(p, (k, v) => k === 'hunger' || k === 'boosts' ? undefined : v);
    function lade(q) {
      if (!objekt(q) || q.art !== 'koop' || typeof q.wer !== 'string' || !objekt(q.p)) return; const o = q.offen;
      wer = q.wer; nr = Number.isSafeInteger(q.nr) ? q.nr : 0; nrFertig = Number.isSafeInteger(q.nrFertig) ? q.nrFertig : 0; const jetzt = objekt(q.jetzt) ? q.jetzt : q.p;
      persoenlichEinsetzen(s, jetzt); for (const k of TASCHEN) fuelle(s[k], s[k].map(i => gegenstand(i) || null)); s.ergebnis = gegenstand(s.ergebnis) || null; ausruestungPruefen(s);
      pBasis = { ...persoenlich(s), ...kopie(q.p) }; schritte = Array.isArray(q.schritte) ? q.schritte.filter(x => objekt(x) && Array.isArray(x.ops) && objekt(x.von) && objekt(x.nach) && Array.isArray(x.essen)).map(kopie) : [];
      if (objekt(o) && Number.isSafeInteger(o.nr) && ganz(o.zahl, 1, schritte.length)) unterwegs = { nr: o.nr, zahl: o.zahl };
    }
    try { lade(gesichert); } catch (e) { schritte = []; unterwegs = null; pBasis = null; }

    // Schreibt auf, was sich seit dem letzten Mal getan hat
    function erfasse() {
      const ops = unterschied(gesehen, s), p = persoenlich(s), t = essenz(p); let neuer = false;
      if (ops.length || (t !== pText || p.hunger > pLetzt.hunger + 0.01) && schritte.length) { schritte.push({ ops, von: pLetzt, nach: p, essen: [pLetzt, p].map(q => ({ hunger: q.hunger, boosts: q.boosts })) }); if (ops.length) { gesehen = gemeinsam(s); neuer = true; } }
      pLetzt = p; pText = t; if (!schritte.length) pBasis = p; return neuer;
    }
    function rechne(aus) {
      const g = gemeinsam(basis), rest = []; let p = pBasis, grund = '';
      schritte.forEach((st, i) => {
        if (unterwegs && i < unterwegs.zahl) { vorschau(g, st.ops); p = st.nach; rest.push(st); return; }
        const q = p === st.von ? st.nach : umrechnen(p, st), e = !q ? 'Etwas davon fehlt inzwischen' : st.ops.length ? anwenden(g, st.ops, { streng: true }) : '';
        if (e) { aus.push(st); if (st.ops.length) grund = grund || e; return; } if (p !== st.von) { st.von = p; st.nach = q; } p = q; rest.push(st);
      });
      schritte = rest;
      if (aus.length) {
        p = kopie(p); p.hunger = s.hunger; p.boosts = kopie(s.boosts); for (const st of aus) rueckgaengig(p, st, H.boosts(basis)); ausruestungPruefen(p); persoenlichEinsetzen(s, p);
      }
      if (!unterwegs && !schritte.some(x => x.ops.length)) schritte = [];
      const was = namen(unterschied(s, g)); einsetzen(s, g, { uhren: false }); uhrenSetzen(s, basis); gesehen = gemeinsam(s);
      pLetzt = persoenlich(s); pText = essenz(pLetzt); if (!schritte.length) pBasis = pLetzt;
      if (was.length || aus.length) rufe(geaendert, was); if (aus.length) { rufe(speichere); rufe(abgelehnt, grund || 'Jemand war schneller'); }
    }
    // Der Auftrag, der unterwegs war, ist entschieden: true, false oder null (unklar)
    function entscheide(ok) {
      const n = unterwegs.zahl, l = schritte.slice(0, n), echte = l.filter(x => x.ops.length).length; nrFertig = unterwegs.nr; unterwegs = null; warte = 0;
      if (ok) { schritte = schritte.slice(n); pBasis = l[n - 1].nach; if (einzeln) einzeln--; return []; }
      if (ok === null) { for (const x of l) pBasis = x.ops.length ? umrechnen(pBasis, x, true) : umrechnen(pBasis, x) || pBasis; schritte = schritte.slice(n); return l.filter(x => x.ops.length); }
      if (echte > 1) { einzeln = echte; return []; } // Sammelauftrag: jetzt jeden Schritt für sich versuchen
      if (einzeln) einzeln--; const raus = l.filter(x => x.ops.length); schritte = schritte.filter(x => !raus.includes(x)); return raus;
    }
    const auftragOps = () => schritte.slice(0, unterwegs.zahl).flatMap(x => x.ops), schickeAuftrag = () => { warte = 0; sicherSende({ t: 'auftrag', nr: unterwegs.nr, ops: auftragOps(), wer }); };
    const frageWelt = () => { if (frage > 0) return; frage = 3; sicherSende({ t: 'welt?', wer }); };
    function uhrenLaufen(g, dt) {
      const w = g.welt, z = W.ARTEN[w.art].werte, k = 1 - Math.exp(-dt / 14); w.uhr = (w.uhr + dt / W.STUNDE) % 24; w.rest = Math.max(0, w.rest - dt); WELTFELDER.forEach((f, i) => { w.ist[f] += (z[i] - w.ist[f]) * k; });
      g.naechster = Math.max(0, g.naechster - dt); g.tal.gutRest = Math.max(0, g.tal.gutRest - dt); if (g.bestellung) g.bestellung.rest = Math.max(0, g.bestellung.rest - dt);
      for (const f of g.huette.ofen) if (f && f.garzeit > 0) f.garzeit = Math.max(0.01, f.garzeit - dt);
    }
    function sendeNeues() {
      let zahl = 0, echte = 0, ops = 0, k = 0;
      for (const st of schritte) { k++; if (!st.ops.length) continue; if (echte && (einzeln || ops + st.ops.length > MAX_OPS / 2)) break; ops += st.ops.length; echte++; zahl = k; }
      if (!echte) return; unterwegs = { nr: ++nr, zahl }; rufe(speichere); schickeAuftrag();
    }
    // Jeden Rahmen rufen, auch bei offenem Menü. halten: Es hängt gerade ein Gegenstand an der Maus
    function takt(dt, halten) {
      haelt = !!halten; frage = Math.max(0, frage - dt); if (!basis) { frageWelt(); return; }
      uhrenLaufen(basis, dt); if (luecke) frageWelt(); if (unterwegs && !antwort && (warte += dt) > GEDULD) { warte = 0; frage = 0; frageWelt(); }
      if (haelt) { uhrenSetzen(s, basis); return; }
      let raus = [], muss = !gesehen;
      if (gesehen) muss = erfasse() || muss;
      if (antwort) { const a = antwort; antwort = null; if (unterwegs && a.nr === unterwegs.nr) { raus = entscheide(a.ok); muss = true; } }
      if (muss || neu) { neu = false; rechne(raus); } else uhrenSetzen(s, basis);
      if (!unterwegs) sendeNeues();
    }
    // m: {nr, stand, letzte:{nr, ok}} aus gastgeber.beitritt(). false: unbrauchbar
    function neuerStand(m) {
      let g; try { if (!objekt(m) || !objekt(m.stand) || !Number.isSafeInteger(m.nr)) return false; g = leererStand(); if (anwenden(g, unterschied(g, m.stand, { uhren: true }))) return false; } catch (e) { return false; }
      const l = objekt(m.letzte) && Number.isSafeInteger(m.letzte.nr) ? m.letzte : { nr: 0, ok: false }; basis = g; basisNr = m.nr; neu = true; luecke = false; frage = 0; nr = Math.max(nr, l.nr);
      if (unterwegs && !(antwort && antwort.nr === unterwegs.nr)) {
        if (l.nr === unterwegs.nr) antwort = { nr: l.nr, ok: l.ok === true };
        else if (l.nr > unterwegs.nr || l.nr < nrFertig) antwort = { nr: unterwegs.nr, ok: null }; // der Gastgeber weiß es nicht mehr
        else schickeAuftrag(); // nie angekommen: wörtlich noch einmal, dieselbe nr
      }
      return true;
    }
    function empfange(m) {
      if (!objekt(m)) return; if (m.t === 'welt') { neuerStand(m); return; } if (!basis) return;
      if (m.t === 'uhren') { if (m.nr !== basisNr) { luecke = true; frageWelt(); } else anwenden(basis, m.ops); return; } // verpasster Stand oder neu gestarteter Gastgeber
      if (m.t !== 'stand' || !Number.isSafeInteger(m.nr) || m.nr <= basisNr) return;
      if (m.nr !== basisNr + 1 || anwenden(basis, m.ops)) { luecke = true; frageWelt(); return; }
      basisNr = m.nr; if (m.ops.length) neu = true; const k = meinPlatz();
      if (unterwegs) for (const [o, ok] of [[m.ok, true], [m.nein, false]]) if (objekt(o) && hat(o, k) && o[k] === unterwegs.nr) antwort = { nr: o[k], ok };
    }
    // Vorher menu.ablegen(), wenn das Fenster zugeht. Als JSON unter koop_<weltId> speichern
    function sichern() {
      if (gesehen && !haelt && erfasse()) neu = true; const jetzt = haelt && pLetzt ? pLetzt : persoenlich(s);
      return { art: 'koop', wer, nr, nrFertig, p: schritte.length && pBasis ? { ...pBasis, hunger: jetzt.hunger, boosts: jetzt.boosts } : jetzt, jetzt, schritte, offen: unterwegs ? { nr: unterwegs.nr, zahl: unterwegs.zahl } : null };
    }
    return { takt, empfange, neuerStand, sichern, wer, get bereit() { return !!gesehen; }, get offen() { return !!unterwegs || schritte.some(x => x.ops.length); } };
  }

  root.ABGLEICH = { GEMEINSAM, gemeinsam, einsetzen, persoenlich, persoenlichEinsetzen, unterschied, anwenden, makeGastgeber, makeGast };
})(typeof globalThis !== 'undefined' ? globalThis : this);
