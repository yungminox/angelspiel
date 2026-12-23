/* strandgut.js - Fundstücke, die nach einem Gewitter auf dem Wasser treiben. Klassisches Script, setzt makeStrandgut.
 *
 * makeStrandgut({THREE,C,map,water,hindernisse}) -> {group,setze(liste),update(dt,camera),bei(x,z,r),nimm(id),halten(art),suchePlaetze(anzahl,zufall,nahe),dispose()}
 *   water (buildWater) ist nur für die Platscher da. hindernisse ist freiwillig: [{x,z,r}], etwa plants.colliders,
 *   dann hält suchePlaetze Abstand zu Felsen am Ufer.
 *   setze([{id,art,x,z}])  neue Stücke tauchen auf, fehlende versinken sanft, vorhandene bleiben. Darf oft gerufen werden.
 *   bei(x,z,r)             nächstes Stück {id,art,x,z} mit seiner aktuellen Lage oder null
 *   nimm(id)               Stück hängt am Haken und ist sofort weg. Steht es beim nächsten setze noch in der Liste (Einholen abgebrochen), taucht es wieder auf
 *   halten(art)            {group,update(dt,k),dispose()} für char.catchPoint, so wie makeFish
 *   suchePlaetze(n,zufall,{x,z}) -> [{x,z}], höchstens n Plätze in Wurfweite vom begehbaren Ufer, möglichst nahe bei {x,z}
 * Beim Bauen wird einmal das erreichbare Ufer gesucht, danach ist suchePlaetze schnell.
 * Arten: flasche kiste dose stiefel pfeife loeffel kelle messer lupe monokel */
