/* verbindung.js - Koop-Verbindung im Fenster (Vertrag: KOOP.md). Klassisches Script, setzt window.KOOP:
 *   VERSION, wahl(), verbinde(wahl, {look}) -> Promise<v>, liesCode(text) -> {name, adresse, schluessel, code} (wirft deutschen Fehler)
 *   v = {rolle, ich, spieler, code, sende(m, an), auf(typ, fn), trenne(), verbunden, ping}
 * v.spieler enthält alle Verbundenen, auch einen selbst (v.ich). Der Gastgeber hat immer die id 1, Gäste 2 bis 5.
 * Interne Ereignisse:
 *   spieler-da  {id, name, look, wieder}      spieler-weg {id, name, grund: 'gegangen'|'verloren'}
 *   getrennt    {grund: Text, endgueltig}     endgueltig false: es wird noch 60 s lang neu versucht, danach wieder-da oder getrennt mit endgueltig true
 *   wieder-da   {}                            Gast fragt danach neu nach der Welt ({t:'welt?'})
 *   look        {look}, von                   v.spieler ist dann schon geändert
 * Ist der Gastgeber beim Beitritt noch nicht im Spiel, ist v.verbunden false und es kommt gleich getrennt, später wieder-da.
 * Verliert nur der Gastgeber seine Leitung, bekommen Gäste ebenfalls getrennt und wieder-da. */
