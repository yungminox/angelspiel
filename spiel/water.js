/* water.js - Wasser, Spiegelung, Wasserfälle und Partikel. Klassisches Script, setzt window.buildWater.
 * buildWater({THREE, map, C, renderer, scene, sunDir}) ->
 *   group                      in die Szene hängen
 *   update(dt, camera)         einmal pro Bild VOR dem Hauptrendern
 *   setReflection(0|1|2)       aus / normal (512 px, jedes 2. Bild) / hoch (900 px, jedes Bild)
 *   splash(x, z, size)         Tropfen und Ringe
 *   chimney(x, y, z)           Rauchquelle (höchstens 4)
 *   hideInMirror(object3D)     Objekt nicht spiegeln (Gras, Kleinkram) und nicht in die Schaumkante rechnen
 *   refreshShore()             Schaumkante um Felsen und Pfosten neu messen, falls später welche dazukommen
 * C.time.value wird von der Hauptschleife erhöht, nicht hier. */
window.buildWater = function (options) {
  'use strict';
  const { THREE, map, C, renderer, scene, sunDir } = options;
  const S = C.S, W = C.welt, time = C.time, HALF = 110, N = 220;
  const rnd = C.random(90210), rr = (a, b) => a + (b - a) * rnd();
  const col = k => W.farbe(S.colors[k]); // feste Farben dunkeln mit dem Tageslicht mit
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const sstep = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  if (sunDir) W.uSonne.value.copy(sunDir).normalize();
  const group = new THREE.Group(); group.name = 'water';
  const falls = map.falls || [];
  const L0 = falls.reduce((m, f) => Math.min(m, f.bottom), falls.length ? 1e9 : 0), PLANE = L0 - .04;

  // Strömung, auch wenn die Karte (noch) keine liefert
  function flow(x, z) {
    const f = map.flow && map.flow(x, z);
    return f && isFinite(f[0]) && isFinite(f[1]) ? [f[0], f[1], clamp(f[2] === undefined ? .6 : f[2], 0, 3)] : [0, 1, .6];
  }

  /* ---------- Gemalte Hilfstexturen ---------- */
  function noiseTexture() {
    const n = 256, d = new Uint8Array(n * n * 4);
    const layer = (ch, octaves) => {
      const v = new Float32Array(n * n); let lo = 1e9, hi = -1e9;
      for (const [per, amp] of octaves) {
        const g = Float32Array.from({ length: per * per }, rnd), s = per / n;
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
          const X = x * s, Y = y * s, ix = X | 0, iy = Y | 0; let fx = X - ix, fy = Y - iy;
          fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
          const jx = (ix + 1) % per, jy = (iy + 1) % per;
          const a = g[iy * per + ix], b = g[iy * per + jx], c = g[jy * per + ix], e = g[jy * per + jx];
          v[y * n + x] += amp * ((a + (b - a) * fx) * (1 - fy) + (c + (e - c) * fx) * fy);
        }
      }
      // Mittelwert exakt auf 0,5: sonst würde die Spiegelung verschoben
      let m = 0; for (const q of v) m += q; m /= v.length;
      for (const q of v) { lo = Math.min(lo, q); hi = Math.max(hi, q); }
      const k = .5 / Math.max(hi - m, m - lo);
      for (let i = 0; i < v.length; i++) d[i * 4 + ch] = Math.round(255 * (.5 + (v[i] - m) * k));
    };
    layer(0, [[8, 1], [16, .45]]);
    layer(1, [[8, 1], [16, .45], [32, .2]]);
    layer(3, [[32, 1], [64, .35]]);
    // Blau: Pinselstriche entlang x. Je höher die Schwelle, desto weniger und dünner die Striche.
    for (let i = 0; i < 120; i++) {
      const cx = rnd() * n, cy = rnd() * n, len = rr(14, 42), wid = rr(2.2, 4.6), peak = rr(.35, 1), bend = rr(-3, 3), ph = rnd() * 6;
      for (let y = -8; y <= 8; y++) for (let x = -44; x <= 44; x++) {
        const u = x / len, w = (y - bend * u * u - Math.sin(u * 3 + ph) * .8) / (wid * (1 - .45 * u));
        const q = peak * (1 - u * u - w * w); if (q <= 0) continue;
        const k = (((cy + y | 0) + n) % n * n + ((cx + x | 0) + n) % n) * 4 + 2;
        if (q * 255 > d[k]) d[k] = q * 255;
      }
    }
    const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true;
    return t;
  }
  // 2x2-Atlas: zwei Wölkchen, Tropfen, Funkelstern. RGB = Lichtton, A = Deckkraft
  function spriteTexture() {
    const n = 256, W = n * 2, d = new Uint8Array(W * W * 4);
    const put = (cx, cy, fn) => {
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const [t, a] = fn((x + .5) / n * 2 - 1, (y + .5) / n * 2 - 1), i = ((cy * n + y) * W + cx * n + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = clamp(t, 0, 1) * 255; d[i + 3] = clamp(a, 0, 1) * 255;
      }
    };
    // Weiches Rauschen für ausgefranste Wolkenränder
    const G = Float32Array.from({ length: 1024 }, rnd), g = (i, j) => G[(j & 31) * 32 + (i & 31)];
    const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = sstep(0, 1, x - i), v = sstep(0, 1, y - j); return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v; };
    const fbm = (x, y) => vn(x, y) * .55 + vn(x * 2.1 + 9, y * 2.1 + 3) * .3 + vn(x * 4.3 + 5, y * 4.3 + 7) * .15;
    for (let k = 0; k < 2; k++) {
      const o = k * 11 + 40, field = (x, y) => {
        const wx = x + (fbm(x * 1.6 + o, y * 1.6) - .5) * .7, wy = y + (fbm(x * 1.6, y * 1.6 + o) - .5) * .7;
        return 1 - (wx * wx * 1.15 + wy * wy * 1.4) * 1.25 + (fbm(x * 3.2 + o, y * 3.2 + o) - .5) * .95;
      };
      put(k, 0, (x, y) => {
        const h = field(x, y), up = field(x + .12, y + .24); // Licht von oben: Gefälle des Wolkenfelds
        const t = .56 + (h - up) * .75 + y * .16 + (fbm(x * 5 + y * 2, y * 7 + o) - .5) * .16;
        return [t, sstep(.02, .85, h) * sstep(1, .78, Math.hypot(x, y))];
      });
    }
    put(0, 1, (x, y) => { const yy = y * .8 + .1, r = Math.hypot(x * (1.35 + yy * .7), yy); return [.55 + y * .3 - x * .2, sstep(.72, .52, r)]; });
    put(1, 1, (x, y) => { const q = Math.pow(Math.abs(x), .55) + Math.pow(Math.abs(y), .55), r = Math.hypot(x, y); return [1, Math.max(sstep(.95, .62, q), .35 * sstep(.42, 0, r))]; });
    const t = new THREE.DataTexture(d, W, W, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
  }
  const tN = { value: noiseTexture() }, tS = { value: spriteTexture() };

  /* ---------- Wasserfläche ---------- */
  const cells = []; // Wasserzellen auf Spiegelhöhe, für Sichtprüfung, Glitzern und treibende Blätter
  const uW = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    uT: time, tN, cD: col('waterDeep'), cM: col('waterMid'), cL: col('waterShallow'), cF: col('foam'),
    cA: W.uOben, cB: W.uUnten, cS: W.uSonnenfarbe, uSun: W.uSonne, uRegen: W.uRegen,
    tR: { value: null }, uTM: { value: new THREE.Matrix4() }, uMir: { value: 0 },
    tK: { value: null }, uK: { value: new THREE.Vector4(0, 0, 1, 0) }, uL0: { value: L0 }
  };
  {
    const pos = [], sh = [], fl = [], fo = [], idx = [], ids = new Map();
    const id = (ix, iz) => {
      const k = iz * (N + 1) + ix; if (ids.has(k)) return ids.get(k);
      const x = ix - HALF, z = iz - HALF, y = map.level(x, z), f = flow(x, z); let foam = 0;
      for (const q of falls) if (z > q.z && Math.abs(y - q.bottom) < .6)
        foam = Math.max(foam, 1 - Math.hypot(Math.max(Math.abs(x - q.x) - q.halfWidth * .8, 0), z - q.z - 3) / 9);
      const i = sh.length; ids.set(k, i);
      pos.push(x, y - .04, z); sh.push(-map.water(x, z)); fl.push(f[0] * f[2], f[1] * f[2]); fo.push(foam);
      return i;
    };
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const X = x - HALF, Z = z - HALF, w = map.water(X + .5, Z + .5);
      if (w > 1.6) continue;
      const ls = [map.level(X, Z), map.level(X + 1, Z), map.level(X, Z + 1), map.level(X + 1, Z + 1)];
      if (Math.max(...ls) - Math.min(...ls) > .3) continue; // Felsstufe: dort hängt der Wasserfall
      const a = id(x, z), b = id(x + 1, z), c = id(x, z + 1), d = id(x + 1, z + 1); idx.push(a, c, b, b, c, d);
      if (Math.abs(ls[0] - L0) < .1) cells.push([X + .5, Z + .5, -w, flow(X + .5, Z + .5)[2]]);
    }
    const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', F(pos, 3)); g.setAttribute('aS', F(sh, 1)); g.setAttribute('aV', F(fl, 2)); g.setAttribute('aF', F(fo, 1)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: uW, fog: true,
      vertexShader: `attribute float aS,aF;attribute vec2 aV;uniform mat4 uTM;varying float s,fo;varying vec2 v;varying vec3 w;varying vec4 q;
       #include <fog_pars_vertex>
       void main(){s=aS;fo=aF;v=aV;w=(modelMatrix*vec4(position,1.)).xyz;q=uTM*vec4(w,1.);
        vec4 mvPosition=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
       }`,
      fragmentShader: `uniform float uT,uMir,uL0,uRegen;uniform sampler2D tN,tR,tK;uniform vec4 uK;uniform vec3 cD,cM,cL,cF,cA,cB,cS,uSun;
       varying float s,fo;varying vec2 v;varying vec3 w;varying vec4 q;
       #include <common>
       #include <fog_pars_fragment>
       // Schlieren entlang der Strömung: vier Proben in Fließrichtung statt gedrehter Koordinaten, dadurch keine Verzerrung.
       // Feste Ableitungen, damit See- und Flussteil in Verzweigungen liegen dürfen.
       const mat2 M=mat2(.0616,.0336,-.0336,.0616);
       float lic(vec2 p,vec2 d,vec2 dx,vec2 dy){return (textureGrad(tN,M*(p+d*.75),dx,dy).a+textureGrad(tN,M*(p+d*.25),dx,dy).a+textureGrad(tN,M*(p-d*.25),dx,dy).a+textureGrad(tN,M*(p-d*.75),dx,dy).a)*.25;}
       void main(){
        vec2 p=w.xz;
        vec3 V=cameraPosition-w;float dist=length(V);V/=dist;
        vec4 n1=texture2D(tN,p*.021+vec2(uT*.0035,-uT*.0025)),n2=texture2D(tN,p*.083+vec2(-uT*.011,uT*.013));
        float sp=length(v),river=smoothstep(.22,.7,sp);vec2 dir=v/max(sp,.01);
        vec2 dx=dFdx(p),dy=dFdy(p);float li=.5,b1=0.,b2=.25;
        if(river>.01){
         // zwei versetzte Phasen, die sich ablösen, bevor die Verschiebung groß wird
         float ph=fract(uT*.4+n1.r*.8),ph2=fract(ph+.5);vec2 adv=v*2.25,gx=M*dx,gy=M*dy;
         li=mix(lic(p-adv*(ph-.5),dir,gx,gy),lic(p-adv*(ph2-.5)+3.7,dir,gx,gy),abs(2.*ph-1.));
         li=clamp((li-.5)*2.3+.5,0.,1.);
        }
        if(river<.99){ // ruhiger See: liegende Pinselstriche
         vec2 s1=vec2(.052,.105),s2=vec2(.071,.135);
         b1=textureGrad(tN,p*s1+vec2(n1.g*.03+uT*.004,-uT*.003),dx*s1,dy*s1).b;
         b2=textureGrad(tN,p*s2+vec2(.3-uT*.005,n1.r*.04+uT*.004),dx*s2,dy*s2).b;
        }
        // Tiefentöne mit weichen, verwackelten Kanten
        float d=s+(n1.r-.5)*2.6+(n2.g-.5)*1.3;
        vec3 c=mix(cL,cM,smoothstep(.7,1.5,d));c=mix(c,cD,smoothstep(2.6,4.4,d));
        c*=1.+(n1.g-.5)*.34+(n2.r-.5)*.12;

        // Spiegelung
        vec4 n3=texture2D(tN,p*vec2(.1,.23)+vec2(uT*.008,-uT*.017));
        vec2 sl=n3.rg-.5+(n2.rg-.5)*.45+vec2(0.,(b2-.25)*.16)+vec2(li-.5,li-.5)*river*.9;
        float fr=pow(1.-clamp(V.y+sl.y*.12,0.,1.),2.6);
        vec3 R=reflect(-V,normalize(vec3(sl.x*.12,1.,sl.y*.12)));
        vec3 re=mix(cB,cA,smoothstep(-.1,.55,R.y));
        float lev=1.-step(.3,abs(w.y-uL0));
        if(uMir*lev>.01){
         vec2 uv=q.xy/q.w,o=sl*vec2(.013,.05)*(.35+.65*smoothstep(90.,8.,dist));
         vec3 m=texture2D(tR,uv+o).rgb*.6+texture2D(tR,uv+o*1.9+vec2(.0,.004)).rgb*.4;
         re=mix(re,m,uMir);
        }
        re=mix(re,re*mix(cM*1.9,vec3(1.),.55),.6);
        c=mix(c,re,mix(.1,mix(.55,.8,uMir*lev),fr)*(1.-.45*river*step(.0,s))*smoothstep(-.2,1.6,s));

        // Pinselstriche obenauf
        float calm=1.-river,far=smoothstep(150.,25.,dist);
        float warm=.35+.65*clamp(dot(normalize(vec3(V.x,0.,V.z)),-normalize(vec3(uSun.x,0.,uSun.z)))*.5+.5,0.,1.);
        vec3 hi=mix(cL,cS,.35*warm);
        c=mix(c,hi,calm*far*(smoothstep(.5,.62,b1)*.3+smoothstep(.62,.72,b2)*.34));
        c=mix(c,cD*.9,calm*far*smoothstep(.3,.42,b2)*smoothstep(.55,.4,b2)*.22);
        c=mix(c,cD,river*smoothstep(.4,.24,li)*.4);
        c=mix(c,cL*1.08,river*smoothstep(.55,.64,li)*.6);
        c=mix(c,cF,river*smoothstep(.7,.76,li+(sp-1.)*.06)*.85);

        // Schaum: Uferlinie, wandernde zweite Linie, Ränder um Felsen und Pfosten, Becken unter dem Fall
        float wob=(n2.r-.5)*.8+(li-.5)*.3,br=sin(uT*.8+p.x*.33+p.y*.27)*.09;
        float k=texture2D(tK,(p-uK.xy)*uK.z).r*uK.w*lev;
        float f1=max(smoothstep(.78,.85,k+wob*.6+br)*smoothstep(.36,.46,n3.r+k*.08),(1.-uK.w*lev)*smoothstep(.2,.1,s+wob*.6+br));
        float ln=s+wob*.9-1.15-sin(uT*.45+n1.r*7.)*.28;
        f1=max(f1,smoothstep(.1,.05,abs(ln))*smoothstep(.46,.56,n1.g+(n2.g-.5)*.4)*.75);
        f1=max(f1,smoothstep(.05,.13,fo*1.15-.12-(1.-li)*.75-(n2.g-.5)*.7));
        c=mix(c,cF,clamp(f1,0.,1.)*.93);
        // Regenringe: je Zelle ein Ring, der an wechselnder Stelle neu beginnt
        if(uRegen>.01&&dist<60.){
         float rg=0.,px=length(dx)+length(dy);
         for(int i=0;i<2;i++){float g=i==0?1.05:1.75;vec2 qq=p*g+float(i)*7.3,ce=floor(qq),f=fract(qq)-.5;
          float h=fract(sin(dot(ce,vec2(12.9,78.2)))*437.5),TT=uT*(1.1+h*.6)+h*9.,t=fract(TT),e=fract(sin(dot(ce,vec2(39.3,11.1))+floor(TT)*1.7)*913.7);
          vec2 oo=(vec2(e,fract(e*57.3))-.5)*.46;float r=length(f-oo),wd=.016+px*g*.6;
          rg=max(rg,step(fract(e*13.7),uRegen*.9)*(1.-t)*(smoothstep(wd*1.8,wd*.6,abs(r-t*.26))+.7*smoothstep(wd*1.8,wd*.6,abs(r-t*.13))*step(.25,t)));}
         c=mix(c,cF,min(rg,1.)*.62*smoothstep(60.,18.,dist));
        }
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
       }`
    }));
    m.name = 'waterSurface'; m.frustumCulled = false; group.add(m);
  }

  /* ---------- Wasserfälle ---------- */
  let fallMesh = null;
  if (falls.length) {
    const pos = [], at = [], ex = [], idx = [], K = 30, ROWS = 20;
    falls.forEach((f, fi) => {
      const H = f.top - f.bottom, W = f.halfWidth + .45;
      for (let layer = 0; layer < 2; layer++) {
        const o = pos.length / 3;
        for (let r = 0; r <= ROWS; r++) {
          // die ersten Reihen laufen flach zur Kante, danach Wurfparabel
          const lip = r < 4, u = lip ? 0 : (r - 3) / (ROWS - 3), h = lip ? 0 : u * u * (H + .5) * .45 + u * (H + .5) * .55;
          const z = lip ? -3 + r * 1.1 : .3 + Math.sqrt(h / H) * 2.5, tt = lip ? (r - 3) * .42 : Math.sqrt(2 * h / 9.8);
          for (let k = 0; k <= K; k++) {
            const a = k / K * 2 - 1, fold = Math.sin(k * 1.7 + fi * 2) * .16 + Math.sin(k * .73 + layer * 2) * .22;
            const q = lip ? 0 : Math.min(1, h / 3), w = W * (1 - .1 * q * (1 - h / H * .8)) * (layer ? .93 : 1);
            pos.push(f.x + a * w, f.top + (lip ? .02 + layer * .05 : -h + .02), f.z + z + ((1 - a * a) * .9 + fold + layer * .5) * q);
            at.push(a * w + layer * 17.3 + fi * 31, tt, h / H, layer); ex.push(1 - Math.abs(a), W, H);
          }
          if (r) for (let k = 0; k < K; k++) { const a = o + (r - 1) * (K + 1) + k, b = a + K + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(at, 4));
    g.setAttribute('aE', new THREE.Float32BufferAttribute(ex, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: time, tN, cD: uW.cD, cM: uW.cM, cL: uW.cL, cF: uW.cF, cS: uW.cS, uSun: uW.uSun, uIn: { value: 0 } },
      vertexShader: `attribute vec4 aA;attribute vec3 aE;uniform float uT;varying vec4 a;varying vec3 e,nn;
       #include <fog_pars_vertex>
       void main(){a=aA;e=aE;nn=normal;vec3 p=position;float k=smoothstep(.0,.5,aA.z);
        p.z+=(sin(aA.x*1.9+aA.y*5.-uT*5.)*.13+sin(aA.x*.8-uT*2.3+aA.y*3.)*.12)*k;
        vec4 mvPosition=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
       }`,
      fragmentShader: `uniform float uT,uIn;uniform sampler2D tN;uniform vec3 cD,cM,cL,cF,cS,uSun;varying vec4 a;varying vec3 e,nn;
       #include <common>
       #include <fog_pars_fragment>
       void main(){
        // Muster hängt an der Fallzeit: Schlieren werden nach unten schneller und länger
        float t=a.y-uT*.85,x=a.x+sin(a.y*2.6+a.x*.6)*.12;
        float n=texture2D(tN,vec2(x*.115,t*.13)).r,m=texture2D(tN,vec2(x*.29+.4,t*.21)).g,fine=texture2D(tN,vec2(x*.16,t*.085)).a;
        float st=n*.45+m*.35+fine*.2;
        float open=smoothstep(.3,1.,a.z);
        float edge=e.x*e.y*1.0+(m-.5)*.9;
        float cut=mix(-.2,.47,open)*mix(.74,1.,a.w)+a.w*.13*smoothstep(.0,.12,a.z);
        if(st<cut||edge<.12||a.y<-1.26+m*.65)discard;
        float body=st-cut*.35;
        vec3 c=mix(cD,cM,smoothstep(.24,.32,body));c=mix(c,cL,smoothstep(.36,.42,body));
        c=mix(c,mix(cL,cF,.55),smoothstep(.43,.46,body+.05*open));
        c=mix(c,cF,smoothstep(.5,.55,body+.03*a.w+.1*open));
        c=mix(c,mix(cM,cL,smoothstep(.45,.6,st)),smoothstep(-.15,-1.,a.y)*.8);                 // vor der Kante noch ruhiges Wasser
        float thin=texture2D(tN,vec2(x*.52,t*.11+.6)).r;
        c=mix(c,cM*1.15,smoothstep(.36,.28,thin)*.55*(1.-open*.5));c=mix(c,cF,smoothstep(.66,.74,thin)*.8);
        c=mix(c,cF,smoothstep(.035,.0,abs(a.z-.012)-m*.02)*.5);          // heller Bruch an der Kante
        c=mix(c,cF,smoothstep(.8,1.,a.z+(m-.5)*.35)*.8);                // unten alles Gischt
        c=mix(c,cF,uIn*smoothstep(.45,.9,a.z)*.85);                      // im Spiegel fehlt der Dunst, dort hellt der Fuß auf
        c=mix(c,cM,smoothstep(.09,.0,st-cut)*open*.45);                  // Schattenrand der Strähnen
        float li=clamp(dot(normalize(nn),uSun)*(gl_FrontFacing?1.:-1.),0.,1.);
        c*=mix(vec3(.86,.9,.95),mix(vec3(1.),cS,.22)*1.06,smoothstep(.25,.6,li));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
       }`
    }));
    m.name = 'waterFalls'; group.add(m); fallMesh = m;
  }

  /* ---------- Sprites: Dunst, Gischt, Rauch, Glitzern. Ein Zeichenaufruf, alles im Vertexshader ---------- */
  const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const MIST = 0, DROP = 1, SMOKE = 2, GLINT = 3, GLOW = 4, BOIL = 5;
  const sprites = [], quad = new THREE.PlaneGeometry(2, 2);
  // pos + Art | Geschwindigkeit + Lebensrate | Größe Anfang, Ende, Zufall, Deckkraft
  const sprite = (type, x, y, z, vx, vy, vz, rate, s0, s1, alpha) => sprites.push([x, y, z, type, vx, vy, vz, rate, s0, s1, rnd(), alpha]);
  for (const f of falls) {
    const H = f.top - f.bottom, k = clamp(H / 24, .4, 1), hw = f.halfWidth, B = f.bottom, base = f.z + 3.2;
    sprite(GLOW, f.x + 1.5, B + 4 * k, base + 3, 0, 4 * k, 0, 0, 10 * k, 10 * k, .2 * k);
    for (let i = 0; i < 30; i++) { // aufsteigender Dunst
      const a = rr(-1, 1), life = rr(6, 10);
      sprite(MIST, f.x + a * hw * 1.1, B + rr(.2, 1.1), base + rr(.2, 2.6), (a * 2.2 + rr(-.6, 1.4)) * k / life * 2, rr(3.5, 11) * k / life, rr(1.5, 6.5) * k / life, 1 / life, rr(1.2, 2.2) * k, rr(3.8, 6.4) * k, rr(.32, .6));
    }
    for (let i = 0; i < 7; i++) { // flache Schwaden, die übers Becken ziehen
      const a = rr(-1, 1), life = rr(9, 14);
      sprite(MIST, f.x + a * hw * 1.3, B + rr(.5, .9), base + rr(1, 3), a * 5 * k / life, .9 / life, rr(6, 12) * k / life, 1 / life, 1.5 * k, rr(3, 4.4) * k, rr(.3, .45));
    }
    for (let i = 0; i < 16; i++) // brodelnde Gischt am Fuß
      sprite(BOIL, f.x + (i / 15 * 2 - 1) * hw * 1.05, B + .1, base + rr(-.1, 1.1), rr(-.3, .3), rr(.5, 1.1), rr(.2, .8), 1 / rr(1.1, 1.9), .6 * k + .2, rr(1.2, 1.9) * k, .95);
    for (let i = 0; i < 56; i++) { // Tropfen
      const a = rr(-1, 1), v = rr(3, 6.5) * Math.sqrt(k);
      sprite(DROP, f.x + a * hw, B + .1, base + rr(-.3, .8), a * 1.6 + rr(-1, 1), v, rr(.4, 3), 9.8 / (2 * v), rr(.045, .11), rr(.045, .11), .95);
    }
  }
  const deep = cells.filter(c => c[2] > 3);
  if (deep.length) for (let i = 0; i < 90; i++) {
    const c = deep[rnd() * deep.length | 0]; sprite(GLINT, c[0] + rr(-.5, .5), L0 + .07, c[1] + rr(-.5, .5), 0, 0, 0, rr(.12, .3), rr(.14, .34), 0, 1);
  }
  const chimneyStart = sprites.length; let chimneys = 0;
  for (let i = 0; i < 44; i++) sprites.push([0, -99, 0, SMOKE, 0, 0, 0, 1, 0, 0, 0, 0]);
  // Achteck statt Quadrat: spart ein Sechstel leere Bildpunkte
  const oct = new THREE.BufferGeometry(); oct.setAttribute('position', new THREE.Float32BufferAttribute([1, .414, .414, 1, -.414, 1, -1, .414, -1, -.414, -.414, -1, .414, -1, 1, -.414].flatMap((v, i) => i % 2 ? [v, 0] : [v]), 3)); oct.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
  const sg = new THREE.InstancedBufferGeometry(); sg.index = oct.index; sg.setAttribute('position', oct.attributes.position);
  const sAttr = [0, 1, 2].map(j => new THREE.InstancedBufferAttribute(new Float32Array(sprites.length * 4), 4));
  const writeSprite = (i, s) => sAttr.forEach((a, j) => a.array.set(s.slice(j * 4, j * 4 + 4), i * 4));
  sprites.forEach((s, i) => writeSprite(i, s)); sAttr.forEach((a, j) => sg.setAttribute('i' + 'ABC'[j], a));
  sg.instanceCount = chimneyStart;
  const spriteMesh = new THREE.Mesh(sg, new THREE.ShaderMaterial({
    ...blend, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: time, tS, cF: uW.cF, cM: uW.cM, cL: uW.cL, cS: uW.cS, cB: uW.cB, cA: uW.cA, uSun: uW.uSun, uWi: W.uWind, uGlanz: W.uGlanz },
    vertexShader: `attribute vec4 iA,iB,iC;uniform float uT,uWi;uniform vec3 uSun;varying vec2 u,c;varying vec4 k;varying float wy;
     #include <fog_pars_vertex>
     void main(){wy=9.;float ty=iA.w,r=iC.z,raw=uT*iB.w+r*7.,t=fract(raw),age=t/max(iB.w,.001),al=iC.w,sz=mix(iC.x,iC.y,sqrt(t)),rot=(r-.5)*.9;
      vec3 p=iA.xyz+iB.xyz*age;vec2 st=vec2(1.);float add=0.,cell=step(.5,fract(r*13.));vec3 V=cameraPosition-p;float dist=length(V);V/=dist;
      if(ty<.5||(ty>1.5&&ty<2.5)){ // Dunst, Rauch
       p.x+=sin(uT*.35+r*40.+p.y*.35)*.55*t;p.z+=cos(uT*.28+r*23.)*.4*t;p.xz+=vec2(.9,.43)*(uWi-1.)*age*(ty>1.5?.42+age*.12:.12);rot+=(r-.5)*t*.9;
       al*=smoothstep(0.,.14,t)*smoothstep(1.,.42,t)*smoothstep(1.5,7.,dist);
      }else if(ty<1.5){p.y-=4.9*age*age;al*=smoothstep(130.,60.,dist);rot=0.;cell=2.;st=vec2(.8,1.25);sz*=1.+smoothstep(20.,70.,dist);}
      else if(ty<3.5){ // Glitzern, häufiger in Richtung Sonne
       float tw=sin(t*3.1416),h=fract(sin(floor(raw)*12.9+r*78.2)*437.5),toSun=dot(-V.xz,normalize(uSun.xz))*.5+.5;
       al*=step(h,.1+.5*toSun*toSun);sz=iC.x*pow(tw,3.)*(1.+dist*.022);cell=3.;rot=0.;add=.6;p.y+=sz*.15;}
      else if(ty<4.5){p=iA.xyz;wy=0.;float b=max(dot(-V,uSun),0.);al*=.55+.9*b+.12*sin(uT*.5);add=1.;}
      else{al*=smoothstep(0.,.12,t)*smoothstep(1.,.55,t);sz*=.85+.15*sin(uT*3.+r*30.);}
      c=position.xy;u=(c*.5+.5+vec2(mod(cell,2.),floor(cell*.5)))*.5;k=vec4(ty,al,add,t);
      float cr=cos(rot),sr=sin(rot);vec2 o=mat2(cr,sr,-sr,cr)*(position.xy*st)*sz;
      if(ty<.5||ty>3.5)wy=p.y+o.x*viewMatrix[1][0]+o.y*viewMatrix[1][1]-iA.y+(ty<4.5?step(3.5,ty)*iB.y:0.);
      vec4 mvPosition=viewMatrix*vec4(p,1.);mvPosition.xy+=o;gl_Position=al<.004?vec4(2.,2.,2.,1.):projectionMatrix*mvPosition;
      #include <fog_vertex>
     }`,
    fragmentShader: `uniform sampler2D tS;uniform float uGlanz;uniform vec3 cF,cM,cL,cS,cB,cA;varying vec2 u,c;varying vec4 k;varying float wy;
     #include <fog_pars_fragment>
     void main(){vec3 col;float a;
      if(k.x>3.5&&k.x<4.5){float r=length(c);a=smoothstep(1.,0.,r);a*=a*k.y*smoothstep(0.,3.,wy);col=cS;}
      else{vec4 x=texture2D(tS,u);float g=x.r;
       a=x.a;
       if(k.x<.5){a=smoothstep(k.w*.45,k.w*.45+.6,a);col=mix(mix(cA,cF,.5),mix(cF,cS,.16)*1.04,smoothstep(.2,.75,g));}
       else if(k.x<1.5)col=mix(mix(cL,cF,.6),cF,smoothstep(.4,.6,g));
       else if(k.x<2.5){a=smoothstep(k.w*.6,k.w*.6+.4,a);col=mix(mix(cA,cB,.4)*.82,mix(cF,cB,.4),smoothstep(.2,.8,g));}
       else if(k.x<3.5){col=mix(cS,vec3(1.),.6);a*=uGlanz;}
       else{a=smoothstep(.12+k.w*.3,.4+k.w*.3,a);col=mix(mix(cM,cF,.6),cF,smoothstep(.25,.6,g));}
       a*=k.y*smoothstep(-.1,k.x>4.5?.45:1.1,wy);} // über dem Wasser auslaufen statt hart anschneiden
      if(a<.004)discard;
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
      gl_FragColor=vec4(gl_FragColor.rgb*a,a*(1.-k.z));}`
  }));
  spriteMesh.name = 'waterSprites'; spriteMesh.frustumCulled = false; spriteMesh.renderOrder = 5; group.add(spriteMesh);

  function chimney(x, y, z) {
    if (chimneys >= 4) return;
    for (let i = 0; i < 11; i++) {
      const life = 7;
      const s = [x, y, z, SMOKE, rr(.22, .4), rr(.6, .85), rr(-.12, .1), 1 / life, .2, rr(.95, 1.4), (i / 11 + rnd() * .04) / 7, .72];
      writeSprite(chimneyStart + chimneys * 11 + i, s);
    }
    chimneys++; sg.instanceCount = chimneyStart + chimneys * 11; sAttr.forEach(a => a.needsUpdate = true);
  }

  /* ---------- Platscher: Ringpuffer aus Tropfen, Spritzkrone und Wasserringen ---------- */
  const NS = 192, spG = new THREE.InstancedBufferGeometry(); spG.index = quad.index; spG.setAttribute('position', quad.attributes.position);
  const spA = [0, 1, 2].map(j => { const a = new THREE.InstancedBufferAttribute(new Float32Array(NS * 4), 4); a.usage = THREE.DynamicDrawUsage; spG.setAttribute('i' + 'ABC'[j], a); return a; });
  for (let i = 0; i < NS; i++) spA[0].array[i * 4 + 3] = -99;
  const splashMesh = new THREE.Mesh(spG, new THREE.ShaderMaterial({
    ...blend, side: THREE.DoubleSide, uniforms: { uT: time, tS, tN, cF: uW.cF, cM: uW.cM, cL: uW.cL },
    vertexShader: `attribute vec4 iA,iB,iC;uniform float uT;varying vec2 u,c;varying vec4 k;
     void main(){float age=uT-iA.w-iC.w,t=age/iB.w;vec3 p=iA.xyz;c=position.xy;k=vec4(iC.x,t,iC.z,iC.y);u=c*.5+.5;
      if(t<0.||t>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
      if(iC.x<.5){p.xz+=c*iC.y;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}
      else{p+=iB.xyz*age;p.y-=4.9*age*age;u=(u+vec2(iC.x>1.5?step(.5,iC.z):0.,iC.x>1.5?0.:1.))*.5;
       vec4 mv=viewMatrix*vec4(p,1.);vec2 o=c*iC.y*(iC.x>1.5?.6+t*.9:1.-t*.35);if(iC.x<1.5)o*=vec2(.85,1.2);mv.xy+=o;gl_Position=projectionMatrix*mv;}}`,
    fragmentShader: `uniform sampler2D tS,tN;uniform vec3 cF,cM,cL;varying vec2 u,c;varying vec4 k;
     void main(){vec3 col=cF;float a;
      if(k.x<.5){float r=length(c),R=mix(.12,.93,1.-pow(1.-k.y,2.)),n=texture2D(tN,c*.16+k.z).r-.5;
       float wd=mix(.05,.013,k.y);a=smoothstep(wd,wd*.55,abs(r-R+n*.05))*smoothstep(-.3,-.2,n*1.5+.16-k.y*.55);
       a=max(a,.13*smoothstep(.0,.06,R-r)*smoothstep(R*.5,R,r)*(1.-k.y));a*=smoothstep(1.,.5,k.y);col=mix(cF,cL,k.y*.4);}
      else{vec4 x=texture2D(tS,u);col=mix(mix(cM,cF,.5),cF,smoothstep(.35,.6,x.r));
       a=k.x>1.5?smoothstep(.15+k.y*.5,.45+k.y*.5,x.a)*.9*smoothstep(1.,.6,k.y):x.a;}
      if(a<.01)discard;
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor=vec4(gl_FragColor.rgb*a,a);}`
  }));
  splashMesh.name = 'waterSplash'; splashMesh.frustumCulled = false; splashMesh.renderOrder = 6; splashMesh.visible = false; group.add(splashMesh);
  let spNext = 0, spEnd = -1;
  function splash(x, z, size = 1) {
    size = clamp(size, .15, 3);
    const y = map.level(x, z), t = time.value, q = Math.sqrt(size), put = (a, b, c) => {
      spA[0].array.set(a, spNext * 4); spA[1].array.set(b, spNext * 4); spA[2].array.set(c, spNext * 4); spNext = (spNext + 1) % NS;
    };
    for (let i = 0; i < 3; i++) put([x, y + .02 + i * .008, z, t], [0, 0, 0, 1.5 + i * .35 + size * .3], [0, (1 + i * .45) * (.5 + size * .9), Math.random(), i * .24]);
    for (let i = 0, n = Math.round(3 + 3 * q); i < n; i++) { const a = i / n * 6.283 + Math.random(); put([x + Math.cos(a) * .16 * size, y + .08, z + Math.sin(a) * .16 * size, t], [Math.cos(a) * .7 * q, rr(1.6, 2.4) * q, Math.sin(a) * .7 * q, .5 * q + .15], [2, .3 * size, Math.random(), 0]); }
    for (let i = 0, n = Math.round(8 + 12 * q); i < n; i++) {
      const a = Math.random() * 6.283, v = rr(.4, 1.5) * q, up = rr(2, 4.6) * q;
      put([x, y + .05, z, t], [Math.cos(a) * v, up, Math.sin(a) * v, up / 4.9], [1, rr(.035, .085) * (.6 + q * .5), Math.random(), rr(0, .06)]);
    }
    spA.forEach(a => a.needsUpdate = true); spEnd = Math.max(spEnd, t + 4); splashMesh.visible = true;
  }

  /* ---------- Blätter: in der Luft um die Kamera, ein paar treiben auf den Armen ---------- */
  const NAIR = 34, NFLOAT = 26, NL = NAIR + NFLOAT;
  const lg = new THREE.InstancedBufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, .42, .16, -.25, 0, 0, -.1, -.42, .16, -.25, .36, .13, .4, -.36, .13, .4, 0, .04, 1], 3));
  lg.setIndex([0, 2, 1, 0, 3, 2, 2, 4, 1, 2, 3, 5, 2, 6, 4, 2, 5, 6]);
  const lP = new THREE.InstancedBufferAttribute(new Float32Array(NL * 4), 4), lQ = new THREE.InstancedBufferAttribute(new Float32Array(NL * 4), 4), lC = new THREE.InstancedBufferAttribute(new Float32Array(NL * 3), 3);
  lP.usage = THREE.DynamicDrawUsage; lg.setAttribute('iP', lP); lg.setAttribute('iQ', lQ); lg.setAttribute('iCol', lC);
  const drift = cells.filter(c => c[3] > .3 && c[2] > .9), floats = [];
  const respawn = f => { const c = drift[rnd() * drift.length | 0]; f.x = c[0] + rr(-.4, .4); f.z = c[1] + rr(-.4, .4); f.age = 0; f.life = rr(14, 34); f.v = null; };
  for (let i = 0; i < NL; i++) {
    const air = i < NAIR, c = new THREE.Color(S.colors.leaf[i % 3]).multiplyScalar(rr(.9, 1.15));
    lC.setXYZ(i, c.r, c.g, c.b); lQ.setXYZW(i, air ? 0 : 1, rnd(), air ? rr(.07, .13) : rr(.12, .19), rnd());
    if (air) lP.setXYZW(i, rnd(), rnd(), rnd(), 1);
    else if (drift.length) { const f = { i }; respawn(f); f.age = rnd() * f.life; floats.push(f); lP.setXYZW(i, 0, -99, 0, 0); }
  }
  lg.instanceCount = NAIR + floats.length;
  const leafMesh = new THREE.Mesh(lg, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uT: time, uWT: W.uWindT, uLicht: W.uLicht, uSun: uW.uSun, cS: uW.cS, uL0: uW.uL0 },
    vertexShader: `attribute vec4 iP,iQ;attribute vec3 iCol;uniform float uT,uWT,uL0;varying vec3 col,n;
     mat3 rot(vec3 e){vec3 s=sin(e),c=cos(e);return mat3(c.y,0.,-s.y,0.,1.,0.,s.y,0.,c.y)*mat3(1.,0.,0.,0.,c.x,s.x,0.,-s.x,c.x)*mat3(c.z,s.z,0.,-s.z,c.z,0.,0.,0.,1.);}
     void main(){vec3 p;mat3 R;float s=iQ.z;
      if(iQ.x<.5){vec3 B=vec3(30.,14.,30.);float sw=sin(uT*1.1+iQ.y*40.);
       vec3 b=iP.xyz*B+vec3(uWT*(.7+iQ.y*.5)+sw*.7,-uT*(.38+.3*iQ.w),uWT*.25+cos(uT*.9+iQ.w*30.)*.6);
       vec3 o=cameraPosition+vec3(0.,2.5,0.);p=mod(b-o+B*.5,B)-B*.5;s*=smoothstep(1.2,3.,length(p+vec3(0.,2.5,0.)))*smoothstep(15.,11.,max(abs(p.x),abs(p.z)));
       p+=o;s*=smoothstep(uL0,uL0+.4,p.y);R=rot(vec3(uT*(1.+iQ.y)+iQ.w*6.,uT*.6+iQ.y*6.,sw));}
      else{p=iP.xyz;p.y+=.015+sin(uT*1.3+iQ.y*20.)*.012;s*=iP.w;R=rot(vec3(sin(uT*.9+iQ.y*9.)*.08,iQ.y*6.3+uT*.18*(iQ.w-.5)+sin(uT*.4+iQ.w*9.)*.4,sin(uT*.7+iQ.w*7.)*.08));}
      n=R*normalize(vec3(sign(position.x)*-.35,1.,0.));col=iCol;gl_Position=projectionMatrix*viewMatrix*vec4(p+R*position*s,1.);}`,
    fragmentShader: `uniform vec3 uSun,cS,uLicht;varying vec3 col,n;void main(){float l=abs(dot(normalize(n),uSun));
      gl_FragColor=vec4(col*uLicht*mix(vec3(.72,.7,.78),mix(vec3(1.),cS,.3)*1.18,smoothstep(.35,.5,l)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
     }`
  }));
  leafMesh.name = 'waterLeaves'; leafMesh.frustumCulled = false; group.add(leafMesh);
  let tick = 0;
  function moveLeaves(dt) {
    for (const f of floats) {
      f.age += dt;
      if (!f.v || (tick + f.i) % 6 === 0) { // Strömung nur alle paar Bilder nachschlagen
        const v = flow(f.x, f.z), w = map.water(f.x, f.z); f.v = [v[0] * v[2], v[1] * v[2]];
        if (w > -.75) { const e = .5; f.v[0] -= (map.water(f.x + e, f.z) - map.water(f.x - e, f.z)) * .5; f.v[1] -= (map.water(f.x, f.z + e) - map.water(f.x, f.z - e)) * .5; }
        if (w > -.15 || Math.abs(f.z) > 108 || Math.abs(f.x) > 108) f.life = Math.min(f.life, f.age + .5);
      }
      if (f.age > f.life) respawn(f);
      else { f.x += f.v[0] * dt * .9; f.z += f.v[1] * dt * .9; }
      lP.setXYZW(f.i, f.x, PLANE, f.z, sstep(0, 1.5, f.age) * sstep(0, 1.5, f.life - f.age));
    }
    if (floats.length) lP.needsUpdate = true;
  }

  /* ---------- Schaumkante messen: einmalig von oben, was steht auf Wasserhöhe im Wasser? ---------- */
  const hidden = new Set(), box = new THREE.Box2();
  for (const c of cells) box.expandByPoint(new THREE.Vector2(c[0], c[1]));
  // Versteckt für einen Nebendurchlauf Dinge und stellt danach alles wieder her
  function without(test, fn) {
    const off = [], st = { rt: renderer.getRenderTarget(), face: renderer.getActiveCubeFace(), mip: renderer.getActiveMipmapLevel(), au: renderer.shadowMap.autoUpdate, nu: renderer.shadowMap.needsUpdate, ac: renderer.autoClear, om: scene.overrideMaterial, bg: scene.background, fog: scene.fog };
    const hide = o => { if (o.visible) { o.visible = false; off.push(o); } };
    group.children.forEach(o => { if (o !== fallMesh || !test || test !== skip) hide(o); }); hidden.forEach(hide);
    if (test) scene.traverseVisible(o => { if (o.material && test(o)) off.push(o); });
    off.forEach(o => { o.visible = false; });
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; renderer.autoClear = true;
    try { fn(); } finally {
      off.forEach(o => { o.visible = true; });
      renderer.shadowMap.autoUpdate = st.au; renderer.shadowMap.needsUpdate = st.nu; renderer.autoClear = st.ac;
      scene.overrideMaterial = st.om; scene.background = st.bg; scene.fog = st.fog; renderer.setRenderTarget(st.rt, st.face, st.mip);
    }
  }
  let shoreRT = null;
  function refreshShore() {
    if (!cells.length) return;
    const size = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) + 6, x0 = box.min.x - 3, z0 = box.min.y - 3, n = 1024;
    const opt = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    const raw = new THREE.WebGLRenderTarget(n, n, opt); if (!shoreRT) shoreRT = new THREE.WebGLRenderTarget(n, n, { ...opt, depthBuffer: false });
    // Blick senkrecht nach unten ab Wasserhöhe: Rückseiten = Inneres eines Objekts, nichts = Land
    const cam = new THREE.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 0, 30);
    cam.position.set(x0 + size / 2, PLANE, z0 + size / 2); cam.up.set(0, 0, 1); cam.lookAt(x0 + size / 2, PLANE - 1, z0 + size / 2); cam.updateMatrixWorld();
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      vertexShader: `void main(){vec4 p=vec4(position,1.);
       #ifdef USE_INSTANCING
        p=instanceMatrix*p;
       #endif
       gl_Position=projectionMatrix*modelViewMatrix*p;}`,
      fragmentShader: 'void main(){gl_FragColor=vec4(gl_FrontFacing?0.:1.);}'
    });
    const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    without(o => !o.isMesh || o.isSkinnedMesh || (o.material.side === THREE.BackSide), () => {
      scene.overrideMaterial = mat; scene.background = null; scene.fog = null;
      renderer.setClearColor(0xffffff, 1); renderer.setRenderTarget(raw); renderer.render(scene, cam); renderer.setClearColor(cc, ca);
      // Abstand zum nächsten Hindernis, 1 an der Kante bis 0 in 0,9 m
      const fs = new THREE.Mesh(quad, new THREE.ShaderMaterial({
        depthTest: false, uniforms: { t: { value: raw.texture }, r: { value: .9 / size } },
        vertexShader: 'varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `uniform sampler2D t;uniform float r;varying vec2 u;void main(){vec2 p=vec2(1.-u.x,u.y);float m=texture2D(t,p).r;
         for(int i=1;i<=7;i++)for(int j=0;j<18;j++){float k=float(i)/7.,a=float(j)*.34907+k*2.;m=max(m,texture2D(t,p+vec2(cos(a),sin(a))*r*k).r*(1.-k*.95));}gl_FragColor=vec4(m);}`
      }));
      fs.frustumCulled = false; const s2 = new THREE.Scene(); s2.add(fs);
      renderer.setRenderTarget(shoreRT); renderer.render(s2, cam); fs.material.dispose();
    });
    mat.dispose(); raw.dispose();
    uW.tK.value = shoreRT.texture; uW.uK.value.set(x0, z0, 1 / size, 1);
  }

  /* ---------- Echte Spiegelung ---------- */
  const tiles = []; // grobe Kacheln mit Wasser für die Sichtprüfung
  {
    const m = new Map();
    for (const c of cells) { const k = (c[0] >> 4) + ',' + (c[1] >> 4); if (!m.has(k)) { const b = new THREE.Box3(); m.set(k, b); tiles.push(b); } m.get(k).expandByPoint(C.V(c[0], PLANE, c[1])); }
    tiles.forEach(b => b.expandByVector(C.V(.6, .05, .6)));
  }
  const mirror = new THREE.PerspectiveCamera(), fru = new THREE.Frustum(), pv = new THREE.Matrix4(), plane = new THREE.Plane(), clip = new THREE.Vector4(), qv = new THREE.Vector4(), sizeV = new THREE.Vector2();
  mirror.matrixAutoUpdate = false; mirror.matrixWorldAutoUpdate = false;
  const BIAS = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  // Umrisslinien kosten im Spiegel viel und fallen dort nicht auf
  const skip = o => (o.material.isMeshBasicMaterial && o.material.side === THREE.BackSide) || o.isSprite || o.isPoints;
  let mode = 1, rt = null, frame = 0, wait = 0;
  const stats = { mirrorCalls: 0, mirrorRenders: 0, visible: false };

  function renderMirror(camera) {
    renderer.getDrawingBufferSize(sizeV);
    const W = mode === 2 ? 900 : 512, H = Math.max(64, Math.round(W * sizeV.y / Math.max(1, sizeV.x)));
    // Halbfließkomma, weil three.js in Zielpuffer linear schreibt: 8 Bit gäben Streifen in den Schatten
    if (!rt) rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, generateMipmaps: false });
    else if (rt.width !== W || rt.height !== H) rt.setSize(W, H);
    // Gespiegelte Kamera; x zusätzlich umgedreht, damit die Dreiecke ihren Umlaufsinn behalten
    const e = mirror.matrixWorld.copy(camera.matrixWorld).elements;
    e[0] = -e[0]; e[2] = -e[2]; /* x: -(M r) */ e[5] = -e[5]; e[9] = -e[9]; e[13] = 2 * PLANE - e[13];
    mirror.matrix.copy(mirror.matrixWorld); mirror.matrixWorldInverse.copy(mirror.matrixWorld).invert();
    // Projektion der Hauptkamera samt Bildversatz übernehmen, etwas weiter für Wellen und schnelle Drehungen
    const P = mirror.projectionMatrix.copy(camera.projectionMatrix), p = P.elements, n = camera.near, f = 4000;
    p[0] *= .93; p[8] *= -.93; p[5] *= .93; p[9] *= .93; p[10] = -(f + n) / (f - n); p[14] = -2 * f * n / (f - n);
    uW.uTM.value.copy(BIAS).multiply(P).multiply(mirror.matrixWorldInverse);
    // Nahebene schräg auf die Wasseroberfläche legen (Lengyel), damit nichts von unter Wasser erscheint
    plane.set(C.V(0, 1, 0), -PLANE + .03).applyMatrix4(mirror.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    qv.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(qv));
    p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;
    mirror.projectionMatrixInverse.copy(P).invert(); mirror.near = n; mirror.far = f; mirror.layers.mask = camera.layers.mask;
    if (fallMesh) fallMesh.material.uniforms.uIn.value = 1;
    without(skip, () => { renderer.setRenderTarget(rt); renderer.render(scene, mirror); stats.mirrorCalls = renderer.info.render.calls; stats.mirrorRenders++; });
    if (fallMesh) fallMesh.material.uniforms.uIn.value = 0;
    uW.tR.value = rt.texture; uW.uMir.value = 1;
  }

  function update(dt, camera) {
    tick++; moveLeaves(Math.min(dt || 0, .1));
    if (splashMesh.visible && time.value > spEnd) splashMesh.visible = false;
    if (!camera) return;
    if (tick === 2) refreshShore();
    if (!mode || tick < 2) return; // im ersten Bild gibt es noch keine Schattenkarte
    camera.updateWorldMatrix(true, false); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    const see = camera.matrixWorld.elements[13] > PLANE + .05 && (fru.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), tiles.some(b => fru.intersectsBox(b)));
    if (!see) { stats.visible = false; return; }
    // Kommt das Wasser neu ins Bild, sofort spiegeln, sonst wäre kurz ein altes Bild zu sehen
    if (mode === 2 || !stats.visible || !uW.uMir.value || ++frame % 2 === 0) renderMirror(camera);
    stats.visible = true;
  }
  function setReflection(m) {
    mode = clamp(m | 0, 0, 2); stats.visible = false;
    if (!mode) { uW.uMir.value = 0; uW.tR.value = null; if (rt) { rt.dispose(); rt = null; } }
  }
  const hideInMirror = o => { if (o) hidden.add(o); return o; };

  return { group, update, setReflection, splash, chimney, hideInMirror, refreshShore, stats };
};
