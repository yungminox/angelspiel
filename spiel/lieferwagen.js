/* lieferwagen.js - Lieferwagen der "Bergpost" und kleiner Fischstand. Klassisches Script, setzt makeVan und makeStand.
 *
 * makeVan({THREE,C}) -> {group,update(dt,speed,steer),doors(open),setLoad(0..1),driver,honk(),colliders,loadPoint,dispose()}
 *   Ursprung am Boden in der Mitte, FRONT nach lokal +z. Etwa 2.1 breit, 2.2 hoch, 4.8 lang.
 *   speed in m/s (negativ = rückwärts). steer -1..1: positiv lenkt nach lokal +x, also im Sinn von wachsendem rotation.y.
 *   group.position/rotation setzt der Aufrufer, danach update aufrufen (Staub bleibt in der Welt stehen).
 *   Heckklappen sind bei -z. loadPoint und colliders in lokalen Koordinaten; offene Türen haben keine Kollision.
 *   driver ist die Gruppe der Figur am Steuer; driver.wave(true|false|null) erzwingt oder verbietet Winken, null = von selbst.
 * makeStand({THREE,C}) -> {group,update(dt),colliders,sellPoint,setFish(0..6),dispose()}
 *   Ursprung am Boden, Kundenseite nach lokal +z, etwa 1.6 breit. */
