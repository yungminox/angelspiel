/* mitspieler.js - die anderen Spieler im Koop: Figur, Angel, Fang und Namensschild. Klassisches Script, setzt makeMitspieler und baueLage.
 * Braucht figuren.js, fische.js und regeln.js. Der Aufbau der Nachrichten steht in KOOP.md.
 *
 * makeMitspieler({THREE,C,ground,blob,halten, schatten,innen,platsch}) -> {group,da,weg,look,lage,update,namen,alle,kollidiert,dispose}
 *   ground(x,z) Bodenhöhe mit Stegen, blob der Schattenfleck (Mesh, wird geklont), halten(art) von makeStrandgut.
 *   Freiwillig: schatten() -> wirft die Figur echte Schatten (opt.S===2)? innen(x,z) -> in der Hütte (hut.inside)?
 *   platsch(x,z,kraft) für Spritzer an der fremden Pose (water.splash).
 *   da({id,name,look})     neuer Mitspieler; erneut gerufen: neuer Name oder neue Kleidung. Unsichtbar bis zur ersten lage
 *   weg(id)                räumt alles auf
 *   look(id,look)          Kleiderwechsel
 *   lage(id,m)             Nachricht `lage`. Unsinn wird verworfen, nichts wirft
 *   update(dt,camera)      jeden Bildschritt nach der eigenen Kamera
 *   namen(el)              Namensschilder in dieses Element hängen (#labels), null nimmt sie weg
 *   alle                   Map id -> {id,name,x,y,z,yaw,v,st,sit,innen,laterne,bob,stumm,sichtbar,feet}, nur lesen.
 *                          bob: Ort der Pose oder null, stumm: seit 4 s keine Nachricht, feet: wie char.feet, für Schritte
 *   kollidiert(x,z,r)      nächster Mitspieler, der dort im Weg steht, oder null. Wer sitzt oder stumm ist, steht nicht im Weg
 *
 * baueLage({pl,yaw,v,sit,an,pose,rute,innen,boden,laterne,zeit}) -> Nachricht `lage`, gerundet, ohne leere Felder
 *   pl {x,y,z}, yaw = charYaw, v = moved, sit und an wie in spiel.html (oder null), pose 'cook'|'eat'|null, rute = rodOn,
 *   innen = hut.inside(pl.x,pl.z), boden(x,z) = M.height (für die Sitzhöhe), laterne freiwillig, zeit in ms (sonst performance.now()).
 *   Nach figur() aufrufen, dann stimmen yaw, pose und rute.
 *   Feld ms: Uhr des Absenders. Damit gleicht der Empfänger schwankende Laufzeiten aus; ohne ms gilt die Ankunft.
 *   Beim Wurf ist bob das Ziel und o.t die Zeit seit dem Loslassen der Leertaste, den Flug rechnet der Empfänger selbst.
 *
 * Bewegung: gezeigt wird die Vergangenheit, 130 ms hinter der schnellsten Nachricht (bei unruhiger Leitung bis 250 ms). */
