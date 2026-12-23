/* tunnel.cjs - öffnet einen Cloudflare Quick Tunnel zum Relais.
 *   oeffne({exe, port, ordner, melde, abbruch, weg, benannt}) -> Promise<{name, dauer, schliesse()}>
 * Seit Dezember 2026 trägt Cloudflare neue Namen oft erst nach 2 bis 14 Minuten ins DNS ein (cloudflared-Issue 1835), daher das lange Zeitlimit.
 * ordner: beschreibbarer Ordner für die leere Konfiguration. melde(text): Fortschritt. abbruch: AbortSignal.
 * benannt(name): Name steht fest, ist aber noch nicht erreichbar. weg(text): cloudflared ist später von selbst zu Ende gegangen. */
'use strict';
const { spawn } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), https = require('node:https'), dns = require('node:dns').promises;
const ZEIT_NAME = 30000, ZEIT_OFFEN = 15 * 60000;
const warte = ms => new Promise(r => setTimeout(r, ms));

/* Fragt direkt die Nameserver von trycloudflare.com. Wer zu früh den normalen Weg fragt, bekommt "gibt es nicht",
 * und diese Antwort merken sich Windows, Router und Anbieter minutenlang. */
async function namensfrage() {
  try {
    const ns = (await dns.resolveNs('trycloudflare.com')).slice(0, 3);
    const ips = (await Promise.all(ns.map(n => dns.resolve4(n).catch(() => [])))).flat().slice(0, 4);
    if (ips.length) { const r = new dns.Resolver({ timeout: 2000, tries: 1 }); r.setServers(ips); return h => r.resolve4(h); }
  } catch { /* gesperrt: normaler Weg */ }
  return null;
}
function erreichbar(host, ip) {
  return new Promise(ok => {
    const q = https.get({ host, path: '/bereit', timeout: 5000, agent: false, ...(ip ? { lookup: (h, o, cb) => (o && o.all ? cb(null, [{ address: ip, family: 4 }]) : cb(null, ip, 4)) } : {}) }, a => {
      let t = ''; a.setEncoding('utf8'); a.on('data', d => { if (t.length < 100) t += d; }); a.on('end', () => ok(a.statusCode === 200 && t === 'bergsee')); a.on('error', () => ok(false));
    });
    q.on('timeout', () => q.destroy()); q.on('error', () => ok(false));
  });
}

async function oeffne({ exe, port, ordner, melde = () => {}, abbruch, weg = () => {}, benannt = () => {} }) {
  const start = Date.now();
  if (!fs.existsSync(exe)) throw new Error('cloudflared.exe fehlt. Vielleicht hat der Virenschutz die Datei entfernt.');
  fs.mkdirSync(ordner, { recursive: true });
  const leer = path.join(ordner, 'tunnel-leer.yml'); fs.writeFileSync(leer, '{}\n'); // damit eine vorhandene ~/.cloudflared/config.yml nicht stört
  melde('Tunnel wird geöffnet');
  // http2 statt quic: nur ausgehendes TCP, also keine Rückfrage der Windows-Firewall
  const p = spawn(process.execPath, [path.join(__dirname, 'waechter.cjs'), exe, 'tunnel', '--config', leer, '--no-autoupdate', '--protocol', 'http2', '--url', 'http://127.0.0.1:' + port],
    { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true, cwd: ordner, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
  let aus = '', tot = false, gewollt = false, bereit = false;
  const ende = new Promise(r => p.once('close', r).once('error', r)).then(() => { tot = true; if (bereit && !gewollt) weg('Der Tunnel ist zu. Eröffne das Spiel neu, um einen neuen Code zu bekommen.'); });
  p.stdin.on('error', () => {});
  p.stderr.setEncoding('utf8'); p.stderr.on('data', d => { aus = (aus + d).slice(-20000); });
  const schliesse = async () => {
    gewollt = true; if (tot) return;
    p.stdin.end(); await Promise.race([ende, warte(3000)]); // der Wächter beendet cloudflared
    if (!tot) p.kill();
  };
  const pruefe = () => {
    if (abbruch && abbruch.aborted) throw new Error('Abgebrochen.');
    if (!tot) return;
    if (/WAECHTER/.test(aus)) throw new Error('cloudflared.exe ließ sich nicht starten. Vielleicht blockiert sie der Virenschutz.');
    if (/429|1015|too many/i.test(aus)) throw new Error('Cloudflare vergibt gerade keine neuen Tunnel. Versuche es in ein paar Minuten noch einmal.');
    throw new Error('Der Tunnel ließ sich nicht öffnen. Prüfe deine Internetverbindung.');
  };
  try {
    let name = null;
    while (!name) {
      pruefe();
      for (const m of aus.matchAll(/https:\/\/([a-z0-9-]+)\.trycloudflare\.com/g)) if (m[1] !== 'api') name = m[1];
      if (name) break;
      if (Date.now() - start > ZEIT_NAME) throw new Error('Cloudflare antwortet nicht. Prüfe deine Internetverbindung.');
      await warte(100);
    }
    benannt(name);
    melde('Der Tunnel steht. Cloudflare trägt ihn noch ein');
    const host = name + '.trycloudflare.com', ab = Date.now(), frage = await namensfrage();
    let stumm = !frage, minute = 0;
    for (;;) {
      pruefe();
      if (/Registered tunnel connection/.test(aus)) {
        let ip = null;
        if (!stumm) try { ip = (await frage(host))[0]; } catch (e) { if (e.code !== 'ENOTFOUND' && e.code !== 'ENODATA' && Date.now() - ab > 8000) stumm = true; }
        else if (Date.now() - ab < 10000) { await warte(500); continue; } // Nameserver nicht direkt fragbar: erst in Ruhe abwarten
        if ((ip || stumm) && await erreichbar(host, ip)) break;
      }
      if (Date.now() - ab > ZEIT_OFFEN) throw new Error(/Registered tunnel connection/.test(aus) ? 'Cloudflare hat den Tunnel nach 15 Minuten noch nicht freigeschaltet. Versuche es später noch einmal.' : 'Dein Netz sperrt den Tunnel (ausgehend, Port 7844).');
      if (Date.now() - ab > 60000 && !/Registered tunnel connection/.test(aus)) throw new Error('Dein Netz sperrt den Tunnel (ausgehend, Port 7844).');
      const min = Math.floor((Date.now() - ab) / 60000);
      if (min > minute || (!minute && Date.now() - ab > 15000)) { minute = Math.max(1, min); melde(`Cloudflare schaltet den Tunnel noch frei. Das dauert manchmal bis zu 15 Minuten${min ? `, bisher ${min}` : ''}`); }
      for (let i = Date.now() - ab > 15000 ? 6 : 1; i > 0 && !tot && !(abbruch && abbruch.aborted); i--) await warte(500);
    }
    pruefe(); bereit = true;
    return { name, dauer: Date.now() - start, schliesse };
  } catch (e) { e.protokoll = aus.slice(-3000); await schliesse(); throw e; }
}

module.exports = { oeffne };
