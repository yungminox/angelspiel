/* koopmenue.js - Koop-Anzeige im Spiel. Klassisches Script, setzt window.makeKoopMenue:
 *   makeKoopMenue({v, melde}) -> {nachricht(von, text), spieler(), element, offen, taste(e), status(text|null, ende), dispose()}
 * v ist die Verbindung aus KOOP.md, melde(text) die Meldung des Spiels.
 *   nachricht(von, text)  Zeile im Verlauf; von: Kennung oder Name, null: Meldung des Spiels. Eigenes trägt das Menü selbst ein
 *   spieler()             Liste neu zeichnen (nach spieler-da, spieler-weg, look); Ping und Namen frischt sie jede Sekunde selbst auf
 *   codeBereit(ja)        Knopf "Code kopieren" sperren, bis die Einladung gilt
 *   taste(e)              vor allen anderen Tasten aufrufen; true: Taste gehört dem Koop-Menü
 *   status(text)          Banner mit "läuft noch"; status(null) weg; status(text, true) Ende mit Knopf zum Startmenü
 * Hört selbst nicht auf v.auf(...), damit nichts doppelt ankommt. Alle Texte von außen nur über textContent. */
'use strict';
window.makeKoopMenue = function ({ v, melde }) {
  const ZEICHEN = 120, ZEILEN = 6, DAUER = 8000, ich = v.ich, gastgeber = v.rolle === 'gastgeber';
  const el = (tag, p = {}, ...k) => { const e = document.createElement(tag); for (const a in p) a in e ? e[a] = p[a] : e.setAttribute(a, p[a]); e.append(...k.flat().filter(x => x !== null && x !== undefined && x !== false)); return e; };
  // Steuerzeichen und Zeichen, die die Schreibrichtung umdrehen, haben in Namen und Nachrichten nichts zu suchen
  const sauber = (t, n) => [...String(t === null || t === undefined ? '' : t).slice(0, n * 4).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, n).join('');
  const lies = f => { try { return f(); } catch (e) { return null; } };
  const meinName = () => sauber((liste().find(p => p.id === ich) || {}).name || (lies(() => JSON.parse(sessionStorage.koop)) || {}).name || lies(() => localStorage.spielername), 16) || 'Du';

  const stil = el('style', { textContent: `
  #koop{order:5;display:grid;gap:6px;justify-items:end;max-width:min(300px,calc(50vw - 244px));font-size:14px}
  #koop [hidden],#kende[hidden],#kchat[hidden],#kzeile[hidden]{display:none!important}#opts:not([hidden])~#koop .kliste,#opts:not([hidden])~#koop .kcode{display:none}
  #koop .kliste{margin:0;padding:3px 8px;list-style:none;background:var(--paper);border:2px solid var(--ink);border-radius:5px;max-width:100%;pointer-events:none}
  #koop .kliste li{display:grid;grid-template-columns:20px minmax(0,auto) 1fr;align-items:center;gap:5px;padding:2px 0}
  #koop .kliste li+li{border-top:1px solid #cdb68c}
  #koop .kliste b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#koop svg{display:block;width:20px;height:18px}
  #koop .kping{justify-self:end;padding-left:8px;display:flex;align-items:center;gap:5px;font-size:12px;font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}
  #koop .kping i{display:flex;align-items:flex-end;gap:1px;height:12px}#koop .kping u{width:4px;border:1px solid var(--ink);background:#fff6e0}#koop .kping u:nth-child(1){height:5px}#koop .kping u:nth-child(2){height:8px}#koop .kping u:nth-child(3){height:12px}
  #koop .kping u.an{background:#6ba34f}#koop .p2 u.an{background:#e8a03c}#koop .p1 u.an{background:#c43d22}
  #koop .kbanner{display:grid;grid-template-columns:auto 1fr;gap:9px;align-items:center;background:#f3c26b;border:3px solid var(--ink);border-radius:5px;padding:7px 11px;font-weight:700;line-height:1.3;text-wrap:balance}
  #koop .kbanner i{width:18px;height:18px;border:4px solid var(--ink);border-right-color:transparent;border-radius:50%;animation:kdreh 1s linear infinite}@keyframes kdreh{to{transform:rotate(1turn)}}
  #kchat{position:fixed;left:14px;bottom:10px;z-index:1;width:min(380px,calc(50vw - 254px));display:grid;gap:6px;pointer-events:none}
  #kverlauf{display:flex;flex-direction:column;justify-content:flex-end;align-items:flex-start;gap:3px;max-height:calc(100vh - 230px);overflow:hidden}
  #kverlauf p{flex:none;margin:0;max-width:100%;background:rgba(43,28,18,.82);color:#fff3da;border-radius:4px;padding:3px 9px;font-size:14px;line-height:1.35;overflow-wrap:anywhere;transition:opacity .8s}
  #kverlauf p.weg{opacity:0}#kverlauf b{color:#ffd76a;margin-right:6px}#kverlauf .ichselbst b{color:#a9dcc6}#kverlauf .system{font-style:italic}
  #kchat.schreibt{z-index:4}#kchat.schreibt p{opacity:1}
  #kzeile{pointer-events:auto;display:grid;gap:3px;background:#e6d2a8;border:3px solid var(--ink);border-radius:5px;box-shadow:inset 2px 2px 0 #f8ebca,inset -2px -2px 0 #b8986a;padding:7px 8px 5px}
  #kzeile input{width:100%;min-width:0;font:inherit;color:inherit;background:#fffaf0;border:2px solid;border-color:#8a6b45 #f8ebca #f8ebca #8a6b45;padding:5px 7px}#kzeile input:focus{outline:2px solid var(--accent);outline-offset:0}
  #kzeile small{display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 8px;font-size:12px}
  #kende{position:fixed;inset:0;z-index:16;display:grid;place-items:center;background:rgba(43,28,18,.5);padding:16px}
  #kende>div{width:min(430px,100%);background:#e6d2a8;border:4px solid var(--ink);border-radius:6px;box-shadow:inset 3px 3px 0 #f8ebca,inset -3px -3px 0 #b8986a;overflow:hidden}
  #kende h2{margin:0;padding:10px 16px;font-size:21px;background:#dba887;border-bottom:4px solid var(--ink)}#kende p{margin:16px;font-size:16px;overflow-wrap:anywhere}
  #kende button{margin:0 16px 16px;padding:9px 16px;font-weight:700;background:var(--accent);color:#fff}#kende button:hover{background:#a94217}#kende button:focus-visible{outline-color:var(--ink)}
  @media (max-width:900px),(max-height:640px){#kchat p,#koop{font-size:13px}#kverlauf{max-width:calc(50vw - 254px)}#kzeile{width:min(380px,calc(50vw - 210px))}}
  @media (prefers-reduced-motion:reduce){#koop .kbanner i{animation:none}#kverlauf p{transition:none}}` });
  document.head.append(stil);

  /* ---------- Spielerliste ---------- */
  const KRONE = '<svg viewBox="0 0 40 36" role="img" aria-label="Gastgeber"><path d="M5 30 L3 10 L13 18 L20 4 L27 18 L37 10 L35 30Z" fill="#f0b93c" stroke="#3b2a22" stroke-width="3.6" stroke-linejoin="round"/><path d="M8 25 H32" stroke="#a86a1c" stroke-width="3"/><path d="M12 21 L19 10" stroke="#ffe9a8" stroke-width="2.6" stroke-linecap="round"/></svg>';
  const tafel = el('ul', { className: 'kliste', 'aria-label': 'Mitspieler' }), banner = el('div', { className: 'kbanner', role: 'status', hidden: true }, el('i'), el('span'));
  const kopie = el('button', { type: 'button', className: 'kcode', textContent: 'Code kopieren', hidden: !gastgeber || !v.code });
  // false: Der Code gilt noch nicht. Wer ihn zu früh benutzt, bekommt minutenlang "gibt es nicht"
  function codeBereit(ja) { kopie.disabled = !ja; kopie.textContent = ja ? 'Code kopieren' : 'Code kommt noch …'; }
  const element = el('div', { id: 'koop' }, tafel, kopie, banner);
  (document.getElementById('right') || document.body).append(element);
  // Der Gastgeber steht oben, dann die eigene Zeile, dann die anderen
  function liste() {
    const l = [...(v.spieler ? v.spieler.values() : [])].filter(p => p && typeof p === 'object');
    if (!l.some(p => p.id === ich)) l.push({ id: ich, name: '' });
    return l;
  }
  const istGastgeber = p => p.id === ich ? gastgeber : !gastgeber && p.id === 1; // das Relais gibt dem Gastgeber immer die 1
  function pingAnzeige(ms) {
    if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return el('span', { className: 'kping' });
    const s = ms < 90 ? 3 : ms < 200 ? 2 : 1; return el('span', { className: 'kping p' + s, title: 'Antwortzeit' }, el('i', { 'aria-hidden': 'true' }, [1, 2, 3].map(i => el('u', { className: i <= s ? 'an' : '' }))), `${Math.min(9999, Math.round(ms))} ms`);
  }
  let merk = '';
  function spieler() {
    const l = liste().map(p => ({ ich: p.id === ich, chef: istGastgeber(p), name: p.id === ich ? meinName() : sauber(p.name, 16) || 'Gast', ping: p.id === ich ? (gastgeber ? null : v.ping) : p.ping })).sort((a, b) => b.chef - a.chef || b.ich - a.ich);
    const k = JSON.stringify(l); if (k === merk) return; merk = k;
    tafel.replaceChildren(...l.map(p => { const z = el('span'); if (p.chef) z.innerHTML = KRONE; return el('li', { title: p.chef ? 'Gastgeber' : '' }, z, el('b', { textContent: p.name + (p.ich && p.name !== 'Du' ? ' (du)' : '') }), pingAnzeige(p.ping)); }));
  }
  const uhr = setInterval(spieler, 1000);
  async function kopiere(t) {
    if (window.bergsee && bergsee.kopiere) try { if (await bergsee.kopiere(t)) return true; } catch (e) { /* weiter */ }
    try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* dann der alte Weg */ }
    const f = el('textarea', { value: t, style: 'position:fixed;opacity:0' }); document.body.append(f); f.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* bleibt false */ } f.remove(); return ok;
  }
  kopie.onclick = async e => {
    if (e.detail) kopie.blur(); // sonst löst die Leertaste den Knopf aus statt den Wurf
    const ok = await kopiere(v.code); melde(ok ? 'Einladungscode kopiert. Gib ihn nur Freunden.' : `Kopieren ging nicht. Der Code lautet ${v.code}`);
  };

  /* ---------- Kurznachrichten ---------- */
  const verlauf = el('div', { id: 'kverlauf', role: 'log', 'aria-label': 'Nachrichten' }), rest = el('span'), feld = el('input', { type: 'text', maxLength: ZEICHEN, autocomplete: 'off', spellcheck: false, 'aria-label': 'Nachricht an alle', placeholder: 'Nachricht an alle' });
  const zeile = el('div', { id: 'kzeile', hidden: true }, feld, el('small', {}, el('span', { textContent: 'Enter: senden, Esc: zurück' }), rest)), chat = el('div', { id: 'kchat' }, verlauf, zeile);
  document.body.append(chat);
  let schreibt = false, ende = false; const gedrueckt = new Set(), zeiten = new Set();
  const spaeter = (f, ms) => { const t = setTimeout(() => { zeiten.delete(t); f(); }, ms); zeiten.add(t); };
  function nachricht(von, text) {
    const t = sauber(text, ZEICHEN); if (!t) return;
    const system = von === null || von === undefined, selbst = !system && von === ich, p = !system && v.spieler && v.spieler.get(von);
    const z = el('p', { className: system ? 'system' : selbst ? 'ichselbst' : '' }, !system && el('b', { textContent: (selbst ? meinName() : sauber(p ? p.name : von, 16) || 'Gast') + ':' }), el('span', { textContent: t }));
    verlauf.append(z); while (verlauf.children.length > ZEILEN) verlauf.firstChild.remove();
    // Beim Tippen bleibt der Verlauf stehen, danach verblasst er
    const weg = () => { if (!z.isConnected) return; if (schreibt) { spaeter(weg, 1500); return; } z.classList.add('weg'); spaeter(() => schreibt ? (z.classList.remove('weg'), weg()) : z.remove(), 900); };
    spaeter(weg, DAUER);
  }
  const zaehle = () => { const n = ZEICHEN - feld.value.length; rest.textContent = n <= 30 ? `noch ${n}` : ''; };
  function auf() { schreibt = true; gedrueckt.clear(); zeile.hidden = false; chat.classList.add('schreibt'); zaehle(); feld.focus(); }
  function zu() { if (!schreibt) return; schreibt = false; zeile.hidden = true; chat.classList.remove('schreibt'); feld.blur(); }
  feld.oninput = zaehle;
  feld.onkeydown = e => {
    e.stopPropagation(); gedrueckt.add(e.code); if (e.isComposing) return;
    if (e.key === 'Escape') { e.preventDefault(); feld.value = ''; zu(); }
    else if (e.key === 'Enter') {
      e.preventDefault(); if (e.repeat) return; const t = sauber(feld.value, ZEICHEN);
      if (t && v.verbunden === false) { melde('Gerade keine Verbindung. Deine Nachricht bleibt stehen.'); return; }
      if (t) { if (v.sende({ t: 'chat', text: t }) === false) { melde('Die Nachricht ging nicht raus. Versuche es gleich noch mal.'); return; } nachricht(ich, t); } feld.value = ''; zu();
    } else if (e.key === 'Tab') e.preventDefault();
  };
  feld.onkeypress = e => e.stopPropagation();
  // Losgelassene Tasten, die schon vor dem Tippen unten waren, bekommt das Spiel noch: sonst läuft die Figur weiter
  feld.onkeyup = e => { if (gedrueckt.delete(e.code)) e.stopPropagation(); };
  feld.onblur = zu; // Klick ins Spiel: Der Text bleibt für das nächste Mal stehen
  for (const t of ['pointerdown', 'wheel', 'contextmenu']) zeile.addEventListener(t, e => e.stopPropagation());

  /* ---------- Verbindung weg, Ende ---------- */
  const endtext = el('p', { id: 'kendetext' }), heim = el('button', { type: 'button', textContent: 'Zum Startmenü' }), tafelEnde = el('div', { id: 'kende', hidden: true, role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'kendetitel', 'aria-describedby': 'kendetext' }, el('div', {}, el('h2', { id: 'kendetitel', textContent: 'Das gemeinsame Spiel ist zu Ende' }), endtext, heim));
  document.body.append(tafelEnde);
  heim.onclick = () => { heim.disabled = true; try { v.trenne(); } catch (e) { /* schon getrennt */ } location.href = 'start.html'; };
  tafelEnde.onkeydown = e => { e.stopPropagation(); if (e.key === 'Tab') { e.preventDefault(); heim.focus(); } };
  tafelEnde.onpointerdown = e => { if (e.target !== heim) e.preventDefault(); };
  function status(text, schluss) {
    const t = sauber(text, 300);
    if (schluss && t) { ende = true; zu(); banner.hidden = true; endtext.textContent = t; tafelEnde.hidden = false; heim.focus(); return; }
    if (ende) return;
    banner.hidden = !t; banner.lastChild.textContent = t;
  }

  function taste(e) {
    if (ende) { if (e.target !== heim) heim.focus(); return true; }
    if (schreibt) return true;
    const z = e.target; if (e.code !== 'Enter' && e.code !== 'NumpadEnter' || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return false;
    if (z && z.matches && (z.matches('input,select,textarea') || z.matches('button:focus-visible')) || document.querySelector('#dunkel:not([hidden])')) return false;
    e.preventDefault(); auf(); return true;
  }
  spieler();
  return { nachricht, spieler, codeBereit, element, get offen() { return schreibt || ende; }, taste, status,
    dispose() { clearInterval(uhr); zeiten.forEach(clearTimeout); for (const x of [stil, element, chat, tafelEnde]) x.remove(); } };
};
