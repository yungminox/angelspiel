/* feuer.js - gemalte Flammen und Lagerfeuerplatz. Klassisches Script.
 *
 * makeFire({THREE, C, scale=1, light=true, smoke=false, sparks=true}) -> {group, light, update(dt, camera), setLit(bool)}
 *   Wiederverwendbare Flamme. Ursprung = Boden der Glut. Bei scale 1: Glutbett 0.4 m Radius, Flammen etwa 1.2 m hoch.
 *   Bewegung läuft über C.time.value (erhöht die Hauptschleife); update macht nur Flackern und An/Aus.
 *
 * buildCampfire({THREE, C, map, x, z, rot}) -> {group, colliders:[{x,z,r}], seats:[{x,y,z,rot}], fire, pos, update(dt, camera)}
 *   colliders, seats und pos in Weltkoordinaten. seats: Hüftpunkt (SEAT_HIP über der Sitzfläche), +z schaut zum Feuer.
 *   Gras im Umkreis von etwa 2.9 m um pos sollte die Wiese aussparen. */
(function () {
  'use strict';
  const TAU = Math.PI * 2, SEAT_HIP = .1;

  window.makeFire = function (options) {
    const { THREE, C, scale = 1, light = true, smoke = false, sparks = true } = options;
    const group = new THREE.Group(); group.name = 'fire'; group.scale.setScalar(scale);
    const rnd = C.random(77123), rr = (a, b) => a + (b - a) * rnd();
    const uLit = { value: 1 }, uFl = { value: 1 }, uT = C.time, W = C.welt;
    const col = c => ({ value: new THREE.Color(c) });
    const cols = { c0: col('#a92c14'), c1: col('#e2501b'), c2: col('#f98a24'), c3: col('#ffc83e'), c4: col('#fff3bd') };
    const END = `
      #include <tonemapping_fragment>
      #include <colorspace_fragment>`;
    const BB = `vec3 wc=(modelMatrix*vec4(P,1.)).xyz;float ws=length(modelMatrix[1].xyz);`;
    const quads = (n, sets) => {
      const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2);
      g.index = q.index; g.setAttribute('position', q.attributes.position);
      sets.forEach((a, i) => g.setAttribute('i' + 'AB'[i], new THREE.InstancedBufferAttribute(new Float32Array(a), 4)));
      g.instanceCount = n; return g;
    };
    const add = (g, m, order) => {
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order || 0; group.add(o); return o;
    };

    /* ---------- Glut: Kohlebrocken mit glimmenden Rissen ---------- */
    const coals = [];
    for (let i = 0; i < 30; i++) {
      const a = i * 2.4, r = Math.sqrt(i / 30) * .4, s = rr(.045, .085);
      coals.push(C.prep(new THREE.IcosahedronGeometry(s, 1), '#ffffff',
        C.mat4(Math.cos(a) * r, .075 + (.4 - r) * .13, Math.sin(a) * r, rr(0, 3), rr(0, 3), 0, 1.25, .75, 1)));
    }
    add(C.merge(coals), new THREE.ShaderMaterial({
      uniforms: { uT, uLit, ...cols },
      vertexShader: `varying vec3 p,n;void main(){p=position;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform float uT,uLit;uniform vec3 c0,c1,c2,c3;varying vec3 p,n;${C.NOISE}
       void main(){float a=ns(p.xz*19.+p.y*23.),b=ns(p.zx*8.+vec2(uT*.35,-uT*.22)),h=.2+a*.55+b*.75-n.y*.16-length(p.xz)*.35+(uLit-1.)*.5;
        vec3 c=mix(vec3(.03,.014,.008),vec3(.12,.07,.045),smoothstep(.45,.6,a)*step(.2,n.y));
        c=mix(c,c0,smoothstep(.3,.34,h));c=mix(c,c1,smoothstep(.42,.46,h));c=mix(c,c2,smoothstep(.56,.6,h));c=mix(c,c3,smoothstep(.74,.78,h));
        gl_FragColor=vec4(c,1.);${END}
       }`
    }));

    /* ---------- Flammen: Karten, die sich um y zur Kamera drehen. Jede malt fünf Zungen.
     * Eine Zunge wächst, schnürt sich ein, und die Spitze löst sich als Tropfen ab.
     * Deckend gezeichnet (alphaToCoverage), daher braucht nichts sortiert zu werden. ---------- */
    const iA = [], iB = [], card = (x, z, w, h, s) => { iA.push(x, .03, z, s); iB.push(w, h, 0, 0); };
    card(0, 0, .8, 1.12, 1.7);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .6; card(Math.cos(a) * .3, Math.sin(a) * .3, rr(.36, .46), rr(.4, .6), 4.3 + i * 5.1); }
    const flame = add(quads(6, [iA, iB]), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, alphaToCoverage: true, uniforms: { uT, uLit, ...cols },
      vertexShader: `attribute vec4 iA,iB;uniform float uLit;varying vec2 q;varying float sd;
       void main(){vec3 P=iA.xyz;${BB}
        vec3 v=cameraPosition-wc;vec2 d=v.xz/max(length(v.xz),1e-4);float e=clamp(v.y/length(v),0.,.92);
        vec3 rt=vec3(d.y,0.,-d.x),up=normalize(vec3(0.,1.,0.)-vec3(d.x,0.,d.y)*e*.8);
        q=vec2(position.x*1.25,position.y*1.1+1.);sd=iA.w;
        wc+=vec3(d.x,0.,d.y)*.1*ws;vec3 w=wc+(rt*q.x*iB.x+up*q.y*iB.y)*ws;gl_Position=uLit<.02?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `uniform float uT,uLit;uniform vec3 c0,c1,c2,c3,c4;varying vec2 q;varying float sd;${C.NOISE}
       float h1(float n){return fract(sin(n*12.9898)*43758.547);}
       float smx(float a,float b){float h=max(.07-abs(a-b),0.)/.07;return max(a,b)+h*h*.0175;}
       float P(float s){return s>1.?-.12:pow(max(1.-s,0.),.85)*(.78+1.15*s);}
       void main(){
        vec2 p=q;float T=uT;
        // Pinselkante: feines, mit der Flamme steigendes Rauschen verzieht die Form
        p.x+=(ns(vec2(p.x*3.5+sd,p.y*3.2-T*2.6))-.5)*.15*smoothstep(0.,.5,p.y)+(ns(vec2(p.x*13.+sd,p.y*8.-T*4.))-.5)*.035;
        p.x-=(sin(T*.7+sd)*.07+.03)*p.y*p.y;
        vec4 f=vec4(-1.);
        for(int i=0;i<5;i++){
         float fi=float(i),r=h1(fi*3.7+sd),e=abs(fi-2.)*.5,raw=T*(.62+.4*r)+r*9.,t=fract(raw),cy=h1(floor(raw)*1.7+fi+sd);
         float bx=(fi-2.)*.235+(r-.5)*.1,w=mix(.27,.155,e),h0=mix(.96,.58,e)*(.85+.3*r)*uLit;
         float tip=h0+(.3+.55*cy)*mix(1.,.72,e)*(1.-(1.-t)*(1.-t))*uLit;
         float k=smoothstep(.3,.58,t),nl=mix(.7*h0,h0,t),nh=max(nl+(tip-nl)*(.06+.8*smoothstep(.45,1.,t)),tip-.5+.36*smoothstep(.4,.9,t)),ref=mix(tip,h0,smoothstep(.5,1.,t)),k2=k*(1.-smoothstep(.82,1.,t));
         float cx=bx*(1.-.42*p.y)+(.045+.13*p.y)*p.y*sin(p.y*4.2-T*(4.6+r*1.6)+r*30.);
         float ax=abs(p.x-cx);
         // vier Farbschichten: jede innere ist schmaler, kürzer und sitzt tiefer
         vec4 yy=p.y*vec4(1.,1.2,1.62,2.7),W;
         W=vec4(P(yy.x/ref),P(yy.y/ref),P(yy.z/ref),P(yy.w/ref));
         vec4 cut=mix(vec4(1.),smoothstep(vec4(0.),vec4(.32*h0),nl-yy),k2);
         W=W*cut-(1.-cut)*.12;
         vec4 g=W*w*vec4(1.,.76,.5,.32)-ax;
         float u=(p.y-nh)/max(tip-nh,.02);
         float dr=u>0.&&u<1.?u*(1.-u)*(1.45-.6*u)*3.4*w*.5*k*(1.-.45*t):-.1;
         g.xy=max(g.xy,vec2(dr,dr*.62-.008)-ax);if(t<.75)g.z=max(g.z,dr*.3-.012-ax);
         f=vec4(smx(f.x,g.x),smx(f.y,g.y),smx(f.z,g.z),smx(f.w,g.w));
        }
        float bot=p.y+.02-p.x*p.x*.35;f=min(f,vec4(bot,bot-.03,bot-.07,bot-.12));
        // trockene Pinselstriche entlang der Zunge
        float br=ns(vec2(p.x*17.+sin(p.y*4.-T*4.)*.8+sd,p.y*2.6-T*2.2)),b2=ns(vec2(p.x*38.,p.y*5.-T*3.));
        f+=vec4(.0,.022,.03,.026)*(br-.5)+vec4(.006,.012,.014,.01)*(b2-.5);
        vec4 aa=fwidth(f)*.8+1e-4,s=smoothstep(-aa,aa,f);
        float a=s.x;if(a<.04)discard;
        vec3 c=mix(c0,c1,smoothstep(.006,.02+aa.x,f.x+(br-.5)*.012));c=mix(c,c0,.35*step(.68,br)*(1.-s.y));
        vec3 o=mix(c2,c1,.4*smoothstep(.6,.66,br));o=mix(o,c3,.35*smoothstep(.62,.68,b2));
        c=mix(c,o,s.y);
        c=mix(c,mix(c3,c2,.45*smoothstep(.64,.7,br)),s.z);
        c=mix(c,mix(c4,c3,.3*smoothstep(.62,.7,br)),s.w);
        gl_FragColor=vec4(c,1.);${END}
        gl_FragColor.a=a;}`
    }), 1);
    flame.name = 'flames';

    const pre = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

    /* ---------- Warmer Schein ---------- */
    add(quads(1, [[0, .5, 0, 0]]), new THREE.ShaderMaterial({
      ...pre, uniforms: { uLit, uFl, uLampe: W.uLampe, c2: cols.c2 },
      vertexShader: `attribute vec4 iA;uniform float uLampe;varying vec2 c;void main(){vec3 P=iA.xyz;${BB}c=position.xy;
       vec4 m=viewMatrix*vec4(wc,1.);m.xy+=c*(1.5+uLampe)*ws;m.z+=.3*ws;gl_Position=projectionMatrix*m;}`,
      fragmentShader: `uniform float uLit,uFl,uLampe;uniform vec3 c2;varying vec2 c;void main(){float a=max(1.-length(c),0.);a=a*a*(.2+.14*uFl)*(1.+.5*uLampe)*uLit;
       gl_FragColor=vec4(c2*a,a*.25);}`
    }), 7).name = 'fireGlow';

    /* ---------- Funken auf geschwungenen Bahnen ---------- */
    if (sparks) {
      const a = [], b = [], n = 30;
      for (let i = 0; i < n; i++) { a.push(rr(-.2, .2), rr(.25, .7), rr(-.2, .2), rnd()); b.push(rr(.32, .62), rr(1.2, 2.5), rr(.1, .42), rr(.009, .019)); }
      add(quads(n, [a, b]), new THREE.ShaderMaterial({
        ...pre, uniforms: { uT, uLit, ...cols },
        vertexShader: `attribute vec4 iA,iB;uniform float uT,uLit;varying vec2 c;varying float k;
         vec3 path(float t,float r){float a=r*40.+t*(3.+r*5.);return iA.xyz+vec3(cos(a)*iB.z*t+t*t*.25,iB.y*(t*1.25-.25*t*t),sin(a)*iB.z*t);}
         void main(){float raw=uT*iB.x+iA.w*11.,t=fract(raw),r=fract(sin(floor(raw)*7.3+iA.w*91.)*437.5);
          vec4 A=viewMatrix*modelMatrix*vec4(path(t,r),1.),B=viewMatrix*modelMatrix*vec4(path(t+.035,r),1.);
          vec2 d=B.xy-A.xy;float l=length(d);d=l>1e-5?d/l:vec2(0.,1.);float ws=length(modelMatrix[1].xyz);
          float s=iB.w*ws*(1.-t*.55)*(.75+.25*sin(uT*17.+r*50.))*(1.+smoothstep(6.,25.,-A.z)*1.2);
          c=position.xy;k=t;vec2 o=d*c.y*(s*1.3+min(l*.6,.05*ws))+vec2(d.y,-d.x)*c.x*s;A.xy+=o;
          gl_Position=step(r*.9,uLit-.1)<.5||t>.96?vec4(2.,2.,2.,1.):projectionMatrix*A;}`,
        fragmentShader: `uniform vec3 c1,c2,c3,c4;varying vec2 c;varying float k;void main(){float d=abs(c.x)+c.y*c.y,w=fwidth(d);float a=1.-smoothstep(1.-w,1.,d);if(a<.02)discard;
          vec3 h=mix(mix(c4,c3,smoothstep(.1,.4,k)),mix(c2,c1,smoothstep(.6,.95,k)),smoothstep(.4,.7,k));
          gl_FragColor=vec4(mix(mix(c1,c2,.5),h,smoothstep(.95,.6,d)),1.);${END}
          gl_FragColor=vec4(gl_FragColor.rgb*a,a*.85);}`
      }), 8).name = 'fireSparks';
    }

    /* ---------- Gemalter Rauch ---------- */
    if (smoke) {
      const a = [], b = [], n = 10;
      for (let i = 0; i < n; i++) { a.push(rr(-.1, .1), 1.05, rr(-.1, .1), i / n + rr(0, .03)); b.push(rr(.12, .3), rr(2.6, 3.4), rr(-.1, .1), rr(.4, .62)); }
      add(quads(n, [a, b]), new THREE.ShaderMaterial({
        ...pre, uniforms: { uT, uLit, uWi: W.uWind, cA: W.farbe('#8d837a'), cB: W.farbe('#e9d8bd') },
        vertexShader: `attribute vec4 iA,iB;uniform float uT,uLit,uWi;varying vec2 c;varying vec2 k;
         void main(){float t=fract(uT*.16+iA.w);vec3 P=iA.xyz+vec3(iB.x*3.*t*t+sin(uT*.7+iA.w*20.+t*5.)*.16*t,iB.y*t,iB.z*2.*t);${BB}wc.xz+=vec2(.9,.43)*(uWi-1.)*(t+t*t)*.9*ws;
          vec4 m=viewMatrix*vec4(wc,1.);c=position.xy;k=vec2(t,iA.w);m.xy+=c*mix(.13,iB.w,sqrt(t))*ws;
          gl_Position=uLit<.02?vec4(2.,2.,2.,1.):projectionMatrix*m;}`,
        fragmentShader: `uniform float uT,uLit;uniform vec3 cA,cB;varying vec2 c;varying vec2 k;${C.NOISE}
         void main(){float n=ns(c*2.4+k.y*50.+vec2(0.,-uT*.25)),m=ns(c*5.5+k.y*90.),d=length(c)+(n-.5)*.55+(m-.5)*.2;
          float a=smoothstep(.72,.6,d+k.x*.25)*smoothstep(0.,.18,k.x)*smoothstep(1.,.45,k.x)*.34*uLit;if(a<.004)discard;
          float l=dot(c,vec2(.55,.75))+(n-.5)*.9;gl_FragColor=vec4(mix(cA,cB,smoothstep(-.12,.02,l)*.55+smoothstep(.3,.4,l)*.45),1.);${END}
          gl_FragColor=vec4(gl_FragColor.rgb*a,a);}`
      }), 6).name = 'fireSmoke';
    }

    let lamp = null;
    if (light) { lamp = new THREE.PointLight('#ff9340', 0, 7.5 * scale, 1.6); lamp.position.set(0, .95, 0); group.add(lamp); }
    const wave = t => .5 + .22 * Math.sin(t * 9.1) + .16 * Math.sin(t * 14.7 + 1.3) + .12 * Math.sin(t * 23.9 + Math.sin(t * 3.1) * 2);
    let target = 1;
    function update(dt) {
      const d = target - uLit.value; uLit.value = Math.abs(d) < .004 ? target : uLit.value + d * Math.min(1, dt * 3.5);
      const w = uFl.value = wave(uT.value);
      if (lamp) {
        // nachts reicht der Schein weiter
        const n = W.uLampe.value; lamp.distance = 7.5 * scale * (1 + .7 * n);
        lamp.intensity = 3.2 * scale * scale * (.76 + .4 * w) * (uLit.value * .95 + .05) * (1 + 1.3 * n);
        lamp.position.set(Math.sin(uT.value * 7.3) * .05, .95 + w * .1, Math.cos(uT.value * 6.1) * .05);
      }
    }
    update(0);
    return { group, light: lamp, update, setLit(on) { target = on ? 1 : 0; } };
  };

  window.buildCampfire = function (options) {
    const { THREE, C, map, x: X, z: Z, rot = 0 } = options;
    const S = C.S, group = new THREE.Group(), rnd = C.random(50321), rr = (a, b) => a + (b - a) * rnd();
    const m4 = C.mat4, Q = Math.PI / 2, sn = Math.sin(rot), cs = Math.cos(rot), Y = map.height(X, Z);
    group.name = 'campfire'; group.position.set(X, Y, Z); group.rotation.y = rot;
    const wx = (x, z) => X + x * cs + z * sn, wz = (x, z) => Z - x * sn + z * cs;
    const gy = (x, z) => map.height(wx(x, z), wz(x, z)) - Y; // Bodenhöhe relativ zur Gruppe
    const colliders = [], seats = [], hit = (x, z, r) => colliders.push({ x: wx(x, z), z: wz(x, z), r });
    const parts = { wood: [], end: [], stone: [], plain: [], char: [], cloth: [] };

    /* ---------- Gemalte Hilfstexturen ---------- */
    const canvasTex = (n, fn) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = n; fn(cv.getContext('2d'), n);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
    };
    const endTex = canvasTex(256, (g, n) => { // Hirnholz mit Jahresringen
      g.fillStyle = '#d9a86c'; g.fillRect(0, 0, n, n); g.translate(n / 2, n / 2);
      for (let i = 0; i < 90; i++) { const a = rnd() * TAU, r = rnd() * 120; g.globalAlpha = .3; g.strokeStyle = ['#efc98c', '#c48d52', '#e3b678'][i % 3]; g.lineWidth = rr(3, 9); g.beginPath(); g.arc(0, 0, r, a, a + rr(.3, 1)); g.stroke(); }
      for (let r = 12; r < 118; r += rr(9, 15)) {
        g.globalAlpha = .6; g.strokeStyle = '#8f5b33'; g.lineWidth = rr(1.5, 3.6); g.beginPath();
        const p = rnd() * 6; for (let a = 0; a <= 6.4; a += .15) { const q = r + Math.sin(a * 3 + p) * 1.8 + Math.sin(a * 5 + r) * 1.3; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.stroke();
      }
      g.globalAlpha = .75; g.fillStyle = '#7a4a2b';
      for (const [a, l] of [[.4, 100], [2.6, 66], [4.4, 80]]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(4, -2); g.lineTo(l, 0); g.lineTo(4, 3); g.fill(); g.restore(); }
      g.globalAlpha = 1; g.strokeStyle = '#6b4329'; g.lineWidth = 12; g.beginPath(); g.arc(0, 0, 122, 0, TAU); g.stroke();
    });
    const clothTex = canvasTex(256, (g, n) => { // karierte Wolldecke
      g.fillStyle = '#b4483a'; g.fillRect(0, 0, n, n);
      const band = (v, w, c, a) => { g.globalAlpha = a; g.fillStyle = c; g.fillRect(v, 0, w, n); g.fillRect(0, v, n, w); };
      band(20, 54, '#7d2f33', .5); band(148, 54, '#7d2f33', .5); band(42, 9, '#f2dcae', .85); band(170, 9, '#f2dcae', .85); band(98, 16, '#dfa443', .7); band(226, 16, '#dfa443', .7);
      for (let i = 0; i < 1500; i++) { g.globalAlpha = .13; g.fillStyle = i % 2 ? '#fff0cc' : '#4e1f22'; const v = i % 3; g.fillRect(rnd() * n, rnd() * n, v ? 7 : 2, v ? 2 : 7); }
      g.globalAlpha = 1;
    });

    /* ---------- Formen ---------- */
    const wob = (x, y, z, s) => Math.sin(x * 2.1 + s) * Math.cos(z * 2.4 - s * 1.7) * .5 + Math.sin(y * 2.7 + x * 1.3 + s * 2.3) * .3 + Math.sin(z * 4.3 + y * 3.1 + s) * .2;
    // verformt weich und mittelt danach die Normalen über gleiche Punkte, damit nichts facettiert aussieht
    function shape(g, amp = 0, freq = 1, seed = 0, smooth = true) {
      g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position;
      if (amp) for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        p.setXYZ(i, x + wob(y * freq, z * freq, x * freq, seed) * amp, y + wob(z * freq, x * freq, y * freq, seed + 3) * amp, z + wob(x * freq, y * freq, z * freq, seed + 7) * amp);
      }
      g.computeVertexNormals();
      if (smooth) {
        const N = g.attributes.normal, sum = new Map(), key = i => [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 2000)).join();
        for (let i = 0; i < p.count; i++) { const k = key(i), v = sum.get(k) || [0, 0, 0]; v[0] += N.getX(i); v[1] += N.getY(i); v[2] += N.getZ(i); sum.set(k, v); }
        for (let i = 0; i < p.count; i++) { const v = sum.get(key(i)), l = Math.hypot(v[0], v[1], v[2]) || 1; N.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); }
      }
      return g;
    }
    // Textur je Dreieck auf die passende Ebene legen
    function boxUV(g, k) {
      const p = g.attributes.position, u = new Float32Array(p.count * 2), a = C.V(0, 0, 0), b = C.V(0, 0, 0), c = C.V(0, 0, 0);
      for (let i = 0; i < p.count; i += 3) {
        a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c);
        const n = [Math.abs(b.x), Math.abs(b.y), Math.abs(b.z)], ax = n.indexOf(Math.max(...n)), q = ax === 0 ? [2, 1] : ax === 1 ? [0, 2] : [0, 1];
        for (let j = i; j < i + 3; j++) { u[j * 2] = p.getComponent(j, q[0]) * k; u[j * 2 + 1] = p.getComponent(j, q[1]) * k; }
      }
      g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g;
    }
    // tint(x,y,z in Gruppenkoordinaten) -> Helligkeit
    function put(kind, g, m, c = '#ffffff', tint = null) {
      g = C.prep(g, c, m);
      if (tint) { const p = g.attributes.position, a = g.attributes.color; for (let i = 0; i < p.count; i++) { const t = tint(p.getX(i), p.getY(i), p.getZ(i)); a.setXYZ(i, a.getX(i) * t, a.getY(i) * t, a.getZ(i) * t); } }
      parts[kind].push(g); return g;
    }
    // Stamm entlang y mit Rinde und Hirnholz an beiden Enden
    function log(r0, r1, len, m, { c = '#ffffff', kind = 'wood', end = '#ffffff', amp = .1, seed = 0, seg = 10 } = {}) {
      const g = new THREE.CylinderGeometry(r1, r0, len, seg, 4, true), u = g.attributes.uv, a = r0 * amp, f = 1 / Math.max(r0 * 2.2, .1);
      for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) * len * .55 + seed * .37, u.getX(i) * r0 * 3.4 + seed * .21);
      put(kind, shape(g, a, f, seed), m, c);
      for (const s of [-1, 1]) {
        const e = new THREE.CircleGeometry(s > 0 ? r1 : r0, seg, 0, TAU); e.rotateX(-s * Q).rotateY(s > 0 ? Q : -Q).translate(0, s * len / 2, 0);
        const w = shape(e, a, f, seed); put(kind === 'char' ? 'char' : 'end', w, m, end);
      }
    }
    const V = C.V;
    // Matrix, die die y-Achse von a nach b legt
    const span = (a, b) => { const d = b.clone().sub(a), l = d.length(); return [l, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.divideScalar(l)), V(1, 1, 1))]; };
    const stick = (a, b, r0, r1, o) => { const [l, m] = span(a, b); log(r0, r1, l, m, o); };

    /* ---------- Steinring mit Ruß ---------- */
    const N = 13; let ang = 0;
    const soot = (x, y, z) => { const r = Math.hypot(x, z); return Math.max(.2, Math.min(1, (r - .5) / .3 + .12 - Math.max(0, y - .14) * .5)); };
    for (let i = 0; i < N; i++) {
      ang = (i + rr(-.16, .16)) / N * TAU; const big = rr(.135, .2), R = .74 + rr(-.03, .04), x = Math.cos(ang) * R, z = Math.sin(ang) * R;
      const g = boxUV(shape(new THREE.IcosahedronGeometry(1, 3), .34, 1.1, i * 2.7), .32);
      put('stone', g, m4(x, gy(x, z) + big * .45, z, rr(-.2, .2), -ang + rr(-.3, .3), rr(-.2, .2), big * .92, big * rr(.72, 1), big * rr(1.05, 1.3)),
        ['#ffffff', '#efe2d2', '#d9d3cf', '#fff0da'][i % 4], soot);
    }
    hit(0, 0, .9);

    /* ---------- Aschebett ---------- */
    put('plain', shape(new THREE.SphereGeometry(1, 22, 10, 0, TAU, 0, Q), .07, 4, 2), m4(0, gy(0, 0) - .01, 0, 0, 0, 0, .64, .085, .64), '#b3a596',
      (x, y, z) => .62 + .5 * Math.max(0, Math.sin(x * 17 + z * 9) * Math.sin(z * 21 - x * 6)) - Math.max(0, Math.hypot(x, z) - .45) * 1.6);

    /* ---------- Verkohlte Scheite: Kreuzlage unten, darüber ein Zelt ---------- */
    const cy = gy(0, 0), char = i => ({ kind: 'char', c: '#ffffff', end: '#ffffff', amp: .22, seed: i * 1.9 + 1, seg: 9 });
    stick(V(-.5, cy + .13, -.16), V(.47, cy + .12, .1), .085, .075, char(0));
    stick(V(-.2, cy + .14, .46), V(.16, cy + .2, -.48), .08, .07, char(1));
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * TAU + .35 + rr(-.16, .16), R = rr(.42, .5), over = rr(.05, .12), h = rr(.46, .58);
      stick(V(Math.cos(a) * R, cy + .06, Math.sin(a) * R), V(-Math.cos(a + .5) * over, cy + h, -Math.sin(a + .5) * over), rr(.056, .07), rr(.04, .05), char(i + 2));
    }

    /* ---------- Astgabeln mit Querstange, Topf ---------- */
    const barY = Math.max(gy(-1.12, 0), gy(1.12, 0)) + 1.52;
    for (const s of [-1, 1]) {
      const x = s * 1.12, b = gy(x, 0); hit(x, 0, .1);
      stick(V(x + s * .05, b - .1, .03), V(x, barY - .1, 0), .045, .036, { seed: s + 4, amp: .25, c: '#a9ad98', seg: 8 });
      for (const q of [-1, 1]) stick(V(x, barY - .14, 0), V(x + s * .02, barY + .13, q * .12), .032, .022, { seed: q + 8, c: '#a9ad98', seg: 7 });
    }
    stick(V(-1.34, barY - .02, .01), V(1.36, barY + .01, -.01), .032, .026, { seed: 11, amp: .3, c: '#a0a18c', seg: 8 });
    const px = .56, py = barY - .74, lathe = (pts, seg = 18) => shape(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg));
    const sootUp = y0 => (x, y) => .55 + .45 * Math.min(1, Math.max(0, (y - y0) / .16));
    put('plain', lathe([[.001, 0], [.1, .005], [.165, .05], [.19, .12], [.175, .2], [.16, .225], [.185, .245], [.182, .258], [.15, .245], [.145, .21]]), m4(px, py, 0), '#5c5553', sootUp(py));
    put('plain', shape(new THREE.CircleGeometry(.15, 16).rotateX(-Q)), m4(px, py + .215, 0), '#c9763a');
    for (const [a, r] of [[.5, .06], [2.4, .08], [4.3, .05], [5.4, .1]]) put('plain', shape(new THREE.IcosahedronGeometry(.026, 1)), m4(px + Math.cos(a) * r, py + .218, Math.sin(a) * r, 0, 0, 0, 1, .6, 1), a > 3 ? '#e8b45a' : '#8a9a52');
    put('plain', shape(new THREE.TorusGeometry(.175, .009, 6, 18, Math.PI)), m4(px, py + .235, 0, 0, 0, 0, 1, 1.25, 1), '#4a4140');
    put('plain', shape(new THREE.CylinderGeometry(.009, .009, .3, 6)), m4(px, barY - .14, 0), '#4a4140');
    put('plain', shape(new THREE.TorusGeometry(.04, .01, 6, 12)), m4(px, barY, 0, 0, Q, 0), '#4a4140');

    /* ---------- Sitzplätze: gespaltene Stämme, ein Stumpf, einer mit Decke ---------- */
    const inward = (x, z) => Math.atan2(-x, -z);
    function seat(x, z, top) { seats.push({ x: wx(x, z), y: Y + top + SEAT_HIP, z: wz(x, z), rot: inward(x, z) + rot }); }
    function bench(a, R, len, rad, seed, blanket, zwei) {
      const x = Math.cos(a) * R, z = Math.sin(a) * R, ry = inward(x, z), rx = Math.cos(ry), rz = -Math.sin(ry); // r = Längsrichtung
      const lo = [-1, 1].map(s => gy(x + rx * s * len * .32, z + rz * s * len * .32)), base = Math.max(...lo, gy(x, z)), top = base + .44;
      const M = m4(x, top, z, 0, ry, 0), mul = (...q) => M.clone().multiply(m4(...q));
      // halber Stamm, flache Seite oben
      const h = new THREE.CylinderGeometry(rad, rad * .95, len, 12, 5, true, Math.PI, Math.PI), u = h.attributes.uv;
      for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) * len * .5 + seed, u.getX(i) * rad * 2.4);
      h.rotateZ(Q); // Mantel zeigt nach unten
      put('wood', shape(h, rad * .07, 5, seed), M, '#a99c8c');
      const t = new THREE.BoxGeometry(len * .995, .03, rad * 1.93, 8, 1, 3), tu = t.attributes.uv, tp = t.attributes.position;
      for (let i = 0; i < tu.count; i++) tu.setXY(i, tp.getX(i) * .42 + seed, tp.getZ(i) * .5 + tp.getY(i));
      put('wood', shape(t, .012, 4, seed, false), mul(0, -.008, 0), '#f2f0d0');
      for (const s of [-1, 1]) {
        const e = new THREE.CircleGeometry(rad * (s > 0 ? .95 : 1), 12, Math.PI, Math.PI).rotateY(s * Q).translate(s * len / 2, 0, 0);
        put('end', shape(e, rad * .07, 5, seed), M);
      }
      [-1, 1].forEach((s, i) => { // Querhölzer als Füße
        const fx = x + rx * s * len * .32, fz = z + rz * s * len * .32, H = top - rad * .86 - lo[i] + .05;
        log(.115, .115, .5, m4(fx, lo[i] - .05 + H - .1, fz, 0, ry, 0).multiply(m4(0, 0, 0, Q, 0, 0, 1, 1, 1)), { seed: seed + s, c: '#9c8f82', seg: 9 });
        if (H > .24) put('stone', boxUV(shape(new THREE.IcosahedronGeometry(1, 2), .3, 1.2, seed + s), .3), m4(fx, lo[i], fz, 0, seed, 0, .17, Math.max(.08, H - .2), .2));
      });
      if (blanket) { // über die Sitzfläche gelegt, doppelt gefaltet, vorn und hinten hängend
        for (const [w, dx, lift, f, b] of [[.66, -.02, .014, .2, .12], [.6, .015, .042, .13, .05]]) {
          const prof = [], hw = rad * .98 + lift;
          for (let i = 0; i <= 4; i++) prof.push([hw + .012 + Math.sin(i) * .006, -f * (1 - i / 4)]);
          for (let i = 0; i <= 7; i++) prof.push([hw * (1 - i / 7 * 2) * .97, lift + Math.sin(i / 7 * Math.PI) * .006]);
          for (let i = 1; i <= 3; i++) prof.push([-hw - .012, -b * i / 3]);
          const nx = 10, pos = [], uv = [], idx = [], K = prof.length, D = .013;
          for (const side of [1, 0]) for (let j = 0; j < K; j++) for (let i = 0; i <= nx; i++) {
            const p0 = prof[Math.max(0, j - 1)], p1 = prof[Math.min(K - 1, j + 1)], tz = p1[0] - p0[0], ty = p1[1] - p0[1], l = Math.hypot(tz, ty) || 1;
            const wv = Math.sin(i * 1.3 + j * .35 + dx * 90) * .006, o = (side ? D : 0) + wv;
            pos.push(dx + (i / nx - .5) * w + Math.sin(j * .9) * .006, prof[j][1] - tz / l * o, prof[j][0] + ty / l * o); uv.push(i / nx * w * 2.4, j / K * 1.9);
          }
          const at = (s, j, i) => (s ? 0 : K * (nx + 1)) + j * (nx + 1) + i;
          const face = (a, b, c, d) => idx.push(a, b, c, b, d, c);
          for (let j = 0; j < K - 1; j++) for (let i = 0; i < nx; i++) { face(at(1, j, i), at(1, j, i + 1), at(1, j + 1, i), at(1, j + 1, i + 1)); face(at(0, j, i + 1), at(0, j, i), at(0, j + 1, i + 1), at(0, j + 1, i)); }
          for (let j = 0; j < K - 1; j++) { face(at(0, j, 0), at(1, j, 0), at(0, j + 1, 0), at(1, j + 1, 0)); face(at(1, j, nx), at(0, j, nx), at(1, j + 1, nx), at(0, j + 1, nx)); }
          for (let i = 0; i < nx; i++) { face(at(0, 0, i), at(0, 0, i + 1), at(1, 0, i), at(1, 0, i + 1)); face(at(1, K - 1, i), at(1, K - 1, i + 1), at(0, K - 1, i), at(0, K - 1, i + 1)); }
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
          put('cloth', shape(g), M);
        }
      }
      for (const s of [-.34, 0, .34]) hit(x + rx * s * len, z + rz * s * len, .25);
      for (const s of zwei ? [-.36, .36] : [0]) seat(x + rx * s, z + rz * s, top + (blanket ? .055 : .01)); // zwei: Platz für zwei nebeneinander
    }
    const deg = Math.PI / 180;
    bench(48 * deg, 2.1, 1.35, .24, 1.3, true);
    bench(134 * deg, 2.1, 1.45, .25, 5.2, false, true);
    bench(306 * deg, 2.1, 1.3, .235, 8.6, false);
    { // Baumstumpf mit Wurzelansätzen
      const a = 226 * deg, x = Math.cos(a) * 2, z = Math.sin(a) * 2, b = gy(x, z), H = .47;
      const g = new THREE.CylinderGeometry(.265, .36, H + .1, 18, 6, true), p = g.attributes.position, u = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const an = Math.atan2(p.getZ(i), p.getX(i)), lo = Math.max(0, .5 - (p.getY(i) / (H + .1) + .5)) * 2, k = 1 + lo * lo * (.12 + .3 * Math.pow(Math.max(0, Math.sin(an * 2.5 + .6)), 2)) + Math.sin(an * 7) * .012;
        p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); u.setXY(i, u.getY(i) * .4, u.getX(i) * 1);
      }
      put('wood', shape(g, .015, 4, 3), m4(x, b + H / 2 - .05, z), '#a3988a');
      put('end', shape(new THREE.CircleGeometry(.272, 20).rotateX(-Q), .015, 4, 3), m4(x, b + H, z, 0, 1, 0));
      hit(x, z, .34); seat(x, z, b + H);
    }

    /* ---------- Brennholz, Beil ---------- */
    {
      const x0 = 2.62, z0 = -.1, r = .088;
      for (let row = 0; row < 4; row++) for (let i = 0; i < 5 - row; i++) {
        const z = z0 + (i - (4 - row) / 2) * r * 2.04, y = gy(x0, z) + r + row * r * 1.76, k = rr(.92, 1.06);
        log(r * k, r * k * .95, rr(.74, .84), m4(x0 + rr(-.03, .03), y, z, 0, rr(-.04, .04), Q), { seed: row * 5 + i, amp: .2, seg: 9, c: ['#c2b7a2', '#a08c7a', '#b9b09c'][(row + i) % 3] });
      }
      for (const s of [-1, 1]) { const z = z0 + s * r * 6, g0 = gy(x0, z); stick(V(x0 + .1 * s, g0 - .1, z), V(x0 + .1 * s, g0 + .52, z + s * .04), .026, .02, { seed: 3 + s, seg: 7, c: '#a0a18c' }); }
      hit(x0, z0 - .25, .42); hit(x0, z0 + .25, .42);
      const hx = 1.72, hz = -.42, hb = gy(hx, hz); // Hackklotz
      log(.17, .155, .27, m4(hx, hb + .115, hz, 0, .7, 0), { seed: 21, c: '#a3988a', seg: 12 }); hit(hx, hz, .19);
      const ax = m4(hx + .02, hb + .3, hz, 0, .9, 0), sub = (...q) => ax.clone().multiply(m4(...q));
      const bl = new THREE.BoxGeometry(.036, .17, .1, 1, 2, 1), bp = bl.attributes.position; for (let i = 0; i < bp.count; i++) if (bp.getY(i) < -.05) { bp.setX(i, bp.getX(i) * .12); bp.setZ(i, bp.getZ(i) * 1.45); }
      put('plain', shape(bl, 0, 1, 0, false), sub(0, 0, 0), '#a7aaa6');
      const hd = shape(new THREE.CylinderGeometry(.015, .019, .44, 8), .012, 5, 1); put('plain', hd, sub(0, .1, .2, Q - .38, 0, 0), '#c4683a');
    }

    /* ---------- Teekessel auf einem flachen Stein ---------- */
    {
      const a = 96 * deg, x = Math.cos(a) * 1.13, z = Math.sin(a) * 1.13, b = gy(x, z), e = '#4d868a', K = m4(x, b + .1, z, 0, .5, 0, 1.15, 1.15, 1.15), sub = (...q) => K.clone().multiply(m4(...q));
      put('stone', boxUV(shape(new THREE.IcosahedronGeometry(1, 2), .22, 1.1, 5), .35), m4(x, b + .03, z, 0, .4, 0, .23, .075, .2));
      put('plain', lathe([[.001, 0], [.118, .003], [.13, .02], [.127, .07], [.098, .135], [.062, .165], [.06, .175]]), K, e, sootUp(b + .06));
      put('plain', lathe([[.066, .168], [.066, .178], [.03, .195], [.012, .2], [.011, .21], [.02, .22], [.016, .234], [.001, .238]], 14), K, '#3b6c72');
      const sp = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(.1, .055, 0), V(.155, .08, 0), V(.175, .13, 0), V(.205, .16, 0)]), 8, .019, 8); put('plain', shape(sp), K, e);
      put('plain', shape(new THREE.TorusGeometry(.105, .009, 6, 16, Math.PI)), sub(0, .13, 0, 0, 0, 0, 1, 1.35, 1), '#3f3a39');
      put('plain', shape(new THREE.CylinderGeometry(.016, .016, .085, 8)), sub(0, .272, 0, 0, 0, Q), '#a9653c');
      // Becher daneben
      const cx = Math.cos(a + .3) * 1.2, cz = Math.sin(a + .3) * 1.2, cb = gy(cx, cz) + .03;
      put('plain', lathe([[.001, 0], [.04, 0], [.044, .08], [.047, .082], [.038, .078], [.036, .06], [.001, .058]], 12), m4(cx, cb, cz), '#f0dfbd');
      put('plain', shape(new THREE.TorusGeometry(.024, .006, 5, 10)), m4(cx - .052, cb + .042, cz), '#f0dfbd');
    }

    /* ---------- Zusammenbauen ---------- */
    const charMat = lit => C.toon({ map: C.tex('wood') }, {
      key: 'char', uniforms: { uLit: lit }, vert: 'varying vec3 vC;', vertMain: 'vC=position;',
      frag: `uniform float uT,uLit;varying vec3 vC;${C.NOISE}`,
      mapFrag: `
       vec3 wd=texture2D(map,vMapUv).rgb;float cr=length(vC.xz),hot=smoothstep(.56,.12,cr)*uLit;
       vec2 cu=vMapUv*vec2(26.,17.);cu+=(ns(cu*.7)-.5)*1.3;vec2 ci=floor(cu+vec2(0.,.5*mod(floor(cu.x),2.))),cf=fract(cu+vec2(0.,.5*mod(floor(cu.x),2.)))-.5;
       float ed=.5-max(abs(cf.x),abs(cf.y)),pl=.5+.5*sin(uT*1.7+h2(ci)*6.+vC.y*5.);
       vec3 ch=mix(vec3(.016,.011,.01),vec3(.05,.036,.032),smoothstep(.12,.2,ed)*(.5+.5*h2(ci)));
       ch=mix(ch,vec3(.16,.135,.125),step(.72,h2(ci+3.))*smoothstep(.2,.3,ed)*hot);
       float bur=smoothstep(.6,.42,cr+(ns(vMapUv*14.)-.5)*.24);
       diffuseColor.rgb*=mix(wd*vec3(.42,.4,.38),ch,bur);
       float gl=smoothstep(.13,.07,ed)*step(.38,h2(ci+9.)+hot*.35)*hot*bur;
       totalEmissiveRadiance+=mix(vec3(.75,.07,.01),vec3(1.,.42,.06),smoothstep(.06,.02,ed)*(.35+.65*pl))*gl*(.7+.5*pl);`
    });
    const fire = window.makeFire({ THREE, C, scale: 1, light: true, smoke: true, sparks: true });
    fire.group.position.y = cy + .03; group.add(fire.group);
    const uLit = { value: 1 }, setLit = fire.setLit; let on = 1; fire.setLit = v => { on = v ? 1 : 0; setLit(v); };
    const mats = { wood: () => C.toon({ map: C.tex('wood') }), end: () => C.toon({ map: endTex }), stone: () => C.toon({ map: C.tex('rock') }), plain: () => C.toon({ side: THREE.DoubleSide }), cloth: () => C.toon({ map: clothTex }), char: () => charMat(uLit) };
    for (const k in parts) {
      const g = C.merge(parts[k]), m = new THREE.Mesh(g, mats[k]()); m.name = 'campfire_' + k; m.castShadow = m.receiveShadow = true; group.add(m);
      if (k !== 'end' && k !== 'char') group.add(new THREE.Mesh(g, C.outline(k === 'plain' ? .009 : .016)));
    }

    /* ---------- Festgetretene Erde: folgt dem Gelände, Rand unregelmäßig wie gemalt ---------- */
    {
      const RN = 22, SN = 56, RM = 3.25, pos = [], uv = [], idx = [];
      for (let i = 0; i <= RN; i++) for (let j = 0; j <= SN; j++) { const r = i / RN * RM, a = j / SN * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r; pos.push(x, gy(x, z) + .035, z); uv.push(wx(x, z), wz(x, z)); }
      for (let i = 0; i < RN; i++) for (let j = 0; j < SN; j++) { const a = i * (SN + 1) + j, b = a + SN + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const mat = C.toon({ vertexColors: false, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }, {
        key: 'erde', uniforms: { tP: { value: C.tex('path') }, cI: { value: new THREE.Color(S.colors.ink) } }, vert: 'varying vec2 vW2,vL;', vertMain: 'vW2=uv;vL=position.xz;',
        frag: `uniform sampler2D tP;uniform vec3 cI;varying vec2 vW2,vL;${C.NOISE}`,
        mapFrag: `
         float r=length(vL),n1=ns(vW2*.95),n2=ns(vW2*3.1),n3=ns(vW2*vec2(13.,8.)),e=2.72+(n1-.5)*.75+(n2-.5)*.42+(n3-.5)*.16-r;
         vec3 cp=texture2D(tP,vW2*.22).rgb;cp*=mix(1.,.9,smoothstep(.5,.56,ns(vW2*2.1+7.))*smoothstep(2.4,1.8,r));
         cp=mix(cp,cp*vec3(.4,.35,.34),smoothstep(1.32,.72,r+(n2-.5)*.4+(n3-.5)*.18));
         cp=mix(cp,cI,.3*smoothstep(.07,.03,e)*smoothstep(-.02,.02,e));
         diffuseColor.rgb=cp;diffuseColor.a=smoothstep(-.015,.03,e);if(diffuseColor.a<.01)discard;`
      });
      const m = new THREE.Mesh(g, mat); m.name = 'campfire_earth'; m.receiveShadow = true; m.renderOrder = -1; group.add(m);
    }

    function update(dt, camera) { uLit.value += (on - uLit.value) * Math.min(1, dt * .8); fire.update(dt, camera); }
    return { group, colliders, seats, fire, pos: new THREE.Vector3(X, Y, Z), update };
  };
})();
