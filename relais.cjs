/* relais.cjs - Vermittlung zwischen Gastgeber und Gästen, läuft beim Gastgeber im Hauptprozess (Vertrag: KOOP.md).
 *   starte({port, schluessel, token, version, log}) -> Promise<{port, stoppe()}>
 * Lauscht nur auf 127.0.0.1. Kennt keine Spielregeln: prüft Schlüssel und Version, vergibt Plätze, setzt "von", leitet weiter.
 * Plätze: 1 ist immer der Gastgeber, 2 bis 5 sind Gäste. */
'use strict';
const http = require('node:http'), crypto = require('node:crypto'), { WebSocketServer } = require('ws');

const PLAETZE = 5, MAX_BYTES = 256 * 1024, PRO_SEKUNDE = 60, VORRAT = 120, MISSBRAUCH = 600;
const HALLO_MS = 5000, PULS_MS = 20000, PLATZ_MS = 60000, WARTENDE = 16, WARTENDE_JE_IP = 6, FALSCH_MAX = 8, SPERRE_MS = 60000;
const AN_ALLE = new Set(['lage', 'chat', 'ereignis', 'look']); // von Gästen an alle anderen, der Rest geht nur an den Gastgeber
const NUR_GASTGEBER = new Set(['stand', 'uhren', 'welt']);
const INTERN = new Set(['hallo', 'willkommen', 'abgelehnt', 'spieler-da', 'spieler-weg', 'getrennt', 'wieder-da', 'ende', 'pong']);

const gleich = (a, b) => { const h = x => crypto.createHash('sha256').update(String(x)).digest(); return typeof a === 'string' && crypto.timingSafeEqual(h(a), h(b)); };
const nameSauber = n => (typeof n === 'string' ? n : '').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20) || 'Angler';
const lookSauber = l => (l && typeof l === 'object' && !Array.isArray(l) && JSON.stringify(l).length <= 4096 ? l : null);
const ursprungOk = o => !o || o === 'bergsee://spiel' || /^http:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?$/.test(o); // ohne Origin: kein Browser

