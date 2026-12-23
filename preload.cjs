/* preload.cjs - setzt window.bergsee (Vertrag: KOOP.md). Läuft in der Sandbox. */
'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const version = (process.argv.find(a => a.startsWith('--bergsee-version=')) || '').slice(18);

contextBridge.exposeInMainWorld('bergsee', {
  version,
  // Relais und Tunnel starten -> {adresse, token, code, bereit}. Fehler kommen als deutscher Text. Die Freischaltung kann Minuten dauern.
  // Mit {sofort: true} kommt die Antwort nach wenigen Sekunden mit bereit false: Der Gastgeber kann schon spielen, der Code darf aber
  // erst nach status 'bereit' weitergegeben werden (sonst merkt sich der Router des Freundes "gibt es nicht").
  async eroeffne(name, wahl) { const r = await ipcRenderer.invoke('eroeffne', !!(wahl && wahl.sofort)); if (r.fehler) throw new Error(r.fehler); return r; },
  // Löst auf, sobald der Code gilt: '' oder ein Fehlertext
  bereit: async () => (await ipcRenderer.invoke('bereit')).fehler || '',
  beende: () => ipcRenderer.invoke('beende'),
  // fn({schritt: 'start'|'bereit'|'fehler'|'getrennt'|'zu', text}); gibt eine Funktion zum Abmelden zurück
  status(fn) { const h = (e, s) => fn(s); ipcRenderer.on('status', h); return () => ipcRenderer.removeListener('status', h); },
  beenden: () => ipcRenderer.invoke('beenden'),
  kopiere: text => ipcRenderer.invoke('kopiere', String(text))
});
