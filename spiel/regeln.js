/* regeln.js - Spielregeln ohne Anzeige: Fische, Ausrüstung, Rezepte, Hunger, Boosts.
 * Setzt globalThis.REGELN. Später nutzt der Koop-Server dieselbe Datei. */
(function (root) {
  'use strict';

  // form: Gewicht in kg = form * cm³ / 100000
  const FISCHE = {
    regenbogen: { name: 'Regenbogenforelle', gruppe: 'forelle', cm: [28, 72], form: 1.1, farben: ['#8fa06a', '#d9776b', '#f0dfc0'] },
    cutthroat: { name: 'Cutthroat-Forelle', gruppe: 'forelle', cm: [24, 62], form: 1.08, farben: ['#b98a45', '#cf4a2e', '#f1d9a0'] },
    bachsaibling: { name: 'Bachsaibling', gruppe: 'forelle', cm: [18, 48], form: 1.05, farben: ['#4f6a50', '#d9702f', '#f4e6cf'] },
    aesche: { name: 'Arktische Äsche', gruppe: 'aesche', cm: [25, 55], form: 0.95, farben: ['#6d7f9b', '#8a5f9c', '#d9dbe0'] },
    koenigslachs: { name: 'Königslachs', gruppe: 'lachs', cm: [65, 125], form: 1.35, farben: ['#56706b', '#9c6a55', '#e6e0d3'] },
    silberlachs: { name: 'Silberlachs', gruppe: 'lachs', cm: [48, 88], form: 1.2, farben: ['#7d93a3', '#b9c4c9', '#f0f0ea'] },
    rotlachs: { name: 'Rotlachs', gruppe: 'lachs', cm: [45, 78], form: 1.25, farben: ['#b8352a', '#d9583a', '#5f7a4e'] }
  };

  // Werte 1 (schwach) bis 5 (stark)
  const RUTEN = [
    { id: 'allround', name: 'Allround-Rute', text: 'Kann alles ordentlich.', wurf: 3, kraft: 3, gefuehl: 3, preis: 0 },
    { id: 'fliege', name: 'Fliegenrute', text: 'Feinfühlig, ideal für Forellen und Äschen.', wurf: 2, kraft: 2, gefuehl: 5, preis: 60 },
    { id: 'spinn', name: 'Spinnrute', text: 'Wirft weit auf den See hinaus.', wurf: 5, kraft: 2, gefuehl: 3, preis: 90 },
    { id: 'lachs', name: 'Lachsrute', text: 'Kräftig genug für die ganz Großen.', wurf: 3, kraft: 5, gefuehl: 2, preis: 180 }
  ];
  const SCHNUERE = [
    { id: 'fein', name: 'Feine Schnur', text: 'Fische bemerken sie kaum, sie reißt aber leichter.', kraft: -1, biss: 0.15, preis: 25 },
    { id: 'normal', name: 'Normale Schnur', text: 'Ausgewogen.', kraft: 0, biss: 0, preis: 0 },
    { id: 'stark', name: 'Starke Schnur', text: 'Hält viel aus, schreckt aber manche Fische ab.', kraft: 1, biss: -0.1, preis: 45 }
  ];
  const KOEDER = [
    { id: 'wurm', name: 'Wurm', text: 'Mag fast jeder Fisch. Geht nie aus.', mag: ['regenbogen', 'cutthroat', 'bachsaibling', 'aesche'], preis: 0 },
    { id: 'fliege', name: 'Kunstfliege', text: 'Für Äschen und Forellen.', mag: ['aesche', 'cutthroat', 'bachsaibling'], preis: 6 },
    { id: 'spinner', name: 'Spinner', text: 'Blitzt im Wasser, lockt Silberlachse und Regenbogenforellen.', mag: ['silberlachs', 'regenbogen'], preis: 8 },
    { id: 'lachsei', name: 'Lachseier', text: 'Der Favorit der Lachse.', mag: ['koenigslachs', 'silberlachs', 'rotlachs'], preis: 12 }
  ];

  // Ruten-Designs, rein optisch. stufe: 0 gewöhnlich, 1 selten, 2 episch, 3 legendär
  const DESIGNS = [
    { id: 'bambus', name: 'Bambusrute', preis: 0, stufe: 0 }, { id: 'wald', name: 'Waldrute', preis: 25, stufe: 0 }, { id: 'lack', name: 'Lackrute', preis: 50, stufe: 0 },
    { id: 'treibholz', name: 'Treibholzrute', preis: 90, stufe: 0 }, { id: 'kirsche', name: 'Kirschblüte', preis: 180, stufe: 1 }, { id: 'carbon', name: 'Carbonrute', preis: 280, stufe: 1 },
    { id: 'koralle', name: 'Korallenriff', preis: 450, stufe: 1 }, { id: 'regenbogen', name: 'Regenbogenrute', preis: 750, stufe: 2 }, { id: 'eis', name: 'Eiskristall', preis: 1200, stufe: 2 },
    { id: 'lava', name: 'Lavaglut', preis: 2000, stufe: 2 }, { id: 'sterne', name: 'Sternennacht', preis: 3500, stufe: 3 }, { id: 'drache', name: 'Drachenschuppe', preis: 6000, stufe: 3 },
    { id: 'gold', name: 'Goldener Königslachs', preis: 15000, stufe: 3 }
  ];
  const STUFEN = ['Gewöhnlich', 'Selten', 'Episch', 'Legendär'], KOEDERPACK = 10;

  // Zutaten bestellt man per Telefon, der Lieferwagen bringt sie. preis in Dollar je Stück
  const ZUTATEN = [
    { id: 'salz', name: 'Salz', preis: 1 }, { id: 'kartoffel', name: 'Kartoffel', preis: 2 }, { id: 'holzspaene', name: 'Räucherspäne', preis: 2 },
    { id: 'kraeuter', name: 'Kräuter', preis: 3 }, { id: 'butter', name: 'Butter', preis: 3 }, { id: 'brot', name: 'Brot', preis: 2 }, { id: 'honig', name: 'Honig', preis: 8 }
  ];
  const STAPEL = 10, LIEFERGEBUEHR = 3, LIEFERZEIT = 35, SHINY_WERT = 15;
  /* Kleidung je Platz am Körper: [id, Name, Preis, Stufe, Wert]. Preis null: gibt es nur als Geschenk.
   * Der Wert zählt nur bei Taschen (frisch: höherer Verkaufspreis) und Keschern (netz: Fisch ist früher im Netz). */
  const kleider = (l, wert) => l.map(([id, name, preis, stufe, w]) => ({ id, name, preis, stufe, ...(wert && w ? { [wert]: w } : {}) }));
  const KLEIDER = {
    hut: kleider([['keiner', 'Ohne Hut', 0, 0], ['anglerhut', 'Anglerhut', 0, 0], ['wollmuetze', 'Wollmütze', 30, 0], ['suedwester', 'Südwester', 45, 0], ['foersterhut', 'Försterhut', 60, 0], ['strohhut', 'Strohhut', null, 1], ['baerenkapuze', 'Bärenkapuze', 140, 1], ['kochmuetze', 'Kochmütze', null, 1], ['kapitaensmuetze', 'Kapitänsmütze', null, 1], ['tropenhelm', 'Forscherhelm', null, 2], ['zylinder', 'Zylinder', null, 2], ['sternenhut', 'Sternenhut', 1500, 3], ['drachenhelm', 'Drachenhelm', 2800, 3], ['krone', 'Lachskrone', 8000, 3]]),
    oberteil: kleider([['anglerweste', 'Anglerweste', 0, 0], ['karohemd', 'Karohemd', 60, 0], ['regenjacke', 'Regenjacke', 80, 0], ['strickpulli', 'Strickpulli', 90, 0], ['foersterjacke', 'Försterjacke', 140, 0], ['daunenjacke', 'Daunenjacke', 260, 1], ['baerenfell', 'Bärenfell', 350, 1], ['kapitaensjacke', 'Kapitänsjacke', 700, 2], ['sternenmantel', 'Sternenmantel', 2500, 3], ['drachenpanzer', 'Drachenpanzer', 4500, 3], ['koenigsmantel', 'Königsmantel', 9000, 3]]),
    hose: kleider([['cordhose', 'Cordhose', 0, 0], ['jeans', 'Jeans', 40, 0], ['regenhose', 'Regenhose', 50, 0], ['wollhose', 'Wollhose', 55, 0], ['foersterhose', 'Försterhose', 80, 0], ['wathose', 'Wathose', 180, 1], ['baerenhose', 'Bärenhose', 200, 1], ['kapitaenshose', 'Kapitänshose', 450, 2], ['sternenhose', 'Sternenhose', 1600, 3], ['drachenhose', 'Drachenhose', 2800, 3], ['koenigshose', 'Königshose', 6000, 3]]),
    stiefel: kleider([['gummistiefel', 'Gummistiefel', 0, 0], ['schnuerstiefel', 'Schnürstiefel', 35, 0], ['regenstiefel', 'Blaue Regenstiefel', 45, 0], ['winterstiefel', 'Winterstiefel', 60, 0], ['foersterstiefel', 'Försterstiefel', 90, 0], ['sandalen', 'Sandalen mit Socken', 40, 0], ['baerentatzen', 'Bärentatzen', 160, 1], ['kapitaensstiefel', 'Kapitänsstiefel', 350, 2], ['sternenstiefel', 'Sternenstiefel', 1200, 3], ['drachenstiefel', 'Drachenstiefel', 2200, 3], ['koenigsstiefel', 'Königsstiefel', 5000, 3]]),
    tasche: kleider([['keine', 'Ohne Tasche', 0, 0], ['umhaengetasche', 'Umhängetasche', 50, 0, 0.03], ['angeltasche', 'Angeltasche', 120, 0, 0.05], ['fischkorb', 'Weidenkorb', 280, 1, 0.08], ['kuehltasche', 'Kühltasche', 700, 2, 0.12], ['drachentasche', 'Drachentasche', 2200, 3, 0.16], ['schatztruhe', 'Schatztruhe', 5500, 3, 0.2]], 'frisch'),
    kescher: kleider([['keiner', 'Ohne Kescher', 0, 0], ['holzkescher', 'Holzkescher', 70, 0, 0.04], ['alukescher', 'Alukescher', 240, 1, 0.07], ['korallenkescher', 'Korallenkescher', null, 2, 0.1], ['sternenkescher', 'Sternenkescher', 1800, 3, 0.13], ['goldkescher', 'Goldkescher', 6000, 3, 0.18]], 'netz')
  };
  const START = { hut: 'anglerhut', oberteil: 'anglerweste', hose: 'cordhose', stiefel: 'gummistiefel', tasche: 'keine', kescher: 'keiner' };
  // Frühere Komplett-Outfits, nur noch zum Übernehmen alter Spielstände: hut, oberteil, hose, stiefel, tasche
  const FRUEHER = { holz: ['wollmuetze', 'karohemd', 'jeans', 'schnuerstiefel', 'keine'], regen: ['suedwester', 'regenjacke', 'regenhose', 'regenstiefel', 'keine'], strick: ['keiner', 'strickpulli', 'wollhose', 'winterstiefel', 'keine'], forst: ['foersterhut', 'foersterjacke', 'foersterhose', 'foersterstiefel', 'umhaengetasche'], baer: ['baerenkapuze', 'baerenfell', 'baerenhose', 'baerentatzen', 'keine'] };

  // Alles, was man bestellen kann. key = kat:id, max = höchstens so viele je Bestellung
  const KATALOG = [['zutat', ZUTATEN, STAPEL], ['rute', RUTEN, 1], ['schnur', SCHNUERE, 1], ['koeder', KOEDER, 5], ['skin', DESIGNS, 1], ...Object.entries(KLEIDER).map(([k, l]) => [k, l, 1])]
    .flatMap(([kat, l, max]) => l.filter(x => x.preis > 0).map(x => ({ ...x, kat, max, key: kat + ':' + x.id })));
  const KILOPREIS = { regenbogen: 3, cutthroat: 3.5, bachsaibling: 7, aesche: 6, koenigslachs: 2, silberlachs: 2.5, rotlachs: 3 };

  /* braucht: Liste von Fischbedingungen, zutaten: was dazugehört. boost: {wert, plus, text}, minuten: Dauer.
   * ort: 'feuer' geht am Lagerfeuer und am Herd, 'herd' nur in der Hütte. */
  const REZEPTE = [
    { id: 'butterbrot', zutaten: ['brot', 'butter'], name: 'Butterbrot', text: 'Geht immer, macht nur etwas satt.', satt: 20, braucht: [], ort: 'herd', ohneKochen: true },
    { id: 'steckerlfisch', zutaten: ['salz'], name: 'Steckerlfisch', text: 'Am Stock über der Glut gegrillt.', satt: 35, braucht: [{ name: 'eine Forelle', gruppe: 'forelle' }], boost: { wert: 'gefuehl', plus: 1, text: '+1 Gefühl im Drill' }, minuten: 6, ort: 'feuer' },
    { id: 'fischkuechlein', zutaten: ['kartoffel'], name: 'Fischküchlein', text: 'Knusprig, mit Kartoffeln.', satt: 30, braucht: [{ name: 'ein beliebiger Fisch' }], boost: { wert: 'wurf', plus: 1, text: '+1 Wurfweite' }, minuten: 6, ort: 'herd' },
    { id: 'kraeuteraesche', zutaten: ['kraeuter'], name: 'Äsche in Kräuterbutter', text: 'Leicht und belebend.', satt: 35, braucht: [{ name: 'eine Äsche', gruppe: 'aesche' }], boost: { wert: 'tempo', plus: 0.25, text: '25 % schneller laufen' }, minuten: 6, ort: 'herd' },
    { id: 'fischsuppe', zutaten: ['kartoffel'], name: 'Fischsuppe', text: 'Ein ganzer Topf, der lange wärmt.', satt: 65, braucht: [{ name: 'ein beliebiger Fisch' }, { name: 'noch ein Fisch' }], boost: { wert: 'biss', plus: 0.25, text: '25 % mehr Bisse' }, minuten: 8, ort: 'feuer' },
    { id: 'lachssteak', zutaten: ['butter'], name: 'Lachssteak', text: 'Scharf angebraten.', satt: 50, braucht: [{ name: 'ein Lachs', gruppe: 'lachs' }], boost: { wert: 'kraft', plus: 1, text: '+1 Schnurkraft' }, minuten: 7, ort: 'herd' },
    { id: 'raeucherlachs', zutaten: ['holzspaene'], name: 'Räucherlachs', text: 'Hält lange vor.', satt: 45, braucht: [{ name: 'ein Rot- oder Silberlachs', arten: ['rotlachs', 'silberlachs'] }], boost: { wert: 'hunger', plus: -0.5, text: 'Hunger steigt nur halb so schnell' }, minuten: 12, ort: 'feuer' },
    { id: 'koenigsfilet', zutaten: ['kraeuter'], name: 'Königsfilet', text: 'Für einen großen Fang.', satt: 90, braucht: [{ name: 'ein Königslachs ab 8 kg', arten: ['koenigslachs'], abKg: 8 }], boost: { wert: 'kraft', plus: 2, text: '+2 Schnurkraft' }, minuten: 10, ort: 'herd' },
    { id: 'schimmermahl', zutaten: ['honig'], name: 'Schimmermahl', text: 'Ein seltener Fisch, ein seltener Abend.', satt: 100, braucht: [{ name: 'ein Shiny-Fisch', shiny: true }], boost: { wert: 'glueck', plus: 2, text: 'dreifache Shiny-Chance' }, minuten: 15, ort: 'herd' }
  ];

  const maxBoosts = s => root.AUSBAU ? root.AUSBAU.boosts(s) : MAX_BOOSTS;
  const HUNGER_PRO_SEK = 100 / (30 * 60); // voll bis leer in 30 Minuten Gehen
  const PLAETZE = 27, MAX_BOOSTS = 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const finde = (liste, id) => liste.find(e => e.id === id) || liste[0];

  function fisch(art, zufall, shiny) {
    const f = FISCHE[art], t = (zufall() + zufall()) / 2, cm = Math.round(f.cm[0] + (f.cm[1] - f.cm[0]) * t);
    return { typ: 'fisch', art, cm, kg: Math.round(f.form * (0.92 + zufall() * 0.16) * cm ** 3 / 1000) / 100, shiny: !!shiny };
  }
  /* Gegenstände liegen in Fächern (null = leer):
   * {typ:'fisch',art,cm,kg,shiny} | {typ:'gericht',id,guete} | {typ:'zutat',id,zahl} (stapelt sich bis STAPEL)
   * {typ:'ware',kat,id,zahl} (nur im Lieferwagen: Ausrüstung, beim Ausladen gehört sie dir) */
  const leer = n => Array(n).fill(null);
  const gueltig = i => !!i && ((i.typ === 'fisch' && FISCHE[i.art] && i.kg > 0 && i.cm > 0) || (i.typ === 'gericht' && REZEPTE.some(r => r.id === i.id)) || (i.typ === 'zutat' && ZUTATEN.some(z => z.id === i.id) && Number.isInteger(i.zahl) && i.zahl > 0 && i.zahl <= STAPEL) || (i.typ === 'ware' && KATALOG.some(k => k.kat === i.kat && k.id === i.id) && i.zahl >= 1 && i.zahl <= 5));
  // Legt alles ab oder nichts. Zutaten füllen erst angefangene Stapel auf; max: höchstens so viele je Fach
  function einlagern(faecher, item, max = STAPEL) {
    if (item.typ !== 'zutat') { const k = faecher.indexOf(null); if (k < 0) return false; faecher[k] = item; return true; }
    const frei = i => i === null ? max : i.typ === 'zutat' && i.id === item.id ? Math.max(0, max - i.zahl) : 0;
    let n = item.zahl; if (faecher.reduce((a, i) => a + frei(i), 0) < n) return false;
    for (const leeres of [false, true]) faecher.forEach((i, k) => {
      const m = (i === null) === leeres ? Math.min(n, frei(i)) : 0; if (!m) return;
      faecher[k] = { typ: 'zutat', id: item.id, zahl: (i ? i.zahl : 0) + m }; n -= m;
    });
    return true;
  }
  // Nimmt ein einzelnes Stück aus einem Fach
  function nimm(faecher, platz) {
    const i = faecher[platz]; if (!i || i.typ !== 'zutat') { faecher[platz] = null; return i; }
    faecher[platz] = i.zahl > 1 ? { ...i, zahl: i.zahl - 1 } : null; return { ...i, zahl: 1 };
  }

  const startzutaten = s => { for (const [id, zahl] of [['salz', 3], ['kartoffel', 2], ['kraeuter', 1]]) { const i = { typ: 'zutat', id, zahl }; einlagern(s.rucksack, i) || einlagern(s.kuehlbox, i); } };
  function neu() {
    const s = { version: 5, geld: 15, kunden: {}, auftraege: [], naechster: 4, besitz: ['rute:allround', 'schnur:normal', 'skin:bambus', ...Object.entries(KLEIDER).flatMap(([k, l]) => l.filter(x => x.preis === 0).map(x => k + ':' + x.id))], koeder: {}, stand: leer(9), wagen: leer(Math.ceil(KATALOG.length / 9) * 9), bestellung: null, hunger: 80, boosts: [], rucksack: leer(PLAETZE), kuehlbox: leer(PLAETZE), topf: leer(3), ergebnis: null, fangbuch: {},
      ausruestung: { rute: 'allround', schnur: 'normal', koeder: 'wurm', skin: null }, aussehen: { ...START } };
    einlagern(s.rucksack, { typ: 'gericht', id: 'butterbrot', guete: 'gut' });
    if (root.AUSBAU) root.AUSBAU.laden(s, null, gueltig); startzutaten(s); welt(s, null); return s;
  }
  // Uhrzeit, Wetter und Spielautomat verwalten ihren Teil des Spielstands selbst
  const welt = (s, roh) => { if (root.WETTER) root.WETTER.laden(s, roh); if (root.GLUECK) root.GLUECK.laden(s, roh); if (root.TAL) root.TAL.laden(s, roh); };
  // Ergänzt fehlende Felder eines gespeicherten Spielstands, verwirft Ungültiges, übernimmt ältere Versionen
  function laden(roh) {
    const s = neu();
    if (!roh || ![1, 2, 3, 4, 5].includes(roh.version)) return s;
    if (root.AUSBAU) root.AUSBAU.laden(s, roh, gueltig); // zuerst, die Kühlbox kann größer sein
    if (Number.isFinite(roh.hunger)) s.hunger = clamp(roh.hunger, 0, 100);
    if (Array.isArray(roh.boosts)) s.boosts = roh.boosts.filter(b => b && b.rest > 0 && REZEPTE.some(r => r.id === b.id && r.boost)).slice(0, maxBoosts(s));
    Object.assign(s.ausruestung, roh.ausruestung); Object.assign(s.aussehen, roh.aussehen);
    if (Array.isArray(roh.besitz)) for (const k of roh.besitz) if (!s.besitz.includes(k) && gibt(k)) s.besitz.push(k);
    for (const k of KOEDER) { const n = Math.floor(+(roh.koeder || {})[k.id] || 0); if (k.preis && n > 0) s.koeder[k.id] = n; }
    const aus = s.ausruestung;
    if (roh.version < 4) { // Früher war alles umsonst: Was gerade benutzt wird, bleibt dem Spieler
      for (const [kat, id] of [['rute', aus.rute], ['schnur', aus.schnur], ['skin', aus.skin]]) if (!s.besitz.includes(kat + ':' + id) && KATALOG.some(x => x.key === kat + ':' + id)) s.besitz.push(kat + ':' + id);
      if (KOEDER.some(k => k.id === aus.koeder && k.preis)) s.koeder[aus.koeder] = KOEDERPACK;
    }
    const an = s.aussehen;
    if (roh.version < 5) { const f = FRUEHER[an.outfit]; if (f) Object.keys(START).slice(0, 5).forEach((k, i) => { an[k] = f[i]; if (!besitzt(s, k, f[i])) s.besitz.push(k + ':' + f[i]); }); }
    delete an.outfit; for (const k in START) if (!besitzt(s, k, an[k])) an[k] = START[k];
    if (root.AUFTRAEGE) root.AUFTRAEGE.laden(s, roh);
    if (!besitzt(s, 'rute', aus.rute)) aus.rute = 'allround'; if (!besitzt(s, 'schnur', aus.schnur)) aus.schnur = 'normal'; if (!besitzt(s, 'skin', aus.skin)) aus.skin = 'bambus'; if (!besitzt(s, 'koeder', aus.koeder)) aus.koeder = 'wurm';
    if (roh.version === 1) { for (const g of roh.gerichte || []) { const i = { typ: 'gericht', id: g.id, guete: g.guete }; if (gueltig(i)) einlagern(s.rucksack, i); } return s; }
    for (const k of ['rucksack', 'kuehlbox', 'wagen']) if (Array.isArray(roh[k])) s[k] = s[k].map((_, i) => gueltig(roh[k][i]) ? roh[k][i] : null);
    if (roh.version < 3) startzutaten(s);
    if (Number.isFinite(roh.geld)) s.geld = Math.max(0, Math.round(roh.geld)); welt(s, roh);
    const b = roh.bestellung; if (b && b.waren) { s.bestellung = { waren: korbPruefen(s, Object.fromEntries(Object.entries(b.waren).map(([k, n]) => [k.includes(':') ? k : 'zutat:' + k, n])), true), rest: clamp(+b.rest || 0, 0, LIEFERZEIT), da: !!b.da }; if (s.bestellung.da && !s.wagen.some(Boolean)) s.bestellung = null; }
    // Was beim Schließen noch auf der Kochstelle oder am Stand lag, kommt zurück
    for (const i of [...(roh.topf || []), ...(roh.stand || []), roh.ergebnis]) if (gueltig(i)) einlagern(s.rucksack, i) || einlagern(s.kuehlbox, i);
    for (const a in roh.fangbuch || {}) if (FISCHE[a]) s.fangbuch[a] = roh.fangbuch[a];
    return s;
  }
  /* ---------- Handel ---------- */
  const wert = f => Math.max(1, Math.round((2 + f.kg * KILOPREIS[f.art]) * (f.shiny ? SHINY_WERT : 1) * (root.AUSBAU ? root.AUSBAU.rauchWert(f) : 1)));
  // Verkauft alle Fische aus den Fächern, liefert den Erlös
  // Mit platz nur diesen einen. Eine gute Tasche hält frisch und bringt mehr
  const erloes = (s, f) => Math.round(wert(f) * (1 + werte(s).frisch));
  function verkaufen(s, faecher, platz) { let sum = 0; faecher.forEach((i, k) => { if (i && i.typ === 'fisch' && (platz === undefined || platz === k)) { sum += erloes(s, i); faecher[k] = null; } }); s.geld += sum; return sum; }
  const gibt = key => { const [k, id] = key.split(':'); return KATALOG.some(x => x.key === key) || !!(KLEIDER[k] && KLEIDER[k].some(x => x.id === id)); };
  // Köder verbrauchen sich, alles andere gehört einem für immer
  const besitzt = (s, kat, id) => kat === 'koeder' ? id === 'wurm' || s.koeder[id] > 0 : s.besitz.includes(kat + ':' + id);
  // Manches liefert der Laden erst ab einer Hüttenstufe. bezahlt: schon bestellte Ware kommt immer an
  const gesperrt = (s, w) => root.AUSBAU && root.AUSBAU.ab(w) > root.AUSBAU.stufe(s) ? root.AUSBAU.ab(w) : 0;
  const korbPruefen = (s, k, bezahlt) => { const r = {}; for (const z of KATALOG) { const n = clamp(Math.floor(+k[z.key] || 0), 0, z.max); if (n && (bezahlt || !gesperrt(s, z)) && (z.max > 1 || !besitzt(s, z.kat, z.id))) r[z.key] = n; } return r; };
  const summe = korb => { const w = KATALOG.reduce((a, z) => a + z.preis * (korb[z.key] || 0), 0); return w ? w + LIEFERGEBUEHR : 0; };
  // Ausrüstung aus dem Lieferwagen übernehmen
  function annehmen(s, i) { if (i.kat === 'koeder') s.koeder[i.id] = (s.koeder[i.id] || 0) + i.zahl * KOEDERPACK; else if (!besitzt(s, i.kat, i.id)) s.besitz.push(i.kat + ':' + i.id); }
  // Ein Fisch hat den Köder genommen. true: Das war der letzte, ab jetzt ist wieder ein Wurm dran
  function koederWeg(s) { const k = s.ausruestung.koeder; if (k === 'wurm') return false; s.koeder[k]--; if (s.koeder[k] > 0) return false; delete s.koeder[k]; s.ausruestung.koeder = 'wurm'; return true; }
  // korb: {key: anzahl} -> true, wenn bezahlt und unterwegs. Es fährt immer nur eine Lieferung
  function bestellen(s, korb) {
    const waren = korbPruefen(s, korb), p = summe(waren); if (!p || s.bestellung || p > s.geld) return false;
    s.geld -= p; s.bestellung = { waren, rest: LIEFERZEIT, da: false }; return true;
  }
  // Der Wagen steht am Parkplatz: Ware in seine Fächer legen
  function ankunft(s) { const b = s.bestellung; if (!b || b.da) return; for (const key in b.waren) { const [kat, id] = key.split(':'), zahl = b.waren[key]; einlagern(s.wagen, kat === 'zutat' ? { typ: 'zutat', id, zahl } : { typ: 'ware', kat, id, zahl }); } b.da = true; }
  // Leer geräumt: Der Wagen darf wieder fahren
  function abfahrt(s) { if (!s.bestellung || !s.bestellung.da || s.wagen.some(Boolean)) return false; s.bestellung = null; return true; }

  // Trägt einen Fang ein und meldet, was daran besonders ist
  function eintragen(s, f) {
    const b = s.fangbuch[f.art] || { zahl: 0, kg: 0, cm: 0, shiny: 0 }, neuArt = !b.zahl, rekord = !neuArt && f.kg > b.kg;
    b.zahl++; b.kg = Math.max(b.kg, f.kg); b.cm = Math.max(b.cm, f.cm); if (f.shiny) b.shiny++;
    s.fangbuch[f.art] = b; return { neuArt, rekord };
  }
  function werte(s) {
    const r = finde(RUTEN, s.ausruestung.rute), l = finde(SCHNUERE, s.ausruestung.schnur);
    const w = { wurf: r.wurf, kraft: r.kraft + l.kraft, gefuehl: r.gefuehl, biss: 1 + l.biss, glueck: 1, tempo: 1, hunger: 1, frisch: finde(KLEIDER.tasche, s.aussehen.tasche).frisch || 0, netz: finde(KLEIDER.kescher, s.aussehen.kescher).netz || 0 };
    for (const b of s.boosts) { const z = finde(REZEPTE, b.id).boost; w[z.wert] += z.plus; }
    if (root.WETTER && s.welt) { w.biss *= root.WETTER.beisslaune(s); w.glueck += root.WETTER.glueck(s); }
    if (root.AUSBAU) root.AUSBAU.wirkung(s, w);
    w.hunger = Math.max(0.25, w.hunger);
    if (s.hunger <= 0) w.tempo *= 0.7;
    w.rennen = s.hunger >= 15;
    return w;
  }

  // aktiv: 0 sitzen, 1 gehen/stehen, 2 rennen
  function zeit(s, sek, aktiv) {
    const last = aktiv === 0 ? 0.5 : aktiv === 2 ? 2 : 1;
    if (s.bestellung) s.bestellung.rest = Math.max(0, s.bestellung.rest - sek);
    s.hunger = clamp(s.hunger - HUNGER_PRO_SEK * last * werte(s).hunger * sek, 0, 100);
    for (const b of s.boosts) b.rest -= sek;
    const vorbei = s.boosts.filter(b => b.rest <= 0);
    if (vorbei.length) s.boosts = s.boosts.filter(b => b.rest > 0);
    return vorbei.map(b => finde(REZEPTE, b.id).name);
  }

  const passt = (f, b) => !f.rauch && (!b.gruppe || FISCHE[f.art].gruppe === b.gruppe) && (!b.arten || b.arten.includes(f.art)) && (!b.abKg || f.kg >= b.abKg) && (b.shiny ? f.shiny : !f.shiny);
  // Welches Gericht ergibt der Inhalt der Kochstelle? -> {rezept} oder {grund}
  function rezeptAus(topf, ort) {
    const fische = topf.filter(i => i && i.typ === 'fisch'), zutaten = topf.filter(i => i && i.typ === 'zutat').map(i => i.id).sort().join();
    if (!fische.length && !zutaten) return { grund: '' };
    // speziellere Rezepte stehen hinten und gehen vor
    for (const r of [...REZEPTE].reverse()) {
      if (r.zutaten.slice().sort().join() !== zutaten || r.braucht.length !== fische.length) continue;
      const frei = fische.slice();
      if (!r.braucht.every(b => { const k = frei.findIndex(f => passt(f, b)); if (k < 0) return false; frei.splice(k, 1); return true; })) continue;
      return ort === 'feuer' && r.ort !== 'feuer' ? { grund: 'Das geht nur am Herd in der Hütte.' } : { rezept: r };
    }
    return { grund: fische.some(f => f.shiny) ? 'Ein Shiny ist zu schade dafür. Er gehört ins Schimmermahl mit Honig.' : 'Daraus wird noch kein Gericht.' };
  }
  // Leichteste passende Fische aus den angegebenen Lagern: [{lager, platz}] oder null
  function sucheFische(rezept, lager) {
    const frei = []; lager.forEach(l => l.forEach((i, platz) => { if (i && i.typ === 'fisch') frei.push({ lager: l, platz, i }); }));
    frei.sort((a, b) => a.i.kg - b.i.kg);
    const wahl = [];
    for (const b of rezept.braucht) { const k = frei.findIndex(f => passt(f.i, b)); if (k < 0) return null; wahl.push(frei.splice(k, 1)[0]); }
    return wahl;
  }
  // Ein Stück von jeder Zutat: [{lager, platz}], fehlende stehen als Zutat in fehlt
  function sucheZutaten(rezept, lager) {
    const wahl = [], fehlt = [];
    for (const id of rezept.zutaten) { let t = null; for (const l of lager) { const platz = l.findIndex(i => i && i.typ === 'zutat' && i.id === id); if (platz >= 0) { t = { lager: l, platz }; break; } } t ? wahl.push(t) : fehlt.push(finde(ZUTATEN, id)); }
    return { wahl, fehlt };
  }
  // Leert die Kochstelle und legt das fertige Gericht ins Ergebnisfach. treffer: 0 bis 3 im Kochspiel
  function kochen(s, ort, treffer) {
    const { rezept: r } = rezeptAus(s.topf, ort); if (!r || s.ergebnis) return null;
    s.topf = leer(3);
    return s.ergebnis = { typ: 'gericht', id: r.id, guete: r.ohneKochen ? 'gut' : treffer >= 3 ? 'perfekt' : treffer >= 1 ? 'gut' : 'angebrannt' };
  }
  function essen(s, faecher, platz) {
    const g = faecher[platz]; if (!g || g.typ !== 'gericht') return null;
    faecher[platz] = null;
    const r = finde(REZEPTE, g.id), schlecht = g.guete === 'angebrannt';
    s.hunger = clamp(s.hunger + r.satt * (schlecht ? 0.5 : 1), 0, 100);
    if (r.boost && !schlecht) {
      s.boosts = s.boosts.filter(b => b.id !== r.id);
      if (s.boosts.length >= maxBoosts(s)) s.boosts.shift(); // das älteste Gericht weicht
      s.boosts.push({ id: r.id, rest: r.minuten * 60 * (g.guete === 'perfekt' ? 1.5 : 1) * (root.AUSBAU ? root.AUSBAU.boostDauer(s) : 1) });
    }
    return { rezept: r, guete: g.guete };
  }
  root.REGELN = { FISCHE, RUTEN, SCHNUERE, KOEDER, ZUTATEN, KLEIDER, erloes, DESIGNS, STUFEN, KATALOG, KOEDERPACK, besitzt, annehmen, koederWeg, gesperrt, STAPEL, LIEFERGEBUEHR, REZEPTE, PLAETZE, wert, verkaufen, summe, bestellen, ankunft, abfahrt, nimm, sucheZutaten, MAX_BOOSTS, finde, fisch, neu, laden, eintragen, einlagern, gueltig, werte, zeit, rezeptAus, sucheFische, kochen, essen };
})(typeof globalThis !== 'undefined' ? globalThis : this);
