/* klang.js - Klangwelt ohne Sounddateien, alles entsteht mit WebAudio: Wetter, Wasser, Tiere, Effekte, Musik.
 * Klassisches Script, setzt window.makeKlang. makeKlang() -> { start, aktiv, setLaut, laut, stumm, update, spiele, schleife, dispose }
 * start() beim ersten Klick oder Tastendruck rufen, vorher ist alles wirkungslos. update(dt, z) in jedem Bild:
 *   z = {stunde,licht,regen,wind,gewitter,nebel,innen,tuer,pause,hoerer:{x,y,z,yaw},quellen:[{id,x,y,z,staerke}]}
 *   Quellen: wasserfall, fluss, see, feuer, herd, motor (staerke = Tempo, 0 = Leerlauf, Motor aus = Quelle weglassen)
 * spiele(name, {x,y,z,kraft,...}) für einzelne Klänge (Liste FX), schleife(name, an, opt) für rolle, spannung, drehen, brutzeln.
 * Hütte: haemmern, ausbau, huettenstufe, raeuchern, trophaee. Tal: sprung (mit x,z; Platscher folgt nach 1,25 s wie in sprung.js), sprungbonus, promi, promifang, fund, hinweis.
 * Donner kommt nur über spiele('donner', {entfernung}), nie von selbst. Nur zum Messen: makeKlang({ctx, zufall}) mit OfflineAudioContext. */
