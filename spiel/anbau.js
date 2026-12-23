/* anbau.js - alle Ausbauten außen an der Anglerhütte. Klassisches Script, setzt window.makeAnbau.
 * makeAnbau({THREE,C,hut,map,ground,stand}) -> {group,setze(teile:Set,stufe,sofort),rauch(0..1),licht(0..1),update(dt,camera),stationen,colliders}
 * hut = Rückgabe von buildCabin (Werkzeug in hut.bausatz). group hängt unverschoben in der Szene.
 * Teile: ofen, ofen2, edelrauch, markt, wetter, hecht. Dazu die Fassade je Hüttenstufe 2..5, jede Stufe baut auf der vorigen auf.
 * colliders: {x,z,r,teil} in Weltkoordinaten. Die Liste nach setze() neu lesen: Kreise der Fassade (Bank, Fahnenmast) stehen
 * ohne teil darin, sobald die Hüttenstufe sie zeigt. */
window.makeAnbau = function ({ THREE, C, hut, map: M, ground, stand }) {
  const PI = Math.PI, Q = PI / 2, TAU = PI * 2, W = C.welt, { kit, mat, paint, dabs, shade, pick, jit, rnd, F, WX, WZ, under, FISH, FARBEN } = hut.bausatz;
  const { IRON, BRASS, RED, TEAL, CREAM, MOSS, MUST, ROSE } = FARBEN, GOLD = '#f6bd3a', GOLDD = '#cf8a24', GOLDL = '#ffe07a', KUPFER = '#cf7747', KUPFERD = '#a4532f';
  const group = new THREE.Group(); group.name = 'anbau';
  const cab = M.cabin, H = new THREE.Group(), S = new THREE.Group(); group.add(H, S); // H Hüttenkoordinaten, S Fischstand
  H.position.copy(hut.group.position); H.rotation.y = cab.rot;
  if (stand) { S.position.set(stand.x, M.height(stand.x, stand.z), stand.z); S.rotation.y = stand.rot; }
  group.updateMatrixWorld(true);
  const welt = (o, x, z, y = 0) => o.localToWorld(new THREE.Vector3(x, y, z)), boden = (o, x, z) => { const p = welt(o, x, z); return M.height(p.x, p.z) - o.position.y; };

  /* ---------- Bauhilfen ---------- */
  const lampe = new THREE.MeshBasicMaterial({ vertexColors: true }), glut = new THREE.MeshBasicMaterial({ vertexColors: true });
  // Je Material ein Netz, eine gemeinsame Umrisslinie für alles
  function bau(K, line, parent) {
    const o = new THREE.Group(), alle = [];
    for (const k in K.parts) {
      const leucht = k === 'glow' || k === 'glut', m = new THREE.Mesh(C.merge(K.parts[k]), k === 'glow' ? lampe : k === 'glut' ? glut : mat(k));
      m.castShadow = m.receiveShadow = !leucht; o.add(m); if (!leucht) alle.push(...K.parts[k]);
    }
    if (line) o.add(new THREE.Mesh(C.merge(alle), C.outline(line)));
    parent.add(o); return o;
  }
  // Farbe des zuletzt gebauten Stücks je Ecke ändern: f(x,y,z) -> Farbe
  const faerbe = (K, k, f) => { const g = K.parts[k][K.parts[k].length - 1], p = g.attributes.position, c = g.attributes.color, q = new THREE.Color(); for (let i = 0; i < p.count; i++) { q.set(f(p.getX(i), p.getY(i), p.getZ(i))); c.setXYZ(i, q.r, q.g, q.b); } };
  const teile = [], colliders = [];
  // wenn(t,n): sichtbar? pivot: Punkt, aus dem das Teil beim Bauen wächst; von: Startgröße; staub: Orte [x,y,z] der Staubwolken
  const teil = (id, eltern, wenn, pivot, staub, von = .05) => { const g = new THREE.Group(); g.name = id; g.visible = false; eltern.add(g); const t = { id, g, wenn, pivot, staub, von, eltern, an: false, zeit: -1 }; teile.push(t); return t; };
  const kreis = (o, x, z, r, id, stufe) => { const p = welt(o, x, z); colliders.push({ c: id ? { x: p.x, z: p.z, r, teil: id } : { x: p.x, z: p.z, r }, stufe: stufe || 0 }); };

  const blatt = (K, x, y, z, s = 1) => K.add('plain', new THREE.OctahedronGeometry(1).scale(.056 * s, .014 * s, .034 * s), [x, y, z, jit(1.2), rnd() * 6, jit(1.2)], pick([MOSS, '#66793a', '#8f9a4c', '#5b7040']));
  // Blüte mit fünf Blättern, schaut nach lokal +z und etwas nach oben
  const STERN = Array.from({ length: 20 }, (_, i) => { const a = i / 20 * TAU, q = [.42, .86, 1.1, .86][i % 4]; return [Math.cos(a) * q, Math.sin(a) * q]; });
  const bluete = (K, x, y, z, c, r = .05, auf = .55) => { const a = -auf + jit(.35), b = jit(.6), s = r * 1.25; K.shape('plain', STERN.map(q => [q[0] * s, q[1] * s]), .016, [x, y, z, a, b, rnd()], c).ball('plain', r * .42, [x + Math.sin(b) * .02, y - Math.sin(a) * .02, z + .02], c === MUST ? '#8a4a22' : MUST, 0); };
  const rose = (K, x, y, z, c, r = .07) => K.ball('plain', r, [x, y, z, rnd() * 3, rnd() * 3, 0], c, 1).ring('plain', r * .62, r * .3, [x, y, z + r * .55, jit(.4), jit(.4), 0], shade(c, 1.18), TAU, 7).ball('plain', r * .34, [x, y, z + r * .8], shade(c, .72), 0);
  // Laterne, hängt mit dem Ring bei y
  function laterne(K, x, y, z, s = 1, metall = IRON) {
    K.ring('plain', .05 * s, .011 * s, [x, y - .05 * s, z], metall, TAU, 10).cyl('plain', .035 * s, .15 * s, .1 * s, [x, y - .14 * s, z], metall, 6).cyl('glow', .085 * s, .075 * s, .21 * s, [x, y - .3 * s, z], '#ffffff', 6).cyl('plain', .12 * s, .1 * s, .04 * s, [x, y - .42 * s, z], metall, 6);
    for (let i = 0; i < 6; i++) { const a = i * PI / 3 + .52; K.box('plain', [.013 * s, .24 * s, .013 * s], [x + Math.sin(a) * .1 * s, y - .3 * s, z + Math.cos(a) * .1 * s], metall); }
  }
  // Wimpelschnur zwischen zwei Punkten, hängt um tief durch
  function wimpel(K, a, b, n, tief, farben, s = 1) {
    const P = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - tief * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t], ry = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
    K.add('plain', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, .25, .5, .75, 1].map(t => new THREE.Vector3(...P(t)))), 14, .012, 4), [0, 0, 0], '#6d4a35');
    for (let i = 0; i < n; i++) { const p = P((i + .5) / n); K.shape('plain', [[0, -.26 * s], [.1 * s, 0], [-.1 * s, 0]], .012, [p[0], p[1], p[2], 0, ry, 0], farben[i % farben.length]); }
  }
  // Schindeln wie auf dem Hüttendach: Fläche ab First (0,0,0) nach lokal +z geneigt, Breite 2w
  function schindeln(K, x, y, z, ry, rx, w, L, reihe = .24) {
    K.at(x, y, z, ry, rx);
    for (let k = 0, e = L; e > .06; k++, e -= reihe) for (let u = -w + (k % 2 ? -.12 : 0); u < w - .02;) {
      const b0 = .24 + jit(.04), a = Math.max(u, -w), b = Math.min(u + b0, w); u += b0; if (b - a < .05) continue;
      const len = Math.min(e, reihe * 1.45), g = new THREE.BoxGeometry(b - a - .008, .035, len), p = g.attributes.position, uv = g.attributes.uv, c = Math.floor(rnd() * 5), r = Math.floor(rnd() * 4), x0 = (c + (r % 2 ? .5 : 0)) * 51.2 + 4;
      for (let i = 0; i < p.count; i++) uv.setXY(i, (x0 + (p.getX(i) / (b - a) + .5) * 43) / 256, 1 - (r * 64 + 12 + (p.getZ(i) / len + .5) * 50) / 256);
      K.add('roof', g, [(a + b) / 2, .035, e - len / 2, -.07, 0, 0], pick(['#ffffff', '#ffe9d2', '#f0d9c4', '#ffdcc0']));
    }
    K.at();
  }

  /* ---------- Räucherofen an der linken Giebelwand ----------
   * Bezug: x entlang der Wand, +z von der Wand weg. OX = Mitte, OZ = Lage an der Wand */
  const OX = -5.62, OZ = -.98, O2 = -2.4, RAUCH = [-5.92, 4.42, OZ];
  // Steinsockel mit Feuerloch und Räucherschrank darüber
  function kammer(K, z, b, hoch, tuer, feuer) {
    const w = b / 2;
    K.at(OX, 0, z, -Q);
    for (const s of [-1, 1]) K.box('stone', [w - .27, 1.12, 1.06], [s * (w + .27) / 2, .24, 0]);
    K.box('stone', [.54, .26, 1.06], [0, .67, 0], '#f2e6d6').box('stone', [.54, .4, 1.04], [0, -.1, 0], '#e0d2c0').box('plain', [.56, .5, .1], [0, .3, -.1], '#2b1c17').box('stone', [b + .1, .1, 1.16], [0, .84, .02], '#efe3d2').box('stone', [b * .7, .14, .3], [0, 0, .64], '#d9cbb8');
    if (feuer) { // Glut hinter einem Eisengitter
      for (let i = 0; i < 12; i++) K.ball('glut', .045 + rnd() * .03, [jit(.2), .15 + rnd() * .06, .2 + jit(.2)], pick(['#ff8a2e', '#ffb347', '#e8541f']), 0);
      for (const [x, a] of [[-.08, .5], [.09, -.45]]) K.log(.045, .4, [x, .2, .26, Q, a, 0], '#8a6a55', true, 7);
      K.shape('glut', [[-.25, .12], [.25, .12], [.2, .46], [0, .53], [-.2, .46]], .01, [0, 0, -.03], '#a8431d');
      for (let i = 0; i < 5; i++) K.box('plain', [.022, .42, .022], [-.2 + i * .1, .31, .5], IRON); for (const y of [.14, .48]) K.box('plain', [.54, .03, .03], [0, y, .5], IRON);
    } else { K.box('plain', [.5, .42, .04], [0, .31, .5], IRON).box('plain', [.4, .32, .03], [0, .31, .52], '#5d5450').cyl('plain', .1, .1, .02, [0, .33, .54, Q, 0, 0], IRON, 10).ball('plain', .025, [.17, .3, .55], BRASS); for (const y of [.2, .42]) K.cyl('plain', .022, .022, .08, [-.25, y, .53], IRON, 6); }
    // Schrank aus Bohlen
    const y0 = .89, m = y0 + hoch / 2, t = .8, vz = .03 + t / 2, sw = w - .1;
    K.box('plain', [sw * 2 - .06, hoch, t - .06], [0, m, .03], '#7a5138');
    for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) K.box('wood', [.05, hoch - .02, t / 4 - .012], [s * sw, m, .03 - t / 2 + t / 8 + i * t / 4], pick(['#dcae80', '#cf9f72', '#e6bd90'])); for (const q of [-1, 1]) K.box('wood', [.11, hoch, .11], [s * (sw - .01), m, .03 + q * (t / 2 - .02)], '#a87850'); }
    K.box('wood', [sw * 2, .1, .06], [0, y0 + .05, vz], '#b98d63').box('wood', [sw * 2, .12, .06], [0, y0 + hoch - .06, vz], '#b98d63');
    const tw = sw * 2 - .22, th = hoch - .24, n = 4; // Tür
    for (let i = 0; i < n; i++) K.box('plain', [tw / n - .008, th, .05], [-tw / 2 + (i + .5) * tw / n, m - .01, vz], i % 2 ? tuer : shade(tuer, .9));
    for (const y of [y0 + .27, y0 + hoch - .28]) K.box('plain', [tw * .72, .055, .02], [-tw * .13, y, vz + .035], IRON).ball('plain', .04, [tw * .25, y, vz + .035], IRON, 0).cyl('plain', .024, .024, .12, [-tw / 2 - .01, y, vz + .03], IRON, 7);
    K.box('plain', [.05, .16, .02], [tw / 2 - .07, m - .08, vz + .035], IRON).ball('plain', .034, [tw / 2 - .07, m - .05, vz + .075], BRASS);
    // Fischförmiges Guckloch, in dem die Glut schimmert
    K.shape('plain', FISH.map(q => [q[0] * .52, q[1] * .62]), .012, [-.01, m + .02, vz + .024], CREAM).shape('glut', FISH.map(q => [q[0] * .42, q[1] * .47]), .012, [-.012, m + .02, vz + .03], '#ffa640');
    // Satteldächlein, First läuft von der Wand weg; Giebel nach vorn
    const yd = y0 + hoch, dw = sw + .16, a = .62, fh = Math.tan(a) * dw, dl = dw / Math.cos(a);
    const h1 = fh * (1 - sw / dw) - .07; K.shape('wood', [[-sw, -.02], [sw, -.02], [sw, h1], [0, fh - .07], [-sw, h1]], .05, [0, yd, vz - .03], '#dcae80').shape('plain', [[0, .09], [.07, 0], [0, -.09], [-.07, 0]], .02, [0, yd + fh * .4, vz + .02], tuer);
    const o = welt0(OX, z);
    for (const s of [-1, 1]) {
      K.at(OX, 0, z, -Q); K.box('wood', [dl + .02, .05, 1.02], [s * dw / 2, yd + fh / 2 - .06, .03, 0, 0, -s * a], '#b98d63');
      schindeln(K, o[0] - .03, yd + fh - .05, z, s > 0 ? 0 : PI, a, .52, dl + .06);
    }
    K.at(OX, 0, z, -Q).log(.055, 1.1, [0, yd + fh + .01, .03, Q, 0, 0], '#e8cfa8');
    return { yd, fh };
  }
  const welt0 = (x, z) => [x, z];
  {
    const T = teil('ofen', H, t => t.has('ofen'), [OX, 0, OZ], [[-6.3, .2, OZ - .5], [-6.4, .2, OZ], [-6.3, .2, OZ + .5], [-5.6, .3, OZ + .8]]), K = kit(.5, 8);
    kammer(K, OZ, 1.3, 1.36, '#b9705a', true);
    // Blechschornstein durchs Dächlein, vor dem Dachrand der Hütte
    K.at(RAUCH[0], 0, OZ).cyl('plain', .15, .19, .1, [0, 2.81, 0], IRON, 12).cyl('plain', .125, .125, 1.58, [0, 3.41, 0], '#6b625d', 12);
    for (const y of [3.05, 3.62]) K.cyl('plain', .14, .14, .05, [0, y, 0], IRON, 12); K.cyl('plain', .1, .1, .02, [0, 4.21, 0], '#211714', 10);
    K.box('plain', [.75, .03, .03], [.45, 3.4, 0], IRON); // Halter zur Wand
    // Spänekiste und Schürhaken
    K.at(-6.05, 0, OZ + .97, -Q).box('wood', [.42, .34, .44], [0, .16, 0], '#e0b987').box('wood', [.46, .05, .48], [0, .3, 0], '#b98d63').soft('plain', [.36, .16, .38], [0, .34, 0], '#e9c790', .6, 9);
    for (let i = 0; i < 12; i++) K.box('plain', [.09, .02, .035], [jit(.14), .42 + rnd() * .03, jit(.15), jit(.5), rnd() * 6, jit(.5)], pick(['#f3dcae', '#d9ad74', '#c9925c']));
    K.at(OX, 0, OZ, -Q).cyl('plain', .012, .012, .72, [.55, .6, .57, .06, 0, .05], IRON, 6).ring('plain', .035, .01, [.532, .98, .55], IRON, TAU, 9);
    bau(K, .022, T.g);
    const D = teil('ofenhut', H, t => t.has('ofen') && !t.has('edelrauch'), [RAUCH[0], 4.2, OZ], []), D1 = kit(.5);
    D1.at(RAUCH[0], 0, OZ).cyl('plain', .03, .25, .16, [0, 4.44, 0], IRON, 12); for (let i = 0; i < 3; i++) D1.box('plain', [.02, .22, .02], [Math.cos(i * 2.1) * .12, 4.29, Math.sin(i * 2.1) * .12], IRON);
    bau(D1, .02, D.g);
    kreis(H, -5.75, OZ - .3, .62, 'ofen'); kreis(H, -5.75, OZ + .3, .62, 'ofen'); kreis(H, -6.02, OZ + .97, .32, 'ofen');
  }
  { // zweite Kammer, ihr Rohr mündet in den Schornstein
    const T = teil('ofen2', H, t => t.has('ofen2'), [OX, 0, O2], [[-6.3, .2, O2 - .5], [-6.4, .2, O2 + .1], [-6.2, .2, O2 + .5]]), K = kit(.5, 8);
    kammer(K, O2, 1.24, 1.06, '#5f8f86', false);
    const x = RAUCH[0]; K.at(x, 0, 0).cyl('plain', .115, .15, .09, [0, 2.48, O2], IRON, 12).cyl('plain', .09, .09, .8, [0, 2.7, O2], '#6b625d', 10).ball('plain', .115, [0, 3.1, O2], IRON);
    const L = Math.hypot(OZ - O2, .32); K.cyl('plain', .09, .09, L, [0, 3.26, (OZ + O2) / 2, Q - Math.atan2(.32, OZ - O2), 0, 0], '#6b625d', 10).ring('plain', .13, .03, [0, 3.4, OZ - .13], IRON, TAU, 12);
    bau(K, .022, T.g); kreis(H, -5.75, O2 - .28, .6, 'ofen2'); kreis(H, -5.75, O2 + .28, .6, 'ofen2');
  }
  { // Edelholz: Kupferhaube und Stapel aus rotem Holz mit Messingbändern
    const z1 = -3.55, T = teil('edelrauch', H, t => t.has('edelrauch'), [-5.9, 0, z1], [[-6.4, .2, z1 + .3], [-6.4, .2, z1 - .3], [-6, 4.2, OZ]]), K = kit(.5, 8), z0 = z1;
    K.at(RAUCH[0], 0, OZ).cyl('plain', .16, .16, .12, [0, 4.14, 0], BRASS, 14);
    for (let i = 0; i < 4; i++) K.box('plain', [.025, .24, .025], [Math.cos(i * Q + .78) * .13, 4.3, Math.sin(i * Q + .78) * .13], KUPFERD);
    K.lathe('plain', [[.3, 0], [.31, .03], [.25, .1], [.2, .22], [.11, .33], [.045, .4], [.035, .5], [.001, .5]], [0, 4.4, 0], KUPFER, 16); faerbe(K, 'plain', (x, y) => y > 4.7 ? '#e59a63' : y < 4.45 ? KUPFERD : KUPFER);
    K.ring('plain', .305, .022, [0, 4.41, 0, Q, 0, 0], BRASS, TAU, 18).ball('plain', .065, [0, 4.94, 0], GOLD).cyl('plain', .002, .022, .2, [0, 5.08, 0], GOLD, 6);
    // Kupferbänder am Schornstein
    for (const y of [2.92, 3.24, 3.86]) K.cyl('plain', .146, .146, .07, [0, y, 0], KUPFER, 14);
    // Gestell mit Kupferdach
    K.at(-5.9, 0, z0, -Q);
    for (const x of [-.4, .4]) for (const z of [-.36, .36]) K.box('wood', [.08, 1.62, .08], [x, .6, z], '#8f5a3c');
    for (const z of [-.36, .36]) K.box('wood', [.88, .08, .07], [0, .1, z], '#8f5a3c'); K.box('wood', [.84, .05, .8], [0, .15, 0], '#a86a46');
    for (let r = 0; r < 6; r++) for (let i = 0; i < 4 - r % 2; i++) { const c = pick(['#c96f4a', '#b55a3c', '#d98a5c', '#a84f38']); K.log(.088 + jit(.006), .76 + jit(.04), [-.27 + i * .18 + (r % 2) * .09, .265 + r * .152, 0, Q, 0, 0], c, true, 8); }
    for (const z of [-.2, .2]) K.box('plain', [.76, .035, .035], [0, 1.2, z], BRASS);
    K.box('plain', [1.0, .05, 1.0], [0, 1.44, 0, .13, 0, 0], KUPFER); for (let i = 0; i < 5; i++) K.box('plain', [.03, .035, 1.0], [-.48 + i * .24, 1.475, 0, .13, 0, 0], KUPFERD); K.box('plain', [1.04, .08, .03], [0, 1.375, .5], KUPFERD);
    K.box('wood', [.5, .22, .04], [0, 1.18, .42], '#efd2a6').shape('plain', [[0, -.07], [.09, .02], [.06, .08], [0, .045], [-.06, .08], [-.09, .02]], .02, [-.12, 1.18, .435], '#b5492f').shape('plain', FISH.map(q => [q[0] * .24, q[1] * .3]), .02, [.1, 1.18, .435], TEAL);
    bau(K, .022, T.g); kreis(H, -5.9, z0, .5, 'edelrauch');
  }

  /* ---------- Marktstand: Zeltdach über dem Fischstand, Auslagen links und rechts ---------- */
  if (stand) {
    const T = teil('markt', S, t => t.has('markt'), [0, 0, 0], [[-1.9, .2, 1.2], [1.9, .2, 1.2], [-1.9, .2, -.4], [1.9, .2, -.4], [0, 3, 0]]), K = kit(.5, 8);
    const PX = 2.02, ZV = 1.2, ZH = -1.05, ZF = -.15, YF = 3.3, YV = 2.62, YH = 2.72, BR = 2.32, TUER = '#4f8583';
    const dach = (z) => z > ZF ? YF - (YF - YV) * (z - ZF) / (ZV - ZF) : YF - (YF - YH) * (ZF - z) / (ZF - ZH);
    for (const s of [-1, 1]) {
      for (const [z, y] of [[ZV, YV], [ZH, YH]]) { const b = boden(S, s * PX, z); K.log(.062, y - b + .2, [s * PX, (y + b) / 2 - .13, z], '#f0dcc0', false).taper('stone', [.3, .3, .3], .75, .75, [s * PX, b + .02, z]); for (const q of [-1, 1]) K.cyl('plain', .07, .07, .035, [s * PX, y - .5 + q * .06, z], q > 0 ? MUST : TUER, 10); }
      const L = Math.hypot(ZV - ZH, YV - YH); K.log(.045, L + .06, [s * PX, (YV + YH) / 2 - .09, (ZV + ZH) / 2, Q + Math.atan2(YH - YV, ZV - ZH), 0, 0], '#e8cfa8').log(.04, YF - 2.72, [s * PX, (YF + 2.64) / 2, ZF], '#e8cfa8', false);
      for (const q of [-1, 1]) K.log(.035, .62, [s * (PX - .22), YV - .28, ZV, 0, 0, s * .8], '#e8cfa8', false);
    }
    K.log(.05, BR * 2 - .1, [0, YF - .07, ZF, 0, 0, Q], '#e8cfa8').log(.05, PX * 2 + .3, [0, YV - .08, ZV, 0, 0, Q], '#e8cfa8').log(.05, PX * 2 + .3, [0, YH - .08, ZH, 0, 0, Q], '#e8cfa8');
    // Stoffbahnen in Streifen, leicht durchhängend, vorn und hinten Bogenkante
    const N = 15, w = BR * 2 / N;
    for (let i = 0; i < N; i++) {
      const x0 = -BR + (i + .5) * w, col = i % 2 ? CREAM : TUER;
      for (const s of [1, -1]) {
        const z1 = s > 0 ? ZV + .24 : ZH - .22, sag = u => -.05 * Math.sin(u * PI), g = new THREE.BoxGeometry(w, .024, 1, 2, 1, 7), p = g.attributes.position;
        for (let k = 0; k < p.count; k++) { const u = p.getZ(k) + .5, v = s > 0 ? u : 1 - u; const z = ZF + (z1 - ZF) * v; p.setXYZ(k, p.getX(k) + x0, dach(z) + .03 + sag(v) + p.getY(k) + (Math.abs(p.getX(k)) < .01 ? .014 : 0), z); }
        g.computeVertexNormals(); K.add('plain', g, [0, 0, 0], col);
        const e = [[-w / 2, .02]]; for (let k = 0; k <= 8; k++) { const a = PI + k / 8 * PI; e.push([Math.cos(a) * w / 2, -.12 + Math.sin(a) * .09]); } e.push([w / 2, .02]);
        K.shape('plain', e, .02, [x0, dach(z1) + .03, z1 - .01], col).box('plain', [w * .5, .022, .028], [x0, dach(z1) - .1, z1], i % 2 ? TUER : MUST);
      }
    }
    // Giebeldreiecke aus Stoff mit Fisch
    for (const s of [-1, 1]) K.shape('plain', [[-(ZV - ZF) * .62, dach(ZF + (ZV - ZF) * .62) - .01], [0, YF - .01], [(ZF - ZH) * .62, dach(ZF - (ZF - ZH) * .62) - .01]].reverse(), .02, [s * (BR - .1) + (s > 0 ? 0 : .02), 0, ZF, 0, Q, 0], CREAM).ball('plain', .07, [s * BR, YF - .06, ZF], GOLD);
    // Wimpel vorn hoch unter der Kante und an den Seiten
    const wf = [RED, MUST, CREAM, TEAL];
    wimpel(K, [-PX, YV - .2, ZV + .09], [PX, YV - .2, ZV + .09], 17, .1, wf, .72);
    for (const s of [-1, 1]) wimpel(K, [s * (PX + .07), YV - .2, ZV], [s * (PX + .07), YH - .24, ZH], 8, .12, wf, .72);
    for (const s of [-1, 1]) { K.box('plain', [.025, .025, .22], [s * PX, 2.02, ZV + .14], IRON); laterne(K, s * PX, 2.03, ZV + .22, .85); }
    // Auslagen: Stufengestell mit drei Kisten, schräg zur Kundschaft
    const kiste = (x, y, z, was) => {
      for (const s of [-1, 1]) { K.box('wood', [.66, .17, .025], [x, y + .085, z + s * .165], '#e8c596').box('wood', [.025, .17, .33], [x + s * .33, y + .085, z], '#d9b080'); } K.box('wood', [.64, .02, .32], [x, y + .02, z], '#c79a6a');
      if (was === 'fisch') { K.soft('plain', [.62, .1, .31], [x, y + .12, z], '#dcecea', .4, 9); for (let i = 0; i < 4; i++) K.soft('plain', [.09, .07, .32], [x - .22 + i * .147, y + .185, z, .12, .15, 0], ['#6f8f8b', '#c98a6a', '#8a9a62', '#7fa0a4'][i], .9, 8).shape('plain', [[-.05, 0], [0, .06], [.05, 0]], .015, [x - .245 + i * .147, y + .19, z - .14, -Q, 0, 0], ['#587a76', '#a86a4c', '#6f7f4c', '#5f8186'][i]); }
      else for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) K.add('plain', new THREE.SphereGeometry(.062, 7, 5), [x - .25 + i * .125 + jit(.01), y + .16 + (j === 1 ? .03 : 0) + jit(.012), z - .1 + j * .1], pick(was));
    };
    for (const s of [-1, 1]) {
      const x = s * 1.72, z = -.12, b = boden(S, x, z);
      K.at(x, b, z, s * .16);
      for (const q of [-1, 1]) K.box('wood', [.05, 1.0, .06], [q * .34, .35, -.3], '#b98d63').box('wood', [.05, .62, .06], [q * .34, .2, .3], '#b98d63').box('wood', [.045, .06, .78], [q * .34, .62, 0, .5, 0, 0], '#c79a6a');
      kiste(0, .78, -.28, s < 0 ? ['#d9793f', '#e0a050', '#cf6d34'] : ['#b5492f', '#c9563a', '#d98a3f']); kiste(0, .5, .08, s < 0 ? ['#c4483a', '#d9a03f', '#b5492f'] : 'fisch'); kiste(0, .1, .3, s < 0 ? ['#8a9a4c', '#a3ad5c', '#6f7f3c'] : ['#e9d9a8', '#d9bd84']);
      K.box('wood', [.3, .2, .02], [0, 1.1, -.36, -.12, 0, 0], '#4a4340').box('plain', [.18, .02, .01], [0, 1.13, -.345, -.12, 0, 0], CREAM).box('plain', [.12, .02, .01], [-.02, 1.08, -.34, -.12, 0, 0], MUST).box('wood', [.03, .3, .03], [0, .92, -.38], '#b98d63');
      K.at(); kreis(S, x, z, .42, 'markt'); kreis(S, s * PX, ZV, .13, 'markt'); kreis(S, s * PX, ZH, .13, 'markt');
    }
    bau(K, .02, T.g);
  }

  /* ---------- Wetterstation auf der Wiese vorn links ---------- */
  const drehen = []; let hecht, hechtG;
  {
    const X = -6.9, Z = 5.3, b = boden(H, X, Z), T = teil('wetter', H, t => t.has('wetter'), [X, b, Z], [[X - .5, b + .2, Z], [X + .5, b + .2, Z], [X, b + .2, Z + .5]]), K = kit(.5, 9);
    const G = new THREE.Group(); G.position.set(X, b, Z); T.g.add(G);
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; K.soft('plain', [.31, .28, .27], [Math.cos(a) * .27, .06, Math.sin(a) * .27, 0, a, 0], pick(['#b5aa9a', '#a2988a', '#c4b8a5']), .7, 8); }
    K.log(.085, 3.7, [0, 1.65, 0], '#f0dcc0', false).cyl('plain', .1, .1, .06, [0, 3.42, 0], IRON, 10).cyl('plain', .022, .022, .5, [0, 3.65, 0], IRON, 7);
    for (const y of [.55, 2.3]) K.cyl('plain', .094, .094, .05, [0, y, 0], TEAL, 10);
    // Querarm mit Schalenkreuz links
    K.box('wood', [1.0, .07, .07], [-.36, 2.86, 0], '#d9b080').log(.03, .55, [-.25, 2.66, 0, 0, 0, .9], '#e8cfa8', false).cyl('plain', .02, .02, .22, [-.78, 2.98, 0], IRON, 7);
    // Thermometerkasten mit Lamellen und Spitzdach
    K.at(0, 1.5, .1); for (const s of [-1, 1]) K.box('pale', [.05, .56, .36], [s * .27, 0, .12], '#fbf3e0'); K.box('pale', [.54, .05, .38], [0, -.27, .12], '#fbf3e0').box('pale', [.5, .52, .03], [0, 0, -.04], '#fbf3e0').box('plain', [.5, .5, .02], [0, 0, .2], '#8b7a66');
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) K.box('pale', [.15, .03, .06], [s * .17, -.22 + i * .073, .27, .5, 0, 0], '#fff6e2');
    K.box('pale', [.2, .54, .03], [0, 0, .24], '#fff6e2').box('plain', [.05, .4, .02], [0, .01, .262], CREAM).cyl('plain', .013, .013, .26, [0, -.03, .28], RED, 7).ball('plain', .03, [0, -.17, .28], RED); for (let i = 0; i < 6; i++) K.box('plain', [i % 2 ? .02 : .035, .008, .01], [.055, -.1 + i * .05, .262], '#5b4a3a');
    for (const s of [-1, 1]) K.box('wood', [.4, .035, .54], [s * .16, .36, .12, 0, 0, -s * .5], RED); K.log(.025, .56, [0, .46, .12, Q, 0, 0], '#e8cfa8');
    // Barometer und Regenmesser
    K.at(0, 2.08, .1).cyl('plain', .13, .13, .06, [0, 0, .01, Q, 0, 0], BRASS, 18).cyl('plain', .1, .1, .02, [0, 0, .04, Q, 0, 0], '#fdf3da', 18).box('plain', [.012, .08, .01], [.018, .02, .055, 0, 0, -.7], RED).ball('plain', .014, [0, 0, .056], IRON, 0); for (let i = 0; i < 7; i++) { const a = -2.1 + i * .7; K.box('plain', [.008, .02, .006], [Math.sin(a) * .08, Math.cos(a) * .08, .052, 0, 0, -a], IRON); }
    K.at(.2, 1.0, 0).box('wood', [.26, .04, .1], [-.06, -.1, 0], '#d9b080').cyl('plain', .06, .05, .3, [.02, .05, 0], '#b9d8d6', 12).cyl('plain', .08, .055, .08, [.02, .22, 0], '#6b8f8c', 12).cyl('plain', .062, .052, .1, [.02, -.05, 0], '#5b96b0', 12).at();
    // Blumen am Fuß
    for (let i = 0; i < 14; i++) { const a = rnd() * TAU, r = .36 + rnd() * .12; blatt(K, Math.cos(a) * r, .06, Math.sin(a) * r, 1.4); if (i % 2) bluete(K, Math.cos(a) * r, .15 + rnd() * .08, Math.sin(a) * r, pick([MUST, CREAM, '#d9793f'])); }
    bau(K, .02, G);
    // Schalenkreuz
    const A = new THREE.Group(); A.position.set(-.78, 3.1, 0); G.add(A);
    { const k = kit(.5); k.cyl('plain', .035, .04, .08, [0, 0, 0], BRASS, 9).ball('plain', .04, [0, .06, 0], RED); for (let i = 0; i < 4; i++) { const a = i * Q, c = Math.cos(a), s = Math.sin(a); k.at(0, 0, 0, -a).cyl('plain', .012, .012, .28, [.15, 0, 0, 0, 0, Q], IRON, 6); k.add('plain', new THREE.SphereGeometry(.085, 10, 6, 0, TAU, 0, Q), [.32, 0, -.03, -Q, 0, 0], i % 2 ? CREAM : RED); k.add('plain', new THREE.CircleGeometry(.08, 10), [.32, 0, -.028], '#6d3a2c'); k.at(); } bau(k, .014, A); }
    // Windrad mit Fahne, dreht sich in den Wind
    const V = new THREE.Group(); V.position.set(0, 3.92, 0); G.add(V);
    { const k = kit(.5); k.cyl('plain', .045, .06, .1, [0, -.04, 0], IRON, 9).cyl('plain', .035, .035, .9, [0, 0, -.14, Q, 0, 0], IRON, 8); k.shape('plain', [[0, -.05], [.1, -.05], [.22, -.2], [.56, -.24], [.46, 0], [.56, .24], [.22, .2], [.1, .05], [0, .05]], .025, [.012, 0, -.5, 0, Q, 0], TEAL).box('plain', [.032, .035, .3], [0, 0, -.8], CREAM); bau(k, .016, V); }
    const R = new THREE.Group(); R.position.set(0, 0, .34); V.add(R);
    { const k = kit(.5); k.cyl('plain', .08, .08, .07, [0, 0, 0, Q, 0, 0], BRASS, 12).ball('plain', .05, [0, 0, .05], RED); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; k.add('plain', new THREE.BoxGeometry(.15, .36, .02).applyMatrix4(C.mat4(0, .33, 0, 0, .45, 0)).applyMatrix4(C.mat4(0, 0, 0, 0, 0, a)), [0, 0, 0], i % 2 ? CREAM : RED); } k.ring('plain', .36, .012, [0, 0, -.02], IRON, TAU, 24); bau(k, .014, R); }
    let wz = 0; drehen.push({ T, f(t, dt, wi) { wz += dt * (1.1 + 5 * (wi - 1)); A.rotation.y = wz * 1.7; R.rotation.z = -wz; V.rotation.y = WINDY + Math.sin(t * .37) * .16 + Math.sin(t * .91 + 1) * .07 * wi; } });
    kreis(H, X, Z, .42, 'wetter');
  }

  /* ---------- Goldener Hecht auf dem First ---------- */
  const FIRST = F + under(0) + .5;
  // Rauch und Regen ziehen in der Welt nach (.9,.43); hier als Drehung in Hüttenkoordinaten: Nase (+z) in den Wind
  const wx = .9 * Math.cos(cab.rot) - .43 * Math.sin(cab.rot), wzz = .9 * Math.sin(cab.rot) + .43 * Math.cos(cab.rot), WINDY = Math.atan2(-wx, -wzz);
  {
    const T = teil('hecht', H, t => t.has('hecht'), [0, FIRST, 0], [[-.6, FIRST + .1, .2], [.6, FIRST + .1, .2], [0, FIRST + .7, .2]]), K = kit(.5);
    // Sattel auf dem Firstbalken, Kugel, Stange
    K.box('wood', [.7, .12, .5], [0, FIRST + .02, 0], '#d9b080').box('wood', [.62, .34, .07], [0, FIRST - .1, .22, -.25, 0, 0], '#c79a6a').box('wood', [.62, .34, .07], [0, FIRST - .1, -.22, .25, 0, 0], '#c79a6a').lathe('plain', [[.2, 0], [.21, .05], [.1, .1], [.06, .22], [.001, .24]], [0, FIRST + .08, 0], GOLDD, 14).ball('plain', .1, [0, FIRST + .38, 0], GOLD).cyl('plain', .03, .035, .75, [0, FIRST + .55, 0], GOLDD, 9);
    // Windrose
    for (let i = 0; i < 4; i++) { const a = i * Q; K.at(0, FIRST + .56, 0, a).cyl('plain', .014, .014, .42, [.21, 0, 0, 0, 0, Q], GOLDD, 6); if (i % 2) K.ball('plain', .04, [.43, 0, 0], GOLD); else K.shape('plain', [[0, -.06], [.13, 0], [0, .06]], .02, [.4, 0, -.01], GOLD); } K.at();
    bau(K, .024, T.g);
    const P = new THREE.Group(); P.position.set(0, FIRST + 1.16, 0); T.g.add(P); hecht = T; hechtG = P;
    // Leib: Ringe von der Schnauze (+x) bis zur Schwanzwurzel; [x, halbe Höhe, halbe Breite, Mitte]
    const k = kit(.5), ringe = [[1.2, .02, .05, -.02], [1.17, .045, .085, -.02], [1.0, .062, .095, -.015], [.84, .095, .11, .0], [.68, .15, .135, .015], [.5, .19, .155, .01], [.2, .215, .17, 0], [-.15, .215, .165, 0], [-.45, .185, .14, .005], [-.68, .13, .1, .01], [-.86, .08, .06, .01], [-.98, .07, .035, .01]], n = 16;
    const pos = [], uv = [], ix = [];
    ringe.forEach(([x, h, w, y], i) => { for (let j = 0; j <= n; j++) { const a = j / n * TAU; pos.push(x, y + Math.cos(a) * h, Math.sin(a) * w); uv.push(x * .5, j / n); if (i && j < n) { const q = i * (n + 1) + j, o = q - n - 1; ix.push(o, q, o + 1, o + 1, q, q + 1); } } });
    for (const [r, s] of [[0, 1], [ringe.length - 1, -1]]) { const c = pos.length / 3; pos.push(ringe[r][0] + s * .012, ringe[r][3], 0); uv.push(0, 0); for (let j = 0; j < n; j++) { const q = r * (n + 1) + j; s > 0 ? ix.push(c, q, q + 1) : ix.push(c, q + 1, q); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
    k.add('plain', g, [0, 0, 0], GOLD); faerbe(k, 'plain', (x, y, z) => y > .12 ? GOLDD : y > .05 ? '#e8a52e' : y < -.09 ? GOLDL : GOLD);
    const fl = (pts, z, c, d = .035, ry = 0, rx = 0) => k.shape('plain', pts, d, [0, 0, z, rx, ry, 0], c);
    fl([[-.42, .16], [-.72, .1], [-.86, .3], [-.74, .39], [-.52, .34]], -.018, GOLDD); fl([[-.5, -.15], [-.74, -.08], [-.84, -.28], [-.7, -.35], [-.54, -.3]], -.018, GOLDD); // Rücken- und Afterflosse weit hinten
    fl([[-.94, .07], [-1.12, .16], [-1.4, .36], [-1.32, .1], [-1.24, .01], [-1.32, -.09], [-1.4, -.34], [-1.12, -.14], [-.94, -.05]], -.018, GOLDD);
    for (const s of [-1, 1]) {
      k.shape('plain', [[.52, -.06], [.3, -.12], [.22, -.27], [.36, -.25]], .025, [0, 0, s * .13 - .012, s * -.35, 0, 0], GOLDD).shape('plain', [[-.02, -.16], [-.2, -.17], [-.26, -.3], [-.1, -.28]], .025, [0, 0, s * .07 - .012, s * -.35, 0, 0], GOLDD);
      k.ball('plain', .045, [.8, .075, s * .085], '#fff3c9').ball('plain', .026, [.812, .08, s * .115], '#3b2a1c'); // Auge
      k.box('plain', [.36, .012, .012], [1.0, -.03, s * .099, 0, s * .06, 0], '#8a5418').ring('plain', .13, .013, [.56, .0, s * .135, 0, s * -.12, -1.25], '#a8691f', 2.5, 10); // Maul und Kiemendeckel
      for (const [x, y] of [[.36, .07], [.2, -.02], [.06, .09], [-.1, .0], [-.24, .09], [-.38, -.01], [-.5, .06], [.32, -.08], [-.02, -.09], [-.64, .02], [-.26, -.08]]) { const w = .165 * (1 - Math.max(0, -x - .1) * .72) * Math.sqrt(Math.max(.05, 1 - (y / .215) ** 2)); k.soft('plain', [.1, .034, .02], [x, y, s * w, 0, 0, .1], GOLDL, 1, 7); }
    }
    k.cyl('plain', .05, .03, .1, [0, -.23, 0], GOLDD, 9);
    bau(k, .024, P);
    drehen.push({ T, f(t, dt, wi) { P.rotation.y = .12 + Math.sin(t * .31) * .28 + Math.sin(t * .83) * .1 * wi; P.rotation.z = Math.sin(t * .7) * .02; } }); // bleibt von vorn gut zu sehen
  }

  /* ---------- Fassade ---------- */
  const fassade = (n, pivot, staub, von) => teil('stufe' + n, H, (t, s) => s >= n, pivot, staub, von);
  const YR = F + 2.36; // Unterkante des Balkens vorn, Pfosten bei x ±1.25 und ±4.8, z 6.35
  { // 2: Blumenkästen und Wimpel
    const T = fassade(2, [0, F + 1, 3], [[-3, 1, 6.8], [3, 1, 6.8], [-1.3, 2.6, 6.7], [1.3, 2.6, 6.7]], .86), K = kit(.5);
    const kasten = (x, y, z, ry, w, farbe, blumen) => {
      K.at(x, y, z, ry).box('plain', [w, .2, .03], [0, 0, .11], farbe).box('plain', [w, .2, .03], [0, 0, -.11], farbe).box('pale', [w + .05, .035, .05], [0, .1, .12], CREAM).box('plain', [w - .02, .03, .2], [0, -.085, 0], shade(farbe, .8)).box('plain', [w - .04, .02, .19], [0, .07, 0], '#5b3f2e');
      for (const s of [-1, 1]) K.box('plain', [.03, .2, .22], [s * (w / 2 - .015), 0, 0], farbe); for (let i = -1; i <= 1; i++) K.shape('plain', [[0, .05], [.05, 0], [0, -.05], [-.05, 0]], .012, [i * w * .3, -.01, .125], CREAM);
      const n = Math.round(w * 12.5); for (let i = 0; i < n; i++) { const u = -w / 2 + .05 + (w - .1) * (i + .5) / n, h = .11 + rnd() * .13; blatt(K, u, .1 + rnd() * .06, jit(.08), 1.5); K.box('plain', [.014, h, .014], [u, .07 + h / 2, jit(.05)], MOSS); bluete(K, u + jit(.02), .09 + h, jit(.08), pick(blumen), .056 + rnd() * .02); if (i % 3 === 0) { blatt(K, u, .0, .16, 1.4); bluete(K, u + .03, -.02 - rnd() * .07, .17, pick(blumen), .045, .1); } }
      K.at();
    };
    const A = [RED, '#e0633a', CREAM, MUST], B = [ROSE, CREAM, '#d98a9a', MUST];
    for (const s of [-1, 1]) { kasten(s * 3.02, F + .74, 6.56, 0, 2.5, TEAL, s < 0 ? A : B); for (const q of [-.9, .9]) K.box('plain', [.03, .26, .04], [s * 3.02 + q, F + .82, 6.425], IRON).box('plain', [.03, .03, .14], [s * 3.02 + q, F + .99, 6.37], IRON); }
    kasten(-WX - .37, F + .77, 2.1, -Q, 1.2, TEAL, B); kasten(WX + .37, F + .77, 1.35, Q, 1.1, TEAL, A); kasten(-1.93, F + .95, -WZ - .37, PI, .8, TEAL, A);
    const wf = [RED, CREAM, TEAL, MUST];
    for (const s of [-1, 1]) wimpel(K, [s * 4.72, YR + .1, 6.5], [s * 1.33, YR + .1, 6.5], 13, .2, wf); wimpel(K, [-1.2, YR + .1, 6.5], [1.2, YR + .1, 6.5], 9, .09, wf);
    bau(K, .018, T.g);
  }
  const LAT = [[-1.25, 6.62], [1.25, 6.62]];
  { // 3: Laternen an den Pfosten, Bank im Vorgarten
    const T = fassade(3, [0, F + 1, 4], [[-3.7, .3, 7.8], [-2.5, .3, 7.8], [-1.3, 2, 6.8], [1.3, 2, 6.8]], .86), K = kit(.5, 8);
    for (const x of [-4.8, -1.25, 1.25, 4.8]) { K.at(x, F + 1.78, 6.35).box('plain', [.09, .24, .02], [0, 0, .135], IRON).box('plain', [.03, .03, .3], [0, .08, .26], IRON).cyl('plain', .012, .012, .24, [0, -.01, .23, -.85, 0, 0], IRON, 6).ball('plain', .024, [0, .08, .42], BRASS).at(); laterne(K, x, F + 1.86, 6.62 + .06, 1.1); }
    const b = boden(H, -3.1, 7.5); K.at(-3.1, b, 7.5); // Bank aus halbem Stamm, Lehne mit Fisch
    for (const s of [-1, 1]) K.log(.15, .5, [s * .72, .1, .02], '#e8cfa8').log(.05, 1.15, [s * .86, .5, -.24, -.12, 0, 0], '#e8cfa8').log(.04, .5, [s * .86, .66, -.02, Q, 0, 0], '#f0dcc0').log(.035, .32, [s * .86, .5, .19], '#e8cfa8', false);
    for (let i = 0; i < 3; i++) K.box('pale', [2.0, .07, .155], [0, .38, -.15 + i * .165], pick(['#e6cba6', '#dcbd96', '#efd6b2'])); for (const y of [.64, .96]) K.box('pale', [1.9, .1, .05], [0, y, -.245 - (y - .5) * .12, -.12, 0, 0], '#e6cba6');
    for (const x of [-.55, -.3, .3, .55]) K.box('pale', [.09, .26, .035], [x, .8, -.28, -.12, 0, 0], '#dcbd96'); K.shape('plain', FISH.map(q => [q[0] * .42, q[1] * .55]), .04, [0, .8, -.3, -.12, 0, 0], TEAL);
    K.soft('plain', [.42, .36, .15], [-.58, .62, -.08, -.25, .15, 0], MUST).soft('plain', [.4, .34, .15], [.6, .6, -.08, -.25, -.2, .1], RED).at();
    // Laternchen auf dem Boden neben der Bank
    K.at(-1.9, boden(H, -1.9, 7.55), 7.55); K.log(.13, .4, [0, .1, 0]); laterne(K, 0, .74, 0, 1); K.at();
    bau(K, .02, T.g);
    for (const x of [-3.75, -3.1, -2.45]) kreis(H, x, 7.46, .33, '', 3); kreis(H, -1.9, 7.55, .15, '', 3);
    LAT.forEach(([x, z]) => { const o = welt(H, x, z + .06, F + 1.54); W.lampen.push({ ort: v => (v.copy(o), T.an), farbe: '#ffb868', staerke: 6.5, weite: 9, schein: .8 }); });
  }
  { // 4: Schnitzkanten an den Dachrändern, Giebelscheiben, Kletterrosen
    const T = fassade(4, [0, F + 2, 1], [[-4.8, 1, 6.8], [4.8, 1, 6.8], [0, 3, 7], [-5.8, 4.9, 1]], .9), K = kit(.5), ZB = '#f3dfb8';
    // Bogenkante der Länge L, hängt nach -y, mit kleinen Rauten
    const kante = (L, p) => { const n = Math.max(2, Math.round(L / .3)), w = L / n, pts = [[0, .05]]; for (let i = 0; i < n; i++) for (let j = i ? 1 : 0; j <= 5; j++) { const a = j / 5 * PI; pts.push([(i + .5) * w - Math.cos(a) * w * .5, -.07 - Math.sin(a) * .1]); } pts.push([L, .05]); K.shape('pale', pts.reverse(), .035, p, ZB); };
    const PA = .19, L2 = 3.3, zv = 3.7 + L2 * Math.cos(PA), yv = F + 3 - L2 * Math.sin(PA);
    K.at(0, yv, zv + .02); kante(11.24, [-5.62, .02, 0]); for (let i = 0; i < 37; i++) K.shape('plain', [[0, .035], [.03, 0], [0, -.035], [-.03, 0]], .012, [-5.4 + i * .3, -.02, .035], TEAL);
    const A = .66, y = F + under(0);
    for (const s of [-1, 1]) {
      const xs = s * 5.665 + (s > 0 ? .035 : 0);
      K.at(0, y, 0, 0, A); kante(4.6, [xs, -.02, .12, 0, -Q, 0]);
      K.at(0, F + 3, 3.7, 0, PA); kante(3.18, [xs, -.02, .06, 0, -Q, 0]);
      K.at(0, y, 0, PI, A); kante(5.4, [-s * 5.665 + (s < 0 ? .035 : 0), -.02, .12, 0, -Q, 0]);
      // Giebelscheibe: Sonne mit Fisch
      K.at(s * (WX + .27), F + 4.42, 0, s * Q).cyl('pale', .56, .56, .07, [0, 0, 0, Q, 0, 0], '#e6cba6', 26).ring('pale', .55, .045, [0, 0, .035], ZB, TAU, 28).cyl('plain', .4, .4, .02, [0, 0, .045, Q, 0, 0], TEAL, 22);
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; K.shape('pale', [[-.055, 0], [.055, 0], [0, .17]], .04, [-Math.sin(a) * .57, Math.cos(a) * .57, -.02, 0, 0, a], ZB); }
      K.shape('plain', FISH.map(q => [q[0] * .62 * s, q[1] * .8]).slice()[s < 0 ? 'reverse' : 'slice'](), .035, [0, 0, .05], CREAM).ball('plain', .022, [-.2 * s, .02, .09], '#3b2a22', 0).at();
    }
    // Rosen: ranken die äußeren Pfosten hoch und ein Stück am Balken entlang
    for (const s of [-1, 1]) {
      const X = s * 4.8, P = []; for (let i = 0; i <= 26; i++) { const u = i / 26; P.push(new THREE.Vector3(X + Math.cos(u * 11) * .17, .05 + u * (F + 2.32), 6.35 + Math.sin(u * 11) * .17 + .02)); } for (let i = 1; i <= 7; i++) P.push(new THREE.Vector3(X - s * i * .21, F + 2.34 + Math.sin(i * 1.3) * .05, 6.5));
      P.unshift(new THREE.Vector3(X + s * .05, -.12, 6.68)); const kurve = new THREE.CatmullRomCurve3(P); K.add('plain', new THREE.TubeGeometry(kurve, 60, .024, 5), [0, 0, 0], '#6d5a34');
      for (let i = 0; i < 66; i++) { const p = kurve.getPointAt(.03 + i / 66 * .97), d = new THREE.Vector3(p.x - X, 0, p.z - 6.35), hoch = p.y > F + 2.2; if (hoch) d.set(jit(.3), 0, 1); d.normalize(); blatt(K, p.x + d.x * .06 + jit(.05), p.y + jit(.05), p.z + d.z * .06, 1.7); if (i % 3 === 0) rose(K, p.x + d.x * .1, p.y + jit(.03), p.z + Math.max(-.05, d.z * .1), pick([ROSE, '#c9566a', '#e08a94', '#f3d9c4']), .065 + rnd() * .02); }
      const b = boden(H, X + s * .05, 6.75); K.at(X + s * .05, b, 6.78).lathe('plain', [[.001, 0], [.13, 0], [.19, .28], [.21, .29], [.2, .34], [.16, .32], [.001, .3]], [0, -.07, 0], '#b8653f', 14); for (let i = 0; i < 9; i++) blatt(K, jit(.13), .36 + rnd() * .06, jit(.13), 1.7); K.at();
    }
    // Rosenbogen über der Tür
    for (let i = 0; i < 26; i++) { const u = i / 25 * 2 - 1, x = u * .98, yy = F + 2.52 + .1 * (1 - u * u), z = WZ + .34; blatt(K, x, yy + jit(.04), z, 1.7); if (i % 3 === 1) rose(K, x, yy, z + .06, pick([ROSE, '#e08a94', '#f3d9c4']), .062); }
    bau(K, .016, T.g);
  }
  let fahne = null;
  { // 5: Fahnenmast und goldene Zierden
    const X = 3.7, Z = 8.4, b = boden(H, X, Z), T = fassade(5, [0, F + 2, 1], [[X, b + .2, Z], [X - .4, b + .3, Z + .2], [-5.8, 6.8, 0], [5.8, 6.8, 0], [0, 3, 7]], .9), K = kit(.5);
    for (const s of [-1, 1]) K.at(s * 5.77, FIRST - .17, 0, 0).cyl('plain', .215, .215, .09, [-s * .04, 0, 0, 0, 0, Q], GOLD, 14).lathe('plain', [[.001, 0], [.09, 0], [.06, .1], [.11, .2], [.12, .27], [.08, .36], [.03, .42], [.02, .62], [.001, .64]], [-s * .12, .17, 0], GOLD, 12).cyl('plain', .12, .12, .03, [s * .02, 0, 0, 0, 0, Q], GOLDL, 12);
    K.at(); faerbe(K, 'plain', () => GOLDL);
    const L2 = 3.3, zv = 3.7 + L2 * Math.cos(.19), yv = F + 3 - L2 * Math.sin(.19); K.box('plain', [11.28, .045, .03], [0, yv + .15, zv + .03], GOLD);
    for (const x of [-4.8, -1.25, 1.25, 4.8]) for (const y of [.12, 2.02]) K.cyl('plain', .152, .152, .07, [x, F + y, 6.35], y > 1 ? GOLD : GOLDD, 14);
    for (const s of [-1, 1]) { // Strahlen und Rand an den Giebelscheiben
      K.at(s * (WX + .27), F + 4.42, 0, s * Q).ring('plain', .43, .028, [0, 0, .06], GOLD, TAU, 28); for (let i = 0; i < 12; i++) { const a = (i + .5) / 12 * TAU; K.shape('plain', [[-.05, 0], [.05, 0], [0, .24]], .035, [-Math.sin(a) * .58, Math.cos(a) * .58, -.015, 0, 0, a], GOLD); } K.at();
      for (const q of [-1, 1]) K.ball('plain', .06, [s * 3.02 + q * 1.27, F + .9, 6.67], GOLD); // Knöpfe an den Blumenkästen
    }
    // Goldener Fisch und Sterne am Schild über der Treppe
    K.box('plain', [1.68, .04, .05], [0, F + 3.23, 6.75], GOLD).box('plain', [1.68, .04, .05], [0, F + 2.7, 6.75], GOLD); for (const s of [-1, 1]) K.box('plain', [.04, .55, .05], [s * .82, F + 2.965, 6.75], GOLD);
    const stern = Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU, r = i % 2 ? .075 : .17; return [-Math.sin(a) * r, Math.cos(a) * r]; }); K.shape('plain', stern, .05, [0, F + 3.43, 6.73], GOLD);
    for (const s of [-1, 1]) K.shape('plain', stern.map(q => [q[0] * .62, q[1] * .62]), .04, [s * .5, F + 3.36, 6.73], GOLDL);
    // Mast
    K.at(X, b, Z); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; K.soft('plain', [.3, .3, .27], [Math.cos(a) * .22, .06, Math.sin(a) * .22, 0, a, 0], pick(['#b5aa9a', '#a2988a', '#c4b8a5']), .7, 8); }
    K.cyl('pale', .045, .075, 6.4, [0, 3.0, 0], '#fff3dc', 12).cyl('plain', .085, .085, .07, [0, .4, 0], GOLD, 12).cyl('plain', .065, .065, .05, [0, 6.18, 0], GOLD, 12).ball('plain', .12, [0, 6.33, 0], GOLD, 2).cyl('plain', .005, .005, 4.9, [.1, 3.65, .02], '#efe2c4', 4).box('plain', [.03, .16, .04], [.09, 1.2, 0], BRASS);
    for (const y of [4.92, 5.98]) K.ring('plain', .065, .014, [.04, y, 0, Q, 0, 0], GOLD, TAU, 10); K.at();
    bau(K, .022, T.g);
    // Fahne: gemaltes Tuch mit dunklem Rand, weht im Shader
    const tuch = paint(512, 320, (g, w, h) => {
      g.fillStyle = '#4f8583'; g.fillRect(0, 0, w, h); g.fillStyle = '#f0dfba'; g.fillRect(0, h * .7, w, h * .3); g.fillStyle = '#b5492f'; g.fillRect(0, h * .8, w, h * .2);
      dabs(g, w, h, 160, ['#f6e6c0', '#2f5a58', '#7fb0a8', '#5b2a22'], 60, 12, .1, .16);
      const f = (dx, dy, c) => { g.fillStyle = c; g.beginPath(); FISH.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](w * .5 - q[0] * 290 + dx, h * .36 - q[1] * 330 + dy)); g.closePath(); g.fill(); }; f(5, 7, '#2f4a42'); f(0, 0, '#f6bd3a'); g.strokeStyle = '#ffe07a'; g.lineWidth = 7; g.beginPath(); g.moveTo(w * .36, h * .3); g.quadraticCurveTo(w * .5, h * .2, w * .62, h * .31); g.stroke();
      g.fillStyle = '#3b2a22'; g.beginPath(); g.arc(w * .69, h * .35, 9, 0, 7); g.fill();
      g.fillStyle = '#ffe07a'; for (const x of [.12, .88]) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, r = i % 2 ? 9 : 22; g.lineTo(w * x + Math.sin(a) * r, h * .16 - Math.cos(a) * r); } g.fill(); }
      g.strokeStyle = C.S.colors.ink; g.lineWidth = 9; g.strokeRect(3, 3, w - 6, h - 6);
    });
    const m = C.toon({ map: tuch, side: THREE.DoubleSide }, { key: 'fahne', vertMain: 'float fu=uv.x;transformed.z+=sin(fu*7.-uWT*4.2)*.13*fu*(.7+.3*uWi)+sin(fu*3.+uv.y*2.-uWT*2.1)*.09*fu;transformed.y-=fu*fu*.22/uWi-sin(fu*5.-uWT*4.2)*.02*fu;transformed.x*=.96;' });
    fahne = new THREE.Mesh(C.prep(new THREE.PlaneGeometry(1.75, 1.08, 18, 4).translate(.875, 0, 0), '#ffffff'), m); fahne.castShadow = true; fahne.position.set(X + .05, b + 5.45, Z); T.g.add(fahne);
    drehen.push({ T, f(t, dt, wi) { fahne.rotation.y = WINDY + Q + Math.sin(t * .4) * .12; } }); // Tuch zieht mit dem Wind
    kreis(H, X, Z, .3, '', 5);
  }

  /* ---------- Rauch, Staub und Funken: ein Netz, Werte je Wolke von der Hauptschleife ---------- */
  const NP = 72, pA = new Float32Array(NP * 4), pB = new Float32Array(NP * 4), wolken = Array.from({ length: NP }, () => ({ l: 0 })), uEdel = { value: 0 };
  const bild = paint(256, 128, (g, w, h) => { // Rot = Helligkeit; links Ballen, rechts Funke
    for (const [n, r0, c] of [[26, 9, 80], [22, 9, 150], [20, 8, 245]]) for (let i = 0; i < n; i++) { const a = i * 2.4 + rnd(), d = (45 - c * .09) * Math.sqrt((i + .5) / n) * (.9 + rnd() * .22), o = (c - 80) * .06; g.fillStyle = `rgb(${c},0,0)`; g.beginPath(); g.arc(64 + Math.cos(a) * d - o, 64 + Math.sin(a) * d - o, r0 + rnd() * 7, 0, 7); g.fill(); }
    g.fillStyle = 'rgb(255,0,0)'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, r = i % 2 ? 13 : 50; g.lineTo(192 + Math.sin(a) * r, 64 + Math.cos(a) * r); } g.fill();
  });
  bild.colorSpace = THREE.NoColorSpace;
  const pg = new THREE.InstancedBufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); pg.setIndex([0, 1, 2, 0, 2, 3]);
  const aA = new THREE.InstancedBufferAttribute(pA, 4).setUsage(THREE.DynamicDrawUsage), aB = new THREE.InstancedBufferAttribute(pB, 4).setUsage(THREE.DynamicDrawUsage); pg.setAttribute('iA', aA); pg.setAttribute('iB', aB); pg.instanceCount = 0;
  const dunst = new THREE.Mesh(pg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tP: { value: bild }, uEdel, h0: W.farbe('#c4b39c'), d0: W.farbe('#7f6e5e'), h1: W.farbe('#ecc98c'), d1: W.farbe('#b97a40'), h2: W.farbe('#bd9562'), d2: W.farbe('#815d3a') },
    vertexShader: `attribute vec4 iA,iB;varying vec2 u;varying vec4 k;
     #include <fog_pars_vertex>
     void main(){k=iB;float c=cos(iB.y),s=sin(iB.y);u=vec2((position.x*.5+.5+(iB.z>1.5?1.:0.))*.5,position.y*.5+.5);vec4 mvPosition=viewMatrix*vec4(iA.xyz,1.);mvPosition.xy+=mat2(c,s,-s,c)*position.xy*iA.w;gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
     }`,
    // iB: Deckkraft, Drehung, Art (0 Rauch, 1 Staub, 2 Funke, 3 Glanz), Alter 0..1
    fragmentShader: `uniform sampler2D tP;uniform float uEdel;uniform vec3 h0,d0,h1,d1,h2,d2;varying vec2 u;varying vec4 k;
     #include <fog_pars_fragment>
     void main(){vec4 x=texture2D(tP,u);float a=x.a*k.x;if(k.z<1.5)a*=1.-smoothstep(1.15-k.w*1.1,1.45-k.w*1.1,length(u*vec2(4.,2.)-1.)+x.r*.35);if(a<.01)discard;float g=smoothstep(.2,.8,x.r/max(x.a,.01));
      vec3 c=k.z<.5?mix(mix(d0,h0,g),mix(d1,h1,g),uEdel):k.z<1.5?mix(d2,h2,g):k.z<2.5?vec3(1.,.72,.2):vec3(1.,.93,.62);
      gl_FragColor=vec4(c,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
     }`
  }));
  dunst.frustumCulled = false; dunst.renderOrder = 5; dunst.visible = false; dunst.name = 'ofenrauch'; group.add(dunst);
  // v = Geschwindigkeit, g = Größe von/bis
  const wolke = (art, p, v, leben, g0, g1, a) => { const q = wolken.find(w => w.l <= 0); if (q) Object.assign(q, { art, x: p.x, y: p.y, z: p.z, vx: v[0], vy: v[1], vz: v[2], l: leben, L: leben, g0, g1, a, r: Math.random() * TAU, dr: (Math.random() - .5) * .7, s: Math.random() * TAU }); };
  const zz = a => (Math.random() - .5) * 2 * a;

  /* ---------- Zustand ---------- */
  const V3 = new THREE.Vector3(); let blink = 1, glanz = true, stufe = 1, qualm = 0, ziel = 0, naechste = 0, t = 0, da = new Set(), bewegt = 0;
  const quelle = welt(H, RAUCH[0], OZ, RAUCH[1]), weg = welt(H, -1, 0).sub(welt(H, 0, 0)); // weg: von der Wand fort
  const stelle = (e, s, sy = s) => { const p = e.pivot; e.g.scale.set(s, sy, s); e.g.position.set(p[0] * (1 - s), p[1] * (1 - sy), p[2] * (1 - s)); };
  function setze(teileDa, n, sofort) {
    stufe = n; da = teileDa;
    for (const e of teile) {
      const an = !!e.wenn(teileDa, n);
      if (an === e.an) { if (sofort && e.zeit >= 0) { e.zeit = -1; stelle(e, 1); } continue; }
      e.an = e.g.visible = an; e.zeit = -1; stelle(e, 1);
      if (an && !sofort && e.id !== 'ofenhut') { e.zeit = 0; stelle(e, e.von); }
    }
  }
  const wurf = e => { for (const p of e.staub) for (let i = 0; i < 4; i++) wolke(1, welt(e.eltern, p[0], p[2], p[1]), [zz(1.1), .35 + Math.random() * .7, zz(1.1)], .8 + Math.random() * .6, .12, .34 + Math.random() * .2, .85); };
  const TAG = new THREE.Color('#f3cf8e'), NACHT = new THREE.Color('#ffd98c'), KALT = new THREE.Color('#40241b'), HEISS = new THREE.Color('#ffffff'), GN = new THREE.Color();
  lampe.color.copy(TAG); glut.color.copy(KALT);

  function update(dt, camera) {
    dt = Math.min(dt, .1); t += dt;
    const wi = W.uWind ? W.uWind.value : 1;
    for (const e of teile) if (e.zeit >= 0) { // wächst über das Ziel hinaus, federt nach
      const v = e.zeit; e.zeit += dt; if (v < .16 && e.zeit >= .16) wurf(e);
      const u = Math.min(1, e.zeit / .85), f = 1 - Math.exp(-6.5 * u) * Math.cos(u * 11), k = e.von + (1 - e.von) * f; if (u >= 1) { e.zeit = -1; stelle(e, 1); } else stelle(e, k, k + Math.sin(u * 11) * .1 * (1 - u) * (1 - e.von));
    }
    for (const d of drehen) if (d.T.an) d.f(t, dt, wi);

    /* Ofen: Rauch und Glut */
    const soll = da.has('ofen') ? ziel : 0; qualm += (soll - qualm) * (1 - Math.exp(-dt * .9)); if (Math.abs(soll - qualm) < .004) qualm = soll;
    if (da.has('ofen')) glut.color.copy(KALT).multiply(W.uLicht.value).lerp(GN.copy(HEISS).multiplyScalar(.86 + .09 * Math.sin(t * 5.1) + .05 * Math.sin(t * 11.3)), Math.min(1, qualm * 1.3));
    const edel = da.has('edelrauch') ? 1 : 0; uEdel.value = edel;
    if (qualm > .04 && (naechste -= dt) <= 0) {
      naechste = .2 / (.35 + .65 * qualm); wolke(0, quelle, [weg.x * .1 + zz(.05), .52 + Math.random() * .16, weg.z * .1 + zz(.05)], 4.4 + Math.random() * 1.4, .13, .5 + Math.random() * .25, .8 * (.4 + .6 * qualm));
      if (edel && Math.random() < .55) wolke(2, { x: quelle.x + zz(.12), y: quelle.y + .1, z: quelle.z + zz(.12) }, [weg.x * .12 + zz(.12), .5 + Math.random() * .35, weg.z * .12 + zz(.12)], 2.2 + Math.random() * 1.4, .055, .03, 1);
    }
    if (glanz && hecht.an && (blink -= dt) <= 0) { blink = 1.2 + Math.random() * 2.2; const u = Math.random() * 1.7 - .8; wolke(3, hechtG.localToWorld(V3.set(u, .1 + Math.random() * .08, .2)), [0, 0, 0], .75, .2, .2, .95); } // Gold blitzt
    let n = 0;
    for (const q of wolken) {
      if (q.l <= 0) continue; q.l -= dt; if (q.l <= 0) continue;
      const u = 1 - q.l / q.L; q.r += q.dr * dt;
      if (q.art === 3) q.r += dt; else if (q.art === 1) { const b = Math.exp(-dt * 2.4); q.vx *= b; q.vy *= b; q.vz *= b; } else { const s = (q.art ? .35 : .16) * (edel ? 1.5 : 1); q.x += (Math.cos(t * 1.3 + q.s * (edel ? .3 : 1)) * s * u + .5 * (wi - 1) * u) * dt; q.z += (Math.sin(t * 1.1 + q.s * (edel ? .3 : 1)) * s * u + .24 * (wi - 1) * u) * dt; }
      q.x += q.vx * dt; q.y += q.vy * dt * (q.art ? 1 : 1 - .35 * u); q.z += q.vz * dt;
      const auf = Math.min(1, u * 9), funkel = q.art === 3 ? Math.sin(u * PI) : q.art === 2 ? .55 + .45 * Math.sin(t * 9 + q.s * 5) : 1;
      pA.set([q.x, q.y, q.z, (q.g0 + (q.g1 - q.g0) * Math.sqrt(u)) * funkel], n * 4); pB.set([q.a * auf * (1 - u * u), q.r, q.art, u], n * 4); n++;
    }
    if (n || bewegt) { aA.needsUpdate = aB.needsUpdate = true; pg.instanceCount = n; dunst.visible = n > 0; } bewegt = n;
  }

  const c = (x, z, lx, lz) => { const a = welt(H, x, z), b = welt(H, lx, lz, 1.4); return { x: a.x, z: a.z, y: ground(a.x, a.z), lookX: b.x, lookY: b.y, lookZ: b.z }; };
  const stationen = [{ id: 'ofen', teil: 'ofen', name: 'Räucherofen', ...c(-7.1, OZ, OX, OZ), radius: 1.3 }];
  return {
    group, setze, update, stationen,
    rauch(v) { ziel = Math.max(0, Math.min(1, v)); },
    licht(v) { glanz = v < .5; lampe.color.copy(TAG).lerp(NACHT, Math.max(0, Math.min(1, v))); },
    get colliders() { return colliders.filter(k => stufe >= k.stufe).map(k => k.c); }
  };
};
