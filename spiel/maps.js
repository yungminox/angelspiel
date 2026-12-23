/* maps.js - setzt window.MAPS (3 Karten). Klassisches Script, ES5, ohne Abhaengigkeiten.
 * Alles deterministisch (fester Seed), damit Client und Server spaeter dieselbe Welt berechnen.
 * Welt: x/z von -110 bis 110, y oben, 1 Einheit = 1 m. Norden = -z, Fluss laeuft nach +z.
 */
(function (root) {
  'use strict';

  // ---------- Mathe & Rauschen ----------
  var STEP = 1.2; // halbe Tiefe einer Wasserfallstufe in z
  var sqrt = Math.sqrt, abs = Math.abs, floor = Math.floor;

  function clamp01(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function smooth(a, b, v) { var t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hyp(a, b) { return sqrt(a * a + b * b); }
  function smin(a, b, k) {
    if (k < 0.01) return a < b ? a : b;
    var h = k - abs(a - b);
    return (a < b ? a : b) - (h > 0 ? h * h / (4 * k) : 0);
  }

  function makeNoise(seed) {
    var perm = [], val = [], s = seed, i, j, t;
    function next() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (i = 0; i < 256; i++) { perm[i] = i; val[i] = next(); }
    for (i = 255; i > 0; i--) { j = floor(next() * (i + 1)); t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
    return function (x, z) { // Value Noise, 0..1
      var ix = floor(x), iz = floor(z), fx = x - ix, fz = z - iz;
      fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
      var p0 = perm[ix & 255], p1 = perm[(ix + 1) & 255];
      var a = val[perm[(p0 + iz) & 255]], b = val[perm[(p1 + iz) & 255]];
      var c = val[perm[(p0 + iz + 1) & 255]], d = val[perm[(p1 + iz + 1) & 255]];
      a += (b - a) * fx; c += (d - c) * fx;
      return a + (c - a) * fz;
    };
  }

  function segDist(x, z, a, b) {
    var dx = b[0] - a[0], dz = b[1] - a[1];
    var t = clamp01(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz));
    return hyp(x - a[0] - dx * t, z - a[1] - dz * t);
  }

  // Catmull-Rom-Kurve durch pts ([x, z, ...weitere Werte]), alle "step" Meter abgetastet
  function curve(pts, step) {
    var fine = [], out = [], i, j, k, t;
    for (i = 0; i < pts.length - 1; i++) {
      var a = pts[i ? i - 1 : 0], b = pts[i], e = pts[i + 1], f = pts[i + 2 < pts.length ? i + 2 : i + 1];
      for (j = 0; j < 40; j++) {
        t = j / 40;
        var p = [];
        for (k = 0; k < b.length; k++) {
          p[k] = 0.5 * (2 * b[k] + (e[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * e[k] - f[k]) * t * t +
            (3 * b[k] - a[k] - 3 * e[k] + f[k]) * t * t * t);
        }
        fine.push(p);
      }
    }
    fine.push(pts[pts.length - 1].slice(0));
    var len = 0, at = [0], m;
    for (i = 1; i < fine.length; i++) { len += hyp(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]); at[i] = len; }
    m = Math.max(1, Math.round(len / step));
    for (i = 0, j = 1; i <= m; i++) {
      var s = len * i / m;
      while (j < fine.length - 1 && at[j] < s) j++;
      t = clamp01((s - at[j - 1]) / (at[j] - at[j - 1]));
      p = [];
      for (k = 0; k < fine[j].length; k++) p[k] = lerp(fine[j - 1][k], fine[j][k], t);
      out.push(p);
    }
    return out;
  }

  // Glatte Kurve (kubischer B-Spline) durch die Naehe der Stuetzpunkte, alle "step" Meter: [x, z, dx, dz]
  function spline(P, step) {
    var fine = [], out = [], i, j, t, k, n = P.length;
    for (i = -1; i < n; i++) {
      var q = [P[Math.max(0, i - 1)], P[Math.max(0, i)], P[Math.min(n - 1, i + 1)], P[Math.min(n - 1, i + 2)]];
      for (j = 0; j < 60; j++) {
        t = j / 60;
        var b = [(1 - t) * (1 - t) * (1 - t) / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, t * t * t / 6], x = 0, z = 0;
        for (k = 0; k < 4; k++) { x += b[k] * q[k][0]; z += b[k] * q[k][1]; }
        fine.push([x, z]);
      }
    }
    var at = [0], len = 0, m, s, l;
    for (i = 1; i < fine.length; i++) { len += hyp(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]); at[i] = len; }
    m = Math.round(len / step);
    for (i = 0, j = 1; i <= m; i++) {
      s = len * i / m;
      while (j < fine.length - 1 && at[j] < s) j++;
      t = at[j] > at[j - 1] ? clamp01((s - at[j - 1]) / (at[j] - at[j - 1])) : 0;
      out.push([lerp(fine[j - 1][0], fine[j][0], t), lerp(fine[j - 1][1], fine[j][1], t)]);
    }
    for (i = 0; i <= m; i++) {
      var a = out[i ? i - 1 : 0], e = out[i < m ? i + 1 : m];
      l = hyp(e[0] - a[0], e[1] - a[1]); out[i][2] = (e[0] - a[0]) / l; out[i][3] = (e[1] - a[1]) / l;
    }
    out.step = len / m;
    return out;
  }

  // ---------- Kartenbau ----------
  function build(c) {
    var noise = makeNoise(c.seed);
    var top = c.falls[0];

    // Flussmitte: weiche Kurve durch Stuetzpunkte [z, x]
    function cx(z) {
      var p = c.river, i;
      if (z <= p[0][0]) return p[0][1];
      for (i = 1; i < p.length; i++) {
        if (z <= p[i][0]) return lerp(p[i - 1][1], p[i][1], smooth(p[i - 1][0], p[i][0], z));
      }
      return p[p.length - 1][1];
    }
    function hw(z) { return c.half * (1 + 0.12 * Math.sin(z * 0.13 + c.seed)); }

    // Mittellinie abgetastet; das obere Ende liegt 22 m noerdlich des hoechsten Falls
    var DZ = 1.5, z0 = top.z - 22 + hw(top.z - 22), px = [], pw = [], n = 0, zz;
    for (zz = z0; zz < (c.riverEnd || 135); zz += DZ) { px[n] = cx(zz); pw[n] = hw(zz); n++; }
    var ri = 0, rt = 0; // naechstes Flusssegment und Lage darauf (fuer flow)

    function riverDist(x, z) {
      var f = (z - z0) / DZ, i0 = floor(f);
      i0 = i0 < 0 ? 0 : i0 > n - 2 ? n - 2 : i0;
      // der naechste Punkt kann in z nicht weiter weg sein als die Flussmitte auf gleicher Hoehe
      var ez = z - (z0 + i0 * DZ), reach = hyp(x - px[i0], ez) / DZ + 1;
      var a = floor(f - reach), b = floor(f + reach) + 1, best = 1e9, w = c.half, i;
      ri = i0; rt = 0;
      if (a < 0) a = 0;
      if (b > n - 2) b = n - 2;
      for (i = a; i <= b; i++) {
        var dx = px[i + 1] - px[i], ox = x - px[i], oz = z - (z0 + i * DZ);
        var t = (ox * dx + oz * DZ) / (dx * dx + DZ * DZ);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        ox -= dx * t; oz -= DZ * t;
        var q = ox * ox + oz * oz;
        if (q < best) { best = q; w = pw[i] + (pw[i + 1] - pw[i]) * t; ri = i; rt = t; }
      }
      return sqrt(best) - w;
    }

    // ---------- Flussarme ----------
    // Jeder Arm ist eine eigene Kurve [x, z, halbe Breite]; er beginnt im Hauptfluss.
    var AS = 1.5, SPLIT = 14; // Abtastung; Strecke, auf der Tiefe und Tempo vom Fluss zum Arm wechseln
    var arms = (c.arms || []).map(function (A) {
      var p = curve(A.pts, AS), m = p.length, i, a, b, l;
      var o = { id: A.id, name: A.name, depth: A.depth, speed: A.speed, reeds: A.reeds, p: p, tan: [],
        d: 1e9, i: 0, t: 0, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, w: 0 };
      for (i = 0; i < m; i++) {
        a = p[i ? i - 1 : 0]; b = p[i < m - 1 ? i + 1 : i];
        l = hyp(b[0] - a[0], b[1] - a[1]);
        o.tan[i] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
        o.x0 = Math.min(o.x0, p[i][0]); o.x1 = Math.max(o.x1, p[i][0]);
        o.z0 = Math.min(o.z0, p[i][1]); o.z1 = Math.max(o.z1, p[i][1]);
        o.w = Math.max(o.w, p[i][2]);
      }
      o.chunks = []; // je 8 Segmente: Mitte, Umkreis samt Breite, Breite der Mitte, erstes und letztes Segment
      for (i = 0; i < m - 1; i += 8) {
        var e = Math.min(i + 8, m - 1), g = p[(i + e) >> 1], far = 0;
        for (l = i; l <= e; l++) far = Math.max(far, hyp(p[l][0] - g[0], p[l][1] - g[1]) + p[l][2]);
        o.chunks.push([g[0], g[1], far + 0.01, g[2], i, e]);
      }
      return o;
    }), near = [];
    var bodyD = 0; // Uferabstand von Hauptfluss, Becken und See ohne die Arme

    function armDist(A, x, z, limit) {
      // Rechteck um den Arm: weit entfernt lohnt die genaue Suche nicht
      var ex = x < A.x0 ? A.x0 - x : x > A.x1 ? x - A.x1 : 0, ez = z < A.z0 ? A.z0 - z : z > A.z1 ? z - A.z1 : 0;
      if (hyp(ex, ez) - A.w > limit) return 1e9;
      // erst grob ueber Abschnitte, dann nur die Abschnitte genau, die naeher sein koennen
      var p = A.p, C = A.chunks, m = C.length, best = 1e9, k, i;
      for (k = 0; k < m; k++) {
        var q = hyp(x - C[k][0], z - C[k][1]);
        near[k] = q - C[k][2];
        if (q - C[k][3] < best) best = q - C[k][3];
      }
      best += 1e-6;
      for (k = 0; k < m; k++) {
        if (near[k] > best) continue;
        for (i = C[k][4]; i < C[k][5]; i++) {
          var a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], ox = x - a[0], oz = z - a[1];
          var t = (ox * dx + oz * dz) / (dx * dx + dz * dz);
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          ox -= dx * t; oz -= dz * t;
          q = sqrt(ox * ox + oz * oz) - a[2] - (b[2] - a[2]) * t;
          if (q < best) { best = q; A.i = i; A.t = t; }
        }
      }
      return best;
    }

    // Gewichte von Hauptfluss [0] und Armen [1..] am zuletzt mit water() gefragten Punkt
    var wt = [1];
    function weigh() {
      var m = bodyD, i, s, q;
      for (i = 0; i < arms.length; i++) if (arms[i].d < m) m = arms[i].d;
      q = 3 - (bodyD - m); s = wt[0] = q > 0 ? q * q : 0;
      for (i = 0; i < arms.length; i++) { q = 3 - (arms[i].d - m); s += wt[i + 1] = q > 0 ? q * q : 0; }
      for (i = 0; i < wt.length; i++) wt[i] /= s;
      return wt;
    }
    function along(A) { return smooth(2, SPLIT, (A.i + A.t) * AS); } // 0 am Abzweig, 1 im eigentlichen Arm

    function armsOnly(x, z) { // im Sueden spielen See und Hauptfluss meist keine Rolle: spart ihre Berechnung
      var L = c.lake, m = 1e9, d = 1e9, i;
      for (i = 0; i < arms.length; i++) {
        arms[i].d = armDist(arms[i], x, z, m + 4);
        if (arms[i].d < m) m = arms[i].d;
      }
      // untere Schranke fuer den Abstand zu See und Hauptfluss
      if (Math.min(hyp(Math.max(abs(x) - 8, 0), z - c.riverEnd), hyp(x - L.x, z - L.z) - L.r * 1.13) - 7 < m + 4) return NaN;
      bodyD = 1e9;
      for (i = 0; i < arms.length; i++) d = smin(d, arms[i].d, 3);
      return d;
    }

    function waterRaw(x, z) {
      var d, i, f, r;
      if (arms.length && z > c.riverEnd) { d = armsOnly(x, z); if (d === d) return d; }
      d = riverDist(x, z);
      for (i = 0; i < c.falls.length; i++) {
        f = c.falls[i];
        r = hyp(x - f.x, z - (f.z + STEP + f.pool * 0.6)) - f.pool;
        if (i === 0 && c.lake) r = smin(r, lakeDist(x, z), 6);
        if (f.z + STEP - z > r) r = f.z + STEP - z; // Becken endet an der Felswand
        d = smin(d, r, 4 * smooth(f.z + 3, f.z + 14, z));
      }
      bodyD = d;
      for (i = 0; i < arms.length; i++) {
        r = arms[i].d = armDist(arms[i], x, z, bodyD + 4);
        d = smin(d, r, 3);
      }
      if (c.island) {
        r = c.island.r - hyp(x - c.island.x, z - c.island.z);
        if (r > d) d = r;
      }
      return d;
    }
    function lakeDist(x, z) {
      var L = c.lake, dx = x - L.x, dz = z - L.z, a = Math.atan2(dz, dx);
      return hyp(dx, dz) - L.r * (1 + 0.07 * Math.sin(2 * a + 0.6) + 0.05 * Math.sin(3 * a + 2) + 0.025 * Math.sin(5 * a));
    }

    // letzter Wert wird gemerkt: height/forest/water werden oft am selben Punkt gefragt
    var lx = NaN, lz = NaN, ld = 0;
    function water(x, z) {
      if (x !== lx || z !== lz) { ld = waterRaw(x, z); lx = x; lz = z; }
      return ld;
    }

    function level(x, z) {
      var y = c.falls[c.falls.length - 1].bottom, i, f;
      for (i = 0; i < c.falls.length; i++) {
        f = c.falls[i];
        y += (f.top - f.bottom) * (1 - smooth(f.z - STEP, f.z + STEP, z));
      }
      return y;
    }

    // wie level(), aber die Stufe laeuft mit Abstand zum Wasser nach Sueden flacher aus
    function landLevel(z, d) {
      var y = c.falls[c.falls.length - 1].bottom, i, f, e = d > 0 ? d : 0;
      for (i = 0; i < c.falls.length; i++) {
        f = c.falls[i];
        y += (f.top - f.bottom) * (1 - smooth(f.z - STEP, f.z + STEP + Math.min(e * f.spread, f.maxSpread), z));
      }
      return y;
    }

    function rim(x, z) { // 0 in der Talmitte, ~1 am Kartenrand
      var a = x / 105, b = z / 105;
      a *= a; b *= b;
      return sqrt(sqrt(a * a + b * b)) + (noise(x * 0.03 + 40, z * 0.03 + 9) - 0.5) * 0.16;
    }

    function rawHeight(x, z) {
      var d = water(x, z), t;
      if (d <= 0) {
        var deep = c.depth, bank = 3.2; // Tiefe und Breite der Uferboeschung unter Wasser
        if (arms.length && z > 30) {
          var w = weigh(), i, A, s;
          deep *= w[0]; bank *= w[0];
          for (i = 0; i < arms.length; i++) {
            if (!w[i + 1]) continue;
            A = arms[i]; s = along(A);
            deep += w[i + 1] * lerp(c.depth, A.depth, s);
            bank += w[i + 1] * lerp(3.2, 0.85 * Math.min(3.4, A.p[A.i][2]), s);
          }
        }
        t = -d / bank; if (t > 1) t = 1;
        return level(x, z) - deep * t * (2 - t);
      }
      var base = landLevel(z, d), h;
      t = d / 3; if (t > 1) t = 1;
      h = base + 0.9 * t * (2 - t);
      if (d > 3) {
        h += smooth(3, 14, d) * (noise(x * 0.055, z * 0.055) * 1.6 + noise(x * 0.17 + 7, z * 0.17) * 0.45);
        // im Sueden halten die Berge mehr Abstand, damit die Ufer der Arme begehbar bleiben
        var sg = arms.length ? smooth(46, 64, z) : 0;
        var m = smooth(c.rimA, c.rimB, rim(x, z)) * smooth(4 + 5 * sg, c.gap + 8 * sg, d);
        if (m > 0) {
          var r1 = 1 - abs(2 * noise(x * 0.026 + 3, z * 0.026 + 70) - 1);
          var r2 = 1 - abs(2 * noise(x * 0.06 + 31, z * 0.06 + 11) - 1);
          var r3 = 1 - abs(2 * noise(x * 0.14 + 90, z * 0.14 + 55) - 1);
          var ridge = r1 * 0.6 + r2 * r1 * 0.3 + r3 * 0.1;
          var peak = c.peak * lerp(1, 0.35, smooth(-15, 65, z));
          h += m * Math.max(6, peak - base) * (0.38 + 0.62 * ridge);
        }
      }
      return h;
    }

    // ---------- Huette ----------
    var cab = c.cabin, rot = Math.atan2(c.look[0] - cab[0], c.look[1] - cab[1]);
    var dirX = Math.sin(rot), dirZ = Math.cos(rot);
    var cabY = level(cab[0], cab[1]) + 1.2;

    // ---------- Fahrstrasse ----------
    // Ein Kurvenzug: hinein, Wendeschleife mit Parkplatz, auf derselben Spur hinaus (Stuetzpunkte spiegelbildlich).
    // roadOn = false liefert die Karte ohne Strasse, damit Baeume abseits der Strasse an ihrem Platz bleiben.
    var road = null, roadOn = true, R = null;
    if (c.road) (function () {
      var D = c.road, F = spline(D.way.concat(D.loop, D.way.slice().reverse()), 0.5), ds = F.step, m = F.length - 1, half = D.width / 2;
      var i, k, i0 = 0, iP = 0, iJ, best = 1e9, q, y = [], ys = [];
      while (abs(F[i0][0]) > 108 || abs(F[i0][1]) > 108) i0++; // davor laeuft die Strasse bis ueber den Kartenrand
      for (i = 0; i <= m; i++) { q = hyp(F[i][0] - D.park[0], F[i][1] - D.park[1]); if (q < best) { best = q; iP = i; } }
      for (iJ = 0; iJ < m / 2 && hyp(F[iJ][0] - F[m - iJ][0], F[iJ][1] - F[m - iJ][1]) < 0.2;) iJ++;
      // Hoehenverlauf: Schleife eben, davor dem Gelaende nach, aber nie steiler als "grade"
      for (i = 0; i <= m / 2; i++) y[i] = i >= iJ ? D.y : rawHeight(F[i][0], F[i][1]);
      for (i = iJ - 1; i >= 0; i--) y[i] = Math.max(y[i + 1] - D.grade * ds, Math.min(y[i + 1] + D.grade * ds, y[i]));
      for (i = 0; i <= m / 2; i++) {
        var s = 0, w = 0;
        for (k = -16; k <= 16; k++) { q = 17 - abs(k); w += q; s += q * (i + k < 0 ? y[0] - (y[1] - y[0]) * (i + k) : i + k < y.length ? y[i + k] : D.y); }
        ys[i] = s / w;
      }
      var yAt = function (j) { return ys[Math.min(j, m - j, ys.length - 1)]; };
      var at = function (j) {
        j = Math.max(i0, Math.min(m - i0, j));
        var a = Math.min(m - 1, floor(j)), t = j - a, p = F[a], e = F[a + 1];
        return { x: lerp(p[0], e[0], t), z: lerp(p[1], e[1], t), rot: Math.atan2(lerp(p[2], e[2], t), lerp(p[3], e[3], t)) };
      };
      var line = function (a, b) { return F.slice(a, b + 1).map(function (p) { return [p[0], p[1]]; }); };
      var park = at(iP), st = D.stand, bb = [1e9, -1e9, 1e9, -1e9], last = m - iJ, lx = NaN, lz = NaN;
      for (i = 0; i <= last; i++) bb = [Math.min(bb[0], F[i][0]), Math.max(bb[1], F[i][0]), Math.min(bb[2], F[i][1]), Math.max(bb[3], F[i][1])];
      R = { d: 1e9, y: 0, cut: 16 };
      // Abstand zum Strassenrand (innen negativ) nach R.d, Hoehe der Strasse nach R.y; ab 18 m ungenau
      R.find = function (x, z) {
        if (x === lx && z === lz) return R.d;
        lx = x; lz = z;
        var far = hyp(Math.max(bb[0] - x, x - bb[1], 0), Math.max(bb[2] - z, z - bb[3], 0));
        if (far > R.cut + 2) return R.d = far;
        var b = 1e9, bj = 0, j, t, p, e, dx, dz, o;
        for (j = 0; j < last; j += 2) {
          p = F[j]; e = F[j + 2]; dx = e[0] - p[0]; dz = e[1] - p[1];
          t = clamp01(((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz));
          o = (x - p[0] - dx * t) * (x - p[0] - dx * t) + (z - p[1] - dz * t) * (z - p[1] - dz * t);
          if (o < b) { b = o; bj = j + 2 * t; }
        }
        R.d = sqrt(b) - half; j = floor(bj); R.y = lerp(yAt(j), yAt(j + 1), bj - j);
        o = padDist(x, z);
        if (o < R.d) { R.d = o; R.y = D.y; }
        return R.d;
      };
      function padDist(x, z) { return segDist(x, z, [park.x, park.z], [st[0], st[1]]) - 2.3; } // Platz um Parkplatz und Stand
      road = {
        pts: line(i0, iP), width: D.width, length: (iP - i0) * ds, exitLength: (m - i0 - iP) * ds,
        at: function (d) { return at(Math.min(iP, i0 + d / ds)); },
        exit: function (d) { return at(Math.max(iP, iP + d / ds)); },
        parking: park, stand: { x: st[0], z: st[1], rot: Math.atan2(park.x - st[0], park.z - st[1]) },
        dist: function (x, z) { return R.find(x, z); }, padDist: padDist,
        // fuer den Bodenmaler: beide Spuren, am Parkplatz ueberlappend
        lines: [line(0, iP + 12), line(iP - 12, m - iJ + 24)],
        posts: D.posts
      };
    })();

    function height(x, z) {
      var h = rawHeight(x, z);
      if (R && roadOn && R.find(x, z) < R.cut) { // Boeschung wird breiter, je tiefer der Einschnitt ist
        h = lerp(R.y, h, smooth(0.4, Math.min(R.cut, 3.5 + 1.5 * abs(h - R.y)), R.d));
      }
      return onCabin(x, z, h);
    }
    function onCabin(x, z, h) {
      var dx = x - cab[0], dz = z - cab[1], q = dx * dx + dz * dz;
      if (q >= 169) return h;
      return q <= 64 ? cabY : lerp(cabY, h, smooth(8, 13, sqrt(q)));
    }

    // ---------- Steg, Bruecke, Wege ----------
    function grad(x, z) {
      var e = 0.4, gx = water(x + e, z) - water(x - e, z), gz = water(x, z + e) - water(x, z - e);
      var l = hyp(gx, gz) || 1;
      return [gx / l, gz / l];
    }
    function shore(x, z, want) { // schiebt einen Punkt auf Uferabstand "want"
      for (var i = 0; i < 40; i++) {
        var g = grad(x, z), s = want - water(x, z);
        x += g[0] * s * 0.7; z += g[1] * s * 0.7;
      }
      return [x, z];
    }

    var door = [cab[0] + dirX * 4.5, cab[1] + dirZ * 4.5];
    var ps = door.slice(0), guard = 0;
    while (water(ps[0], ps[1]) > 1 && guard++ < 2000) { ps[0] += dirX * 0.05; ps[1] += dirZ * 0.05; }
    var pg = grad(ps[0], ps[1]);
    var pier = { x: ps[0], z: ps[1], rot: Math.atan2(-pg[0], -pg[1]), len: c.pierLen };

    var bz = c.bridgeZ, bx = cx(bz), slope = (cx(bz + 0.5) - cx(bz - 0.5));
    var bl = sqrt(1 + slope * slope), bdx = 1 / bl, bdz = -slope / bl;
    var bridge = { x: bx, z: bz, rot: Math.atan2(bdx, bdz), len: 2 * hw(bz) + 5 };
    var side = (cab[0] - bx) * bdx + (cab[1] - bz) * bdz < 0 ? -1 : 1;
    var bEnd = [bx + side * bdx * bridge.len / 2, bz + side * bdz * bridge.len / 2];

    var bridges = [bridge], ends = { fluss: [bEnd, [2 * bx - bEnd[0], 2 * bz - bEnd[1]]] };
    arms.forEach(function (A, k) { // je Arm eine Bruecke quer zur Stroemung, moeglichst nahe an c.arms[k].bridge
      var q = c.arms[k].bridge;
      armDist(A, q[0], q[1], 1e9);
      var p = A.p[A.i], t = A.tan[A.i], len = 2 * p[2] + 4, b = { x: p[0], z: p[1], rot: Math.atan2(t[1], -t[0]), len: len };
      var ex = t[1] * len / 2, ez = -t[0] * len / 2;
      bridges.push(b);
      ends[A.id] = [[b.x + ex, b.z + ez], [b.x - ex, b.z - ez]];
    });

    var paths = [[door, ps], [door].concat(c.via, [bEnd])];
    // Wanderwege; ein Name statt eines Punkts meint das naehere Ende dieser Bruecke
    (c.trails || []).forEach(function (T) {
      paths.push(curve(T.map(function (p, i) {
        if (typeof p !== 'string') return p;
        var o = T[i ? i - 1 : 1], e = ends[p];
        return hyp(e[0][0] - o[0], e[0][1] - o[1]) < hyp(e[1][0] - o[0], e[1][1] - o[1]) ? e[0] : e[1];
      }), 3));
    });
    var boxes = paths.map(function (P) {
      var b = [1e9, -1e9, 1e9, -1e9];
      P.forEach(function (p) {
        b = [Math.min(b[0], p[0]), Math.max(b[1], p[0]), Math.min(b[2], p[1]), Math.max(b[3], p[1])];
      });
      return b;
    });

    function pathDist(x, z) {
      var best = 1e9, i, j, d, b;
      for (i = 0; i < paths.length; i++) {
        b = boxes[i];
        if (hyp(Math.max(b[0] - x, x - b[1], 0), Math.max(b[2] - z, z - b[3], 0)) >= best) continue;
        for (j = 1; j < paths[i].length; j++) {
          d = segDist(x, z, paths[i][j - 1], paths[i][j]);
          if (d < best) best = d;
        }
      }
      return R && roadOn ? Math.min(best, R.find(x, z) + 1.2) : best; // Strassenrand zaehlt wie ein Wegrand
    }

    function crossDist(x, z) { // Abstand zur naechsten Armbruecke
      var best = 1e9, i, e;
      for (i = 0; i < arms.length; i++) {
        e = ends[arms[i].id];
        best = Math.min(best, segDist(x, z, e[0], e[1]));
      }
      return best;
    }

    // ---------- Stroemung, Zonen, Schilf, Begehbarkeit ----------
    function riverTan(i) {
      var a = i > 0 ? i - 1 : 0, b = i < n - 1 ? i + 1 : n - 1, dx = px[b] - px[a], dz = (b - a) * DZ, l = hyp(dx, dz);
      return [dx / l, dz / l];
    }

    // [dx, dz, Tempo]: Richtung (Laenge 1) und Tempo 0..1
    function flow(x, z) {
      water(x, z);
      var a = riverTan(ri), b = riverTan(ri + 1), vx = lerp(a[0], b[0], rt), vz = lerp(a[1], b[1], rt);
      var sp = 0.5, i, s, w, A, l;
      for (i = 0; i < c.falls.length; i++) { // an und unter Wasserfaellen schneller
        s = z - c.falls[i].z;
        sp += 0.4 * smooth(-6, 0, s) * (1 - smooth(2, 16, s));
      }
      if (c.lake) { // im See kaum Stroemung, langsam zum Abfluss hin
        l = 1 - smooth(-7, 2, lakeDist(x, z));
        if (l > 0) {
          var ox = cx(c.lake.z + c.lake.r + 12) - x, oz = c.lake.z + c.lake.r + 12 - z, o = hyp(ox, oz) || 1;
          vx = lerp(vx, ox / o, l); vz = lerp(vz, oz / o, l); sp = lerp(sp, 0.05, l);
        }
      }
      if (arms.length) {
        w = weigh(); vx *= w[0]; vz *= w[0]; s = sp * w[0];
        for (i = 0; i < arms.length; i++) {
          if (!w[i + 1]) continue;
          A = arms[i]; a = A.tan[A.i]; b = A.tan[A.i + 1];
          vx += w[i + 1] * lerp(a[0], b[0], A.t); vz += w[i + 1] * lerp(a[1], b[1], A.t);
          s += w[i + 1] * lerp(0.5, A.speed, along(A));
        }
        sp = s;
      }
      l = hyp(vx, vz);
      return l > 1e-6 ? [vx / l, vz / l, clamp01(sp)] : [0, 1, clamp01(sp)];
    }

    function zoneId(x, z) { // nur fuer Punkte im Wasser, direkt nach water()
      var i, f, best = bodyD, id = null;
      for (i = 0; i < arms.length; i++) if (arms[i].d < best) { best = arms[i].d; id = arms[i]; }
      if (id) return [id.id, id.name];
      for (i = 0; i < c.falls.length; i++) {
        f = c.falls[i];
        if (hyp(x - f.x, z - (f.z + STEP + f.pool * 0.6)) < f.pool + 1) return ['wasserfall', 'Wasserfallbecken'];
      }
      if (!c.lake) return ['fluss', 'Fluss'];
      if (z < top.z + 4) return ['wasserfall', 'Wasserfallbecken'];
      if (c.island && hyp(x - c.island.x, z - c.island.z) < c.island.r + 5) return ['insel', 'Kieferninsel'];
      if (z > c.lake.z && lakeDist(x, z) > -1) return ['abfluss', 'Seeabfluss'];
      return ['see', 'Bergsee'];
    }
    function zone(x, z) {
      if (water(x, z) >= 0) return null;
      var id = zoneId(x, z);
      return { id: id[0], name: id[1], depth: Math.max(0, level(x, z) - height(x, z)), flow: flow(x, z)[2] };
    }

    var pierTip = [pier.x + Math.sin(pier.rot) * pier.len, pier.z + Math.cos(pier.rot) * pier.len];
    function reeds(x, z) {
      var d = water(x, z), i, f, r, w;
      if (d <= -1.8 || d >= 1.4) return 0;
      var wild = 0.45 * smooth(0.45, 0.7, noise(x * 0.09 + 210, z * 0.09 + 33)); // einzelne Bestaende
      if (arms.length) {
        w = weigh(); r = wild * w[0];
        for (i = 0; i < arms.length; i++) if (w[i + 1]) r += w[i + 1] * lerp(wild, arms[i].reeds, along(arms[i]));
        r *= smooth(1.2, 2.8, crossDist(x, z));
      } else r = wild;
      r *= smooth(-1.8, -0.7, d) * (1 - smooth(0.4, 1.4, d));
      for (i = 0; i < c.falls.length; i++) {
        f = c.falls[i];
        r *= smooth(f.pool + 5, f.pool + 10, hyp(x - f.x, z - (f.z + STEP + f.pool * 0.6)));
      }
      if (z < top.z) return 0;
      r *= smooth(3.5, 6, segDist(x, z, ps, pierTip));
      return r > 0 ? r * smooth(1.2, 2.8, pathDist(x, z)) : 0;
    }

    // Steigung des Bodens unter 1.15 (etwa 49 Grad); Wasser prueft der Aufrufer mit water()
    function slopeOk(x, z) {
      if (!(abs(x) < 109 && abs(z) < 109)) return false;
      return hyp(height(x + 0.4, z) - height(x - 0.4, z), height(x, z + 0.4) - height(x, z - 0.4)) < 0.8 * 1.15;
    }

    // ---------- Kameras ----------
    function view(v) {
      var y = Math.max(height(v.at[0], v.at[1]), level(v.at[0], v.at[1])) + v.up;
      return { pos: [v.at[0], y, v.at[1]], target: v.to };
    }
    var views = { hut: view(c.hut), fall: view(c.fall) };

    // ---------- Wald ----------
    function forest(x, z) {
      var d = water(x, z);
      if (d <= 1.5) return 0;
      var f = smooth(1.5, 4.5, d) * smooth(11, 14, hyp(x - cab[0], z - cab[1])) * smooth(1.6, 3.6, pathDist(x, z));
      if (arms.length) f *= smooth(1.6, 3.6, crossDist(x, z));
      if (R && roadOn) f *= smooth(1.6, 3.4, R.find(x, z));
      if (f <= 0) return 0;
      if (c.island && hyp(x - c.island.x, z - c.island.z) < c.island.r) return f;
      // Sichtachsen der beiden Kameras freihalten
      f *= smooth(3, 6, segDist(x, z, c.hut.at, cab)) * smooth(3, 6, segDist(x, z, c.fall.at, [top.x, top.z]));
      var g = noise(x * 0.045 + 120, z * 0.045 + 60) * 0.7 + noise(x * 0.13 + 15, z * 0.13 + 200) * 0.3;
      var open = c.open * (1 - smooth(0.25, 0.6, rim(x, z)));
      for (var i = 0; i < arms.length; i++) { // dichter Wald am schattigen Arm
        if (c.arms[i].dense) { water(x, z); open -= c.arms[i].dense * (1 - smooth(7, 20, arms[i].d)); }
      }
      f *= smooth(0.3 + open, 0.55 + open, g);
      if (f <= 0) return 0;
      var h = height(x, z), sl = hyp(height(x + 1, z) - h, height(x, z + 1) - h);
      return f * (1 - smooth(1.2, 2, sl)) * (1 - smooth(36, 50, h));
    }

    var spots = [{ name: 'Hütte', x: cab[0], z: cab[1] }], i, p;
    for (i = 0; i < c.spots.length; i++) {
      p = c.spots[i];
      if (p[3] !== 'fix') { var q = shore(p[1], p[2], 1.5); p = [p[0], q[0], q[1]]; }
      spots.push({ name: p[0], x: p[1], z: p[2] });
    }

    var falls = [];
    for (i = 0; i < c.falls.length; i++) {
      p = c.falls[i];
      falls.push({ x: p.x, z: p.z, top: p.top, bottom: p.bottom, halfWidth: hw(p.z) });
    }

    function bare(fn) { return function (x, z) { roadOn = false; try { return fn(x, z); } finally { roadOn = true; } }; }

    return {
      road: road || undefined,
      ohneStrasse: road ? { height: bare(height), pathDist: bare(pathDist), forest: bare(forest) } : undefined,
      id: c.id, name: c.name, tagline: c.tagline, pros: c.pros, con: c.con,
      water: water, level: level, height: height,
      falls: falls,
      cabin: { x: cab[0], z: cab[1], rot: rot },
      piers: [pier], bridges: bridges, paths: paths, pathDist: pathDist,
      arms: arms.map(function (A) {
        return { id: A.id, name: A.name, line: A.p.filter(function (p, i) { return i % 2 === 0 && p[1] < 114; })
          .map(function (p) { return [p[0], p[1]]; }) };
      }),
      zone: zone, flow: flow, reeds: reeds, slopeOk: slopeOk,
      forest: forest, trees: c.trees, spots: spots, views: views
    };
  }

  // ---------- Karten ----------
  // river: [z, x]-Stuetzpunkte; rimA/rimB: Bergfuss/Bergkamm (Anteil bis zum Rand);
  // gap: Abstand zum Wasser, ab dem Berge voll hoch sind; open: wie licht die Talmitte ist
  root.MAPS = [
    build({
      id: 'a', name: 'Flussschleife', seed: 1337,
      tagline: 'Eine weite Wiese, ein Fluss in sanften Schleifen und ein großer Wasserfall am Talende.',
      pros: [
        'Viel offenes Ufer: Platz für alle Mitspieler',
        'Kurven, Gumpen und Becken als klar verschiedene Angelplätze',
        'Übersichtlich, Freunde finden sich sofort'
      ],
      con: 'Wenig Geheimnisse: Man sieht fast alles auf den ersten Blick.',
      river: [[-52, 0], [-28, -11], [8, 13], [46, -8], [84, 7], [118, 2]],
      half: 5, depth: 2.6,
      falls: [{ x: 0, z: -62, top: 28, bottom: 0, pool: 11, spread: 0.9, maxSpread: 36 }],
      rimA: 0.5, rimB: 1, gap: 28, peak: 67, open: 0.22,
      cabin: [-8, 8], look: [13, 8], pierLen: 6,
      bridgeZ: 34, via: [[-6, 16], [-10, 24]],
      hut: { at: [8, 36], up: 9, to: [-6, 7, 0] },
      fall: { at: [7, -28], up: 6, to: [0, 12, -62] },
      spots: [['Wasserfallbecken', 12, -50], ['Westschleife', -20, -28], ['Südkurve', -16, 47]],
      trees: 650
    }),
    build({
      id: 'b', name: 'Bergsee', seed: 4242,
      tagline: 'Ein stiller Bergsee mit Kieferninsel, in den direkt gegenüber der Hütte der Wasserfall stürzt.',
      pros: [
        'Großer See: ideal für Boote und weites Auswerfen',
        'Bester Ausblick: Wasserfall direkt von der Veranda',
        'Tiefes Wasser, Insel und drei verschiedene Flussarme bieten Platz für seltene Fische'
      ],
      con: 'Lange Laufwege um den See, solange es kein Boot gibt.',
      river: [[-40, 0], [18, 0], [46, -7], [82, 5], [118, 0]], riverEnd: 51,
      // pts: [x, z, halbe Breite]; bridge: ungefaehre Lage der Bruecke; dense: Waldzuschlag (minus: lichter) am Ufer
      arms: [
        { id: 'schnell', name: 'Silberrinne', depth: 1.1, speed: 1, reeds: 0.04, dense: -0.12, bridge: [-8, 76],
          pts: [[-6.8, 47, 2.6], [-6.5, 55, 2.5], [-4, 63, 2.2], [-7, 72, 2.2], [-10, 81, 2.1], [-4, 90, 2.3], [1, 99, 2.2], [-3, 109, 2.2], [-5, 122, 2.2]] },
        { id: 'still', name: 'Schilfarm', depth: 1.8, speed: 0.12, reeds: 1, dense: -0.18, bridge: [12, 62],
          pts: [[-6.8, 47, 2.6], [-3, 55, 2.8], [6, 60, 3], [17, 64, 3.1], [27, 71, 4], [30, 80, 5], [25, 90, 3.4], [28, 100, 3.1], [37, 109, 3.2], [43, 122, 3.2]] },
        { id: 'tief', name: 'Schattenarm', depth: 2.8, speed: 0.35, reeds: 0.12, dense: 0.45, bridge: [-33, 74],
          pts: [[-6.8, 47, 2.6], [-9, 53, 2.6], [-17, 59, 2.4], [-27, 65, 2.4], [-33, 75, 2.3], [-31, 86, 2.7], [-36, 97, 2.4], [-44, 106, 2.4], [-50, 122, 2.4]] }
      ],
      trails: [
        [[6, 39], [10, 47], [14, 53], 'still'],
        [[14, 53], [24, 58], [34, 65], [38, 74], [36.6, 80]],
        ['still', [6, 71], [2, 76], 'schnell'],
        [[2, 76], [3, 83], [0.5, 88]],
        ['schnell', [-20, 77], 'tief'],
        ['fluss', [-20, 47], [-31, 55], [-40, 65], 'tief'],
        ['tief', [-40, 80], [-35.5, 86.5]]
      ],
      // Fahrstrasse vom Ostrand: way = Zufahrt vom Kartenrand, loop = Wendeschleife, park = Parkplatz darauf
      road: { width: 3.4, y: 1.35, grade: 0.12,
        way: [[122, 97], [112, 97], [102, 98], [92, 99.5], [82, 99.5], [73, 97], [64, 92], [57, 85], [52.5, 77], [49, 68], [46, 60]],
        loop: [[46, 52], [49, 44], [49.5, 36], [46, 29], [39.5, 26.6], [33.7, 30.4], [32.8, 38], [35, 45], [41, 51]],
        park: [33.8, 38], stand: [29.6, 44], posts: [[37, 35, 'laterne'], [32.6, 47.4, 'laterne'], [38.4, 53.4, 'schild']] },
      half: 4.2, depth: 2.9,
      falls: [{ x: 0, z: -50, top: 24, bottom: 0, pool: 9, spread: 0.9, maxSpread: 30 }],
      lake: { x: 0, z: -8, r: 30 }, island: { x: -10, z: -10, r: 6.5 },
      rimA: 0.52, rimB: 1, gap: 26, peak: 67, open: 0.08,
      cabin: [24, 34], look: [0, -50], pierLen: 8,
      bridgeZ: 44, via: [[16, 33], [6, 39]],
      hut: { at: [35, 56], up: 11, to: [15, 6, 8] },
      fall: { at: [10, -14], up: 6, to: [0, 10, -50] },
      spots: [['Kieferninsel', -10, -10, 'fix'], ['Wasserfallbucht', 14, -42], ['Seeabfluss', 7, 27],
        ['Silberrinne', 0, 88], ['Schilfbucht', 36.5, 80], ['Schattengumpe', -35.5, 86.5]],
      trees: 800
    }),
    build({
      id: 'c', name: 'Wasserfall-Terrassen', seed: 9001,
      tagline: 'Ein enges, dicht bewaldetes Tal, in dem der Fluss über drei Stufen von Becken zu Becken fällt.',
      pros: [
        'Drei Ebenen mit eigenen Becken und eigenen Fischarten',
        'Gut für Fortschritt: höhere Terrassen später freischalten',
        'Dichter Wald und Wasserrauschen, besonders stimmungsvoll'
      ],
      con: 'Eng und steil: Wege und Laufsteuerung sind aufwendiger zu bauen.',
      river: [[-50, -4], [-26, 6], [-8, 6], [14, 7], [30, 7], [64, -6], [112, 3]],
      half: 3.8, depth: 2.4,
      falls: [
        { x: -4, z: -58, top: 36, bottom: 13, pool: 8, spread: 0.8, maxSpread: 20 },
        { x: 6, z: -18, top: 13, bottom: 6, pool: 7, spread: 0.6, maxSpread: 10 },
        { x: 7, z: 22, top: 6, bottom: 0, pool: 8.5, spread: 0.7, maxSpread: 12 }
      ],
      rimA: 0.24, rimB: 0.88, gap: 34, peak: 67, open: -0.1,
      cabin: [-14, -6], look: [6, -5], pierLen: 5,
      bridgeZ: 5, via: [[-6, 1]],
      hut: { at: [2, 17], up: 9, to: [-8, 11, -12] },
      fall: { at: [6, -31], up: 7, to: [-4, 23, -58] },
      spots: [['Oberes Becken', -13, -50], ['Mittleres Becken', 14, -12], ['Unteres Becken', 17, 29]],
      trees: 900
    })
  ];
})(typeof window !== 'undefined' ? window : this);
