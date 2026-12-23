/* himmel.js - Tageszeiten und Wetter: Himmel, Sonne, Mond, Sterne, Wolken, Regen, Nebel, Blitz, Laternenschein, Glühwürmchen.
 * makeHimmel({THREE,C,S,scene,camera,renderer,map,ground(x,z)}) ->
 *   group                  in die Szene hängen
 *   sonne, hemi            DirectionalLight (tags Sonne, nachts Mond) und HemisphereLight; hemi hängt schon in group
 *   richtung               Vektor zum Licht, dasselbe Objekt, wandert in kleinen Schritten, nie unter 15 Grad Höhe
 *   licht                  0..1 Tageslicht
 *   blitz(staerke 0..1)    Blitz sofort auslösen
 *   update(dt, camera, z)  einmal je Bild, z = {stunde, wolken, regen, wind, nebel, gewitter, innen}
 *   setQualitaet(0|1|2)    Menge an Regen, Spritzern und Nebelschwaden
 *   nichtSpiegeln          Objekte für water.hideInMirror
 *   schnuppe(), nass(0..1) Sternschnuppe auslösen, Bodennässe sofort setzen (sonst steigt und fällt sie langsam mit dem Regen)
 * Muss vor dem ersten Rendern gebaut werden, weil es den Nebel-Baustein von three.js ersetzt. Farben eigener Shader laufen über C.welt.
 * Um 17 Uhr bei klarem Himmel sind alle Werte neutral, das ist die Grundstimmung des Spiels. */
