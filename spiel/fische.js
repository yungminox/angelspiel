/* fische.js - Fische, Angelschnur mit Pose und Fischschatten. Klassisches Script, setzt FISCH_FARBEN, PROMIS, makeFish, makeTackle, makeFishShadow.
 *
 * makeFish({THREE,C,art,cm,shiny,promi}) -> {group, update(dt, wriggle 0..1), dispose(), mouth}
 *   Mitte im Ursprung, Kopf nach -z, Rücken +y, Länge cm/100 m. mouth: Object3D am Maul (für die Schnur).
 *   promi: Kennung einer Talberühmtheit aus PROMIS, bestimmt dann auch die Art. Mit shiny kommen nur die Funkelsterne dazu.
 * PROMIS[id] = {art, farben: [Rücken, Seite, Bauch, Akzent, zweiter Akzent], flossen: [Ansatz, Spitze]}
 * makeTackle({THREE,C}) -> {group, setLine(from, to, slack 0..1), bobber, setBobber(state, t), update(dt), show(bool), top}
 *   group unverschoben in die Szene hängen, from/to sind Weltpunkte. bobber.position setzt der Aufrufer auf Wasserhöhe.
 *   state: 'fly' | 'float' | 'nibble' | 'bite' | 'fight'. t: Sekunden seit Beginn des Zustands, ohne t zählt update selbst.
 *   top: Object3D an der Antennenspitze, falls die Schnur dort enden soll.
 * makeFishShadow({THREE,C}) -> {group, update(dt), setOpacity(0..1), setPromi(bool), dispose()}
 *   group auf Wasserhöhe setzen, group.scale.setScalar(Länge in m), Kopf nach -z.
 * Geometrien und Texturen werden je Art einmal gebaut und geteilt, dispose() gibt nur die eigenen Materialien frei. */