(function () {
  'use strict';
  const VERSION = '1.0.0-fbb86c'; // bauen.ps1 hängt eine Prüfsumme der Spieldateien an
  const FRIST = 10000, VERSUCHEN = 60000, PULS = 5000, STILL = 13000, GASTGEBER = 1;
  const GRUND = {
    schluessel: 'Der Einladungscode stimmt nicht. Lass dir den Code noch einmal schicken.',
    voll: 'Das Spiel ist voll, es passen höchstens 5 Spieler hinein. Ist gerade jemand rausgeflogen, wird sein Platz nach einer Minute frei.',
    version: 'Ihr habt verschiedene Versionen des Spiels. Alle brauchen dieselbe EXE.',
    weg: 'Das Spiel ist nicht erreichbar. Prüfe den Code und deine Internetverbindung, und ob der Gastgeber das Spiel noch offen hat.',
    ende: 'Der Gastgeber hat das Spiel beendet.',
    zuviel: 'Die Verbindung wurde wegen zu vieler Nachrichten getrennt.',
    ersetzt: 'Das Spiel wurde in einem anderen Fenster mit diesem Platz geöffnet.'
  };
  const fehler = g => Object.assign(new Error(GRUND[g] || GRUND.weg), { grund: g });

  function liesCode(text) {
    let t = String(text == null ? '' : text).normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff"'`„“”‚‘’<>*]/g, '').replace(/[\u2010-\u2015\u2212]/g, '-').trim();
    if (!t) throw new Error('Bitte gib den Einladungscode ein.');
    if (!t.includes('#')) t = t.replace(/\s+(\S+)$/, '#$1'); // "name SCHLÜSSEL"
    t = t.replace(/\s+/g, '');
    const m = /^(?:(?:https?|wss?):\/\/)?([^#\/?@]+)\/?#([a-z0-9]{6,32})$/i.exec(t);
    if (!m) throw new Error('Das ist kein vollständiger Einladungscode. Er sieht so aus: blau-wald-see-haus#K7QX2M9P');
    const ort = m[1].toLowerCase(), schluessel = m[2].toUpperCase();
    const lokal = /^(localhost|127\.0\.0\.1):(\d{1,5})$/.exec(ort);
    if (lokal && +lokal[2] > 0 && +lokal[2] < 65536) return { name: ort, adresse: 'ws://127.0.0.1:' + lokal[2], schluessel, code: ort + '#' + schluessel };
    const fern = /^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.trycloudflare\.com)?$/.exec(ort);
    if (!fern || fern[1] === 'api' || fern[1] === 'www' || fern[1] === 'localhost') throw new Error('Diese Adresse gehört nicht zu einem Einladungscode. Er sieht so aus: blau-wald-see-haus#K7QX2M9P');
    return { name: fern[1], adresse: 'wss://' + fern[1] + '.trycloudflare.com', schluessel, code: fern[1] + '#' + schluessel };
  }

  function wahl() {
    let w = null; try { w = JSON.parse(sessionStorage.getItem('koop')); } catch (e) { /* unlesbar: allein */ }
    if (!w || typeof w !== 'object') return null;
    const name = typeof w.name === 'string' ? w.name : '', code = typeof w.code === 'string' ? w.code : '';
    if (w.rolle === 'gast' && code) return { rolle: 'gast', code, name };
    if (w.rolle === 'gastgeber' && typeof w.token === 'string' && typeof w.adresse === 'string') return { rolle: 'gastgeber', adresse: w.adresse, token: w.token, code, name };
    return null;
  }

  // Der Platz überlebt ein Neuladen der Seite, damit niemand zwei Plätze belegt
  const merke = (code, platz) => { try { platz ? sessionStorage.setItem('koop_platz', JSON.stringify({ code, platz })) : sessionStorage.removeItem('koop_platz'); } catch (e) { /* egal */ } };
  const gemerkt = code => { try { const p = JSON.parse(sessionStorage.getItem('koop_platz')); return p && p.code === code && typeof p.platz === 'string' ? p.platz : undefined; } catch (e) { return undefined; } };

  // Öffnet eine Leitung und wartet auf willkommen
  function oeffne(adresse, hallo) {
    return new Promise((ok, no) => {
      let ws; try { ws = new WebSocket(adresse); } catch (e) { no(fehler('weg')); return; }
      const raus = g => { clearTimeout(uhr); ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null; try { ws.close(); } catch (e) { /* schon zu */ } no(fehler(g)); };
      const uhr = setTimeout(() => raus('weg'), FRIST);
      ws.onopen = () => ws.send(JSON.stringify(hallo()));
      ws.onerror = ws.onclose = () => raus('weg');
      ws.onmessage = e => {
        let m = null; try { m = JSON.parse(e.data); } catch (x) { /* Müll */ }
        if (m && m.t === 'abgelehnt') raus(GRUND[m.grund] ? m.grund : 'weg');
        else if (m && m.t === 'willkommen' && Number.isInteger(m.ich) && Array.isArray(m.spieler)) { clearTimeout(uhr); ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null; ok({ ws, m }); }
      };
    });
  }

  async function verbinde(w, { look } = {}) {
    if (!w || (w.rolle !== 'gast' && w.rolle !== 'gastgeber')) throw new Error('Es ist kein gemeinsames Spiel gewählt.');
    const gast = w.rolle === 'gast', ziel = gast ? liesCode(w.code) : null;
    if (!gast && !/^ws:\/\/(127\.0\.0\.1|localhost):\d{1,5}\/?$/.test(w.adresse)) throw new Error('Die Adresse des eigenen Spiels stimmt nicht.');
    const adresse = gast ? ziel.adresse : w.adresse, code = gast ? ziel.code : w.code;
    let platz = gast ? gemerkt(code) : undefined, ws = null, zu = false, da = false, ping = 0, zuletzt = 0, gefragt = 0;
    const horcher = new Map(), spieler = new Map();
    const hallo = () => ({ t: 'hallo', version: VERSION, name: w.name, look: look || null, ...(gast ? { schluessel: ziel.schluessel, platz } : { token: w.token }) });
    const melde = (typ, m, von) => { for (const fn of [...(horcher.get(typ) || [])]) try { fn(m, von); } catch (e) { console.error('Koop ' + typ, e); } };
    const eintragen = p => { if (p && Number.isInteger(p.id)) spieler.set(p.id, { id: p.id, name: String(p.name || 'Angler').slice(0, 20), look: p.look && typeof p.look === 'object' ? p.look : null }); };

    const v = {
      rolle: w.rolle, ich: 0, spieler, code,
      get verbunden() { return da; }, get ping() { return ping; },
      sende(m, an) {
        if (!m || typeof m.t !== 'string') return false;
        if (m.t === 'look' && m.look) { look = m.look; const i = spieler.get(v.ich); if (i) i.look = look; }
        if (!da || !ws || ws.readyState !== 1) return false;
        if (m.t === 'lage' && ws.bufferedAmount > 65536) return false; // Leitung ist zu langsam, die nächste Lage reicht
        ws.send(JSON.stringify(an === undefined ? m : { ...m, an })); return true;
      },
      auf(typ, fn) { if (!horcher.has(typ)) horcher.set(typ, new Set()); horcher.get(typ).add(fn); return () => horcher.get(typ).delete(fn); },
      trenne() {
        if (zu) return; ende();
        try { ws.send('{"t":"tschuess"}'); ws.close(1000); } catch (e) { /* schon weg */ }
      }
    };
    function ende() { zu = true; da = false; clearInterval(puls); if (gast) merke(code, null); }
    function schluss(g) { if (zu) return; ende(); if (ws) { ws.onmessage = ws.onclose = null; try { ws.close(); } catch (e) { /* schon zu */ } } melde('getrennt', { grund: GRUND[g] || GRUND.weg, endgueltig: true }); }

    function anschliessen(neu) {
      const vorher = new Map(spieler);
      ws = neu.ws; v.ich = neu.m.ich; platz = neu.m.platz; if (gast) merke(code, platz);
      spieler.clear(); neu.m.spieler.forEach(eintragen);
      zuletzt = performance.now(); gefragt = 0;
      da = !gast || spieler.has(GASTGEBER);
      ws.onmessage = e => empfange(e.data);
      ws.onclose = e => { if (ws === neu.ws) verloren(e.code); };
      return vorher;
    }

    function empfange(text) {
      zuletzt = performance.now();
      let m = null; try { m = JSON.parse(text); } catch (e) { return; }
      if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
      if (m.t === 'pong') { if (Number.isFinite(m.z)) ping = Math.max(0, Math.round(zuletzt - m.z)); return; }
      if (m.t === 'ende') { schluss('ende'); return; }
      if (m.t === 'spieler-da') {
        if (!m.spieler) return; eintragen(m.spieler); const p = spieler.get(m.spieler.id); if (!p) return;
        melde('spieler-da', { ...p, wieder: !!m.wieder }, p.id);
        if (gast && p.id === GASTGEBER && !da) { da = true; clearTimeout(wart); melde('wieder-da', {}); }
        return;
      }
      if (m.t === 'spieler-weg') {
        spieler.delete(m.id); melde('spieler-weg', { id: m.id, name: String(m.name || 'Angler'), grund: m.grund }, m.id);
        if (gast && m.id === GASTGEBER) {
          if (m.grund === 'gegangen') schluss('ende');
          else if (da) ohneGastgeber();
        }
        return;
      }
      if (!Number.isInteger(m.von)) return;
      if (m.t === 'look') { const p = spieler.get(m.von); if (p && m.look && typeof m.look === 'object') p.look = m.look; }
      melde(m.t, m, m.von);
    }

    let wart = 0;
    function ohneGastgeber(text, ms) {
      da = false; melde('getrennt', { grund: text || 'Der Gastgeber ist gerade nicht erreichbar.', endgueltig: false });
      clearTimeout(wart); wart = setTimeout(() => { if (!da) schluss('ende'); }, ms || VERSUCHEN);
    }

    async function verloren(grund) {
      if (zu) return;
      if (grund === 4002) { schluss('ersetzt'); return; }
      if (grund === 4003) { schluss('zuviel'); return; }
      const war = da; da = false; clearTimeout(wart); ws = null;
      if (war) melde('getrennt', { grund: 'Die Verbindung ist abgerissen. Neuer Versuch läuft.', endgueltig: false });
      const bis = performance.now() + VERSUCHEN;
      for (let i = 0; !zu && performance.now() < bis; i++) {
        await new Promise(r => setTimeout(r, i ? Math.min(5000, 1000 * i) : 300));
        if (zu) return;
        let neu; try { neu = await oeffne(adresse, hallo); } catch (e) { if (e.grund !== 'weg') { schluss(e.grund); return; } continue; }
        if (zu) { neu.ws.close(); return; }
        const vorher = anschliessen(neu);
        for (const p of vorher.values()) if (!spieler.has(p.id) && p.id !== v.ich) melde('spieler-weg', { id: p.id, name: p.name, grund: 'verloren' }, p.id);
        for (const p of spieler.values()) if (!vorher.has(p.id) && p.id !== v.ich) melde('spieler-da', { ...p, wieder: false }, p.id);
        if (da) melde('wieder-da', {}); else ohneGastgeber();
        return;
      }
      schluss('weg');
    }

    const puls = setInterval(() => {
      if (!ws || ws.readyState !== 1) return;
      const t = performance.now();
      if (gefragt && zuletzt < gefragt && t - gefragt > STILL) { const tot = ws; ws.onclose = ws.onmessage = null; ws = null; try { tot.close(); } catch (e) { /* egal */ } verloren(0); return; } // still gestorben
      if (!gefragt || zuletzt >= gefragt) { gefragt = t; ws.send(JSON.stringify({ t: 'ping', z: t })); }
    }, PULS);

    try { anschliessen(await oeffne(adresse, hallo)); } catch (e) { zu = true; clearInterval(puls); throw e; }
    // Der Gast war schneller als der Gastgeber: erst melden, wenn der Aufrufer seine Horcher gesetzt hat
    if (!da) setTimeout(() => { if (!da && !zu && ws) ohneGastgeber('Der Gastgeber lädt sein Spiel noch. Gleich geht es los.', 300000); }, 0);
    return v;
  }

  window.KOOP = { VERSION, wahl, verbinde, liesCode };
})();
