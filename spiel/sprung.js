/* sprung.js - Ein Fisch springt aus dem Wasser, danach bleiben Ringe an der Eintauchstelle. Klassisches Script, setzt makeSprung.
 *
 * makeSprung({THREE, C, water, map}) -> {group, springe, ringe, treffer(x,z), beende(), update(dt), fertig}
 *   group unverschoben in die Szene hängen, update(dt) jedes Bild.
 *   springe({x,y,z,art,cm,richtung,shiny,promi}) -> true, wenn der Sprung beginnt (nie zwei zugleich in der Luft).
 *     x,z: Eintauchstelle, dort entstehen die Ringe. y: Wasserhöhe. richtung: Winkel wie überall, vorwärts = (sin, cos).
 *     Der Fisch kommt 1,7 bis 2,8 m davor aus dem Wasser und ist größer als in echt, damit man ihn von weitem erkennt. Noch sichtbare alte Ringe werden ersetzt.
 *     Läge der Weg über Land oder einem Steg, dreht sich richtung bis zur nächsten freien Seite, an engen Stellen wird der Sprung kürzer. map ist freiwillig, sonst MAPS[1].
 *   ringe: {x,z}, solange Ringe da sind, sonst null. treffer: Punkt höchstens 1,7 m neben den Ringen.
 *   beende(): Ringe verschwinden sanft und zählen sofort nicht mehr. fertig: nichts mehr zu sehen, keine Kosten.
 * Beim Aufbau wird je Art ein Modell angelegt und in den ersten Bildern unter der Erde gezeichnet, damit der erste Sprung nicht ruckelt. */