window.makeKlang = function (intern) {
  'use strict';
  const Z = intern && intern.zufall || Math.random, SR = 24000, MAX_STIMMEN = 24, TAU = Math.PI * 2;
  const klemm = (v, a = 0, b = 1) => v > a ? (v < b ? v : b) : a; // macht aus undefined und NaN a
  const zw = (a, b) => a + (b - a) * Z(), wahl = a => a[Math.floor(Z() * a.length)], hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const zahl = (v, sonst) => Number.isFinite(v) ? v : sonst;

  const laut = { gesamt: 0.8, umgebung: 0.8, effekte: 0.8, musik: 0.5 };
  let ctx = null, B = null, bus = null, still = false, tot = false;
  let stimmen = [], hoch = 0; // laufende Einzelklänge, Höchststand
  const dauer = {}, schl = {}; // Dauerklänge der Umgebung und Schleifen, werden bei Bedarf gebaut
  const ohr = { x: 0, y: 0, z: 0, yaw: 0 };

  // ---------- Klangvorrat: einmal erzeugte Puffer ----------
  function puffer(sek, kanaele, fn) {
    const n = Math.round(sek * SR), b = new AudioBuffer({ length: n, numberOfChannels: kanaele, sampleRate: SR });
    for (let c = 0; c < kanaele; c++) fn(b.getChannelData(c), n, c);
    return b;
  }
  // Gleichanteil weg und auf Spitze oder Effektivwert bringen
  function norm(d, spitze, rms) {
    let m = 0, p = 0, q = 0;
    for (let i = 0; i < d.length; i++) m += d[i];
    m /= d.length;
    for (let i = 0; i < d.length; i++) { const v = d[i] -= m, a = v < 0 ? -v : v; if (a > p) p = a; q += v * v; }
    const f = rms ? rms / Math.sqrt(q / d.length) : spitze / p;
    for (let i = 0; i < d.length; i++) d[i] *= f;
  }
  // Rauschen, dessen Ende in den Anfang überblendet
  function rauschen(sek, machQuelle) {
    return puffer(sek, 2, (d, n) => {
      const f = Math.round(SR * 0.3), q = machQuelle();
      for (let i = 0; i < 400; i++) q();
      for (let i = 0; i < n; i++) d[i] = q();
      for (let i = 0; i < f; i++) d[i] = d[i] * Math.sqrt(i / f) + q() * Math.sqrt(1 - i / f);
      norm(d, 0, 0.18);
    });
  }
  const weiss = () => () => Z() * 2 - 1;
  const rosa = () => { let a = 0, b = 0, c = 0; return () => { const w = Z() * 2 - 1; a = 0.99765 * a + w * 0.099; b = 0.963 * b + w * 0.2965; c = 0.57 * c + w * 1.0527; return a + b + c + w * 0.1848; }; };
  const braun = () => { let a = 0, b = 0; return () => { a = a * 0.985 + (Z() * 2 - 1) * 0.1; b += (a - b) * 0.35; return b; }; };

  // Gedämpfter Ton (tau = Abklingzeit), am Pufferende läuft er vorn weiter
  function tupf(d, n, bei, f1, f2, g, tau, an = 0.0006) {
    const len = Math.min(n, Math.round(tau * 7 * SR)), k = Math.exp(-1 / (tau * SR)), ka = Math.exp(-1 / (an * SR));
    let e = g, a = 1, ph = Z() * TAU, o = Math.floor(bei * SR) % n;
    for (let j = 0; j < len; j++) { ph += TAU * (f1 + (f2 - f1) * j / len) / SR; a *= ka; d[o] += Math.sin(ph) * e * (1 - a); e *= k; if (++o === n) o = 0; }
  }
  function knack(d, n, bei, g, tau, weich) {
    const len = Math.round(tau * 7 * SR), k = Math.exp(-1 / (tau * SR)); let e = g, y = 0, o = Math.floor(bei * SR) % n;
    for (let j = 0; j < len; j++) { y += ((Z() * 2 - 1) * e - y) * weich; d[o] += y; e *= k; if (++o === n) o = 0; }
  }
  // Instrument: Teiltöne [Verhältnis, Anteil, Abklingzeit], dazu ein Anschlaggeräusch
  function instrument(f, sek, teile, anschlag = 0, weich = 0.3) {
    return { f, b: puffer(sek, 1, (d, n) => {
      for (const [v, g, tau] of teile) { const k = Math.exp(-1 / (tau * SR)); let e = g; for (let i = 0; i < n; i++) { d[i] += Math.sin(TAU * f * v * i / SR) * e; e *= k; } }
      if (anschlag) knack(d, n, 0, anschlag, 0.004, weich);
      formen(d, n);
    }) };
  }
  function formen(d, n) { norm(d, 0.8); const a = 24, e = Math.round(n * 0.25); for (let i = 0; i < a; i++) d[i] *= i / a; for (let i = 0; i < e; i++) d[n - 1 - i] *= i / e; }
  // Gezupfte Saite nach Karplus-Strong
  function saite(ton, sek, daempf) {
    const N = Math.round(SR / ton - 0.5);
    return { f: SR / (N + 0.5), b: puffer(sek, 1, (d, n) => {
      const r = new Float32Array(N); let y = 0;
      for (let i = 0; i < N; i++) { y += (Z() * 2 - 1 - y) * 0.35; r[i] = y; }
      const s = Math.floor(N * 0.2), r2 = r.slice(); // Zupfstelle nimmt einige Obertöne weg
      for (let i = 0; i < N; i++) r[i] = r2[i] - r2[(i + s) % N];
      let m = 0; for (const v of r) m += v / N; for (let i = 0; i < N; i++) r[i] -= m;
      for (let i = 0, p = 0; i < n; i++) { const q = p + 1 === N ? 0 : p + 1; d[i] = r[p]; r[p] = (r[p] + r[q]) * 0.5 * daempf; p = q; }
      formen(d, n);
    }) };
  }
  function vorrat() {
    const b = {
      weiss: rauschen(3.1, weiss), rosa: rauschen(6.7, rosa), braun: rauschen(7.9, braun),
      tropfen: puffer(6.1, 2, (d, n) => { for (let i = 0; i < 620; i++) { const f = zw(1300, 4600); tupf(d, n, zw(0, 6), f, f * zw(0.8, 1.3), Math.pow(Z(), 3), zw(0.0015, 0.006)); if (i % 2) knack(d, n, zw(0, 6), Math.pow(Z(), 3) * 1.4, 0.0016, 0.6); } norm(d, 0.7); }),
      dach: puffer(5.3, 2, (d, n) => { for (let i = 0; i < 640; i++) { const f = zw(240, 1000), g = Math.pow(Z(), 2.5); tupf(d, n, zw(0, 5.2), f, f * 0.85, g, zw(0.005, 0.016)); knack(d, n, zw(0, 5.2), g * 0.7, 0.003, 0.3); } norm(d, 0.7); }),
      gurgeln: puffer(8.3, 2, (d, n) => { for (let i = 0; i < 150; i++) { const f = zw(260, 1150); tupf(d, n, zw(0, 8.2), f, f * zw(1.1, 1.7), Math.pow(Z(), 1.6), zw(0.012, 0.04), 0.004); } norm(d, 0.6); }),
      // kleine Wellen am Ufer: weiche Schwaden und ein paar Blasen
      ufer: puffer(11.3, 2, (d, n, c) => {
        const q = rosa(); let y = 0; const h = new Float32Array(n);
        for (let t = 0.2, k = 0; t < 9.6; t += [2.1, 1.5, 2.6, 1.8][k++ % 4]) { const o = Math.round((t + c * 0.12) * SR), l = Math.round(1.5 * SR); for (let i = 0; i < l && o + i < n; i++) { const u = i / l; h[o + i] += Math.pow(Math.sin(Math.PI * Math.pow(u, 0.55)), 2) * [1, 0.6, 0.85, 0.5][k % 4]; } }
        for (let i = 0; i < n; i++) { y += (q() - y) * 0.22; d[i] = y * h[i] * 0.3; }
        for (let i = 0; i < 26; i++) { const f = zw(320, 900); tupf(d, n, zw(0, 11), f, f * 1.5, zw(0.05, 0.3), zw(0.015, 0.035), 0.004); } norm(d, 0.6); }),
      knistern: puffer(9.7, 2, (d, n) => { for (let i = 0; i < 26; i++) { const t = zw(0, 9.6), m = 1 + Math.floor(Z() * 6); for (let k = 0; k < m; k++) knack(d, n, t + Z() * Z() * 0.35, Math.pow(Z(), 2) + 0.05, zw(0.0008, 0.005), zw(0.25, 0.8)); } norm(d, 0.7); }),
      brutzeln: puffer(4.7, 2, (d, n) => { for (let i = 0; i < 900; i++) knack(d, n, zw(0, 4.7), Math.pow(Z(), 4) + 0.03, zw(0.0005, 0.002), 0.8); norm(d, 0.6); }),
      // drei Grillen mit eigenem Takt
      grillen: puffer(9.6, 2, (d, n, c) => {
        for (const [f, takt, g, links] of [[3950, 0.8, 0.8, 0.8], [4320, 0.6, 0.55, 0.2], [3620, 1.2, 0.4, 0.5]]) {
          const seite = c ? 1 - links : links;
          for (let t = 0; t < 9.59; t += takt) { if (Z() < 0.12) continue; const v = t + zw(0, 0.04) + c * 0.0004, p = 3 + (Z() < 0.4), ff = f * zw(0.995, 1.005);
            for (let k = 0; k < p; k++) { const o = Math.round((v + k * 0.036) * SR), l = Math.round(0.024 * SR), gg = g * seite * (0.6 + 0.4 * k / p); for (let i = 0; i < l; i++) { const s = Math.sin(Math.PI * i / l); d[(o + i) % n] += Math.sin(TAU * ff * i / SR) * s * s * gg; } } }
        } norm(d, 0.6); }),
      rolle: puffer(1.5, 1, (d, n) => { for (let i = 0; i < 24; i++) { const t = i / 16 + zw(0, 0.006), g = zw(0.6, 1); tupf(d, n, t, 1500, 1300, g * 0.6, 0.004); tupf(d, n, t, 640, 600, g * 0.5, 0.007); knack(d, n, t, g * 0.7, 0.002, 0.45); } norm(d, 0.6); }),
      walzen: puffer(1.2, 1, (d, n) => { for (let i = 0; i < 18; i++) { const t = i / 15 + zw(0, 0.004), g = i % 3 ? 0.55 : 1; tupf(d, n, t, 420, 330, g * 0.8, 0.011); tupf(d, n, t, 980, 900, g * 0.3, 0.005); knack(d, n, t, g * 0.35, 0.003, 0.3); } norm(d, 0.6); }),
      knarz: puffer(3.7, 1, (d, n) => { for (let t = 0.1; t < 3.5; t += zw(0.011, 0.03) + (Z() < 0.06 ? zw(0.2, 0.5) : 0)) { const f = zw(380, 620); tupf(d, n, t, f, f * 0.9, zw(0.2, 0.9), 0.005); tupf(d, n, t, f * 2.3, f * 2.2, zw(0.1, 0.4), 0.003); } norm(d, 0.6); }),
      I: {
        saiteT: saite(98, 3, 0.9965), saiteM: saite(196, 2.6, 0.996), saiteH: saite(392, 2, 0.994),
        kalimba: instrument(392, 1.7, [[1, 1, 0.42], [2.01, 0.16, 0.2], [5.4, 0.13, 0.05], [8.9, 0.04, 0.02]], 0.35, 0.2),
        glocke: instrument(784, 2, [[1, 1, 0.5], [2.003, 0.4, 0.3], [3.01, 0.16, 0.16], [4.18, 0.1, 0.09]], 0.1, 0.4),
        schelle: instrument(1568, 0.9, [[1, 1, 0.17], [1.51, 0.5, 0.13], [2.76, 0.28, 0.06], [0.5, 0.3, 0.1]], 0.2, 0.6),
        muenze: instrument(2150, 0.55, [[1, 1, 0.09], [1.58, 0.7, 0.07], [2.31, 0.4, 0.045], [3.2, 0.16, 0.025]], 0.5, 0.7),
        holz: instrument(300, 0.3, [[1, 1, 0.03], [1.94, 0.55, 0.018], [3.3, 0.3, 0.009], [0.52, 0.7, 0.04]], 0.6, 0.25),
        metall: instrument(520, 0.5, [[1, 1, 0.05], [1.71, 0.7, 0.045], [2.63, 0.5, 0.03], [4.1, 0.25, 0.018]], 0.6, 0.5)
      }
    };
    return b;
  }

  // ---------- Verdrahtung ----------
  const gain = g => { const n = ctx.createGain(); n.gain.value = g; return n; };
  const filter = (typ, f, q = 0.7) => { const n = ctx.createBiquadFilter(); n.type = typ; n.frequency.value = f; n.Q.value = q; return n; };
  const kette = (...n) => { for (let i = 1; i < n.length; i++) n[i - 1].connect(n[i]); return n[n.length - 1]; };
  // Weiches Nachführen. o.s merkt sich das letzte Ziel, damit unveränderte Werte nichts kosten.
  function gleit(o, name, param, wert, tau = 0.2) {
    const alt = o.s[name];
    if (alt !== undefined && Math.abs(alt - wert) <= Math.abs(alt) * 0.012 + 1e-5) return;
    o.s[name] = wert; param.setTargetAtTime(wert, ctx.currentTime, tau);
  }
  function aufbau() {
    const b = bus = { s: {} };
    b.gesamt = gain(0);
    // Ausgang: Trittschall weg, Begrenzer, sanfte Kappung unter 1. GRENZE gleicht die Eigenverstärkung des Begrenzers aus.
    const lim = ctx.createDynamicsCompressor(), form = ctx.createWaveShaper(), kurve = new Float32Array(2049);
    lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 16; lim.attack.value = 0.003; lim.release.value = 0.18;
    for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, a = Math.abs(x); kurve[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35)); }
    form.curve = kurve;
    b.lim = lim; b.form = form; b.nach = gain(1); b.tief = filter('highpass', 32, 0.7);
    kette(b.gesamt, b.tief, lim, b.nach, form, ctx.destination);
    for (const k of ['umgebung', 'effekte', 'musik']) { b[k] = gain(laut[k] * laut[k]); }
    b.senke = gain(1); // macht beim Biss kurz Platz
    b.umgebung.connect(b.senke); b.musik.connect(b.senke); b.senke.connect(b.gesamt); b.effekte.connect(b.gesamt);
    b.ruhe = gain(1); b.ruhe.connect(b.umgebung); // Spielpause
    b.aussenF = filter('lowpass', 16000, 0.5); b.aussen = gain(1); kette(b.aussen, b.aussenF, b.ruhe);
    b.innenF = filter('lowpass', 1500, 0.5); b.innen = gain(1); kette(b.innen, b.innenF, b.ruhe);
    b.schleife = gain(1); b.schleife.connect(b.effekte);
    b.musikPegel = gain(1); b.musikPegel.connect(b.musik);
    // Hall: kurzer, dunkler werdender Nachklang; je Bereich ein eigener Zulauf, damit Regler und Wände auch für ihn gelten
    const n = Math.round(ctx.sampleRate * 1.5), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / n; y += ((Z() * 2 - 1) - y) * (0.65 * Math.pow(1 - t, 2) + 0.05); d[i] = y * Math.exp(-5.5 * t) * (1 - t) * Math.min(1, i / (ctx.sampleRate * 0.012)); } }
    b.hall = ctx.createConvolver(); b.hall.buffer = ir;
    b.hallE = gain(1); b.hallM = gain(1); b.hallA = gain(1); b.hallAF = filter('lowpass', 9000, 0.5);
    // Der Hall sitzt vor dem Gesamtregler, die Zuläufe tragen die Kanalregler
    b.hallE.connect(b.hall); b.hallM.connect(b.hall); kette(b.hallA, b.hallAF, b.hall); b.hall.connect(b.gesamt);
    regler(0);
  }
  function regler(tau) {
    if (!bus) return;
    const q = v => v * v, setz = (n, w, t) => gleit(bus, n, bus[n].gain, w, t || 0.03);
    setz('umgebung', q(laut.umgebung)); setz('effekte', q(laut.effekte)); setz('musik', q(laut.musik));
    setz('hallE', q(laut.effekte)); setz('hallM', q(laut.musik)); hallAussen();
    setz('gesamt', still ? 0 : q(laut.gesamt), tau);
  }
  let wand = 1; // wie viel von draußen durchkommt
  const hallAussen = () => gleit(bus, 'hallA', bus.hallA.gain, laut.umgebung * laut.umgebung * wand, 0.2);

  // ---------- Stimmen ----------
  // Lautstärke und Seite eines Punktes für den Hörer; rechts = (cos yaw, -sin yaw)
  const lage = { g: 1, pan: 0, d: 0 };
  function orte(p, ref, max, hoch = 1.4) {
    const dx = p.x - ohr.x, dz = p.z - ohr.z, dy = zahl(p.y, ohr.y) - ohr.y, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const c = Math.cos(ohr.yaw), s = Math.sin(ohr.yaw), i = Math.min(1, d / 2.5) / (d || 1);
    lage.d = d; lage.pan = (dx * c - dz * s) * i * 0.8;
    lage.g = klemm(1 - d / max) / (1 + Math.pow(d / ref, hoch)) * (1 - 0.12 * klemm((dx * s + dz * c) * i));
    return lage;
  }
  const laufend = t => { let n = 0; for (const v of stimmen) for (const q of v.quellen) if (q.von <= t + 0.03 && q.bis > t) n++; return n; };
  const trenne = v => { for (const k of v.knoten) k.disconnect(); v.knoten.length = 0; };
  function raeumen() {
    const t = ctx.currentTime;
    for (let i = stimmen.length - 1; i >= 0; i--) if (stimmen[i].ende + 0.05 < t) { trenne(stimmen[i]); stimmen.splice(i, 1); }
  }
  function beende(v, t) {
    v.aus.gain.cancelScheduledValues(t); v.aus.gain.setTargetAtTime(0, t, 0.02);
    for (const q of v.quellen) { q.s.stop(t + 0.16); q.bis = Math.min(q.bis, t + 0.16); }
    v.ende = t + 0.16; v.prio = 9;
  }
  // Neue Einzelstimme oder null, wenn zu viel los ist. Wichtiges verdrängt Unwichtiges.
  function stimme(ziel, hallZiel, { g = 1, pan = 0, hall = 0, lp = 0, prio = 1 }) {
    raeumen();
    const t = ctx.currentTime, voll = MAX_STIMMEN - (prio < 3 ? 6 : 12); let n = laufend(t);
    if (n >= voll && prio < 1 || stimmen.length > 40 && prio < 3) return null;
    while (n >= voll) {
      let opfer = null;
      for (const v of stimmen) if (v.prio <= prio && (!opfer || v.prio < opfer.prio)) opfer = v;
      if (!opfer) { if (prio < 3) return null; break; }
      for (const q of opfer.quellen) if (q.von <= t + 0.03 && q.bis > t) n--;
      beende(opfer, t);
    }
    const v = { knoten: [], quellen: [], t0: t + 0.006, ende: t + 0.1, prio, aus: gain(g) };
    let e = v.aus; v.knoten.push(e);
    if (lp) { const f = filter('lowpass', lp, 0.5); v.knoten.push(f); e = kette(e, f); }
    if (pan) { const p = ctx.createStereoPanner(); p.pan.value = klemm(pan, -1, 1); v.knoten.push(p); e = kette(e, p); }
    e.connect(ziel);
    if (hall) { const h = gain(hall); v.knoten.push(h); e.connect(h); h.connect(hallZiel); }
    stimmen.push(v);
    return Object.assign(v, bausteine);
  }
  const bausteine = {
    lauf(s, von, bis, offset) {
      this.knoten.push(s);
      if (this.prio < 5 && laufend(von) >= MAX_STIMMEN) return; // im größten Gedränge fällt ein Ton weg
      if (offset === undefined) s.start(von); else s.start(von, offset); s.stop(bis); this.quellen.push({ s, von, bis }); this.ende = Math.max(this.ende, bis);
    },
    // Hüllkurve: Anstieg a, bis halt (Anteil von d) gehalten, dann ausklingend
    huelle(t, d, a, g, halt) {
      const e = gain(0), p = e.gain; a = Math.min(a, d * 0.6); g = Math.max(g, 1e-4);
      p.setValueAtTime(0, t); p.linearRampToValueAtTime(g, t + a);
      if (halt) p.setValueAtTime(g, t + Math.max(a, d * halt));
      p.exponentialRampToValueAtTime(g * 0.002, t + d); p.linearRampToValueAtTime(0, t + d + 0.012);
      this.knoten.push(e); return e;
    },
    // f -> bis (optional über mitte), lp Tiefpass, vib [Hz, Cent]
    ton({ f, bis, mitte, t = 0, d, a = 0.005, g = 0.2, typ = 'sine', lp, halt, vib }) {
      const o = ctx.createOscillator(), s = this.t0 + t; o.type = typ;
      o.frequency.setValueAtTime(f, s);
      if (mitte) o.frequency.exponentialRampToValueAtTime(mitte, s + d * 0.4);
      if (bis) o.frequency.exponentialRampToValueAtTime(bis, s + d);
      if (vib) { const l = ctx.createOscillator(), h = gain(vib[1]); l.frequency.value = vib[0]; l.connect(h); h.connect(o.detune); l.start(s); l.stop(s + d + 0.02); this.knoten.push(l, h); }
      const e = this.huelle(s, d, a, g, halt);
      if (lp) { const q = filter('lowpass', lp); this.knoten.push(q); kette(o, q, e, this.aus); } else kette(o, e, this.aus);
      this.lauf(o, s, s + d + 0.02);
    },
    rausch({ buf = 'rosa', t = 0, d, a = 0.004, g = 0.3, typ = 'bandpass', f = 1000, bis, mitte, q = 0.8, rate = 1, halt }) {
      const n = ctx.createBufferSource(), s = this.t0 + t, w = filter(typ, f, q), e = this.huelle(s, d, a, g, halt);
      n.buffer = B[buf]; n.loop = true; n.playbackRate.value = rate * zw(0.94, 1.06);
      if (bis) { w.frequency.setValueAtTime(f, s); if (mitte) w.frequency.exponentialRampToValueAtTime(mitte, s + d * 0.4); w.frequency.exponentialRampToValueAtTime(bis, s + d); }
      this.knoten.push(w); kette(n, w, e, this.aus);
      this.lauf(n, s, s + d + 0.02, Z() * (n.buffer.duration - 0.1));
    },
    // Instrument anschlagen: f in Hz, d kürzt ab
    schlag(name, f, t = 0, g = 0.3, d = 0) {
      const i = name === 'saite' ? (f < 140 ? B.I.saiteT : f < 290 ? B.I.saiteM : B.I.saiteH) : B.I[name];
      const n = ctx.createBufferSource(), s = this.t0 + t, r = f / i.f * zw(0.997, 1.003), len = i.b.duration / r, e = d && d < len ? this.huelle(s, d, 0.002, g * zw(0.9, 1.08)) : gain(g * zw(0.9, 1.08));
      if (!(d && d < len)) this.knoten.push(e);
      n.buffer = i.b; n.playbackRate.value = r; kette(n, e, this.aus);
      this.lauf(n, s, s + (d && d < len ? d + 0.02 : len));
    },
    // Folge kurzer Pfiffe auf einem Oszillator: [Beginn, Dauer, von Hz, bis Hz, Stärke]
    pfeife(noten, typ = 'sine', lp) {
      const o = ctx.createOscillator(), e = gain(0), s = this.t0; let ende = 0; o.type = typ;
      for (const [t, d, f1, f2, g] of noten) {
        const b = s + t, a = Math.min(0.02, d * 0.3);
        o.frequency.setValueAtTime(f1, b); o.frequency.exponentialRampToValueAtTime(f2, b + d);
        e.gain.setValueAtTime(0, b); e.gain.linearRampToValueAtTime(g, b + a); e.gain.linearRampToValueAtTime(g * 0.7, b + d * 0.6); e.gain.linearRampToValueAtTime(0, b + d);
        ende = Math.max(ende, t + d);
      }
      this.knoten.push(e);
      if (lp) { const q = filter('lowpass', lp); this.knoten.push(q); kette(o, q, e, this.aus); } else kette(o, e, this.aus);
      this.lauf(o, s, s + ende + 0.02);
    },
    blase(t, f, g, d = 0.09) { this.ton({ f, bis: f * zw(1.5, 2), t, d, a: 0.006, g }); }
  };

  // ---------- Einzelklänge ----------
  // [Pegel, Hall, Rang (höher verdrängt niedriger), Bauplan(v, opt, kraft)]
  let fuss = 1;
  const melodie = (v, i, noten, abstand, g, t = 0, d = 0) => noten.forEach((m, k) => v.schlag(i, hz(m), t + k * abstand * zw(0.96, 1.04), g, d));
  const muenzen = (v, n, von, bis, g) => { for (let i = 0; i < n; i++) v.schlag('muenze', 2150 * zw(0.85, 1.2), von + (bis - von) * (i + Z() * 0.7) / n, g * zw(0.5, 1)); };
  const FX = {
    schritt: [1.5, 0.05, 0, (v, o, k) => {
      const r = o.rennen ? 1.35 : 1, g = r * zw(0.75, 1); fuss = -fuss;
      const b = o.boden;
      if (b === 'holz') { v.schlag('holz', zw(175, 215), 0, 0.19 * g); v.rausch({ d: 0.06, f: 900, g: 0.12 * g }); if (Z() < 0.12) v.rausch({ buf: 'knarz', t: 0.05, d: 0.2, a: 0.06, f: 700, g: 0.12 }); }
      else if (b === 'stein') { v.rausch({ buf: 'weiss', d: 0.045, f: zw(1900, 2500), g: 0.8 * g, q: 1.2 }); v.schlag('holz', zw(290, 340), 0, 0.09 * g); }
      else if (b === 'wasser') { v.rausch({ d: 0.24, a: 0.02, f: 600, bis: 1500, g: 0.5 * g }); v.blase(0.05, zw(380, 560), 0.12 * g); v.blase(0.13, zw(500, 750), 0.09 * g); }
      else if (b === 'weg') { for (let i = 0; i < 4; i++) v.rausch({ buf: 'weiss', t: i * zw(0.012, 0.028), d: 0.035, a: 0.002, f: zw(1700, 3200), q: 1.4, g: zw(0.3, 0.6) * g }); v.ton({ f: 130, bis: 70, d: 0.09, g: 0.12 * g }); }
      else { v.rausch({ d: 0.13, a: 0.018, f: zw(1500, 2100), g: 0.5 * g, q: 0.6 }); v.rausch({ t: 0.05, d: 0.1, a: 0.02, f: zw(2400, 3200), g: 0.24 * g }); v.ton({ f: 110, bis: 65, d: 0.08, g: 0.09 * g }); }
    }],
    ausholen: [1.6, 0.08, 1, v => { v.rausch({ d: 0.4, a: 0.2, f: 350, bis: 850, g: 0.55 }); v.schlag('holz', 520, 0.03, 0.12); }],
    wurf: [1.5, 0.12, 2, (v, o, k) => {
      v.rausch({ d: 0.42, a: 0.11, f: 500, mitte: 1900 + 700 * k, bis: 600, g: 0.8, q: 1.1 });
      v.rausch({ buf: 'rolle', t: 0.12, d: 0.6 + 0.7 * k, a: 0.05, f: 2600, bis: 1300, g: 0.55, rate: 2.6, q: 0.6 }); // Schnur läuft ab
    }],
    platsch: [1, 0.2, 1, (v, o, k) => {
      const f = 1500 - 850 * k;
      v.ton({ f: 420 - 230 * k, bis: 130 - 50 * k, d: 0.1 + 0.12 * k, g: 0.4 });
      v.rausch({ d: 0.2 + 0.5 * k, a: 0.006, f: f * 1.5, bis: f * 0.7, g: 0.25 + 0.5 * k, q: 0.5 });
      if (k > 0.45) v.rausch({ t: 0.12, d: 0.6 * k + 0.2, a: 0.1, f: 2300, bis: 1200, g: 0.25 * k });
      for (let i = 0; i < 2 + k * 4; i++) v.blase(0.07 + i * zw(0.05, 0.1), zw(420, 900) * (1.2 - 0.4 * k), zw(0.06, 0.16));
    }],
    zupfen: [1.2, 0.12, 2, v => { v.blase(0, zw(520, 640), 0.22, 0.07); v.schlag('kalimba', hz(74), 0.01, 0.2, 0.3); v.schlag('holz', 480, 0, 0.14); }],
    // Glöckchen an der Rutenspitze: zweimal drei schnelle, steigende Schläge, dazu ein satter Plumps
    biss: [1.4, 0.16, 5, v => {
      v.ton({ f: 330, bis: 105, d: 0.17, g: 0.45 }); v.rausch({ d: 0.16, f: 900, bis: 500, g: 0.3 });
      [0, 0.085, 0.17, 0.42, 0.505, 0.59].forEach((t, i) => { const m = [79, 83, 86][i % 3]; v.schlag('schelle', hz(m + 12), t, 0.3 + 0.08 * (i % 3), i < 5 ? 0.5 : 0); v.schlag('kalimba', hz(m), t, 0.36, i < 5 ? 0.5 : 0); });
    }],
    anhieb: [1.2, 0.1, 2, v => { v.rausch({ d: 0.2, a: 0.05, f: 700, bis: 2600, g: 0.7, q: 1 }); v.schlag('saite', 196, 0.07, 0.5, 0.45); v.ton({ f: 240, bis: 420, t: 0.07, d: 0.2, g: 0.16, typ: 'triangle' }); }],
    fischruck: [1, 0.12, 1, (v, o, k) => { v.ton({ f: 150, bis: 75, d: 0.18, g: 0.45 }); v.schlag('saite', zw(120, 145), 0, 0.35, 0.35); v.rausch({ t: 0.03, d: 0.25 + 0.2 * k, a: 0.02, f: 1300, bis: 700, g: 0.3 + 0.35 * k }); v.blase(0.14, zw(450, 700), 0.12); }],
    riss: [1, 0.2, 3, v => { v.rausch({ buf: 'weiss', d: 0.06, a: 0.001, f: 2600, g: 0.7, q: 0.6 }); v.ton({ f: 900, bis: 210, d: 0.32, g: 0.22, typ: 'triangle', vib: [22, 60] }); v.schlag('saite', 147, 0.02, 0.5, 0.7); v.schlag('kalimba', hz(62), 0.36, 0.3); v.schlag('kalimba', hz(57), 0.58, 0.3); }],
    fang: [0.85, 0.3, 3, v => { melodie(v, 'kalimba', [67, 71, 74, 79], 0.115, 0.4); melodie(v, 'saite', [55, 62, 67, 71], 0.03, 0.28, 0.46); v.schlag('glocke', hz(83), 0.47, 0.16); }],
    fangrekord: [0.9, 0.35, 3, v => {
      melodie(v, 'kalimba', [67, 71, 74, 79, 76, 79, 83], 0.12, 0.38); melodie(v, 'saite', [43, 55, 62, 67, 71], 0.035, 0.26, 0.84); melodie(v, 'glocke', [79, 83, 86, 91], 0.09, 0.15, 0.95);
      for (const m of [55, 62, 71]) v.ton({ f: hz(m), t: 0.8, d: 1.7, a: 0.3, g: 0.07, typ: 'triangle', lp: 1200, halt: 0.4 });
    }],
    shiny: [1, 0.6, 4, v => {
      const p = [79, 83, 86, 88, 91, 93, 95, 98];
      for (let i = 0; i < 13; i++) v.schlag('glocke', hz(p[klemm(Math.round(i * 0.55 + zw(-1, 1)), 0, 7)]), i * 0.095 + zw(0, 0.03), 0.24 * (1 - i * 0.045), 0.9);
      for (const m of [67, 74, 78]) v.ton({ f: hz(m), d: 2.2, a: 0.7, g: 0.07, halt: 0.5, vib: [4.5, 9] });
      v.rausch({ buf: 'weiss', d: 1.6, a: 0.6, f: 4200, bis: 7500, g: 0.035, q: 2 });
    }],
    freilassen: [1, 0.25, 1, v => { v.rausch({ d: 0.5, a: 0.05, f: 1300, bis: 500, g: 0.45 }); v.ton({ f: 300, bis: 130, d: 0.16, g: 0.22 }); for (let i = 0; i < 4; i++) v.blase(0.2 + i * 0.11, 760 - i * 90, 0.11); v.schlag('kalimba', hz(74), 0.3, 0.22); v.schlag('kalimba', hz(79), 0.5, 0.2); }],
    klick: [1.8, 0.03, 1, v => { v.schlag('holz', zw(640, 700), 0, 0.34, 0.09); v.schlag('kalimba', hz(79), 0, 0.09, 0.12); }],
    auf: [1, 0.12, 1, v => { v.rausch({ d: 0.2, a: 0.08, f: 700, bis: 1800, g: 0.16 }); v.schlag('kalimba', hz(67), 0.02, 0.28, 0.5); v.schlag('kalimba', hz(74), 0.1, 0.28, 0.6); }],
    zu: [1, 0.1, 1, v => { v.rausch({ d: 0.18, a: 0.05, f: 1600, bis: 600, g: 0.16 }); v.schlag('kalimba', hz(74), 0.01, 0.24, 0.4); v.schlag('kalimba', hz(67), 0.09, 0.26, 0.45); }],
    aufnehmen: [1, 0.06, 1, v => { v.ton({ f: 300, bis: 620, d: 0.09, g: 0.3 }); v.rausch({ d: 0.1, a: 0.02, f: 1700, g: 0.14 }); v.schlag('kalimba', hz(76), 0.05, 0.18, 0.3); }],
    ablegen: [1, 0.07, 1, v => { v.schlag('holz', zw(190, 220), 0, 0.4); v.rausch({ d: 0.07, f: 700, g: 0.14 }); }],
    fehler: [1, 0.08, 1, v => { v.schlag('kalimba', hz(58), 0, 0.42, 0.3); v.schlag('kalimba', hz(55), 0.13, 0.42, 0.4); }],
    muenze: [1, 0.12, 1, v => { v.schlag('muenze', zw(2050, 2250), 0, 0.3); v.schlag('muenze', zw(2650, 2900), 0.07, 0.34); }],
    verkauf: [1, 0.15, 2, v => { muenzen(v, 6, 0, 0.42, 0.3); v.schlag('metall', 330, 0.45, 0.16); v.schlag('holz', 160, 0.46, 0.35); v.schlag('schelle', hz(91), 0.52, 0.34); v.schlag('glocke', hz(83), 0.52, 0.2); }],
    bestellt: [1.3, 0.12, 2, v => { for (const b of [0, 0.62]) for (let i = 0; i < 8; i++) v.schlag('schelle', i % 2 ? 1180 : 1400, b + i * 0.045, 0.2 + (i === 7) * 0.08, i === 7 ? 0.5 : 0.12); v.schlag('holz', 420, 1.3, 0.3); v.schlag('kalimba', hz(79), 1.4, 0.24); }],
    hupe: [1.2, 0.25, 2, v => { for (const [t, d] of [[0, 0.17], [0.26, 0.42]]) for (const f of [349, 440]) v.ton({ f: f * 0.985, bis: f, t, d, a: 0.02, g: 0.17, typ: 'sawtooth', lp: 1300, halt: 0.8 }); }],
    wagentuer: [1, 0.12, 1, v => { v.schlag('metall', 390, 0, 0.14); v.ton({ f: 120, bis: 58, t: 0.03, d: 0.17, g: 0.5 }); v.rausch({ t: 0.03, d: 0.13, f: 420, g: 0.5 }); v.schlag('metall', 250, 0.045, 0.2); }],
    tuerauf: [1.9, 0.12, 1, v => { v.schlag('metall', 620, 0, 0.12); v.schlag('holz', 330, 0.03, 0.2); v.rausch({ buf: 'knarz', t: 0.09, d: 0.65, a: 0.15, f: 520, bis: 900, g: 0.5, q: 1.5, rate: 0.9 }); v.rausch({ t: 0.08, d: 0.6, a: 0.25, f: 420, g: 0.12 }); }],
    tuerzu: [1, 0.15, 1, v => { v.rausch({ buf: 'knarz', d: 0.24, a: 0.08, f: 800, bis: 480, g: 0.3, q: 1.5 }); v.schlag('holz', 135, 0.24, 0.55); v.ton({ f: 105, bis: 60, t: 0.24, d: 0.16, g: 0.35 }); v.schlag('metall', 560, 0.29, 0.13); }],
    kochen: [1.2, 0.08, 1, v => { v.ton({ f: 360, bis: 170, d: 0.1, g: 0.35 }); v.blase(0.06, zw(380, 520), 0.2); v.blase(0.15, zw(500, 700), 0.13); v.rausch({ buf: 'brutzeln', t: 0.05, d: 0.7, a: 0.08, f: 3000, g: 0.4, q: 0.5 }); }],
    ruehren: [1, 0.06, 1, (v, o) => { v.rausch({ d: 0.26, a: 0.09, f: 500, mitte: 950, bis: 600, g: 0.4 }); v.schlag('holz', zw(360, 420), 0.05, 0.2); if (o.treffer) { const m = wahl([74, 76, 79]); v.schlag('kalimba', hz(m), 0.06, 0.34); v.schlag('glocke', hz(m + 12), 0.06, 0.07); } else if (o.treffer === false) v.schlag('kalimba', hz(52), 0.06, 0.3, 0.2); }],
    fertig: [1, 0.25, 2, v => { v.schlag('schelle', hz(91), 0, 0.26); melodie(v, 'kalimba', [71, 74, 79], 0.13, 0.36, 0.14); v.schlag('saite', hz(55), 0.4, 0.3); v.schlag('saite', hz(62), 0.43, 0.26); v.rausch({ d: 0.8, a: 0.2, f: 3200, bis: 2200, g: 0.06 }); }],
    angebrannt: [1, 0.12, 2, v => { v.rausch({ buf: 'brutzeln', d: 1.1, a: 0.04, f: 2500, bis: 1500, g: 0.7, q: 0.5 }); v.rausch({ d: 0.9, a: 0.05, f: 2600, bis: 1100, g: 0.16 }); melodie(v, 'saite', [55, 53, 50], 0.2, 0.36, 0.12); }],
    essen: [1, 0.04, 1, v => { for (let i = 0; i < 3; i++) { const t = i * zw(0.2, 0.24); v.rausch({ buf: 'brutzeln', t, d: 0.11, a: 0.012, f: 1500, q: 0.6, g: 0.9, rate: 0.6 }); v.rausch({ t, d: 0.1, a: 0.01, f: zw(650, 850), g: 0.4 }); } v.schlag('kalimba', hz(71), 0.72, 0.2); v.schlag('kalimba', hz(74), 0.82, 0.2); }],
    umziehen: [1.6, 0.06, 1, v => { [0, 0.17, 0.33].forEach((t, i) => v.rausch({ t, d: 0.21, a: 0.07, f: [1100, 1900, 1400][i], bis: [2100, 1100, 2300][i], g: 0.4, q: 0.7 })); v.schlag('kalimba', hz(79), 0.5, 0.16, 0.5); }],
    auftrag: [1, 0.2, 2, v => { v.schlag('holz', 380, 0, 0.26); v.schlag('holz', 380, 0.12, 0.26); melodie(v, 'kalimba', [74, 71, 79], 0.13, 0.32, 0.3); v.rausch({ t: 0.26, d: 0.14, a: 0.04, f: 2600, g: 0.1 }); }],
    auftragfertig: [0.9, 0.25, 3, v => { melodie(v, 'kalimba', [67, 74, 71, 79], 0.11, 0.36); melodie(v, 'saite', [55, 62, 67], 0.03, 0.28, 0.44); muenzen(v, 3, 0.55, 0.85, 0.16); }],
    stufe: [1, 0.35, 3, v => {
      melodie(v, 'saite', [48, 55, 60, 64], 0.03, 0.24, 0, 0.7); melodie(v, 'saite', [50, 57, 62, 66], 0.03, 0.24, 0.42, 0.7); melodie(v, 'saite', [43, 55, 59, 62, 67], 0.03, 0.26, 0.84);
      v.schlag('kalimba', hz(72), 0.02, 0.34); v.schlag('kalimba', hz(74), 0.44, 0.34); v.schlag('kalimba', hz(79), 0.86, 0.4); melodie(v, 'glocke', [83, 86, 91], 0.1, 0.17, 1.05);
    }],
    donner: [1.8, 0.5, 3, (v, o, k) => {
      const e = klemm(zahl(o.entfernung, 2), 0, 6), nah = klemm(1 - e / 2.5), t = e;
      if (nah > 0) {
        for (let i = 0; i < 4; i++) v.rausch({ buf: 'weiss', t: t + (i ? zw(0.03, 0.3) : 0), d: zw(0.08, 0.22), a: 0.002, f: zw(900, 2200), g: nah * (i ? zw(0.3, 0.6) : 0.8), q: 0.4 });
        v.rausch({ buf: 'braun', t, d: 1.5, a: 0.008, typ: 'lowpass', f: 900, bis: 130, g: 1.1 * nah });
      }
      const n = 4 + Math.round(e * 0.5), lang = 1.6 + e * 0.55;
      for (let i = 0; i < n; i++) { const f = zw(220, 480) * (1 + nah * 0.6) * (1 - e * 0.05); v.rausch({ buf: 'braun', t: t + i / n * lang * zw(0.7, 1.1), d: zw(1.4, 2.6), a: zw(0.08, 0.2) + e * 0.1, typ: 'lowpass', f, bis: f * 0.45, g: zw(0.4, 1) * (1 - i / n * 0.6) * (1.1 - e * 0.1) }); }
    }],
    walze: [1, 0.1, 2, (v, o) => { const nr = klemm(Math.round(zahl(o.nr, 0)), 0, 2); v.schlag('holz', 210, 0, 0.42); v.schlag('metall', 480, 0.004, 0.13); v.schlag('kalimba', hz([67, 71, 74][nr]), 0.01, 0.34, 0.6); }],
    hebel: [1.25, 0.1, 2, v => { for (let i = 0; i < 5; i++) v.schlag('metall', 560 + i * 45, i * 0.05, 0.1 + i * 0.015, 0.1); v.schlag('holz', 170, 0.29, 0.45); v.ton({ f: 190, bis: 330, t: 0.32, d: 0.28, g: 0.1, typ: 'triangle', vib: [26, 120] }); }],
    gewinn: [0.8, 0.25, 3, (v, o, k) => { const n = 4 + Math.round(k * 7), p = [67, 71, 74, 79, 83, 86, 91, 86, 88, 91, 95]; melodie(v, 'kalimba', p.slice(0, n), 0.09, 0.36); if (k > 0.3) melodie(v, 'saite', [55, 62, 67], 0.03, 0.26, n * 0.09); muenzen(v, 3 + Math.round(k * 9), 0.15, 0.5 + k * 1.3, 0.2); }],
    jackpot: [1.25, 0.35, 4, v => {
      [[43, 55, 62, 67], [48, 55, 64, 67], [50, 57, 62, 66], [43, 55, 62, 71]].forEach((c, i) => { melodie(v, 'saite', c, 0.03, 0.24, i * 0.52, i < 3 ? 0.8 : 0); melodie(v, 'kalimba', [c[1] + 24, c[2] + 12, c[3] + 12, c[2] + 24], 0.13, 0.3, i * 0.52, 0.7); });
      melodie(v, 'glocke', [79, 83, 86, 91, 95, 98], 0.085, 0.2, 2.08); muenzen(v, 22, 0.3, 3.2, 0.2);
      for (const m of [55, 62, 71]) v.ton({ f: hz(m), t: 2.05, d: 1.8, a: 0.2, g: 0.07, typ: 'triangle', lp: 1400, halt: 0.4 });
    }],
    niete: [1.25, 0.12, 2, v => { v.schlag('saite', hz(59), 0, 0.4, 0.35); v.schlag('saite', hz(57), 0.17, 0.4, 0.35); v.schlag('saite', hz(52), 0.34, 0.45, 0.8); v.schlag('holz', 180, 0.36, 0.2); }],
    // Vier Hammerschläge auf Holz, der Nagel klingt mit jedem Schlag höher; der letzte sitzt
    haemmern: [1.3, 0.1, 2, v => [0, 0.21, 0.42, 0.66].forEach((t, i) => {
      const g = [0.8, 0.88, 0.94, 1.1][i];
      v.schlag('holz', zw(196, 208), t, 0.5 * g); v.schlag('metall', 760 + i * 70, t, 0.12 * g, 0.14); v.ton({ f: 170, bis: 85, t, d: 0.09, a: 0.002, g: 0.26 * g }); v.rausch({ t, d: 0.045, a: 0.002, f: 1500, g: 0.24 * g });
    })],
    ausbau: [0.95, 0.25, 3, v => {
      v.schlag('holz', 210, 0, 0.42); v.schlag('holz', 280, 0.13, 0.36);
      melodie(v, 'kalimba', [67, 71, 74, 79], 0.1, 0.36, 0.28); melodie(v, 'saite', [55, 62, 67], 0.03, 0.26, 0.6); v.schlag('glocke', hz(86), 0.68, 0.15);
    }],
    // Fanfare: Anlauf C-D-G, dann Glocken über einem gehaltenen Akkord
    huettenstufe: [0.92, 0.38, 4, v => {
      v.schlag('holz', 200, 0, 0.36); [[48, 55, 60, 64], [50, 57, 62, 66], [43, 55, 62, 67, 71]].forEach((c, i) => melodie(v, 'saite', c, 0.03, 0.24, [0.06, 0.5, 1.12][i], i < 2 ? 0.75 : 0));
      for (const [m, t, d, g] of [[67, 0.06, 0.2, 0.3], [67, 0.24, 0.2, 0.3], [72, 0.36, 0.3, 0.34], [74, 0.5, 0.35, 0.34], [78, 0.8, 0.35, 0.34], [79, 1.12, 0, 0.42]]) v.schlag('kalimba', hz(m), t, g, d);
      for (const [m, t, d] of [[60, 0.06, 0.42], [62, 0.5, 0.58], [67, 1.12, 1.7], [71, 1.12, 1.7], [74, 1.12, 1.7]]) v.ton({ f: hz(m), t, d, a: 0.05, g: 0.075, typ: 'sawtooth', lp: 1100, halt: 0.5, vib: [5, 6] });
      melodie(v, 'glocke', [79, 83, 86, 91, 95], 0.1, 0.17, 1.3); v.rausch({ buf: 'weiss', t: 1.12, d: 1.2, a: 0.02, f: 6500, g: 0.03 });
    }],
    // Der Fisch schießt heraus, Tropfen in der Luft, nach 1,1 s klatscht er zurück
    sprung: [1.15, 0.2, 1, v => {
      v.rausch({ d: 0.36, a: 0.05, f: 700, mitte: 2100, bis: 1300, g: 0.5, q: 0.6 }); v.ton({ f: 190, bis: 430, d: 0.13, a: 0.012, g: 0.2 });
      for (let i = 0; i < 4; i++) v.blase(0.24 + i * zw(0.11, 0.17), zw(900, 1500), 0.05, 0.06);
      v.ton({ f: 270, bis: 88, t: 1.25, d: 0.2, g: 0.44 }); v.rausch({ t: 1.25, d: 0.5, a: 0.006, f: 1500, bis: 620, g: 0.62, q: 0.5 }); v.rausch({ t: 1.35, d: 0.5, a: 0.1, f: 2300, bis: 1200, g: 0.16 });
      for (let i = 0; i < 4; i++) v.blase(1.35 + i * zw(0.07, 0.11), zw(420, 820), zw(0.07, 0.14));
    }],
    sprungbonus: [1, 0.25, 3, v => { v.ton({ f: 340, bis: 700, d: 0.12, a: 0.008, g: 0.26 }); melodie(v, 'kalimba', [74, 79, 83, 86], 0.07, 0.36, 0.05); v.schlag('schelle', hz(91), 0.27, 0.22); v.schlag('glocke', hz(91), 0.33, 0.14); }],
    // Tiefes Grollen, zwei Halbtonschritte und ein Raunen im Wasser
    promi: [0.5, 0.5, 4, v => {
      v.ton({ f: 58, bis: 49, d: 2.8, a: 0.7, g: 0.34, halt: 0.45 }); v.ton({ f: 116, bis: 98, d: 2.8, a: 0.8, g: 0.2, typ: 'triangle', lp: 420, halt: 0.45, vib: [4, 14] });
      v.rausch({ buf: 'braun', d: 2.6, a: 0.9, typ: 'lowpass', f: 160, mitte: 420, bis: 140, g: 0.5 }); v.rausch({ buf: 'gurgeln', t: 0.3, d: 1.9, a: 0.6, f: 420, g: 0.3, rate: 0.55 });
      [[52, 0.25], [53, 0.75], [52, 1.25], [59, 1.75]].forEach(([m, t], i) => { v.schlag('saite', hz(m), t, 0.34, i < 3 ? 0.55 : 0); v.schlag('kalimba', hz(m + 12), t, 0.13); });
    }],
    promifang: [0.92, 0.4, 5, v => {
      for (const [m, t, d, g] of [[67, 0, 0.16, 0.32], [71, 0.13, 0.16, 0.32], [74, 0.26, 0.3, 0.36], [71, 0.44, 0.16, 0.3], [74, 0.57, 0.16, 0.34], [79, 0.72, 0, 0.44], [83, 1.5, 0, 0.3], [86, 1.62, 0, 0.3]]) v.schlag('kalimba', hz(m), t, g, d);
      melodie(v, 'saite', [43, 55, 62, 67], 0.03, 0.26, 0, 0.7); melodie(v, 'saite', [48, 55, 64, 67], 0.03, 0.26, 0.72, 0.8); melodie(v, 'saite', [43, 55, 62, 67, 71], 0.035, 0.27, 1.5);
      for (const [m, t, d] of [[67, 0.72, 0.8], [72, 0.72, 0.8], [67, 1.5, 1.9], [71, 1.5, 1.9], [74, 1.5, 1.9]]) v.ton({ f: hz(m), t, d, a: 0.05, g: 0.07, typ: 'sawtooth', lp: 1200, halt: 0.5, vib: [5, 6] });
      melodie(v, 'glocke', [79, 83, 86, 91, 95, 98], 0.085, 0.18, 1.72); muenzen(v, 6, 1.7, 2.6, 0.13);
    }],
    fund: [1, 0.22, 3, v => { v.ton({ f: 230, bis: 480, d: 0.16, a: 0.01, g: 0.26 }); v.rausch({ d: 0.34, a: 0.04, f: 1400, bis: 700, g: 0.3 }); for (let i = 0; i < 4; i++) v.blase(0.16 + i * 0.08, 1100 - i * 130, 0.08, 0.06); v.schlag('holz', 240, 0.28, 0.3); melodie(v, 'kalimba', [71, 76, 79], 0.12, 0.34, 0.36); v.schlag('glocke', hz(88), 0.62, 0.15); }],
    // Haken klimpert, Fisch hängt, dann zischt das Fett in der Glut
    raeuchern: [1.9, 0.1, 2, v => {
      [[0, 1.0], [0.07, 1.32], [0.17, 1.12]].forEach(([t, f], i) => { v.schlag('metall', 900 * f, t, 0.2 - i * 0.03, 0.3); v.schlag('muenze', 1900 * f, t, 0.12 - i * 0.02, 0.25); }); v.schlag('holz', 230, 0.26, 0.24);
      v.rausch({ buf: 'weiss', t: 0.32, d: 1.15, a: 0.09, f: 4600, bis: 2600, g: 0.6, q: 0.6 }); v.rausch({ buf: 'brutzeln', t: 0.34, d: 1.0, a: 0.08, f: 3000, g: 0.7, q: 0.5 }); v.rausch({ t: 0.34, d: 0.8, a: 0.2, f: 480, g: 0.14 });
    }],
    trophaee: [0.95, 0.32, 3, v => { v.schlag('holz', 230, 0, 0.42); v.schlag('metall', 820, 0, 0.09, 0.12); v.schlag('holz', 230, 0.17, 0.46); v.schlag('metall', 900, 0.17, 0.1, 0.12); melodie(v, 'saite', [55, 62, 67, 71], 0.03, 0.25, 0.42); melodie(v, 'kalimba', [74, 79], 0.2, 0.34, 0.45); melodie(v, 'glocke', [83, 91], 0.16, 0.15, 0.68); }],
    // Kommt immer gleich nach fund oder verkauf, darum erst nach einer halben Sekunde: Flüstern, dann ein kleines Fragezeichen
    hinweis: [1.2, 0.35, 2, v => {
      [[0.5, 0.12, 2600], [0.64, 0.09, 1900], [0.76, 0.16, 3100], [0.97, 0.2, 2200]].forEach(([t, d, f]) => v.rausch({ buf: 'weiss', t, d, a: 0.03, f, bis: f * 0.8, g: 0.9, q: 2 }));
      v.schlag('kalimba', hz(76), 0.98, 0.26, 0.4); v.schlag('kalimba', hz(75), 1.14, 0.24, 0.4); v.schlag('kalimba', hz(83), 1.32, 0.3); v.schlag('glocke', hz(95), 1.36, 0.08);
    }]
  };
  const ohneOrtDraussen = { donner: 1 };

  function spiele(name, opt) {
    const e = FX[name];
    if (!e || !bereit(true)) return;
    const o = opt || {}, k = klemm(zahl(o.kraft, 0.5)), stufe = name === 'platsch' ? 0.35 + 0.9 * k : name === 'donner' ? 0.7 + 0.6 * k : 1;
    let g = e[0] * stufe, pan = 0, lp = 0;
    if (Number.isFinite(o.x) && Number.isFinite(o.z)) { const l = orte(o, name === 'hupe' ? 14 : 7, name === 'hupe' ? 140 : 70); g *= l.g; pan = l.pan; if (l.d > 6) lp = 1500 + 14000 * Math.exp(-l.d / 18); if (g < 0.003) return; }
    if (name === 'schritt' && !pan) pan = fuss * 0.08;
    const d = ohneOrtDraussen[name], v = stimme(d ? bus.aussen : bus.effekte, d ? bus.hallA : bus.hallE, { g, pan, lp, hall: e[1], prio: e[2] });
    if (!v) return;
    e[3](v, o, k);
    hoch = Math.max(hoch, laufend(v.t0));
    if (name === 'biss') { const p = bus.senke.gain, t = v.t0; p.cancelScheduledValues(t); p.setTargetAtTime(0.38, t, 0.03); p.setTargetAtTime(1, t + 0.95, 0.4); }
  }

  // ---------- Dauerklänge ----------
  function neuDauer(ziel) {
    const v = { s: {}, knoten: [], quellen: [], ein: gain(0), pan: ctx.createStereoPanner(), leer: 0 };
    kette(v.ein, v.pan, ziel); v.knoten.push(v.ein, v.pan);
    v.k = n => { v.knoten.push(n); return n; };
    v.band = (buf, rate = 1) => { const n = v.k(ctx.createBufferSource()); n.buffer = B[buf]; n.loop = true; n.playbackRate.value = rate; n.start(ctx.currentTime, Z() * n.buffer.duration * 0.98); v.quellen.push(n); return n; };
    v.osz = (typ, f) => { const n = v.k(ctx.createOscillator()); n.type = typ; n.frequency.value = f; n.start(); v.quellen.push(n); return n; };
    return v;
  }
  function abbau(v) { for (const q of v.quellen) q.stop(); trenne(v); }
  // Baupläne: bau(v) verdrahtet auf v.ein
  const BAU = {
    wind: v => { v.f = v.k(filter('bandpass', 350, 0.55)); kette(v.band('rosa', 0.8), v.f, v.ein); },
    blaetter: v => { v.f = v.k(filter('lowpass', 5200, 0.4)); kette(v.band('rosa'), v.k(filter('highpass', 1700, 0.5)), v.f, v.ein); },
    regen: v => { v.f = v.k(filter('lowpass', 5000, 0.4)); kette(v.band('rosa', 1.03), v.k(filter('highpass', 450, 0.4)), v.f, v.ein); },
    tropfen: v => kette(v.band('tropfen'), v.ein),
    dach: v => { kette(v.band('dach'), v.ein); kette(v.band('rosa', 0.7), v.k(filter('bandpass', 420, 0.6)), v.k(gain(0.5)), v.ein); },
    grillen: v => kette(v.band('grillen'), v.ein),
    wasserfall: v => { v.f = v.k(filter('lowpass', 6000, 0.3)); v.f.connect(v.ein); v.band('rosa', 0.93).connect(v.f); kette(v.band('braun', 1.1), v.k(gain(0.4)), v.f); },
    fluss: v => { v.f = v.k(filter('lowpass', 4000, 0.4)); v.f.connect(v.ein); kette(v.band('rosa', 1.1), v.k(filter('bandpass', 750, 0.45)), v.k(gain(0.7)), v.f); kette(v.band('gurgeln'), v.k(gain(0.9)), v.f); },
    see: v => { v.f = v.k(filter('lowpass', 3000, 0.4)); kette(v.band('ufer'), v.f, v.ein); },
    feuer: v => { v.f = v.k(filter('lowpass', 7000, 0.4)); v.f.connect(v.ein); kette(v.band('knistern'), v.f); kette(v.band('braun', 0.8), v.k(filter('lowpass', 420, 0.5)), v.k(gain(0.35)), v.f); },
    herd: v => { v.f = v.k(filter('lowpass', 2200, 0.4)); v.f.connect(v.ein); kette(v.band('knistern', 0.8), v.f); kette(v.band('braun', 0.6), v.k(filter('lowpass', 300, 0.5)), v.k(gain(0.45)), v.f); },
    // Lieferwagen: tiefer weicher Ton, Zündtakt als Lautstärkeschwankung, etwas Rollgeräusch
    motor: v => {
      v.o = v.osz('sawtooth', 52); v.o2 = v.osz('triangle', 26); v.f = v.k(filter('lowpass', 260, 0.8)); v.takt = v.k(gain(0.8));
      kette(v.o, v.k(gain(0.35)), v.f); kette(v.o2, v.k(gain(0.5)), v.f); kette(v.f, v.takt, v.ein); v.l = v.osz('sine', 13); kette(v.l, v.k(gain(0.18)), v.takt.gain);
      v.r = v.k(gain(0.1)); kette(v.band('rosa', 0.7), v.k(filter('bandpass', 520, 0.6)), v.r, v.ein);
    },
    // Schleifen
    rolle: v => { v.b = v.band('rolle'); v.f = v.k(filter('lowpass', 3800, 0.5)); kette(v.b, v.f, v.ein); v.r = v.k(filter('bandpass', 900, 1.2)); kette(v.band('rosa'), v.r, v.k(gain(0.22)), v.ein); },
    spannung: v => { v.b = v.band('knarz'); kette(v.b, v.ein); v.o = v.osz('triangle', 330); v.l = v.osz('sine', 5.3); kette(v.l, v.k(gain(14)), v.o.detune); v.r = v.k(gain(0.05)); kette(v.o, v.k(filter('lowpass', 1400, 0.6)), v.r, v.ein); },
    drehen: v => { v.b = v.band('walzen', 1.15); kette(v.b, v.ein); kette(v.band('rosa'), v.k(filter('bandpass', 480, 0.9)), v.k(gain(0.25)), v.ein); },
    brutzeln: v => { kette(v.band('brutzeln'), v.k(filter('lowpass', 6500, 0.4)), v.ein); kette(v.band('rosa'), v.k(filter('highpass', 2600, 0.5)), v.k(filter('lowpass', 7000, 0.5)), v.k(gain(0.12)), v.ein); }
  };
  // Pegel eines Dauerklangs setzen; stumme werden nach einigen Sekunden abgebaut
  function setz(liste, name, ziel, pegel, dt, tau = 0.3) {
    let v = liste[name];
    if (!(pegel > 0.0006)) { if (!v) return null; v.leer += dt; gleit(v, 'g', v.ein.gain, 0, tau); if (v.leer > 5 * tau + 1.5) { abbau(v); delete liste[name]; } return null; }
    if (!v) { v = liste[name] = neuDauer(ziel); BAU[name](v); }
    v.leer = 0; gleit(v, 'g', v.ein.gain, pegel, tau);
    return v;
  }

  const SCHLEIFEN = {
    rolle: (v, o) => { const t = klemm(zahl(o.tempo, 0.5)); gleit(v, 'b', v.b.playbackRate, 0.5 + 1.2 * t, 0.08); gleit(v, 'r', v.r.frequency, 600 + 900 * t, 0.1); return 0.26 + 0.16 * t; },
    spannung: (v, o) => { const k = klemm(zahl(o.kraft, 0.5)); gleit(v, 'b', v.b.playbackRate, 0.7 + 0.7 * k, 0.1); gleit(v, 'o', v.o.frequency, 260 + 420 * k, 0.12); gleit(v, 'r', v.r.gain, 0.03 + 0.25 * k * k, 0.12); return 0.05 + 0.34 * Math.pow(k, 1.5); },
    drehen: () => 0.36, brutzeln: () => 0.45
  };
  function schleife(name, an, opt) {
    if (!SCHLEIFEN[name] || !bereit(true)) return;
    let v = schl[name];
    if (!an) { if (v) { v.an = false; gleit(v, 'g', v.ein.gain, 0, 0.05); v.aus = ctx.currentTime + 0.5; } return; }
    if (!v) { v = schl[name] = neuDauer(bus.schleife); BAU[name](v); }
    const o = opt || {}; let g = SCHLEIFEN[name](v, o) * (name === 'brutzeln' ? zahl(o.kraft, 1) : 1), pan = 0;
    if (Number.isFinite(o.x) && Number.isFinite(o.z)) { const l = orte(o, 6, 60); g *= l.g; pan = l.pan; }
    v.an = true; gleit(v, 'g', v.ein.gain, g, 0.05); gleit(v, 'pan', v.pan.pan, pan, 0.1);
  }

  // ---------- Tiere ----------
  function tier(g, pan, hall, weit) { return stimme(bus.aussen, bus.hallA, { g: g * (1 - 0.6 * weit), pan, hall: hall * (0.6 + weit), lp: 9000 - 5000 * weit, prio: 0 }); }
  const VOEGEL = {
    meise: () => { const n = [], h = zw(4300, 4700), z = 3 + Math.floor(Z() * 3); for (let i = 0; i < z; i++) n.push([i * 0.34, 0.11, h, h * 0.97, 0.8], [i * 0.34 + 0.15, 0.14, h * 0.78, h * 0.76, 1]); return n; },
    amsel: () => { const n = []; let t = 0; for (let i = 0, z = 4 + Z() * 3; i < z; i++) { const f = zw(1500, 2600), d = zw(0.13, 0.32); n.push([t, d, f, f * zw(0.82, 1.22), 1]); t += d + zw(0.02, 0.09); } for (let i = 0; i < 4; i++) { const f = zw(3200, 4600); n.push([t, 0.04, f, f * 0.8, 0.3]); t += 0.055; } return n; },
    zilpzalp: () => { const n = [], f = zw(3300, 3700); for (let i = 0, z = 6 + Z() * 5; i < z; i++) { const h = Z() < 0.5 ? 1 : 1.17; n.push([i * 0.235, 0.09, f * h * 1.12, f * h, zw(0.7, 1)]); } return n; },
    fink: () => { const n = []; let t = 0, f = zw(4300, 4700), s = 0.15; for (let i = 0; i < 10; i++) { n.push([t, s * 0.65, f * 1.08, f * 0.88, 0.5 + i * 0.05]); t += s; s *= 0.92; f *= 0.95; } n.push([t, 0.09, 2500, 3900, 0.9], [t + 0.1, 0.13, 3900, 2300, 0.9]); return n; },
    rotkehlchen: () => { const n = []; let t = 0; for (let i = 0; i < 12; i++) { const f = zw(3000, 5600), d = zw(0.05, 0.16); n.push([t, d, f, f * zw(0.75, 1.25), zw(0.3, 0.9)]); t += d + (Z() < 0.2 ? 0.14 : 0.02); } return n; },
    kuckuck: () => { const n = []; for (let i = 0; i < 3 + Z() * 3; i++) n.push([i * 1.25, 0.18, 668, 660, 0.9], [i * 1.25 + 0.36, 0.3, 534, 524, 1]); return n; }
  };
  const RUFE = {
    vogel(s) { const v = tier(0.075 * (s.art === 'kuckuck' ? 0.8 : 1), s.pan, 0.5, s.weit); if (v) v.pfeife(VOEGEL[s.art]()); },
    specht(s) { const v = tier(0.6, s.pan, 0.7, 0.8); if (v) for (let i = 0; i < 11; i++) v.schlag('holz', 520, i * 0.056, 0.7 * (1 - i * 0.06), 0.05); },
    // Waldkauz: ein langer Ruf, Pause, dann zitternd
    eule(s) { const v = tier(0.13, s.pan, 0.9, 0.6), f = zw(370, 410); if (!v) return; const n = [[0, 0.75, f * 1.03, f * 0.96, 1], [2.1, 0.13, f, f, 0.5]]; for (let i = 0; i < 9; i++) n.push([2.5 + i * 0.075, 0.068, f, f * 1.02, 0.55 + i * 0.03]); n.push([3.18, 0.7, f * 1.05, f * 0.93, 1]); v.pfeife(n, 'triangle', 700); },
    seetaucher(s) { const v = tier(0.1, s.pan, 1.2, 0.7), f = zw(560, 640); if (!v) return; v.ton({ f, mitte: f * 1.48, bis: f * 1.36, d: 1.9, a: 0.25, g: 1, halt: 0.75, vib: [5, 12] }); v.ton({ f: f * 2, mitte: f * 2.96, bis: f * 2.72, d: 1.9, a: 0.35, g: 0.16, halt: 0.7 }); v.ton({ f: f * 1.36, mitte: f * 1.46, bis: f * 0.98, t: 2.0, d: 1.5, a: 0.15, g: 0.7, halt: 0.4 }); },
    frosch(s) {
      const v = tier(0.16 * s.nah, s.pan, 0.3, 0.2); if (!v) return;
      const f = s.ton; let t = 0; for (let i = 0, z = 2 + Z() * 3; i < z; i++) { const n = []; for (let j = 0; j < 6; j++) n.push([t + j * 0.026, 0.025, f * (1 + j * 0.02), f * (1.02 + j * 0.02), 0.5 + 0.09 * j]); v.pfeife(n, 'triangle', 1800); t += zw(0.27, 0.36); }
    }
  };
  const uhr = { vogel: 1, frosch: 3, eule: 25, taucher: 70, specht: 40 };
  let saenger = [];
  function tiere(dt, u) {
    const ruhig = klemm(1 - u.regen * 1.8) * klemm(1 - u.gewitter * 2) * klemm(1.7 - u.wind * 1.9);
    // Vögel: Sänger bleiben eine Weile am Platz und wiederholen ihr Lied mit Pausen
    const st = u.stunde, dicht = (st > 4 && st < 9 ? 1 : st > 17 && st < 21 ? 0.6 : 0.33) * ruhig * klemm(u.licht * 2.5 - 0.35);
    uhr.vogel -= dt * dicht;
    if (uhr.vogel <= 0) {
      uhr.vogel = zw(1.1, 3.2);
      saenger = saenger.filter(s => s.rest > 0);
      if (saenger.length < 3 && (Z() < 0.5 || !saenger.length)) saenger.push({ art: Z() < 0.05 ? 'kuckuck' : wahl(['meise', 'amsel', 'amsel', 'zilpzalp', 'fink', 'rotkehlchen']), pan: zw(-0.85, 0.85), weit: zw(0.05, 1), rest: 2 + Math.floor(Z() * 4) });
      const s = wahl(saenger); s.rest--; RUFE.vogel(s);
    }
    if (dicht > 0.1) { uhr.specht -= dt; if (uhr.specht <= 0) { uhr.specht = zw(60, 150); RUFE.specht({ pan: zw(-0.8, 0.8) }); } }
    const nacht = klemm(1.25 - u.licht * 2.2) * ruhig;
    setz(dauer, 'grillen', bus.aussen, 0.085 * nacht * (0.6 + 0.4 * Math.sin(ctx.currentTime * 0.13) * Math.sin(ctx.currentTime * 0.047)), dt, 1.2);
    if (nacht > 0.3) {
      uhr.frosch -= dt; uhr.eule -= dt; uhr.taucher -= dt;
      if (uhr.frosch <= 0) { uhr.frosch = Z() < 0.6 ? zw(1.2, 4) : zw(8, 22); if (u.wasserNah > 0.05) RUFE.frosch({ nah: u.wasserNah, pan: klemm(u.wasserPan + zw(-0.35, 0.35), -0.9, 0.9), ton: wahl([510, 590, 720]) * zw(0.97, 1.03) }); }
      if (uhr.eule <= 0) { uhr.eule = zw(45, 120); RUFE.eule({ pan: zw(-0.9, 0.9) }); }
      if (uhr.taucher <= 0) { uhr.taucher = zw(130, 320); RUFE.seetaucher({ pan: zw(-0.7, 0.7) }); }
    }
  }

  // ---------- Musik ----------
  // Akkorde als Midi-Töne: erster ist der Bass. Alles in G-Dur / e-Moll, passend zu den Signalklängen.
  const STUECK = {
    tag: { schritt: 0.5, zupf: 'saite', flaeche: 0.02, folgen: [[[43, 55, 59, 62, 69], [40, 55, 59, 62, 67], [48, 55, 60, 64, 71], [50, 57, 62, 64, 69]], [[48, 55, 60, 64, 67], [43, 55, 59, 62, 71], [45, 52, 60, 64, 67], [50, 57, 62, 66, 69]]], lied: [67, 69, 71, 74, 76, 79, 81] },
    nacht: { schritt: 0.72, zupf: 'kalimba', flaeche: 0.034, folgen: [[[40, 52, 59, 62, 66], [48, 55, 59, 64, 67], [45, 52, 60, 64, 67], [47, 54, 57, 62, 66]], [[48, 52, 59, 64, 67], [43, 50, 59, 62, 66], [40, 52, 59, 64, 67], [40, 52, 59, 62, 66]]], lied: [62, 64, 67, 69, 71, 74] }
  };
  const mu = { pause: 5, t: 0, i: 0, takte: 0, stueck: null, folge: null, ton: 3, motiv: null };
  const note = (i, m, t, g, pan) => { const v = stimme(bus.musikPegel, bus.hallM, { g: 1, pan, hall: 0.35, prio: 0 }); if (v) v.schlag(i, hz(m), Math.max(0, t - v.t0), g); };
  function musik(dt, u) {
    const pegel = klemm(1 - u.gewitter * 1.1, 0.04) * (1 - 0.25 * u.regen);
    gleit(bus, 'musikPegel', bus.musikPegel.gain, pegel * (u.pause ? 0.7 : 1), 1.5);
    if (laut.musik < 0.01 || still) return;
    if (!mu.stueck) { mu.pause -= dt; if (mu.pause > 0) return; if (u.gewitter > 0.6) { mu.pause = 15; return; } mu.stueck = u.licht > 0.4 ? STUECK.tag : STUECK.nacht; mu.folge = wahl(mu.stueck.folgen); mu.i = 0; mu.takte = 8 + 4 * Math.floor(Z() * 2); mu.t = ctx.currentTime + 0.2; }
    if (mu.t < ctx.currentTime - 1) mu.t = ctx.currentTime + 0.1; // Fenster war verdeckt
    const S = mu.stueck;
    while (mu.stueck && mu.t < ctx.currentTime + 0.3) {
      const i = mu.i % 8, takt = Math.floor(mu.i / 8), c = mu.folge[takt % 4], t = mu.t + zw(0, 0.022), schluss = takt >= mu.takte - 1;
      if (i === 0) {
        note('saite', c[0], t, 0.15, -0.1);
        const v = stimme(bus.musikPegel, bus.hallM, { hall: 0.4, prio: 0 }), d = S.schritt * 9.5;
        if (v) for (const m of [c[1], c[3]]) v.ton({ f: hz(m) * zw(0.998, 1.002), t: Math.max(0, t - v.t0), d, a: d * 0.35, g: S.flaeche, typ: 'triangle', lp: 750, halt: 0.55 });
        if (takt % 4 === 0 || !mu.motiv) mu.motiv = [2, 3, 4, 5, 6, 7].map(() => Z() < 0.3 ? wahl([-1, 1, 1, -2, 0]) : null); // Motiv kehrt einen Durchlauf lang wieder
      }
      if (!schluss && i && Z() < [0, 0.25, 0.75, 0.35, 0.8, 0.25, 0.65, 0.2][i] * (S === STUECK.nacht ? 0.7 : 1)) note(S.zupf, c[1 + (i * 3 + takt) % 4] + (S.zupf === 'kalimba' ? 12 : 0), t, (S.zupf === 'kalimba' ? 0.06 : 0.1) * zw(0.6, 1), -0.25);
      if (!schluss && takt % 4 !== 3 && i > 1 && mu.motiv && mu.motiv[i - 2] !== null) { mu.ton = klemm(mu.ton + mu.motiv[i - 2], 0, S.lied.length - 1); note('kalimba', S.lied[mu.ton], t, 0.1 * zw(0.7, 1), 0.25); }
      mu.t += S.schritt; mu.i++;
      if (mu.i >= mu.takte * 8) { mu.stueck = null; mu.pause = zw(35, 85); }
    }
  }

  // ---------- Umgebung ----------
  // [Bezugsweite, Reichweite, Pegel, Helligkeit nah, Abklingweite der Höhen, drinnen]
  const QUELLEN = { wasserfall: [11, 130, 0.62, 7500, 28], fluss: [6, 60, 0.36, 4500, 18], see: [7, 60, 0.26, 3200, 25], feuer: [3.5, 32, 0.75, 7500, 10], herd: [3, 20, 0.5, 2800, 10, true], motor: [7, 110, 0.34, 0, 1] };
  const summe = {}; for (const id in QUELLEN) summe[id] = { q: 0, pan: 0, max: 0, d: 0, tempo: 0 };
  const boe = { wert: 0.4, ziel: 0.5, rest: 0, flirr: 0.5 };
  const u = { stunde: 12, licht: 1, regen: 0, wind: 0, gewitter: 0, nebel: 0, pause: false, wasserNah: 0, wasserPan: 0 };
  let rest = 1;
  function update(dt, z) {
    if (!z) return;
    const h = z.hoerer;
    if (h) { ohr.x = zahl(h.x, 0); ohr.y = zahl(h.y, 0); ohr.z = zahl(h.z, 0); ohr.yaw = zahl(h.yaw, 0); }
    if (!bereit()) return;
    rest += klemm(dt, 0, 0.5);
    if (rest < 0.06) return; // etwa 16-mal je Sekunde reicht, den Rest glätten die Regler
    dt = rest > 0.5 ? 0.06 : rest; rest = 0;
    raeumen();
    for (const n in schl) if (!schl[n].an && ctx.currentTime > schl[n].aus) { abbau(schl[n]); delete schl[n]; }

    u.stunde = zahl(z.stunde, 12); u.licht = klemm(zahl(z.licht, 1)); u.regen = klemm(z.regen); u.wind = klemm(z.wind); u.gewitter = klemm(z.gewitter); u.nebel = klemm(z.nebel); u.pause = !!z.pause;
    const { regen, nebel } = u, innen = !!z.innen, tuer = !!z.tuer, A = bus.aussen;

    // Wände und Tür
    wand = innen ? (tuer ? 0.62 : 0.34) : 1;
    gleit(bus, 'aussen', A.gain, wand, 0.18); gleit(bus, 'aussenF', bus.aussenF.frequency, innen ? (tuer ? 2800 : 750) : 16000 - 9000 * nebel, 0.18); gleit(bus, 'hallAF', bus.hallAF.frequency, innen ? (tuer ? 2500 : 700) : 8000, 0.18);
    gleit(bus, 'innen', bus.innen.gain, innen ? 1 : tuer ? 0.5 : 0.2, 0.18); gleit(bus, 'innenF', bus.innenF.frequency, innen ? 14000 : tuer ? 2500 : 600, 0.18);
    hallAussen(); gleit(bus, 'ruhe', bus.ruhe.gain, u.pause ? 0.45 : 1, 0.4); gleit(bus, 'schleife', bus.schleife.gain, u.pause ? 0 : 1, 0.08);

    // Wind mit Böen; ein Hauch weht immer
    if ((boe.rest -= dt) < 0) { boe.rest = zw(1.5, 5.5); boe.ziel = Z() < 0.35 ? zw(0.75, 1) : zw(0.05, 0.55); }
    boe.wert += (boe.ziel - boe.wert) * Math.min(1, dt / (boe.ziel > boe.wert ? 0.9 : 1.8)); boe.flirr += (Z() - boe.flirr) * Math.min(1, dt * 5);
    const w = klemm(0.1 + 0.9 * Math.max(u.wind, u.gewitter * 0.6)), zug = w * (0.4 + 0.75 * boe.wert);
    let v = setz(dauer, 'wind', A, 0.6 * Math.pow(zug, 1.35), dt, 0.4);
    if (v) { gleit(v, 'f', v.f.frequency, 220 + 520 * zug, 0.5); gleit(v, 'pan', v.pan.pan, (boe.flirr - 0.5) * 0.5, 0.8); }
    v = setz(dauer, 'blaetter', A, 0.26 * Math.pow(zug, 1.5) * (0.7 + 0.6 * boe.flirr), dt, 0.25);
    if (v) gleit(v, 'f', v.f.frequency, 3200 + 3200 * zug, 0.4);

    // Regen: Niesel besteht aus Tropfen, Guss vor allem aus Rauschen; drinnen prasselt das Dach
    v = setz(dauer, 'regen', A, 0.5 * Math.pow(regen, 1.5) * (0.88 + 0.2 * boe.wert), dt, 0.5);
    if (v) gleit(v, 'f', v.f.frequency, 3500 + 3500 * regen, 0.5);
    setz(dauer, 'tropfen', A, 0.24 * Math.sqrt(regen) * (1 - 0.35 * regen), dt, 0.5);
    setz(dauer, 'dach', bus.ruhe, innen ? 0.42 * Math.pow(regen, 0.9) : 0, dt, 0.2);

    // Ortsfeste Quellen: gleiche ids werden zu einer Stimme mit gewichteter Seite zusammengefasst
    for (const id in summe) { const s = summe[id]; s.q = s.pan = s.max = 0; s.d = 999; }
    if (z.quellen) for (const q of z.quellen) {
      const d = QUELLEN[q.id]; if (!d || !Number.isFinite(q.x) || !Number.isFinite(q.z)) continue;
      const l = orte(q, d[0], d[1]), st = klemm(zahl(q.staerke, 1)), g = l.g * (q.id === 'motor' ? 0.55 + 0.45 * st : st), s = summe[q.id];
      s.q += g * g; s.pan += l.pan * g * g; if (g > s.max) { s.max = g; s.d = l.d; s.tempo = st; }
    }
    for (const id in summe) {
      const s = summe[id], d = QUELLEN[id], g = Math.min(1, Math.sqrt(s.q)), v = setz(dauer, id, d[5] ? bus.innen : A, d[2] * g, dt, 0.25);
      s.p = s.q ? s.pan / s.q : 0;
      if (!v) continue;
      gleit(v, 'pan', v.pan.pan, s.p, 0.2);
      if (id === 'motor') { const f = 46 + 58 * s.tempo; gleit(v, 'o', v.o.frequency, f, 0.35); gleit(v, 'o2', v.o2.frequency, f / 2, 0.35); gleit(v, 'l', v.l.frequency, f / 4, 0.35); gleit(v, 'f', v.f.frequency, (360 + 540 * s.tempo) * (0.5 + 0.5 * Math.exp(-s.d / 40)), 0.3); gleit(v, 'r', v.r.gain, 0.1 + 0.55 * s.tempo, 0.3); }
      else gleit(v, 'f', v.f.frequency, 500 + d[3] * Math.exp(-s.d / d[4]) * (1 - 0.35 * nebel), 0.3);
    }
    const se = summe.see, fl = summe.fluss, na = se.max >= fl.max ? se : fl;
    u.wasserNah = klemm(na.max * 1.6); u.wasserPan = na.p;
    tiere(dt, u); musik(dt, u);
  }

  // ---------- Steuerung ----------
  // anlauf: gleich nach start() ist der Context noch nicht wach, die ersten Klänge dürfen trotzdem schon hinein
  const bereit = anlauf => !!ctx && !tot && (!!intern && !!intern.ctx || ctx.state === 'running' || !!anlauf && stimmen.length < 4);
  function start() {
    if (tot) return;
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!(intern && intern.ctx) && !AC) return;
        if (!B) B = intern && intern.vorrat || vorrat();
        ctx = intern && intern.ctx || new AC({ latencyHint: 'interactive' });
        aufbau();
      }
      if (!(intern && intern.ctx) && ctx.state !== 'running') { const p = ctx.resume(); if (p) p.catch(() => {}); }
    } catch (e) { ctx = bus = null; tot = true; } // kein Ton möglich, das Spiel läuft stumm weiter
  }
  // Puffer schon beim Laden erzeugen, damit der erste Klick nicht hakt
  try { if (window.AudioBuffer && (intern && intern.ctx || window.AudioContext)) B = intern && intern.vorrat || vorrat(); } catch (e) { B = null; }

  const api = {
    start, update, spiele, schleife,
    get aktiv() { return bereit(); },
    get laut() { return { ...laut }; },
    setLaut(kanal, v) { if (kanal in laut && Number.isFinite(v)) { laut[kanal] = klemm(v); regler(0.03); } },
    stumm(an) { still = !!an; regler(0.04); },
    dispose() {
      if (tot) return; tot = true;
      if (!ctx) return;
      for (const l of [dauer, schl]) for (const n in l) { abbau(l[n]); delete l[n]; }
      for (const v of stimmen) { for (const q of v.quellen) q.s.stop(); trenne(v); }
      stimmen = []; for (const n in bus) if (bus[n].disconnect) bus[n].disconnect();
      if (!(intern && intern.ctx)) ctx.close().catch(() => {});
      ctx = bus = B = null;
    }
  };
  if (intern) api.mess = { FX, get bus() { return bus; }, get vorrat() { return B; }, RUFE, VOEGEL, uhr, mu, SCHLEIFEN, stand: () => ({ stimmen: stimmen.length, laufend: laufend(ctx.currentTime), hoch, dauer: Object.keys(dauer), schleifen: Object.keys(schl), knoten: stimmen.reduce((a, v) => a + v.knoten.length, 0) + Object.values(dauer).concat(Object.values(schl)).reduce((a, v) => a + v.knoten.length, 0) }) };
  return api;
};
