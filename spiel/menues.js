/* menues.js - Oberfläche: Schnellleiste, Hunger, Inventar-Boxen mit Fächern, Kochstelle, Angelwand, Kleiderschrank, Angel-Anzeige.
 * makeMenus({s, geaendert, aussehen, kochpose, gegessen, zu}); s ist der Spielstand aus regeln.js, dort stehen alle Regeln.
 * Bedienung der Fächer: Klick nimmt auf und legt ab, Umschalt+Klick verschiebt, Rechtsklick isst ein Gericht. */
window.makeMenus = function (o) {
  const R = REGELN, A = AUFTRAEGE, G = GLUECK, W = WETTER, H = AUSBAU, T = TAL, s = o.s, ton = (n, p) => o.klang && o.klang(n, p), $url = id => SYMBOLE.url(id);
  const el = (tag, p = {}, ...k) => { const e = document.createElement(tag); for (const a in p) a in e ? e[a] = p[a] : e.setAttribute(a, p[a]); e.append(...k.flat().filter(x => x !== null && x !== undefined && x !== false)); return e; };
  const zahl = (v, n = 1) => v.toFixed(n).replace('.', ',');
  const uhr = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const bildEl = (id, gr) => el('img', { src: $url(id), alt: '', draggable: false, ...(gr ? { width: gr, height: gr } : {}) });

  document.head.append(el('style', { textContent: `
  :root{--fach:46px}
  .fach{position:relative;width:var(--fach);height:var(--fach);padding:0;border:3px solid;border-color:#8a6b45 #efdcb4 #efdcb4 #8a6b45;border-radius:0;background:#c9ad80;display:grid;place-items:center;flex:none}
  .fach:hover,.fach:focus-visible{background:#dfc79c;outline:2px solid #fff8e6;outline-offset:-5px}
  .fach img{width:100%;height:100%;pointer-events:none;user-select:none}
  .fach.an{border-color:var(--accent);background:#f3dba6}.fach.aus img{filter:grayscale(1);opacity:.4}
  .fach i{position:absolute;right:2px;bottom:0;font:700 12px/1.2 "Segoe UI",sans-serif;color:#fff;text-shadow:0 0 3px #2b1c12,0 0 3px #2b1c12,1px 1px 0 #2b1c12;pointer-events:none}
  .fach.perfekt::after{content:"";position:absolute;inset:0;box-shadow:inset 0 0 0 2px #ffd24a;pointer-events:none}
  .fach.angebrannt img{filter:brightness(.45) saturate(.6)}
  .gitter{display:grid;grid-template-columns:repeat(9,var(--fach));gap:2px}
  .zeile{display:flex;gap:2px;flex-wrap:wrap}
  #leiste{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:2;display:grid;gap:5px;width:max-content}
  #leiste .gitter{background:#5d442d;padding:3px;border:3px solid var(--ink);border-radius:4px}
  #leiste .oben{display:flex;justify-content:space-between;align-items:flex-end;gap:12px}
  #satt{display:flex;flex-direction:row-reverse}#satt img{width:25px;height:25px;margin-left:-3px}
  #satt.leer{animation:wackeln .5s infinite alternate}@keyframes wackeln{to{transform:translateY(2px)}}
  #boosts{display:flex;gap:5px}#boosts span{display:flex;align-items:center;gap:3px;background:var(--paper);border:2px solid var(--ink);border-radius:4px;padding:0 6px 0 1px;font-size:13px;font-weight:600}
  #tipp{position:fixed;left:50%;bottom:122px;transform:translateX(-50%);z-index:2;background:var(--paper);border:2px solid var(--ink);border-radius:5px;padding:5px 12px;font-weight:600;pointer-events:none;white-space:nowrap}
  #meld{position:fixed;left:50%;top:118px;transform:translateX(-50%);z-index:12;background:var(--ink);color:#fff;border-radius:5px;padding:8px 14px;max-width:min(480px,90vw);text-align:center;pointer-events:none}
  #konto{display:flex;gap:6px}#konto span{display:flex;align-items:center;gap:5px;background:var(--paper);border:2px solid var(--ink);border-radius:5px;padding:2px 9px 2px 5px;font-weight:700}#konto [hidden]{display:none}
  .ware{display:grid;grid-template-columns:44px 1fr 48px 34px 26px 34px;gap:8px;align-items:center;margin-bottom:4px}.ware img{width:44px;height:44px}.ware button{padding:0;height:34px}.ware button img{width:26px;height:26px;display:block;margin:auto}.ware button:disabled,.kasse button:disabled{opacity:.45;cursor:default}.ware b{text-align:center}
  .regal{max-height:max(150px,calc(100vh - 270px));overflow:auto;padding:2px}.regal small{display:block;font-size:13px;line-height:1.3}.ware .einmal{grid-column:3/-1;height:auto;padding:7px 4px;font-weight:700}.ware b{display:block}
  .karten{display:grid;grid-template-columns:repeat(auto-fill,minmax(122px,1fr));gap:8px}.karte{--s:#8a6b45;display:grid;justify-items:center;gap:1px;padding:0 4px 6px;border:3px solid var(--s);background:#fbf3e2;color:var(--ink)}.karte img{width:78px;height:78px}.karte b{font-size:14px;line-height:1.2;min-height:34px;display:grid;align-items:center;text-align:center}.karte small{color:var(--s);font-weight:700}.karte span{font-weight:700}
  .s1{--s:#2f6d9c}.s2{--s:#7d3fa3}.s3{--s:#9a6200;background:linear-gradient(160deg,#fff6d8,#f7d98c)}.karte[aria-pressed=true]{background:#dcebc4;color:var(--ink);outline:3px solid var(--accent)}.karte:disabled{opacity:.6;cursor:default}
  .fach .schloss{position:absolute;right:1px;bottom:1px;width:24px;height:24px}.fach.aus .schloss img{filter:none;opacity:1}
  .karte em{font-size:12px;font-style:normal}.platz{display:grid;gap:3px}.preis{padding:1px 0;font-size:12px;font-weight:700;width:var(--fach);white-space:nowrap;overflow:hidden}
  .auftraege{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(310px,84vw),1fr));gap:8px;width:min(940px,88vw);max-height:calc(100vh - 220px);overflow:auto}.auftraege .teil{margin:0;display:grid;gap:6px;align-content:start}.auftraege .kasse{margin-top:4px;align-self:end}
  .kopf{display:grid;grid-template-columns:62px 1fr;gap:10px;align-items:center}.kopf b,.kopf small{display:block}.sterne{display:flex}.fremd img{filter:brightness(0);opacity:.35}
  .posten{display:grid;grid-template-columns:40px 1fr auto auto;gap:8px;align-items:center;font-size:14px}.posten small{color:#3f6a2c;font-weight:700}.lohn{display:flex;align-items:center;gap:5px;font-weight:700;font-size:18px}
  .xp{height:12px;border:2px solid var(--ink);background:#fff6e0}.xp i{display:block;height:100%;background:#d99a1e}
  #ziele{display:grid;gap:4px;justify-items:end;pointer-events:none}#ziele div{display:flex;align-items:center;gap:7px;background:var(--paper);border:2px solid var(--ink);border-radius:5px;padding:1px 8px 1px 3px;font-size:14px;font-weight:700}#ziele span{display:flex;align-items:center;gap:2px}#ziele .voll{color:#3f7a2c}
  .walzen{display:flex;gap:10px;justify-content:center;padding:14px;background:#7a3324;border:4px solid var(--ink);border-radius:8px;box-shadow:inset 0 0 0 4px #d9a53c}.walzen div{width:116px;height:116px;background:#fff6df;border:4px solid var(--ink);border-radius:5px;overflow:hidden;display:grid;place-items:center}.walzen img{width:104px;height:104px}.walzen .laeuft img{filter:blur(2.5px)}.walzen .treffer{background:#ffe08a;box-shadow:inset 0 0 0 4px #e0912b}
  .automat{display:grid;grid-template-columns:auto 232px;gap:14px;align-items:start}.gewinne{display:grid;gap:3px;font-size:14px}.gewinne div{display:flex;align-items:center;gap:1px}.gewinne b{margin-left:auto}.gewinne img{width:28px;height:28px}.ergebnis{min-height:26px;text-align:center;font-weight:700;font-size:17px;margin:10px 0}
  .fach .marke{position:absolute;left:0;bottom:0;width:20px;height:20px}.fach.gart>i{bottom:7px}.fach.gart>img{filter:sepia(.5) brightness(.8)}.fach .gar{position:absolute;left:0;right:0;bottom:0;height:7px;background:#2b1c12}.fach .gar b{display:block;height:100%;background:#e8963c}
  .bauplan{width:min(900px,88vw);max-height:calc(100vh - 190px);overflow:auto}.bauplan h3{display:flex;align-items:center;gap:8px;font-size:16px!important}.bauplan h3 small{font-weight:400}.bauten{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(250px,80vw),1fr));gap:8px}
  .bau{display:grid;grid-template-columns:60px 1fr;gap:8px;align-content:space-between;background:#fbf3e2;border:3px solid #8a6b45;padding:7px}.bau>img{width:60px;height:60px}.bau b,.bau small{display:block}.bau small{font-size:13px;line-height:1.3}.bau button{grid-column:1/-1;font-weight:700}.bau button:disabled{opacity:.6;cursor:default}.bau.fertig{background:#dcebc4;border-color:#6d8f4a}.bau.zu{opacity:.62}
  .huettenkopf{display:grid;grid-template-columns:92px 1fr;gap:12px;align-items:center}.huettenkopf img{width:92px;height:92px}
  .kasse{display:flex;justify-content:space-between;align-items:center;gap:14px;border-top:3px solid var(--ink);margin-top:10px;padding-top:10px}.kasse button{font-weight:700;padding:8px 14px}
  #tipp:empty,#meld:empty{display:none}#dunkel:not([hidden])~#meld{top:14px}#angel.oben:not([hidden])~#meld{top:auto;bottom:128px}
  #dunkel{position:fixed;inset:0;z-index:6;background:rgba(43,28,18,.42);display:grid;place-items:center;overflow:auto;padding:10px}
  #dunkel.seite{background:none;place-items:center end;pointer-events:none}
  #dunkel[hidden]{display:none}
  #box{pointer-events:auto;background:#e6d2a8;border:4px solid var(--ink);border-radius:6px;box-shadow:inset 3px 3px 0 #f8ebca,inset -3px -3px 0 #b8986a;padding:14px;max-width:100%}
  #dunkel.seite #box{width:350px;max-height:calc(100vh - 28px);overflow:auto}
  #box header{display:flex;align-items:center;gap:10px;margin:-14px -14px 12px;padding:8px 14px;background:var(--thema);border-bottom:4px solid var(--ink)}
  #box header img{width:42px;height:42px}#box header h2{margin:0;font-size:21px;flex:1}
  #box h3{margin:12px 0 5px;font-size:14px}#box p{margin:4px 0}
  #box .teil{background:color-mix(in srgb,var(--thema) 42%,#e6d2a8);border:3px solid;border-color:#b8986a #f8ebca #f8ebca #b8986a;padding:10px;margin-bottom:4px}
  .kueche{display:grid;grid-template-columns:auto 1fr;gap:14px}
  .herd{display:flex;align-items:center;gap:12px;justify-content:center}
  .herd .unten{display:grid;justify-items:center;gap:3px}.herd .unten img{width:34px;height:34px}
  .herd>img{width:44px;height:36px}
  .gross{--fach:62px}
  .text{min-height:42px;font-size:14px;line-height:1.4;text-align:center;margin-top:8px}
  .rezepte{display:grid;grid-template-columns:repeat(3,var(--fach));gap:2px}
  .stil{display:grid;grid-template-columns:auto 170px;gap:18px}
  .wert{display:flex;justify-content:space-between;align-items:center;font-size:14px;margin:7px 0}
  .wert span:last-child{display:flex;gap:2px}.wert u{width:9px;height:15px;border:2px solid var(--ink);background:#fff6e0}.wert u.voll{background:#d8862b}
  .wahl{display:block;width:100%;text-align:left;margin-bottom:5px;padding:7px 10px}.wahl b{display:block}.wahl small{font-size:13px}
  .reihe{display:flex;flex-wrap:wrap;gap:6px}.farbe{width:36px;height:36px;padding:0}.farbe[aria-pressed=true]{outline:3px solid var(--accent);outline-offset:2px}
  .ruehr{position:relative;height:34px;width:100%;border:3px solid var(--ink);background:linear-gradient(90deg,#9cc4d4,#f3d27a 35%,#f3d27a 65%,#d1492a);margin:4px 0 8px;overflow:hidden}
  .ruehr u{position:absolute;top:0;bottom:0;background:#5f9a4a;border:solid var(--ink);border-width:0 2px}.ruehr i{position:absolute;top:0;bottom:0;width:6px;margin-left:-3px;background:var(--ink)}
  #hand{position:fixed;left:0;top:0;width:46px;height:46px;z-index:14;pointer-events:none}#hand[hidden]{display:none}
  #info{position:fixed;left:0;top:0;z-index:15;pointer-events:none;background:#2f2018;color:#fff3da;border:2px solid #b98a4d;border-radius:4px;padding:6px 10px;font-size:14px;line-height:1.35;max-width:270px}#info[hidden]{display:none}
  #info b{display:block}#info .gold{color:#ffd76a}
  #angel{position:fixed;left:50%;bottom:122px;transform:translateX(-50%);z-index:3;width:min(460px,92vw);background:var(--paper);border:3px solid var(--ink);border-radius:6px;padding:10px 14px;text-align:center;font-weight:600}
  #angel[hidden]{display:none}#angel.oben{bottom:auto;top:104px}
  #angel .kraft{height:20px;border:3px solid var(--ink);background:#fff;overflow:hidden;margin-top:6px}#angel .kraft i{display:block;height:100%;background:linear-gradient(90deg,#8bb35a,#e9b23c 65%,#cf4a2a);background-size:426px 100%}
  #balken{position:relative;height:42px;border:3px solid var(--ink);background:linear-gradient(90deg,#c43d22,#e8a03c 28%,#efd27d 40%,#efd27d 60%,#e8a03c 72%,#c43d22);margin:8px 0}
  #balken u{position:absolute;top:0;bottom:0;background:#6ba34f;border:solid var(--ink);border-width:0 3px}#balken img{position:absolute;width:46px;height:46px;top:-5px;margin-left:-23px}
  .streifen{display:grid;grid-template-columns:78px 1fr;gap:8px;align-items:center;font-size:13px;text-align:left;margin-top:4px}
  .streifen div{height:13px;border:2px solid var(--ink);background:#fff;overflow:hidden}.streifen i{display:block;height:100%}
  #fang{position:fixed;right:5vw;top:50%;transform:translateY(-50%);z-index:5;width:290px;background:var(--paper);border:4px solid var(--ink);border-radius:6px;padding:16px;text-align:center}
  #fang[hidden]{display:none}#fang h2{margin:4px 0;font-size:22px}#fang img{width:150px;height:150px}#fang.shiny{background:linear-gradient(135deg,#ffe2f1,#fff3c4 40%,#c9f5e6 70%,#ddd3ff)}
  #fang p{margin:4px 0}#fang .marke{display:inline-block;background:var(--ink);color:#fff;border-radius:4px;padding:1px 8px;font-size:13px}
  @media (max-width:900px),(max-height:640px){:root{--fach:38px}.gross{--fach:48px}#tipp,#angel{bottom:108px}.stil{gap:10px}}` }));

  /* ---------- Beschreibung und Symbol eines Gegenstands ---------- */
  const symbol = i => i.typ === 'ware' ? i.kat + ':' + i.id : i.typ === 'fisch' ? `fisch:${i.art}${i.shiny ? ':shiny' : ''}` : `${i.typ}:${i.id}`;
  // Katalog mit Beschreibungen; Designs nur, wenn es das Modell dazu gibt
  const DESIGNS = R.DESIGNS.filter(d => RODS.some(r => r.id === d.id)).map(d => ({ ...d, text: RODS.find(r => r.id === d.id).text }));
  const ware = key => { const w = R.KATALOG.find(x => x.key === key); return w.kat === 'skin' ? { ...w, text: (RODS.find(r => r.id === w.id) || {}).text } : R.KLEIDER[w.kat] ? { ...w, text: kleidText(w.kat, w) } : w; };
  const nutzen = x => x.frisch ? `${Math.round(x.frisch * 100)} % mehr Geld am Stand` : x.netz ? `Drill ${Math.round(x.netz * 100)} % kürzer` : '';
  const kleidText = (kat, x) => { const k = window.KLEIDUNG && KLEIDUNG[kat].find(y => y.id === x.id); return [k && k.text, nutzen(x) && nutzen(x) + '.'].filter(Boolean).join(' '); };
  const PLATZ = { hut: 'Hüte', oberteil: 'Oberteile', hose: 'Hosen', stiefel: 'Stiefel', tasche: 'Taschen', kescher: 'Kescher' };
  const dollar = n => n.toLocaleString('de-DE') + ' $';
  const guete = { perfekt: 'Perfekt gelungen', gut: 'Gut gelungen', angebrannt: 'Angebrannt' };
  function beschreibe(i) {
    if (i.typ === 'fisch') return [(i.shiny ? 'Shiny ' : i.rauch ? 'Geräuchert: ' : '') + R.FISCHE[i.art].name, `${i.cm} cm, ${zahl(i.kg, 2)} kg`, i.shiny && 'Extrem selten', i.garzeit > 0 && `Räuchert noch ${uhr(Math.ceil(i.garzeit))}`, `Verkaufswert: ${dollar(R.erloes(s, i))}`, ...A.gesucht(s, i).map(n => `Gesucht von ${n}`)];
    if (i.typ === 'ware') { const w = ware(i.kat + ':' + i.id); return [w.name, i.kat === 'koeder' ? `Köder, ${i.zahl * R.KOEDERPACK} Stück` : w.text, 'Klick: mitnehmen']; }
    if (i.typ === 'zutat') return [R.finde(R.ZUTATEN, i.id).name, i.id === 'holzspaene' ? 'Für den Räucherofen und zum Kochen' : 'Zum Kochen'];
    const r = R.finde(R.REZEPTE, i.id), a = i.guete === 'angebrannt';
    return [r.name, guete[i.guete], `Sättigung ${a ? r.satt / 2 : r.satt}`, r.boost && !a && `${r.boost.text} (${zahl(r.minuten * (i.guete === 'perfekt' ? 1.5 : 1) * H.boostDauer(s), 1)} Min.)`, 'Rechtsklick: essen'];
  }
  const info = el('div', { id: 'info', hidden: true }), hand = el('img', { id: 'hand', hidden: true, alt: '' });
  function zeigeInfo(z, e) {
    if (!z || !z.filter(Boolean).length) { info.hidden = true; return; }
    const [t, ...r] = z.filter(Boolean); info.replaceChildren(el('b', { textContent: t, className: /^Shiny/.test(t) ? 'gold' : '' }), ...r.map(x => el('div', { textContent: x }))); info.hidden = false; folge(e);
  }
  let mx = 0, my = 0;
  function folge(e) {
    if (e && e.clientX !== undefined) { mx = e.clientX; my = e.clientY; }
    hand.style.transform = `translate(${mx - 23}px,${my - 23}px)`;
    if (!info.hidden) info.style.transform = `translate(${Math.min(mx + 16, innerWidth - info.offsetWidth - 6)}px,${Math.max(6, Math.min(my + 14, innerHeight - info.offsetHeight - 6))}px)`;
  }
  addEventListener('pointermove', folge);
  const hinweis = (e, f) => { e.onpointerenter = v => zeigeInfo(f(), v); e.onpointerleave = () => zeigeInfo(null); e.onfocus = () => { if (e.matches(':focus-visible')) { const b = e.getBoundingClientRect(); zeigeInfo(f(), { clientX: b.right, clientY: b.bottom }); } }; e.onblur = () => zeigeInfo(null); return e; };

  /* ---------- Fächer ---------- */
  let gehalten = null, offen = null, ort = 'herd', spiel = null, mt = 0, zt = 0;
  function fach(lager, platz, regel = {}) {
    const i = lager[platz], b = el('button', { type: 'button', className: 'fach ' + (i && i.guete || ''), 'aria-label': i ? beschreibe(i)[0] : 'Leeres Fach' }, i && bildEl(symbol(i)), i && i.typ === 'fisch' && el('i', { textContent: i.kg >= 10 ? Math.round(i.kg) : zahl(i.kg) }), i && i.typ === 'zutat' && i.zahl > 1 && el('i', { textContent: i.zahl }), i && i.kat === 'koeder' && el('i', { textContent: i.zahl * R.KOEDERPACK }), i && i.rauch && el('span', { className: 'marke' }, bildEl('ui:rauch')));
    b.onclick = e => { regel.klick ? regel.klick(e) : klick(lager, platz, e, regel); };
    b.oncontextmenu = e => { e.preventDefault(); if (i && i.typ === 'gericht') iss(lager, platz); };
    return hinweis(b, () => lager[platz] && !gehalten ? beschreibe(lager[platz]) : null);
  }
  function klick(lager, platz, e, regel) {
    const i = lager[platz];
    if (gehalten || i) ton(gehalten || e.shiftKey ? 'ablegen' : 'aufnehmen');
    if (e.shiftKey && i && !gehalten) { if (regel.schnell) regel.schnell(platz); fertig(); return; }
    if (gehalten && regel.erlaubt && !regel.erlaubt(gehalten.i)) { meldung(regel.grund); return; }
    if (gehalten && gehalten.i.typ === 'zutat') { // Stapel auffüllen; auf die Kochstelle kommt immer nur ein Stück
      const g = gehalten.i, topf = lager === s.topf, gleich = i && i.typ === 'zutat' && i.id === g.id;
      if (topf && i && g.zahl > 1) return;
      const n = topf && !i ? 1 : !topf && gleich ? Math.min(g.zahl, R.STAPEL - i.zahl) : 0;
      if (n) { lager[platz] = { ...g, zahl: (i ? i.zahl : 0) + n }; if (g.zahl > n) gehalten.i = { ...g, zahl: g.zahl - n }; else gehalten = null; fertig(); return; }
    }
    if (gehalten) { lager[platz] = gehalten.i; gehalten = i ? { i, lager, platz: null } : null; }
    else if (i) { lager[platz] = null; gehalten = { i, lager, platz }; }
    fertig();
  }
  const fertig = () => { zeigeInfo(null); if (!gehalten) o.geaendert(); seite(); leiste(); };
  // Gehaltenes nie verlieren: zurück ins alte Fach, sonst ins nächste freie
  function ablegen() {
    if (!gehalten) return; const { i, lager, platz } = gehalten; gehalten = null;
    if (platz !== null && lager !== s.topf && lager[platz] === null) lager[platz] = i; else R.einlagern(s.rucksack, i) || R.einlagern(s.kuehlbox, i) || (s.topf[s.topf.indexOf(null)] = i);
  }
  const schiebe = (von, nach) => p => { if (R.einlagern(nach, von[p])) von[p] = null; else meldung('Dort ist kein Platz mehr.'); };
  function rucksack(regel) {
    const f = p => fach(s.rucksack, p, regel), nr = (a, b) => Array.from({ length: b - a }, (_, k) => f(a + k));
    return [el('h3', { textContent: 'Rucksack' }), el('div', { className: 'gitter' }, nr(9, 27)), el('div', { className: 'gitter', style: 'margin-top:8px' }, nr(0, 9))];
  }

  /* ---------- Boxen ---------- */
  const THEMA = { kuehlbox: ['#a9d0dc', 'ui:kuehlbox', 'Kühlbox'], herd: ['#eeb067', 'ui:topf', 'Herd'], feuer: ['#e08a4c', 'ui:lagerfeuer', 'Lagerfeuer'], rucksack: ['#d3ab74', 'ui:rucksack', 'Rucksack'], tisch: ['#dba887', 'gericht:fischsuppe', 'Esstisch'], verkauf: ['#8fc3b8', 'ui:stand', 'Fischstand'], telefon: ['#e6bd5c', 'ui:telefon', 'Krämerladen anrufen'], wagen: ['#9fc4b4', 'ui:lieferwagen', 'Lieferwagen'], ausruestung: ['#a9bd90', 'ui:angel', 'Angelwand'], kleider: ['#c9a3b4', 'ui:kleider', 'Kleiderschrank'], automat: ['#dd8f5a', 'ui:automat', 'Anglerglück'], bauplan: ['#8fb2cf', 'ui:bauplan', 'Hütte ausbauen'], ofen: ['#c98a5e', 'bau:ofen', 'Räucherofen'], trophaeen: ['#d8b34f', 'ui:trophaee', 'Trophäenwand'] };
  function rahmen(th, ...inhalt) {
    const [farbe, sym, titel] = THEMA[th], y = box.scrollTop;
    box.style.setProperty('--thema', farbe); dunkel.className = th === 'kleider' ? 'seite' : '';
    box.replaceChildren(el('header', {}, bildEl(sym), el('h2', { textContent: titel }), el('button', { type: 'button', textContent: 'Schließen (Esc)', onclick: schliesse })), ...inhalt.flat().filter(Boolean));
    box.scrollTop = y;
  }
  const knopf = (t, f, p = {}) => el('button', { type: 'button', textContent: t, onclick: f, ...p });
  const pips = (n, v, max = 7) => el('div', { className: 'wert' }, el('span', { textContent: n }), el('span', { 'aria-label': `${v} von ${max}` }, Array.from({ length: max }, (_, i) => el('u', { className: i < v ? 'voll' : '' }))));
  const werteTafel = () => { const w = R.werte(s); return el('div', {}, pips('Wurfweite', w.wurf), pips('Schnurkraft', w.kraft), pips('Gefühl', w.gefuehl), el('div', { className: 'wert' }, el('span', { textContent: 'Bisse' }), el('b', { textContent: Math.round(w.biss * 100) + ' %' })), el('div', { className: 'wert' }, el('span', { textContent: 'Shiny-Chance' }), el('b', { textContent: `${zahl(w.glueck, w.glueck % 1 ? 1 : 0)}-fach` }))); };

  let korb = {}, regal = 'zutat', platz = 'hut', reiter = 'laden';
  const lagerAlle = () => [s.stand, s.rucksack, s.kuehlbox], sterne = n => el('span', { className: 'sterne', role: 'img', 'aria-label': `Stufe ${n} von ${A.MAX_STUFE}` }, Array.from({ length: A.MAX_STUFE }, (_, i) => bildEl(i < n ? 'ui:stern' : 'ui:stern0', 20)));
  const geldZeile = () => el('span', { style: 'display:flex;align-items:center;gap:5px;font-weight:700' }, bildEl('ui:muenze', 26), `Du hast ${dollar(s.geld)}`);
  function standLaden(kopf) {
    const f = s.stand.filter(Boolean), sum = f.reduce((a, i) => a + R.erloes(s, i), 0), regel = { erlaubt: i => i.typ === 'fisch', grund: 'Hier werden nur Fische gekauft.' }, bonus = R.werte(s).frisch;
    const verkaufe = p => { ablegen(); const e = R.verkaufen(s, s.stand, p); if (e) ton('verkauf'); if (e) meldung(`Verkauft für ${dollar(e)}.`); fertig(); };
    rahmen('verkauf', kopf, el('div', { className: 'teil' }, el('p', { textContent: 'Leg Fische auf den Stand. Der Knopf darunter verkauft nur diesen einen.' }),
      el('div', { className: 'gitter' }, s.stand.map((i, p) => el('div', { className: 'platz' }, fach(s.stand, p, { ...regel, schnell: schiebe(s.stand, s.rucksack) }), el('button', { type: 'button', className: 'preis', textContent: i ? dollar(R.erloes(s, i)) : '', style: i ? '' : 'visibility:hidden', 'aria-label': i ? `${beschreibe(i)[0]} für ${dollar(R.erloes(s, i))} verkaufen` : '', onclick: () => verkaufe(p) })))),
      bonus > 0 && el('small', { textContent: `Tasche und Hüttenausbau bringen dir hier ${Math.round(bonus * 100)} % mehr Geld.` }),
      el('div', { className: 'kasse' }, geldZeile(), knopf(f.length > 1 ? `Alle ${f.length} verkaufen für ${dollar(sum)}` : f.length ? `Verkaufen für ${dollar(sum)}` : 'Verkaufen', () => verkaufe(), { disabled: !f.length }))),
      rucksack({ schnell: p => { if (s.rucksack[p].typ === 'fisch') schiebe(s.rucksack, s.stand)(p); else meldung(regel.grund); } }));
  }
  const postenName = p => (p.shiny ? 'Shiny, egal welche Art' : R.FISCHE[p.art].name) + (p.abKg ? ` ab ${zahl(p.abKg, p.abKg % 1 ? 1 : 0)} kg` : '');
  const kundeKopf = (k, extra) => el('div', { className: 'kopf' }, bildEl('kunde:' + k.id, 62), el('div', {}, el('b', { textContent: k.name }), sterne(A.stand(s, k.id).stufe), el('small', { textContent: extra })));
  function standAuftraege(kopf) {
    const gib = a => { ablegen(); const k = A.kunde(a.kunde), e = A.liefern(s, a, lagerAlle()); if (!e) return; ton(e.stufe ? 'stufe' : e.fertig ? 'auftragfertig' : 'ablegen'); if (e.hinweis) ton('hinweis'); if (!e.fertig) meldung(`${k.name} nimmt ${e.fische === 1 ? 'den Fisch' : `die ${e.fische} Fische`}. Der Rest fehlt noch.`);
      else meldung([`${k.name} zahlt dir ${dollar(e.geld)}.`, e.stufe && `Jetzt Stufe ${e.stufe}: größere Aufträge, mehr Geld.`, e.geschenk && `Geschenk: ${stueckName(e.geschenk)}! Du findest es im Kleiderschrank.`, e.hinweis && `Unter der Hand: ${e.hinweis.text}`, ...e.neu.map(n => `Neue Kundschaft: ${n.name}.`)].filter(Boolean).join(' ')); fertig(); };
    rahmen('verkauf', kopf, el('div', { className: 'auftraege' }, s.auftraege.map(a => { const k = A.kunde(a.kunde), v = A.vorrat(a, lagerAlle()), n = v.reduce((x, y) => x + y, 0), fertigt = a.posten.every((p, i) => p.da + v[i] >= p.zahl);
      return el('div', { className: 'teil' }, kundeKopf(k, `„${k.sprueche[a.spruch]}“`), a.posten.map((p, i) => el('div', { className: 'posten' }, bildEl(p.shiny ? 'ui:stern' : 'fisch:' + p.art, 40), el('span', { textContent: `${p.zahl}x ${postenName(p)}` }), el('b', { textContent: `${p.da} von ${p.zahl}` }), el('small', { textContent: p.da >= p.zahl ? 'Erledigt' : v[i] ? `${v[i]} dabei` : '' }))),
        el('div', { className: 'kasse' }, el('span', { className: 'lohn' }, bildEl('ui:geldtopf', 30), dollar(a.lohn)), el('span', { className: 'reihe' }, knopf('Absagen', () => { const w = A.absagen(s, a); meldung(`Auftrag abgesagt.` + (w ? ` Für die abgegebenen Fische bekommst du ${dollar(w)}.` : '')); fertig(); }, { style: 'font-weight:400' }), knopf(fertigt ? 'Auftrag abschließen' : n ? `${n} Fisch${n > 1 ? 'e' : ''} abgeben` : 'Nichts dabei', () => gib(a), { disabled: !n })))); })),
      !s.auftraege.length && el('div', { className: 'teil', style: 'width:min(460px,84vw)' }, el('p', { textContent: 'Gerade wartet niemand. Bald kommt wieder Kundschaft vorbei.' })), el('p', { style: 'max-width:640px' }, el('small', { textContent: 'Fische aus Rucksack und Kühlbox zählen mit. Abgegeben werden immer die leichtesten, die passen.' })));
  }
  const stueckName = key => { const [k, id] = key.split(':'); return R.KLEIDER[k].find(x => x.id === id).name; };
  // Aus dem Wasser gefischte Sachen zurückgeben
  const fund = k => { const g = T.fundVon(s, k.id); return g ? el('div', { className: 'kasse' }, bildEl('gut:' + g, 40), el('span', { textContent: T.GUT[g].name }), knopf('Zurückgeben', () => { const e = T.zurueck(s, k.id, Math.random); ton('verkauf'); meldung(`${k.name} freut sich: ${dollar(e.geld)} Finderlohn.` + (e.hinweis ? ` Und verrät dir: ${e.hinweis.text}` : '')); fertig(); })) : ''; };
  function standKunden(kopf) {
    rahmen('verkauf', kopf, el('div', { className: 'auftraege' }, A.KUNDEN.map(k => {
      if (!A.kommt(s, k)) return el('div', { className: 'teil fremd' }, el('div', { className: 'kopf' }, bildEl('kunde:' + k.id, 62), el('div', {}, el('b', { textContent: 'Noch unbekannt' }), el('small', { textContent: `Kommt nach ${k.ab} erledigten Aufträgen. Du hast ${A.erledigt(s)}.` }))));
      const q = A.stand(s, k.id), hat = s.besitz.includes(k.geschenk), ziel = A.SCHRITTE[q.stufe - 1];
      return el('div', { className: 'teil' }, kundeKopf(k, k.rolle), el('div', { className: 'xp' }, el('i', { style: `width:${ziel ? q.punkte / ziel * 100 : 100}%` })), el('small', { textContent: ziel ? `Noch ${ziel - q.punkte} ${ziel - q.punkte === 1 ? 'Auftrag' : 'Aufträge'} bis Stufe ${q.stufe + 1}` : `Höchste Stufe, ${q.erledigt} Aufträge erledigt` }),
        el('div', { className: 'posten' }, bildEl(hat ? k.geschenk : 'ui:geschenk', 34), el('span', { textContent: hat ? `Geschenk: ${stueckName(k.geschenk)}` : `Geschenk auf Stufe ${A.GESCHENK_AB}` })), fund(k)); })));
  }
  const seiten = {    verkauf() {
      const reiterZeile = el('div', { className: 'reihe', style: 'margin-bottom:8px' }, [['laden', 'Verkaufen'], ['auftrag', `Aufträge (${s.auftraege.length})`], ['kunden', 'Kundschaft']].map(([id, t]) => knopf(t, () => { ablegen(); reiter = id; seite(); }, { 'aria-pressed': reiter === id })));
      ({ laden: standLaden, auftrag: standAuftraege, kunden: standKunden })[reiter](reiterZeile);
    },
    telefon() {
      const b = s.bestellung, sum = R.summe(korb), alt = box.querySelector('.regal'), y = alt && alt.dataset.r === regal ? alt.scrollTop : 0;
      if (b) { rahmen('telefon', el('div', { className: 'teil', style: 'width:min(420px,80vw)' }, el('p', { textContent: b.da ? 'Der Lieferwagen steht schon am Parkplatz. Räum ihn hinten aus, dann kannst du neu bestellen.' : 'Deine Bestellung ist unterwegs. Der Wagen hält auf dem Parkplatz neben der Hütte.' }), el('div', { className: 'zeile' }, Object.entries(b.waren).map(([key, n]) => { const w = ware(key); return hinweis(el('div', { className: 'fach' }, bildEl(key), el('i', { textContent: w.kat === 'koeder' ? n * R.KOEDERPACK : n > 1 ? n : '' })), () => [w.name]); })))); return; }
      const setze = (key, n) => { if (n > 0) korb[key] = n; else delete korb[key]; seite(); };
      const einmal = w => { const hat = R.besitzt(s, w.kat, w.id), drin = !!korb[w.key]; const zu = !hat && R.gesperrt(s, w); return { hat, drin, zu, text: zu ? `Ab Hüttenstufe ${zu}` : hat ? 'Gehört dir' : drin ? 'Im Korb' : dollar(w.preis), klick: () => setze(w.key, drin ? 0 : 1) }; };
      const zeile = w => { const n = korb[w.key] || 0, e = w.max > 1 && !R.gesperrt(s, w) ? null : einmal(w); return el('div', { className: 'ware' }, bildEl(w.key), el('span', {}, el('b', { textContent: w.name + (w.kat === 'koeder' ? ` (${R.KOEDERPACK} Stück)` : ''), style: 'text-align:left' }), w.text && el('small', { textContent: w.text + (w.kat === 'rute' ? ` Wurf ${w.wurf}, Kraft ${w.kraft}, Gefühl ${w.gefuehl}.` : '') })),
        e ? knopf(e.text, e.klick, { disabled: e.hat || !!e.zu, className: 'einmal', 'aria-pressed': e.drin, 'aria-label': `${w.name}: ${e.text}` }) : [el('span', { textContent: dollar(w.preis) }), el('button', { type: 'button', 'aria-label': `${w.name} weniger`, disabled: !n, onclick: () => setze(w.key, n - 1) }, bildEl('ui:minus')), el('b', { textContent: n }), el('button', { type: 'button', 'aria-label': `${w.name} mehr`, disabled: n >= w.max, onclick: () => setze(w.key, n + 1) }, bildEl('ui:plus'))]); };
      const karte = w => { const e = einmal(w); return el('button', { type: 'button', className: `karte s${w.stufe}${e.zu ? ' zu' : ''}`, disabled: e.hat || !!e.zu, 'aria-pressed': e.drin, onclick: e.klick, title: w.text }, bildEl(w.key), el('b', { textContent: w.name }), el('small', { textContent: R.STUFEN[w.stufe] }), nutzen(w) && el('em', { textContent: nutzen(w) }), el('span', { textContent: e.text })); };
      const liste = kat => R.KATALOG.filter(w => w.kat === kat), stueck = Object.values(korb).reduce((a, n) => a + n, 0);
      const inhalt = { zutat: () => liste('zutat').map(zeile), ausr: () => [['Ruten', 'rute'], ['Schnüre', 'schnur'], ['Köder', 'koeder']].flatMap(([t, k]) => [el('h3', { textContent: t }), ...liste(k).map(zeile)]), kleid: () => [el('div', { className: 'reihe', style: 'margin-bottom:8px' }, Object.entries(PLATZ).map(([id, t]) => knopf(t, () => { platz = id; seite(); }, { 'aria-pressed': platz === id }))), el('div', { className: 'karten' }, liste(platz).map(w => karte(ware(w.key))))], skin: () => el('div', { className: 'karten' }, liste('skin').filter(w => DESIGNS.some(d => d.id === w.id)).map(w => karte(ware(w.key)))) };
      const r = el('div', { className: 'regal' }, inhalt[regal]()); r.dataset.r = regal;
      rahmen('telefon', el('div', { className: 'reihe', style: 'margin-bottom:8px' }, [['zutat', 'Zutaten'], ['ausr', 'Ausrüstung'], ['skin', 'Ruten-Designs'], ['kleid', 'Kleidung']].map(([id, t]) => knopf(t, () => { regal = id; seite(); }, { 'aria-pressed': regal === id }))),
        el('div', { className: 'teil', style: `width:min(${regal === 'skin' || regal === 'kleid' ? 830 : 560}px,88vw)` }, r,
          el('div', { className: 'kasse' }, geldZeile(), el('small', { textContent: stueck ? `${stueck} im Korb, Lieferung ${dollar(R.LIEFERGEBUEHR)}` : `Lieferung: ${dollar(R.LIEFERGEBUEHR)}` }), knopf(sum ? `Bestellen für ${dollar(sum)}` : 'Bestellen', () => { if (R.bestellen(s, korb)) { korb = {}; ton('bestellt'); meldung('Bestellt! Der Lieferwagen macht sich auf den Weg.'); fertig(); } }, { disabled: !sum || sum > s.geld }))),
        sum > s.geld && el('p', { textContent: `Dir fehlen noch ${dollar(sum - s.geld)}. Verkauf ein paar Fische am Stand neben der Hütte.` }));
      r.scrollTop = y;
    },
    wagen() {
      const nimmWare = p => { const i = s.wagen[p]; R.annehmen(s, i); s.wagen[p] = null; return beschreibe(i)[0]; };
      const alles = () => { ablegen(); ton('aufnehmen'); let neu = 0; s.wagen.forEach((i, p) => { if (!i) return; if (i.typ === 'ware') { nimmWare(p); neu++; } else if (R.einlagern(s.rucksack, i)) s.wagen[p] = null; }); if (s.wagen.some(Boolean)) meldung('Dein Rucksack ist voll. Bring erst etwas in die Kühlbox.'); else if (neu) meldung('Deine neuen Sachen sind jetzt in der Hütte: Angelsachen an der Angelwand, Kleidung im Schrank.'); fertig(); };
      const voll = s.wagen.some(Boolean), letzte = s.wagen.reduce((a, i, p) => i ? p : a, 0), plaetze = (Math.floor(letzte / 9) + 1) * 9;
      const f = p => { const i = s.wagen[p], ist = i && i.typ === 'ware'; return fach(s.wagen, p, { erlaubt: x => x.typ === 'zutat', grund: 'Der Fahrer nimmt nur seine eigene Ware zurück.', schnell: schiebe(s.wagen, s.rucksack), ...(ist ? { klick() { if (gehalten) return; const wo = R.KLEIDER[i.kat] ? 'liegt jetzt im Kleiderschrank' : 'hängt jetzt an der Angelwand'; meldung(`${nimmWare(p)} ${wo} in der Hütte.`); fertig(); } } : {}) }); };
      rahmen('wagen', el('div', { className: 'teil' }, el('div', { className: 'gitter' }, Array.from({ length: plaetze }, (_, p) => f(p))), el('div', { className: 'kasse' }, el('span', { textContent: voll ? 'Der Fahrer wartet, bis alles ausgeladen ist.' : 'Alles ausgeladen. Gute Fahrt!' }), knopf('Alles ausladen', alles, { disabled: !voll }))), rucksack({}));
    },
    kuehlbox() {
      const n = s.kuehlbox.filter(Boolean).length;
      rahmen('kuehlbox', el('div', { className: 'teil' }, el('p', { textContent: `Hier lagerst du Fische und Essen. Belegt: ${n} von ${s.kuehlbox.length}.` }), el('div', { className: 'gitter' }, s.kuehlbox.map((_, p) => fach(s.kuehlbox, p, { schnell: schiebe(s.kuehlbox, s.rucksack) })))), rucksack({ schnell: schiebe(s.rucksack, s.kuehlbox) }));
    },
    rucksack() {
      const a = s.ausruestung, f = (sym, z) => hinweis(el('div', { className: 'fach' }, bildEl(sym)), () => z);
      const g = (l, id) => { const x = R.finde(l, id); return [x.name, x.text]; }, b = s.fangbuch;
      rahmen('rucksack', el('div', { className: 'teil stil' }, el('div', {}, el('h3', { textContent: 'Angelausrüstung', style: 'margin-top:0' }), el('div', { className: 'zeile' }, f('rute:' + a.rute, g(R.RUTEN, a.rute)), f('schnur:' + a.schnur, g(R.SCHNUERE, a.schnur)), f('koeder:' + a.koeder, [...g(R.KOEDER, a.koeder), a.koeder !== 'wurm' && `Noch ${s.koeder[a.koeder]} Stück`])),
        el('h3', { textContent: 'Fangbuch' }), el('div', { className: 'zeile' }, Object.keys(R.FISCHE).map(k => { const c = b[k], e = f('fisch:' + k + (c && c.shiny ? ':shiny' : ''), c ? [R.FISCHE[k].name, `${c.zahl} gefangen`, `Rekord: ${zahl(c.kg, 2)} kg, ${c.cm} cm`, c.shiny ? `Shinys: ${c.shiny}` : '', W.magText(k)] : ['Noch nicht gefangen', `Tipp: Versuch es hier: ${ANGELN.besterOrt(k)}`, W.magText(k)]); if (!c) e.classList.add('aus'); return e; })),
        el('h3', { textContent: 'Talberühmtheiten' }), el('div', { className: 'zeile' }, T.PROMIS.map(p => { const q = T.stand(s, p.id), kennt = q.hinweise || q.zahl, e = f(kennt ? 'promi:' + p.id : 'ui:fragefisch', q.zahl ? [p.name, p.text, `Gefangen: ${zahl(q.kg, 2)} kg, ${q.cm} cm`, ...T.bekannt(s, p)] : kennt ? [p.name, p.text, ...T.bekannt(s, p)] : ['Noch ein Gerücht', 'Kunden und Flaschenpost verraten dir mehr.']); if (!q.zahl) e.classList.add('aus'); return e; })),
        s.tal.funde.length > 0 && [el('h3', { textContent: 'Gefunden, gehört jemandem' }), el('div', { className: 'zeile' }, s.tal.funde.map(g => f('gut:' + g, [T.GUT[g].name, 'Gib es am Fischstand unter Kundschaft zurück.'])))]), werteTafel()), rucksack({}));
    },
    tisch() {
      rahmen('tisch', el('div', { className: 'teil herd' }, el('div', { className: 'gross' }, fach([null], 0, { klick() { if (!gehalten) return; if (gehalten.i.typ !== 'gericht') { meldung('Roh schmeckt das nicht. Koche es zuerst.'); return; } const l = [gehalten.i]; gehalten = null; iss(l, 0); } })), el('p', { textContent: 'Leg ein Gericht auf den Teller, um es zu essen.' })), rucksack({ schnell: p => { if (s.rucksack[p].typ === 'gericht') iss(s.rucksack, p); } }));
    },
    kochen() {
      const e = R.rezeptAus(s.topf, ort), r = e.rezept, lager = ort === 'herd' ? [s.rucksack, s.kuehlbox] : [s.rucksack];
      const topfRegel = { erlaubt: i => i.typ !== 'gericht', grund: 'Das ist schon fertig gekocht.', schnell: p => schiebe(s.topf, s.rucksack)(p) };
      const mitte = spiel ? el('div', {}, el('p', { textContent: `Leertaste, wenn der Zeiger im grünen Bereich ist. Runde ${Math.min(3, spiel.runde + 1)} von 3, Treffer: ${spiel.treffer}` }), el('div', { className: 'ruehr' }, el('u', { style: `left:${spiel.von}%;width:${spiel.breit}%` }), spiel.zeiger = el('i')), knopf('Rühren (Leertaste)', ruehren))
        : el('div', {}, el('div', { className: 'zeile' }, R.ZUTATEN.map(z => { const n = lager.flat().reduce((a, i) => a + (i && i.typ === 'zutat' && i.id === z.id ? i.zahl : 0), 0); return hinweis(el('button', { type: 'button', className: 'fach' + (n ? '' : ' aus'), 'aria-label': `${z.name}, Vorrat ${n}`, onclick() { if (gehalten) return; if (!n) meldung(`${z.name} ist alle. Bestell mit T am Telefon nach.`); else if (!s.topf.includes(null)) meldung('Die Kochstelle ist voll.'); else { const [q] = R.sucheZutaten({ zutaten: [z.id] }, lager).wahl; R.einlagern(s.topf, R.nimm(q.lager, q.platz), 1); } fertig(); } }, bildEl('zutat:' + z.id), el('i', { textContent: n })), () => [z.name, `Vorrat: ${n}`, !n && 'Mit T am Telefon bestellen']); })),
          el('div', { className: 'text' }, r ? el('b', { textContent: r.name }) : (e.grund || 'Leg Fisch und Zutaten auf oder wähle links ein Rezept.'), r && el('div', { textContent: `Sättigung ${r.satt}` + (r.boost ? `, ${r.boost.text}` : '') })), knopf(r && r.ohneKochen ? 'Zubereiten' : 'Kochen', start, { disabled: !r || !!s.ergebnis }));
      rahmen(ort, el('div', { className: 'teil kueche' }, el('div', {}, el('h3', { textContent: 'Rezepte', style: 'margin-top:0' }), el('div', { className: 'rezepte' }, R.REZEPTE.filter(x => ort === 'herd' || x.ort === 'feuer').map(x => {
        const fischDa = R.sucheFische(x, [...lager, s.topf]), fehlt = R.sucheZutaten(x, [...lager, s.topf]).fehlt, da = fischDa && !fehlt.length;
        const b = el('button', { type: 'button', className: 'fach' + (da ? '' : ' aus') + (r === x ? ' an' : ''), disabled: !!spiel, 'aria-label': x.name, onclick: () => fuelle(x, lager) }, bildEl('gericht:' + x.id));
        return hinweis(b, () => [x.name, x.text, 'Braucht: ' + [...x.braucht.map(q => q.name), ...x.zutaten.map(q => R.finde(R.ZUTATEN, q).name)].join(', '), `Sättigung ${x.satt}`, x.boost && `${x.boost.text} (${x.minuten} Min.)`, !fischDa && 'Dir fehlt der passende Fisch', fehlt.length && 'Dir fehlt: ' + fehlt.map(z => z.name).join(', ')]);
      }))), el('div', {}, el('div', { className: 'herd' }, el('div', { className: 'unten' }, el('div', { className: 'zeile gross' }, s.topf.map((_, p) => fach(s.topf, p, spiel ? { klick() {} } : topfRegel))), bildEl(spiel ? 'ui:flamme' : 'ui:flamme0')), bildEl('ui:pfeil'),
        el('div', { className: 'gross' }, fach([s.ergebnis], 0, { klick(ev) { if (!s.ergebnis || gehalten) return; if (ev.shiftKey) { if (R.einlagern(s.rucksack, s.ergebnis)) s.ergebnis = null; else meldung('Dein Rucksack ist voll.'); } else { gehalten = { i: s.ergebnis, lager: s.rucksack, platz: null }; s.ergebnis = null; } fertig(); } }))), mitte)),
        rucksack({ schnell: p => { if (!spiel && s.rucksack[p].typ === 'fisch') schiebe(s.rucksack, s.topf)(p); } }));
    },
    ausruestung() {
      const a = s.ausruestung, setze = (k, v) => { a[k] = v; ton('ablegen'); o.geaendert(); o.aussehen(); seite(); };
      const schloss = SYMBOLE.ids.includes('ui:schloss');
      const reihe = (titel, l, k) => { const g = l.find(x => x.id === a[k]) || l[0]; return [el('h3', {}, titel + ': ', el('span', { textContent: g.name, style: 'font-weight:400' })), el('div', { className: 'zeile' }, l.map(x => {
        const hat = R.besitzt(s, k, x.id), n = k === 'koeder' && x.id !== 'wurm' && hat ? s.koeder[x.id] : 0;
        const b = el('button', { type: 'button', className: 'fach' + (a[k] === x.id ? ' an' : '') + (hat ? '' : ' aus'), 'aria-label': x.name + (hat ? '' : ', noch nicht gekauft'), 'aria-pressed': a[k] === x.id, onclick: () => hat ? setze(k, x.id) : meldung(`${x.name} kostet ${dollar(x.preis)}. Bestell mit T am Telefon.`) }, bildEl(k + ':' + x.id), n > 0 && el('i', { textContent: n }), !hat && schloss && el('span', { className: 'schloss' }, bildEl('ui:schloss')));
        return hinweis(b, () => [x.name, x.text, k === 'rute' && `Wurf ${x.wurf}, Kraft ${x.kraft}, Gefühl ${x.gefuehl}`, k === 'skin' && R.STUFEN[x.stufe], n > 0 && `Noch ${n} Stück`, !hat && `Kostet ${dollar(x.preis)}`]); }))]; };
      rahmen('ausruestung', el('div', { className: 'teil stil gross' }, el('div', { style: 'max-width:470px' }, reihe('Rute', R.RUTEN, 'rute'), reihe('Schnur', R.SCHNUERE, 'schnur'), reihe('Köder', R.KOEDER, 'koeder'), reihe('Design', DESIGNS, 'skin')), werteTafel()));
    },
    kleider() {
      const a = s.aussehen, setze = (k, v) => { a[k] = v; ton('umziehen'); o.geaendert(); o.aussehen(); seite(); };
      const farben = (l, k) => el('div', { className: 'reihe' }, l.map((f, i) => knopf('', () => setze(k, i), { className: 'farbe', style: `background:${f.color || f}`, 'aria-label': f.name || `Farbe ${i + 1}`, 'aria-pressed': a[k] === i })));
      const teil = (k, x) => {
        const hat = R.besitzt(s, k, x.id), von = x.preis === null && A.KUNDEN.find(q => q.geschenk === k + ':' + x.id), wie = von ? `Geschenk von ${A.kommt(s, von) ? von.name : 'einem Kunden'} auf Stufe ${A.GESCHENK_AB}` : `Kostet ${dollar(x.preis || 0)}, bestell mit T`;
        const b = el('button', { type: 'button', className: 'fach' + (a[k] === x.id ? ' an' : '') + (hat ? '' : ' aus'), 'aria-label': x.name + (hat ? '' : ', noch nicht im Schrank'), 'aria-pressed': a[k] === x.id, onclick: () => hat ? setze(k, x.id) : meldung(`${x.name}: ${wie}.`) }, bildEl(k + ':' + x.id), !hat && el('span', { className: 'schloss' }, bildEl(von ? 'ui:geschenk' : 'ui:schloss')));
        return hinweis(b, () => [x.name, kleidText(k, x), R.STUFEN[x.stufe], !hat && wie]);
      };
      rahmen('kleider', Object.entries(PLATZ).flatMap(([k, t]) => [el('h3', {}, t + ': ', el('span', { textContent: R.finde(R.KLEIDER[k], a[k]).name, style: 'font-weight:400' })), el('div', { className: 'zeile' }, R.KLEIDER[k].map(x => teil(k, x)))]),
        el('h3', { textContent: 'Hautton' }), farben(BODIES.skin, 'skin'), el('h3', { textContent: 'Frisur' }), el('div', { className: 'reihe' }, BODIES.hair.map(h => knopf(h.name, () => setze('hair', h.id), { 'aria-pressed': a.hair === h.id }))), el('h3', { textContent: 'Haarfarbe' }), farben(BODIES.hairColor, 'hairColor'));
    }
  };
  /* ---------- Spielautomat ---------- */
  let einsatz = 1, dreh = null, letzte = [1, 5, 4], ergebnis = '';
  const slotBild = i => bildEl('slot:' + G.SYMBOLE[i].id);
  seiten.automat = () => {
    const laeuft = !!dreh, frei = !laeuft && einsatz <= s.geld, zeile = (i, n, f) => el('div', {}, Array.from({ length: 3 }, (_, k) => k < n ? slotBild(i) : el('span', { style: 'width:28px;text-align:center', textContent: '?' })), el('b', { textContent: `${f}-fach` }));
    const plan = G.SYMBOLE.flatMap((x, i) => [[i, 3, x.drei], ...(x.zwei ? [[i, 2, x.zwei]] : [])]).sort((a, b) => b[2] - a[2]);
    const w = letzte.map((i, k) => el('div', { className: laeuft && !dreh.steht[k] ? 'laeuft' : !laeuft && dreh === null && ergebnis && treffer.includes(k) ? 'treffer' : '' }, slotBild(i)));
    rahmen('automat', el('div', { className: 'teil automat' }, el('div', {}, el('div', { className: 'walzen' }, w), el('div', { className: 'ergebnis', role: 'status', textContent: ergebnis }),
      el('div', { className: 'reihe', style: 'justify-content:center;align-items:center' }, 'Einsatz', G.EINSAETZE.map(n => knopf(dollar(n), () => { if (!dreh) { einsatz = n; ton('klick'); seite(); } }, { 'aria-pressed': einsatz === n, disabled: laeuft }))),
      el('div', { className: 'kasse' }, geldZeile(), knopf('Hebel ziehen (Leertaste)', ziehe, { disabled: !frei }))),
      el('div', { className: 'gewinne' }, el('b', { textContent: 'Gewinne', style: 'margin:0' }), plan.map(p => zeile(...p)), el('small', { textContent: `Drei Kronen bringen zusätzlich den Topf: ${dollar(Math.floor(s.automat.topf))}. Ganz gibt es ihn bei ${dollar(100)} Einsatz, sonst anteilig.` }))),
      !laeuft && !frei ? el('p', { textContent: 'Dafür reicht dein Geld nicht. Verkauf erst ein paar Fische.' }) : el('p', {}, el('small', { textContent: 'Nur Spielgeld. Auf Dauer behält der Automat ein wenig, mit Glück gehst du trotzdem reicher nach Hause.' })));
  };
  let treffer = [];
  function ziehe() {
    if (dreh) return; const e = G.drehe(s, einsatz, Math.random); if (!e) { ton('fehler'); return; }
    dreh = { e, t: 0, bild: 0, steht: [false, false, false] }; ergebnis = ''; treffer = []; o.geaendert(); ton('hebel'); ton('drehen', true); o.automat?.('drehe', e.walzen); seite();
  }
  // Ergebnis zeigen und auszahlen; auch wenn das Fenster mitten im Drehen geschlossen wird
  function drehFertig() {
    const { e, steht } = dreh; dreh = null; steht.forEach((x, k) => { if (!x) o.automat?.('stopp', k); }); letzte = e.walzen; const n = G.auszahlen(s); ton('drehen', false);
    treffer = n ? e.walzen.map((x, k) => x === e.sym ? k : -1).filter(k => k >= 0) : [];
    ergebnis = e.haupt ? `Hauptgewinn! ${dollar(n)}` : !n ? 'Leider nichts. Noch einmal?' : e.faktor === 1 ? 'Einsatz zurück' : `Gewonnen: ${dollar(n)}`;
    ton(e.haupt ? 'jackpot' : e.stufe ? 'gewinn' : n ? 'muenze' : 'niete', { kraft: Math.min(1, e.faktor / 80 + .15) }); o.automat?.('feiere', e.stufe); o.geaendert();
  }
  function drehBild(dt) {
    dreh.t += dt; dreh.bild += dt; let neu = false; const d = dreh;
    [.9, 1.5, 2.2].forEach((t, k) => { if (!d.steht[k] && d.t >= t) { d.steht[k] = true; letzte[k] = d.e.walzen[k]; ton('walze', { nr: k }); o.automat?.('stopp', k); neu = true; } });
    if (d.bild > .07) { d.bild = 0; neu = true; letzte = letzte.map((i, k) => d.steht[k] ? i : (i + 1 + Math.floor(Math.random() * 4)) % 6); }
    if (d.t >= 2.55) { drehFertig(); seite(); } else if (neu) box.querySelectorAll('.walzen div').forEach((q, k) => { q.className = d.steht[k] ? '' : 'laeuft'; q.firstChild.src = $url('slot:' + G.SYMBOLE[letzte[k]].id); });
  }
  /* ---------- Hüttenausbau ---------- */
  seiten.bauplan = () => {
    const n = H.stufe(s), neu = R.KATALOG.filter(w => H.ab(w) === n + 1), bild = i => bildEl(i < H.MAX + 1 ? 'huette:' + i : 'huette:5');
    const karte = t => { const fertigt = H.hat(s, t.id), g = H.grund(s, t);
      return el('div', { className: 'bau' + (fertigt ? ' fertig' : t.stufe > n ? ' zu' : '') }, bildEl('bau:' + t.id), el('span', {}, el('b', { textContent: t.name }), el('small', { textContent: t.text })), knopf(fertigt ? 'Gebaut' : g && g !== 'Zu wenig Geld' ? g : `Bauen für ${dollar(t.preis)}`, () => baue(t.id), { disabled: !!g })); };
    rahmen('bauplan', el('div', { className: 'teil bauplan' }, el('div', { className: 'huettenkopf' }, bild(n), el('div', {}, el('b', { textContent: `Stufe ${n}: ${H.NAMEN[n]}`, style: 'font-size:18px' }),
      el('p', { textContent: n < H.MAX ? `Bau alle drei Teile einer Stufe, dann steigt die Hütte auf. Es fehlen noch ${H.von(n).filter(t => !H.hat(s, t.id)).length}.` : 'Deine Hütte ist vollständig ausgebaut.' }),
      neu.length > 0 && el('p', {}, el('small', { textContent: `Stufe ${n + 1} schaltet ${neu.length} neue Waren im Krämerladen frei, zum Beispiel ${neu.slice(0, 3).map(w => w.name).join(', ')}.` })))),
      [1, 2, 3, 4].map(k => [el('h3', {}, `Stufe ${k}`, el('small', { textContent: k > n ? 'noch gesperrt' : k < n ? 'fertig' : '' })), el('div', { className: 'bauten' }, H.von(k).map(karte))]).flat()), el('div', { className: 'kasse' }, geldZeile()));
  };
  function baue(id) {
    const e = H.bauen(s, id); if (!e) return; ton('haemmern'); setTimeout(() => ton(e.stufe ? 'huettenstufe' : 'ausbau'), 900);
    meldung(e.stufe ? `${e.teil.name} gebaut. Deine Hütte ist jetzt Stufe ${e.stufe}: ${H.NAMEN[e.stufe]}! Im Krämerladen gibt es Neues.` : `${e.teil.name} gebaut.`); fertig();
  }
  const spaene = () => [s.rucksack, s.kuehlbox].flat().reduce((a, i) => a + (i && i.typ === 'zutat' && i.id === 'holzspaene' ? i.zahl : 0), 0);
  function raeuchere(i) {
    const g = H.aufhaengen(s, i, [s.rucksack, s.kuehlbox]); if (!g) { ton('raeuchern'); return true; }
    ton('fehler'); meldung({ voll: 'Alle Haken sind belegt.', holz: 'Du brauchst Räucherspäne. Bestell sie mit T am Telefon.', fisch: i.shiny ? 'Ein Shiny ist zu schade dafür. Häng ihn an die Trophäenwand.' : 'Hier kommen nur rohe Fische hinein.' }[g]); return false;
  }
  seiten.ofen = () => {
    const l = s.huette.ofen, haken = l.map((i, p) => { const b = fach(l, p, { klick() {
      if (gehalten) { if (raeuchere(gehalten.i)) gehalten = null; } else if (i && i.garzeit > 0) { meldung('Der Fisch räuchert noch.'); return; } else if (i) { if (R.einlagern(s.rucksack, i)) { l[p] = null; ton('aufnehmen'); } else meldung('Dein Rucksack ist voll.'); }
      fertig(); } }); if (i && i.garzeit > 0) { b.classList.add('gart'); b.append(el('span', { className: 'gar' }, el('b', { style: `width:${100 - i.garzeit / H.dauer(s) * 100}%` }))); } return b; });
    rahmen('ofen', el('div', { className: 'teil' }, el('p', { textContent: `Häng rohe Fische auf. Jeder braucht 1 Räucherspan und ${uhr(H.dauer(s))} Minuten, danach bringt er am Stand ${H.hat(s, 'edelrauch') ? 'doppelt so viel' : '60 % mehr'}.` }), el('div', { className: 'zeile gross', style: 'justify-content:center' }, haken),
      el('div', { className: 'kasse' }, el('span', { style: 'display:flex;align-items:center;gap:6px;font-weight:700' }, bildEl('zutat:holzspaene', 28), `${spaene()} Räucherspäne`), knopf('Fertige herausnehmen', () => { ablegen(); l.forEach((i, p) => { if (i && i.rauch && R.einlagern(s.rucksack, i)) l[p] = null; }); ton('aufnehmen'); if (l.some(i => i && i.rauch)) meldung('Dein Rucksack ist voll.'); fertig(); }, { disabled: !l.some(i => i && i.rauch) }))),
      rucksack({ schnell: p => { if (raeuchere(s.rucksack[p])) s.rucksack[p] = null; } }));
  };
  seiten.trophaeen = () => {
    const l = s.huette.wand, regel = { erlaubt: H.trophaeFaehig, grund: 'Hier hängen nur Shinys.', schnell: schiebe(l, s.rucksack) };
    rahmen('trophaeen', el('div', { className: 'teil' }, el('p', { textContent: 'Häng deine Shinys auf. Jede ausgestellte Art bringt dir am Stand 3 % mehr Geld.' }), el('div', { className: 'zeile gross', style: 'justify-content:center' }, l.map((_, p) => fach(l, p, regel))),
      el('p', { style: 'text-align:center' }, el('b', { textContent: `Zurzeit ${Math.round(H.ruhm(s) * 100)} % mehr Geld` }), !H.hat(s, 'wand2') && el('small', { textContent: ' Die große Trophäenwand hat sieben Plätze.' }))),
      rucksack({ schnell: p => { if (H.trophaeFaehig(s.rucksack[p])) { ton('trophaee'); schiebe(s.rucksack, l)(p); } else meldung(regel.grund); } }));
  };
  const seite = () => { if (offen) seiten[offen](); hand.hidden = !gehalten; if (gehalten) hand.src = $url(symbol(gehalten.i)); };

  /* ---------- Kochen ---------- */
  function fuelle(r, lager) {
    if (spiel) return; ablegen();
    s.topf.forEach((i, p) => { if (i && (R.einlagern(s.rucksack, i) || R.einlagern(s.kuehlbox, i))) s.topf[p] = null; });
    if (s.topf.some(Boolean)) { meldung('Rucksack und Kühlbox sind voll.'); fertig(); return; }
    const f = R.sucheFische(r, lager), z = R.sucheZutaten(r, lager);
    if (!f || z.fehlt.length) { meldung('Dir fehlt: ' + [...(f ? [] : r.braucht.map(b => b.name)), ...z.fehlt.map(q => q.name)].join(', ') + '.' + (z.fehlt.length ? ' Zutaten bestellst du mit T.' : '')); fertig(); return; }
    for (const x of f) { x.lager[x.platz] = null; R.einlagern(s.topf, x.i); }
    for (const q of z.wahl) R.einlagern(s.topf, R.nimm(q.lager, q.platz), 1);
    fertig();
  }
  function start() {
    const { rezept: r } = R.rezeptAus(s.topf, ort); if (!r || s.ergebnis) return;
    ablegen();
    if (r.ohneKochen) { R.kochen(s, ort, 0); fertig(); return; }
    spiel = { runde: 0, treffer: 0, t: Math.random() * 2 }; runde(); ton('kochen'); ton('brutzeln', true); o.kochpose(true); seite();
  }
  function runde() { spiel.breit = 26 - spiel.runde * 5 + (H.hat(s, 'gewuerz') ? 7 : 0); spiel.von = 15 + Math.random() * (70 - spiel.breit); }
  const zeigerPos = () => 50 + 50 * Math.sin(spiel.t * (1.7 + spiel.runde * .5));
  function ruehren() {
    if (!spiel) return;
    const p = zeigerPos(); const ja = p >= spiel.von && p <= spiel.von + spiel.breit; if (ja) spiel.treffer++; ton('ruehren', { treffer: ja });
    if (++spiel.runde < 3) { spiel.t = Math.random() * 2; runde(); seite(); return; }
    const g = R.kochen(s, ort, spiel.treffer); spiel = null; ton('brutzeln', false); o.kochpose(false);
    if (g) ton(g.guete === 'angebrannt' ? 'angebrannt' : 'fertig'); if (g) meldung({ perfekt: 'Perfekt! Der Boost hält eineinhalbmal so lange.', gut: 'Lecker geworden.', angebrannt: 'Angebrannt. Das macht nur halb so satt und gibt keinen Boost.' }[g.guete]);
    fertig();
  }
  function iss(lager, platz) {
    const e = R.essen(s, lager, platz); if (!e) return;
    o.gegessen(); ton('essen'); meldung(e.guete === 'angebrannt' ? `${e.rezept.name} gegessen. Schmeckt etwas verkohlt.` : `${e.rezept.name} gegessen.` + (e.rezept.boost ? ` ${e.rezept.boost.text}.` : ''));
    fertig();
  }

  /* ---------- Feste Anzeigen ---------- */
  const satt = el('div', { id: 'satt', role: 'img' }, Array.from({ length: 10 }, () => el('img', { alt: '' }))), boosts = el('div', { id: 'boosts' }), schnell = el('div', { className: 'gitter' });
  const unten = el('div', { id: 'leiste' }, el('div', { className: 'oben' }, boosts, satt), schnell);
  const tipp = el('div', { id: 'tipp' }), meld = el('div', { id: 'meld', role: 'status' }), box = el('section', { id: 'box', role: 'dialog' }), dunkel = el('div', { id: 'dunkel', hidden: true }, box);
  const angel = el('div', { id: 'angel', hidden: true }), fang = el('div', { id: 'fang', hidden: true });
  const geld = el('span', { title: 'Geld' }, bildEl('ui:muenze', 24), el('b')), liefer = el('span', { hidden: true }, bildEl('ui:lieferwagen', 26), el('b')), wetter = el('span', {}, el('img', { width: 26, height: 26, alt: '' }), el('b')), dann = el('span', { hidden: true }, el('small', { textContent: 'Danach' }), el('img', { width: 24, height: 24, alt: '' })), konto = el('div', { id: 'konto' }, liefer, dann, wetter, geld), ziele = el('div', { id: 'ziele' });
  document.getElementById('right').append(konto, ziele);
  document.body.append(unten, tipp, angel, fang, dunkel, meld, hand, info);
  dunkel.onpointerdown = e => { if (e.target === dunkel && !gehalten && offen !== 'kleider') schliesse(); };
  function meldung(t) { meld.textContent = t; clearTimeout(mt); mt = setTimeout(() => meld.textContent = '', 4500); }
  function leiste() { schnell.replaceChildren(...Array.from({ length: 9 }, (_, p) => { const f = fach(s.rucksack, p, { klick: () => benutze(p) }); f.append(el('i', { textContent: p + 1, style: 'left:3px;top:0;right:auto;bottom:auto;opacity:.85' })); f.tabIndex = -1; return f; })); }
  function benutze(p) { const i = s.rucksack[p]; if (!i) return; if (i.typ === 'gericht') iss(s.rucksack, p); else if (i.typ === 'zutat') meldung('Das ist eine Zutat. Koch etwas daraus.'); else meldung('Rohen Fisch isst du nicht. Koche ihn am Herd oder am Lagerfeuer.'); }
  function oeffne(id, wo) { if (id === 'verkauf') reiter = wo || 'laden'; else if (wo) ort = wo; offen = id; ton('auf'); dunkel.hidden = false; tipp.textContent = ''; box.scrollTop = 0; seite(); box.querySelector('button')?.focus({ preventScroll: true }); }
  function schliesse() {
    if (!offen) return; ablegen();
    if (spiel) { spiel = null; ton('brutzeln', false); o.kochpose(false); }
    if (dreh) { drehFertig(); meldung(ergebnis); } ergebnis = ''; treffer = []; ton('zu');
    s.topf.forEach((i, p) => { if (!i) return; if (R.einlagern(s.rucksack, i) || R.einlagern(s.kuehlbox, i)) s.topf[p] = null; });
    s.stand.forEach((i, p) => { if (i && (R.einlagern(s.rucksack, i) || R.einlagern(s.kuehlbox, i))) s.stand[p] = null; });
    if (s.ergebnis && R.einlagern(s.rucksack, s.ergebnis)) s.ergebnis = null;
    offen = null; dunkel.hidden = true; hand.hidden = true; zeigeInfo(null); document.activeElement?.blur?.(); o.geaendert(); leiste(); o.zu();
  }
  leiste();

  /* ---------- Angel-Anzeige ---------- */
  let teile = null, art = '';
  function angelAnzeige(a) {
    const neu = a ? a.phase : ''; angel.hidden = !a || neu === 'fang' || neu === 'flug' || neu === 'zug';
    if (neu !== art) {
      art = neu; teile = {}; angel.className = neu === 'drill' ? 'oben' : '';
      if (neu === 'ausholen') angel.replaceChildren('Loslassen zum Auswerfen', el('div', { className: 'kraft' }, teile.k = el('i')));
      else if (neu === 'warten') angel.replaceChildren(teile.t = el('span'));
      else if (neu === 'drill') angel.replaceChildren('Mit A und D in der Mitte halten', el('div', { id: 'balken' }, teile.z = el('u'), teile.f = bildEl('ui:haken')), el('div', { className: 'streifen' }, 'Eingeholt', el('div', {}, teile.e = el('i', { style: 'background:#6ba34f' })), 'Spannung', el('div', {}, teile.s = el('i'))));
    }
    if (!a) return;
    if (neu === 'ausholen') teile.k.style.width = a.kraft * 100 + '%';
    if (neu === 'warten' && teile.t.textContent !== a.text) teile.t.textContent = a.text;
    if (neu === 'drill') {
      const d = a.d; teile.z.style.left = 50 - d.zone * 50 + '%'; teile.z.style.width = d.zone * 100 + '%'; teile.f.style.left = 50 + d.x * 50 + '%';
      teile.e.style.width = d.fang * 100 + '%'; teile.s.style.width = d.spannung * 100 + '%'; teile.s.style.background = d.spannung > .66 ? '#c43d22' : d.spannung > .33 ? '#e8a03c' : '#d9c06a';
      angel.style.marginLeft = d.spannung > .6 ? Math.sin(performance.now() / 18) * (d.spannung - .5) * 7 + 'px' : 0;
    } else angel.style.marginLeft = 0;
  }
  // Fund aus dem Wasser: Bild, Name, Text und ein Knopf
  function zeigeFund(bild, name, text, marke, weiter) {
    fang.hidden = false; fang.className = ''; fang.replaceChildren(bildEl(bild), el('h2', { textContent: name }), el('p', { textContent: text }), marke && el('p', {}, el('span', { className: 'marke', textContent: marke })), el('div', { className: 'reihe', style: 'justify-content:center;margin-top:12px' }, knopf('Weiter (E)', () => weiter())));
  }
  function zeigeFang(f, b, weiter) {
    fang.hidden = !f; if (!f) return; fang.className = f.shiny ? 'shiny' : '';
    fang.replaceChildren(bildEl(symbol(f)), el('h2', { textContent: (f.shiny ? 'Shiny ' : '') + R.FISCHE[f.art].name }), el('p', { textContent: `${f.cm} cm, ${zahl(f.kg, 2)} kg` }), (b.neuArt || b.rekord) && el('p', {}, el('span', { className: 'marke', textContent: b.neuArt ? 'Neue Art im Fangbuch' : 'Neuer Rekord' })),
      el('div', { className: 'reihe', style: 'justify-content:center;margin-top:12px' }, knopf('Behalten (E)', () => weiter(true)), knopf('Freilassen (F)', () => weiter(false))));
  }

  const nummer = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(n => 'Digit' + (n + 1));
  return {
    get offen() { return offen; }, get kocht() { return !!spiel; }, get haelt() { return !!gehalten; }, oeffne, schliesse, meldung, leiste, angelAnzeige, zeigeFang, zeigeFund, neuZeichnen: () => { if (offen) seite(); leiste(); }, ablegen,
    tipp(t) { if (tipp.textContent !== t) tipp.textContent = t; },
    sichtbar(an) { unten.style.display = konto.style.display = ziele.style.display = an ? '' : 'none'; if (!an) { tipp.textContent = ''; angelAnzeige(null); } },
    // true: Taste wurde vom Menü verbraucht
    taste(code) {
      if (!offen) { const n = nummer.indexOf(code); if (n < 0) return false; benutze(n); return true; }
      if (code === 'Escape' || (code === 'KeyE' && !spiel)) { schliesse(); return true; }
      if (code === 'Space' && spiel) { ruehren(); return true; }
      if (code === 'Space' && offen === 'automat') { ziehe(); return true; }
      return false;
    },
    zeichne(dt) {
      if (spiel) { spiel.t += dt; spiel.zeiger.style.left = zeigerPos() + '%'; }
      if (dreh) drehBild(dt);
      if (offen === 'ofen') box.querySelectorAll('.gross .fach').forEach((e, p) => { const i = s.huette.ofen[p], b = e.querySelector('.gar b'); if (b && i && i.garzeit > 0) b.style.width = 100 - i.garzeit / H.dauer(s) * 100 + '%'; });
      const v = H.hat(s, 'wetter') ? W.vorschau(s) : null; if (dann.dataset.s !== (v ? v.name : '')) { dann.dataset.s = v ? v.name : ''; dann.hidden = !v; if (v) { dann.lastChild.src = $url(v.symbol); dann.title = `Als Nächstes: ${v.name}`; } }
      const u = W.uhrText(s), ws = W.symbol(s); if (wetter.lastChild.textContent !== u) wetter.lastChild.textContent = u; if (wetter.dataset.s !== ws) { wetter.dataset.s = ws; wetter.firstChild.src = $url(ws); wetter.title = W.ARTEN[s.welt.art].name; }
      const g = dollar(s.geld), q = s.bestellung, lt = q ? q.da ? 'ist da' : q.rest > 0 ? uhr(Math.ceil(q.rest)) : 'biegt ein' : '';
      if (geld.lastChild.textContent !== g) geld.lastChild.textContent = g;
      if (liefer.lastChild.textContent !== lt) { liefer.lastChild.textContent = lt; liefer.hidden = !lt; }
      if ((zt -= dt) <= 0) { // Offene Aufträge: abgegeben und dabei, von benötigt
        zt = .5; const l = s.auftraege.map(q => { const v = A.vorrat(q, lagerAlle()); return [q, q.posten.map((p, i) => p.da + v[i])]; }), key = JSON.stringify(l.map(([q, v]) => [q.kunde, v, q.posten.map(p => p.zahl)]));
        if (ziele.dataset.k !== key) { ziele.dataset.k = key; ziele.replaceChildren(...l.map(([q, v]) => el('div', { title: A.kunde(q.kunde).name }, bildEl('kunde:' + q.kunde, 30), q.posten.map((p, i) => el('span', { className: v[i] >= p.zahl ? 'voll' : '' }, bildEl(p.shiny ? 'ui:stern' : 'fisch:' + p.art, 26), `${Math.min(v[i], p.zahl)}/${p.zahl}`))))); }
      }
      const h = Math.ceil(s.hunger / 5); // 20 halbe Symbole
      if (satt.dataset.h !== String(h)) { satt.dataset.h = h; satt.className = h <= 3 ? 'leer' : ''; satt.setAttribute('aria-label', `Sättigung ${Math.ceil(s.hunger)} %`); [...satt.children].forEach((b, i) => b.src = $url(h >= i * 2 + 2 ? 'ui:satt2' : h > i * 2 ? 'ui:satt1' : 'ui:satt0')); }
      const k = s.boosts.map(b => b.id).join();
      if (boosts.dataset.k !== k) { boosts.dataset.k = k; boosts.replaceChildren(...s.boosts.map(b => { const r = R.finde(R.REZEPTE, b.id); return hinweis(el('span', {}, bildEl('gericht:' + b.id, 26), el('b')), () => [r.name, r.boost.text]); })); }
      s.boosts.forEach((b, i) => { const e = boosts.children[i].lastChild, t = uhr(b.rest); if (e.textContent !== t) e.textContent = t; });
    }
  };
};