window.makeHimmel = function ({ THREE, C, S, scene, map, ground }) {
  const W = C.welt, col = S.colors, time = C.time, V = C.V, PI = Math.PI, TAU = PI * 2;
  const rnd = C.random(4711), group = new THREE.Group(); group.name = 'himmel';
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const F = c => new THREE.Color(c), nichtSpiegeln = [], versteckt = [];
  const cab = map.cabin, cabY = map.height(cab.x, cab.z), cs = Math.cos(cab.rot), sn = Math.sin(cab.rot);
  const pre = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const quad = new THREE.PlaneGeometry(2, 2);
  function quads(n, attr) { // attr: {name: Float32Array mit 4 Werten je Stück}
    const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position);
    for (const k in attr) g.setAttribute(k, new THREE.InstancedBufferAttribute(attr[k], 4)); g.instanceCount = n; return g;
  }
  // Alles bleibt die ersten Bilder sichtbar, damit die Shader beim Laden übersetzt werden und nicht erst beim ersten Regen
  function dazu(g, m, order, spiegeln, name) {
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; o.name = name; group.add(o); if (!spiegeln) nichtSpiegeln.push(o); versteckt.push(o); return o;
  }

  /* ---------- Tagesverlauf ----------
   * Stunde, Himmel oben, Himmel unten, Schein, Scheinbreite, Scheinstärke, Lichtfarbe, Lichtstärke, Umgebung oben, unten, Stärke */
  const TAG = [
    [0, '#1d2d57', '#46639a', '#8fa8dc', .8, .3, '#a8c2ff', 1.25, '#7f9fe0', '#3a4568', 1.05],
    [4.2, '#20315c', '#4d6499', '#8f9fd0', .8, .3, '#a8bcf5', .8, '#8399d8', '#3c4468', 1.05],
    [5.4, '#4a5a8a', '#c78f9c', '#f0a080', .35, .55, '#ffb59a', 0, '#a79cc4', '#554a62', 1.15],
    [6.2, '#7b93b0', '#f6bd96', '#ff9e66', .45, .7, '#ffb27c', 1.35, '#dcc2ba', '#71605a', 1.35],
    [7.6, '#88b0bc', '#fbdcb0', '#ffc78c', .6, .6, '#ffd09a', 2.05, '#f0dcc2', '#877650', 1.6],
    [10, '#7fb3c0', '#f0e8cc', '#ffe6b8', .75, .55, '#ffe6bc', 2.45, '#f2ead2', '#8f8250', 1.75],
    [13, '#79b2c4', '#e8edda', '#fff2d0', .75, .55, '#fff0d2', 2.6, '#f0f0e2', '#8f8656', 1.85],
    [15.2, '#84b1ba', '#f1e3bc', '#ffe0a0', .75, .55, '#ffe0a4', 2.45, '#f4e8cc', '#8f8050', 1.77],
    [16.6, col.skyTop, col.skyBottom, col.sun, .75, .55, col.sun, 2.3, col.hemiSky, col.hemiGround, 1.7],
    [17.4, col.skyTop, col.skyBottom, col.sun, .75, .55, col.sun, 2.3, col.hemiSky, col.hemiGround, 1.7],
    [18.7, '#8e97ae', '#f8b47c', '#ff9850', .5, .7, '#ffa95e', 1.95, '#ecc6a6', '#84694c', 1.5],
    [19.5, '#6f6ea0', '#ee9880', '#ff8450', .35, .75, '#ff9c74', 1, '#cda9c2', '#6c5868', 1.5],
    [20.15, '#4f5190', '#b87aa0', '#ea7f78', .3, .6, '#d79ab0', 0, '#a899d2', '#5a5278', 1.5],
    [21.2, '#2c3b6e', '#6467a4', '#8478b4', .5, .35, '#a8bcf5', .8, '#8a9adc', '#434870', 1.2],
    [22.3, '#1d2d57', '#46639a', '#8fa8dc', .8, .3, '#a8c2ff', 1.25, '#7f9fe0', '#3a4568', 1.05]
  ].map(r => r.map(v => typeof v === 'string' ? F(v) : v)); TAG.push([24, ...TAG[0].slice(1)]);
  const jetzt = TAG[0].map(v => v && v.isColor ? v.clone() : v);
  function tageswerte(h) {
    let i = 0; while (i < TAG.length - 2 && TAG[i + 1][0] <= h) i++;
    const a = TAG[i], b = TAG[i + 1], t = (h - a[0]) / (b[0] - a[0]);
    for (let k = 1; k < a.length; k++) if (a[k].isColor) jetzt[k].lerpColors(a[k], b[k], t); else jetzt[k] = lerp(a[k], b[k], t);
  }
  // Sonne: kommt um 5:36 über den Rand, um 17 Uhr steht sie genau wie in der Grundstimmung
  function sonnenstand(h, v) { const a = (h - 12.8) * .20857, y = .96455 * Math.sin((h - 5.6) / 14.4 * PI), q = Math.sqrt(1 - y * y); return v.set(Math.sin(a) * q, y, Math.cos(a) * q); }
  // Mond: zieht nachts über die Berge hinter dem Wasserfall
  function mondstand(h, v) { const t = ((h - 20.15 + 24) % 24) / 9.25, a = (118 + 134 * t) * PI / 180, y = .24 + .3 * Math.sin(clamp(t, 0, 1) * PI), q = Math.sqrt(1 - y * y); return v.set(Math.sin(a) * q, y, Math.cos(a) * q); }

  const hemi = new THREE.HemisphereLight(col.hemiSky, col.hemiGround, 1.7), sonne = new THREE.DirectionalLight(col.sun, 2.3); group.add(hemi);
  const richtung = V(90, 85, 75).normalize(), wahr = richtung.clone(), sonneV = richtung.clone(), mondV = V(0, .5, -1).normalize();

  /* ---------- Nebel: Bodenschicht plus gleichmäßiger Dunst, gilt für alle Materialien ----------
   * fogNear = Dichte am Boden, fogFar = Dichte überall. Der Weg durch die Schicht wird ausgerechnet, auch für die Spiegelkamera. */
  {
    const k = THREE.ShaderChunk;
    k.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vNb;\n#endif';
    k.fog_vertex = '#ifdef USE_FOG\n vNb=transpose(mat3(viewMatrix))*mvPosition.xyz;\n#endif';
    k.fog_pars_fragment = `#ifdef USE_FOG
      uniform vec3 fogColor;varying vec3 vNb;uniform float fogNear,fogFar;
      float nbS(float y){return sign(y)*4.5*(1.-exp(-abs(y)/4.5));}
     #endif`;
    k.fog_fragment = `#ifdef USE_FOG
      if(fogNear+fogFar>0.){float na=cameraPosition.y,nb=na+vNb.y,nw=abs(vNb.y)>.05?(nbS(nb)-nbS(na))/vNb.y:exp(-abs(na)/4.5);vec2 np=cameraPosition.xz+vNb.xz;
       nw*=1.+.28*sin(np.x*.09+sin(np.y*.07)*2.);
       gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-length(vNb)*(fogNear*nw+fogFar)));}
     #endif`;
  }
  const nebel = scene.fog = new THREE.Fog(col.skyBottom, 0, 0);

  /* ---------- Gemaltes Rauschen, kachelbar: R weich, G Pinseltupfer ---------- */
  const tN = (() => {
    const n = 128, d = new Uint8Array(n * n * 4), v = [new Float32Array(n * n), new Float32Array(n * n)];
    for (const [ch, per, amp] of [[0, 4, 1], [0, 8, .55], [0, 16, .28], [0, 32, .12], [1, 16, 1], [1, 32, .6]]) {
      const g = Float32Array.from({ length: per * per }, rnd), s = per / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x * s, Y = y * s, i = X | 0, j = Y | 0, u = sm(0, 1, X - i), w = sm(0, 1, Y - j), q = (a, b) => g[(b % per) * per + a % per]; v[ch][y * n + x] += amp * lerp(lerp(q(i, j), q(i + 1, j), u), lerp(q(i, j + 1), q(i + 1, j + 1), u), w); }
    }
    v.forEach((a, ch) => { let lo = 1e9, hi = -1e9; for (const q of a) { lo = Math.min(lo, q); hi = Math.max(hi, q); } a.forEach((q, i) => d[i * 4 + ch] = (q - lo) / (hi - lo) * 255); });
    const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return { value: t };
  })();

  /* ---------- Himmelskuppel ---------- */
  const uH = {
    a: W.uOben, b: W.uUnten, s: { value: F(col.sun) }, d: { value: sonneV }, m: { value: mondV }, uG: { value: V(.75, .55, 1) }, uM: { value: 0 }, tN,
    uWo: { value: 0 }, uZug: { value: 0 }, wH: { value: F('#fff') }, wD: { value: F('#888') }, uNe: { value: 0 }, cN: { value: F(col.skyBottom) }, uBl: { value: new THREE.Vector4(0, 0, -1, 0) }
  };
  const kuppel = dazu(new THREE.SphereGeometry(600, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: uH,
    vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 a,b,s,d,m,uG,wH,wD,cN;uniform float uM,uWo,uZug,uNe;uniform vec4 uBl;uniform sampler2D tN;varying vec3 v;
     void main(){vec3 n=normalize(v);vec3 c=mix(b,a,smoothstep(-.1,.55,n.y));float k=dot(n,d);
      c=mix(c,s,smoothstep(uG.x,1.,k)*uG.y);c=mix(c,vec3(1.,.97,.86),smoothstep(.9965,.9972,k)*uG.z);
      if(uM>.01){ // gemalter Mond mit Flecken und Hof
       float q=dot(n,m);c+=vec3(.16,.21,.32)*(pow(max(q,0.),26.)*.55+pow(max(q,0.),260.)*.6)*uM;
       if(q>.996){vec3 rx=normalize(cross(vec3(0.,1.,0.),m)),ry=cross(m,rx);vec2 p=vec2(dot(n,rx),dot(n,ry))/.047;float r=length(p),f=texture2D(tN,p*.13+.3).r,g=texture2D(tN,p*.31).g;
        vec3 mc=mix(vec3(.93,.9,.78),vec3(.56,.62,.7),smoothstep(.5,.56,f)*.75);mc=mix(mc,vec3(1.,.98,.9),smoothstep(.62,.7,g)*.4);mc*=mix(1.,.62,smoothstep(.15,.5,length(p-vec2(-.38,.3))-.62));
        c=mix(c,mc,smoothstep(1.,.95,r)*uM);}}
      if(uWo>.01){ // geschlossene Wolkendecke in drei gemalten Tönen
       vec2 p=n.xz/(max(n.y,0.)+.32);float h=texture2D(tN,p*.3+vec2(uZug,uZug*.3)).r,g=texture2D(tN,p*.75+vec2(uZug*1.7,.4)).r,t=texture2D(tN,p*vec2(2.1,1.5)+vec2(uZug*2.,0.)).g;
       float q=h*.62+g*.3+(t-.5)*.13,de=smoothstep(.95-uWo*.98,1.12-uWo*.98,q+.2);
       vec3 w=mix(wD,wH,smoothstep(.36,.41,q)*.4+smoothstep(.47,.51,q)*.6);w=mix(w,wH*1.12,smoothstep(.57,.61,q)*.7);
       c=mix(c,mix(w,b,smoothstep(.22,-.05,n.y)*.55),de);
      }
      if(uBl.w>.004){float q=max(dot(n,uBl.xyz),0.);c+=vec3(.62,.6,.78)*uBl.w*(.1+.75*pow(q,14.));}
      c=mix(c,cN,uNe*mix(uNe*uNe*.8,1.,smoothstep(.7,.0,n.y)));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
     }`
  }), 0, true, 'kuppel'); versteckt.pop();

  /* ---------- Sterne und Sternschnuppe: gemalte Tupfer, ein Zeichenaufruf ---------- */
  const uSt = { uT: time, uS: { value: 0 }, uP: { value: V(0, 1, 0) }, uQ: { value: V(1, 0, 0) }, uF: { value: -1 } };
  let sterne;
  {
    const n = 300, a = new Float32Array(n * 4), b = new Float32Array(n * 4);
    for (let i = 1; i < n; i++) {
      const w = rnd() * TAU, y = .1 + .88 * rnd(), q = Math.sqrt(1 - y * y), g = rnd();
      a.set([Math.cos(w) * q, y, Math.sin(w) * q, g > .93 ? 3.4 + rnd() * 1.4 : .9 + g * 1.3], i * 4); b.set([rnd() * 40, .6 + rnd() * 2.2, rnd(), 0], i * 4);
    }
    b[3] = 1; // Nummer 0 ist die Sternschnuppe
    sterne = dazu(quads(n, { iA: a, iB: b }), new THREE.ShaderMaterial({
      ...pre, side: THREE.DoubleSide, uniforms: uSt,
      vertexShader: `attribute vec4 iA,iB;uniform float uT,uS,uF;uniform vec3 uP,uQ;varying vec2 c;varying vec3 k;
       void main(){c=position.xy;
        if(iB.w>.5){float f=uF;vec3 h=normalize(uP+uQ*f*.42);vec4 A=viewMatrix*vec4(h*575.,1.),B=viewMatrix*vec4(normalize(uP+uQ*(f*.42-.13*smoothstep(0.,.4,f)-.01))*575.,1.);
         vec2 e=A.xy-B.xy;float l=max(length(e),.01);e/=l;vec4 mv=mix(B,A,c.y*.5+.5);mv.xy+=vec2(-e.y,e.x)*c.x*2.2*(c.y*.5+.55);k=vec3(1.,uS*smoothstep(0.,.12,f)*smoothstep(1.,.6,f),2.);
         gl_Position=f<0.?vec4(2.,2.,2.,1.):projectionMatrix*mv;return;}
        float tw=.5+.5*sin(uT*iB.y+iB.x)*sin(uT*iB.y*.37+iB.x*3.);float al=uS*(.45+.55*tw)*smoothstep(.08,.28,iA.y);k=vec3(iB.z,al,step(3.,iA.w));
        vec4 mv=viewMatrix*vec4(iA.xyz*580.,1.);float r=iB.x;mv.xy+=mat2(cos(r),sin(r),-sin(r),cos(r))*c*iA.w*(.8+.35*tw)*(k.z>.5?1.5:1.);gl_Position=al<.01?vec4(2.,2.,2.,1.):projectionMatrix*mv;}`,
      fragmentShader: `varying vec2 c;varying vec3 k;void main(){float a;
        if(k.z>1.5)a=(1.-abs(c.x))*pow(c.y*.5+.5,1.6);
        else if(k.z>.5){vec2 q=abs(c);float e=pow(q.x,.5)+pow(q.y,.5);a=max(smoothstep(1.02,.86,e),.3*smoothstep(.7,0.,length(c)));}
        else a=smoothstep(1.,.45,length(c*vec2(1.,1.25)));
        vec3 l=mix(vec3(1.,.93,.74),mix(vec3(.72,.84,1.),vec3(1.,.8,.78),step(.86,k.x)),step(.5,k.x));a*=k.y;gl_FragColor=vec4(l,1.);
        #include <colorspace_fragment>
        gl_FragColor=vec4(gl_FragColor.rgb*a,a*.4);}`
    }), 0, true, 'sterne');
  }

  /* ---------- Wolken: dieselben neun Ballen wie bisher ---------- */
  const wolken = [], wm = C.toon({ emissive: col.cloud, emissiveIntensity: .35 });
  {
    const r = C.random(4711);
    for (let i = 0; i < 9; i++) {
      const l = []; for (let j = 0; j < 5; j++) l.push(C.prep(new THREE.IcosahedronGeometry(3 + r() * 3 - Math.abs(j - 2) * .8, 2), col.cloud, C.mat4((j - 2) * 4.2, r() * 1.5, r() * 3, 0, 0, 0, 1, .7, 1)));
      const m = new THREE.Mesh(C.merge(l), wm); m.position.set(-190 + i * 47, 70 + r() * 34, -215 + r() * 70); m.userData.g = .8 + r() * .7; m.scale.setScalar(m.userData.g); group.add(m); wolken.push(m);
    }
  }

  /* ---------- Hüttendach: darunter regnet es nicht ---------- */
  const uCab = { value: new THREE.Vector4(cab.x, cabY, cab.z, 0) }, uDreh = { value: new THREE.Vector2(cs, sn) };
  const DACH = `uniform vec4 uCab;uniform vec2 uDreh;
   float trocken(vec3 w){vec3 q=w-uCab.xyz;vec2 l=vec2(q.x*uDreh.x-q.z*uDreh.y,q.x*uDreh.y+q.z*uDreh.x);
    float h=l.y<3.7?3.75+.775*(3.575-abs(l.y)):3.62-.192*(l.y-3.7);return step(abs(l.x),5.66)*step(-4.5,l.y)*step(l.y,7.)*step(q.y,h);}`;
  const unterDach = (x, z) => { const dx = x - cab.x, dz = z - cab.z, lx = dx * cs - dz * sn, lz = dx * sn + dz * cs; return Math.abs(lx) < 5.75 && lz > -4.6 && lz < 7.05; };

  /* ---------- Regen: gezeichnete Striche in einem Kasten um die Kamera ---------- */
  const NR = 1300, uR = { uO: { value: V(0, 0, 0) }, uV: { value: V(0, -1, 0) }, uRe: W.uRegen, cR: { value: F('#dfe8e4') }, uCab, uDreh };
  let regen;
  {
    const a = new Float32Array(NR * 4), b = new Float32Array(NR * 4);
    for (let i = 0; i < NR; i++) { a.set([rnd(), rnd(), rnd(), (i + .5) / NR], i * 4); b.set([1 + (i % 3) * .25, .32 + rnd() * .4, .0035 + rnd() * .0055, rnd()], i * 4); }
    regen = dazu(quads(NR, { iA: a, iB: b }), new THREE.ShaderMaterial({
      ...pre, side: THREE.DoubleSide, uniforms: uR,
      vertexShader: `attribute vec4 iA,iB;uniform vec3 uO,uV;uniform float uRe;varying vec2 c;varying float al;${DACH}
       void main(){vec3 B=vec3(24.,16.,24.),p=mod(iA.xyz*B+uO*iB.x-cameraPosition,B)-.5*B;p.y+=2.;float dist=length(p);c=position.xy;
        al=step(iA.w,uRe)*smoothstep(.7,2.,dist)*smoothstep(12.,8.,max(abs(p.x),abs(p.z)));vec3 w=cameraPosition+p;al*=(1.-trocken(w))*(1.-trocken(w-uV*.3));
        vec3 sd=normalize(cross(uV,p+vec3(.001,0.,.002)));w+=uV*c.y*iB.y*(.8+.3*uRe)+sd*c.x*(iB.z+dist*.0011);
        gl_Position=al<.01?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `uniform vec3 cR;varying vec2 c;varying float al;void main(){float t=c.y*.5+.5,w=.25+.75*smoothstep(0.,.25,1.-t)*smoothstep(0.,.8,t),a=smoothstep(w,w*.45,abs(c.x))*smoothstep(1.,.7,abs(c.y))*al*.6;if(a<.01)discard;
        gl_FragColor=vec4(cR,1.);
        #include <colorspace_fragment>
        gl_FragColor=vec4(gl_FragColor.rgb*a,a);}`
    }), 9, false, 'regen');
  }

  /* ---------- Spritzer am Boden, vom Rechner gesetzt (Ringe auf dem Wasser malt water.js) ---------- */
  const NP = 170, spP = new Float32Array(NP * 4), spT = new Float32Array(NP), spritzer = dazu(quads(NP, { iA: spP }), new THREE.ShaderMaterial({
    ...pre, uniforms: { uT: time, cR: uR.cR },
    vertexShader: `attribute vec4 iA;uniform float uT;varying vec2 c;varying float t;void main(){t=(uT-iA.w)/.34;c=position.xy;vec4 mv=viewMatrix*vec4(iA.xyz+vec3(0.,.08,0.),1.);mv.xy+=c*vec2(.125,.1);mv.z+=.05;
      gl_Position=t<0.||t>1.?vec4(2.,2.,2.,1.):projectionMatrix*mv;}`,
    fragmentShader: `uniform vec3 cR;varying vec2 c;varying float t;void main(){vec2 p=vec2(c.x,c.y+1.);float a=0.;
      for(int i=0;i<4;i++){float s=(float(i)-1.5)*.62,h=1.1-abs(s)*.45;vec2 q=vec2(s*t*1.05,4.*h*t*(1.-t)*1.5);a=max(a,smoothstep(.2,.09,length((p-q)*vec2(1.,.8))));}
      a=max(a,smoothstep(.13,.05,abs(length(p*vec2(1.,2.6))-t*.95))*.7*(1.-t));a*=(1.-t*t)*.7;if(a<.02)discard;
      gl_FragColor=vec4(cR,1.);
      #include <colorspace_fragment>
      gl_FragColor=vec4(gl_FragColor.rgb*a,a);}`
  }), 8, false, 'spritzer');
  spritzer.geometry.attributes.iA.usage = THREE.DynamicDrawUsage; for (let i = 0; i < NP; i++) spP[i * 4 + 3] = -99;

  /* ---------- Nebelschwaden über See und Ufer ---------- */
  const NN = 26, uN = { uT: time, uD: { value: 0 }, tN, cN: { value: F('#fff') }, uWT: W.uWindT };
  let schwaden;
  {
    const a = new Float32Array(NN * 4), b = new Float32Array(NN * 4); let n = 0;
    for (let t = 0; t < 4000 && n < NN; t++) {
      const x = (rnd() * 2 - 1) * 46, z = -40 + rnd() * 96, w = map.water(x, z), l = map.level(x, z), h = map.height(x, z); if (n % 3 ? w > -1.5 || l > 1 : w < 2 || h > 3.2 || unterDach(x, z)) continue;
      a.set([x, Math.max(l, h), z, 6 + rnd() * 6], n * 4); b.set([rnd(), 1 + rnd() * .9, rnd() * TAU, rnd()], n * 4); n++;
    }
    schwaden = dazu(quads(n, { iA: a, iB: b }), new THREE.ShaderMaterial({
      ...pre, uniforms: uN,
      vertexShader: `attribute vec4 iA,iB;uniform float uT,uWT,uD;varying vec2 c;varying vec3 k;void main(){vec3 p=iA.xyz;float s=uWT*.05+iB.z;p.x+=sin(s)*7.;p.z+=cos(s*.8)*3.5;c=position.xy;
        vec4 mv=viewMatrix*vec4(p+vec3(0.,iB.y*.75,0.),1.);k=vec3(iB.x,uD*(.6+.4*sin(uT*.12+iB.z*3.))*smoothstep(3.,12.,-mv.z),uWT*.012);mv.xy+=c*vec2(iA.w,iB.y);gl_Position=k.y<.01?vec4(2.,2.,2.,1.):projectionMatrix*mv;}`,
      fragmentShader: `uniform sampler2D tN;uniform vec3 cN;varying vec2 c;varying vec3 k;void main(){float n=texture2D(tN,vec2(c.x*.42+k.x+k.z,c.y*.16+k.x*3.)).r,m=texture2D(tN,vec2(c.x*.9-k.z,c.y*.3+k.x)).r;
        float a=smoothstep(.32,.62,(1.-c.x*c.x)*(1.-abs(c.y)*.9)*.75+(n-.5)*.75+(m-.5)*.3)*smoothstep(-1.,-.35,c.y)*smoothstep(1.,.5,abs(c.x))*k.y*.5;if(a<.006)discard;
        gl_FragColor=vec4(cN*(.94+.1*smoothstep(.4,.6,n+c.y*.15)),1.);
        #include <colorspace_fragment>
        gl_FragColor=vec4(gl_FragColor.rgb*a,a);}`
    }), 5, false, 'schwaden'); schwaden.userData.n = n;
  }

  /* ---------- Schein der Laternen (Orte aus C.welt.lampen) und ein einziges wanderndes Punktlicht ---------- */
  const NL = 6, haP = new Float32Array(NL * 4), hof = dazu(quads(NL, { iA: haP }), new THREE.ShaderMaterial({
    ...pre, uniforms: { uT: time, uLampe: W.uLampe },
    vertexShader: 'attribute vec4 iA;varying vec2 c;void main(){c=position.xy;vec4 mv=viewMatrix*vec4(iA.xyz,1.);mv.xy+=c*iA.w;mv.z+=.25;gl_Position=iA.w<=0.?vec4(2.,2.,2.,1.):projectionMatrix*mv;}',
    fragmentShader: `uniform float uT,uLampe;varying vec2 c;void main(){float r=length(c),a=max(1.-r,0.);a=(a*a*.5+.16*smoothstep(.42,.36,r))*uLampe*(.95+.05*sin(uT*7.));gl_FragColor=vec4(vec3(1.,.74,.36)*a,a*.15);}`
  }), 7, true, 'laternenschein');
  hof.geometry.attributes.iA.usage = THREE.DynamicDrawUsage;
  const lampe = new THREE.PointLight('#ffb868', 0, 12, 1.3); lampe.position.set(0, -50, 0); group.add(lampe);
  let wahl = null, wahlK = 0; const lp = V(0, 0, 0), wp = V(0, 0, 0);

  /* ---------- Glühwürmchen über der Uferwiese ---------- */
  const uK = { uT: time, uA: { value: 0 } };
  let kaefer;
  {
    const n = 90, a = new Float32Array(n * 4), b = new Float32Array(n * 4); let i = 0;
    for (let t = 0; t < 20000 && i < n; t++) {
      const x = (rnd() * 2 - 1) * 60, z = -40 + rnd() * 130, w = map.water(x, z); if (w < .8 || w > 9 || map.height(x, z) > 5 || unterDach(x, z) || map.forest(x, z) > .5 || (Math.hypot(x - cab.x, z - cab.z) > 34 && rnd() < .7)) continue;
      a.set([x, map.height(x, z) + .5 + rnd() * 1.1, z, rnd()], i * 4); b.set([rnd() * TAU, .5 + rnd() * .8, .2 + rnd() * .35, 0], i * 4); i++;
    }
    kaefer = dazu(quads(i, { iA: a, iB: b }), new THREE.ShaderMaterial({
      ...pre, uniforms: uK,
      vertexShader: `attribute vec4 iA,iB;uniform float uT,uA;varying vec2 c;varying float k;void main(){float s=uT*iB.y*.5+iB.x;vec3 p=iA.xyz+vec3(sin(s)+.4*sin(s*2.7),.35*sin(s*1.7+iB.x),cos(s*.83)+.4*cos(s*2.1))*1.3;
        k=uA*smoothstep(.25,.8,sin(uT*iB.z*3.+iB.x*5.))*step(iA.w,uA*1.2);c=position.xy;vec4 mv=viewMatrix*vec4(p,1.);mv.xy+=c*(.13+.004*-mv.z);gl_Position=k<.01?vec4(2.,2.,2.,1.):projectionMatrix*mv;}`,
      fragmentShader: 'varying vec2 c;varying float k;void main(){float r=length(c),a=max(1.-r,0.);a=(a*a*.45+smoothstep(.24,.12,r))*k;gl_FragColor=vec4(mix(vec3(.72,.86,.22),vec3(1.,1.,.72),smoothstep(.3,.1,r))*a,a*.3);}'
    }), 7, true, 'gluehwuermchen');
  }

  /* ---------- Blitz: gezacktes Band hinter den Bergen ---------- */
  const NB = 150, bP = new Float32Array(NB * 12), bU = new Float32Array(NB * 8), uB = { uA: { value: 0 } }; let blitzband;
  {
    const g = new THREE.BufferGeometry(), ix = []; for (let i = 0; i < NB; i++) { ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); bU.set([-1, 0, 1, 0, -1, 1, 1, 1], i * 8); }
    g.setAttribute('position', new THREE.BufferAttribute(bP, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(bU, 2)); g.setIndex(ix);
    blitzband = dazu(g, new THREE.ShaderMaterial({
      ...pre, side: THREE.DoubleSide, uniforms: uB, vertexShader: 'varying float u;void main(){u=uv.x;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform float uA;varying float u;void main(){float r=abs(u),a=(smoothstep(.42,.3,r)+.38*pow(1.-r,2.))*uA;gl_FragColor=vec4(mix(vec3(.55,.5,.85),vec3(1.,.98,.9),smoothstep(.45,.3,r)),1.);
        #include <colorspace_fragment>
        gl_FragColor=vec4(gl_FragColor.rgb*a,a*.6);}`
    }), 0, true, 'blitz');
  }
  let bT = 9, bS = 0;
  function blitz(staerke = 1) {
    bT = 0; bS = clamp(staerke, .15, 1);
    // meist im Blickfeld, sonst irgendwo über den Bergen
    const a = Math.random() < .75 ? blick + (Math.random() - .5) * 1.1 : Math.random() * TAU, D = 430, X = Math.sin(a), Z = Math.cos(a), at = (s, y) => [X * D + Z * s, y, Z * D - X * s];
    uH.uBl.value.set(X * .93, .36, Z * .93, 0); let n = 0; bP.fill(0);
    const seg = (s0, y0, s1, y1, w0, w1) => { if (n >= NB) return; const l = Math.hypot(s1 - s0, y1 - y0) || 1, px = (y1 - y0) / l, py = -(s1 - s0) / l; bP.set([...at(s0 - px * w0, y0 - py * w0), ...at(s0 + px * w0, y0 + py * w0), ...at(s1 - px * w1, y1 - py * w1), ...at(s1 + px * w1, y1 + py * w1)], n++ * 12); };
    const ast = (s, y, ziel, w, neig, tiefe) => { const w0 = w, y0 = y; while (y > ziel && n < NB) { const dy = 7 + Math.random() * 15, ds = (Math.random() - .5) * 24 + neig * dy, s2 = s + ds, y2 = y - dy, k = w0 * (.35 + .65 * Math.max(0, (y2 - ziel) / (y0 - ziel))); seg(s, y, s2, y2, w, k); s = s2; y = y2; w = k; if (tiefe < 2 && Math.random() < .24) ast(s, y, y - 35 - Math.random() * 60, w * .55, (Math.random() < .5 ? -1 : 1) * (.7 + Math.random() * .8), tiefe + 1); } };
    ast(0, 330, 30, 3.6 + 1.6 * bS, (Math.random() - .5) * .3, 0); blitzband.geometry.attributes.position.needsUpdate = true;
  }
  // sanft an, langsam aus, ein schwächeres Nachleuchten; bewusst kein Flackern
  const blitzkurve = t => t > 1.4 ? 0 : sm(0, .07, t) * Math.exp(-Math.max(0, t - .07) * 5.5) + .4 * sm(.26, .36, t) * Math.exp(-Math.max(0, t - .36) * 4.5);

  /* ---------- Laufzeit ---------- */
  const E17 = F('#000'), E = F('#000'), g1 = F('#000'), g2 = F('#000'), tmp = F('#000'), wind3 = V(0, 0, 0), bl3 = V(0, 0, 0);
  // Helligkeit einer waagerechten Fläche ohne Schatten, daraus folgt uLicht
  const helligkeit = (o, hs, hg, hi, sf, si) => o.setRGB(0, 0, 0).add(tmp.copy(hs).multiplyScalar(.75 * hi)).add(tmp.copy(hg).multiplyScalar(.25 * hi)).add(tmp.copy(sf).multiplyScalar(.5 * si));
  helligkeit(E17, F(col.hemiSky), F(col.hemiGround), 1.7, F(col.sun), 2.3);
  const lum = c => c.r * .3 + c.g * .59 + c.b * .11;
  let bild = 0, nass = -1, q = 1, blick = PI, schnuppe = 12 + Math.random() * 30, tages = 1, anteil = 1;

  function update(dt, camera, z) {
    dt = clamp(dt || 0, 0, .1); bild++;
    const h = ((z.stunde % 24) + 24) % 24, re = clamp(z.regen || 0, 0, 1), wi = clamp(z.wind || 0, 0, 1), ge = clamp(z.gewitter || 0, 0, 1), innen = !!z.innen;
    const dicht = clamp(Math.max(sm(.42, .95, z.wolken || 0), re * .85, ge * .95), 0, 1), dunkel = clamp(dicht * (.22 + .3 * re + .33 * ge), 0, .8);
    const ne = clamp(Math.max(z.nebel || 0, .3 * sm(4.4, 5.6, h) * sm(8.6, 6.4, h) * (1 - wi)), 0, 1); // Morgendunst kommt von selbst
    tageswerte(h); const [, oben, unten, schein, sb, ss, lf, li, hs, hg, hi] = jetzt;
    sonnenstand(h, sonneV); mondstand(h, mondV); const tag = h > 5.4 && h < 20.15, nacht = sm(20.3, 21.6, h) + sm(5.2, 4.2, h);
    tages = sm(-.12, .38, sonneV.y);

    /* Licht und Himmel */
    const grau = lum(oben) * .55 + lum(unten) * .45;
    g1.setRGB(.93, .98, 1.02).multiplyScalar(grau * (1 - .62 * dunkel)); g2.setRGB(1, .97, .92).multiplyScalar(grau * 1.18 * (1 - .5 * dunkel));
    if (nacht > 0) { g1.lerp(tmp.setRGB(.62, .82, 1.5).multiplyScalar(lum(g1)), nacht * .8); g2.lerp(tmp.setRGB(.66, .86, 1.45).multiplyScalar(lum(g2)), nacht * .8); }
    W.uOben.value.copy(oben).lerp(g1, dicht * .88); W.uUnten.value.copy(unten).lerp(g2, dicht * .75);
    uH.s.value.copy(schein); uH.uG.value.set(sb, ss * (1 - .85 * dicht), tag || sonneV.y > -.06 ? 1 - dicht : 0);
    uH.uM.value = nacht * (1 - .92 * dicht) * (1 - .6 * ne);
    // Blitz: Szene kurz heller, drinnen kaum
    bT += dt; const bk = blitzkurve(bT) * bS, bh = bk * (innen ? .25 : 1);
    sonne.color.copy(lf); sonne.intensity = li * (1 - .86 * dicht) * (1 - .55 * ne * ne);
    hemi.color.copy(hs).lerp(g2.multiplyScalar(lum(hs) / Math.max(lum(g2), .001)), dicht * .7); hemi.groundColor.copy(hg);
    hemi.intensity = hi * (1 + .22 * dicht - .5 * dunkel) + bh * (.55 + .5 * tages);
    if (bh > .002) hemi.color.lerp(tmp.setRGB(.8, .84, 1), Math.min(.6, bh));
    helligkeit(E, hemi.color, hemi.groundColor, hemi.intensity, sonne.color, sonne.intensity); E.r /= E17.r; E.g /= E17.g; E.b /= E17.b;
    { const l = lum(E), k = .72 * (1 - tages); E.r = lerp(E.r, l * .78, k); E.g = lerp(E.g, l, k); E.b = lerp(E.b, l * 1.42, k); } // feste Farben nachts nicht grellblau werden lassen
    W.setLicht(E); W.uSonnenfarbe.value.copy(lf).multiplyScalar(clamp((.3 + li / 2.3 * .7) * (1 - .55 * dicht), 0, 1.1));
    if (tag && h > 16.6 && h < 17.4 && !dicht) W.uSonnenfarbe.value.copy(lf);
    W.uGlanz.value = (tag ? sm(0, 1.2, li) : .75 * Math.min(1, li)) * (1 - .93 * dicht) * (1 - .8 * ne);
    W.uLampe.value = Math.max(1 - sm(.2, .6, tages), .75 * sm(.42, .72, dunkel), .35 * sm(.7, 1, ne));

    /* Lichtrichtung in kleinen Schritten, sonst müsste der Schatten dauernd neu gerechnet werden */
    wahr.copy(tag ? sonneV : mondV); if (wahr.y < .2588) { const k = Math.sqrt((1 - .067) / (wahr.x * wahr.x + wahr.z * wahr.z)); wahr.set(wahr.x * k, .2588, wahr.z * k); }
    W.uSonne.value.copy(wahr); if (bild === 1 || wahr.dot(richtung) < .99975) richtung.copy(wahr);

    /* Nebel */
    nebel.near = .03 * ne * ne + .012 * ne + .007 * re; nebel.far = .009 * ne * ne * (z.nebel > .3 ? 1 : .6) + .0035 * re * re + .0012 * dicht * sm(.8, 1, z.wolken || 0); if (nebel.near + nebel.far < 1e-5) nebel.near = nebel.far = 0;
    nebel.color.copy(W.uUnten.value).lerp(W.uOben.value, .3 + .25 * dicht).lerp(tmp.setRGB(1, .97, .92).multiplyScalar(lum(W.uUnten.value)), .35 * tages); if (bk > .002) nebel.color.addScalar(bk * .07);
    uH.cN.value.copy(nebel.color); uH.uNe.value = clamp(ne * ne * .95 + ne * .1 + .3 * re, 0, .97);
    uN.cN.value.copy(nebel.color).lerp(W.uUnten.value, .5).multiplyScalar(1.14); uN.uD.value = sm(.06, .7, ne) * (1 - .6 * wi);

    /* Wind: Zeit aufintegrieren, damit nichts springt */
    W.uWind.value = 1 + 1.55 * wi; W.windPlus += dt * 1.15 * wi;
    uH.uZug.value += dt * (.0022 + .011 * wi); uH.uWo.value = dicht;
    uH.wH.value.copy(W.uUnten.value).multiplyScalar(.98 - .3 * dunkel); uH.wD.value.copy(W.uOben.value).multiplyScalar(.66 - .2 * dunkel);
    for (const c of wolken) { c.position.x += dt * (.7 + 5.5 * wi); if (c.position.x > 210) c.position.x = -210; c.scale.setScalar(c.userData.g * (1 + .4 * dicht)); }
    wm.color.setScalar(1 - .42 * dicht); wm.emissive.set(col.cloud).multiply(W.uLicht.value).multiplyScalar(1 - .35 * dicht);

    /* Nässe: zieht schnell ein, trocknet langsam */
    if (nass < 0) nass = re > .1 ? 1 : 0; nass += ((re > .05 ? Math.min(1, .45 + re) : 0) - nass) * (1 - Math.exp(-dt / (re > .05 ? 9 : 40))); if (nass < .002) nass = 0;
    W.uNass.value = nass; W.uRegen.value = re;

    /* Regen und Spritzer */
    wind3.set(.9 * 7.5 * wi + .5, -11.5, .43 * 7.5 * wi); uR.uV.value.copy(wind3).normalize();
    const o = uR.uO.value; o.addScaledVector(wind3, dt); o.x %= 96; o.y %= 64; o.z %= 96; // 4 Kästen, glatt für alle Tempostufen
    uR.cR.value.setRGB(.78, .85, .86).multiply(tmp.copy(W.uLicht.value).lerp(F1, .16)); regen.geometry.instanceCount = Math.round(NR * [.35, .75, 1][q]);
    const e = camera.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14]; blick = Math.atan2(-e[8], -e[10]);
    if (re > .03) {
      const T = time.value, n = Math.round(NP * re * [.3, .65, 1][q]); let neu = false;
      for (let i = 0; i < n; i++) if (T - spT[i] > .36) { // meist vor der Kamera
        const a = blick + (Math.random() - .5) * 2.4, r = 1.5 + 12 * Math.random() ** .8, x = cx + Math.sin(a) * r, y = cz + Math.cos(a) * r; spT[i] = T - Math.random() * .2; neu = true;
        if (Math.abs(x) > 108 || Math.abs(y) > 108 || unterDach(x, y)) { spP[i * 4 + 3] = -99; continue; }
        const g = ground(x, y); if (g < map.level(x, y) && map.water(x, y) < 0 || Math.abs(g - cy) > 9) { spP[i * 4 + 3] = -99; continue; }
        spP.set([x, g + .01, y, T + Math.random() * .06], i * 4);
      }
      if (neu) spritzer.geometry.attributes.iA.needsUpdate = true;
    }

    /* Laternen: nächste Lampe bekommt das eine echte Licht, beim Wechsel wird kurz abgeblendet */
    const la = W.uLampe.value; let best = null, bd = 1e9, k = 0; bl3.set(cx, cy, cz);
    for (const L of W.lampen) {
      const an = L.ort(lp), d = lp.distanceTo(bl3) - (L === wahl ? 3 : 0); if (an && k < NL) haP.set([lp.x, lp.y, lp.z, L.schein * (1 + .5 * ne + .25 * re)], k++ * 4); if (an && d < bd) { bd = d; best = L; }
    }
    for (; k < NL; k++) haP[k * 4 + 3] = 0; hof.geometry.attributes.iA.needsUpdate = true;
    if (best !== wahl) { wahlK -= dt * 3; if (wahlK <= 0 || !la) { wahl = best; wahlK = 0; if (wahl) { lampe.color.set(wahl.farbe); lampe.distance = wahl.weite; } } } else wahlK = Math.min(1, wahlK + dt * 3);
    if (wahl && wahl.ort(wp)) lampe.position.copy(wp); lampe.intensity = wahl ? wahl.staerke * la * wahlK * (1 + .04 * Math.sin(time.value * 7.3)) : 0;

    /* Sterne, Sternschnuppe, Glühwürmchen, Blitzband */
    uSt.uS.value = nacht * (1 - dicht) * (1 - .75 * ne);
    if (uSt.uF.value >= 0) { uSt.uF.value += dt / 1.1; if (uSt.uF.value > 1) uSt.uF.value = -1; } else if (uSt.uS.value > .6 && (schnuppe -= dt) <= 0) schnuppeLos();
    uK.uA.value = sm(20.2, 21.3, h) + sm(4.6, 3.6, h); uK.uA.value *= (1 - sm(.02, .15, re)) * (1 - sm(.4, .8, wi)) * (1 - sm(.1, .5, nass));
    uB.uA.value = bT < .9 ? Math.min(1, blitzkurve(bT) * 1.5) * (.6 + .4 * bS) * (1 - .5 * ne) : 0; uH.uBl.value.w = bk * (.55 + .45 * tages);
    if (bild > 3) { regen.visible = re > .005; spritzer.visible = re > .03; schwaden.visible = uN.uD.value > .01 && !innen; sterne.visible = uSt.uS.value > .01; hof.visible = la > .01; kaefer.visible = uK.uA.value > .01; blitzband.visible = uB.uA.value > .01; }
  }
  const F1 = F('#ffffff');
  function schnuppeLos() { // zieht flach über den Wipfeln, seitlich vom Blick, damit die Figur sie nicht verdeckt
    schnuppe = 18 + Math.random() * 45; const s = Math.random() < .5 ? -1 : 1, a = blick - s * (.12 + Math.random() * .4), y = .56 + Math.random() * .22;
    uSt.uP.value.set(Math.sin(a), y, Math.cos(a)).normalize(); uSt.uQ.value.set(Math.cos(a) * s, -.2, -Math.sin(a) * s); uSt.uF.value = 0;
  }

  function setQualitaet(n) { q = clamp(n | 0, 0, 2); schwaden.geometry.instanceCount = Math.round(schwaden.userData.n * [.35, .7, 1][q]); }
  setQualitaet(1);
  return {
    group, sonne, hemi, richtung, nichtSpiegeln, blitz, update, setQualitaet, schnuppe: schnuppeLos, nass(v) { nass = v; }, get licht() { return tages; },
    dispose() { group.removeFromParent(); group.traverse(o => { if (o.isMesh) { if (o.geometry !== quad) o.geometry.dispose(); o.material.dispose(); } }); tN.value.dispose(); quad.dispose(); if (scene.fog === nebel) scene.fog = null; }
  };
};