(function () {
  'use strict';
  const PI = Math.PI, TAU = PI * 2, hat = (o, k) => !!o && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, wrap = a => a - TAU * Math.round(a / TAU);
  const zahl = Number.isFinite, objekt = o => !!o && typeof o === 'object', grenze = (v, a, b, d) => zahl(v) ? clamp(v, a, b) : d;
  const r2 = v => Math.round(v * 100) / 100;
  const RAND = 112, SPRUNG = 5, PUFFER = .13, PUFFER_MAX = .25, STUMM = 4, WURF = .5;
  const ZUSTAND = new Set(['idle', 'walk', 'run', 'sit', 'cook', 'eat', 'charge', 'cast', 'fish', 'hook', 'fight', 'catch', 'reel']);
  const ANGEL = new Set(['cast', 'fish', 'hook', 'fight', 'reel']), POSE = new Set(['fly', 'float', 'nibble', 'bite', 'fight']);
  const GUT = new Set(['flasche', 'kiste', 'dose', 'stiefel', 'pfeife', 'loeffel', 'kelle', 'messer', 'lupe', 'monokel']);
  const flugzeit = d => .65 + d * .022; // wie werfen() in spiel.html

  /* ---------- Absender ---------- */
  window.baueLage = function ({ pl, yaw = 0, v = 0, sit = null, an = null, pose = null, rute = null, innen = false, boden = null, laterne = false, zeit }) {
    const m = { t: 'lage', ms: Math.round(zahl(zeit) ? zeit : performance.now()), x: r2(pl.x), y: r2(pl.y), z: r2(pl.z), yaw: r2(wrap(yaw)), v: Math.round(v * 10) / 10 };
    m.st = pose || (sit ? 'sit' : v > 4.2 ? 'run' : v > .3 ? 'walk' : 'idle');
    if (rute) m.rod = rute; if (innen) m.i = 1; if (laterne) m.la = 1;
    if (sit) { const y = sit.y - .1; m.sit = { x: r2(sit.x), y: r2(y), z: r2(sit.z), rot: r2(wrap(sit.rot)), seat: r2(boden ? y - boden(sit.x, sit.z) : .45) }; }
    if (!an) return m;
    const p = an.phase, bob = (b, s) => { if (b) { m.bob = [r2(b.x), r2(b.y), r2(b.z)]; m.bs = s; } };
    if (p === 'ausholen') { m.st = 'charge'; m.o = { power: r2(an.kraft) }; }
    else if (p === 'flug') { m.st = 'cast'; m.o = { t: r2(an.t) }; bob(an.bob, 'fly'); }
    else if (p === 'warten') { m.st = 'fish'; bob(an.bob, an.t >= an.biss ? 'bite' : an.zupft ? 'nibble' : 'float'); }
    else if (p === 'zug') { m.st = 'fight'; m.o = { side: 0, strain: .35 }; bob(an.bob, 'fight'); }
    else if (p === 'drill') { if (an.t < .4) m.st = 'hook'; else { m.st = 'fight'; m.o = { side: r2(an.d.x), strain: r2(an.d.spannung) }; } bob(an.bob, 'fight'); }
    else if (p === 'fang') {
      m.st = 'catch'; m.o = { size: r2(an.f.cm / 100) };
      if (an.fund) m.f = { gut: an.fund.art }; else { m.f = { art: an.f.art, cm: Math.round(an.f.cm) }; if (an.f.shiny) m.f.shiny = 1; if (an.f.promi) m.f.promi = an.f.promi; }
    }
    return m;
  };

  /* ---------- Prüfung: aus einer fremden Nachricht wird eine eigene, saubere Probe ---------- */
  function pruefe(m) {
    if (!objekt(m) || !zahl(m.x) || !zahl(m.z) || Math.abs(m.x) > RAND || Math.abs(m.z) > RAND) return null;
    const q = { t: 0, ms: zahl(m.ms) && m.ms >= 0 && m.ms < 1e13 ? m.ms / 1000 : null, x: m.x, z: m.z, y: grenze(m.y, -60, 120, 0), yaw: zahl(m.yaw) ? wrap(clamp(m.yaw, -1e4, 1e4)) : 0, v: grenze(m.v, 0, 12, 0),
      st: ZUSTAND.has(m.st) ? m.st : 'idle', innen: !!m.i, laterne: !!m.la, rod: null, sit: null, bob: null, bs: 'float', f: null, fk: '', power: 0, side: 0, strain: 0, size: .5, wurf: 0 };
    if (window.RODS.some(r => r.id === m.rod)) q.rod = m.rod;
    if (objekt(m.o)) { q.power = grenze(m.o.power, 0, 1, 0); q.side = grenze(m.o.side, -1, 1, 0); q.strain = grenze(m.o.strain, 0, 1, 0); q.size = grenze(m.o.size, .1, 1.6, .5); q.wurf = grenze(m.o.t, 0, 5, 0); }
    const s = m.sit; if (objekt(s) && [s.x, s.y, s.z, s.rot].every(zahl) && Math.hypot(s.x - q.x, s.z - q.z) < 8 && Math.abs(s.y - q.y) < 4) q.sit = { x: s.x, y: s.y, z: s.z, rot: wrap(clamp(s.rot, -1e4, 1e4)), seat: grenze(s.seat, .2, .9, .45) };
    if (q.st === 'sit' && !q.sit) q.st = 'idle';
    const b = m.bob; if (ANGEL.has(q.st) && Array.isArray(b) && b.length === 3 && b.every(zahl) && Math.hypot(b[0] - q.x, b[2] - q.z) < 45 && Math.abs(b[1] - q.y) < 15) { q.bob = [b[0], b[1], b[2]]; if (POSE.has(m.bs)) q.bs = m.bs; }
    const f = m.f; if (q.st === 'catch' && objekt(f)) {
      if (GUT.has(f.gut)) q.f = { gut: f.gut };
      else { const promi = hat(window.PROMIS, f.promi) ? f.promi : null; if (promi || hat(window.FISCH_FARBEN, f.art)) q.f = { art: promi ? window.PROMIS[promi].art : f.art, cm: Math.round(grenze(f.cm, 8, 180, 50)), shiny: !!f.shiny, promi }; }
      if (q.f) q.fk = q.f.gut || [q.f.art, q.f.cm, q.f.shiny, q.f.promi].join();
    }
    return q;
  }
  const sauberName = n => (typeof n === 'string' ? n : '').slice(0, 200).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim().slice(0, 20) || 'Mitspieler';
  function sauberLook(l) { // nur bekannte Teile
    const aus = {}, B = window.BODIES; if (!objekt(l)) return aus;
    if (window.OUTFITS.some(o => o.id === l.outfit)) aus.outfit = l.outfit;
    for (const n in window.KLEIDUNG) if (window.KLEIDUNG[n].some(k => k.id === l[n])) aus[n] = l[n];
    for (const n of ['skin', 'hairColor']) if (Number.isInteger(l[n]) && B[n][l[n]]) aus[n] = l[n];
    if (B.hair.some(h => h.id === l.hair)) aus.hair = l.hair;
    return aus;
  }

  window.makeMitspieler = function ({ THREE, C, ground, blob = null, halten = null, schatten = null, innen = null, platsch = null }) {
    const group = new THREE.Group(), leute = new Map(), alle = new Map(), zeug = [], V = () => new THREE.Vector3(), spitze = V(), ziel = V(), kopf = V(), tmp = V(), kugel = new THREE.Sphere(V(), 1.7), blickM = new THREE.Matrix4(), kamM = new THREE.Matrix4(), blick = new THREE.Frustum();
    let eltern = null, letzte = null, ende = false, gewarnt = false; group.name = 'mitspieler';
    const jetzt = () => performance.now() / 1000;
    const boden = (x, z, sonst) => { const y = ground(x, z); return zahl(y) ? y : sonst; };
    const warne = e => { if (!gewarnt) { gewarnt = true; console.warn('mitspieler: ' + (e && e.message || e)); } };

    /* Schnur und Pose haben kein dispose und tragen Farben dauerhaft in C.welt ein, darum wandern sie in einen Vorrat */
    const leihe = () => { const t = zeug.find(q => !q.belegt) || zeug[zeug.push({ belegt: false, t: window.makeTackle({ THREE, C }) }) - 1]; t.belegt = true; t.t.show(false); group.add(t.t.group); return t; };
    const zurueck = p => { if (!p.zeug) return; p.zeug.t.show(false); p.zeug.t.group.removeFromParent(); p.zeug.belegt = false; p.zeug = null; };

    function da(s) {
      if (ende || !objekt(s) || !['string', 'number'].includes(typeof s.id)) return null;
      const alt = leute.get(s.id); if (alt) { if (s.name !== undefined) { alt.pub.name = sauberName(s.name); if (alt.schild) alt.schild.textContent = alt.pub.name; } if (s.look) look(s.id, s.look); return alt.pub; }
      if (leute.size >= 8) return null;
      try {
        const char = window.makeCharacter({ THREE, C, look: sauberLook(s.look) }), fleck = blob ? blob.clone() : null; char.group.visible = false; group.add(char.group); if (fleck) { fleck.visible = false; group.add(fleck); }
        const pub = { id: s.id, name: sauberName(s.name), x: 0, y: 0, z: 0, yaw: 0, v: 0, st: 'idle', sit: null, innen: false, laterne: false, bob: null, stumm: true, sichtbar: false, feet: char.feet };
        const p = { pub, char, fleck, zeug: null, proben: [], basis: null, versatz: [], uhr: null, puffer: PUFFER, an: 0, mitUhr: null, probe: null, da: false, hx: 0, hz: 0, geschaetzt: null, sitzt: 0, sx: 0, sy: 0, sz: 0,
          rest: 0, rod: undefined, modell: null, fk: '', fangT: 0, modellT: -9, neu: null, lookT: -9, wurfT: 0, bsAlt: '', platschT: 0, wasser: null, werfer: undefined, schild: null, boden: 0, sichtT: 0, sicht: true, blick: 1, px: 0, pz: 0 };
        leute.set(s.id, p); alle.set(s.id, pub); schatte(p, true); schildAn(p); return pub;
      } catch (e) { warne(e); return null; }
    }
    function weg(id) {
      const p = leute.get(id); if (!p) return; leute.delete(id); alle.delete(id);
      try { modellWeg(p); zurueck(p); p.char.dispose(); } catch (e) { warne(e); }
      if (p.fleck) p.fleck.removeFromParent(); if (p.schild) p.schild.remove(); p.schild = null; p.proben.length = 0; // Geometrie und Material des Flecks gehören dem Aufrufer
    }
    function look(id, l) { const p = leute.get(id); if (p && objekt(l)) p.neu = sauberLook(l); }
    function modellWeg(p) { if (p.modell) { p.modell.group.removeFromParent(); p.modell.dispose(); p.modell = null; } p.fk = ''; }
    function schatte(p, immer) { // wie charShadow in spiel.html
      const an = !!(schatten && schatten()); if (!immer && an === p.werfer) return; p.werfer = an;
      p.char.group.traverse(m => { if (m.isMesh && m.material.side !== THREE.BackSide) m.castShadow = an; });
    }

    /* ---------- Empfang ---------- */
    function lage(id, m) {
      const p = leute.get(id); if (!p || ende) return; let q; try { q = pruefe(m); } catch (e) { return; } if (!q) return;
      const n = jetzt(), P = p.proben; let l = P[P.length - 1]; q.t = q.ms === null ? n : q.ms;
      // Uhr sprang (neu geladen, andere Zählweise, lange Pause): Zeitachse von vorn
      if (l && (p.mitUhr !== (q.ms !== null) || q.t < l.t - 2 || q.t > l.t + 30)) { P.length = p.versatz.length = 0; p.uhr = null; l = null; }
      p.mitUhr = q.ms !== null; p.an = n; if (l && q.t <= l.t) return; // doppelt oder überholt
      q.ab = n - q.t; p.versatz.push([n, q.ab]); while (p.versatz.length > 60 || p.versatz[0][0] < n - 5) p.versatz.shift();
      let min = Infinity, max = -Infinity; for (const [, a] of p.versatz) { if (a < min) min = a; if (a > max) max = a; }
      p.basis = min; p.puffer += (clamp((max - min) * .9 + .04, PUFFER, PUFFER_MAX) - p.puffer) * .08;
      P.push(q); if (P.length > 48) P.splice(0, P.length - 48);
    }

    /* ---------- Zeitachse: wo war der Mitspieler zur Zeit p.uhr? ---------- */
    const lauf = { x: 0, z: 0, yaw: 0, v: 0, probe: null, naechste: null, k: 0, vor: false };
    function stelle(p, n, el) {
      const P = p.proben, soll = n - p.basis - p.puffer;
      if (p.uhr === null || Math.abs(soll - p.uhr) > 1) p.uhr = soll; else p.uhr += el * clamp(1 + (soll - p.uhr) * 1.5, .85, 1.2); // Uhr läuft weich nach, springt nicht
      const T = p.uhr; while (P.length > 3 && P[2].t <= T) P.shift(); // eine Probe davor bleibt für die Kurve
      let i = 0; while (i < P.length - 1 && P[i + 1].t <= T) i++;
      const a = P[i], b = P[i + 1], L = lauf; L.probe = a; L.naechste = null; L.k = 0; L.vor = false;
      if (!b || T <= a.t) {
        L.x = a.x; L.z = a.z; L.yaw = a.yaw; const c = P[i - 1], ueber = T - a.t;
        if (!b && ueber > 0 && c && a.v > .1 && !a.sit) { // Lücke: kurz weiterlaufen und ausrollen
          const h = a.t - c.t; if (h > .02 && h < .5) { const w = .16 * (1 - Math.exp(-ueber / .16)), vx = (a.x - c.x) / h, vz = (a.z - c.z) / h, v = Math.hypot(vx, vz), g = v > 9 ? 0 : w; L.x += vx * g; L.z += vz * g; }
        }
        L.vor = !b && ueber > 0; // was danach kommt, passt nicht nahtlos
        return L;
      }
      const h = b.t - a.t, k = clamp((T - a.t) / h, 0, 1), d = Math.hypot(b.x - a.x, b.z - a.z); L.naechste = b; L.k = k; L.yaw = a.yaw + wrap(b.yaw - a.yaw) * k;
      if (d > SPRUNG) { L.x = a.x; L.z = a.z; return L; } // versetzt, nicht gelaufen
      const c = P[i - 1], e = P[i + 2], tang = (u, v, w, ach) => { if (!u || !w) return (b[ach] - a[ach]) / h; const s1 = (v[ach] - u[ach]) / (v.t - u.t), s2 = (w[ach] - v[ach]) / (w.t - v.t); return s1 * s2 <= 0 ? 0 : 2 * s1 * s2 / (s1 + s2); }; // schwingt nie über
      const k2 = k * k, k3 = k2 * k; for (const ach of ['x', 'z']) L[ach] = (2 * k3 - 3 * k2 + 1) * a[ach] + (k3 - 2 * k2 + k) * h * tang(c, a, b, ach) + (3 * k2 - 2 * k3) * b[ach] + (k3 - k2) * h * tang(a, b, e, ach);
      return L;
    }

    /* ---------- Bild ---------- */
    function update(dt, camera) {
      if (ende) return; dt = clamp(zahl(dt) ? dt : 0, 0, .1); const n = jetzt(), el = letzte === null ? dt : clamp(n - letzte, 0, 1); letzte = n;
      if (!leute.size) return; if (camera) blick.setFromProjectionMatrix(blickM.multiplyMatrices(camera.projectionMatrix, kamM.copy(camera.matrixWorld).invert()));
      for (const p of leute.values()) try { einer(p, dt, el, n, camera); } catch (e) { warne(e); p.char.group.visible = false; if (p.schild) p.schild.style.display = 'none'; }
    }
    function einer(p, dt, el, n, camera) {
      const { pub, char } = p;
      if (p.neu && n - p.lookT > .5) { p.lookT = n; char.setLook(p.neu); p.neu = null; schatte(p, true); }
      if (!p.proben.length) return;
      const L = stelle(p, n, el), q = L.probe, stumm = n - p.an > STUMM;
      if (p.probe !== q) { if (q.st === 'cast' && p.probe?.st !== 'cast') { p.wurfT = q.wurf; p.wasser = null; } p.probe = q; }
      if (q.st === 'cast') p.wurfT = Math.max(p.wurfT, q.wurf + clamp(p.uhr - q.t, 0, 5));

      // Ort: nach einer Lücke zieht sich der Fehler weich zusammen, ein weiter Weg ist ein Sprung
      const altX = pub.x, altZ = pub.z; let x = L.x, z = L.z;
      if (p.da && p.geschaetzt && !(L.vor && p.geschaetzt === q)) { p.hx = altX - x; p.hz = altZ - z; }
      p.geschaetzt = L.vor ? q : null; if (Math.hypot(p.hx, p.hz) > SPRUNG) p.hx = p.hz = 0; const ab = Math.exp(-dt * 7); p.hx *= ab; p.hz *= ab; x += p.hx; z += p.hz;
      const neu = !p.da || Math.hypot(x - altX, z - altZ) > SPRUNG; p.da = true;
      const yb = boden(x, z, q.y); if (neu) { p.hx = p.hz = 0; x = L.x; z = L.z; p.boden = boden(x, z, q.y); p.sitzt = q.sit ? 1 : 0; } else p.boden += (yb - p.boden) * Math.min(1, dt * 12);
      // Hinsetzen und Aufstehen: kurzer Weg zum Sitzplatz statt eines Sprungs
      if (q.sit) { p.sx = q.sit.x; p.sy = q.sit.y; p.sz = q.sit.z; } p.sitzt = clamp(p.sitzt + (q.sit ? dt : -dt) / .4, 0, 1); const s = p.sitzt * p.sitzt * (3 - 2 * p.sitzt), sitzNah = Math.abs(p.sy - p.boden) < 3;
      pub.x = lerp(x, p.sx, s); pub.z = lerp(z, p.sz, s); pub.y = sitzNah ? lerp(p.boden, p.sy, s) : p.boden; if (neu) pub.yaw = q.sit ? q.sit.rot + PI : L.yaw;
      const zy = q.sit ? q.sit.rot + PI : L.yaw; pub.yaw = wrap(pub.yaw + wrap(zy - pub.yaw) * (q.sit || p.sitzt > 0 ? Math.min(1, dt * 12) : 1));
      Object.assign(pub, { v: p.uhr - q.t < .5 ? q.v : 0, st: q.st, sit: q.sit, innen: q.innen, laterne: q.laterne, stumm });

      // Weit weg oder nicht im Bild: seltener rechnen, dafür mit der ganzen vergangenen Zeit
      const fern = camera ? camera.position.distanceTo(tmp.set(pub.x, pub.y + 1, pub.z)) : 0; kugel.center.copy(tmp); const imBild = !camera || blick.intersectsSphere(kugel); pub.sichtbar = imBild;
      p.rest += dt; const pause = !imBild ? .09 : fern > 80 ? .066 : fern > 40 ? .033 : 0;
      if (neu || p.rest >= pause) { const d = Math.min(p.rest, .1); p.rest = 0; figur(p, d, L, q, stumm, neu); angel(p, d, L, q, stumm, fern); }
      if (p.schild) schild(p, dt, n, camera, fern, imBild);
    }

    function figur(p, dt, L, q, stumm, neu) {
      const { pub, char } = p, g = char.group, st = stumm && !q.sit ? 'idle' : q.st, m = L.naechste && L.naechste.st === q.st ? L.naechste : q, k = L.k;
      const v = neu || dt <= 0 ? 0 : Math.hypot(pub.x - p.px, pub.z - p.pz) / dt; p.px = pub.x; p.pz = pub.z;
      g.position.set(pub.x, pub.y, pub.z); g.rotation.y = pub.yaw; g.visible = true;
      if (p.rod !== q.rod) { p.rod = q.rod; char.setRod(q.rod); schatte(p, true); }
      const o = { power: lerp(q.power, m.power, k), side: lerp(q.side, m.side, k), strain: lerp(q.strain, m.strain, k), size: q.size }; if (q.sit) { o.sit = true; o.seat = q.sit.seat; }
      char.play(st, o); fang(p, dt, q); schatte(p);
      char.update(dt, Math.min(v, 9), { indoor: q.innen, ground });
      if (p.fleck) { p.fleck.visible = !q.sit && !p.werfer; p.fleck.position.set(pub.x, pub.y + .03, pub.z); }
    }
    function fang(p, dt, q) {
      if (q.fk !== p.fk) { const n = jetzt(); if (!q.fk) modellWeg(p); else if (n - p.modellT > .3) {
        modellWeg(p); p.modellT = n; p.fk = q.fk; p.fangT = 0; p.modell = q.f.gut ? halten ? halten(q.f.gut) : null : window.makeFish({ THREE, C, ...q.f });
        if (p.modell) { p.char.catchPoint.add(p.modell.group); schatte(p, true); }
        if (p.wasser && !q.f.gut) spritz(p, 1.4);
      } }
      if (p.modell) { p.fangT += dt; p.modell.update(dt, Math.max(.15, 1 - p.fangT * .4)); }
    }
    const spritz = (p, kraft) => { if (platsch && p.wasser) platsch(p.wasser[0], p.wasser[2], kraft); };

    function angel(p, dt, L, q, stumm, fern) { // wie angelBild in spiel.html
      const { pub, char } = p, d = q.bob ? Math.hypot(q.bob[0] - pub.x, q.bob[2] - pub.z) : 0, flug = q.st === 'cast' ? (p.wurfT - WURF) / flugzeit(d) : 1;
      if (!q.bob || stumm || !p.rod || flug <= 0 || fern > 95) { if (p.zeug) p.zeug.t.show(false); pub.bob = null; p.bsAlt = ''; if (q.st !== 'catch' && q.st !== 'cast') p.wasser = null; return; }
      if (!p.zeug) p.zeug = leihe(); const t = p.zeug.t, m = L.naechste && L.naechste.bob; if (!t.group.visible) t.show(true);
      char.group.updateMatrixWorld(true); char.rodTip.getWorldPosition(spitze); ziel.fromArray(q.bob);
      if (m && Math.hypot(m[0] - ziel.x, m[2] - ziel.z) < 4) ziel.lerp(tmp.fromArray(m), L.k);
      const bs = flug < 1 ? 'fly' : q.bs === 'fly' ? 'float' : q.bs; p.wasser = p.wasser || [0, 0, 0]; ziel.toArray(p.wasser);
      if (flug < 1) { const y = Math.sin(flug * PI) * (1 + d * .13); ziel.lerpVectors(spitze, tmp.copy(ziel), flug); ziel.y += y; }
      if (![ziel.x, ziel.y, ziel.z, spitze.x, spitze.y, spitze.z].every(zahl)) { t.show(false); return; }
      if (bs !== p.bsAlt) { if (p.bsAlt === 'fly') spritz(p, .5); else if (bs === 'bite') spritz(p, .8); else if (bs === 'fight' && p.bsAlt) spritz(p, .9); p.bsAlt = bs; }
      if (bs === 'fight' && (p.platschT -= dt) <= 0) { p.platschT = .7; spritz(p, .4 + .4 * q.strain); }
      t.bobber.position.copy(ziel); t.setBobber(bs); t.update(dt); pub.bob = { x: ziel.x, y: ziel.y, z: ziel.z };
      if (flug >= 1) { t.bobber.updateMatrixWorld(true); t.top.getWorldPosition(ziel); }
      t.setLine(spitze, ziel, bs === 'fight' ? 0 : bs === 'bite' ? .1 : bs === 'fly' ? .35 : .7);
    }

    /* ---------- Namensschild ---------- */
    function schildAn(p) {
      if (p.schild || !eltern) return; const e = p.schild = document.createElement('div'); e.textContent = p.pub.name;
      e.style.cssText = 'position:absolute;left:0;top:0;display:none;pointer-events:none;background:var(--paper,#fff6e2);color:var(--ink,#2b1c12);border:2px solid var(--ink,#2b1c12);border-radius:4px;padding:1px 7px;font-size:13px;font-weight:600;white-space:nowrap;will-change:transform';
      eltern.append(e);
    }
    function namen(el) { eltern = el || null; for (const p of leute.values()) { if (p.schild) p.schild.remove(); p.schild = null; schildAn(p); } }
    // Hügel oder Hütte zwischen Kamera und Kopf? Bäume zählen nicht
    function frei(a, b) {
      const ia = !!(innen && innen(a.x, a.z)), ib = !!(innen && innen(b.x, b.z)); if (ia !== ib) return false;
      for (let i = 1; i < 14; i++) { const k = i / 14, x = lerp(a.x, b.x, k), z = lerp(a.z, b.z, k), y = lerp(a.y, b.y, k), h = ground(x, z); if (h > y + .1 || (!ia && innen && y < h + 3.4 && innen(x, z))) return false; }
      return true;
    }
    function schild(p, dt, n, camera, fern, imBild) {
      const e = p.schild, S = e.style; if (!camera || !imBild || fern > 40) { S.display = 'none'; p.blick = 0; return; }
      kopf.set(p.pub.x, p.pub.y + lerp(2.12, 1.5, p.sitzt), p.pub.z); if (n > p.sichtT) { p.sichtT = n + .2; p.sicht = frei(camera.position, kopf); }
      kopf.project(camera); if (!(Math.abs(kopf.z) < 1)) { S.display = 'none'; return; }
      p.blick += ((p.sicht ? 1 : .35) * (p.pub.stumm ? .5 : 1) * clamp((40 - fern) / 12, 0, 1) - p.blick) * Math.min(1, dt * 8);
      S.display = ''; S.opacity = p.blick.toFixed(2); S.transform = `translate(${((kopf.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - kopf.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%) scale(${clamp(1.08 - fern * .009, .75, 1).toFixed(2)})`;
    }

    function kollidiert(x, z, r = .35) {
      let b = null, n = .3 + r; if (!zahl(x) || !zahl(z)) return null;
      for (const p of leute.values()) { if (!p.da || p.sitzt > 0 || p.pub.stumm) continue; const d = Math.hypot(p.pub.x - x, p.pub.z - z); if (d < n) { n = d; b = p.pub; } } return b;
    }
    function dispose() {
      if (ende) return; for (const id of [...leute.keys()]) weg(id); ende = true;
      for (const { t } of zeug) { t.group.removeFromParent(); t.group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); } zeug.length = 0; group.removeFromParent();
    }
    return { group, da, weg, look, lage, update, namen, alle, kollidiert, dispose };
  };
})();
