/* main.cjs - Electron-Fenster für Bergsee (Vertrag: KOOP.md).
 * Umgebungsvariablen zum Testen: BERGSEE_MEHRFACH=1 (mehrere Fenster), BERGSEE_DATEN=<Ordner> (eigener Speicherort),
 * BERGSEE_OHNE_TUNNEL=1 (eroeffne liefert einen localhost-Code). */
'use strict';
const { app, BrowserWindow, Menu, protocol, session, ipcMain, clipboard, dialog, powerSaveBlocker } = require('electron');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const relais = require('./relais.cjs'), tunnel = require('./tunnel.cjs');

const SPIEL = path.join(__dirname, 'spiel'), START = 'bergsee://spiel/start.html';
const VERSION = /const VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(SPIEL, 'verbindung.js'), 'utf8'))[1];
const MEHRFACH = process.env.BERGSEE_MEHRFACH === '1';

if (process.env.BERGSEE_DATEN) app.setPath('userData', path.resolve(process.env.BERGSEE_DATEN));
else if (MEHRFACH) app.setPath('userData', app.getPath('userData') + '-zwei');
// Die Welt des Gastgebers muss auch hinter anderen Fenstern weiterlaufen
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

protocol.registerSchemesAsPrivileged([{ scheme: 'bergsee', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

const TYP = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png' };
const CSP = ["default-src 'none'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "media-src 'self' data: blob:", "font-src 'self' data:",
  "connect-src 'self' wss://*.trycloudflare.com ws://127.0.0.1:* ws://localhost:*", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"].join('; ');
async function liefere(q) {
  const u = new URL(q.url), leer = s => new Response('', { status: s });
  let d; try { d = path.join(SPIEL, decodeURIComponent(u.pathname)); } catch { return leer(400); }
  const typ = TYP[path.extname(d).toLowerCase()];
  if (q.method !== 'GET' || u.host !== 'spiel' || !typ || !d.startsWith(SPIEL + path.sep)) return leer(404);
  try { return new Response(await fs.promises.readFile(d), { headers: { 'content-type': typ, 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache' } }); } catch { return leer(404); }
}
const eigen = u => typeof u === 'string' && u.startsWith('bergsee://spiel/');

// ---------- Gemeinsames Spiel ----------
let fenster = null, spiel = null; // spiel: {abbruch, relais, tunnel, wach, versprechen}
const status = (schritt, text) => { if (fenster && !fenster.isDestroyed()) fenster.webContents.send('status', { schritt, text }); };
const ZEICHEN = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // ohne leicht Verwechselbares

// sofort: nicht auf die Freischaltung warten, bereit ist dann false und status('bereit') kommt später
function eroeffne(sofort) {
  if (spiel) return sofort ? Promise.race([spiel.versprechen, spiel.frueh]) : spiel.versprechen;
  const s = spiel = { abbruch: new AbortController(), relais: null, tunnel: null, wach: null };
  let benannt; s.frueh = new Promise(r => { benannt = r; });
  s.versprechen = (async () => {
    const schluessel = Array.from({ length: 8 }, () => ZEICHEN[crypto.randomInt(ZEICHEN.length)]).join(''), token = crypto.randomBytes(24).toString('base64url');
    status('start', 'Spiel wird eröffnet');
    s.relais = await relais.starte({ port: 0, schluessel, token, version: VERSION, log: t => console.log('Relais:', t) });
    if (s.abbruch.signal.aborted) throw new Error('Abgebrochen.');
    const port = s.relais.port; let name = 'localhost:' + port;
    if (process.env.BERGSEE_OHNE_TUNNEL !== '1') {
      s.tunnel = await tunnel.oeffne({
        exe: app.isPackaged ? path.join(process.resourcesPath, 'cloudflared.exe') : path.join(__dirname, 'werkzeug', 'cloudflared.exe'),
        port, ordner: app.getPath('userData'), melde: t => status('start', t), abbruch: s.abbruch.signal, benannt: n => benannt({ adresse: 'ws://127.0.0.1:' + port, token, code: n + '#' + schluessel, bereit: false }), weg: t => { if (spiel === s) status('getrennt', t); }
      });
      name = s.tunnel.name;
    }
    if (s.abbruch.signal.aborted) throw new Error('Abgebrochen.');
    s.wach = powerSaveBlocker.start('prevent-app-suspension'); // der PC des Gastgebers soll nicht einschlafen
    status('bereit', 'Dein Spiel ist offen');
    return { adresse: 'ws://127.0.0.1:' + port, token, code: name + '#' + schluessel, bereit: true };
  })();
  s.versprechen.catch(e => { if (e.protokoll) console.error(e.protokoll); if (spiel === s) { status('fehler', e.message); beende(); } });
  return sofort ? Promise.race([s.versprechen, s.frueh]) : s.versprechen;
}
async function beende() {
  const s = spiel; if (!s) return; spiel = null;
  s.abbruch.abort();
  await s.versprechen.catch(() => {}); // räumt einen halb offenen Tunnel selbst weg
  if (s.wach !== null) powerSaveBlocker.stop(s.wach);
  if (s.relais) await s.relais.stoppe();
  if (s.tunnel) await s.tunnel.schliesse();
  status('zu', 'Das gemeinsame Spiel ist beendet');
}

// ---------- Fenster ----------
function oeffneFenster() {
  fenster = new BrowserWindow({
    width: 1280, height: 720, minWidth: 960, minHeight: 600, useContentSize: true, show: false, backgroundColor: '#fbf3e2', title: 'Bergsee: Angelspiel', icon: path.join(__dirname, 'symbol.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: false, spellcheck: false, backgroundThrottling: false, devTools: !app.isPackaged, additionalArguments: ['--bergsee-version=' + VERSION] }
  });
  const w = fenster.webContents;
  fenster.once('ready-to-show', () => fenster.show());
  w.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11' && !i.isAutoRepeat) { e.preventDefault(); fenster.setFullScreen(!fenster.isFullScreen()); } });
  // Zurück im Startmenü gibt es kein eröffnetes Spiel mehr
  w.on('did-navigate', (e, url) => { if (url.split(/[?#]/)[0] === START) beende(); });
  w.on('render-process-gone', async (e, d) => {
    if (d.reason === 'clean-exit') return;
    console.error('Fenster abgestürzt:', d.reason); await beende();
    if (!fenster || fenster.isDestroyed()) return;
    await dialog.showMessageBox(fenster, { type: 'error', title: 'Bergsee', message: 'Das Spiel ist abgestürzt.', detail: 'Dein letzter Spielstand ist gespeichert. Ein gemeinsames Spiel musst du neu eröffnen.', buttons: ['Zum Startmenü'] });
    if (fenster && !fenster.isDestroyed()) fenster.loadURL(START);
  });
  fenster.on('close', () => session.defaultSession.flushStorageData());
  fenster.on('closed', () => { fenster = null; });
  fenster.loadURL(START);
}

app.on('web-contents-created', (e, w) => {
  w.setWindowOpenHandler(() => ({ action: 'deny' }));
  for (const n of ['will-navigate', 'will-frame-navigate', 'will-redirect']) w.on(n, d => { if (!eigen(d.url)) d.preventDefault(); });
  w.on('will-attach-webview', d => d.preventDefault());
});

const von = fn => (e, ...a) => { if (!e.senderFrame || !eigen(e.senderFrame.url)) throw new Error('Nicht erlaubt'); return fn(...a); };
ipcMain.handle('eroeffne', von(sofort => eroeffne(sofort === true).catch(e => ({ fehler: e.message }))));
// Wartet, bis die Einladung gilt. Auch nach dem Seitenwechsel ins Spiel fragbar
ipcMain.handle('bereit', von(() => spiel ? spiel.versprechen.then(() => ({}), e => ({ fehler: e.message })) : { fehler: 'Das gemeinsame Spiel ist nicht mehr offen.' }));
ipcMain.handle('beende', von(() => beende()));
ipcMain.handle('beenden', von(() => { app.quit(); }));
ipcMain.handle('kopiere', von(t => { clipboard.writeText(String(t).slice(0, 2000)); return true; }));

if (app.isPackaged && !MEHRFACH && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (fenster) { if (fenster.isMinimized()) fenster.restore(); fenster.show(); fenster.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    const s = session.defaultSession, darf = r => r === 'clipboard-sanitized-write'; // nur Text in die Zwischenablage schreiben
    s.setPermissionRequestHandler((w, r, cb) => cb(darf(r))); s.setPermissionCheckHandler((w, r) => darf(r));
    s.on('will-download', e => e.preventDefault());
    protocol.handle('bergsee', liefere);
    oeffneFenster();
  });
  app.on('window-all-closed', () => app.quit());
  let sauber = false;
  app.on('will-quit', e => { if (sauber || !spiel) return; e.preventDefault(); beende().finally(() => { sauber = true; app.quit(); }); });
}
