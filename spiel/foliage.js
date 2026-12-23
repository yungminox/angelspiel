/* foliage.js - Bäume, Büsche, Wiese, Schilf und Felsen. Klassisches Script, setzt window.buildFoliage.
 * buildFoliage({THREE, map, C, quality}) -> {group, colliders, setDensity(q), update(t, camera)}
 * C kommt aus comic.js. Alle Pflanzen teilen sich einen gemalten Atlas (4 x 4 Felder), dadurch reichen wenige Draw Calls.
 * Bäume, Felsen, Schilf und colliders sind für alle Spieler gleich; setDensity ändert nur Wiese und Unterholz. */
window.buildFoliage = function (opts) {
  'use strict';
  const { THREE, map, C, quality = 1 } = opts;
  const S = C.S, COL = S.colors, TAU = Math.PI * 2, HALF = 110, ATLAS = 1024, CELL = 256;
  const V = C.V, group = new THREE.Group(), colliders = [];
  group.name = 'foliage';
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => '#' + new THREE.Color().setStyle(a, THREE.LinearSRGBColorSpace)
    .lerp(new THREE.Color().setStyle(b, THREE.LinearSRGBColorSpace), t).getHexString(THREE.LinearSRGBColorSpace);

  // Felder im Atlas
  const GRASS_A = 0, GRASS_B = 1, TALL = 2, FERN = 3, FLOWER = 4, FALLEN = 8, REED = 9, LILY = 10,
    LEAF_A = 11, LEAF_B = 12, NEEDLE = 13, BARK = 14, BIRCH = 15;

  // ---------- Gemalter Atlas ----------
  function groundColor() {
    const n = 32, d = S.draw('grass', n).getContext('2d').getImageData(0, 0, n, n).data, s = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k];
    return '#' + s.map(v => Math.round(v / (n * n)).toString(16).padStart(2, '0')).join('');
  }
  const GROUND = groundColor();

  function paintAtlas() {
    const cv = document.createElement('canvas'); cv.width = cv.height = ATLAS;
    const g = cv.getContext('2d', { willReadFrequently: true }), r = C.random(90210);
    const rr = (a, b) => a + (b - a) * r(), pick = a => a[Math.floor(r() * a.length)];
    const base = [];
    const cell = (i, back, fn) => {
      base[i] = back;
      g.save(); g.translate((i % 4) * CELL, Math.floor(i / 4) * CELL);
      g.beginPath(); g.rect(3, 3, CELL - 6, CELL - 6); g.clip();
      fn(); g.restore();
    };
    // spitzer Pinseltupfer ab (x,y) in Richtung a
    const dab = (x, y, len, w, a, col) => {
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0);
      g.quadraticCurveTo(len * .35, -w, len, 0); g.quadraticCurveTo(len * .35, w, 0, 0); g.fill(); g.restore();
    };
    // Halm von der Wurzel zur Spitze
    const blade = (x, y, tx, ty, w, col) => {
      const mx = x + (tx - x) * .25, my = y + (ty - y) * .6;
      g.fillStyle = col; g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(mx - w, my, tx, ty); g.quadraticCurveTo(mx + w, my, x + w, y); g.fill();
    };
    const fade = (y0, y1, a, b) => { const l = g.createLinearGradient(0, y0, 0, y1); l.addColorStop(0, a); l.addColorStop(.25, a); l.addColorStop(1, b); return l; };

    const DARK = mix(GROUND, COL.ink, .42);
    const TIPS = [mix(GROUND, '#f6df92', .5), mix(GROUND, '#f0cf78', .35), mix(GROUND, COL.tuft, .6), mix(GROUND, '#e6b45c', .4)];
    const tuft = (n, top, w, spread) => {
      const L = [];
      for (let i = 0; i < n; i++) {
        const u = (i + .5) / n * 2 - 1 + rr(-.1, .1), x = 128 + u * spread, h = top * (1 - .45 * u * u) * rr(.62, 1);
        L.push([x, x + u * 34 + rr(-16, 16), 254 - h, w * rr(.75, 1.2)]);
      }
      L.sort((a, b) => a[2] - b[2]);
      for (const q of L) blade(q[0], 256, q[1], q[2] - 4, q[3] + 2.2, fade(256, 256 - top, GROUND, DARK));
      for (const q of L) blade(q[0], 256, q[1], q[2], q[3], fade(256, q[2], GROUND, pick(TIPS)));
    };
    cell(GRASS_A, GROUND, () => tuft(17, 215, 9, 92));
    cell(GRASS_B, GROUND, () => tuft(12, 235, 11, 78));
    cell(TALL, mix(GROUND, '#d9b266', .4), () => {
      tuft(9, 130, 9, 70);
      for (let i = 0; i < 9; i++) {
        const x = 78 + i * 12.5, tx = x + (i - 4) * 9 + rr(-8, 8), ty = rr(18, 70), c = mix(GROUND, '#e9c67a', rr(.45, .8));
        blade(x, 256, tx, ty, 4.5, fade(256, ty, GROUND, c));
        for (let k = 0; k < 9; k++) { const y = ty + k * 7; dab(tx + (x - tx) * k * .012, y + 10, 19, 5, -Math.PI / 2 + (k % 2 ? .5 : -.5), k % 3 ? c : mix(c, COL.trunk, .4)); }
      }
    });
    cell(FERN, mix(COL.pine[1], GROUND, .4), () => {
      const c = [COL.pine[1], mix(COL.pine[1], '#c9b45a', .35), mix(COL.pine[0], '#d08a3c', .25)];
      for (const pass of [0, 1]) for (let f = 0; f < 7; f++) {
        const a = -Math.PI / 2 + (f - 3) * .4, L = 200 - Math.abs(f - 3) * 14, col = c[f % 3];
        for (let k = 2; k < 17; k++) {
          const t = k / 17, x = 128 + Math.cos(a) * L * t, y = 250 + Math.sin(a) * L * t + t * t * Math.abs(f - 3) * 20, l = 40 * Math.sin(Math.PI * Math.pow(1 - t * .93, .8)) + 7;
          for (const s of [-1, 1]) dab(x, y, l + (pass ? 0 : 4), pass ? 5 : 7.5, a + s * 1.05, pass ? mix(col, '#e8d489', t * .4) : mix(col, COL.ink, .55));
        }
      }
    });
    const fl = [COL.flower[0], COL.flower[1], COL.flower[2], mix(COL.flower[2], '#7a6cc8', .85)];
    fl.forEach((c, i) => cell(FLOWER + i, GROUND, () => {
      tuft(9, 110, 8, 62);
      for (let k = 0; k < 7; k++) {
        const x = 128 + (k - 3) * 14, tx = 128 + (k - 3) * 31 + rr(-7, 7), ty = [70, 38, 92, 30, 76, 46, 96][k] + rr(-6, 6), R = rr(17, 23);
        blade(x, 256, tx, ty, 3.6, fade(256, ty, GROUND, mix(GROUND, COL.pine[1], .5)));
        if (i === 3) { for (let q = 0; q < 12; q++) { const y = ty + 52 - q * 5; dab(tx, y, 15 - q * .5, 6, q % 2 ? -.5 : Math.PI + .5, q % 3 ? c : mix(c, '#ffffff', .35)); } continue; }
        const n = i === 1 ? 7 : 6, a0 = r() * TAU;
        for (const pass of [0, 1]) for (let q = 0; q < n; q++) { const a = a0 + q / n * TAU; dab(tx, ty, pass ? R : R + 3, pass ? 10 : 13, a, pass ? mix(c, q % 2 ? '#fff6dd' : COL.ink, q % 2 ? .3 : .06) : mix(c, COL.ink, .55)); }
        g.fillStyle = i === 0 ? '#e0a03c' : mix(c, COL.ink, .5); g.beginPath(); g.arc(tx, ty, 5.5, 0, TAU); g.fill();
      }
    }));
    cell(FALLEN, COL.leaf[0], () => {
      for (let i = 0; i < 46; i++) {
        const a = r() * TAU, d = Math.sqrt(r()) * 104, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, t = r() * TAU, l = rr(17, 27), c = pick(COL.leaf);
        dab(x - Math.cos(t) * 2, y - Math.sin(t) * 2, l + 5, 11, t, mix(c, COL.ink, .5)); dab(x, y, l, 8.5, t, mix(c, pick(['#f3cf7a', COL.trunk]), r() * .35));
      }
    });
    cell(REED, mix(COL.tuft, '#cdb06a', .3), () => {
      const c = [COL.tuft, mix(COL.tuft, '#d9bd74', .5), mix(COL.pine[1], COL.tuft, .4)];
      for (const pass of [0, 1]) for (let i = 0; i < 13; i++) {
        const x = 62 + i * 11, h = [150, 205, 120, 232, 170, 215, 140, 240, 180, 150, 225, 130, 160][i];
        blade(x, 256, x + (i - 6) * 7, 256 - h, pass ? 6 : 8.2, pass ? fade(256, 256 - h, mix(c[i % 3], COL.pine[0], .4), mix(c[i % 3], '#efd690', .3)) : mix(COL.pine[0], COL.ink, .6));
      }
      for (const [x, tx, y] of [[92, 80, 44], [130, 134, 18], [160, 182, 60]]) {
        blade(x, 256, tx, y - 14, 3.2, mix(COL.tuft, COL.trunk, .3));
        g.lineCap = 'round';
        for (const [w, col] of [[17, mix(COL.trunk, COL.ink, .65)], [12, COL.trunk], [4, mix(COL.trunk, '#e8b878', .4)]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(tx - (w === 4 ? 3 : 0), y + 4); g.lineTo(tx - (w === 4 ? 3 : 0), y + 42); g.stroke(); }
      }
    });
    cell(LILY, COL.pine[1], () => {
      for (const [x, y, R, a] of [[84, 92, 62, .4], [182, 122, 52, 2.4], [104, 194, 46, 4.4], [196, 208, 32, 5.6]]) {
        const c = mix(COL.pine[1], COL.tuft, r() * .8);
        for (const [k, col] of [[1, mix(c, COL.ink, .55)], [.93, c]]) { g.fillStyle = col; g.beginPath(); g.moveTo(x, y); g.arc(x, y, R * k, a + .22, a + TAU - .22); g.fill(); }
        for (let i = 1; i < 9; i++) dab(x, y, R * .8, 3, a + i * TAU / 9, mix(c, '#efe0a0', .28));
      }
      for (const pass of [0, 1]) for (let i = 0; i < 9; i++) dab(150, 78, pass ? 27 : 31, pass ? 9 : 12, i / 9 * TAU, pass ? (i % 2 ? '#fbe9d8' : '#eeb9a8') : mix('#b0566a', COL.ink, .3));
      g.fillStyle = '#e8b04a'; g.beginPath(); g.arc(150, 78, 7, 0, TAU); g.fill();
    });
    // Blattbüschel: helle Neutralfarbe, die eigentliche Farbe kommt vom Baum
    const clump = (n, size, wid, wild) => {
      const L = [];
      for (let i = 0; i < n; i++) {
        const a = i * 2.399963, d = Math.sqrt((i + .5) / n) * (84 + wild * rr(-14, 14));
        L.push([128 + Math.cos(a) * d, 128 + Math.sin(a) * d, a + rr(-.9, .9), size * rr(.8, 1.25), d / 90]);
      }
      for (const q of L) dab(q[0] - Math.cos(q[2]) * 6, q[1] - Math.sin(q[2]) * 6, q[3] + 9, wid + 3.6, q[2], '#785a4c');
      L.sort((a, b) => (b[1] - a[1]) + (b[4] - a[4]) * 20);
      for (const q of L) {
        const up = clamp01((200 - q[1]) / 150 + rr(-.22, .22));
        dab(q[0] - Math.cos(q[2]) * 5, q[1] - Math.sin(q[2]) * 5, q[3] + 1, wid, q[2], mix('#a98c7c', '#fff8e2', up));
        if (r() < .5) dab(q[0], q[1], q[3] * .7, wid * .35, q[2], mix('#c9ab92', '#ffffff', up));
      }
    };
    cell(LEAF_A, '#c8b09c', () => clump(62, 34, 15, 1));
    cell(LEAF_B, '#c8b09c', () => clump(88, 25, 10.5, 1.5));
    // Tannenrock: Zweige hängen von oben nach unten, unten ausgefranst
    cell(NEEDLE, '#b3a890', () => {
      const rim = x => 226 - 34 * Math.abs(Math.sin(x * .0368 + .4)) - 10 * Math.sin(x * .11), L = [];
      for (let i = 0; i < 330; i++) { const x = rr(-6, 262), t = Math.pow(r(), .75), y = t * rim(x); L.push([x, y, (x - 128) * .0022 + rr(-.32, .32), rr(24, 42)]); }
      L.sort((a, b) => b[1] - a[1]);
      g.fillStyle = '#8d8272'; g.beginPath(); g.moveTo(0, 0); for (let x = 0; x <= 256; x += 8) g.lineTo(x, rim(x) - 8); g.lineTo(256, 0); g.fill();
      for (const q of L) dab(q[0], q[1] - 12, q[3] + 6, 7.5, Math.PI / 2 - q[2], '#4f473f');
      for (const q of L) { const e = q[1] / 226; dab(q[0], q[1] - 12, q[3], 5.4, Math.PI / 2 - q[2], mix('#9a917c', '#fffbe0', clamp01(e * .85 + rr(-.25, .35)))); }
    });
    cell(BARK, '#cdbba8', () => {
      g.fillStyle = '#d6c4b0'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 90; i++) dab(rr(0, 256), rr(-20, 240), rr(40, 100), rr(3, 8), Math.PI / 2 + rr(-.12, .12), pick(['#8d7263', '#fff1da', '#b59c88', '#6f574b']));
    });
    cell(BIRCH, '#efe4d0', () => {
      g.fillStyle = '#f7ecd8'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 34; i++) dab(rr(-20, 220), rr(0, 256), rr(50, 110), rr(6, 14), rr(-.1, .1), pick(['#fffaf0', '#dccbb4', '#e9dac4']));
      for (let i = 0; i < 26; i++) dab(rr(-20, 230), rr(0, 256), rr(26, 80), rr(3, 7), rr(-.08, .08), '#5c463e');
    });

    // Unsichtbare Pixel bekommen die Grundfarbe ihres Feldes, sonst gäbe es dunkle Säume in den Mipmaps
    const img = g.getImageData(0, 0, ATLAS, ATLAS).data, out = new Uint8Array(img.length);
    const bc = base.map(h => { const v = parseInt(h.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; });
    for (let y = 0, i = 0; y < ATLAS; y++) for (let x = 0; x < ATLAS; x++, i += 4) {
      const b = bc[(y >> 8) * 4 + (x >> 8)], a = img[i + 3] / 255;
      out[i] = img[i] * a + b[0] * (1 - a); out[i + 1] = img[i + 1] * a + b[1] * (1 - a); out[i + 2] = img[i + 2] * a + b[2] * (1 - a); out[i + 3] = img[i + 3];
    }
    const t = new THREE.DataTexture(out, ATLAS, ATLAS, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true;
    return t;
  }
  const atlas = paintAtlas();

  // ---------- Materialien ----------
  // Böen wandern über die Wiese; GLSL-Funktion für Gras und Bäume
  const GUST = `
   const vec2 WD=vec2(.9,.43);
   float gust(vec2 w){float s=.5+.5*sin(dot(w,WD)*.13-uWT*1.15+1.7*sin(w.y*.06-w.x*.03+uWT*.17));return s*s;}`;
  // Mipmaps machen Alpha dünner: mit der Entfernung etwas anheben
  const MAPFRAG = `
   vec4 tx=texture2D(map,vMapUv);vec2 qx=dFdx(vMapUv)*${ATLAS}.,qy=dFdy(vMapUv)*${ATLAS}.;
   tx.a*=1.+.28*max(0.,.5*log2(max(dot(qx,qx),dot(qy,qy))+1e-6));diffuseColor*=tx;`;
  function plantMaterial(vert, vertMain, key, extra = {}) {
    const m = C.toon({ map: atlas, alphaTest: .42, side: THREE.DoubleSide, vertexColors: key === 'baum' }, { vert: GUST + vert, vertMain, frag: key === 'baum' ? 'varying float vFr;' : '', mapFrag: MAPFRAG + (key === 'baum' ? 'diffuseColor.a*=smoothstep(.35,.75,vFr);' : ''), key: 'fol' + key, uniforms: extra, nass: .3 });
    const base = m.onBeforeCompile;
    m.onBeforeCompile = s => {
      base(s);
      // gebogene Normalen gelten für Vorder- und Rückseite gleich
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;');
      // ein Schattenabruf genügt hier (PCF würde bei so viel Überdeckung viel kosten)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#undef SHADOWMAP_TYPE_PCF\n#undef SHADOWMAP_TYPE_PCF_SOFT\n#include <common>');
      // Grasbüschel werden als Ganzes hell oder dunkel, gemessen am Fuß
      if (key === 'gras') s.vertexShader = s.vertexShader.replace('#include <shadowmap_vertex>', `
       #ifdef USE_SHADOWMAP
        worldPosition.xyz=iA.xyz+vec3(0.,.15,0.);
       #endif
       #include <shadowmap_vertex>`);
      // Kronen beschatten sich weich als ein Volumen: Schattenpunkt nach außen schieben
      if (key === 'baum') s.vertexShader = s.vertexShader.replace('#include <shadowmap_vertex>', `
       #ifdef USE_SHADOWMAP
        worldPosition.xyz+=inverseTransformDirection(transformedNormal,viewMatrix)*1.3*step(.5,aOff.z);
       #endif
       #include <shadowmap_vertex>`);
    };
    return m;
  }

  // aOff.z: 0 Stamm, 1 Blattkarte (dreht sich zur Kamera), 2 fester Zweig
  // Freie Sicht: Laub zwischen Kamera und Figur (uS) sowie Kamera und Schwimmer (uZ) zieht sich zusammen; w ist die Stärke
  const sicht = { uK: { value: V(0, 0, 0) }, uS: { value: new THREE.Vector4() }, uZ: { value: new THREE.Vector4() } };
  const treeMat = plantMaterial(`attribute vec3 aCtr,aOff;uniform vec3 uK;uniform vec4 uS,uZ;varying float vFr;
   float frei(vec3 p,vec4 z){vec3 d=z.xyz-uK;float t=clamp(dot(p-uK,d)/max(dot(d,d),.01),0.,.92);return mix(1.,smoothstep(.8,2.1,length(p-uK-d*t)),z.w);}`, `
   #ifdef USE_INSTANCING
    mat3 iM=mat3(instanceMatrix);vec3 ip=instanceMatrix[3].xyz;
    if(aOff.z>.5&&aOff.z<1.5){
      mat3 mv=mat3(modelViewMatrix)*iM;
      vec3 rx=normalize(vec3(mv[0].x,mv[1].x,mv[2].x)),ry=normalize(vec3(mv[0].y,mv[1].y,mv[2].y));
      transformed=aCtr+rx*aOff.x+ry*aOff.y;
    }
    // Laub direkt vor der Kamera zieht sich zusammen, statt das Bild zu verdecken
    vFr=1.;if(aOff.z>.5){vFr=smoothstep(.9,2.8,length(cameraPosition-(iM*aCtr+ip)))*frei(iM*aCtr+ip,uS)*frei(iM*aCtr+ip,uZ);transformed=mix(aCtr,transformed,vFr);}
    float gu=gust(ip.xz),fl=sin(uWT*2.3+dot(aCtr,vec3(2.1,1.3,1.7))+ip.x)*step(.5,aOff.z);
    vec3 wo=vec3(WD.x,0.,WD.y)*((.006+.012*gu)*position.y*position.y*.35*(1.+(uWi-1.)*.6)+fl*(.012+.035*gu)*uWi);wo.y=fl*.02*uWi;
    transformed+=wo*iM/dot(iM[0],iM[0]);
    #ifdef USE_INSTANCING_COLOR
     if(aOff.z<.5)vColor=color;
    #endif
   #endif`, 'baum', sicht);

  const uR = { value: 48 }, uQ = { value: 1 };
  // iA: x,y,z,Breite  iB: Winkel,Höhe,Rang(-1 = immer sichtbar),flach  iC: Farbe,Feld  iN: Geländenormale
  const grassMat = plantMaterial('attribute vec4 iA,iB,iC;attribute vec2 iN;uniform float uR,uQ;varying vec3 vTint;', `
   vec2 cc=cameraPosition.xz-iA.xz;float cd=length(cc),k=1.;vec2 fd=cc/max(cd,.01);
   if(iB.z>=0.){float dm=uR*(1.-.6*iB.z/uQ);k=(1.-smoothstep(dm*.72,dm,cd))*smoothstep(.35,1.1,length(cameraPosition-iA.xyz));}
   vec3 gn=normalize(vec3(iN.x,1.,iN.y)),q;float cs=cos(iB.x),sn=sin(iB.x);vTint=iC.rgb;
   if(iB.w>.5){vec2 e=vec2(position.x,position.y-.5)*iA.w*k;q=vec3(e.x*cs-e.y*sn,0.,e.x*sn+e.y*cs);}
   else{
     vec2 rt=vec2(fd.y,-fd.x);rt=vec2(rt.x*cs-rt.y*sn,rt.x*sn+rt.y*cs);
     float h=position.y*iB.y*k,gu=gust(iA.xz);
     q=vec3(rt.x,0.,rt.y)*position.x*iA.w*(.5+.5*k);q.xz-=fd*h*.22;
     float ng=uWi*(.06+.5*gu+.09*sin(uWT*2.6+iA.x*1.7+iA.z*1.3));ng/=1.+(uWi-1.)*.38*ng; // starker Wind drückt nieder, streckt aber nicht
     q.xz+=WD*h*(iB.z<0.?.45:1.)*ng;q.y=h*(1.-.16*gu*uWi);
     vTint*=1.+.16*gu*position.y;
   }
   q.y-=(iN.x*q.x+iN.y*q.z);
   transformed=iA.xyz+q;
   transformedNormal=normalMatrix*gn;vNormal=normalize(transformedNormal);
   vMapUv=(vec2(mod(iC.w,4.),floor(iC.w/4.))+vec2(position.x+.5,1.-position.y)*.976+.012)*.25;`, 'gras', { uR, uQ });
  {
    const base = grassMat.onBeforeCompile;
    grassMat.onBeforeCompile = s => {
      base(s);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\ndiffuseColor.rgb*=vTint;');
    };
  }

  // ---------- Baumgeometrien ----------
  function builder(seed) {
    const P = [], N = [], U = [], K = [], A = [], O = [], r = C.random(seed), c = new THREE.Color();
    const uv = (cell, u, v) => U.push(((cell % 4) + .012 + u * .976) / 4, (Math.floor(cell / 4) + .012 + v * .976) / 4);
    const put = (p, n, cell, u, v, col, ctr, ox, oy, kind) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); uv(cell, u, v); K.push(col.r, col.g, col.b); A.push(ctr.x, ctr.y, ctr.z); O.push(ox, oy, kind); };
    return {
      r,
      tube(pts, rad, seg, cell, col) { // Rohr durch mehrere Punkte
        c.set(col);
        const ring = pts.map((p, i) => {
          const d = V(0, 0, 0).subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
          const x = Math.abs(d.y) > .5 ? V(1, 0, 0) : V(0, 1, 0), a = V(0, 0, 0).crossVectors(d, x).normalize(), b = V(0, 0, 0).crossVectors(a, d);
          return [...Array(seg + 1)].map((_, k) => { const t = k / seg * TAU, n = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)); return [p.clone().addScaledVector(n, rad[i]), n]; });
        });
        for (let i = 1; i < pts.length; i++) for (let k = 0; k < seg; k++) for (const [o, e] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) {
          const q = ring[i - 1 + o][k + e]; put(q[0], q[1], cell, (k + e) / seg, 1 - (i - 1 + o) / (pts.length - 1), c, q[0], 0, 0, 0);
        }
      },
      card(ctr, n, size, cell, col, roll = 0) { // Blattkarte; ruhende Lage nur für den Schatten
        c.copy(col);
        const f = V(r() - .5, r() - .5, r() - .5).normalize(), a = V(0, 0, 0).crossVectors(f, V(.3, 1, .2)).normalize(), b = V(0, 0, 0).crossVectors(a, f), cs = Math.cos(roll), sn = Math.sin(roll);
        for (const [u, v] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) {
          const x = (u - .5) * size, y = (.5 - v) * size, ox = x * cs - y * sn, oy = x * sn + y * cs;
          put(ctr.clone().addScaledVector(a, ox).addScaledVector(b, oy), n, cell, u, v, c, ctr, ox, oy, 1);
        }
      },
      strip(rows, n, cell) { // Zweig: rows = [Mitte, Seite, halbe Breite, v, Farbe], u bleibt unverzerrt
        const w = rows[rows.length - 1][2];
        for (let i = 1; i < rows.length; i++) for (const [o, e] of [[0, -1], [1, -1], [0, 1], [0, 1], [1, -1], [1, 1]]) {
          const q = rows[i - 1 + o], p = q[0].clone().addScaledVector(q[1], e * q[2]); put(p, n, cell, .5 + e * q[2] / w * .5, q[3], q[4], q[0], 0, 0, 2);
        }
      },
      done() {
        const g = new THREE.BufferGeometry();
        for (const [k, a, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', K, 3], ['aCtr', A, 3], ['aOff', O, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
        return g;
      }
    };
  }

  const TRUNK = new THREE.Color(COL.trunk).multiplyScalar(1.7);
  // Laubkrone aus Ballen [x,y,z,Radius,Karten]
  function crown(b, lobes, cell, size) {
    const mid = V(0, 0, 0), col = new THREE.Color(); let w = 0, lo = 1e9, hi = -1e9;
    for (const l of lobes) { mid.addScaledVector(V(l[0], l[1], l[2]), l[3]); w += l[3]; lo = Math.min(lo, l[1] - l[3]); hi = Math.max(hi, l[1] + l[3]); }
    mid.multiplyScalar(1 / w);
    for (const l of lobes) for (let i = 0; i < l[4]; i++) {
      const y = 1 - 2 * (i + .5) / l[4], q = Math.sqrt(1 - y * y), a = i * 2.399963 + l[0] * 3, d = V(Math.cos(a) * q, y * .9, Math.sin(a) * q);
      const p = V(l[0], l[1], l[2]).addScaledVector(d, l[3] * .72), out = p.clone().sub(mid).normalize(), n = out.multiplyScalar(.75).addScaledVector(d, .55); n.y += .18; n.normalize();
      const h = clamp01((p.y - lo) / (hi - lo)), v = .56 + .42 * h + (b.r() - .5) * .16, t = b.r();
      col.setRGB(v * (1.02 + .06 * t), v * (.9 + .16 * t * h), v * (.8 + .1 * t));
      b.card(p, n, size * l[3] * (.92 + b.r() * .25), cell, col, (b.r() - .5) * 1.6);
    }
  }
  function oak() {
    const b = builder(11);
    b.tube([V(0, -.6, 0), V(.03, .5, .02), V(-.05, 1.7, .04), V(.05, 3.3, 0)], [.36, .24, .19, .1], 6, BARK, TRUNK);
    for (const [x, y, z, s] of [[-1.15, 3, .3, 1.35], [1.1, 3.1, -.35, 1.6], [.2, 3.2, 1.05, 1.8]]) b.tube([V(0, s, 0), V(x * .5, s + (y - s) * .4, z * .5), V(x, y, z)], [.11, .08, .03], 4, BARK, TRUNK);
    crown(b, [[0, 3.75, 0, 1.3, 11], [-1.25, 3.05, .35, .95, 8], [1.2, 3.2, -.4, 1, 8], [.25, 3, 1.2, .85, 6], [-.2, 3.1, -1.15, .85, 6], [.15, 4.75, .05, .85, 7]], LEAF_A, 1.42);
    return b.done();
  }
  function birch() {
    const b = builder(29);
    b.tube([V(0, -.6, 0), V(.05, 1, 0), V(-.06, 3, .05), V(.04, 5.4, 0)], [.2, .145, .11, .04], 6, BIRCH, '#efe2cb');
    for (const [x, y, z, s] of [[-.75, 3.3, .25, 2.1], [.7, 3.8, -.25, 2.6], [.1, 4.3, .6, 3]]) b.tube([V(0, s, 0), V(x, y, z)], [.06, .02], 4, BIRCH, '#d8c8b2');
    crown(b, [[0, 5.6, 0, .68, 7], [-.25, 4.7, .15, .9, 9], [.35, 4, -.2, .95, 9], [-.4, 3.25, .1, .85, 7], [.3, 2.85, .4, .62, 4]], LEAF_B, 1.42);
    return b.done();
  }
  function conifer(seed, { h, base, R, layers, n, drop, curve }) {
    const b = builder(seed), c = (v, w) => new THREE.Color(v * (1 + w * .22), v * (1 + w * .08), v * (1 - w * .1));
    b.tube([V(0, -.6, 0), V(0, base + .5, 0), V(0, h * .9, 0)], [.27, .18, .03], 6, BARK, TRUNK);
    for (let l = 0; l < layers; l++) {
      const t = l / (layers - 1), rad = R * (Math.pow(1 - t, curve) * .84 + .16), y = base + (h - base) * (t * .86) + drop * .9, off = l * 1.1 + b.r(), m = l > layers - 3 ? n - 1 : n;
      for (let i = 0; i < m; i++) {
        const a = off + i / m * TAU + (b.r() - .5) * .25, q = rad * (.86 + b.r() * .28), d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), W = q * Math.tan(Math.PI / m) * 1.42, dr = drop * (.8 + .35 * b.r()) * (.6 + .4 * rad / R);
        const nrm = d.clone().multiplyScalar(.85).add(V(0, .5, 0)).normalize(), v = .8 + .2 * t + (b.r() - .5) * .14;
        b.strip([[d.clone().multiplyScalar(.03).setY(y + dr * .25), s, W * .22, .12, c(v * .42, 0)], [d.clone().multiplyScalar(q * .58).setY(y - dr * .42), s, W * .74, .5, c(v * .78, .2)], [d.clone().multiplyScalar(q).setY(y - dr * 1.12), s, W, 1, c(v * 1.06, .8)]], nrm, NEEDLE);
      }
    }
    for (let i = 0; i < 3; i++) { // Spitze
      const a = i / 3 * Math.PI, s = V(Math.cos(a), 0, Math.sin(a));
      b.strip([[V(0, h + .25, 0), s, .02, 0, c(1, .6)], [V(0, h * .86, 0), s, .34, 1, c(.95, .6)]], V(0, .8, .6), NEEDLE);
    }
    return b.done();
  }
  const treeGeos = [
    conifer(41, { h: 6.3, base: .75, R: 1.95, layers: 6, n: 7, drop: .95, curve: .95 }),
    conifer(53, { h: 7.2, base: .6, R: 1.15, layers: 8, n: 5, drop: .85, curve: .75 }),
    oak(), birch()
  ];
  const bushGeo = (() => { const b = builder(71); crown(b, [[0, .42, 0, .62, 6], [.5, .3, .15, .45, 4], [-.45, .32, -.1, .48, 4]], LEAF_B, 1.5); return b.done(); })();

  // ---------- Platzregeln ----------
  const decks = [
    ...(map.bridges || []).map(b => ({ x: b.x - Math.sin(b.rot) * b.len / 2, z: b.z - Math.cos(b.rot) * b.len / 2, s: Math.sin(b.rot), c: Math.cos(b.rot), len: b.len })),
    ...(map.piers || []).map(b => ({ x: b.x, z: b.z, s: Math.sin(b.rot), c: Math.cos(b.rot), len: b.len }))];
  const onDeck = (x, z, m) => decks.some(d => { const a = (x - d.x) * d.s + (z - d.z) * d.c, b = (x - d.x) * d.c - (z - d.z) * d.s; return a > -m && a < d.len + m && Math.abs(b) < 1.3 + m; });
  const cabS = Math.sin(map.cabin.rot), cabC = Math.cos(map.cabin.rot), fire = map.campfire;
  // Abstand zur Hütte; Grundfläche samt Veranda zählt als 0, der Feuerplatz als nah
  const cabinDist = (x, z) => {
    const dx = x - map.cabin.x, dz = z - map.cabin.z, lx = dx * cabC - dz * cabS, lz = dx * cabS + dz * cabC;
    if (Math.abs(lx) < 5.7 && lz > -4.5 && lz < 8.2) return 0;
    return Math.min(Math.hypot(dx, dz), fire ? Math.hypot(x - fire.x, z - fire.z) + 3.3 : 1e9);
  };
  const nearFall = (x, z, r) => map.falls.some(f => Math.abs(f.z - z) < r && Math.abs(f.x - x) < f.halfWidth + r);

  // Fahrstraße: Bäume und Felsen werden wie ohne Straße gewürfelt und dort nur weggelassen, der Rest bleibt an seinem Platz
  const base = map.ohneStrasse || map, roadDist = map.road ? map.road.dist : () => 1e9;
  if (map.road) for (const [x, z] of map.road.posts) colliders.push({ x, z, r: .12 });

  // ---------- Bäume ----------
  const trees = [], isle = (map.spots || []).find(s => /insel/i.test(s.name));
  const broad = []; // Laubbäume für das Falllaub
  {
    const r = C.random(4711), sets = [[], [], [], []], tint = [[], [], [], []], grid = new Map();
    const pine = COL.pine.map(c => new THREE.Color(c)), leaf = COL.leaf.map(c => new THREE.Color(c)), olive = new THREE.Color(COL.tuft), gold = new THREE.Color('#e8b85a');
    const key = (x, z) => Math.floor(x / 4) * 1000 + Math.floor(z / 4);
    for (let t = 0, k = 0; k < map.trees && t < map.trees * 25; t++) {
      const x = (r() * 2 - 1) * 107, z = (r() * 2 - 1) * 107, chance = r();
      if (map.water(x, z) < 2.5 || chance > base.forest(x, z) || base.pathDist(x, z) < 2.4 || cabinDist(x, z) < 8 || onDeck(x, z, 2)) continue;
      const y = base.height(x, z);
      if (y > 46 || Math.abs(base.height(x + 1, z) - y) > 1.15 || Math.abs(base.height(x, z + 1) - y) > 1.15) continue;
      let free = true;
      for (let i = -1; i < 2 && free; i++) for (let j = -1; j < 2 && free; j++) for (const q of grid.get(key(x + i * 4, z + j * 4)) || []) if ((q[0] - x) ** 2 + (q[1] - z) ** 2 < 5) { free = false; break; }
      if (!free) continue;
      const kk = key(x, z); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push([x, z]);
      // Arten stehen in Gruppen, oben am Berg nur Nadelbäume
      const mood = Math.sin(x * .07 + 1.3) + Math.sin(z * .06 + x * .02), p = r(), conif = (isle && Math.hypot(x - isle.x, z - isle.z) < 8) || p < (y > 24 ? 1 : .42 + mood * .17), q = r();
      const i = conif ? (q < .55 ? 0 : 1) : (q < .6 ? 2 : 3), s = (.95 + r() * .8) * (y > 34 ? .8 : 1), v = .9 + r() * .25;
      // Stamm 1,6 m neben dem Straßenrand, tief hängende Äste ragen nicht in die Fahrbahn
      const g = map.height(x, z), rd = roadDist(x, z), off = rd < 17 && (rd < Math.max(1.65 + .34 * s, [1.95, 1.2, 1.5, 1][i] * s) || Math.hypot(map.height(x + .7, z) - map.height(x - .7, z), map.height(x, z + .7) - map.height(x, z - .7)) > 1.5);
      const list = off ? [] : sets[i];
      list.push(C.mat4(x, g, z, (r() - .5) * .08, r() * TAU, (r() - .5) * .08, s, s * (.92 + r() * .22), s));
      const c = new THREE.Color(), u = r(), a = Math.floor(r() * 3);
      if (conif) c.copy(pine[a]).lerp(olive, u * .3); else { c.copy(i === 3 ? leaf[2] : leaf[a]).lerp(pine.length && u < .3 ? olive : gold, u < .3 ? .7 : (u - .3) * .5); if (!off) broad.push([x, z, s]); }
      // etwas heller, weil die gemalten Karten im Mittel dunkler als Weiß sind
      if (!off) tint[i].push(c.multiplyScalar(v * (conif ? 1.95 : 1.35))), colliders.push({ x, z, r: [.32, .24, .34, .2][i] * s }); k++;
    }
    treeGeos.forEach((g, i) => {
      const m = C.inst(group, g, sets[i], treeMat, { tints: tint[i] }); if (!m) return;
      m.renderOrder = -3; // vor dem Gelände, damit verdeckter Boden nicht gerechnet wird
      trees.push({ m, mat: m.instanceMatrix.array.slice(), col: m.instanceColor.array.slice(), order: sets[i].map((_, k) => k), d: new Float32Array(sets[i].length) });
    });
  }

  // ---------- Felsen ----------
  {
    const r = C.random(815), g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .2 * Math.sin(x * 5 + y * 3) * Math.cos(z * 4 + y * 2); p.setXYZ(i, x * k, y * k * .75, z * k); }
    g.computeVertexNormals();
    const ms = [], ts = []; let gone = 0;
    for (let t = 0; t < 9000 && ms.length + gone < 230; t++) {
      const x = (r() * 2 - 1) * 105, z = (r() * 2 - 1) * 105, u = r(), w = map.water(x, z), shore = w > -1.6 && w < 1.4;
      if (!shore && (w < 0 || u > .05)) continue;
      if (cabinDist(x, z) < 10 || base.pathDist(x, z) < 2.4 || onDeck(x, z, 1.4)) continue;
      if (w < 3 && Math.abs(map.level(x, z + 2) - map.level(x, z - 2)) > .3) continue; // nicht mitten im Wasserfall
      if (base.height(x, z) > 36) continue; const y = map.height(x, z);
      const s = shore ? .3 + r() * .75 : .5 + r() * 1.6, v = .88 + r() * .28;
      const q = C.mat4(x, y + s * .15, z, r(), r() * 6, r(), s, s * .85, s); if (roadDist(x, z) < 1.7 + s) { gone++; continue; }
      ms.push(q); ts.push(new THREE.Color(v, v, v));
      if (s > .6) colliders.push({ x, z, r: s * .9 });
    }
    const moss = { value: new THREE.Color(mix(COL.tuft, COL.pine[1], .35)) };
    const m = C.toon({ map: C.tex('rock') }, { key: 'folfels', nass: .6, uniforms: { cMoss: moss }, vert: C.NOISE + 'varying vec3 vRk;', frag: C.NOISE + 'uniform vec3 cMoss;varying vec3 vRk;',
      vertMain: `
       #ifdef USE_INSTANCING
        vRk=vec3((instanceMatrix*vec4(position,1.)).xz,normalize(mat3(instanceMatrix)*normal).y);
       #endif`,
      mapFrag: '#include <map_fragment>\nfloat mo=vRk.z+(ns(vRk.xy*3.)-.5)*.7;diffuseColor.rgb=mix(diffuseColor.rgb,cMoss,smoothstep(.66,.84,mo)*.75);' });
    const pm = m.onBeforeCompile;
    m.onBeforeCompile = s => { // Schattenpunkt etwas nach außen, sonst streifen die Felsen
      pm(s); s.vertexShader = s.vertexShader.replace('#include <shadowmap_vertex>', '#ifdef USE_SHADOWMAP\nworldPosition.xyz+=inverseTransformDirection(transformedNormal,viewMatrix)*.35;\n#endif\n#include <shadowmap_vertex>');
    };
    const rg = C.prep(g, '#ffffff'), nn = rg.attributes.normal.array, hh = rg.attributes.hull.array; // Kanten weicher malen
    for (let i = 0; i < nn.length; i += 3) { const q = V(nn[i] * .45 + hh[i], nn[i + 1] * .45 + hh[i + 1], nn[i + 2] * .45 + hh[i + 2]).normalize(); nn[i] = q.x; nn[i + 1] = q.y; nn[i + 2] = q.z; }
    const rock = C.inst(group, rg, ms, m, { tints: ts, line: .032 });
    if (rock) rock.renderOrder = rock.userData.line.renderOrder = -3;
  }

  // ---------- Geländeraster (1 m, wie das Geländemesh), macht das Streuen schnell ----------
  const N1 = HALF * 2 + 1, H = new Float32Array(N1 * N1), W = new Float32Array(N1 * N1), PD = new Float32Array(N1 * N1);
  for (let j = 0, i = 0; j < N1; j++) for (let k = 0; k < N1; k++, i++) { const x = k - HALF, z = j - HALF; W[i] = map.water(x, z); H[i] = map.height(x, z); PD[i] = W[i] > 0 && H[i] < 34 ? map.pathDist(x, z) : 99; }
  const at = (a, x, z) => {
    const i = Math.min(N1 - 2, Math.max(0, Math.floor(x + HALF))), j = Math.min(N1 - 2, Math.max(0, Math.floor(z + HALF))), u = x + HALF - i, v = z + HALF - j, o = j * N1 + i;
    const b = a[o + N1], d = a[o + 1]; // gleiche Diagonale wie PlaneGeometry
    return u + v <= 1 ? a[o] + (d - a[o]) * u + (b - a[o]) * v : a[o + N1 + 1] + (b - a[o + N1 + 1]) * (1 - u) + (d - a[o + N1 + 1]) * (1 - v);
  };
  const slope = (x, z) => [at(H, x - .5, z) - at(H, x + .5, z), at(H, x, z - .5) - at(H, x, z + .5)];
  const F2 = 111, FO = new Float32Array(F2 * F2);
  for (let j = 0, i = 0; j < F2; j++) for (let k = 0; k < F2; k++, i++) { const o = (j * 2) * N1 + k * 2; FO[i] = W[o] > 1.5 && H[o] < 34 ? map.forest(k * 2 - HALF, j * 2 - HALF) : 0; }
  const wood = (x, z) => {
    const a = Math.min(F2 - 2, Math.max(0, (x + HALF) / 2)), b = Math.min(F2 - 2, Math.max(0, (z + HALF) / 2)), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, o = j * F2 + i;
    return (FO[o] * (1 - u) + FO[o + 1] * u) * (1 - v) + (FO[o + F2] * (1 - u) + FO[o + F2 + 1] * u) * v;
  };
  const noise = (() => { // weiches Rauschen 0..1
    const r = C.random(1234), t = Float32Array.from({ length: 4096 }, r);
    return (x, z) => { const i = Math.floor(x), j = Math.floor(z); let u = x - i, v = z - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const q = (a, b) => t[((b & 63) << 6) | (a & 63)]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
  })();

  // ---------- Büsche an Waldrändern ----------
  let bushes = null, bushN = 0;
  {
    const r = C.random(333), ms = [], ts = [], pal = [COL.tuft, COL.pine[1], COL.leaf[1], COL.leaf[0], COL.tuft].map(c => new THREE.Color(c));
    for (let t = 0; t < 9000 && ms.length < 340; t++) {
      const x = (r() * 2 - 1) * 100, z = (r() * 2 - 1) * 100, f = wood(x, z), a = r(), i = Math.floor(r() * 5), s = .7 + r() * .8;
      if (f < .06 || f > .75 || at(W, x, z) < 2.2 || at(PD, x, z) < 2.4 || roadDist(x, z) < 1.8 || cabinDist(x, z) < 8 || onDeck(x, z, 1.5)) continue;
      const n = slope(x, z); if (Math.hypot(n[0], n[1]) > .8) continue;
      ms.push(C.mat4(x, at(H, x, z) - .08, z, 0, a * TAU, 0, s * 1.15, s, s * 1.15)); ts.push(pal[i].clone().multiplyScalar(1.3 + a * .3));
    }
    bushes = C.inst(group, bushGeo, ms, treeMat, { tints: ts }); bushN = ms.length;
  }

  // ---------- Wiese ----------
  const quad = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0);
  function plantMesh(list) { // list: [x,y,z,b, winkel,h,rang,flach, r,g,b,feld, nx,nz]
    const n = list.length, a = new Float32Array(n * 14), g = new THREE.InstancedBufferGeometry(), box = new THREE.Box3(), q = V(0, 0, 0);
    list.forEach((p, i) => { a.set(p, i * 14); box.expandByPoint(q.set(p[0], p[1], p[2])); });
    g.index = quad.index; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, quad.attributes[k]);
    const ib = new THREE.InstancedInterleavedBuffer(a, 14);
    g.setAttribute('iA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(ib, 4, 4));
    g.setAttribute('iC', new THREE.InterleavedBufferAttribute(ib, 4, 8)); g.setAttribute('iN', new THREE.InterleavedBufferAttribute(ib, 2, 12));
    g.instanceCount = n; g.boundingBox = box.clone().expandByScalar(2); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, grassMat); m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; m.renderOrder = -2; group.add(m);
    return m;
  }
  const chunks = [], CH = 22, NC = 10;
  {
    const r = C.random(2024), cells = Array.from({ length: NC * NC }, () => []), PER = CH * CH * 7;
    const add = (cell, x, z, w, h, flat, v, warm, prio, sink = 0) => {
      const n = slope(x, z), i = Math.floor((x + HALF) / CH) + Math.floor((z + HALF) / CH) * NC; if (!cells[i]) return;
      cells[i].push([prio, [x, at(H, x, z) - sink, z, w, flat ? r() * TAU : (r() - .5) * 1.3, h, 0, flat ? 1 : 0, v * (1 + warm), v, v * (1 - warm), cell, n[0], n[1]]]);
    };
    for (let c = 0; c < NC * NC; c++) {
      const x0 = (c % NC) * CH - HALF, z0 = Math.floor(c / NC) * CH - HALF;
      for (let t = 0; t < PER; t++) {
        const x = x0 + r() * CH, z = z0 + r() * CH, a = r(), b = r(), e = r();
        const o = Math.floor(z + HALF) * N1 + Math.floor(x + HALF); // schneller Vorabtest
        if (W[o] < .8 || H[o] > 31) continue;
        const w = at(W, x, z); if (w < 1.75 + b * .5) continue;
        if (at(PD, x, z) < 1.5 + b * .4 || cabinDist(x, z) < 6.6) continue;
        const f = wood(x, z), big = noise(x * .09, z * .09), fine = noise(x * .42 + 9, z * .42), patch = big * .6 + fine * .4;
        if (a > (.22 + .78 * smooth(.3, .58, patch)) * (1 - .62 * f)) continue;
        const n = slope(x, z), sl = Math.hypot(n[0], n[1]); if (sl > .72 || onDeck(x, z, .3)) continue;
        const v = .93 + b * .14 + (big - .5) * .12, warm = (noise(x * .05 + 40, z * .05) - .5) * .16, size = .75 + .5 * patch;
        if (f > .22 && e < .07) { add(FERN, x, z, 1 + b * .5, .6 + b * .3, false, .95 + b * .25, 0, b * .4, .04); continue; }
        const fp = noise(x * .13 + 70, z * .13 + 30);
        if (f < .5 && fp > .5 && e < .17) { const kind = Math.floor(noise(x * .07 + 11, z * .07 + 90) * 7.99) % 4; add(FLOWER + (b < .15 ? (kind + 1) % 4 : kind), x, z, .62 + b * .2, .55 + b * .22, false, 1.02, 0, b * .35, .03); continue; }
        if (noise(x * .1 + 20, z * .1 + 5) > .68 && e < .2) { add(TALL, x, z, .75 + b * .3, .7 + b * .4, false, v, warm + .02, b * .7, .03); continue; }
        add(e < .62 ? GRASS_A : GRASS_B, x, z, size * (.72 + b * .3), size * (.36 + b * .26), false, v, warm, r(), .03);
      }
    }
    for (const [x, z, s] of broad) for (let i = 0; i < 7; i++) {
      const a = r() * TAU, d = .5 + r() * 2.4 * s, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, w = .8 + r() * .8, v = .9 + r() * .25;
      if (Math.abs(px) > 108 || Math.abs(pz) > 108 || at(W, px, pz) < 1 || at(H, px, pz) > 31 || cabinDist(px, pz) < 6.6 || at(PD, px, pz) < 2 || onDeck(px, pz, .8)) continue;
      add(FALLEN, px, pz, w, 0, true, v, 0, r() * .6, -.05);
    }
    for (const l of cells) {
      if (!l.length) continue;
      l.sort((a, b) => a[0] - b[0]); // Blumen und Farne zuerst, damit sie beim Ausdünnen bleiben
      const m = plantMesh(l.map((p, i) => { p[1][6] = i / l.length; return p[1]; })); m.userData.n = l.length; m.visible = false; chunks.push(m);
    }
  }

  // ---------- Schilf und Seerosen ----------
  {
    const r = C.random(606), L = [];
    const quiet = map.reeds ? (x, z) => { const v = map.reeds(x, z); return v === true ? 1 : +v || 0; } : (x, z) => smooth(.1, .9, Math.sin(x * .21) + Math.sin(z * .17));
    let reeds = 0, pads = 0;
    for (let t = 0; t < 60000 && (reeds < 520 || pads < 60); t++) {
      const x = (r() * 2 - 1) * 105, z = (r() * 2 - 1) * 105, a = r(), b = r(), c = r(), w = at(W, x, z);
      if (w < -2.5 || w > .5 || at(PD, x, z) < 2.5 || onDeck(x, z, 1.6) || nearFall(x, z, 11)) continue;
      // Schilf nach Karte, Seerosen in Gruppen auf langsamem Wasser
      if (a > (w > -1.1 ? quiet(x, z) : (map.flow ? 1 - smooth(.15, .4, map.flow(x, z)[2]) : quiet(x, z)) * smooth(.55, .7, noise(x * .16 + 5, z * .16 + 61)))) continue;
      const lv = map.level(x, z);
      if (Math.abs(map.level(x, z + 1.5) - lv) > .05 || Math.abs(map.level(x, z - 1.5) - lv) > .05) continue;
      const v = .92 + b * .2;
      if (w > -1.1) { if (reeds < 520) { reeds++; L.push([x, Math.max(at(H, x, z), lv - .55), z, 1.15 + b * .5, (c - .5) * 1.2, 1.55 + c * .75, -1, 0, v, v, v * .95, REED, 0, 0]); } }
      else if (pads < 60 && w < -1.3 && b < .3) { pads++; L.push([x, lv + .02, z, 1.1 + c * .8, c * TAU, 0, -1, 1, v, v, v, LILY, 0, 0]); }
    }
    if (L.length) plantMesh(L);
  }

  // ---------- Laufzeit ----------
  const cp = V(0, 0, 0), sorted = V(1e6, 0, 0);
  let last = null;
  function update(t, camera) {
    last = camera; camera.getWorldPosition(cp);
    // Bäume von vorn nach hinten zeichnen, dann verwirft die Grafikkarte Verdecktes früh
    if (cp.distanceToSquared(sorted) > 25) {
      sorted.copy(cp);
      for (const s of trees) {
        const { m, mat, col, order, d } = s, A = m.instanceMatrix.array, B = m.instanceColor.array;
        for (let i = 0; i < d.length; i++) d[i] = (mat[i * 16 + 12] - cp.x) ** 2 + (mat[i * 16 + 13] - cp.y) ** 2 + (mat[i * 16 + 14] - cp.z) ** 2;
        order.sort((a, b) => d[a] - d[b]);
        order.forEach((o, i) => { for (let k = 0; k < 16; k++) A[i * 16 + k] = mat[o * 16 + k]; for (let k = 0; k < 3; k++) B[i * 3 + k] = col[o * 3 + k]; });
        m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
      }
    }
    for (const m of chunks) {
      const b = m.geometry.boundingBox, dx = Math.max(b.min.x - cp.x, 0, cp.x - b.max.x), dy = Math.max(b.min.y - cp.y, 0, cp.y - b.max.y), dz = Math.max(b.min.z - cp.z, 0, cp.z - b.max.z);
      // hinterer Rang verschwindet zuerst, passend zur Ausblendung im Shader
      const n = dy > uR.value ? 0 : Math.ceil(m.userData.n * uQ.value * clamp01((1 - Math.hypot(dx, dz) / uR.value) / .6));
      m.visible = n > 0; m.geometry.instanceCount = n;
    }
  }
  function setDensity(q) {
    q = q <= 0 ? 0 : q >= 2 ? 2 : 1;
    uQ.value = [.35, .72, 1][q]; uR.value = [34, 48, 62][q];
    if (bushes) bushes.count = Math.round(bushN * [.5, .8, 1][q]);
    if (last) update(0, last);
  }
  setDensity(quality);
  return { group, colliders, setDensity, update, sicht, mirrorHidden: chunks }; // Gras fehlt im Spiegelbild, spart Leistung
};
