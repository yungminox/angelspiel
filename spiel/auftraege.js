/* auftraege.js - Kunden am Fischstand ohne Anzeige: Sammelbestellungen, Kundenstufen, Geschenke.
 * Nach regeln.js laden. Setzt globalThis.AUFTRAEGE. Später entscheidet damit der Koop-Server.
 * Spielstand: s.kunden = {id:{stufe,punkte,erledigt}}, s.auftraege = [{kunde,posten:[{art,zahl,abKg,shiny,da}],lohn,wert,spruch}], s.naechster = Sekunden */
(function (root) {
  'use strict';
  const R = root.REGELN, F = R.FISCHE;

  // ab: so viele erledigte Aufträge (alle Kunden zusammen), bis dieser Kunde kommt. arten: was je Stufe dazukommt
  const KUNDEN = [
    { id: 'hilde', name: 'Oma Hilde', rolle: 'Kocht für die ganze Nachbarschaft', ab: 0, geschenk: 'hut:strohhut', arten: [['regenbogen', 'cutthroat'], ['bachsaibling'], ['aesche'], ['silberlachs'], ['rotlachs']],
      sprueche: ['Am Sonntag kommen die Enkel zum Essen.', 'Für meine Suppe brauche ich etwas Frisches.', 'Der Kater darf auch mal kosten.'], look: { hut: 'strohhut', oberteil: 'strickpulli', hose: 'wollhose', stiefel: 'gummistiefel', tasche: 'fischkorb', kescher: 'keiner', skin: 0, hair: 'dutt', hairColor: 5 } },
    { id: 'bruno', name: 'Wirt Bruno', rolle: 'Gasthaus Zum Wasserfall', ab: 0, geschenk: 'hut:kochmuetze', arten: [['regenbogen'], ['cutthroat', 'silberlachs'], ['rotlachs'], ['koenigslachs'], ['aesche']],
      sprueche: ['Heute Abend ist die Stube voll.', 'Meine Gäste fragen ständig nach Fisch.', 'Eine Wandergruppe hat sich angemeldet.'], look: { hut: 'kochmuetze', oberteil: 'karohemd', hose: 'jeans', stiefel: 'schnuerstiefel', tasche: 'keine', kescher: 'keiner', skin: 1, hair: 'kurz', hairColor: 2, bart: true } },
    { id: 'jansen', name: 'Kapitän Jansen', rolle: 'Fuhr dreißig Jahre zur See', ab: 3, geschenk: 'hut:kapitaensmuetze', gross: 2, arten: [['silberlachs', 'rotlachs'], ['koenigslachs'], ['regenbogen'], [], []],
      sprueche: ['Lachs muss es sein, alles andere ist Beifang.', 'Meine alte Mannschaft kommt zu Besuch.', 'Zeig mal, was der See hergibt.'], look: { hut: 'kapitaensmuetze', oberteil: 'kapitaensjacke', hose: 'kapitaenshose', stiefel: 'kapitaensstiefel', tasche: 'keine', kescher: 'keiner', skin: 2, hair: 'kurz', hairColor: 5, bart: true } },
    { id: 'amira', name: 'Köchin Amira', rolle: 'Feine Küche aus der Stadt', ab: 7, geschenk: 'kescher:korallenkescher', gross: 3, arten: [['bachsaibling', 'aesche'], ['cutthroat'], ['rotlachs'], ['silberlachs'], ['regenbogen']],
      sprueche: ['Für mein neues Menü nehme ich nur das Beste.', 'Zarter Fisch aus kaltem Wasser, genau das suche ich.', 'Ein Kritiker kommt zum Essen, drück mir die Daumen.'], look: { hut: 'keiner', oberteil: 'daunenjacke', hose: 'jeans', stiefel: 'winterstiefel', tasche: 'kuehltasche', kescher: 'keiner', skin: 4, hair: 'locken', hairColor: 0 } },
    { id: 'linde', name: 'Professorin Linde', rolle: 'Erforscht den Bergsee', ab: 14, geschenk: 'hut:tropenhelm', gross: 1, arten: [['regenbogen', 'cutthroat'], ['bachsaibling', 'aesche'], ['silberlachs', 'rotlachs'], ['koenigslachs'], []],
      sprueche: ['Für die Vermessung brauche ich große Exemplare.', 'Meine Forschungsreihe ist fast vollständig.', 'Je größer, desto älter. Faszinierend!'], look: { hut: 'tropenhelm', oberteil: 'foersterjacke', hose: 'foersterhose', stiefel: 'foersterstiefel', tasche: 'umhaengetasche', kescher: 'holzkescher', skin: 3, hair: 'lang', hairColor: 3 } },
    { id: 'graf', name: 'Graf von Perlmutt', rolle: 'Sammelt Seltenes', ab: 25, geschenk: 'hut:zylinder', gross: 1, shiny: 2, arten: [['rotlachs', 'koenigslachs'], ['aesche'], ['bachsaibling'], ['silberlachs'], ['cutthroat']],
      sprueche: ['Gewöhnliches besitze ich bereits.', 'Man munkelt, hier schimmere etwas im Wasser.', 'Geld spielt keine Rolle.'], look: { hut: 'zylinder', oberteil: 'koenigsmantel', hose: 'regenhose', stiefel: 'koenigsstiefel', tasche: 'keine', kescher: 'keiner', skin: 0, hair: 'kurz', hairColor: 0 } }
  ];
  const MAX_STUFE = 5, SCHRITTE = [2, 3, 5, 8]; // Aufträge bis zur nächsten Stufe
  const AUFSCHLAG = [1.5, 1.65, 1.8, 2, 2.25], GESCHENK_AB = 3, MAX_OFFEN = 3, PAUSE = 40, PAUSE_ABSAGE = 60;
  const kunde = id => KUNDEN.find(k => k.id === id);
  const stand = (s, id) => s.kunden[id] || (s.kunden[id] = { stufe: 1, punkte: 0, erledigt: 0 });
  const erledigt = s => Object.values(s.kunden).reduce((a, k) => a + k.erledigt, 0);
  const kommt = (s, k) => erledigt(s) >= k.ab;

  // Durchschnittlicher Verkaufswert einer Art, ab einer Mindestgröße t (0 bis 1 zwischen kleinstem und größtem)
  function schnitt(art, t0 = 0) {
    const f = F[art]; let sum = 0, g = 0;
    for (let i = 0; i <= 40; i++) { const t = t0 + (1 - t0) * i / 40, p = Math.min(t, 1 - t) + .001, cm = f.cm[0] + (f.cm[1] - f.cm[0]) * t; sum += p * R.wert({ art, kg: f.form * cm ** 3 / 100000 }); g += p; }
    return sum / g;
  }
  function erzeuge(s, zufall) {
    const frei = KUNDEN.filter(k => kommt(s, k) && !s.auftraege.some(a => a.kunde === k.id)); if (!frei.length) return null;
    const neue = frei.filter(k => !stand(s, k.id).erledigt), wahl = neue.length ? neue : frei, k = wahl[Math.floor(zufall() * wahl.length)], st = stand(s, k.id).stufe;
    const posten = []; let geld = 0;
    if (k.shiny && st >= k.shiny && zufall() < .5) { posten.push({ art: null, zahl: 1, abKg: 0, shiny: true, da: 0 }); geld = 350 + 100 * st; }
    else {
      const vorrat = k.arten.slice(0, st).flat(), n = Math.min(vorrat.length, [1, 2, 2, 3, 3][st - 1]);
      for (let i = 0; i < n; i++) {
        const art = vorrat.splice(Math.floor(zufall() * vorrat.length), 1)[0], f = F[art];
        const gross = k.gross && st >= k.gross && (k.gross === 1 || zufall() < .5), t = .42 + .04 * st;
        let zahl = 2 + Math.floor(zufall() * 2) + (st >= 3 ? 1 : 0) + (st >= 5 ? 1 : 0); if (art === 'koenigslachs') zahl = Math.max(1, zahl - 2); if (gross) zahl = Math.ceil(zahl / 2);
        const kg = f.form * (f.cm[0] + (f.cm[1] - f.cm[0]) * t) ** 3 / 100000, abKg = gross ? (kg >= 3 ? Math.round(kg) : Math.round(kg * 10) / 10) : 0;
        posten.push({ art, zahl, abKg, shiny: false, da: 0 }); geld += zahl * schnitt(art, gross ? t : 0) * (gross ? 1.3 : 1);
      }
    }
    const a = { kunde: k.id, posten, lohn: Math.ceil(geld * AUFSCHLAG[st - 1] / 5) * 5, wert: 0, spruch: Math.floor(zufall() * k.sprueche.length) };
    s.auftraege.push(a); return a;
  }
  // Lässt die Zeit laufen und liefert einen neuen Auftrag, sobald einer kommt
  function zeit(s, sek, zufall) {
    if (s.auftraege.length >= MAX_OFFEN || (s.naechster -= sek) > 0) return null;
    s.naechster = PAUSE; return erzeuge(s, zufall);
  }
  const passt = (f, p) => f && f.typ === 'fisch' && !f.rauch && (p.shiny ? f.shiny : !f.shiny && f.art === p.art && f.kg >= p.abKg);
  // Leichteste passende Fische für einen Posten: [{lager, platz, i}]
  function suche(p, lager) {
    const t = []; for (const l of lager) l.forEach((i, platz) => { if (passt(i, p)) t.push({ lager: l, platz, i }); });
    return t.sort((a, b) => a.i.kg - b.i.kg).slice(0, p.zahl - p.da);
  }
  const vorrat = (a, lager) => a.posten.map(p => suche(p, lager).length);
  // Gibt ab, was passt. null: nichts dabei, sonst {fische} und bei Abschluss {fertig, geld, stufe, geschenk, neu}
  function liefern(s, a, lager, zufall = Math.random) {
    let fische = 0; const vorher = KUNDEN.filter(k => kommt(s, k));
    for (const p of a.posten) for (const t of suche(p, lager)) { t.lager[t.platz] = null; p.da++; fische++; a.wert += R.wert(t.i); }
    if (!fische) return null;
    if (a.posten.some(p => p.da < p.zahl)) return { fische };
    const k = kunde(a.kunde), st = stand(s, a.kunde), geld = Math.max(a.lohn, Math.round(a.wert * 1.25)), e = { fische, fertig: true, geld };
    s.geld += geld; s.auftraege.splice(s.auftraege.indexOf(a), 1); st.erledigt++; s.naechster = Math.min(s.naechster, PAUSE);
    if (st.stufe < MAX_STUFE && ++st.punkte >= SCHRITTE[st.stufe - 1]) {
      st.stufe++; st.punkte = 0; e.stufe = st.stufe;
      if (st.stufe === GESCHENK_AB && !s.besitz.includes(k.geschenk)) { s.besitz.push(k.geschenk); e.geschenk = k.geschenk; }
    }
    if (root.TAL && zufall() < 0.65) e.hinweis = root.TAL.hinweis(s, zufall);
    e.neu = KUNDEN.filter(x => kommt(s, x) && !vorher.includes(x)); if (e.neu.length) s.naechster = Math.min(s.naechster, 8);
    return e;
  }
  // Absagen: Schon abgegebene Fische werden zum normalen Preis bezahlt
  function absagen(s, a) { const n = s.auftraege.indexOf(a); if (n < 0) return 0; s.auftraege.splice(n, 1); s.geld += a.wert; s.naechster = PAUSE_ABSAGE; return a.wert; }
  const gesucht = (s, f) => s.auftraege.filter(a => a.posten.some(p => p.da < p.zahl && passt(f, p))).map(a => kunde(a.kunde).name);

  const ganz = (v, a, b) => Math.max(a, Math.min(b, Math.floor(+v || 0)));
  function laden(s, roh) {
    for (const k of KUNDEN) { const q = (roh.kunden || {})[k.id]; if (q) s.kunden[k.id] = { stufe: ganz(q.stufe, 1, MAX_STUFE), punkte: ganz(q.punkte, 0, 99), erledigt: ganz(q.erledigt, 0, 1e6) }; }
    for (const a of Array.isArray(roh.auftraege) ? roh.auftraege : []) {
      if (!a || !kunde(a.kunde) || !Array.isArray(a.posten) || !a.posten.length || s.auftraege.length >= MAX_OFFEN || s.auftraege.some(x => x.kunde === a.kunde) || !a.posten.every(p => p && (p.shiny || F[p.art]) && p.zahl > 0)) continue;
      s.auftraege.push({ kunde: a.kunde, posten: a.posten.map(p => ({ art: p.shiny ? null : p.art, zahl: ganz(p.zahl, 1, 20), abKg: Math.max(0, +p.abKg || 0), shiny: !!p.shiny, da: ganz(p.da, 0, p.zahl) })), lohn: ganz(a.lohn, 0, 1e5), wert: ganz(a.wert, 0, 1e6), spruch: ganz(a.spruch, 0, 2) });
    }
    if (Number.isFinite(roh.naechster)) s.naechster = Math.max(0, Math.min(PAUSE_ABSAGE, roh.naechster));
  }
  root.AUFTRAEGE = { KUNDEN, MAX_STUFE, SCHRITTE, GESCHENK_AB, MAX_OFFEN, kunde, stand, erledigt, kommt, erzeuge, zeit, passt, vorrat, liefern, absagen, gesucht, laden };
})(typeof globalThis !== 'undefined' ? globalThis : this);