(function () {
  'use strict';
  const PI = Math.PI, TAU = PI * 2, Q = PI / 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hyp = Math.hypot;
  const CREAM = '#f6e6c2', INK = '#4a3830', DARK = '#3b2d27', BRASS = '#e0ae4a', BRASSH = '#f6d67e', STAHL = '#cdd3cb', RUST = '#c4553a', TEAL = '#4f8d8a', BRETT = '#d9ad78', KRAUT = '#7f9a48';

  /* ---------- Gemeinsames je C: Bild (Pinselfläche, Holz), Material, Linie, Geometrien ---------- */
  const shared = new WeakMap();
  function getKit(THREE, C) {
    let k = shared.get(C); if (k) { k.refs++; return k; }
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'), rnd = C.random(7331);
    g.fillStyle = '#f3ede4'; g.fillRect(0, 0, 256, 256); g.lineCap = 'round'; g.save(); g.beginPath(); g.rect(0, 0, 256, 256); g.clip();
    for (let i = 0; i < 260; i++) { const x = rnd() * 256, y = rnd() * 256, l = 14 + rnd() * 26; g.globalAlpha = .2 + rnd() * .3; g.strokeStyle = ['#ffffff', '#ddd3c8', '#fff6e6', '#e4dacd'][rnd() * 4 | 0]; g.lineWidth = 3 + rnd() * 7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y - l * .5); g.stroke(); }
    g.restore(); g.globalAlpha = 1; g.drawImage(C.S.draw('wood', 256), 256, 0); g.globalAlpha = .5; g.fillStyle = '#f2e0be'; g.fillRect(256, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    // Ein Hauch Eigenfarbe wie bei der Pose, damit man die Stücke auch nachts erkennt
    const mat = C.toon({ map: tex, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: .06 }, { key: 'strandgut' }), linie = C.outline(.0135), nass = new THREE.MeshBasicMaterial({ transparent: true, opacity: .9 }); nass.color = C.welt.farbe('#e6f3ee').value;
    const tropfen = new THREE.SphereGeometry(.011, 6, 5), geos = {};
    k = {
      refs: 1, mat, linie, nass, tropfen,
      geo(art, hand) { const n = art + (hand ? '_hand' : ''); return geos[n] || (geos[n] = baue(THREE, C, art, hand)); },
      free() { if (--k.refs) return; tex.dispose(); mat.dispose(); linie.dispose(); nass.dispose(); tropfen.dispose(); for (const n in geos) geos[n].dispose(); shared.delete(C); }
    };
    shared.set(C, k); return k;
  }

  /* ---------- Bausatz. Lage p = [x,y,z,rx,ry,rz]; lage(p,fn) schachtelt ---------- */
  function builder(THREE, C) {
    const list = [], rnd = C.random(977); let base = new THREE.Matrix4();
    const V2 = p => new THREE.Vector2(p[0], p[1]), V3 = p => C.V(p[0], p[1], p[2]);
    const B = {
      list,
      lage(p, fn) { const alt = base; base = base.clone().multiply(C.mat4(...p)); fn(B); base = alt; return B; },
      add(g, p = [0, 0, 0], c = '#ffffff', holz = 0) {
        const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (holz + .02 + .96 * clamp(u.getX(i), 0, 1)) / 2, .02 + .96 * clamp(u.getY(i), 0, 1));
        list.push(C.prep(g, c, base.clone().multiply(C.mat4(...p)))); return B;
      },
      box(d, p, c, holz) {
        const g = new THREE.BoxGeometry(...d), P = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, m = Math.max(...d), ou = rnd() * .2, ov = rnd() * .5;
        for (let i = 0; i < P.count; i++) { const a = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs), x = a.indexOf(Math.max(...a)), v = [P.getX(i), P.getY(i), P.getZ(i)], s = [0, 1, 2].filter(e => e !== x).sort((e, f) => d[f] - d[e]); u.setXY(i, (v[s[0]] / m + .5) * .8 + ou, v[s[1]] / m * .8 + .25 + ov); }
        return B.add(g, p, c, holz);
      },
      wood(d, p, c = BRETT) { return B.box(d, p, c, 1); },
      cyl(r1, r2, h, p, c, s = 14) { return B.add(new THREE.CylinderGeometry(r1, r2, h, s), p, c); },
      ball(r, p, c, a = 9, b = 6) { return B.add(new THREE.SphereGeometry(r, a, b), p, c); },
      soft(d, p, c, e = .7, s = 14) { const g = new THREE.SphereGeometry(1, s, Math.round(s * .7)), a = g.attributes.position, f = v => Math.sign(v) * Math.pow(Math.abs(v), e); for (let i = 0; i < a.count; i++) a.setXYZ(i, f(a.getX(i)) * d[0] / 2, f(a.getY(i)) * d[1] / 2, f(a.getZ(i)) * d[2] / 2); g.computeVertexNormals(); return B.add(g, p, c); },
      dreh(pts, p, c, s = 18) { return B.add(new THREE.LatheGeometry(pts.map(V2), s), p, c); },
      ring(r, t, p, c, s = 24) { return B.add(new THREE.TorusGeometry(r, t, 7, s), p, c); },
      rohr(pts, r, c, p, n = 14) { return B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V3)), n, r, 7), p, c).ball(r, [...add(p, pts[0])], c, 7, 5).ball(r, [...add(p, pts[pts.length - 1])], c, 7, 5); },
      form(pts, tief, p, c, holz) { return B.add(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(V2)), { depth: tief, bevelEnabled: false }), p, c, holz); }
    };
    const add = (p, q) => p ? [p[0] + q[0], p[1] + q[1], p[2] + q[2]] : q;
    return B;
  }

  /* ---------- Die Stücke selbst: Mitte etwa im Ursprung, Längsachse x, Schauseite +z ---------- */
  const oval = (a, b, n = 16) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU) * a, Math.sin(i / n * TAU) * b]);
  const STUECK = {
    flasche(B) {
      const r = .125, glas = '#5fa583', hell = '#a9cf9f';
      B.lage([0, 0, 0, 0, 0, -Q], () => {
        B.dreh([[0, -.31], [.1, -.31], [r, -.28], [r, -.215]], undefined, glas).dreh([[r, -.215], [r, .07]], undefined, '#f3e7bd'); // Brief schimmert durchs Glas
        B.dreh([[r, .07], [.12, .115], [.055, .21], [.043, .25], [.043, .33]], undefined, hell).dreh([[.043, .32], [.058, .325], [.058, .365], [.043, .37]], undefined, glas).dreh([[.036, .36], [.043, .44], [0, .445]], undefined, '#c98d5a', 12);
        B.dreh([[r + .001, -.1], [r + .005, -.095], [r + .005, -.052], [r + .001, -.047]], undefined, RUST);
      });
      for (const a of [.7, .7 + PI]) B.lage([0, 0, 0, a, 0, 0], () => B.box([.3, .006, .022], [-.09, r + .001, 0], '#fffdf0').box([.05, .006, .022], [.105, r - .012, 0, 0, 0, -.6], '#fffdf0'));
      for (const s of [-1, 1]) B.ball(.036, [-.073, 0, s * (r + .004)], '#a83a2c', 10, 6); // Siegel
    },
    kiste(B) {
      const w = .56, d = .36, holz = '#b0703f';
      for (const y of [-.145, -.05]) B.wood([w, .092, d], [0, y, 0], y < -.1 ? '#a5683b' : holz);
      const deckel = (r, l, x, c, h) => B.add(new THREE_.CylinderGeometry(r, r, l, 12, 1, false, 0, PI), [x, .0, 0, 0, 0, Q], c, h);
      deckel(d / 2, w, 0, '#bd7b47', 1); B.box([w + .02, .026, d + .02], [0, .002, 0], DARK);
      for (const x of [-.2, .2]) { deckel(d / 2 + .013, .055, x, BRASS); B.box([.055, .2, d + .026], [x, -.098, 0], BRASS); for (const s of [-1, 1]) for (const y of [-.15, -.05]) B.ball(.013, [x, y, s * (d / 2 + .014)], BRASSH, 6, 4); }
      for (const s of [-1, 1]) B.ring(.045, .011, [s * (w / 2 + .012), -.07, 0, 0, Q, 0], BRASS, 12);
      B.box([.12, .13, .03], [0, -.02, d / 2 + .01], BRASSH).ball(.02, [0, -.005, d / 2 + .02], DARK, 8, 6).box([.014, .045, .01], [0, -.03, d / 2 + .026], DARK);
    },
    dose(B) {
      const wurm = '#ec8d86';
      B.cyl(.17, .17, .3, [0, -.02, 0], STAHL, 20).cyl(.1745, .1745, .19, [0, -.03, 0], TEAL, 20); for (const y of [-.165, -.135, .075, .125]) B.ring(.171, .011, [0, y, 0, Q, 0, 0], '#e8e8dc', 20);
      B.cyl(.158, .158, .006, [0, .131, 0], DARK, 16);
      for (const s of [0, PI]) B.lage([0, -.03, 0, 0, s, 0], () => { B.form(oval(.105, .08), .012, [0, 0, .163], CREAM); B.rohr([[-.065, -.022, 0], [-.03, .03, 0], [.005, -.02, 0], [.04, .024, 0], [.07, .01, 0]], .014, wurm, [0, 0, .18], 12); });
      B.lage([-.15, .15, 0, 0, 0, 1.0], () => B.cyl(.168, .168, .016, [.165, 0, 0], STAHL, 18).ring(.15, .009, [.165, .008, 0, Q, 0, 0], '#e8e8dc', 18)); // Deckel
      B.rohr([[.02, .08, .02], [.05, .2, .03], [.11, .25, .02], [.16, .21, .01], [.21, .235, .02]], .026, wurm).rohr([[-.04, .08, .07], [-.03, .17, .1], [.02, .2, .13]], .022, '#dc7a78', undefined, 8);
      for (const s of [-1, 1]) B.ball(.009, [.214, .25, .02 + s * .016], INK, 6, 4);
    },
    stiefel(B) {
      const L = '#a9653c', L2 = '#c07c4a';
      B.soft([.5, .055, .22], [.02, -.17, 0], DARK, .55).box([.13, .06, .18], [-.15, -.19, 0], DARK);
      B.soft([.46, .2, .2], [.02, -.085, 0], L, .72).soft([.2, .15, .205], [.17, -.09, 0], L2, .7);
      B.dreh([[.105, -.1], [.103, .02], [.112, .14], [.122, .235]], [-.12, 0, 0], L).ring(.12, .02, [-.12, .235, 0, Q, 0, 0], CREAM, 18).cyl(.112, .112, .006, [-.12, .222, 0], DARK, 14);
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) B.box([.014, .016, .1], [-.0 + (i < 2 ? .035 - i * .025 : -.012), -.0 + i * .058, 0, s * .5, 0, 0], CREAM);
      for (const s of [-1, 1]) { B.box([.09, .085, .012], [-.13, .06, s * .103, 0, 0, .2], '#d9a03f'); for (const x of [-1, 1]) B.box([.01, .035, .01], [-.13 + x * .036, .06, s * .111, 0, 0, .2], INK); }
      B.rohr([[-.24, .19, 0], [-.27, .25, 0], [-.245, .29, 0], [-.225, .24, 0]], .012, CREAM, undefined, 8);
    },
    pfeife(B) {
      B.dreh([[0, -.115], [.05, -.108], [.083, -.06], [.09, .01], [.082, .1], [.062, .104], [.056, .06]], [.17, 0, 0], '#a04a2c').cyl(.058, .058, .006, [.17, .068, 0], DARK).ring(.075, .012, [.17, .1, 0, Q, 0, 0], BRASS, 16);
      B.rohr([[.13, -.075, 0], [.03, -.07, 0], [-.07, -.03, 0], [-.13, .005, 0]], .032, '#a04a2c').rohr([[-.12, 0, 0], [-.2, .055, 0], [-.27, .085, 0], [-.33, .09, 0]], .021, DARK).lage([-.125, .003, 0, 0, 0, -.55], () => B.cyl(.038, .038, .035, [0, 0, 0, 0, 0, Q], BRASS, 12));
      for (const s of [-1, 1]) B.lage([.17, -.005, s * .085], () => B.box([.012, .08, .016], [0, 0, 0], CREAM).box([.045, .012, .016], [0, .022, 0], CREAM).ring(.013, .005, [0, .05, 0], CREAM, 8).add(new THREE_.TorusGeometry(.036, .007, 5, 9, PI), [0, -.006, 0, 0, 0, PI], CREAM)); // Anker
    },
    loeffel(B) {
      B.rohr([[-.33, 0, 0], [-.1, .004, 0], [.14, 0, 0]], .0235, '#d99f5f').soft([.27, .185, .05], [.21, 0, 0], '#e3ae6c', .95);
      for (const s of [-1, 1]) B.form(oval(.095, .06), .008, [.215, 0, s * .025 - .004], '#a86c3c').box([.02, .008, .01], [.18, .02, s * .031], '#c68b52');
      B.lage([.05, 0, 0], () => { B.cyl(.031, .031, .035, [0, 0, 0, 0, 0, Q], RUST, 10); for (const s of [-1, 1]) B.form([[0, 0], [s * .075, .05], [s * .075, -.035]], .014, [0, .0, .03, 0, 0, s * .2], RUST).form([[0, 0], [s * .06, -.1], [s * .02, -.105]], .01, [0, 0, .028], '#a83a2c'); B.ball(.018, [0, 0, .04], '#a83a2c', 7, 5); });
    },
    kelle(B) {
      const kugel = (r, c) => B.add(new THREE_.SphereGeometry(r, 16, 7, 0, TAU, Q, Q), [.19, .02, 0], c); kugel(.125, STAHL); kugel(.112, '#8d9894'); B.ring(.12, .012, [.19, .02, 0, Q, 0, 0], '#eceee4', 20);
      B.rohr([[.075, .02, 0], [.03, .05, 0], [-.05, .08, 0]], .019, STAHL).rohr([[-.05, .08, 0], [-.15, .115, 0], [-.25, .15, 0]], .031, '#b5432f').rohr([[-.25, .15, 0], [-.31, .175, 0], [-.35, .15, 0], [-.335, .11, 0], [-.3, .11, 0]], .015, STAHL);
      for (const [x, y] of [[-.05, .08], [-.255, .152]]) B.lage([x, y, 0, 0, 0, -.34], () => B.cyl(.036, .036, .022, [0, 0, 0, 0, 0, Q], BRASS, 10));
    },
    messer(B) { // Gewürzdose
      B.cyl(.15, .15, .22, [0, -.05, 0, 0, PI / 8, 0], '#d98a2f', 8); for (const y of [-.15, .05]) B.cyl(.158, .158, .028, [0, y, 0, 0, PI / 8, 0], BRASSH, 8);
      B.cyl(.154, .154, .022, [0, .012, 0, 0, PI / 8, 0], TEAL, 8).dreh([[.15, .065], [.148, .1], [.115, .145], [.05, .172], [0, .176]], [0, 0, 0, 0, PI / 8, 0], TEAL, 8).ball(.032, [0, .198, 0], BRASSH, 9, 7);
      for (let i = 0; i < 8; i++) B.lage([0, 0, 0, 0, i * PI / 4, 0], () => B.ball(.014, [0, .118, .125], CREAM, 6, 4));
      for (let i = 0; i < 4; i++) B.lage([0, -.063, 0, 0, i * Q, 0], () => { B.box([.095, .11, .01], [0, 0, .14], CREAM).rohr([[-.022, -.034, 0], [.014, -.014, 0], [.016, .02, 0]], .014, RUST, [0, 0, .15], 6).box([.012, .022, .012], [.012, .038, .15, 0, 0, .4], '#5f7f3a'); });
    },
    lupe(B) {
      B.lage([.13, 0, 0], () => {
        B.ring(.165, .025, undefined, BRASS, 26).cyl(.157, .157, .012, [0, 0, 0, Q, 0, 0], '#cdeaea', 24);
        for (const s of [-1, 1]) B.box([.15, .03, .005], [-.03, .045, s * .009, 0, 0, .8], '#fffef6').box([.09, .014, .005], [.022, .012, s * .009, 0, 0, .8], '#fffef6');
        B.cyl(.028, .034, .06, [-.21, 0, 0, 0, 0, -Q], BRASSH, 12); B.lage([-.235, 0, 0, 0, 0, Q], () => B.dreh([[.026, 0], [.031, .03], [.026, .06], [.038, .13], [.04, .2], [.03, .235], [0, .245]], undefined, '#8a4a34', 14)).ring(.036, .008, [-.43, 0, 0, 0, Q, 0], BRASS, 12);
      });
    },
    monokel(B) {
      B.lage([.08, 0, 0], () => {
        B.ring(.14, .023, undefined, BRASSH, 26).cyl(.133, .133, .012, [0, 0, 0, Q, 0, 0], '#d6edf0', 24).box([.1, .02, .045], [0, .145, 0], BRASS).box([.1, .02, .045], [0, -.145, 0], BRASS).ring(.022, .008, [-.17, -.02, 0], BRASS, 10);
        for (const s of [-1, 1]) B.box([.12, .026, .005], [-.025, .038, s * .009, 0, 0, .8], '#fffef6').box([.07, .013, .005], [.02, .01, s * .009, 0, 0, .8], '#fffef6');
      });
    }
  };
  let THREE_ = null; // für die wenigen Sonderformen oben
  const kette = (B, pts, n) => { const c = new THREE_.CatmullRomCurve3(pts.map(p => new THREE_.Vector3(...p))); for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n); B.ball(.0135, [p.x, p.y, p.z], i % 2 ? BRASS : BRASSH, 6, 4); } B.ball(.026, pts[pts.length - 1], '#6d4b86', 8, 6); };

  // Unterlagen der Kundenstücke, Wasserlinie bei y = 0
  function brett(B) {
    for (const s of [-1, 1]) B.wood([s < 0 ? .72 : .68, .055, .175], [s * .012, .025, s * .092], s < 0 ? BRETT : '#cf9f69');
    for (const x of [-.23, .23]) B.wood([.075, .03, .39], [x, .062, 0], '#b98754');
    for (const x of [-.23, .23]) for (const s of [-1, 1]) B.ball(.014, [x, .08, s * .1], DARK, 6, 4);
  }
  function schale(B, c, band) {
    B.dreh([[0, -.13], [.13, -.125], [.21, -.06], [.255, .06], [.262, .085], [.243, .088], [.232, .06], [.19, -.03], [.1, -.06], [0, -.062]], undefined, c, 22).dreh([[.2465, .034], [.2615, .068]], undefined, band, 22);
  }
  // Wie jedes Stück schwimmt; bei allen liegt die Wasserlinie auf y = 0
  const SCHWIMM = {
    flasche(B) { B.lage([-.03, .03, 0, 0, 0, .42], () => STUECK.flasche(B)); },
    kiste(B) { B.lage([0, .055, 0, .1, 0, .13], () => { STUECK.kiste(B); B.rohr([[-.2, .19, .06], [-.27, .13, .14], [-.25, .0, .2], [-.28, -.1, .22]], .017, KRAUT).rohr([[-.23, .185, 0], [-.31, .1, .03], [-.32, -.05, .06]], .014, '#94a94f'); }); },
    dose(B) { B.lage([0, .06, 0, .2, 0, -.2], () => STUECK.dose(B)); },
    stiefel(B) { B.lage([0, .115, 0, .22, 0, .3], () => { STUECK.stiefel(B); B.rohr([[.1, .02, -.04], [.14, .03, .06], [.13, -.06, .125], [.16, -.18, .13]], .016, KRAUT); }); },
    pfeife(B) { brett(B); B.lage([0, .2, 0, 0, 0, 0, 1.15, 1.15, 1.15], () => STUECK.pfeife(B)); },
    loeffel(B) { schale(B, '#f1e3c4', '#4f7fa0'); B.lage([.06, .2, 0, -.12, 0, .82], () => STUECK.loeffel(B)); B.soft([.3, .06, .24], [-.02, -.02, 0], '#e8c98f', .9); },
    kelle(B) { brett(B); B.lage([.02, .165, 0, 0, 0, -.12, 1.12, 1.12, 1.12], () => STUECK.kelle(B)); },
    messer(B) { brett(B); B.lage([0, .235, 0, 0, .3, .04, 1.12, 1.12, 1.12], () => STUECK.messer(B)); },
    lupe(B) { brett(B); B.lage([.03, .325, 0, -.14, 0, .82], () => STUECK.lupe(B)); B.cyl(.05, .06, .2, [.115, .15, -.03], '#c98d5a', 10); },
    monokel(B) { schale(B, '#8a5a3a', BRASS); B.soft([.4, .13, .4], [0, .035, 0], '#7f5a9c', .8); B.lage([-.07, .235, .0, -.16, 0, .12], () => STUECK.monokel(B)); kette(B, [[-.155, .205, .01], [-.2, .12, .05], [-.13, .11, .17], [.03, .105, .2], [.15, .11, .2], [.235, .06, .165]], 17); }
  };
  const ARTEN = Object.keys(STUECK), HAND = { flasche: .5, kiste: .4, dose: .36, stiefel: .42, pfeife: .46, loeffel: .5, kelle: .5, messer: .3, lupe: .48, monokel: .36 };
  // Halbe Maße der Wasserlinie: Schaumrand und Ringe beginnen dort
  const RAND = { flasche: [.24, .13], kiste: [.29, .2], dose: [.19, .18], stiefel: [.24, .12], pfeife: [.37, .2], kelle: [.37, .2], messer: [.37, .2], lupe: [.37, .2], loeffel: [.24, .24], monokel: [.24, .24] };
  function baue(THREE, C, art, hand) {
    THREE_ = THREE; const B = builder(THREE, C); (hand ? STUECK : SCHWIMM)[art](B);
    if (hand && art === 'monokel') kette(B, [[-.09, -.03, 0], [-.13, -.1, .02], [-.2, -.09, .02], [-.27, -.0, .01]], 9);
    const g = C.merge(B.list);
    if (hand) { // Mitte in den Ursprung, größte Kante auf Handmaß, Schauseite nach +x wie beim Fisch
      g.computeBoundingBox(); const m = g.boundingBox.getCenter(C.V(0, 0, 0)), d = g.boundingBox.getSize(C.V(0, 0, 0)), s = HAND[art] / Math.max(d.x, d.y, d.z);
      g.applyMatrix4(new THREE.Matrix4().makeTranslation(-m.x, -m.y, -m.z)); g.scale(s, s, s); g.rotateY(Q);
      const h = g.attributes.hull.array; for (let i = 0; i < h.length; i += 3) { const x = h[i]; h[i] = h[i + 2]; h[i + 2] = -x; }
      g.computeBoundingBox();
    }
    g.computeBoundingSphere(); return g;
  }

  /* ---------- Erreichbares Ufer und mögliche Plätze, einmal beim Bauen ---------- */
  function erkunde(map, hindernisse) {
    const N = 214, H = 107, id = (i, j) => j * N + i, land = new Uint8Array(N * N), w = new Float32Array(N * N), X = i => i - H + .5;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) w[id(i, j)] = map.water(X(i), X(j));
    // Stege und Brücken als Strecken [ax,az,bx,bz,halbe Breite]
    const decks = [...(map.piers || []).map(p => [p.x, p.z, p.x + Math.sin(p.rot) * p.len, p.z + Math.cos(p.rot) * p.len, 1.2]), ...(map.bridges || []).map(b => { const s = Math.sin(b.rot) * b.len / 2, c = Math.cos(b.rot) * b.len / 2; return [b.x - s, b.z - c, b.x + s, b.z + c, 1.3]; })];
    const strecke = (x, z, d) => { const vx = d[2] - d[0], vz = d[3] - d[1], t = clamp(((x - d[0]) * vx + (z - d[1]) * vz) / (vx * vx + vz * vz), 0, 1); return hyp(x - d[0] - vx * t, z - d[1] - vz * t) - d[4]; };
    const deck = (x, z) => decks.reduce((m, d) => Math.min(m, strecke(x, z, d)), 1e9);
    const boote = (map.piers || []).map(p => { const s = Math.sin(p.rot), c = Math.cos(p.rot); return [p.x + 2.5 * c + s * p.len * .62, p.z - 2.5 * s + c * p.len * .62]; }); // Ruderboot am Steg
    // Von der Hütte aus loslaufen: trocken und flach genug, durch flaches Wasser waten, über Brücken
    const cab = map.cabin, start = [cab.x + Math.sin(cab.rot) * 8, cab.z + Math.cos(cab.rot) * 8], offen = [id(Math.floor(start[0] + H), Math.floor(start[1] + H))], gesehen = new Uint8Array(N * N); gesehen[offen[0]] = 1;
    while (offen.length) {
      const k = offen.pop(), i = k % N, j = (k - i) / N; land[k] = 1;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const p = i + a, q = j + b, n = id(p, q); if (p < 1 || q < 1 || p > N - 2 || q > N - 2 || gesehen[n]) continue; gesehen[n] = 1; const x = X(p), z = X(q);
        if (deck(x, z) < 0 || ((w[n] >= 0 || (w[n] > -2 && map.level(x, z) - map.height(x, z) < .5)) && map.slopeOk(x, z))) offen.push(n);
      }
    }
    const kanten = new Map(), kk = (x, z) => Math.floor(x / 9) * 1000 + Math.floor(z / 9), insel = (map.spots || []).find(s => s.name === 'Kieferninsel');
    let ufer = 0;
    for (let k = 0; k < N * N; k++) if (land[k] && w[k] >= 0 && w[k] < 1.5) {
      const x = X(k % N), z = X((k - k % N) / N); if (!map.slopeOk(x, z) || (insel && hyp(x - insel.x, z - insel.z) < 10)) continue;
      const g = kk(x, z); if (!kanten.has(g)) kanten.set(g, []); kanten.get(g).push([x, z]); ufer++;
    }
    const arme = new Set((map.arms || []).map(a => a.id)), fels = (hindernisse || []).filter(f => map.water(f.x, f.z) < 1.5);
    // Alle Bedingungen an einen Platz; frei(...) prüft auch den Umkreis, in dem das Stück treibt
    function frei(x, z, r, rand) {
      if (map.water(x, z) > rand) return false;
      for (let i = 0; i < 8; i++) { const a = i * PI / 4, u = x + Math.sin(a) * r, v = z + Math.cos(a) * r, q = map.zone(u, v); if (!q || q.depth < .4) return false; }
      return deck(x, z) > r + .45 && boote.every(b => hyp(x - b[0], z - b[1]) > 2.4 + r);
    }
    function gut(x, z) {
      const q = map.zone(x, z); if (!q || q.depth < .45 || q.id === 'insel') return false;
      const arm = arme.has(q.id); if (!frei(x, z, .6, arm ? -1.7 : -3.1)) return false;
      const y = map.level(x, z); if (Math.abs(map.level(x, z + 1.5) - y) > .07 || Math.abs(map.level(x, z - 1.5) - y) > .07) return false;
      if ((map.falls || []).some(f => Math.abs(x - f.x) < f.halfWidth + 4 && z - f.z > -4 && z - f.z < 12)) return false; // nicht unter dem Wasserfall
      if (fels.some(f => hyp(x - f.x, z - f.z) < f.r + 1)) return false;
      let nah = 1e9, wurf = false; const gx = Math.floor(x / 9), gz = Math.floor(z / 9);
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const e of kanten.get((gx + a) * 1000 + gz + b) || []) { const d = hyp(e[0] - x, e[1] - z); if (d < nah) nah = d; if (d > 3.2 && d < 8.8) wurf = true; }
      return wurf && nah < 8.8 && (arm || nah > 3.05); // die Arme sind schmal, dort zählt der Wurf vom anderen Ufer oder schräg
    }
    const plaetze = [];
    for (let k = 0; k < N * N; k++) if (w[k] < -1.6 && w[k] > -10) { const x = X(k % N), z = X((k - k % N) / N); if (gut(x, z)) plaetze.push([x, z]); }
    return { plaetze, gut, frei, ufer };
  }

  window.makeStrandgut = function ({ THREE, C, map, water, hindernisse }) {
    const kit = getKit(THREE, C), W = C.welt, col = C.S.colors, group = new THREE.Group(); group.name = 'strandgut';
    const MAX = 12, stuecke = new Map(), geht = [], ort = erkunde(map, hindernisse); let T = 0;

    /* ---------- Ringe und Glitzern: je ein Instanznetz für alle Stücke ---------- */
    const attr = (g, n, zahl) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(zahl * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    const flaeche = (zahl, namen) => { const p = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.index = p.index; g.setAttribute('position', p.attributes.position); g.instanceCount = 0; return [g, ...namen.map(n => attr(g, n, zahl))]; };
    const uT = { value: 0 }, [rg, rA, rB] = flaeche(MAX, ['iA', 'iB']);
    const ringe = new THREE.Mesh(rg, new THREE.ShaderMaterial({ // iA Ort und Drehung, iB halbe Maße, Stärke, Versatz
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uT, cF: W.farbe(col.foam), cD: W.farbe(col.waterDeep) },
      vertexShader: `attribute vec4 iA,iB;varying vec2 p;varying vec4 b;
       void main(){b=iB;p=position.xy*1.25;float s=sin(iA.w),c=cos(iA.w);vec3 w=iA.xyz+vec3(p.x*c+p.y*s,0.,-p.x*s+p.y*c);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `uniform float uT;uniform vec3 cF,cD;varying vec2 p;varying vec4 b;
       void main(){float an=atan(p.y,p.x),r=length(p),fw=max(fwidth(r),.0005);
        // Abstand zur Wasserlinie (Ellipse), nach außen immer runder
        vec2 h=b.xy;float e=h.x*h.y/max(length(vec2(h.y*p.x,h.x*p.y)/max(r,.001)),.001),d=r-e+.012*sin(an*5.+uT)+.008*sin(an*9.-uT*1.7),a=0.,s=0.;
        for(int i=0;i<3;i++){float f=fract(uT*.27+b.w+float(i)/3.),R=mix(.02,.62,f),w=max(mix(.024,.011,f),fw*.8),k=(1.-f)*smoothstep(0.,.1,f)*smoothstep(-.8,-.25,sin(an*3.+float(i)*2.1+uT*.4));
         a=max(a,smoothstep(w*1.5,w*.6,abs(d-R))*k);s=max(s,smoothstep(w*2.6,w,abs(d-R-w*1.9))*k);}
        a=max(a,smoothstep(.045,.02,abs(d-.012))*smoothstep(-.9,-.3,sin(an*4.+uT*.7+b.w*9.))*.85);
        s=max(s*.5,smoothstep(.2,-.02,d)*.42);a*=b.z;s*=b.z;
        float o=max(a,s);if(o<.01)discard;gl_FragColor=vec4(mix(cD,cF,a/max(a+s*.6,.001)),min(o,1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
       }`
    })); ringe.name = 'strandgut_ringe'; ringe.renderOrder = 4; ringe.frustumCulled = false; group.add(ringe);
    const [gg, gA, gB] = flaeche(MAX * 2, ['iA', 'iB']);
    const glitzer = new THREE.Mesh(gg, new THREE.ShaderMaterial({ // iA Mitte und Versatz, iB Streuung, Höhe, Stärke
      transparent: true, depthWrite: false, uniforms: { uT, cH: W.farbe('#fff6d2') },
      vertexShader: `attribute vec4 iA,iB;uniform float uT;varying vec2 u;varying float k;
       float h(float n){return fract(sin(n*12.9898)*43758.5453);}
       void main(){float t=uT/4.6+iA.w,n=floor(t)+iA.w*37.,f=fract(t)*4.6/.95;k=f<1.?sin(f*3.14159)*iB.z:0.;u=position.xy;
        if(k<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 w=iA.xyz+vec3((h(n)-.5)*iB.x,(.35+.65*h(n+3.))*iB.y,(h(n+7.)-.5)*iB.x);vec4 mv=viewMatrix*vec4(w,1.);
        mv.xyz*=1.-.35/max(length(mv.xyz),1.);float g=.12*(.55+.45*k)*clamp(length(mv.xyz)/6.,1.,2.6);mv.xy+=position.xy*g;gl_Position=projectionMatrix*mv;}`,
      // nachts bleibt ein matter Mondschimmer, kein Leuchten
      fragmentShader: `uniform vec3 cH;varying vec2 u;varying float k;
       void main(){vec2 q=abs(u);float a=smoothstep(.16,.02,q.x*q.y*14.+max(q.x,q.y)*.16)+smoothstep(.3,.08,length(u)),o=min(a,1.)*k;if(o<.02)discard;
        gl_FragColor=vec4(max(cH,vec3(.42,.47,.5)),o*.95);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
       }`
    })); glitzer.name = 'strandgut_glitzer'; glitzer.renderOrder = 7; glitzer.frustumCulled = false; group.add(glitzer);

    /* ---------- Stücke ---------- */
    const platsch = (x, z, s) => { if (water && water.splash) water.splash(x, z, s); };
    function neu(e) {
      const g = new THREE.Group(), geo = kit.geo(e.art), m = new THREE.Mesh(geo, kit.mat), l = new THREE.Mesh(geo, kit.linie); m.receiveShadow = true; g.add(m, l); g.visible = false; g.name = 'strandgut_' + e.art; group.add(g);
      let r = .6; while (r > .05 && !ort.frei(e.x, e.z, r, -.8)) r -= .1; // an engen Stellen treibt es weniger
      const f = map.flow ? map.flow(e.x, e.z)[2] : 0, p = e.id * 2.399963 % TAU, s = { id: e.id, art: e.art, x0: e.x, z0: e.z, x: e.x, z: e.z, g, m, r: Math.max(0, r), p, dreh: (e.id % 2 ? 1 : -1) * (.1 + .05 * (e.id % 3)), unruhe: 1 + clamp(f, 0, 1) * .8, t: 0, ab: -1, da: false, hoch: geo.boundingSphere.center.y + geo.boundingSphere.radius };
      lage(s); return s;
    }
    function lage(s) { const a = T * .13 + s.p, b = T * .083 + s.p * 1.7; s.x = s.x0 + s.r * (.62 * Math.sin(a) + .3 * Math.sin(b * 2.3)); s.z = s.z0 + s.r * (.62 * Math.cos(b) * .9 + .3 * Math.sin(a * 1.9 + 1)) * .95; }
    function setze(liste) {
      const soll = new Map(); for (const e of liste || []) if (e && STUECK[e.art] && soll.size < MAX / 2) soll.set(e.id, e);
      for (const [id, s] of stuecke) { const e = soll.get(id); if (!e || e.art !== s.art || hyp(e.x - s.x0, e.z - s.z0) > .01) { stuecke.delete(id); s.ab = 0; geht.push(s); } }
      for (const [id, e] of soll) if (!stuecke.has(id)) stuecke.set(id, neu(e));
      while (geht.length + stuecke.size > MAX) geht.shift().g.removeFromParent();
    }
    function nimm(id) { const s = stuecke.get(id); if (!s) return; stuecke.delete(id); s.g.removeFromParent(); }
    function bei(x, z, r) {
      let b = null, bd = r; for (const s of stuecke.values()) { const d = hyp(s.x - x, s.z - z); if (d <= bd) { bd = d; b = s; } }
      return b && { id: b.id, art: b.art, x: b.x, z: b.z };
    }
    let nr = 0;
    function zeige(s, dt, cam) {
      s.t += dt; if (s.ab >= 0) s.ab += dt; lage(s);
      const fern = cam ? hyp(cam.position.x - s.x, cam.position.z - s.z) : 0, y = map.level(s.x, s.z) - .04, t = s.t - .2, auf = t <= 0 ? 0 : 1 - Math.exp(-5 * t) * Math.cos(t * 7), k = s.ab < 0 ? 1 : 1 - ss(0, 1.1, s.ab), wind = Math.min(W.uWind.value, 3), u = s.unruhe * (.8 + .2 * wind);
      if (t > 0 && !s.da) { s.da = true; if (fern < 60) platsch(s.x, s.z, .45); }
      s.g.visible = t > 0 && fern < 95; if (!s.g.visible) return;
      const q = s.p + T;
      s.g.position.set(s.x, y + (auf - 1) * .55 - (1 - k) * .6 + (Math.sin(q * 1.5) * .016 + Math.sin(q * 2.7 + 1) * .008) * u, s.z);
      s.g.rotation.set((Math.sin(q * 1.2) * .055 + Math.sin(q * 2.1) * .025) * u, s.p * 3 + T * s.dreh, (Math.cos(q * .97) * .06 + Math.sin(q * 2.4 + 2) * .02) * u); s.g.scale.setScalar(.35 + .65 * Math.min(clamp(t * 4, 0, 1), k));
      const sicht = clamp(auf, 0, 1) * k, R = RAND[s.art], a = nr * 4, st = sicht * (1 - ss(32, 50, fern)); if (st < .01) return;
      rA.array.set([s.x, y + .014, s.z, s.g.rotation.y], a); rB.array.set([R[0], R[1], st, s.p % 1], a);
      for (let i = 0; i < 2; i++) { gA.array.set([s.x, y, s.z, (s.p * 1.31 + i * .53) % 1], a * 2 + i * 4); gB.array.set([.5, Math.min(.6, s.hoch * .9), st, 0], a * 2 + i * 4); }
      nr++;
    }
    function update(dt, camera) {
      dt = clamp(dt || 0, 0, .1); T += dt; uT.value = T % 4600; nr = 0;
      for (const s of stuecke.values()) zeige(s, dt, camera);
      for (let i = geht.length; i--;) { const s = geht[i]; zeige(s, dt, camera); if (s.ab > 1.1) { s.g.removeFromParent(); geht.splice(i, 1); } }
      rg.instanceCount = nr; gg.instanceCount = nr * 2; ringe.visible = glitzer.visible = nr > 0;
      if (nr) for (const a of [rA, rB, gA, gB]) a.needsUpdate = true;
    }

    /* ---------- In der Hand: wie der Fisch an char.catchPoint, tropft kurz ab ---------- */
    function halten(art) {
      if (!STUECK[art]) art = 'stiefel';
      const g = new THREE.Group(), innen = new THREE.Group(), geo = kit.geo(art, true), N = 9, b = geo.boundingBox, m = new THREE.Mesh(geo, kit.mat), l = new THREE.Mesh(geo, kit.linie), tr = new THREE.InstancedMesh(kit.tropfen, kit.nass, N), M = new THREE.Matrix4(); let t = 0;
      g.name = 'strandgut_hand'; innen.add(m, l); innen.position.y = -b.min.y * .55 - .02; g.add(innen, tr); tr.frustumCulled = false;
      function tropfe() {
        let an = false;
        for (let i = 0; i < N; i++) {
          const u = t - i * .13, n = Math.floor(u / .62), f = u - n * .62, ok = u > 0 && n < 4 && (i + n * 2) % 5 >= n, h = (i * .618 + n * .37) % 1, s = ok ? Math.min(1, f * 9) * (1 - ss(.5, .62, f)) : 0; if (ok) an = true;
          const w = Math.max(0, f - .12), y = innen.position.y + b.min.y * .75 - 4.9 * w * w; M.makeScale(s + 1e-5, (s + 1e-5) * (1.2 + w * 3), s + 1e-5).setPosition(0, y, b.min.z * .8 + (b.max.z - b.min.z) * .8 * h); tr.setMatrixAt(i, M);
        }
        tr.instanceMatrix.needsUpdate = true; tr.visible = an;
      }
      tropfe();
      return {
        group: g,
        update(dt, k = Math.max(.15, 1 - t * .4)) { t += clamp(dt || 0, 0, .1); innen.rotation.set(Math.sin(t * 2.6) * .05 * k, Math.sin(t * 1.7) * .14 * k, Math.sin(t * 2.1 + 1) * .04 * k); if (t < 5) tropfe(); },
        dispose() { g.removeFromParent(); tr.dispose(); }
      };
    }

    /* ---------- Plätze ---------- */
    function suchePlaetze(anzahl, zufall = Math.random, nahe) {
      const aus = [], P = ort.plaetze, da = [...stuecke.values()].map(s => ({ x: s.x0, z: s.z0 })); if (!P.length || !(anzahl > 0)) return aus;
      const nimmt = (x, z) => aus.every(q => hyp(q.x - x, q.z - z) >= 6) && da.every(q => hyp(q.x - x, q.z - z) >= 6);
      const mische = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.min(i, Math.floor(zufall() * (i + 1))), v = a[i]; a[i] = a[j]; a[j] = v; } return a; };
      const nah = [], fern = []; for (const p of P) (nahe && hyp(p[0] - nahe.x, p[1] - nahe.z) > 45 ? fern : nah).push(p);
      const entf = p => hyp(p[0] - nahe.x, p[1] - nahe.z); mische(nah); if (nahe) fern.sort((a, b) => entf(a) - entf(b));
      for (const p of [...nah, ...fern]) {
        if (aus.length >= anzahl) break; if (!nimmt(p[0], p[1])) continue;
        const x = p[0] + (zufall() - .5) * .8, z = p[1] + (zufall() - .5) * .8, ok = nimmt(x, z) && (!nahe || entf(p) > 45 || entf([x, z]) <= 45) && ort.gut(x, z); // etwas neben das Raster, wenn es dort auch passt
        aus.push(ok ? { x, z } : { x: p[0], z: p[1] });
      }
      return aus;
    }

    function dispose() { group.removeFromParent(); for (const o of [ringe, glitzer]) { o.geometry.dispose(); o.material.dispose(); } kit.free(); }
    return { group, setze, update, bei, nimm, halten, suchePlaetze, dispose, arten: ARTEN, plaetze: ort.plaetze };
  };
})();
