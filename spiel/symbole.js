/* symbole.js - gemalte Symbole für Inventar und Anzeige. Klassisches Script, setzt window.SYMBOLE:
 *   url(id)          Data-URL eines durchsichtigen PNG mit 128x128 Pixeln (gemerkt)
 *   canvas(id, size) neues Canvas in beliebiger Größe
 *   ids              alle bekannten Kennungen; Unbekanntes wird ein Fragezeichen
 * Gezeichnet wird in einem Raum von 128x128 Einheiten, Licht von links oben, Kontur dunkelbraun. */
(function () {
  'use strict';

  const INK = '#3b2a22', LICHT = '#fff3cf', DUNKEL = '#5a2f35', TAU = Math.PI * 2;
  const D = {}; // id -> { z: zeichnen(c), davor, danach, rand }
  let K = 1, VX = 0, VY = 0; // Pixel pro Einheit und Verschiebung des laufenden Bildes
  let zufall = null;

  // ---------- Werkzeug ----------

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function saat(id) { let h = 7; for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0; return h; }
  function mix(a, b, t) {
    const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), f = s => Math.round(((p >> s) & 255) * (1 - t) + ((q >> s) & 255) * t);
    return '#' + ((1 << 24) | (f(16) << 16) | (f(8) << 8) | f(0)).toString(16).slice(1);
  }
  const P = d => (typeof d === 'string' ? new Path2D(d) : d);
  function oval(x, y, rx, ry, w) { const p = new Path2D(); p.ellipse(x, y, rx, ry === undefined ? rx : ry, w || 0, 0, TAU); return p; }
  function poly(pts) { const p = new Path2D(); pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); return p; }

  // Verschiebung in Bildrichtung, auch wenn das Koordinatensystem gedreht ist
  function versetzt(c, p, dx, dy) {
    const m = c.getTransform(), det = m.a * m.d - m.b * m.c, X = dx * K, Y = dy * K, q = new Path2D();
    q.addPath(p, new DOMMatrix([1, 0, 0, 1, (m.d * X - m.c * Y) / det, (m.a * Y - m.b * X) / det]));
    return q;
  }

  /* Gemalte Form: Grundfarbe, Pinselzüge, Lichtkante links oben, Schattenkante rechts unten, Kontur.
   * o: w Konturbreite, s Schattenbreite, l Lichtbreite, tup Stärke der Pinselzüge, in Zeichnung innerhalb der Form */
  function F(c, d, col, o) {
    o = o || {};
    const p = P(d), s = o.s === undefined ? 6 : o.s, l = o.l === undefined ? 3.5 : o.l, w = o.w === undefined ? 4 : o.w;
    c.save();
    c.fillStyle = col; c.fill(p); c.clip(p);
    c.save(); c.setTransform(K, 0, 0, K, VX, VY); c.lineCap = 'round';
    const tup = o.tup === undefined ? 0.16 : o.tup;
    for (let i = 0; tup && i < 70; i++) {
      const x = zufall() * 128, y = zufall() * 128, n = 7 + zufall() * 12;
      c.globalAlpha = tup * (0.5 + zufall()); c.strokeStyle = zufall() < 0.5 ? LICHT : mix(col, DUNKEL, 0.5); c.lineWidth = 2 + zufall() * 3.5;
      c.beginPath(); c.moveTo(x - n, y + n * 0.6); c.quadraticCurveTo(x, y - 2, x + n, y - n * 0.6); c.stroke();
    }
    c.restore();
    if (o.in) { c.save(); o.in(c); c.restore(); }
    if (s) { const q = versetzt(c, p, -s, -s); q.addPath(p); c.globalAlpha = 0.42; c.fillStyle = o.dunkel || mix(col, DUNKEL, 0.75); c.fill(q, 'evenodd'); }
    if (l) { const q = versetzt(c, p, l, l); q.addPath(p); c.globalAlpha = 0.6; c.fillStyle = LICHT; c.fill(q, 'evenodd'); }
    c.restore();
    if (w) L(c, p, INK, w);
  }
  function L(c, d, col, w, a) {
    c.save(); c.globalAlpha *= a === undefined ? 1 : a; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = col; c.lineWidth = w; c.stroke(P(d)); c.restore();
  }
  // Farbige Schnur, Ranke oder Stange mit Kontur
  function R(c, d, col, w, k) { L(c, d, INK, w + (k === undefined ? 4.5 : k)); L(c, d, col, w); if (w > 3) { c.save(); c.translate(-w * 0.16, -w * 0.16); L(c, d, LICHT, w * 0.28, 0.6); c.restore(); } }
  function flaeche(c, d, col, a) { c.save(); c.globalAlpha *= a === undefined ? 1 : a; c.fillStyle = col; c.fill(P(d)); c.restore(); }
  function punkte(c, liste, col, r) { for (const q of liste) flaeche(c, oval(q[0], q[1], q[2] || r), col); }
  function lage(c, x, y, w, s, fn) { c.save(); c.translate(x, y); c.rotate(w); c.scale(s, s); fn(c); c.restore(); }

  function sternPfad(x, y, r, innen, n, w) {
    const pts = []; n = n || 5;
    for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (w || 0) + i * Math.PI / n, q = i % 2 ? r * innen : r; pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); }
    return poly(pts);
  }
  function funkeln(c, liste, col) { for (const q of liste) { const p = sternPfad(q[0], q[1], q[2], 0.36, 4); L(c, p, INK, 5); flaeche(c, p, col || '#fff6b8'); flaeche(c, sternPfad(q[0], q[1], q[2] * 0.5, 0.4, 4), '#ffffff'); } }
  function dampf(c, liste) { for (const q of liste) { const d = `M${q[0]} ${q[1]} c-9 -8 8 -13 0 -${q[2]}`; L(c, d, INK, 7.5, 0.35); L(c, d, '#fff6e2', 5); } }
  function schein(c, x, y, r, col) {
    const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(0.55, col + 'aa'); g.addColorStop(1, col + '00');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  }

  // ---------- Fische ----------
  // Eigener Raum: Kopf rechts bei x = 72, Schwanz links bei x = -74; gedreht zeigt der Kopf nach rechts oben.

  function rumpf(f) {
    return f.form || `M72 ${f.n || 3} C66 ${-f.ht * 0.6} ${f.hx + 24} ${-f.ht} ${f.hx} ${-f.ht} C${f.hx - 34} ${-f.ht} -32 ${-f.pd} -56 ${-f.pd} L-56 ${f.pd} C-32 ${f.pd} ${f.hx - 34} ${f.hb} ${f.hx} ${f.hb} C${f.hx + 26} ${f.hb} 65 ${f.hb * 0.75} 72 ${f.n || 3}Z`;
  }
  function strahlen(c, liste, col) { for (const q of liste) L(c, `M${q[0]} ${q[1]} L${q[2]} ${q[3]}`, col, 2.2, 0.6); }

  function fischForm(c, f, p) {
    const flosse = (d, o) => F(c, d, p.flosse, Object.assign({ w: 4.4, s: 4, l: 2 }, o));
    const t = f.tw, k = f.gabel;
    // Schwanz
    F(c, `M-46 ${-f.pd + 1} C-56 ${-f.pd} -64 ${-t} -77 ${-t} C${-72 + k * 0.4} ${-t * 0.5} ${-75 + k} -4 ${-75 + k} 0 C${-75 + k} 4 ${-72 + k * 0.4} ${t * 0.5} -77 ${t} C-64 ${t} -56 ${f.pd} -46 ${f.pd - 1}Z`, p.schwanz || p.flosse, { w: 4.4, s: 4, l: 2,
      in: () => { strahlen(c, [[-56, -3, -76, -t + 5], [-56, 3, -76, t - 5], [-58, 0, -76, 0]], mix(p.flosse, INK, 0.45)); if (f.schwanzpunkte) punkte(c, [[-65, -11], [-65, 11], [-59, 3], [-70, -5]], p.punkt, 2.2); } });
    // Rückenflosse, Fettflosse, Bauchflossen
    if (f.segel) F(c, f.segel, p.segel, { w: 4.4, s: 5, l: 3, in: () => {
      strahlen(c, [[24, -12, 30, -50], [14, -12, 14, -56], [2, -12, -4, -58], [-10, -12, -22, -56], [-20, -10, -36, -48]], mix(p.segel, INK, 0.5));
      punkte(c, [[22, -30], [9, -33], [-5, -34], [-19, -32], [17, -43], [1, -46], [-15, -46], [-29, -43]], p.segelpunkt, 3.4); } });
    else flosse(`M${f.hx + 6} ${-f.ht + 5} C${f.hx} ${-f.ht - 10} ${f.hx - 8} ${-f.ht - 15} ${f.hx - 15} ${-f.ht - 15} L${f.hx - 24} ${-f.ht + 6}Z`, { in: () => { if (f.schwanzpunkte) punkte(c, [[f.hx - 8, -f.ht - 5], [f.hx - 14, -f.ht - 8]], p.punkt, 2); } });
    flosse(`M-30 ${-f.pd - 1} C-34 ${-f.pd - 9} -42 ${-f.pd - 11} -46 ${-f.pd - 9} L-42 ${-f.pd + 3}Z`, { s: 2 });
    const saum = (d) => { if (p.saum) L(c, d, p.saum, 4); };
    for (const x of [f.hx - 8, f.hx - 42]) {
      const y = x > -10 ? f.hb - 4 : f.hb * 0.72;
      flosse(`M${x + 9} ${y} C${x + 6} ${y + 11} ${x - 3} ${y + 17} ${x - 11} ${y + 17} L${x - 10} ${y - 2}Z`, { in: () => saum(`M${x + 9} ${y} C${x + 6} ${y + 11} ${x - 3} ${y + 17} ${x - 11} ${y + 17}`) });
    }
    // Rumpf
    F(c, rumpf(f), p.seite, { w: 4.8, s: 5, l: 3, in: () => {
      flaeche(c, `M80 ${f.hb * 0.42} C50 ${f.hb * 0.42} 20 ${f.hb * 0.3} -60 ${f.pd * 0.3} L-60 60 L80 60Z`, p.bauch);
      flaeche(c, `M80 ${-f.ht * 0.3} C40 ${-f.ht * 0.42} 0 ${-f.ht * 0.3} -60 ${-f.pd * 0.2} L-60 -60 L80 -60Z`, p.ruecken);
      for (let i = 0; i < 9; i++) L(c, `M${-46 + i * 12} ${-f.ht * 0.32} l7 4`, p.ruecken, 4, 0.7);
      if (p.band) { L(c, `M-54 1 C-20 1 10 -1 66 2`, p.band, f.band || 9, 0.92); L(c, `M-40 -1 C-10 -2 10 -3 40 -2`, mix(p.band, LICHT, 0.45), 2.4, 0.7); }
      if (f.marken) f.marken(c, p);
      if (p.kopf) flaeche(c, 'M47 -50 C37 -14 37 14 47 50 L90 50 L90 -50Z', p.kopf);
      L(c, `M47 ${-f.ht * 0.62} C38 -4 40 8 47 ${f.hb * 0.72}`, mix(p.kopf || p.seite, INK, 0.55), 3);
      if (p.kehle) L(c, `M41 ${f.hb * 0.66} L61 ${f.hb * 0.4}`, p.kehle, 8.5);
    } });
    // Brustflosse, Maul, Auge
    F(c, `M36 ${f.hb * 0.35} C28 ${f.hb * 0.3} 18 ${f.hb * 0.5} 15 ${f.hb * 0.92} C25 ${f.hb * 1.02} 35 ${f.hb * 0.8} 36 ${f.hb * 0.35}Z`, p.flosse, { w: 3.4, s: 2.5, l: 1.5, in: () => saum(`M15 ${f.hb * 0.92} C25 ${f.hb * 1.02} 35 ${f.hb * 0.8} 36 ${f.hb * 0.35}`) });
    L(c, f.maul || `M72 ${(f.n || 3) + 1} Q64 ${(f.n || 3) + 5} 58 ${(f.n || 3) + 5}`, INK, 3);
    const ey = f.ey === undefined ? -4 : f.ey;
    flaeche(c, oval(56, ey, 5.8), INK); flaeche(c, oval(56, ey, 4), p.auge || '#ffe9a8'); flaeche(c, oval(56.6, ey, 2.5), '#1d1512'); flaeche(c, oval(56.2, ey - 1.8, 1.2), '#ffffff');
  }

  const TUPFEN = [[34, -11], [24, -15], [12, -12], [1, -16], [-10, -10], [-20, -11], [-32, -7], [-43, -4], [18, -6], [-4, -5]];
  const ART = {
    regenbogen: { hx: 14, ht: 21, hb: 20, pd: 8, tw: 18, gabel: 9, schwanzpunkte: 1, band: 11, marken: (c, p) => punkte(c, TUPFEN, p.punkt, 2.7) },
    cutthroat: { hx: 10, ht: 20, hb: 20, pd: 8, tw: 17, gabel: 6, schwanzpunkte: 1, marken: (c, p) => punkte(c, [[-50, -3], [-44, 3], [-37, -5], [-32, 3], [-27, -8], [-20, 1], [-14, -9], [-8, -2], [0, -11], [10, -6], [20, -12], [30, -7]], p.punkt, 3) },
    bachsaibling: { hx: 14, ht: 23, hb: 21, pd: 9, tw: 17, gabel: 4, marken: (c, p) => {
      for (const q of [[34, -14], [22, -17], [9, -14], [-4, -17], [-17, -12], [-31, -9], [-44, -5]]) L(c, `M${q[0]} ${q[1]} q-4 4 -7 0`, p.hell, 3.4);
      for (const q of [[30, -2], [12, -3], [-6, -2], [-24, -1], [-40, 1]]) { flaeche(c, oval(q[0], q[1], 4.6), p.hof); flaeche(c, oval(q[0], q[1], 2.9), p.punkt); } } },
    aesche: { hx: 10, ht: 17, hb: 16, pd: 7, tw: 18, gabel: 13, segel: 'M36 -10 C36 -30 34 -46 28 -52 C12 -58 -18 -63 -38 -50 C-40 -36 -30 -24 -28 -8Z',
      marken: (c, p) => { punkte(c, [[32, -5], [25, -9], [18, -4], [10, -8]], p.punkt, 2.3); for (let i = 0; i < 4; i++) L(c, `M${32 - i * 21} 3 h-13`, p.linie, 2.4, 0.75); } },
    koenigslachs: { hx: 12, ht: 30, hb: 28, pd: 11, tw: 24, gabel: 10, n: 4, ey: -6, maul: 'M73 5 Q62 13 50 10', marken: (c, p) => punkte(c, [[33, -20], [22, -23], [10, -19], [-2, -23], [-14, -17], [-27, -13], [-41, -9], [3, -13], [21, -14]], p.punkt, 2.9) },
    silberlachs: { hx: 10, ht: 16, hb: 15, pd: 7, tw: 20, gabel: 16, marken: (c, p) => { punkte(c, [[27, -10], [12, -11], [-3, -11], [-18, -8]], p.punkt, 1.9); L(c, 'M36 1 C10 -1 -20 0 -48 0', p.glanz, 5, 0.95); for (let i = 0; i < 6; i++) L(c, `M${30 - i * 13} 5 q-4 3 -7 0`, p.linie, 1.8, 0.6); } },
    rotlachs: { hx: 20, ht: 31, hb: 20, pd: 9, tw: 21, gabel: 11, ey: -3,
      form: 'M71 11 C75 5 72 1 66 -4 C58 -11 50 -11 45 -18 C40 -29 30 -35 17 -34 C-4 -33 -26 -17 -56 -9 L-56 9 C-32 14 -8 22 18 21 C40 20 56 19 66 14 L70 16Z',
      maul: 'M71 11 Q62 12 51 9', marken: (c, p) => { L(c, 'M30 -24 C10 -22 -14 -10 -44 -3', p.glanz, 5, 0.55); for (let i = 0; i < 5; i++) L(c, `M${26 - i * 15} 3 q-5 4 -8 0`, p.linie, 2.4, 0.6); } }
  };
  const FARBE = {
    regenbogen: { ruecken: '#6f8a4c', seite: '#dcd6b8', bauch: '#f6ead2', band: '#e4607a', flosse: '#a8a265', punkt: '#33291f' },
    cutthroat: { ruecken: '#a87430', seite: '#d99e47', bauch: '#f3d590', flosse: '#c4783a', punkt: '#3b2418', kehle: '#d6281f', auge: '#fff0c0' },
    bachsaibling: { ruecken: '#38513d', seite: '#4f7050', bauch: '#ee8233', flosse: '#dd5f2b', schwanz: '#5c7148', hell: '#d5d58e', punkt: '#d8332b', hof: '#a9c4d6', saum: '#fff8ea' },
    aesche: { ruecken: '#5e7398', seite: '#a3b1c6', bauch: '#e8e4e0', flosse: '#8a7aa6', segel: '#8b5fa6', segelpunkt: '#f59aa6', punkt: '#2f3048', linie: '#6b7896' },
    koenigslachs: { ruecken: '#2f4b4c', seite: '#8a9c92', bauch: '#efe3cc', flosse: '#566a62', punkt: '#182424' },
    silberlachs: { ruecken: '#5b88a8', seite: '#ccd9e0', bauch: '#ffffff', flosse: '#94adbb', punkt: '#2c4152', glanz: '#ffffff', linie: '#7f98a8' },
    rotlachs: { ruecken: '#b3261f', seite: '#d8412e', bauch: '#e8694a', flosse: '#a92a22', kopf: '#6d8f4c', glanz: '#f58a62', linie: '#8f1d1c' }
  };
  const SCHILLER = {
    regenbogen: { ruecken: '#5b3fc0', seite: '#46d6d2', bauch: '#d4fff0', band: '#ffd83c', flosse: '#ff5fb0', punkt: '#2a1a6a', auge: '#ffffff' },
    cutthroat: { ruecken: '#1f9e7a', seite: '#62e6a0', bauch: '#eaffb8', flosse: '#ff9a2e', punkt: '#0d4f66', kehle: '#c026d0', auge: '#ffffff' },
    bachsaibling: { ruecken: '#8b2fa8', seite: '#d255c8', bauch: '#ffe14a', flosse: '#29c5e8', schwanz: '#29c5e8', hell: '#ffd0f4', punkt: '#ffffff', hof: '#35e0f0', saum: '#ffffff' },
    aesche: { ruecken: '#e08a10', seite: '#ffc93a', bauch: '#fff4b0', flosse: '#ff7a3a', segel: '#17b8a8', segelpunkt: '#fff27a', punkt: '#8a2a1a', linie: '#e0672a' },
    koenigslachs: { ruecken: '#2a1a5c', seite: '#5a35a8', bauch: '#ff8ad0', flosse: '#f2b52e', punkt: '#ffe066', auge: '#ffffff' },
    silberlachs: { ruecken: '#ff4f86', seite: '#ff9dbb', bauch: '#fff0d8', flosse: '#ffcf3a', punkt: '#a01a5c', glanz: '#ffffff', linie: '#e0407a' },
    rotlachs: { ruecken: '#1f58c8', seite: '#2f8cf0', bauch: '#7fd8ff', flosse: '#1b3f9c', kopf: '#ffd22e', glanz: '#a8f0ff', linie: '#123a8a' }
  };
  // Shinys sehen auf dem Symbol so aus wie der 3D-Fisch: Farben aus fische.js [Rücken, Seite, Bauch, Akzent]
  const AKZENT = { regenbogen: ['band'], cutthroat: ['kehle', 'flosse', 'schwanz'], bachsaibling: ['punkt', 'hof', 'hell', 'flosse', 'schwanz'], aesche: ['segel', 'flosse'], koenigslachs: ['flosse', 'punkt'], silberlachs: ['flosse', 'linie'], rotlachs: ['kopf'] };
  for (const art in SCHILLER) {
    const f = window.FISCH_FARBEN && window.FISCH_FARBEN[art]; if (!f) continue;
    const p = SCHILLER[art]; [p.ruecken, p.seite, p.bauch] = f.shiny; p.flosse = f.shiny[0];
    for (const k of AKZENT[art]) p[k] = f.shiny[3];
  }
  for (const art of Object.keys(ART)) {
    const mal = p => c => lage(c, 63, art === 'aesche' ? 69 : 65, -0.72, art === 'koenigslachs' ? 0.83 : 0.85, () => fischForm(c, ART[art], p));
    D['fisch:' + art] = { z: mal(FARBE[art]) };
    D['fisch:' + art + ':shiny'] = { z: c => { mal(SCHILLER[art])(c); funkeln(c, [[105, 88, 14], [84, 111, 9], art === 'aesche' ? [16, 22, 9] : [22, 24, 12]]); } };
  }

  // ---------- Gerichte ----------

  function teller(c, col, rand) {
    F(c, oval(64, 82, 57, 33), col || '#f3e7cf', { s: 7 });
    c.save(); L(c, oval(64, 81, 50, 27.5), rand || '#7fa3a0', 3.2); flaeche(c, oval(65, 82, 40, 20), INK, 0.13); c.restore();
  }
  const blatt = (c, x, y, w, s, col) => lage(c, x, y, w, s, () => { F(c, 'M0 0 C-9 -8 -8 -20 0 -28 C8 -20 9 -8 0 0Z', col || '#6f9a3e', { w: 3.4, s: 3, l: 2 }); L(c, 'M0 -2 V-20', '#3f6428', 2); });
  function zitrone(c, x, y, r) { F(c, oval(x, y, r), '#f3c62f', { w: 3.6, s: 2, l: 0 }); flaeche(c, oval(x, y, r * 0.76), '#fff3b0'); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.2; L(c, `M${x} ${y} L${x + Math.cos(a) * r * 0.72} ${y + Math.sin(a) * r * 0.72}`, '#e8b423', 2.2); } }

  D['gericht:butterbrot'] = { z: c => {
    F(c, 'M22 58 C8 44 18 20 42 22 C56 12 86 12 96 24 C118 26 122 50 108 60 L106 100 C106 110 100 112 92 112 L36 112 C28 112 24 108 24 100Z', '#a8652f', { s: 7 });
    flaeche(c, 'M30 56 C18 44 26 28 44 30 C56 20 82 20 92 31 C108 32 112 48 100 56 L98 98 C98 103 96 104 91 104 L38 104 C33 104 32 102 32 98Z', '#f0d29a');
    punkte(c, [[40, 94], [90, 92], [86, 100], [36, 82], [94, 78]], '#cf9f60', 2.6);
    F(c, 'M36 44 C40 32 56 36 64 30 C78 26 98 34 96 46 C92 54 94 62 90 72 C86 84 78 74 72 82 C64 94 56 82 50 86 C36 88 42 70 38 62 C34 56 34 50 36 44Z', '#ffd94f', { w: 3, s: 5, l: 4 });
    L(c, 'M46 48 C56 40 66 46 80 40', '#fff6c0', 5, 0.9); L(c, 'M50 64 C60 58 68 62 80 56', '#fff6c0', 4.5, 0.8);
  } };

  function bratfisch(c, col, o) { // liegend, Kopf rechts, Mitte 0/0
    o = o || {};
    F(c, 'M-34 0 C-42 -4 -48 -15 -56 -16 C-52 -6 -52 6 -56 16 C-48 15 -42 4 -34 0Z', mix(col, INK, 0.18), { s: 3, l: 2, w: o.w || 4 });
    F(c, o.segel || 'M14 -15 C6 -26 -6 -28 -14 -26 L-16 -10Z', o.flosse || mix(col, INK, 0.18), { s: 3, l: 2, w: o.w || 4, in: () => { if (o.segel) { strahlen(c, [[10, -14, 14, -40], [0, -14, -2, -44], [-10, -14, -18, -42]], INK); punkte(c, [[8, -26], [-4, -28], [-16, -26], [3, -36], [-11, -36]], '#f59aa6', 2.8); } } });
    F(c, 'M4 14 C0 24 -8 26 -14 25 L-12 10Z', mix(col, INK, 0.18), { s: 3, l: 2, w: o.w || 4 });
    F(c, 'M48 3 C38 -15 14 -21 -4 -17 C-20 -14 -32 -6 -42 -5 L-42 5 C-30 7 -18 16 0 18 C20 20 38 16 48 3Z', col, { s: 6, l: 3.5, w: o.w || 4.4, in: () => { if (o.in) o.in(); } });
    L(c, 'M27 -14 C20 -4 21 6 27 14', mix(col, INK, 0.5), 3); flaeche(c, oval(36, -2, 3.8), INK); flaeche(c, oval(35.4, -3, 1.3), '#fff');
  }
  D['gericht:steckerlfisch'] = { z: c => lage(c, 64, 64, -0.86, 1, () => {
    F(c, 'M-77 -4 L72 -4 L82 0 L72 4 L-77 4Z', '#c08a4e', { s: 2, l: 2 });
    lage(c, 6, 0, 0, 1.12, () => bratfisch(c, '#d98a34', { in: () => { for (const x of [-22, -9, 4, 16]) L(c, `M${x + 5} -22 L${x - 5} 22`, '#7a3d1c', 5, 0.85); } }));
    F(c, 'M-62 -4 L-44 -4 L-44 4 L-62 4Z', '#c08a4e', { s: 2, l: 2 });
  }), danach: c => dampf(c, [[34, 44, 22], [52, 30, 20]]) };

  D['gericht:fischkuechlein'] = { z: c => {
    teller(c);
    const k = (x, y) => { F(c, `M${x - 25} ${y} C${x - 27} ${y - 14} ${x - 12} ${y - 19} ${x} ${y - 18} C${x + 14} ${y - 19} ${x + 27} ${y - 13} ${x + 25} ${y} C${x + 27} ${y + 12} ${x + 13} ${y + 17} ${x} ${y + 16} C${x - 14} ${y + 17} ${x - 26} ${y + 12} ${x - 25} ${y}Z`, '#d98f34', { s: 7, in: () => {
      flaeche(c, oval(x - 1, y - 6, 19, 9), '#f0b655'); punkte(c, [[x - 10, y - 7], [x + 6, y - 10], [x + 11, y - 2]], '#a65a22', 2.6); punkte(c, [[x - 2, y - 3], [x - 15, y + 3]], '#6f9a3e', 2.4); } }); };
    k(40, 76); k(86, 78); k(63, 52);
    zitrone(c, 68, 95, 12); blatt(c, 52, 101, -1.1, 0.75);
  } };

  D['gericht:kraeuteraesche'] = { z: c => {
    teller(c, '#f3e7cf', '#8aa05a');
    blatt(c, 36, 74, -0.7, 1); blatt(c, 97, 74, 0.5, 1); blatt(c, 88, 72, -0.1, 0.9);
    lage(c, 65, 86, -0.12, 0.86, () => bratfisch(c, '#a9a6bd', { segel: 'M20 -14 C20 -34 8 -42 -14 -42 C-28 -42 -30 -30 -24 -10Z', flosse: '#8b5fa6', in: () => { flaeche(c, 'M-50 5 C-20 4 20 6 60 4 L60 30 L-50 30Z', '#ecd9b2'); punkte(c, [[-24, -4], [-12, 6], [-2, -8], [8, 4], [16, -8]], '#5f8a35', 3); } }));
    F(c, 'M50 79 L62 74 L73 79 L73 87 L61 92 L50 87Z', '#ffdf5c', { w: 3.4, s: 4, l: 2.5 });
  } };

  D['gericht:fischsuppe'] = { z: c => {
    F(c, 'M10 58 C12 96 34 114 64 114 C94 114 116 96 118 58Z', '#4f8583', { s: 9, in: () => { L(c, 'M12 76 C34 94 94 94 116 76', '#f0d9a8', 6); } });
    F(c, oval(64, 58, 55, 21), '#6fa39c', { s: 3 });
    F(c, oval(64, 60, 45, 15), '#eda94a', { w: 3, s: 0, l: 0, in: () => flaeche(c, oval(56, 56, 30, 7), '#f9cd78') });
    F(c, 'M64 62 C62 48 60 40 44 27 C58 26 64 30 70 35 C74 27 82 22 96 22 C86 36 82 46 84 62Z', '#dd7a5c', { s: 5, in: () => { L(c, 'M70 40 L56 30 M73 40 L84 28 M72 38 L73 56', '#8f3b34', 2.4, 0.7); } });
    F(c, 'M24 58 l12 -5 l9 6 l-11 6Z', '#f7e29a', { w: 3, s: 2, l: 1 }); F(c, oval(97, 60, 7.5, 4.6), '#e8662c', { w: 3, s: 1, l: 1 });
    flaeche(c, oval(52, 68, 4, 2.4), '#5f8a35'); flaeche(c, oval(88, 68, 3.6, 2.2), '#5f8a35');
  }, danach: c => dampf(c, [[26, 44, 24], [108, 42, 24]]) };

  D['gericht:lachssteak'] = { z: c => {
    F(c, 'M64 16 C96 12 118 38 114 66 C112 88 104 104 96 110 C86 114 80 104 80 92 C80 82 74 76 64 76 C54 76 48 82 48 92 C48 104 42 114 32 110 C22 104 14 88 13 66 C10 38 32 12 64 16Z', '#8b8f94', { s: 7 });
    F(c, 'M64 24 C90 21 108 42 105 66 C104 84 98 96 94 101 C88 102 88 94 88 88 C87 74 76 67 64 67 C52 67 41 74 40 88 C40 94 40 102 34 101 C30 96 23 84 22 66 C20 42 38 21 64 24Z', '#f58a52', { w: 0, s: 6, l: 4, in: () => {
      for (const d of ['M64 24 V46', 'M54 28 C52 44 38 48 24 50', 'M74 28 C76 44 90 48 106 50', 'M48 48 C42 58 32 62 20 64', 'M80 48 C86 58 96 62 108 64', 'M40 68 C34 76 28 78 22 80', 'M88 68 C94 76 100 78 106 80']) L(c, d, '#ffd9b8', 3.4);
      for (const x of [16, 40, 64, 88]) L(c, `M${x} 62 L${x + 34} 14`, '#8a3f22', 5.5, 0.72); } });
    F(c, oval(64, 52, 6.5), '#fbeedd', { w: 3, s: 2, l: 0 });
    zitrone(c, 64, 97, 15); blatt(c, 84, 112, 0.9, 0.8);
  } };

  D['gericht:raeucherlachs'] = { z: c => {
    F(c, 'M10 72 L88 40 C100 36 118 54 118 64 L118 74 L44 114 C38 116 32 114 28 110 L10 84Z', '#8d5a32', { s: 3 });
    F(c, 'M10 72 L88 40 C100 36 118 54 118 64 L44 103 C38 105 32 103 28 99Z', '#c58a4f', { s: 3, in: () => { L(c, 'M30 86 L104 50 M44 98 L112 62', '#8d5a32', 2.4, 0.6); } });
    const s = (x, y, w) => lage(c, x, y, w, 1, () => F(c, 'M-26 8 C-30 -8 -14 -20 2 -18 C20 -18 28 -6 26 8 C20 16 10 10 0 14 C-10 18 -20 16 -26 8Z', '#f07a45', { s: 5, l: 3, in: () => { for (let i = -2; i < 4; i++) L(c, `M${i * 11 - 12} 18 C${i * 11 - 14} 4 ${i * 11 - 4} -6 ${i * 11 + 4} -20`, '#ffc79e', 3.2, 0.95); } }));
    s(87, 52, -0.3); s(64, 63, -0.35); s(42, 76, -0.4);
    for (const q of [[58, 60, -0.3], [58, 60, 0.35], [58, 60, 1], [58, 60, -1]]) lage(c, q[0], q[1], q[2], 1, () => L(c, 'M0 0 V-16 M0 -8 l-5 -5 M0 -8 l5 -5', '#4f7a2c', 3));
  }, danach: c => dampf(c, [[30, 48, 24], [54, 36, 24]]) };

  D['gericht:koenigsfilet'] = { z: c => {
    teller(c, '#fff4dc', '#dba52c'); blatt(c, 24, 90, -1, 0.95); blatt(c, 106, 92, 1.2, 0.95);
    F(c, 'M18 76 C18 58 44 48 70 50 C94 50 112 62 112 74 C112 90 88 98 62 97 C38 98 18 92 18 76Z', '#a8492a', { s: 5 });
    F(c, 'M18 73 C20 56 44 47 70 48 C94 49 112 60 112 71 C108 84 86 88 62 87 C38 88 20 84 18 73Z', '#f58450', { w: 3.4, s: 4, in: () => { for (const x of [30, 48, 66, 84, 102]) L(c, `M${x + 8} 44 C${x - 6} 58 ${x - 6} 76 ${x + 4} 92`, '#ffd6ae', 3.6); } });
    F(c, 'M42 50 L36 14 L53 28 L65 8 L77 28 L94 14 L88 50 C76 56 54 56 42 50Z', '#f6c12f', { s: 6, in: () => { L(c, 'M42 45 C54 51 76 51 88 45', '#c47d18', 4); } });
    punkte(c, [[36, 14], [65, 9], [94, 14]], INK, 6.4); punkte(c, [[36, 14], [65, 9], [94, 14]], '#ffe58a', 3.8); F(c, oval(65, 37, 5.5, 6.5), '#d2342c', { w: 3, s: 2, l: 2 });
  } };

  D['gericht:schimmermahl'] = { davor: c => schein(c, 64, 62, 64, '#ffe98a'), z: c => {
    teller(c, '#5d4a92', '#ffd75a');
    lage(c, 62, 66, -0.2, 1.08, () => bratfisch(c, '#4fd6cc', { flosse: '#ff79bd', in: () => { L(c, 'M-50 10 C-20 12 20 14 60 8', '#ffd84a', 13); L(c, 'M-50 1 C-20 1 20 2 60 0', '#ff79bd', 8); punkte(c, [[-22, -8], [-8, -11], [6, -9], [16, -12]], '#ffffff', 2.4); } }));
    for (const q of [[28, 99, '#ff79bd'], [100, 95, '#ffd84a'], [64, 104, '#7ff0d8']]) { for (let i = 0; i < 5; i++) { const a = i * TAU / 5; flaeche(c, oval(q[0] + Math.cos(a) * 5, q[1] + Math.sin(a) * 4, 5.4), INK); } for (let i = 0; i < 5; i++) { const a = i * TAU / 5; flaeche(c, oval(q[0] + Math.cos(a) * 5, q[1] + Math.sin(a) * 4, 3.6), q[2]); } flaeche(c, oval(q[0], q[1], 3), '#fff6c8'); }
    funkeln(c, [[30, 28, 15], [98, 24, 18], [62, 16, 10]]);
  } };

  // ---------- Zutaten ----------

  D['zutat:salz'] = { z: c => lage(c, 60, 58, 0.42, 1, () => {
    F(c, 'M-24 -24 L24 -24 L30 42 C30 50 -30 50 -30 42Z', '#cfe4e2', { s: 7, in: () => { flaeche(c, 'M-40 2 C-20 -4 10 6 40 0 L40 60 L-40 60Z', '#ffffff'); L(c, 'M-17 -16 L-21 36', '#ffffff', 5, 0.9); } });
    F(c, 'M-27 -22 C-28 -48 28 -48 27 -22Z', '#a9adb0', { s: 6 }); punkte(c, [[-10, -34], [2, -37], [13, -33], [-3, -29]], INK, 2.8);
    F(c, 'M-12 14 h24 v18 h-24Z', '#4d86a8', { w: 3, s: 2, l: 2 });
  }), danach: c => { for (const q of [[104, 28], [114, 44], [100, 46], [111, 62], [94, 14]]) { flaeche(c, `M${q[0] - 5} ${q[1]} l5 -5 l5 5 l-5 5Z`, INK); flaeche(c, `M${q[0] - 3} ${q[1]} l3 -3 l3 3 l-3 3Z`, '#fff'); } } };

  D['zutat:kartoffel'] = { z: c => {
    F(c, 'M52 30 C74 12 108 20 114 46 C119 70 98 86 78 84 C56 84 38 46 52 30Z', '#b98544', { s: 8 });
    F(c, 'M16 70 C16 48 38 40 58 46 C78 52 96 62 94 84 C92 106 66 114 44 108 C24 104 15 90 16 70Z', '#d5a45c', { s: 9, l: 5 });
    for (const q of [[38, 66], [62, 72], [48, 90], [76, 90], [88, 36], [102, 54]]) { L(c, `M${q[0] - 5} ${q[1]} q5 5 10 0`, '#7d5128', 3.2); }
    punkte(c, [[30, 82], [70, 58], [62, 98], [76, 30]], '#9a6a35', 2);
  } };

  D['zutat:kraeuter'] = { z: c => {
    for (const d of ['M64 84 C56 60 40 44 28 34', 'M64 84 C62 54 62 34 62 18', 'M64 84 C72 60 86 46 100 36', 'M60 84 L46 116', 'M64 84 L64 118', 'M68 84 L82 116']) R(c, d, '#7fa04a', 4);
    const b = [[28, 36, -0.8], [40, 48, -1.5], [36, 62, -1.2], [44, 44, 0.1], [62, 26, 0], [58, 42, -0.9], [66, 42, 0.9], [100, 38, 0.8], [88, 50, 1.5], [90, 64, 1.2], [84, 44, -0.1], [58, 62, -0.9], [70, 62, 0.9]];
    b.forEach((q, i) => blatt(c, q[0], q[1], q[2], 0.92, i % 3 === 1 ? '#8fb84c' : '#5f9440'));
    F(c, 'M50 80 C58 86 70 86 78 80 L80 92 C70 98 58 98 48 92Z', '#d9b678', { w: 3.6, s: 3, l: 2, in: () => L(c, 'M48 87 C58 92 70 92 80 86', '#9a7440', 2) });
  } };

  D['zutat:butter'] = { z: c => {
    F(c, 'M8 86 L52 60 L122 78 L80 110Z', '#e8efe9', { s: 4, in: () => L(c, 'M30 86 L82 100 L108 82', '#86aeb0', 3.4) });
    F(c, 'M24 58 L60 36 L110 48 L110 72 L76 96 L24 82Z', '#ffd548', { s: 0, l: 0 });
    flaeche(c, 'M26 59 L76 71 L76 94 L26 81Z', '#f3b930'); flaeche(c, 'M78 71 L108 50 L108 71 L78 93Z', '#d99a22'); flaeche(c, 'M28 58 L60 38 L106 49 L76 69Z', '#ffe885');
    L(c, 'M24 58 L76 71 L110 48 M76 71 V96', INK, 3.2); L(c, 'M36 57 L60 43', '#fffbe0', 4.5);
    L(c, 'M42 63 L42 85 M58 67 L58 90', '#c98a1e', 2.4);
  } };

  D['zutat:brot'] = { z: c => lage(c, 64, 64, -0.35, 1, () => {
    F(c, 'M-54 8 C-60 -22 -30 -32 0 -32 C34 -32 60 -20 54 10 C52 28 34 32 0 32 C-36 32 -52 28 -54 8Z', '#c27a34', { s: 10, l: 5 });
    for (const x of [-30, -4, 22]) { F(c, `M${x - 8} 6 C${x - 8} -10 ${x} -22 ${x + 12} -26 C${x + 14} -12 ${x + 6} 2 ${x - 8} 6Z`, '#f3cf8c', { w: 3, s: 3, l: 0 }); }
    punkte(c, [[-42, 0], [-20, 14], [12, 14], [40, 2], [-36, 18], [32, 18]], '#ffe6b0', 2.3);
  }) };

  D['zutat:holzspaene'] = { z: c => {
    const span = (x, y, w, s, col) => lage(c, x, y, w, s, () => { F(c, 'M-26 -6 L22 -12 L28 4 L-20 12Z', col, { w: 4, s: 4, l: 2.5 }); L(c, 'M-16 1 L16 -3', mix(col, INK, 0.4), 2.4); });
    span(34, 94, 0.25, 1, '#a8703f'); span(92, 96, -0.2, 1, '#c08a4e'); span(64, 100, 0.05, 1.1, '#d9a866'); span(42, 76, -0.5, 1, '#d9a866'); span(86, 76, 0.5, 1, '#a8703f');
    // Hobellocke
    F(c, 'M38 66 C22 40 44 14 70 18 C98 22 102 56 80 64 C62 68 50 50 62 40 C70 36 78 44 72 50 L78 56 C92 46 82 26 66 28 C44 30 42 56 66 78 L54 86 C48 80 42 74 38 66Z', '#edc58a', { s: 5, l: 4 });
    L(c, 'M46 60 C36 42 48 26 66 23', '#b98a52', 2.4);
  } };

  D['zutat:honig'] = { z: c => {
    F(c, 'M24 46 C14 56 14 100 24 110 C36 118 80 118 92 110 C102 100 102 56 92 46Z', '#f0a21e', { s: 9, l: 0, in: () => { flaeche(c, 'M10 40 H110 V54 C80 60 40 50 10 56Z', '#fbe9b8'); L(c, 'M27 62 C24 76 24 90 28 102', '#fff0b0', 6, 0.9); punkte(c, [[80, 70], [86, 90]], '#ffd76a', 4); } });
    F(c, 'M22 34 H94 V48 H22Z', '#f3e3bb', { s: 3 });
    F(c, 'M36 66 H80 V94 H36Z', '#fdf0cd', { w: 3.4, s: 2, l: 0 }); F(c, 'M58 69 L68 74.500 V85 L58 91 L48 85 V74.500Z', '#e8951c', { w: 3, s: 2, l: 1 });
    R(c, 'M112 12 L84 36', '#a8703f', 5);
    lage(c, 76, 42, 0.86, 1, () => { F(c, oval(0, 0, 14, 17), '#c98a48', { s: 5, in: () => { for (const y of [-9, -2, 5, 12]) L(c, `M-16 ${y} H16`, '#7a4a24', 3.4); } }); });
    F(c, 'M66 48 C68 56 64 60 66 67 C68 73 76 72 76 66 C76 58 82 56 84 48Z', '#ffbe32', { w: 3.4, s: 3, l: 2 });
  } };

  // ---------- Angelruten ----------

  // Gebogener Stab von a nach b. teil(t0, t1, w0, w1) gibt ein Stück als Pfad, an(t) Punkt und Richtung.
  function stab(a, m, b, wild) {
    const an = t => {
      const u = 1 - t; let x = u * u * a[0] + 2 * u * t * m[0] + t * t * b[0], y = u * u * a[1] + 2 * u * t * m[1] + t * t * b[1];
      const dx = 2 * u * (m[0] - a[0]) + 2 * t * (b[0] - m[0]), dy = 2 * u * (m[1] - a[1]) + 2 * t * (b[1] - m[1]), l = Math.hypot(dx, dy), k = wild ? wild * Math.sin(t * 13) * Math.min(1, t * 2.5) : 0;
      return { x: x - dy / l * k, y: y + dx / l * k, nx: -dy / l, ny: dx / l, w: Math.atan2(dy, dx) };
    };
    const teil = (t0, t1, w0, w1) => { const l = [], r = []; for (let i = 0; i <= 20; i++) { const t = t0 + (t1 - t0) * i / 20, q = an(t), w = (w0 + (w1 - w0) * i / 20) / 2; l.push([q.x + q.nx * w, q.y + q.ny * w]); r.unshift([q.x - q.nx * w, q.y - q.ny * w]); } return poly(l.concat(r)); };
    return { an, teil };
  }

  // Rollen, gezeichnet um 0/0; -y zeigt zur Rute
  const ROLLE = {
    rund(c, o) {
      R(c, 'M0 -16 V-4', o.metall, 5); F(c, oval(0, 0, 14), o.rolle, { s: 5 }); F(c, oval(0, 0, 7), o.metall, { w: 3, s: 2, l: 2 });
      R(c, 'M0 0 L13 9', o.metall, 3.4); F(c, oval(15, 10, 5.4), o.knauf || '#e8d3a4', { w: 3.4, s: 2, l: 1.5 });
    },
    fliege(c, o) {
      R(c, 'M0 -20 V-6', o.metall, 5); F(c, oval(0, 0, 19), o.rolle, { s: 5 });
      flaeche(c, oval(0, 0, 13.5), o.schnur); L(c, oval(0, 0, 13.5), INK, 2.6);
      for (let i = 0; i < 5; i++) { const a = i * TAU / 5; R(c, `M0 0 L${Math.cos(a) * 14} ${Math.sin(a) * 14}`, o.rolle, 3, 3); } F(c, oval(0, 0, 5), o.metall, { w: 3, s: 1, l: 1 }); F(c, oval(12, 12, 4.8), '#e8d3a4', { w: 3.2, s: 1, l: 1 });
    },
    spinn(c, o) { // Spule zeigt nach +x (zur Spitze)
      R(c, 'M0 -19 L-4 -2', o.metall, 6); R(c, 'M-8 4 L-15 20', o.metall, 4); F(c, oval(-16, 22, 6), o.knauf || INK, { w: 3.4, s: 2, l: 1.5 });
      F(c, 'M-18 -4 C-18 -12 4 -13 8 -10 L8 12 C0 15 -18 14 -18 -4Z', o.rolle, { s: 5 });
      F(c, 'M8 -12 H13 V-8 H25 V-12 H30 V13 H25 V9 H13 V13 H8Z', o.metall, { s: 3, l: 2 }); flaeche(c, 'M15 -6 H23 V7 H15Z', o.schnur);
      R(c, 'M8 -13 C16 -26 34 -18 31 -4', o.metall, 2.8, 4);
    },
    multi(c, o) {
      R(c, 'M-9 -20 V-6 M9 -20 V-6', o.metall, 5); F(c, 'M-20 -10 H20 V14 H-20Z', o.schnur, { s: 5, in: () => { for (let x = -16; x < 20; x += 6) L(c, `M${x} -12 V16`, mix(o.schnur, INK, 0.4), 2); } });
      F(c, 'M-27 -14 H-17 V18 H-27Z', o.rolle, { s: 3 }); F(c, oval(20, 2, 16, 18), o.rolle, { s: 6 }); F(c, sternPfad(20, 2, 11, 0.5, 5), o.metall, { w: 3, s: 2, l: 2 });
      R(c, 'M20 2 L33 14', o.metall, 4.5); F(c, oval(35, 16, 6.5), o.knauf || INK, { w: 3.6, s: 2, l: 2 });
    }
  };

  function rute(c, o) {
    const s = stab(o.a, o.m, o.b, o.wild), g = o.griff, spitze = s.an(1);
    const ring = (t, r) => { const q = s.an(t), d = o.dick * (1 - t * 0.6) / 2 + r * 0.8; L(c, oval(q.x + q.nx * d, q.y + q.ny * d, r), INK, 5.6); L(c, oval(q.x + q.nx * d, q.y + q.ny * d, r), o.metall, 2.6); };
    if (o.leine) o.leine(c, spitze);
    (o.ringe || [[0.52, 4.6], [0.7, 3.8], [0.86, 3.2]]).forEach(r => ring(r[0], r[1]));
    F(c, s.teil(g - 0.04, 1, o.dick, o.duenn), o.blank, { w: 3, s: o.dick * 0.26, l: o.dick * 0.14, tup: o.muster ? 0 : 0.12, in: () => { if (o.muster) o.muster(c, s); } });
    for (const t of o.wicklung || [0.5, 0.68, 0.84]) F(c, s.teil(t - 0.018, t + 0.018, o.dick * (1.25 - t * 0.55), o.dick * (1.22 - t * 0.55)), o.wickel, { w: 2.6, s: 1, l: 1 });
    // Griff mit Endknauf und Rollenhalter
    F(c, s.teil(0, g, o.gd, o.gd * 0.82), o.griffFarbe, { s: 4.5, l: 3, in: () => { if (o.griffMuster) o.griffMuster(c, s, g); } });
    F(c, s.teil(-0.025, 0.035, o.gd * 1.22, o.gd * 1.22), o.metall, { w: 3.8, s: 3, l: 2 }); F(c, s.teil(g - 0.025, g + 0.025, o.gd, o.gd * 0.85), o.metall, { w: 3.4, s: 2, l: 2 });
    if (o.seil) o.seil(c, s);
    if (o.rollenart) { const q = s.an(o.rt), d = o.gd / 2 + o.rd; lage(c, q.x + q.nx * d, q.y + q.ny * d, q.w, o.rs || 1, () => ROLLE[o.rollenart](c, o)); }
    if (o.zusatz) o.zusatz(c, s);
  }
  const kork = (c, s, g) => { for (let i = 1; i < 6; i++) { const q = s.an(g * i / 6); L(c, `M${q.x + q.nx * 9} ${q.y + q.ny * 9} L${q.x - q.nx * 9} ${q.y - q.ny * 9}`, '#8a5a34', 2, 0.75); } };
  const rippen = (c, s, g) => { for (let i = 1; i < 8; i++) { const q = s.an(g * i / 8); L(c, `M${q.x + q.nx * 9} ${q.y + q.ny * 9} L${q.x - q.nx * 9} ${q.y - q.ny * 9}`, '#9a8f8a', 1.8, 0.6); } };
  function hakenKlein(c, x, y, s) { lage(c, x, y, 0, s || 1, () => { R(c, 'M0 0 V13 C0 24 -14 24 -14 13', '#c9ced0', 3, 4); flaeche(c, 'M-18 15 L-14 6 L-10 15Z', INK); }); }

  function schwimmer(c, x, y, s) { lage(c, x, y, 0, s, () => { R(c, 'M0 -18 V20', '#7a4a2c', 3); F(c, oval(0, 0, 10, 12), '#fdf3dc', { s: 4, l: 2, in: () => flaeche(c, 'M-20 -20 H20 V0 H-20Z', '#dc3a2c') }); }); }

  D['rute:allround'] = { z: c => rute(c, { a: [13, 113], m: [62, 62], b: [98, 13], griff: 0.36, dick: 9, duenn: 5, gd: 13, blank: '#c0702f', wickel: '#e6b84a', metall: '#c9ab62', griffFarbe: '#dcab6c', griffMuster: kork, rollenart: 'rund', rt: 0.24, rd: 15, rolle: '#3f7672',
    leine: (k, q) => { L(k, `M${q.x} ${q.y} C108 26 108 40 108 58`, INK, 3); schwimmer(k, 108, 74, 1.15); } }) };

  D['rute:fliege'] = { z: c => rute(c, { a: [15, 107], m: [54, 64], b: [84, 10], griff: 0.3, dick: 8, duenn: 4.5, gd: 12, blank: '#69a04e', wickel: '#f0dfa8', metall: '#cfd3cf', griffFarbe: '#e2b478', griffMuster: kork, rollenart: 'fliege', rt: 0.07, rd: 14, rs: 0.94, rolle: '#c9a24a', schnur: '#f2e25a', ringe: [[0.48, 4], [0.66, 3.4], [0.84, 3]],
    leine: (k, q) => { R(k, `M${q.x} ${q.y} C104 2 122 18 106 34 C88 50 74 58 88 70 C96 76 102 78 104 86`, '#f2e25a', 3.2, 3.6);
      lage(k, 104, 96, 0.3, 0.62, () => fliegeKoeder(k)); } }) };

  D['rute:spinn'] = { z: c => rute(c, { a: [12, 112], m: [58, 60], b: [102, 14], griff: 0.38, dick: 9.5, duenn: 5, gd: 12.5, blank: '#3f98d0', wickel: '#f7f0dc', metall: '#d3dadd', griffFarbe: '#4a4448', griffMuster: rippen, rollenart: 'spinn', rt: 0.27, rd: 18, rs: 1, rolle: '#2f5f8c', schnur: '#f2a03c', knauf: '#e0562f', ringe: [[0.55, 6], [0.73, 4.8], [0.88, 3.6]],
    leine: (k, q) => { L(k, `M${q.x} ${q.y} L110 48`, INK, 3); F(k, 'M110 46 C98 60 100 76 110 82 C120 76 122 60 110 46Z', '#dfe6e8', { s: 4, l: 3, w: 3.8, in: () => L(k, 'M105 60 L115 70', '#e0562f', 5) }); hakenKlein(k, 112, 84, 0.85); } }) };

  D['rute:lachs'] = { z: c => rute(c, { a: [11, 111], m: [78, 58], b: [94, 12], griff: 0.36, dick: 15, duenn: 8, gd: 17, blank: '#cf3a2c', wickel: '#f0bf45', metall: '#e3b548', griffFarbe: '#7a4c34', griffMuster: rippen, rollenart: 'multi', rt: 0.24, rd: 17, rs: 0.92, rolle: '#d59a32', schnur: '#f3e7cf', knauf: '#2f2a2c', ringe: [[0.64, 5.4], [0.82, 4.4]], wicklung: [0.52, 0.76],
    leine: (k, q) => { L(k, `M${q.x} ${q.y} C106 20 110 28 110 40`, INK, 3.4); hakenKlein(k, 114, 40, 1.35); } }) };

  // Rutenfarben: dieselbe Rute als dickes Musterstück ohne Leine
  function skin(o) {
    return { z: c => rute(c, Object.assign({ a: [16, 112], m: [64, 64], b: [113, 15], griff: 0.32, dick: 22, duenn: 16, gd: 22, rollenart: 'rund', rt: 0.2, rd: 13, rs: 1.05, ringe: [[0.6, 7], [0.86, 6]], wicklung: [0.6, 0.86] }, o)) };
  }
  D['skin:bambus'] = skin({ blank: '#dfb75f', griffFarbe: '#c4925a', griffMuster: kork, wickel: '#7c4a2c', metall: '#c9a24a', rolle: '#8a5a34', zusatz: (c, s) => { for (const t of [0.46, 0.73, 0.95]) { F(c, s.teil(t - 0.02, t + 0.02, 27 - t * 8, 27 - t * 8), '#b98a3a', { w: 3, s: 1, l: 1.5 }); } const q = s.an(0.73); blatt(c, q.x - 4, q.y - 4, -0.9, 0.85, '#7d9c45'); blatt(c, q.x - 4, q.y - 4, 0, 0.7, '#8fb04e'); } });
  D['skin:lack'] = skin({ blank: '#c9241d', griffFarbe: '#4a2c26', griffMuster: rippen, wickel: '#f0c04a', metall: '#f0c04a', rolle: '#8f1d19', wicklung: [0.54, 0.61, 0.84, 0.91], zusatz: (c, s) => { const a = s.an(0.65), b = s.an(0.79); L(c, `M${a.x - 3} ${a.y - 3} L${b.x - 3} ${b.y - 3}`, '#ffffff', 5, 0.95); } });
  D['skin:wald'] = skin({ blank: '#3f7a4c', griffFarbe: '#dcab6c', griffMuster: kork, wickel: '#efdfa8', metall: '#c2bda9', rolle: '#2f5a3a', muster: (c, s) => { for (let t = 0.4; t < 1.02; t += 0.075) { const a = s.an(t), b = s.an(t - 0.075); L(c, `M${b.x + b.nx * 11} ${b.y + b.ny * 11} L${a.x} ${a.y} L${b.x - b.nx * 11} ${b.y - b.ny * 11}`, '#8cc46a', 3.6, 0.95); } } });
  D['skin:carbon'] = skin({ blank: '#38363c', griffFarbe: '#4d4a50', griffMuster: rippen, wickel: '#ff7a26', metall: '#ff7a26', rolle: '#34323a', muster: (c, s) => { for (let t = 0.36; t < 1; t += 0.045) { const q = s.an(t); L(c, `M${q.x - 12} ${q.y} L${q.x + 12} ${q.y} M${q.x} ${q.y - 12} L${q.x} ${q.y + 12}`, '#74717c', 2, 0.75); } } });
  D['skin:treibholz'] = skin({ blank: '#cbb698', griffFarbe: '#e3c78f', wickel: '#6f9d99', metall: '#9b8f7c', rolle: '#8a7259', wild: 4.5, dick: 20, duenn: 14, muster: (c, s) => { for (const k of [-4, 3]) { const p = new Path2D(); for (let i = 0; i <= 20; i++) { const q = s.an(0.36 + i * 0.032); p.lineTo(q.x + q.nx * k, q.y + q.ny * k); } L(c, p, '#806b52', 2, 0.7); } },
    seil: (c, s) => { for (let i = 0; i < 6; i++) { const q = s.an(0.06 + i * 0.054), r = s.an(0.095 + i * 0.054); R(c, `M${q.x + q.nx * 10} ${q.y + q.ny * 10} L${r.x - r.nx * 10} ${r.y - r.ny * 10}`, i % 2 ? '#c4a26a' : '#ecd29c', 4.5, 3.2); } },
    zusatz: (c, s) => { const q = s.an(0.74); R(c, `M${q.x - 4} ${q.y - 4} l-9 -15`, '#cbb698', 5); blatt(c, q.x - 13, q.y - 18, -0.7, 0.85, '#d9853a'); } });
  D['skin:regenbogen'] = { z: c => {
    const f = ['#f0483e', '#ff9a2e', '#ffe14a', '#52c95a', '#3aa8f0', '#8a5ae0', '#f06ab8'];
    skin({ blank: '#ffffff', griffFarbe: '#fbf0e2', wickel: '#fff6d8', metall: '#ffd24a', rolle: '#f27ab4', muster: (k, s) => { for (let i = 0; i < 14; i++) flaeche(k, s.teil(0.34 + i * 0.048, 0.39 + i * 0.048, 30, 30), f[i % 7]); }, griffMuster: rippen }).z(c);
    funkeln(c, [[50, 30, 14], [104, 58, 11], [28, 56, 8]]);
  } };

  // Kostbare Rutenfarben. Zeichenraum längs der Rute: x läuft vom Griffende (0) zur Spitze (etwa 137), -y zeigt nach links oben
  const laengs = (c, s, fn) => { const q = s.an(0); lage(c, q.x, q.y, s.an(0.5).w, 1, fn); };
  function verlauf(c, x0, x1, farben) { const g = c.createLinearGradient(x0, 0, x1, 0); farben.forEach((f, i) => g.addColorStop(i / (farben.length - 1), f)); c.fillStyle = g; c.fillRect(-20, -40, 200, 80); }
  function bluete(c, x, y, r, w, col) { lage(c, x, y, w, r / 16, () => {
    for (let i = 0; i < 5; i++) lage(c, 0, 0, i * TAU / 5, 1, () => F(c, 'M0 1 C-11 -4 -11 -16 -4 -17 L0 -13 L4 -17 C11 -16 11 -4 0 1Z', col || '#ffeef2', { w: 3.4, s: 2.5, l: 1.5, tup: 0, dunkel: '#e2587f', in: () => flaeche(c, oval(0, 0, 7), '#f27a9d') }));
    flaeche(c, oval(0, 0, 4.4), '#b52d58'); punkte(c, [[0, -7], [6.6, -2], [4, 5.6], [-4, 5.6], [-6.6, -2]], '#ffd24a', 1.7); }); }
  const bluetenblatt = (c, x, y, w, s) => lage(c, x, y, w, s, () => F(c, 'M0 10 C-11 4 -10 -9 -4 -11 L0 -7 L4 -11 C10 -9 11 4 0 10Z', '#ffc3d3', { w: 3.6, s: 3, l: 2, tup: 0 }));
  D['skin:kirsche'] = skin({ blank: '#fbc4d2', griffFarbe: '#5e3d33', wickel: '#ffffff', metall: '#e79aa6', rolle: '#ee7fa3', knauf: '#fff3f0', wicklung: [0.93], ringe: [[0.62, 7]],
    muster: (c, s) => laengs(c, s, () => { for (const x of [76, 106]) flaeche(c, `M${x - 9} -14 C${x - 3} -5 ${x - 15} 4 ${x - 7} 14 H${x + 9} C${x + 2} 5 ${x + 14} -4 ${x + 7} -14Z`, '#fffaf8'); L(c, 'M50 -5 H132', '#ffffff', 3.4, 0.95); }),
    griffMuster: (c, s) => laengs(c, s, () => { for (const q of [[7, -6, 6], [13, 2, 7], [19, -8, 6], [26, -2, 8], [33, -8, 5], [37, 2, 6], [9, 6, 4]]) L(c, `M${q[0]} ${q[1]} v${q[2]}`, '#b58a78', 2.6, 0.9); }),
    zusatz: (c, s) => laengs(c, s, () => {
      R(c, 'M60 -4 C66 -18 76 -22 88 -26', '#5e3d33', 4); R(c, 'M98 6 C104 14 110 16 114 24', '#5e3d33', 3.4);
      bluetenblatt(c, 72, 36, 0.4, 1.05); bluetenblatt(c, 34, -28, 1.5, 0.75);
      bluete(c, 92, -27, 14, 0.6, '#ffdbe4'); bluete(c, 114, 22, 13, 0.2, '#ffdbe4'); bluete(c, 62, -11, 19, 0.3);
    }) });

  const perle = (c, x, y, r) => { F(c, oval(x, y, r), '#fff4ea', { w: 3.2, s: r * 0.45, l: 0, tup: 0, dunkel: '#c98fa0' }); };
  function muschel(c, x, y, w, s, col) { lage(c, x, y, w, s, () => { F(c, 'M-6 12 L-9 4 C-20 2 -22 -12 -13 -15 C-10 -22 -3 -22 0 -19 C3 -22 10 -22 13 -15 C22 -12 20 2 9 4 L6 12Z', col, { w: 3.6, s: 4, l: 2.5, tup: 0.08, in: () => { for (const q of [[-13, -8], [-6, -15], [0, -17], [6, -15], [13, -8]]) L(c, `M0 10 L${q[0]} ${q[1]}`, '#c95f52', 2.2, 0.85); } }); }); }
  D['skin:koralle'] = skin({ blank: '#2fbfb9', griffFarbe: '#17777f', wickel: '#fff0dc', metall: '#ffd9a8', rolle: '#ff7f50', knauf: '#fff4ea', wicklung: [0.93], ringe: [[0.86, 6]],
    muster: (c, s) => laengs(c, s, () => { for (let x = 44; x < 140; x += 10) { L(c, `M${x} -13 q6 6.500 0 13 q-6 6.500 0 13`, '#a6f0e2', 2.8, 0.9); L(c, `M${x + 5} -13 q6 6.500 0 13 q-6 6.500 0 13`, '#148f95', 2.2, 0.5); } }),
    griffMuster: (c, s) => laengs(c, s, () => { for (let x = 6; x < 44; x += 8) L(c, `M${x - 5} 12 L${x + 5} -12`, '#5fd6cc', 3, 0.8); }),
    zusatz: (c, s) => laengs(c, s, () => {
      const ast = d => R(c, d, '#ff6a3d', 6, 4.6);
      ast('M62 -7 C66 -18 62 -26 66 -36 M65 -20 C74 -24 76 -28 78 -36 M64 -26 C56 -28 54 -32 52 -37 M92 -5 C96 -14 102 -16 104 -27 M97 -14 C92 -20 92 -22 91 -27');
      ast('M80 6 C84 16 80 22 84 32 M82 18 C90 20 94 24 96 31 M81 22 C74 24 72 28 70 32');
      muschel(c, 112, 4, 0.785, 0.85, '#ffd2b8'); perle(c, 73, 0, 6.5); perle(c, 34, -30, 6); perle(c, 58, 32, 5);
      muschel(c, 27.4, 25, 0.785, 0.72, '#fff0dc');
    }) });

  function flocke(c, x, y, r, w) { const p = new Path2D(); for (let i = 0; i < 6; i++) { const a = (w || 0) + i * TAU / 6, X = Math.cos(a), Y = Math.sin(a); p.moveTo(x, y); p.lineTo(x + X * r, y + Y * r); for (const k of [-0.65, 0.65]) { p.moveTo(x + X * r * 0.55, y + Y * r * 0.55); p.lineTo(x + X * r * 0.55 + Math.cos(a + k) * r * 0.4, y + Y * r * 0.55 + Math.sin(a + k) * r * 0.4); } } L(c, p, INK, r * 0.2 + 4); L(c, p, '#ffffff', r * 0.2); }
  // Kristall: Fuß bei 0/0, Spitze bei -y, linke Seite hell, rechte dunkel
  const kristall = (c, x, y, w, b, h) => lage(c, x, y, w, 1, () => { F(c, `M${-b} 4 L${-b * 1.1} ${-h * 0.62} L0 ${-h} L${b * 1.1} ${-h * 0.62} L${b} 4Z`, '#a4def5', { w: 3.4, s: 0, l: 0, tup: 0, in: () => { flaeche(c, `M${-b * 2} 9 V${-h} H0 L${-b * 0.25} ${-h * 0.55} V9Z`, '#eefcff'); flaeche(c, `M${b * 0.45} 9 V${-h * 0.55} L0 ${-h} H${b * 2} V9Z`, '#5cb2e2'); } }); });
  D['skin:eis'] = skin({ blank: '#b5e6f8', griffFarbe: '#6fbbe6', wickel: '#ffffff', metall: '#e6f8ff', rolle: '#4f9fd6', knauf: '#ffffff', wicklung: [], ringe: [[0.86, 6]],
    muster: (c, s) => laengs(c, s, () => { for (let x = 38, i = 0; x < 140; x += 17, i++) { const m = i % 2 ? 3 : -3; flaeche(c, `M${x} -14 L${x + 17} -14 L${x + 9} ${m}Z`, '#f4fdff'); flaeche(c, `M${x} 14 L${x + 17} 14 L${x + 9} ${m}Z`, '#4fa8dc'); flaeche(c, `M${x + 17} -14 L${x + 26} ${-m} L${x + 17} 14 L${x + 9} ${m}Z`, i % 2 ? '#d2f3fd' : '#86ccee'); L(c, `M${x} -14 L${x + 9} ${m} L${x} 14 M${x + 9} ${m} L${x + 17} -14 M${x + 9} ${m} L${x + 17} 14`, '#ffffff', 1.8, 0.95); } }),
    griffMuster: (c, s) => laengs(c, s, () => { for (let x = 4; x < 46; x += 14) { flaeche(c, `M${x} -14 h14 l-7 14Z`, '#c8eefb'); flaeche(c, `M${x} 14 h14 l-7 -14Z`, '#3f8cc6'); } }),
    zusatz: (c, s) => laengs(c, s, () => {
      kristall(c, 58, -8, -0.5, 5, 22); kristall(c, 78, -8, 0.55, 5, 20); kristall(c, 68, -6, 0, 7.5, 34);
      kristall(c, 88, 7, 2.6, 4.5, 18); kristall(c, 100, 7, 3.6, 4.5, 16); kristall(c, 95, 5, 3.1, 6.5, 27); kristall(c, 108, -7, 0.25, 5, 19);
      flocke(c, 27.4, 24, 10, 0.3); flocke(c, 34, -32, 11, 0.2); flocke(c, 66, 37, 10, 0);
    }) });

  const glut = (c, d, w) => { L(c, d, '#d8330f', w + 3.6); L(c, d, '#ff8a1e', w); L(c, d, '#ffe88a', w * 0.4); };
  D['skin:lava'] = Object.assign(skin({ blank: '#3d3436', griffFarbe: '#4a3a3a', wickel: '#2f282b', metall: '#5f5354', rolle: '#3a3033', knauf: '#ff8a1e', wicklung: [], ringe: [[0.86, 6]],
    zusatz: (c, s) => laengs(c, s, () => {
      // Felsbrocken geben der Rute einen kantigen Umriss
      const fels = (d, col) => F(c, d, col, { w: 3, s: 4, l: 2, tup: 0.1 });
      fels('M42 -11 L52 -16 L62 -12 L70 -17 L82 -11 L92 -15 L102 -10 L112 -14 L124 -9 L138 -11 L141 1 L137 10 L126 8 L116 13 L104 9 L94 14 L82 10 L70 16 L58 10 L48 14 L42 9Z', '#40373a');
      glut(c, 'M44 1 L54 -4 L63 4 L74 -3 L84 5 L95 -3 L106 4 L117 -3 L128 3 L140 -2', 5);
      glut(c, 'M54 -4 L51 -14 M63 4 L60 11 M74 -3 L78 -13 M84 5 L87 11 M95 -3 L93 -13 M106 4 L108 10 M117 -3 L121 -10', 3);
      glut(c, 'M8 -3 L16 4 L24 -4 L33 3', 3.4);
      F(c, oval(27.4, 24, 9.5), '#ff7a18', { w: 3, s: 0, l: 0, tup: 0, in: () => { flaeche(c, oval(26, 22, 6), '#ffc23a'); flaeche(c, oval(25.500, 21.500, 3), '#fff3b0'); } });
      const funke = (x, y, r) => { F(c, sternPfad(x, y, r, 0.62, 4, 0.785), '#ff7a18', { w: 3, s: 0, l: 0, tup: 0 }); flaeche(c, oval(x, y, r * 0.42), '#ffe88a'); };
      funke(56, -31, 7); funke(80, -36, 5); funke(96, -26, 6.5); funke(74, 32, 7); funke(98, 27, 5); funke(32, -25, 5);
    }) }), { davor: c => { c.globalAlpha = 0.7; schein(c, 66, 62, 62, '#ff7a1e'); } });

  const sichel = (c, x, y, r, w) => lage(c, x, y, w, r / 10, () => F(c, 'M3 -10 C-9 -10 -13 2 -7 8 C-2 13 7 11 10 4 C3 7 -3 3 -3 -2 C-3 -6 0 -9 3 -10Z', '#ffd54a', { w: 2.6, s: 2, l: 1.5, tup: 0 }));
  D['skin:sterne'] = skin({ blank: '#3a3490', griffFarbe: '#1f2454', wickel: '#ffd766', metall: '#ffd766', rolle: '#232a6e', knauf: '#fff3c0', rs: 1.35, rd: 17, wicklung: [0.93], ringe: [[0.62, 7], [0.86, 6]],
    muster: (c, s) => laengs(c, s, () => { verlauf(c, 44, 137, ['#1d2766', '#3d3aa0', '#8a45c4', '#cf6fd8']); L(c, 'M42 8 C62 -8 84 10 104 -5 C116 -12 126 0 140 -6', '#c9a6ff', 5, 0.45); punkte(c, [[50, -5], [58, 5], [70, 7], [84, -7], [90, 6], [112, 6], [122, -5]], '#ffffff', 1.9); }),
    griffMuster: (c, s) => laengs(c, s, () => punkte(c, [[9, -4], [16, 3], [23, -6], [32, 1], [38, -6]], '#cfd8ff', 1.8)),
    zusatz: (c, s) => laengs(c, s, () => {
      flaeche(c, oval(27.4, 28, 13.6), '#232a6e'); sichel(c, 27, 28, 12, 0.785);
      const st = (x, y, r, w) => F(c, sternPfad(x, y, r, 0.46, 5, w), '#ffe27a', { w: 3, s: 2, l: 1.5, tup: 0 });
      st(76, -1, 12.5, 0.9); st(103, 0, 9, 0.5);
      // Sternschnuppe
      L(c, 'M44 -36 L72 -31', INK, 9); L(c, 'M45 -36 L72 -31', '#b98cf0', 5); L(c, 'M56 -34 L74 -31', '#ffffff', 2.4); st(80, -29, 11, 0.8);
      funkeln(c, [[76, 32, 10], [100, 25, 7], [22, -27, 7]], '#e6dcff');
    }) });

  function edelstein(c, x, y, r, w, col) { lage(c, x, y, w, r / 10, () => { F(c, 'M-5 -10 H5 L10 -4 V4 L5 10 H-5 L-10 4 V-4Z', col, { w: 3.2, s: 3, l: 0, tup: 0, in: () => { flaeche(c, 'M-5 -10 H5 L4 -4 L-4 -4 L-4 4 L-10 5 V-4Z', mix(col, '#ffffff', 0.45)); } }); flaeche(c, oval(-3, -4, 2.2), '#ffffff'); }); }
  D['skin:drache'] = skin({ a: [34, 94], m: [74, 54], b: [115, 13], blank: '#1f9a62', griffFarbe: '#17764f', wickel: '#f6c43a', metall: '#f6c43a', rolle: '#e8ae2c', knauf: '#c24be0', rt: 0.34, rd: 15, rs: 1.15, griff: 0.36, wicklung: [0.94], ringe: [[0.86, 6]], dick: 25, duenn: 20,
    muster: (c, s) => laengs(c, s, () => { for (let x = 122, i = 0; x > 30; x -= 8, i++) for (let y = i % 2 ? -12 : -18; y < 20; y += 12) F(c, `M${x + 10} ${y - 6.5} C${x - 2} ${y - 7} ${x - 5} ${y - 3} ${x - 5} ${y} C${x - 5} ${y + 3} ${x - 2} ${y + 7} ${x + 10} ${y + 6.5}Z`, i % 3 === 1 ? '#f2bd36' : i % 3 ? '#2fb873' : '#1fa066', { w: 1.3, s: 1, l: 1.6, tup: 0 }); }),
    griffMuster: (c, s) => laengs(c, s, () => { for (let x = 4; x < 46; x += 8) L(c, `M${x} -14 q-7 14 0 28`, '#6fdc9a', 2.6, 0.75); }),
    seil: (c, s) => laengs(c, s, () => { for (const q of [[22, 11], [40, 12], [58, 12], [75, 11], [91, 10]]) F(c, `M${q[0] - 8} -8 C${q[0] - 5} ${-10 - q[1] * 0.6} ${q[0] + 1} ${-12 - q[1] * 0.8} ${q[0] + 9} ${-11 - q[1]} C${q[0] + 5} -14 ${q[0] + 6} -11 ${q[0] + 8} -7Z`, '#f6c43a', { w: 3.2, s: 2, l: 1.5, tup: 0 }); }),
    zusatz: (c, s) => {
      laengs(c, s, () => edelstein(c, 0.34 * 115, 26, 11, 0.785, '#b23ad6'));
      lage(c, 33, 92, -0.22, 1, () => { // Kopf im Profil, Maul nach links
        F(c, 'M6 -14 C12 -22 12 -30 6 -39 C22 -34 26 -20 19 -9Z', '#fbe3a0', { w: 3.6, s: 3, l: 2 });
        F(c, 'M-6 10 C-14 11 -22 13 -30 11 C-28 19 -16 23 -3 21 C6 20 12 16 14 8Z', '#17764f', { w: 3.6, s: 3, l: 1.5 });
        F(c, 'M-26 9 l3 -7 l4 7 l4 -7 l4 7Z', '#fffbe8', { w: 2.2, s: 0, l: 0, tup: 0 });
        F(c, 'M22 -4 C20 -16 8 -20 -3 -16 C-8 -14 -11 -9 -16 -9 C-22 -13 -31 -10 -33 -3 C-34 3 -32 6 -28 6 C-20 7 -14 6 -8 9 C-2 14 6 17 13 14 C20 11 23 4 22 -4Z', '#27ad6a', { w: 3.8, s: 5, l: 3, in: () => { flaeche(c, 'M-36 4 C-20 2 -10 4 0 12 L-6 20 H-36Z', '#8fe0a0', 0.6); } });
        F(c, 'M10 6 L27 14 L15 -1Z', '#f6c43a', { w: 3, s: 2, l: 1.5, tup: 0 });
        flaeche(c, oval(-27, -4, 2.2), INK); F(c, 'M-9 -5 C-5 -12 4 -11 6 -5 C1 -1 -5 -1 -9 -5Z', '#ffe14a', { w: 3, s: 0, l: 0, tup: 0 }); L(c, 'M-1.500 -9 V-3', INK, 2.8); L(c, 'M-12 -9 L6 -14', INK, 3.4);
      });
    } });

  const rubin = '#d81f3f';
  D['skin:gold'] = Object.assign(skin({ a: [12, 116], m: [56, 72], b: [100, 28], blank: '#f9c22b', griffFarbe: '#8a1c3c', wickel: '#fff0a8', metall: '#ffd23e', rolle: '#f4b51f', knauf: rubin, rs: 1.4, rd: 17, dick: 29, duenn: 25, gd: 25, griff: 0.3, wicklung: [], ringe: [[0.68, 7]],
    muster: (c, s) => laengs(c, s, () => { flaeche(c, 'M30 4 H140 V8 H30Z', '#d08a18', 0.85); flaeche(c, 'M30 8 H140 V18 H30Z', '#ffdf70'); flaeche(c, 'M30 -10 H140 V-5 H30Z', '#fffbe0'); }),
    griffMuster: (c, s) => laengs(c, s, () => { for (let x = -6; x < 48; x += 11) L(c, `M${x} -13 L${x + 14} 13 M${x + 14} -13 L${x} 13`, '#ffd23e', 2.6); }),
    zusatz: (c, s) => {
      laengs(c, s, () => {
        F(c, oval(24.9, 28, 13), '#fff0a8', { w: 3, s: 2, l: 0, tup: 0 }); edelstein(c, 24.9, 28, 10, 0.785, rubin);
        for (const x of [60, 87]) edelstein(c, x, 1, 7.5, 0.785, rubin);
        lage(c, 114, 0, Math.PI / 2, 1.05, () => { // Krone auf der Spitze
          F(c, 'M-17 0 L-23 -23 L-10 -13 L0 -31 L10 -13 L23 -23 L17 0Z', '#ffcf33', { w: 3.8, s: 5, l: 3 });
          for (const q of [[-23, -24], [0, -32], [23, -24]]) F(c, oval(q[0], q[1], 4.6), '#fff0a8', { w: 3, s: 1.5, l: 0, tup: 0 });
          F(c, 'M-19 -4 H19 V6 H-19Z', '#f0a81c', { w: 3.4, s: 2, l: 2 }); edelstein(c, 0, -10, 5.5, 0, rubin);
        });
      });
      funkeln(c, [[34, 44, 15], [102, 80, 13], [60, 18, 9]]);
    } }), { davor: c => schein(c, 64, 62, 64, '#ffe27a') });

  // ---------- Schnüre und Köder ----------

  function spule(o) {
    return { z: c => lage(c, 62, 62, -0.28, 1, () => {
      const b = o.b, h = o.h, r = o.b * 0.36;
      F(c, oval(0, h, b, r), o.holz, { s: 5 }); // unterer Teller
      F(c, `M${-o.k} ${-h} C${-o.k - o.bauch} ${-h * 0.4} ${-o.k - o.bauch} ${h * 0.5} ${-o.k} ${h - 2} C${-o.k * 0.5} ${h + r * 0.75} ${o.k * 0.5} ${h + r * 0.75} ${o.k} ${h - 2} C${o.k + o.bauch} ${h * 0.5} ${o.k + o.bauch} ${-h * 0.4} ${o.k} ${-h}Z`, o.farbe, { s: 8, l: 4, in: () => {
        for (let y = -h - 6; y < h + 24; y += o.abstand) { L(c, `M-60 ${y - 3} Q0 ${y + r * 1.1} 60 ${y - 3}`, mix(o.farbe, INK, 0.5), o.linie); if (o.dreh) for (let x = -48; x < 50; x += 10) L(c, `M${x} ${y + o.abstand * 0.85 + (1 - x * x / 2400) * r * 0.45} l6 ${-o.abstand * 0.55}`, mix(o.farbe, LICHT, 0.6), 2.6, 0.9); } } });
      F(c, oval(0, -h, b, r), o.holz, { s: 3 }); F(c, oval(0, -h, b * 0.34, r * 0.36), mix(o.holz, INK, 0.7), { w: 3, s: 0, l: 0 });
      R(c, o.ende, o.farbe, o.dicke, 3.6);
    }) };
  }
  D['schnur:fein'] = spule({ b: 31, h: 31, k: 17, bauch: 1, holz: '#8ec3d6', farbe: '#f4f8f4', abstand: 5, linie: 1.3, dicke: 1.8, ende: 'M18 18 C40 20 32 40 48 38 C62 36 54 14 46 24' });
  D['schnur:normal'] = spule({ b: 42, h: 29, k: 31, bauch: 3, holz: '#d29a58', farbe: '#7fae4a', abstand: 8, linie: 2.4, dicke: 4, ende: 'M32 14 C52 18 42 40 58 42' });
  D['schnur:stark'] = spule({ b: 49, h: 27, k: 40, bauch: 9, holz: '#6d4a38', farbe: '#e0632e', abstand: 13, linie: 3.6, dicke: 8, dreh: 1, ende: 'M42 6 C60 12 52 28 58 40' });

  D['koeder:wurm'] = { z: c => {
    R(c, 'M84 12 V74 C84 112 34 112 34 78', '#c3cacd', 6); F(c, 'M24 82 L33 60 L46 78 L36 78Z', '#c3cacd', { w: 3.6, s: 2, l: 1 }); L(c, oval(84, 14, 6), INK, 8.5); L(c, oval(84, 14, 6), '#c3cacd', 3.6);
    const d = 'M20 48 C22 24 44 26 50 44 C56 64 76 60 84 50 C94 38 112 42 112 60 C112 80 96 84 92 98 C90 108 98 114 108 110';
    L(c, d, INK, 21); L(c, d, '#e58a86', 16); c.save(); c.setLineDash([1.6, 8]); L(c, d, '#b85a62', 14, 0.8); c.restore(); c.save(); c.translate(-2.5, -3); L(c, d, '#ffd0c0', 4, 0.8); c.restore();
    L(c, 'M57 58 C64 62 72 60 78 56', '#c96a70', 16); flaeche(c, oval(17, 45, 2.6), INK); flaeche(c, oval(25, 45, 2.6), INK);
  } };

  function fliegeKoeder(c) { // um 0/0, etwa 80 breit
    R(c, 'M30 -6 L-8 4 C-34 10 -40 58 -10 58 C10 58 18 48 16 38', '#c3cacd', 5.5); F(c, 'M7 41 L16 24 L25 40Z', '#c3cacd', { w: 3.4, s: 2, l: 1 }); L(c, oval(40, -9, 5), INK, 7.5); L(c, oval(40, -9, 5), '#c3cacd', 3);
    for (const q of [[-1.75, '#e0562f'], [-2.05, '#f3b23c'], [-1.5, '#7a4a2c']]) lage(c, -18, 4, q[0], 1, () => F(c, 'M0 0 C-7 -12 -5 -28 0 -38 C5 -28 7 -12 0 0Z', q[1], { w: 3.4, s: 2, l: 2 }));
    F(c, 'M-20 -2 C-6 -14 16 -18 30 -13 C32 -6 28 2 20 4 C6 10 -12 14 -20 10Z', '#4f8a5a', { s: 4, in: () => { for (const x of [-10, 0, 10]) L(c, `M${x} -20 L${x + 5} 16`, '#f2cf57', 3.6); } });
    lage(c, 12, -8, -0.75, 1, () => F(c, 'M0 0 C-14 -10 -15 -34 -3 -48 C9 -36 12 -12 0 0Z', '#f6e7c6', { s: 4, in: () => L(c, 'M0 -2 L-3 -42 M-1 -14 l-8 -7 M-1 -14 l7 -8 M-2 -26 l-7 -7 M-2 -26 l6 -8', '#a88656', 2.2) }));
    for (const a of [-0.5, -0.1, 2.7, 3.1, 3.5]) L(c, `M18 -4 l${Math.sin(a) * 22} ${-Math.cos(a) * 24}`, '#8a4a26', 3.6);
    F(c, oval(29, -7, 7.5), '#3a3034', { w: 3, s: 2, l: 2 }); L(c, 'M26 -10 l3 -1', '#a99ea2', 2.4);
  }
  D['koeder:fliege'] = { z: c => lage(c, 66, 62, -0.12, 1.22, () => fliegeKoeder(c)) };

  D['koeder:spinner'] = { z: c => {
    L(c, oval(98, 16, 6.500), INK, 8.5); L(c, oval(98, 16, 6.5), '#c3cacd', 3.6); R(c, 'M94 21 L42 82', '#c3cacd', 3.6);
    lage(c, 78, 38, 0.72, 1, () => F(c, 'M0 -2 C-26 12 -26 46 0 62 C26 46 26 12 0 -2Z', '#dbe3e6', { s: 8, l: 5, in: () => { L(c, 'M-26 24 L26 42', '#dc4a2c', 9); L(c, 'M-10 12 C-14 22 -14 30 -12 36', '#ffffff', 5); } }));
    F(c, oval(86, 31, 6.5), '#e6b23c', { w: 3.6, s: 2, l: 2 }); F(c, oval(76, 43, 7), '#dc3a2c', { w: 3.6, s: 3, l: 2 });
    lage(c, 40, 84, 0.7, 1, () => { R(c, 'M0 0 V16 C0 32 -22 32 -22 16 M0 16 C0 32 22 32 22 16', '#c3cacd', 5); flaeche(c, 'M-28 18 L-23 4 L-16 17Z', INK); flaeche(c, 'M28 18 L23 4 L16 17Z', INK); F(c, 'M-7 -8 H7 V8 H-7Z', '#dc3a2c', { w: 3.4, s: 2, l: 2 }); });
  } };

  D['koeder:lachsei'] = { z: c => {
    const ei = (x, y, r) => { F(c, oval(x, y, r), '#f2682c', { s: 6, l: 3, tup: 0.08, in: () => { flaeche(c, oval(x + r * 0.2, y + r * 0.25, r * 0.7), '#ffa04a', 0.8); flaeche(c, oval(x + r * 0.25, y + r * 0.2, r * 0.3), '#c22f1c'); } }); L(c, `M${x - r * 0.6} ${y - r * 0.15} Q${x - r * 0.55} ${y - r * 0.6} ${x - r * 0.12} ${y - r * 0.62}`, '#fff6dc', r * 0.22); };
    ei(62, 32, 19); ei(94, 48, 19); ei(32, 56, 20); ei(98, 82, 18); ei(66, 66, 22); ei(38, 92, 20); ei(72, 101, 18);
  } };

  // ---------- Anzeige ----------

  const HAPPEN = 'M112 34 C108 14 82 10 62 24 C44 34 34 52 30 72 C24 74 14 74 9 82 C16 86 21 89 25 92 C27 100 28 108 34 116 C42 112 46 104 50 98 C72 98 92 88 104 68 C111 56 115 46 112 34Z';
  const leer = c => { flaeche(c, HAPPEN, '#4a3529', 0.8); L(c, HAPPEN, INK, 9); L(c, HAPPEN, '#7a5c44', 2.5, 0.9); };
  function happen(c) {
    F(c, HAPPEN, '#e59a2f', { w: 9, s: 11, l: 9, dunkel: '#a04a16', in: () => { for (const d of ['M56 42 L76 80', 'M72 30 L93 68']) L(c, d, '#8f4517', 7, 0.8); flaeche(c, 'M46 60 C52 42 66 30 82 26 C70 40 58 50 46 60Z', '#ffe08a', 0.75); } });
    L(c, 'M34 74 C38 82 42 88 50 96', INK, 5); flaeche(c, oval(97, 34, 7), INK); flaeche(c, oval(95, 32, 2.4), '#fff');
  }
  D['ui:satt2'] = { rand: 2, z: happen };
  D['ui:satt0'] = { rand: 2, z: leer };
  D['ui:satt1'] = { rand: 2, z: c => { // Kopfhälfte abgebissen, die Gräten bleiben
    const biss = 'M40 12 C46 22 62 24 58 38 C56 48 72 50 68 62 C66 74 80 76 78 88 C78 96 84 100 84 112';
    leer(c); R(c, 'M58 74 L100 34', '#fff3d8', 8, 5); R(c, 'M68 38 L88 60', '#fff3d8', 7, 5); R(c, 'M84 24 L103 46', '#fff3d8', 7, 5);
    c.save(); c.clip(P(biss + ' V128 H0 V12Z')); happen(c); c.restore();
    c.save(); c.clip(P(HAPPEN)); L(c, biss, INK, 7); c.restore();
  } };

  const FLAMME = 'M66 8 C72 30 104 46 104 80 C104 104 88 118 64 118 C40 118 24 104 24 80 C24 64 34 56 38 40 C46 46 50 52 50 60 C60 48 66 30 66 8Z';
  const KERN = 'M66 52 C70 66 88 74 86 92 C85 106 76 112 64 112 C52 112 43 105 43 93 C43 82 50 78 52 70 C58 74 60 78 60 82 C66 74 67 62 66 52Z';
  D['ui:flamme'] = { z: c => { F(c, FLAMME, '#ee6426', { s: 7, l: 5 }); F(c, KERN, '#ffb52e', { w: 0, s: 0, l: 4 }); flaeche(c, 'M65 80 C68 88 76 92 74 100 C73 107 69 110 64 110 C58 110 54 106 54 100 C54 94 62 90 65 80Z', '#fff2a8'); } };
  D['ui:flamme0'] = { z: c => { F(c, FLAMME, '#7d6a5c', { s: 7, l: 0, tup: 0.08 }); flaeche(c, KERN, '#64524a'); L(c, FLAMME, INK, 4); } };
  D['ui:pfeil'] = { z: c => F(c, 'M12 46 C28 43 44 43 62 44 L60 20 C82 32 102 48 118 65 C102 82 82 98 60 110 L62 86 C44 87 28 87 12 84 C15 72 15 58 12 46Z', '#f0c04e', { s: 9, l: 6, w: 5 }) };

  D['ui:kuehlbox'] = { z: c => {
    F(c, 'M16 40 L26 10 H102 L112 40Z', '#f5efe0', { s: 5, in: () => L(c, 'M30 32 L35 18 H93 L98 32Z', '#a9c6cc', 3) });
    F(c, 'M12 40 H116 V54 H12Z', '#d6eef2', { s: 0 });
    F(c, 'M76 58 C76 46 72 40 60 30 C72 26 80 30 85 36 C90 28 98 26 108 27 C102 38 96 46 95 58Z', '#e8745a', { s: 5, l: 3 });
    for (const q of [[20, 40, -0.2], [40, 38, 0.25]]) lage(c, q[0] + 9, q[1] + 6, q[2], 1, () => F(c, 'M-10 -10 H10 V10 H-10Z', '#c8edf5', { w: 3.6, s: 4, l: 4 }));
    F(c, 'M12 54 H116 L110 112 C110 116 106 117 102 117 H26 C22 117 18 116 18 112Z', '#4a92ad', { s: 9, in: () => flaeche(c, 'M0 54 H128 V68 H0Z', '#f5efe0') });
    L(c, 'M13 68 H115', INK, 3); F(c, 'M54 60 H74 V80 H54Z', '#e6b23c', { w: 3.6, s: 3, l: 2 }); R(c, 'M40 98 H88', '#f5efe0', 5);
  } };

  D['ui:topf'] = { z: c => {
    R(c, 'M22 60 C0 56 2 84 22 80 M106 60 C128 56 126 84 106 80', '#6b7478', 6);
    F(c, 'M20 48 H108 C110 80 108 116 88 116 H40 C20 116 18 80 20 48Z', '#59666c', { s: 10, l: 5 });
    F(c, oval(64, 47, 48, 14), '#7c8a90', { s: 3 }); F(c, oval(64, 48, 38, 9), '#eda94a', { w: 3, s: 0, l: 0 });
    flaeche(c, oval(50, 47, 8, 3.4), '#fbd98a'); F(c, oval(78, 48, 6.5, 3.8), '#e05a2c', { w: 2.6, s: 0, l: 1 });
    R(c, 'M92 10 L70 48', '#c08a4e', 7);
  }, danach: c => dampf(c, [[34, 32, 24], [56, 28, 22]]) };

  D['ui:lagerfeuer'] = { z: c => {
    lage(c, 13, -4, 0, 0.8, () => { D['ui:flamme'].z(c); });
    const holz = (x, y, w, sp) => lage(c, x, y, w, 1, () => { F(c, 'M-46 -9 H46 V10 H-46Z', '#94603a', { s: 6, in: () => L(c, 'M-34 -2 H-8 M4 3 H34 M-20 5 H-10', '#5f3a22', 2.6) }); F(c, oval(46 * sp, 0.5, 7, 10), '#e8bf84', { w: 3.6, s: 2, l: 1 }); L(c, oval(46 * sp, 0.5, 2.6, 4), '#a8703f', 2); });
    holz(64, 98, -0.3, 1); holz(64, 98, 0.3, -1);
  } };

  D['ui:rucksack'] = { z: c => {
    R(c, 'M46 24 C46 4 82 4 82 24', '#7a4a2c', 6);
    F(c, 'M12 70 C10 62 26 60 28 68 V104 C20 110 12 106 12 98Z', '#a5682f', { s: 4 }); F(c, 'M116 70 C118 62 102 60 100 68 V104 C108 110 116 106 116 98Z', '#a5682f', { s: 4 });
    F(c, 'M26 46 C26 24 40 18 64 18 C88 18 102 24 102 46 V106 C102 114 96 117 88 117 H40 C32 117 26 114 26 106Z', '#6d8a4c', { s: 9 });
    F(c, 'M38 76 H90 V108 H38Z', '#84a35a', { s: 5, l: 3 });
    F(c, 'M24 42 C24 24 40 16 64 16 C88 16 104 24 104 42 C104 60 92 68 64 68 C36 68 24 60 24 42Z', '#c98a45', { s: 7, l: 5 });
    for (const x of [44, 84]) { R(c, `M${x} 56 V84`, '#7a4a2c', 6.5); F(c, `M${x - 7} 74 h14 v11 h-14Z`, '#edc052', { w: 3.2, s: 2, l: 2 }); }
  } };

  D['ui:angel'] = { z: c => {
    const s = stab([14, 114], [30, 26], [100, 18]);
    L(c, 'M100 18 V62', INK, 3.4);
    F(c, s.teil(0.3, 1, 9, 5), '#b87436', { s: 3, l: 2 }); F(c, s.teil(0, 0.34, 15, 13), '#e2b478', { s: 4, l: 3, in: () => kork(c, s, 0.34) });
    const q = s.an(0.32); lage(c, q.x + 15, q.y + 4, -1.2, 1, () => ROLLE.rund(c, { metall: '#d9b45c', rolle: '#3f7672' }));
    lage(c, 98, 88, -1.45, 0.52, () => fischForm(c, ART.regenbogen, FARBE.regenbogen));
  } };

  D['ui:kleider'] = { z: c => {
    F(c, 'M44 16 C54 26 74 26 84 16 L104 26 L122 66 L102 76 L96 62 V112 C76 118 52 118 32 112 V62 L26 76 L6 66 L24 26Z', '#c8432f', { s: 8, l: 4, in: () => {
      for (const x of [16, 42, 86, 112]) L(c, `M${x} 0 V128`, '#7d2420', 7, 0.6); for (const y of [40, 66, 92]) L(c, `M0 ${y} H128`, '#7d2420', 7, 0.6); for (const x of [30, 100]) L(c, `M${x} 0 V128`, '#ffd08a', 2.2, 0.8); for (const y of [54, 80, 106]) L(c, `M0 ${y} H128`, '#ffd08a', 2.2, 0.8); } });
    L(c, 'M32 62 V46 M96 62 V46', INK, 3.4); L(c, 'M64 30 V115', INK, 3.4);
    F(c, 'M44 16 L64 32 L50 46 L36 20Z', '#dc5a40', { w: 3.6, s: 2, l: 2 }); F(c, 'M84 16 L64 32 L78 46 L92 20Z', '#dc5a40', { w: 3.6, s: 2, l: 2 });
    punkte(c, [[70, 56], [70, 76], [70, 96]], INK, 4.4); punkte(c, [[70, 56], [70, 76], [70, 96]], '#ffe8b0', 2.6);
  } };

  D['ui:buch'] = { z: c => lage(c, 64, 64, -0.12, 1, () => {
    F(c, 'M-44 -48 H40 C46 -48 48 -44 48 -40 V52 H-36 C-44 52 -48 48 -48 42 V-42Z', '#3f7672', { s: 7 });
    F(c, 'M-40 36 H46 V48 H-38 C-46 48 -46 36 -40 36Z', '#f8ecd0', { w: 3.4, s: 0, l: 0, in: () => L(c, 'M-38 42 H46', '#b99a68', 2) });
    L(c, 'M-34 -46 V34', INK, 3); flaeche(c, 'M-45 -44 H-36 V34 H-45Z', '#2c5554', 0.8);
    F(c, 'M-24 -34 H38 V24 H-24Z', '#f0dcae', { w: 3.4, s: 3, l: 2 });
    lage(c, 8, -4, -0.25, 0.5, () => bratfisch(c, '#e8772e', { w: 7 }));
    F(c, 'M22 34 H34 V60 L28 53 L22 60Z', '#d2402f', { w: 3.2, s: 2, l: 1 });
  }) };

  D['ui:haken'] = { z: c => {
    L(c, oval(82, 19, 9), INK, 13); L(c, oval(82, 19, 9), '#c3cacd', 6);
    R(c, 'M82 30 V74 C82 118 30 116 30 78', '#c3cacd', 11, 7);
    F(c, 'M18 82 L29 46 L52 74 L37 76 L36 86Z', '#d8dee0', { w: 4.4, s: 4, l: 3 });
  } };
  D['ui:stern'] = { z: c => { const p = P('M64 9 L79 45 L118 49 L89 75 L98 114 L64 94 L30 114 L39 75 L10 49 L49 45Z'); L(c, p, INK, 11); F(c, p, '#ffc935', { s: 9, l: 6, w: 4 }); L(c, 'M46 56 L60 53 L64 36', '#fff6c8', 5, 0.9); } };

  D['ui:schloss'] = { rand: 2, z: c => {
    L(c, 'M38 62 V42 C38 8 90 8 90 42 V62', INK, 25); L(c, 'M38 62 V42 C38 8 90 8 90 42 V62', '#c3cacd', 14); L(c, 'M35 58 V41 C36 22 50 16 62 16', '#ffffff', 4, 0.8);
    F(c, 'M22 54 H106 C113 54 116 58 116 64 V106 C116 114 112 118 104 118 H24 C16 118 12 114 12 106 V64 C12 58 15 54 22 54Z', '#f0b832', { s: 10, l: 6, w: 6 });
    flaeche(c, 'M64 68 C76 68 80 82 71 88 L75 106 H53 L57 88 C48 82 52 68 64 68Z', INK);
  } };
  D['ui:haken2'] = { rand: 2, z: c => F(c, 'M10 68 C16 58 24 51 33 47 C40 53 46 61 51 70 C63 48 80 28 101 13 C109 18 115 25 119 33 C95 53 76 80 61 112 C55 115 49 115 43 112 C35 95 24 80 10 68Z', '#6cb33f', { s: 9, l: 6, w: 7 }) };

  // ---------- Handel ----------

  function muenze(c, x, y, r) { // glatte kleine Münze
    F(c, oval(x + r * 0.05, y + r * 0.2, r), '#b8741e', { w: 3.6, s: 2, l: 0 }); F(c, oval(x, y, r), '#f6c12f', { w: 3.4, s: 3, l: 2.5 }); L(c, oval(x, y, r * 0.62), '#b8741e', 2.4, 0.85);
  }

  D['ui:muenze'] = { rand: 2, z: c => {
    F(c, oval(66, 71, 53), '#b8741e', { w: 5, s: 6, l: 0 });
    F(c, oval(62, 60, 54), '#f8c632', { w: 5, s: 8, l: 6, in: () => { flaeche(c, oval(62, 60, 42), '#e3a126'); L(c, oval(62, 60, 42), '#a8641a', 3.5); L(c, 'M27 84 A42 42 0 0 0 97 84', '#ffe58a', 3.5, 0.9); } });
    F(c, 'M95 59 C86 42 62 37 46 54 C41 50 35 45 28 44 C32 54 32 66 28 76 C35 75 41 70 46 66 C62 82 86 77 95 59Z', '#ffe88e', { w: 5.5, s: 5, l: 3, dunkel: '#b8741e' });
    flaeche(c, oval(80, 56, 4.4), INK);
  } };

  D['ui:geldbeutel'] = { z: c => {
    F(c, 'M42 36 C34 28 28 20 26 12 C36 16 42 8 50 12 C56 16 62 6 70 11 C78 16 84 8 94 13 C90 24 84 30 78 37Z', '#c98a45', { s: 5, l: 3, in: () => L(c, 'M46 34 L40 20 M60 34 V18 M74 34 L80 20', '#7a4a2c', 3, 0.7) });
    F(c, 'M42 38 C18 52 6 76 10 96 C14 114 34 118 60 118 C86 118 106 114 110 96 C113 76 100 52 78 38Z', '#b06f35', { s: 11, l: 5, in: () => { L(c, 'M44 44 C36 52 32 60 30 70 M60 44 V58 M76 44 C82 50 86 56 88 64', '#6f3f22', 3.4, 0.65); } });
    R(c, 'M40 38 C52 43 68 43 80 38', '#edc052', 6); R(c, 'M78 40 C90 40 96 48 94 58', '#edc052', 4);
    muenze(c, 58, 98, 17); muenze(c, 104, 102, 17); muenze(c, 82, 86, 19);
  } };

  D['ui:telefon'] = { z: c => {
    F(c, 'M46 34 H54 V50 H46Z M74 34 H82 V50 H74Z', '#8f2a22', { s: 2, l: 1 });
    F(c, 'M42 46 H86 C96 58 106 82 112 104 C114 112 110 116 102 116 H26 C18 116 14 112 16 104 C22 82 32 58 42 46Z', '#d2452f', { s: 9, l: 5 });
    F(c, 'M8 46 C4 18 34 10 64 10 C94 10 124 18 120 46 C119 54 96 54 93 46 C92 36 84 32 64 32 C44 32 36 36 35 46 C32 54 9 54 8 46Z', '#e05a40', { s: 7, l: 5 });
    F(c, oval(64, 80, 28), '#f8ecd0', { s: 5, l: 2 });
    for (let i = 0; i < 9; i++) { const a = -2.2 + i * TAU / 10.5; flaeche(c, oval(64 + Math.cos(a) * 19, 80 + Math.sin(a) * 19, 4.6), INK); }
    F(c, oval(64, 80, 9), '#edc052', { w: 3.4, s: 2, l: 2 });
  } };

  D['ui:lieferwagen'] = { z: c => {
    // Fährt nach rechts: Kasten, Fahrerhaus und runde Haube in einem Zug
    F(c, 'M6 40 C6 26 12 20 26 20 H76 C92 20 98 28 103 48 C116 50 123 58 123 72 V90 C123 96 120 98 114 98 H14 C8 98 6 96 6 90Z', '#f8ecd0', { s: 8, l: 5, in: () => { flaeche(c, 'M0 64 H128 V110 H0Z', '#3f8f8a'); L(c, 'M0 64 H128', INK, 3.4); L(c, 'M0 70 H128', '#8fd0c4', 3, 0.8); } });
    F(c, 'M74 30 C86 29 90 36 94 52 H74Z', '#bfe3ea', { w: 3.8, s: 3, l: 3 });
    L(c, 'M68 24 V96 M99 66 V88', INK, 3); R(c, 'M74 76 H82', '#edc052', 3.4, 3.4);
    lage(c, 37, 44, 0, 0.42, () => bratfisch(c, '#e8772e', { w: 8 }));
    F(c, oval(116, 72, 6, 7), '#ffe58a', { w: 3.4, s: 2, l: 2 });
    F(c, 'M2 90 H126 V100 H2Z', '#c3cacd', { w: 3.6, s: 3, l: 2 });
    for (const x of [32, 97]) { F(c, oval(x, 97, 17), '#4d4448', { s: 4, l: 2.5 }); F(c, oval(x, 97, 8), '#f8ecd0', { w: 3.4, s: 2, l: 1 }); }
  } };

  D['ui:stand'] = { z: c => {
    F(c, 'M16 44 H112 V80 H16Z', '#6b4630', { s: 0, l: 0, w: 3 });
    for (const x of [14, 106]) F(c, `M${x} 40 h8 v76 h-8Z`, '#c08a4e', { w: 3.6, s: 2, l: 2 });
    F(c, 'M12 82 H116 V116 H12Z', '#b87b44', { s: 6, in: () => L(c, 'M38 80 V118 M64 80 V118 M90 80 V118', '#6f4527', 3) });
    F(c, 'M6 76 H122 V88 H6Z', '#dcab6c', { s: 3, l: 2.5 });
    lage(c, 66, 67, 0, 0.88, () => bratfisch(c, '#6fb3c4', { w: 5 }));
    const farbe = i => (i % 2 ? '#fdf0d6' : '#d8412e');
    for (let i = 0; i < 6; i++) { const a = 4 + i * 20, o = 18 + i * 15.4; F(c, `M${o} 10 H${o + 15.4} L${a + 20} 38 C${a + 20} 52 ${a} 52 ${a} 38Z`, farbe(i), { w: 3.6, s: 3, l: 2, tup: 0.1 }); }
    L(c, 'M4 38 H124', INK, 2.6, 0.55);
  } };

  D['ui:paket'] = { z: c => {
    lage(c, 38, 42, -0.3, 1, () => { F(c, 'M-12 34 V-22 C-12 -36 12 -36 12 -22 V34Z', '#d08a3e', { s: 5, l: 3 }); for (const y of [-18, -4, 10]) L(c, `M-6 ${y + 4} L6 ${y - 3}`, '#f6d79a', 4.5); });
    for (const q of [[88, 44, 0.1], [98, 48, 0.75], [82, 46, -0.5]]) blatt(c, q[0], q[1], q[2], 1.15, '#7fae4a');
    F(c, 'M54 62 V34 C54 28 58 26 58 20 V12 H72 V20 C72 26 76 28 76 34 V62Z', '#f6efe0', { s: 5, l: 3, in: () => flaeche(c, 'M50 8 H80 V19 H50Z', '#4d86a8') });
    F(c, 'M76 66 C72 42 84 38 91 44 C100 38 112 44 108 66Z', '#d8412e', { s: 5, l: 4 });
    F(c, 'M10 56 H118 V116 H10Z', '#7a4c2c', { s: 0, l: 0 });
    for (const y of [56, 77, 98]) F(c, `M10 ${y} H118 V${y + 18} H10Z`, y === 77 ? '#c98f52' : '#d9a866', { w: 3.6, s: 4, l: 3, in: () => L(c, `M36 ${y + 7} H62 M72 ${y + 12} H94`, '#94603a', 2.2, 0.8) });
    for (const x of [10, 102]) { F(c, `M${x} 53 h16 v65 h-16Z`, '#b87b44', { s: 4, l: 3 }); punkte(c, [[x + 8, 64], [x + 8, 86], [x + 8, 108]], INK, 2.6); }
  } };

  D['ui:uhr'] = { z: c => {
    R(c, 'M34 102 L24 116 M94 102 L104 116', '#c9973a', 7);
    R(c, 'M64 22 V10', '#c9973a', 5); F(c, 'M54 6 H74 V14 H54Z', '#edc052', { w: 3.6, s: 2, l: 2 });
    for (const q of [[31, 27, -0.75], [97, 27, 0.75]]) lage(c, q[0], q[1], q[2], 1, () => F(c, 'M-19 8 C-19 -18 19 -18 19 8Z', '#edc052', { s: 5, l: 3 }));
    F(c, oval(64, 68, 47), '#3f8f8a', { s: 8, l: 5 });
    F(c, oval(64, 68, 34), '#fdf3dc', { w: 3.8, s: 4, l: 0 });
    for (let i = 0; i < 12; i += 3) { const a = i * TAU / 12; L(c, `M${64 + Math.cos(a) * 25} ${68 + Math.sin(a) * 25} L${64 + Math.cos(a) * 28} ${68 + Math.sin(a) * 28}`, INK, 5); }
    L(c, 'M64 68 V48', INK, 6); L(c, 'M64 68 L79 77', '#c8432f', 6); flaeche(c, oval(64, 68, 5), INK);
  } };

  D['ui:plus'] = { z: c => F(c, 'M46 14 C56 11 72 11 83 14 C85 24 84 34 84 44 C94 43 104 43 114 46 C117 56 117 72 114 83 C104 85 94 84 84 84 C85 94 85 104 82 114 C72 117 56 117 45 114 C43 104 44 94 44 84 C34 85 24 85 14 82 C11 72 11 56 14 45 C24 43 34 44 44 44 C43 34 43 24 46 14Z', '#7fae4a', { s: 9, l: 6, w: 5 }) };
  D['ui:minus'] = { z: c => F(c, 'M14 45 C46 42 82 42 114 46 C117 56 117 72 114 83 C82 86 46 86 14 82 C11 72 11 56 14 45Z', '#d8512e', { s: 9, l: 6, w: 5 }) };

  D['ui:korb'] = { z: c => {
    R(c, 'M20 62 C18 -8 110 -8 108 62', '#b87b44', 9, 7);
    F(c, 'M18 60 C22 42 40 48 50 40 C62 34 72 46 84 42 C98 40 108 48 110 60 L100 78 H28Z', '#fdf0d6', { s: 5, l: 3, in: () => { for (const x of [26, 48, 70, 92]) L(c, `M${x} 30 L${x + 6} 84`, '#d8412e', 7, 0.75); L(c, 'M10 54 H118', '#d8412e', 7, 0.6); } });
    F(c, 'M12 66 H116 L104 110 C102 116 98 118 92 118 H36 C30 118 26 116 24 110Z', '#d9a35a', { s: 9, l: 4, in: () => {
      for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { const x = i * 16 - (r % 2) * 8, y = 78 + r * 12; L(c, `M${x} ${y} q8 -6 16 0`, '#8a5429', 3.4, 0.85); L(c, `M${x + 8} ${y + 3} v6`, '#8a5429', 3, 0.7); } } });
    F(c, 'M8 60 H120 C124 60 124 74 120 74 H8 C4 74 4 60 8 60Z', '#c98a45', { s: 4, l: 3, in: () => { for (let x = 8; x < 124; x += 12) L(c, `M${x} 76 L${x + 8} 58`, '#7a4a2c', 3, 0.8); } });
  } };

  // ---------- Kleidung: gemeinsames Werkzeug ----------

  // Zeichnet dasselbe links und gespiegelt rechts; das Licht bleibt links oben
  function beide(c, fn) { fn(-1); c.save(); c.translate(128, 0); c.scale(-1, 1); fn(1); c.restore(); }
  const GOLD = '#f6c12f', NACHT = '#3a3490', SMARAGD = '#27ad6a', SAMT = '#c4263c', HERMELIN = '#fffaf0', FELL = '#a87044', FELLHELL = '#ecc990';
  const goldig = (c, d, o) => F(c, d, GOLD, Object.assign({ w: 3.4, s: 3, l: 2.5, tup: 0.06, dunkel: '#a8641a' }, o));
  const knopf = (c, x, y, r, col) => F(c, oval(x, y, r), col || GOLD, { w: 2.8, s: 1.5, l: 1.2, tup: 0 });
  // Vieleck im Uhrzeigersinn mit flauschigem Rand
  function flaum(pts, b, schritt) {
    const p = new Path2D(); p.moveTo(pts[0][0], pts[0][1]);
    pts.forEach((a, i) => {
      const e = pts[(i + 1) % pts.length], dx = e[0] - a[0], dy = e[1] - a[1], l = Math.hypot(dx, dy) || 1, n = Math.max(1, Math.round(l / schritt));
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, u = (k + 1) / n; p.quadraticCurveTo(a[0] + dx * t + dy / l * b, a[1] + dy * t - dx / l * b, a[0] + dx * u, a[1] + dy * u); }
    });
    p.closePath(); return p;
  }
  function flausch(x, y, rx, ry, n, b) { const q = []; for (let i = 0; i < n; i++) { const a = i * TAU / n; q.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry]); } return flaum(q, b || 7, 999); }
  function haare(c, col, n) { for (let i = 0; i < (n || 40); i++) { const x = zufall() * 128, y = zufall() * 128; L(c, `M${x} ${y} q3 4 0 9`, i % 3 ? mix(col, INK, 0.4) : mix(col, LICHT, 0.6), 2.4, 0.6); } }
  function fleck(c, x, y, w) { lage(c, x, y, w || 0, 1, () => flaeche(c, 'M0 -6 C2 -2 4.500 2 3 6 L0 4 L-3 6 C-4.500 2 -2 -2 0 -6Z', INK)); }
  function karo(c, col) { for (let x = 14; x < 128; x += 25) { L(c, `M${x} -5 V133`, mix(col, INK, 0.62), 8, 0.55); L(c, `M${x + 12.5} -5 V133`, '#ffd08a', 2.2, 0.8); } for (let y = 12; y < 128; y += 24) { L(c, `M-5 ${y} H133`, mix(col, INK, 0.62), 8, 0.55); L(c, `M-5 ${y + 12} H133`, '#ffd08a', 2.2, 0.8); } }
  function maschen(c, col, y0, y1) { for (let y = y0; y < y1; y += 9) for (let x = -4; x < 132; x += 10) L(c, `M${x} ${y} l5 5 l5 -5`, mix(col, INK, 0.45), 2.2, 0.5); }
  function rippe(c, col, x0, x1, y0, y1, d) { for (let x = x0; x < x1; x += d || 8) L(c, `M${x} ${y0} V${y1}`, mix(col, INK, 0.5), 2.4, 0.6); }
  function norweger(c, y) { for (const k of [-9, 9]) L(c, `M-5 ${y + k} H133`, '#fff0cc', 3); for (let x = -8; x < 130; x += 16) { flaeche(c, `M${x} ${y} l8 -6 l8 6 l-8 6Z`, '#fff0cc'); flaeche(c, oval(x + 8, y, 2.6), '#c8432f'); } }
  function nacht(c, y0, y1) {
    const g = c.createLinearGradient(20, y0, 60, y1); ['#1d2766', '#3d3aa0', '#8a45c4'].forEach((f, i) => g.addColorStop(i / 2, f)); c.fillStyle = g; c.fillRect(-40, -40, 220, 220);
    for (let i = 0; i < 34; i++) flaeche(c, oval(zufall() * 128, zufall() * 128, 1 + zufall() * 1.1), '#e6dcff', 0.9);
  }
  const goldstern = (c, x, y, r, w) => F(c, sternPfad(x, y, r, 0.48, 5, w), '#ffe27a', { w: 3, s: 2, l: 1.5, tup: 0 });
  function mondschild(c, x, y, r) { flaeche(c, oval(x, y, r + 3), INK); flaeche(c, oval(x, y, r), '#ffd766'); flaeche(c, oval(x, y, r - 3.4), '#232a6e'); lage(c, x, y, 0, r / 15, () => F(c, 'M3 -9 C-8 -9 -11 2 -6 7 C-1 11 6 9 9 4 C3 5 -1 2 -1 -2 C-1 -5 0 -8 3 -9Z', '#fff0a8', { w: 0, s: 0, l: 0, tup: 0 })); }
  // Schuppen, von unten nach oben gelegt
  function schuppen(c, x0, y0, x1, y1, g) {
    const h = g * 0.52, n = Math.ceil((y1 - y0) / (g * 0.8));
    for (let r = n; r >= 0; r--) for (let i = 0, x = x0 - (r % 2 ? h : 0); x < x1 + g; x += h * 2, i++) { const y = y0 + r * g * 0.8;
      F(c, `M${x - h} ${y - 3} V${y + g * 0.4} C${x - h} ${y + g * 0.9} ${x - h * 0.4} ${y + g * 1.1} ${x} ${y + g * 1.25} C${x + h * 0.4} ${y + g * 1.1} ${x + h} ${y + g * 0.9} ${x + h} ${y + g * 0.4} V${y - 3}Z`, (i * 2 + r * 3) % 7 === 1 ? '#f2bd36' : (i + r) % 2 ? '#1fa066' : '#33bd7a', { w: 1.8, s: 2, l: 2, tup: 0 }); }
  }
  const dorn = (c, x, y, w, s) => lage(c, x, y, w, s, () => goldig(c, 'M-8 4 C-6 -6 -3 -14 3 -21 C4 -12 7 -4 8 4Z', { w: 3.2, s: 2.5, l: 1.5 }));
  function gestrichelt(c, d) { c.save(); c.setLineDash([11, 11]); L(c, d, INK, 9.5); L(c, d, '#fbeecb', 4.6); c.restore(); }
  function anker(c, x, y, s) { lage(c, x, y, 0, s, () => { const d = 'M0 -9 V15 M-9 -3 H9 M-15 4 C-14 14 -7 17 0 17 C7 17 14 14 15 4'; L(c, d, INK, 9.5); L(c, oval(0, -14, 4.5), INK, 8.5); L(c, oval(0, -14, 4.5), '#ffd24a', 3.6); L(c, d, '#ffd24a', 5); }); }
  const huelle = (c, x0, x1, y, h, b, col, o) => F(c, `M${x0} ${y} Q64 ${y + b * 2} ${x1} ${y} V${y + h} Q64 ${y + h + b * 2} ${x0} ${y + h}Z`, col, Object.assign({ w: 3.6, s: 3, l: 2 }, o)); // Band um eine Rundung
  const straehne = (c, x, y, w, s, col) => lage(c, x, y, w, s, () => F(c, 'M0 0 C-5 -5 -7 -14 -3 -24 L1 -17 L5 -23 C8 -13 5 -5 0 0Z', col, { w: 3, s: 2, l: 1.5, tup: 0 })); // Fliege am Hut

  // ---------- Hüte ----------

  D['hut:keiner'] = { z: c => gestrichelt(c, 'M8 90 C10 78 22 74 32 74 C32 44 38 22 50 20 C60 26 68 26 78 20 C90 22 96 44 96 74 C106 74 118 78 120 90 C104 108 24 108 8 90Z') };

  D['hut:anglerhut'] = { z: c => {
    F(c, 'M4 92 C8 80 22 70 32 64 H96 C106 70 120 80 124 92 C116 108 92 114 64 114 C36 114 12 108 4 92Z', '#c9b374', { s: 8, l: 4, in: () => { L(c, 'M12 94 C34 108 94 108 116 94 M20 86 C40 100 88 100 108 86', '#8d7a47', 2.6, 0.8); } });
    F(c, 'M26 82 C26 52 32 24 44 18 C56 13 72 13 84 18 C96 24 102 52 102 82 C84 94 44 94 26 82Z', '#d6c184', { s: 9, l: 5, in: () => { L(c, 'M64 10 V60', '#9a8650', 2.6, 0.7); } });
    huelle(c, 25, 103, 62, 18, 6, '#8a5140');
    straehne(c, 40, 80, -0.35, 1.25, '#e0562f'); straehne(c, 54, 84, 0.1, 1.1, '#fff0cc'); straehne(c, 86, 80, 0.4, 1.25, '#3f9c98');
    knopf(c, 40, 78, 3.6); knopf(c, 54, 83, 3.4); knopf(c, 86, 78, 3.6);
  } };

  D['hut:wollmuetze'] = { z: c => {
    F(c, 'M18 86 C12 44 36 26 64 26 C92 26 116 44 110 86Z', '#e5a733', { s: 9, l: 5, in: () => { for (const d of ['M64 24 V90', 'M50 28 C40 44 36 66 36 90', 'M78 28 C88 44 92 66 92 90', 'M38 34 C26 50 22 66 22 90', 'M90 34 C102 50 106 66 106 90']) L(c, d, '#a86a1c', 3.4, 0.7); } });
    F(c, 'M12 74 C46 84 82 84 116 74 C122 78 122 104 116 110 C82 120 46 120 12 110 C6 104 6 78 12 74Z', '#d08d26', { s: 7, l: 4, in: () => rippe(c, '#d08d26', 14, 120, 70, 122, 10) });
    F(c, flausch(64, 22, 14, 13, 10, 7), '#f8e8c0', { s: 5, l: 3, in: () => haare(c, '#f8e8c0', 60) });
  } };

  D['hut:suedwester'] = { z: c => {
    F(c, 'M4 82 C2 70 18 62 34 62 L98 56 C112 66 124 92 125 112 C110 116 96 106 84 98 C56 102 22 98 4 82Z', '#f4bd34', { s: 8, l: 5, in: () => L(c, 'M12 82 C34 94 62 94 86 88 C98 92 108 102 118 106', '#c9861a', 2.8, 0.85) });
    F(c, 'M28 72 C26 34 44 14 66 14 C90 14 104 34 103 66 C84 80 48 82 28 72Z', '#ffcf45', { s: 9, l: 5, in: () => L(c, 'M66 12 C56 30 54 54 56 80 M68 12 C84 26 90 46 90 72', '#c9861a', 3.4, 0.85) });
    F(c, 'M27 62 C48 72 84 70 103 56 L103 68 C84 82 48 84 28 74Z', '#d6921e', { w: 3.6, s: 3, l: 2 });
    F(c, oval(66, 15, 6, 4.5), '#d6921e', { w: 3.4, s: 2, l: 1.5 }); L(c, 'M40 48 C40 36 44 30 50 26', '#fff8d0', 5.5, 0.95);
  } };

  D['hut:foersterhut'] = { z: c => {
    F(c, 'M2 72 C10 82 28 74 64 74 C100 74 118 82 126 72 C126 94 98 108 64 108 C30 108 2 94 2 72Z', '#a37a4c', { s: 7, l: 4, in: () => L(c, 'M8 84 C28 104 100 104 120 84', '#6b4526', 2.6, 0.7) });
    F(c, 'M28 82 C28 54 32 28 44 24 C54 20 58 32 64 34 C70 32 74 20 84 24 C96 28 100 54 100 82 C82 92 46 92 28 82Z', '#b1865a', { s: 9, l: 5, in: () => L(c, 'M64 34 C62 44 62 52 64 60', '#6b4526', 4, 0.7) });
    huelle(c, 27, 101, 64, 17, 5, '#5f3d28');
    lage(c, 86, 80, 0.42, 1, () => { F(c, 'M0 0 C-14 -16 -16 -50 2 -74 C16 -54 16 -18 0 0Z', '#e8792e', { s: 5, l: 3, in: () => { flaeche(c, 'M-20 -80 H20 V-56 H-20Z', '#fff0cc'); L(c, 'M0 0 L1 -68', '#8f3f1a', 2.6); for (let i = 0; i < 5; i++) L(c, `M0 ${-10 - i * 11} l-10 -9 M0 ${-10 - i * 11} l10 -9`, '#8f3f1a', 1.8, 0.7); } }); });
    knopf(c, 85, 77, 5.5);
  } };

  D['hut:strohhut'] = { z: c => {
    const st = '#f0cc68', f = '#a87a28';
    const rand = []; for (let i = 0; i < 40; i++) { const a = i * TAU / 40, r = i % 2 ? 1 : 0.955; rand.push([64 + Math.cos(a) * 62 * r, 78 + Math.sin(a) * 34 * r]); }
    F(c, poly(rand), st, { s: 6, l: 4, in: () => { for (const k of [0.62, 0.76, 0.9]) L(c, oval(64, 78, 62 * k, 34 * k), f, 2.4, 0.75); for (let i = 0; i < 28; i++) { const a = i * TAU / 28; L(c, `M${64 + Math.cos(a) * 36} ${78 + Math.sin(a) * 18} L${64 + Math.cos(a + 0.09) * 62} ${78 + Math.sin(a + 0.09) * 34}`, f, 1.8, 0.55); } } });
    F(c, 'M30 78 C28 46 40 22 64 22 C88 22 100 46 98 78 C84 90 44 90 30 78Z', '#f7d880', { s: 9, l: 5, in: () => { for (let y = 30; y < 70; y += 10) L(c, `M20 ${y} Q64 ${y + 12} 108 ${y}`, f, 2.4, 0.7); for (let x = 34; x < 100; x += 10) L(c, `M${64 + (x - 64) * 0.4} 20 L${x} 80`, f, 1.6, 0.5); } });
    huelle(c, 29, 99, 62, 16, 6, '#d8512e');
    for (let i = 0; i < 7; i++) lage(c, 90, 76, i * TAU / 7, 1, () => F(c, oval(0, -9, 4.6, 6.5), '#ffffff', { w: 3, s: 1.5, l: 0, tup: 0, dunkel: '#a99aa8' })); knopf(c, 90, 76, 5.5, '#ffc935');
  } };

  D['hut:baerenkapuze'] = { z: c => {
    beide(c, () => { F(c, flausch(24, 28, 17, 17, 9, 6), FELL, { s: 5, l: 3 }); F(c, oval(25, 29, 9.5), FELLHELL, { w: 3, s: 3, l: 0 }); });
    F(c, flausch(64, 70, 51, 47, 22, 7), FELL, { s: 9, l: 5, in: () => haare(c, FELL, 60) });
    F(c, 'M28 92 C28 70 44 66 64 66 C84 66 100 70 100 92 C100 112 84 120 64 120 C44 120 28 112 28 92Z', '#4d3024', { w: 4, s: 0, l: 0, tup: 0.06, in: () => flaeche(c, 'M34 122 C40 104 88 104 94 122Z', '#6d4630') });
    L(c, 'M29 92 C29 70 44 66 64 66 C84 66 99 70 99 92', INK, 10); L(c, 'M29 92 C29 70 44 66 64 66 C84 66 99 70 99 92', '#7c4e2d', 5);
    F(c, oval(64, 54, 21, 15), FELLHELL, { w: 3.6, s: 5, l: 3 }); F(c, 'M54 46 C56 41 72 41 74 46 C74 52 68 55 64 55 C60 55 54 52 54 46Z', '#3a2620', { w: 2, s: 0, l: 0, tup: 0 }); L(c, 'M59 45.500 H65', '#b99a88', 2.6); L(c, 'M64 54 V60 M56 61 Q64 66 72 61', INK, 2.8);
    beide(c, () => { flaeche(c, oval(36, 42, 5.4, 6.4), INK); flaeche(c, oval(34.4, 39.6, 2), '#fff'); });
  } };

  const WEISS = { dunkel: '#8d86a0' };
  D['hut:kochmuetze'] = { z: c => {
    F(c, 'M32 78 C8 78 0 44 24 36 C28 14 50 8 64 16 C78 8 100 14 104 36 C128 44 120 78 96 78Z', '#fffaf0', { s: 9, l: 0, dunkel: WEISS.dunkel, tup: 0.08, in: () => { for (const d of ['M46 40 C42 52 42 64 46 80', 'M64 30 V80', 'M82 40 C86 52 86 64 82 80', 'M26 40 C32 40 36 42 38 46', 'M102 40 C96 40 92 42 90 46']) L(c, d, '#a79cae', 3.4, 0.85); } });
    F(c, 'M30 72 C50 80 78 80 98 72 L96 108 C76 118 52 118 32 108Z', '#fffdf6', { s: 7, l: 0, dunkel: WEISS.dunkel, tup: 0.06, in: () => rippe(c, '#e8dcd8', 42, 96, 84, 108, 11) });
  } };

  D['hut:kapitaensmuetze'] = { z: c => {
    F(c, 'M4 46 C8 24 36 14 64 14 C92 14 120 24 124 46 C118 62 104 68 98 74 H30 C24 68 10 62 4 46Z', '#fffaf0', { s: 8, l: 0, dunkel: WEISS.dunkel, tup: 0.08, in: () => L(c, 'M8 46 C30 60 98 60 120 46', '#a79cae', 3, 0.9) });
    F(c, 'M26 62 C48 72 80 72 102 62 V88 C80 98 48 98 26 88Z', '#2f4a80', { s: 6, l: 3 });
    F(c, 'M22 86 C44 96 84 96 106 86 C116 98 108 110 96 112 C76 104 52 104 32 112 C20 110 12 98 22 86Z', '#343a4c', { s: 5, l: 4, in: () => L(c, 'M32 98 C52 94 72 94 88 98', '#b8c4d8', 4, 0.8) });
    R(c, 'M27 85 C48 95 80 95 101 85', '#ffd24a', 4.5, 4); knopf(c, 27, 84, 5); knopf(c, 101, 84, 5);
    anker(c, 64, 61, 1.25);
  } };

  D['hut:tropenhelm'] = { z: c => {
    F(c, 'M2 98 C6 82 24 74 40 68 H88 C104 74 122 82 126 98 C122 108 108 108 96 104 C76 98 52 98 32 104 C20 108 6 108 2 98Z', '#d8c288', { s: 7, l: 4, in: () => L(c, 'M8 97 C30 86 98 86 120 97', '#9a8450', 2.6, 0.8) });
    F(c, 'M24 80 C20 44 36 18 64 18 C92 18 108 44 104 80 C84 90 44 90 24 80Z', '#f0e0b0', { s: 9, l: 5, in: () => { for (const d of ['M64 16 V70', 'M60 18 C42 32 38 54 40 80', 'M68 18 C86 32 90 54 88 80']) L(c, d, '#a8935c', 3, 0.85); } });
    huelle(c, 23, 105, 64, 17, 5, '#b0854a', { in: () => L(c, 'M20 72 Q64 82 108 72', '#7a552a', 2.4) });
    F(c, oval(64, 16, 9, 6), '#b0854a', { w: 3.6, s: 3, l: 2 }); goldig(c, 'M56 64 H72 V80 L64 87 L56 80Z');
  } };

  D['hut:zylinder'] = { z: c => {
    F(c, 'M4 92 C2 80 16 78 28 84 H100 C112 78 126 80 124 92 C114 112 90 116 64 116 C38 116 14 112 4 92Z', '#4d4658', { s: 7, l: 4 });
    F(c, 'M24 18 C32 44 32 66 28 94 C48 104 80 104 100 94 C96 66 96 44 104 18Z', '#4d4658', { s: 10, l: 5, in: () => { L(c, 'M42 24 C48 46 48 62 45 92', '#b7aecb', 7, 0.75); L(c, 'M54 26 C57 46 57 62 56 92', '#8f86a6', 3, 0.7); } });
    F(c, oval(64, 18, 41, 10), '#655c74', { w: 3.8, s: 3, l: 2 });
    F(c, 'M30 72 C50 82 78 82 98 72 L100 94 C78 104 50 104 28 94Z', '#9c3a78', { w: 3.6, s: 4, l: 3, in: () => L(c, 'M34 80 Q50 86 66 86', '#e79ac8', 3, 0.8) });
    F(c, 'M86 88 L74 78 V98Z M86 88 L100 76 V98Z', '#b84c8e', { w: 3.4, s: 2, l: 1.5 }); knopf(c, 87, 88, 5);
  } };

  D['hut:sternenhut'] = { davor: c => { c.globalAlpha = 0.55; schein(c, 64, 66, 64, '#b9a6ff'); }, z: c => {
    F(c, oval(64, 96, 60, 21), NACHT, { s: 6, l: 4, in: () => { nacht(c, 70, 160); L(c, oval(64, 95, 53, 15.5), '#ffd766', 3.6); } });
    F(c, 'M28 92 C38 66 40 42 56 20 C66 6 90 2 108 16 C110 22 106 26 100 25 C90 23 84 28 84 36 C86 58 92 74 100 92 C82 104 46 104 28 92Z', NACHT, { s: 8, l: 4, in: () => { nacht(c, 10, 150); L(c, 'M58 34 C66 40 76 40 84 36 M48 52 C54 56 60 57 64 56', '#17194a', 3.4, 0.7); } });
    F(c, 'M30 78 C50 90 78 90 96 78 L101 93 C82 104 46 104 27 93Z', GOLD, { w: 3.6, s: 3, l: 2.5, dunkel: '#a8641a' });
    sichel(c, 64, 90, 9, 0); goldstern(c, 68, 58, 13, 0.2); goldstern(c, 46, 70, 6.5, 0.4); goldstern(c, 86, 72, 6, 0); goldstern(c, 108, 25, 11, 0.3); punkte(c, [[62, 32], [76, 28]], '#fff6c8', 2.4);
    funkeln(c, [[20, 40, 10], [112, 60, 8]], '#e6dcff');
  } };

  D['hut:drachenhelm'] = { z: c => {
    beide(c, () => F(c, 'M36 48 C16 50 4 34 6 6 C14 22 28 24 44 26Z', '#fbe3a0', { s: 5, l: 3, in: () => L(c, 'M10 26 L20 20 M18 38 L28 26 M30 46 L36 26', '#b98a3a', 3, 0.8) }));
    F(c, 'M20 72 C18 36 38 16 64 16 C90 16 110 36 108 72 L104 106 L86 120 L80 84 H48 L42 120 L24 106Z', SMARAGD, { s: 9, l: 5, in: () => schuppen(c, 12, 10, 116, 118, 17) });
    flaeche(c, 'M48 84 H80 L85 118 H43Z', '#33221f');
    goldig(c, 'M18 62 C34 56 48 60 64 74 C80 60 94 56 110 62 L108 80 C94 74 82 78 64 94 C46 78 34 74 20 80Z', { s: 4 });
    dorn(c, 64, 20, 0, 1.05); dorn(c, 64, 38, 0, 0.9); dorn(c, 64, 54, 0, 0.75);
    edelstein(c, 64, 74, 10, 0, '#b23ad6');
    beide(c, () => { L(c, 'M41 119 L47 86', INK, 9); L(c, 'M41 119 L47 86', GOLD, 4.5); knopf(c, 30, 98, 4.5); });
  } };

  D['hut:krone'] = { davor: c => schein(c, 64, 66, 64, '#ffe27a'), z: c => {
    F(c, 'M22 84 C22 62 40 52 64 52 C88 52 106 62 106 84Z', '#b01f38', { s: 6, l: 0, in: () => 0 });
    goldig(c, 'M18 92 L4 42 L28 64 L40 48 L52 66 L64 52 L76 66 L88 48 L100 64 L124 42 L110 92 C88 102 40 102 18 92Z', { w: 4.4, s: 7, l: 5 });
    goldig(c, 'M16 84 C42 96 86 96 112 84 L111 108 C86 120 42 120 17 108Z', { w: 4, s: 5, l: 4, in: () => L(c, 'M17 90 C42 102 86 102 111 90 M18 103 C42 115 86 115 110 103', '#a8641a', 2.2, 0.8) });
    for (const q of [[5, 40], [40, 47], [88, 47], [123, 40]]) knopf(c, q[0], q[1], 6, '#fff0a8');
    edelstein(c, 64, 104, 9.5, 0, rubin); edelstein(c, 36, 100, 6.5, 0, '#2f8cf0'); edelstein(c, 92, 100, 6.5, 0, '#2f8cf0');
    F(c, oval(64, 79, 6.5, 7.5), rubin, { w: 3.2, s: 3, l: 2, tup: 0 }); for (const x of [30, 98]) F(c, oval(x, 76, 5, 6), rubin, { w: 3, s: 2, l: 2, tup: 0 });
    lage(c, 65, 28, -0.2, 0.84, () => bratfisch(c, '#f0643a', { w: 5.5 }));
    funkeln(c, [[14, 18, 10], [112, 74, 8]]);
  } };

  // ---------- Oberteile ----------

  const AERMEL = 'M34 18 C16 24 10 38 2 84 L28 93 L42 58Z', RUMPF = 'M42 15 C54 25 74 25 86 15 L104 23 C102 42 99 60 102 111 C78 118 50 118 26 111 C29 60 26 42 24 23Z', BUND = 'M4 73 L31 82 L28 98 C16 97 6 93 0 88Z';
  function oberteil(c, o) {
    if (o.hinten) o.hinten();
    beide(c, () => { F(c, o.aermel || AERMEL, o.arm || o.col, { s: 6, l: 3.5, in: o.armIn || o.in }); if (o.bund) F(c, BUND, o.bund, { w: 3.6, s: 3, l: 2, in: o.bundIn }); });
    F(c, o.rumpf || RUMPF, o.col, { s: 8, l: 4.5, in: o.in });
  }
  const kragen = (c, col, h) => beide(c, () => F(c, `M44 13 L64 ${h || 30} L49 ${(h || 30) + 16} L34 20Z`, col, { w: 3.6, s: 2, l: 2 }));

  D['oberteil:anglerweste'] = { z: c => {
    const w = '#9c9450', dk = '#6f6839';
    beide(c, () => { F(c, 'M34 18 C18 24 10 36 4 60 L30 72 L42 54Z', '#f3e2bc', { s: 5, l: 3 }); });
    F(c, RUMPF, '#f3e2bc', { s: 4, l: 0 }); L(c, 'M64 28 V114', '#b99a68', 2.6); punkte(c, [[64, 48], [64, 66], [64, 84]], INK, 3.6); punkte(c, [[64, 48], [64, 66], [64, 84]], '#fffaf0', 2);
    beide(c, () => {
      F(c, 'M42 14 C44 34 48 54 52 72 L54 116 C40 116 30 114 24 111 C28 60 26 42 24 23Z', w, { s: 6, l: 4, in: () => L(c, 'M42 14 C44 34 48 54 52 72 L54 118', dk, 7) });
      F(c, 'M29 78 H49 V102 H30Z', '#b0a75e', { w: 3.4, s: 3, l: 2 }); F(c, 'M27 74 H51 V85 H28Z', dk, { w: 3.2, s: 2, l: 1.5 }); knopf(c, 39, 81, 3);
      F(c, 'M30 44 H45 V60 H31Z', '#b0a75e', { w: 3.2, s: 2.5, l: 2 });
    });
    straehne(c, 36, 58, -0.3, 0.95, '#e0562f'); straehne(c, 42, 58, 0.35, 0.95, '#3f9c98');
    kragen(c, '#f3e2bc', 27);
  } };

  D['oberteil:karohemd'] = { z: c => {
    const r = '#cf4a34';
    oberteil(c, { col: r, in: () => karo(c, r), bund: '#a8382a' });
    L(c, 'M64 28 V114', INK, 3); punkte(c, [[64, 50], [64, 70], [64, 92]], INK, 4.6); punkte(c, [[64, 50], [64, 70], [64, 92]], '#ffe8b0', 2.8);
    beide(c, () => { R(c, 'M36 20 C44 44 42 74 40 98', '#5b3a2a', 7.5); goldig(c, 'M33 92 H47 V104 H33Z', { w: 3.2, s: 2, l: 2 }); });
    kragen(c, '#e0604a');
  } };

  D['oberteil:regenjacke'] = { z: c => {
    const g = '#ffcb3e', dk = '#cf8f1c';
    oberteil(c, { col: g, bund: '#d9992a', in: () => { L(c, 'M36 40 C36 62 34 84 32 104', '#fff8d0', 5, 0.9); },
      hinten: () => F(c, 'M32 24 C34 4 48 2 64 2 C80 2 94 4 96 24 C84 36 44 36 32 24Z', '#d9992a', { s: 4, l: 3, in: () => flaeche(c, oval(64, 22, 24, 11), '#6b4a1c') }),
      armIn: () => 0, rumpf: 'M42 17 C54 28 74 28 86 17 L103 24 C102 48 108 84 116 116 C84 124 44 124 12 116 C20 84 26 48 25 24Z' });
    L(c, 'M69 27 L72 118', dk, 3.4);
    for (const y of [44, 64, 84]) { R(c, `M52 ${y} H78`, '#fff6e0', 3.2, 3.4); F(c, `M72 ${y - 6} h9 v12 h-9Z`, '#7a4a2c', { w: 3, s: 2, l: 1.5 }); }
    beide(c, () => { F(c, 'M25 90 L48 88 L49 108 L22 111Z', g, { w: 3.4, s: 3, l: 0 }); F(c, 'M24 85 L50 82 L51 92 L23 95Z', dk, { w: 3.2, s: 2, l: 1.5 }); });
  } };

  D['oberteil:strickpulli'] = { z: c => {
    const t = '#4a918b', dk = '#2f6462', s = '#d8512e';
    oberteil(c, { col: t, bund: dk, bundIn: () => rippe(c, dk, 2, 40, 70, 100, 7), in: () => { maschen(c, t, 24, 118); norweger(c, 62); flaeche(c, 'M10 100 H118 V122 H10Z', dk); rippe(c, dk, 24, 110, 102, 122, 7); }, armIn: () => { maschen(c, t, 24, 80); norweger(c, 62); } });
    F(c, 'M40 34 C46 32 58 36 62 42 L58 90 L34 86Z', s, { s: 4, l: 3, in: () => { maschen(c, s, 34, 74); L(c, 'M30 74 L62 80', '#fff0cc', 5); } });
    for (let i = 0; i < 4; i++) R(c, `M${37 + i * 6} ${88 + i} l-1 9`, '#fff0cc', 3, 3.4);
    F(c, 'M32 18 C44 6 84 6 96 18 C102 28 98 40 88 43 C72 48 54 48 40 43 C30 40 26 28 32 18Z', s, { s: 5, l: 4, in: () => maschen(c, s, 10, 46) }); F(c, 'M46 14 C54 22 74 22 82 14 C76 10 52 10 46 14Z', '#7d2420', { w: 3, s: 0, l: 0 });
  } };

  D['oberteil:foersterjacke'] = { z: c => {
    const g = '#728a50', dk = '#45563a';
    oberteil(c, { col: g, bund: dk, rumpf: 'M42 15 C54 25 74 25 86 15 L104 23 C102 42 99 60 108 115 C78 121 50 121 20 115 C29 60 26 42 24 23Z' });
    L(c, 'M64 40 V118', dk, 3.6);
    F(c, 'M74 50 H94 V66 H74Z', '#809a5c', { w: 3.2, s: 2.5, l: 2 }); F(c, 'M72 46 H96 V55 H72Z', dk, { w: 3, s: 2, l: 1.5 }); goldig(c, sternPfad(39, 54, 9, 0.55, 5), { w: 3, s: 2, l: 1.5 });
    F(c, 'M27 76 C50 82 78 82 101 76 L103 90 C78 96 50 96 26 90Z', '#6d4630', { w: 3.6, s: 3, l: 2 }); goldig(c, 'M53 76 H76 V96 H53Z'); flaeche(c, 'M59 82 H70 V90 H59Z', '#5b3a28');
    for (const y of [68, 106]) knopf(c, 64, y, 3.8);
    F(c, 'M42 20 C52 28 76 28 86 20 L84 34 C74 40 54 40 44 34Z', '#e8792e', { w: 3.4, s: 3, l: 2 }); F(c, 'M60 34 L48 58 L60 56 L64 42 L70 56 L80 54 L68 34Z', '#e8792e', { w: 3.4, s: 3, l: 2 });
    beide(c, () => F(c, 'M42 11 L48 32 L38 44 L26 22Z', dk, { w: 3.6, s: 2, l: 2 }));
  } };

  D['oberteil:daunenjacke'] = { z: c => {
    const o = '#f28a2e';
    beide(c, () => { for (const q of [[13, 82, 12, 12], [16, 66, 14, 12], [21, 49, 15, 13], [29, 33, 17, 15]]) F(c, oval(q[0], q[1], q[2], q[3], 0.25), o, { s: 5, l: 4 }); F(c, 'M0 86 L26 92 L24 102 L-1 96Z', '#35636e', { w: 3.4, s: 2, l: 1.5 }); });
    for (const y of [98, 78, 58, 38]) F(c, `M30 ${y - 12} H98 C108 ${y - 10} 108 ${y + 12} 98 ${y + 14} C76 ${y + 18} 52 ${y + 18} 30 ${y + 14} C20 ${y + 12} 20 ${y - 10} 30 ${y - 12}Z`, o, { s: 6, l: 5, in: () => L(c, `M34 ${y - 4} C38 ${y} 38 ${y + 4} 36 ${y + 8} M88 ${y - 6} q5 5 2 12`, '#b0531a', 2.6, 0.7) });
    F(c, 'M40 14 C52 6 76 6 88 14 L92 34 C78 42 50 42 36 34Z', '#ffa54a', { s: 5, l: 4 }); F(c, 'M47 14 C56 9 72 9 81 14 C74 20 54 20 47 14Z', '#35636e', { w: 3, s: 0, l: 0 });
    L(c, 'M64 20 V112', INK, 7.5); L(c, 'M64 20 V112', '#d9e4e6', 3); F(c, 'M60 38 H68 V52 H60Z', '#d9e4e6', { w: 3, s: 2, l: 1 });
    F(c, 'M28 111 C52 116 76 116 100 111 V120 C76 125 52 125 28 120Z', '#35636e', { w: 3.4, s: 2, l: 1.5 });
  } };

  D['oberteil:baerenfell'] = { z: c => {
    beide(c, () => { F(c, flaum([[36, 18], [42, 58], [27, 94], [1, 82], [10, 40], [20, 24]], 6, 13), FELL, { s: 6, l: 4, in: () => haare(c, FELL, 40) }); F(c, flausch(14, 90, 13, 10, 9, 5), '#7c4e2d', { w: 3.6, s: 3, l: 2 }); });
    F(c, flaum([[40, 14], [64, 22], [88, 14], [104, 26], [104, 66], [108, 108], [86, 116], [42, 116], [20, 108], [24, 66], [24, 26]], 6, 14), FELL, { s: 8, l: 5, in: () => haare(c, FELL, 60) });
    F(c, flausch(64, 80, 25, 29, 14, 5), FELLHELL, { w: 3.4, s: 5, l: 3, in: () => haare(c, FELLHELL, 50) });
    F(c, flaum([[36, 16], [50, 8], [78, 8], [92, 16], [88, 34], [64, 40], [40, 34]], 5, 11), '#7c4e2d', { w: 3.8, s: 4, l: 3 }); F(c, 'M48 14 C56 10 72 10 80 14 C74 24 54 24 48 14Z', '#4d3024', { w: 3, s: 0, l: 0 });
    knopf(c, 64, 50, 5.5, '#6b3f26'); knopf(c, 64, 68, 5.5, '#6b3f26');
  } };

  D['oberteil:kapitaensjacke'] = { z: c => {
    const n = '#35528c';
    oberteil(c, { col: n });
    beide(c, () => { L(c, 'M5 74 L31 84 M3 84 L28 93', INK, 7.5); L(c, 'M5 74 L31 84 M3 84 L28 93', '#ffd24a', 4); });
    F(c, 'M44 15 C56 24 72 24 84 15 L64 66Z', '#fffaf0', { w: 3, s: 3, l: 0, dunkel: WEISS.dunkel }); F(c, 'M58 27 H70 L67 35 L71 56 L64 64 L57 56 L61 35Z', '#3a3f52', { w: 2.8, s: 2, l: 1.5 });
    F(c, 'M64 66 L86 58 L102 111 C78 118 50 118 26 111 L42 58Z', n, { w: 0, s: 0, l: 0 }); L(c, 'M64 66 C70 82 70 98 68 115', INK, 3.2);
    beide(c, () => { F(c, 'M42 13 L29 26 L36 38 L30 46 L62 72 L65 64Z', '#4668a8', { w: 3.6, s: 3, l: 2.5 }); for (const y of [76, 90, 104]) knopf(c, 46, y, 5.2);
      goldig(c, 'M12 30 C16 16 32 10 42 16 L38 28 C28 28 20 32 14 38Z', { s: 3 }); for (let i = 0; i < 4; i++) R(c, `M${13 + i * 6} ${36 - i * 2.4} v9`, '#ffd24a', 3, 3); });
  } };

  D['oberteil:sternenmantel'] = { davor: c => { c.globalAlpha = 0.5; schein(c, 64, 66, 64, '#b9a6ff'); }, z: c => {
    beide(c, () => F(c, 'M36 16 C20 26 8 52 0 84 C10 98 26 100 38 94 L44 52Z', NACHT, { s: 6, l: 4, in: () => { nacht(c, 16, 130); L(c, 'M-4 82 C8 96 26 98 42 92', '#ffd766', 8); } }));
    F(c, 'M42 15 C54 25 74 25 86 15 L100 22 C98 52 106 90 116 116 C84 125 44 125 12 116 C22 90 30 52 28 22Z', NACHT, { s: 8, l: 4, in: () => { nacht(c, 14, 140); L(c, 'M8 112 C44 122 84 122 120 112', '#ffd766', 9); L(c, 'M64 24 V124', '#17194a', 5, 0.8); L(c, 'M58 24 V114 M70 24 V114', '#ffd766', 3); } });
    beide(c, () => F(c, 'M42 10 L62 34 L42 46 L22 24Z', '#5a49b8', { w: 3.6, s: 3, l: 2.5, in: () => L(c, 'M62 34 L42 46 L22 24', '#ffd766', 6) }));
    goldstern(c, 40, 72, 11, 0.2); goldstern(c, 90, 92, 11, -0.2); goldstern(c, 88, 62, 6.5, 0); goldstern(c, 38, 98, 6.5, 0.3); goldstern(c, 15, 68, 6, 0); goldstern(c, 113, 68, 6, 0);
    mondschild(c, 64, 42, 14);
  } };

  D['oberteil:drachenpanzer'] = { z: c => {
    beide(c, () => { F(c, AERMEL, '#17764f', { s: 6, l: 3, in: () => schuppen(c, 0, 30, 44, 92, 15) }); goldig(c, 'M4 66 L33 76 L28 98 C16 97 6 93 0 88Z', { in: () => L(c, 'M2 78 L30 88', '#a8641a', 2.6) }); });
    F(c, 'M40 16 C52 28 76 28 88 16 L104 28 L98 62 L92 82 L104 114 C80 122 48 122 24 114 L36 82 L30 62 L24 28Z', SMARAGD, { s: 8, l: 4, in: () => schuppen(c, 22, 24, 106, 118, 17) });
    goldig(c, 'M40 13 C52 26 76 26 88 13 L92 26 L64 58 L36 26Z', { s: 4, l: 3 }); edelstein(c, 64, 37, 9.5, 0, '#b23ad6');
    goldig(c, 'M34 78 C52 84 76 84 94 78 L97 92 C76 98 52 98 31 92Z'); knopf(c, 64, 89, 7, '#fff0a8');
    beide(c, () => { dorn(c, 14, 22, -0.75, 0.85); dorn(c, 27, 13, -0.3, 0.85); goldig(c, 'M8 46 C6 24 20 10 42 14 C44 24 42 34 36 42 C26 40 16 42 8 46Z', { s: 5, l: 4, in: () => L(c, 'M14 36 C20 28 28 26 40 26', '#a8641a', 2.6) }); });
  } };

  function hermelin(c, pts, b, schritt, flecken, o) { F(c, flaum(pts, b, schritt), HERMELIN, Object.assign({ w: 3.8, s: 5, l: 0, tup: 0.06, dunkel: '#a08d9c' }, o)); for (const q of flecken) fleck(c, q[0], q[1], q[2]); }
  D['oberteil:koenigsmantel'] = { davor: c => { c.globalAlpha = 0.8; schein(c, 64, 66, 64, '#ffe27a'); }, z: c => {
    F(c, 'M40 16 H88 C106 28 118 76 124 112 C90 122 38 122 4 112 C10 76 22 28 40 16Z', SAMT, { s: 8, l: 4, in: () => {
      L(c, 'M30 44 C22 68 18 90 18 116 M42 50 C38 74 36 96 36 118 M98 44 C106 68 110 90 110 116 M86 50 C90 74 92 96 92 118', '#7a1228', 4, 0.75); L(c, 'M24 50 C16 74 12 92 11 108', '#ff8a8a', 3.4, 0.6);
      flaeche(c, 'M64 40 L52 124 H76Z', '#5c1526'); L(c, 'M63 40 L51 124 M65 40 L77 124', '#a8641a', 8); L(c, 'M63 40 L51 124 M65 40 L77 124', '#ffd24a', 5); } });
    for (const q of [[28, 72], [100, 72], [40, 90], [88, 90]]) goldig(c, sternPfad(q[0], q[1], 7.5, 0.45, 4), { w: 2.6, s: 1.5, l: 1 });
    hermelin(c, [[2, 104], [30, 111], [50, 113], [50, 124], [26, 124], [0, 117]], 4, 10, [[14, 113, 0.2], [30, 117, 0], [43, 119, 0]]); hermelin(c, [[78, 113], [98, 111], [126, 104], [128, 117], [102, 124], [78, 124]], 4, 10, [[85, 119, 0], [98, 117, 0], [114, 113, -0.2]]);
    hermelin(c, [[40, 12], [64, 18], [88, 12], [108, 30], [106, 48], [84, 58], [64, 60], [44, 58], [22, 48], [20, 30]], 6, 13, [[32, 32, 0.5], [44, 48, 0.2], [96, 32, -0.5], [84, 48, -0.2], [50, 28, 0.2], [78, 28, -0.2]]);
    R(c, 'M46 38 C54 50 74 50 82 38', '#ffd24a', 4.5); goldig(c, oval(64, 48, 12)); edelstein(c, 64, 48, 8, 0, rubin);
  } };

  // ---------- Hosen ----------

  const HOSE = 'M32 12 C52 18 76 18 96 12 C106 44 111 82 113 114 C101 119 86 119 74 116 L65 58 L54 116 C42 119 27 119 15 114 C17 82 22 44 32 12Z', GURT = 'M31 7 C52 12 76 12 97 7 L100 23 C78 28 50 28 28 23Z';
  function hose(c, o) {
    if (o.hinten) o.hinten();
    F(c, o.form || HOSE, o.col, { s: 8, l: 4.5, in: () => { if (o.in) o.in(); if (!o.glatt) { L(c, 'M65 22 V58', mix(o.col, INK, 0.55), 3); L(c, 'M27 40 C36 38 42 32 43 22 M101 40 C92 38 86 32 85 22', mix(o.col, INK, 0.55), 3); } } });
    if (o.saum) beide(c, () => F(c, 'M16 100 C28 105 44 105 57 102 L54 118 C42 121 27 121 14 117Z', o.saum, { w: 3.6, s: 3, l: 2.5, in: o.saumIn }));
    F(c, GURT, o.gurt || o.col, { w: 3.8, s: 3, l: 2.5, in: o.gurtIn });
  }
  const schnalle = c => { goldig(c, 'M54 7 H76 V28 H54Z'); flaeche(c, 'M60 13 H70 V22 H60Z', '#5b3a28'); };

  D['hose:cordhose'] = { z: c => {
    hose(c, { col: '#a27c55', saum: '#bf9a6c', gurt: '#5f3d28', in: () => { for (let i = 0; i < 9; i++) L(c, `M${36 + i * 7} 8 L${10 + i * 13.5} 120`, '#6b4a2e', 3, 0.6); }, saumIn: () => rippe(c, '#bf9a6c', 16, 58, 98, 122, 8) });
    schnalle(c);
  } };
  D['hose:jeans'] = { z: c => {
    const n = d => { c.save(); c.setLineDash([5, 5]); L(c, d, '#ffb84a', 2.6); c.restore(); };
    hose(c, { col: '#5a86b4', saum: '#b5cfdf', gurt: '#4d76a2', in: () => { flaeche(c, oval(36, 70, 10, 22, 0.12), '#a3c4dc', 0.55); flaeche(c, oval(92, 70, 10, 22, -0.12), '#a3c4dc', 0.55); } });
    n('M27 45 C40 42 47 34 48 25 M101 45 C88 42 81 34 80 25 M71 26 V48 L66 54'); n('M24 100 L33 30 M104 100 L95 30');
    F(c, 'M80 66 L99 64 L101 82 L82 84Z', '#d8512e', { w: 3.2, s: 2, l: 2, in: () => { L(c, 'M86 60 L89 90 M94 60 L97 90 M76 74 L106 71', '#ffd08a', 2.2, 0.9); } });
    knopf(c, 65, 17, 5); for (const x of [40, 88]) F(c, `M${x - 3} 6 h7 v20 h-7Z`, '#5a86b4', { w: 2.8, s: 1.5, l: 1 });
  } };
  D['hose:regenhose'] = { z: c => {
    const r = '#665a58';
    hose(c, { col: r, glatt: 1, gurt: '#4d4344', form: 'M30 12 C52 18 76 18 98 12 C110 44 118 84 121 112 C106 120 86 120 72 115 L65 60 L56 115 C42 120 22 120 7 112 C10 84 18 44 30 12Z', gurtIn: () => rippe(c, '#4d4344', 34, 98, 6, 28, 7),
      in: () => { L(c, 'M33 34 C28 58 24 80 22 104', '#d6d8de', 6, 0.75); L(c, 'M80 40 C86 62 88 82 88 104', '#d6d8de', 4.5, 0.6); L(c, 'M46 36 C42 60 40 80 40 100', '#a39a9c', 3, 0.7); } });
    L(c, 'M8 102 C24 110 42 110 57 105 M71 105 C86 110 104 110 120 102', '#2f2728', 3, 0.8);
    R(c, 'M62 22 C58 32 56 36 57 44 M67 22 C71 32 73 34 73 42', '#ffcb3e', 4, 3.6);
    for (const q of [[38, 78, 1], [98, 62, 1.1], [30, 52, 0.75], [104, 92, 0.8]]) lage(c, q[0], q[1], 0.15, q[2], () => F(c, 'M0 -12 C6 -3 8 1 8 5 C8 14 -8 14 -8 5 C-8 1 -6 -3 0 -12Z', '#8fd3ee', { w: 3, s: 2, l: 2, tup: 0 }));
  } };
  D['hose:wollhose'] = { z: c => {
    const w = '#bf7040', dk = '#8a4a28';
    hose(c, { col: w, glatt: 1, gurt: dk, gurtIn: () => rippe(c, dk, 34, 98, 6, 28, 7), form: 'M32 12 C52 18 76 18 96 12 C112 40 116 80 106 106 L76 106 C72 88 69 72 65 58 C60 72 57 88 52 106 L22 106 C12 80 16 40 32 12Z', in: () => { maschen(c, w, 20, 110); norweger(c, 80); } });
    beide(c, () => F(c, 'M22 98 C32 102 44 102 54 99 L51 119 C42 121 32 121 24 118Z', dk, { w: 3.6, s: 3, l: 2.5, in: () => rippe(c, dk, 26, 54, 96, 122, 7) }));
    R(c, 'M64 20 C50 26 48 38 56 38 C62 36 64 28 64 20 C66 28 68 36 74 38 C82 38 78 26 64 20 M62 26 L56 50 M67 26 L74 50', '#fff0cc', 3.6, 3.8);
  } };
  D['hose:foersterhose'] = { z: c => {
    const b = '#d6bd84';
    beide(c, () => F(c, 'M26 78 L54 80 L52 118 C44 121 34 121 27 118Z', '#7d5438', { s: 5, l: 3, in: () => L(c, 'M44 76 V122', '#4d3020', 3) }));
    hose(c, { col: b, gurt: '#6d4630', form: 'M32 12 C52 18 76 18 96 12 C118 34 122 66 104 88 L76 90 C72 78 68 66 65 56 C60 66 58 78 52 90 L24 88 C6 66 10 34 32 12Z', in: () => { L(c, 'M24 60 C32 70 44 72 52 70 M104 60 C96 70 84 72 76 70', '#96794a', 3, 0.7); } });
    beide(c, () => { goldig(c, 'M24 82 H54 V92 H24Z', { w: 3.2, s: 2, l: 1.5 }); for (const y of [100, 110]) knopf(c, 37, y, 3.2); F(c, 'M18 40 L36 44 L34 62 L14 58Z', '#e4cd98', { w: 3.2, s: 2.5, l: 2 }); });
    schnalle(c);
  } };
  D['hose:wathose'] = { z: c => {
    const o = '#8d9250', dk = '#5a5f38';
    R(c, 'M44 34 C36 12 46 2 60 4 M84 34 C92 12 82 2 68 4', '#6d4630', 6);
    beide(c, () => { F(c, 'M28 94 L56 96 L56 112 C58 120 54 121 48 121 H12 C4 121 4 110 12 107 C20 105 26 104 28 94Z', '#4f6a5a', { s: 4, l: 3 }); });
    F(c, 'M38 24 C52 30 76 30 90 24 L98 56 C104 74 104 90 101 102 L74 102 L65 76 L55 102 L27 102 C24 90 24 74 30 56Z', o, { s: 8, l: 4.500, in: () => { L(c, 'M65 58 V78', dk, 3); L(c, 'M24 90 C40 96 88 96 106 90', dk, 3, 0.7); L(c, 'M34 58 C32 72 32 82 33 92', '#dfe0a0', 4, 0.7); } });
    F(c, 'M47 34 H81 V52 H47Z', '#a5aa64', { w: 3.4, s: 3, l: 2 }); F(c, 'M45 31 H83 V41 H45Z', dk, { w: 3.2, s: 2, l: 1.5 }); knopf(c, 64, 38, 3.2);
    F(c, 'M30 56 C50 62 78 62 98 56 L100 68 C78 74 50 74 27 68Z', '#6d4630', { w: 3.4, s: 2.5, l: 2 }); goldig(c, 'M55 57 H73 V74 H55Z');
    beide(c, () => goldig(c, 'M37 20 H49 V32 H37Z', { w: 3.2, s: 2, l: 1.500 }));
  } };
  D['hose:baerenhose'] = { z: c => {
    F(c, flausch(110, 38, 11, 11, 8, 6), FELLHELL, { s: 4, l: 3 });
    F(c, flaum([[30, 12], [64, 16], [98, 12], [110, 44], [116, 80], [116, 112], [96, 119], [73, 114], [69, 88], [65, 64], [60, 88], [56, 114], [32, 119], [12, 112], [12, 80], [18, 44]], 6, 13), FELL, { s: 8, l: 5, in: () => haare(c, FELL, 80) });
    beide(c, () => { F(c, flausch(35, 72, 12, 14, 10, 4), FELLHELL, { w: 3.4, s: 4, l: 2.5, in: () => haare(c, FELLHELL, 50) }); F(c, flaum([[12, 102], [34, 106], [57, 103], [56, 117], [34, 121], [10, 116]], 4, 10), '#7c4e2d', { w: 3.6, s: 3, l: 2 }); });
    F(c, flaum([[28, 8], [64, 13], [100, 8], [102, 22], [64, 28], [26, 22]], 4, 10), '#7c4e2d', { w: 3.6, s: 3, l: 2 }); knopf(c, 64, 20, 6, '#ecc990');
  } };
  D['hose:kapitaenshose'] = { z: c => {
    hose(c, { col: '#fffaf0', glatt: 1, gurt: '#35528c', form: 'M34 12 C52 18 76 18 94 12 C100 44 110 82 122 112 C106 120 88 120 74 115 L65 58 L54 115 C40 120 22 120 6 112 C18 82 28 44 34 12Z', in: () => {
      L(c, 'M50 60 C47 80 43 100 40 120 M78 60 C81 80 85 100 88 120', '#a79cae', 3.4, 0.9); flaeche(c, 'M100 20 C104 60 112 90 124 118 L104 124 C100 80 98 50 96 20Z', '#8d86a0', 0.35);
      L(c, 'M35 20 C31 56 24 86 14 122 M93 20 C97 56 104 86 114 122', '#a8641a', 9); L(c, 'M35 20 C31 56 24 86 14 122 M93 20 C97 56 104 86 114 122', '#ffd24a', 5.5); } });
    L(c, 'M42 26 C42 42 48 50 64 52 C80 50 86 42 86 26', '#35528c', 3.6); for (const q of [[46, 32], [82, 32], [55, 43], [73, 43]]) knopf(c, q[0], q[1], 4.2);
    goldig(c, 'M54 6 H74 V27 H54Z'); anker(c, 64, 16, 0.42);
  } };
  D['hose:sternenhose'] = { davor: c => { c.globalAlpha = 0.5; schein(c, 64, 66, 64, '#b9a6ff'); }, z: c => {
    hose(c, { col: NACHT, glatt: 1, gurt: GOLD, form: 'M32 12 C52 18 76 18 96 12 C124 36 130 76 108 106 L78 106 C72 92 69 76 65 60 C60 76 56 92 50 106 L20 106 C-2 76 4 36 32 12Z', in: () => { nacht(c, 14, 130); L(c, 'M30 30 C18 54 20 80 32 104 M98 30 C110 54 108 80 96 104 M65 22 V62', '#17194a', 4, 0.7); } });
    beide(c, () => { goldig(c, 'M18 98 C30 103 42 103 54 99 L52 115 C42 119 30 119 20 115Z', { in: () => L(c, 'M18 108 C30 113 42 113 54 108', '#a8641a', 2.4) }); });
    goldstern(c, 34, 60, 12, 0.2); goldstern(c, 94, 70, 12, -0.2); goldstern(c, 90, 42, 6.5, 0); goldstern(c, 42, 86, 6.5, 0.3); goldstern(c, 18, 78, 5.5, 0); goldstern(c, 110, 48, 5.500, 0);
    mondschild(c, 64, 19, 14);
  } };
  D['hose:drachenhose'] = { z: c => {
    hose(c, { col: SMARAGD, glatt: 1, gurt: GOLD, in: () => schuppen(c, 14, 18, 118, 118, 17) });
    beide(c, () => { goldig(c, 'M15 102 C28 107 44 107 56 103 L54 118 C42 121 27 121 13 117Z'); dorn(c, 13, 72, -1.25, 0.85); goldig(c, 'M19 60 C28 54 42 54 51 61 C53 74 47 86 36 92 C24 86 17 74 19 60Z', { s: 4, l: 3 }); dorn(c, 35, 78, 0, 0.8); });
    edelstein(c, 64, 18, 10.5, 0, '#b23ad6'); beide(c, () => knopf(c, 40, 16, 3.6, '#fff0a8'));
  } };
  D['hose:koenigshose'] = { davor: c => { c.globalAlpha = 0.8; schein(c, 64, 60, 64, '#ffe27a'); }, z: c => {
    beide(c, () => {
      F(c, 'M22 78 L56 80 C56 94 52 106 51 119 H28 C27 106 22 94 22 78Z', '#fffaf0', { s: 6, l: 0, dunkel: WEISS.dunkel, in: () => L(c, 'M34 92 l5 8 l-5 8 l-5 -8Z M46 92 l5 8 l-5 8', '#ffd24a', 2.4) });
      F(c, 'M34 18 C4 24 -4 70 16 86 C30 92 50 92 62 82 L66 24Z', SAMT, { s: 7, l: 4, in: () => { for (const d of ['M34 14 C10 34 8 66 20 92', 'M46 14 C32 36 30 66 38 94', 'M58 14 C54 40 52 66 56 92']) { L(c, d, '#a8641a', 10.500); L(c, d, '#ffd24a', 7); } } });
      goldig(c, 'M18 80 C30 86 46 86 60 80 L59 93 C46 98 32 98 20 93Z'); edelstein(c, 39, 90, 6, 0, rubin);
    });
    goldig(c, GURT, { s: 4, l: 3 }); L(c, 'M65 30 V78', INK, 3.4); edelstein(c, 64, 18, 10.5, 0, rubin); beide(c, () => knopf(c, 40, 16, 4, '#fffaf0'));
  } };

  // ---------- Stiefel ----------

  // Ein Stiefel zeigt nach rechts (Schaft x 20 bis 58, Sohle bei y 114); ein Paar steht versetzt
  function paar(c, fn) { lage(c, 27, -9, 0, 1, () => fn(1)); lage(c, -13, 5, 0, 1, () => fn(0)); }
  function stiefel(c, o) {
    const h = o.h, b = o.b || 0;
    if (o.hinten) o.hinten();
    F(c, o.form || `M${20 - b} ${h} H${58 + b} L57 62 C62 76 92 72 97 94 C98 100 98 104 97 108 H18 C15 92 20 76 20 62Z`, o.col, { s: 7, l: 4, in: o.in });
    F(c, o.sohle || 'M14 102 H99 C101 108 100 114 96 115 H62 L58 111 H44 L41 115 H18 C13 114 13 108 14 102Z', o.sohlenfarbe, { w: 3.6, s: 2.5, l: 2 });
  }
  const stulpe = (c, col, y, h, x0, x1, o) => F(c, `M${x0} ${y} C${x0 + 12} ${y + 4} ${x1 - 12} ${y + 4} ${x1} ${y} L${x1 - 1} ${y + h} C${x1 - 12} ${y + h + 4} ${x0 + 12} ${y + h + 4} ${x0 + 1} ${y + h}Z`, col, Object.assign({ w: 3.6, s: 3, l: 2.5 }, o));

  D['stiefel:gummistiefel'] = { z: c => paar(c, () => {
    stiefel(c, { h: 14, b: 3, col: '#6a8f52', sohlenfarbe: '#54503a', in: () => { L(c, 'M29 26 V74', '#e2f0b8', 6, 0.9); L(c, 'M70 82 C78 82 84 86 87 91', '#e2f0b8', 4.5, 0.8); L(c, 'M22 80 C34 84 46 82 56 74', '#3f5c36', 3, 0.6); } });
    stulpe(c, '#e6d3a0', 11, 12, 15, 63);
  }) };
  D['stiefel:schnuerstiefel'] = { z: c => paar(c, () => {
    stiefel(c, { h: 34, b: 1, col: '#c98a4e', sohlenfarbe: '#4a3428', in: () => { flaeche(c, 'M72 70 C84 74 98 82 100 112 H76 C80 96 78 82 72 70Z', '#a8693a'); L(c, 'M72 70 C80 84 80 96 76 112', '#6b4024', 2.6); L(c, 'M36 108 C36 92 28 86 16 84', '#6b4024', 2.6); } });
    stulpe(c, '#8a5432', 28, 13, 16, 62); F(c, 'M46 32 L58 26 L68 74 L56 78Z', '#8a5432', { w: 3, s: 2, l: 1.5 });
    for (let i = 0; i < 4; i++) R(c, `M${44 + i * 3.6} ${46 + i * 10} L${64 + i * 4} ${43 + i * 9}`, '#fff0cc', 3.8, 3.6);
    R(c, 'M52 42 C36 34 34 52 52 44 C62 32 76 36 64 46', '#fff0cc', 3, 3.2);
  }) };
  D['stiefel:regenstiefel'] = { z: c => paar(c, () => {
    const b = '#4a98b4';
    stiefel(c, { h: 18, b: 6, col: b, sohlenfarbe: '#f6ead0', in: () => { flaeche(c, 'M80 70 C76 84 76 98 80 114 H110 V70Z', '#f6ead0'); L(c, 'M80 70 C76 84 76 98 80 114', INK, 3); punkte(c, [[32, 46], [50, 40], [46, 62], [30, 72], [52, 84], [36, 94], [66, 92]], '#f6ead0', 5); } });
    stulpe(c, '#f6ead0', 12, 15, 11, 67); R(c, 'M16 27 C6 28 6 44 18 44', '#f6ead0', 4, 4);
  }) };
  D['stiefel:winterstiefel'] = { z: c => paar(c, () => {
    stiefel(c, { h: 34, b: 4, col: '#8a5c40', sohlenfarbe: '#e8d3a8', in: () => { L(c, 'M58 74 C64 88 62 100 58 112 M20 82 C30 86 44 84 56 76', '#54331f', 3, 0.8); } });
    R(c, 'M22 62 L56 58', '#e0562f', 5, 4); R(c, 'M52 60 C54 70 56 74 52 80', '#e0562f', 3.4, 3.4); F(c, flausch(51, 84, 6, 6, 7, 4), '#fff6e0', { w: 3.2, s: 2, l: 0 });
    F(c, flaum([[14, 22], [38, 18], [64, 22], [66, 44], [38, 49], [12, 44]], 6, 12), '#fff3da', { s: 5, l: 0, dunkel: '#b08f7a', in: () => haare(c, '#fff3da', 50) });
  }) };
  D['stiefel:foersterstiefel'] = { z: c => paar(c, () => {
    stiefel(c, { h: 10, b: 4, col: '#7d5236', sohlenfarbe: '#3a2a20', in: () => { L(c, 'M29 34 V72', '#d6a878', 5, 0.8); L(c, 'M72 82 C80 83 85 87 88 92', '#d6a878', 4, 0.8); L(c, 'M40 36 C44 60 42 86 34 112', '#4a2c1c', 3, 0.7); } });
    F(c, 'M12 8 C26 13 52 13 66 8 L64 30 C54 36 48 30 40 32 C30 34 22 36 14 30Z', '#a87048', { w: 3.8, s: 4, l: 3 });
    R(c, 'M19 74 C32 80 48 78 60 70', '#5a3522', 6, 4); goldig(c, 'M42 67 L55 64 L57 77 L44 81Z', { w: 3, s: 2, l: 1.5 });
  }) };
  D['stiefel:sandalen'] = { z: c => paar(c, () => {
    F(c, 'M20 24 C32 29 46 29 58 24 L57 64 C62 78 92 74 96 94 C97 100 96 103 94 106 H18 C15 92 20 76 20 62Z', '#fbf0d6', { s: 6, l: 0, dunkel: '#a89488', in: () => { for (const q of [[36, '#d8512e'], [48, '#3f8f8a']]) L(c, `M14 ${q[0]} C30 ${q[0] + 6} 48 ${q[0] + 6} 64 ${q[0]}`, q[1], 7); maschen(c, '#e2d2b4', 62, 104); } });
    F(c, 'M10 102 H102 C106 108 104 116 98 116 H16 C8 116 8 108 10 102Z', '#a8703f', { w: 3.8, s: 3, l: 2.5, in: () => L(c, 'M6 111 H108', '#5f3a22', 3) });
    R(c, 'M18 80 C32 88 50 84 62 74', '#8a5432', 9, 4.5); R(c, 'M68 104 C68 92 74 82 82 77 M84 104 C86 96 90 88 94 86', '#8a5432', 9, 4.5); goldig(c, 'M42 75 L55 71 L57 84 L45 88Z', { w: 3, s: 2, l: 1.5 });
  }) };
  D['stiefel:baerentatzen'] = { z: c => {
    beide(c, () => {
      F(c, flaum([[14, 20], [36, 16], [56, 20], [58, 60], [60, 96], [56, 116], [14, 116], [6, 96], [12, 60]], 5, 13), FELL, { s: 7, l: 5, in: () => haare(c, FELL, 50) });
      F(c, flaum([[12, 14], [34, 10], [57, 14], [58, 32], [34, 36], [10, 32]], 5, 11), '#7c4e2d', { w: 3.6, s: 4, l: 3 });
      F(c, oval(33, 102, 14, 11), FELLHELL, { w: 3.4, s: 3, l: 2 }); for (const q of [[15, 88], [27, 80], [40, 80], [51, 88]]) F(c, oval(q[0], q[1], 6, 7), FELLHELL, { w: 3.2, s: 2, l: 1.5 });
      for (const q of [[13, 76, -0.3], [27, 68, -0.08], [40, 68, 0.08], [53, 76, 0.3]]) lage(c, q[0], q[1], q[2], 1, () => F(c, 'M-4 5 C-4 -2 -2 -6 0 -9 C2 -6 4 -2 4 5Z', '#fffaf0', { w: 2.8, s: 1.5, l: 0, tup: 0 }));
    });
  } };
  D['stiefel:kapitaensstiefel'] = { z: c => paar(c, () => {
    stiefel(c, { h: 14, b: 5, col: '#3d4154', sohlenfarbe: '#8a5432', sohle: 'M14 101 H99 C101 107 100 111 96 112 H48 L44 121 H16Z', in: () => { L(c, 'M28 38 V76', '#c4cee4', 6.5, 0.9); L(c, 'M70 82 C79 82 85 86 88 92', '#c4cee4', 5, 0.9); } });
    F(c, 'M10 8 C26 13 52 13 68 8 L70 34 C54 41 24 41 8 34Z', '#35528c', { w: 3.8, s: 4, l: 3, in: () => { L(c, 'M4 29 C24 38 54 38 74 29', '#ffd24a', 5); } }); anker(c, 39, 21, 0.55);
    R(c, 'M20 72 C32 78 48 76 60 68', '#8a5432', 6.5, 4); goldig(c, 'M40 64 L56 61 L58 77 L43 81Z', { w: 3.2, s: 2, l: 2 });
  }) };
  D['stiefel:sternenstiefel'] = { davor: c => { c.globalAlpha = 0.5; schein(c, 64, 66, 64, '#b9a6ff'); }, z: c => paar(c, hinten => {
    stiefel(c, { h: 14, col: NACHT, sohlenfarbe: GOLD, sohle: 'M14 101 H84 C80 110 72 113 62 113 H48 L44 118 H16Z', form: 'M16 14 H62 L57 60 C62 76 78 84 90 78 C98 72 90 62 82 66 C80 52 104 50 107 70 C109 90 98 108 82 108 H18 C15 92 20 76 20 62Z', in: () => nacht(c, 10, 130) });
    F(c, 'M10 10 L22 18 L30 8 L39 18 L48 8 L56 18 L68 10 L64 34 C52 40 26 40 14 34Z', GOLD, { w: 3.6, s: 4, l: 3, dunkel: '#a8641a' });
    goldstern(c, 82, 64, 8, 0); if (!hinten) sichel(c, 39, 27, 7.5, 0); goldstern(c, 38, 62, 11, 0.2); goldstern(c, 58, 92, 7, 0); goldstern(c, 30, 88, 5.5, 0.3);
  }) };
  D['stiefel:drachenstiefel'] = { z: c => paar(c, () => {
    stiefel(c, { h: 16, b: 4, col: SMARAGD, sohlenfarbe: '#d99a22', in: () => schuppen(c, 14, 18, 100, 108, 16), hinten: () => { for (const y of [48, 66, 84]) dorn(c, 17, y, -1.15, 0.8); } });
    for (const x of [74, 86, 98]) lage(c, x, 103, 0, 1, () => F(c, 'M-7 -4 C-2 -11 8 -7 12 9 C4 10 -4 8 -7 6Z', '#fff0c8', { w: 3, s: 2, l: 0, tup: 0 }));
    goldig(c, 'M8 10 C26 16 52 16 70 10 L66 32 L53 26 L39 42 L25 26 L12 32Z', { s: 4, l: 3 }); edelstein(c, 39, 25, 7, 0, '#b23ad6');
  }) };
  D['stiefel:koenigsstiefel'] = { davor: c => { c.globalAlpha = 0.8; schein(c, 64, 66, 64, '#ffe27a'); }, z: c => paar(c, () => {
    stiefel(c, { h: 16, b: 4, col: SAMT, sohlenfarbe: GOLD, sohle: 'M14 101 H99 C101 107 100 111 96 112 H48 L44 121 H16Z', in: () => { flaeche(c, 'M78 68 C72 82 74 98 80 114 H110 V68Z', '#ffcf3a'); L(c, 'M78 68 C72 82 74 98 80 114', INK, 3); L(c, 'M30 44 C24 60 36 68 30 84 C28 92 40 98 46 90 C52 82 42 74 38 82', '#ffd24a', 3.6); L(c, 'M27 46 V70', '#ff9a9a', 3.6, 0.6); } });
    hermelin(c, [[10, 12], [39, 9], [68, 12], [69, 34], [39, 39], [9, 34]], 5, 12, [[20, 26, 0.2], [58, 26, -0.2], [39, 17, 0]]);
    goldig(c, oval(46, 54, 11)); edelstein(c, 46, 54, 7.500, 0, rubin);
  }) };

  // ---------- Taschen ----------

  const GURTBOGEN = 'M22 56 C18 -14 110 -14 106 56';
  D['tasche:keine'] = { z: c => { gestrichelt(c, 'M26 50 C26 2 102 2 102 50'); gestrichelt(c, 'M14 52 H114 L118 104 C118 114 112 118 104 118 H24 C16 118 10 114 10 104Z'); } };

  D['tasche:umhaengetasche'] = { z: c => {
    R(c, GURTBOGEN, '#8a5a34', 7.5);
    F(c, 'M14 52 H114 L119 104 C119 114 114 118 106 118 H22 C14 118 9 114 9 104Z', '#a86f3e', { s: 8, l: 4 });
    F(c, 'M10 46 C40 40 88 40 118 46 L114 82 C98 96 30 96 14 82Z', '#c98a4e', { s: 7, l: 5, in: () => { c.save(); c.setLineDash([6, 6]); L(c, 'M17 50 L21 79 C38 89 90 89 107 79 L111 50', '#ffe0a8', 2.6); c.restore(); } });
    F(c, 'M55 74 H73 V104 L64 110 L55 104Z', '#7a4a2c', { w: 3.6, s: 3, l: 2 }); goldig(c, 'M50 80 H78 V98 H50Z'); flaeche(c, 'M57 86 H71 V92 H57Z', '#5b3a28');
    beide(c, () => goldig(c, oval(22, 48, 7), { w: 3.2, s: 2, l: 1.5 }));
  } };

  D['tasche:angeltasche'] = { z: c => {
    const k = '#a8a866', dk = '#6f7044', l = '#8a5432';
    R(c, GURTBOGEN, '#d9c088', 8);
    beide(c, () => F(c, 'M4 76 C2 68 20 66 22 72 V108 C14 112 4 108 4 102Z', '#929454', { s: 4, l: 2.5 }));
    F(c, 'M16 48 H112 V108 C112 116 108 119 100 119 H28 C20 119 16 116 16 108Z', k, { s: 7, l: 4 });
    beide(c, () => { F(c, 'M24 86 H60 V113 H24Z', '#bcbc7a', { w: 3.4, s: 3, l: 2 }); F(c, 'M22 82 H62 V93 H22Z', l, { w: 3.2, s: 2, l: 1.5 }); knopf(c, 42, 91, 3.6); });
    F(c, 'M12 44 H116 V70 C100 79 28 79 12 70Z', '#c6c484', { s: 5, l: 4, in: () => L(c, 'M8 66 C30 76 98 76 120 66', l, 7) });
    straehne(c, 34, 66, -0.4, 1.35, '#e0562f'); straehne(c, 56, 68, 0.15, 1.3, '#fff0cc'); straehne(c, 78, 68, -0.15, 1.3, '#3f9c98'); straehne(c, 98, 66, 0.4, 1.35, '#f3b23c');
    for (const q of [[34, 65], [56, 67], [78, 67], [98, 65]]) knopf(c, q[0], q[1], 3.6);
  } };

  D['tasche:fischkorb'] = { z: c => {
    const k = '#dca85c', f = '#8a5429';
    R(c, GURTBOGEN, '#8a5432', 8);
    lage(c, 88, 38, -1.05, 0.55, () => bratfisch(c, '#6fb3c4', { w: 7 }));
    F(c, 'M12 56 H116 C124 84 116 110 104 117 C80 121 48 121 24 117 C12 110 4 84 12 56Z', k, { s: 9, l: 4, in: () => { for (let r = 0; r < 6; r++) for (let i = 0; i < 9; i++) { const x = i * 17 - (r % 2) * 8.5, y = 67 + r * 10; L(c, `M${x} ${y} q8.500 -7 17 0`, f, 3.6, 0.85); L(c, `M${x + 8.5} ${y + 2} v5`, f, 3, 0.7); } } });
    F(c, 'M6 52 C10 40 118 40 122 52 V64 C100 72 28 72 6 64Z', '#ecc07a', { s: 5, l: 4, in: () => { for (let x = 6; x < 126; x += 11) L(c, `M${x} 74 L${x + 8} 40`, f, 3, 0.75); } });
    F(c, oval(38, 53, 13, 5.5), '#4d3024', { w: 3.2, s: 0, l: 0, tup: 0 });
    F(c, 'M56 50 H74 V88 L65 95 L56 88Z', '#a8683c', { w: 3.6, s: 3, l: 2.5 }); goldig(c, 'M52 70 H78 V84 H52Z');
  } };

  D['tasche:kuehltasche'] = { z: c => {
    R(c, 'M34 44 C34 0 94 0 94 44', '#35636e', 9);
    F(c, 'M10 48 H118 L113 110 C112 117 108 119 102 119 H26 C20 119 16 117 15 110Z', '#8fd0e6', { s: 8, l: 4.500, in: () => { flaeche(c, 'M0 98 H128 V124 H0Z', '#4f9ab8'); L(c, 'M0 98 H128', INK, 3); } });
    F(c, 'M8 36 C36 28 92 28 120 36 V56 C92 62 36 62 8 56Z', '#eefaff', { s: 5, l: 0, dunkel: '#7a9cb8' });
    L(c, 'M12 54 C40 61 88 61 116 54', INK, 5.5); L(c, 'M12 54 C40 61 88 61 116 54', '#ffb84a', 2.4); F(c, 'M88 54 H100 V68 H88Z', '#ffb84a', { w: 3, s: 2, l: 1.5 });
    flocke(c, 56, 80, 19, 0.52); for (const x of [30, 88]) F(c, `M${x} 24 h10 v18 h-10Z`, '#35636e', { w: 3.2, s: 2, l: 1.5 });
  } };

  D['tasche:drachentasche'] = { z: c => {
    R(c, GURTBOGEN, GOLD, 8);
    beide(c, () => { F(c, 'M18 74 C4 68 -2 54 0 38 C8 48 18 50 28 52Z', '#b23ad6', { s: 4, l: 3, in: () => L(c, 'M2 42 L22 66 M12 50 L24 58', '#5f1a80', 2.6, 0.8) }); });
    F(c, 'M14 54 H114 L119 102 C119 114 112 119 104 119 H24 C16 119 9 114 9 102Z', SMARAGD, { s: 8, l: 4, in: () => schuppen(c, 8, 74, 122, 118, 18) });
    F(c, 'M10 48 C40 42 88 42 118 48 L114 76 L88 88 L64 104 L40 88 L14 76Z', '#1d8f5a', { s: 6, l: 4, in: () => { schuppen(c, 10, 40, 122, 88, 18); L(c, 'M12 74 L40 87 L64 102 L88 87 L116 74', '#a8641a', 11); L(c, 'M12 74 L40 87 L64 102 L88 87 L116 74', '#ffd24a', 7.500); } });
    F(c, 'M42 68 C52 54 76 54 86 68 C76 82 52 82 42 68Z', '#ffe14a', { w: 4, s: 4, l: 2.5, tup: 0, dunkel: '#d8641a', in: () => L(c, oval(64, 68, 12), '#ff9a2e', 5, 0.8) }); F(c, 'M64 56 C69 63 69 73 64 80 C59 73 59 63 64 56Z', '#2a1b17', { w: 0, s: 0, l: 0, tup: 0 }); flaeche(c, oval(58, 63, 2.8), '#ffffff');
    for (const x of [30, 47, 64, 81, 98]) dorn(c, x, 45, 0, x === 64 ? 0.95 : 0.75);
  } };

  D['tasche:schatztruhe'] = { davor: c => schein(c, 64, 62, 64, '#ffe27a'), z: c => {
    R(c, 'M18 66 C14 -12 114 -12 110 66', '#a8683c', 8); beide(c, () => knopf(c, 20, 40, 4.5));
    F(c, 'M14 46 C14 22 34 14 64 14 C94 14 114 22 114 46Z', '#a8602e', { s: 5, l: 4, in: () => L(c, 'M10 32 C40 22 88 22 118 32', '#5f3018', 3, 0.7) });
    for (const x of [24, 90]) goldig(c, `M${x} 48 C${x} ${32} ${x + (x < 60 ? 5 : 0)} 22 ${x + (x < 60 ? 6 : 1)} 18 L${x + (x < 60 ? 14 : 9)} ${x < 60 ? 15 : 18} C${x + 13} 26 ${x + 14} 36 ${x + 14} 48Z`);
    flaeche(c, 'M16 46 H112 V68 H16Z', '#4d2418');
    for (const q of [[28, 60, 10], [100, 60, 10], [44, 55, 11], [84, 55, 11], [64, 52, 12]]) muenze(c, q[0], q[1], q[2]);
    edelstein(c, 76, 62, 8, 0.3, rubin); edelstein(c, 50, 64, 7, -0.2, '#2f8cf0');
    F(c, 'M8 68 H120 V110 C120 117 116 119 110 119 H18 C12 119 8 117 8 110Z', '#c0743a', { s: 7, l: 4, in: () => L(c, 'M4 86 H124 M4 102 H124 M46 86 V102 M84 68 V86 M80 102 V120', '#6b3a1c', 3, 0.8) });
    goldig(c, 'M5 64 H123 V76 H5Z'); for (const x of [18, 96]) { goldig(c, `M${x} 72 h14 v48 h-14Z`); punkte(c, [[x + 7, 84], [x + 7, 110]], '#8a4f14', 3); }
    goldig(c, 'M50 66 H78 V88 C78 98 72 102 64 102 C56 102 50 98 50 88Z', { w: 4, s: 4, l: 3 }); flaeche(c, 'M64 76 C70 76 72 83 67 86 L69 94 H59 L61 86 C56 83 58 76 64 76Z', INK);
    funkeln(c, [[106, 34, 10], [34, 40, 8]]);
  } };

  // ---------- Kescher ----------

  const BUEGEL = 'M42 58 C34 40 54 14 84 8 C110 4 124 14 120 32 C114 54 60 78 42 58Z', NETZ = 'M40 52 C42 84 58 119 82 119 C108 119 122 72 121 26 L84 30Z';
  function kescher(c, o) {
    const b = o.buegel || BUEGEL, masche = (col, w) => { for (let i = -6; i < 16; i++) { L(c, `M${i * 13 - 20} 0 Q${i * 13 + 6} 70 ${i * 13 + 46} 130`, col, w); L(c, `M${i * 13 + 60} 0 Q${i * 13 + 30} 70 ${i * 13 - 30} 130`, col, w); } };
    F(c, o.netzform || NETZ, o.netz, { w: 3.8, s: 7, l: 0, tup: 0, in: () => { if (o.netzIn) o.netzIn(); masche(o.masche, o.mw || 3); } });
    F(c, b, mix(o.netz, INK, 0.45), { w: 0, s: 0, l: 0, tup: 0, in: () => masche(mix(o.masche, INK, 0.25), 2.4) });
    o.stiel(); R(c, b, o.rahmen, o.dick || 7.5, 5); if (o.zusatz) o.zusatz();
  }
  D['kescher:keiner'] = { z: c => { gestrichelt(c, 'M8 120 L42 62'); gestrichelt(c, BUEGEL); gestrichelt(c, 'M46 72 C54 100 68 119 84 118 C106 116 118 80 121 46'); } };
  D['kescher:holzkescher'] = { z: c => kescher(c, { netz: '#e6d6ac', masche: '#8f7446', rahmen: '#c0793c', dick: 9, stiel: () => {
    F(c, 'M36 52 L50 66 C40 78 30 94 20 118 C14 126 0 120 3 110 C16 90 28 72 36 52Z', '#b06a34', { s: 4, l: 3.5, in: () => L(c, 'M40 66 C28 82 18 98 10 114', '#6b3a1c', 2.6, 0.7) }); R(c, 'M8 112 C-4 104 0 90 14 96', '#fff0cc', 3.2, 3.6);
  }, zusatz: () => { for (const q of [[33, 70, 0.55], [29, 77, 0.55]]) lage(c, q[0], q[1], q[2], 1, () => R(c, 'M-7 0 H9', '#fff0cc', 4, 3.4)); } }) };
  D['kescher:alukescher'] = { z: c => kescher(c, { netz: '#6fc0c8', masche: '#1f6c7c', rahmen: '#dbe4e8', dick: 7, buegel: 'M40 60 L50 26 L112 6 L122 22 L112 44 L56 68Z', netzform: 'M44 54 L54 108 C58 118 100 120 106 108 L121 24 L84 30Z', stiel: () => {
    R(c, 'M44 62 L26 90', '#dbe4e8', 8, 5); F(c, 'M22 76 L38 86 L18 121 C12 126 -2 118 2 110Z', '#3f4450', { s: 4, l: 3, in: () => { for (let i = 0; i < 5; i++) L(c, `M${20 - i * 5} ${82 + i * 8} l16 10`, '#8f98a8', 2.6); } });
    F(c, 'M24 70 L42 81 L37 90 L19 79Z', '#e0562f', { w: 3.4, s: 2, l: 2 });
  }, zusatz: () => { F(c, 'M34 52 L54 62 L48 73 L29 63Z', '#e0562f', { w: 3.4, s: 2.5, l: 2 }); } }) };
  D['kescher:korallenkescher'] = { z: c => kescher(c, { netz: '#5fd6cc', masche: '#e9fff6', rahmen: '#ff7a4a', dick: 8, stiel: () => {
    R(c, 'M20 92 C10 90 6 84 4 74 M12 89 C14 80 12 76 14 68 M26 100 C34 104 38 110 38 120 M34 106 C42 104 44 106 50 108', '#ff7a4a', 5.500, 4.600);
    R(c, 'M8 120 C14 104 26 90 42 60', '#ff7a4a', 11, 5);
  }, zusatz: () => {
    R(c, 'M58 21 C54 14 48 14 44 8 M52 14 C52 8 54 6 54 2 M44 40 C36 38 32 34 24 34 M34 36 C32 30 30 28 30 22', '#ff7a4a', 5.5, 4.600);
    muschel(c, 43, 60, 0.6, 0.95, '#ffe2c8'); perle(c, 82, 9, 6.5); perle(c, 116, 40, 6.5); perle(c, 84, 56, 6); perle(c, 11, 114, 7);
    lage(c, 108, 9, 0.4, 1, () => F(c, sternPfad(0, 0, 12, 0.5, 5), '#ffc23a', { w: 3.4, s: 2.500, l: 2, tup: 0 }));
  } }) };
  D['kescher:sternenkescher'] = { davor: c => { c.globalAlpha = 0.6; schein(c, 72, 60, 62, '#b9a6ff'); }, z: c => kescher(c, { netz: '#5145b4', masche: '#cdb8ff', mw: 2.2, rahmen: '#ffd766', dick: 7, netzIn: () => { const g = c.createLinearGradient(60, 20, 90, 119); g.addColorStop(0, '#2b2f86'); g.addColorStop(1, '#c065dc'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }, stiel: () => {
    R(c, 'M10 116 L42 62', NACHT, 9, 5); punkte(c, [[16, 106], [23, 94], [31, 82]], '#fff6c8', 2.2); mondschild(c, 12, 112, 12);
  }, zusatz: () => { goldstern(c, 43, 58, 14, 0.2); goldstern(c, 60, 22, 9, 0); goldstern(c, 98, 6, 9, 0.3); goldstern(c, 119, 34, 10, 0); goldstern(c, 80, 84, 11, 0.2); goldstern(c, 100, 72, 7, 0); goldstern(c, 72, 104, 6, 0.4); funkeln(c, [[22, 34, 10], [116, 104, 8]], '#e6dcff'); } }) };
  D['kescher:goldkescher'] = { davor: c => schein(c, 64, 62, 64, '#ffe27a'), z: c => kescher(c, { netz: '#fff0b8', masche: '#d08a18', mw: 3.2, rahmen: '#ffcb33', dick: 10, stiel: () => {
    R(c, 'M12 114 L42 62', '#9a1f3c', 11, 5); for (const q of [[18, 104], [25, 92], [32, 80]]) lage(c, q[0], q[1], 0.52, 1, () => R(c, 'M-6 0 H6', '#ffd24a', 4, 3)); goldig(c, oval(11, 114, 10)); edelstein(c, 11, 114, 7, 0.2, rubin);
  }, zusatz: () => {
    for (const q of [[66, 14], [104, 7], [119, 33], [84, 57]]) edelstein(c, q[0], q[1], 7, 0.3, rubin);
    lage(c, 42, 62, -0.55, 0.92, () => { goldig(c, 'M-17 6 L-22 -18 L-9 -8 L0 -26 L9 -8 L22 -18 L17 6Z', { s: 4, l: 3 }); for (const q of [[-22, -19], [0, -27], [22, -19]]) knopf(c, q[0], q[1], 4.4, '#fff0a8'); goldig(c, 'M-19 2 H19 V13 H-19Z'); edelstein(c, 0, -3, 5.5, 0, rubin); });
    funkeln(c, [[20, 30, 13], [112, 100, 12], [72, 112, 7]]);
  } }) };

  // ---------- Kundschaft ----------

  const SCHULTERN = 'M4 125 C4 102 24 94 48 90 H80 C104 94 124 102 124 125Z';
  const aufKopf = (c, id, y, sx, sy, w) => { c.save(); c.translate(64, y); c.rotate(w || 0); c.scale(sx, sy); c.translate(-64, -84); D[id].z(c); c.restore(); }; // Hutrand (y 84 im Hutbild) auf Höhe y
  function gesicht(c, o) {
    const y = o.y || 66, rx = o.rx || 29, ry = o.ry || 31, h = o.haut, rot = mix(h, '#d2492c', 0.45);
    F(c, `M52 ${y + 16} H76 V98 C70 106 58 106 52 98Z`, mix(h, '#8a3a20', 0.2), { w: 3.4, s: 0, l: 0 });
    beide(c, () => F(c, oval(64 - rx, y + 3, 7, 9), rot, { w: 3.6, s: 2, l: 1.5 }));
    F(c, oval(64, y, rx, ry), h, { s: 6, l: 3.5, tup: 0.08, in: () => beide(c, () => flaeche(c, oval(64 - rx * 0.62, y + 11, 8.5, 6.5), '#e2583a', 0.42)) });
    if (o.bart) o.bart(y);
    beide(c, () => { flaeche(c, oval(52, y + 1, 4.2, 5.6), '#2a1b17'); });
    for (const x of [50.6, 74.6]) flaeche(c, oval(x, y - 1.4, 1.7, 2), '#fff6e2');
    L(c, o.brauen || `M46 ${y - 11} Q52 ${y - 15} 58 ${y - 11} M70 ${y - 11} Q76 ${y - 15} 82 ${y - 11}`, o.braue, o.bw || 4.2);
    if (o.mund !== 0) L(c, o.mund || `M55 ${y + 18} Q64 ${y + 26} 73 ${y + 18}`, '#7a2a20', 3.4);
    F(c, oval(64, y + 8, o.nase || 5.5, (o.nase || 5.5) * 0.85), mix(h, '#d2492c', 0.36), { w: 2.6, s: 1.5, l: 1.5, tup: 0 });
  }

  D['kunde:hilde'] = { z: c => {
    const g = '#c9c4c2';
    F(c, oval(100, 74, 15), g, { s: 4, l: 3, in: () => { L(c, 'M92 66 C104 62 112 74 102 82 C94 84 92 74 100 74', '#857c80', 2.6); } });
    F(c, SCHULTERN, '#4a918b', { s: 6, l: 4, in: () => { maschen(c, '#4a918b', 88, 128); norweger(c, 113); } });
    F(c, 'M32 66 C28 34 100 34 96 66 C98 84 90 90 86 82 L84 54 H44 L42 82 C38 90 30 84 32 66Z', g, { s: 4, l: 3 });
    gesicht(c, { haut: '#f3cba8', braue: '#a39c9c', rx: 27 });
    beide(c, () => { F(c, 'M36 72 C32 56 42 44 64 44 C58 54 48 58 36 72Z', '#d8d3d0', { w: 3.4, s: 3, l: 2, in: () => L(c, 'M38 64 C44 54 52 50 60 47', '#8f868a', 2.2) }); L(c, 'M42 70 l-4 2 M43 74 l-4 3', '#b57858', 1.8); });
    F(c, 'M44 94 C54 104 74 104 84 94 L86 104 C74 114 54 114 42 104Z', '#2f6462', { w: 3.6, s: 3, l: 2, in: () => rippe(c, '#2f6462', 46, 86, 92, 114, 7) });
    aufKopf(c, 'hut:strohhut', 36, 0.92, 0.6, -0.06);
  } };

  D['kunde:bruno'] = { z: c => {
    const r = '#cf4a34';
    F(c, 'M-2 125 C-2 98 20 90 46 88 H82 C108 90 130 98 130 125Z', r, { s: 6, l: 4, in: () => karo(c, r) });
    gesicht(c, { haut: '#eeb48a', braue: '#5f3822', y: 68, rx: 35, ry: 31, nase: 7.5, bw: 5.5, mund: 'M56 91 Q64 96 72 91', bart: () => { beide(c, () => F(c, 'M28 58 C28 52 32 48 36 48 L37 70 L30 76Z', '#7a4a2c', { w: 3.2, s: 2, l: 1.5 })); } });
    beide(c, () => F(c, 'M65 80 C56 76 46 78 40 88 C36 92 32 90 30 86 C28 100 52 102 65 90Z', '#7a4a2c', { w: 3.6, s: 3, l: 2.5, in: () => L(c, 'M60 84 C52 82 46 86 40 93', '#4a2a1a', 2.2) })); F(c, oval(64, 77, 7.500, 6.2), '#e2885e', { w: 2.8, s: 2, l: 2, tup: 0 });
    beide(c, () => F(c, 'M46 90 L64 104 L52 118 L36 100Z', '#e0604a', { w: 3.6, s: 2, l: 2 }));
    aufKopf(c, 'hut:kochmuetze', 34, 0.86, 0.5, 0.05);
  } };

  D['kunde:jansen'] = { z: c => {
    F(c, SCHULTERN, '#35528c', { s: 6, l: 4 }); beide(c, () => { knopf(c, 30, 112, 5); L(c, 'M36 95 L46 124', INK, 3); goldig(c, 'M4 110 C6 100 16 96 26 95 L28 102 C18 104 10 108 6 114Z', { w: 3 }); });
    const w = '#fbf6ec';
    gesicht(c, { haut: '#e8a97c', braue: '#f4eee4', bw: 6, y: 62, rx: 29, nase: 7, mund: 0, bart: () => {
      F(c, flaum([[34, 58], [40, 72], [64, 76], [88, 72], [94, 58], [98, 82], [86, 106], [64, 118], [42, 106], [30, 82]], 5, 13), w, { s: 6, l: 0, dunkel: '#9a8fa0', in: () => { for (const d of ['M46 84 C46 94 50 102 56 108', 'M64 92 V114', 'M82 84 C82 94 78 102 72 108', 'M38 78 C38 86 40 92 44 98', 'M90 78 C90 86 88 92 84 98']) L(c, d, '#b3a8b4', 2.8); } }); } });
    F(c, 'M56 85 C60 82 68 82 72 85 C70 92 58 92 56 85Z', '#8a3428', { w: 2.6, s: 0, l: 0 });
    beide(c, () => F(c, 'M65 74 C56 70 44 74 38 86 C50 90 60 88 65 82Z', '#ffffff', { w: 3.2, s: 3, l: 0, dunkel: '#9a8fa0' })); F(c, oval(64, 71, 7, 6), '#d97a54', { w: 2.6, s: 2, l: 2, tup: 0 });
    beide(c, () => { L(c, 'M45 50 Q51 46 58 50', INK, 9); L(c, 'M45 50 Q51 46 58 50', '#fbf6ec', 5); });
    aufKopf(c, 'hut:kapitaensmuetze', 34, 0.8, 0.56, -0.04);
  } };

  D['kunde:amira'] = { z: c => {
    const o = '#f28a2e', h = '#4a3230', locke = (x, y, r) => F(c, oval(x, y, r), h, { w: 3.4, s: 4, l: 2.5, in: () => L(c, `M${x - r * 0.4} ${y + r * 0.2} C${x - r * 0.4} ${y - r * 0.6} ${x + r * 0.5} ${y - r * 0.5} ${x + r * 0.3} ${y + r * 0.2}`, '#8a6258', 2.6, 0.9) });
    for (const q of [[30, 82, 13], [98, 82, 13], [24, 64, 14], [104, 64, 14], [26, 44, 14], [102, 44, 14], [36, 27, 14], [92, 27, 14], [52, 17, 14], [76, 17, 14]]) locke(...q);
    F(c, oval(64, 46, 36, 30), h, { w: 0, s: 0, l: 0 });
    F(c, 'M2 125 C0 108 8 100 26 97 H102 C120 100 128 108 126 125Z', o, { s: 6, l: 5, in: () => { L(c, 'M30 98 C24 108 24 118 26 128 M98 98 C104 108 104 118 102 128', '#b0531a', 3.4); L(c, 'M-2 113 C10 109 18 110 26 113 M102 113 C110 110 118 109 130 113', '#b0531a', 3); } });
    gesicht(c, { haut: '#b87a4c', braue: '#35211e', y: 64, rx: 28 });
    for (const q of [[42, 38, 10], [56, 33, 11], [71, 33, 11], [85, 39, 10]]) locke(...q);
    beide(c, () => goldig(c, oval(33, 82, 4.500), { w: 2.8, s: 1, l: 1 }));
    F(c, 'M38 92 C52 102 76 102 90 92 L94 110 C78 118 50 118 34 110Z', '#ffa54a', { s: 4, l: 4 }); L(c, 'M64 100 V126', INK, 7); L(c, 'M64 100 V126', '#d9e4e6', 3);
    lage(c, 107, 92, 0.2, 1, () => { R(c, 'M0 34 V-20', '#c98a4e', 7.500, 5); F(c, oval(0, -34, 13, 17), '#dca05e', { s: 4, l: 3, in: () => flaeche(c, oval(1, -33, 8, 11), '#a86a34') }); F(c, 'M-11 4 C-12 -4 10 -6 12 2 L12 18 C8 24 -8 24 -11 18Z', '#b87a4c', { w: 3.6, s: 3, l: 2, in: () => L(c, 'M-12 4 H4 M-12 11 H4', '#7a4a2c', 2.4) }); });
  } };

  D['kunde:linde'] = { z: c => {
    const g = '#728a50', h = '#a8623a';
    F(c, 'M32 48 C26 66 26 86 34 96 H94 C102 86 102 66 96 48Z', h, { s: 5, l: 3, in: () => L(c, 'M34 60 C32 76 34 86 38 94 M94 60 C96 76 94 86 90 94', '#6b3a20', 2.6) });
    F(c, SCHULTERN, g, { s: 6, l: 4 }); L(c, 'M64 104 V126', '#45563a', 3.4);
    gesicht(c, { haut: '#f0c096', braue: '#7a4426', rx: 27, y: 67 });
    F(c, 'M44 93 C54 102 74 102 84 93 L82 106 C72 112 56 112 46 106Z', '#e8792e', { w: 3.4, s: 3, l: 2 }); beide(c, () => F(c, 'M44 88 L52 104 L42 118 L28 97Z', '#45563a', { w: 3.6, s: 2, l: 2 }));
    beide(c, () => { F(c, 'M36 52 C42 46 54 46 62 48 C52 54 42 60 38 72 C34 66 34 58 36 52Z', h, { w: 3.2, s: 2, l: 2 }); });
    beide(c, () => { L(c, oval(50.5, 68, 11.5), INK, 7); L(c, oval(50.5, 68, 11.5), '#e6b23c', 3); }); L(c, 'M61 66 Q64 63 67 66', INK, 5); L(c, 'M44 63 l5 -4 M71 63 l5 -4', '#ffffff', 3, 0.9);
    aufKopf(c, 'hut:tropenhelm', 40, 0.84, 0.6, 0);
  } };

  D['kunde:graf'] = { z: c => {
    F(c, SCHULTERN, SAMT, { s: 6, l: 4, in: () => L(c, 'M22 100 C18 110 18 118 20 128 M106 100 C110 110 110 118 108 128', '#7a1228', 3.4, 0.8) });
    beide(c, () => F(c, 'M36 58 C34 50 38 44 44 42 L44 74 L36 76Z', '#4d4048', { w: 3.2, s: 2, l: 2 }));
    gesicht(c, { haut: '#f3d0b0', braue: '#4d4048', rx: 25, ry: 32, y: 66, nase: 5, bw: 3.8, brauen: 'M45 57 L57 53 M70 50 Q77 46 84 51', mund: 'M58 90 Q65 93 71 88' });
    beide(c, () => F(c, 'M37 54 C36 48 40 44 46 42 L43 68 L37 72Z', '#4d4048', { w: 3, s: 1.5, l: 1.5 }));
    const b = 'M64 81 C56 78 50 84 44 84 C38 84 36 78 40 75 M64 81 C72 78 78 84 84 84 C90 84 92 78 88 75'; L(c, b, INK, 8); L(c, b, '#5f4e58', 3.6);
    L(c, 'M86 70 C94 80 92 96 84 110', INK, 5); L(c, 'M86 70 C94 80 92 96 84 110', '#ffd24a', 2.4); L(c, oval(76, 67, 10.5), INK, 7.5); L(c, oval(76, 67, 10.5), '#ffd24a', 3.6); L(c, 'M70 62 l4 -3', '#ffffff', 3);
    beide(c, () => F(c, 'M46 90 L58 102 L46 126 H22 C28 112 34 100 46 90Z', '#e04a5c', { w: 3.6, s: 3, l: 2.5, in: () => L(c, 'M46 88 L58 102 L45 128', '#ffd24a', 6) }));
    F(c, 'M50 96 C56 92 72 92 78 96 L74 104 L80 120 H48 L54 104Z', '#fffaf0', { w: 3.4, s: 4, l: 0, dunkel: WEISS.dunkel, in: () => L(c, 'M58 106 L55 122 M64 106 V122 M70 106 L73 122', '#a79cae', 2.4) }); edelstein(c, 64, 101, 6.5, 0, '#2f8cf0');
    aufKopf(c, 'hut:zylinder', 36, 0.78, 0.46, 0.05);
  } };

  // ---------- Aufträge und Belohnung ----------

  D['ui:auftrag'] = { z: c => {
    lage(c, 64, 68, -0.06, 1, () => {
      F(c, 'M-44 -46 L-20 -49 L4 -46 L26 -49 L45 -46 L47 -14 L44 10 L47 34 L45 52 C32 56 22 50 8 54 C-8 58 -22 51 -46 54 L-44 30 L-48 6 L-45 -20Z', '#f8e3b0', { s: 7, l: 5, in: () => { flaeche(c, 'M-52 38 C-20 30 20 44 52 34 V60 H-52Z', '#e6c484', 0.7); } });
      lage(c, 0, -12, -0.12, 0.72, () => bratfisch(c, '#f0743a', { w: 5.5 }));
      for (const y of [18, 36]) { F(c, `M-34 ${y - 6} h11 v11 h-11Z`, '#fffaf0', { w: 3.2, s: 0, l: 0, tup: 0 }); L(c, `M-14 ${y} H${y < 20 ? 32 : 20}`, '#8a5a34', 5.5); } L(c, 'M-34 17 l5 6 l9 -13', '#4f9a3a', 5);
    });
    lage(c, 66, 20, 0.12, 1, () => { F(c, 'M-3 6 H3 L1 20 H-1Z', '#c3cacd', { w: 2.6, s: 1, l: 0 }); F(c, oval(0, 0, 13, 12), '#e0402e', { s: 5, l: 3 }); flaeche(c, oval(-4, -4, 3.6, 2.8), '#ffd8c8'); });
  } };
  D['ui:stern0'] = { z: c => { const p = P('M64 9 L79 45 L118 49 L89 75 L98 114 L64 94 L30 114 L39 75 L10 49 L49 45Z'); L(c, p, INK, 11); flaeche(c, p, '#5c4636'); L(c, p, '#d0ae82', 5); } };
  D['ui:geschenk'] = { z: c => {
    F(c, 'M16 60 H112 V110 C112 116 108 119 102 119 H26 C20 119 16 116 16 110Z', '#3f9c98', { s: 8, l: 4, in: () => punkte(c, [[28, 76], [44, 92], [28, 106], [86, 76], [102, 92], [86, 106]], '#a6e0d4', 4) });
    F(c, 'M8 44 H120 V66 H8Z', '#55b5ae', { s: 5, l: 4 });
    F(c, 'M54 44 H74 V119 H54Z', '#e0402e', { w: 3.6, s: 4, l: 3 });
    beide(c, () => { F(c, 'M62 42 C48 48 44 56 34 62 L30 50 L22 50 C34 42 46 36 62 34Z', '#c22f24', { w: 3.4, s: 3, l: 2 }); F(c, 'M62 38 C52 10 24 2 20 18 C16 34 40 42 62 38Z', '#ee5a42', { s: 5, l: 4, in: () => F(c, 'M58 36 C50 22 36 14 32 21 C30 30 46 36 58 36Z', '#a8281f', { w: 3, s: 0, l: 0 }) }); });
    F(c, 'M54 28 C58 25 70 25 74 28 C77 34 77 40 74 46 C70 49 58 49 54 46 C51 40 51 34 54 28Z', '#ff7a5c', { w: 3.8, s: 3, l: 3 });
  } };
  D['ui:geldtopf'] = { z: c => {
    const stapel = (x, y, n) => { for (let i = 0; i < n; i++) F(c, `M${x - 21} ${y - i * 12} C${x - 21} ${y - i * 12 - 12} ${x + 21} ${y - i * 12 - 12} ${x + 21} ${y - i * 12} V${y - i * 12 + 9} C${x + 21} ${y - i * 12 + 21} ${x - 21} ${y - i * 12 + 21} ${x - 21} ${y - i * 12 + 9}Z`, '#e8a828', { w: 3.6, s: 3, l: 2, dunkel: '#a8641a', in: () => rippe(c, '#e8a828', x - 14, x + 20, y - i * 12 + 6, y - i * 12 + 20, 7) });
      const t = y - (n - 1) * 12; F(c, oval(x, t, 21, 9), '#ffd24a', { w: 3.4, s: 2, l: 2 }); L(c, oval(x, t, 12, 4.4), '#b8741e', 2.4); };
    stapel(28, 56, 1); stapel(60, 78, 4); stapel(27, 98, 4); stapel(68, 105, 3);
    F(c, 'M100 6 L124 38 H111 V84 C111 90 89 90 89 84 V38 H76Z', '#6cc040', { s: 6, l: 5, w: 4.6 });
  } };
  // ---------- Spielautomat ----------
  // Sechs Walzenbilder mit deutlich verschiedener Grundfarbe und Form: grün, rosa, blau, orangerot, violett, gold

  D['slot:stiefel'] = { z: c => lage(c, 62, 62, -0.1, 1.04, () => {
    F(c, 'M-34 -50 C-22 -46 -2 -46 12 -50 C11 -30 9 -12 13 2 C18 14 46 10 53 32 C55 38 55 44 54 48 H-36 C-40 26 -32 6 -34 -50Z', '#6f9a3a', { s: 9, l: 6, w: 5, in: () => { L(c, 'M-24 -34 C-22 -14 -23 0 -26 16', '#e2f0a8', 7, 0.9); L(c, 'M22 18 C32 18 40 22 44 30', '#e2f0a8', 5.5, 0.85); L(c, 'M-34 22 C-18 28 0 24 11 12 M-32 32 C-16 36 2 32 14 22', '#3a5a26', 3.4, 0.6); } });
    F(c, 'M-38 -54 C-22 -48 0 -48 16 -54 L15 -37 C0 -32 -22 -32 -36 -37Z', '#e8d08a', { s: 4, l: 3, w: 4.4 });
    F(c, 'M-42 44 H56 C59 50 58 57 54 59 H16 L12 54 H-6 L-10 59 H-38 C-43 57 -44 50 -42 44Z', '#5a4636', { s: 3, l: 2, w: 4.6 });
    lage(c, -8, -8, 0.16, 1, () => { F(c, 'M-12 -11 H12 V11 H-12Z', '#e0562f', { w: 3.6, s: 3, l: 2 }); for (const q of [[-12, -5, -18, -6], [-12, 5, -18, 5], [12, -5, 18, -6], [12, 5, 18, 5]]) L(c, `M${q[0] * 0.7} ${q[1]} L${q[2]} ${q[3]}`, '#fff3cf', 3.2); });
    F(c, 'M36 34 C42 30 50 32 54 38 L48 46 L42 40 L36 46 C33 42 33 37 36 34Z', '#3b2a22', { w: 2, s: 0, l: 0, tup: 0 }); // offene Kappe
  }) };

  D['slot:wurm'] = { z: c => {
    const d = 'M20 100 C40 120 58 104 52 84 C46 62 62 50 78 62 C98 76 114 58 104 40 C98 30 88 26 80 30';
    L(c, d, INK, 34); L(c, d, '#f0808c', 26);
    c.save(); c.lineCap = 'butt'; c.setLineDash([4, 11]); L(c, d, '#c04a64', 26, 0.55); c.restore();
    c.save(); c.translate(-4, -5); L(c, d, '#ffd2cc', 6, 0.85); c.restore();
    F(c, 'M42 96 C42 82 50 74 60 76 C66 84 66 96 58 106 C50 106 44 102 42 96Z', '#d85a72', { w: 0, s: 3, l: 3, tup: 0 });
    F(c, oval(70, 32, 23, 21), '#f58c96', { w: 4.6, s: 5, l: 4 });
    for (const x of [59, 77]) { flaeche(c, oval(x, 27, 7.6, 8.6), INK); flaeche(c, oval(x, 27, 5.6, 6.6), '#ffffff'); flaeche(c, oval(x - 1, 29, 3.2), INK); }
    L(c, 'M57 41 Q67 50 80 41', INK, 4);
  } };

  D['slot:forelle'] = { z: c => {
    c.save(); c.translate(128, 0); c.scale(-1, 1);
    lage(c, 62, 60, 0.08, 0.84, () => fischForm(c, Object.assign({}, ART.regenbogen, { ht: 32, hb: 31, pd: 12, tw: 30, band: 14, marken: (k, p) => punkte(k, [[30, -19], [16, -23], [3, -17], [-12, -20], [-27, -13], [-40, -9]], p.punkt, 4) }), { ruecken: '#1f62b8', seite: '#4aa8ee', bauch: '#eaf8ff', band: '#ff86a8', flosse: '#2f7fd6', punkt: '#123a78' }));
    c.restore();
    for (const q of [[22, 100, 6], [36, 111, 4.5], [14, 86, 4]]) { L(c, oval(q[0], q[1], q[2]), INK, 6.5); flaeche(c, oval(q[0], q[1], q[2]), '#c8efff'); }
  } };

  D['slot:lachs'] = { z: c => {
    F(c, 'M8 104 C14 88 22 98 26 84 C34 92 38 90 44 78 C50 92 60 90 66 86 C68 96 78 92 86 102 C90 112 80 120 46 120 C16 120 6 114 8 104Z', '#6cc4e8', { s: 6, l: 5, w: 4.6 });
    lage(c, 68, 55, -0.98, 0.9, () => fischForm(c, Object.assign({}, ART.rotlachs, { band: 0 }), { ruecken: '#c22a14', seite: '#f0562a', bauch: '#ffc08a', flosse: '#a81f12', glanz: '#ffa070', linie: '#a01c10' }));
    F(c, 'M12 108 C24 98 32 112 44 102 C56 94 64 110 82 104 C86 114 76 120 46 120 C18 120 10 116 12 108Z', '#d2f2fb', { s: 4, l: 0, w: 3.8 });
    for (const q of [[16, 72, 5], [96, 88, 5.5], [106, 72, 4]]) { L(c, oval(q[0], q[1], q[2]), INK, 6.5); flaeche(c, oval(q[0], q[1], q[2]), '#a8e2f5'); }
  } };

  D['slot:stern'] = { z: c => {
    const p = P('M64 8 C70 8 76 36 82 42 C90 48 118 46 120 52 C122 58 98 74 95 82 C92 92 104 114 98 118 C92 122 74 104 64 104 C54 104 36 122 30 118 C24 114 36 92 33 82 C30 74 6 58 8 52 C10 46 38 48 46 42 C52 36 58 8 64 8Z');
    F(c, p, '#a45cf0', { s: 9, l: 6, w: 5, tup: 0.08, dunkel: '#4a1fa0', in: () => {
      const g = c.createLinearGradient(20, 14, 104, 116); ['#46e0e8', '#8f7cf8', '#c44cf0', '#ff6ac0'].forEach((f, i) => g.addColorStop(i / 3, f)); c.fillStyle = g; c.fillRect(0, 0, 128, 128);
      L(c, 'M10 74 L82 2 M44 128 L128 44', '#ffffff', 8, 0.35); L(c, 'M26 78 L88 16', '#ffffff', 3, 0.5); } });
    for (const x of [53, 75]) { flaeche(c, oval(x, 64, 5, 7.5), INK); flaeche(c, oval(x - 1.4, 61, 2), '#ffffff'); }
    L(c, 'M56 78 Q64 86 72 78', INK, 4);
    funkeln(c, [[104, 24, 17], [22, 26, 12], [112, 98, 11]], '#fff27a');
  } };

  D['slot:krone'] = { z: c => {
    F(c, 'M24 88 C22 58 42 50 64 50 C86 50 106 58 104 88Z', '#c4203c', { s: 6, l: 0, w: 4 });
    goldig(c, 'M16 98 L3 38 L30 62 L44 32 L64 58 L84 32 L98 62 L125 38 L112 98Z', { w: 5, s: 8, l: 6 });
    for (const q of [[5, 35, 8], [44, 27, 8], [84, 27, 8], [123, 35, 8]]) knopf(c, q[0], q[1], q[2], '#fff0a8');
    goldig(c, 'M12 92 C40 102 88 102 116 92 L114 116 C86 126 42 126 14 116Z', { w: 5, s: 6, l: 5 });
    edelstein(c, 64, 110, 10, 0, '#e0243f'); edelstein(c, 34, 107, 7, 0, '#2f8cf0'); edelstein(c, 94, 107, 7, 0, '#2f8cf0');
    lage(c, 65, 78, -0.12, 0.62, () => bratfisch(c, '#f0562a', { w: 7 }));
  } };

  D['ui:automat'] = { z: c => {
    R(c, 'M100 84 H114 V46', '#d9b45c', 6, 5); F(c, oval(114, 38, 11), '#e0402e', { s: 4, l: 3 });
    F(c, 'M14 46 H98 V116 H14Z', '#a9683a', { s: 8, l: 4 });
    F(c, 'M8 48 C8 -2 104 -2 104 48Z', '#c8432f', { s: 5, l: 5 }); lage(c, 58, 30, 0, 0.6, () => bratfisch(c, '#ffd24a', { w: 7 }));
    F(c, 'M16 48 H96 V84 H16Z', '#edc052', { s: 3, l: 3 });
    for (const [x, col] of [[22, '#e0402e'], [47, '#2f8cf0'], [72, '#7fae4a']]) { F(c, `M${x} 53 h18 v26 h-18Z`, '#fff8e4', { w: 3.4, s: 3, l: 0 }); F(c, oval(x + 9, 66, 5.4), col, { w: 2.6, s: 1.5, l: 1 }); }
    F(c, 'M28 94 H84 V106 C84 112 28 112 28 106Z', '#4a3428', { w: 3.6, s: 0, l: 0 }); for (const x of [42, 56, 70]) muenze(c, x, 104, 8);
    F(c, 'M8 114 H104 V122 H8Z', '#6b4630', { s: 2, l: 2 });
  } };

  D['ui:hebel'] = { z: c => {
    F(c, 'M22 92 H90 V118 H22Z', '#a9683a', { s: 6, l: 4 });
    F(c, 'M30 94 C30 66 82 66 82 94Z', '#edc052', { s: 6, l: 4 });
    R(c, 'M56 86 L78 40', '#d3dadd', 10, 7);
    F(c, oval(83, 28, 21), '#e0402e', { s: 8, l: 5, w: 5 }); flaeche(c, oval(76, 20, 6, 4.4, -0.6), '#ffe0d4');
    F(c, oval(56, 88, 8), '#fff0a8', { w: 3.6, s: 3, l: 1 });
    R(c, 'M104 56 C114 70 114 84 108 96', '#fff3d8', 5, 5); F(c, 'M94 92 L120 98 L102 116Z', '#fff3d8', { w: 4, s: 2, l: 0 });
  } };

  // ---------- Wetter und Ton ----------

  const WOLKE = 'M30 96 C10 96 4 74 20 64 C16 44 40 34 52 44 C60 22 98 26 98 52 C120 52 124 90 100 96Z';
  const wolke = (c, y, s, col, o) => lage(c, 64 - 64 * s, y, 0, s, () => F(c, WOLKE, col, Object.assign({ s: 10, l: 6, w: 5 }, o)));

  D['ui:sonne'] = { z: c => {
    const p = new Path2D(); for (let i = 0; i < 12; i++) { const a = i * TAU / 12, w = 0.2, r = i % 2 ? 50 : 60, X = (q, d) => 64 + Math.cos(q) * d, Y = (q, d) => 64 + Math.sin(q) * d; p.moveTo(X(a - w, 34), Y(a - w, 34)); p.lineTo(X(a, r), Y(a, r)); p.lineTo(X(a + w, 34), Y(a + w, 34)); p.closePath(); }
    F(c, p, '#ff9a2e', { s: 3, l: 2, w: 5 }); F(c, oval(64, 64, 34), '#ffd23e', { s: 9, l: 6, w: 5 });
    L(c, 'M44 56 C48 46 56 42 64 41', '#fffbe0', 6, 0.9);
  } };
  D['ui:mond'] = { z: c => {
    F(c, 'M74 10 C30 12 8 48 20 82 C32 116 76 126 104 98 C74 100 50 84 50 54 C50 34 60 18 74 10Z', '#c9d4ff', { s: 10, l: 6, w: 5, dunkel: '#5a62b0' }); flaeche(c, oval(34, 62, 6), '#94a2e0', 0.8); flaeche(c, oval(50, 94, 7), '#94a2e0', 0.8); flaeche(c, oval(31, 80, 3.6), '#94a2e0', 0.8);
    goldstern(c, 92, 40, 19, 0.15); goldstern(c, 82, 74, 10, -0.2);
  } };
  D['ui:wolke'] = { z: c => wolke(c, -1, 1, '#f4f8fa', { dunkel: '#7f9cb8' }) };
  D['ui:regen'] = { z: c => {
    for (const q of [[34, 92], [62, 100], [90, 92]]) F(c, `M${q[0] + 5} ${q[1] - 14} C${q[0] + 9} ${q[1] + 2} ${q[0] + 9} ${q[1] + 18} ${q[0] - 3} ${q[1] + 19} C${q[0] - 14} ${q[1] + 18} ${q[0] - 11} ${q[1] + 3} ${q[0] + 5} ${q[1] - 14}Z`, '#3f9cf0', { s: 4, l: 3, w: 4.4 });
    wolke(c, -20, 0.98, '#9fb6c8', { dunkel: '#4a647e' });
  } };
  D['ui:gewitter'] = { z: c => { wolke(c, -20, 0.98, '#6a5f92', { dunkel: '#2c2450' }); F(c, 'M70 56 L38 92 L58 94 L46 124 L88 82 L67 80 L84 56Z', '#ffd93a', { s: 5, l: 4, w: 5 }); } };
  D['ui:nebel'] = { z: c => { wolke(c, -26, 0.8, '#dfe6e6', { dunkel: '#8fa2a6' }); for (const [d, f] of [['M14 78 C34 70 50 86 72 78 C88 72 100 78 112 76', '#c3d2d4'], ['M26 97 C46 89 62 105 84 97 C96 92 106 96 118 95', '#a5b9be'], ['M10 116 C30 108 46 122 68 115 C80 111 88 114 98 114', '#c3d2d4']]) R(c, d, f, 11, 7.5); } };
  D['ui:wind'] = { z: c => { for (const [d, f] of [['M10 48 H72 C98 48 98 14 74 16 C62 17 58 28 66 34', '#8fe0d8'], ['M22 68 H96 C122 68 122 36 102 38 C94 39 90 46 95 52', '#5cc4c0'], ['M8 88 H64 C88 88 88 120 66 118 C56 117 53 108 59 102', '#8fe0d8']]) R(c, d, f, 9, 8); } };

  const lautsprecher = (c, col, trichter) => { F(c, 'M8 46 H36 V84 H8Z', col, { s: 6, l: 4, w: 5 }); F(c, 'M32 46 L66 16 C72 40 72 90 66 114 L32 84Z', trichter, { s: 7, l: 5, w: 5 }); };
  D['ui:ton'] = { z: c => { lautsprecher(c, '#c98a45', '#f0c04e'); for (const d of ['M82 46 C91 57 91 73 82 84', 'M96 28 C116 48 116 82 96 102']) R(c, d, '#5cc4c0', 8, 7.5); } };
  D['ui:tonaus'] = { z: c => { lautsprecher(c, '#7d6a5c', '#a89a8c'); L(c, 'M84 48 L116 82 M116 48 L84 82', INK, 21); L(c, 'M84 48 L116 82 M116 48 L84 82', '#e0402e', 11); } };
  // ---------- Hütte und Ausbauten ----------

  const HOLZ = '#c98f52', HOLZD = '#94603a', STAMM = '#dba35c', EISEN = '#5c5a5e', STEIN = '#b3a896', ZIEGEL = '#b5532d', BLAUGRUEN = '#4f9a90';
  const eck = (x, y, w, h) => `M${x} ${y} h${w} v${h} h${-w}Z`;
  const brett = (c, x, y, w, h, col, o) => F(c, eck(x, y, w, h), col || HOLZ, Object.assign({ w: 3.4, s: 3, l: 2.5 }, o));
  // Mauerwerk: Fugen in versetzten Reihen
  function fugen(c, x0, y0, x1, y1, h, b, col) { for (let y = y0, r = 0; y < y1; y += h, r++) { L(c, `M${x0} ${y} H${x1}`, col, 2.2, 0.75); for (let x = x0 + (r % 2 ? b / 2 : 0); x < x1; x += b) L(c, `M${x} ${y} v${h}`, col, 2.2, 0.75); } }
  // Schindeldach in einer beliebigen Form
  function schindeln(c, d, col, o) {
    F(c, d, col, Object.assign({ s: 5, l: 4, w: 4, tup: 0.1 }, o, { in: () => {
      const ton = [mix(col, '#e8a04a', 0.35), mix(col, DUNKEL, 0.3), mix(col, '#e2683a', 0.4)];
      for (let y = -8, r = 0; y < 128; y += 9, r++) for (let x = r % 2 ? -6 : 0; x < 130; x += 12) { if (zufall() < 0.55) flaeche(c, eck(x, y, 12, 9), ton[Math.floor(zufall() * 3)], 0.6); L(c, `M${x} ${y} v9 h12`, mix(col, INK, 0.6), 2, 0.7); }
      if (o && o.dazu) o.dazu();
    } }));
  }
  // Fisch zum Aufhängen, Maul oben am Haken
  function haengefisch(c, x, y, s, col, streifen) { L(c, `M${x} ${y - 9} V${y + 4}`, INK, 2.6); lage(c, x, y + 46 * s, -Math.PI / 2, s, () => bratfisch(c, col, { w: 3.2 / s, in: () => { if (streifen) for (const q of [-18, 0, 18]) L(c, `M${q} -22 V22`, mix(col, INK, 0.4), 4, 0.6); } })); }
  const rauch = (c, liste, col) => { for (const [x, y, h, w] of liste) { const d = `M${x} ${y} c${-h * 0.4} ${-h * 0.35} ${h * 0.4} ${-h * 0.6} 0 ${-h}`; L(c, d, INK, (w || 6) + 5); L(c, d, col || '#efe6d6', w || 6); } };
  const ofenglut = (c, x, y, b) => { F(c, `M${x - b} ${y} C${x - b} ${y - 9} ${x - b * 0.7} ${y - 12} ${x - b * 0.55} ${y - 17} C${x - b * 0.3} ${y - 12} ${x - b * 0.2} ${y - 14} ${x} ${y - 24} C${x + b * 0.15} ${y - 14} ${x + b * 0.4} ${y - 12} ${x + b * 0.6} ${y - 18} C${x + b * 0.7} ${y - 10} ${x + b} ${y - 8} ${x + b} ${y}Z`, '#ee6426', { w: 2.6, s: 0, l: 2 }); flaeche(c, `M${x - b * 0.6} ${y} C${x - b * 0.5} ${y - 7} ${x - 3} ${y - 6} ${x} ${y - 14} C${x + 3} ${y - 6} ${x + b * 0.5} ${y - 7} ${x + b * 0.6} ${y}Z`, '#ffd24a'); };
  // Räucherschrank mit offener Front
  function kammer(c, x, y, b, h, fische) {
    F(c, eck(x, y, b, h), '#a8653a', { s: 6, l: 4, w: 4.4, in: () => { for (let q = x + 9; q < x + b; q += 11) L(c, `M${q} ${y} v${h}`, '#6b3a1c', 2.2, 0.6); } });
    F(c, eck(x + 7, y + 8, b - 14, h - 16), '#4a2a22', { s: 0, l: 0, w: 3.4, tup: 0, in: () => { const g = c.createLinearGradient(0, y + h - 8, 0, y + h * 0.35); g.addColorStop(0, '#ff8a2e'); g.addColorStop(0.5, '#a8431f88'); g.addColorStop(1, '#4a2a2200'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); } });
    ofenglut(c, x + b / 2, y + h - 9, b / 2 - 12);
    L(c, `M${x + 7} ${y + 16} H${x + b - 7}`, INK, 6); L(c, `M${x + 7} ${y + 16} H${x + b - 7}`, '#c3cacd', 2.6);
    for (const [fx, col] of fische) haengefisch(c, fx, y + 20, (h - 34) / 104, col, 1);
  }

  D['bau:ofen'] = { z: c => {
    rauch(c, [[67, 10, 26, 8]]);
    F(c, 'M56 12 H76 V34 H56Z', EISEN, { s: 4, l: 3 }); F(c, 'M51 8 H81 V17 H51Z', '#77757a', { w: 3.6, s: 2, l: 2 });
    schindeln(c, 'M22 24 H106 L118 42 H10Z', ZIEGEL);
    kammer(c, 18, 40, 92, 78, [[42, '#e08a34'], [64, '#c96a2c'], [86, '#e8a04a']]);
    F(c, eck(12, 112, 104, 10), STEIN, { w: 3.8, s: 3, l: 2.5 });
  } };
  D['bau:ofen2'] = { z: c => {
    rauch(c, [[37, 10, 22, 7], [92, 10, 22, 7]]);
    for (const x of [28, 82]) { F(c, eck(x, 12, 16, 20), EISEN, { s: 3, l: 3 }); F(c, eck(x - 4, 8, 24, 8), '#77757a', { w: 3.4, s: 2, l: 2 }); }
    schindeln(c, 'M14 24 H114 L125 42 H3Z', ZIEGEL);
    kammer(c, 6, 40, 58, 78, [[23, '#e08a34'], [35, '#c96a2c'], [47, '#e8a04a']]); kammer(c, 64, 40, 58, 78, [[81, '#e8a04a'], [93, '#e08a34'], [105, '#c96a2c']]);
    F(c, eck(2, 112, 124, 10), STEIN, { w: 3.8, s: 3, l: 2.5 });
  } };
  D['bau:edelrauch'] = { davor: c => { c.globalAlpha = 0.7; schein(c, 64, 46, 60, '#ffd98a'); }, z: c => {
    // Rauch kringelt sich golden über edlem, dunkelrotem Holz
    for (const [d, col] of [['M36 74 C14 56 58 46 38 26 C32 18 36 10 44 8', '#ffdf8a'], ['M92 74 C70 58 112 46 92 28 C86 21 88 12 98 10', '#ffdf8a'], ['M64 72 C38 50 88 38 66 16 C60 8 66 2 72 0', '#fff3cf']]) R(c, d, col, 9, 6);
    const scheit = (x, y) => { F(c, `M${x - 25} ${y - 15} H${x + 25} V${y + 15} H${x - 25}Z`, '#8f2f2a', { s: 6, l: 4, in: () => L(c, `M${x - 20} ${y - 5} h26 M${x - 12} ${y + 5} h28`, '#54191c', 2.6, 0.8) }); F(c, oval(x - 25, y, 10, 15), '#f0b080', { w: 3.8, s: 2, l: 2 }); L(c, oval(x - 25, y, 5, 8.5), '#b5532d', 2.4); L(c, oval(x - 25, y, 1.4, 3), '#b5532d', 2.4); };
    scheit(36, 104); scheit(98, 104); scheit(68, 80);
    goldig(c, 'M58 64 H76 V96 H58Z', { s: 3 }); goldstern(c, 67, 80, 8);
    funkeln(c, [[18, 44, 10], [112, 52, 9]]);
  } };

  D['bau:kuehl'] = { z: c => {
    for (const x of [34, 86]) brett(c, x, 112, 10, 10, HOLZD);
    F(c, 'M24 24 C24 10 30 6 42 6 H88 C100 6 106 10 106 24 V106 C106 113 102 116 96 116 H34 C28 116 24 113 24 106Z', '#a5dcd6', { s: 9, l: 6, w: 4.6 });
    // Gefrierfach oben, unten ein offenes Fach voll Eis und Fisch
    F(c, 'M33 24 C33 17 36 14 44 14 H86 C94 14 97 17 97 24 V42 H33Z', '#d4f1ee', { s: 4, l: 3, w: 3.6 });
    F(c, eck(33, 50, 64, 56), '#3f7f94', { s: 0, l: 0, w: 3.8 });
    lage(c, 66, 68, -0.1, 0.56, () => bratfisch(c, '#f0743a', { w: 6.4 }));
    for (const q of [[42, 98, 0.2], [58, 94, -0.3], [74, 97, 0.15], [88, 95, -0.15], [50, 101, -0.1], [82, 102, 0.3]]) lage(c, q[0], q[1], q[2], 1, () => F(c, 'M-8 -8 H8 V8 H-8Z', '#d6f4fa', { w: 3, s: 3, l: 3, tup: 0 }));
    L(c, 'M33 106 H97', INK, 4); R(c, 'M88 22 V34', '#edc052', 5, 5);
    for (let i = 0; i < 3; i++) lage(c, 56, 28, i * Math.PI / 3, 1, () => L(c, 'M0 -9 V9 M-3 -8 L0 -5 L3 -8 M-3 8 L0 5 L3 8', '#3f86b0', 2.8));
  } };

  // Fisch auf einem Holzschild; r ist die halbe Breite
  function tafel(c, x, y, r, holz, fisch, w) {
    F(c, `M${x - r} ${y - r * 0.5} C${x - r * 0.5} ${y - r * 0.5} ${x - r * 0.25} ${y - r * 0.62} ${x} ${y - r * 0.72} C${x + r * 0.25} ${y - r * 0.62} ${x + r * 0.5} ${y - r * 0.5} ${x + r} ${y - r * 0.5} C${x + r * 1.02} ${y + r * 0.2} ${x + r * 0.6} ${y + r * 0.6} ${x} ${y + r * 0.74} C${x - r * 0.6} ${y + r * 0.6} ${x - r * 1.02} ${y + r * 0.2} ${x - r} ${y - r * 0.5}Z`, holz, { w: w || 3.4, s: r * 0.14, l: r * 0.09 });
    lage(c, x + r * 0.05, y, -0.12, r / 57, () => bratfisch(c, fisch, { w: 3.2 * 57 / r }));
  }
  D['bau:wand'] = { z: c => {
    F(c, eck(8, 12, 112, 106), STAMM, { s: 7, l: 5, w: 4.6, in: () => { for (const y of [38, 65, 92]) { L(c, `M0 ${y} H128`, '#8a5529', 3.4, 0.8); L(c, `M0 ${y + 4} H128`, '#f3cf96', 2.4, 0.7); } } });
    tafel(c, 38, 45, 26, '#7a4428', '#4fd6cc'); tafel(c, 91, 45, 26, '#7a4428', '#ff8a4a'); tafel(c, 64, 90, 30, '#7a4428', '#ffd24a');
    funkeln(c, [[110, 98, 9], [20, 22, 7]]);
  } };
  D['bau:wand2'] = { z: c => {
    goldig(c, eck(3, 16, 122, 104), { s: 6, l: 5, w: 4.6 });
    F(c, eck(12, 25, 104, 86), '#2f6d68', { s: 4, l: 0, w: 3.6 });
    const fische = [[37, 43, '#ff8a4a'], [91, 43, '#4fd6cc'], [28, 68, '#ff79bd'], [64, 68, '#ffd24a'], [100, 68, '#6fb8ff'], [37, 93, '#b98cff'], [91, 93, '#9fe05a']];
    for (const [x, y, f] of fische) lage(c, x + 1, y, -0.1, 0.33, () => bratfisch(c, f, { w: 9 }));
    F(c, 'M44 20 L38 -2 L53 8 L64 -8 L75 8 L90 -2 L84 20 C72 25 56 25 44 20Z', GOLD, { w: 4, s: 5, l: 4, tup: 0.06, dunkel: '#a8641a' }); edelstein(c, 64, 11, 6, 0, '#e0243f');
    for (const q of [[8, 21], [120, 21], [8, 115], [120, 115]]) knopf(c, q[0], q[1], 5, '#fff0a8');
  } };

  D['bau:gewuerz'] = { z: c => {
    brett(c, 6, 8, 116, 112, '#7a4a2c', { w: 4.6, s: 6, l: 4 }); F(c, eck(15, 17, 98, 94), '#4d2e20', { w: 3, s: 0, l: 0 });
    const glas = (x, y, col, deckel) => { F(c, `M${x - 11} ${y - 25} C${x - 14} ${y - 20} ${x - 14} ${y} ${x - 12} ${y} H${x + 12} C${x + 14} ${y} ${x + 14} ${y - 20} ${x + 11} ${y - 25}Z`, col, { w: 3.2, s: 4, l: 0, in: () => { flaeche(c, eck(x - 16, y - 27, 32, 8), '#e8f2ea'); L(c, `M${x - 8} ${y - 20} V${y - 5}`, '#ffffff', 3.4, 0.75); } }); F(c, eck(x - 10, y - 33, 20, 9), deckel || '#dcab6c', { w: 3, s: 2, l: 2 }); };
    glas(32, 58, '#d8412e'); glas(64, 58, '#f0a81c'); glas(96, 58, '#6f9a3e', '#c8432f');
    brett(c, 10, 57, 108, 10, '#dcab6c');
    glas(94, 108, '#a8562c'); glas(64, 108, '#e8722e', '#4f9a90');
    // Kräuterbund hängt vom Brett
    R(c, 'M33 66 V76', '#e8d3a4', 3, 3.4); for (const q of [[33, 78, 2.5], [33, 78, 3.75], [33, 78, 3.14], [29, 92, 3.5], [37, 92, 2.75]]) blatt(c, q[0], q[1], q[2], 0.92, q[0] === 33 ? '#6f9a3e' : '#8fb84c');
    brett(c, 10, 107, 108, 11, '#dcab6c');
  } };

  D['bau:werkbank'] = { z: c => {
    // Rutenhalter hinten, davor die Bank mit Schraubstock
    brett(c, 10, 2, 108, 40, '#e6c08a', { s: 5, l: 3 });
    lage(c, 8, 2, 0, 0.32, () => { D['ui:hammer'].z(c); });
    F(c, 'M58 14 L94 9 L94 24 L62 24Z', '#d3dadd', { w: 3, s: 2, l: 2 }); L(c, 'M63 25 l4 -3 l4 3 l4 -3 l4 3 l4 -3 l4 3 l4 -3', INK, 2.2); F(c, 'M92 7 H108 V27 H92Z', '#c8432f', { w: 3.2, s: 2, l: 2 });
    R(c, 'M36 52 H126', '#d8412e', 4.6, 4.6); F(c, 'M2 46 H38 V58 H2Z', '#e2b478', { w: 3.6, s: 3, l: 2, in: () => L(c, 'M12 44 V60 M20 44 V60 M28 44 V60', '#8a5a34', 2) }); lage(c, 52, 45, Math.PI, 0.72, () => ROLLE.rund(c, { metall: '#d9b45c', rolle: '#3f7672' }));
    F(c, 'M80 66 V56 H74 V42 H86 V54 H96 V42 H110 V58 C110 62 106 62 102 62 V66Z', '#7f9298', { s: 4, l: 3 });
    for (const x of [14, 98]) brett(c, x, 74, 17, 46, '#a8653a', { w: 4, s: 4 });
    brett(c, 22, 94, 84, 10, '#a8653a'); F(c, eck(38, 74, 50, 18), '#c98f52', { w: 3.6, s: 3, l: 2 }); knopf(c, 63, 83, 4);
    brett(c, 4, 62, 120, 15, '#e2b06a', { w: 4.4, s: 4, l: 4 });
  } };

  D['bau:markt'] = { z: c => {
    for (const x of [12, 107]) brett(c, x, 34, 9, 86, HOLZ, { s: 2, l: 2 });
    F(c, eck(18, 44, 92, 36), '#6b4630', { s: 0, l: 0, w: 3 });
    F(c, 'M44 50 H84 V68 H44Z', '#fff3d0', { w: 3.2, s: 2, l: 0 }); muenze(c, 64, 59, 7);
    F(c, eck(8, 86, 112, 34), '#d9a866', { s: 6, l: 3, in: () => L(c, 'M36 84 V122 M64 84 V122 M92 84 V122', '#94603a', 3) });
    // Auslage auf Eis
    F(c, 'M4 76 H124 L118 92 H10Z', '#cdeef5', { w: 4, s: 3, l: 3 });
    for (const [x, col] of [[30, '#f0743a'], [66, '#ffd24a'], [101, '#ee6f8a']]) lage(c, x, 79, -0.12, 0.36, () => bratfisch(c, col, { w: 8.5 }));
    const farbe = i => (i % 2 ? '#fff6e0' : '#2f9c8c');
    for (let i = 0; i < 7; i++) { const a = 1 + i * 18, o = 16 + i * 13.72; F(c, `M${o} 8 H${o + 13.72} L${a + 18} 34 C${a + 18} 48 ${a} 48 ${a} 34Z`, farbe(i), { w: 3.6, s: 3, l: 2, tup: 0.1 }); }
    goldig(c, eck(12, 3, 104, 9), { s: 2 }); L(c, 'M1 34 H127', INK, 2.6, 0.55);
    lage(c, 64, 106, 0, 1, () => { for (const x of [-42, -14, 14, 42]) flaeche(c, `M${x - 9} -8 H${x + 9} L${x} 6Z`, x % 28 ? '#d8412e' : '#edc052'); });
  } };

  D['bau:wetter'] = { z: c => {
    F(c, 'M10 120 C24 106 104 106 118 120Z', '#7fae4a', { w: 3.8, s: 3, l: 2.5 }); R(c, 'M36 88 L28 114 M92 88 L100 114', '#b87b44', 6, 5); R(c, 'M64 44 V20', EISEN, 5, 5);
    // Wetterfisch und Windschalen
    R(c, 'M28 31 H100', '#c3cacd', 4, 4.4); lage(c, 65, 13, 0, 0.6, () => bratfisch(c, GOLD, { w: 7 }));
    F(c, 'M14 24 C16 18 32 20 32 31 C32 42 16 44 14 38Z', '#d8412e', { w: 3.6, s: 3, l: 2 }); F(c, 'M114 24 C112 18 96 20 96 31 C96 42 112 44 114 38Z', '#d8412e', { w: 3.6, s: 3, l: 2 });
    // Klimahäuschen mit Lamellen und Zeigerwerk
    F(c, 'M26 58 H102 V100 H26Z', '#fbf6e8', { s: 7, l: 3, in: () => { for (let y = 68; y < 100; y += 8) L(c, `M26 ${y} H102`, '#a9b8b4', 3); } });
    F(c, 'M20 60 L64 40 L108 60 V66 H20Z', BLAUGRUEN, { s: 4, l: 4 });
    F(c, oval(64, 80, 18), '#fff3d0', { w: 4, s: 3, l: 0 }); L(c, 'M53 84 A12 12 0 0 1 64 69', '#4f9cd0', 5); L(c, 'M64 69 A12 12 0 0 1 75 84', '#f0a81c', 5); L(c, 'M64 82 L70 74', '#c8432f', 4); flaeche(c, oval(64, 82, 3.6), INK);
  } };

  D['bau:kamin'] = { z: c => {
    F(c, 'M38 2 H90 L94 36 H34Z', STEIN, { s: 6, l: 4, in: () => fugen(c, 20, 10, 108, 40, 11, 22, '#6f6558') });
    F(c, eck(12, 40, 104, 74), STEIN, { s: 7, l: 4, w: 4.6, in: () => fugen(c, 12, 50, 118, 116, 13, 26, '#6f6558') });
    F(c, 'M32 114 V74 C32 50 96 50 96 74 V114Z', '#3a221e', { s: 0, l: 0, w: 4.4, tup: 0, in: () => { const g = c.createRadialGradient(64, 104, 4, 64, 100, 42); g.addColorStop(0, '#ffb03a'); g.addColorStop(0.6, '#b8451f'); g.addColorStop(1, '#3a221e'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); } });
    lage(c, 38, 56, 0, 0.4, () => { D['ui:flamme'].z(c); });
    for (const w of [-0.16, 0.16]) lage(c, 64, 106, w, 1, () => F(c, 'M-24 -5 H24 V5 H-24Z', HOLZD, { w: 3.4, s: 3, l: 2 }));
    brett(c, 4, 32, 120, 13, '#a8653a', { w: 4.4, s: 4, l: 4 });
    // auf dem Sims: Kerze, Krug, kleiner Pokal
    F(c, eck(16, 18, 9, 14), '#fff3d8', { w: 3, s: 2, l: 1 }); F(c, 'M20 4 C25 10 25 16 20 16 C15 16 15 10 20 4Z', '#ffb52e', { w: 2.8, s: 0, l: 1 });
    F(c, 'M100 14 H116 V22 C116 30 100 30 100 22Z', '#4f86b8', { w: 3.2, s: 2, l: 2 }); F(c, eck(102, 26, 12, 6), '#4f86b8', { w: 2.8, s: 1, l: 1 });
    F(c, eck(2, 112, 124, 10), '#8f8578', { w: 4, s: 3, l: 3 });
  } };

  // Hecht: langer Leib, Entenschnabel, Rückenflosse weit hinten. Kopf rechts
  function hecht(c, x, y, s, w) {
    lage(c, x, y, -0.08, s, () => {
      const o = { w: 4 * (w || 1), s: 4, l: 3, tup: 0.06, dunkel: '#a8641a' };
      F(c, 'M-42 0 L-62 -17 L-56 0 L-62 17Z', '#f0a81c', o); F(c, 'M-16 -10 L-24 -26 L-39 -22 L-38 -5Z', '#f0a81c', o); F(c, 'M-18 9 L-28 23 L-39 18 L-36 5Z', '#f0a81c', o); F(c, 'M10 11 L2 23 L-6 20 L-4 10Z', '#f0a81c', o);
      F(c, 'M66 -1 C54 -6 44 -7 36 -12 C16 -18 -14 -14 -46 -5 V5 C-14 14 16 16 38 11 C46 9 56 9 66 6Z', '#ffd040', Object.assign({}, o, { s: 6, l: 4, in: () => punkte(c, [[18, -7], [5, -4], [-9, -6], [-22, -3], [12, 4], [-3, 5], [-16, 4]], '#fff3a8', 2.8) }));
      L(c, 'M66 3 C56 1 48 3 42 4', INK, 3.2 * (w || 1)); L(c, 'M31 -12 C26 -4 27 5 32 11', '#a8641a', 3); flaeche(c, oval(41, -5, 3.8), INK); flaeche(c, oval(40, -6, 1.3), '#fff');
    });
  }
  D['bau:hecht'] = { davor: c => { c.globalAlpha = 0.85; schein(c, 64, 46, 62, '#ffe27a'); }, z: c => {
    schindeln(c, 'M26 78 H102 L126 122 H2Z', ZIEGEL, { s: 7, l: 5 });
    R(c, 'M50 82 V56 M80 82 V54', EISEN, 5, 5);
    F(c, 'M18 72 H110 C114 72 114 84 110 84 H18 C14 84 14 72 18 72Z', '#e8c090', { w: 4, s: 3, l: 3 });
    hecht(c, 62, 43, 0.98, 1.1);
    funkeln(c, [[22, 18, 12], [108, 66, 10], [92, 14, 8]]);
  } };

  /* Die Hütte wächst mit jeder Stufe: kahl - gemütlich mit Vordach - Gaube, Schild und Laterne - Anbau, Obergeschoss - Turm und Gold */
  function blockwand(c, x, y, b, h, col) {
    F(c, eck(x, y, b, h), col || STAMM, { s: 5, l: 3, w: 3.8, in: () => { for (let q = y + 9; q < y + h; q += 9) { L(c, `M0 ${q} H128`, '#8a5529', 2.6, 0.85); L(c, `M0 ${q + 3} H128`, '#f6d69c', 1.8, 0.7); } } });
    for (const e of [x, x + b]) for (let q = y + 5; q < y + h - 2; q += 9) F(c, oval(e, q, 4.6, 4.4), '#f0c88a', { w: 2.4, s: 1, l: 0, tup: 0 });
  }
  function huettenfenster(c, x, y, b, h, o) {
    if (o.laden) for (const s of [x - 8, x + b + 1]) F(c, eck(s, y - 1, 7, h + 2), o.laden, { w: 2.6, s: 1.5, l: 1.5 });
    F(c, eck(x, y, b, h), o.licht ? '#ffd66e' : '#8fb4bd', { w: 2.8, s: 0, l: 2.5, tup: 0 }); L(c, `M${x + b / 2} ${y} v${h} M${x} ${y + h / 2} h${b}`, o.rahmen || '#f6e6c2', 2.4); L(c, eck(x, y, b, h), o.rahmen || '#f6e6c2', 2.2);
    if (o.blumen) { brett(c, x - 3, y + h, b + 6, 6, HOLZD, { w: 2.4, s: 1, l: 1 }); punkte(c, [[x, y + h - 1], [x + b / 2, y + h - 1], [x + b, y + h - 1]], INK, 4.2); punkte(c, [[x, y + h - 1], [x + b, y + h - 1]], '#f0447c', 2.8); punkte(c, [[x + b / 2, y + h - 1]], '#ffd24a', 2.8); }
  }
  function schornstein(c, x, y, h, b) { F(c, eck(x, y, b || 13, h), STEIN, { w: 3.6, s: 3, l: 2.5, in: () => fugen(c, x, y + 8, x + 20, y + h, 7, 10, '#6f6558') }); F(c, eck(x - 3, y - 3, (b || 13) + 6, 7), '#d0c5b2', { w: 3.2, s: 1.5, l: 1.5 }); }
  const tuer = (c, x, y, b, h, col, gold) => { F(c, `M${x} ${y + h} V${y + 5} C${x} ${y - 2} ${x + b} ${y - 2} ${x + b} ${y + 5} V${y + h}Z`, col, { w: 3.2, s: 3, l: 2, in: () => L(c, `M${x + b / 2} ${y} v${h}`, mix(col, INK, 0.5), 2, 0.7) }); flaeche(c, oval(x + b - 4, y + h * 0.55, 2.4), gold ? '#fff0a8' : '#edc052'); };
  const wiese = (c, y, x0, x1) => F(c, `M${x0} ${y + 6} C${x0} ${y - 1} ${x0 + 14} ${y - 3} 64 ${y - 3} C${x1 - 14} ${y - 3} ${x1} ${y - 1} ${x1} ${y + 6} C${x1 - 10} ${y + 12} ${x0 + 10} ${y + 12} ${x0} ${y + 6}Z`, '#8fae4c', { w: 3.8, s: 3, l: 2.5 });
  const laterne = (c, x, y) => { L(c, `M${x} ${y - 9} v5`, INK, 3); F(c, eck(x - 4, y - 5, 8, 10), '#ffd24a', { w: 2.8, s: 0, l: 1, tup: 0 }); };
  const wimpel = (c, x0, x1, y, durch, n) => { L(c, `M${x0} ${y} Q${(x0 + x1) / 2} ${y + durch * 2} ${x1} ${y}`, INK, 2.4); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, q = y + durch * 4 * t * (1 - t); F(c, `M${x - 4.5} ${q} h9 l-4.5 10Z`, ['#d8412e', '#ffd24a', '#4f9a90'][i % 3], { w: 2, s: 0, l: 0, tup: 0 }); } };

  D['huette:1'] = { z: c => {
    wiese(c, 108, 10, 118); schornstein(c, 84, 36, 24, 12);
    blockwand(c, 30, 70, 68, 38, '#b98a58');
    schindeln(c, 'M36 46 H92 L108 74 H20Z', '#8f5a40', { dazu: () => flaeche(c, eck(60, 45, 13, 10), '#e0b478') });
    lage(c, 47, 62, 0.2, 1, () => brett(c, -10, -6, 20, 11, '#c9a072', { w: 2.8 })); // geflicktes Dach
    tuer(c, 40, 82, 17, 26, '#8a5a3a'); huettenfenster(c, 71, 83, 16, 13, { rahmen: '#d9b98a' });
  } };
  D['huette:2'] = { z: c => {
    wiese(c, 110, 4, 124); rauch(c, [[93, 22, 16, 5]]); schornstein(c, 86, 27, 24, 13);
    blockwand(c, 22, 64, 84, 46);
    schindeln(c, 'M30 36 H98 L116 68 H12Z', ZIEGEL);
    tuer(c, 30, 80, 20, 30, '#4f8583'); huettenfenster(c, 70, 78, 21, 16, { licht: 1, laden: '#6fa088', blumen: 1 });
    laterne(c, 57, 86);
  } };
  D['huette:3'] = { z: c => {
    wiese(c, 112, 0, 128); rauch(c, [[101, 14, 16, 6]]); schornstein(c, 94, 19, 28, 14);
    blockwand(c, 14, 60, 100, 44); F(c, eck(8, 103, 112, 9), STEIN, { w: 3.4, s: 2, l: 2, in: () => fugen(c, 8, 90, 122, 120, 15, 14, '#6f6558') });
    schindeln(c, 'M22 30 H106 L124 64 H4Z', ZIEGEL);
    // Gaube mit hellem Fenster
    F(c, 'M46 56 V34 L64 20 L82 34 V56Z', STAMM, { w: 3.4, s: 3, l: 2 }); huettenfenster(c, 55, 36, 18, 15, { licht: 1 }); L(c, 'M40 38 L64 18 L88 38', INK, 10); L(c, 'M40 38 L64 18 L88 38', '#cf6a3a', 4.6);
    for (const x of [18, 104]) brett(c, x, 64, 7, 40, '#c08a4e', { w: 3 });
    tuer(c, 53, 74, 22, 30, '#4f8583'); huettenfenster(c, 34, 76, 14, 14, { licht: 1, blumen: 1 }); huettenfenster(c, 81, 76, 14, 14, { licht: 1, blumen: 1 });
    F(c, eck(46, 60, 36, 13), '#fbe6bc', { w: 3, s: 2, l: 1.5 }); lage(c, 65, 66.5, 0, 0.25, () => bratfisch(c, '#4f8f8b', { w: 6 }));
  } };
  D['huette:4'] = { z: c => {
    wiese(c, 114, -4, 132); rauch(c, [[104, 6, 14, 6]]); schornstein(c, 97, 8, 34, 14);
    // Obergeschoss mit Balkon
    blockwand(c, 32, 40, 66, 26, '#e6b36c'); schindeln(c, 'M36 12 H92 L110 42 H18Z', '#c0522e');
    for (const x of [40, 57, 74]) huettenfenster(c, x, 46, 13, 13, { licht: 1 });
    blockwand(c, 8, 74, 112, 32); F(c, eck(2, 104, 124, 10), STEIN, { w: 3.4, s: 2, l: 2, in: () => fugen(c, 0, 90, 128, 120, 15, 15, '#6f6558') });
    schindeln(c, 'M14 60 H114 L128 80 H0Z', '#c0522e');
    tuer(c, 52, 80, 24, 24, '#2f7f78', 1); huettenfenster(c, 23, 83, 16, 13, { licht: 1, blumen: 1, laden: '#4f9a90' });
    // Marktstand mit Markise
    F(c, eck(86, 92, 34, 14), '#dcab6c', { w: 3, s: 2, l: 2 }); for (let i = 0; i < 5; i++) F(c, `M${84 + i * 8} 78 h8 v9 q-4 5 -8 0Z`, i % 2 ? '#fff6e0' : '#d8412e', { w: 2.4, s: 1, l: 1, tup: 0 });
    laterne(c, 47, 88); laterne(c, 81, 90);
    R(c, 'M50 12 V0', EISEN, 3, 3.6); F(c, 'M50 -2 L68 3 L50 9Z', '#d8412e', { w: 3, s: 1.5, l: 1.5 });
  } };
  D['huette:5'] = { davor: c => schein(c, 64, 60, 64, '#ffe27a'), z: c => {
    wiese(c, 116, -6, 134); 
    // Turm links, Haupthaus mit Goldrand rechts
    blockwand(c, 4, 40, 30, 60, '#f0c078'); F(c, 'M-4 42 L19 4 L42 42 C30 47 8 47 -4 42Z', '#2f8f88', { w: 3.8, s: 5, l: 4, in: () => { for (const y of [20, 30]) L(c, `M-4 ${y} Q19 ${y + 8} 42 ${y}`, '#1c5f5c', 2.4); } }); goldig(c, oval(19, 4, 5)); huettenfenster(c, 12, 52, 14, 17, { licht: 1, rahmen: '#ffd24a' });
    blockwand(c, 46, 50, 66, 22, '#f0c078'); for (const x of [53, 71, 89]) huettenfenster(c, x, 54, 13, 13, { licht: 1, rahmen: '#ffd24a' });
    schindeln(c, 'M50 28 H108 L124 52 H36Z', '#c8432f'); goldig(c, eck(45, 24, 68, 7), { s: 2, l: 2 });
    blockwand(c, 6, 80, 114, 28, '#f0c078'); F(c, eck(-2, 106, 130, 10), '#c9bda8', { w: 3.4, s: 2, l: 2, in: () => fugen(c, -4, 90, 130, 120, 16, 15, '#7d7264') });
    schindeln(c, 'M12 70 H116 L130 86 H-3Z', '#c8432f'); goldig(c, 'M-3 83 H130 V89 H-3Z', { w: 3, s: 1.5, l: 1.5 });
    tuer(c, 52, 88, 26, 20, '#a8243c', 1); huettenfenster(c, 22, 92, 16, 11, { licht: 1, rahmen: '#ffd24a' }); huettenfenster(c, 92, 92, 16, 11, { licht: 1, rahmen: '#ffd24a' });
    wimpel(c, 36, 124, 73, 4, 7);
    hecht(c, 79, 12, 0.6, 1.5);
    funkeln(c, [[122, 60, 9], [42, 14, 8]]);
  } };

  // ---------- Talberühmtheiten ----------
  // Bild im Goldring: vorderer Teil des Fischs aus der Nähe, Kopf und Kopfputz ragen über den Rahmen. Farben wie in fische.js

  const PF = (id, i, sonst) => { const p = window.PROMIS && window.PROMIS[id]; return p ? p.farben[i] : sonst; };
  function blume(c, x, y, r, col, mitte, w) {
    for (const [q, f] of [[r * 0.5 + (w || 2.4), INK], [r * 0.5, col]]) for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - 0.3; flaeche(c, oval(x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, q), f); }
    flaeche(c, oval(x, y, r * 0.34), mitte);
  }
  function auge(c, x, y, r, iris) { flaeche(c, oval(x, y, r + 2.4), INK); flaeche(c, oval(x, y, r), '#fffaf0'); flaeche(c, oval(x + r * 0.12, y + r * 0.06, r * 0.76), iris); flaeche(c, oval(x + r * 0.18, y + r * 0.06, r * 0.44), '#1d1512'); flaeche(c, oval(x - r * 0.2, y - r * 0.32, r * 0.24), '#ffffff'); }
  const wimpern = (c, x, y, r, n) => { for (let i = 0; i < n; i++) { const a = -2.5 + i * 0.52, C = Math.cos(a), S = Math.sin(a); L(c, `M${x + C * r} ${y + S * r} L${x + C * (r + 6)} ${y + S * (r + 6)}`, INK, 3); } };
  function portraet(grund, f, p, o) {
    const s = o.s || 1.22, w = -0.2, tx = o.x === undefined ? 36 : o.x, ty = o.y || 82;
    const ring = oval(64, 72, 50), kopf = 'M72 -60 H190 V112 H92 L72 84Z', oben = 'M-60 -60 H190 V112 H92 L72 66 H-60Z', vorn = `M-20 ${o.vorn || 50} H26 L64 84 L96 96 L90 140 H-20Z`;
    return { rand: 1.5, z: c => {
      R(c, ring, GOLD, 8, 6);
      F(c, ring, grund, { w: 0, s: 0, l: 0, tup: 0.2, in: () => { if (o.hinten) o.hinten(c); } }); L(c, ring, INK, 3);
      // Der Fisch bleibt im Ring, nur Kopf und Putz dürfen darüber hinaus
      const mal = (d, fn) => { const k = new Path2D(ring); k.addPath(P(d)); c.save(); c.clip(k); lage(c, tx, ty, w, s, fn); c.restore(); };
      if (o.davor) mal(oben, () => o.davor(c)); mal(kopf, () => fischForm(c, f, p)); mal(oben, () => o.zusatz(c));
      c.save(); c.clip(P(vorn)); R(c, ring, GOLD, 8, 6); c.restore();
    }, danach: o.danach };
  }
  const FRISCH = (art, neu) => Object.assign({}, ART[art], neu);

  D['promi:berta'] = portraet('#a9e4dc', FRISCH('regenbogen', { ht: 23, marken: c => {
    ['#7a4fc0', '#4a86e8', '#3cc3b4', '#8fd14a', '#ffc931', '#ff8f3a', '#f0447c', '#ffd9e4'].forEach((f, i) => L(c, `M80 ${-20 + i * 5.6} C40 ${-22 + i * 6} 0 ${-22 + i * 6.2} -60 ${-14 + i * 4}`, f, 7));
  } }), { ruecken: PF('berta', 0, '#7a4fc0'), seite: '#ffc931', bauch: PF('berta', 2, '#fff0c8'), flosse: PF('berta', 3, '#f0447c'), punkt: '#ffe9a0' }, { vorn: 38, zusatz: c => {
    flaeche(c, oval(53, 10, 6, 4), '#ff7fb4', 0.85); L(c, 'M74 4 Q66 12 56 9', INK, 7); L(c, 'M74 4 Q66 12 56 9', '#e0243f', 3.4);
    blume(c, 28, 3, 9.5, '#fff6ea', '#ffb51f'); blume(c, 9, -6, 8, '#ffe45a', '#e8642a'); blume(c, 12, 13, 7.5, '#ff9ccb', '#fff0a0'); blume(c, -7, 6, 8, '#fff6ea', '#f0447c');
    auge(c, 54, -5, 7.4, '#58c8e0'); wimpern(c, 54, -5, 8.6, 4);
    for (const q of [[30, -24, 1.9], [10, -29, -1.2]]) blatt(c, q[0], q[1], q[2], 0.6, '#6fae44');
    blume(c, 42, -21, 9.5, '#ff7fb4', '#ffd23a'); blume(c, 7, -27, 9, '#a98cff', '#fff0a0'); blume(c, 24, -27, 11, '#ffc531', '#e8602a');
  } });

  // Zackenkranz hinter dem Kiemendeckel: Spitzen zeigen zum Schwanz
  function krause(c, x, r, l, n, col) {
    const pts = []; for (let i = 0; i <= n * 2; i++) { const t = i / n - 1, bug = 9 * t * t; pts.push([x + bug * 0.5 - (i % 2 ? l * (1 - 0.25 * t * t) : 0), t * r * (i % 2 ? 1.12 : 1)]); }
    for (const t of [0.86, 0.5, 0, -0.5, -0.86]) pts.push([x + 11 - 7 * t * t, t * r]);
    F(c, poly(pts), col, { w: 3.2, s: 2.5, l: 1.5 });
  }
  D['promi:rudi'] = portraet('#f3d08a', FRISCH('cutthroat', { ht: 22, hb: 22, marken: c => { flaeche(c, 'M80 -4 C40 -8 0 -6 -60 -2 V6 C0 6 40 6 80 8Z', '#ff6a2a', 0.7); punkte(c, [[14, -9], [4, -15], [-4, -5], [-12, -12], [6, 0], [-9, 4], [-20, -4]], PF('rudi', 4, '#3a1512'), 2.8); } }),
    { ruecken: PF('rudi', 0, '#a3160f'), seite: PF('rudi', 1, '#e23a1a'), bauch: PF('rudi', 2, '#ffc46a'), flosse: '#ff7a2c', punkt: '#3a1512' }, { x: 34, s: 1.3, vorn: 40, zusatz: c => {
      krause(c, 15, 29, 17, 5, '#ffb63a'); krause(c, 23, 27, 14, 5, '#fff0cc');
      auge(c, 57, -4, 7.2, '#ffc23a'); F(c, 'M44 -17 L67 -8 L66 -1 L45 -9Z', '#7a140e', { w: 3, s: 0, l: 1.5 });
      L(c, 'M73 6 Q65 5 56 13', INK, 4); lage(c, 42, 9, -0.5, 0.9, () => { F(c, 'M-8 -3.500 H8 V3.500 H-8Z', '#ffe0b0', { w: 2.4, s: 1, l: 0, tup: 0 }); }); // Pflaster vom letzten Streit
    } });

  function pilz(c, x, y, s, w) { lage(c, x, y, w, s, () => { F(c, 'M-4 0 L-3 -13 H3 L4 0Z', '#f6e8cc', { w: 3, s: 1.5, l: 1 }); F(c, 'M-13 -11 C-12 -28 12 -28 13 -11 C6 -8 -6 -8 -13 -11Z', '#dc3f2c', { w: 3.2, s: 3, l: 2 }); punkte(c, [[-6, -15], [2, -21], [7, -14]], '#fff4e0', 2.4); }); }
  D['promi:mathilde'] = portraet('#8d9fc0', FRISCH('bachsaibling', { ht: 24, hb: 23, marken: (c, p) => { for (const q of [[33, 0], [20, 5], [8, -2], [-4, 5], [-16, 0], [14, -9]]) { flaeche(c, oval(q[0], q[1], 4.4), p.hof); flaeche(c, oval(q[0], q[1], 2.7), p.punkt); } } }),
    { ruecken: PF('mathilde', 0, '#3f6b2a'), seite: PF('mathilde', 1, '#6d8440'), bauch: PF('mathilde', 2, '#e79a4a'), flosse: '#c98a45', punkt: PF('mathilde', 4, '#e2584a'), hof: '#c9cf8a', saum: '#fff4dc' }, { y: 86, zusatz: c => {
      // Moospolster den ganzen Rücken entlang, herabhängende Fransen
      F(c, flaum([[50, -17], [44, -9], [34, -13], [24, -7], [12, -13], [0, -6], [-9, -10], [-13, -12], [-13, -25], [-6, -30], [14, -31], [34, -28]], 5, 9), '#7fae3f', { w: 3.8, s: 5, l: 3.5, dunkel: '#2f5a22', in: () => { for (let i = 0; i < 26; i++) flaeche(c, oval(-38 + zufall() * 86, -28 + zufall() * 20, 2.2), i % 3 ? '#4f7f2c' : '#b9d56a', 0.8); } });
      pilz(c, 5, -28, 0.85, 0); pilz(c, 27, -27, 1.15, 0.2);
      auge(c, 55, -5, 7.4, '#c9a24a'); F(c, 'M44 -5 C45 -17 64 -17 65 -6 C58 -9 50 -8 44 -5Z', '#4f7030', { w: 2.8, s: 0, l: 1.5 });
      L(c, 'M50 7 q4 3 9 1', '#3a4a22', 2.4, 0.8);
    } });

  D['promi:siggi'] = portraet('#f7b98a', FRISCH('aesche', { segel: null, ht: 19, hb: 19, marken: c => {
    flaeche(c, 'M34 -40 C27 -12 27 12 34 40 H-80 V-40Z', '#f6f1e2'); for (let i = 0; i < 7; i++) L(c, `M${30 - i * 12} -26 C${23 - i * 12} -8 ${23 - i * 12} 10 ${30 - i * 12} 26`, '#2f4f86', 5.4);
  } }), { ruecken: PF('siggi', 0, '#3f5f8c'), seite: PF('siggi', 1, '#9fb6cc'), bauch: PF('siggi', 2, '#f0eee6'), flosse: '#6f90b8', punkt: '#26304a' }, { y: 92, x: 36, s: 1.14, hinten: c => { flaeche(c, 'M0 104 C30 96 50 110 70 102 C90 96 110 106 130 100 V130 H0Z', '#4f9cc0'); L(c, 'M0 104 C30 96 50 110 70 102 C90 96 110 106 130 100', '#e8f6f4', 3.4); }, davor: c => {
      // Mast mit geflicktem Segel statt Rückenflosse
      F(c, 'M28 -66 C10 -66 -8 -60 -20 -48 C-14 -36 -14 -24 -18 -12 L28 -12Z', '#f8ecd0', { w: 4, s: 5, l: 3, in: () => { for (const y of [-51, -29]) L(c, `M30 ${y} C10 ${y} -10 ${y + 5} -30 ${y + 12}`, '#d2452f', 8.5); } });
      lage(c, 15, -40, 0.12, 1, () => { F(c, 'M-6 -6 H6 V6 H-6Z', '#4f86b8', { w: 2.4, s: 1.5, l: 1, tup: 0 }); }); lage(c, -5, -40, -0.15, 1, () => { F(c, 'M-6 -5 H6 V5 H-6Z', '#7f9a4c', { w: 2.4, s: 1.5, l: 1, tup: 0 }); });
      R(c, 'M30 -10 V-76', '#8a5a34', 4.4, 4.4); F(c, 'M30 -80 L8 -75 L13 -71 L8 -66 L30 -67Z', '#d2452f', { w: 3.2, s: 2, l: 1.5 }); L(c, 'M31 -70 L52 -14', INK, 2.4);
    }, zusatz: c => { auge(c, 56, -4, 6.6, '#7fb0d8'); L(c, 'M47 -14 Q56 -18 64 -12', '#2c3f5c', 4.6); L(c, 'M73 5 Q66 12 56 8', INK, 3); flaeche(c, oval(47, 7, 4, 3), '#e8a0a0', 0.8); } });

  D['promi:erwin'] = portraet('#4f7088', FRISCH('koenigslachs', { ht: 28, hb: 27, maul: 'M73 6 Q62 14 47 8', marken: (c, p) => punkte(c, [[24, -20], [12, -16], [0, -22], [-12, -15], [30, -11]], p.punkt, 2.8) }),
    { ruecken: PF('erwin', 0, '#2c3f40'), seite: PF('erwin', 1, '#75827a'), bauch: PF('erwin', 2, '#d9d3c2'), flosse: '#56665f', kopf: '#8f9488', punkt: '#1a2626' }, { x: 36, y: 76, s: 1.14, vorn: 28, zusatz: c => {
      // genähte Narben
      for (const [x, y, w, l] of [[14, -6, 0.5, 13], [18, 14, -0.35, 10]]) lage(c, x, y, w, 1, () => { L(c, `M${-l} 0 H${l}`, INK, 7); L(c, `M${-l} 0 H${l}`, '#e7b8a0', 3.6); for (let q = -l + 3; q < l; q += 6) L(c, `M${q} -5 V5`, '#2a201c', 2.4); });
      // Algenbart
      for (const [x, y, l] of [[41, 17, 18], [47, 18, 25], [53, 17, 22], [59, 15, 25], [65, 12, 17]]) R(c, `M${x} ${y} c-3 ${l * 0.35} 4 ${l * 0.6} -2 ${l}`, x % 2 ? '#c3c7b6' : '#a4b08a', 4, 3.6);
      // Augenklappe mit Band, darüber die weiße Braue
      R(c, 'M30 -27 C38 -16 46 -8 56 -6 C62 -4 66 2 68 9', '#8a5f50', 3.4, 4.2); F(c, 'M45 -12 C52 -18 64 -14 67 -5 C67 5 60 9 53 7 C46 4 43 -4 45 -12Z', '#6b4650', { w: 3.6, s: 2.5, l: 2.5 }); L(c, 'M51 -8 L61 2 M61 -8 L51 2', '#efe2c2', 2.8);
      L(c, 'M43 -17 Q54 -25 66 -14', INK, 8.4); L(c, 'M43 -17 Q54 -25 66 -14', '#e4e6d8', 4.6);
      L(c, 'M75 6 Q62 15 44 12', INK, 7.5); L(c, 'M73 7 Q62 14 47 12', '#c98a7a', 3);
      // alter Angelhaken im Rücken
      for (const [x, y, s] of [[24, -29, 0.72]]) lage(c, x, y, 2.9, s, () => { L(c, 'M0 -8 V12 C0 25 -15 25 -15 12', INK, 9.5); L(c, 'M0 -8 V12 C0 25 -15 25 -15 12', '#f0c04e', 4.6); flaeche(c, 'M-21 15 L-15 3 L-9 15Z', INK); });
    } });

  const BLITZ = 'M4 -18 L-12 3 L-2 4 L-7 19 L12 -4 L2 -5 L10 -18Z';
  const blitz = (c, x, y, w, s, k) => lage(c, x, y, w, s, () => F(c, BLITZ, '#ffd927', { w: (k || 3.4) / s, s: 2, l: 2, tup: 0, dunkel: '#d88a10' }));
  D['promi:bernd'] = portraet('#7f79b0', FRISCH('silberlachs', { ht: 20, hb: 19, marken: c => { flaeche(c, 'M80 -40 V-10 C60 -6 52 -4 42 -8 C34 -2 26 -2 20 -7 C12 -1 4 -1 -2 -6 C-10 -1 -18 -1 -24 -6 L-60 -4 V-40Z', '#22387e'); } }),
    { ruecken: PF('bernd', 0, '#16275e'), seite: PF('bernd', 1, '#a9c2dc'), bauch: PF('bernd', 2, '#f6f8f6'), flosse: '#f0c030', punkt: '#16275e' }, { y: 82, hinten: c => { L(c, 'M30 34 L40 46 L32 50 L44 64', '#fff6b8', 5, 0.8); }, zusatz: c => {
      for (const [x, y, w, s] of [[42, -24, 0.5, 0.75], [29, -30, 0.25, 0.95], [12, -33, 0.05, 1.05], [-5, -28, -0.15, 0.9]]) blitz(c, x, y, w, s);
      F(c, 'M36 -2 L16 -7 L20 3 L-6 -3 L-2 7 L-34 0 L-12 14 L-14 7 L10 14 L7 6 L30 9Z', '#ffd927', { w: 3.4, s: 2.5, l: 2, tup: 0, dunkel: '#d88a10' });
      auge(c, 56, -5, 7.8, '#ffe14a'); flaeche(c, oval(57, -5, 2), '#1d1512'); L(c, 'M45 -19 L66 -15', INK, 4.6);
      L(c, 'M74 4 Q64 14 53 8', INK, 7); L(c, 'M73 5 Q64 12 55 8', '#ffffff', 3);
    }, danach: c => { for (const d of ['M112 28 l7 -9 l0 9 l8 -9', 'M112 98 l8 4 l-4 6 l9 4']) { L(c, d, INK, 7); L(c, d, '#8fefff', 3); } } });

  D['promi:frieda'] = portraet('#79b9c6', FRISCH('rotlachs', { marken: c => {
    flaeche(c, 'M48 -60 V40 H-60 V-60Z', PF('frieda', 1, '#d42a14'));
    for (const [k, col] of [[1.15, '#7a1016'], [1, '#ff7a14'], [0.72, '#ffb01e'], [0.42, '#ffe66a']]) for (const [y, l] of [[-22, 44], [-11, 62], [1, 70], [12, 54], [21, 38]]) flaeche(c, `M50 ${y - 6 * k} C30 ${y - 8 * k} ${50 - l * k * 0.7} ${y - 4 * k} ${50 - l * k} ${y - 9 * k} C${50 - l * k * 0.7} ${y + 5 * k} 30 ${y + 8 * k} 50 ${y + 6 * k}Z`, col);
  } }), { ruecken: PF('frieda', 0, '#6e0f16'), seite: PF('frieda', 1, '#d42a14'), bauch: PF('frieda', 2, '#ff8a1e'), flosse: '#ff9a24', kopf: '#6f7d3a', glanz: '#ffd23a', linie: '#6e0f16' }, { x: 36, y: 88, s: 1.16, davor: c => {
      // Flammenkamm auf dem Buckel
      for (const [x, y, w, s, col] of [[36, -24, 0.05, 0.36, '#ee5a1c'], [22, -31, -0.15, 0.5, '#ff7a1e'], [4, -30, -0.4, 0.46, '#ff8f24']]) lage(c, x, y, w, s, () => lage(c, -64, -104, 0, 1, () => { F(c, FLAMME, col, { w: 3.6 / s, s: 6, l: 6 }); F(c, KERN, '#ffd23a', { w: 0, s: 0, l: 0 }); }));
    }, zusatz: c => { auge(c, 56, -3, 7.2, '#ffb02e'); F(c, 'M45 -4 C47 -15 64 -14 66 -5 C59 -8 51 -8 45 -4Z', '#4a5628', { w: 2.6, s: 0, l: 1.5 }); wimpern(c, 56, -4, 9, 4); L(c, 'M74 12 Q64 17 52 11', INK, 3.4); flaeche(c, 'M66 14 l3 -1 l0 5Z M60 14.500 l3 0 l-1 5Z', '#fff6e0'); punkte(c, [[48, 6], [53, 9], [47, 12]], '#ffb02e', 1.8); } });

  // ---------- Strandgut ----------

  D['gut:flasche'] = { z: c => lage(c, 64, 64, -0.62, 1, () => {
    F(c, 'M-50 -24 H8 C24 -24 26 -10 40 -9 H52 V9 H40 C26 10 24 24 8 24 H-50 C-58 24 -60 18 -60 12 V-12 C-60 -18 -58 -24 -50 -24Z', '#8fc9a4', { s: 7, l: 0, w: 4.6, tup: 0.08, dunkel: '#2f6d52', in: () => {
      // Brief mit Siegel schimmert durchs Glas
      F(c, 'M-46 -13 L6 -15 V13 L-46 15Z', '#fbeec2', { w: 3, s: 3, l: 0, in: () => L(c, 'M-40 -6 H-26 M-40 2 H-28 M-8 -7 H4 M-8 1 H2', '#b99a68', 2.4) }); F(c, oval(-17, 1, 8), '#c23a2c', { w: 2.6, s: 2, l: 1.5, tup: 0 });
    } });
    L(c, 'M-48 -17 H-4', '#fffdf0', 5, 0.95); L(c, 'M6 -17 C14 -16 18 -12 22 -9', '#fffdf0', 4, 0.9);
    F(c, eck(46, -12, 8, 24), '#5fa583', { w: 3.6, s: 2, l: 2 }); F(c, 'M54 -8 L70 -9 V9 L54 8Z', '#d99a60', { w: 3.8, s: 3, l: 2 });
  }) };

  D['gut:kiste'] = { z: c => {
    F(c, 'M12 60 C12 32 24 22 64 22 C104 22 116 32 116 60Z', '#c98347', { s: 6, l: 5, w: 4.6, in: () => L(c, 'M8 42 C30 34 98 34 120 42', '#7a4522', 3, 0.7) });
    F(c, eck(12, 62, 104, 50), '#b0703f', { s: 7, l: 3, w: 4.6, in: () => L(c, 'M0 86 H128', '#6f3f22', 3.2, 0.8) });
    for (const x of [26, 86]) { goldig(c, `M${x} 60 C${x} ${40} ${x + (x < 60 ? 3 : -1)} 30 ${x + (x < 60 ? 4 : -2)} 25 H${x + (x < 60 ? 18 : 12)} C${x + 15} 32 ${x + 16} 44 ${x + 16} 60Z`); goldig(c, eck(x, 60, 16, 52)); punkte(c, [[x + 8, 76], [x + 8, 102]], '#8a4f14', 3); }
    F(c, eck(8, 56, 112, 9), '#4a3428', { w: 3.4, s: 0, l: 1 });
    goldig(c, 'M52 54 H76 V76 C76 84 70 86 64 86 C58 86 52 84 52 76Z', { w: 4, s: 4, l: 3 }); flaeche(c, 'M64 62 C70 62 71 68 67 71 L68 79 H60 L61 71 C57 68 58 62 64 62Z', INK);
    // Seegras vom Treiben im Wasser
    R(c, 'M30 26 C16 32 20 50 10 60 C4 70 12 82 6 94', '#7f9a48', 5.5, 4); R(c, 'M44 23 C34 30 36 42 28 50', '#a3b858', 4.6, 4);
  } };

  D['gut:dose'] = { z: c => {
    lage(c, 100, 24, 0.55, 1, () => { F(c, oval(0, 0, 30, 24), '#cdd3cb', { s: 4, l: 4 }); L(c, oval(0, 0, 21, 16), '#8d9894', 2.8); }); // Deckel
    F(c, 'M16 44 V104 C16 120 96 120 96 104 V44Z', '#cdd3cb', { s: 8, l: 4, w: 4.6, in: () => { flaeche(c, 'M10 54 Q56 70 102 54 V96 Q56 112 10 96Z', '#4f9a94'); L(c, 'M10 54 Q56 70 102 54 M10 96 Q56 112 102 96', '#f1f0e4', 3.4); } });
    F(c, oval(56, 44, 40, 13), '#e4e8e0', { s: 2, l: 2 }); F(c, oval(56, 45, 32, 8.5), '#5b3a26', { w: 3, s: 0, l: 0 });
    F(c, oval(56, 84, 26, 15), '#f6e6c2', { w: 3.2, s: 2, l: 0 }); R(c, 'M40 88 C44 74 50 74 54 84 C58 94 64 90 68 79', '#ec8d86', 5, 3.6);
    R(c, 'M34 46 C28 28 40 26 42 16', '#dc7a78', 8.5, 5); R(c, 'M56 47 C60 32 48 24 58 12 C66 2 78 10 74 22', '#ec8d86', 10, 5); flaeche(c, oval(75, 16, 2.4), INK);
  } };

  D['gut:stiefel'] = { z: c => {
    F(c, 'M28 20 C40 14 62 14 72 20 L72 62 C78 72 92 74 104 78 C116 82 120 94 118 106 H26 C24 80 32 50 28 20Z', '#b56c3e', { s: 9, l: 5, w: 4.6, in: () => { flaeche(c, 'M92 70 C84 82 86 98 92 110 H130 V70Z', '#cf8a52'); L(c, 'M92 72 C84 84 86 98 91 108', '#7a4326', 3); L(c, 'M34 30 C32 52 34 66 32 90', '#7a4326', 2.6, 0.5); } });
    F(c, 'M22 104 H120 V116 H52 L48 122 H22Z', '#4a3a34', { w: 4, s: 2, l: 2.5 });
    F(c, 'M24 14 C40 6 62 6 76 14 L75 27 C60 21 40 21 26 27Z', '#f6e6c2', { w: 3.8, s: 3, l: 2 });
    for (const y of [38, 50, 62]) { L(c, `M56 ${y} L74 ${y + 7} M57 ${y + 8} L73 ${y - 1}`, INK, 6.4); L(c, `M56 ${y} L74 ${y + 7} M57 ${y + 8} L73 ${y - 1}`, '#f6e6c2', 2.8); }
    lage(c, 45, 80, 0.15, 1, () => { F(c, 'M-11 -10 H11 V10 H-11Z', '#e0a83f', { w: 3.2, s: 2, l: 2 }); L(c, 'M-7 -7 v3 M0 -7 v3 M7 -7 v3 M-7 4 v3 M0 4 v3 M7 4 v3', INK, 2.2); });
    R(c, 'M80 70 C92 60 90 84 102 82 C110 82 106 98 112 104', '#8fa84c', 5, 4);
  } };

  D['gut:pfeife'] = { z: c => {
    R(c, 'M6 34 C22 34 28 44 40 58', '#4a3a34', 9, 6); // Mundstück
    F(c, 'M36 50 C48 72 58 80 70 78 L74 108 C56 110 38 96 30 60Z', '#a8502f', { s: 5, l: 4 });
    F(c, 'M66 38 H114 C118 74 112 114 90 114 C66 114 62 74 66 38Z', '#a8502f', { s: 8, l: 5, w: 4.6, in: () => L(c, 'M74 56 C72 78 76 96 84 106', '#d98a5a', 3.4, 0.7) });
    F(c, oval(90, 37, 25, 9), '#e6b552', { s: 2, l: 2.5 }); F(c, oval(90, 37, 17, 5), '#3b2d27', { w: 2.8, s: 0, l: 0 });
    lage(c, 37, 55, 0.95, 1, () => goldig(c, 'M-6 -11 H6 V11 H-6Z', { w: 3.6 }));
    anker(c, 92, 78, 1.05);
    dampf(c, [[84, 26, 18], [98, 24, 20]]);
  } };

  D['gut:loeffel'] = { z: c => lage(c, 64, 64, -0.78, 1, () => {
    F(c, 'M-74 -5 C-76 -9 -70 -11 -64 -9 L20 -6 V6 L-64 9 C-70 11 -76 9 -74 5Z', '#d99f5f', { s: 4, l: 3, w: 4.4, in: () => L(c, 'M-60 1 H-20', '#a86c3c', 2.4, 0.7) });
    F(c, 'M12 -6 C20 -26 44 -29 60 -21 C78 -12 78 12 60 21 C44 29 20 26 12 6Z', '#e8b473', { s: 7, l: 5, w: 4.6 }); F(c, oval(44, 0, 22, 14), '#b0713e', { w: 2.8, s: 0, l: 0, in: () => flaeche(c, oval(48, 4, 17, 9), '#cd8f55') });
    // rote Schleife am Stiel
    lage(c, -12, 0, 0.78, 1, () => { for (const s of [-1, 1]) { F(c, `M0 2 L${s * 5} 27 L${s * 17} 24Z`, '#a83a2c', { w: 3.2, s: 2, l: 1.5 }); F(c, `M0 0 C${s * 6} -16 ${s * 25} -17 ${s * 25} -3 C${s * 25} 11 ${s * 8} 11 0 0Z`, '#d8492f', { w: 3.6, s: 3, l: 2.5 }); } F(c, oval(0, 0, 6.5), '#e8664a', { w: 3.2, s: 2, l: 1.5 }); });
  }) };

  D['gut:kelle'] = { z: c => {
    R(c, 'M108 12 C124 6 126 26 112 26', '#cdd3cb', 5, 5);
    R(c, 'M56 70 L78 46', '#cdd3cb', 8, 6); lage(c, 90, 33, -0.82, 1, () => { F(c, 'M-22 -8 C-10 -11 10 -11 26 -8 V8 C10 11 -10 11 -22 8Z', '#c8432f', { s: 4, l: 4 }); for (const x of [-24, 24]) goldig(c, eck(x - 4, -10, 8, 20)); });
    F(c, 'M4 74 C6 104 24 120 46 120 C70 120 86 104 88 74Z', '#cdd3cb', { s: 10, l: 5, w: 4.6, in: () => L(c, 'M16 86 C20 100 28 108 38 112', '#ffffff', 5, 0.9) });
    F(c, oval(46, 74, 42, 14), '#eceee4', { s: 2, l: 3 }); F(c, oval(46, 75, 33, 9), '#e8963a', { w: 3, s: 0, l: 0 }); flaeche(c, oval(38, 73, 13, 3.6), '#ffce78'); F(c, oval(58, 76, 5.5, 3.4), '#6f9a3e', { w: 2.4, s: 0, l: 0 });
  } };

  // Kennung heißt noch messer, gemeint ist Köchin Amiras Gewürzdose
  D['gut:messer'] = { z: c => {
    F(c, 'M20 54 H108 V106 L94 118 H34 L20 106Z', '#e39632', { s: 8, l: 4, w: 4.6, in: () => L(c, 'M38 50 V122 M90 50 V122', '#a8621c', 3) });
    F(c, 'M18 54 C20 26 44 16 64 16 C84 16 108 26 110 54Z', '#4f9a94', { s: 7, l: 5, w: 4.6, in: () => L(c, 'M38 56 C40 36 52 22 64 14 M90 56 C88 36 76 22 64 14', '#2f6a68', 3) });
    punkte(c, [[28, 44], [46, 42], [64, 41], [82, 42], [100, 44]], INK, 4.8); punkte(c, [[28, 44], [46, 42], [64, 41], [82, 42], [100, 44]], '#f6e6c2', 3);
    goldig(c, 'M14 50 H114 V61 H14Z', { w: 3.8 }); goldig(c, 'M24 106 H104 L94 119 H34Z', { w: 3.8 }); goldig(c, oval(64, 12, 8.5), { w: 3.8 });
    F(c, eck(43, 67, 42, 34), '#fbeecb', { w: 3.4, s: 2, l: 0 }); // Schild mit Chilischote
    F(c, 'M72 76 C74 90 62 98 49 94 C58 92 62 86 62 77 C64 72 71 71 72 76Z', '#dc3a2c', { w: 3, s: 2.5, l: 2 }); R(c, 'M67 75 C67 71 70 70 73 70', '#5f8f3a', 3, 3);
  } };

  D['gut:lupe'] = { z: c => {
    lage(c, 86, 87, 0.785, 1, () => { goldig(c, eck(-14, -8, 16, 16), { w: 4 }); F(c, 'M0 -9 C12 -13 20 -8 30 -10 C44 -12 50 -8 50 0 C50 8 44 12 30 10 C20 8 12 13 0 9Z', '#9a5238', { s: 4, l: 4, w: 4.4 }); });
    F(c, oval(50, 50, 38), '#cdeef0', { w: 0, s: 6, l: 0, tup: 0.06, dunkel: '#5a9aa8', in: () => lage(c, 54, 56, -0.2, 0.52, () => bratfisch(c, '#f0743a', { w: 6.5 })) });
    L(c, oval(50, 50, 38), INK, 16); L(c, oval(50, 50, 38), '#e6b23c', 8.5); L(c, 'M17 40 C22 24 34 15 48 14', '#fff0b8', 3.4, 0.95);
    L(c, 'M26 48 C28 38 34 30 42 27', '#ffffff', 6, 0.95); L(c, 'M27 60 v1', '#ffffff', 5.5, 0.95);
  } };

  D['gut:monokel'] = { z: c => {
    const p = [[86, 62], [100, 72], [108, 88], [100, 104], [82, 111], [62, 110], [44, 112]]; // Kette mit Quaste
    let d = `M${p[0][0]} ${p[0][1]}`; for (let i = 1; i < p.length; i++) d += ` L${p[i][0]} ${p[i][1]}`;
    L(c, d, INK, 7.5); c.save(); c.setLineDash([0.1, 7.2]); L(c, d, '#ffd766', 6.4); c.restore();
    F(c, 'M44 106 L22 100 L12 118 L24 126 L46 120Z', '#7f5a9c', { w: 3.6, s: 3, l: 2.5, in: () => L(c, 'M38 112 L16 108 M38 116 L18 118', '#4d3168', 2.4) }); goldig(c, oval(46, 113, 6.5));
    F(c, oval(52, 50, 36), '#d6f0f4', { w: 0, s: 7, l: 0, tup: 0.06, dunkel: '#6a9ab8' });
    L(c, oval(52, 50, 38), INK, 17); L(c, oval(52, 50, 38), '#f6c93c', 9.5); L(c, 'M18 42 C22 26 34 16 48 14', '#fff6c8', 3.6, 0.95);
    goldig(c, 'M38 4 H66 L63 16 H41Z', { w: 3.6 }); goldig(c, 'M38 96 H66 L63 84 H41Z', { w: 3.6 });
    L(c, 'M32 60 L60 30 M44 66 L66 43', '#ffffff', 7, 0.9); goldig(c, oval(89, 60, 6), { w: 3.6 });
  } };

  // ---------- Zeichen für Ausbau, Räuchern und Berühmtheiten ----------

  D['ui:bauplan'] = { z: c => {
    lage(c, 60, 62, -0.08, 1, () => {
      F(c, 'M-48 -44 H50 V46 H-48Z', '#3f7fb8', { s: 6, l: 4, w: 4.6, in: () => { for (let q = -44; q < 52; q += 14) L(c, `M${q} -50 V50 M-50 ${q} H54`, '#8fc0e4', 1.8, 0.5); } });
      L(c, 'M-34 2 L0 -28 L34 2 M-24 -4 V32 H24 V-4 M-7 32 V12 H7 V32', '#ffffff', 5);
      F(c, 'M-56 -46 C-56 -53 -42 -53 -42 -46 V46 C-42 53 -56 53 -56 46Z', '#7ab0dc', { w: 4.2, s: 4, l: 3 }); // eingerollter Rand
    });
    lage(c, 98, 98, -0.8, 1, () => { F(c, 'M-34 -8 H18 V8 H-34Z', '#f6c12f', { w: 4, s: 4, l: 3 }); F(c, 'M-46 0 L-33 -8 V8Z', '#f3d3a0', { w: 3.6, s: 2, l: 1 }); flaeche(c, 'M-47 0 L-40 -4 V4Z', INK); F(c, eck(16, -8, 12, 16), '#e8664a', { w: 3.6, s: 3, l: 2 }); });
  } };
  D['ui:hammer'] = { z: c => lage(c, 62, 66, 0.72, 1, () => {
    F(c, 'M-8 -28 H8 L10 58 C10 66 -10 66 -10 58Z', '#d99a55', { s: 5, l: 4, w: 5, in: () => L(c, 'M-2 -10 V30', '#a0652f', 2.6, 0.7) }); F(c, 'M-10 34 H10 V58 C10 66 -10 66 -10 58Z', '#c8432f', { s: 4, l: 3, w: 4.4 });
    F(c, 'M-40 -54 H-24 L-20 -50 H14 C28 -50 40 -46 48 -32 C38 -36 28 -34 20 -28 H-20 L-24 -24 H-40Z', '#aebabf', { s: 7, l: 5, w: 5 });
  }) };
  // Für 20 px: zwei dicke Rauchfahnen über einem Stück Glut, sonst nichts
  D['ui:rauch'] = { rand: 2, z: c => {
    for (const d of ['M42 82 C14 62 62 46 40 14', 'M86 82 C58 62 106 46 84 14']) { L(c, d, INK, 33); L(c, d, '#fff3dc', 19); L(c, d, '#e2cfae', 6, 0.55); }
    F(c, 'M10 100 C10 88 24 82 34 88 C42 78 58 78 64 86 C72 78 88 78 94 88 C106 82 118 90 118 100 C118 116 102 120 64 120 C26 120 10 116 10 100Z', '#e8702a', { w: 8, s: 7, l: 6, dunkel: '#8f2f1c', in: () => punkte(c, [[40, 102], [66, 98], [90, 103]], '#ffd24a', 7) });
  } };
  D['ui:trophaee'] = { z: c => {
    F(c, 'M10 26 C30 26 48 20 64 10 C80 20 98 26 118 26 C120 72 100 104 64 120 C28 104 8 72 10 26Z', '#8a4a2c', { s: 9, l: 6, w: 5 });
    F(c, 'M21 35 C38 34 52 29 64 22 C76 29 90 34 107 35 C107 70 92 94 64 108 C36 94 21 70 21 35Z', '#b8703f', { w: 3, s: 0, l: 0 });
    lage(c, 67, 58, -0.2, 1.06, () => bratfisch(c, '#ffd040', { w: 4.6, flosse: '#f0a81c' }));
    goldig(c, 'M42 84 H86 V98 H42Z', { w: 3.6 }); L(c, 'M50 91 H78', '#8a4f14', 3);
    funkeln(c, [[104, 30, 12], [24, 80, 9]]);
  } };
  D['ui:fragefisch'] = { z: c => {
    // nur der Umriss eines dicken Fischs, wie ein Schatten im Wasser
    F(c, 'M116 58 C108 32 82 22 60 26 C66 14 58 8 46 8 C40 16 38 24 36 34 C30 38 26 44 22 50 C16 40 10 34 2 32 C6 50 6 74 2 94 C12 92 18 84 23 76 C32 94 48 102 60 102 C58 112 64 118 74 120 C80 114 82 106 82 99 C100 94 112 80 116 66Z', '#4d6f86', { s: 9, l: 6, w: 5.4, tup: 0.1, dunkel: '#22384c' });
    R(c, 'M52 50 C52 32 84 32 82 52 C82 64 67 62 67 74', '#fff3d8', 9.5, 7.5); flaeche(c, oval(67, 88, 8.4), INK); flaeche(c, oval(67, 88, 5), '#fff3d8');
  } };
  D['ui:sprung'] = { z: c => {
    F(c, oval(64, 104, 58, 18), '#4f9cc8', { s: 4, l: 3, w: 4.6 }); L(c, oval(64, 103, 42, 11), '#e8f8f8', 4.4); L(c, oval(64, 103, 25, 5.5), '#a8dcec', 3.6);
    // Schwall zu beiden Seiten
    beide(c, () => F(c, 'M44 104 C32 98 22 88 20 72 C30 76 36 80 40 86 C40 78 42 72 46 66 C52 80 56 92 56 104Z', '#d6f2f8', { w: 3.8, s: 3, l: 2 }));
    lage(c, 66, 50, -0.95, 0.98, () => bratfisch(c, '#f0743a', { w: 4.8, in: () => flaeche(c, 'M-50 5 C-10 8 20 8 60 4 V30 H-50Z', '#ffd9a0') }));
    for (const q of [[18, 52, 5], [32, 34, 4], [106, 62, 5], [114, 44, 3.6]]) { L(c, oval(q[0], q[1], q[2]), INK, 6); flaeche(c, oval(q[0], q[1], q[2]), '#d6f2f8'); }
  } };

  const FRAGE = { z: c => {
    F(c, 'M24 24 C44 16 84 16 104 24 C112 44 112 84 104 104 C84 112 44 112 24 104 C16 84 16 44 24 24Z', '#d9bd8a', { s: 8 });
    R(c, 'M46 50 C46 28 84 28 82 50 C82 64 64 62 64 78', '#fff3d8', 9, 7); flaeche(c, oval(64, 95, 8), INK); flaeche(c, oval(64, 95, 4.8), '#fff3d8');
  } };

  // ---------- Ausgabe ----------

  function leinwand(n) { const k = document.createElement('canvas'); k.width = k.height = n; return k; }

  // Misst ein Symbol und verkleinert oder verschiebt es, falls es an den Rand stößt
  const passung = new Map();
  function einpassen(id, e) {
    if (passung.has(id)) return passung.get(id);
    const n = 192, k = leinwand(n), c = k.getContext('2d', { willReadFrequently: true });
    K = 1; VX = VY = 32; zufall = rng(saat(id)); c.translate(32, 32); e.z(c); if (e.danach) e.danach(c);
    const d = c.getImageData(0, 0, n, n).data, rand = 2 + (e.rand || 1.5); let x0 = n, y0 = n, x1 = 0, y1 = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (d[(y * n + x) * 4 + 3] > 20) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
    const s = Math.min(1, (128 - 2 * rand) / Math.max(x1 - x0, y1 - y0)), mitte = (a, b) => 64 - ((a + b) / 2 - 32) * s;
    const q = { s, x: mitte(x0, x1), y: mitte(y0, y1) };
    passung.set(id, q); return q;
  }

  // Zeichnet ein Symbol und zieht außen herum eine geschlossene Kontur
  function malen(id, n) {
    const e = Object.prototype.hasOwnProperty.call(D, id) ? D[id] : FRAGE;
    const bild = leinwand(n), b = bild.getContext('2d'), aus = leinwand(n), a = aus.getContext('2d'), form = leinwand(n), f = form.getContext('2d');
    const q = einpassen(id, e); K = n / 128 * q.s; VX = q.x * n / 128; VY = q.y * n / 128; zufall = rng(saat(id));
    b.setTransform(K, 0, 0, K, VX, VY); e.z(b);
    f.drawImage(bild, 0, 0); f.globalCompositeOperation = 'source-in'; f.fillStyle = INK; f.fillRect(0, 0, n, n);
    if (e.davor) { a.save(); a.scale(n / 128, n / 128); e.davor(a); a.restore(); }
    const r = (e.rand || 1.5) * K;
    for (let i = 0; i < 16; i++) a.drawImage(form, Math.cos(i * TAU / 16) * r, Math.sin(i * TAU / 16) * r);
    a.drawImage(bild, 0, 0);
    if (e.danach) { a.save(); a.setTransform(K, 0, 0, K, VX, VY); e.danach(a); a.restore(); }
    return aus;
  }

  const gemerkt = new Map();
  window.SYMBOLE = {
    ids: Object.keys(D),
    url(id) {
      id = String(id); const k = Object.prototype.hasOwnProperty.call(D, id) ? id : '?';
      if (!gemerkt.has(k)) gemerkt.set(k, malen(k, 128).toDataURL('image/png'));
      return gemerkt.get(k);
    },
    // Kleine Größen werden größer gemalt und sauber verkleinert
    canvas(id, size) {
      const n = Math.max(1, Math.round(size) || 128), k = Math.max(1, Math.ceil(128 / n)), g = malen(String(id), n * k);
      if (k === 1) return g;
      const z = leinwand(n), c = z.getContext('2d'); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(g, 0, 0, n, n);
      return z;
    }
  };
})();