(function () {
  'use strict';
  const PI = Math.PI, TAU = PI * 2, Q = PI / 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const TEAL = '#5b9490', TEALD = '#477876', CREAM = '#f3e3bf', RUST = '#b9573a', INK = '#4a3830', DARK = '#3b2d27', BRASS = '#dcaa4c', CHROME = '#d9d6c6', MUST = '#d9a03f', MOSS = '#7d8446', PAPER = '#d3a873', WOOD = '#ecd0a2';

  /* ---------- Malhilfen ---------- */
  const makeRnd = seed => { let s = seed; const f = () => { s = s * 16807 % 2147483647; return s / 2147483647; }; f.r = (a, b) => a + (b - a) * f(); f.pick = a => a[Math.floor(f() * a.length)]; return f; };
  function dabs(g, rnd, x, y, w, h, n, cols, len, wid, ang, al) {
    g.save(); g.lineCap = 'round'; g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < n; i++) {
      const a = ang + rnd.r(-.35, .35), l = len * rnd.r(.5, 1.4), px = x + rnd() * w, py = y + rnd() * h;
      g.globalAlpha = al * rnd.r(.5, 1); g.strokeStyle = rnd.pick(cols); g.lineWidth = wid * rnd.r(.5, 1.4);
      g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + Math.cos(a) * l * .5, py + Math.sin(a) * l * .5 + rnd.r(-3, 3), px + Math.cos(a) * l, py + Math.sin(a) * l); g.stroke();
    }
    g.restore();
  }
  // Vieleck mit runden Ecken als Punktliste (gleiche Form für Bild und Dichtungsschlauch)
  function roundPoly(pts, r, n = 5) {
    const out = [], N = pts.length;
    for (let i = 0; i < N; i++) {
      const p = pts[i], a = pts[(i + N - 1) % N], b = pts[(i + 1) % N], R = p[2] || r, la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
      const s = [p[0] + (a[0] - p[0]) / la * R, p[1] + (a[1] - p[1]) / la * R], e = [p[0] + (b[0] - p[0]) / lb * R, p[1] + (b[1] - p[1]) / lb * R];
      for (let k = 0; k <= n; k++) { const t = k / n, u = 1 - t; out.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]); }
    }
    return out;
  }
  const trace = (g, pts) => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.closePath(); };
  // Handgemalter Schriftzug, unabhängig von installierten Schriften. Einheit = x-Höhe, y nach oben.
  const O = (x, y, a, b) => [['M', x + a, y], ['C', x + a, y + b * .56, x + a * .56, y + b, x, y + b], ['C', x - a * .56, y + b, x - a, y + b * .56, x - a, y], ['C', x - a, y - b * .56, x - a * .56, y - b, x, y - b], ['C', x + a * .56, y - b, x + a, y - b * .56, x + a, y]];
  const GLYPH = {
    B: [1.12, [['M', 0, 0], ['L', .06, 1.62], ['C', 1.05, 1.86, 1.0, .98, .06, .9], ['C', 1.3, .98, 1.15, -.16, 0, 0]]],
    e: [.95, [['M', .1, .5], ['L', .7, .56], ['C', .72, 1.14, .02, 1.16, .02, .48], ['C', .04, -.12, .56, -.1, .76, .2]]],
    r: [.7, [['M', .04, 0], ['L', .04, .96], ['M', .05, .55], ['C', .14, .92, .34, 1.04, .55, .9]]],
    g: [1.05, [...O(.38, .5, .37, .47), ['M', .76, .95], ['L', .74, -.18], ['C', .7, -.68, .08, -.62, .06, -.3]]],
    p: [1.02, [['M', .02, .95], ['L', 0, -.62], ...O(.4, .5, .37, .47)]],
    o: [1.02, O(.4, .5, .38, .47)],
    s: [.84, [['M', .6, .84], ['C', .46, 1.08, .06, 1.02, .08, .74], ['C', .1, .48, .64, .56, .62, .24], ['C', .58, -.1, .1, -.06, .02, .18]]],
    t: [.7, [['M', .28, 1.46], ['L', .26, .28], ['C', .26, -.04, .46, -.06, .64, .08], ['M', 0, .98], ['L', .6, 1.0]]]
  };
  const wordW = w => [...w].reduce((t, c) => t + GLYPH[c][0], 0) - .1;
  function word(g, w, x, y, h, col, lw, arch = 0) { // Mitte x, Grundlinie y, x-Höhe h
    const W = wordW(w); let o = -W / 2; g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = col; g.lineWidth = lw * h;
    const X = v => x + v * h, Y = (u, v) => y - (v + arch * (1 - (u / (W / 2)) ** 2)) * h;
    for (const c of w) {
      g.beginPath(); for (const s of GLYPH[c][1]) { const a = []; for (let i = 1; i < s.length; i += 2) a.push(X(o + s[i]), Y(o + s[i], s[i + 1])); g[{ M: 'moveTo', L: 'lineTo', C: 'bezierCurveTo' }[s[0]]](...a); }
      g.stroke(); o += GLYPH[c][0];
    }
    g.restore();
  }
  function badge(g, x, y, r) { // rundes Zeichen: Berg, Sonne, Umschlag
    g.save(); g.translate(x, y); g.scale(r, r); g.lineJoin = 'round';
    const disc = (R, c) => { g.fillStyle = c; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill(); }; disc(1.0, INK); disc(.95, CREAM); disc(.82, RUST); disc(.77, '#f0c987');
    g.beginPath(); g.arc(0, 0, .77, 0, TAU); g.clip(); g.fillStyle = '#fbeec9'; g.beginPath(); g.arc(.3, -.36, .19, 0, TAU); g.fill();
    g.fillStyle = TEALD; trace(g, [[-1, .4], [-.28, -.5], [.05, -.08], [.3, -.28], [1, .4]]); g.fill();
    g.fillStyle = '#fdf4dc'; trace(g, [[-.28, -.5], [-.52, -.2], [-.38, -.25], [-.27, -.12], [-.15, -.24], [-.06, -.21]]); g.fill();
    g.fillStyle = '#fdf4dc'; g.strokeStyle = INK; g.lineWidth = .055; g.beginPath(); g.rect(-.42, .1, .84, .5); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-.42, .1); g.lineTo(0, .4); g.lineTo(.42, .1); g.stroke();
    g.restore();
  }

  /* ---------- Gemeinsames Material: Bild mit vier Feldern (Pinselfläche, Holz, Kreidetafel, Papier) ---------- */
  const shared = new WeakMap();
  function getKit(THREE, C) {
    let k = shared.get(C); if (k) { k.refs++; return k; }
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), rnd = makeRnd(4177);
    g.fillStyle = '#f1ece4'; g.fillRect(0, 0, 512, 512); dabs(g, rnd, 0, 0, 512, 512, 420, ['#ffffff', '#ddd3c8', '#fff6e6', '#e6ddd2'], 60, 15, -.6, .5);
    g.save(); g.beginPath(); g.rect(512, 0, 512, 512); g.clip(); g.drawImage(C.S.draw('wood', 512), 512, 0); g.globalAlpha = .56; g.fillStyle = '#f2e0be'; g.fillRect(512, 0, 512, 512); g.restore();
    g.save(); g.beginPath(); g.rect(512, 512, 512, 512); g.clip(); g.fillStyle = '#f4e9d6'; g.fillRect(512, 512, 512, 512); dabs(g, rnd, 512, 512, 512, 512, 240, ['#fff8ea', '#e2d2b8', '#ead9bf'], 90, 9, -1.4, .4); g.restore();
    { // Kreidetafel: ein Fisch gibt eine Münze
      g.save(); g.beginPath(); g.rect(0, 512, 512, 512); g.clip(); g.translate(0, 512); g.scale(1, 1.4); const H = 512 / 1.4;
      g.fillStyle = '#4b544c'; g.fillRect(0, 0, 512, H); dabs(g, rnd, 0, 0, 512, H, 130, ['#59635a', '#424a43', '#667067'], 90, 20, -.3, .45);
      g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fbf1d8'; g.fillStyle = '#fbf1d8'; g.lineWidth = 9;
      g.save(); g.translate(142, 178); g.scale(1.12, 1.12); g.fillStyle = '#e6a078'; g.beginPath(); g.moveTo(-96, 0); g.quadraticCurveTo(-30, -66, 50, -10); g.lineTo(96, -44); g.quadraticCurveTo(80, 0, 96, 42); g.lineTo(50, 10); g.quadraticCurveTo(-30, 62, -96, 0); g.globalAlpha = .75; g.fill(); g.globalAlpha = 1; g.stroke();
      g.beginPath(); g.moveTo(-44, -32); g.quadraticCurveTo(-26, 0, -44, 30); g.stroke(); g.lineWidth = 6; for (const [x, y] of [[-10, -12], [14, -4], [-8, 14], [30, 2]]) { g.beginPath(); g.arc(x, y, 9, -.9, .9); g.stroke(); } g.beginPath(); g.arc(-66, -8, 6, 0, TAU); g.fillStyle = '#fbf1d8'; g.fill(); g.restore();
      g.lineWidth = 11; g.beginPath(); g.moveTo(274, 178); g.lineTo(330, 178); g.moveTo(308, 154); g.lineTo(332, 178); g.lineTo(308, 202); g.stroke();
      g.save(); g.translate(424, 178); g.fillStyle = '#e8b44c'; g.beginPath(); g.arc(0, 0, 58, 0, TAU); g.fill(); g.lineWidth = 9; g.strokeStyle = '#fff0c4'; g.stroke(); g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 43, 0, TAU); g.stroke(); g.fillStyle = '#fff0c4'; trace(g, [[-29, 20], [-7, -22], [5, -4], [13, -13], [30, 20]]); g.fill(); g.restore();
      g.globalAlpha = .7; g.lineWidth = 5; g.beginPath(); g.moveTo(60, 300); g.bezierCurveTo(150, 280, 330, 322, 452, 296); g.stroke(); g.beginPath(); g.moveTo(60, 58); g.bezierCurveTo(170, 74, 300, 42, 452, 62); g.stroke(); g.globalAlpha = 1;
      g.restore();
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const lines = {}, mat = C.toon({ map: tex, side: THREE.DoubleSide });
    k = { refs: 1, tex, mat, line: t => lines[t] || (lines[t] = C.outline(t)), free() { if (--k.refs) return; tex.dispose(); mat.dispose(); for (const n in lines) lines[n].dispose(); shared.delete(C); } };
    shared.set(C, k); return k;
  }

  /* ---------- Bausatz: Teile sammeln und verschmelzen. Lage p = [x,y,z,rx,ry,rz] oder Matrix ---------- */
  function builder(THREE, C, seed) {
    const list = [], rnd = makeRnd(seed); let base = new THREE.Matrix4();
    const FIELD = { plain: [0, 0], wood: [1, 0], board: [0, 1], paper: [1, 1] };
    const mat = p => p.isMatrix4 ? p : C.mat4(...p);
    const B = {
      rnd, list,
      at(...p) { base = p.length ? mat(p.length === 1 ? p[0] : p) : new THREE.Matrix4(); return B; },
      add(g, p = [0, 0, 0], c = '#ffffff', q = 'plain', fn = null) { // fn(x,y,z) -> Helligkeit oder Farbe
        const u = g.attributes.uv, f = FIELD[q]; for (let i = 0; i < u.count; i++) u.setXY(i, (f[0] + .02 + .96 * clamp(u.getX(i), 0, 1)) / 2, 1 - (f[1] + .02 + .96 * clamp(1 - u.getY(i), 0, 1)) / 2);
        g = C.prep(g, c, base.clone().multiply(mat(p)));
        if (fn) { const P = g.attributes.position, a = g.attributes.color, k = new THREE.Color(); for (let i = 0; i < P.count; i++) { const t = fn(P.getX(i), P.getY(i), P.getZ(i)); if (typeof t === 'number') a.setXYZ(i, a.getX(i) * t, a.getY(i) * t, a.getZ(i) * t); else { k.set(t); a.setXYZ(i, k.r, k.g, k.b); } } }
        list.push(g); return B;
      },
      boxUv(g, d) { // längste Kante läuft mit der Maserung
        const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, m = Math.min(1, Math.max(...d) / 2.2), ou = rnd.r(m / 2, 1 - m / 2), ov = rnd.r(m / 2, 1 - m / 2);
        for (let i = 0; i < p.count; i++) { const a = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs), x = a.indexOf(Math.max(...a)), v = [p.getX(i), p.getY(i), p.getZ(i)], s = [0, 1, 2].filter(e => e !== x).sort((e, f) => d[f] - d[e]); u.setXY(i, v[s[0]] / 2.2 + ou, v[s[1]] / 2.2 + ov); }
        return g;
      },
      box(d, p, c, q, fn) { return B.add(B.boxUv(new THREE.BoxGeometry(...d), d), p, c, q, fn); },
      wood(d, p, c = WOOD) { return B.box(d, p, c, 'wood'); },
      cyl(r1, r2, h, p, c, s = 12, q) { return B.add(new THREE.CylinderGeometry(r1, r2, h, s), p, c, q); },
      ball(r, p, c, d = 1) { return B.add(new THREE.IcosahedronGeometry(r, d), p, c); },
      ring(r, t, p, c, arc = TAU, s = 18, k = 6) { return B.add(new THREE.TorusGeometry(r, t, k, s, arc), p, c); },
      lathe(pts, p, c, s = 16, fn) { return B.add(new THREE.LatheGeometry(pts.map(e => new THREE.Vector2(...e)), s), p, c, 'plain', fn); },
      soft(d, p, c, e = .5, s = 14, q, fn) { // Kugel, zu einem runden Kasten aufgeblasen
        const g = new THREE.SphereGeometry(1, s, Math.round(s * .7)), a = g.attributes.position, f = v => Math.sign(v) * Math.pow(Math.abs(v), e);
        for (let i = 0; i < a.count; i++) a.setXYZ(i, f(a.getX(i)) * d[0] / 2, f(a.getY(i)) * d[1] / 2, f(a.getZ(i)) * d[2] / 2);
        g.computeVertexNormals(); return B.add(g, p, c, q, fn);
      },
      tube(pts, r, c, o = {}) { const v = pts.map(e => new THREE.Vector3(...e)); return B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v, !!o.closed), o.n || v.length * 2, r, o.k || 6, !!o.closed), o.p, c); },
      shape(pts, depth, p, c, q) { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(e => new THREE.Vector2(...e))), { depth, bevelEnabled: false }), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 2.2 + .5, u.getY(i) / 2.2 + .5); return B.add(g, p, c, q); },
      grid(rows, flip, p, c, fn) { return B.add(gridGeo(THREE, rows, flip), p, c, 'plain', fn); },
      geo: () => C.merge(list),
      count: () => list.reduce((t, g) => t + g.attributes.position.count, 0)
    };
    return B;
  }
  function gridGeo(THREE, rows, flip) {
    const pos = [], uv = [], idx = [], R = rows.length, W = rows[0].length;
    rows.forEach((r, i) => r.forEach((p, j) => { pos.push(...p); uv.push(j / (W - 1), i / (R - 1)); }));
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < W - 1; j++) { const a = i * W + j, b = a + 1, c = a + W, d = c + 1; flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  function mount(THREE, kit, parent, geo, line, own, mat) {
    const m = new THREE.Mesh(geo, mat || kit.mat); m.castShadow = m.receiveShadow = true; parent.add(m); own.push(geo);
    if (line) { const o = new THREE.Mesh(geo, line.isMaterial ? line : kit.line(line)); parent.add(o); m.userData.line = o; }
    return m;
  }

  /* ---------- Kisten und Papiertüten (für Wagen und Stand) ---------- */
  function crate(B, x, y, z, ry, what, w = .39, h = .24, d = .34) {
    const r = B.rnd, tone = r.pick(['#f2d8ac', '#e4c08c', '#ecca98']); B.at(x, y, z, 0, ry, 0);
    B.box([w - .04, .03, d - .04], [0, .02, 0], '#a87c55', 'wood');
    for (const s of [-1, 1]) { for (let i = 0; i < 2; i++) { const yy = h * (.27 + i * .47); B.wood([w, h * .38, .018], [0, yy, s * (d / 2 - .009)], tone).wood([.018, h * .38, d - .036], [s * (w / 2 - .009), yy, 0], tone); } for (const q of [-1, 1]) B.wood([.032, h, .032], [s * (w / 2 - .034), h / 2, q * (d / 2 - .034)], '#c79a6a'); }
    const fill = (c, f) => B.box([w - .05, .02, d - .05], [0, h * .7, 0], c), spots = f => { for (let i = 0; i < 6; i++) f(((i % 3) - 1) * w * .27 + r.r(-.01, .01), h * .84 + r.r(0, .018), (i < 3 ? -1 : 1) * d * .2 + r.r(-.012, .012), i); };
    if (what === 'kartoffel') { fill('#8a6238'); spots((a, b, c) => B.soft([.12, .085, .095], [a, b, c, r.r(-.4, .4), r() * 3, 0], r.pick(['#c99a5e', '#d8ad70', '#b98a50']), .9, 8)); }
    else if (what === 'apfel') { fill('#6f3a28'); spots((a, b, c) => B.ball(.056, [a, b, c], r.pick(['#c4482f', '#d9793f', '#d9ab4a']))); }
    else if (what === 'zitrone') { fill('#a8863a'); spots((a, b, c) => B.soft([.12, .085, .085], [a, b, c, 0, r() * 3, r.r(-.3, .3)], '#ecc650', 1.1, 8)); }
    else if (what === 'kraut') { fill('#55602f'); spots((a, b, c, i) => { for (let j = 0; j < 3; j++) B.add(new THREE_.ConeGeometry(.035, .16, 5), [a + r.r(-.03, .03), b + .03, c + r.r(-.03, .03), r.r(-.5, .5), r(), r.r(-.5, .5)], r.pick(['#7f9550', '#94a85c', '#667f45'])); }); }
    else { fill('#e9d5a8'); for (const s of [-1, 1]) B.lathe([[0, 0], [.055, 0], [.06, .02], [.06, .13], [.035, .17], [.035, .2], [0, .2]], [s * .09, h * .52, 0], s > 0 ? '#eef0e2' : '#e9c069', 10).cyl(.04, .04, .03, [s * .09, h * .52 + .205, 0], RUST, 10); }
    B.at();
  }
  let THREE_ = null; // für Kegel in crate, wird beim Bauen gesetzt
  function bag(B, x, y, z, ry, what) {
    const r = B.rnd, w = .24, h = .33, d = .17, t = r.pick([PAPER, '#dcb685', '#c99c66']); B.at(x, y, z, r.r(-.03, .03), ry, r.r(-.03, .03));
    const rows = [], per = [[-1, 1], [0, 1.03], [1, 1], [1.03, 0], [1, -1], [0, -1.03], [-1, -1], [-1.03, 0], [-1, 1]];
    for (const [yy, k, j] of [[0, 1, 0], [h * .33, 1.04, .006], [h * .66, 1, .008], [h, 1.03, .012]]) rows.push(per.map(([a, b], i) => [a * w / 2 * k + Math.sin(i % 8 * 2.3 + yy * 9) * j, yy + (yy === h ? Math.sin(i % 8 * 2.9) * .012 : 0), b * d / 2 * k + Math.cos(i % 8 * 1.7 + yy * 7) * j]));
    const g = gridGeo(THREE_, rows, false); B.add(g, undefined, t, 'paper'); B.box([w * .92, .01, d * .92], [0, h * .84, 0], '#8a6540');
    badgeDots(B, d / 2 + .012);
    if (what === 'brot') for (const s of [-1, 1]) B.soft([.075, .34, .075], [s * .045, h + .02, .01 * s, .12 * s, 0, -s * .16], s > 0 ? '#cf9148' : '#dba35c', .85, 9);
    else if (what === 'lauch') for (let i = 0; i < 6; i++) B.add(new THREE_.ConeGeometry(.032, .3, 5), [r.r(-.07, .07), h + .06, r.r(-.04, .04), Math.PI + r.r(-.35, .35), 0, r.r(-.4, .4)], r.pick(['#7f9550', '#94a85c', '#667f45']));
    else for (let i = 0; i < 4; i++) B.ball(.052, [(i - 1.5) * .055, h - .005 + (i % 2) * .015, (i % 2 ? 1 : -1) * .025], r.pick(['#d9793f', '#c4482f', '#e0b04a']));
    B.at();
  }
  const badgeDots = (B, z) => B.add(new THREE_.CircleGeometry(.048, 14), [0, .16, z], RUST).add(new THREE_.CircleGeometry(.036, 3), [0, .152, z + .002, 0, 0, Q], CREAM);

  /* ================================================= WAGEN ================================================= */
  window.makeVan = function (options) {
    const { THREE, C } = options, V = C.V, W = C.welt, kit = getKit(THREE, C), own = [], mats = []; THREE_ = THREE;
    const group = new THREE.Group(), body = new THREE.Group(); group.name = 'lieferwagen'; group.add(body);
    const WR = .37, FZ = 1.42, RZ = -1.35, HOLE = .465, WX = .8, FLOOR = .56;

    /* ---------- Karosserieform: waagerechte Ringe [y, halbe Breite, vorn, hinten, Eckradius vorn, hinten] ---------- */
    const RING = [[.34, .88, 2.08, -2.2, .5, .22], [.42, .935, 2.19, -2.27, .5, .2], [.6, .965, 2.25, -2.28, .5, .2], [.8, .972, 2.25, -2.28, .5, .2], [.94, .97, 2.18, -2.28, .5, .2], [1.04, .967, 2.05, -2.28, .5, .2], [1.11, .963, 1.88, -2.28, .48, .2], [1.165, .958, 1.7, -2.28, .45, .2], [1.205, .953, 1.56, -2.28, .42, .2],
      [1.26, .948, 1.48, -2.28, .39, .19], [1.36, .94, 1.405, -2.28, .37, .18], [1.55, .922, 1.27, -2.28, .36, .17], [1.72, .9, 1.145, -2.28, .36, .16], [1.86, .872, 1.03, -2.28, .36, .15], [1.95, .835, .93, -2.265, .38, .17], [2.03, .77, .79, -2.21, .4, .22], [2.09, .66, .59, -2.1, .4, .28], [2.13, .5, .3, -1.88, .35, .3], [2.155, .28, -.1, -1.5, .2, .2], [2.162, .02, -.55, -.75, .012, .012]];
    const ringAt = y => { let i = 0; while (i < RING.length - 2 && RING[i + 1][0] < y) i++; const a = RING[i], b = RING[i + 1], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1); return a.map((v, k) => lerp(v, b[k], t)); };
    const BOW = .1;
    const zFront = (R, x) => { const [, w, zf, , rf] = R, a = Math.abs(x), e = Math.max(0, a - (w - rf)); return zf - BOW * (a / w) ** 2 * Math.min(1, w) - (rf - Math.sqrt(Math.max(0, rf * rf - e * e))); };
    const onFront = (x, y, o = 0) => [x, y, zFront(ringAt(y), x) + o];
    const onSide = (z, y, s, o = 0) => { // Punkt der Seitenwand
      const R = ringAt(y), [, w, zf, zr, rf, rr] = R, f = zf - BOW * w - rf; let x = w;
      if (z > f) { let a = w - rf, b = w; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; zFront(R, m) > z ? a = m : b = m; } x = a; } else if (z < zr + rr) x = w - rr + Math.sqrt(Math.max(0, rr * rr - (zr + rr - z) ** 2));
      return [s * (x + o), y, z];
    };

    /* ---------- Fensterformen ---------- */
    const winSide = roundPoly([[.1, 1.27], [.1, 1.8], [.7, 1.8], [1.12, 1.27]], .09), winFront = roundPoly([[-.8, 1.29], [-.7, 1.82], [.7, 1.82], [.8, 1.29]], .13);
    const DX = .73, DY0 = .52, DY1 = 1.86, hole = roundPoly([[-DX + .02, DY0 + .02], [-DX + .02, DY1 - .02], [DX - .02, DY1 - .02], [DX - .02, DY0 + .02]], .1);
    const winDoor = s => roundPoly([[s * .12, 1.32], [s * .12, 1.68], [s * .56, 1.68], [s * .56, 1.32]], .1);

    /* ---------- Lack: ein Bild für alle Seiten, Fenster und Radkästen sind ausgespart ---------- */
    const SZ = 2048, K = 340, TOP = 2.25, belt = z => lerp(.86, 1.165, ss(-.75, .15, z));
    const REG = { R: [(x, z) => (2.4 - z) * K, 0], L: [(x, z) => (z + 2.4) * K, 664], F: [x => (x + 1.05) * K, 1330], B: [x => 720 + (1.05 - x) * K, 1330], D: [x => 1450 + (.75 - x) * K, 1330] };
    const px = (r, x, y, z) => [REG[r][0](x, z), REG[r][1] + (TOP - y) * K];
    const uvOf = (r, x, y, z) => { const p = px(r, x, y, z); return [p[0] / SZ, 1 - p[1] / SZ]; };
    const SWATCH = [1840 / SZ, 1 - 500 / SZ];
    const paintTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = SZ; const g = c.getContext('2d'), rnd = makeRnd(907);
      const region = (r, w, x0, fn) => {
        const oy = REG[r][1]; g.save(); g.beginPath(); g.rect(x0, oy, w, 662); g.clip();
        g.fillStyle = CREAM; g.fillRect(x0, oy, w, 664); dabs(g, rnd, x0, oy, w, 664, w * .32, ['#fff3d6', '#e7d1a6', '#f9ecca', '#ecd9b2'], 90, 22, .05, .5);
        const P = (a, y) => r === 'R' || r === 'L' ? px(r, 0, y, a) : px(r, a, y, 0), lim = r === 'R' || r === 'L' ? [-2.45, 2.45] : [-1.1, 1.1], be = r === 'F' ? () => 1.165 : r === 'R' || r === 'L' ? belt : () => .86;
        const under = d => { g.beginPath(); for (let i = 0; i <= 60; i++) { const a = lerp(lim[0], lim[1], i / 60); g.lineTo(...P(a, be(a) + d)); } g.lineTo(...P(lim[1], .2)); g.lineTo(...P(lim[0], .2)); g.closePath(); };
        g.fillStyle = INK; under(.047); g.fill(); g.fillStyle = RUST; under(.04); g.fill(); g.fillStyle = '#fbeecb'; under(-.026); g.fill();
        g.save(); under(-.05); g.clip(); g.fillStyle = TEAL; g.fillRect(x0, oy, w, 664); dabs(g, rnd, x0, oy + 300, w, 364, w * .3, ['#6fa8a0', '#4c8380', '#64a09a', '#548b88'], 84, 22, .05, .55);
        dabs(g, rnd, x0, oy + 575, w, 90, w * .12, ['#8b7350', '#a88a5c', '#75654c'], 44, 12, .1, .4); g.restore();
        fn(P); g.restore();
      };
      const ln = (pts, col, w, a = 1) => { g.save(); g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke(); g.restore(); };
      const cut = pts => { g.save(); g.globalCompositeOperation = 'destination-out'; trace(g, pts); g.fill(); g.restore(); };
      const seam = pts => { ln(pts.map(p => [p[0] + 3, p[1] + 3]), '#fff3d2', 4, .5); ln(pts, INK, 5, .85); };
      for (const r of ['R', 'L']) region(r, 1632, 0, P => {
        // Bergkette hinter dem Schriftzug
        const M = (pts, col, a) => { g.save(); g.globalAlpha = a; g.fillStyle = col; trace(g, pts.map(p => P(...p))); g.fill(); g.restore(); };
        const m = r === 'R' ? 1 : -1, X = u => -1.05 - m * u; // u läuft in Leserichtung
        M([[X(-.98), 1.08], [X(-.72), 1.42], [X(-.6), 1.35], [X(-.3), 1.83], [X(-.12), 1.6], [X(.02), 1.7], [X(.3), 1.42], [X(.55), 1.66], [X(.98), 1.08]], '#e3b877', .75);
        M([[X(-.3), 1.83], [X(-.41), 1.655], [X(-.34), 1.69], [X(-.28), 1.64], [X(-.22), 1.7], [X(-.19), 1.695]], '#fffaf0', .95); M([[X(.55), 1.66], [X(.46), 1.565], [X(.53), 1.585], [X(.585), 1.55], [X(.62), 1.572]], '#fffaf0', .95);
        for (const [u, h] of [[-.9, .17], [-.8, .23], [.8, .22], [.9, .16], [.71, .15]]) for (let k = 0; k < 3; k++) M([[X(u - .05 * (1 - k * .22)), 1.09 + k * h * .28], [X(u), 1.09 + k * h * .28 + h * .45], [X(u + .05 * (1 - k * .22)), 1.09 + k * h * .28]], '#7f9a72', .9);
        const [tx, ty] = P(-1.05, 1.27), h = 1.62 * K / wordW('Bergpost');
        word(g, 'Bergpost', tx + 5, ty + 6, h, '#5a2c20', .3, .16); word(g, 'Bergpost', tx, ty, h, RUST, .27, .16); word(g, 'Bergpost', tx - 2, ty - 3, h, '#d98a5c', .07, .16);
        g.save(); g.lineCap = 'round'; g.strokeStyle = TEALD; g.lineWidth = 8; g.beginPath(); g.moveTo(...P(X(-.3), 1.075)); g.quadraticCurveTo(...P(X(.25), 1.04), ...P(X(.62), 1.1)); g.stroke(); g.restore();
        badge(g, ...P(.44, .86), 66);
        seam(roundPoly([[-.02, .5], [-.02, 1.87], [.76, 1.87], [1.2, 1.24], [1.12, .95], [.88, .5]], .08).map(p => P(...p))); seam([P(-.16, 1.86), P(-.16, .5)]);
        ln([P(-2.1, .95), P(-2.1, 1.8)], INK, 4, .35);
        cut(winSide.map(p => P(...p)));
        for (const z of [FZ, RZ]) { g.save(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(...P(z, WR + .01), HOLE * K, 0, TAU); g.fill(); g.restore(); }
      });
      region('F', 714, 0, P => { seam(roundPoly([[-.6, .98], [-.52, 1.19], [.52, 1.19], [.6, .98]], .06).slice(0, -0).map(p => P(...p))); cut(winFront.map(p => P(...p))); });
      region('B', 714, 720, P => cut(hole.map(p => P(...p))));
      region('D', 560, 1440, P => {
        for (const s of [-1, 1]) {
          seam(roundPoly([[s * .07, .62], [s * .07, 1.22], [s * .66, 1.22], [s * .66, .62]], .06).map(p => P(...p)));
          const w = winDoor(s).map(p => P(...p)); g.save(); trace(g, w); g.clip(); const [a, b] = P(s * .34, 1.5); g.fillStyle = '#8fb3aa'; g.fillRect(a - 100, b - 90, 200, 180); dabs(g, rnd, a - 90, b - 70, 180, 140, 40, ['#a9c9bd', '#7ba199', '#c6dccb'], 50, 14, -.8, .5); ln([[a - 50, b + 60], [a + 30, b - 66]], '#fff8e2', 17, .6); ln([[a - 8, b + 60], [a + 60, b - 48]], '#fff8e2', 6, .6); g.restore(); ln([...w, w[0]], INK, 11); ln([...w, w[0]], '#c9b48c', 3);
        }
        badge(g, ...P(-.37, 1.02), 52); seam([P(0, .5), P(0, 1.9)]);
      });
      g.fillStyle = '#f2e8d6'; g.fillRect(1640, 0, 408, 1322); dabs(g, rnd, 1640, 0, 408, 1322, 260, ['#ffffff', '#e2d6c2', '#fbf3e4'], 60, 16, -.4, .5);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; own.push(t); return t;
    })();
    const glassTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.scale(.5, .5); g.lineCap = 'round';
      const pane = (pts, strokes) => { g.save(); trace(g, pts); g.clip(); const x = pts.map(p => p[0]), y = pts.map(p => p[1]), x0 = Math.min(...x), y0 = Math.min(...y), w = Math.max(...x) - x0, h = Math.max(...y) - y0; g.fillStyle = 'rgba(190,220,208,.16)'; g.fillRect(x0, y0, w, h); for (const [u, l, a] of strokes) { g.strokeStyle = `rgba(255,248,226,${a})`; g.lineWidth = l; g.beginPath(); g.moveTo(x0 + u * w, y0 + h * 1.1); g.lineTo(x0 + u * w + h * .75, y0 - h * .1); g.stroke(); } g.restore(); };
      for (const r of ['R', 'L']) pane(winSide.map(p => px(r, 0, p[1], p[0])), [[.02, 20, .34], [.16, 7, .3]]);
      pane(winFront.map(p => px('F', p[0], p[1], 0)), [[.06, 26, .32], [.16, 8, .28], [.62, 15, .24]]);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; own.push(t); return t;
    })();
    const shellMat = C.toon({ map: paintTex, alphaTest: .5, side: THREE.DoubleSide }, { key: 'van', mapFrag: '#include <map_fragment>\nif(!gl_FrontFacing)diffuseColor.rgb=vec3(.52,.36,.2);' });
    const shellLine = C.outline(.017); shellLine.map = paintTex; shellLine.alphaTest = .5;
    const glassMat = new THREE.MeshBasicMaterial({ map: glassTex, transparent: true, depthWrite: false }); glassMat.color = W.uLicht.value; mats.push(shellMat, shellLine, glassMat);

    /* ---------- Karosserie als Gitter ---------- */
    {
      const cols = [], seg = (r, n, f) => { for (let i = 0; i < n; i++) cols.push([r, R => f(R, i / n)]); }; // Ring gegen den Uhrzeigersinn, von vorn links
      const side = (s, R) => [R[2] - BOW * R[1] * Math.min(1, R[1]) ** 0 - R[4], R[3] + R[5]];
      const fc = (s, R, a) => { const x = s * (R[1] - R[4] + Math.sin(a) * R[4]); return [x, zFront(R, x)]; }, rc = (s, R, a) => [s * (R[1] - R[5] + Math.cos(a) * R[5]), R[3] + R[5] - Math.sin(a) * R[5]];
      const sideZ = (R, t) => { const a = zFront(R, R[1]), b = R[3] + R[5]; return lerp(a, b, t); };
      seg('F', 5, (R, t) => fc(-1, R, Q / 2 * (1 - t))); seg('F', 12, (R, t) => { const x = lerp(-1, 1, t) * (R[1] - R[4]); return [x, zFront(R, x)]; }); seg('F', 5, (R, t) => fc(1, R, Q / 2 * t));
      seg('R', 5, (R, t) => fc(1, R, Q / 2 * (1 + t))); seg('R', 16, (R, t) => [R[1], sideZ(R, t)]); seg('R', 3, (R, t) => rc(1, R, Q / 2 * t));
      seg('B', 3, (R, t) => rc(1, R, Q / 2 * (1 + t))); seg('B', 6, (R, t) => [lerp(1, -1, t) * (R[1] - R[5]), R[3]]); seg('B', 3, (R, t) => rc(-1, R, Q - Q / 2 * t));
      seg('L', 3, (R, t) => rc(-1, R, Q / 2 * (1 - t))); seg('L', 16, (R, t) => [-R[1], sideZ(R, 1 - t)]); seg('L', 5, (R, t) => fc(-1, R, Q - Q / 2 * t));
      const N = cols.length, ys = []; for (let i = 0; i < RING.length - 1; i++) { const n = [1, 2, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1][i]; for (let k = 0; k < n; k++) ys.push([i, k / n]); } ys.push([RING.length - 2, 1]);
      const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      const rows = ys.map(([i, t]) => { const g = k => RING[clamp(k, 0, RING.length - 1)], R = g(i).map((v, q) => q === 0 || q === 3 ? lerp(v, g(i + 1)[q], t) : cr(g(i - 1)[q], v, g(i + 1)[q], g(i + 2)[q], t)); return cols.map(([, f]) => { const p = f(R); return [p[0], R[0], p[1]]; }); });
      const nor = rows.map(r => r.map(() => V(0, 0, 0))), a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), pos = [], nn = [], uv = [], T = [];
      const tri = (...q) => { a.set(...rows[q[0][0]][q[0][1] % N]); b.set(...rows[q[1][0]][q[1][1] % N]).sub(a); c.set(...rows[q[2][0]][q[2][1] % N]).sub(a); b.cross(c); for (const e of q) nor[e[0]][e[1] % N].add(b); T.push(q); };
      for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < N; j++) { tri([i, j], [i, j + 1], [i + 1, j]); tri([i, j + 1], [i + 1, j + 1], [i + 1, j]); }
      for (const r of nor) for (const n of r) n.normalize();
      T.forEach((q, i) => { const r = cols[(i >> 1) % N][0]; for (const [e, j] of q) { const p = rows[e][j % N], n = nor[e][j % N]; pos.push(...p); nn.push(n.x, n.y, n.z); uv.push(...uvOf(r, ...p)); } });
      const g = new THREE.BufferGeometry(); for (const [k, v, s] of [['position', pos, 3], ['normal', nn, 3], ['uv', uv, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s));
      const geo = C.prep(g, '#ffffff'); mount(THREE, kit, body, geo, shellLine, own, shellMat).name = 'karosserie';
      const gl = new THREE.Mesh(geo, glassMat); gl.renderOrder = 4; body.add(gl);
    }

    /* ---------- Anbauteile, Innenraum ---------- */
    const B = builder(THREE, C, 5113);
    { // Kotflügel
      const PR = [[.45, 0, 1], [.452, .9, 1], [.475, 1.04, 1], [.53, 1.05, 1], [.595, 1.035, 1], [.66, 1.0, 1], [.725, .94, 0]];
      for (const s of [-1, 1]) for (const zc of [FZ, RZ]) {
        const rows = PR.map(([r, x, k], j) => { const row = []; for (let i = 0; i <= 22; i++) { const a = lerp(-.04, PI + .04, i / 22), rr = r + (j > 2 ? (r - .475) * .35 * Math.abs(Math.cos(a)) ** 3 : 0), z = zc + Math.cos(a) * rr, y = WR + .01 + Math.sin(a) * rr, w = Math.abs(onSide(z, Math.max(.4, y), 1)[0]); row.push([s * (j === 0 ? .7 : j === PR.length - 1 ? w + .003 : lerp(w, x, .55) * .5 + .5 * Math.max(w + .07, x - (.972 - w) * .9)), y, z]); } return row; });
        B.grid(rows, s > 0, undefined, '#4d817d', (x, y) => .82 + .3 * ss(.3, .9, y));
        B.add(new THREE.CylinderGeometry(.47, .47, .32, 14, 1, true, 0, PI), [s * .8, WR + .01, zc, 0, 0, Q], DARK).add(new THREE.CircleGeometry(.47, 14, 0, PI), [s * .64, WR + .01, zc, 0, Q, 0], DARK);
      }
    }
    // Stoßstangen, Unterboden, Trittbrett
    { const f = []; for (let i = 0; i <= 14; i++) { const x = lerp(-.9, .9, i / 14); f.push(onFront(x, .5, .095)); } for (const p of f) p[1] = .43; B.tube(f, .058, CREAM, { n: 26, k: 8 }); for (const s of [-1, 1]) B.soft([.09, .2, .1], [s * .42, .45, 2.3], CREAM, .7, 9); }
    B.tube([[-.93, .43, -2.16], [-.84, .43, -2.31], [-.6, .43, -2.35], [0, .43, -2.355], [.6, .43, -2.35], [.84, .43, -2.31], [.93, .43, -2.16]], .052, CREAM, { n: 26, k: 8 });
    B.box([1.2, .05, 4.0], [0, .36, -.1], DARK).box([1.0, .1, .3], [0, .34, FZ], DARK).box([1.4, .08, .1], [0, WR, RZ], DARK);
    for (const s of [-1, 1]) B.box([.1, .05, 1.5], [s * .93, .37, .04], INK);
    B.cyl(.03, .03, .4, [-.55, .29, -2.2, Q, 0, 0], '#8c8478', 9).cyl(.022, .022, .012, [-.55, .29, -2.4, Q, 0, 0], DARK, 9);
    // Gesicht: Kühlermaul, Scheinwerfer, Blinker, Emblem
    const oval = (a, b, y0, o, n = 26) => Array.from({ length: n }, (_, i) => { const t = i / n * TAU; return onFront(Math.cos(t) * a, y0 + Math.sin(t) * b, o); });
    B.soft([.66, .2, .1], [0, .69, 2.215], DARK, .8, 18); B.tube(oval(.335, .105, .69, .012), .022, CHROME, { closed: true, n: 34, k: 7 });
    for (const y of [-.045, 0, .045]) { const w = .335 * Math.sqrt(1 - (y / .105) ** 2) - .01; B.tube([-1, -.5, 0, .5, 1].map(t => onFront(t * w, .69 + y, .02)), .0125, CHROME, { n: 8 }); }
    const LAMP = [.665, .86, 2.2];
    for (const s of [-1, 1]) {
      const [x, y, z] = [s * LAMP[0], LAMP[1], LAMP[2]];
      B.at(x, y, z - .02, 0, s * .12, 0).lathe([[.001, -.24], [.1, -.2], [.155, -.08], [.165, .0], [.158, .012]], [0, 0, 0, Q, 0, 0], TEAL, 20).ring(.146, .021, [0, 0, .015], CHROME, TAU, 22, 7).lathe([[.14, .0], [.11, .035], [.06, .055], [.001, .062]], [0, 0, .005, Q, 0, 0], '#ffe7a6', 18, (a, b, c) => Math.hypot(a - x, b - y) < .06 ? '#fffbe6' : '#ffdc8e').at();
      const b = onFront(s * .74, .62, 0); B.soft([.12, .075, .06], [b[0], b[1], b[2], 0, s * .7, 0], '#e8943a', .8, 10);
      B.soft([.09, .15, .05], [s * .83, .72, -2.265, 0, s * .5, 0], '#c23f2c', .75, 10).soft([.07, .06, .05], [s * .83, .85, -2.262, 0, s * .5, 0], '#e8a04a', .75, 8);
      // Spiegel, Türgriff
      const mz = 1.16, m = onSide(mz, 1.24, s, -.01); B.tube([m, [m[0] + s * .07, 1.3, mz + .05], [m[0] + s * .085, 1.4, mz + .06]], .011, CHROME, { n: 8, k: 5 }).lathe([[.001, -.03], [.05, -.025], [.072, .0], [.066, .01], [.001, .012]], [m[0] + s * .085, 1.44, mz + .06, -Q, 0, 0], TEAL, 14).cyl(.058, .058, .006, [m[0] + s * .085, 1.44, mz + .046, Q, 0, 0], '#cfe0d6', 14);
      const h = onSide(.1, 1.1, s, .025); B.soft([.03, .035, .16], h, CHROME, .8, 8);
    }
    B.soft([.05, .06, .26], [0, 1.105, 1.89, .38, 0, 0], BRASS, 1, 10);
    B.wood([.36, .1, .015], [0, .43, -2.415], '#fff4da').box([.3, .012, .012], [0, .44, -2.425], RUST); // Schildchen
    // Fensterdichtungen, Mittelsteg, Wischer, Blende
    for (const s of [-1, 1]) B.tube(winSide.map(p => onSide(p[0], p[1], s, .004)), .019, INK, { closed: true, n: 40, k: 6 });
    B.tube(winFront.map(p => onFront(p[0], p[1], .004)), .021, INK, { closed: true, n: 52, k: 6 }).tube([1.29, 1.42, 1.56, 1.7, 1.82].map(y => onFront(0, y, 0)), .017, INK, { n: 6 });
    for (const s of [-1, 1]) B.tube([onFront(s * .12, 1.255, .02), onFront(s * .28, 1.35, .028), onFront(s * .46, 1.43, .028)], .009, DARK, { n: 6, k: 5 });
    { const o = [[0, 1.855, .0], [.07, 1.87, .02], [.15, 1.855, .02], [.21, 1.82, .02], [.205, 1.81, 0], [.14, 1.838, 0], [.07, 1.852, 0], [0, 1.838, 0]]; // Sonnenblende
      B.grid(o.map(([d, y]) => { const r = []; for (let i = 0; i <= 16; i++) { const t = lerp(-1, 1, i / 16), x = t * .78, p = onFront(x, 1.84); r.push([x * (1 + d * .12), y - .05 * t * t * (d / .2), p[2] + d * (1 - .35 * t * t)]); } return r; }), true, undefined, RUST); }
    for (const x of [-.3, 0, .3]) B.soft([.09, .045, .07], [x, 2.04 - x * x * .12, zFront(ringAt(2.04), x) - .0], '#eda54a', .8, 9); // Dachlämpchen
    B.lathe([[.001, .055], [.1, .05], [.13, .02], [.12, .0]], [0, 2.145, -.9], CREAM, 14);
    for (const s of [-1, 1]) B.tube([[s * .7, 2.04, .28], [s * .7, 2.13, .12], [s * .71, 2.14, -.8], [s * .7, 2.13, -1.72], [s * .68, 2.04, -1.88]], .015, CHROME, { n: 14, k: 5 }); // Dachreling
    // Laderaum und Fahrerplatz
    for (let i = 0; i < 6; i++) B.wood([.25, .03, 2.0], [-.64 + i * .256, FLOOR - .015, -1.27], i % 2 ? '#d8b487' : '#e6c598');
    B.box([1.76, .04, 1.6], [0, .5, .52], '#6b5040').wood([1.68, .72, .035], [0, .88, -.22], '#d9b184').box([1.7, .05, .06], [0, 1.25, -.22], INK);
    B.soft([.62, .16, .5], [.4, .7, .4], '#a8583e', .4, 14).soft([.6, .54, .15], [.4, 1.0, .1, -.12, 0, 0], '#a8583e', .4, 14).soft([.62, .16, .5], [-.4, .7, .4], '#a8583e', .4, 14).soft([.6, .54, .15], [-.4, 1.0, .1, -.12, 0, 0], '#a8583e', .4, 14).box([1.4, .16, .44], [0, .57, .38], DARK);
    B.soft([1.62, .26, .36], [0, 1.06, 1.27], '#8a5f40', .35, 16).cyl(.075, .075, .02, [.4, 1.21, 1.16, Q - .5, 0, 0], CREAM, 14).box([.012, .05, .01], [.41, 1.225, 1.147, -.5, 0, -.5], RUST);
    B.tube([[.4, .75, 1.3], [.4, 1.09, .98]], .02, DARK, { n: 2 });
    B.soft([.2, .13, .16], [-.35, 1.235, 1.2, 0, .3, 0], PAPER, .35, 8); // Päckchen auf dem Armaturenbrett

    /* ---------- Fahrerfigur: Rumpf und rechter Arm fest, Kopf und linker Arm beweglich ---------- */
    const driver = new THREE.Group(); driver.name = 'fahrer'; driver.position.set(.4, 0, .44); body.add(driver);
    const COAT = '#4a6f86', COATD = '#3b5a6e', SKIN = '#edbd94';
    const D = builder(THREE, C, 733), limb = (b, a, c, r0, r1, col) => { const m = 5, v = V(...c).sub(V(...a)), l = v.length(), M = new THREE.Matrix4().compose(V(...a), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), v.normalize()), V(1, 1, 1)); b.lathe([[.001, -r0 * .9], [r0 * .75, -r0 * .6], [r0, 0], ...Array.from({ length: m }, (_, i) => [lerp(r0, r1, (i + 1) / m), l * (i + 1) / m]), [r1 * .7, l + r1 * .5], [.001, l + r1 * .75]], M, col, 11); };
    const handAt = (b, M) => { b.at(M).soft([.058, .1, .085], [0, .04, 0], SKIN, .8, 10); for (let i = 0; i < 4; i++) b.soft([.026, .085 - Math.abs(i - 1.4) * .008, .024], [0, .115 - Math.abs(i - 1.4) * .006, (i - 1.5) * .0225, (i - 1.5) * .09, 0, 0], SKIN, .85, 7); b.soft([.028, .075, .028], [.008, .055, .055, .75, 0, 0], SKIN, .85, 7).at(); };
    D.lathe([[.001, .70], [.13, .71], [.172, .77], [.17, .88], [.168, 1.0], [.176, 1.1], [.16, 1.18], [.1, 1.24], [.07, 1.25]], [0, 0, 0], COAT, 20).ring(.092, .036, [0, 1.245, .008, Q - .12, 0, 0], MUST, TAU, 16, 8).soft([.075, .2, .035], [.045, 1.13, .165, -.08, 0, .12], MUST, .6, 9);
    for (const y of [.86, .97, 1.07]) D.ball(.013, [-.05, y, .172], BRASS);
    D.soft([.1, .022, .02], [-.1, 1.12, .148, 0, -.5, 0], COATD, .6, 8).cyl(.056, .06, .1, [0, 1.28, .005], '#dda67c', 12);
    for (const s of [-1, 1]) limb(D, [s * .09, .77, .06], [s * .1, .74, .46], .085, .07, '#7a5a40');
    limb(D, [-.185, 1.155, 0], [-.235, .97, .16], .062, .056, COAT); limb(D, [-.235, .97, .16], [-.15, 1.09, .375], .056, .048, COAT); D.ring(.046, .013, [-.157, 1.08, .357, .45, .35, 0], CREAM, TAU, 12); D.soft([.075, .075, .085], [-.142, 1.11, .4], SKIN, .8, 10);
    const drvMesh = mount(THREE, kit, driver, D.geo(), .0105, own); drvMesh.name = 'fahrer_rumpf';
    const head = new THREE.Group(); head.position.set(0, 1.31, 0); driver.add(head);
    {
      const H = builder(THREE, C, 91), a = .19, b = .215, c = .187, cy = .195, col = new THREE.Color();
      const at = (yaw, p, t = 0) => [Math.sin(yaw) * Math.cos(p) * (a + t), cy + Math.sin(p) * (b + t), Math.cos(yaw) * Math.cos(p) * (c + t)];
      const HAIR = '#a89f92'; H.add(new THREE.SphereGeometry(1, 26, 20), C.mat4(0, cy, 0, 0, 0, 0, a, b, c), SKIN, 'plain', (x, y, z) => { const e = z > 0 ? Math.exp(-((Math.abs(x) - .108) ** 2 + (y - .125) ** 2) / .0014) : 0; return '#' + col.set(SKIN).lerp(new THREE.Color('#dc6f4a'), e * .5).getHexString(); });
      for (const s of [-1, 1]) {
        const e = at(s * .4, -.06, -.002); H.soft([.046, .07, .02], [...e, 0, s * .4, 0], '#2a1b17', 1, 10).ball(.0088, [e[0] - .007, e[1] + .015, e[2] + .011], '#fff6e2');
        H.tube([.22, .33, .45, .56].map((y, i) => at(s * y, [.2, .25, .245, .19][i], .005)), .0095, HAIR, { n: 6 }).soft([.05, .08, .036], [...at(s * (Q - .02), -.05, .006)], '#e2a27c', .9, 9);
        // Schnauzbart
        H.tube([[s * .004, .1, .2], [s * .045, .095, .203], [s * .085, .082, .183], [s * .112, .098, .162]], .001, HAIR, { n: 6 }).soft([.092, .042, .036], [s * .042, .098, .19, 0, s * .28, -s * .2], HAIR, .9, 10);
      }
      H.ball(.031, [...at(0, -.17, .012)], '#e08f6a', 2).tube([-.13, -.06, 0, .06, .13].map((y, i) => at(y, [-.545, -.6, -.615, -.6, -.545][i], .002)), .0068, '#6b2a20', { n: 8, k: 5 });
      H.add(new THREE.SphereGeometry(1, 20, 10, PI + .25, PI - .5 + .0, .6, 1.35), C.mat4(0, cy + .004, -.004, 0, 0, 0, a + .016, b + .01, c + .02), HAIR); // Haarkranz hinten
      // Postmütze
      const T = C.mat4(0, cy + .085, -.012, -.1, 0, 0); H.at(T).lathe([[.194, -.02], [.2, .0], [.2, .055], [.232, .1], [.226, .125], [.15, .148], [.001, .155]], undefined, COATD, 24).ring(.2, .009, [0, .012, 0, Q, 0, 0], BRASS, TAU, 26, 5).ring(.2, .009, [0, .05, 0, Q, 0, 0], RUST, TAU, 26, 5);
      const vis = [[.19, .006], [.235, -.004], [.28, -.026], [.276, -.036], [.23, -.014], [.186, -.006]].map(([r, y]) => { const q = []; for (let i = 0; i <= 14; i++) { const t = lerp(-1.02, 1.02, i / 14), k = Math.cos(t * 1.5) ** .5 || 0; const rr = lerp(.19, r, k); q.push([Math.sin(t) * rr, y * k, Math.cos(t) * rr]); } return q; });
      H.grid(vis, false, undefined, '#3a2f2d').soft([.075, .06, .02], [0, .062, .212, -.2, 0, 0], BRASS, .9, 10).shape([[-.022, -.012], [-.004, .016], [.004, .004], [.01, .009], [.022, -.012]], .006, [0, .06, .22, -.2, 0, 0], CREAM).at();
      mount(THREE, kit, head, H.geo(), .0105, own);
    }
    const UL = .24, FL = .225, upper = new THREE.Group(), fore = new THREE.Group(); driver.add(upper, fore);
    { const U = builder(THREE, C, 11), F = builder(THREE, C, 12); limb(U, [0, 0, 0], [0, UL, 0], .062, .056, COAT); limb(F, [0, 0, 0], [0, FL - .02, 0], .056, .048, COAT); F.ring(.047, .013, [0, FL - .02, 0, Q, 0, 0], CREAM, TAU, 12); handAt(F, C.mat4(0, FL + .01, 0)); mount(THREE, kit, upper, U.geo(), .0105, own); mount(THREE, kit, fore, F.geo(), .0105, own); }
    const SH = V(.185, 1.155, 0), up = V(0, 1, 0), tA = V(0, 0, 0), tB = V(0, 0, 0), pole = V(0, 0, 0), el = V(0, 0, 0);
    const GRIP = [.15, 1.06, .39], bm = new THREE.Matrix4(), bx = V(0, 0, 0), bz = V(0, 0, 0);
    function armTo(k, sw) { // k 0 = Lenkrad, 1 = winken
      tA.set(lerp(GRIP[0], .36 + sw * .07, k), lerp(GRIP[1], 1.45 - Math.abs(sw) * .012, k), lerp(GRIP[2], .33, k)); pole.set(lerp(.25, .35, k), -.8, lerp(-.35, .2, k));
      tB.copy(tA).sub(SH); const d = clamp(tB.length(), .08, UL + FL - .004); tB.normalize(); const ca = (UL * UL + d * d - FL * FL) / (2 * UL * d), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
      pole.addScaledVector(tB, -pole.dot(tB)).normalize(); el.copy(SH).addScaledVector(tB, UL * ca).addScaledVector(pole, UL * sa);
      upper.position.copy(SH); upper.quaternion.setFromUnitVectors(up, tB.copy(el).sub(SH).normalize());
      fore.position.copy(el); tB.copy(tA).sub(el).normalize(); bx.set(lerp(-1, .35, k), 0, lerp(.2, 1, k)); bx.addScaledVector(tB, -bx.dot(tB)).normalize(); bz.crossVectors(bx, tB); fore.quaternion.setFromRotationMatrix(bm.makeBasis(bx, tB, bz));
    }
    driver.traverse(o => { o.receiveShadow = false; }); // hinter Glas soll das Gesicht freundlich hell bleiben
    armTo(0, 0); let forceWave = null; driver.wave = v => { forceWave = v === undefined ? null : v; };
    const wheel = new THREE.Group(); wheel.position.set(.4, 1.09, .9); wheel.rotation.x = -.62; body.add(wheel); // Lenkrad
    { const S = builder(THREE, C, 5); S.ring(.17, .014, [0, 0, 0], '#5b3b2a', TAU, 22, 6).cyl(.036, .036, .03, [0, 0, 0, Q, 0, 0], CREAM, 10); for (let i = 0; i < 3; i++) S.box([.16, .018, .012], [Math.cos(i * TAU / 3 + Q) * .085, Math.sin(i * TAU / 3 + Q) * .085, 0, 0, 0, i * TAU / 3 + Q], CHROME); const m = mount(THREE, kit, wheel, S.geo(), 0, own); m.castShadow = false; }

    mount(THREE, kit, body, B.geo(), .0135, own).name = 'anbau';

    /* ---------- Hecktüren ---------- */
    const hinges = [-1, 1].map(s => {
      const h = new THREE.Group(); h.position.set(s * DX, 0, -2.285); body.add(h);
      const pts = roundPoly([[s * .004, DY0, .012], [s * DX, DY0, .1], [s * DX, DY1, .1], [s * .004, DY1, .012]], .05), sh = new THREE.Shape(pts.map(p => new THREE.Vector2(...p)));
      const g = new THREE.ExtrudeGeometry(sh, { depth: .042, bevelEnabled: false }), parts = [], fixUv = (q, fn) => { const u = q.attributes.uv, p = q.attributes.position, n = q.attributes.normal; for (let i = 0; i < u.count; i++) u.setXY(i, ...(fn ? fn(p, n, i) : SWATCH)); return q; };
      fixUv(g, (p, n, i) => n.getZ(i) < -.5 ? uvOf('D', p.getX(i), p.getY(i), 0) : SWATCH); g.translate(-s * DX, 0, -.042);
      const gp = C.prep(g, '#ffffff'); { const a = gp.attributes.color, n = gp.attributes.normal, t = new THREE.Color('#d9b88c'); for (let i = 0; i < a.count; i++) if (n.getZ(i) > -.5) a.setXYZ(i, t.r, t.g, t.b); } parts.push(gp);
      const add = (q, p, c) => parts.push(C.prep(fixUv(q), c, C.mat4(...p)));
      add(new THREE.BoxGeometry(.5, .5, .012), [-s * .36, .92, .006], '#c39c6c'); add(new THREE.BoxGeometry(.44, .36, .01), [-s * .39, 1.5, .005], '#a9c4b8'); // innen: Verkleidung und Scheibe
      for (const y of [.72, 1.66]) add(new THREE.CylinderGeometry(.018, .018, .12, 8), [s * .008, y, -.03], CHROME);
      if (s > 0) { add(new THREE.CylinderGeometry(.011, .011, .2, 7), [-s * .67, 1.12, -.075], CHROME); for (const y of [1.04, 1.2]) add(new THREE.BoxGeometry(.02, .02, .05), [-s * .67, y, -.055], CHROME); }
      const m = mount(THREE, kit, h, C.merge(parts), 0, own, shellMat); h.add(new THREE.Mesh(m.geometry, doorLine())); m.name = 'hecktuer'; return h;
    });
    function doorLine() { return kit.line(.014); }

    /* ---------- Ladung: ein Netz, setLoad zeigt nur den Anfang ---------- */
    const L = builder(THREE, C, 2203), ends = [0], X3 = [-.43, 0, .43], ZR = [-1.98, -1.57, -1.16, -.75], up2 = FLOOR + .27;
    const put = (fn, ...a) => { fn(L, ...a); ends.push(L.count()); };
    put(crate, X3[0], FLOOR, ZR[0], .06, 'kartoffel'); put(bag, X3[1] + .06, FLOOR, ZR[0] + .02, PI - .15, 'brot'); put(crate, X3[2], FLOOR, ZR[1], -.05, 'apfel'); put(crate, X3[2], FLOOR, ZR[0], .03, 'kraut');
    put(crate, X3[0], FLOOR, ZR[1], -.04, 'milch'); put(bag, X3[1] - .06, FLOOR, ZR[1] + .06, PI + .2, 'lauch'); put(crate, X3[1], FLOOR, ZR[2], .05, 'zitrone'); put(crate, X3[0], up2, ZR[0] + .02, -.09, 'apfel');
    put(crate, X3[2], FLOOR, ZR[2], 0, 'kartoffel'); put(crate, X3[0], FLOOR, ZR[2], .05, 'kraut'); put(bag, X3[2] - .03, up2, ZR[0] + .03, PI + .12, 'obst'); put(crate, X3[2], up2, ZR[1], .08, 'milch'); put(crate, X3[0], up2, ZR[1], .03, 'zitrone');
    put(crate, X3[1], up2, ZR[2], -.05, 'apfel'); put(bag, X3[2], up2, ZR[2], PI - .2, 'brot'); put(bag, X3[0], up2, ZR[2], PI + .15, 'lauch'); put(bag, X3[0], up2 * 2 - FLOOR, ZR[0] + .04, PI - .1, 'lauch'); put(crate, X3[1], up2 * 2 - FLOOR, ZR[2], .06, 'kartoffel');
    const load = mount(THREE, kit, body, L.geo(), .01, own); load.name = 'ladung';
    function setLoad(v) { v = clamp(+v || 0, 0, 1); const n = v > 0 ? Math.max(1, Math.round(v * (ends.length - 1))) : 0; load.geometry.setDrawRange(0, ends[n]); load.visible = load.userData.line.visible = n > 0; }
    setLoad(0);

    /* ---------- Räder: vier Instanzen ---------- */
    const wp = [[WX, FZ], [-WX, FZ], [WX, RZ], [-WX, RZ]], wG = new THREE.Group(); group.add(wG); let wMesh;
    {
      const W = builder(THREE, C, 61), Z = [0, 0, 0, 0, 0, -Q]; // Drehachse x, Außenseite +x
      W.lathe([[.2, -.09], [.3, -.1], [.35, -.085], [.37, -.045], [.37, .045], [.35, .085], [.305, .1]], Z, '#4b413b', 28).lathe([[.305, .1], [.262, .106], [.232, .1], [.226, .085]], Z, '#fbf0d6', 28).lathe([[.226, .085], [.2, .06], [.15, .065], [.13, .085]], Z, RUST, 24).lathe([[.13, .08], [.125, .105], [.08, .128], [.001, .136]], Z, CHROME, 20).cyl(.2, .2, .02, [-.05, 0, 0, 0, 0, Q], DARK, 14);
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; W.soft([.022, .036, .036], [.068, Math.cos(a) * .178, Math.sin(a) * .178], CREAM, .9, 7); } W.soft([.02, .05, .05], [.132, 0, 0], BRASS, .9, 9);
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; W.box([.16, .016, .035], [0, Math.cos(a) * .366, Math.sin(a) * .366, a, 0, 0], '#3e3530'); }
      const g = W.geo(); own.push(g); wMesh = C.inst(wG, g, wp.map(() => new THREE.Matrix4()), kit.mat, { line: .013 }); wMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mats.push(wMesh.userData.line.material); wMesh.name = 'raeder';
    }
    const wm = new THREE.Matrix4(), wq = new THREE.Quaternion(), we = new THREE.Euler(0, 0, 0, 'YXZ'), wv = V(0, 0, 0), one = V(1, 1, 1);
    function placeWheels(roll, st, y) {
      wp.forEach(([x, z], i) => { const flip = x < 0; we.set(flip ? -roll : roll, (i < 2 ? st * .42 : 0) + (flip ? PI : 0), 0); wq.setFromEuler(we); wMesh.setMatrixAt(i, wm.compose(wv.set(x, WR + y[i], z), wq, one)); });
      wMesh.instanceMatrix.needsUpdate = true; if (wMesh.userData.line) wMesh.userData.line.instanceMatrix.needsUpdate = true;
    }

    /* ---------- Schein der Lampen ---------- */
    const quad = (n, names) => { const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); const o = {}; for (const k of names) { o[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute(k, o[k]); } g.instanceCount = n; own.push(g); return [g, o]; };
    const pre = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
    {
      const [g, o] = quad(2, ['iA']); [-1, 1].forEach((s, i) => o.iA.setXYZW(i, s * LAMP[0], LAMP[1], LAMP[2] + .06, .42));
      const m = new THREE.ShaderMaterial({ ...pre, uniforms: { uT: C.time, uLampe: W.uLampe }, vertexShader: `attribute vec4 iA;uniform float uLampe;varying vec2 c;varying float k;void main(){c=position.xy;vec3 n=normalize(mat3(modelViewMatrix)*vec3(iA.x*.2,0.,1.));vec4 m=modelViewMatrix*vec4(iA.xyz,1.);k=smoothstep(-.1,.5,dot(n,normalize(-m.xyz)));m.xy+=c*iA.w*(1.+uLampe);m.z+=.12;gl_Position=projectionMatrix*m;}`,
        fragmentShader: `uniform float uT;varying vec2 c;varying float k;void main(){float r=length(c),a=max(1.-r,0.);a=(a*a*.55+.35*smoothstep(.36,.3,r)*a)*k*(.96+.04*sin(uT*9.));gl_FragColor=vec4(vec3(1.,.78,.38)*a,a*.2);}` });
      mats.push(m); const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = 7; q.name = 'scheinwerfer'; body.add(q);
      // Lichtkegel auf der Straße, nur in der Dämmerung und nachts
      const kg = new THREE.PlaneGeometry(2, 1, 1, 6).rotateX(-PI / 2).translate(0, 0, .5), km = new THREE.ShaderMaterial({ ...pre, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12, uniforms: { uLampe: W.uLampe },
        vertexShader: 'varying vec2 c;void main(){float t=position.z;c=vec2(position.x,t);gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x*(.9+t*2.1),.1,2.2+t*8.5,1.);}',
        fragmentShader: 'uniform float uLampe;varying vec2 c;void main(){float a=smoothstep(1.,.55,abs(c.x))*(1.-.45*smoothstep(.3,.0,abs(c.x))*(1.-c.y))*smoothstep(1.,.1,c.y)*smoothstep(0.,.06,c.y)*uLampe*.42;if(a<.004)discard;gl_FragColor=vec4(vec3(1.,.74,.36)*a,a*.1);}' });
      own.push(kg); mats.push(km); const kegel = new THREE.Mesh(kg, km); kegel.renderOrder = 4; kegel.name = 'lichtkegel'; group.add(kegel);
    }

    const lampe = { ort(v) { if (!group.visible || !group.parent) return false; group.localToWorld(v.set(0, 1.1, 4.6)); return true; }, farbe: '#ffc774', staerke: 11, weite: 12, schein: 0 }; W.lampen.push(lampe);

    /* ---------- Staub und Auspuff: Wölkchen in Weltkoordinaten ---------- */
    const PN = 44, puffs = Array.from({ length: PN }, () => ({ t: 1, T: 1, p: V(0, 0, 0), v: V(0, 0, 0), r0: 0, r1: 0, s: 0, k: 0, a: 0 })), [pg, po] = quad(PN, ['iA', 'iB']); let pn = 0;
    const pMat = new THREE.ShaderMaterial({ ...pre, uniforms: { uLicht: W.uLicht }, vertexShader: `attribute vec4 iA,iB;varying vec2 c;varying vec4 k;void main(){c=position.xy;k=iB;vec4 m=viewMatrix*vec4(iA.xyz,1.);m.xy+=c*iA.w;gl_Position=iB.x<=0.?vec4(2.,2.,2.,1.):projectionMatrix*m;}`,
      fragmentShader: `uniform vec3 uLicht;varying vec2 c;varying vec4 k;${C.NOISE}
       void main(){float n=ns(c*3.+k.y*50.),d=length(c)-.42;for(int i=0;i<6;i++){float w=float(i)*1.047+k.y*6.;d=min(d,length(c-vec2(cos(w),sin(w))*.44)-.2-.16*fract(sin(float(i)*7.+k.y*91.)*43.));}
        d+=(n-.5)*.09;float a=smoothstep(.05,-.05,d+k.w*.1)*k.x;if(a<.004)discard;
        float l=dot(c,vec2(.5,.8))+(n-.5)*.8;vec3 A=mix(vec3(.5,.25,.09),vec3(.42,.37,.32),k.z),B=mix(vec3(.84,.54,.25),vec3(.74,.68,.57),k.z);
        gl_FragColor=vec4(mix(A,B,smoothstep(-.2,.0,l)*.6+smoothstep(.25,.36,l)*.4)*uLicht,1.);
        #include <colorspace_fragment>
        gl_FragColor=vec4(gl_FragColor.rgb*a,a);}` }); mats.push(pMat);
    const pMesh = new THREE.Mesh(pg, pMat); pMesh.frustumCulled = false; pMesh.renderOrder = 6; pMesh.name = 'staub'; group.add(pMesh);
    const prnd = makeRnd(31337), wq2 = new THREE.Quaternion();
    function puff(x, y, z, vx, vy, vz, T, r0, r1, a, kind) { const p = puffs[pn++ % PN]; p.t = 0; p.T = T; p.r0 = r0; p.r1 = r1; p.a = a; p.k = kind; p.s = prnd(); group.localToWorld(p.p.set(x, y, z)); p.v.set(vx, vy, vz).applyQuaternion(group.getWorldQuaternion(wq2)); }

    /* ---------- Hupe: Tonstriche neben den Scheinwerfern ---------- */
    const toot = [-1, 1].map(s => { const h = new THREE.Group(); h.position.set(s * .72, .98, 2.25); h.visible = false; group.add(h); return h; });
    { const mk = s => { const H = builder(THREE, C, 9); [-.1, .5, 1.1].forEach((a, i) => { const l = [.27, .36, .27][i], dx = Math.cos(a) * s, dy = Math.sin(a) + .1, dz = .3, n = Math.hypot(dx, dy, dz), M = new THREE.Matrix4().compose(V(dx / n * .5, dy / n * .5, dz / n * .5), new THREE.Quaternion().setFromUnitVectors(up, V(dx / n, dy / n, dz / n)), one); H.at(M).lathe([[.001, -l / 2], [.02, -l / 2 + .02], [.05, l / 2 - .04], [.036, l / 2 - .006], [.001, l / 2]], undefined, '#ffd166', 8); }); return H.geo(); };
      toot.forEach((h, i) => { const m = mount(THREE, kit, h, mk(i ? 1 : -1), .02, own); m.castShadow = m.receiveShadow = false; }); }

    /* ---------- Bewegung ---------- */
    const spr = (o, to, w, z, dt) => { const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) { o[1] += (w * w * (to - o[0]) - 2 * z * w * o[1]) * h; o[0] += o[1] * h; } return o[0]; };
    const sy = [0, 0], sp = [0, 0], sr = [0, 0], st = [0, 0], dr = [0, 0], hd = [0, 0], wk = [0, 0], wy = [0, 0, 0, 0];
    let roll = 0, t = 0, last = 0, acc = 0, open = 0, honkT = 9, parked = 0, dust = 0, smoke = 0, dist = 0;
    function update(dt, speed = 0, steer = 0) {
      dt = clamp(dt || 0, 0, .1); t += dt; speed = +speed || 0; steer = clamp(+steer || 0, -1, 1); const v = Math.abs(speed), go = Math.min(1, v / 6);
      if (dt > 0) acc = lerp(acc, clamp((speed - last) / dt, -9, 9), Math.min(1, dt * 8)); last = speed; roll = (roll + speed * dt / WR) % (TAU * 100); dist += speed * dt;
      const S = spr(st, steer, 11, 1, dt); for (let i = 0; i < 4; i++) wy[i] = go * .013 * Math.max(0, Math.sin(dist * 2.3 + i * 1.9) * Math.sin(dist * 3.7 + i * 2.7)); placeWheels(roll, S, wy);
      const idle = Math.sin(t * 38) * .0011 * (1 - go);
      body.position.y = spr(sy, go * .012 * (Math.sin(dist * 2.1) + .6 * Math.sin(dist * 3.3 + 1)), 15, .22, dt) + idle;
      body.rotation.x = clamp(spr(sp, -acc * .0085 + go * .006 * Math.sin(dist * 1.7), 9, .3, dt), -.07, .07);
      body.rotation.z = clamp(spr(sr, S * speed * .0085 + go * .008 * Math.sin(dist * 1.3 + 2), 8, .28, dt), -.07, .07) + idle * .4;
      const a = clamp(spr(dr, open * 1.95, 5.2, .72, dt), 0, 2.05); hinges[0].rotation.y = a; hinges[1].rotation.y = -a;
      wheel.rotation.z = -S * 1.7;
      // Fahrer
      parked = v < .08 ? parked + dt : 0; const cyc = (parked - .5) % 6.2, on = forceWave === null ? parked > .5 && cyc < 3 : forceWave, k = clamp(spr(wk, on ? 1 : 0, 8, .9, dt), 0, 1);
      armTo(k, Math.sin(t * 9) * k); const look = parked > .4 ? .72 + .1 * Math.sin(t * .8) : S * .35; head.rotation.set(Math.sin(t * 1.7) * .02 - sp[0] * 1.5 + k * .03, spr(hd, look, 6, .9, dt), -.07 * k + sr[0] * -.8);
      // Wölkchen
      if (v > .6) { dust += dt * Math.min(20, 3 + v * 2.2); while (dust > 1) { dust--; const s = prnd() < .5 ? -1 : 1, d = Math.sign(speed), f = Math.min(1, v / 7); puff(s * WX + prnd.r(-.1, .1), .1, (d > 0 ? RZ : FZ) - d * .42, s * prnd.r(.1, .45), prnd.r(.25, .6), speed * .22, prnd.r(.8, 1.4), prnd.r(.1, .16), prnd.r(.32, .6) * (.55 + .45 * f), .3 + .32 * f, 0); } }
      smoke += dt * (v > .6 ? 2 : 3.2); if (smoke > 1) { smoke = 0; puff(-.55, .3, -2.45, prnd.r(-.08, .02), prnd.r(.1, .2), -prnd.r(.25, .42), prnd.r(1.3, 1.9), .045, prnd.r(.2, .28), .42, 1); }
      puffs.forEach((p, i) => { if (p.t < 1) { p.t += dt / p.T; p.p.addScaledVector(p.v, dt); p.v.multiplyScalar(1 - 1.7 * dt); p.v.y += .12 * dt; } const q = Math.min(1, p.t); po.iA.setXYZW(i, p.p.x, p.p.y, p.p.z, lerp(p.r0, p.r1, 1 - (1 - q) * (1 - q))); po.iB.setXYZW(i, q >= 1 ? 0 : p.a * ss(0, .12, q) * (1 - ss(.45, 1, q)), p.s, p.k, q); }); po.iA.needsUpdate = po.iB.needsUpdate = true;
      // Hupe
      honkT += dt; const hv = honkT < .75; for (const h of toot) { h.visible = hv; if (hv) { const u = (honkT % .36) / .36, w = honkT > .72 ? 0 : Math.sin(Math.min(1, u * 1.15) * PI) ** .5; h.scale.setScalar(Math.max(.01, .55 + .5 * w)); h.visible = w > .15; } }
    }
    function honk() { honkT = 0; sy[1] += .75; sp[1] -= .22; }
    placeWheels(0, 0, wy);

    function dispose() { group.removeFromParent(); for (const o of own) o.dispose(); for (const m of mats) m.dispose(); wMesh.dispose(); if (wMesh.userData.line) wMesh.userData.line.dispose(); kit.free(); const i = W.lampen.indexOf(lampe); if (i >= 0) W.lampen.splice(i, 1); }
    const colliders = [{ x: 0, z: 1.35, r: 1.05 }, { x: 0, z: .65, r: 1.02 }, { x: 0, z: -.05, r: 1.02 }, { x: 0, z: -.75, r: 1.02 }, { x: 0, z: -1.35, r: 1.05 }, { x: .55, z: -1.9, r: .5 }, { x: -.55, z: -1.9, r: .5 }, { x: .5, z: 1.85, r: .52 }, { x: -.5, z: 1.85, r: .52 }];
    return { group, update, doors(o) { open = o ? 1 : 0; }, setLoad, driver, honk, colliders, loadPoint: { x: 0, z: -3.15 }, dispose };
  };

  /* ================================================= FISCHSTAND ================================================= */
  window.makeStand = function (options) {
    const { THREE, C } = options, V = C.V, kit = getKit(THREE, C), own = [], group = new THREE.Group(), B = builder(THREE, C, 8101), r = B.rnd; THREE_ = THREE; group.name = 'fischstand';
    const T = .94; // Tischhöhe
    /* Theke */
    for (let i = 0; i < 3; i++) B.wood([1.62, .05, .215], [0, T - .025, -.2 + i * .222], ['#f2d6a8', '#e6c290', '#efcf9e'][i]);
    for (let i = 0; i < 7; i++) B.wood([.2, .74 + r.r(-.012, .012), .03], [-.636 + i * .212, .5, .262], i % 2 ? '#d9b080' : '#e8c596');
    for (const s of [-1, 1]) { for (let i = 0; i < 2; i++) B.wood([.03, .34, .5], [s * .74, .31 + i * .36, .0], '#d2a878'); B.wood([.085, 2.28, .085], [s * .76, 1.14, -.3], '#c99a68').wood([.085, 2.0, .085], [s * .76, 1.0, .3], '#d6a874'); B.wood([.05, .05, .74], [s * .76, 2.08, 0, .44, 0, 0], '#b98d63').wood([.045, .3, .045], [s * .635, 1.85, .3, 0, 0, s * .8], '#c99a68'); }
    B.wood([1.56, .07, .07], [0, 1.96, .3], '#c99a68').wood([1.56, .07, .07], [0, 2.2, -.3], '#c99a68').wood([1.46, .03, .48], [0, .3, -.02], '#c79a6a').wood([1.6, .09, .04], [0, .85, .28], '#c08a58');
    /* Markise: Streifen mit Durchhang, vorn Bogenkante */
    const N = 9, AW = 1.8, w = AW / N, sag = (x, u) => -.035 * Math.sin(u * PI) - .02 * (1 - (x / .9) ** 2) * u, zA = -.46, zB = .66, yA = 2.33, yB = 2.03;
    for (let i = 0; i < N; i++) {
      const x0 = -AW / 2 + (i + .5) * w, col = i % 2 ? CREAM : RUST, g = new THREE.BoxGeometry(w, .022, 1, 2, 1, 7), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const x = p.getX(k) + x0, u = p.getZ(k) + .5; p.setXYZ(k, x, lerp(yA, yB, u) + sag(x, u) + p.getY(k) + (1 - Math.min(1, Math.abs(p.getX(k)) / (w / 2))) * .012, lerp(zA, zB, u)); } g.computeVertexNormals(); B.add(g, undefined, col);
      const pts = [[-w / 2, 0]]; for (let k = 0; k <= 8; k++) { const a = PI + k / 8 * PI; pts.push([Math.cos(a) * w / 2, -.085 + Math.sin(a) * .075]); } pts.push([w / 2, 0]); B.shape(pts.reverse(), .018, [x0, yB + sag(x0, 1) + .012, zB - .012, -.1, 0, 0], col);
      B.box([w, .012, .024], [x0, yB + sag(x0, 1) - .062, zB + .002, -.1, 0, 0], i % 2 ? RUST : CREAM);
    }
    // Fischschild auf dem Dach
    const FS = [[-.5, 0], [-.4, .09], [-.24, .17], [0, .2], [.22, .12], [.34, .05], [.55, .2], [.49, 0], [.55, -.2], [.34, -.05], [.22, -.11], [0, -.18], [-.24, -.15], [-.4, -.09]].reverse();
    for (const s of [-1, 1]) B.cyl(.014, .014, .26, [s * .16, 2.28, .22], INK, 6);
    B.shape(FS.map(p => [p[0] * .62, p[1] * .72]), .035, [0, 2.44, .2], TEAL).shape([[-.03, .125], [.1, .2], [.15, .09]].reverse(), .03, [0, 2.44, .203], TEALD).ball(.021, [-.2, 2.465, .236], '#fff6e0').ball(.011, [-.203, 2.465, .254], '#2a1b17').ring(.075, .008, [-.17, 2.44, .236, 0, 0, -.8], CREAM, 1.6, 8, 5);
    /* Eiskiste */
    const IX = -.3, IW = .92, ID = .5, IY = T;
    B.box([IW, .03, ID], [IX, IY + .015, -.02], TEALD);
    for (const s of [-1, 1]) { for (let i = 0; i < (s < 0 ? 3 : 1); i++) B.box([IW, .083, .026], [IX, IY + .055 + i * .088, -.02 + s * (ID / 2)], i % 2 ? CREAM : TEAL); for (let i = 0; i < 2; i++) B.box([.026, .083, ID], [IX + s * IW / 2, IY + .055 + i * .075, -.02, i * .2, 0, 0], i ? CREAM : TEAL); for (const q of [-1, 1]) B.box([.045, q < 0 ? .285 : .11, .045], [IX + s * (IW / 2 - .005), IY + (q < 0 ? .142 : .055), -.02 + q * (ID / 2 - .005)], CREAM); }
    B.soft([IW - .04, .14, ID + .02], [IX, IY + .105, -.02, .3, 0, 0], '#dcecea', .3, 18, 'plain', () => 1.2);
    for (let i = 0; i < 60; i++) { const z = r.r(-.21, .2); B.box([.05, .045, .05], [IX + r.r(-.4, .4), IY + .166 - z * .3 + r.r(0, .02), -.02 + z, r() * 3, r() * 3, 0], r.pick(['#f4fbf6', '#d2e8e8', '#e6f4f0', '#c4dfe2']), 'plain', () => 1.2); }
    /* Kreidetafel, Münzdose, Kleinkram */
    B.wood([.8, .56, .025], [0, .5, .292], '#a87546'); B.add(new THREE.PlaneGeometry(.7, .465), [0, .5, .309], '#ffffff', 'board'); for (const s of [-1, 1]) B.wood([.82, .05, .035], [0, .5 + s * .255, .302], '#d79f62').wood([.05, .52, .034], [s * .385, .5, .302], '#d79f62');
    B.at(.66, T, .13).lathe([[.001, 0], [.072, 0], [.075, .01], [.072, .02], [.072, .125], [.076, .135], [.07, .148], [.001, .15]], undefined, RUST, 18).ring(.0735, .006, [0, .03, 0, Q, 0, 0], BRASS, TAU, 18, 5).ring(.0735, .006, [0, .12, 0, Q, 0, 0], BRASS, TAU, 18, 5).box([.06, .006, .012], [0, .152, 0, 0, .2, 0], DARK).cyl(.034, .034, .008, [0, .172, 0, Q, .2, 0], '#eec04f', 14).cyl(.03, .03, .012, [0, .075, .067, Q, 0, 0], '#f3cf72', 14);
    for (const [x, z, n] of [[-.13, .06, 3], [-.08, .12, 1]]) for (let i = 0; i < n; i++) B.cyl(.027, .027, .009, [x + r.r(-.004, .004), .005 + i * .0095, z], i % 2 ? '#dba93f' : '#eec04f', 12);
    B.at(); B.cyl(.045, .045, .34, [.52, T + .045, -.2, 0, 0, Q], PAPER, 12, 'paper').box([.24, .004, .16], [.52, T + .003, -.09, 0, .1, 0], '#dcb685', 'paper'); // Packpapier
    B.soft([.09, .07, .09], [.3, T + .035, .19], '#e9d6a6', .7, 10); // Schnurknäuel
    // Unter der Theke, neben dem Stand
    crate(B, -1.02, 0, .02, .25, 'zitrone', .38, .26, .32); crate(B, -.4, .315, -.04, 0, 'kraut', .38, .22, .32);
    B.at(1.0, 0, .08).lathe([[.001, 0], [.12, 0], [.165, .27], [.178, .275], [.17, .29], [.155, .27], [.11, .03]], undefined, '#a3b5ae', 18).ring(.142, .006, [0, .13, 0, Q, 0, 0], '#7f918c', TAU, 18, 5).ring(.168, .008, [0, .275, 0, -.35, 0, 0], INK, PI, 14, 5).cyl(.02, .02, .08, [0, .432, -.057, 0, 0, Q], '#c79a6a', 8);
    for (let i = 0; i < 7; i++) { const a = i * 2.4; B.tube([[Math.cos(a) * .05, .2, Math.sin(a) * .05], [Math.cos(a) * .09, .4, Math.sin(a) * .09], [Math.cos(a) * .15, .5 + (i % 3) * .05, Math.sin(a) * .15]], .008, MOSS, { n: 4, k: 4 }).soft([.075, .06, .075], [Math.cos(a) * .155, .52 + (i % 3) * .05, Math.sin(a) * .155], [RUST, MUST, '#d9793f'][i % 3], .9, 8); }
    B.at(); // Wimpelschnur unter der Markise
    for (let i = 0; i < 7; i++) { const x = -.6 + i * .2, y = 1.9 - .07 * (1 - (x / .7) ** 2); B.shape([[-.055, 0], [.055, 0], [0, -.11]].reverse(), .005, [x, y, .345], [MUST, TEAL, CREAM, RUST][i % 4]); }
    B.tube([-1, -.5, 0, .5, 1].map(q => [q * .74, 1.905 - .07 * (1 - q * q), .345]), .005, INK, { n: 12, k: 4 });
    mount(THREE, kit, group, B.geo(), .0135, own).name = 'stand';

    /* Hängewaage, pendelt leicht */
    const scale = new THREE.Group(); scale.position.set(.42, 1.93, .1); group.add(scale);
    {
      const S = builder(THREE, C, 77); S.wood([.05, .05, .5], [0, .06, -.05], '#b98d63').ring(.022, .006, [0, .012, 0, 0, Q, 0], INK, TAU, 10, 5).cyl(.008, .008, .07, [0, -.04, 0], INK, 6);
      S.cyl(.105, .105, .06, [0, -.17, 0, Q, 0, 0], BRASS, 22).cyl(.088, .088, .008, [0, -.17, .032, Q, 0, 0], '#fdf3da', 22); for (let i = 0; i < 9; i++) { const a = lerp(-2.2, 2.2, i / 8); S.box([.006, .018, .004], [Math.sin(a) * .073, -.17 + Math.cos(a) * .073, .037, 0, 0, -a], INK); } S.box([.009, .068, .005], [-.018, -.143, .039, 0, 0, .55], RUST).ball(.01, [0, -.17, .04], INK);
      S.cyl(.007, .007, .06, [0, -.3, 0], INK, 6); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .5; S.tube([[0, -.32, 0], [Math.cos(a) * .148, -.565, Math.sin(a) * .148]], .0045, INK, { n: 1, k: 4 }); }
      S.lathe([[.001, -.625], [.08, -.62], [.13, -.595], [.157, -.565], [.15, -.56], [.12, -.585], [.07, -.605], [.001, -.61]], undefined, CHROME, 20);
      mount(THREE, kit, scale, S.geo(), .009, own).name = 'waage';
    }

    /* Fische auf dem Eis: Seitenlage, Kopf zur Kundschaft */
    const F = builder(THREE, C, 313), ends = [0], LOOK = [['#6f7f5c', '#d98a72'], ['#8a6a44', '#e0b070'], ['#5f8186', '#c9d2c0'], ['#a85a44', '#e39a74'], ['#74805a', '#dba07c'], ['#587a80', '#d6cfae']];
    for (let i = 0; i < 6; i++) {
      const [back, band] = LOOK[i], x = IX - .355 + i * .142, s = [1, .92, 1.08, .96, 1.04, .9][i], L = .4 * s;
      const M = C.mat4(x, IY + .222, .0, .32, .2 + r.r(-.08, .08), 0), rows = [], prof = [[0, .001], [.03, .4], [.1, .72], [.22, .96], [.38, 1], [.55, .86], [.72, .56], [.84, .3], [.9, .27]];
      for (const [u, k] of prof) { const row = []; for (let j = 0; j <= 12; j++) { const a = -j / 12 * TAU; row.push([Math.cos(a) * .064 * s * k, Math.sin(a) * .036 * s * k, (.5 - u) * L]); } rows.push(row); } // x = Rücken/Bauch, y = oben
      const cb = new THREE.Color(back), cc = new THREE.Color(band), cw = new THREE.Color('#f6ead0'), ct = new THREE.Color(), inv = M.clone().invert(), pv = V(0, 0, 0);
      const tint = (a, b, c) => { pv.set(a, b, c).applyMatrix4(inv); const h = pv.x / (.064 * s); ct.copy(cw).lerp(cc, ss(-.55, -.1, h)).lerp(cb, ss(.12, .42, h)); return '#' + ct.multiplyScalar(1.12).getHexString(); };
      F.at(M).grid(rows, true, undefined, '#ffffff', tint);
      const fl = (pts, c) => F.shape(pts.map(p => [p[0] * s, -p[1] * s]).reverse(), .008, [0, .005, 0, Q, 0, 0], c); // Flossen, Ebene x/z
      fl([[-.012, .155], [.012, .155], [.07, .225], [.03, .205], [0, .2], [-.03, .205], [-.07, .225]], back); fl([[.05, -.02], [.092, .02], [.08, .06], [.045, .05]], back); fl([[-.05, .05], [-.085, .09], [-.04, .085]], band);
      F.shape([[-.012, .012], [.012, .012], [.022, -.055], [-.03, -.048]].map(p => [p[0] * s, p[1] * s]), .006, [-.012, .04 * s, .07 * s, Q - .1, 0, 0], band);
      F.ball(.0115 * s, [.012 * s, .028 * s, L * .5 - .042 * s], '#fbf2d8').ball(.0075 * s, [.012 * s, .0365 * s, L * .5 - .04 * s], '#2a1b17', 1);
      for (const [u, h, e] of [[.45, .5, .98], [.52, .3, .9], [.58, .52, .8], [.66, .34, .68], [.38, .38, 1], [.31, .56, .99]]) F.ball(.0055, [h * .064 * s * e, .034 * s * e * Math.sqrt(1 - h * h), (.5 - u) * L], '#4a3830', 0);
      F.at(); ends.push(F.count());
    }
    const fish = mount(THREE, kit, group, F.geo(), .009, own); fish.name = 'fische'; let shown = 0, pop = 9, t = 0;
    function setFish(n) { n = clamp(Math.round(+n || 0), 0, 6); if (n > shown) pop = 0; shown = n; fish.geometry.setDrawRange(0, ends[n]); fish.visible = fish.userData.line.visible = n > 0; }
    setFish(0);
    function update(dt) {
      t += dt; pop += dt; const k = pop < .5 ? Math.sin(pop / .5 * PI) * .02 : 0; fish.position.y = fish.userData.line.position.y = k;
      scale.rotation.set(Math.sin(t * 1.3) * .03, Math.sin(t * .5) * .06, Math.sin(t * 1.05 + 1) * .035 + (pop < 1.5 ? Math.sin(pop * 9) * .06 * (1.5 - pop) : 0));
    }
    function dispose() { group.removeFromParent(); for (const o of own) o.dispose(); kit.free(); }
    return { group, update, colliders: [{ x: -.55, z: 0, r: .42 }, { x: 0, z: 0, r: .42 }, { x: .55, z: 0, r: .42 }, { x: -1.02, z: .02, r: .24 }, { x: 1.0, z: .08, r: .2 }], sellPoint: { x: 0, z: 1.0 }, setFish, dispose };
  };
})();