function starte({ port = 0, schluessel, token, version, log = () => {} }) {
  if (!schluessel || !token || !version) return Promise.reject(new Error('Relais: Schlüssel, Token und Version fehlen.'));
  const plaetze = new Map(); // id -> {id, name, look, platz, ws|null, frei: Timer}
  const wartend = new Map(), falsch = new Map(); // ip -> Anzahl, ip -> {n, bis}
  let zu = false;

  const server = http.createServer((q, a) => { // nur für die Frage "ist der Tunnel offen?"
    const da = q.method === 'GET' && q.url === '/bereit';
    a.writeHead(da ? 200 : 404, { 'content-type': 'text/plain', 'cache-control': 'no-store' }); a.end(da ? 'bergsee' : '');
  });
  server.headersTimeout = 10000; server.requestTimeout = 10000; server.maxConnections = 64;
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_BYTES, perMessageDeflate: false });

  const schick = (ws, text) => {
    if (!ws || ws.readyState !== 1) return;
    if (ws.bufferedAmount > 8 * MAX_BYTES * 4) { ws.terminate(); return; } // hängt hoffnungslos hinterher
    ws.send(text);
  };
  const anAndere = (id, text, fluechtig) => {
    for (const p of plaetze.values()) if (p.id !== id && p.ws && !(fluechtig && p.ws.bufferedAmount > MAX_BYTES)) schick(p.ws, text);
  };
  const oeffentlich = p => ({ id: p.id, name: p.name, look: p.look });

  function weg(p, grund) {
    if (!plaetze.has(p.id)) return;
    clearTimeout(p.frei); p.ws = null;
    anAndere(p.id, JSON.stringify({ t: 'spieler-weg', id: p.id, name: p.name, grund }));
    if (grund === 'gegangen') plaetze.delete(p.id);
    else p.frei = setTimeout(() => plaetze.delete(p.id), PLATZ_MS); // Platz bleibt für den Wiederbeitritt frei
    log(`Platz ${p.id} weg (${grund})`);
  }

  function hallo(ws, m, ip, fern) {
    const nein = (grund, mehr) => { schick(ws, JSON.stringify({ t: 'abgelehnt', grund, ...mehr })); ws.close(4001, grund); return null; };
    const alsGastgeber = m.token !== undefined;
    if (alsGastgeber ? fern || !gleich(m.token, token) : !gleich(m.schluessel, schluessel)) {
      const f = falsch.get(ip) || { n: 0, bis: 0 }; f.n++; f.bis = Date.now() + SPERRE_MS; falsch.set(ip, f);
      log('falscher Schlüssel');
      setTimeout(() => nein('schluessel'), 1000); return null; // bremst Ausprobieren
    }
    falsch.delete(ip);
    if (m.version !== version) return nein('version', { version });
    let p = null;
    if (alsGastgeber) p = plaetze.get(1);
    else if (typeof m.platz === 'string') for (const q of plaetze.values()) if (q.id !== 1 && gleich(m.platz, q.platz)) p = q;
    const wieder = !!p;
    if (!p) {
      let id = alsGastgeber ? 1 : 2; while (plaetze.has(id)) id++;
      if (id > PLAETZE) return nein('voll');
      p = { id, platz: crypto.randomBytes(18).toString('base64url'), look: null }; plaetze.set(id, p);
    }
    clearTimeout(p.frei);
    const alt = p.ws; p.ws = ws; if (alt) alt.close(4002, 'ersetzt'); // halb tote alte Leitung
    p.name = nameSauber(m.name); p.look = lookSauber(m.look) || p.look;
    schick(ws, JSON.stringify({ t: 'willkommen', ich: p.id, platz: p.platz, spieler: [...plaetze.values()].filter(q => q.ws).map(oeffentlich) }));
    anAndere(p.id, JSON.stringify({ t: 'spieler-da', spieler: oeffentlich(p), wieder }));
    log(`Platz ${p.id} da${wieder ? ' (wieder)' : ''}`);
    return p;
  }

  function weiter(p, m) {
    const t = m.t;
    if (INTERN.has(t) || (p.id !== 1 && NUR_GASTGEBER.has(t))) return;
    const an = m.an; delete m.an; m.von = p.id;
    if (t === 'chat') { if (typeof m.text !== 'string') return; m.text = m.text.slice(0, 120); }
    if (t === 'look') { const l = lookSauber(m.look); if (!l) return; p.look = l; }
    const text = JSON.stringify(m);
    if (text.includes('"__proto__":')) return;
    if (p.id === 1 && an !== undefined) { if (Number.isInteger(an) && an !== 1) schick(plaetze.get(an) && plaetze.get(an).ws, text); }
    else if (p.id === 1 || AN_ALLE.has(t)) anAndere(p.id, text, t === 'lage');
    else schick(plaetze.get(1) && plaetze.get(1).ws, text);
  }

  wss.on('connection', (ws, q, ip, fern) => {
    let p = null, dran = false, rest = VORRAT, zuletzt = Date.now(), zuviel = 0;
    ws.lebt = true; ws.on('pong', () => { ws.lebt = true; }); ws.on('error', () => {});
    const fertig = () => { if (dran) return; dran = true; clearTimeout(frist); const n = (wartend.get(ip) || 1) - 1; n ? wartend.set(ip, n) : wartend.delete(ip); };
    const frist = setTimeout(() => ws.terminate(), HALLO_MS);
    let gefragt = false;
    ws.on('message', (roh, binaer) => {
      const jetzt = Date.now(); rest = Math.min(VORRAT, rest + (jetzt - zuletzt) / 1000 * PRO_SEKUNDE); zuletzt = jetzt;
      if (rest >= VORRAT) zuviel = 0;
      if (rest < 1) { if (++zuviel > MISSBRAUCH) { log(`Platz ${p ? p.id : '?'}: zu viele Nachrichten`); ws.close(4003, 'zuviel'); if (p && p.ws === ws) weg(p, 'gegangen'); p = null; } return; }
      rest--;
      let m = null; if (!binaer) try { m = JSON.parse(roh.toString('utf8')); } catch { /* Müll */ }
      const ok = m && typeof m === 'object' && !Array.isArray(m) && typeof m.t === 'string' && m.t.length <= 32;
      if (!gefragt) {
        gefragt = true;
        if (!ok || m.t !== 'hallo' || roh.length > 16384) { ws.close(4000, 'hallo'); return; }
        p = hallo(ws, m, ip, fern); if (p) fertig();
        return;
      }
      if (!p || !ok || p.ws !== ws) return;
      if (m.t === 'ping') { schick(ws, JSON.stringify({ t: 'pong', z: typeof m.z === 'number' ? m.z : 0 })); return; }
      if (m.t === 'tschuess') { const x = p; p = null; ws.close(1000); weg(x, 'gegangen'); return; }
      weiter(p, m);
    });
    ws.on('close', () => { fertig(); if (p && p.ws === ws && !zu) weg(p, 'verloren'); });
  });

  server.on('upgrade', (q, s, kopf) => {
    s.on('error', () => {});
    const nein = c => { s.end(`HTTP/1.1 ${c}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); };
    const cf = q.headers['cf-connecting-ip'], fern = cf !== undefined || q.headers['cf-ray'] !== undefined, ip = String(cf || 'lokal').slice(0, 64);
    if (zu || !ursprungOk(q.headers.origin)) return nein('403 Forbidden');
    const f = falsch.get(ip); if (f && f.n >= FALSCH_MAX && f.bis > Date.now()) return nein('429 Too Many Requests');
    let alle = 0; for (const n of wartend.values()) alle += n;
    if (alle >= WARTENDE || (wartend.get(ip) || 0) >= WARTENDE_JE_IP) return nein('429 Too Many Requests');
    wss.handleUpgrade(q, s, kopf, ws => { wartend.set(ip, (wartend.get(ip) || 0) + 1); wss.emit('connection', ws, q, ip, fern); });
  });

  const puls = setInterval(() => {
    for (const ws of wss.clients) { if (!ws.lebt) { ws.terminate(); continue; } ws.lebt = false; ws.ping(); }
    const t = Date.now(); for (const [ip, f] of falsch) if (f.bis < t) falsch.delete(ip);
  }, PULS_MS);

  async function stoppe() {
    if (zu) return; zu = true; clearInterval(puls);
    for (const p of plaetze.values()) { clearTimeout(p.frei); schick(p.ws, JSON.stringify({ t: 'ende' })); }
    for (const ws of wss.clients) ws.close(1001, 'ende');
    await new Promise(r => { const t = setTimeout(r, 400); wss.close(() => { clearTimeout(t); r(); }); });
    for (const ws of wss.clients) ws.terminate();
    await new Promise(r => { server.close(r); server.closeAllConnections(); });
  }

  return new Promise((ok, no) => {
    server.once('error', no);
    server.listen(port, '127.0.0.1', () => { server.off('error', no); server.on('error', e => log('Relais: ' + e.message)); ok({ port: server.address().port, stoppe }); });
  });
}

module.exports = { starte };
