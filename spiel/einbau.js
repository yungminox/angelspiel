/* einbau.js - alle Ausbauten in der Anglerhütte. Klassisches Script, setzt window.makeEinbau.
 * makeEinbau({THREE,C,hut}) -> {group, setze(teile, stufe, sofort), trophaeen(liste), walls(), update(dt,camera), stationen}
 *   group unverschoben in die Szene hängen. teile: Set aus kuehl, wand, wand2, gewuerz, werkbank, kamin (andere werden übergangen).
 *   trophaeen: 7 Einträge {art,cm,kg}|null; wand zeigt Platz 0 bis 2, wand2 alle sieben.
 *   walls: Kollisionskästen im Hüttensystem wie hut.walls, auch für die schlichten Sachen, die vor dem Bau am selben Platz stehen.
 *   stationen: wie hut.stations, dazu teil (null = immer da).
 * Gebaut wird mit hut.bausatz, also mit den Materialien der Hütte. Lage p = [x,y,z,rx,ry,rz], y ab Fußboden. */
window.makeEinbau = function ({ THREE, C, hut }) {
  const { kit, mat, paint, dabs, shade, pick, jit, rnd, station, F, under, FISH, FARBEN } = hut.bausatz;
  const { IRON, BRASS, CORK, RED, TEAL, CREAM, MOSS, BLUE, MUST, ROSE, DARK } = FARBEN;
  const PI = Math.PI, Q = PI / 2, TAU = PI * 2, group = new THREE.Group(), haus = new THREE.Group();
  haus.position.copy(hut.group.position); haus.quaternion.copy(hut.group.quaternion); group.add(haus);

  /* ---------- Gemaltes: ein Blatt für Bauplan, Teppich, Matte und Bilder ---------- */
  const FELD = { plan: [0, 0, 512, 320], matte: [0, 320, 512, 192], teppich: [512, 0, 512, 512], see: [0, 512, 512, 360], forelle: [512, 512, 256, 340], boot: [768, 512, 256, 340] };
  const blatt = paint(1024, 1024, g => {
    const feld = (n, fn) => { const [x, y, w, h] = FELD[n]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
    const linie = (pts, zu) => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); if (zu) g.closePath(); g.stroke(); };
    const fisch = (x, y, s, c) => { g.fillStyle = c; g.beginPath(); FISH.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](x + q[0] * s, y - q[1] * s)); g.fill(); };
    const berg = (pts, c, w, h) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); pts.forEach(p => g.lineTo(p[0] * w, p[1] * h)); g.lineTo(w, h); g.fill(); };
    feld('plan', (w, h) => {
      g.fillStyle = '#3f6f8c'; g.fillRect(0, 0, w, h); dabs(g, w, h, 160, ['#4d7f9b', '#36617c', '#5a8ba4'], 60, 14, -.3, .35);
      g.strokeStyle = '#8fb3c2'; g.globalAlpha = .35; g.lineWidth = 1.5; for (let i = 32; i < w; i += 32) linie([[i, 0], [i, h]]); for (let i = 32; i < h; i += 32) linie([[0, i], [w, i]]); g.globalAlpha = 1;
      g.strokeStyle = '#f7efd9'; g.lineJoin = g.lineCap = 'round'; g.lineWidth = 3; g.strokeRect(14, 14, w - 28, h - 28); g.lineWidth = 5;
      linie([[60, 240], [60, 140], [40, 140], [165, 55], [290, 140], [270, 140], [270, 240]], true); g.strokeRect(145, 165, 44, 75); g.strokeRect(82, 165, 40, 36); g.strokeRect(212, 165, 40, 36); linie([[215, 88], [215, 50], [240, 50], [240, 105]]);
      g.strokeRect(330, 60, 140, 100); linie([[330, 110], [385, 110], [385, 60]]); linie([[425, 160], [425, 125], [470, 125]]);
      g.lineWidth = 3; linie([[60, 268], [270, 268]]); for (const x of [60, 270]) linie([[x, 258], [x, 278]]); for (let i = 0; i < 4; i++) linie([[330, 190 + i * 22], [450 - i * 17, 190 + i * 22]]);
    });
    feld('matte', (w, h) => {
      g.fillStyle = '#5d7048'; g.fillRect(0, 0, w, h); g.fillStyle = '#e9d3a0'; g.fillRect(16, 16, w - 32, h - 32); g.fillStyle = '#7d8446'; g.fillRect(28, 28, w - 56, h - 56);
      fisch(w / 2, h / 2, 190, '#f0dfba'); for (const s of [-1, 1]) for (const d of [150, 185]) { g.fillStyle = d > 160 ? '#d9a03f' : '#b5492f'; g.fillRect(w / 2 + s * d - 7, 40, 14, h - 80); }
      dabs(g, w, h, 420, ['#f6e4b6', '#3f4c30', '#a9ad6a'], 14, 3, 0, .3);
    });
    feld('teppich', (w, h) => {
      const m = w / 2; [[256, '#7a3328'], [236, '#ecd3a0'], [222, '#4f7f7c'], [180, '#ecd3a0'], [170, '#b0563a'], [118, '#d9a03f'], [106, '#7a3328'], [58, '#ecd3a0'], [46, '#4f7f7c']].forEach(([r, c]) => { g.fillStyle = c; g.beginPath(); g.arc(m, m, r, 0, TAU); g.fill(); });
      for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; g.save(); g.translate(m + Math.cos(a) * 201, m + Math.sin(a) * 201); g.rotate(a); g.fillStyle = i % 2 ? '#d9a03f' : '#ecd3a0'; g.beginPath(); g.moveTo(-13, 0); g.lineTo(0, -11); g.lineTo(13, 0); g.lineTo(0, 11); g.fill(); g.restore(); }
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.save(); g.translate(m + Math.cos(a) * 145, m + Math.sin(a) * 145); g.rotate(a); g.fillStyle = '#ecd3a0'; g.beginPath(); g.ellipse(0, 0, 18, 8, 0, 0, TAU); g.fill(); g.restore(); }
      dabs(g, w, h, 700, ['#fbe6b8', '#4a2620', '#c9694a'], 14, 3, .4, .25);
    });
    feld('see', (w, h) => {
      const q = g.createLinearGradient(0, 0, 0, h * .6); q.addColorStop(0, '#e79a5c'); q.addColorStop(1, '#f8dfa8'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = '#fff1c8'; g.beginPath(); g.arc(w * .66, h * .3, 34, 0, TAU); g.fill();
      dabs(g, w, h * .5, 50, ['#fbe3b4', '#f0b07a', '#d98a66'], 90, 14, 0, .35);
      berg([[0, .42], [.16, .2], [.27, .36], [.42, .12], [.6, .4], [.78, .24], [1, .46]], '#8d8aa0', w, h); berg([[0, .52], [.2, .4], [.5, .54], [.8, .4], [1, .5]], '#6b7f70', w, h);
      g.fillStyle = '#5f97a0'; g.fillRect(0, h * .6, w, h); dabs(g, w, h * .42, 0, ['#fff'], 1, 1, 0, 1); g.save(); g.translate(0, h * .6); dabs(g, w, h * .4, 90, ['#8fc0bf', '#f2cf94', '#47808c'], 70, 8, 0, .5); g.restore();
      for (let i = 0; i < 15; i++) { const x = i < 9 ? i * 19 : w - (i - 9) * 22, y = h * (.72 + rnd() * .1), s = 46 + rnd() * 40; g.fillStyle = pick(['#3f5a42', '#4d6b48', '#355040']); g.beginPath(); g.moveTo(x, y - s * 1.7); g.lineTo(x + s * .4, y); g.lineTo(x - s * .4, y); g.fill(); }
      g.fillStyle = '#6b4530'; g.beginPath(); g.moveTo(230, 262); g.quadraticCurveTo(285, 300, 345, 262); g.lineTo(330, 288); g.lineTo(245, 288); g.fill(); g.fillStyle = '#b5492f'; g.fillRect(276, 232, 22, 34); g.fillStyle = '#e9c39a'; g.beginPath(); g.arc(287, 224, 10, 0, TAU); g.fill(); g.strokeStyle = '#4a3020'; g.lineWidth = 3; linie([[294, 246], [380, 190]]);
    });
    feld('forelle', (w, h) => { g.fillStyle = '#efe0bd'; g.fillRect(0, 0, w, h); dabs(g, w, h, 90, ['#fbf0d2', '#dcc79c', '#e6d2a6'], 60, 14, -.5, .5); g.save(); g.translate(w / 2, h * .46); g.rotate(-.5); fisch(0, 0, 214, '#5b7a62'); g.scale(1, .55); g.translate(0, 9); fisch(0, 0, 175, '#d9a07a'); g.restore(); g.fillStyle = '#b5492f'; for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(w / 2 - 50 + i * 9 + jit(5), h * .46 + 26 - i * 5 + jit(9), 3.5, 0, TAU); g.fill(); } g.strokeStyle = '#7d5136'; g.lineWidth = 4; linie([[70, h - 44], [w - 70, h - 44]]); });
    feld('boot', (w, h) => { g.fillStyle = '#cfe0d2'; g.fillRect(0, 0, w, h); dabs(g, w, h, 70, ['#e9efdc', '#b4cfc8', '#f2dfb4'], 70, 16, 0, .5); berg([[0, .5], [.3, .38], [.65, .5], [1, .4]], '#7f9a8c', w, h); g.fillStyle = '#4f858c'; g.fillRect(0, h * .62, w, h); g.fillStyle = '#fbf0d6'; g.beginPath(); g.moveTo(132, 60); g.lineTo(132, 216); g.lineTo(212, 216); g.fill(); g.fillStyle = '#c9563a'; g.beginPath(); g.moveTo(122, 84); g.lineTo(122, 216); g.lineTo(62, 216); g.fill(); g.fillStyle = '#6b4530'; g.beginPath(); g.moveTo(50, 226); g.lineTo(216, 226); g.lineTo(186, 260); g.lineTo(78, 260); g.fill(); g.save(); g.translate(0, h * .74); dabs(g, w, h * .26, 40, ['#86bdbb', '#e9d9a8'], 60, 7, 0, .6); g.restore(); });
  });

  /* ---------- Baukasten: je Teil ein Kasten, eine gemeinsame Konturlinie ---------- */
  const eigen = { mal: C.toon({ map: blatt }), glut: new THREE.MeshBasicMaterial({ vertexColors: true }), lampion: new THREE.MeshBasicMaterial({ vertexColors: true }) };
  const kontur = C.outline(.02), OHNE = new Set(['glut', 'glow', 'lampion']);
  // Gemaltes Feld als Fläche (oder andere Geometrie mit uv 0..1)
  function bild(K, n, g, p) {
    const [x, y, w, h] = FELD[n], u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (x + 1 + u.getX(i) * (w - 2)) / 1024, 1 - (y + 1 + (1 - u.getY(i)) * (h - 2)) / 1024);
    K.add('mal', g, p); return K;
  }
  const flach = (w, h) => new THREE.PlaneGeometry(w, h);
  // x,y,z = Fußpunkt, aus dem das Teil beim Bauen wächst
  function teil(px, py, pz, fn) {
    const K = kit(.55, 8), g = new THREE.Group(), innen = new THREE.Group(), linien = []; g.position.set(px, F + py, pz); innen.position.set(-px, -F - py, -pz); g.add(innen); g.visible = false; haus.add(g);
    K.at(0, F, 0); fn(K);
    for (const k in K.parts) {
      const m = C.merge(K.parts[k]), o = new THREE.Mesh(m, eigen[k] || mat(k)); o.receiveShadow = !OHNE.has(k); o.castShadow = !OHNE.has(k) && k !== 'mal'; innen.add(o);
      if (!OHNE.has(k) && k !== 'mal') linien.push(m);
    }
    if (linien.length) innen.add(new THREE.Mesh(C.merge(linien), kontur));
    return { g, innen, t: 1, h: py, x: px, y: py, z: pz };
  }

  /* ---------- Kleinkram ---------- */
  const glas = (K, x, y, z, r, h, c, lid = CORK) => K.cyl('plain', r, r, h, [x, y + h / 2, z], c, 9).cyl('plain', r * .8, r * .85, h * .22, [x, y + h * 1.1, z], lid, 9);
  const spule = (K, x, y, z, c, h = .09, r = .05) => K.cyl('plain', r, r, .014, [x, y + .007, z], CREAM, 12).cyl('plain', r * .78, r * .78, h, [x, y + h / 2, z], c, 12).cyl('plain', r, r, .014, [x, y + h, z], CREAM, 12);
  const kraut = (K, x, y, z, c, s = 1) => { K.cyl('plain', .012 * s, .03 * s, .1 * s, [x, y - .05 * s, z], '#a98a55', 6); for (let i = 0; i < 6; i++) { const a = i * 1.05; K.soft('plain', [.05 * s, .19 * s, .04 * s], [x + Math.cos(a) * .032 * s, y - .19 * s - (i % 2) * .03 * s, z + Math.sin(a) * .032 * s, 0, -a, Math.cos(a) * .18], c, .9, 7); } };
  const blaetter = (K, x, y, z, n, r, s, c) => { for (let i = 0; i < n; i++) { const a = i * 2.4, k = .45 + .55 * ((i * .618) % 1); K.soft('plain', [.075 * s, .022 * s, .27 * s], [x + Math.cos(a) * r * k, y + (1 - k) * .22 * s, z + Math.sin(a) * r * k, -.75 + k * .6, -a + Q, 0], c[i % c.length], .9, 8); } };
  const rahmen = (K, n, x, y, w, h, c = '#c98f58', z = .02) => { K.box('wood', [w + .02, h + .02, .02], [x, y, z], '#a87c55'); for (const s of [-1, 1]) K.box('wood', [.055, h + .1, .045], [x + s * (w / 2 + .022), y, z + .012], c).box('wood', [w + .1, .055, .045], [x, y + s * (h / 2 + .022), z + .015], c); bild(K, n, flach(w, h), [x, y, z + .014]); };
  const GRUEN = [MOSS, '#6b7d42', '#8f9a52', '#5d7048'];

  const T = {}, wand = {}; // T: Bauteile, wand: Kollision dazu
  const kasten = (x, z, hx, hz, h) => ({ x, z, hx, hz, h: F + h });

  /* ---------- Bauplan: Stehpult unter der Talkarte, immer da ---------- */
  T.bauplan = teil(-1.45, 0, 3.1, K => {
    K.at(-1.45, F, 3.1, PI);
    for (const x of [-.42, .42]) for (const [z, h] of [[-.17, .98], [.19, .84]]) K.box('wood', [.06, h, .06], [x, h / 2, z], '#b98d63');
    K.box('wood', [.8, .04, .36], [0, .24, .01], '#d9b184'); for (const [z, y, h] of [[.19, .74, .13], [-.17, .82, .2]]) K.box('wood', [.8, h, .035], [0, y, z], '#c79a6a');
    K.box('wood', [.98, .035, .5], [0, .935, .01, .33, 0, 0], '#efcfa2').box('wood', [.98, .05, .025], [0, .872, .252, .33, 0, 0], '#b98d63');
    bild(K, 'plan', flach(.66, .413), [-.06, .964, .004, -Q + .33, 0, .03]);
    for (const [x, z] of [[-.36, -.16], [.25, -.17]]) K.ball('plain', .016, [x, .963 - z * .34, z], RED, 0);
    K.cyl('plain', .009, .009, .17, [.39, .966, 0, -Q + .33, 0, .2], MUST, 6).box('wood', [.03, .012, .36], [.44, .962, 0, .33, .06, 0], '#e9d2a5');
    K.cyl('wood', .13, .11, .3, [.22, .41, .01], '#d8ab78', 12).cyl('plain', .134, .13, .03, [.22, .52, .01], IRON, 12);
    [[.17, .06, .1, BLUE], [.26, -.03, -.12, CREAM], [.25, .06, .05, '#6f97a8']].forEach(([x, z, a, c]) => K.cyl('plain', .028, .028, .4, [x, .53, z, .1, 0, a], c, 9));
    K.box('plain', [.28, .06, .2], [-.22, .29, .01, 0, .1, 0], TEAL).box('plain', [.25, .05, .18], [-.21, .345, .01, 0, -.12, 0], RED);
  });
  wand.bauplan = kasten(-1.45, 3.1, .5, .25, 1);

  /* ---------- Eisschrank neben der Küchenzeile ---------- */
  T.kuehl = teil(4.3, 0, 2.6, K => {
    K.at(4.31, F, 2.6, -Q); const E = '#b9d3c4', H = '#c98f58';
    for (const x of [-.3, .3]) for (const z of [-.19, .2]) K.taper('wood', [.09, .12, .09], 1.25, 1.25, [x, .06, z], DARK);
    K.box('wood', [.74, 1.5, .5], [0, .87, -.02], H).box('wood', [.8, .07, .56], [0, .15, -.005], '#a8703f').box('wood', [.82, .06, .58], [0, 1.64, -.005], '#a8703f').box('wood', [.76, .05, .53], [0, 1.69, -.01], '#d9a767');
    for (const [y, h] of [[1.375, .4], [.72, .74]]) {
      K.box('plain', [.64, h, .05], [0, y, .245], E).box('plain', [.53, h - .11, .02], [0, y, .275], '#e6efdf');
      for (const s of [-1, 1]) K.box('plain', [.1, .045, .02], [-.31, y + s * h * .32, .273], BRASS).cyl('plain', .014, .014, .07, [-.345, y + s * h * .32, .272], BRASS, 7);
      K.box('plain', [.06, .12, .02], [.27, y, .274], BRASS).box('plain', [.17, .026, .024], [.2, y, .306, 0, 0, .1], BRASS).ball('plain', .021, [.12, y - .008, .31], BRASS);
    }
    K.box('plain', [.64, .1, .04], [0, .27, .24], E).ball('plain', .02, [0, .27, .27], BRASS);
    K.shape('plain', FISH.map(q => [q[0] * .3, q[1] * .36]), .012, [-.08, 1.42, .283], TEAL).box('plain', [.2, .016, .01], [-.08, 1.31, .288], BRASS);
    // Eisblumen auf der unteren Türe
    for (const [x, y, r] of [[-.12, .86, .075], [.03, .66, .055], [-.16, .54, .045]]) for (let i = 0; i < 3; i++) K.box('plain', [r * 2, .011, .008], [x, y, .287 + i * .001, 0, 0, i * PI / 3], '#7fb0b4');
    // oben: Milchkanne, Käse, Eierkorb
    K.lathe('plain', [[0, 0], [.075, 0], [.08, .13], [.045, .19], [.045, .22], [.058, .235], [0, .235]], [-.23, 1.715, 0], '#a9bbb8', 12).ring('plain', .05, .008, [-.23, 1.95, 0], IRON, PI);
    K.lathe('wood', [[0, 0], [.1, 0], [.135, .08], [.12, .08], [.09, .015]], [.18, 1.715, -.02], '#d9ab74', 12); for (const [x, z] of [[.13, -.05], [.22, -.06], [.17, .03], [.24, .01]]) K.ball('plain', .037, [x, 1.79, z], pick(['#f6ead0', '#e6c39a']), 1);
    K.lathe('plain', [[0, 0], [.07, 0], [.07, .055], [0, .055]], [-.03, 1.715, .1], '#ecc65e', 12);
  });
  wand.kuehl = kasten(4.31, 2.6, .3, .42, 1.75);
  // vorher: Kartoffelsack und Kiste
  T.ohneKuehl = teil(4.25, 0, 2.62, K => {
    K.at(4.27, F, 2.55, -Q + .1); for (const y of [.09, .22]) for (const s of [-1, 1]) K.box('wood', [.5, .11, .025], [0, y, s * .17], '#d8ab78').box('wood', [.025, .11, .34], [s * .24, y, 0], '#c79a6a');
    K.box('wood', [.46, .02, .32], [0, .035, 0], '#a87c55'); for (const x of [-.22, .22]) for (const z of [-.15, .15]) K.box('wood', [.035, .3, .035], [x, .15, z], '#a87c55'); for (let i = 0; i < 12; i++) K.ball('plain', .065, [-.16 + (i % 4) * .107, .21 + (i % 3) * .02, -.1 + Math.floor(i / 4) * .1], pick(['#c4663a', '#d9793f', '#d98a4a']), 1);
    K.at(4.3, F, 3.06, .3).soft('plain', [.42, .5, .36], [0, .25, 0], '#cdb084', .6, 14).soft('plain', [.2, .14, .17], [0, .53, 0], '#d9bf95', .8, 10).ring('plain', .07, .016, [0, .48, 0, Q, 0, 0], RED, TAU, 10);
  });
  wand.ohneKuehl = kasten(4.28, 2.75, .28, .5, .5);

  /* ---------- Gewürzregal: Wandregal zwischen Rauchfang und Fenster, Schubkasten auf der Zeile ---------- */
  T.gewuerz = teil(4.55, 1.2, .26, K => {
    K.at(4.6, F, .26, -Q); const W = .37, y0 = 1.24;
    for (const s of [-1, 1]) K.box('wood', [.03, 1.2, .18], [s * W / 2, y0 + .58, .1], '#c79a6a'); K.box('wood', [W, 1.16, .02], [0, y0 + .58, .01], '#a87c55');
    K.shape('wood', [[-.21, 0], [.21, 0], [.18, .07], [.08, .1], [0, .16], [-.08, .1], [-.18, .07]], .03, [0, y0 + 1.17, .1], '#d9b184').shape('plain', FISH.map(q => [q[0] * .15, q[1] * .2]), .012, [0, y0 + 1.225, .13], RED);
    const F1 = ['#b5492f', '#d9a03f', '#7d8446', '#e9d9b8', '#8a4a35', '#c98a5a', '#5d7048', '#d9793f', '#b0566a', '#f0d27a', '#9c4a2c', '#a9ad6a'];
    for (let r = 0; r < 4; r++) { const y = y0 + r * .3; K.box('wood', [W, .028, .18], [0, y, .1], '#e6c49a').box('wood', [W, .03, .014], [0, y + .055, .186], '#d9b184'); for (let i = 0; i < 4; i++) glas(K, -.126 + i * .084, y + .014, .1, .034, .11 + ((i + r) % 2) * .035, F1[(r * 5 + i * 3) % 12], (i + r) % 3 ? CORK : BRASS); }
    K.box('wood', [W, .03, .2], [0, y0 + 1.17, .1], '#d9b184');
    // Schubkasten vor dem Fenster
    K.at(4.2, F, 1.9, -Q).box('wood', [.38, .31, .2], [0, 1.075, 0], '#c98f58').box('wood', [.42, .025, .24], [0, 1.24, 0], '#e6c49a');
    for (let i = 0; i < 9; i++) { const x = -.12 + (i % 3) * .12, y = .975 + Math.floor(i / 3) * .1; K.box('wood', [.107, .085, .02], [x, y, .105], pick(['#efcfa2', '#e3bb88'])).box('plain', [.055, .024, .006], [x, y + .018, .117], CREAM).ball('plain', .011, [x, y - .014, .121], BRASS, 0); }
    K.lathe('plain', [[0, 0], [.045, 0], [.06, .07], [.05, .07], [.035, .012]], [-.09, 1.253, 0], '#e9e2cf', 12).cyl('plain', .009, .014, .11, [-.07, 1.32, 0, 0, 0, -.5], '#e9e2cf', 7); K.cyl('wood', .026, .034, .13, [.09, 1.32, 0], '#8a5a3a', 9).ball('wood', .03, [.09, 1.4, 0], '#8a5a3a').ball('plain', .012, [.09, 1.435, 0], BRASS, 0);
  });
  // vorher: Haken mit Kräutern und Kelle
  T.ohneGewuerz = teil(4.55, 1.7, .29, K => {
    K.at(4.6, F, .29, -Q).box('wood', [.38, .08, .03], [0, 1.72, .02], '#d9b184'); for (const x of [-.12, 0, .12]) K.cyl('plain', .008, .008, .07, [x, 1.72, .06, Q, 0, 0], BRASS, 6);
    kraut(K, -.12, 1.72, .08, MOSS); kraut(K, .12, 1.72, .08, '#a08a4a', .85); K.cyl('plain', .008, .008, .3, [0, 1.57, .08], IRON, 6).ball('plain', .035, [0, 1.41, .085], IRON);
  });

  /* ---------- Werkbank rechts neben der Tür ---------- */
  T.werkbank = teil(1.7, 0, 2.95, K => {
    K.at(1.7, F, 2.8, PI); // lokales x läuft zur Tür hin
    for (const x of [-.68, .68]) for (const z of [-.2, .23]) K.box('wood', [.1, .8, .1], [x, .4, z], '#a8784f');
    for (let i = 0; i < 2; i++) K.box('wood', [1.52, .07, .278], [0, .835, -.11 + i * .28], ['#d9ab74', '#e3b984'][i]); K.box('wood', [.93, .07, .29], [.295, .835, -.395], '#d3a269');
    K.box('wood', [1.28, .16, .035], [0, .71, .235], '#b98d63').box('wood', [1.28, .16, .035], [0, .71, -.2], '#b98d63').box('wood', [1.36, .035, .4], [0, .2, .015], '#c79a6a');
    for (const x of [.33]) K.box('wood', [.5, .12, .03], [x, .71, .262], '#e0b987').ball('plain', .022, [x, .71, .285], BRASS);
    // unten: Werkzeugkiste, Leimtopf, Rolle Schnur
    K.box('plain', [.5, .2, .26], [.3, .32, .02], '#a8442f').box('plain', [.51, .04, .27], [.3, .43, .02], '#8a3626').ring('plain', .1, .014, [.3, .44, .02], IRON, PI, 10).box('plain', [.07, .07, .02], [.3, .4, .155], BRASS);
    K.lathe('plain', [[0, 0], [.1, 0], [.12, .16], [.125, .18], [.1, .18], [.09, .03]], [-.12, .218, .03], '#8fa5a3', 12); spule(K, -.42, .218, .02, '#d9b98a', .16, .11);
    // Schraubstock an der Vorderkante
    K.box('plain', [.16, .035, .16], [.56, .887, .13], IRON).box('plain', [.1, .1, .12], [.56, .95, .12], '#5b6a70').box('plain', [.17, .09, .045], [.56, 1.02, .155], '#6d7f86').box('plain', [.17, .09, .045], [.56, 1.02, .225], '#6d7f86').box('plain', [.08, .07, .1], [.56, .945, .27], '#5b6a70').cyl('plain', .014, .014, .12, [.56, .945, .35, Q, 0, 0], '#c9cfc8', 8).cyl('plain', .008, .008, .19, [.56, .945, .4, 0, 0, .5], '#c9cfc8', 6); for (const s of [-1, 1]) K.ball('plain', .015, [.56 - s * .083 * Math.sin(.5), .945 + s * .083 * Math.cos(.5), .4], '#c9cfc8', 0);
    // eingespannte Rute auf zwei Böcken, frisch gewickelt
    const ry = 1.045, rz = .19; K.cyl('plain', .021, .023, .34, [.55, ry, rz, 0, 0, Q], CORK, 9).cyl('plain', .026, .026, .03, [.73, ry, rz, 0, 0, Q], IRON, 9).cyl('plain', .006, .013, 1.12, [-.18, ry, rz, 0, 0, Q], '#5b7f94', 7).cyl('plain', .023, .023, .05, [.36, ry, rz, 0, 0, Q], BRASS, 9);
    for (const x of [.22, .0, -.24, -.5]) K.cyl('plain', .016, .016, .045, [x, ry, rz, 0, 0, Q], RED, 7).ring('plain', .024, .005, [x, ry - .033, rz, 0, Q, 0], IRON, TAU, 9);
    for (const x of [.11, -.56]) K.box('wood', [.05, .03, .16], [x, .886, rz], '#a87c55').box('wood', [.035, .12, .03], [x, .95, rz], '#c79a6a'); for (const x of [.11, -.56]) for (const s of [-1, 1]) K.box('wood', [.03, .05, .02], [x, 1.03, rz + s * .022, s * .4, 0, 0], '#c79a6a');
    // auf der Platte: Rolle, Garn, Pinselglas, Späne, Feile
    K.cyl('plain', .07, .07, .045, [.2, .896, -.02], RED, 14).cyl('plain', .05, .05, .06, [.2, .9, -.02], '#e9e2cf', 14).box('plain', [.075, .012, .012], [.23, .937, -.02, 0, .5, 0], IRON).ball('plain', .017, [.265, .95, -.04], CORK);
    spule(K, -.1, .87, -.12, MUST, .08, .045); spule(K, -.22, .87, -.09, TEAL, .08, .045); spule(K, -.15, .87, -.01, ROSE, .08, .045);
    glas(K, -.45, .87, -.12, .05, .11, '#c98a4a', BRASS); K.cyl('plain', .045, .04, .1, [-.62, .92, -.12], '#6b8f8a', 10); for (const [a, c] of [[.2, RED], [-.15, MUST], [.05, '#e9d9b8']]) K.cyl('wood', .008, .008, .2, [-.62 - a * .1, 1.02, -.12, a, 0, a], c, 6);
    for (let i = 0; i < 9; i++) K.box('wood', [.05, .006, .018], [.42 + jit(.22), .875, -.02 + jit(.12), 0, rnd() * 3, 0], '#f3dcb0');
    // Lochbrett mit Werkzeug
    K.at(1.415, F, 3.33, PI).box('wood', [.88, 1.12, .03], [0, 1.6, .02], '#d3b083'); for (const s of [-1, 1]) K.box('wood', [.045, 1.2, .05], [s * .44, 1.6, .025], '#a87c55').box('wood', [.92, .045, .05], [0, 1.6 + s * .58, .028], '#a87c55');
    for (let i = 0; i < 7; i++) for (let j = 0; j < 8; j++) K.box('plain', [.014, .014, .004], [-.33 + i * .11, 1.17 + j * .122, .036], '#7d5a3c');
    const ST = '#b9c2bf';
    K.shape('plain', [[-.3, .0], [.12, -.055], [.12, .075], [-.3, .035]], .01, [.05, 1.98, .05], ST).shape('wood', [[.12, -.09], [.26, -.08], [.27, .05], [.2, .1], [.12, .08]], .03, [.05, 1.98, .042], '#a8562f');
    K.cyl('wood', .015, .018, .34, [-.31, 1.68, .065], '#e0b078', 7).box('plain', [.17, .06, .055], [-.31, 1.86, .067], IRON).box('plain', [.03, .1, .035], [-.24, 1.86, .067, 0, 0, .3], IRON);
    [[-.13, RED], [-.05, MUST], [.03, TEAL]].forEach(([x, c], i) => K.cyl('plain', .02, .016, .11, [x, 1.77, .065], c, 8).cyl('plain', .006, .006, .13 + i * .03, [x, 1.65 - i * .015, .065], ST, 6));
    for (const s of [-1, 1]) K.box('plain', [.022, .2, .018], [.2 + s * .032, 1.6, .062, 0, 0, s * .16], RED).box('plain', [.022, .09, .018], [.2 + s * .012, 1.735, .062, 0, 0, s * .12], ST); K.ball('plain', .017, [.2, 1.695, .068], IRON);
    K.ring('plain', .075, .013, [.33, 1.75, .06], '#d9b98a', TAU, 14).ring('plain', .066, .012, [.33, 1.745, .078], '#c9a877', TAU, 14);
    K.box('wood', [.8, .025, .12], [0, 1.3, .09], '#e6c49a'); [RED, MUST, TEAL, MOSS, ROSE].forEach((c, i) => spule(K, -.33 + i * .115, 1.313, .09, c, .085, .044)); glas(K, .25, 1.313, .09, .04, .09, '#b9d0c0'); glas(K, .34, 1.313, .09, .035, .075, '#d9a06a', BRASS);
  });
  wand.werkbank = kasten(1.7, 2.93, .78, .43, .9);
  // vorher: Kiste mit Tau, zwei Paddel
  T.ohneWerkbank = teil(1.42, 0, 3.1, K => {
    K.at(1.38, F, 3.06, PI); for (const y of [.09, .23, .37]) for (const s of [-1, 1]) K.box('wood', [.62, .12, .025], [0, y, s * .18], pick(['#d8ab78', '#cf9f6a'])).box('wood', [.025, .12, .36], [s * .3, y, 0], '#c79a6a');
    for (const x of [-.27, .27]) for (const z of [-.155, .155]) K.box('wood', [.04, .42, .04], [x, .21, z], '#a87c55'); K.box('wood', [.66, .03, .42], [0, .445, 0], '#e6c49a');
    for (let i = 0; i < 4; i++) K.ring('plain', .125 - i * .006, .021, [.08, .482 + i * .036, 0, Q, 0, i], '#d9bf8f', TAU, 16); K.cyl('plain', .06, .07, .1, [-.19, .51, .02], '#6b8f8a', 10);
    for (const [x, c, a] of [[-.3, TEAL, .03], [-.12, RED, -.05]]) { const o = .23 - x * .1; K.cyl('wood', .018, .018, 1.35, [x, .78, -.215, -.05, 0, a], '#efd2a6', 7).soft('wood', [.15, .5, .03], [x - a * .85, 1.63, -.258, -.05, 0, a], '#e6c49a', .7, 10).soft('plain', [.155, .15, .034], [x - a * .98, 1.8, -.267, -.05, 0, a], c, .7, 10); }
  });
  wand.ohneWerkbank = kasten(1.38, 3.06, .34, .3, .55);

  /* ---------- Kaminecke: Gussofen auf Steinplatte, Sessel, runder Teppich ---------- */
  const OF = { x: 4.03, z: -2.76, r: -PI / 4 };
  T.kamin = teil(3.7, 0, -2.5, K => {
    K.at(0, F, 0).shape('stone', [[4.6, 3.35], [3.27, 3.35], [3.27, 2.98], [3.78, 2.27], [4.6, 2.27]], .05, [0, 0, 0, -Q, 0, 0], '#dccfbd');
    K.at(OF.x, F + .05, OF.z, OF.r); const G = '#4c5a55', GH = '#5f706a';
    for (const x of [-.24, .24]) for (const z of [-.16, .18]) K.taper('plain', [.09, .14, .09], 1.3, 1.3, [x, .07, z], IRON);
    K.box('plain', [.62, .05, .5], [0, .16, 0], IRON);
    // Feuerraum offen nach vorn
    for (const s of [-1, 1]) K.box('plain', [.07, .52, .44], [s * .255, .44, 0], G); K.box('plain', [.46, .52, .04], [0, .44, -.2], '#2f211b').box('plain', [.58, .1, .44], [0, .74, 0], G).box('plain', [.46, .03, .4], [0, .2, 0], '#2f211b');
    K.box('plain', [.66, .05, .54], [0, .805, 0], IRON).box('plain', [.5, .03, .4], [0, .84, 0], GH);
    for (const s of [-1, 1]) K.box('plain', [.075, .5, .03], [s * .22, .44, .225], GH); K.box('plain', [.37, .075, .03], [0, .225, .225], GH).box('plain', [.37, .075, .03], [0, .655, .225], GH);
    for (const s of [-1, 0, 1]) K.box('plain', [.012, .37, .012], [s * .09, .44, .225], IRON); K.box('plain', [.37, .012, .012], [0, .44, .225], IRON);
    for (const s of [-1, 1]) K.cyl('plain', .014, .014, .07, [-.265, .44 + s * .15, .245], BRASS, 7); K.cyl('plain', .012, .012, .06, [.22, .44, .26, Q, 0, 0], BRASS, 7).ball('plain', .026, [.22, .44, .295], BRASS);
    K.shape('plain', FISH.map(q => [q[0] * .26, q[1] * .3]), .012, [0, .737, .22], BRASS).box('plain', [.4, .03, .1], [0, .19, .28], IRON);
    for (const [x, z, a] of [[-.08, .02, .3], [.09, .0, -.35], [0, -.07, 1.5]]) K.log(.036, .34, [x, .27 + (a > 1 ? .05 : 0), z, Q, 0, a], '#6b4a3a', false, 7);
    for (let i = 0; i < 16; i++) K.ball('glut', .022 + rnd() * .018, [jit(.17), .228 + rnd() * .012, jit(.13)], pick(['#ff8a2e', '#ffb347', '#e8541f']), 0);
    // Rohr nach oben und hinüber in den Schornstein
    K.lathe('plain', [[.11, 0], [.09, .05], [.075, .06]], [0, .855, -.06], IRON, 12); K.at();
    const rx = OF.x - Math.sin(OF.r) * .06, rz = OF.z - Math.cos(OF.r) * .06, y1 = F + 3.32, y0 = F + .94; K.cyl('plain', .072, .072, y1 - y0, [rx, (y0 + y1) / 2, rz], '#59615c', 12).ball('plain', .083, [rx, y1, rz], '#59615c', 2).cyl('plain', .072, .072, -1.3 - rz, [rx, y1, (rz - 1.3) / 2, Q, 0, 0], '#59615c', 12);
    for (const y of [1.55, 2.4]) K.cyl('plain', .082, .082, .05, [rx, F + y, rz], BRASS, 12); K.cyl('plain', .11, .11, .04, [rx, y1, -1.36, Q, 0, 0], BRASS, 12);
    // Kessel auf dem Ofen
    K.at(OF.x, F + .05, OF.z, OF.r).lathe('plain', [[0, 0], [.09, 0], [.1, .04], [.075, .11], [.03, .13], [0, .13]], [-.15, .855, .09], '#b5642f', 13).ball('plain', .016, [-.15, .995, .09], IRON).ring('plain', .075, .009, [-.15, .95, .09], IRON, PI).cyl('plain', .01, .02, .1, [-.25, .93, .09, 0, 0, .9], '#b5642f', 7);
    // Teppich
    K.at(3.0, F, -2.2).cyl('plain', .83, .83, .016, [0, .009, 0], '#7a3328', 36); bild(K, 'teppich', new THREE.CircleGeometry(.82, 36), [0, .0185, 0, -Q, 0, 0]);
    // Ohrensessel mit Kissen und Decke
    K.at(3.02, F, -1.98, 1.95); const P = '#8f4a3b', PH = '#a95c49';
    for (const x of [-.29, .29]) for (const z of [-.26, .27]) K.taper('wood', [.07, .15, .07], 1.3, 1.3, [x, .085, z], DARK);
    K.soft('plain', [.76, .28, .7], [0, .29, .0], P, .3, 16).soft('plain', [.54, .17, .58], [0, .46, .07], PH, .4, 16).soft('plain', [.72, .9, .22], [0, .72, -.29, -.16, 0, 0], P, .35, 18).soft('plain', [.52, .56, .12], [0, .82, -.2, -.16, 0, 0], PH, .5, 14);
    for (const s of [-1, 1]) K.soft('plain', [.17, .44, .66], [s * .37, .41, .01], P, .4, 14).cyl('plain', .09, .09, .6, [s * .37, .62, .03, Q, 0, 0], PH, 12).cyl('wood', .06, .06, .012, [s * .37, .62, .335, Q, 0, 0], '#d9ab74', 12).soft('plain', [.13, .46, .26], [s * .345, .92, -.24, -.16, 0, 0], P, .5, 12);
    for (const [x, y] of [[-.12, .93], [.12, .93], [0, .8]]) K.ball('plain', .016, [x, y, -.155 - (y - .8) * .16], BRASS, 0);
    K.soft('plain', [.4, .66, .25], [.0, .93, -.325, -.16, 0, 0], CREAM, .35, 16); for (const [q, c] of [[-.12, TEAL], [0, MUST], [.12, TEAL]]) K.soft('plain', [.05, .665, .256], [q, .93, -.325, -.16, 0, 0], c, .35, 14);
    K.soft('plain', [.34, .32, .13], [-.08, .68, -.04, -.35, .1, .18], MUST);
    K.box('plain', [.24, .02, .5], [.37, .715, .02], TEAL).box('plain', [.02, .36, .5], [.468, .54, .02], TEAL).box('plain', [.022, .035, .5], [.47, .43, .02], CREAM).box('plain', [.022, .035, .5], [.47, .5, .02], CREAM);
  });
  wand.kamin = [kasten(4.03, -2.8, .5, .5, 3), kasten(3.02, -1.98, .43, .43, 1.1)];
  // Flammen und Feuerschein, gehören zur Kaminecke
  const feuer = new THREE.Group(); feuer.position.set(OF.x, F + .28, OF.z); feuer.rotation.y = OF.r; T.kamin.innen.add(feuer);
  const zungen = [[-.08, .02, .2, '#ff7a24'], [.07, 0, .24, '#ff8f2e'], [0, .05, .16, '#ffd060'], [-.01, -.05, .27, '#f2601c']].map(([x, z, h, c]) => {
    const g = C.prep(new THREE.LatheGeometry([[0, 0], [.045, .15], [.05, .32], [.026, .68], [0, 1]].map(q => new THREE.Vector2(...q)), 7).scale(1.2, h, .7), c), m = new THREE.Mesh(g, eigen.glut); m.position.set(x, 0, z); feuer.add(m); return m;
  });
  const scheinT = paint(128, 128, g => { const q = g.createRadialGradient(64, 64, 4, 64, 64, 63); q.addColorStop(0, 'rgba(255,150,60,1)'); q.addColorStop(.5, 'rgba(255,120,40,.35)'); q.addColorStop(1, 'rgba(255,110,30,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });
  const schein = new THREE.Mesh(flach(1.5, 1.2).rotateX(-Q), new THREE.MeshBasicMaterial({ map: scheinT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .3 })); schein.position.set(0, -.215, .62); schein.renderOrder = 2; feuer.add(schein);
  // vorher: Feuerholz, Besen und Hocker
  T.ohneKamin = teil(4, 0, -2.8, K => {
    K.at(4.14, F, -3.08); for (let r = 0; r < 4; r++) for (let i = 0; i < 5 - (r > 2 ? 2 : r % 2); i++) K.log(.082 + jit(.006), .44, [-.33 + i * .165 + (r % 2) * .082 + (r > 2 ? .16 : 0), .083 + r * .146, 0, Q, 0, 0], pick(['#ffffff', '#ecd6bb', '#ddc6ac']), true, 8);
    for (const s of [-1, 1]) K.log(.028, .72, [s * .45 - .0, .36, 0], '#b98d63', true, 7);
    K.at(3.42, F, -3.17, -.12).cyl('wood', .014, .014, 1.2, [0, .92, -.06, -.07, 0, 0], '#efd2a6', 7).taper('plain', [.3, .3, .1], .35, .6, [0, .2, 0, -.07, 0, 0], '#d9b064').box('plain', [.17, .03, .085], [0, .3, -.005, -.07, 0, 0], RED);
    K.at(3.7, F, -2.5, .4).cyl('wood', .19, .18, .05, [0, .42, 0], '#efcfa2', 14); for (let i = 0; i < 3; i++) { const a = i * 2.1 + .5; K.log(.022, .41, [Math.cos(a) * .13, .2, Math.sin(a) * .13, Math.sin(a) * -.16, 0, Math.cos(a) * .16], '#b98d63', false, 6); } K.soft('plain', [.32, .06, .32], [0, .47, 0], MUST, .7);
  });
  wand.ohneKamin = [kasten(4.1, -3.05, .5, .3, .7), kasten(3.7, -2.5, .19, .19, .5)];

  /* ---------- Trophäenwand ---------- */
  const WZ0 = -3.35, FL = cm => 0.41 + .33 * Math.min(1, Math.max(0, (cm - 18) / 107)); // gezeigte Länge auf dem 0,78 m breiten Schild
  const PLATZ = { wand: { s: 1.2, l: [[2.4, 2.38], [2.4, 1.95], [2.4, 1.5]] }, wand2: { s: 1, l: [[2.62, 2.07], [2.21, 1.63], [3.03, 1.63], [2.21, 2.51], [3.03, 2.51], [1.8, 2.07], [3.44, 2.07]] } };
  const tafeln = paint(512, 448, () => { }), tafelM = C.toon({ map: tafeln });
  function schilder(K, art) {
    const { s, l } = PLATZ[art], w = .395 * s, h = .19 * (s > 1 ? 1.08 : 1);
    l.forEach(([x, y]) => {
      K.at(x, F + y, WZ0);
      K.shape('wood', [[-w, -h * .45], [-w * .84, -h], [w * .84, -h], [w, -h * .45], [w, h * .55], [w * .8, h], [w * .3, h * .9], [0, h * 1.08], [-w * .3, h * .9], [-w * .8, h], [-w, h * .55]], .035, [0, 0, .065], '#b97b48');
      K.shape('pale', [[-w * .9, -h * .55], [w * .9, -h * .55], [w * .9, h * .5], [w * .74, h * .8], [-w * .74, h * .8], [-w * .9, h * .5]], .012, [0, 0, .1], '#f0d3a2');
      K.box('plain', [.43, .072, .012], [0, -h * .775, .106], BRASS); for (const q of [-1, 1]) K.cyl('plain', .01, .01, .075, [q * .1 * s, .015, .145, Q, 0, 0], BRASS, 7).ring('plain', .026, .007, [q * .1 * s, .03, .185, 0, 0, PI], BRASS, PI, 8);
    });
  }
  const plakette = (art, i) => { const g = flach(.415, .058), u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setY(k, 1 - (i + 1 - u.getY(k)) / 7); const [x, y] = PLATZ[art].l[i], h = .19 * (art === 'wand' ? 1.08 : 1); return C.prep(g, '#ffffff', C.mat4(x, F + y - h * .775, WZ0 + .1135)); };
  for (const art of ['wand', 'wand2']) {
    const gross = art === 'wand2', cx = gross ? 2.62 : 2.4, hw = gross ? 1.26 : .56;
    T[art] = teil(cx, 1.3, WZ0, K => {
      K.at(cx, F, WZ0); const y0 = gross ? 1.41 : 1.26, y1 = gross ? 2.74 : 2.64, h = y1 - y0, m = (y0 + y1) / 2;
      for (let i = 0, n = gross ? 9 : 4; i < n; i++) K.box('wood', [hw * 2 / n - .006, h, .03], [-hw + (i + .5) * hw * 2 / n, m, .03], gross ? pick(['#6f8a78', '#67826f', '#769080']) : pick(['#8a9a7c', '#94a486'])); K.box('plain', [hw * 2, h, .01], [0, m, .008], '#3f3a30');
      for (const s of [-1, 1]) K.box('wood', [.06, h + .06, .065], [s * hw, m, .035], '#c98f58').box('wood', [hw * 2 + .12, .06, .07], [0, m + s * h / 2, .038], '#d9a767');
      if (gross) for (const s of [-1, 1]) for (const y of [y0, y1]) K.box('plain', [.075, .075, .02], [s * hw, y, .072, 0, 0, PI / 4], BRASS);
      if (gross) for (const [x, y] of [[-.98, 2.5], [.98, 2.5], [-.98, 1.66], [.98, 1.66]]) K.shape('plain', FISH.map(q => [q[0] * .3 * (x < 0 ? 1 : -1), q[1] * .34]), .014, [x, y, .045], '#d9b465').ring('plain', .12, .008, [x, y, .05], '#d9b465', TAU, 22);
      schilder(K, art);
    });
    const p = new THREE.Mesh(C.merge(PLATZ[art].l.map((_, i) => plakette(art, i))), tafelM); p.receiveShadow = true; T[art].innen.add(p);
  }
  // vorher: ein Bild über dem Bücherregal
  T.ohneWand = teil(2.4, 1.5, WZ0, K => { K.at(2.4, F, WZ0); rahmen(K, 'see', 0, 1.95, .95, .668, '#c98f58', .035); K.cyl('plain', .004, .004, .3, [-.13, 2.38, .03, 0, 0, -1.1], IRON, 5).cyl('plain', .004, .004, .3, [.13, 2.38, .03, 0, 0, 1.1], IRON, 5).ball('plain', .016, [0, 2.45, .035], BRASS, 0); });

  const fischG = new THREE.Group(); let fische = [], tafelK = '', offen = null; // offen: gerade gezeigte Wand
  function trophaeen(liste) {
    const l = Array.from({ length: 7 }, (_, i) => offen && i < PLATZ[offen].l.length && liste && liste[i] || null);
    const k = offen + '|' + l.map(f => f ? `${f.art},${f.cm},${f.kg}` : '').join('|'); if (k === tafelK) return; tafelK = k;
    for (const f of fische) f.dispose(); fische = [];
    const g = tafeln.image.getContext('2d'); g.globalAlpha = 1; g.fillStyle = '#e3b45a'; g.fillRect(0, 0, 512, 448); dabs(g, 512, 448, 90, ['#f0cd7e', '#cf9c42', '#ecc46c'], 60, 9, 0, .4); g.textAlign = 'center'; g.textBaseline = 'middle';
    if (!offen) return; T[offen].innen.add(fischG); const { s, l: ort } = PLATZ[offen];
    l.forEach((f, i) => {
      if (!f || !window.FISCH_FARBEN[f.art]) return;
      const name = window.REGELN && REGELN.FISCHE[f.art] ? REGELN.FISCHE[f.art].name : f.art, text = `${name} ${Math.round(f.cm)} cm`; let px = 42; g.fillStyle = '#3b2418'; do g.font = `bold ${px}px Georgia,serif`; while (g.measureText(text).width > 480 && (px -= 2) > 18); g.fillText(text, 256, i * 64 + 33);
      const m = window.makeFish({ THREE, C, art: f.art, cm: f.cm, shiny: true }), [x, y] = ort[i];
      m.group.scale.setScalar(FL(f.cm) * s / (f.cm / 100)); m.group.rotation.set(0, Q, .0); m.group.position.set(x, F + y + .035, WZ0 + .19); m.group.traverse(o => { if (o.renderOrder > 2) o.renderOrder = 2; }); fischG.add(m.group); // Funkeln vor den Scheiben (3) zeichnen, sonst sieht man es von draußen durch das Lampenlicht fische.push(m);
    });
    tafeln.needsUpdate = true;
  }

  /* ---------- Schmuck je Hüttenstufe, kommt nach und nach dazu ---------- */
  const ampel = (K, x, z, c) => { K.at(x, F + 2.24, z); for (let i = 0; i < 3; i++) { const a = i * 2.1; K.cyl('plain', .005, .005, .54, [Math.cos(a) * .066, .28, Math.sin(a) * .066, -Math.sin(a) * .24, 0, Math.cos(a) * .24], '#d9bf8f', 4); } K.lathe('plain', [[0, 0], [.08, 0], [.125, .12], [.11, .12], [.09, .1], [0, .1]], [0, 0, 0], c, 12); blaetter(K, 0, .13, 0, 15, .14, .8, GRUEN); for (let i = 0; i < 5; i++) { const a = i * 1.26 + .3; for (let j = 0; j < 3; j++) K.soft('plain', [.055, .07, .02], [Math.cos(a) * (.15 + j * .008), .07 - j * .075, Math.sin(a) * (.15 + j * .008), 0, -a + Q, .3], GRUEN[(i + j) % 4], .9, 6); } };
  const schmuck = {
    2: teil(0, 0, 2.7, K => {
      K.at(0, F, 2.78).box('plain', [1.12, .016, .56], [0, .009, 0], '#4d5c3c'); bild(K, 'matte', flach(1.1, .54), [0, .0185, 0, -Q, 0, PI]);
      ampel(K, 2.4, 2.45, '#c9694a'); ampel(K, -2.4, -1.75, TEAL);
      // gekreuzte Paddel im linken Giebel
      for (const s of [-1, 1]) K.at(-4.6 + (s > 0 ? .04 : 0), F + 2.93, 0, Q).cyl('wood', .02, .02, 1.5, [0, 0, .05, 0, 0, s * 1.22], '#efd2a6', 8).soft('wood', [.17, .5, .035], [-s * .939, .344, .05, 0, 0, s * 1.22], '#e6c49a', .7, 10).soft('plain', [.176, .16, .04], [-s * 1.08, .395, .05, 0, 0, s * 1.22], s > 0 ? RED : TEAL, .7, 10);
    }),
    3: teil(0, 2.8, .3, K => {
      const FA = [RED, MUST, '#5f938f', '#e9d3a0', '#c97a8a'], schnur = (x0, x1, z, n, o) => { const y = t => F + 2.84 - Math.sin(t * PI) * .2, X = t => x0 + (x1 - x0) * t; K.at();
        for (let i = 0; i < 14; i++) { const a = i / 14, b = (i + 1) / 14, dx = X(b) - X(a), dy = y(b) - y(a); K.cyl('plain', .006, .006, Math.hypot(dx, dy), [(X(a) + X(b)) / 2, (y(a) + y(b)) / 2, z, 0, 0, Math.atan2(dy, dx) - Q], '#5b4636', 4); }
        for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = X(t), yy = y(t) - .15; K.lathe('lampion', [[.035, -.095], [.08, -.065], [.105, 0], [.08, .065], [.035, .095]], [x, yy, z], FA[(i + o) % 5], 12); for (const s of [-1, 1]) K.cyl('plain', .038, .038, .018, [x, yy + s * .098, z], IRON, 9); K.cyl('plain', .005, .005, .05, [x, yy + .13, z], IRON, 4).cyl('plain', .012, .004, .07, [x, yy - .14, z], MUST, 6); for (const q of [-.06, 0, .06]) K.ring('plain', q ? .083 : .106, .003, [x, yy + q, z, Q, 0, 0], shade(FA[(i + o) % 5], .7), TAU, 14); } };
      schnur(-2.28, -.12, 1.55, 3, 0); schnur(.12, 2.28, 1.55, 3, 2); schnur(-2.28, -.12, -1.15, 3, 4); schnur(.12, 2.28, -1.15, 3, 1);
    }),
    4: teil(0, 0, 3, K => {
      // Bilder im rechten Giebel, große Topfpflanze vorn links, Blättergirlande über der Tür
      K.at(4.6, F, 1.2, -Q); rahmen(K, 'forelle', -.42, 3.2, .52, .69, '#b97b48'); rahmen(K, 'boot', .42, 3.2, .52, .69, '#d9a767');
      K.at(-4.27, F, 3.02).lathe('plain', [[0, 0], [.12, 0], [.17, .26], [.185, .28], [.16, .29], [.14, .24], [0, .24]], [0, 0, 0], '#c9694a', 14).cyl('plain', .176, .17, .035, [0, .2, 0], CREAM, 14); blaetter(K, 0, .4, 0, 20, .2, 1.05, GRUEN); for (let i = 0; i < 5; i++) K.cyl('plain', .008, .01, .3, [Math.cos(i * 1.3) * .05, .37, Math.sin(i * 1.3) * .05, Math.sin(i * 1.3) * .3, 0, -Math.cos(i * 1.3) * .3], MOSS, 5);
      K.at(0, F, 3.3, PI); for (let i = 0; i < 27; i++) { const t = i / 26, x = -.88 + t * 1.76; K.soft('plain', [.055, .13, .03], [x, 2.56 - Math.sin(t * PI) * .05 + (i % 2 ? .035 : -.035), .06 + (i % 3) * .012, .2, 0, (i % 2 ? -.8 : 2.2) + jit(.2)], pick(['#7d8446', '#a8a04a', '#c4663a', '#d9ab4a']), .85, 7); if (i % 5 === 2) K.ball('plain', .024, [x, 2.55 - Math.sin(t * PI) * .05, .1], RED, 0); }
    }),
    5: teil(-2.4, 3.1, 0, K => {
      // Meisterzeichen am linken Balken: goldener Fisch, dahinter zwei Banner
      K.at(-2.31, F + 3.62, 0, Q).cyl('wood', .36, .36, .05, [0, 0, .03, Q, 0, 0], '#b97b48', 28).cyl('plain', .3, .3, .02, [0, 0, .06, Q, 0, 0], '#4f7f7c', 28).ring('plain', .33, .018, [0, 0, .06], BRASS, TAU, 28).shape('plain', FISH.map(q => [q[0] * .48, q[1] * .6]), .045, [0, 0, .07], '#efbf4a').ball('plain', .018, [-.16, .02, .12], '#3b2a22', 0).ball('plain', .035, [0, .4, .05], BRASS);
      for (const s of [-1, 1]) K.at(-4.6, F - .42, s * 1.72, Q).cyl('wood', .018, .018, .42, [0, 4.02, .06, 0, 0, Q], '#efd2a6', 7).shape('plain', [[-.16, 0], [.16, 0], [.16, -.72], [0, -.58], [-.16, -.72]], .012, [0, 4.0, .05], s > 0 ? RED : MUST).box('plain', [.32, .035, .016], [0, 3.9, .056], CREAM).shape('plain', FISH.map(q => [q[0] * .22, q[1] * .28]), .012, [0, 3.7, .06], CREAM);
    })
  };

  /* ---------- Zeigen und Bauen ---------- */
  const TEILE = ['kuehl', 'gewuerz', 'werkbank', 'kamin'], OHNE_TEIL = { kuehl: 'ohneKuehl', gewuerz: 'ohneGewuerz', werkbank: 'ohneWerkbank', kamin: 'ohneKamin' };
  const DAUER = .85, baut = [];
  let sicht = new Set(), erst = true;
  // Holzspäne, die beim Bauen fliegen
  const spaene = new THREE.InstancedMesh(C.prep(new THREE.BoxGeometry(.07, .012, .025), '#ffffff'), mat('plain'), 18), flug = []; spaene.visible = false; spaene.frustumCulled = false; haus.add(spaene);
  for (let i = 0; i < 18; i++) spaene.setColorAt(i, new THREE.Color(pick(['#f3dcb0', '#e6c49a', '#d9a767', '#efd2a6'])));
  function aufbauen(o) {
    o.t = 0; o.g.scale.setScalar(.01); if (!baut.includes(o)) baut.push(o); if (flug.length) return; spaene.visible = false; // nur beim ersten Teil, Schmuck kommt danach
    for (let i = 0; i < 18; i++) { const a = rnd() * TAU, v = .7 + rnd() * 1.1, tz = -Math.sign(o.z || 1) * .5, tx = Math.abs(o.x) > 3.9 ? -Math.sign(o.x) * .5 : 0; flug.push([o.x + jit(.3), F + o.y + .35 + rnd() * .5, o.z + tz * .6, Math.cos(a) * v * .6 + tx, 1.2 + rnd() * 1.5, Math.sin(a) * v * .6 + tz, rnd() * 6]); }
  }
  function setze(teile, stufe, sofort) {
    const s = new Set(['bauplan']);
    for (const id of TEILE) s.add(teile.has(id) ? id : OHNE_TEIL[id]);
    offen = teile.has('wand2') ? 'wand2' : teile.has('wand') ? 'wand' : null; s.add(offen || 'ohneWand');
    for (let n = 2; n <= 5; n++) if (stufe >= n) s.add('s' + n);
    const still = sofort || erst; erst = false; if (still) { for (const o of baut) { o.t = 1; o.g.scale.setScalar(1); } baut.length = 0; spaene.visible = false; flug.length = 0; }
    for (const [id, o] of alle) { const an = s.has(id), neu = an && !sicht.has(id); o.g.visible = an; if (neu && !still && !id.startsWith('ohne')) aufbauen(o); }
    sicht = s;
  }
  const alle = [...Object.entries(T), ...Object.entries(schmuck).map(([n, o]) => ['s' + n, o])];
  wand.s4 = kasten(-4.27, 3.02, .2, .2, .9);

  const st = (id, teil, name, x, z, lx, ly, lz, r) => ({ ...station(id, name, x, z, lx, ly, lz), radius: r, teil });
  const stationen = [st('bauplan', null, 'Bauplan', -1.15, 2.42, -1.45, 1.0, 3.2, .9), st('trophaeen', 'wand', 'Trophäenwand', 2.05, -2.0, 2.45, 1.95, -3.35, 1)];

  const M4 = new THREE.Matrix4(), QU = new THREE.Quaternion(), EU = new THREE.Euler(), P1 = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
  let zeit = 0, flugT = 0;
  function update(dt, camera) {
    zeit += dt;
    for (let i = baut.length - 1; i >= 0; i--) { // wächst mit kleinem Überschwung aus dem Boden
      const o = baut[i]; o.t = Math.min(1, o.t + dt / DAUER); const k = o.t - 1, e = 1 + 2.4 * k * k * k + 1.4 * k * k, b = Math.min(1, o.t * 1.6) - 1, br = 1 + 2.2 * b * b * b + 1.2 * b * b;
      if (o.t >= 1) { o.g.scale.setScalar(1); baut.splice(i, 1); } else o.g.scale.set(Math.max(.01, br), Math.max(.01, e), Math.max(.01, br));
    }
    if (flug.length) {
      flugT = spaene.visible ? flugT + dt : 0; spaene.visible = flugT < 1.1;
      if (!spaene.visible) flug.length = 0;
      else { flug.forEach((p, i) => { p[4] -= dt * 6; for (let j = 0; j < 3; j++) p[j] += p[j + 3] * dt; p[1] = Math.max(F + .03, p[1]); QU.setFromEuler(EU.set(p[6] + flugT * 7, p[6] * 2 + flugT * 4, 0)); M4.compose(P1.set(p[0], p[1], p[2]), QU, S1.setScalar(1 - Math.max(0, flugT - .7) * 2.4)); spaene.setMatrixAt(i, M4); }); spaene.instanceMatrix.needsUpdate = true; }
    }
    const d = camera ? P1.setFromMatrixPosition(camera.matrixWorld).distanceTo(haus.position) : 0;
    haus.visible = d < 45; fischG.visible = d < 13; // von weit weg ist durch die Fenster nichts zu erkennen
    if (d > 13) return;
    const L = C.welt.uLampe.value; eigen.lampion.color.setScalar(.86 + .4 * L);
    if (sicht.has('kamin')) { const w = Math.sin(zeit * 9) * .5 + Math.sin(zeit * 14.3) * .3; zungen.forEach((m, i) => m.scale.set(1, 1 + .22 * Math.sin(zeit * (8 + i * 1.7) + i * 2), 1)); schein.material.opacity = (.2 + .16 * L) * (1 + w * .1); }
  }
  return { group, setze, trophaeen, walls: () => [...sicht].flatMap(id => wand[id] || []), update, stationen };
};