(function () {
  'use strict';
  const PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const DAUER = 1.25, RINGZEIT = 10, WEITE = 1.7, WEG = .6;

  window.makeSprung = function ({ THREE, C, water, map = (window.MAPS || [])[1] }) {
    const group = new THREE.Group(), modelle = {}, W = C.welt, CM = 100; group.name = 'sprung';
    // Nachts dunkler, aber nie so dunkel, dass man die Stelle übersieht
    const uN = { value: new THREE.Color(1, 1, 1) }, hell = { value: new THREE.Color('#fffaf0') }, schaum = { value: new THREE.Color(C.S.colors.foam) }, tief = W.farbe(C.S.colors.waterDeep), gold = { value: new THREE.Color('#ffe9a0') };

    /* ---------- Ringe: flach auf dem Wasser ---------- */
    const uR = { uZ: { value: 0 }, uA: { value: 0 }, uN, schaum, tief, gold };
    const ringe = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4).rotateX(-PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: uR,
      vertexShader: 'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform float uZ,uA;uniform vec3 uN,schaum,tief,gold;varying vec2 p;
       void main(){float r=length(p),an=atan(p.y,p.x),fw=max(fwidth(r),.0005),a=0.,s=0.;r+=.030*sin(an*5.+uZ*.8)+.018*sin(an*9.-uZ*1.3);
        for(int i=0;i<4;i++){float w0=uZ*.21-float(i)*.25;if(w0<0.)continue;float f=fract(w0),n=floor(w0)+float(i),R=mix(.10,1.95,f),w=max(mix(.075,.050,f),fw*1.2);
         float k=smoothstep(0.,.08,f)*smoothstep(1.,.62,f)*smoothstep(-1.15,-.65,sin(an*3.+n*2.1)+.35*sin(an*7.-n));
         a=max(a,smoothstep(w*1.35,w*.7,abs(r-R)*(1.+.35*sin(an*4.+n)))*k);s=max(s,smoothstep(w*2.4,w*.9,abs(r-R-w*1.7))*k);}
        vec2 z=p*7.+.35*sin(p.yx*5.+uZ*.7),q=fract(z)-.5;float h=fract(sin(dot(floor(z),vec2(12.99,78.23)))*43758.5),g=step(.80,h)*smoothstep(.40,.12,length(q))*pow(.5+.5*sin(uZ*(2.+h*2.)+h*60.),5.)*smoothstep(1.9,1.3,length(p));
        float t=.20*smoothstep(1.8,.2,r);                                 // ruhiger, dunkler Fleck, damit sich die Ringe abheben
        float al=max(max(a,g),max(s*.60,t))*uA;if(al<.01)discard;
        vec3 c=mix(tief,mix(schaum,gold,g)*uN,clamp(max(a,g)*1.15,0.,1.));gl_FragColor=vec4(c,al);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
       }`
    }));
    ringe.renderOrder = 4; ringe.frustumCulled = false; ringe.name = 'sprungringe'; group.add(ringe); if (water && water.hideInMirror) water.hideInMirror(ringe);

    /* ---------- Tropfen und Glitzersterne: ein Zeichenaufruf ---------- */
    const NT = 34, NG = 9, N = NT + NG, sg = new THREE.InstancedBufferGeometry(), dat = ['iA', 'iB', 'iC'].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.usage = THREE.DynamicDrawUsage; sg.setAttribute(n, a); return a; });
    sg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); sg.setIndex([0, 1, 2, 0, 2, 3]); sg.instanceCount = N;
    const uS = { uZ: { value: 0 }, uG: { value: 0 }, uY: { value: 0 }, uN, hell, gold, rand: tief };
    // iA: Ort, Beginn; iB: Geschwindigkeit, Größe; iC: Art (0 Tropfen, 1 Stern über den Ringen), Zufall
    const funkeln = new THREE.Mesh(sg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: uS,
      vertexShader: `attribute vec4 iA,iB,iC;uniform float uZ,uG,uY;varying vec2 c;varying float k,stern;
       void main(){float t=uZ-iA.w;vec3 p=iA.xyz;c=position.xy;stern=iC.x;
        if(iC.x<.5){p+=iB.xyz*t;p.y-=4.9*t*t;k=step(0.,t)*step(uY-.02,p.y);stern=step(.62,fract(iC.y*7.3+t*2.2));}
        else{float w=uZ*(.55+iC.y*.3)+iC.y*9.,n=floor(w);k=pow(max(sin(fract(w)*3.1416),0.),2.)*uG;p.xz+=.35*vec2(sin(n*2.3+iC.y*20.),cos(n*1.7+iC.y*31.));}
        vec4 mv=viewMatrix*vec4(p,1.);float g=max(iB.w,-mv.z*mix(.0042,.0085,iC.x))*(iC.x<.5?mix(.8,1.7,stern):k);
        if(k<.02)g=0.;mv.xy+=position.xy*g;gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `uniform vec3 uN,hell,gold,rand;varying vec2 c;varying float k,stern;
       void main(){float w,a,i;if(stern>.5){vec2 q=abs(c)*1.2;float d=pow(q.x,.55)+pow(q.y,.55);w=fwidth(d)+.02;a=smoothstep(1.12+w,1.12-w,d);i=smoothstep(.86+w,.86-w,d);}
        else{float d=length(c*vec2(1.25,1.));w=fwidth(d)+.02;a=smoothstep(.98+w,.98-w,d);i=smoothstep(.72+w,.72-w,d);}
        if(a<.02)discard;gl_FragColor=vec4(mix(rand,mix(gold,hell,smoothstep(.7,.1,length(c)))*uN,i),a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
       }`
    }));
    funkeln.frustumCulled = false; funkeln.renderOrder = 7; funkeln.name = 'sprungfunkeln'; group.add(funkeln); if (water && water.hideInMirror) water.hideInMirror(funkeln);

    /* ---------- Modelle ---------- */
    const modell = (art, shiny, promi) => {
      const k = promi || art + (shiny ? '*' : ''); if (modelle[k]) return modelle[k];
      const f = window.makeFish({ THREE, C, art, cm: CM, shiny, promi }), halter = new THREE.Group(); halter.add(f.group); halter.rotation.order = 'YXZ'; group.add(halter);
      return modelle[k] = { f, halter };
    };
    if (water && water.splash) water.splash(500, 500, .01); // auch der Platscher des Wassers soll beim ersten Sprung schon übersetzt sein
    let warm = 3; // so viele Bilder lang alles winzig unter der Erde zeichnen: Texturen und Shader landen dabei auf der Grafikkarte
    for (const art in window.FISCH_FARBEN || {}) modell(art);
    for (const o of group.children) { o.position.y = -60; o.scale.setScalar(.001); o.visible = true; }

    /* ---------- Ablauf ---------- */
    let phase = null, t = 0, m = null, o = null, ort = null, weg = 0, abbruch = false, raus = false, rein = false, H = 1, L = .5, tiefe = .3, bahn = 1.4, roll = 1, schraube = false; // phase: null | 'sprung' | 'ringe'
    const ruhe = () => { phase = null; ort = null; ringe.visible = funkeln.visible = false; if (m) m.halter.visible = false; m = null; };
    const hoehe = q => -tiefe + (H + tiefe) * 4 * q * (1 - q), strecke = q => (q - 1) * bahn; // Mitte des Fisches, Strecke endet an der Eintauchstelle

    // Stege und Brücken als Strecken [ax,az,bx,bz]
    const decks = map ? [...(map.piers || []).map(p => [p.x, p.z, p.x + Math.sin(p.rot) * p.len, p.z + Math.cos(p.rot) * p.len]), ...(map.bridges || []).map(b => { const s = Math.sin(b.rot) * b.len / 2, c = Math.cos(b.rot) * b.len / 2; return [b.x - s, b.z - c, b.x + s, b.z + c]; })] : [];
    const nass = (x, z) => { const q = map.zone(x, z); return !!q && q.depth > .4 && decks.every(d => { const vx = d[2] - d[0], vz = d[3] - d[1], k = clamp(((x - d[0]) * vx + (z - d[1]) * vz) / (vx * vx + vz * vz), 0, 1); return Math.hypot(x - d[0] - vx * k, z - d[1] - vz * k) > 1.7; }); };
    function freieRichtung(x, z, r) {
      if (!map || !map.zone) return r;
      for (let n = 0; n < 3; n++, bahn *= .72) for (let i = 0; i < 24; i++) { const w = r + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * PI / 12; if ([.35, .7, 1, 1 + L * .4 / bahn].every(k => nass(x - Math.sin(w) * bahn * k, z - Math.cos(w) * bahn * k))) return w; }
      return r;
    }
    function springe(e) {
      if (phase === 'sprung') return false;
      if (warm > 0) { warm = 0; for (const c of group.children) { c.visible = false; c.scale.setScalar(1); c.position.set(0, 0, 0); } }
      ruhe(); o = { ...e, richtung: e.richtung || 0 }; const cm = clamp(o.cm || 45, 15, 160);
      L = clamp(.42 + cm / 100 * 1.1, .72, 1.85); H = lerp(1.15, 1.75, clamp((cm - 25) / 85, 0, 1)); tiefe = L * .55 + .08; bahn = 1.25 + L * .75; roll = Math.random() < .5 ? 1 : -1; schraube = Math.random() < .3; o.richtung = freieRichtung(o.x, o.z, o.richtung);
      m = modell(o.art, o.shiny, o.promi); if (!m.halter.parent) group.add(m.halter); m.halter.scale.setScalar(L * 100 / CM); phase = 'sprung'; t = 0; abbruch = raus = rein = false;
      const s = Math.sin(o.richtung), c = Math.cos(o.richtung), zu = Math.random, v = bahn / DAUER, [A, B, D] = dat;
      for (let i = 0; i < NT; i++) { // Tropfen lösen sich unterwegs vom Fisch
        const q = .16 + .62 * Math.pow(i / NT, 1.25), d = strecke(q) + (zu() - .5) * L * .7, vy = (H + tiefe) * 4 * (1 - 2 * q) / DAUER, sei = (zu() - .5) * 1.5;
        A.setXYZW(i, o.x + s * d + c * sei * .10, o.y + Math.max(.03, hoehe(q) + (zu() - .5) * .12), o.z + c * d - s * sei * .10, q * DAUER);
        B.setXYZW(i, s * v * .55 + c * sei, vy * .55 + zu() * 1.1, c * v * .55 - s * sei, lerp(.014, .030, zu()) * (.8 + L * .4)); D.setXYZW(i, 0, zu(), 0, 0);
      }
      for (let i = 0; i < NG; i++) { const a = i * 2.4, r = .35 + 1.15 * Math.sqrt(i / NG); A.setXYZW(NT + i, o.x + Math.cos(a) * r, o.y + .06 + zu() * .08, o.z + Math.sin(a) * r, 0); B.setXYZW(NT + i, 0, 0, 0, .055); D.setXYZW(NT + i, 1, (i * .618) % 1, 0, 0); }
      dat.forEach(a => { a.needsUpdate = true; });
      uS.uY.value = o.y; uS.uG.value = 0; ringe.position.set(o.x, o.y + .016, o.z); funkeln.visible = true; bewege(0); m.halter.visible = true;
      return true;
    }
    function bewege(dt) {
      const q = clamp(t / DAUER, 0, 1), d = strecke(q), y = hoehe(q), vy = (H + tiefe) * 4 * (1 - 2 * q), k = m.halter;
      k.position.set(o.x + Math.sin(o.richtung) * d, o.y + y, o.z + Math.cos(o.richtung) * d);
      // Kopf zeigt in Flugrichtung und legt sich dabei auf die Seite, manchmal mit einer ganzen Schraube um die eigene Achse
      const e = q * q * (3 - 2 * q); k.rotation.set(Math.atan2(vy, bahn) * .92, o.richtung + PI, roll * (schraube ? 2 * PI * e : .55 * Math.sin(PI * q) + .22 * Math.sin(q * 19))); m.f.update(dt, 1);
      if (!raus && y > -L * .30) { raus = true; const a = strecke(q); splash(o.x + Math.sin(o.richtung) * a, o.z + Math.cos(o.richtung) * a, .35 + L * .5); }
      if (!rein && q > .5 && y < L * .30) { rein = true; splash(o.x, o.z, .6 + L * .8); }
    }
    const splash = (x, z, g) => { if (water && water.splash) water.splash(x, z, g); };

    function update(dt) {
      if (warm > 0) { if (--warm === 0) for (const c of group.children) { c.visible = false; c.scale.setScalar(1); c.position.set(0, 0, 0); } return; }
      if (!phase) return;
      t += dt; uS.uZ.value = t; const u = W.uLicht.value; uN.value.setRGB(lerp(.30, 1, clamp(u.r, 0, 1)), lerp(.34, 1, clamp(u.g, 0, 1)), lerp(.42, 1, clamp(u.b, 0, 1)));
      if (phase === 'sprung') {
        bewege(dt);
        if (t >= DAUER) { m.halter.visible = false; m = null; phase = 'ringe'; if (abbruch) return ruhe(); ort = { x: o.x, z: o.z }; ringe.visible = true; }
      }
      if (phase === 'ringe') {
        const r = t - DAUER; if (abbruch) weg -= dt; if (r >= RINGZEIT) ort = null;
        const a = clamp(r / .35, 0, 1) * clamp((RINGZEIT - r) / 2.6, 0, 1) * (abbruch ? clamp(weg / WEG, 0, 1) : 1);
        uR.uZ.value = r + .9; uR.uA.value = uS.uG.value = a;
        if (r >= RINGZEIT || (abbruch && weg <= 0)) ruhe();
      }
    }
    return {
      group, springe, update,
      beende() { if (!phase || abbruch) return; abbruch = true; ort = null; weg = WEG; },
      treffer: (x, z) => !!ort && Math.hypot(x - ort.x, z - ort.z) <= WEITE,
      get ringe() { return ort; }, get fertig() { return !phase; }
    };
  };
})();
