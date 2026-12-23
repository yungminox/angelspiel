/* automat.js - Spielautomat "Anglerglück" mit drei Walzen unter eigenem Schindeldach. Klassisches Script, setzt makeAutomat.
 * Braucht beim Bauen window.SYMBOLE (symbole.js) für die Walzenbilder.
 *
 * makeAutomat({THREE,C}) -> {group,update(dt),drehe([a,b,c]),stopp(nr),hebel(),feiere(0..3),bereit,licht(0..1),colliders,punkt,dispose()}
 *   Ursprung am Boden in der Mitte, Vorderseite nach lokal +z. Symbole: 0 stiefel, 1 wurm, 2 forelle, 3 lachs, 4 stern, 5 krone.
 *   drehe startet alle Walzen, stopp(0..2) (0 = links) lässt eine Walze in 0,34 s einrasten. Ohne stopp dreht sie weiter.
 *   punkt und colliders in lokalen Koordinaten. */
(function () {
  'use strict';
  const PI = Math.PI, TAU = PI * 2, Q = PI / 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const TEAL = '#4f8d8a', TEALD = '#3c6d6c', CREAM = '#f6e6c2', RUST = '#bf4f36', INK = '#4a3830', DARK = '#3b2d27', BRASS = '#e0ae4a', BRASSH = '#f3cf72', CHROME = '#d9d6c6', NUSS = '#b57a4c', NUSSD = '#8a5a3a', LACHS = '#ee7a45';
  const SLOT = ['stiefel', 'wurm', 'forelle', 'lachs', 'stern', 'krone'];
  // Jede Walze trägt alle sechs Bilder in eigener Reihenfolge
  const FOLGE = [[5, 0, 3, 1, 4, 2], [5, 2, 0, 4, 1, 3], [5, 1, 2, 0, 3, 4]];
  const GRUND = ['#fbf3dc', '#f6e8c6'];

  /* ---------- Malhilfen ---------- */
  const makeRnd = seed => { let s = seed; const f = () => { s = s * 16807 % 2147483647; return s / 2147483647; }; f.r = (a, b) => a + (b - a) * f(); f.pick = a => a[Math.floor(f() * a.length)]; return f; };
  function dabs(g, rnd, x, y, w, h, n, cols, len, wid, ang, al) {
    g.save(); g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = ang + rnd.r(-.35, .35), l = len * rnd.r(.5, 1.4), px = x + rnd() * w, py = y + rnd() * h;
      g.globalAlpha = al * rnd.r(.5, 1); g.strokeStyle = rnd.pick(cols); g.lineWidth = wid * rnd.r(.5, 1.4);
      g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + Math.cos(a) * l * .5, py + Math.sin(a) * l * .5 + rnd.r(-3, 3), px + Math.cos(a) * l, py + Math.sin(a) * l); g.stroke();
    }
    g.restore();
  }
  // Handgemalter Schriftzug, unabhängig von installierten Schriften. Einheit = x-Höhe, y nach oben.
  const O = (x, y, a, b) => [['M', x + a, y], ['C', x + a, y + b * .56, x + a * .56, y + b, x, y + b], ['C', x - a * .56, y + b, x - a, y + b * .56, x - a, y], ['C', x - a, y - b * .56, x - a * .56, y - b, x, y - b], ['C', x + a * .56, y - b, x + a, y - b * .56, x + a, y]];
  const GLYPH = {
    A: [1.32, [['M', 0, 0], ['L', .56, 1.72], ['L', 1.1, 0], ['M', .2, .56], ['L', .92, .6]]],
    n: [1.0, [['M', .04, 0], ['L', .04, .96], ['M', .05, .55], ['C', .16, 1.06, .7, 1.16, .7, .55], ['L', .72, 0]]],
    g: [1.08, [...O(.38, .5, .37, .47), ['M', .76, .95], ['L', .74, -.18], ['C', .7, -.68, .08, -.62, .06, -.3]]],
    l: [.52, [['M', .08, 1.72], ['L', .06, .28], ['C', .08, 0, .2, -.02, .3, .06]]],
    e: [.97, [['M', .1, .5], ['L', .7, .56], ['C', .72, 1.14, .02, 1.16, .02, .48], ['C', .04, -.12, .56, -.1, .76, .2]]],
    r: [.72, [['M', .04, 0], ['L', .04, .96], ['M', .05, .55], ['C', .14, .92, .34, 1.04, .55, .9]]],
    'ü': [1.02, [['M', .04, .96], ['L', .04, .42], ['C', .06, -.15, .62, -.12, .7, .4], ['M', .7, .96], ['L', .72, 0], ['M', .19, 1.36], ['L', .2, 1.4], ['M', .55, 1.37], ['L', .56, 1.41]]],
    c: [.9, [['M', .66, .8], ['C', .46, 1.1, .02, 1.04, .02, .48], ['C', .02, -.08, .5, -.14, .7, .16]]],
    k: [.82, [['M', .06, 1.72], ['L', .04, 0], ['M', .62, .95], ['L', .08, .44], ['M', .26, .6], ['L', .7, 0]]]
  };
  const wordW = w => [...w].reduce((t, c) => t + GLYPH[c][0], 0) - .1;
  function word(g, w, x, y, h, col, lw, arch) { // Mitte x, Grundlinie y, x-Höhe h
    const W = wordW(w); let o = -W / 2; g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = col; g.lineWidth = lw * h;
    const X = v => x + v * h, Y = (u, v) => y - (v + arch * (1 - (u / (W / 2)) ** 2)) * h;
    for (const c of w) {
      g.beginPath(); for (const s of GLYPH[c][1]) { const a = []; for (let i = 1; i < s.length; i += 2) a.push(X(o + s[i]), Y(o + s[i], s[i + 1])); g[{ M: 'moveTo', L: 'lineTo', C: 'bezierCurveTo' }[s[0]]](...a); }
      g.stroke(); o += GLYPH[c][0];
    }
    g.restore();
  }

  /* ---------- Bild des Gehäuses: Felder [x, y, b, h] in Pixeln ---------- */
  const FELD = { schild: [0, 0, 1024, 384], bild: [0, 384, 512, 512], wood: [512, 384, 512, 512], plain: [0, 896, 512, 128], band: [512, 896, 512, 128] };
  function malGehaeuse(C) {
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), rnd = makeRnd(7219);
    const feld = (n, fn) => { const f = FELD[n]; g.save(); g.beginPath(); g.rect(...f); g.clip(); g.translate(f[0], f[1]); fn(f[2], f[3]); g.restore(); };
    feld('plain', (w, h) => { g.fillStyle = '#f1ece4'; g.fillRect(0, 0, w, h); dabs(g, rnd, 0, 0, w, h, 110, ['#ffffff', '#ddd3c8', '#fff6e6', '#e6ddd2'], 60, 13, -.5, .5); });
    feld('wood', (w, h) => { g.drawImage(C.S.draw('wood', 512), 0, 0); g.globalAlpha = .5; g.fillStyle = '#f2e0be'; g.fillRect(0, 0, w, h); });
    feld('schild', (w, h) => { // Sonnenstrahlen, Schriftzug, Wellen
      g.fillStyle = '#c4523a'; g.fillRect(0, 0, w, h); g.fillStyle = '#d4694a';
      for (let i = 0; i < 26; i += 2) { const a = PI + i / 26 * PI, b = PI + (i + 1) / 26 * PI; g.beginPath(); g.moveTo(w / 2, h + 40); g.lineTo(w / 2 + Math.cos(a) * 900, h + 40 + Math.sin(a) * 900); g.lineTo(w / 2 + Math.cos(b) * 900, h + 40 + Math.sin(b) * 900); g.fill(); }
      dabs(g, rnd, 0, 0, w, h, 170, ['#de8059', '#ab4230', '#c95c41'], 80, 18, -.4, .3);
      const H = 760 / wordW('Anglerglück'), y = 292; word(g, 'Anglerglück', w / 2 + 6, y + 9, H, '#5a2119', .46, .55); word(g, 'Anglerglück', w / 2, y, H, '#5a2119', .4, .55); word(g, 'Anglerglück', w / 2, y, H, '#ffe9b0', .25, .55); word(g, 'Anglerglück', w / 2 - 3, y - 4, H, '#fffbe8', .08, .55);
      g.lineCap = 'round'; for (const [yy, col] of [[374, '#3c6d6c'], [386, '#7fb8b0']]) { g.fillStyle = col; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, yy - 14 - Math.abs(Math.sin(x / 41 + yy)) * 17); g.lineTo(w, h); g.fill(); }
    });
    feld('bild', (w, h) => { // springender Lachs vor Abendsonne und Bergen, Krone darüber
      g.fillStyle = '#f3c477'; g.fillRect(0, 0, w, h); dabs(g, rnd, 0, 0, w, 330, 110, ['#f8d694', '#eeb263', '#fbe2ac'], 110, 24, -.08, .5);
      g.fillStyle = '#fdeebb'; g.beginPath(); g.arc(256, 222, 150, 0, TAU); g.fill(); g.fillStyle = '#fff8dc'; g.beginPath(); g.arc(256, 222, 122, 0, TAU); g.fill();
      const berg = (p, col) => { g.fillStyle = col; g.beginPath(); p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...q)); g.fill(); };
      berg([[-10, 380], [70, 214], [112, 262], [150, 236], [236, 380]], '#8aa79b'); berg([[70, 214], [46, 262], [66, 254], [82, 272], [96, 246]], '#fdf4dc'); berg([[292, 380], [380, 246], [414, 276], [450, 222], [530, 380]], '#7b9b91'); berg([[450, 222], [430, 256], [450, 250], [464, 266], [474, 268]], '#fdf4dc');
      const welle = (y, a, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 6) g.lineTo(x, y - Math.abs(Math.sin(x / 46 + a)) * 26); g.lineTo(w, h); g.fill(); };
      welle(380, 0, '#3f7f80');
      const krone = window.SYMBOLE.canvas('slot:krone', 150), fisch = window.SYMBOLE.canvas('slot:lachs', 340); g.drawImage(fisch, 74, 106); g.drawImage(krone, 306, 40);
      welle(438, 1.1, '#5a9f9c'); welle(486, .3, '#8cc4ba'); dabs(g, rnd, 0, 420, w, 80, 40, ['#b8ded2', '#4a8c8a', '#d6efe2'], 60, 7, 0, .6);
    });
    feld('band', (w, h) => { // Zierleiste: Wellen und Punkte
      g.fillStyle = '#f4e3ba'; g.fillRect(0, 0, w, h); dabs(g, rnd, 0, 0, w, h, 40, ['#fff3d6', '#e7d1a6'], 80, 14, 0, .5); g.lineCap = 'round';
      for (const [d, col, lw] of [[7, '#7a3524', 26], [0, '#bf4f36', 22]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); for (let x = -10; x <= w + 10; x += 6) g.lineTo(x, h / 2 + d + Math.sin(x / w * TAU * 4) * 24); g.stroke(); }
      for (let i = 0; i < 8; i++) { g.fillStyle = '#4f8d8a'; g.beginPath(); g.arc((i + .5) * w / 8, h / 2 + (i % 2 ? -30 : 30), 12, 0, TAU); g.fill(); }
    });
    return c;
  }

  /* ---------- Walzenbild: links drei scharfe Streifen, rechts dieselben verwischt ---------- */
  const ZW = 170;
  function malWalzen() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d'), H = 1024 / 6;
    for (let r = 0; r < 3; r++) {
      const s = document.createElement('canvas'); s.width = ZW; s.height = 1024; const q = s.getContext('2d');
      FOLGE[r].forEach((k, i) => { // Platz i steht i Sechstel über dem unteren Bildrand
        const y = 1024 - (i + 1) * H; q.fillStyle = GRUND[i % 2]; q.fillRect(0, y, ZW, H + 1); q.fillStyle = '#d9bd8a'; q.fillRect(0, y - 2, ZW, 4);
        q.drawImage(window.SYMBOLE.canvas('slot:' + SLOT[k], 150), (ZW - 150) / 2, y + (H - 150) / 2);
      });
      q.fillStyle = 'rgba(120,80,50,.28)'; q.fillRect(0, 0, 4, 1024); q.fillRect(ZW - 4, 0, 4, 1024);
      g.drawImage(s, r * ZW, 0);
      const n = 26, x = (r + 3) * ZW; g.save(); g.beginPath(); g.rect(x, 0, ZW, 1024); g.clip();
      for (let i = 0; i < n; i++) { const o = (i / (n - 1) - .5) * H * 1.15; g.globalAlpha = 1 / (i + 1); for (const w of [-1024, 0, 1024]) g.drawImage(s, x, o + w); }
      g.restore();
    }
    return c;
  }

  /* ---------- Bausatz: Teile sammeln und verschmelzen. Lage p = [x,y,z,rx,ry,rz] oder Matrix ---------- */
  function builder(THREE, C, seed) {
    const list = [], rnd = makeRnd(seed); let base = new THREE.Matrix4(), glow = [0, 0];
    const mat = p => p.isMatrix4 ? p : C.mat4(...p);
    const B = {
      rnd,
      at(...p) { base = p.length ? mat(p.length === 1 ? p[0] : p) : new THREE.Matrix4(); return B; },
      glow(a = 0, b = 0) { glow = [a, b]; return B; }, // 1 Birne mit Nummer, 2 Leuchtschild
      add(g, p = [0, 0, 0], c = '#ffffff', q = 'plain') {
        const u = g.attributes.uv, f = FELD[q]; for (let i = 0; i < u.count; i++) u.setXY(i, (f[0] + 3 + (f[2] - 6) * clamp(u.getX(i), 0, 1)) / 1024, 1 - (f[1] + 3 + (f[3] - 6) * clamp(1 - u.getY(i), 0, 1)) / 1024);
        g = C.prep(g, c, base.clone().multiply(mat(p))); g.userData.glow = glow; list.push(g); return B;
      },
      box(d, p, c, q) { // längste Kante läuft mit der Maserung
        const g = new THREE.BoxGeometry(...d), P = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, m = Math.min(1, Math.max(...d) / 2), ou = rnd.r(m / 2, 1 - m / 2), ov = rnd.r(m / 2, 1 - m / 2);
        for (let i = 0; i < P.count; i++) { const a = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs), x = a.indexOf(Math.max(...a)), v = [P.getX(i), P.getY(i), P.getZ(i)], s = [0, 1, 2].filter(e => e !== x).sort((e, f) => d[f] - d[e]); u.setXY(i, v[s[0]] / 2 + ou, v[s[1]] / 2 + ov); }
        return B.add(g, p, c, q);
      },
      wood(d, p, c = NUSS) { return B.box(d, p, c, 'wood'); },
      cyl(r1, r2, h, p, c, s = 12, q) { return B.add(new THREE.CylinderGeometry(r1, r2, h, s), p, c, q); },
      ball(r, p, c, a = 10, b = 7) { return B.add(new THREE.SphereGeometry(r, a, b), p, c); },
      soft(d, p, c, e = .6, s = 9) { const g = new THREE.SphereGeometry(1, s, Math.round(s * .7)), a = g.attributes.position, f = v => Math.sign(v) * Math.pow(Math.abs(v), e); for (let i = 0; i < a.count; i++) a.setXYZ(i, f(a.getX(i)) * d[0] / 2, f(a.getY(i)) * d[1] / 2, f(a.getZ(i)) * d[2] / 2); g.computeVertexNormals(); return B.add(g, p, c); },
      shape(pts, depth, p, c, q) { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(e => new THREE.Vector2(...e))), { depth, bevelEnabled: false }), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 2 + .5, u.getY(i) / 2); return B.add(g, p, c, q); },
      geo() {
        const g = C.merge(list), a = new Float32Array(g.attributes.position.count * 2); let o = 0;
        for (const e of list) for (let i = e.attributes.position.count; i--;) { a[o++] = e.userData.glow[0]; a[o++] = e.userData.glow[1]; }
        g.setAttribute('glow', new THREE.BufferAttribute(a, 2)); return g;
      }
    };
    return B;
  }

  const FISCH = [[-.5, 0], [-.4, .09], [-.24, .17], [0, .2], [.22, .12], [.34, .05], [.55, .2], [.49, 0], [.55, -.2], [.34, -.05], [.22, -.11], [0, -.18], [-.24, -.15], [-.4, -.09]].reverse();
  const STUFEN = [0, 2.6, 3.4, 6.5]; // Dauer der Feiern in Sekunden

  window.makeAutomat = function (options) {
    const { THREE, C } = options, V = C.V, own = [], group = new THREE.Group(); group.name = 'automat';
    const own1 = o => { own.push(o); return o; };
    const bildTex = c => { const t = own1(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

    /* Leuchten steckt im Material: Birnen und Schild über das Attribut glow, ohne eigene Zeichenaufrufe */
    const U = { uL: { value: 0 }, uE: { value: 0 }, uS: { value: 0 }, uF: { value: 0 } }, NB = 21;
    const mat = own1(C.toon({ map: bildTex(malGehaeuse(C)), side: THREE.DoubleSide }, {
      key: 'automat', uniforms: U, vert: 'attribute vec2 glow;varying vec2 vGl;', vertMain: 'vGl=glow;', frag: 'varying vec2 vGl;uniform float uL,uE,uS,uF;',
      mapFrag: `#include <map_fragment>
      if(vGl.x>1.5)totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.82,.55)*(uL*.62+uE*step(2.5,uS)*(.16+.12*sin(uF*4.)));
      else if(vGl.x>.5){float w=.5+.5*cos(uF*6.4+vGl.y*3.14159),l=.5+.5*cos(vGl.y*${(TAU * 3 / NB).toFixed(5)}-uF*5.6);
       float b=mix(.1+.8*uL,uS>2.5?.12+1.1*l*l:.12+.95*w,uE);totalEmissiveRadiance+=vec3(1.,.62,.2)*b;}`
    }));
    const linien = {}, linie = t => linien[t] || (linien[t] = own1(C.outline(t)));
    const mount = (parent, geo, t) => { const m = new THREE.Mesh(own1(geo), mat); m.castShadow = m.receiveShadow = true; parent.add(m); if (t) parent.add(m.userData.line = new THREE.Mesh(geo, linie(t))); return m; };

    /* ================= Gehäuse ================= */
    const B = builder(THREE, C, 5501), r = B.rnd, WY = 1.18, WR = .17, WZ = .062, WA = .19; // Walzen: Höhe, Radius, Tiefe, Abstand
    B.wood([.9, .1, .64], [0, .05, .02], NUSSD).wood([.86, .035, .6], [0, .115, .02], BRASS);
    // Wangen: geschwungene Seiten
    const WANGE = [[-.27, .1], [.27, .1], [.27, .56], [.29, .63], [.35, .69], [.375, .76], [.36, .84], [.3, .93], [.285, 1.0], [.285, 1.42], [.31, 1.47], [.31, 1.56], [.26, 1.62], [-.22, 1.62], [-.27, 1.57]];
    for (const s of [-1, 1]) {
      B.shape(WANGE, .045, [s * .3775 + .0225, 0, 0, 0, -Q, 0], '#c98d5a', 'wood');
      B.box([.014, .36, .36], [s * .404, .36, -.01], TEAL).box([.014, .42, .36], [s * .404, 1.27, -.03], TEAL); // Felder mit Fischen
      for (const y of [.36, 1.3]) B.shape(FISCH.map(p => [p[0] * .27 * -1, p[1] * .34]).reverse(), .012, [s * .41 + .006, y, -.02, 0, -Q, 0], y < 1 ? LACHS : CREAM).ball(.012, [s * .419, y + .012, .068], INK, 6, 5);
    }
    for (let i = 0; i < 4; i++) B.wood([.182, 1.5, .025], [-.273 + i * .182, .86, -.255], i % 2 ? '#a87248' : '#bb8355'); // Rückwand
    B.box([.3, .3, .012], [0, .62, -.27], '#8f5f3e').box([.03, .05, .02], [.11, .62, -.28], BRASS); for (let i = 0; i < 4; i++) B.box([.34, .014, .01], [0, 1.3 + i * .05, -.27], DARK);
    B.wood([.8, .035, .52], [0, 1.62, -.0], '#9d6a44');
    // Front unten mit gemaltem Bild
    for (let i = 0; i < 5; i++) B.wood([.142, .5, .03], [-.284 + i * .142, .37, .24], i % 2 ? '#9f6a43' : '#b17a4d');
    B.add(new THREE.PlaneGeometry(.42, .42), [0, .36, .262], '#ffffff', 'bild');
    for (const s of [-1, 1]) B.box([.47, .025, .022], [0, .36 + s * .222, .264], BRASS).box([.025, .42, .022], [s * .222, .36, .264], BRASS);
    // Auswurf: Bogen, dunkle Öffnung, Messingschale mit Münzen
    B.box([.72, .16, .02], [0, .7, .27], TEAL).box([.3, .085, .012], [0, .7, .278], DARK).box([.36, .022, .03], [0, .752, .285], BRASS);
    B.box([.4, .016, .15], [0, .622, .34], BRASS); B.box([.4, .062, .016], [0, .645, .413, .16, 0, 0], BRASSH); for (const s of [-1, 1]) B.box([.016, .062, .15], [s * .2, .645, .34], BRASS);
    for (const [x, y, z, a, b] of [[-.11, .637, .35, .1, 0], [-.03, .637, .33, -.1, .1], [.05, .637, .36, .08, 0], [.12, .637, .33, 0, -.12], [-.07, .649, .34, .2, .15], [.02, .651, .35, -.18, -.1], [.09, .651, .355, .15, .2], [-.01, .664, .34, .25, 0]]) B.cyl(.033, .033, .01, [x, y, z, a, 0, b], r.pick(['#eec04f', '#e0aa3c', '#f6d272']), 8);
    // Pult: Vorderkante und Schräge, Münzschlitz, zwei Knöpfe
    B.wood([.72, .1, .03], [0, .81, .352], '#c98d5a').wood([.72, .03, .13], [0, .775, .3], NUSSD);
    B.at(0, .9, .325, -.95, 0, 0).wood([.72, .125, .025], [0, 0, 0], CREAM).box([.12, .085, .014], [.23, 0, .016], BRASS).box([.012, .055, .008], [.23, 0, .024], DARK).cyl(.02, .02, .008, [.195, 0, .024, Q, 0, 0], BRASSH, 8);
    for (const [x, c] of [[-.24, RUST], [-.13, TEAL]]) B.cyl(.034, .036, .016, [x, 0, .018, Q, 0, 0], BRASS, 10).cyl(.022, .026, .022, [x, 0, .03, Q, 0, 0], c, 8);
    B.at();
    // Walzenfenster
    B.wood([.72, .1, .03], [0, .98, .262], '#c08552').box([.72, .085, .03], [0, 1.39, .262], CREAM).add(new THREE.PlaneGeometry(.66, .08), [0, 1.392, .279], '#ffffff', 'band'); for (const s of [-1, 1]) B.wood([.075, .32, .03], [s * .3275, WY, .262], '#c08552');
    for (const s of [-1, 1]) B.box([.62, .026, .05], [0, WY + s * .157, .268], BRASS).box([.026, .3, .05], [s * .297, WY, .268], BRASS).box([.018, .3, .04], [s * WA / 2, WY, .262], BRASSH).shape(s < 0 ? [[-.03, -.032], [.036, 0], [-.03, .032]] : [[.03, .032], [-.036, 0], [.03, -.032]], .02, [s * .285, WY, .285], RUST);
    B.box([.62, .5, .012], [0, WY, -.13], DARK).box([.62, .012, .36], [0, WY + .185, .06], DARK).box([.62, .012, .36], [0, WY - .185, .06], DARK);
    B.wood([.88, .05, .09], [0, 1.475, .3], '#c98d5a').box([.89, .016, .1], [0, 1.506, .3], BRASS);
    // Bogenschild
    const SW = .43, SY = 1.51, bogen = (k, w = SW, d = 0) => { const a = PI * k, x = -Math.cos(a) * w; return [x, SY + .13 + Math.sin(a) ** .8 * (.185 + d)]; }, rand = (w, d) => { const p = [[w, SY], [w, SY + .1]]; for (let i = 0; i <= 12; i++) p.push(bogen(1 - i / 12, w, d)); p.push([-w, SY + .1], [-w, SY]); return p; };
    B.shape(rand(SW, 0), .045, [0, 0, .285], '#9f5136');
    { const g = new THREE.ShapeGeometry(new THREE.Shape(rand(SW - .035, -.032).map(p => new THREE.Vector2(...p)))), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / .84 + .5, (p.getY(i) - SY - .005) / .315); B.glow(2).add(g, [0, 0, .334], '#ffffff', 'schild').glow(); }
    // Birnen: links hoch, über den Bogen, rechts hinab
    let nb = 0; const birne = (x, y, z) => B.glow(1, nb++).ball(.021, [x, y, z + .01], '#d9a24a', 6, 4).glow();
    for (let i = 0; i < 4; i++) birne(-.337, 1.06 + i * .08, .284);
    for (let i = 0; i < 13; i++) { const p = bogen(.02 + .96 * i / 12, SW - .017, -.016); birne(p[0], p[1], .336); }
    for (let i = 3; i >= 0; i--) birne(.337, 1.06 + i * .08, .284);
    // Fisch mit Krone obenauf
    for (const s of [-1, 1]) B.cyl(.01, .01, .1, [s * .07, 1.84, .3], BRASS, 6);
    B.shape(FISCH.map(p => [p[0] * .4, p[1] * .42]), .035, [0, 1.925, .283], LACHS).ball(.013, [-.135, 1.94, .32], '#fff6e0', 6, 5).ball(.008, [-.137, 1.94, .331], INK, 5, 4).shape([[-.05, 0], [-.062, .06], [-.026, .032], [0, .078], [.026, .032], [.062, .06], [.05, 0]].reverse(), .03, [-.07, 1.985, .286, 0, 0, .28], BRASSH);

    /* ================= Schindeldach auf zwei Pfosten ================= */
    const PX = .68, PZ = -.08, FY = 2.5, DN = .44, DL = .99; // First, Neigung, Sparrenlänge
    for (const s of [-1, 1]) {
      B.soft([.2, .13, .2], [s * PX, .035, PZ], '#a79c8c', .6, 7).wood([.085, 2.12, .085], [s * PX, 1.08, PZ], '#c99a68');
      B.wood([.07, .07, 1.06], [s * PX, 2.14, .03], '#b98d63'); for (const q of [-1, 1]) B.wood([.045, .42, .045], [s * PX, 1.97, PZ + q * .16, q * .8, 0, 0], '#c79a6a');
      B.at(0, FY, .03, 0, 0, -s * DN).wood([DL, .025, 1.12], [s * DL / 2, -.02, 0], '#8f6544');
      for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) { const w = 1.2 / 7; B.wood([.25, .022, w - .008], [s * (.1 + i * .2), .012 + r.r(0, .006), (j - 3) * w + (i % 2 ? .02 : -.02), r.r(-.03, .03), 0, s * .075], r.pick(['#b8714c', '#a86444', '#c47f56', '#9c6a4c', '#b8714c', '#8f8a52'])); }
      for (const q of [-1, 1]) B.box([DL + .02, .1, .03], [s * DL / 2, -.045, q * .585], CREAM);
      B.at();
    }
    B.wood([1.36, .07, .07], [0, 2.13, PZ], '#c99a68').wood([.065, .34, .065], [0, 2.3, PZ], '#c79a6a');
    for (let i = 0; i < 5; i++) B.wood([.13, .035, .25], [0, FY + .025, .03 + (i - 2) * .235, .03, 0, 0], i % 2 ? '#a86444' : '#8f5a40');
    B.shape(FISCH.map(p => [p[0] * .3, p[1] * .36]), .02, [0, FY - .13, .622], TEAL); // Giebelzier
    for (const [x, z, k] of [[-.62, .1, 0], [.72, .06, 1], [-.75, -.2, 2], [.6, -.24, 3]]) for (let i = 0; i < 4; i++) B.add(new THREE.ConeGeometry(.014, .15 + (i % 3) * .04, 3), [x + r.r(-.05, .05), .07, z + r.r(-.05, .05), r.r(-.3, .3), k, r.r(-.35, .35)], r.pick(['#7d8446', '#94a058', '#69763c']));
    mount(group, B.geo(), .0125).name = 'automat_koerper';

    /* ================= Hebel ================= */
    const hebelG = new THREE.Group(), RUHE = -.22; hebelG.position.set(.47, .99, .06); hebelG.rotation.x = RUHE; group.add(hebelG);
    {
      const H = builder(THREE, C, 77); H.cyl(.06, .068, .06, [-.045, 0, 0, 0, 0, Q], BRASS, 11).cyl(.03, .03, .05, [0, 0, 0, 0, 0, Q], BRASSH, 8).cyl(.013, .017, .4, [.005, .2, 0], CHROME, 6).cyl(.024, .02, .03, [.005, .385, 0], BRASS, 7).ball(.05, [.005, .435, 0], '#d8402c', 11, 7);
      const m = mount(hebelG, H.geo(), .0125); m.castShadow = false; m.name = 'automat_hebel';
    }

    /* ================= Walzen ================= */
    const wTex = bildTex(malWalzen()), wMat = own1(C.toon({ map: wTex, emissive: '#ffffff', emissiveMap: wTex, emissiveIntensity: .16 }, { key: 'walze' }));
    // Winkel phi zeigt nach vorn, wenn rotation.x = phi ist; Platz i liegt um i * 60 Grad
    function walzenGeo(sp) {
      const N = 36, w = .172, pos = [], nor = [], uv = [], idx = [], u0 = (sp * ZW + 1.5) / 1024, u1 = ((sp + 1) * ZW - 1.5) / 1024;
      for (let i = 0; i <= N; i++) { const a = -PI / 6 + i / N * TAU, y = Math.sin(a), z = Math.cos(a); for (const s of [0, 1]) { pos.push((s - .5) * w, y * WR, z * WR); nor.push(0, y, z); uv.push(s ? u1 : u0, i / N); } if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      return own1(C.prep(g, '#ffffff'));
    }
    const TEMPO = 15, DAUER = .34, KNICK = .22, SCHWUNG = .1, winkelVon = (nr, sym) => FOLGE[nr].indexOf(sym) * TAU / 6;
    const walzen = [0, 1, 2].map(nr => {
      const scharf = walzenGeo(nr), wisch = walzenGeo(nr + 3), m = new THREE.Mesh(scharf, wMat); m.position.set((nr - 1) * WA, WY, WZ); m.rotation.x = winkelVon(nr, [3, 5, 2][nr]); m.name = 'automat_walze' + nr; group.add(m);
      return { m, scharf, wisch, art: 'steht', t: 0, v: 0, a: m.rotation.x, a0: 0, v0: 0, ziel: 0, sym: [3, 5, 2][nr] };
    });

    /* ================= Münzen der Feier: ein Instanznetz, sonst unsichtbar ================= */
    const MN = 34, mGeo = (() => { const M = builder(THREE, C, 3); M.cyl(.036, .036, .011, [0, 0, 0], '#f2c24e', 10).cyl(.022, .022, .014, [0, 0, 0], '#fbe08e', 8); return own1(M.geo()); })();
    const mMat = own1(C.toon({ map: mat.map, emissive: '#b0741c', emissiveIntensity: .5 }, { key: 'muenze' })), muenzen = C.inst(group, mGeo, Array.from({ length: MN }, () => new THREE.Matrix4()), mMat, { line: .01, cast: false }), mLinie = muenzen.userData.line; own1(mLinie.material);
    muenzen.name = 'automat_muenzen'; muenzen.instanceMatrix.setUsage(THREE.DynamicDrawUsage); muenzen.visible = mLinie.visible = false;
    const flug = Array.from({ length: MN }, () => ({ p: V(0, 0, 0), v: V(0, 0, 0), t0: 0, w: V(0, 0, 0), aus: 0 })), rnd = makeRnd(90210), mm = new THREE.Matrix4(), mq = new THREE.Quaternion(), me = new THREE.Euler(), mp = V(0, 0, 0), msc = V(1, 1, 1), G = 7.5;
    let anzahl = 0;
    function wirfMuenzen(stufe) {
      anzahl = stufe === 3 ? MN : 12;
      for (let i = 0; i < anzahl; i++) {
        const f = flug[i], regen = stufe === 3 && i >= 14;
        if (regen) { f.p.set(rnd.r(-.6, .6), rnd.r(2.0, 2.12), rnd.r(.42, .54)); f.v.set(rnd.r(-.15, .15), 0, rnd.r(.1, .45)); f.t0 = .5 + (i - 14) * .16; }
        else { f.p.set(rnd.r(-.12, .12), .69, .36); f.v.set(rnd.r(-.7, .7), rnd.r(1.7, 2.7), rnd.r(.3, .95)); f.t0 = .12 + i * (stufe === 3 ? .13 : .09); }
        f.w.set(rnd.r(-9, 9), rnd.r(-5, 5), rnd.r(-9, 9)); f.aus = f.t0 + (regen ? 1.7 : 1.9);
      }
    }
    function setzMuenzen(t) {
      let sichtbar = false;
      for (let i = 0; i < MN; i++) {
        const f = flug[i], u = t - f.t0; let k = 0;
        if (i < anzahl && u > 0 && t < f.aus) {
          const boden = .02, T = (f.v.y + Math.sqrt(f.v.y * f.v.y + 2 * G * (f.p.y - boden))) / G, vb = Math.min(1.5, (G * T - f.v.y) * .34), T2 = 2 * vb / G; // ein Aufprall, dann liegen
          let y, w = u; if (u < T) y = f.p.y + f.v.y * u - G * u * u / 2; else if (u < T + T2) { const q = u - T; y = boden + vb * q - G * q * q / 2; } else { y = boden; w = T + T2; }
          const s = Math.min(u, T) + Math.max(0, Math.min(u - T, T2)) * .4, flach = u < T ? 0 : ss(0, T2, u - T);
          mp.set(f.p.x + f.v.x * s, y, f.p.z + f.v.z * s); me.set(lerp(f.w.x * w, Math.round(f.w.x * w / PI) * PI, flach), f.w.y * w, lerp(f.w.z * w, Math.round(f.w.z * w / PI) * PI, flach));
          k = ss(0, .08, u) * (1 - ss(f.aus - .3, f.aus, t)); sichtbar = true;
        } else if (i < anzahl && u <= 0) sichtbar = true;
        muenzen.setMatrixAt(i, mm.compose(mp, mq.setFromEuler(me), msc.setScalar(Math.max(k, .0001))));
      }
      muenzen.instanceMatrix.needsUpdate = true; muenzen.visible = mLinie.visible = sichtbar;
    }

    /* ================= Ablauf ================= */
    let hT = -1, stufe = 0, fT = 0, lichtK = -1;
    function drehe(erg) {
      walzen.forEach((w, i) => { const s = Math.round(+(erg && erg[i])); w.sym = s >= 0 && s < 6 ? s : 0; if (w.art !== 'dreht') { w.v = 0; w.t = 0; } w.art = 'dreht'; });
    }
    function stopp(nr) {
      const w = walzen[nr]; if (!w || w.art !== 'dreht') return;
      const S = TAU / 6, ziel = winkelVon(nr, w.sym); w.a %= TAU;
      // Nur um ganze Bilder versetzen, damit der Lauf nicht springt; der Restweg bleibt stets ähnlich lang
      const weg = 1.75 + ((ziel - w.a - 1.75) % S + S) % S; w.a0 = ziel - weg; w.ziel = ziel; w.v0 = Math.max(w.v, 8); w.a = w.a0; w.t = 0; w.art = 'rastet'; w.m.rotation.x = w.a; w.m.geometry = w.wisch;
    }
    function dreheWalze(w, dt) {
      w.t += dt;
      if (w.art === 'dreht') {
        w.v = TEMPO * ss(0, .3, w.t); w.a = (w.a + w.v * dt) % TAU; if (w.v > 7) w.m.geometry = w.wisch;
      } else {
        if (w.t > .1) w.m.geometry = w.scharf;
        if (w.t >= DAUER) { w.a = w.ziel; w.v = 0; w.art = 'steht'; }
        else if (w.t < KNICK) { const u = w.t / KNICK, d = w.ziel + SCHWUNG - w.a0, m = Math.min(w.v0 * KNICK, d * 2.8); w.a = w.a0 + (u * u * u - 2 * u * u + u) * m + (3 - 2 * u) * u * u * d; }
        else w.a = w.ziel + SCHWUNG * (1 - ss(KNICK, DAUER, w.t));
      }
      w.m.rotation.x = w.a;
    }
    function feiere(s) {
      stufe = clamp(Math.round(+s || 0), 0, 3); fT = 0; U.uS.value = stufe; U.uE.value = 0; U.uF.value = 0; anzahl = 0;
      if (stufe > 1) wirfMuenzen(stufe); else muenzen.visible = mLinie.visible = false;
    }
    function licht(k) { k = clamp(+k || 0, 0, 1); if (k === lichtK) return; lichtK = k; U.uL.value = k; wMat.emissiveIntensity = lerp(.16, .5, k); wMat.emissive.setRGB(1, lerp(1, .86, k), lerp(1, .62, k)); }
    function update(dt) {
      dt = clamp(dt || 0, 0, .1);
      for (const w of walzen) if (w.art !== 'steht') dreheWalze(w, dt);
      if (hT >= 0) { // ziehen, kurz halten, federnd zurück
        hT += dt; const u = hT - .34; hebelG.rotation.x = RUHE + 1.35 * (hT < .34 ? ss(0, .26, hT) : Math.exp(-7 * u) * Math.cos(u * 11)); if (hT > 1.25) { hT = -1; hebelG.rotation.x = RUHE; }
      }
      if (stufe) {
        fT += dt; const D = STUFEN[stufe]; U.uF.value = fT; U.uE.value = ss(0, .3, fT) * (1 - ss(D - .6, D, fT)); if (stufe > 1) setzMuenzen(fT);
        if (fT >= D) feiere(0);
      }
    }
    licht(0);

    function dispose() { group.removeFromParent(); for (const o of own) o.dispose(); muenzen.dispose(); mLinie.dispose(); }
    return {
      group, update, drehe, stopp, feiere, licht, dispose, hebel() { hT = 0; }, get bereit() { return walzen.every(w => w.art === 'steht'); },
      colliders: [{ x: -.2, z: .03, r: .36 }, { x: .2, z: .03, r: .36 }, { x: -PX, z: PZ, r: .13 }, { x: PX, z: PZ, r: .13 }], punkt: { x: 0, z: .95 }
    };
  };
})();
