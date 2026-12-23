/* huette.js - begehbare Blockhütte. Klassisches Script, setzt window.buildCabin.
 * buildCabin({THREE,map,C}) -> {group,decks,walls,door,doorWall,stations,fireSpots,chimney,inside,update,bausatz}
 * bausatz: Werkzeug für einbau.js (dieselben Materialien, Maße und Fenster), damit Ausbauten zur Hütte passen.
 * Hüttenkoordinaten: x quer, +z = Vorderseite (Veranda), y = 0 am Boden, Fußboden bei F.
 * walls/doorWall: Hüttenkoordinaten {x,z,hx,hz,h}, h = Oberkante über dem Boden. Alles andere: Weltkoordinaten. */
window.buildCabin = function ({ THREE, map: M, C: comic }) {
  const { prep, merge, mat4, toon, outline, tex, S } = comic, col = S.colors, rnd = comic.random(9127);
  const PI = Math.PI, Q = PI / 2, F = .55, group = new THREE.Group();
  const P = .38, R = .21, WX = 4.825, WZ = 3.575;             // Reihenhöhe, Stammradius, Wandachsen
  const A = .66, T = Math.tan(A), EAVE = 3.1, under = z => EAVE + T * (WZ - Math.abs(z)); // Dachunterseite über Fußboden
  const cab = M.cabin;
  group.position.set(cab.x, M.height(cab.x, cab.z), cab.z); group.rotation.y = cab.rot; group.updateMatrixWorld(true);
  const world = (x, y, z) => group.localToWorld(new THREE.Vector3(x, y, z));
  const jit = a => (rnd() - .5) * 2 * a, pick = a => a[Math.floor(rnd() * a.length)];
  const shade = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();

  /* ---------- Texturen und Materialien ---------- */
  function paint(w, h, fn) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function dabs(g, w, h, n, cols, len, wid, ang, al) {
    g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = ang + jit(.5), l = len * (.5 + rnd()), x = rnd() * w, y = rnd() * h;
      g.globalAlpha = al * (.5 + rnd() * .5); g.strokeStyle = pick(cols); g.lineWidth = wid * (.5 + rnd());
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    g.globalAlpha = 1;
  }
  // helleres Holz: gemalte Holztextur mit heller Lasur
  const wash = (c, a) => { const t = paint(256, 256, g => { g.drawImage(S.draw('wood', 256), 0, 0); g.globalAlpha = a; g.fillStyle = c; g.fillRect(0, 0, 256, 256); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const maps = {
    wood: () => tex('wood'), pale: () => wash('#ecd9b6', .5), logs: () => wash('#e6c796', .3), roof: () => tex('roof'), stone: () => tex('stone'),
    plain: () => { const t = paint(256, 256, (g, w, h) => { g.fillStyle = '#f1ece4'; g.fillRect(0, 0, w, h); dabs(g, w, h, 170, ['#ffffff', '#ddd3c8', '#fff6e6', '#e6ddd2'], 46, 11, -.6, .5); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; },
    end: () => paint(128, 128, g => {
      g.fillStyle = '#d9a766'; g.fillRect(0, 0, 128, 128); g.lineWidth = 3;
      for (let r = 58; r > 5; r -= 9) { g.strokeStyle = r > 54 ? '#5b3a26' : '#a8703f'; g.globalAlpha = r > 54 ? 1 : .75; g.lineWidth = r > 54 ? 9 : 3; g.beginPath(); g.ellipse(64 + jit(2), 64 + jit(2), r, r * (.95 + rnd() * .06), 0, 0, 7); g.stroke(); }
    })
  };
  /* Punktlichter ohne Schatten würden durch Wände und Dach leuchten. Darum bekommt der Lichtbaustein von three.js
   * (gilt für alle beleuchteten Materialien, auch Boden und Figuren) eine Prüfung: Licht in der Hütte bleibt drinnen
   * und fällt nur gedämpft auf die Veranda, Licht von draußen kommt nicht hinein. */
  {
    const n = v => v.toFixed(5), o = group.position, sn = Math.sin(cab.rot), cs = Math.cos(cab.rot), chunk = THREE.ShaderChunk;
    const L = 'getPointLightInfo( pointLight, geometryPosition, directLight );', G = 'vec3 geometryPosition = - vViewPosition;', src = chunk.lights_fragment_begin.replace(/\/\*cab\*\/[\s\S]*?\/\*bac\*\//g, '');
    const loc = (v, p) => `vec3 ${v}=(cabW*vec4(${p},1.)).xyz-vec3(${n(o.x)},${n(o.y)},${n(o.z)});${v}=vec3(${v}.x*(${n(cs)})-${v}.z*(${n(sn)}),${v}.y,${v}.x*(${n(sn)})+${v}.z*(${n(cs)}));`;
    const inn = v => `step(abs(${v}.x),4.84)*step(abs(${v}.z),3.6)*step(${v}.y,${n(F + under(0) + .06)}-${n(T)}*abs(${v}.z))*step(-.2,${v}.y)`;
    // Lage des Bildpunkts nur einmal rechnen, je Licht dann nur noch dessen Ort
    chunk.lights_fragment_begin = src.replace(G, G + `/*cab*/
      #if NUM_POINT_LIGHTS>0
       mat4 cabW=inverse(viewMatrix);${loc('cb', 'geometryPosition')}
       float ib=${inn('cb')},po=step(3.6,cb.z)*(1.-smoothstep(5.,7.4,cb.z))*(1.-smoothstep(3.4,5.,abs(cb.x)))*step(cb.y,3.5)*.75;
      #endif
      /*bac*/`).replace(L, L + `/*cab*/{${loc('ca', 'pointLight.position')}directLight.color*=mix(1.-ib,max(ib,po),${inn('ca')});}/*bac*/`);
  }
  const mats = {};
  const mat = k => mats[k] || (mats[k] = k === 'glow' ? new THREE.MeshBasicMaterial({ vertexColors: true }) : toon({ map: maps[k]() }, { nass: k === 'roof' ? .8 : 0 }));

  /* ---------- Bausatz: Teile sammeln, je Material verschmelzen ----------
   * Lage p = [x,y,z,rx,ry,rz] relativ zum Bezugspunkt at(...). */
  function kit(uv = .33, seg = 9) {
    const parts = {}; let B = new THREE.Matrix4();
    const add = (k, g, p, c) => { (parts[k] || (parts[k] = [])).push(prep(g, c || '#ffffff', B.clone().multiply(mat4(...p)))); };
    const K = {
      at(x = 0, y = 0, z = 0, ry = 0, rx = 0) { B = mat4(x, y, z, 0, ry, 0).multiply(mat4(0, 0, 0, rx)); return K; },
      boxUv(g, d) {
        const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, ou = rnd(), ov = rnd();
        for (let i = 0; i < p.count; i++) {
          const a = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs), m = a.indexOf(Math.max(...a)), v = [p.getX(i), p.getY(i), p.getZ(i)];
          const ax = [0, 1, 2].filter(q => q !== m).sort((q, r) => d[r] - d[q]);
          u.setXY(i, v[ax[0]] * uv + ou, v[ax[1]] * uv + ov);
        }
        return g;
      },
      box(k, d, p, c) { add(k, K.boxUv(new THREE.BoxGeometry(...d), d), p, c); return K; },
      // Kasten, dessen Oberseite auf tx/tz schrumpft
      taper(k, d, tx, tz, p, c) {
        const g = K.boxUv(new THREE.BoxGeometry(...d), d), q = g.attributes.position;
        for (let i = 0; i < q.count; i++) if (q.getY(i) > 0) { q.setX(i, q.getX(i) * tx); q.setZ(i, q.getZ(i) * tz); }
        g.computeVertexNormals(); add(k, g, p, c); return K;
      },
      cyl(k, r1, r2, h, p, c, s = 10) { add(k, new THREE.CylinderGeometry(r1, r2, h, s), p, c); return K; },
      // Rundholz; ends = helle Schnittflächen mit Jahresringen
      log(r, len, p, c, ends = true, s = seg) {
        const g = new THREE.CylinderGeometry(r, r, len, s, 1, ends), u = g.attributes.uv, o = rnd(), a = rnd() * 6;
        for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) * len * uv + o, u.getX(i) * r * 6.28 * uv + o * 3);
        g.rotateY(a); add(r > .2 ? 'logs' : 'wood', g, p, c);
        if (ends) for (const e of [-1, 1]) add('end', new THREE.CircleGeometry(r, s).rotateX(-e * Q).rotateY(a + Q).translate(0, e * len / 2, 0), p);
        return K;
      },
      // weiches Kissen: Kugel, zu einem runden Kasten aufgeblasen
      soft(k, d, p, c, e = .45, s = 12) {
        const g = new THREE.SphereGeometry(1, s, Math.round(s * .7)), q = g.attributes.position, f = v => Math.sign(v) * Math.pow(Math.abs(v), e);
        for (let i = 0; i < q.count; i++) q.setXYZ(i, f(q.getX(i)) * d[0] / 2, f(q.getY(i)) * d[1] / 2, f(q.getZ(i)) * d[2] / 2);
        g.computeVertexNormals(); add(k, g, p, c); return K;
      },
      ball(k, r, p, c, d = 1) { add(k, new THREE.IcosahedronGeometry(r, d), p, c); return K; },
      ring(k, r, t, p, c, arc = PI * 2, s = 16) { add(k, new THREE.TorusGeometry(r, t, 6, s, arc), p, c); return K; },
      lathe(k, pts, p, c, s = 12) { add(k, new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(...q)), s), p, c); return K; },
      shape(k, pts, depth, p, c, curve = false) {
        const v = pts.map(q => new THREE.Vector2(...q)), sh = curve ? new THREE.Shape(new THREE.SplineCurve([...v, v[0]]).getPoints(28)) : new THREE.Shape(v);
        const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }); g.attributes.uv.array.forEach((q, i, a) => a[i] = q * uv); add(k, g, p, c); return K;
      },
      // Stoffbahn mit Falten
      cloth(w, h, p, c, folds = 4, amp = .035, flare = 0) {
        const g = new THREE.BoxGeometry(w, h, .025, folds * 6, 3, 1), q = g.attributes.position;
        for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i); q.setZ(i, q.getZ(i) + Math.sin((x / w + .5) * folds * PI * 2) * amp * (.6 + .4 * (.5 - y / h))); q.setX(i, x * (1 + flare * (.5 - y / h))); }
        g.computeVertexNormals(); add('plain', g, p, c); return K;
      },
      add, parts,
      build(line, parent = group) {
        const o = new THREE.Group();
        for (const k in parts) {
          const g = merge(parts[k]), m = new THREE.Mesh(g, mat(k)); m.castShadow = k !== 'glow'; m.receiveShadow = k !== 'glow'; o.add(m);
          if (line && k !== 'glow') o.add(new THREE.Mesh(g, outline(line)));
        }
        parent.add(o); return o;
      }
    };
    return K;
  }
  const IRON = '#4a4340', BRASS = '#d9a544', CORK = '#d6a877', RED = '#b5492f', TEAL = '#4f8583', CREAM = '#f0dfba', MOSS = '#7d8446', BLUE = '#5b7f94', MUST = '#d9a03f', ROSE = '#b0566a', DARK = '#7d5136';

  const O = kit(.33, 10), I = kit(.55, 8), glass = [], fenster = [];

  /* ---------- Blockwände ---------- */
  // Wand im eigenen Bezugssystem: u = lokales x, +z = nach außen. half = Versatz der Reihen um eine halbe Stammstärke
  const cuts = (a, b, holes) => { let l = [[a, b]]; for (const h of holes) l = l.flatMap(([p, q]) => h[1] <= p || h[0] >= q ? [[p, q]] : [[p, h[0]], [h[1], q]].filter(e => e[1] - e[0] > .02)); return l; };
  const LOGT = ['#ffffff', '#f4e6d4', '#ead9c4', '#fff4e2'];
  function wall(x, z, ry, len, half, holes) {
    O.at(x, F, z, ry);
    const rows = half ? 16 : 8, core = len - .4;
    for (let i = 0; i < rows; i++) {
      const y = half ? i * P : (i + .5) * P, hs = holes.filter(h => i >= h.r0 && i <= h.r1).map(h => [h.u - h.w / 2, h.u + h.w / 2]);
      let e = len + jit(.05);
      if (half) { const lim = WZ - (y - EAVE) / T - .03; if (lim < .2) break; e = Math.min(e, lim); }
      const r = R + jit(.006);
      for (const [a, b] of cuts(-e, e, hs)) O.log(r, b - a, [(a + b) / 2, y, 0, 0, 0, Q], pick(LOGT));
      if (i < 8) for (const [a, b] of cuts(-core, core, hs)) O.box('plain', [b - a, P, .22], [(a + b) / 2, y, 0], '#d8bd92');
    }
    if (half) { const y = 7.5 * P, w = WZ + .02; O.shape('plain', [[-w, y], [w, y], [w, EAVE], [0, under(0)], [-w, EAVE]], .22, [0, 0, -.11], '#d8bd92'); }
  }
  // Fenster: echte Öffnung mit Futter, Rahmen, Sprossen, Glas und Vorhängen
  function windowAt(x, z, ry, u, w, y0, y1, o = {}) {
    const h = y1 - y0, cy = (y0 + y1) / 2, K = O.at(x, F, z, ry), W = '#e8cfa8', D = '#c79a6a'; fenster.push({ x, z, ry, u, w, y0, y1, farbe: o.curtain || RED });
    for (const s of [-1, 1]) {
      K.box('wood', [.07, h, .5], [u + s * (w / 2 - .035), cy, 0], D);
      K.box('wood', [w, .07, .5], [u, cy + s * (h / 2 - .035) + (s > 0 ? .02 : -.01), 0], D);
      for (const q of [-1, 1]) { K.box('pale', [.13, h + .24, .06], [u + s * (w / 2 + .045), cy, q * .255], W); if (s > 0) K.box('pale', [w + .3, .15, .075], [u, y1 + .055, q * .258], W); }
    }
    K.box('pale', [w + .34, .075, .24], [u, y0 - .02, .33], W); K.box('pale', [w + .3, .06, .16], [u, y0 - .02, -.3], W);
    const iw = w - .14, ih = h - .1;
    for (const s of [-1, 1]) { K.box('pale', [.055, ih, .07], [u + s * (iw / 2 - .027), cy, .06], CREAM); K.box('pale', [iw - .11, .055, .07], [u, cy + s * (ih / 2 - .027), .06], CREAM); }
    const nx = o.cols || 2; for (let i = 1; i < nx; i++) K.box('pale', [.045, ih - .11, .055], [u - iw / 2 + iw * i / nx, cy, .06], CREAM);
    K.box('pale', [iw - .11, .045, .05], [u, cy + ih * .12, .06], CREAM);
    glass.push(new THREE.PlaneGeometry(iw - .06, ih - .06).applyMatrix4(mat4(x, F, z, 0, ry, 0).multiply(mat4(u, cy, .055))));
    if (o.shutters) for (const s of [-1, 1]) {
      const sx = u + s * (w / 2 + .13 + w * .24), sw = w * .46;
      K.box('plain', [sw, h + .16, .05], [sx, cy, .25], o.shutters);
      for (const q of [-1, 1]) K.box('plain', [sw - .04, .09, .03], [sx, cy + q * h * .36, .29], shade(o.shutters, .8));
      K.shape('plain', [[0, .07], [.06, 0], [0, -.07], [-.06, 0]], .02, [sx, cy, .27], CREAM);
    }
    I.at(x, F, z, ry);
    const cc = o.curtain || RED, dr = h + .16;
    I.log(.022, w + .62, [u, y1 + .1, -.45, 0, 0, Q], DARK, false); for (const s of [-1, 1]) { I.ball('plain', .04, [u + s * (w / 2 + .32), y1 + .1, -.45], BRASS); I.box('plain', [.03, .03, .24], [u + s * (w / 2 + .24), y1 + .1, -.335], IRON); }
    for (const s of [-1, 1]) {
      I.cloth(.36, dr, [u + s * (w / 2 + .05), y1 + .07 - dr / 2, -.45], cc, 4, .028, .12);
      I.box('plain', [.38, .05, .1], [u + s * (w / 2 + .05), cy - h * .12, -.45], shade(cc, .7));
      for (let i = 0; i < 4; i++) I.ring('plain', .035, .008, [u + s * (w / 2 + .05) + (i - 1.5) * .1, y1 + .1, -.45, 0, Q, 0], BRASS, PI * 2, 8);
    }
    I.cloth(w + .5, .2, [u, y1 + .02, -.5], shade(cc, 1.15), 9, .018);
  }
  const WY = [2 * P, 6 * P], SY = [2.5 * P, 5.5 * P], BY = [3 * P, 6 * P];
  wall(0, WZ, 0, 5.2, false, [{ u: 0, w: 1.5, r0: 0, r1: 5 }, { u: -3, w: 1.6, r0: 2, r1: 5 }, { u: 3, w: 1.6, r0: 2, r1: 5 }]);
  wall(0, -WZ, PI, 5.2, false, [{ u: 1.93, w: .76, r0: 3, r1: 5 }]);
  wall(-WX, 0, -Q, 3.95, true, [{ u: 2.1, w: 1.2, r0: 3, r1: 5 }]);
  wall(WX, 0, Q, 3.95, true, [{ u: -1.35, w: 1.1, r0: 3, r1: 5 }]);
  windowAt(0, WZ, 0, -3, 1.6, ...WY, { cols: 2 }); windowAt(0, WZ, 0, 3, 1.6, ...WY, { cols: 2 });
  windowAt(0, -WZ, PI, 1.93, .76, ...BY, { curtain: MUST });
  windowAt(-WX, 0, -Q, 2.1, 1.2, ...SY, { shutters: '#7d9a86' }); windowAt(WX, 0, Q, -1.35, 1.1, ...SY, { shutters: '#7d9a86', curtain: MUST });

  // Türrahmen
  O.at(0, F, WZ);
  for (const s of [-1, 1]) { O.box('wood', [.07, 2.3, .5], [s * .715, 1.13, 0], '#c79a6a'); for (const q of [-1, 1]) O.box('pale', [.15, 2.36, .06], [s * .775, 1.17, q * .255], '#e8cfa8'); }
  O.box('wood', [1.5, .09, .5], [0, 2.295, 0], '#c79a6a'); for (const q of [-1, 1]) O.box('pale', [1.86, .17, .08], [0, 2.37, q * .258], '#e8cfa8');
  O.box('wood', [1.5, .09, .58], [0, -.022, .02], '#b98a5a');

  /* ---------- Sockel, Böden, Veranda ---------- */
  O.at(); I.at();
  for (const s of [-1, 1]) { O.box('stone', [10.3, 1, .5], [0, .045, s * 3.66]); O.box('stone', [.5, .84, 6.9], [s * 4.9, -.06, 0]); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) O.taper('stone', [.8, .75, .8], .85, .85, [x * 4.95, .02, z * 3.7]);
  for (let i = 0; i < 30; i++) I.box('pale', [.305, .08, 6.86], [-4.5 + i * .3103, F - .04, 0], pick(['#d9c3a6', '#cdb596', '#e2cdb0', '#c4ab8c']));
  I.box('plain', [9.4, .05, 6.86], [0, F - .1, 0], '#4a3020');
  for (let i = 0; i < 9; i++) O.box('pale', [10.1 + jit(.05), .09, .296], [0, F - .045, 4.02 + i * .3], pick(['#e6cba6', '#dcbd96', '#efd6b2']));
  O.box('pale', [10.1, .09, .1], [0, F - .047, 3.825], '#c9ab86');
  O.box('wood', [10, .16, .1], [0, F - .17, 6.5], '#b98d63'); for (const s of [-1, 1]) O.box('wood', [.1, .16, 2.6], [s * 4.95, F - .17, 5.2], '#b98d63');
  for (const x of [-4.8, -1.25, 1.25, 4.8]) O.taper('stone', [.5, .75, .5], .8, .8, [x, .06, 6.35]);
  O.box('plain', [9.7, .5, .04], [0, .12, 6.1], '#3f2b20');
  for (const [z, y] of [[6.76, F * 2 / 3], [7.14, F / 3]]) { O.box('pale', [2.3, .08, .42], [0, y - .04, z], '#e6cba6'); O.box('wood', [2.2, y, .06], [0, y / 2 - .06, z + .14], '#a87c55'); }
  for (const s of [-1, 1]) O.log(.13, 2.0, [s * 4.8, F + 1.0, 6.35]).log(.13, 2.0, [s * 1.25, F + 1.0, 6.35]);
  O.at();
  // Pfosten bis zum Verandadach, Rähm, Streben
  const PA = .19, py = z => 3.0 - Math.tan(PA) * (z - 3.7);
  for (const x of [-4.8, -1.25, 1.25, 4.8]) { O.log(.128, .3, [x, F + py(6.35) - .3, 6.35], '#fff', false); for (const s of [-1, 1]) if (Math.abs(x + s * .3) < 4.8) O.log(.055, .62, [x + s * .24, F + 1.96, 6.35, 0, 0, -s * .75], '#f0dcc0', false); }
  O.log(.12, 10.5, [0, F + py(6.35) - .11, 6.35, 0, 0, Q]);
  for (const x of [-4.8, -2.4, 0, 2.4, 4.8]) O.log(.075, 2.75, [x, F + py(5.15) - .06, 5.15, Q + PA, 0, 0], '#f4e2c8');
  // Geländer mit Andreaskreuzen
  const rail = (x0, z0, x1, z1) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.25)), L = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0), d = L / n, a = Math.atan2(.62, d);
    O.at((x0 + x1) / 2, F, (z0 + z1) / 2, ry).log(.068, L, [0, .93, 0, 0, 0, Q], '#fff0da', false).log(.045, L, [0, .16, 0, 0, 0, Q], '#f0dcc0', false);
    for (let i = 0; i < n; i++) { const c = -L / 2 + d * (i + .5); for (const s of [-1, 1]) O.log(.034, Math.hypot(d, .7), [c, .54, s * .02, 0, 0, Q + s * a], '#e8cfa8', false, 7); if (i) O.log(.045, .8, [c - d / 2, .54, 0], '#f0dcc0', false); }
    O.at();
  };
  rail(1.25, 6.35, 4.8, 6.35); rail(-4.8, 6.35, -1.25, 6.35); rail(4.8, 3.85, 4.8, 6.35); rail(-4.8, 6.35, -4.8, 3.85);

  /* ---------- Dach ---------- */
  // einzelne Schindeln, jede zeigt genau eine gemalte Schindel der Dachtextur
  function shingles(L, W, x, y, z, ry, rx) {
    O.at(x, y, z, ry, rx);
    for (let k = 0, e = L + .07; e > .16; k++, e -= .47) {
      let u = -W + (k % 2 ? -.27 : 0);
      while (u < W - .03) {
        let w = .5 + jit(.09), a = Math.max(u, -W), b = Math.min(u + w, W); u += w; if (b - a < .1) continue;
        const end = e + jit(.025), top = Math.max(.0, end - .7), len = end - top, g = new THREE.BoxGeometry(b - a - .014, .055, len), p = g.attributes.position, uv = g.attributes.uv;
        const c = Math.floor(rnd() * 5), r = Math.floor(rnd() * 4), x0 = (c + (r % 2 ? .5 : 0)) * 51.2 + 4;
        for (let i = 0; i < p.count; i++) uv.setXY(i, (x0 + (p.getX(i) / (b - a) + .5) * 43) / 256, 1 - (r * 64 + 12 + (p.getZ(i) / len + .5) * 50) / 256);
        O.add('roof', g, [(a + b) / 2, .205 + jit(.006), (top + end) / 2, -.075, jit(.012), 0], pick(['#ffffff', '#ffe9d2', '#f0d9c4', '#e9e2c4', '#ffdcc0', '#dccdb4']));
      }
    }
    O.at();
  }
  const RX = 5.62;
  for (const s of [1, -1]) {
    const ze = s > 0 ? 3.74 : 4.45, L = ze / Math.cos(A), ry = s > 0 ? 0 : PI, y = F + under(0);
    I.at(0, y, 0, ry, A); for (let i = 0; i < Math.ceil(L / .34); i++) { const a = i * .34, b = Math.min(L, a + .336); I.box('wood', [RX * 2 - .06, .06, b - a], [0, .032, (a + b) / 2], pick(['#e6c8a0', '#dab98f', '#efd4ae'])); }
    O.at(0, y, 0, ry, A).box('plain', [RX * 2 - .04, .1, L], [0, .11, L / 2], '#5a3b29');
    for (const q of [-1, 1]) O.box('wood', [.08, .26, L + .1], [q * RX, .09, L / 2], '#d9b588');
    if (s < 0) O.box('wood', [RX * 2, .2, .07], [0, .08, L + .02], '#d9b588');
    shingles(L, RX, 0, y, 0, ry, A);
  }
  {
    const L = 3.25, y = F + 3.0;
    I.at(0, y, 3.7, 0, PA); for (let i = 0; i < 10; i++) I.box('wood', [RX * 2 - .06, .05, L / 10 - .004], [0, .032, (i + .5) * L / 10], pick(['#e6c8a0', '#dab98f', '#efd4ae']));
    O.at(0, y, 3.7, 0, PA).box('plain', [RX * 2 - .04, .1, L + .1], [0, .105, L / 2 - .05], '#5a3b29');
    for (const q of [-1, 1]) O.box('wood', [.08, .24, L + .05], [q * RX, .09, L / 2], '#d9b588');
    O.box('wood', [RX * 2, .2, .07], [0, .08, L + .02], '#d9b588');
    shingles(L, RX, 0, y, 3.7, 0, PA);
  }
  O.at().log(.17, RX * 2 + .3, [0, F + under(0) + .33, 0, 0, 0, Q], '#f0dcc0');
  I.at().log(.13, 11, [0, F + under(0) - .16, 0, 0, 0, Q]);
  for (const s of [-1, 1]) I.log(.11, 11, [0, F + under(1.9) - .15, s * 1.9, 0, 0, Q]);
  // Zangenbalken mit Hängesäule und Streben
  for (const x of [-2.4, 0, 2.4]) {
    I.log(.135, 7.1, [x, F + 2.94, 0, Q, 0, 0], '#e9cba4', false, 10).log(.1, under(0) - 3.2, [x, F + (2.94 + under(0) - .2) / 2, 0], '#e9cba4', false);
    for (const s of [-1, 1]) I.log(.075, 1.95, [x, F + 3.72, s * .85, -s * -.86, 0, 0], '#dfbf97', false);
  }

  /* ---------- Schornstein ---------- */
  const HZ = -.9, CX = 4.15;
  O.at(CX, F, HZ).box('stone', [.86, 2.6, .86], [0, 5.75, 0]).box('stone', [1.08, .2, 1.08], [0, 7.06, 0]).box('stone', [.98, .12, .98], [0, 6.86, 0], '#e8dccb');
  for (const s of [-1, 1]) O.cyl('plain', .15, .17, .34, [0, 7.3, s * .22], '#b8653f').cyl('plain', .11, .11, .02, [0, 7.475, s * .22], '#2c1d17');
  O.box('plain', [1.02, .14, 1.02], [0, under(HZ) + .3, 0], '#6d6a62');

  /* ---------- Draußen: Bank, Fass, Holzstapel, Herbstdeko ---------- */
  O.at(3.05, F, 4.25);
  for (let i = 0; i < 3; i++) O.box('wood', [1.9, .06, .15], [0, .46, -.16 + i * .165], '#e8c79c');
  for (const s of [-1, 1]) O.box('wood', [.09, .45, .44], [s * .75, .22, 0], '#b98d63').box('wood', [.08, .55, .07], [s * .75, .68, -.24, -.14, 0, 0], '#b98d63');
  for (const y of [.66, .84]) O.box('wood', [1.9, .13, .05], [0, y, -.22 - (y - .6) * .14, -.14, 0, 0], '#e8c79c');
  O.soft('plain', [.44, .4, .17], [-.62, .69, -.08, -.25, .15, 0], RED).soft('plain', [.42, .38, .16], [.58, .68, -.08, -.25, -.2, .1], MUST);
  O.at(-4.2, F, 4.4).lathe('wood', [[0, 0], [.29, 0], [.36, .25], [.37, .45], [.36, .65], [.29, .9], [.01, .9]], [0, 0, 0], '#e2bd90', 14);
  for (const [y, r] of [[.18, .345], [.72, .35]]) O.cyl('plain', r + .012, r + .012, .06, [0, y, 0], IRON, 14);
  O.lathe('plain', [[.13, 0], [.16, .02], [.12, .2], [.14, .24], [.1, .24]], [-.02, .9, 0], TEAL); for (let i = 0; i < 9; i++) { const a = i * 2.4; O.ball('plain', .055 + rnd() * .03, [Math.cos(a) * .12, 1.24 + rnd() * .14, Math.sin(a) * .12], pick([MUST, '#d9793f', '#c4663a', MOSS])); }
  const pumpkin = (x, y, z, r, c) => { for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; O.soft('plain', [r * 1.0, r * 1.35, r * 1.0], [x + Math.cos(a) * r * .5, y + r * .66, z + Math.sin(a) * r * .5], shade(c, .94 + (i % 2) * .1), .9, 9); } O.cyl('plain', .018, .035, r * .6, [x, y + r * 1.5, z, .2, 0, .15], MOSS, 6); };
  O.at(); pumpkin(1.72, F, 6.0, .23, '#d9793f'); pumpkin(2.1, F, 5.85, .15, '#e0a050'); pumpkin(-1.35, 0, 7.05, .24, '#cf6d34'); pumpkin(-1.42, F, 5.98, .17, '#d98a3f');
  // Holzstapel unter kleinem Pultdach an der rechten Seite
  for (let r = 0; r < 5; r++) for (let i = 0; i < 9 - r % 2; i++) O.log(.125 + jit(.012), .85 + jit(.05), [5.62, .13 + r * .222, -2.95 + i * .262 + (r % 2) * .131, 0, 0, Q], pick(['#ffffff', '#ecd6bb', '#ddc6ac']), true, 8);
  for (const z of [-3.18, -.68]) O.log(.06, 1.62, [6.0, .78, z]).log(.06, 1.3, [5.25, .7, z]);
  O.box('wood', [1.12, .06, 2.85], [5.63, 1.62, -1.93, 0, 0, -.16], '#c9a072');
  // Hackklotz mit Axt
  O.log(.27, .48, [5.75, .24, .35]).at(5.72, .47, .35).cyl('wood', .022, .026, .72, [.2, .38, 0, 0, 0, -.55], '#e8c79c', 7).box('plain', [.25, .13, .035], [.02, .06, 0, 0, 0, -.55], '#9aa0a0').at();
  // Rückseite: Wanne, Netz, Leiter
  O.at(-.6, F, -3.83, PI).cyl('plain', .42, .36, .2, [2.75, 1.5, .12, Q, 0, 0], '#9fb0ad', 18).cyl('plain', .36, .36, .02, [2.75, 1.5, .215, Q, 0, 0], '#7f918f', 18);
  for (const s of [-1, 1]) O.log(.04, 2.9, [-.55 + s * .22, .95, .22, -.1, 0, 0], '#e8cfa8'); for (let i = 0; i < 8; i++) O.log(.025, .46, [-.55, -.25 + i * .35, .34 - i * .035, 0, 0, Q], '#e8cfa8', false);
  // Schild über der Treppe, Laterne neben der Tür, Wetterangeln
  const FISH = [[-.5, 0], [-.3, .15], [0, .19], [.28, .08], [.36, .03], [.55, .17], [.5, 0], [.55, -.17], [.36, -.03], [.28, -.08], [0, -.17], [-.3, -.13]];
  O.at(0, F + 2.98, 6.72).box('wood', [1.55, .5, .06], [0, -.02, 0], '#efd2a6').shape('plain', FISH, .04, [0, -.02, .025], '#5f8f8b').ball('plain', .025, [-.33, .02, .07], '#fff6e0');
  for (const s of [-1, 1]) O.log(.045, .75, [s * .55, -.1, -.07], '#e8cfa8');
  O.shape('plain', [[-.02, .16], [.13, .27], [.2, .15]], .035, [0, -.02, .02], '#4f7f7c');
  O.at(1.18, F + 1.95, 3.98).box('plain', [.03, .03, .26], [0, .2, -.06], IRON).cyl('plain', .02, .1, .07, [0, .13, .05], IRON, 6).cyl('glow', .06, .07, .17, [0, .01, .05], '#ffd27a', 6).cyl('plain', .09, .09, .03, [0, -.09, .05], IRON, 6);
  for (const s of [0, 1, 2]) O.box('plain', [.012, .19, .012], [Math.cos(s * 2.1) * .075, .01, .05 + Math.sin(s * 2.1) * .075], IRON);
  for (const i of [0, 1]) O.at(4.45 - i * .28, F, 4.08, 0).cyl('plain', .009, .016, 2.2, [0, 1.35, -.1, -.12, 0, .05], i ? RED : TEAL, 6).cyl('plain', .024, .024, .34, [.055, .22, .035, -.12, 0, .05], CORK, 7).cyl('plain', .06, .06, .05, [.05, .45, .07, 0, 0, Q], IRON, 9);
  // Herbstkranz (hängt an der Tür, siehe unten) und Laub auf der Veranda
  I.at(); for (let i = 0; i < 46; i++) { const p = i % 2 ? [jit(4.6), F + .006, 4 + rnd() * 2.4] : [jit(1.0), i % 4 ? F * 2 / 3 + .006 : F / 3 + .006, i % 4 ? 6.8 + jit(.1) : 7.2 + jit(.1)]; I.shape('plain', [[0, .07], [.045, 0], [0, -.06], [-.045, 0]], .004, [...p, -Q, 0, rnd() * 6], pick(['#d9793f', '#c4663a', '#e0a83f', '#a8502f'])); }

  /* ================= INNENRAUM ================= */
  const jar = (x, y, z, r, h, c, lid = CORK) => I.cyl('plain', r, r, h, [x, y + h / 2, z], c, 9).cyl('plain', r * .8, r * .85, h * .22, [x, y + h * 1.1, z], lid, 9);
  const lantern = (K, x, y, z, s = 1) => {
    K.cyl('plain', .1 * s, .12 * s, .05 * s, [x, y + .025 * s, z], IRON, 8).cyl('glow', .065 * s, .075 * s, .19 * s, [x, y + .145 * s, z], '#ffe2a0', 8).cyl('plain', .035 * s, .11 * s, .08 * s, [x, y + .28 * s, z], IRON, 8).ring('plain', .06 * s, .009 * s, [x, y + .36 * s, z], IRON, PI * 2, 12);
    for (let i = 0; i < 4; i++) { const a = i * Q + .78; K.box('plain', [.013 * s, .22 * s, .013 * s], [x + Math.cos(a) * .088 * s, y + .15 * s, z + Math.sin(a) * .088 * s], IRON); }
  };

  /* ---------- Angelwand (Rückwand Mitte) ---------- */
  I.at(0, F, -3.03);
  for (let i = 0; i < 3; i++) I.box('wood', [2.72, .07, .205], [0, .87, -.21 + i * .208], '#efcfa2');
  for (const x of [-1.24, 1.24]) for (const z of [-.24, .2]) I.box('wood', [.1, .84, .1], [x, .42, z], '#b98d63');
  I.box('wood', [2.5, .12, .05], [0, .76, .22], '#c79a6a').box('wood', [2.5, .05, .5], [0, .2, -.02], '#c79a6a');
  for (const x of [-.85, 0]) I.box('wood', [.74, .15, .04], [x + .1, .745, .25], '#e0b987').ball('plain', .025, [x + .1, .745, .285], BRASS);
  // unteres Brett: Kisten, Eimer, Watstiefelkiste
  I.box('wood', [.62, .3, .36], [-.85, .375, 0], '#d8ab78').box('plain', [.2, .1, .01], [-.85, .4, .184], CREAM).box('wood', [.5, .24, .34], [-.15, .345, 0], '#a9b08a').lathe('plain', [[0, 0], [.13, 0], [.17, .3], [.185, .3], [.15, .02]], [.55, .225, 0], '#8fa5a3').ring('plain', .165, .008, [.55, .53, 0, .5, 0, 0], IRON, PI);
  I.soft('plain', [.34, .2, .3], [1.0, .32, 0], MOSS);
  // Rutenhalter an der Wand
  I.at(0, F, -3.33);
  for (const x of [-.82, .82]) { I.box('wood', [.13, 1.42, .06], [x, 1.78, 0], '#b98d63'); for (let i = 0; i < 4; i++) I.cyl('wood', .018, .022, .2, [x, 1.21 + i * .31, .1, Q - .3, 0, 0], '#efcfa2', 7); }
  const reel = (x, y, z, r, c) => I.cyl('plain', r, r, .05, [x, y, z, Q, 0, 0], c, 14).cyl('plain', r * .72, r * .72, .064, [x, y, z, Q, 0, 0], '#e9e2cf', 14).cyl('plain', r * .3, r * .3, .078, [x, y, z, Q, 0, 0], c, 10).box('plain', [r * 1.1, .014, .012], [x + r * .35, y - r * .1, z + .045, 0, 0, -.5], IRON).ball('plain', .018, [x + r * .85, y - r * .38, z + .06], CORK).box('plain', [.03, r * .9, .02], [x, y + r * 1.1, z], IRON);
  const rod = (i, c, grip, r, rc, thread) => {
    const y = 1.29 + i * .31, z = .13, L = 2.5, d = i % 2 ? -1 : 1; // abwechselnd ausgerichtet
    I.cyl('plain', r * .4, r, L, [0, y, z, 0, 0, -d * Q], c, 7).cyl('plain', .021, .023, .42, [-d * 1.02, y, z, 0, 0, Q], grip, 8).cyl('plain', .026, .026, .03, [-d * 1.24, y, z, 0, 0, Q], IRON, 8).cyl('plain', .024, .024, .05, [-d * .79, y, z, 0, 0, Q], BRASS, 8);
    reel(-d * .95, y - .085, z + .01, i === 0 ? .075 : .06, rc);
    for (let g = 0; g < 5; g++) { const x = d * (-.45 + g * .4); I.ring('plain', .026 - g * .003, .005, [x, y - .034, z, 0, Q, 0], IRON, PI * 2, 8).cyl('plain', r * 1.25, r * 1.25, .05, [x, y, z, 0, 0, Q], thread, 7); }
  };
  rod(0, MOSS, CORK, .011, BRASS, RED);        // Fliegenrute
  rod(1, TEAL, '#3d3532', .013, '#c9cfc8', CREAM); // Spinnrute
  rod(2, '#e0b45c', CORK, .016, RED, '#7d4a2a');   // Bambusrute
  rod(3, RED, '#3d3532', .019, IRON, MUST);    // Lachsrute
  // Regal darüber: Spulen und Dosen
  I.box('wood', [2.3, .05, .24], [0, 2.62, .1], '#efcfa2'); for (const x of [-.95, .95]) I.box('wood', [.05, .16, .16], [x, 2.52, .07], '#b98d63');
  const spool = (x, y, z, c, h = .11, r = .06) => I.cyl('plain', r, r, .015, [x, y + .008, z], CREAM, 12).cyl('plain', r * .78, r * .78, h, [x, y + h / 2, z], c, 12).cyl('plain', r, r, .015, [x, y + h, z], CREAM, 12);
  [RED, MUST, TEAL, MOSS, ROSE].forEach((c, i) => spool(-.95 + i * .15, 2.645, .1, c)); I.box('plain', [.34, .13, .17], [.05, 2.71, .1], '#a9b98f').box('plain', [.36, .03, .19], [.05, 2.785, .1], '#8f9f76').box('plain', [.26, .1, .16], [.46, 2.695, .1], RED);
  jar(.75, 2.645, .1, .055, .13, '#e9c98a'); jar(.92, 2.645, .11, .05, .11, '#b9d0c0');
  // Kescher am Fußende des Etagenbetts
  I.at(-2.59, F, -2.85).log(.028, .92, [0, 1.99, 0, Q, 0, 0], '#efd2a6', false);
  I.at(-2.53, F + 1.6, -2.7, Q).ring('wood', .27, .018, [0, 0, 0], '#efcfa2', PI * 2, 20).cyl('wood', .022, .026, .6, [0, -.56, 0], '#d9a767', 8).cyl('plain', .008, .008, .2, [0, .34, -.03], RED, 5);
  for (let i = -3; i <= 3; i++) for (const q of [0, 1]) { const h = Math.sqrt(1 - (i / 4) ** 2) * .27, g = new THREE.TorusGeometry(h, .005, 4, 10, PI).rotateX(Q).scale(1, 1, .6); if (q) g.rotateZ(Q); I.add('plain', g, q ? [i * .0675, 0, 0] : [0, i * .0675, 0], '#efe6cc'); }
  // Ablage: Köderkasten mit Blinkern, Rollen, Ködergläser
  I.at(-.35, F + .905, -3.0, .12).box('plain', [.5, .15, .28], [0, .075, 0], '#4f7f6c').box('plain', [.46, .02, .24], [0, .152, 0], '#2f4a42').box('plain', [.5, .04, .28], [0, .3, -.19, -1.25, 0, 0], '#5f917c').cyl('plain', .012, .012, .18, [0, .42, -.26, 0, 0, Q], IRON, 6);
  for (const s of [-1, 1]) I.box('plain', [.46, .045, .11], [0, .2 + s * .035, s * .07 + .03], '#6fa08a');
  const lure = (x, y, z, c, a = 0) => I.soft('plain', [.085, .026, .03], [x, y, z, 0, a, 0], c, .8, 8).ball('plain', .009, [x + Math.cos(a) * .045, y, z - Math.sin(a) * .045], CREAM, 0);
  [RED, MUST, '#e8e2cc', BLUE, '#d9793f', ROSE].forEach((c, i) => lure(-.16 + (i % 3) * .15, i < 3 ? .27 : .2, i < 3 ? .1 : -.03, c, i));
  I.at(0, F + .905, -3.0); [[.06, .14, '#d9793f', .4], [.18, .2, TEAL, -.5], [.02, .22, '#f3dfb4', 1.2], [.28, .1, ROSE, .1], [.33, .22, MUST, 2]].forEach(l => lure(l[0], .015, l[1], l[2], l[3]));
  spool(.45, 0, -.08, TEAL, .1, .07); spool(.6, 0, .03, '#e9d28a', .08, .06); spool(.42, 0, .13, RED, .07, .05);
  jar(.8, 0, -.12, .06, .15, '#c98a6a', BRASS); jar(.95, 0, -.08, .055, .13, '#93a35a', BRASS); jar(.87, 0, .06, .05, .11, '#d8b06a', BRASS);
  reel(-.85, .09, .02, .07, RED);
  I.at(); lantern(I, 1.18, F + .905, -3.08, .85);

  /* ---------- Etagenbett (hinten links) ---------- */
  I.at(-3.57, F, -2.85);
  for (const x of [-.98, .98]) for (const z of [-.46, .46]) I.log(.055, 1.98, [x, .99, z], '#e6c49a').ball('wood', .07, [x, 2.0, z], '#e6c49a');
  for (const [y, c, blanket] of [[.38, RED, 0], [1.3, BLUE, 1]]) {
    I.box('wood', [1.94, .18, .05], [0, y, .46], '#d9b184').box('wood', [1.94, .18, .05], [0, y, -.46], '#d9b184'); for (const x of [-.96, .96]) I.box('wood', [.05, .34, .9], [x, y + .08, 0], '#d9b184');
    I.box('wood', [1.9, .04, .86], [0, y, 0], '#b98d63').soft('plain', [1.88, .24, .88], [0, y + .13, 0], '#f3e6cb', .25, 16);
    I.soft('plain', [.42, .17, .66], [-.68, y + .29, 0, 0, 0, .1], blanket ? '#e9d9b8' : '#fbf0d6', .5);
    if (blanket) { I.soft('plain', [1.28, .2, .97], [.27, y + .19, 0], c, .22, 18); for (const x of [.0, .22]) I.box('plain', [.08, .012, .84], [x + .4, y + .291, 0], CREAM); }
    else { I.soft('plain', [1.3, .19, .96], [.27, y + .18, 0], '#c98a5a', .22, 18); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) I.box('plain', [.185, .014, .195], [-.22 + i * .19, y + .275, -.3 + j * .2], [RED, CREAM, TEAL, MUST, ROSE, MOSS][(i * 2 + j * 3) % 6]); for (let i = 0; i < 6; i++) I.box('plain', [.185, .17, .014], [-.22 + i * .19, y + .13, .49], [MUST, TEAL, RED, CREAM, MOSS, ROSE][i]); }
  }
  I.box('wood', [1.3, .1, .04], [-.32, 1.62, .46], '#d9b184');
  for (const x of [.5, .84]) I.log(.03, 1.72, [x, .86, .58, -.06, 0, 0], '#efd2a6', false); for (let i = 0; i < 5; i++) I.log(.022, .36, [.67, .25 + i * .3, .615 - i * .018, 0, 0, Q], '#efd2a6', false);
  I.box('wood', [.7, .24, .42], [-.5, .12, .18], '#c79a6a').box('plain', [.12, .05, .01], [-.5, .14, .395], BRASS);
  // Teddybär-Fisch auf dem Kissen
  I.shape('plain', FISH.map(q => [q[0] * .42, q[1] * .6]), .07, [-.5, 1.72, .02, 0, .5, .1], '#e0945a').ball('plain', .014, [-.6, 1.725, .13], '#3b2a22');

  /* ---------- Kleiderschrank (links) ---------- */
  I.at(-4.3, F, -1.15, Q); // lokales +z zeigt in den Raum
  I.box('wood', [1.6, 2.1, .05], [0, 1.07, -.27], '#a87c55').box('wood', [1.66, .1, .62], [0, .07, 0], '#b98d63').box('wood', [1.78, .1, .68], [0, 2.16, .01], '#d9b184').box('wood', [1.6, .06, .6], [0, 1.83, 0], '#c79a6a');
  for (const x of [-.79, .79, .32]) I.box('wood', [.05, x === .32 ? 1.76 : 2.06, .6], [x, x === .32 ? .95 : 1.1, 0], '#c79a6a');
  I.taper('wood', [1.5, .2, .1], .55, 1, [0, 2.3, .2], '#d9b184').shape('plain', FISH.map(q => [q[0] * .5, q[1] * .5]), .02, [0, 2.29, .25], TEAL);
  I.cyl('plain', .014, .014, 1.08, [-.235, 1.68, .02, 0, 0, Q], BRASS, 7);
  const jacket = (x, c, trim, o = {}) => {
    const z = o.z || .06; I.ring('plain', .035, .007, [x, 1.68, z], IRON, PI * 1.4, 8).box('wood', [.34, .025, .03], [x, 1.6, z], '#e6c49a');
    I.taper('plain', [.36, .74, .19], .82, .72, [x, 1.21, z], c).soft('plain', [.33, .13, .17], [x, 1.56, z], c, .7, 9);
    if (!o.vest) for (const s of [-1, 1]) I.cyl('plain', .062, .05, .62, [x + s * .185, 1.27, z + .02, 0, 0, s * .1], shade(c, .92), 8).cyl('plain', .056, .056, .07, [x + s * .215, .97, z + .02, 0, 0, s * .1], trim, 8);
    I.box('plain', [.022, .7, .012], [x, 1.2, z + .1, -.045, 0, 0], trim); for (let i = 0; i < 4; i++) I.ball('plain', .014, [x + .035, 1.0 + i * .14, z + .108 - i * .007], BRASS, 0);
    for (const s of [-1, 1]) I.box('plain', [.105, .1, .02], [x + s * .095, 1.0, z + .1], shade(c, .82)); if (o.pockets) for (const s of [-1, 1]) I.box('plain', [.095, .08, .02], [x + s * .085, 1.3, z + .088], shade(c, .82));
    I.ring('plain', .062, .022, [x, 1.6, z + .02, Q - .3, 0, 0], trim, PI * 2, 10);
    if (o.plaid) for (let i = 0; i < 4; i++) I.box('plain', [.345 - i * .015, .02, .012], [x, .95 + i * .16, z + .098 - i * .007, -.045, 0, 0], o.plaid);
  };
  jacket(-.56, '#e0ac3c', '#9c6a26'); jacket(-.12, '#a8442f', CREAM, { plaid: '#5b2a22', z: .1 }); jacket(.14, '#6f7c4a', '#c9b98a', { z: -.06 });
  // Fächer rechts: gefaltete Pullover, Schals; unten Schuhe
  for (let r = 0; r < 4; r++) { const y = .42 + r * .37; I.box('wood', [.44, .035, .55], [.555, y, 0], '#d9b184'); for (let i = 0; i < (r === 3 ? 2 : 3); i++) I.soft('plain', [.36 - i * .02, .085, .4], [.555, y + .065 + i * .078, .03], [[BLUE, CREAM, ROSE], [MOSS, MUST, '#c98a5a'], [TEAL, '#e9d9b8', RED], [CREAM, BLUE]][r][i], .3, 10); }
  const boot = (x, z, c, sole, h = .3, ry = 0, y = 0) => { const s = Math.sin(ry), k = Math.cos(ry); I.cyl('plain', .066, .058, h, [x, y + .06 + h / 2, z], c, 9).ring('plain', .066, .013, [x, y + .06 + h, z, Q, 0, 0], sole, PI * 2, 10).soft('plain', [.12, .115, .25], [x + s * .07, y + .07, z + k * .07, 0, ry, 0], c, .65, 10).soft('plain', [.135, .04, .27], [x + s * .07, y + .02, z + k * .07, 0, ry, 0], sole, .5, 10); };
  boot(-.62, -.03, '#7a4a2c', '#3b2a22', .22, 0, .12); boot(-.46, -.03, '#7a4a2c', '#3b2a22', .22, 0, .12); boot(-.2, -.02, '#5d7048', '#33402c', .34, .1, .12); boot(-.04, -.02, '#5d7048', '#33402c', .34, -.1, .12);
  I.box('plain', [.3, .16, .3], [.555, .2, .03], '#c98a5a').box('plain', [.32, .04, .32], [.555, .29, .03], RED);
  // Hutschachteln und Koffer oben auf dem Schrank
  I.cyl('plain', .2, .2, .2, [-.5, 2.31, -.12], ROSE, 14).cyl('plain', .21, .21, .05, [-.5, 2.42, -.12], CREAM, 14).box('plain', [.5, .2, .3], [.45, 2.31, -.12], '#a8703f'); for (const s of [-1, 1]) I.box('plain', [.04, .21, .31], [.45 + s * .14, 2.31, -.12], '#7a4a2c');
  // Standspiegel
  I.at(-4.22, F, .12, Q - .28);
  for (const s of [-1, 1]) I.log(.03, 1.75, [s * .34, .9, 0], '#d9b184', false).box('wood', [.07, .06, .46], [s * .34, .04, 0], '#b98d63').ball('plain', .035, [s * .34, 1.8, 0], BRASS).ball('plain', .03, [s * .3, 1.02, 0], BRASS);
  I.log(.022, .66, [0, .2, 0, 0, 0, Q], '#d9b184', false);
  const OV = (a, b) => Array.from({ length: 22 }, (_, i) => [Math.cos(i / 22 * PI * 2) * a, Math.sin(i / 22 * PI * 2) * b]);
  I.shape('wood', OV(.29, .72), .05, [0, 1.02, -.035, -.06, 0, 0], '#efcfa2');
  // Hüte an Haken, darunter Stiefel
  I.at(-4.6, F, .92, Q).box('wood', [.92, .13, .05], [0, 1.92, .03], '#d9b184');
  const hat = (x, c, band, brim, h = .13) => I.cyl('plain', brim, brim * 1.04, .018, [x, 1.86, .17, Q - .28, 0, 0], c, 16).lathe('plain', [[.115, 0], [.112, h * .5], [.09, h], [0, h * 1.06]], [x, 1.862, .172, Q - .28, 0, 0], c, 14).cyl('plain', .118, .12, .035, [x, 1.867, .195, Q - .28, 0, 0], band, 14);
  for (const x of [-.3, 0, .3]) I.cyl('plain', .012, .012, .12, [x, 1.92, .09, Q, 0, 0], BRASS, 6);
  hat(-.31, '#c9a867', RED, .185); hat(.3, '#6f7c4a', MUST, .18); I.soft('plain', [.24, .24, .2], [0, 1.85, .15], RED, .8).ring('plain', .1, .03, [0, 1.75, .16, Q - .3, 0, 0], CREAM, PI * 2, 12).ball('plain', .045, [0, 1.98, .17], CREAM);
  I.box('wood', [.86, .06, .34], [0, .14, .2], '#c79a6a'); for (const s of [-1, 1]) I.box('wood', [.05, .12, .32], [s * .38, .06, .2], '#a87c55');
  boot(-.3, .14, RED, '#5b2a22', .3, .1, .17); boot(-.14, .14, RED, '#5b2a22', .3, -.05, .17); boot(.14, .14, '#d9a03f', '#7d5a26', .24, 0, .17); boot(.3, .14, '#d9a03f', '#7d5a26', .24, .15, .17);

  /* ---------- Herd (rechts) ---------- */
  I.at(4.12, F, HZ, -Q); // lokales +z zeigt in den Raum, x = z-Achse der Hütte
  for (const s of [-1, 1]) I.box('stone', [.44, .92, .96], [s * .63, .46, 0]);
  I.box('stone', [.84, .2, .96], [0, .82, 0], '#f2e6d6').box('stone', [.84, .16, .96], [0, .08, 0], '#e0d2c0').box('plain', [.84, .6, .1], [0, .45, -.4], '#33221b').box('plain', [.84, .02, .82], [0, .168, .05], '#4a342a');
  for (const s of [-1, 1]) I.box('plain', [.015, .56, .84], [s * .403, .44, .03], '#3f2b22'); I.box('plain', [.8, .015, .84], [0, .713, .03], '#33221b');
  I.shape('stone', [[-.42, 0], [-.42, .16], [.42, .16], [.42, 0], [.36, 0], [.22, .07], [0, .1], [-.22, .07], [-.36, 0]], .1, [0, .57, .4], '#d8c9b6');
  I.box('stone', [1.9, .09, .4], [0, .045, .62], '#d9cbb8');
  I.box('plain', [1.78, .055, 1.04], [0, .945, 0], '#57504c'); for (const [x, z] of [[-.45, .12], [.42, .1]]) I.cyl('plain', .22, .22, .012, [x, .977, z], '#3f3936', 18).cyl('plain', .15, .15, .012, [x, .983, z], '#6b625d', 18);
  I.cyl('plain', .016, .016, 1.5, [0, .9, .57, 0, 0, Q], BRASS, 7); for (const s of [-1, 1]) I.box('plain', [.03, .03, .08], [s * .68, .9, .53], BRASS); I.cloth(.3, .34, [.42, .75, .59], CREAM, 3, .012).box('plain', [.3, .03, .035], [.42, .66, .59], RED);
  // Rückwand, Rauchfang mit Sims, Schaft bis ins Dach
  I.box('stone', [1.66, .86, .16], [0, 1.4, -.4], '#efe3d2').taper('stone', [1.72, 1.15, .98], .5, .84, [0, 2.4, 0]).box('stone', [.86, 2.3, .82], [0, 4.0, 0]);
  I.box('wood', [1.9, .1, 1.08], [0, 1.82, .02], '#c79a6a'); for (const s of [-1, 1]) I.box('wood', [.11, .22, .3], [s * .76, 1.68, -.2], '#a87c55');
  I.cyl('plain', .06, .06, .16, [-.72, 1.95, .42], '#6b8f8a', 10).cyl('plain', .05, .05, .12, [-.56, 1.93, .44], '#d9a544', 10).soft('plain', [.14, .2, .1], [.7, 1.96, .42], '#c98a5a').cyl('plain', .12, .12, .03, [.36, 1.99, .46, Q - .25, 0, 0], '#b9653f', 14);
  // Glut und Scheite; die Flammen setzt das Spiel an fireSpots
  for (const [x, z, a] of [[-.12, .1, .35], [.13, .08, -.3], [0, -.02, 1.45]]) I.log(.05, .5, [x, .24, z, Q, a, 0], '#8a6a55', true, 7);
  for (let i = 0; i < 13; i++) I.ball('glow', .03 + rnd() * .02, [jit(.24), .2, .06 + jit(.16)], pick(['#ff8a2e', '#ffb347', '#e8541f']), 0);
  for (let i = 0; i < 6; i++) I.box('plain', [.016, .16, .016], [-.3 + i * .12, .25, .4], IRON); I.box('plain', [.68, .018, .018], [0, .33, .4], IRON);
  // Topf und Pfanne mit Fisch
  I.lathe('plain', [[0, 0], [.16, 0], [.2, .06], [.2, .24], [.215, .25], [.185, .25], [.18, .2], [.01, .2]], [-.45, .99, .12], '#a8442f', 16).cyl('plain', .18, .18, .01, [-.45, 1.19, .12], '#d98a3f', 14); for (const s of [-1, 1]) I.ring('plain', .045, .013, [-.45 + s * .22, 1.18, .12, Q, 0, 0], '#a8442f', PI * 2, 9);
  for (const [x, z, c] of [[-.52, .1, '#e0633a'], [-.4, .17, MOSS], [-.43, .04, '#f0d79a'], [-.36, .1, '#e0633a']]) I.ball('plain', .032, [x, 1.2, z], c, 0); I.cyl('wood', .013, .013, .42, [-.36, 1.32, .06, .25, 0, -.4], '#efcfa2', 6);
  I.lathe('plain', [[0, 0], [.17, 0], [.215, .055], [.2, .055], [.165, .012], [.01, .012]], [.42, .99, .1], '#3d3735', 18).cyl('plain', .017, .02, .34, [.64, 1.04, .27, Q, 0, 1.0 - Q - .02], '#3d3735', 7);
  I.shape('plain', FISH.map(q => [q[0] * .32, q[1] * .4]), .025, [.42, 1.006, .1, -Q, 0, .4], '#d98f4a'); for (const [x, z] of [[.33, .2], [.5, .0]]) I.cyl('plain', .032, .032, .01, [x, 1.012, z], '#f0d25a', 10);
  I.cyl('plain', .1, .13, .16, [-.02, 1.05, -.2], '#5f8f8b', 12).ball('plain', .1, [-.02, 1.13, -.2], '#5f8f8b').ring('plain', .1, .01, [-.02, 1.18, -.2], IRON, PI).cyl('plain', .016, .028, .13, [.12, 1.1, -.2, 0, 0, -.8], '#5f8f8b', 7);
  // Schürhaken und Holzkorb
  I.lathe('wood', [[0, 0], [.17, 0], [.22, .26], [.24, .28], [.2, .27], [.16, .03]], [-1.06, 0, .2], '#e0b987', 12); for (let i = 0; i < 4; i++) I.log(.045, .42, [-1.06 + jit(.08), .26, .2 + jit(.08), jit(.25), 0, jit(.25)], '#e9d2b5', true, 7);

  /* ---------- Küchenzeile ---------- */
  I.at(4.29, F, 1.06, -Q);
  I.box('plain', [2.04, .78, .56], [0, .45, -.02], '#8fa08c').box('wood', [2.04, .08, .5], [0, .04, -.03], '#6d5140'); for (let i = 0; i < 2; i++) I.box('wood', [2.14, .06, .325], [0, .885, -.155 + i * .328], '#f2d3a6');
  for (let i = 0; i < 4; i++) { const x = -.76 + i * .507; I.box('plain', [.45, .46, .035], [x, .35, .27], '#a3b39c').box('plain', [.33, .34, .02], [x, .35, .288], '#8fa08c').box('plain', [.45, .15, .035], [x, .72, .27], '#a3b39c').ball('plain', .022, [x, .72, .3], BRASS).ball('plain', .02, [x + (i % 2 ? -.17 : .17), .5, .3], BRASS); }
  I.box('wood', [.52, .035, .34], [.12, .932, .05, 0, .12, 0], '#d9a767').shape('plain', FISH.map(q => [q[0] * .42, q[1] * .5]), .035, [.08, .952, .06, -Q, 0, .15], '#8fb0a8').box('plain', [.2, .008, .045], [.13, .955, .19, 0, .1, 0], '#d6dcd8').box('plain', [.11, .024, .03], [.285, .96, .175, 0, .1, 0], '#7a4a2c');
  I.lathe('plain', [[0, 0], [.08, 0], [.17, .1], [.19, .1], [.18, .115], [.155, .11], [.07, .04], [0, .04]], [-.42, .915, .03], CREAM, 16); for (const [x, y, z, c] of [[-.47, 1.0, .02, RED], [-.37, 1.0, .06, '#d9793f'], [-.42, 1.01, -.05, '#e0b93f'], [-.42, 1.06, .02, RED]]) I.ball('plain', .055, [x, y, z], c);
  I.soft('plain', [.32, .15, .17], [-.82, .99, .08, 0, .3, 0], '#c98a4a', .75); for (const i of [-1, 0, 1]) I.box('plain', [.02, .01, .1], [-.82 + i * .07, 1.062, .08 - i * .02, 0, .7, 0], '#f0cf95');
  jar(-.98, .915, -.15, .06, .2, '#efe2c4'); jar(-.83, .915, -.17, .055, .16, '#c98a5a'); I.cyl('plain', .055, .06, .17, [.52, 1.0, -.08], '#b9653f', 10); for (let i = 0; i < 4; i++) I.cyl('wood', .009, .009, .3, [.52 + jit(.03), 1.15, -.08 + jit(.03), jit(.25), 0, jit(.25)], '#efcfa2', 5);
  // Hängende Pfannen über dem Fenster
  I.at(4.6, F, 1.3, -Q).cyl('plain', .015, .015, 1.5, [0, 2.62, .24, 0, 0, Q], IRON, 7); for (const s of [-1, 1]) I.box('plain', [.025, .025, .3], [s * .7, 2.62, .11], IRON);
  [[-.55, .13, '#b9703f'], [-.2, .1, '#4a4340'], [.12, .115, '#b9703f'], [.42, .085, '#7d8a8c']].forEach(([x, r, c]) => I.cyl('plain', .011, .011, .24, [x, 2.48, .24], c, 6).cyl('plain', r, r * .85, .05, [x, 2.37 - r, .24, Q, 0, 0], c, 16).cyl('plain', r * .85, r * .85, .012, [x, 2.37 - r, .27, Q, 0, 0], shade(c, .75), 16));
  for (let i = 0; i < 6; i++) I.ball('plain', .035, [.64, 2.52 - i * .05, .24 + (i % 2 ? .02 : -.02)], '#f0dfc0', 0); // Knoblauchzopf

  /* ---------- Kühlbox (vorn rechts) ---------- */
  I.at(3.15, F, 2.83, PI);
  I.box('plain', [.96, .44, .54], [0, .28, 0], '#5b8f9a').box('plain', [1.0, .07, .58], [0, .515, 0], CREAM).box('plain', [.86, .02, .44], [0, .545, 0], '#dff0ee').box('plain', [.98, .06, .56], [0, .09, 0], '#46737e');
  I.box('plain', [1.0, .08, .58], [0, .84, -.36, -1.82, 0, 0], '#6fa3ac').box('plain', [.88, .02, .46], [0, .85, -.316, -1.82, 0, 0], CREAM);
  for (let i = 0; i < 22; i++) I.box('plain', [.085, .075, .08], [jit(.37), .56 + rnd() * .035, jit(.17), rnd() * 3, rnd() * 3, 0], pick(['#e4f3f1', '#cfe8e8', '#f4fbf8']));
  for (const [x, c, a, z] of [[-.2, '#8fa9a0', .35, .02], [.17, '#d08a6a', -.3, .05]]) I.shape('plain', FISH.map(q => [q[0] * .52, q[1] * .62]), .06, [x, .6, z, -Q + .25, 0, a], c).ball('plain', .013, [x - .17 * Math.cos(a), .672, z + .17 * Math.sin(a) - .01], '#3b2a22', 0);
  for (const s of [-1, 1]) I.ring('plain', .07, .014, [s * .49, .34, 0, 0, Q, 0], CREAM, PI * 2, 10); I.box('plain', [.12, .1, .03], [0, .44, .285], BRASS).shape('plain', FISH.map(q => [q[0] * .4, q[1] * .4]), .012, [-.02, .25, .27], CREAM);

  /* ---------- Esstisch (vorn links) ---------- */
  I.at(-3, F, 2.05);
  for (let i = 0; i < 4; i++) I.box('wood', [1.6, .06, .225], [0, .75, -.342 + i * .228], pick(['#f0cfa0', '#e6c294'])); for (const x of [-.62, .62]) I.box('wood', [.09, .7, .09], [x, .37, .24, .22, 0, 0], '#b98d63').box('wood', [.09, .7, .09], [x, .37, -.24, -.22, 0, 0], '#b98d63').box('wood', [.08, .08, .72], [x, .68, 0], '#b98d63'); I.box('wood', [1.24, .07, .07], [0, .3, 0], '#b98d63');
  I.box('plain', [.42, .008, .9], [0, .785, 0], '#c9694a'); for (const s of [-1, 1]) I.box('plain', [.03, .01, .9], [s * .17, .787, 0], CREAM);
  for (const x of [-.44, .44]) for (const s of [-1, 1]) {
    I.cyl('wood', .19, .18, .05, [x, .45, s * .72], '#efcfa2', 14).soft('plain', [.32, .06, .32], [x, .49, s * .72], s * x > 0 ? RED : TEAL, .7); for (let i = 0; i < 3; i++) { const a = i * 2.1 + .5; I.log(.022, .45, [x + Math.cos(a) * .13, .22, s * .72 + Math.sin(a) * .13, Math.sin(a) * -.16, 0, Math.cos(a) * .16], '#b98d63', false, 6); }
    I.lathe('plain', [[0, 0], [.08, 0], [.138, .02], [.138, .032], [.08, .016], [0, .016]], [x, .78, s * .25], '#f7ecd2', 18).ring('plain', .112, .005, [x, .806, s * .25, Q, 0, 0], BLUE, PI * 2, 18).box('plain', [.012, .006, .16], [x + .17, .785, s * .25], '#b9bfb8').box('plain', [.016, .006, .16], [x - .17, .785, s * .25], '#b9bfb8');
  }
  I.cyl('plain', .042, .04, .09, [-.24, .825, .1], TEAL, 10).cyl('plain', .042, .04, .09, [.25, .825, -.12], RED, 10); I.lathe('plain', [[0, 0], [.06, 0], [.075, .1], [.045, .18], [.055, .2], [.04, .2]], [.62, .78, -.02], CREAM, 12); for (let i = 0; i < 5; i++) I.cyl('plain', .004, .004, .2, [.62 + jit(.03), 1.03, -.02 + jit(.03), jit(.3), 0, jit(.3)], MOSS, 4).ball('plain', .035, [.62 + jit(.08), 1.13 + jit(.05), -.02 + jit(.08)], pick(['#d9793f', MUST, ROSE]));
  lantern(I, 0, .79, 0, .95);

  /* ---------- Bücherregal (darüber hängt später die Trophäenwand, Sessel und Ecke baut einbau.js) ---------- */
  I.at(2.4, F, -3.2); I.box('wood', [1.5, .95, .03], [0, .48, -.14], '#a87c55').box('wood', [1.58, .05, .36], [0, .97, .01], '#e6c49a').box('wood', [1.5, .08, .32], [0, .04, 0], '#b98d63').box('wood', [1.44, .035, .3], [0, .5, 0], '#d9b184'); for (const x of [-.74, 0, .74]) I.box('wood', [.04, .9, .32], [x, .5, 0], '#c79a6a');
  for (const x0 of [-.7, .04]) for (const y of [.08, .52]) { let x = x0; while (x < x0 + .58) { const w = .032 + rnd() * .035, h = .24 + rnd() * .13; I.box('plain', [w, h, .2], [x + w / 2, y + h / 2, .03, 0, 0, 0], pick([RED, TEAL, MUST, MOSS, ROSE, BLUE, CREAM, '#8a5a3a'])); if (rnd() > .5) I.box('plain', [w + .003, .015, .203], [x + w / 2, y + h * .78, .03], BRASS); x += w + .003; if (rnd() > .88) x += .07; } }
  I.box('plain', [.3, .05, .2], [-.45, 1.02, .03, 0, .2, 0], RED).box('plain', [.26, .045, .18], [-.44, 1.068, .03, 0, -.1, 0], BLUE).lathe('plain', [[0, 0], [.08, 0], [.1, .13], [.085, .13]], [.5, .995, .02], '#c9694a', 12); for (let i = 0; i < 9; i++) { const a = i * 2.4; I.soft('plain', [.05, .02, .17], [.5 + Math.cos(a) * .07, 1.17 + rnd() * .1, .02 + Math.sin(a) * .07, -.6, -a + Q, 0], MOSS, .9, 7); }
  // Glasflasche
  I.cyl('plain', .06, .06, .22, [.05, 1.06, .04, 0, 0, Q], '#a9c9c4', 12).cyl('plain', .022, .03, .08, [.2, 1.06, .04, 0, 0, -Q], '#a9c9c4', 9).cyl('plain', .02, .02, .03, [.25, 1.06, .04, 0, 0, Q], CORK, 8);
  // Uhr über dem Spiegel
  I.at(-4.61, F + .5, .12, Q).cyl('wood', .2, .2, .06, [0, 1.85, .03, Q, 0, 0], '#b98d63', 18).cyl('plain', .165, .165, .02, [0, 1.85, .062, Q, 0, 0], '#f7ecd2', 18).box('plain', [.018, .12, .01], [.02, 1.895, .078, 0, 0, -.4], '#3b2a22').box('plain', [.022, .09, .01], [-.032, 1.83, .078, 0, 0, 1.05], '#3b2a22'); for (let i = 0; i < 12; i++) I.box('plain', [.01, .026, .006], [Math.sin(i / 12 * PI * 2) * .138, 1.85 + Math.cos(i / 12 * PI * 2) * .138, .074, 0, 0, -i / 12 * PI * 2], RED);
  // Bilderrahmen der Talkarte
  I.at(-1.45, F + 1.72, 3.34, PI); for (const s of [-1, 1]) I.box('wood', [.07, .9, .05], [s * .455, 0, .03], '#c98f58').box('wood', [.98, .07, .055], [0, s * .45, .03], '#c98f58');
  // Lichterkette aus Wimpeln an den Balken
  for (const x of [-2.4, 2.4]) for (let i = 0; i < 11; i++) { const t = (i + .5) / 11, z = -3 + t * 6; I.at(x + (x > 0 ? -.15 : .15), F + 2.92 - Math.sin(t * PI) * .16, z, Q).shape('plain', [[-.09, 0], [.09, 0], [0, -.17]], .006, [0, 0, 0], [RED, CREAM, TEAL, MUST][i % 4]); }

  O.build(.04); I.build(.02);

  /* ---------- Einzelstücke mit eigener Bemalung ---------- */
  const single = (geo, t, p, ry = 0) => { const m = new THREE.Mesh(prep(geo, '#ffffff'), toon({ map: t })); m.position.set(...p); m.rotation.y = ry; m.receiveShadow = true; group.add(m); return m; };
  const rug = paint(768, 512, (g, w, h) => {
    const cols = ['#a8442f', '#f0dfba', '#4f7f7c', '#d9a03f', '#b0563a'];
    g.fillStyle = cols[0]; g.fillRect(0, 0, w, h);
    [[24, cols[1]], [38, cols[2]], [78, cols[1]], [90, cols[4]]].forEach(([d, c]) => { g.fillStyle = c; g.fillRect(d, d, w - 2 * d, h - 2 * d); });
    g.fillStyle = cols[3]; for (let i = 0; i < 26; i++) for (const y of [58, h - 58]) { const x = 58 + i * 26; g.beginPath(); g.moveTo(x, y - 11); g.lineTo(x + 9, y); g.lineTo(x, y + 11); g.lineTo(x - 9, y); g.fill(); }
    for (let i = 1; i < 16; i++) for (const x of [58, w - 58]) { const y = 58 + i * 26; g.beginPath(); g.moveTo(x, y - 11); g.lineTo(x + 9, y); g.lineTo(x, y + 11); g.lineTo(x - 9, y); g.fill(); }
    for (const [r, c] of [[150, cols[1]], [138, cols[2]], [96, cols[3]], [84, cols[0]]]) { g.fillStyle = c; g.beginPath(); g.moveTo(w / 2, h / 2 - r); g.lineTo(w / 2 + r * 1.5, h / 2); g.lineTo(w / 2, h / 2 + r); g.lineTo(w / 2 - r * 1.5, h / 2); g.fill(); }
    g.fillStyle = cols[1]; g.beginPath(); FISH.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](w / 2 + q[0] * 150, h / 2 - q[1] * 150)); g.fill();
    dabs(g, w, h, 700, ['#f6dcae', '#5b2a22', '#c9694a', '#e9c98a'], 16, 3, 0, .28);
  });
  { // Teppich mit Fransen
    single(new THREE.BoxGeometry(3, .02, 2), rug, [-.1, F + .012, -.2]);
    const K = kit(.5); K.at(-.1, F, -.2); for (const s of [-1, 1]) for (let i = 0; i < 38; i++) K.box('plain', [.1, .012, .018], [s * 1.55, .01, -.97 + i * .0525, 0, jit(.2), 0], '#ecd9b0'); K.build(0);
  }
  const chart = paint(512, 480, (g, w, h) => { // echte Karte des Tals
    const img = g.createImageData(128, 120), c2 = document.createElement('canvas'); c2.width = 128; c2.height = 120;
    for (let j = 0; j < 120; j++) for (let i = 0; i < 128; i++) {
      const x = (i / 127 - .5) * 210, z = (j / 119 - .5) * 210, d = M.water(x, z); let c;
      if (d < 0) c = [96, 146, 146]; else if (d < 1.6) c = [120, 90, 62]; else { const e = M.height(x, z), l = Math.floor(e / 9) !== Math.floor(M.height(x + 1.6, z) / 9), k = Math.min(1, e / 55); c = l ? [168, 128, 88] : [232 - k * 40, 208 - k * 46, 158 - k * 34]; if (!l && M.forest(x, z) > .55 && (i + j * 2) % 5 === 0) c = [128, 136, 82]; }
      img.data.set([...c, 255], (j * 128 + i) * 4);
    }
    c2.getContext('2d').putImageData(img, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(c2, 0, 0, w, h);
    dabs(g, w, h, 240, ['#fff0cc', '#c9a877', '#e9cf9d'], 40, 9, -.4, .16);
    const X = x => (x / 210 + .5) * w, Y = z => (z / 210 + .5) * h;
    g.strokeStyle = '#8a3a26'; g.fillStyle = '#b5492f'; g.lineWidth = 6; g.beginPath(); g.moveTo(X(cab.x) - 13, Y(cab.z)); g.lineTo(X(cab.x), Y(cab.z) - 17); g.lineTo(X(cab.x) + 13, Y(cab.z)); g.closePath(); g.fill(); g.stroke(); g.fillRect(X(cab.x) - 9, Y(cab.z), 18, 13);
    g.lineCap = 'round'; for (const s of M.spots.slice(1)) { const a = X(s.x), b = Y(s.z); g.beginPath(); g.moveTo(a - 7, b - 7); g.lineTo(a + 7, b + 7); g.moveTo(a + 7, b - 7); g.lineTo(a - 7, b + 7); g.stroke(); }
    g.strokeStyle = '#5b3a26'; g.lineWidth = 7; g.strokeRect(12, 12, w - 24, h - 24); g.lineWidth = 2; g.strokeRect(22, 22, w - 44, h - 44);
    g.fillStyle = '#5b3a26'; g.font = 'bold 34px Georgia,serif'; g.fillText('N', w - 66, 66); g.beginPath(); g.moveTo(w - 54, 74); g.lineTo(w - 44, 116); g.lineTo(w - 54, 106); g.lineTo(w - 64, 116); g.fill();
  });
  single(new THREE.PlaneGeometry(.86, .85), chart, [-1.45, F + 1.72, 3.31], PI);
  { // gemaltes Spiegelglas
    const t = paint(256, 512, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#e9f0e4'); q.addColorStop(.5, '#a9c4bf'); q.addColorStop(1, '#d9c9a4'); g.fillStyle = q; g.fillRect(0, 0, w, h); dabs(g, w, h, 60, ['#cfe0d8', '#bfd2c8', '#efe2c0'], 110, 18, -.9, .3); g.globalAlpha = .6; g.strokeStyle = '#fffaf0'; g.lineWidth = 22; g.beginPath(); g.moveTo(30, 260); g.lineTo(200, 40); g.stroke(); g.lineWidth = 8; g.beginPath(); g.moveTo(60, 300); g.lineTo(230, 80); g.stroke(); });
    const g = new THREE.CircleGeometry(1, 28).scale(.245, .665, 1).rotateX(-.06), m = single(g, t, [0, 0, 0]); m.applyMatrix4(mat4(-4.22, F, .12, 0, Q - .28, 0).multiply(mat4(0, 1.02, .022)));
  }
  const gt = paint(256, 256, g => { g.fillStyle = 'rgba(176,216,208,.13)'; g.fillRect(0, 0, 256, 256); g.strokeStyle = 'rgba(255,248,226,.2)'; g.lineCap = 'round'; for (const [a, b, l] of [[40, 150, 26], [78, 176, 9], [170, 250, 16]]) { g.lineWidth = l; g.beginPath(); g.moveTo(a, b); g.lineTo(a + 95, b - 125); g.stroke(); } });
  const gm = new THREE.MeshBasicMaterial({ map: gt, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  gm.forceSinglePass = true; // sonst dreht three.js die Vorderseite um
  gm.onBeforeCompile = s => { // von außen (Vorderseite) leuchten die Scheiben in der Dämmerung warm
    Object.assign(s.uniforms, { uLampe: comic.welt.uLampe, uLicht: comic.welt.uLicht });
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLampe;uniform vec3 uLicht;')
      .replace('#include <opaque_fragment>', `float wl=gl_FrontFacing?uLampe*(.62+.24*smoothstep(.9,.2,length((vMapUv-vec2(.5,.62))*vec2(1.,1.3)))):0.,ga=diffuseColor.a+(1.-diffuseColor.a)*wl;
       outgoingLight=mix(outgoingLight*uLicht,vec3(1.,.5,.14),wl/max(ga,.001));diffuseColor.a=ga;
       #include <opaque_fragment>`);
  };
  gm.customProgramCacheKey = () => 'fenster';
  for (const g of glass) { const m = new THREE.Mesh(g, gm); m.renderOrder = 3; group.add(m); }

  /* ---------- Tür ---------- */
  const hinge = new THREE.Group(); hinge.position.set(-.67, F + .03, WZ + .325); group.add(hinge);
  {
    const D = kit(.5); D.at(.67, 0, -.055);
    for (let i = 0; i < 5; i++) D.box('wood', [.262, 2.2, .06], [-.532 + i * .266, 1.105, 0], i % 2 ? '#b9705a' : '#c47a62');
    for (const s of [-1, 1]) { const z = s * .045; for (const y of [.32, 1.88]) D.box('wood', [1.24, .17, .035], [0, y, z], '#e0b081'); D.box('wood', [.15, 1.62, .03], [0, 1.1, z, 0, 0, s * -.62], '#e0b081'); }
    for (const y of [.32, 1.88]) D.box('plain', [.62, .06, .02], [-.34, y, .068], IRON).cyl('plain', .028, .028, .16, [-.68, y, .05], IRON, 8);
    for (const s of [-1, 1]) D.box('plain', [.08, .22, .02], [.55, 1.08, s * .04], IRON).ball('plain', .042, [.55, 1.1, s * .085], BRASS).cyl('plain', .014, .014, .06, [.55, 1.1, s * .06, Q, 0, 0], BRASS, 7);
    // Herbstkranz außen
    for (let i = 0; i < 26; i++) { const a = i / 26 * PI * 2; D.soft('plain', [.1, .035, .15], [Math.cos(a) * .2, 1.62 + Math.sin(a) * .2, .085 + rnd() * .02, .6 * jit(1), 0, a + jit(.5)], pick(['#c4663a', '#d9793f', '#d9ab4a', '#7d8446', '#a8442f']), .8, 7); }
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + .3; D.ball('plain', .024, [Math.cos(a) * .2, 1.62 + Math.sin(a) * .2, .115], RED, 0); }
    D.build(.03, hinge);
  }
  const dw = world(0, F, WZ + .3), door = { x: dw.x, z: dw.z, open: false, toggle() { door.open = !door.open; return door.open; } };

  /* ---------- Hängelampen, Licht, Dampf ---------- */
  const lamps = [[-2.4, .35], [2.4, .35]].map(([x, z], i) => {
    const g = new THREE.Group(); g.position.set(x, F + 2.81, z); group.add(g);
    const K = kit(.5); K.at(); K.cyl('plain', .008, .008, .24, [0, -.11, 0], IRON, 5); K.ring('plain', .14, .012, [0, .13, 0, 0, Q, 0], IRON, PI * 2, 14);
    lantern(K, 0, -.68, 0, 1.25); K.build(.02, g);
    const l = new THREE.PointLight('#ffcf98', 6.2, 6.6, 1.05); l.position.set(0, -.5, 0); l.castShadow = false; g.add(l);
    return { g, l, p: i * 1.7 };
  });
  const LTAG = new THREE.Color('#ffcf98'), LNACHT = new THREE.Color('#ffb264'); // nachts wärmer
  const st = paint(64, 64, g => { const q = g.createRadialGradient(32, 32, 2, 32, 32, 31); q.addColorStop(0, 'rgba(255,246,226,.9)'); q.addColorStop(.6, 'rgba(255,243,220,.35)'); q.addColorStop(1, 'rgba(255,240,214,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); });
  const steam = Array.from({ length: 6 }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, transparent: true, depthWrite: false, opacity: 0 })); group.add(s); return { s, o: i / 6, w: jit(1) }; });

  { const o = world(1.18, F + 1.96, 4.14); comic.welt.lampen.push({ ort: v => !!v.copy(o), farbe: '#ffb868', staerke: 6.5, weite: 9, schein: .8 }); } // Verandalaterne

  /* ---------- Begehbare Flächen, Kollision, Stationen ---------- */
  const decks = [], sn = Math.sin(cab.rot), cs = Math.cos(cab.rot), gy = group.position.y;
  const deck = (z0, z1, w, y) => { const p = world(0, 0, z0); decks.push({ x: p.x, z: p.z, s: sn, c: cs, len: z1 - z0, w, y: () => gy + y }); };
  deck(-3.4, 3.88, 9.6, F); deck(3.88, 6.55, 10.1, F); deck(6.55, 6.97, 2.4, F * 2 / 3); deck(6.97, 7.35, 2.4, F / 3);
  const W = (x, z, hx, hz, h = F + 3.1) => ({ x, z, hx, hz, h });
  const walls = [
    W(-2.94, WZ, 2.26, .25), W(2.94, WZ, 2.26, .25), W(0, -WZ, 5.2, .25), W(-WX, 0, .25, 3.8), W(WX, 0, .25, 3.8),
    // Veranda: Pfosten, Geländer, Bank, Fass, Angeln, Kürbisse
    ...[-4.8, -1.25, 1.25, 4.8].map(x => W(x, 6.35, .14, .14, F + 2.4)),
    W(-3.02, 6.35, 1.78, .08, F + 1), W(3.02, 6.35, 1.78, .08, F + 1), W(-4.8, 5.1, .08, 1.25, F + 1), W(4.8, 5.1, .08, 1.25, F + 1),
    W(3.05, 4.2, .98, .3, F + .95), W(-4.2, 4.4, .38, .38, F + .9), W(4.35, 4.05, .3, .2, F + 2), W(1.9, 5.95, .35, .25, F + .4),
    W(5.63, -1.93, .55, 1.4, 1.7), W(5.75, .35, .28, .28, .5), W(-1.35, 7.05, .24, .24, .4),
    // Möbel
    W(0, -3.05, 1.37, .33, F + .95), W(-3.57, -2.85, 1.05, .52, F + 2), W(-4.3, -1.15, .32, .88, F + 2.2), W(-4.24, .12, .26, .36, F + 1.8), W(-4.42, .92, .2, .45, F + .5),
    W(4.12, HZ, .52, .92, F + 3), W(4.3, .1 + .96, .34, 1.07, F + .92), W(3.92, .14, .23, .23, F + .4), W(3.15, 2.85, .5, .34, F + .6),
    W(-3, 2.05, .81, .46, F + .8), ...[-.44, .44].flatMap(x => [-1, 1].map(s => W(-3 + x, 2.05 + s * .72, .19, .19, F + .5))),
    W(2.4, -3.2, .79, .19, F + 1)
  ];
  const doorWall = W(0, WZ + .27, .68, .07, F + 2.25);
  const station = (id, name, x, z, lx, ly, lz) => { const a = world(x, F, z), b = world(lx, F + ly, lz); return { id, name, x: a.x, y: a.y, z: a.z, lookX: b.x, lookY: b.y, lookZ: b.z, radius: 1.1 }; };
  const stations = [
    station('ausruestung', 'Angelwand', 0, -1.85, 0, 1.6, -3.3), station('kleider', 'Kleiderschrank', -2.85, -1.05, -4.3, 1.2, -1.05),
    station('herd', 'Küche', 2.75, -.6, 4.1, 1.0, HZ), station('kuehlbox', 'Kühlbox', 2.85, 1.85, 3.15, .5, 2.83), station('tisch', 'Esstisch', -1.6, 2.05, -3, .8, 2.05)
  ];
  const fp = world(4.0, F + .2, HZ), fireSpots = [{ x: fp.x, y: fp.y, z: fp.z, scale: .35 }];

  let ang = 0, t = 0;
  return {
    group, decks, walls, door, doorWall, stations, fireSpots, chimney: world(CX, F + 7.5, HZ),
    bausatz: { kit, mat, paint, dabs, shade, pick, jit, rnd, station, fenster, F, WX, WZ, under, FISH, HZ, FARBEN: { IRON, BRASS, CORK, RED, TEAL, CREAM, MOSS, BLUE, MUST, ROSE, DARK } },
    inside(x, z) { const dx = x - cab.x, dz = z - cab.z; return Math.abs(dx * cs - dz * sn) < 4.65 && Math.abs(dx * sn + dz * cs) < 3.42; },
    update(dt, camera) {
      t += dt;
      const goal = door.open ? 2.98 : 0; ang += (goal - ang) * (1 - Math.exp(-dt * 5)); if (Math.abs(goal - ang) < .002) ang = goal;
      hinge.rotation.y = -ang;
      for (const L of lamps) { L.g.rotation.set(Math.sin(t * 1.25 + L.p) * .035, 0, Math.sin(t * .93 + L.p * 2) * .025); L.l.color.copy(LTAG).lerp(LNACHT, comic.welt.uLampe.value); L.l.intensity = (6.2 - .1 * comic.welt.uLampe.value) * (1 + Math.sin(t * 7.3 + L.p) * .02 + Math.sin(t * 11.7 + L.p * 3) * .02); }
      for (const q of steam) { const k = (t * .28 + q.o) % 1; q.s.position.set(4.0 + Math.sin(t * .8 + q.w * 5) * .04 * k, F + 1.24 + k * .5, HZ - .45 + Math.sin(k * 5 + q.w * 4) * .05); q.s.scale.setScalar(.12 + k * .26); q.s.material.opacity = Math.sin(k * PI) * .38; }
    }
  };
};