(function () {
  'use strict';
  const PI = Math.PI, TAU = PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const sst = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

  /* [Rücken, Seite, Bauch, Akzent] */
  window.FISCH_FARBEN = {
    regenbogen: { normal: ['#66793f', '#b7bf98', '#f3e4c6', '#e2566a'], shiny: ['#0b8fa3', '#2bd9cb', '#d2fff0', '#ff2b9d'] },
    cutthroat: { normal: ['#94692c', '#d3a24b', '#f4dca2', '#d2301c'], shiny: ['#f29a12', '#ffd02e', '#fff2ae', '#8a2fe6'] },
    bachsaibling: { normal: ['#34452c', '#5d6b41', '#e6782a', '#dc3328'], shiny: ['#10154a', '#26318f', '#6a4fd0', '#8ffcff'] },
    aesche: { normal: ['#56618c', '#aaa3c8', '#e2e2e8', '#8c4aa6'], shiny: ['#ff5fae', '#ff9dcf', '#fff1f7', '#38e6b0'] },
    koenigslachs: { normal: ['#2f4442', '#8d9184', '#e9e2d2', '#a0664c'], shiny: ['#241216', '#43191a', '#ff6a14', '#ffc928'] },
    silberlachs: { normal: ['#1d4b57', '#bccbd2', '#f8f8f2', '#5b94a6'], shiny: ['#4a1fae', '#2fe39c', '#efffd2', '#c04dff'] },
    rotlachs: { normal: ['#a51f1c', '#dc3a26', '#ec7a5a', '#567a3e'], shiny: ['#1238cf', '#2c83ff', '#c4ecff', '#ffe02e'] }
  };

  /* Talberühmtheiten. farben: [Rücken, Seite, Bauch, Akzent, zweiter Akzent], flossen: [Ansatz, Spitze] */
  window.PROMIS = {
    erwin: { art: 'koenigslachs', farben: ['#2c3f40', '#75827a', '#d9d3c2', '#8a5b46', '#aab3a2'], flossen: ['#3d4a45', '#7f7d6c'] },
    berta: { art: 'regenbogen', farben: ['#7a4fc0', '#46b7d8', '#fff0c8', '#f0447c', '#ffc931'], flossen: ['#f0447c', '#ffc24a'] },
    rudi: { art: 'cutthroat', farben: ['#a3160f', '#e23a1a', '#ffc46a', '#fff0cc', '#3a1512'], flossen: ['#b51c12', '#ff8a2c'] },
    mathilde: { art: 'bachsaibling', farben: ['#3f6b2a', '#6d8440', '#e79a4a', '#8fbf45', '#e2584a'], flossen: ['#5f7a34', '#e2954a'] },
    siggi: { art: 'aesche', farben: ['#3f5f8c', '#9fb6cc', '#f0eee6', '#f3e3bd', '#d2452f'], flossen: ['#4c6c98', '#a9c0d2'] },
    bernd: { art: 'silberlachs', farben: ['#16275e', '#a9c2dc', '#f6f8f6', '#ffd927', '#5fe0ff'], flossen: ['#20387c', '#ffd23a'] },
    frieda: { art: 'rotlachs', farben: ['#6e0f16', '#d42a14', '#ff8a1e', '#ffd23a', '#3a1418'], flossen: ['#d8260e', '#ffc02a'] }
  };

  /* ---------- Körperformen. Alles in Körperlängen: s = 0 Schnauze bis 1 Schwanzspitze ----------
   * form: [s, Oberkante, Unterkante, halbe Breite]; mund: Länge, Höhe am Mundwinkel, Öffnung, Haken oben/unten
   * Flossen: rf Rücken [s0, s1, Höhe], af After, bf Bauch [s, Länge, Breite], bru Brust, schw Schwanz [halbe Höhe], ff Fettflosse [s, Größe] */
  const ARTEN = {
    regenbogen: {
      form: [[0, .020, -.024, .020], [.04, .038, -.038, .032], [.09, .058, -.056, .045], [.16, .082, -.076, .056], [.27, .109, -.100, .065], [.40, .122, -.112, .066], [.54, .110, -.100, .057], [.68, .080, -.070, .038], [.78, .056, -.045, .023], [.86, .050, -.040, .012]],
      mund: [.095, -.030, .010, 0, 0], auge: [.082, 1.08, .0215], kieme: .195,
      rf: [.40, .57, .092], af: [.655, .775, .078], bf: [.50, .105, .062], bru: [.205, .125, .056], schw: [.130], ff: [.72, .050]
    },
    cutthroat: {
      form: [[0, .017, -.022, .018], [.04, .032, -.035, .029], [.10, .053, -.054, .042], [.18, .073, -.071, .050], [.30, .091, -.088, .056], [.42, .097, -.094, .057], [.56, .087, -.084, .050], [.70, .063, -.057, .034], [.79, .047, -.039, .021], [.86, .044, -.036, .011]],
      mund: [.128, -.036, .016, 0, 0], auge: [.088, 1.05, .0200], kieme: .220,
      rf: [.44, .60, .080], af: [.675, .785, .070], bf: [.53, .095, .054], bru: [.230, .118, .048], schw: [.112], ff: [.735, .044]
    },
    bachsaibling: {
      form: [[0, .024, -.030, .026], [.04, .048, -.048, .040], [.09, .072, -.069, .054], [.16, .097, -.092, .065], [.27, .122, -.119, .073], [.40, .131, -.129, .073], [.54, .121, -.115, .064], [.68, .090, -.081, .045], [.78, .067, -.057, .029], [.86, .062, -.052, .015]],
      mund: [.130, -.040, .020, 0, 0], auge: [.085, 1.00, .0245], kieme: .225,
      rf: [.41, .58, .100], af: [.655, .785, .100], bf: [.50, .130, .072], bru: [.235, .145, .066], schw: [.128], ff: [.72, .052]
    },
    aesche: {
      form: [[0, .013, -.018, .015], [.04, .031, -.030, .026], [.09, .054, -.046, .037], [.16, .080, -.063, .046], [.27, .104, -.082, .052], [.40, .107, -.088, .051], [.54, .091, -.075, .043], [.68, .062, -.051, .029], [.78, .041, -.033, .018], [.85, .036, -.030, .010]],
      mund: [.052, -.022, .005, 0, 0], auge: [.070, 1.10, .0235], kieme: .170,
      rf: [.255, .64, .225], af: [.67, .765, .062], bf: [.44, .120, .052], bru: [.185, .105, .044], schw: [.132], ff: [.735, .040]
    },
    koenigslachs: {
      form: [[0, .021, -.026, .022], [.04, .043, -.042, .035], [.09, .068, -.064, .051], [.16, .101, -.095, .067], [.27, .138, -.133, .083], [.40, .154, -.152, .087], [.54, .140, -.135, .075], [.68, .102, -.090, .051], [.78, .074, -.060, .032], [.86, .066, -.054, .016]],
      mund: [.118, -.036, .014, .016, .010], auge: [.088, 1.00, .0165], kieme: .215,
      rf: [.41, .56, .088], af: [.655, .795, .080], bf: [.52, .100, .060], bru: [.225, .130, .058], schw: [.158], ff: [.715, .054], zahn: 1
    },
    silberlachs: {
      form: [[0, .012, -.016, .013], [.04, .029, -.029, .024], [.09, .047, -.046, .036], [.16, .067, -.067, .046], [.27, .087, -.092, .054], [.40, .094, -.102, .055], [.54, .083, -.088, .047], [.68, .058, -.057, .031], [.78, .039, -.035, .018], [.85, .035, -.031, .009]],
      mund: [.090, -.027, .008, 0, 0], auge: [.075, 1.06, .0185], kieme: .180,
      rf: [.42, .545, .080], af: [.665, .775, .062], bf: [.52, .090, .048], bru: [.190, .115, .046], schw: [.140], ff: [.725, .040]
    },
    rotlachs: {
      form: [[0, .018, -.022, .019], [.04, .033, -.040, .030], [.09, .052, -.060, .043], [.15, .082, -.082, .055], [.21, .137, -.099, .063], [.29, .190, -.112, .067], [.38, .186, -.118, .065], [.52, .136, -.106, .055], [.67, .084, -.070, .037], [.78, .055, -.045, .022], [.86, .050, -.040, .011]],
      mund: [.135, -.040, .030, .040, .034], auge: [.100, 1.02, .0180], kieme: .215,
      rf: [.445, .585, .082], af: [.655, .790, .082], bf: [.52, .100, .056], bru: [.225, .125, .054], schw: [.128], ff: [.72, .046], zahn: 2
    }
  };

  // Talberühmtheiten: nur die Abweichungen von ihrer Art
  const PFORM = {
    erwin: { form: ARTEN.koenigslachs.form.map(([s, o, u, b]) => [s, o * 1.05, u * (s > .2 && s < .7 ? 1.12 : 1.03), b * 1.08]), mund: [.122, -.038, .022, .026, .024], zahn: 2 },
    berta: { auge: [.084, 1.08, .0245] },
    mathilde: { auge: [.087, 1.02, .0265] },
    siggi: { rf: [.250, .660, .330] },
    frieda: { rf: [.430, .610, .115], schw: [.142], auge: [.100, 1.02, .0205] }
  };
  const formVon = (art, promi) => promi && PFORM[promi] ? { ...ARTEN[art], ...PFORM[promi] } : ARTEN[art];

  // Glatte Kurve ohne Überschwinger durch eine Tabelle
  function kurve(rows, col) {
    const n = rows.length, x = rows.map(r => r[0]), y = rows.map(r => r[col]), d = [], m = [];
    for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
    for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
    return s => {
      s = clamp(s, x[0], x[n - 1]); let i = 0; while (i < n - 2 && s > x[i + 1]) i++;
      const h = x[i + 1] - x[i], t = (s - x[i]) / h, a = t * t, b = a * t;
      return y[i] * (2 * b - 3 * a + 1) + m[i] * h * (b - 2 * a + t) + y[i + 1] * (3 * a - 2 * b) + m[i + 1] * h * (b - a);
    };
  }

  function koerper(A) {
    const T = kurve(A.form, 1), B = kurve(A.form, 2), W = kurve(A.form, 3), E = A.form[A.form.length - 1][0];
    const [mL, mY, offen, hO, hU] = A.mund, y0 = -.004;
    const nase = s => s < .036 ? Math.sqrt(Math.max(0, 1 - (1 - s / .036) ** 2)) : 1;
    const ende = s => s > E - .018 ? Math.sqrt(Math.max(0, 1 - ((s - E + .018) / .018) ** 2)) : 1;
    const lippe = s => lerp(y0 - .006, mY, clamp(s / mL, 0, 1));
    const ring = s => {
      const r = nase(s), e = ende(s), k = sst(mL * .72, mL * 1.2, s), haken = -hO * Math.max(0, 1 - s / .075) ** 2;
      let t = y0 + (T(s) - y0) * r, b = y0 + (lerp(lippe(s), B(s), k) - y0) * r;
      const m = lerp(b, t, .5), q = lerp(.35, 1, e); t = m + (t - m) * q; b = m + (b - m) * q;
      return { t: t + haken, b: b + haken, w: W(s) * r * lerp(.15, 1, e) };
    };
    const P = (s, a) => { const g = ring(s), m = lerp(g.b, g.t, .5), c = Math.cos(a); return [g.w * Math.sin(a), m + (c > 0 ? g.t - m : m - g.b) * c, s - .5]; };
    const kiefer = s => {
      const j1 = mL * 1.32, s0 = hO ? .016 : .008, r = s < s0 + .03 ? Math.sqrt(Math.max(0, 1 - (1 - (s - s0) / .03) ** 2)) : 1, auf = offen * (1 - s / j1);
      const haken = hU * Math.max(0, 1 - (s - s0) / .05) ** 2, t = lippe(s) - auf - .002, b = Math.min(B(s) - auf * .9, t - .006), m = lerp(b, t, .55);
      return { t: m + (t - m) * r + haken, b: m + (b - m) * r + haken, w: W(s) * .93 * Math.max(r, .0) };
    };
    return { T, B, W, E, P, ring, kiefer, lippe, mL, umfang: s => PI / 2 * Math.sqrt((((T(s) - B(s)) / 2) ** 2 + W(s) ** 2) / 2) };
  }

  /* ---------- Geometrie ---------- */
  const BW = 1024, BH = 640, BK = 512; // Körpertextur: oben 512 Zeilen Haut, darunter Auge, Kiefer, Zahn
  const FW = 1024, FH = 512;           // Flossentextur
  const ZELLE = { rf: [4, 4, 632, 248], schw: [644, 4, 376, 504], af: [4, 260, 208, 248], bf: [220, 260, 200, 120], bru: [220, 388, 200, 120], ff: [428, 260, 200, 200] };

  function geometrien(THREE, A) {
    const K = koerper(A), pos = [], uv = [], idx = [];
    const v = (p, u, w) => { pos.push(...p); uv.push(u / BW, 1 - w / BH); return pos.length / 3 - 1; };
    const band = (rows, zu, um = true) => { for (let i = 1; i < rows.length; i++) { const a = rows[i - 1], b = rows[i], n = a.length; for (let j = 0; j < (zu ? n : n - 1); j++) { const k = (j + 1) % n; um ? idx.push(a[j], b[j], a[k], a[k], b[j], b[k]) : idx.push(a[j], a[k], b[j], b[j], a[k], b[k]); } } };
    // Rumpf
    const R = 36, N = 20, rows = [];
    for (let i = 0; i <= R; i++) {
      const q = i / R, s = K.E * (q < .3 ? q * q * 1.45 + q * .165 : lerp(.18, 1, 1 - Math.pow(1 - (q - .3) / .7, 1.12))), r = [];
      for (let j = 0; j < N; j++) { const a = j / N * TAU; r.push(v(K.P(clamp(s, 0, K.E), a), s / K.E * BW, lerp(3, BK - 3, (a > PI ? TAU - a : a) / PI))); }
      rows.push(r);
    }
    band(rows, true);
    // Unterkiefer
    const jr = [], s0 = A.mund[3] ? .016 : .008, j1 = K.mL * 1.32;
    for (let i = 0; i <= 10; i++) {
      const s = lerp(s0, j1, Math.pow(i / 10, 1.5)), g = K.kiefer(s), m = lerp(g.b, g.t, .55), r = [];
      for (let j = 0; j < 12; j++) { const a = j / 12 * TAU, c = Math.cos(a); r.push(v([g.w * Math.sin(a), m + (c > 0 ? g.t - m : m - g.b) * c, s - .5], 140 + i / 10 * 232, 520 + (a > PI ? TAU - a : a) / PI * 112)); }
      jr.push(r);
    }
    band(jr, true);
    const huelle = [];
    // Kiemendeckel: liegt vorn an, steht hinten leicht ab
    for (const side of [1, -1]) {
      const g = [];
      for (let i = 0; i <= 7; i++) {
        const r = [];
        for (let j = 0; j <= 8; j++) {
          const a = lerp(.62, 2.62, j / 8), rand = A.kieme - .040 * ((a - 1.68) / 1) ** 2, s = lerp(A.kieme * .62, rand, i / 7), p = K.P(s, a), rnd = Math.sin(j / 8 * PI);
          const h = .0085 * (i / 7) ** 1.5 * Math.sqrt(Math.max(0, rnd)) - (i === 7 ? .004 : 0) - (rnd < .01 ? .002 : 0) - (i ? 0 : .002);
          r.push(v([side * (p[0] + h * Math.sin(a)), p[1] + h * Math.cos(a), p[2] + (i === 7 ? .0015 : 0)], s / K.E * BW, lerp(3, BK - 3, a / PI)));
          if (i > 5) huelle.push([r[j], .5 * side * Math.sin(a), .5 * Math.cos(a), .85]);
        }
        g.push(side > 0 ? r : r.reverse());
      }
      band(g, false);
    }
    // Augen: flache Kuppeln
    const [es, ea, er] = A.auge;
    for (const side of [1, -1]) {
      const p = K.P(es, ea), q = K.P(es + .02, ea), n = new THREE.Vector3(side, .16, -.20).normalize();
      const hin = new THREE.Vector3(0, 0, 1).addScaledVector(n, -n.z).normalize(), hoch = new THREE.Vector3().crossVectors(hin, n).multiplyScalar(side).normalize(); if (hoch.y < 0) hoch.negate();
      const c = new THREE.Vector3(side * (Math.min(p[0], q[0]) - er * .16), p[1], p[2]), g = [];
      for (let i = 0; i <= 5; i++) {
        const w = i / 5 * PI * .5, rr = Math.sin(w) * er, h = Math.cos(w) * er * .62, r = [];
        for (let j = 0; j < 14; j++) { const a = j / 14 * TAU * side, x = Math.cos(a) * rr, y = Math.sin(a) * rr, k = c.clone().addScaledVector(hin, x).addScaledVector(hoch, y).addScaledVector(n, h); r.push(v([k.x, k.y, k.z], 64 + x / er * 58, 576 - y / er * 58)); }
        g.push(r);
      }
      band(g, true, false);
    }
    // Zähne für Lachse mit Hakenmaul
    if (A.zahn) for (const side of [1, -1]) for (let i = 0; i < 2 + A.zahn; i++) for (const oben of [0, 1]) {
      const s = .026 + i * .019 + oben * .009, o = oben ? K.ring(s) : K.kiefer(s), y = oben ? o.b + .003 : o.t - .003, x = side * o.w * .62, h = (oben ? -1 : 1) * (.007 + .004 * A.zahn), r = .0036;
      const k = [v([x - r, y, s - .5], 410, 576), v([x + r, y, s - .5], 410, 576), v([x, y, s - .5 + r * 1.6], 410, 576), v([x, y + h, s - .5], 410, 576)];
      for (const f of [[0, 1, 3], [1, 2, 3], [2, 0, 3]]) oben ? idx.push(k[f[1]], k[f[0]], k[f[2]]) : idx.push(k[f[0]], k[f[1]], k[f[2]]);
    }
    const leib = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
    leib.setAttribute('position', F(pos, 3)); leib.setAttribute('uv', F(uv, 2)); leib.setIndex(idx); leib.computeVertexNormals();
    const hull = leib.attributes.normal.clone(); for (const h of huelle) hull.setXYZ(...h); for (let i = 0; i < (R + 1) * N; i++) { const k = 1 - sst(K.E - .052, K.E - .014, pos[i * 3 + 2] + .5); hull.setXYZ(i, hull.getX(i) * k, hull.getY(i) * k, hull.getZ(i) * k); } leib.setAttribute('hull', hull);

    // Flossen: gebogene Gitter, die Form steckt im gemalten Alphakanal
    const fp = [], fu = [], ff = [], fi = [];
    const gitter = (z, nu, nv, f, flap) => {
      const o = fp.length / 3, [cx, cy, cw, ch] = ZELLE[z];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const a = i / nu, b = j / nv; fp.push(...f(a, b)); fu.push((cx + a * cw) / FW, 1 - (cy + (1 - b) * ch) / FH); ff.push(flap(a, b)); }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o + i * (nv + 1) + j, b = a + nv + 1; fi.push(a, b, a + 1, a + 1, b, b + 1); }
    };
    const nul = () => 0, rf = A.rf, af = A.af, fett = A.ff;
    gitter('rf', 12, 4, (a, b) => { const s = lerp(rf[0], rf[1], a); return [0, K.T(s) - .014 + b * (rf[2] + .014), s - .5]; }, (a, b) => b * b * .35);
    gitter('ff', 4, 2, (a, b) => { const s = fett[0] + a * fett[1]; return [0, K.T(s) - .010 + b * fett[1] * .95, s - .5]; }, nul);
    gitter('af', 5, 3, (a, b) => { const s = lerp(af[0], af[1], a); return [0, K.B(s) + .012 - (1 - b) * (af[2] + .012), s - .5]; }, nul);
    { const s0 = K.E - .040, m = (K.T(K.E) + K.B(K.E)) / 2, h = A.schw[0]; gitter('schw', 8, 6, (a, b) => [0, m + (b * 2 - 1) * h, lerp(s0, 1, a) - .5], nul); }
    for (const side of [1, -1]) {
      const [bs, bl, bw] = A.bru, p = K.P(bs - .006, 1.98), q = K.P(A.bf[0], 2.62), [, ql, qw] = A.bf;
      gitter('bru', 5, 3, (a, b) => { const w = (b - .5) * bw; return [side * (p[0] - .004 + Math.sin(a * 1.25) * bl * .46 + w * .15), p[1] + w * .9 - a * bl * .34 - a * a * bl * .1, p[2] + a * bl * .86 + w * .35]; }, a => a * 1.2);
      gitter('bf', 4, 3, (a, b) => { const w = (b - .5) * qw; return [side * (q[0] - .003 + a * ql * .34 + w * .35), q[1] + .006 + w * .35 - a * ql * .62, q[2] + a * ql * .62 + w * .75]; }, a => a * .5);
    }
    const flossen = new THREE.BufferGeometry();
    flossen.setAttribute('position', F(fp, 3)); flossen.setAttribute('uv', F(fu, 2)); flossen.setAttribute('aF', F(ff, 1)); flossen.setIndex(fi); flossen.computeVertexNormals();
    return { leib, flossen, K };
  }

  /* ---------- Malen ---------- */
  // Berühmtheiten mit eigenem Schimmer: [Haut, Flossen]. Blitz-Bernd dunkelt nachts mit, Friedas Glut glimmt schwach weiter
  const GLUEHT = {
    bernd: ['float kw=fract(vK.z*1.1-uT*.45),kn=.5+.5*sin(uT*17.+vK.z*60.)*sin(uT*11.3-vK.z*37.);outgoingLight+=uLi*(texture2D(tG,vMapUv).rgb*(.10+.75*kn*smoothstep(.0,.10,kw)*smoothstep(.34,.12,kw))+vec3(.35,.75,1.)*pow(1.-clamp(dot(normal,vN),0.,1.),3.)*(.10+.22*kn));', ''],
    frieda: ['outgoingLight+=texture2D(tG,vMapUv).rgb*(.24+.12*sin(uT*2.1+vK.z*11.)+.06*sin(uT*5.3-vK.z*23.));', 'outgoingLight+=diffuseColor.rgb*vec3(1.,.72,.5)*(.17+.09*sin(uT*1.9+vK.z*16.+vK.y*22.));']
  };
  // Gezackte Schwanzkante von oben nach unten
  const ZACKEN = {
    bernd: [[.99, 1, 1], [.80, .80, 1], [.90, .74, 1], [.62, .54, 1], [.62, .46, 1], [.90, .26, 1], [.80, .20, 1], [.99, 0, 1]],
    frieda: [[.99, .99, 1], [.76, .82, 1], [.93, .74, 1], [.70, .62, 1], [.86, .5, 1], [.70, .38, 1], [.93, .26, 1], [.76, .18, 1], [.99, .01, 1]]
  };
  function malkasten(THREE, C, art, shiny, promi) {
    const A = formVon(art, promi), K = koerper(A), PF = promi && window.PROMIS[promi], [ruecken, seite, bauch, akzent, akzent2] = PF ? PF.farben : window.FISCH_FARBEN[art][shiny ? 'shiny' : 'normal'];
    const rnd = C.random(1000 + Object.keys(ARTEN).indexOf(art) * 77), rr = (a, b) => a + (b - a) * rnd(), pick = l => l[rnd() * l.length | 0];
    const mix = (a, b, t) => { const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), c = s => Math.round(lerp(p >> s & 255, q >> s & 255, t)); return '#' + (1 << 24 | c(16) << 16 | c(8) << 8 | c(0)).toString(16).slice(1); };
    const leinwand = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d'); };
    const g = leinwand(BW, BH), glow = shiny || GLUEHT[promi] ? leinwand(BW, BH) : null, ink = shiny ? mix(ruecken, '#1a1030', .72) : mix(C.S.colors.ink, '#2a1b17', .45);
    if (glow) { glow.fillStyle = '#000'; glow.fillRect(0, 0, BW, BH); }
    // s: Körperlänge, h: 0 Rücken bis 1 Bauch
    const X = s => s / K.E * BW, Y = h => lerp(3, BK - 3, h), px = BW / K.E, py = s => (BK - 6) / (2 * K.umfang(clamp(s, .05, K.E - .02)));
    const tupfer = (c, x, y, len, wid, ang, col, al) => { // Borstenstrich
      const n = Math.max(3, Math.round(wid / 3)), st = wid / n, b = rr(-.1, .1) * len; c.save(); c.translate(x, y); c.rotate(ang); c.strokeStyle = col; c.lineCap = 'round'; c.lineWidth = st * 1.5;
      for (let i = 0; i < n; i++) { const e = 1 - ((i + .5) / n * 2 - 1) ** 2 * .45, w = (i + .5) * st - wid / 2; c.globalAlpha = al * rr(.6, 1); c.beginPath(); c.moveTo(-len / 2 * e + rr(-3, 3), w); c.quadraticCurveTo(0, w + b, len / 2 * e * rr(.7, 1.08), w); c.stroke(); }
      c.restore();
    };
    const klecks = (c, s, h, r, col, al = 1, j = .18, sx = 1) => { // rundlicher Fleck, auf dem Körper unverzerrt
      const n = 8, x = X(s), y = Y(h), kx = r * px * sx, ky = r * py(s), p = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, k = 1 + rr(-j, j); p.push([x + Math.cos(a) * kx * k, y + Math.sin(a) * ky * k]); }
      c.globalAlpha = al; c.fillStyle = col; c.beginPath(); c.moveTo((p[7][0] + p[0][0]) / 2, (p[7][1] + p[0][1]) / 2); p.forEach((q, i) => { const z = p[(i + 1) % n]; c.quadraticCurveTo(q[0], q[1], (q[0] + z[0]) / 2, (q[1] + z[1]) / 2); }); c.fill(); c.globalAlpha = 1;
    };
    const streu = (n, ab, hb, ok) => { // gleichmäßig verteilte Punkte
      const l = []; for (let i = 0; i < n; i++) { let best = null, bd = -1; for (let k = 0; k < 14; k++) { const p = [rr(...ab), rr(...hb)]; if (ok && !ok(...p)) continue; let d = 1e9; for (const q of l) d = Math.min(d, ((p[0] - q[0]) * px) ** 2 + ((p[1] - q[1]) * BK * .5) ** 2); if (d > bd) { bd = d; best = p; } } if (best) l.push(best); } return l;
    };
    const strich = (c, pts, w, col, al = 1) => { c.globalAlpha = al; c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))); c.stroke(); c.globalAlpha = 1; };
    const kr = h => A.kieme - .040 * ((h * PI - 1.68) / 1) ** 2; // Rand des Kiemendeckels
    const kopf = (s, h) => s < kr(h) + .012;

    // Grund: Rücken, Seite, Bauch weich vermalt
    const lauf = (h, a, b, c2) => h < a ? ruecken : h < b ? mix(ruecken, seite, sst(a, b, h)) : h < c2 ? seite : mix(seite, bauch, sst(c2, c2 + .16, h));
    const zonen = { regenbogen: [.20, .40, .60], cutthroat: [.18, .40, .62], bachsaibling: [.26, .48, .60], aesche: [.20, .42, .66], koenigslachs: [.26, .44, .58], silberlachs: [.24, .34, .56], rotlachs: [.10, .30, .72] }[art];
    for (let y = 0; y < BK; y += 4) { g.fillStyle = lauf(y / BK, ...zonen); g.fillRect(0, y, BW, 5); }
    for (let i = 0; i < 420; i++) { const h = rnd(), c = lauf(clamp(h + rr(-.05, .05), 0, 1), ...zonen); tupfer(g, rnd() * BW, h * BK, rr(50, 130), rr(12, 30), rr(-.08, .08), mix(c, pick(shiny ? ['#ffffff', ruecken, akzent] : ['#ffe9bd', ruecken, '#fff4dc', '#4a3a3a']), rr(.05, .2)), rr(.25, .55)); }
    // Schuppen: zarte Bögen in Reihen
    const schuppen = (farbe, st = 1) => {
      for (let r = 0; r < 26; r++) for (let q = 0; q < 58; q++) {
        const h = (r + .5) / 26, s = (q + (r % 2) * .5) / 58 * K.E; if (kopf(s, h) || rnd() < .12) continue;
        g.globalAlpha = rr(.10, .26) * (h > .86 ? .4 : 1) * st; g.strokeStyle = (q + r) % 3 ? mix(farbe(h), '#fffbe8', .75) : mix(farbe(h), ink, .55); g.lineWidth = 2;
        g.beginPath(); g.ellipse(X(s), Y(h), 7, 10, 0, -PI * .42, PI * .42); g.stroke();
      }
      g.globalAlpha = 1;
    };
    schuppen(h => lauf(h, ...zonen));
    const seitenlinie = (col, al) => { const p = []; for (let i = 0; i <= 30; i++) { const s = lerp(A.kieme, K.E - .02, i / 30); p.push([s, .47 - .05 * Math.exp(-(s - A.kieme) * 9)]); } strich(g, p, 3, col, al); };
    const leucht = (s, h, r, col) => { klecks(glow, s, h, r * 2, col, .28, 0); klecks(glow, s, h, r, col, 1, .1); };
    const stern = (c, s, h, r, col) => { const x = X(s), y = Y(h), kx = r * px, ky = r * py(s); c.fillStyle = col; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, k = i % 2 ? .34 : 1; c.lineTo(x + Math.cos(a) * kx * k, y + Math.sin(a) * ky * k); } c.fill(); };

    const muster = {
      regenbogen() {
        for (let i = 0; i < 90; i++) { const s = rr(.05, K.E); tupfer(g, X(s), Y(.475 + rr(-.055, .055)), rr(60, 130), rr(16, 30), rr(-.04, .04), pick([akzent, mix(akzent, shiny ? '#ff8ad8' : '#f59a8a', .5), mix(akzent, shiny ? '#8a1fd0' : '#b8405e', .4)]), rr(.35, .7)); }
        for (const [s, h] of streu(150, [.03, K.E - .01], [.03, .42])) klecks(g, s, h, rr(.0032, .0062) * (kopf(s, h) ? .75 : 1), shiny ? '#ffe45a' : '#2b2a22', .95);
        for (const [s, h] of streu(34, [A.kieme + .03, K.E - .01], [.43, .64])) klecks(g, s, h, rr(.0026, .0045), shiny ? '#fff3a0' : '#35302a', .85);
        if (glow) for (let i = 0; i < 50; i++) tupfer(glow, X(rr(.2, K.E)), Y(.475 + rr(-.03, .03)), 90, 16, 0, akzent, .3);
      },
      cutthroat() {
        for (let i = 0; i < 46; i++) tupfer(g, X(rr(.24, K.E)), Y(.52 + rr(-.09, .09)), rr(50, 110), rr(14, 26), rr(-.05, .05), shiny ? '#fff0a0' : pick(['#e0925a', '#e8b765', '#d98850']), rr(.2, .4));
        // zum Schwanz hin dichter
        for (const [s, h] of streu(190, [.10, K.E - .008], [.03, .72], (s, h) => { const t = s / K.E; return rnd() < .05 + t * t * t * 1.3 && h < .30 + t * .46; })) klecks(g, s, h, rr(.0036, .0070) * lerp(.7, 1.1, s), shiny ? mix(akzent, '#4a12a0', rr(0, .6)) : '#2e2118', .96);
        // roter Schnitt unter dem Kiefer
        for (let i = 0; i < 44; i++) { const s = rr(.075, .212); tupfer(g, X(s), Y(.775 + rr(-.05, .06)), rr(36, 60), rr(20, 32), -.05, shiny ? pick([akzent, '#b04dff']) : pick([akzent, '#e8432a', '#b52312']), rr(.7, .95)); }
        if (glow) for (let i = 0; i < 12; i++) tupfer(glow, X(rr(.08, .2)), Y(.81 + rr(-.04, .04)), 45, 22, 0, akzent, .5);
      },
      bachsaibling() {
        const hell = shiny ? '#7f8cff' : '#c9c98a'; // Wurmlinien auf dem Rücken
        for (const [s, h] of streu(105, [.12, K.E - .02], [.03, .36], (s, h) => s > .2 || h < .2)) { const l = rr(.010, .021), p = [], f = rr(0, 6), d = rr(-.02, .02); for (let i = 0; i <= 6; i++) p.push([s + (i / 6 - .5) * l * 1.6, h + Math.sin(i * 1.15 + f) * .013 + d * (i / 6 - .5)]); strich(g, p, rr(4.5, 7), hell, .9); }
        for (const [s, h] of streu(44, [A.kieme + .03, K.E - .03], [.37, .60])) klecks(g, s, h, rr(.0040, .0068), hell, .8);
        for (const [s, h] of streu(24, [A.kieme + .04, K.E - .04], [.38, .60])) {
          if (shiny) { stern(g, s, h, .0145, '#e9ffff'); leucht(s, h, .0050, '#7fe9ff'); stern(glow, s, h, .0140, '#bffcff'); }
          else { klecks(g, s, h, .0122, '#7fb2e0', .95, .1); klecks(g, s, h, .0098, '#4c7fc0', .8, .1); klecks(g, s, h, .0066, '#e8301f', 1, .12); }
        }
        if (shiny) for (const [s, h] of streu(80, [.03, K.E], [.03, .85])) { klecks(g, s, h, rr(.0014, .0026), '#ffffff', 1, 0); leucht(s, h, .0018, '#a8f4ff'); }
        else for (let i = 0; i < 46; i++) tupfer(g, X(rr(.18, .8)), Y(rr(.72, .86)), rr(50, 100), rr(16, 28), rr(-.05, .05), pick(['#e8641c', '#f08a34', '#d8501c']), rr(.4, .7));
        for (let i = 0; i < 26; i++) tupfer(g, X(rr(.12, .8)), Y(rr(.95, 1)), 90, 18, 0, shiny ? '#b9a4ff' : '#f8ead2', .5);
      },
      aesche() {
        for (let i = 0; i < 70; i++) tupfer(g, X(rr(.17, K.E)), Y(rr(.26, .66)), rr(50, 110), rr(12, 24), rr(-.05, .05), shiny ? pick(['#ffc4e4', '#b8ffe6', '#ff7fc4']) : pick(['#c9c4e0', '#8f7fb8', '#b9c6d8', '#a58fc4']), rr(.25, .5));
        // Längsreihen der großen Schuppen
        for (let r = 0; r < 9; r++) { const p = [], h = .16 + r * .064; for (let i = 0; i <= 24; i++) p.push([lerp(.19, K.E - .02, i / 24), h + (i % 2) * .008]); strich(g, p, 2.5, shiny ? '#ffffff' : '#6a6494', .33); }
        for (const [s, h] of streu(26, [A.kieme + .01, .45], [.18, .56])) klecks(g, s, h, rr(.0032, .0052), shiny ? akzent : '#2c2a40', .95, .25, .75);
        if (shiny) for (const [s, h] of streu(40, [.45, K.E], [.1, .7])) klecks(g, s, h, rr(.004, .008), akzent, .85);
        for (let i = 0; i < 14; i++) tupfer(g, X(rr(.3, .5)), Y(.83 + rr(-.012, .012)), 80, 9, 0, shiny ? akzent : '#c79a4c', .5);
      },
      koenigslachs() {
        if (shiny) { // Lavakruste
          for (let i = 0; i < 60; i++) tupfer(g, X(rr(0, K.E)), Y(rr(.5, .75)), rr(40, 90), rr(14, 30), rr(-.2, .2), pick(['#7a1f14', '#b8340f', '#3a1518']), .5);
          const risse = []; for (const [s, h] of streu(34, [.13, K.E - .02], [.06, .80])) { let a = rr(-.7, .7) + (rnd() < .5 ? PI : 0), x = s, y = h; const p = [[x, y]]; for (let i = 0; i < 5; i++) { a += rr(-.9, .9); x = clamp(x + Math.cos(a) * .020, .02, K.E - .01); y = clamp(y + Math.sin(a) * .042, .02, .97); p.push([x, y]); } risse.push(p); }
          for (const [w, c, al] of [[17, '#a8200a', .75], [10, '#ff5a10', 1], [4.5, '#ffe04a', 1]]) for (const p of risse) { strich(g, p, w * rr(.8, 1.2), c, al); strich(glow, p, w, c, al * .85); }
          for (let i = 0; i < 40; i++) tupfer(glow, X(rr(.1, K.E)), Y(rr(.88, 1)), 90, 22, 0, '#ff6a14', .3);
          return;
        }
        for (let i = 0; i < 60; i++) tupfer(g, X(rr(.18, K.E)), Y(rr(.36, .62)), rr(60, 120), rr(16, 30), rr(-.05, .05), pick(['#a87a62', '#b9b2a0', akzent, '#7e867c']), rr(.18, .4));
        for (const [s, h] of streu(120, [.10, K.E - .01], [.03, .34])) klecks(g, s, h, rr(.0038, .0078), '#141c1c', .92, .32);
      },
      silberlachs() {
        for (let i = 0; i < 80; i++) tupfer(g, X(rr(.16, K.E)), Y(rr(.36, .62)), rr(70, 160), rr(8, 22), rr(-.03, .03), shiny ? pick(['#7dffd0', '#40f0c0', '#a8ff9a', akzent]) : pick(['#f4fafc', '#dfeaf0', '#9fb6c2', '#ffffff']), rr(.3, .6));
        if (shiny) { for (let k = 0; k < 9; k++) { const p = [], s = .20 + k * .072; for (let i = 0; i <= 10; i++) p.push([s + Math.sin(i * .7 + k) * .012 + i * .004, .12 + i * .06]); strich(g, p, 20, k % 2 ? '#ff6ae8' : akzent, .62); strich(g, p, 7, '#ffd8ff', .75); strich(glow, p, 13, k % 2 ? '#ff4de0' : '#a040ff', .45); } }
        else { const p = []; for (let i = 0; i <= 30; i++) p.push([lerp(.17, K.E - .02, i / 30), .31 + Math.sin(i * 2.3) * .004]); strich(g, p, 9, '#3f8796', .55); }
        for (const [s, h] of streu(46, [.13, K.E - .02], [.03, .24])) klecks(g, s, h, rr(.0026, .0044), shiny ? '#e8ffb0' : '#10262c', .9);
      },
      rotlachs() {
        for (let i = 0; i < 80; i++) tupfer(g, X(rr(.2, K.E)), Y(rr(.2, .8)), rr(60, 120), rr(16, 30), rr(-.08, .08), shiny ? pick(['#4fa8ff', '#1a50f0', '#7fd4ff']) : pick(['#f0523a', '#c42a20', '#e8603c', '#b81f1c']), rr(.25, .5));
        if (shiny) for (let k = 0; k < 11; k++) { const s = .25 + k * .054, p = []; for (let i = 0; i <= 6; i++) p.push([s + (i % 2 ? .016 : -.004), .10 + i * .115]); strich(g, p, 11, akzent, .95); strich(glow, p, 9, akzent, .5); }
        else for (let k = 0; k < 9; k++) tupfer(g, X(.27 + k * .065), Y(.34), 130, 22, PI / 2, '#8e1a1c', .28);
        // grüner Kopf bis zum Kiemenrand
        for (let y = 0; y < BK; y += 3) { const h = y / BK, e = X(kr(h) + .010); g.globalAlpha = 1; g.fillStyle = mix(mix(akzent, shiny ? '#ff9a1a' : '#2f4a2c', sst(.5, 0, h) * .75), shiny ? '#fffbd0' : '#dfe0b8', sst(.62, .9, h) * .8); g.fillRect(0, y, e + rr(-2, 2), 4); }
        for (let i = 0; i < 90; i++) { const h = rnd(), s = rr(0, Math.max(.02, kr(h) - .025)); tupfer(g, X(s), Y(h), rr(26, 56), rr(9, 18), rr(-.4, .4), mix(akzent, pick(shiny ? ['#ffffff', '#ffb020'] : ['#a8bc72', '#2f4a30', '#7f9a58']), rr(.2, .55)), rr(.2, .45)); }
      }
    };
    /* Bemalung der Talberühmtheiten */
    function promiMuster() {
      const farbig = (farbe, n = 260) => { for (let i = 0; i < n; i++) { const h = rnd(); tupfer(g, rnd() * BW, h * BK, rr(50, 120), rr(10, 24), rr(-.06, .06), mix(farbe(h), pick(['#fff4dc', ruecken, '#ffe9bd']), rr(.05, .28)), rr(.25, .5)); } };
      const form = (c, pts, fuell, rand, w = 5) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))); c.closePath(); if (rand) { c.strokeStyle = rand; c.lineWidth = w * 2; c.lineJoin = 'round'; c.stroke(); } c.fillStyle = fuell; c.fill(); };
      ({
        erwin() {
          muster.koenigslachs();
          for (const [s, h] of streu(60, [.05, K.E - .02], [.05, .62])) klecks(g, s, h, rr(.004, .011), pick(['#9aa294', '#5e6b64', '#b7b9a6']), rr(.25, .5), .4);
          // alte Narben, teils genäht
          for (const [s, h, l, d, naht] of [[.36, .40, .085, .17, 1], [.62, .50, .060, -.14, 1], [.50, .24, .050, .10, 0], [.53, .27, .045, .10, 0], [.115, .36, .034, .20, 0]]) {
            const p = []; for (let i = 0; i <= 8; i++) { const t = i / 8 - .5; p.push([s + t * l, h + t * d + Math.sin(i * 1.3) * .006]); }
            strich(g, p, 13, ink, .55); strich(g, p, 7, '#e7b8a0', 1);
            if (naht) for (let i = 1; i < 8; i += 1.5) { const t = i / 8 - .5, x = s + t * l, y = h + t * d; strich(g, [[x - .004, y + .035], [x + .004, y - .035]], 4, '#2a201c', .9); }
          }
        },
        berta() {
          const ST = [[.12, ruecken], [.215, '#4a86e8'], [.30, akzent && '#3cc3b4'], [.385, '#8fd14a'], [.465, akzent2], [.545, '#ff8f3a'], [.665, akzent], [2, bauch]];
          for (let x = 0; x < BW; x += 6) { let y = 0; ST.forEach(([b, c], k) => { const w = clamp((b + .010 * Math.sin(x * .013 + k * 1.1) + .004 * Math.sin(x * .05 + k)) * BK, 0, BK); g.fillStyle = c; g.fillRect(x, y, 7, w - y + 1); y = w; }); }
          const farbe = h => ST.find(q => h < q[0])[1];
          for (let i = 0; i < 520; i++) { const h = rr(0, 1), c = farbe(h); tupfer(g, rnd() * BW, h * BK, rr(50, 130), rr(6, 16), rr(-.03, .03), mix(c, pick(['#ffffff', '#fff0c0', ink]), rr(.05, .28)), rr(.3, .6)); }
          schuppen(farbe, 1.5);
          for (const [s, h] of streu(46, [.22, K.E - .02], [.03, .20])) klecks(g, s, h, rr(.003, .005), '#3a2468', .9);
          // Blumenfleck an Blumenfleck
          const blume = (s, h, r, c, m) => { const n = 5, w = rnd() * TAU, ks = r * .62, kh = r * .62 * py(s) / BK; for (const [q, f] of [[.66, ink], [.52, c]]) for (let i = 0; i < n; i++) { const a = w + i / n * TAU; klecks(g, s + Math.cos(a) * ks, h + Math.sin(a) * kh, r * q, f, 1, .06); } for (let i = 0; i < n; i++) { const a = w + i / n * TAU; klecks(g, s + Math.cos(a) * ks * .8, h + Math.sin(a) * kh * .8, r * .22, mix(c, '#ffffff', .55), .9, .1); } klecks(g, s, h, r * .42, ink, 1, .05); klecks(g, s, h, r * .32, m, 1, .05); };
          for (const [s, h, r, c, m] of [[.315, .47, .030, '#fff6ea', '#ffb51f'], [.42, .30, .024, '#ff9ccb', '#fff0a0'], [.475, .58, .027, '#ffe45a', '#e8642a'], [.585, .40, .026, '#fff6ea', '#f0447c'], [.655, .56, .020, '#b99cff', '#fff0a0'], [.70, .30, .019, '#ffb04a', '#fff6ea'], [.755, .47, .020, '#fff6ea', '#ffb51f'], [.375, .70, .019, '#7fd8f0', '#fff0a0']]) blume(s, h, r, c, m);
        },
        rudi() {
          const farbe = h => h < .5 ? mix(ruecken, seite, sst(.10, .42, h)) : mix(seite, bauch, sst(.68, .92, h));
          for (let y = 0; y < BK; y += 4) { g.fillStyle = farbe(y / BK); g.fillRect(0, y, BW, 5); }
          farbig(farbe, 380); for (let i = 0; i < 60; i++) tupfer(g, X(rr(.24, K.E)), Y(.48 + rr(-.08, .08)), rr(60, 120), rr(12, 24), rr(-.05, .05), pick(['#ff6a2a', '#ff8a3c', '#f04a1c']), rr(.3, .6));
          schuppen(farbe, 1.3);
          for (const [s, h] of streu(120, [.40, K.E - .008], [.03, .70], (s, h) => { const t = s / K.E; return rnd() < t * t * t * 1.4 && h < .30 + t * .46; })) klecks(g, s, h, rr(.0036, .0068), '#4a100c', .95);
          // Halskrause: drei Lagen spitzer Federn hinter dem Kiemendeckel
          for (const [n, l, b, c, v] of [[13, .150, .052, '#5a100c', .5], [12, .118, .050, '#ffb63a', 0], [13, .080, .046, '#fff0cc', .5]]) for (let i = 0; i <= n; i++) {
            const h = (i + v) / n; if (h > 1.02) continue; const s0 = kr(clamp(h, .1, .9)) - .01, k = h + (h - .5) * .10, L = l * (1 - .35 * Math.abs(h - .45));
            form(g, [[s0, h - b], [s0 + L * .62, k - b * .78], [s0 + L, k], [s0 + L * .62, k + b * .78], [s0, h + b]], c, ink, 3); strich(g, [[s0, h], [s0 + L * .75, k]], 3.5, mix(c, ink, .45), .6);
          }
        },
        mathilde() {
          muster.bachsaibling();
          const rand = s => .23 + .055 * Math.sin(s * 31) + .035 * Math.sin(s * 73 + 1) + .02 * Math.sin(s * 139);
          for (let i = 0; i < 620; i++) { const s = rr(.05, K.E - .02), m = rand(s) * sst(.03, .16, s), h = rnd() * m; tupfer(g, X(s), Y(h), rr(16, 34), rr(10, 20), rr(-1.2, 1.2), pick(['#5f8f34', '#4a7a2c', '#7fae3f', '#a4c655', '#3a6426']), rr(.7, 1)); }
          for (let i = 0; i < 150; i++) { const s = rr(.12, K.E - .03), h = rand(s) + rr(-.02, .03); tupfer(g, X(s), Y(h), rr(14, 26), 7, PI / 2 + rr(-.3, .3), pick(['#7fae3f', '#4a7a2c', '#b9d56a']), .9); }
          for (const [s, h] of streu(26, [.14, K.E - .05], [.03, .20])) { klecks(g, s, h, .0048, '#fff4dc', 1); klecks(g, s, h, .0022, '#f0b52e', 1); }
        },
        siggi() {
          for (let i = 0; i < 70; i++) tupfer(g, X(rr(.17, K.E)), Y(rr(.26, .66)), rr(50, 110), rr(12, 24), rr(-.05, .05), pick(['#c9d6e2', '#8fa8c2', '#dfe6ea', '#7f9cba']), rr(.25, .5));
          schuppen(h => lauf(h, ...zonen), 1.2);
          // Ringelhemd
          for (let k = 0; k < 6; k++) { const s = .475 + k * .062, p = []; for (let i = 0; i <= 14; i++) p.push([s + Math.sin(i * .9 + k) * .0025 - .018 * Math.sin(i / 14 * PI), .10 + i / 14 * .84]); strich(g, p, 27, '#f6f1e2', .9); strich(g, p, 17, '#2f4f86', .95); }
          for (const [s, h] of streu(12, [A.kieme + .01, .30], [.16, .34])) klecks(g, s, h, rr(.0032, .005), '#26304a', .95, .25, .75);
          // Ankertätowierung
          const as = .345, ah = .47, e = py(as) / BK, an = (w, c) => { const q = (x, y) => [as + x, ah + y * e]; strich(g, [q(0, -.030), q(0, .036)], w, c); strich(g, [q(-.015, -.016), q(.015, -.016)], w, c); const b = [], r = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * PI; b.push(q(Math.cos(a) * .031, .008 + Math.sin(a) * .030)); } strich(g, b, w, c); for (let i = 0; i <= 12; i++) { const a = i / 12 * TAU; r.push(q(Math.cos(a) * .008, -.039 + Math.sin(a) * .008)); } strich(g, r, w * .8, c); for (const v of [-1, 1]) strich(g, [q(v * .022, .012), q(v * .032, .004), q(v * .038, .016)], w * .8, c); };
          an(17, '#f2ead6'); an(8, '#23406f');
        },
        bernd() {
          for (let i = 0; i < 90; i++) tupfer(g, X(rr(.16, K.E)), Y(rr(.34, .64)), rr(70, 160), rr(8, 22), rr(-.03, .03), pick(['#f4fafc', '#dfeaf4', '#94b0d0', '#c8e8f8']), rr(.3, .6));
          for (let i = 0; i < 70; i++) tupfer(g, X(rr(.02, K.E)), Y(rr(.0, .26)), rr(50, 120), rr(14, 26), rr(-.1, .1), pick(['#22387e', '#0f1c4c', '#324c9c']), rr(.4, .7)); // Gewitterwolke auf dem Rücken
          for (let k = 0; k < 15; k++) klecks(g, .10 + k * .052, .25 + (k % 2) * .025, .030, pick(['#1b2f6c', '#22387e']), 1, .16);
          const blitz = (pts, w, gl) => { // Zickzack, zur Spitze hin dünner
            const m = pts.length - 1, L = [], R2 = []; pts.forEach(([s, h], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(m, i + 1)], dx = b[0] - a[0], dy = (b[1] - a[1]) * BK / py(s), l = Math.hypot(dx, dy), v = w * (i ? 1 - i / m * .95 : .12); L.push([s - dy / l * v, h + dx / l * v * py(s) / BK]); R2.unshift([s + dy / l * v, h - dx / l * v * py(s) / BK]); });
            const p = [...L, ...R2]; form(g, p, akzent, ink, 5); strich(g, pts.slice(0, -1), 5, '#fffbd0', .9); form(glow, p, '#e8a810'); strich(glow, pts, 5, '#bfefff', .8);
          };
          blitz([[.205, .40], [.315, .36], [.300, .50], [.450, .42], [.432, .56], [.600, .45], [.585, .57], [.800, .47]], .017);
          blitz([[.375, .10], [.350, .22], [.385, .24], [.345, .37]], .009); blitz([[.560, .10], [.530, .22], [.568, .25], [.520, .40]], .009); blitz([[.700, .14], [.676, .26], [.706, .29], [.670, .42]], .008);
          blitz([[.330, .56], [.360, .66], [.335, .69], [.372, .82]], .008); blitz([[.515, .58], [.540, .68], [.515, .71], [.545, .82]], .008);
        },
        frieda() {
          for (let i = 0; i < 110; i++) tupfer(g, X(rr(.2, K.E)), Y(rr(.05, .85)), rr(60, 120), rr(16, 30), rr(-.08, .08), pick(['#e8401c', '#a81c14', '#c8281a', '#7a1016']), rr(.25, .5));
          schuppen(h => lauf(h, ...zonen), 1.2);
          // Flammen züngeln vom Kopf und vom Bauch nach hinten
          const zunge = (s, h, l, hoch, b, c, gl) => { const kx = X(s), d = (c, f) => { c.fillStyle = f; c.beginPath(); c.moveTo(X(s), Y(h - b)); c.bezierCurveTo(X(s + l * .35), Y(h - b * 1.5), X(s + l * .55), Y(h - hoch * .2), X(s + l), Y(h - hoch)); c.bezierCurveTo(X(s + l * .72), Y(h - hoch * .1 + b * .5), X(s + l * .45), Y(h + b * 1.6), X(s), Y(h + b)); c.fill(); }; d(g, c); if (gl) d(glow, gl); return kx; };
          for (const [v, c, gl, m] of [[1.28, akzent2], [1.12, '#ff7a14', '#8a2a04'], [.84, '#ffb01e', '#a85a08'], [.52, '#ffe66a', '#c08a20']]) {
            for (const [h, l, u2, b] of [[.18, .26, .06, .040], [.30, .40, .10, .050], [.43, .50, .07, .054], [.56, .42, .10, .054], [.69, .34, .12, .054], [.82, .26, .13, .050]]) zunge(A.kieme - .03, h, l * v, u2 * v, b * Math.min(1.1, v), c, gl);
            for (const [s, l, u2] of [[.40, .20, .30], [.50, .22, .38], [.60, .19, .34], [.69, .14, .28]]) zunge(s, .93, l * v, u2 * v, .07 * v, c, gl);
          }
          // grüner Rotlachskopf mit Glutsprenkeln
          for (let y = 0; y < BK; y += 3) { const h = y / BK, e = X(kr(h) + .010); g.fillStyle = mix(mix('#5c6a34', '#2c3a22', sst(.5, 0, h) * .8), '#e8c070', sst(.62, .9, h) * .8); g.fillRect(0, y, e + rr(-2, 2), 4); glow.fillStyle = '#000'; glow.fillRect(0, y, e, 4); }
          for (let i = 0; i < 90; i++) { const h = rnd(), s = rr(0, Math.max(.02, kr(h) - .025)); tupfer(g, X(s), Y(h), rr(26, 56), rr(9, 18), rr(-.4, .4), pick(['#8a9a4c', '#46562c', '#a8a452', '#c8782c']), rr(.2, .45)); }
          for (const [s, h] of streu(16, [.10, .19], [.44, .66])) klecks(g, s, h, rr(.002, .0036), '#ffb02e', .95);
        }
      })[promi]();
    }
    if (promi) promiMuster(); else muster[art]();
    if (!promi && art !== 'rotlachs' && !(shiny && art === 'koenigslachs')) seitenlinie(ink, .28);

    // Kopf: Wangen, Kiemenrand, Nasenloch, Maulrand
    const wange = PF ? { erwin: '#8d8a7c', berta: '#ff8fb0', rudi: '#ff9a3c', mathilde: '#d98a5a', siggi: '#d9a0a0', bernd: '#e8f0f2', frieda: '#e0662a' }[promi] : { regenbogen: akzent, cutthroat: shiny ? '#ffb020' : '#dd8a4c', bachsaibling: shiny ? '#4a5ae0' : '#7f8248', aesche: shiny ? akzent : '#b79acb', koenigslachs: shiny ? '#8a2412' : '#96796a', silberlachs: shiny ? akzent : '#e8f0f2', rotlachs: shiny ? '#fff27a' : '#8fa862' }[art];
    for (let i = 0; i < 26; i++) tupfer(g, X(lerp(A.kieme * .62, A.kieme - .025, rnd())), Y(.52 + rr(-.10, .10)), rr(26, 48), rr(14, 26), rr(-.3, .3), mix(wange, '#ffffff', rr(0, .3)), rr(.25, .5));
    const rand = []; for (let i = 0; i <= 18; i++) { const h = lerp(.19, .84, i / 18); rand.push([kr(h) + .0035, h]); }
    strich(g, rand.map(p => [p[0] + .006, p[1]]), 15, ink, .28); strich(g, rand, 7, ink, .95);
    strich(g, rand.slice(2, -2).map(p => [p[0] - .010, p[1]]), 5, mix(wange, '#ffffff', .6), .6);
    const vor = []; for (let i = 0; i <= 10; i++) { const h = lerp(.36, .78, i / 10); vor.push([A.kieme * .66 - .016 * ((h - .58) / .2) ** 2, h]); } strich(g, vor, 4, ink, .5);
    klecks(g, .030, .27, .0032, ink, .9);
    for (let y = Math.round(BK * .72); y < BK; y += 3) { g.fillStyle = shiny ? '#5a1a4a' : '#6e2a24'; g.globalAlpha = sst(.72, .78, y / BK); g.fillRect(0, y, X(K.mL * .90), 4); } g.globalAlpha = 1;
    strich(g, [[.004, .715], [K.mL * .5, .72], [K.mL * .92, .74], [K.mL * 1.12, .79]], 6, ink, .85);

    // Kiefer, Zahn, Auge
    const kf = shiny ? (art === 'rotlachs' ? akzent : mix(bauch, seite, .35)) : PF ? { erwin: '#7d8078', berta: '#ffd9a0', rudi: '#e8501f', mathilde: '#7a7f48', siggi: '#cfd6de', bernd: '#dde6ee', frieda: '#7a6a34' }[promi] : { regenbogen: '#ddd2ae', cutthroat: '#dfb061', bachsaibling: '#6a6b45', aesche: '#c2bfd2', koenigslachs: '#6d7068', silberlachs: '#dde6e8', rotlachs: '#7d9458' }[art];
    for (let y = 512; y < 640; y += 2) { const h = (y - 520) / 112; g.fillStyle = h < .26 ? (shiny ? '#8a2a6a' : '#94443a') : mix(kf, bauch, sst(.6, 1, h) * .7); g.fillRect(132, y, 250, 3); }
    for (let i = 0; i < 26; i++) tupfer(g, rr(150, 360), rr(566, 632), rr(26, 60), rr(6, 12), 0, mix(kf, pick(['#ffffff', ink]), .25), .35);
    if (art === 'cutthroat') for (let i = 0; i < 14; i++) tupfer(g, rr(205, 366), rr(578, 612), 54, 18, 0, mix(akzent, '#ff5a3a', rnd() * .4), .95);
    strich(g, [[0, 0]], 0, ink, 0); g.globalAlpha = 1; g.strokeStyle = ink; g.lineWidth = 4; g.beginPath(); g.moveTo(134, 551); g.lineTo(380, 551); g.stroke();
    g.fillStyle = '#fff6dc'; g.fillRect(392, 552, 48, 48);
    { // Auge: farbiger Ring, große Pupille, zwei Glanzpunkte, oberes Lid
      const iris = shiny ? { regenbogen: '#ffe14a', cutthroat: '#b85cff', bachsaibling: '#6ff6ff', aesche: '#3fe8b4', koenigslachs: '#ffd21f', silberlachs: '#ff7af0', rotlachs: '#ff5a2a' }[art] : PF ? { erwin: '#d8c27a', berta: '#58c8e0', rudi: '#ffc23a', mathilde: '#a8c850', siggi: '#7fc4e8', bernd: '#ffe04a', frieda: '#ffb52a' }[promi] : { regenbogen: '#e8b84a', cutthroat: '#e9a63a', bachsaibling: '#e0a040', aesche: '#e6cf7a', koenigslachs: '#d9a548', silberlachs: '#eadfae', rotlachs: '#f0c23c' }[art];
      const kreis = (x, y, r, c, a = 1) => { g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
      g.fillStyle = ink; g.fillRect(0, 512, 128, 128); kreis(64, 576, 55, mix(iris, '#fff8e0', .35)); kreis(64, 579, 48, iris); kreis(64, 566, 44, mix(iris, ink, .4), .45); kreis(62, 577, 33, shiny ? '#1a0f2c' : '#1d1512');
      if (shiny) { kreis(62, 577, 33, iris, .16); glow.fillStyle = iris; glow.globalAlpha = .45; glow.beginPath(); glow.arc(64, 576, 50, 0, TAU); glow.fill(); glow.globalAlpha = 1; glow.fillStyle = '#000'; glow.beginPath(); glow.arc(62, 577, 34, 0, TAU); glow.fill(); }
      kreis(50, 562, 11, '#fffdf4'); kreis(75, 592, 5.5, '#fffdf4', .85);
      g.fillStyle = mix(art === 'rotlachs' ? akzent : ruecken, ink, .35); g.beginPath(); g.moveTo(0, 512); g.lineTo(128, 512); g.lineTo(128, 556); g.quadraticCurveTo(74, 516, 0, 542); g.fill(); g.globalAlpha = 1;
      const lid = { erwin: [44, 36], rudi: [40, 50], mathilde: [46, 44], bernd: [18, 30], frieda: [42, 22] }[promi]; // schwerere Lider geben Charakter: Höhe vorn und hinten
      if (lid) { g.fillStyle = mix(promi === 'frieda' ? '#5c6a34' : ruecken, ink, .25); g.beginPath(); g.moveTo(0, 512); g.lineTo(128, 512); g.lineTo(128, 512 + lid[1]); g.quadraticCurveTo(64, 512 + (lid[0] + lid[1]) / 2 - 5, 0, 512 + lid[0]); g.fill(); g.strokeStyle = ink; g.lineWidth = 5; g.beginPath(); g.moveTo(128, 512 + lid[1]); g.quadraticCurveTo(64, 512 + (lid[0] + lid[1]) / 2 - 5, 0, 512 + lid[0]); g.stroke(); }
    }

    /* Flossen: Form aus Stützpunkten (x nach hinten, y vom Ansatz zur Spitze), Strahlen, Tuschekante */
    const f = leinwand(FW, FH), dunkel = shiny ? ink : mix(ruecken, ink, .5);
    const ffarbe = PF ? PF.flossen : shiny ? { regenbogen: ['#ff2b9d', '#ffb0e0'], cutthroat: ['#7a22dc', '#c78aff'], bachsaibling: ['#1c2a9a', '#7fe9ff'], aesche: ['#22d8a4', '#c8ffea'], koenigslachs: ['#c42a08', '#ffc928'], silberlachs: ['#7a2cf0', '#ff8af0'], rotlachs: ['#ff9a1a', '#fff06a'] }[art]
      : { regenbogen: ['#8b8a55', '#d9a986'], cutthroat: ['#b87a34', '#e0a860'], bachsaibling: ['#d8622a', '#ee9040'], aesche: ['#6a5a92', '#a58cc0'], koenigslachs: ['#47534c', '#8f8a78'], silberlachs: ['#5d808c', '#b4c8ce'], rotlachs: ['#a8261f', '#d8543a'] }[art];
    function flosse(name, pts, o = {}) {
      const [x0, y0, w, h] = ZELLE[name], q = pts.map(p => [x0 + p[0] * w, y0 + (1 - p[1]) * h]), n = q.length;
      const pfad = () => { f.beginPath(); f.moveTo(q[0][0], q[0][1]); for (let i = 1; i < n - 1; i++) { const m = i === n - 2 ? q[n - 1] : [(q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2]; pts[i][2] ? (f.lineTo(q[i][0], q[i][1]), f.lineTo(m[0], m[1])) : f.quadraticCurveTo(q[i][0], q[i][1], m[0], m[1]); } f.closePath(); };
      const [c1, c2] = o.farben || ffarbe, quer = name === 'schw' || name === 'bru' || name === 'bf', gr = quer ? f.createLinearGradient(x0, 0, x0 + w, 0) : f.createLinearGradient(0, name === 'af' ? y0 : y0 + h, 0, name === 'af' ? y0 + h : y0);
      gr.addColorStop(0, c1); gr.addColorStop(1, c2);
      f.save(); pfad(); f.clip(); f.globalAlpha = .86; f.fillStyle = gr; f.fillRect(x0, y0, w, h); f.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < 40; i++) tupfer(f, x0 + rnd() * w, y0 + rnd() * h, w * rr(.12, .3), rr(6, 14), quer ? rr(-.3, .3) : -1.1 + rr(-.2, .2), mix(pick([c1, c2]), pick(['#ffffff', dunkel]), rr(.05, .3)), .4);
      const [a, b] = o.ansatz || [[0, 0], [1, 0]], N = o.n || 12; // Flossenstrahlen
      for (let i = 0; i <= N; i++) { const t = i / N, p = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)], e = (o.ziel || (t => [lerp(.12, 1.25, t), 1]))(t); f.strokeStyle = i % 2 ? dunkel : mix(c2, '#ffffff', .4); f.globalAlpha = i % 2 ? .42 : .5; f.lineWidth = i % 2 ? 3 : 2.5; f.beginPath(); f.moveTo(x0 + p[0] * w, y0 + (1 - p[1]) * h); f.quadraticCurveTo(x0 + lerp(p[0], e[0], .5) * w, y0 + (1 - lerp(p[1], e[1], .56)) * h, x0 + e[0] * w, y0 + (1 - e[1]) * h); f.stroke(); }
      f.globalAlpha = 1; if (o.extra) o.extra(x0, y0, w, h);
      pfad(); f.strokeStyle = ink; f.lineWidth = 10; f.lineJoin = 'round'; f.stroke(); f.restore();
    }
    const punkte = (n, r, col, gl) => (x, y, w, h) => { for (let i = 0; i < n; i++) { const a = (i * .618 + .13) % 1, b = (i + .5) / n, q = r * rr(.7, 1.2); f.fillStyle = col; f.beginPath(); f.ellipse(x + a * w, y + b * h, q, q * (gl || 1), 0, 0, TAU); f.fill(); } };
    const weiss = art === 'bachsaibling', kante = pl => (x, y, w, h) => { for (const [c, b] of [[ink, 44], [shiny ? '#e8ffff' : '#fff6e4', 32]]) { f.strokeStyle = c; f.lineWidth = b; f.lineJoin = 'round'; f.beginPath(); pl.forEach((p, i) => f[i ? 'lineTo' : 'moveTo'](x + p[0] * w, y + (1 - p[1]) * h)); f.stroke(); } };
    const fleck = shiny ? { regenbogen: '#ffe45a', cutthroat: '#ffd02e', koenigslachs: '#ffe04a' }[art] || '#ffffff' : promi === 'berta' ? '#fff4d0' : '#241d18';
    const regenbogenflosse = (x, y, w, h) => { ['#7a4fc0', '#3cc3b4', '#8fd14a', '#ffc931', '#ff8f3a', '#f0447c'].forEach((c, i) => { f.globalAlpha = .8; f.strokeStyle = c; f.lineWidth = w * .12; f.beginPath(); f.moveTo(x + w * (.24 + i * .135), y); f.quadraticCurveTo(x + w * (.10 + i * .135), y + h / 2, x + w * (.24 + i * .135), y + h); f.stroke(); }); f.globalAlpha = 1; };
    function segel() { // geflicktes Tuch zwischen Mast und Achterliek
      flosse('rf', [[.012, 0], [.012, .5, 1], [.012, .985, 1], [.03, .985, 1], [.40, .95], [.74, .84, 1], [.97, .70, 1], [.99, .66, 1], [.93, .36], [.90, .04, 1], [.88, 0]], { n: 9, farben: ['#e8d3a4', '#f8ecd0'], ansatz: [[.03, 0], [.88, 0]], ziel: t => [lerp(.02, 1.02, t), 1.02 - t * .3],
        extra(x, y, w, h) {
          for (const b of [.30, .58]) { f.globalAlpha = .9; f.strokeStyle = akzent2; f.lineWidth = 30; f.beginPath(); f.moveTo(x, y + h * (1 - b - .05)); f.quadraticCurveTo(x + w * .5, y + h * (1 - b), x + w, y + h * (1 - b + .13)); f.stroke(); }
          f.globalAlpha = 1;
          for (const [a, b, bw, bh, r, c, c2] of [[.24, .44, .15, .27, .12, '#4f86b8', '#dfeaf0'], [.56, .20, .17, .22, -.10, '#7f9a4c', null], [.60, .66, .12, .22, .18, '#e0a03a', '#fff0c0'], [.14, .80, .10, .17, -.14, '#c8644a', null], [.83, .44, .09, .24, .05, '#8a6aa8', '#f0e0ff']]) {
            f.save(); f.translate(x + a * w, y + (1 - b) * h); f.rotate(r); const W = bw * w, H = bh * h; f.fillStyle = c; f.fillRect(-W / 2, -H / 2, W, H);
            if (c2) { f.fillStyle = c2; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { f.beginPath(); f.arc(-W / 2 + W * (i + .5) / 3, -H / 2 + H * (j + .5) / 2, 6, 0, TAU); f.fill(); } }
            f.strokeStyle = '#3b2a22'; f.lineWidth = 3; f.strokeRect(-W / 2, -H / 2, W, H); f.strokeStyle = '#fff6e0'; f.lineWidth = 5; f.setLineDash([9, 8]); f.strokeRect(-W / 2 + 7, -H / 2 + 7, W - 14, H - 14); f.restore();
          }
          f.setLineDash([]);
        } });
    }
    if (promi === 'siggi') segel();
    else if (art === 'aesche') {
      const farb = shiny ? ['#ff3fa4', '#ffe45a', '#ffffff'] : ['#e0457a', '#3fb8c8', '#f08a4a'];
      flosse('rf', [[0, 0], [.0, .42], [.06, .66], [.30, .80], [.62, .99], [.92, 1.0], [1.0, .74], [.93, .36], [.84, 0]], { n: 18, ansatz: [[.02, 0], [.84, 0]], ziel: t => [lerp(.02, 1.12, t), 1.02], farben: shiny ? ['#12c492', '#a8ffe0'] : ['#5c4f8c', '#9a78b8'],
        extra(x, y, w, h) {
          for (let r = 0; r < 5; r++) for (let i = 0; i < 12; i++) { const t = (i + .5 + (r % 2) * .5) / 12, b = .15 + r * .165, px2 = x + (t * .82 + b * .14 + .02) * w, py2 = y + (1 - b * (.72 + .34 * t)) * h, R = 7 + r * 1.3; f.fillStyle = shiny ? '#0a8f74' : '#33285c'; f.globalAlpha = .75; f.beginPath(); f.ellipse(px2, py2, R * 1.5, R * 1.35, 0, 0, TAU); f.fill(); f.globalAlpha = 1; f.fillStyle = farb[(r + (i > 7 ? 1 : 0)) % 3]; f.beginPath(); f.ellipse(px2, py2, R, R * .9, 0, 0, TAU); f.fill(); }
          f.strokeStyle = shiny ? '#ff5fae' : '#d8517c'; f.lineWidth = 34; f.beginPath(); f.moveTo(x, y + h * .5); f.bezierCurveTo(x + w * .08, y + h * .2, x + w * .4, y + h * .16, x + w * .62, y + h * .03); f.quadraticCurveTo(x + w * .95, y - h * .02, x + w, y + h * .3); f.stroke();
        } });
    } else flosse('rf', [[.0, 0], [.10, .52], [.26, .98], [.40, 1, 1], [.60, .74], [.88, .42], [.98, .30], [.90, 0]], { n: 11, ziel: t => [lerp(.24, 1.1, t), 1], extra: weiss ? (x, y, w, h) => { f.strokeStyle = shiny ? '#8ffcff' : '#2c3a26'; f.lineWidth = 11; for (let r = 0; r < 4; r++) { f.beginPath(); for (let i = 0; i <= 16; i++) f.lineTo(x + i / 16 * w, y + h * (.86 - r * .2) + Math.sin(i * 1.9 + r) * 9); f.stroke(); } } : ['regenbogen', 'cutthroat', 'koenigslachs'].includes(art) ? punkte(26, 11, fleck, .8) : null });
    const gabel = { regenbogen: .13, cutthroat: .17, bachsaibling: .03, aesche: .48, koenigslachs: .20, silberlachs: .42, rotlachs: .24 }[art], st = clamp((K.T(K.E) - K.B(K.E)) / 2 / A.schw[0] * .92, .2, .5), spitz = gabel > .3 ? .0 : .03;
    flosse('schw', ZACKEN[promi] ? [[0, .5 + st / 2], [.22, .5 + st * .52], [.55, .90], ...ZACKEN[promi], [.55, .10], [.22, .5 - st * .52], [0, .5 - st / 2]] : [[0, .5 + st / 2], [.22, .5 + st * .52], [.55, .93 - spitz], [.86, 1 - spitz], [.99, .985 - spitz, gabel > .3 ? 1 : 0], [1 - gabel * .42, .74], [1 - gabel, .5], [1 - gabel * .42, .26], [.99, .015 + spitz, gabel > .3 ? 1 : 0], [.86, spitz], [.55, .07 + spitz], [.22, .5 - st * .52], [0, .5 - st / 2]],
      { n: 18, ansatz: [[0, .5 + st * .4], [0, .5 - st * .4]], ziel: t => [1.02, 1.04 - t * 1.08], farben: PF ? null : art === 'bachsaibling' && !shiny ? ['#5d6b41', '#c8743a'] : art === 'aesche' && !shiny ? ['#6d6f96', '#b8a4c8'] : null,
        extra: promi === 'berta' ? regenbogenflosse : art === 'silberlachs' ? (x, y, w, h) => { f.save(); f.beginPath(); f.rect(x, y, w, h * .42); f.clip(); punkte(26, 9, fleck)(x, y, w, h); f.restore(); } : ['regenbogen', 'cutthroat', 'koenigslachs'].includes(art) ? punkte(art === 'cutthroat' ? 60 : 44, 10, fleck) : weiss ? (x, y, w, h) => { f.strokeStyle = shiny ? '#8ffcff' : '#3a4028'; f.lineWidth = 10; for (let r = 0; r < 4; r++) { f.beginPath(); for (let i = 0; i <= 20; i++) f.lineTo(x + w * (.36 + r * .16) + Math.sin(i * 1.7 + r) * 8, y + i / 20 * h); f.stroke(); } kante([[.2, .08], [.6, .005], [1, 0]])(x, y, w, h); } : null });
    flosse('af', [[0, 1], [.14, .42], [.30, .02], [.48, .0, 1], [.66, .34], [.97, .62], [.92, 1]], { n: 9, ansatz: [[0, 1], [.92, 1]], ziel: t => [lerp(.3, 1.15, t), -.05], extra: weiss ? kante([[-.02, 1], [.10, .46], [.26, .04], [.46, -.02]]) : null });
    for (const z of ['bf', 'bru']) flosse(z, [[0, .72], [.30, .94], [.66, 1.0], [.96, .82], [.99, .56], [.80, .26], [.40, .16], [0, .30]], { n: 9, ansatz: [[0, .7], [0, .32]], ziel: t => [1.05, 1.02 - t * .95], extra: weiss ? kante([[-.02, .74], [.30, .92], [.66, .97], [.98, .84]]) : null });
    flosse('ff', [[0, 0], [.18, .5], [.5, .94], [.86, .92], [.92, .6], [.62, .34], [.56, 0]], { n: 0, farben: [ruecken, art === 'regenbogen' && !shiny ? '#c98a5a' : ffarbe[1]] });

    // Schwanzwurzel geht in die Flossenfarbe über
    for (let i = 0; i < 70; i++) tupfer(g, X(K.E - .034 * rnd() ** 1.6), rnd() * BK, rr(26, 52), rr(10, 18), rr(-.06, .06), mix(ffarbe[0], ffarbe[1], rnd() * .5), rr(.45, .85));
    const tex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c.canvas); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    return { haut: tex(g), flossen: tex(f), glow: glow && tex(glow) };
  }

  /* ---------- Zubehör der Talberühmtheiten: alles in zehnfacher Größe gebaut, damit C.prep fein genug mischt ----------
   * uv.x: wie weit ein Punkt im Wasser weht, uv.y: Lage auf dem Halm */
  const ZUBEHOER = { erwin: 1, berta: 1, rudi: 1, mathilde: 1, siggi: 1, bernd: 1, frieda: 1 };
  function zubehoer(THREE, C, A, promi) {
    const K = koerper(A), teile = [], Z = 10, V = C.V, rnd = C.random(4711), rr = (a, b) => a + (b - a) * rnd(), pick = l => l[rnd() * l.length | 0];
    // Punkt und Achsen auf der Haut: a = 0 Rücken bis PI Bauch, seite 1 zeigt in der Hand der Figur nach vorn
    const haut = (s, a, seite = 1, ab = 0) => {
      const p = V(...K.P(s, a)), x = V(...K.P(s, a + .06)).sub(V(...K.P(s, a - .06))), z = V(...K.P(Math.min(s + .01, K.E), a)).sub(V(...K.P(Math.max(s - .01, 0), a))).normalize();
      const n = V(0, 0, 0).crossVectors(z, x).normalize(); if (n.x * Math.sin(a) + n.y * Math.cos(a) < 0) n.negate();
      p.x *= seite; n.x *= seite; z.x *= seite; return { p: p.addScaledVector(n, ab).multiplyScalar(Z), n, z };
    };
    const dazu = (geo, col, m, weh) => { const q = C.prep(geo, col, m), t = q.attributes.uv; for (let i = 0; i < t.count; i++) weh ? t.setXY(i, weh(q.attributes.position, i), 0) : t.setXY(i, 0, 0); teile.push(q); return q; };
    // Setzt ein Teil auf die Haut: +y weg vom Körper, +z zum Schwanz
    const auf = (geo, col, s, a, seite, o = {}) => {
      const h = haut(s, a, seite, o.ab || 0), y = h.n.clone().lerp(V(0, 1, 0), o.hoch || 0).normalize(), z = h.z.clone().addScaledVector(y, -h.z.dot(y)).normalize(), x = V(0, 0, 0).crossVectors(y, z), m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(h.p);
      m.multiply(C.mat4(0, 0, 0, o.kipp || 0, o.dreh || 0, o.roll || 0)).multiply(C.mat4(...(o.pos || [0, 0, 0]).map(v => v * Z), 0, 0, 0, ...(o.mass || [1, 1, 1]).map(v => v * Z))); return dazu(geo, col, m);
    };
    // Halm, Haken, Faden: Röhre entlang von Punkten, dick(t) in Körperlängen
    const ranke = (pts, dick, col, weh = 0, n = 10, rund = 5) => {
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, 1, rund, false), p = g.attributes.position, N = g.attributes.normal, t = g.attributes.uv, w = [];
      for (let i = 0; i < p.count; i++) { const k = t.getX(i), r = (typeof dick === 'number' ? dick : dick(k)) * Z - 1; p.setXYZ(i, p.getX(i) + N.getX(i) * r, p.getY(i) + N.getY(i) * r, p.getZ(i) + N.getZ(i) * r); t.setXY(i, weh * Z * k * k, k); }
      teile.push(C.prep(g, col)); return g;
    };
    const kugel = (a = 10, b = 7) => new THREE.SphereGeometry(1, a, b);
    const blume = (s, a, seite, r, c, m, o = {}) => { for (let i = 0; i < 5; i++) { const w = i / 5 * TAU + (o.dreh || 0); auf(kugel(8, 5), c, s, a, seite, { ...o, dreh: w, pos: [0, r * .30, r * .62], mass: [r * .44, r * .16, r * .52], kipp: 0 }); } auf(kugel(8, 6), m, s, a, seite, { ...o, pos: [0, r * .40, 0], mass: [r * .32, r * .26, r * .32] }); };
    const blatt = (s, a, seite, l, c, dreh) => auf(kugel(8, 5), c, s, a, seite, { dreh, pos: [0, l * .12, l * .7], mass: [l * .30, l * .08, l * .62] });
    // Streifen, der sich der Haut anschmiegt: Länge, Breite und Dicke in Körperlängen
    const streifen = (s, a, seite, l, b, dick, dreh, col, ab = 0) => {
      const g = new THREE.BoxGeometry(1, 1, 1, 3, 1, 12), P = g.attributes.position, r = K.umfang(s) / (PI / 2), c = Math.cos(dreh), q = Math.sin(dreh);
      for (let i = 0; i < P.count; i++) { let x = P.getX(i) * b, z = P.getZ(i) * l; const e = clamp((Math.abs(z) - l / 2 + b * .4) / (b * .4), 0, 1); x *= 1 - .45 * e * e; const h = haut(s + z * c - x * q, a + (z * q + x * c) / r, seite, ab + (P.getY(i) + .5) * dick); P.setXYZ(i, h.p.x, h.p.y, h.p.z); }
      if (seite < 0) { const t = g.index.array; for (let i = 0; i < t.length; i += 3) { const v = t[i]; t[i] = t[i + 1]; t[i + 1] = v; } }
      g.computeVertexNormals(); return dazu(g, col);
    };
    const [es, ea, er] = A.auge;
    const wimpern = (col, n, l) => { for (const q of [1, -1]) { const h = haut(es, ea, q, er * .25), oben = V(0, 1, 0).addScaledVector(h.n, -h.n.y).normalize(); for (let i = 0; i < n; i++) { const w = lerp(-.55, 1.0, i / (n - 1)), d = oben.clone().multiplyScalar(Math.cos(w)).addScaledVector(h.z, Math.sin(w)), b = h.p.clone().addScaledVector(d, er * .92 * Z), e = b.clone().addScaledVector(d, l * Z).addScaledVector(h.n, l * .9 * Z); ranke([b, b.clone().lerp(e, .5).addScaledVector(h.n, l * .3 * Z), e.addScaledVector(oben, l * .35 * Z)], t => .0034 * (1 - t * .9), col, 0, 4, 4); } } };
    const braue = (col, vorn, hinten, dick, q) => { const h = haut(es, ea, q, er * .35), oben = V(0, 1, 0).addScaledVector(h.n, -h.n.y).normalize(), P = (x, y) => h.p.clone().addScaledVector(h.z, x * er * Z).addScaledVector(oben, y * er * Z); ranke([P(-1.1, vorn), P(0, (vorn + hinten) / 2 + .25), P(1.25, hinten)], t => dick * Math.sin(PI * clamp(t * .86 + .1, 0, 1)), col, 0, 6, 5); };

    ({
      erwin() {
        // Augenklappe auf der Schauseite, Band rund um den Kopf
        auf(new THREE.SphereGeometry(1, 16, 6, 0, TAU, 0, PI / 2), '#33262a', es + .002, ea + .03, 1, { ab: -.004, mass: [er * 2.15, er * 1.25, er * 2.25] });
        for (const w of [.78, -.78]) auf(new THREE.BoxGeometry(1, 1, 1), '#efe2c2', es + .002, ea + .03, 1, { dreh: w, pos: [0, er * 1.10, 0], mass: [er * .34, er * .16, er * 1.9] });
        const band = []; for (let i = 0; i <= 28; i++) { const w = i / 28 * TAU, a = w > PI ? TAU - w : w, q = w > PI ? -1 : 1, d = Math.min(Math.abs(w - ea), TAU - Math.abs(w - ea)), s = es + .080 * (1 - Math.cos(d)) / 2 * (q < 0 || w > ea ? 1 : .6), h = haut(s, a, q, .0035); if (s < K.mL * 1.32 && a > 2) h.p.y = Math.min(h.p.y, (K.kiefer(s).b - .004) * Z * -Math.cos(a) * .97); band.push(h.p); }
        ranke(band, .0062, '#33262a', 0, 56, 5);
        braue('#c9cdbd', .95, 1.25, .0085, -1); braue('#c9cdbd', 1.55, 1.9, .0085, 1);
        // alte Haken: Öse, Schenkel, Bogen, Widerhaken
        const haken = (o, r, dreh, col, q) => { const M = new THREE.Matrix4().makeRotationY(dreh), P = (x, y) => V(0, y * r * Z, x * r * Z).applyMatrix4(M).add(o); const l = [P(-1, 2.6), P(-1, 1.2), P(-1, 0)]; for (let i = 1; i <= 6; i++) l.push(P(-Math.cos(i / 6 * PI), -Math.sin(i / 6 * PI))); l.push(P(1, .75)); ranke(l, t => .0036 * (t > .93 ? .5 : 1), col, 0, 18, 5); ranke([P(1.02, .8), P(.62, .28)], t => .0030 * (1 - t * .8), col, 0, 2, 4); dazu(new THREE.TorusGeometry(r * .32 * Z, .0024 * Z, 5, 10), col, new THREE.Matrix4().makeRotationY(PI / 2).premultiply(M).setPosition(P(-1, 2.9))); return P(-1, 3.1); };
        const kp = (s, q, y) => { const k = K.kiefer(s); return V(q * k.w * .95, lerp(k.b, k.t, y), s - .5).multiplyScalar(Z); };
        haken(kp(.062, 1, .45), .013, .25, '#b9bfbb', 1); haken(kp(.095, 1, .35), .010, -.2, '#b8783a', 1); haken(kp(.070, -1, .45), .012, -.3, '#b9bfbb', -1);
        const o = haken(haut(A.kieme - .012, 1.25, 1, .010).p, .012, .3, '#b9bfbb', 1); ranke([o, o.clone().add(V(.10, .10, .25)), o.clone().add(V(.16, -.15, .55)), o.clone().add(V(.12, -.10, .95))], .0016, '#f4ead0', .012, 10, 4);
        haken(V(.03, K.T(.435) * Z + .42, -.055 * Z), .015, .15, '#b8783a', 1);
        // Algenbart und Schnauzer
        for (let i = 0; i < 26; i++) { const q = i % 2 ? 1 : -1, s = rr(.030, .150), k = K.kiefer(s), w = rnd(), b = V(q * k.w * w * .85, k.b + .006 + w * .006, s - .5), l = rr(.075, .135) * (1 - Math.abs(s - .08) * 5), p = [b]; for (let j = 1; j <= 4; j++) p.push(V(b.x * (1 + j * .10) + rr(-.006, .006), b.y - l * j / 4, b.z + .012 * j * rr(.4, 1.2))); ranke(p.map(v => v.multiplyScalar(Z)), t => .0074 * (1 - t * .82), pick(['#a7ad9c', '#8c9682', '#c3c7b6', '#73816a', '#b5baa8']), .020, 8, 4); }
        for (const q of [1, -1]) for (let j = 0; j < 2; j++) { const h = haut(.040 + j * .02, 1.75, q, .003), p = h.p; ranke([p, p.clone().add(V(q * .16, -.10, .25)), p.clone().add(V(q * .24, -.42, .55 + j * .1)), p.clone().add(V(q * .20, -.75, .70 + j * .2))], t => .0072 * (1 - t * .85), j ? '#a7ad9c' : '#c3c7b6', .014, 8, 4); }
      },
      berta() {
        wimpern('#3a2030', 4, .017);
        blume(.165, .30, 1, .036, '#ff7fb4', '#ffd23a'); blume(.205, .30, -1, .034, '#fff4e4', '#ffb01f', { dreh: .4 }); blume(.255, .28, 1, .036, '#ffc531', '#e8602a', { dreh: .8 }); blume(.300, .24, -1, .032, '#a98cff', '#fff0a0', { dreh: .2 }); blume(.345, .22, 1, .030, '#ff8f4a', '#fff0c8', { dreh: .5 });
        blatt(.185, .55, 1, .034, '#6fae44', -.9); blatt(.235, .60, -1, .034, '#5a9a3c', -.7); blatt(.285, .52, 1, .034, '#5a9a3c', .9); blatt(.325, .50, -1, .030, '#6fae44', .8);
      },
      rudi() {
        // Der Kragen steht hinten leicht ab
        for (const [n, s, l, c, ab, v] of [[15, .038, .058, '#ffb63a', .020, .5], [16, .026, .046, '#fff0cc', .017, 0]]) for (let i = 0; i < n; i++) for (const q of [1, -1]) {
          const a = lerp(.10, PI - .12, (i + v) / n), ks = A.kieme - .040 * ((a - 1.68) / 1) ** 2 * .55; auf(kugel(7, 5), c, ks + s, a, q, { ab: .002, kipp: -.36, pos: [0, ab * .3, l * .35], mass: [.0125, .0050, l * .62] });
        }
        // Andenken an die letzte Rauferei: Veilchen auf der Schauseite, Pflaster auf beiden
        auf(kugel(14, 7), '#6d3f86', es + .004, ea + .16, 1, { ab: -.006, mass: [er * 1.62, er * .40, er * 1.75] });
        for (const [s, a, q, l] of [[.40, 1.02, 1, .088], [.62, 1.30, -1, .070]]) { for (const w of [.75, -.75]) streifen(s, a, q, l, l * .30, .0035, w, '#f0c9a0', w > 0 ? 0 : .0025); streifen(s, a, q, l * .26, l * .26, .003, .75, '#fff3dc', .0055); }
        braue('#5a100c', .75, 1.45, .0062, 1); braue('#5a100c', .75, 1.45, .0062, -1);
      },
      mathilde() {
        wimpern('#33241c', 3, .013);
        for (let i = 0; i < 26; i++) { const s = rr(.13, .80), rf = s > .39 && s < .60 || s > .70 && s < .79, a = rf ? rr(.32, .62) : rr(.05, .62), g = kugel(9, 6), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const k = 1 + .16 * Math.sin(p.getX(j) * 5 + i) * Math.cos(p.getZ(j) * 6 + i * 2); p.setXYZ(j, p.getX(j) * k, p.getY(j) * k, p.getZ(j) * k); } const m = rr(.020, .036) * (s > .62 ? .75 : 1); auf(g, pick(['#6a9a3a', '#4f7f30', '#86b048', '#5c8c34']), s, a, i % 2 ? 1 : -1, { dreh: rnd() * 6, mass: [m, m * rr(.35, .55), m * rr(1, 1.4)] }); }
        for (let i = 0; i < 9; i++) { const h = haut(rr(.2, .78), rr(.3, .6), i % 2 ? 1 : -1, .002), d = V(rr(-.2, .2), rr(.35, .6), rr(.1, .4)); ranke([h.p, h.p.clone().addScaledVector(d, .55).add(V(0, .06, -.04)), h.p.clone().add(d)], t => .0032 * (1 - t * .9), pick(['#7fae3f', '#a4c655']), .008, 5, 4); }
        // Seerosenblatt mit Blüte, schief wie ein Hut
        const lil = { hoch: .55, ab: .012, roll: -.12 }, bl = new THREE.CylinderGeometry(1, .94, .10, 22, 1, false, .28, TAU - .56);
        auf(bl, '#5fa04a', .300, .20, 1, { ...lil, dreh: .9, mass: [.066, .066, .066] });
        for (let i = 0; i < 7; i++) { const w = .55 + i / 6 * (TAU - 1.1) + .9; auf(new THREE.BoxGeometry(1, 1, 1), '#a8cf6a', .300, .20, 1, { ...lil, dreh: w, pos: [0, .0040, .030], mass: [.0026, .0016, .050] }); }
        for (const [n, r, k, c] of [[7, .021, -.45, '#ffd9e4'], [5, .014, -1.0, '#fff6f0']]) for (let i = 0; i < n; i++) auf(kugel(6, 5), c, .300, .20, 1, { ...lil, dreh: i / n * TAU, pos: [0, .010 + (k < -.8 ? .008 : 0), r * .8], mass: [r * .42, r * (k < -.8 ? .85 : .40), r * .62] });
        auf(kugel(7, 5), '#ffc531', .300, .20, 1, { ...lil, pos: [0, .020, 0], mass: [.007, .008, .007] });
        // Pilze in zwei Grüppchen, dazu je einer an der Flanke
        for (const [s, a, q, m, k] of [[.640, .16, 1, 1.65, .10], [.695, .34, 1, 1.05, -.15], [.655, .40, -1, 1.2, .1], [.205, .24, -1, 1.25, -.1], [.180, .32, 1, 1.1, .12], [.385, .56, -1, 1, 0], [.375, .62, 1, .95, .1]]) {
          const o = { hoch: .75, roll: k * q }; auf(new THREE.CylinderGeometry(.75, 1, 1, 8, 1), '#f6e8cc', s, a, q, { ...o, pos: [0, .018 * m, 0], mass: [.0095 * m, .044 * m, .0095 * m] });
          auf(new THREE.SphereGeometry(1, 12, 5, 0, TAU, 0, PI * .56), '#d8432e', s, a, q, { ...o, pos: [0, .036 * m, 0], mass: [.030 * m, .026 * m, .030 * m] });
          for (let i = 0; i < 6; i++) { const w = i * 2.4, u = i ? .85 : .1; auf(kugel(6, 4), '#fff4e0', s, a, q, { ...o, pos: [Math.cos(w) * Math.sin(u) * .029 * m, (.036 + Math.cos(u) * .0255) * m, Math.sin(w) * Math.sin(u) * .029 * m], mass: [.0055 * m, .0036 * m, .0055 * m] }); }
        }
      },
      siggi() {
        const [r0, , rh] = A.rf, y0 = K.T(r0), fuss = V(0, y0 - .012, r0 - .497).multiplyScalar(Z), spitze = V(0, y0 + rh + .052, r0 - .497).multiplyScalar(Z);
        ranke([fuss, fuss.clone().lerp(spitze, .5), spitze], t => .0082 - .003 * t, '#8a5a34', 0, 4, 7); dazu(kugel(8, 6), '#e8b23a', C.mat4(spitze.x, spitze.y, spitze.z, 0, 0, 0, .10, .10, .10));
        for (const k of [.2, .5, .8]) dazu(new THREE.TorusGeometry(.105, .026, 5, 10), '#f0e2c0', new THREE.Matrix4().makeRotationX(PI / 2).setPosition(fuss.clone().lerp(spitze, k)));
        // Wimpel mit Schwalbenschwanz
        const w = new THREE.BoxGeometry(.035, .60, 1.5, 1, 2, 9), p = w.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getZ(i) / 1.5 + .5, m = Math.abs(p.getY(i)) < .05; p.setY(i, p.getY(i) * (1 - t * .45)); if (m && t > .95) p.setZ(i, p.getZ(i) - .42); } w.computeVertexNormals();
        dazu(w, '#d2452f', C.mat4(0, spitze.y - .36, spitze.z + .80), (q, i) => clamp((q.getZ(i) - spitze.z) / 1.5, 0, 1) * .28);
        // Taue vom Mast zum Rücken
        const tau = (a, b) => ranke([a, a.clone().lerp(b, .5).add(V(0, -.07, 0)), b], .0020, '#e8d6ac', 0, 6, 4); tau(spitze.clone().add(V(0, -.75, 0)), haut(.150, .10, 1, .002).p);
        braue('#2c3f5c', 1.05, 1.25, .0050, 1); braue('#2c3f5c', 1.05, 1.25, .0050, -1);
      },
      bernd() {
        braue('#16275e', .95, 1.55, .0060, 1); braue('#16275e', .95, 1.55, .0060, -1);
        // Blitzkamm vor der Rückenflosse: steht vor Spannung zu Berge
        for (const [s, l] of [[.150, .040], [.195, .056], [.245, .068], [.300, .058], [.350, .044]]) { const f = new THREE.Shape([[-.30, 0], [.30, 0], [.10, .42], [.42, .42], [-.02, 1], [.02, .56], [-.32, .56]].map(p => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(f, { depth: .16, bevelEnabled: false }); g.translate(0, 0, -.08); g.rotateY(-PI / 2); auf(g, '#ffd927', s, 0, 1, { ab: -.006, kipp: .18, mass: [l * .8, l, l * .95] }); }
      },
      frieda() {
        wimpern('#2c1214', 3, .015);
        // Flammenkamm hinter dem Buckel
        for (const [s, l, c] of [[.255, .050, '#ff7a14'], [.300, .072, '#ffb01e'], [.345, .084, '#ff7a14'], [.390, .070, '#ffb01e'], [.660, .044, '#ff7a14'], [.695, .036, '#ffb01e']]) { const h = haut(s, 0, 1, -.008).p, d = [h, h.clone().add(V(0, l * .55 * Z, l * .10 * Z)), h.clone().add(V(0, l * .85 * Z, l * .55 * Z)), h.clone().add(V(0, l * 1.25 * Z, l * .80 * Z))]; ranke(d, t => l * .24 * Math.sin(PI * clamp(.30 + t * .70, 0, 1)) + .0006, c, .012, 9, 6); }
      }
    })[promi]();
    const g = C.merge(teile); g.scale(1 / Z, 1 / Z, 1 / Z); const t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setX(i, t.getX(i) / Z); return g;
  }

  // Kleine Zackenfunken rund um Blitz-Bernd, ein Zeichenaufruf
  function funken(THREE, C, l, mats, u) {
    const q = l.funken || (l.funken = (() => { const g = new THREE.InstancedBufferGeometry(), n = 9, a = new Float32Array(n * 4); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (let i = 0; i < n; i++) a.set([(i * .618) % 1, (i * .382 + .1) % 1, i / n, .7 + (i * .37) % .6], i * 4); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; return g; })());
    const f = l.funkenfarbe || (l.funkenfarbe = [C.welt.farbe('#fff3a0'), C.welt.farbe('#8fe6ff'), C.welt.farbe('#1c2c60')]);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: C.time, c1: f[0], c2: f[1], ink: f[2], uAm: u.uAm },
      vertexShader: `attribute vec4 iA;uniform float uT,uAm;varying vec2 c;varying float k,f;
       void main(){c=position.xy;f=step(.5,iA.y);float w=uT*(.75+iA.y*.4+uAm*.5)+iA.z*7.,t=fract(w),n=floor(w),z=fract(iA.x+n*.371)-.5,a=6.2832*fract(iA.y+n*.23);
        k=smoothstep(0.,.08,t)*smoothstep(.42,.22,t);float R=.15*(1.-1.6*z*z);vec4 mv=modelViewMatrix*vec4(cos(a)*R*.7,sin(a)*R,z*.95,1.);float s=length(modelViewMatrix[0].xyz),g=max(.050*s,-mv.z*.0085)*iA.w*step(.01,k),r=a+n;
        mv.xy+=mat2(cos(r),sin(r),-sin(r),cos(r))*position.xy*g;gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `uniform vec3 c1,c2,ink;varying vec2 c;varying float k,f;
       void main(){float x=c.x*1.1,z=abs(fract(x*1.5+.25)-.5)*2.-.5,d=abs(c.y-z*.7)*.72,e=1.-smoothstep(.55,1.,abs(c.x)),w=fwidth(c.y)+.02,a=smoothstep(.26*e+w,.26*e-w,d),i=smoothstep(.13*e+w,.13*e-w,d);
        a*=step(.02,e)*k;if(a<.02)discard;gl_FragColor=vec4(mix(ink,mix(c1,c2,f),i),a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
       }`
    });
    const s = new THREE.Mesh(q, m); s.frustumCulled = false; s.renderOrder = 8; mats.push(m); return s;
  }
  /* ---------- Fisch ---------- */
  const lager = new WeakMap(); // je C: Geometrien und Texturen
  const holen = C => { let l = lager.get(C); if (!l) lager.set(C, l = { geo: {}, tex: {}, zub: {} }); return l; };
  // Schwimmbewegung: Mittellinie verschieben, Querschnitte mitdrehen
  const BIEGEN = `uniform float uPh,uAm;
   float bieg(float z){float q=z+.5;return uAm*((.010+.085*q*q)*sin(q*5.6-uPh)+.012*sin(uPh)*(1.-q));}
   vec4 biegung(float z){float a=bieg(z),d=(bieg(z+.01)-bieg(z-.01))*50.,l=inversesqrt(1.+d*d);return vec4(a,d*l,l,0.);}
   vec3 biegP(vec3 p){vec4 b=biegung(p.z);return vec3(b.x+p.x*b.z,p.y,p.z-p.x*b.y);}
   vec3 biegN(vec3 n,float z){vec4 b=biegung(z);return vec3(n.x*b.z+n.z*b.y,n.y,n.z*b.z-n.x*b.y);}`;
  // Gleicht das goldene Sonnenlicht etwas aus, damit Silber und Violett nicht braun werden
  const KUEHL = { aesche: [.90, .96, 1.36], silberlachs: [.98, 1.10, 1.62], koenigslachs: [1.0, 1.06, 1.36] };
  const FLAP = 'transformed.y+=aF*.018*sin(uPh*.8)*(.4+uAm);transformed.x+=aF*.012*sign(position.x+.00001)*step(.002,abs(position.x))*cos(uPh*.8)+(1.-step(.002,abs(position.x)))*aF*.02*sin(uPh-3.)*uAm;';

  window.makeFish = function ({ THREE, C, art, cm, shiny, promi }) {
    promi = window.PROMIS[promi] ? promi : null; if (promi) art = window.PROMIS[promi].art;
    if (!ARTEN[art]) art = 'regenbogen';
    const sterne = shiny; if (promi) shiny = false; // eine Berühmtheit behält ihre eigene Bemalung
    const l = holen(C), gk = promi || art, geo = l.geo[gk] || (l.geo[gk] = geometrien(THREE, formVon(art, promi))), tk = promi || art + (shiny ? '*' : ''), tx = l.tex[tk] || (l.tex[tk] = malkasten(THREE, C, art, shiny, promi));
    const u = { uPh: { value: (cm * 1.7) % TAU }, uAm: { value: .1 }, tG: { value: tx.glow }, uK: { value: C.V(...(KUEHL[art] || [.97, 1, 1.12])) } }, mats = [], pal = window.FISCH_FARBEN[art].shiny;
    const biege = (m, kopf, main, key, frag) => { // hängt sich hinter C.patch
      const alt = m.onBeforeCompile;
      m.onBeforeCompile = (s, r) => {
        if (alt) alt.call(m, s, r); Object.assign(s.uniforms, u); if (!s.uniforms.uT) s.uniforms.uT = C.time;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vK;' + kopf + BIEGEN)
          .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal=biegN(objectNormal,position.z);')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=position;' + main + 'transformed=biegP(transformed);');
        if (frag) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vK;uniform sampler2D tG;uniform vec3 uK;' + (shiny || GLUEHT[promi] ? 'uniform float uT;' : '') + (promi === 'bernd' ? 'uniform vec3 uLi;' : '')).replace('#include <opaque_fragment>', frag + '\n#include <opaque_fragment>');
      };
      m.customProgramCacheKey = () => 'fisch' + key; mats.push(m); return m;
    };
    // Nasser Glanz, bei Shinys dazu Leuchtmuster, wandernder Schimmer und Farbkante
    const glanz = (k, haut) => `
     vec3 vN=normalize(vViewPosition);
     #if NUM_DIR_LIGHTS>0
      float gl=dot(normal,normalize(directionalLights[0].direction+vN))+sin(vK.z*190.)*.0016+sin(vK.z*67.+vK.y*90.)*.0026;
      outgoingLight*=uK;outgoingLight+=vec3(1.,.96,.84)*(smoothstep(.9900,.9925,gl+sin(vK.z*31.+vK.y*40.)*.004)*${k}+smoothstep(.90,.99,gl)*${k}*.20);
     #endif
     ${shiny ? `float ra=1.-clamp(dot(normal,vN),0.,1.),we=vK.z*1.5+vK.y*1.1+vK.x*.6;
      vec3 rg=.5+.5*cos(6.2832*(we*1.4-uT*.22+ra*.7+vec3(0.,.33,.67)));
      outgoingLight=max(outgoingLight,diffuseColor.rgb*.62);
      ${haut ? 'outgoingLight+=texture2D(tG,vMapUv).rgb*(.75+.35*sin(uT*3.2+vK.z*14.));' : ''}
      outgoingLight=mix(outgoingLight,outgoingLight*.55+rg*.62,.16+.5*smoothstep(.45,.95,ra));
      float ba=fract(we-uT*.38);outgoingLight+=(rg*.35+.55)*(smoothstep(.0,.05,ba)*smoothstep(.13,.07,ba)*.62+smoothstep(.17,.18,ba)*smoothstep(.205,.195,ba)*.5);` : GLUEHT[promi] ? GLUEHT[promi][haut ? 0 : 1] : ''}`;
    const sk = shiny ? 's' : GLUEHT[promi] ? promi : 'n'; if (promi === 'bernd') u.uLi = C.welt.uLicht;
    const haut = biege(C.toon({ map: tx.haut, vertexColors: false }), '', '', 'h' + sk, glanz('.62', true));
    const flo = biege(C.toon({ map: tx.flossen, vertexColors: false, side: THREE.DoubleSide, transparent: true, alphaTest: .32 }), 'attribute float aF;', FLAP, 'f' + sk, glanz('.16', false));
    const linie = biege(new THREE.MeshBasicMaterial({ color: shiny ? new THREE.Color(pal[0]).lerp(new THREE.Color('#1a1030'), .72) : C.S.colors.ink, side: THREE.BackSide }), 'attribute vec3 hull;', 'transformed+=hull*.0036;', 'l');
    const tiefe = (m, k, v, key) => biege(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, ...m }), k, v, key);
    const inner = new THREE.Group(), leib = new THREE.Mesh(geo.leib, haut), rand = new THREE.Mesh(geo.leib, linie), flossen = new THREE.Mesh(geo.flossen, flo);
    leib.customDepthMaterial = tiefe({}, '', '', 'dh'); flossen.customDepthMaterial = tiefe({ map: tx.flossen, alphaTest: .32 }, 'attribute float aF;', FLAP, 'df');
    leib.castShadow = leib.receiveShadow = flossen.castShadow = true; for (const m of [leib, rand, flossen]) m.frustumCulled = false;
    flossen.renderOrder = 1; inner.add(leib, rand, flossen);
    if (promi && ZUBEHOER[promi]) { // Bart, Haken, Moos und Co.: ein Netz samt Umriss, schwimmt mit dem Körper mit
      const z = l.zub[promi] || (l.zub[promi] = zubehoer(THREE, C, formVon(art, promi), promi)), weh = 'float we=uv.x*(.6+uAm);transformed.x+=we*sin(uPh*.8-uv.y*5.+position.z*18.);transformed.z+=we*.5*cos(uPh*.6-uv.y*4.);';
      const zm = biege(C.toon(), '', weh, 'z', `#if NUM_DIR_LIGHTS>0
        outgoingLight*=mix(vec3(1.),uK,.5);
       #endif`), zl = biege(new THREE.MeshBasicMaterial({ side: THREE.BackSide }), 'attribute vec3 hull;', weh + 'transformed+=hull*.0030;', 'zl'); zl.color = linie.color;
      const a = new THREE.Mesh(z, zm), b = new THREE.Mesh(z, zl); a.castShadow = a.receiveShadow = true; a.customDepthMaterial = tiefe({}, '', weh, 'dz'); a.frustumCulled = b.frustumCulled = false; inner.add(a, b);
    }
    if (promi === 'bernd') inner.add(funken(THREE, C, l, mats, u));
    const group = new THREE.Group(), mouth = new THREE.Object3D(), L = cm / 100; inner.scale.setScalar(L); mouth.position.set(0, -.012 * L, -.495 * L); group.add(inner, mouth); group.name = 'fisch-' + tk;

    if (sterne) { // Funkelsterne rund um den Fisch, ein Zeichenaufruf
      const n = 20, q = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4), rnd = C.random(77 + cm);
      q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
      for (let i = 0; i < n; i++) a.set([(i * .618) % 1, (i + rnd()) / n, rnd(), .6 + rnd() * .7], i * 4);
      q.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); q.instanceCount = n;
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { uT: C.time, c1: { value: new THREE.Color(pal[3]) }, c2: { value: new THREE.Color(pal[1]) }, ink: { value: new THREE.Color(pal[0]).lerp(new THREE.Color('#1a1030'), .5) } },
        vertexShader: `attribute vec4 iA;uniform float uT;varying vec2 c;varying float k,f;
         void main(){c=position.xy*1.25;f=step(.5,iA.z);float w=uT*(.35+iA.z*.3)+iA.x*9.,t=fract(w),n=floor(w),z=fract(iA.x+n*.371)-.5,a=6.2832*(iA.y+n*.23)+uT*.25;
          float R=(.13+.10*iA.z)*(1.-1.3*z*z);vec3 p=vec3(cos(a)*R*.85,sin(a)*R+.02+t*.05,z*1.08);k=sin(t*3.1416);
          vec4 mv=modelViewMatrix*vec4(p,1.);float s=length(modelViewMatrix[0].xyz),g=max(.036*s,-mv.z*.0062)*iA.w*k;
          float r=.35*sin(uT+iA.x*20.);mv.xy+=mat2(cos(r),sin(r),-sin(r),cos(r))*position.xy*1.25*g;gl_Position=projectionMatrix*mv;}`,
        fragmentShader: `uniform vec3 c1,c2,ink;varying vec2 c;varying float k,f;
         void main(){vec2 q=abs(c);float d=pow(q.x,.52)+pow(q.y,.52),w=fwidth(d)+.02,r=length(c);
          float a=smoothstep(1.12+w,1.12-w,d),i=smoothstep(.93+w,.93-w,d);if(a<.02)discard;
          vec3 b=mix(mix(c1,c2,f),vec3(1.,1.,.94),smoothstep(.5,.12,r)*.9+.25);gl_FragColor=vec4(mix(ink,b,i),a*smoothstep(0.,.25,k));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
         }`
      });
      const s = new THREE.Mesh(q, m); s.frustumCulled = false; s.renderOrder = 8; mats.push(m); s.userData.geo = q; inner.add(s);
    }
    let am = .1;
    return {
      group, mouth,
      update(dt, wriggle = 0) {
        const z = .10 + .95 * clamp(wriggle, 0, 1); am += (z - am) * Math.min(1, dt * 6);
        u.uAm.value = am; u.uPh.value = (u.uPh.value + dt * (2.2 + am * 11)) % (TAU * 5); // 5 Runden: auch das 0,8-fache schließt glatt
      },
      dispose() { group.removeFromParent(); mats.forEach(m => m.dispose()); inner.children.forEach(o => o.userData.geo && o.userData.geo.dispose()); }
    };
  };

  /* ---------- Schnur und Pose ---------- */
  window.makeTackle = function ({ THREE, C }) {
    const group = new THREE.Group(), col = C.S.colors, N = 56; group.name = 'angelzeug';
    const lp = [], li = []; for (let i = 0; i <= N; i++) { lp.push(i / N, -1, 0, i / N, 1, 0); if (i) { const a = i * 2 - 2; li.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setIndex(li);
    const uL = { uT: { value: 0 }, A: { value: C.V(0, 2, 0) }, B: { value: C.V(0, 0, -5) }, uS: { value: .3 }, uW: { value: -1e9 }, hell: C.welt.farbe('#fff8e2'), dunkel: C.welt.farbe('#3a2a26') };
    // Band mit fester Bildschirmbreite: heller Kern, dunkler Rand. Breite in Bildhöhen, dadurch unabhängig von der Auflösung
    const line = new THREE.Mesh(lg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: uL,
      vertexShader: `uniform float uT,uS,uW;uniform vec3 A,B;varying float e;
       vec3 P(float t){float d=distance(A,B),h=4.*t*(1.-t),s=uS*uS*.07+uS*.05+.004,st=1.-smoothstep(0.,.22,uS);
        vec3 p=mix(A,B,t);p.y-=h*s*d;float w=sin(t*12.566)*sin(uT*71.)+.6*sin(t*21.99)*sin(uT*97.);
        vec3 q=normalize(vec3(B.z-A.z,.0001,A.x-B.x));p+=(q*.6+vec3(0.,1.,0.))*w*.0005*d*st;
        p+=q*uS*h*.02*d*sin(uT*1.1+t*5.);if(uW>-1e8){float g=min(uW,min(A.y,B.y)),o=p.y-g;p.y=g+.5*(o+sqrt(o*o+.012*h));}return p;}
       void main(){float t=position.x;vec4 a=projectionMatrix*viewMatrix*vec4(P(t),1.),b=projectionMatrix*viewMatrix*vec4(P(t+(t<.5?.01:-.01)),1.);
        float as=projectionMatrix[1][1]/projectionMatrix[0][0];vec2 d=(b.xy/max(b.w,.05)-a.xy/max(a.w,.05))*vec2(as,1.)*(t<.5?1.:-1.);d=length(d)>1e-6?normalize(d):vec2(1.,0.);
        float w=max(.0052,.0030*projectionMatrix[1][1]/max(a.w,.05));e=position.y;a.xy+=vec2(-d.y/as,d.x)*w*position.y*a.w;gl_Position=a;}`,
      fragmentShader: `uniform vec3 hell,dunkel;varying float e;void main(){float r=abs(e),w=fwidth(e);
        gl_FragColor=vec4(mix(hell,dunkel,smoothstep(.56-w*.5,.56+w*.5,r)),smoothstep(1.,1.-w*1.2,r)*mix(1.,.62,step(.56,r)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
       }`
    }));
    line.name = 'schnur'; line.frustumCulled = false; line.renderOrder = 7;

    // Pose, 0,3 m hoch, Wasserlinie bei y = 0
    const bobber = new THREE.Object3D(), kind = new THREE.Group(), top = new THREE.Object3D(); bobber.name = 'pose'; bobber.add(kind); group.add(line, bobber);
    const dreh = (pts, c) => C.prep(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 20), c), bogen = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const w = lerp(a, b, i / n); return [Math.max(0, Math.sin(w)) * .080, .022 - Math.cos(w) * .088]; });
    const rot = '#d8301f', weiss = '#fff4de', dunkel = '#4a2a22';
    const pg = C.merge([dreh([[0, -.115], [.010, -.112], [.014, -.060]], dunkel), dreh(bogen(.12, PI * .52, 8), weiss), dreh([[.0795, .025], [.0835, .027], [.0835, .039], [.0785, .041]], dunkel), dreh(bogen(PI * .57, PI - .16, 7), rot),
      dreh([[.017, .100], [.017, .122], [.008, .128]], weiss), dreh([[.0065, .12], [.0055, .205], [0, .206]], dunkel), dreh([[0, .186], [.012, .190], [.0165, .202], [.012, .214], [0, .218]], '#ff7a1e')]);
    const uY = { value: 0 }, fern = 'float gf=clamp(distance(cameraPosition,modelMatrix[3].xyz)/8.5,1.,2.);transformed=transformed*gf+(gf-1.)*(transpose(mat3(modelMatrix))*vec3(0.,uY,0.));', om = C.outline(.0085), oc = om.onBeforeCompile; // wächst ab 8,5 m mit, damit sie lesbar bleibt
    om.onBeforeCompile = s => { oc(s); s.uniforms.uY = uY; s.vertexShader = 'uniform float uY;\n' + s.vertexShader.replace('#include <project_vertex>', fern + '\n#include <project_vertex>'); }; om.customProgramCacheKey = () => 'poserand';
    const koerperM = new THREE.Mesh(pg, C.toon({ emissive: '#ffffff', emissiveIntensity: .05 }, { vert: 'uniform float uY;', vertMain: fern, uniforms: { uY }, key: 'pose' })), rand = new THREE.Mesh(pg, om); koerperM.castShadow = true; top.position.y = .21; kind.add(koerperM, rand, top);

    // Ringe und Kielwelle liegen flach auf dem Wasser
    const uR = { uP: { value: 0 }, uA: { value: 0 }, uR: { value: .5 }, uK: { value: 0 }, uT: uL.uT, cF: C.welt.farbe(col.foam), cD: C.welt.farbe(col.waterDeep) };
    const ringe = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2).rotateX(-PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: uR,
      vertexShader: 'varying vec2 p;void main(){p=position.xz;float gf=clamp(distance(cameraPosition,modelMatrix[3].xyz)/8.5,1.,2.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position*gf,1.);}',
      fragmentShader: `uniform float uP,uA,uR,uK,uT;uniform vec3 cF,cD;varying vec2 p;
       void main(){float r=length(p),an=atan(p.y,p.x),fw=max(fwidth(r),.0005),a=0.,s=0.;r+=.012*sin(an*5.+uT)+.008*sin(an*9.-uT*1.7);
        for(int i=0;i<3;i++){float f=fract(uP+float(i)/3.),R=mix(.07,uR,f),w=max(mix(.022,.010,f),fw*.8),k=(1.-f)*smoothstep(0.,.12,f)*smoothstep(-.75,-.2,sin(an*3.+float(i)*2.1+uP*2.));
         a=max(a,smoothstep(w*1.5,w*.6,abs(r-R))*k);s=max(s,smoothstep(w*2.4,w,abs(r-R-w*1.9))*k);}
        a*=uA;s*=uA*.5;float d=smoothstep(.105,.085,r)*.8*uA;a=max(a,d*.6);
        // Kielwelle hinter der Pose (+z)
        float z=p.y+.05,V=abs(abs(p.x)-z*.36-.03),wv=max(.030,fw)*(1.+z*.5),kw=step(0.,z)*smoothstep(1.45,.15,z)*uK;
        a=max(a,smoothstep(wv,wv*.4,V+.012*sin(z*24.-uT*16.))*kw);a=max(a,smoothstep(.12+z*.12,.02,abs(p.x))*smoothstep(-.1,.25,sin(z*15.-uT*13.+p.x*9.))*kw*.7*smoothstep(1.,.2,z));
        float o=max(a,s);if(o<.01)discard;gl_FragColor=vec4(mix(cD,cF,a/max(a+s*.6,.001)),min(o,1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
       }`
    }));
    ringe.position.y = .012; ringe.renderOrder = 4; bobber.add(ringe);

    let state = 'float', st = 0, fremd = false, T = 0, sicht = true; const alt = C.V(0, 0, 0), v = C.V(0, 0, 0), jetzt = C.V(0, 0, 0); let erst = true, kurs = 0;
    const ziel = { y: 0, rx: 0, rz: 0 }, ist = { y: 0, rx: 0, rz: 0 };
    // je Zustand: Ringstärke, Radius, Tempo
    const RING = { fly: [0, .3, .5], float: [.42, .42, .38], nibble: [.85, .62, .95], bite: [1, 1.25, 1.5], fight: [.55, .7, 1.8] };
    function setBobber(s, t) { if (!RING[s]) return; if (s !== state) { state = s; st = 0; if (s === 'fly') uR.uA.value = 0; } fremd = Number.isFinite(t); if (fremd) st = t; }
    function update(dt) {
      T += dt; if (!fremd) st += dt; uL.uT.value = T % 1000;
      bobber.getWorldPosition(jetzt); if (erst || dt <= 0) { alt.copy(jetzt); erst = false; } else { v.lerp(alt.sub(jetzt).multiplyScalar(-1 / dt), Math.min(1, dt * 8)); alt.copy(jetzt); }
      uL.uW.value = state === 'fly' ? -1e9 : jetzt.y + .015; // lose Schnur legt sich aufs Wasser
      const tempo = Math.hypot(v.x, v.z); let hart = 9;
      ziel.y = Math.sin(T * 1.7) * .010 + Math.sin(T * 2.9 + 1) * .005; ziel.rx = Math.sin(T * 1.3) * .09; ziel.rz = Math.cos(T * 1.05) * .10;
      if (state === 'fly') { kind.rotation.set(st * 11, 0, st * 6.5); kind.position.y = 0; ist.y = 0; ist.rx = .5; ist.rz = .3; }
      else {
        if (state === 'nibble') { const k = st % 1.25, stoss = Math.max(0, Math.sin(k * 15)) * (k < .63 ? 1 : 0); ziel.y -= stoss * .068; ziel.rx += stoss * .30; hart = 26; }
        else if (state === 'bite') { const z = sst(0, .13, st), ruck = .5 + .5 * Math.sin(st * 9); ziel.y = -z * (.135 + .055 * ruck); ziel.rx = z * (.35 + .2 * Math.sin(st * 13)); ziel.rz = z * .25 * Math.sin(st * 11); hart = 30; }
        else if (state === 'fight') { ziel.y = -.062 + Math.sin(T * 12) * .016; ziel.rx = -.55 + Math.sin(T * 9) * .12; ziel.rz = Math.sin(T * 7) * .2; hart = 14; }
        const k = Math.min(1, dt * hart); for (const q in ist) ist[q] += (ziel[q] - ist[q]) * k;
        kind.position.y = ist.y; kind.rotation.set(ist.rx, 0, ist.rz);
      }
      uY.value = kind.position.y;
      if (tempo > .12) kurs = Math.atan2(-v.x, -v.z); // Fahrtrichtung zeigt nach -z
      const kampf = state === 'fight'; ringe.rotation.y = kampf ? kurs : 0; if (kampf) { kind.rotation.order = 'YXZ'; kind.rotation.y = kurs; }
      const [a, r, s] = RING[state], k = Math.min(1, dt * 5); uR.uA.value += (a - uR.uA.value) * k; uR.uR.value += (r - uR.uR.value) * k; uR.uP.value += dt * s; uR.uK.value += ((kampf ? clamp(tempo * 1.4, .35, 1) : 0) - uR.uK.value) * k;
      ringe.visible = uR.uA.value > .01;
    }
    return {
      group, bobber, top, setBobber, update,
      setLine(from, to, slack = 0) { uL.A.value.copy(from); uL.B.value.copy(to); uL.uS.value = clamp(slack, 0, 1); },
      show(an) { sicht = !!an; group.visible = sicht; erst = true; }
    };
  };

  /* ---------- Fischschatten: Das Wasser ist deckend, deshalb liegt er als dunkler Fleck knapp darauf ---------- */
  window.makeFishShadow = function ({ THREE, C }) {
    const u = { uT: { value: 0 }, uO: { value: 1 }, uPr: { value: 0 }, gold: C.welt.farbe('#ffdf7a'), col: { value: new THREE.Color(C.S.colors.waterDeep).lerp(new THREE.Color('#0d1c24'), .72) } };
    const g = new THREE.PlaneGeometry(.62, 1.24).rotateX(-PI / 2), m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, uniforms: u,
      vertexShader: 'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform float uT,uO,uPr;uniform vec3 col,gold;varying vec2 p;
       float el(vec2 q,vec2 r){return (length(q/r)-1.)*min(r.x,r.y);}
       void main(){float q=p.y+.5;vec2 c=p;c.x-=(.012+.085*q*q)*sin(q*5.6-uT*5.)+.010*sin(p.y*22.+uT*2.3);c.y+=.008*sin(p.x*30.+uT*1.9);
        float k=clamp(q,0.,1.),w=.105*pow(max(sin(3.1416*pow(k,.62)),0.),.75)*step(q,1.)*step(0.,q)+.016*step(.7,k)*step(k,.95);
        float d=(abs(c.x)-w)*.8;
        float t=clamp((q-.82)/.2,0.,1.);d=min(d,max(abs(c.x)-.012-.095*t,abs(q-.92)-.09+.05*(1.-smoothstep(0.,.09,abs(c.x)))*step(.9,q)));   // Schwanz
        vec2 f=vec2(abs(c.x)-.115,q-.34);d=min(d,el(mat2(.76,.65,-.65,.76)*f,vec2(.034,.085)));                                                // Brustflossen
        float a=smoothstep(.030,-.030,d)*.74+smoothstep(.085,-.02,d)*.14;vec3 f3=col;
        if(uPr>.5){a=smoothstep(.022,-.022,d)*.88+smoothstep(.085,-.02,d)*.10; // Vorbote: dunkler, wandernder Goldsaum und ein paar Funken
         float g=smoothstep(.020,.004,abs(d-.004))*(.22+.78*pow(.5+.5*sin(q*9.-uT*2.6),4.));vec2 z=p*17.+vec2(0.,uT*.35),i=floor(z);float h=fract(sin(dot(i,vec2(12.99,78.23)))*43758.5);
         g=max(g,smoothstep(.34,.05,length(fract(z)-.5))*step(.72,h)*pow(.5+.5*sin(uT*2.4+h*40.),6.)*smoothstep(.0,-.03,d));f3=mix(col*.45,gold,g);a=max(a,g*.9);}
        a*=uO;if(a<.004)discard;gl_FragColor=vec4(f3,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
       }`
    });
    const mesh = new THREE.Mesh(g, m), group = new THREE.Group(); mesh.position.y = .004; mesh.renderOrder = 3; mesh.name = 'fischschatten'; group.add(mesh);
    return { group, update(dt) { u.uT.value += dt; }, setOpacity(o) { u.uO.value = clamp(o, 0, 1); }, setPromi(an) { u.uPr.value = an ? 1 : 0; mesh.scale.setScalar(an ? 1.22 : 1); }, dispose() { group.removeFromParent(); g.dispose(); m.dispose(); } };
  };
})();
