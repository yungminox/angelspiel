/* comic.js - gemeinsame Bausteine für den Comic-Look. Klassisches Script, setzt window.makeComic.
 * makeComic(THREE, style, time) -> Helfer. time ist {value: Sekunden} und wird von der Hauptschleife erhöht. */
window.makeComic = function (THREE, S, time) {
  'use strict';
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // Deterministischer Zufall, damit alle Mitspieler dieselbe Welt sehen
  const random = seed => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };

  const mat4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
    new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));

  /* Gemeinsame Umgebungswerte. himmel.js ändert sie laufend; ohne himmel.js bleiben sie neutral und alles sieht aus wie gemalt.
   * uLicht: Faktor für Farben, die kein Szenenlicht bekommen. farbe(c): feste Farbe für eigene Shader, dunkelt mit uLicht mit
   * (nur einmal je Farbe aufrufen, nicht je Objekt). uWind: Stärke (1 = ruhig), uWindT: Windzeit, läuft bei Wind schneller, springt nie.
   * lampen: {ort(v) -> an?, farbe, staerke, weite, schein}, setzt v auf den Ort in der Welt. */
  const farben = [], wert = v => ({ value: v }), welt = {
    uLicht: wert(new THREE.Color(1, 1, 1)), uWind: wert(1), windPlus: 0, uWindT: { get value() { return time.value + welt.windPlus; } },
    uNass: wert(0), uRegen: wert(0), uLampe: wert(0), uGlanz: wert(1), uSonne: wert(V(90, 85, 75).normalize()),
    uOben: wert(new THREE.Color(S.colors.skyTop)), uUnten: wert(new THREE.Color(S.colors.skyBottom)), uSonnenfarbe: wert(new THREE.Color(S.colors.sun)),
    farbe(c) { const u = wert(new THREE.Color(c)); farben.push([u.value, u.value.clone()]); return u; },
    setLicht(c) { welt.uLicht.value.copy(c); for (const [f, basis] of farben) f.copy(basis).multiply(c); },
    lampen: []
  };

  // Macht eine Geometrie mischbar: Vertexfarbe + gemittelte Normalen ("hull") für geschlossene Umrisslinien
  function prep(g, col, m) {
    g = g.index ? g.toNonIndexed() : g;
    if (m) g.applyMatrix4(m);
    const p = g.attributes.position, N = g.attributes.normal, n = p.count, c = new THREE.Color(col), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    const map = new Map(), key = i => [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 200)).join();
    for (let i = 0; i < n; i++) { const k = key(i), v = map.get(k) || V(0, 0, 0); v.add(V(N.getX(i), N.getY(i), N.getZ(i))); map.set(k, v); }
    const h = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const v = map.get(key(i)).clone().normalize(); h[i * 3] = v.x; h[i * 3 + 1] = v.y; h[i * 3 + 2] = v.z; }
    g.setAttribute('hull', new THREE.BufferAttribute(h, 3));
    return g;
  }
  function merge(list) {
    const out = new THREE.BufferGeometry();
    for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['hull', 3]]) {
      const a = new Float32Array(list.reduce((t, g) => t + g.attributes[k].array.length, 0)); let o = 0;
      for (const g of list) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; }
      out.setAttribute(k, new THREE.BufferAttribute(a, s));
    }
    return out;
  }

  const steps = S.steps === 3 ? [95, 175, 255] : [90, 135, 180, 220, 255];
  const grad = new THREE.DataTexture(new Uint8Array(steps), steps.length, 1, THREE.RedFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;

  const SHADE = `
   float lum=dot(outgoingLight,vec3(.333))/max(dot(diffuseColor.rgb,vec3(.333)),.004);
   float dark=1.-smoothstep(.45,.95,lum);
   #if CSTYLE==0
    float ha=fract((gl_FragCoord.x+gl_FragCoord.y)/9.);
    outgoingLight*=1.-.28*step(.8,ha)*step(.75,dark);
   #elif CSTYLE==1
    vec2 hp=mat2(.8,.6,-.6,.8)*gl_FragCoord.xy/6.5; float hd=length(fract(hp)-.5);
    outgoingLight=mix(outgoingLight*1.12,outgoingLight*.62,step(hd,.42*dark)*step(.08,dark));
   #endif
  `;
  const swayCode = s => s ? `
   #ifdef USE_INSTANCING
    transformed.x+=uWi*sin(uWT*1.1+instanceMatrix[3].x*.4+instanceMatrix[3].z*.3)*${s.toFixed(3)}*max(position.y,0.);
   #endif` : '';

  // Erweitert ein MeshToonMaterial. key muss je Shader-Variante eindeutig sein. nass: wie stark Regen die Farbe abdunkelt (0..1)
  function patch(m, { sway = 0, vert = '', vertMain = '', frag = '', mapFrag = null, uniforms = {}, key = '', nass = 0 } = {}) {
    m.defines = { ...(m.defines || {}), CSTYLE: S.shade };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uT: time, uWT: welt.uWindT, uWi: welt.uWind, uNass: welt.uNass }, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT,uWT,uWi;' + vert)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vertMain + swayCode(sway));
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + frag);
      if (mapFrag) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', mapFrag);
      if (nass) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNass;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=mix(vec3(1.),vec3(.52,.56,.64),uNass*' + nass.toFixed(2) + ');');
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', SHADE + '#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'c' + key + sway + S.shade + (nass ? 'n' + nass : '');
    return m;
  }
  const toon = (o = {}, p = {}) => patch(new THREE.MeshToonMaterial({ gradientMap: grad, vertexColors: true, ...o }), p);

  // Umrisslinie: dieselbe Geometrie, entlang "hull" aufgeblasen, nur Rückseiten
  const tinte = welt.farbe(S.colors.ink).value; // eine Farbe für alle Linien, sonst wären sie nachts heller als ihre Umgebung
  function outline(t, sway = 0) {
    const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide }), w = (t * S.outline).toFixed(4);
    m.color = tinte;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uT: time, uWT: welt.uWindT, uWi: welt.uWind });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 hull;uniform float uT,uWT,uWi;')
        .replace('#include <begin_vertex>', `vec3 transformed=position+hull*${w};` + swayCode(sway));
    };
    m.customProgramCacheKey = () => 'o' + w + sway;
    return m;
  }

  const cache = {};
  function tex(kind) {
    if (cache[kind]) return cache[kind];
    const t = new THREE.CanvasTexture(S.draw(kind, 256));
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return cache[kind] = t;
  }

  // Instanzen + optionale Umrisslinie in parent einhängen
  function inst(parent, geo, mats, mat, { tints = null, line = 0, sway = 0, cast = true, receive = true } = {}) {
    if (!mats.length) return null;
    const a = new THREE.InstancedMesh(geo, mat, mats.length);
    mats.forEach((m, i) => { a.setMatrixAt(i, m); if (tints) a.setColorAt(i, tints[i]); });
    a.castShadow = cast; a.receiveShadow = receive; a.frustumCulled = false; parent.add(a);
    if (line) { const b = new THREE.InstancedMesh(geo, outline(line, sway), mats.length); b.instanceMatrix = a.instanceMatrix; b.frustumCulled = false; parent.add(b); a.userData.line = b; }
    return a;
  }

  // GLSL: h2(vec2) Zufall, ns(vec2) weiches Rauschen 0..1
  const NOISE = `float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}`;

  return { S, time, welt, V, random, mat4, prep, merge, grad, patch, toon, outline, tex, inst, NOISE };
};
