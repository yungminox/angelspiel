/* figuren.js - Spielfiguren und Angelruten. Klassisches Script, setzt OUTFITS, KLEIDUNG, BODIES, RODS, ROD_FARBEN, makeCharacter, makeRod.
 *
 * makeCharacter({THREE,C,look}) -> {group,setLook,setRod,play,update,dispose,hand,rodTip,catchPoint,height,rod,state,phase,released}
 *   look = {hut, oberteil, hose, stiefel, tasche, kescher, skin:1, hair:'kurz', hairColor:1}; Teile als id aus KLEIDUNG, skin/hairColor als Index.
 *     {outfit:'holz'} zieht die sechs Teile eines Outfits an, einzeln genannte Teile haben Vorrang. Was fehlt, kommt vom Angler.
 *     Jedes Teil passt zu jedem. Maße stehen in OBER, HOSEN und STIEFEL, eigene Stoffe in KLEID_MUSTER, Funken in FUNKEN.
 *   Ursprung an den Füßen, Blick nach lokal -z. rod ist die aktuelle Rute (makeRod) oder null.
 *   play(state,opt): darf jeden Bildschritt aufgerufen werden, gleicher Zustand startet nicht neu.
 *     idle walk run (alle drei folgen der Bewegung), sit, cook, eat, reel, sowie zum Angeln:
 *     charge {power:0..1} ausholen | cast Wurf, released wird nach 0,5 s wahr, geht von selbst in fish über
 *     fish warten | hook Anhieb, geht nach 0,4 s in fight über | fight {side:-1..1 (+ = rechts), strain:0..1}
 *     catch {size:Meter} Fisch zeigen. Fischgruppe an catchPoint hängen: Mitte im Ursprung, Kopf nach -z, oben +y.
 *     Ein zweiter Wurf braucht dazwischen einen anderen Zustand (charge, idle ...).
 *   update(dt,speed,{turn,slope,indoor}): vorher group.position und rotation.y setzen. Die Füße stehen fest auf der Welt und
 *   richten sich nach der echten Bewegung von group; bewegt sie sich nicht, läuft die Figur mit speed auf der Stelle.
 *   turn (rad/s) und slope (Steigung) werden sonst aus der Bewegung geschätzt, indoor dämpft den Armschwung.
 *   In charge, cast, hook und fight biegt die Figur die Rute selbst; in fish und reel gehört rod.bend dem Aufrufer.
 *   SITZEN: Im Zustand 'sit' (oder cook/eat/fish/reel mit {sit:true}) liegt der Ursprung auf der Sitzfläche. Die Füße
 *   stehen seat Meter darunter (Standard 0.45). Also group.position.y = Oberkante des Sitzes setzen.
 * makeRod({THREE,C,id}) -> {group,tip,bend(-.7..1,seite=0; negativ = rückwärts),crank,knob,dispose}; Griff im Ursprung, Spitze nach -z. */
(function () {
'use strict';

window.OUTFITS = [
  { id: 'angler', name: 'Klassisch am Wasser', text: 'Weste mit vielen Taschen und Fliegen am Hut.', teile: { hut: 'anglerhut', oberteil: 'anglerweste', hose: 'cordhose', stiefel: 'gummistiefel', tasche: 'keine', kescher: 'keiner' } },
  { id: 'holz', name: 'Holzfäller', text: 'Kariertes Hemd, Hosenträger und warme Mütze.', teile: { hut: 'wollmuetze', oberteil: 'karohemd', hose: 'jeans', stiefel: 'schnuerstiefel', tasche: 'keine', kescher: 'keiner' } },
  { id: 'regen', name: 'Regenjacke', text: 'Mit Südwester bleibst du bei jedem Wetter trocken.', teile: { hut: 'suedwester', oberteil: 'regenjacke', hose: 'regenhose', stiefel: 'regenstiefel', tasche: 'keine', kescher: 'keiner' } },
  { id: 'strick', name: 'Strickpulli', text: 'Dicke Wolle und ein langer Schal für kühle Morgen.', teile: { hut: 'keiner', oberteil: 'strickpulli', hose: 'wollhose', stiefel: 'winterstiefel', tasche: 'keine', kescher: 'keiner' } },
  { id: 'forst', name: 'Försterkluft', text: 'Breiter Hut, Umhängetasche und feste Stiefel.', teile: { hut: 'foersterhut', oberteil: 'foersterjacke', hose: 'foersterhose', stiefel: 'foersterstiefel', tasche: 'umhaengetasche', kescher: 'keiner' } },
  { id: 'baer', name: 'Bärenanzug', text: 'Flauschig, und die Lachse staunen.', teile: { hut: 'baerenkapuze', oberteil: 'baerenfell', hose: 'baerenhose', stiefel: 'baerentatzen', tasche: 'keine', kescher: 'keiner' } }
];
window.KLEIDUNG = { // frei kombinierbare Einzelteile
  hut: [
    { id: 'keiner', name: 'Ohne Hut', text: 'Der Wind darf durch die Haare.' },
    { id: 'anglerhut', name: 'Anglerhut', text: 'Mit drei selbst gebundenen Fliegen am Band.' },
    { id: 'wollmuetze', name: 'Wollmütze', text: 'Warm, senfgelb und mit dickem Bommel.' },
    { id: 'suedwester', name: 'Südwester', text: 'Der Regen läuft hinten einfach ab.' },
    { id: 'foersterhut', name: 'Försterhut', text: 'Breite Krempe und eine Feder vom Eichelhäher.' },
    { id: 'strohhut', name: 'Strohhut', text: 'Schatten, Schleife und zwei Margeriten.' },
    { id: 'baerenkapuze', name: 'Bärenkapuze', text: 'Zwei runde Ohren, die alles hören.' },
    { id: 'kochmuetze', name: 'Kochmütze', text: 'Hoch, weiß und bereit für die Fischsuppe.' },
    { id: 'kapitaensmuetze', name: 'Kapitänsmütze', text: 'Goldener Anker, und alle hören aufs Kommando.' },
    { id: 'tropenhelm', name: 'Forscherhelm', text: 'Mit Schutzbrille für unbekannte Ufer.' },
    { id: 'zylinder', name: 'Zylinder', text: 'Vornehm angeln, mit Feder am roten Band.' },
    { id: 'sternenhut', name: 'Sternenhut', text: 'In seiner langen Spitze funkelt die Nacht.' },
    { id: 'drachenhelm', name: 'Drachenhelm', text: 'Smaragdschuppen, goldene Hörner und wache Augen.' },
    { id: 'krone', name: 'Lachskrone', text: 'Gold, Rubine und zwei Lachse im Sprung.' }
  ],
  oberteil: [
    { id: 'anglerweste', name: 'Anglerweste', text: 'Vier Taschen, und in einer ist noch ein Keks.' },
    { id: 'karohemd', name: 'Karohemd', text: 'Rot kariert und mit festen Hosenträgern.' },
    { id: 'regenjacke', name: 'Regenjacke', text: 'Leuchtend gelb und dicht bis zum letzten Tropfen.' },
    { id: 'strickpulli', name: 'Strickpulli', text: 'Dicke Wolle und ein langer roter Schal.' },
    { id: 'foersterjacke', name: 'Försterjacke', text: 'Moosgrün, mit Gürtel und Halstuch.' },
    { id: 'daunenjacke', name: 'Daunenjacke', text: 'Wie eine Wolke, nur orange und wärmer.' },
    { id: 'baerenfell', name: 'Bärenfell', text: 'Heller Bauch, weiche Tatzen und viel Flausch.' },
    { id: 'kapitaensjacke', name: 'Kapitänsjacke', text: 'Marineblau mit goldenen Knöpfen und Fransen.' },
    { id: 'sternenmantel', name: 'Sternenmantel', text: 'Ein Mantel aus Nacht, in dem die Sterne blinken.' },
    { id: 'drachenpanzer', name: 'Drachenpanzer', text: 'Schuppe für Schuppe Smaragd, mit Gold gefasst.' },
    { id: 'koenigsmantel', name: 'Königsmantel', text: 'Roter Samt, weißer Pelz und eine goldene Kette.' }
  ],
  hose: [
    { id: 'cordhose', name: 'Cordhose', text: 'Bequem, braun und schon oft geflickt.' },
    { id: 'jeans', name: 'Jeans', text: 'Robust und unten umgeschlagen.' },
    { id: 'regenhose', name: 'Regenhose', text: 'Hält trocken, auch im nassen Gras.' },
    { id: 'wollhose', name: 'Wollhose', text: 'Kuschelig warm für frostige Morgen.' },
    { id: 'foersterhose', name: 'Försterhose', text: 'Weit geschnitten und fest gewebt.' },
    { id: 'wathose', name: 'Wathose', text: 'Damit stehst du trocken mitten im Bach.' },
    { id: 'baerenhose', name: 'Bärenhose', text: 'Flauschige Beine und ein kleiner Stummelschwanz.' },
    { id: 'kapitaenshose', name: 'Kapitänshose', text: 'Blütenweiß mit goldenem Streifen.' },
    { id: 'sternenhose', name: 'Sternenhose', text: 'An jedem Bein ein eigenes Sternbild.' },
    { id: 'drachenhose', name: 'Drachenhose', text: 'Schuppen bis zum Knie, und dort sitzt ein Horn.' },
    { id: 'koenigshose', name: 'Königshose', text: 'Blauer Samt mit doppelter Goldborte.' }
  ],
  stiefel: [
    { id: 'gummistiefel', name: 'Gummistiefel', text: 'Grün, treu und für jede Pfütze zu haben.' },
    { id: 'schnuerstiefel', name: 'Schnürstiefel', text: 'Festes Leder mit hellen Schnürsenkeln.' },
    { id: 'regenstiefel', name: 'Blaue Regenstiefel', text: 'Blau wie der See, mit heller Sohle.' },
    { id: 'winterstiefel', name: 'Winterstiefel', text: 'Innen Fell, außen bereit für Schnee.' },
    { id: 'foersterstiefel', name: 'Försterstiefel', text: 'Hoher Schaft gegen Dornen und Morgentau.' },
    { id: 'sandalen', name: 'Sandalen mit Socken', text: 'Wer es bequem mag, steht auch dazu.' },
    { id: 'baerentatzen', name: 'Bärentatzen', text: 'Leise Sohlen und sechs runde Krallen.' },
    { id: 'kapitaensstiefel', name: 'Kapitänsstiefel', text: 'Blank poliert, mit goldenem Rand.' },
    { id: 'sternenstiefel', name: 'Sternenstiefel', text: 'An der Spitze baumelt ein kleiner Stern.' },
    { id: 'drachenstiefel', name: 'Drachenstiefel', text: 'Goldene Krallen, die im Matsch Eindruck machen.' },
    { id: 'koenigsstiefel', name: 'Königsstiefel', text: 'Samt, Pelz und auf jedem Fuß ein Rubin.' }
  ],
  tasche: [
    { id: 'keine', name: 'Ohne Tasche', text: 'Leichtes Gepäck, freie Hüfte.' },
    { id: 'umhaengetasche', name: 'Umhängetasche', text: 'Weiches Leder für Brot, Messer und Karte.' },
    { id: 'angeltasche', name: 'Angeltasche', text: 'Segeltuch, und vorne stecken bunte Fliegen.' },
    { id: 'fischkorb', name: 'Weidenkorb', text: 'Geflochten, und hinten schaut eine Flosse heraus.' },
    { id: 'kuehltasche', name: 'Kühltasche', text: 'Hellblau und innen immer Winter.' },
    { id: 'drachentasche', name: 'Drachentasche', text: 'Ihr Auge passt auf deinen Fang auf.' },
    { id: 'schatztruhe', name: 'Schatztruhe', text: 'So voll, dass der Deckel nicht mehr zugeht.' }
  ],
  kescher: [
    { id: 'keiner', name: 'Ohne Kescher', text: 'Du landest den Fisch lieber von Hand.' },
    { id: 'holzkescher', name: 'Holzkescher', text: 'Gebogenes Holz mit einem weichen Netz.' },
    { id: 'alukescher', name: 'Alukescher', text: 'Leicht, schnell und mit blauem Griff.' },
    { id: 'korallenkescher', name: 'Korallenkescher', text: 'Gewachsen im Riff, besetzt mit Perlen.' },
    { id: 'sternenkescher', name: 'Sternenkescher', text: 'Damit fängst du auch Sternschnuppen.' },
    { id: 'goldkescher', name: 'Goldkescher', text: 'Pures Gold mit Rubin für königlichen Fang.' }
  ]
};
const TEILE = Object.keys(window.KLEIDUNG);
window.BODIES = {
  skin: ['#f5cfae', '#e8b288', '#d2955f', '#b07446', '#875333', '#5f3b28'],
  hair: [{ id: 'kurz', name: 'Kurz' }, { id: 'strubbel', name: 'Strubbelig' }, { id: 'locken', name: 'Locken' }, { id: 'lang', name: 'Lang' }, { id: 'dutt', name: 'Dutt' }],
  hairColor: ['#33251f', '#6a4329', '#96522c', '#cf7431', '#e0b566', '#b8b0a4']
};
window.RODS = [
  { id: 'bambus', name: 'Bambusrute', text: 'Leicht, biegsam und schon ewig bewährt.' },
  { id: 'lack', name: 'Roter Lack', text: 'Glänzend rot mit goldenen Wicklungen.' },
  { id: 'wald', name: 'Waldgrün', text: 'Tannengrün mit griffigem Kork.' },
  { id: 'carbon', name: 'Carbon', text: 'Schwarz, schnell und mit orangen Ringen.' },
  { id: 'treibholz', name: 'Treibholz', text: 'Vom See geschliffen und mit Seil umwickelt.' },
  { id: 'regenbogen', name: 'Regenbogen', text: 'Schillert und funkelt bei jedem Wurf.' },
  { id: 'kirsche', name: 'Kirschblüte', text: 'Zart rosa lackiert, und ab und zu fällt ein Blütenblatt.' },
  { id: 'koralle', name: 'Korallenriff', text: 'Türkis wie die Lagune, mit Muscheln und Perlen am Griff.' },
  { id: 'eis', name: 'Eiskristall', text: 'Klar wie der See im Januar und angenehm kühl.' },
  { id: 'lava', name: 'Lavaglut', text: 'Schwarzer Fels, in dem es noch immer glüht.' },
  { id: 'sterne', name: 'Sternennacht', text: 'Ein Stück Nachthimmel mit eigenem kleinen Mond.' },
  { id: 'drache', name: 'Drachenschuppe', text: 'Smaragd und Gold, und am Griff wacht der Drache.' },
  { id: 'gold', name: 'Goldener Königslachs', text: 'Poliertes Gold, Rubine und eine Krone für den König der Lachse.' }
];
window.ROD_FARBEN = { // je Rute [Hauptfarbe, zweite Farbe, Akzent], etwa für Symbole und Menüs
  bambus: ['#d8b160', '#b98a56', '#7c4a2c'], lack: ['#b3261e', '#3a2420', '#e6b84a'], wald: ['#3f5f43', '#d3a46a', '#e8d6a6'], carbon: ['#2b2a2d', '#3a393c', '#f0752a'],
  treibholz: ['#bfa98c', '#d9c08e', '#6f8f8c'], regenbogen: ['#ef7f9f', '#5fc0c8', '#f7d25c'], kirsche: ['#f6b3c6', '#fff3f1', '#4a2f2a'], koralle: ['#27aeb0', '#ff7a4a', '#fff0d8'],
  eis: ['#9fdcf2', '#eefaff', '#4d8fbd'], lava: ['#2b2322', '#ff6a1a', '#ffd05a'], sterne: ['#1c2358', '#6a3fa6', '#ffd56a'], drache: ['#12804f', '#e0ad3a', '#59f59a'], gold: ['#f2b632', '#fff0b0', '#d3183a']
};

const PI = Math.PI, TAU = PI * 2;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const table = (T, x) => { // [[x,wert,wert..],..] linear nachschlagen
  if (x <= T[0][0]) return T[0]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const a = T[i - 1], b = T[i], t = (x - a[0]) / (b[0] - a[0]); return a.map((v, k) => lerp(v, b[k], t)); } return T[T.length - 1]; };

/* ---------- Muster im Shader ---------- */
const PAT = { skin: 0, cloth: 1, plaid: 2, knit: 3, nordic: 4, rib: 5, fur: 6, gloss: 7, rainbow: 8, flat: 9, cork: 10, grain: 11, hair: 12,
  samt: 40, himmel: 41, schupp: 42, goldk: 43, stein: 44, leucht: 45, weide: 46, hermelin: 47, stroh: 48, brokat: 49, perlk: 50 }; // ab 40 nur mit kleidMat
const PATTERN = `
 {int P=int(vPat+.5);vec2 U=vU;float px=max(fwidth(U.x),fwidth(U.y));vec3 nn=normalize(vNormal);vec3 q=vec3(1.);
 float br=ns(U*vec2(46.,13.))*.6+ns(U*vec2(110.,34.)+7.)*.4;
 if(P==0)q*=.96+.08*br;
 else if(P!=9)q*=.86+.27*br;
 if(P==2){vec2 g=fract(U/.09);float fd=1.-smoothstep(.02,.05,px);
  float a=smoothstep(.5,.54,g.x)*(1.-smoothstep(.92,.96,g.x)),b=smoothstep(.5,.54,g.y)*(1.-smoothstep(.92,.96,g.y));
  q*=1.-fd*(.42*a+.42*b)-(1.-fd)*.3;
  float l=max(step(abs(g.x-.24),.035),step(abs(g.y-.24),.035));q=mix(q,vec3(1.,.82,.55)/max(vColor,vec3(.08)),l*.45*fd);}
 if(P==3||P==4){
  if(P==4){float y=U.y,z=abs(fract(U.x/.045)-.5)*2.;vec3 cr=vec3(.86,.72,.5)/max(vColor,vec3(.03)),rd=vec3(.55,.12,.06)/max(vColor,vec3(.03));
   float k=step(1.035,y)*step(y,1.047)+step(1.155,y)*step(y,1.167);k+=step(abs(y-(1.075+z*.05)),.011);
   q=mix(q,cr,min(k,1.));q=mix(q,rd,step(abs(y-1.098-z*.0),.012)*step(z,.34)*(1.-min(k,1.)));}
  vec2 k=U/vec2(.021,.017);k.y+=abs(fract(k.x)-.5)*1.3;float fd=1.-smoothstep(.004,.010,px);
  q*=1.-fd*.3*smoothstep(.22,.5,abs(fract(k.y)-.5))-fd*.16*smoothstep(.36,.5,abs(fract(k.x)-.5));}
 if(P==5){float fd=1.-smoothstep(.003,.008,px);q*=1.-fd*.24*smoothstep(.15,.45,abs(fract(U.x/.018)-.5));}
 if(P==6){float f=ns(U*vec2(150.,38.)+ns(U*20.)*3.);q*=.80+.42*f;}
 if(P==7||P==12){float h=dot(nn,normalize(vec3(.35,.62,.62)));q*=1.+(P==7?.55:.28)*smoothstep(P==7?.955:.86,P==7?.965:.97,h);}
 if(P==12)q*=.88+.24*ns(vec2(U.x*130.,U.y*7.));
 if(P==8){vec3 c=.56+.44*cos(6.2832*(U.y*1.15-uT*.12+vec3(0.,.33,.67)));vec2 g=U*vec2(330.,170.);float s=h2(floor(g));
  q=c*(.92+.16*br)+step(.93,s)*vec3(1.5)*pow(.5+.5*sin(uT*3.+s*900.),6.)*step(length(fract(g)-.5),.42);}
 if(P==10)q*=1.-.34*step(.66,ns(U*vec2(260.,260.)))+.0;
 if(P==11)q*=.78+.4*ns(vec2(U.x*220.,U.y*14.));
 diffuseColor.rgb*=q;}`;
const kits = new WeakMap();
function kit(C) {
  let k = kits.get(C); if (k) return k;
  const o = { vert: 'attribute float pat;varying float vPat;varying vec2 vU;', vertMain: 'vPat=pat;vU=uv;', frag: 'uniform float uT;varying float vPat;varying vec2 vU;' + C.NOISE, mapFrag: PATTERN, key: 'figur' };
  k = { mat: C.toon({}, o), line: C.outline(.0105), thin: C.outline(.005), geos: new Map(), rods: new Map() };
  kits.set(C, k); return k;
}

/* ---------- Netzbauer: Gitterflächen mit Knochengewichten ---------- */
function Builder(THREE) {
  const pos = [], nor = [], uvs = [], col = [], hul = [], si = [], sw = [], pat = [], idx = [], cc = {}; let fein = false;
  const rgb = h => { if (typeof h !== 'string') return h; if (!cc[h]) { const c = new THREE.Color(h); cc[h] = [c.r, c.g, c.b]; } return cc[h]; };
  const mixc = (a, b, t) => { a = rgb(a); b = rgb(b); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
  // P: Zeilen aus Punkten. closed: letzte Spalte = erste. o: {col,pat,w,m,line,skip,flip,vy}
  function grid(P, closed, o) {
    const R = P.length, N = P[0].length - 1, W = N + 1, base = pos.length / 3, e = o.m ? o.m.elements : null;
    if (e) for (const r of P) for (const p of r) { const [x, y, z] = p; p[0] = e[0] * x + e[4] * y + e[8] * z + e[12]; p[1] = e[1] * x + e[5] * y + e[9] * z + e[13]; p[2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
    const pole = P.map(r => Math.hypot(r[0][0] - r[N >> 1][0], r[0][1] - r[N >> 1][1], r[0][2] - r[N >> 1][2]) + Math.hypot(r[0][0] - r[N >> 2][0], r[0][1] - r[N >> 2][1], r[0][2] - r[N >> 2][2]) < 1e-5);
    const id = (i, j) => i * W + (pole[i] ? 0 : closed ? j % N : j), n = new Float32Array(R * W * 3), cen = [0, 0, 0], tri = [];
    for (const r of P) for (const p of r) { cen[0] += p[0]; cen[1] += p[1]; cen[2] += p[2]; } for (let k = 0; k < 3; k++) cen[k] /= R * W;
    let vol = 0;
    const face = (i, j, k, l, m, q) => {
      const a = P[i][j], b = P[k][l], c = P[m][q], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; if (x * x + y * y + z * z < 1e-18) return;
      vol += x * (a[0] - cen[0]) + y * (a[1] - cen[1]) + z * (a[2] - cen[2]);
      for (const v of [id(i, j), id(k, l), id(m, q)]) { n[v * 3] += x; n[v * 3 + 1] += y; n[v * 3 + 2] += z; }
      if (!o.skip || !o.skip(i, j)) tri.push(i * W + j, k * W + l, m * W + q);
    };
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < N; j++) { face(i, j, i + 1, j, i, j + 1); face(i, j + 1, i + 1, j, i + 1, j + 1); }
    const sg = (vol < 0) !== !!o.flip ? -1 : 1;
    for (let k = 0; k < tri.length; k += 3) sg > 0 ? idx.push(base + tri[k], base + tri[k + 1], base + tri[k + 2]) : idx.push(base + tri[k], base + tri[k + 2], base + tri[k + 1]);
    for (let i = 0; i < n.length; i += 3) { const l = sg / (Math.hypot(n[i], n[i + 1], n[i + 2]) || 1); n[i] *= l; n[i + 1] *= l; n[i + 2] *= l; }
    let circ = 0, v = 0; for (const r of P) { let c = 0; for (let j = 0; j < N; j++) c += Math.hypot(r[j + 1][0] - r[j][0], r[j + 1][1] - r[j][1], r[j + 1][2] - r[j][2]); circ = Math.max(circ, c); }
    if (closed) circ = Math.max(1, Math.round(circ / .09)) * .09;
    const dbl = (i, k) => k >= 0 && k < R && !pole[i] && Math.hypot(P[i][0][0] - P[k][0][0], P[i][0][1] - P[k][0][1], P[i][0][2] - P[k][0][2]) < 1e-5;
    const L = o.line === undefined ? 1 : o.line, pt = PAT[o.pat || 'cloth']; if (pt > 39) fein = true;
    for (let i = 0; i < R; i++) {
      if (i) { const h = N >> 1; v += Math.hypot(P[i][h][0] - P[i - 1][h][0], P[i][h][1] - P[i - 1][h][1], P[i][h][2] - P[i - 1][h][2]); }
      const tw = dbl(i, i + 1) ? i + 1 : dbl(i, i - 1) ? i - 1 : -1;
      for (let j = 0; j < W; j++) {
        const p = P[i][j], k = id(i, j) * 3; pos.push(p[0], p[1], p[2]); nor.push(n[k], n[k + 1], n[k + 2]);
        let hx = n[k], hy = n[k + 1], hz = n[k + 2]; if (tw >= 0) { const t = id(tw, j) * 3; hx += n[t]; hy += n[t + 1]; hz += n[t + 2]; const l = Math.hypot(hx, hy, hz) || 1; hx /= l; hy /= l; hz /= l; }
        hul.push(hx * L, hy * L, hz * L); uvs.push(j / N * circ, o.vy ? p[1] : v);
        const c = rgb(typeof o.col === 'function' ? o.col(p, i, j) : o.col); col.push(c[0], c[1], c[2]); pat.push(pt);
        const w = typeof o.w === 'function' ? o.w(p, i, j) : [o.w || 0, 1];
        for (let q = 0; q < 4; q++) { si.push(w[q * 2] || 0); sw.push(w[q * 2 + 1] || 0); }
      }
    }
  }
  const sp = (x, e) => Math.sign(x) * Math.pow(Math.abs(x), e);
  // Senkrechter Schlauch: Ringe [y,rx,rz,cx,cz]; Naht hinten; o.arc öffnet ihn vorne
  function loft(rings, o) {
    const N = o.n || 14, e = o.e || 1, a0 = o.arc ? o.arc[0] : 0, a1 = o.arc ? o.arc[1] : TAU;
    grid(rings.map(r => { const row = []; for (let j = 0; j <= N; j++) { const a = a0 + (a1 - a0) * (j === N && !o.arc ? 0 : j / N), p = [(r[3] || 0) + (o.x || 0) + sp(Math.sin(a), e) * r[1], r[0], (r[4] || 0) + (o.z || 0) + sp(Math.cos(a), e) * r[2]]; if (o.fn) o.fn(p, a); row.push(p); } return row; }), !o.arc, o);
  }
  // Kugel bis Kissen (e<1 wird kantiger); o.m setzt Lage
  function ball(c, r, o) {
    const n = o.rows || 7, e = o.e || 1, q = []; for (let i = 0; i <= n; i++) { const t = -PI / 2 + PI * i / n, k = i === 0 || i === n ? 0 : Math.pow(Math.cos(t), e); q.push([sp(Math.sin(t), e) * r[1], r[0] * k, r[2] * k]); }
    const m = o.m ? o.m.clone().multiply(new THREE.Matrix4().makeTranslation(...c)) : new THREE.Matrix4().makeTranslation(...c); loft(q, { n: 12, ...o, m });
  }
  // Schlauch entlang einer Punktkette, r Zahl oder fn(t), flat staucht quer
  function tube(pts, r, o) {
    const n = o.n || 7, R = typeof r === 'function' ? r : () => r, cl = o.closed, V = pts.map(p => new THREE.Vector3(...p)), M = V.length, rows = [];
    let up = o.up ? new THREE.Vector3(...o.up) : new THREE.Vector3(.13, .97, .21);
    for (let i = 0; i < M; i++) {
      const T = V[cl ? (i + 1) % M : Math.min(M - 1, i + 1)].clone().sub(V[cl ? (i + M - 1) % M : Math.max(0, i - 1)]).normalize();
      if (!i && Math.abs(up.dot(T)) > .95) up.set(1, 0, 0);
      const A = up.clone().addScaledVector(T, -up.dot(T)).normalize(), B = T.clone().cross(A); if (!o.up) up = A.clone();
      const t = i / (M - 1 || 1), k = R(t), ring = (c, s) => { const row = []; for (let j = 0; j <= n; j++) { const a = (j % n) / n * TAU, x = Math.cos(a) * k * s * (o.flat || 1), y = Math.sin(a) * k * s; row.push([c.x + A.x * x + B.x * y, c.y + A.y * x + B.y * y, c.z + A.z * x + B.z * y]); } return row; };
      if (!i && !cl) { const c = V[0].clone().addScaledVector(T, -k * .75); rows.push(ring(c, 0), ring(V[0].clone().addScaledVector(T, -k * .45), .75)); }
      rows.push(ring(V[i], 1));
      if (i === M - 1 && !cl) rows.push(ring(V[i].clone().addScaledVector(T, k * .45), .75), ring(V[i].clone().addScaledVector(T, k * .75), 0));
    }
    if (cl) rows.push(rows[0].map(p => p.slice()));
    grid(rows, true, o);
  }
  function build(skinned) {
    const g = new THREE.BufferGeometry(), f = (k, a, s) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s));
    f('position', pos, 3); f('normal', nor, 3); f('uv', uvs, 2); f('color', col, 3); f('hull', hul, 3); f('pat', pat, 1);
    g.userData.fein = fein; if (skinned) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(si), 4)); f('skinWeight', sw, 4); }
    g.setIndex(pos.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : new THREE.BufferAttribute(new Uint16Array(idx), 1));
    return g;
  }
  return { grid, loft, ball, tube, build, rgb, mixc };
}

/* ---------- Skelett (Ruhelage, Meter, Blick -z, rechts = +x) ---------- */
const AX = .188, SY = 1.19, EY = .945, WY = .715, LX = .095, HY = .78, KY = .44, FY = .105, L1 = HY - KY, L2 = KY - FY, A1 = SY - EY, A2 = EY - WY, HC = 1.55;
const DEF = [['hips', null, 0, .80, 0], ['spine', 'hips', 0, .90, 0], ['chest', 'spine', 0, 1.05, 0], ['neck', 'chest', 0, 1.27, 0], ['head', 'neck', 0, 1.35, .01],
  ['eyes', 'head', 0, 1.535, -.15], ['brows', 'head', 0, 1.6, -.15], ['mouth', 'head', 0, 1.465, -.15], ['gape', 'head', 0, 1.457, -.155], ['scarf', 'chest', -.05, 1.2, -.14]];
for (const [q, s] of [['R', 1], ['L', -1]]) DEF.push(['arm' + q, 'chest', s * AX, SY, 0], ['fore' + q, 'arm' + q, s * AX, EY, 0], ['hand' + q, 'fore' + q, s * AX, WY, 0], ['fa' + q, 'hand' + q, s * AX, WY - .078, 0], ['fb' + q, 'fa' + q, s * AX, WY - .122, 0], ['th' + q, 'hand' + q, s * (AX - .004), WY - .03, -.028],
  ['leg' + q, 'hips', s * LX, HY, 0], ['shin' + q, 'leg' + q, s * LX, KY, 0], ['foot' + q, 'shin' + q, s * LX, FY, 0], ['toe' + q, 'foot' + q, s * LX, .025, -.11], ['ear' + q, 'head', s * .11, 1.70, -.07]);
DEF.push(['hat', 'head', 0, 1.56, 0], ['tail', 'hips', 0, .80, .17], ['bag', 'hips', -.22, .84, 0], ['net', 'chest', .018, 1.235, .19]);
const BI = {}; DEF.forEach((d, i) => BI[d[0]] = i);
const side = s => s > 0 ? 'R' : 'L';
const wTorso = p => { const y = p[1]; if (y < .95) { const k = ss(.83, .95, y); return [0, 1 - k, 1, k]; } const k = ss(.95, 1.09, y); return [1, 1 - k, 2, k]; };
const wCoat = p => { if (p[1] > .84) return wTorso(p); const k = ss(.85, .66, p[1]) * (p[2] > 0 ? lerp(.95, .6, ss(0, .10, p[2])) : lerp(.95, .74, ss(-.02, -.12, p[2]))), r = ss(-.07, .07, p[0]); return [0, 1 - k, BI.legR, k * r, BI.legL, k * (1 - r)]; };
const wNeck = p => { const k = ss(1.25, 1.31, p[1]), h = ss(1.31, 1.37, p[1]); return [2, 1 - k, 3, k * (1 - h), 4, k * h]; };
const wArm = s => p => { const k = ss(EY + .05, EY - .05, p[1]); return [BI['arm' + side(s)], 1 - k, BI['fore' + side(s)], k]; };
const wWrist = s => p => { const k = ss(WY + .03, WY - .02, p[1]); return [BI['fore' + side(s)], 1 - k, BI['hand' + side(s)], k]; };
const wLeg = s => p => { const k = ss(KY + .065, KY - .065, p[1]); return [BI['leg' + side(s)], 1 - k, BI['shin' + side(s)], k]; };
const toeK = p => ss(-.080, -.135, p[2]), wFoot = s => p => { const k = toeK(p); return [BI['foot' + side(s)], 1 - k, BI['toe' + side(s)], k]; }; // Zehen knicken beim Abdruck
const wBoot = s => p => { const k = ss(FY + .06, FY - .01, p[1]), z = toeK(p); return [BI['shin' + side(s)], 1 - k, BI['foot' + side(s)], k * (1 - z), BI['toe' + side(s)], k * z]; };

/* ---------- Körper und Kleidung ---------- */
const BODY = [[.70, .10, .095], [.74, .142, .118], [.80, .160, .130], [.88, .156, .126], [.96, .150, .119], [1.05, .158, .12], [1.13, .168, .12], [1.185, .162, .113], [1.225, .128, .1], [1.255, .092, .083], [1.29, .07, .068]];
const headPt = (d, t = 0) => { const k = 1 + .06 * Math.exp(-(((d[1] + .42) / .32) ** 2)); return [d[0] * (.172 * k + t), HC + d[1] * (.195 + t), d[2] * (.17 + t)]; };
const dirOf = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]; // yaw 0 = vorne

function buildBody(THREE, look) {
  const B = Builder(THREE), { loft, ball, tube, grid, mixc } = B, skin = window.BODIES.skin[look.skin], hair = window.BODIES.hairColor[look.hairColor];
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  // Lage auf einer Fläche: z der Matrix zeigt nach außen, y nach oben
  const face = (p, n, roll = 0) => { const Z = v3(...n).normalize(), X = v3(0, 1, 0).cross(Z).normalize(), Y = Z.clone().cross(X); return new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(...p).multiply(new THREE.Matrix4().makeRotationZ(roll)); };
  const L = o => typeof o === 'function' ? o : () => o;
  const surf = (lift, a, y, more = 0) => { // Punkt auf der Kleidung; a: Winkel ab vorne, + = rechts
    const [, rx, rz] = table(BODY, y), l = L(lift)(y) + more, e = .88, q = x => Math.sign(x) * Math.pow(Math.abs(x), e), p = [q(Math.sin(a)) * (rx + l), y, -q(Math.cos(a)) * (rz + l)];
    return { p, m: face(p, [Math.sin(a), 0, -Math.cos(a)]) };
  };
  // Kleidungsstück um den Rumpf, doppelwandig mit Saum
  const garment = (y0, y1, lift, o) => {
    const f = L(lift), n = Math.max(2, Math.round((y1 - y0) / .035)), r = []; const at = (y, d) => { const t = table(BODY, y); return [y, t[1] + f(y) + d, t[2] + f(y) + d]; };
    r.push([y0 + .03, ...at(y0 + .03, -.02).slice(1)], [y0 + .004, ...at(y0, -.016).slice(1)], [y0, ...at(y0, -.006).slice(1)]);
    for (let i = 0; i <= n; i++) r.push([lerp(y0 + .006, y1, i / n), ...at(lerp(y0 + .006, y1, i / n), 0).slice(1)]);
    r.push([y1 + .004, ...at(y1, -.008).slice(1)], [y1 - .008, ...at(y1, -.02).slice(1)]);
    loft(r, { n: 26, e: .88, w: wTorso, vy: true, ...o });
  };
  const band = (y, h, lift, o) => { const f = L(lift), q = (yy, d) => { const t = table(BODY, yy); return [yy, t[1] + f(yy) + d, t[2] + f(yy) + d]; }; loft([q(y - h, -.004), q(y - h * .8, .007), q(y + h * .8, .007), q(y + h, -.004)], { n: 26, e: .88, w: wTorso, ...o, flip: o.flip }); };
  const patch = (lift, a, y, r, o) => { const s = surf(lift, a, y); ball([0, 0, 0], r, { m: s.m, e: .55, rows: 6, n: 12, w: wTorso, ...o }); };
  const strap = (lift, pts, r, o) => tube(pts.map(q => surf(lift, q[0], q[1], .004).p), r, { n: 6, w: wTorso, ...o });

  const ringe = (l, mehr) => mehr ? [...l, ...mehr].sort((a, b) => b - a).filter((y, i, q) => !i || q[i - 1] - y > .004) : l;
  const sleeve = (s, r, end, o) => {
    const [a, b, c] = r, R0 = y => y > EY ? lerp(b, a, ss(EY, SY - .02, y)) : lerp(b, c, (EY - y) / (EY - WY)), R = o.form ? y => o.form(y, R0(y)) : R0, q = [[SY + a * .74, 0, 0], [SY + a * .67, a * .45, a * .5], [SY + a * .44, a * .80, a * .84], [SY + a * .14, a * .97, a * .98]];
    for (const y of ringe([SY - .03, SY - .08, SY - .13, EY + .07, EY + .035, EY, EY - .035, EY - .07, EY - .12, EY - .17, WY + .02], o.ys)) if (y > end + .012) q.push([y, R(y), R(y)]);
    q.push([end + .006, R(end), R(end)], [end, R(end) * .93, R(end) * .93], [end + .008, R(end) * .7, R(end) * .7], [end + .02, 0, 0]);
    loft(q, { x: s * AX, n: 13, w: wArm(s), vy: true, ...o });
  };
  const cuff = (s, y, h, r, w, o) => loft([[y - h, r * .8, r * .8], [y - h, r * .97, r * .97], [y - h * .5, r * 1.04, r * 1.04], [y + h * .5, r * 1.04, r * 1.04], [y + h, r * .97, r * .97], [y + h, r * .8, r * .8]], { n: 13, w, ...o, x: o.x === undefined ? s * AX : o.x });
  const arm = (s, col) => { loft([[EY + .06, 0, 0], [EY + .055, .036, .036], [EY, .042, .042], [EY - .06, .043, .043], [WY + .05, .035, .036], [WY, .029, .033], [WY - .03, .024, .034], [WY - .05, 0, 0]], { x: s * AX, n: 11, w: p => p[1] > EY - .06 ? wArm(s)(p) : wWrist(s)(p), col, pat: 'skin', vy: true }); };
  const hand = (s, col, pad) => {
    const q = side(s), X = s * AX, h = BI['hand' + q], a = BI['fa' + q], b = BI['fb' + q], o = { col, pat: pad ? 'fur' : 'skin' };
    ball([X, WY - .046, 0], [.021, .05, .040], { ...o, e: .8, rows: 7, n: 10, w: h });
    if (pad) ball([X - s * .014, WY - .05, 0], [.012, .026, .024], { col: pad, pat: 'skin', rows: 5, n: 8, w: h, line: 0 });
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * .0205, y = WY - .078 + z * .25, r = i === 3 ? .0108 : .0122, l = i === 3 ? .86 : 1;
      loft([[y + .02, 0, 0], [y + .012, r, r], [y - .012, r, r], [y - .034 * l, r, r], [y - .044 * l, r, r], [y - .054 * l, r, r], [y - .072 * l, r * .95, r * .95], [y - .081 * l, r * .62, r * .62], [y - .085 * l, 0, 0]],
        { ...o, x: X, z, n: 7, w: p => { const u = ss(y + .012, y - .012, p[1]), v = ss(y - .034, y - .054, p[1]); return [h, 1 - u, a, u * (1 - v), b, u * v]; } });
    }
    tube([[X - s * .002, WY - .024, -.022], [X - s * .008, WY - .048, -.040], [X - s * .012, WY - .068, -.047], [X - s * .014, WY - .082, -.047]], t => lerp(.0155, .0118, t), { ...o, n: 7, w: BI['th' + q] });
  };
  const pants = (s, r, end, o) => {
    const [a, b, c] = r, R0 = y => y > KY ? lerp(b, a, ss(KY - .02, HY - .04, y)) : lerp(b, c, ss(KY, FY + .06, y) * 0 + (KY - y) / (KY - FY)), R = o.form ? y => o.form(y, R0(y)) : R0, q = [[HY + a * .95, 0, 0], [HY + a * .8, a * .58, a * .58], [HY + a * .5, a * .85, a * .88], [HY + .01, a * .98, a * 1.05]];
    for (const y of ringe([HY - .06, HY - .13, HY - .2, KY + .09, KY + .05, KY + .02, KY - .01, KY - .05, KY - .1, KY - .16, KY - .22], o.ys)) if (y > end + .012) q.push([y, R(y), R(y) * (y > KY ? 1.04 : 1)]);
    q.push([end + .006, R(end), R(end)], [end, R(end) * .94, R(end) * .94], [end + .008, R(end) * .7, R(end) * .7], [end + .02, 0, 0]);
    loft(q, { x: s * LX, n: 14, w: wLeg(s), vy: true, ...o }); return R;
  };
  const pelvis = (o, top = .93, lift = 0) => { const q = [[.688, 0, 0], [.692, .05, .06]]; for (const y of [.70, .72, .75, .79, .83, .87, top]) { const t = table(BODY, y); q.push([y, t[1] + lift, t[2] + lift]); } q.push([top + .01, 0, 0]); loft(q, { n: 22, e: .9, w: p => wTorso(p), vy: true, ...o }); };
  const boot = (s, top, r, col, sole, o = {}) => {
    const X = s * LX, w = wBoot(s), f = wFoot(s), pt = o.pat || 'gloss', rt = r * (o.flare || 1.06);
    loft([[.03, 0, 0], [.035, .044, .05], [.08, .05, .056], [FY + .02, r * .93, r * .98], [FY + .07, r * .94, r * .96], [lerp(FY + .07, top, .5), lerp(r, rt, .5), lerp(r, rt, .5)], [top - .012, rt, rt], [top, rt * 1.0, rt * 1.0], [top + .003, rt * .9, rt * .9], [top - .014, rt * .8, rt * .8], [top - .02, 0, 0]], { x: X, n: 14, w, col, pat: pt, vy: true });
    ball([X, .058, -.05], [.056, .062, .142], { e: .84, rows: 8, n: 16, w: f, col, pat: pt, m: new THREE.Matrix4() , fn: p => { const k = ss(.04, -.12, p[2]); p[1] = p[1] > 0 ? p[1] * lerp(1.15, .84, k) : Math.max(p[1], -.042); p[0] *= 1 + .1 * k; } });
    loft([[0, 0, 0], [0, .025, .068], [0, .04, .108], [0, .05, .137], [.004, .058, .146], [.024, .059, .147], [.028, .05, .138], [.028, 0, 0]], { x: X, z: -.05, n: 18, e: .8, w: f, col: sole, pat: 'cloth', fn: p => { const k = ss(.04, -.12, p[2]); p[0] = X + (p[0] - X) * (1 + .1 * k); } });
    if (o.cuff) cuff(s, top - .014, .016, rt * 1.02, w, { x: X, col: o.cuff, pat: 'cloth' });
  };
  const button = (lift, a, y, col, r = .009) => patch(lift, a, y, [r, r, .006], { col, e: 1, rows: 4, n: 8, pat: 'gloss', line: .5 });
  const neck = () => loft([[1.2, 0, 0], [1.21, .062, .06], [1.28, .056, .056], [1.34, .056, .058], [1.41, .062, .066], [1.42, 0, 0]], { n: 14, w: wNeck, col: mixc(skin, '#8a3a20', .12), pat: 'skin', line: .6 });
  const collar = (lift, col, pt, h = .05, open = .5) => { // Kragenflügel
    for (const s of [-1, 1]) { const rows = []; for (let i = 0; i <= 5; i++) { const t = i / 5, row = []; for (let j = 0; j <= 9; j++) { const a = s * lerp(open * .55, PI, j / 9), k = j < 3 ? 1 + (1 - j / 3) * .35 : 1, up = [0, .6, 1, 1, .5, 0][i], ou = [.0, .004, .010, .020, .034 * k, .042 * k][i], y = 1.262 + up * h * .55 - (i > 3 ? h * .55 * k * (i - 3) * .5 : 0); row.push([Math.sin(a) * (.072 + ou + lift), y, -Math.cos(a) * (.07 + ou + lift)]); } rows.push(row); }
      grid(rows, false, { col, pat: pt, w: p => [2, 1], flip: false }); grid(rows.map(r => r.map(p => [p[0] * .97, p[1] - .004, p[2] * .97])).reverse(), false, { col, pat: pt, w: 2, flip: true, line: 0 }); }
  };

  /* Kopf */
  const G = (nx, ny, fn, o) => { const rows = []; for (let i = 0; i <= ny; i++) { const p = -PI / 2 + PI * i / ny, row = []; for (let j = 0; j <= nx; j++) { const a = PI + (j % nx) / nx * TAU; row.push(fn(dirOf(a, i === 0 || i === ny ? Math.sign(p) * PI / 2 : p), i, j)); } rows.push(row); } grid(rows, true, o); };
  const shell = (nx, ny, th, o) => { const T = []; G(nx, ny, (d, i, j) => { const t = th(d); (T[i] = T[i] || [])[j] = t; return headPt(d, t); }, { w: 4, ...o, skip: (i, j) => Math.max(T[i][j], T[i + 1][j], T[i][j + 1], T[i + 1][j + 1]) < -.012 }); };
  const blush = mixc(skin, '#d2492c', look.skin > 3 ? .28 : .34), ink = '#2a1b17';
  function head() {
    G(36, 26, d => headPt(d), { col: p => { const x = Math.abs(p[0]) - .098, y = p[1] - 1.482, k = p[2] < 0 ? Math.exp(-(x * x + y * y) / .0011) : 0; return mixc(skin, blush, k); }, pat: 'skin', w: 4 });
    for (const s of [-1, 1]) {
      const f = (y, p, t, b) => { const d = dirOf(s * y, p), q = headPt(d, t); return { p: q, m: face(q, d), b }; };
      const ear = f(PI / 2 + .08, -.08, .003); if (HS !== 'lang' && HU !== 'baerenkapuze') ball([0, 0, 0], [.024, .036, .017], { m: ear.m, col: mixc(skin, blush, .35), pat: 'skin', rows: 6, n: 9, w: 4 });
      const e = f(.40, -.075, -.001); ball([0, 0, 0], [.0205, .031, .008], { m: e.m, col: ink, pat: 'flat', rows: 8, n: 12, w: BI.eyes, line: 0 });
      ball([-.006, .011, .008], [.0072, .0085, .003], { m: e.m, col: '#fff6e2', pat: 'flat', rows: 4, n: 8, w: BI.eyes, line: 0 });
      ball([.007, -.012, .0075], [.0036, .004, .002], { m: e.m, col: '#e9d3b4', pat: 'flat', rows: 4, n: 6, w: BI.eyes, line: 0 });
      tube([.24, .33, .43, .54].map((y, i) => headPt(dirOf(s * y, [.215, .25, .25, .205][i]), .003)), t => .0062 - .0025 * t, { col: mixc(hair, '#2a1b17', .35), pat: 'flat', n: 6, w: BI.brows, line: 0 });
    }
    const n = headPt(dirOf(0, -.2), .006); ball(n, [.022, .019, .02], { col: mixc(skin, blush, .62), pat: 'skin', rows: 7, n: 10, w: 4, line: .35 });
    tube([-.19, -.12, 0, .12, .19].map((y, i) => headPt(dirOf(y, [-.415, -.458, -.483, -.458, -.415][i]), .001)), t => .0052 - .0018 * Math.abs(t * 2 - 1), { col: '#6b2a20', pat: 'flat', n: 6, w: BI.mouth, line: 0 });
    const g = headPt(dirOf(0, -.47), -.001); ball([0, 0, 0], [.024, .021, .007], { m: face(g, dirOf(0, -.35)), col: '#5a1f1a', pat: 'flat', rows: 6, n: 10, w: BI.gape, line: 0 });
  }
  /* Frisuren: cover 'none' | 'hat' | 'hood' | 'krone' (Haar oben sichtbar, aber flach) */
  const HL = [[0, .47], [.55, .43], [.9, .31], [1.2, .10], [1.45, .0], [1.75, -.14], [2.1, -.48], [2.5, -.68], [PI, -.76]];
  const line = d => table(HL, Math.acos(clamp(-d[2] / (Math.hypot(d[0], d[2]) || 1), -1, 1)))[1];
  function bart() { // Vollbart mit Schnurrbart
    const o = { col: hair, pat: 'hair', w: 4 }, rand = [[0, -.60], [.30, -.56], [.55, -.36], [.9, -.24], [1.25, -.06], [1.6, .02]];
    shell(44, 34, d => { const a = Math.acos(clamp(-d[2] / (Math.hypot(d[0], d[2]) || 1), -1, 1)); if (a > 1.62 && d[1] > -.93) return -.03;
      return lerp(-.03, .022 + .030 * ss(-.5, -.85, d[1]) * ss(1.3, .2, a) + .004 * Math.sin(d[0] * 26), ss(.07, -.09, d[1] - table(rand, a)[1])); }, o);
    for (const s of [-1, 1]) tube([[.015, -.315], [.12, -.345], [.25, -.345], [.37, -.27]].map(([y, p]) => headPt(dirOf(s * y, p), .010)), t => .0165 * (1 - .75 * t * t), { ...o, n: 7 });
  }
  function hairdo(style, cover) {
    const krone = cover === 'krone', hat = cover !== 'none' && !krone, hood = cover === 'hood', o = { col: hair, pat: 'hair', w: 4 }, rnd = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(77), lim = .20;
    const T = { kurz: .026, strubbel: .026, locken: .03, lang: .024, dutt: .017 }[style];
    const cut = (d, t) => hood ? Math.min(t, .008) : krone ? lerp(t, Math.min(t, .012), ss(.18, .36, d[1])) : hat ? lerp(t, Math.min(t, .010), ss(lim - .12, lim + .06, d[1])) : t;
    shell(36, 26, d => {
      let l = line(d), t = T; if (hood && d[2] > -.2) return -.02;
      if (style === 'lang') l += .10 * Math.exp(-((d[0] / .16) ** 2)) * (d[2] < 0 ? 1 : 0) - .05; // Mittelscheitel
      if (style === 'kurz') { l -= .10 * Math.sin(d[0] * 3 + .7) * ss(-.1, -.75, d[2]); t += .026 * Math.exp(-(((d[0] - .25) / .5) ** 2) - (((d[2] + .55) / .45) ** 2)) * ss(.3, .7, d[1]); if (d[2] > 0) t -= .012 * ss(0, -.5, d[1]); }
      if (style === 'lang') t -= .010 * Math.exp(-((d[0] / .05) ** 2)) * ss(-.2, .4, d[1]);
      return cut(d, lerp(-.030, t, ss(l - .10, l + .13, d[1])));
    }, o);
    const lock = (y, p, len, r, dy, dp, curl = 0) => { const q = []; for (let i = 0; i < 5; i++) { const t = i / 4; q.push(headPt(dirOf(y + dy * t, p + dp * t), (hat ? .004 : .014) + len * t + curl * Math.sin(t * PI))); } tube(q, t => r * (1 - .82 * t * t), { ...o, n: 7 }); };
    if (style === 'strubbel') {
      if (!hood) for (let i = 0; i < 44; i++) { const y = i * 2.39996, a = Math.abs(((y + PI) % TAU + TAU) % TAU - PI), p = Math.asin(lerp(-.5, .985, (i + .5) / 44)); if (Math.sin(p) < table(HL, a)[1] + .16 || (hat && p > .02) || (krone && p > .16)) continue; lock(y, p, hat ? .022 : .048, hat ? .026 : .038, (rnd() - .5) * .5, (hat ? -.25 : -.10) - .28 * rnd()); }
      for (const [y, dy] of [[-.5, .2], [-.18, .22], [.12, .25], [.42, .16]]) lock(y, hat || krone ? .46 : .60, .004, .024, dy, hat || krone ? -.12 : -.24, .008);
    }
    if (style === 'kurz' && !hood && !krone) for (const [y, dy, p, dp, r] of [[-.75, .55, .95, -.40, .040], [-.40, .55, .93, -.36, .044], [0, .52, .92, -.36, .044], [.42, .46, .90, -.42, .040], [2.7, .3, 1.25, -.35, .034], [-2.4, -.3, 1.2, -.4, .034]]) if (!hat) lock(y, p, .012, r, dy, dp, .014);
    if (style === 'locken') {
      const n = hood ? 0 : 58; for (let i = 0; i < n; i++) { const p = Math.asin(lerp(-.62, .98, (i + .5) / n)), y = i * 2.39996, a = Math.abs(((y + PI) % TAU + TAU) % TAU - PI), l = table(HL, a)[1]; if (Math.sin(p) < l + .1 || (hat && Math.sin(p) > .02) || (krone && Math.sin(p) > .24)) continue; const r = .040 + rnd() * .012; ball(headPt(dirOf(y, p), hat ? .010 : .026), [r, r, r], { ...o, rows: 6, n: 8 }); }
      if (hat) for (const y of hood ? [-.42, -.14, .16, .44] : [-.62, .62]) { const r = hood ? .024 : .026; ball(headPt(dirOf(y, hood ? .47 : .30), .006), [r, r, r], { ...o, rows: 6, n: 8 }); }
    }
    if (style === 'lang') {
      const w = p => { const k = ss(1.36, 1.14, p[1]) * .85; return [4, 1 - k, 2, k]; };
      if (hood) for (const s of [-1, 1]) tube([.62, .70, .74].map((y, i) => headPt(dirOf(s * y, .34 - i * .3), .006)), .017, { ...o, n: 8 });
      else { // Haarvorhang von Schläfe zu Schläfe, hinten länger
        const g = 1.02, top = hat ? 1.572 : 1.69, R = [[0, .92], [.05, .985], [.18, 1.05], [.4, 1.06], [.6, 1.0], [.8, .97], [.93, .93], [1, .86]], rows = [];
        const at = (u, a, d) => { const f = ss(.9, 2.3, Math.abs(a - 0) > PI ? 0 : PI - Math.abs(a)), y0 = lerp(1.285, 1.065, f), y = lerp(top, y0, u), hd = Math.sqrt(Math.max(.02, 1 - ((Math.max(y, HC) - HC) / .225) ** 2)), k = table(R, u)[1] * hd + d; return [Math.sin(a) * (.186 * k) * (1 - .10 * u * (1 - f)), y + .010 * Math.sin(a * 17) * ss(.8, 1, u), Math.cos(a) * .190 * k + .012 * u * f + .004 * Math.sin(a * 21) * u]; };
        for (let i = 0; i <= 12; i++) { const row = []; for (let j = 0; j <= 30; j++) row.push(at(i / 12, lerp(-PI + g, PI - g, j / 30), 0)); rows.push(row); }
        for (let i = 12; i >= 2; i -= 2) { const row = []; for (let j = 0; j <= 30; j++) row.push(at(i / 12, lerp(-PI + g + .03, PI - g - .03, j / 30), i === 12 ? -.12 : -.19)); rows.push(row); }
        grid(rows, false, { ...o, w });
        for (const s of [-1, 1]) tube([0, .1, .25, .4, .55, .7, .85, .97].map(u => at(u, s * (PI - g - .02), -.06)), t => .020 * (1 - .5 * t * t), { ...o, n: 7, w });
      }
    }
    if (style === 'dutt') {
      const p = hat || krone ? [0, 1.45, .195] : [0, 1.752, .105]; if (!hood) { ball(p, [.068, .062, .062], { ...o, rows: 9, n: 14 }); const c = v3(...p), d = c.clone().sub(v3(0, HC, 0)).normalize(), m = c.addScaledVector(d, -.034), q = []; const u = v3(1, 0, 0), k = d.clone().cross(u); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; q.push(m.clone().addScaledVector(u, Math.cos(a) * .054).addScaledVector(k, Math.sin(a) * .054).toArray()); } tube(q, .011, { col: '#c4663a', w: 4, closed: true, n: 6 }); }
    }
    if (hood && style !== 'locken' && style !== 'strubbel') for (const [y, dy] of [[-.34, -.12], [-.05, .18], [.26, .22]]) lock(y, .56, .002, .026, dy, -.16, .004);
  }
  const hatW = p => [4, 1];
  // Hut aus Ringen [h über Kopfmitte, r, vor/zurück], leicht nach hinten gekippt
  const hat = (rings, tilt, o) => { const m = new THREE.Matrix4().makeTranslation(0, HC, 0).multiply(new THREE.Matrix4().makeRotationX(tilt)); loft(rings.map(r => [r[0], r[1], r[1] * (r[3] || 1), 0, r[2] || 0]), { n: 28, w: BI.hat, ...o, m }); return m; };

  /* ---------- Kleidung aus Einzelteilen ---------- */
  const both = f => { f(1); f(-1); };
  const HS = window.BODIES.hair[look.hair].id, HU = look.hut, OT = look.oberteil, HO = look.hose, ST = look.stiefel, TA = look.tasche, KE = look.kescher;
  const kin = (...n) => { const s = n.map(x => STAMM[x][look[x]]); return !!s[0] && s.every(x => x === s[0]); }; // stammen aus demselben klassischen Outfit
  const kapuze = HU === 'baerenkapuze', { lage, stern, zacke, juwel, mond } = zier(THREE, B);
  const glocke = y => table(BODY, Math.max(y, .80)), OB = OBER[OT], lang = !!OB.lang;
  const aussen = y => { if (y < OB.hem) return [.190, .135]; const t = lang ? glocke(y) : table(BODY, y); return [t[1] + OB.lf(y), t[2] + OB.lf(y)]; }; // Außenmaß des Oberteils
  const qe = x => Math.sign(x) * Math.pow(Math.abs(x), .9);
  const um = (T, a, y, d = 0) => { const t = T(y); return [qe(Math.sin(a)) * (t[1] + d), y, -qe(Math.cos(a)) * (t[2] + d)]; }; // a ab vorne, + rechts
  const reifen = (T, y, r, o, d = 0) => tube(Array.from({ length: 30 }, (_, i) => um(T, i / 30 * TAU, y, d)), r, { closed: true, n: 6, w: wCoat, line: .6, ...o });
  // Mantel: hem Saumhöhe, lf Abstand zum Körper; gibt die Ringfunktion zurück
  const mantel = (hem, lf, o) => {
    const T = y => { const t = glocke(y); return [y, t[1] + lf(y), t[2] + lf(y)]; }, r = [[hem + .06, ...T(hem + .06).slice(1).map(v => v - .028)], [hem + .004, ...T(hem).slice(1).map(v => v - .013)], [hem - .002, ...T(hem).slice(1).map(v => v - .005)]], n = Math.round((1.262 - hem) / .042);
    for (let i = 0; i <= n; i++) r.push(T(lerp(hem + .004, 1.262, i / n))); r.push([1.262, .05, .05]);
    loft(r, { n: 30, e: .9, w: wCoat, vy: true, ...o }); return T; };
  // Schulterkragen, liegt über den Ärmelansätzen; vorn und hinten tiefer
  const schulter = (o, tief = .07, k = 1) => loft([[1.225, .080, .076], [1.30, .090, .088], [1.314, .108, .104], [1.302, .138, .122], [1.282, .172, .140], [1.254, .200 * k, .154], [1.218, .216 * k, .166], [1.198, .211 * k, .162], [1.206, .185, .140]], { n: 32, w: 2, ...o, fn: p => { const l = Math.hypot(p[0], p[2]) || 1, c = Math.abs(p[0] / l); p[1] -= (1 - c) * tief * ss(.11, .19, l + .02 * (1 - c)); } });
  const schulterRand = (r, o, tief = .07, k = 1) => tube(Array.from({ length: 32 }, (_, i) => { const a = i / 32 * TAU, x = Math.sin(a) * .216 * k, z = -Math.cos(a) * .166, l = Math.hypot(x, z), c = Math.abs(x / l); return [x, 1.212 - (1 - c) * tief * ss(.11, .19, l + .02 * (1 - c)), z]; }), r, { closed: true, n: 6, w: 2, line: .6, ...o });
  const armhaut = s => { arm(s, skin); hand(s, skin); };

  neck(); head(); if (look.bart) bart();
  hairdo(HS, HU === 'keiner' ? 'none' : kapuze ? 'hood' : HU === 'krone' ? 'krone' : 'hat');

  /* Hose und Stiefel */
  const H = HOSEN[HO], S = STIEFEL[ST], gleich = kin('hose', 'stiefel'), fell = '#94613a', fell2 = '#deb983', felldk = '#7c4e2d', latzUeber = HO === 'wathose' && OT === 'karohemd';
  if (!(OT === 'baerenfell' && HO === 'baerenhose')) { pelvis({ col: H.col, pat: H.pat || 'cloth' }, ...(H.bund || [])); if (!lang && OT !== 'karohemd' && OT !== 'baerenfell' && HO === 'baerenhose') ball([0, .752, .172], [.050, .048, .044], { col: fell, pat: 'fur', w: BI.tail, rows: 8, n: 12 }); }
  both(s => {
    const X = s * LX, r = H.r.slice(), o = { col: H.col, pat: H.pat || 'cloth' }; let end = H.end; if (!kin('hose', 'oberteil')) r[0] = Math.min(r[0], .098);
    if (!gleich) { if (S.hoch) { end = S.hoch - .07; o.form = (y, q) => lerp(q, Math.min(q, S.innen), ss(S.hoch + .050, S.hoch + .012, y)); o.ys = [.05, .034, .018, .004, -.02].map(d => S.hoch + d); } // im Schaft
      else { end = S.saum; o.form = (y, q) => Math.max(q, lerp(q, S.weit, ss(.34, .22, y))); } } // über dem Schuh
    const R = pants(s, r, end, o), w = wLeg(s), frei = Math.max(end, S.hoch && !gleich ? S.hoch : 0) + .012;
    const seite = (x, br, col, pat, a = 0) => { const p = []; for (let y = HY - .015; y > frei; y -= .05) p.push([X + s * (R(y) + .001) * Math.cos(a), y, (R(y) + .001) * Math.sin(a)]); p.push([X + s * (R(frei) + .001) * Math.cos(a), frei, (R(frei) + .001) * Math.sin(a)]); tube(p, br, { n: 6, flat: .4, up: [1, 0, 0], col, pat, w, line: .4 }); };
    if (HO === 'jeans' && !S.hoch) cuff(s, end + .035, .032, gleich ? .080 : Math.max(.080, S.weit + .004), w, { x: X, col: '#9db4c2', pat: 'rib' });
    if (HO === 'wathose') { ball([0, 0, 0], [.050, .066, .012], { m: face([X, KY + .015, -R(KY) - .001], [0, 0, -1]), e: .6, rows: 6, n: 12, w, col: '#565b34', pat: 'gloss' }); if (!S.hoch) cuff(s, end + .012, .012, R(end) + .003, w, { x: X, col: '#565b34', pat: 'gloss' }); }
    if (HO === 'kapitaenshose') seite(0, .0105, '#d9ab45', 'gloss');
    if (HO === 'sternenhose') { for (const [y, a, q] of [[.66, .35, .020], [.555, -.25, .026], [.47, .5, .018], [.40, -.1, .022]]) if (y > frei + .02) { const n = [s * Math.cos(a), 0, -Math.sin(a)]; stern(lage([X + n[0] * (R(y) + .003), y, n[2] * (R(y) + .003)], n, y * 20), q, '#ffd76a', { w, pat: 'leucht' }); } if (!S.hoch) cuff(s, end + .012, .010, R(end) + .003, w, { x: X, col: '#f0bf4c', pat: 'goldk' }); }
    if (HO === 'drachenhose') { const m = face([X, KY + .012, -R(KY) - .004], [0, 0, -1]); ball([0, 0, 0], [.050, .060, .022], { m, e: .8, rows: 7, n: 12, w, col: '#e9ae3a', pat: 'goldk' }); zacke([X, KY + .028, -R(KY) - .020], [0, .55, -1], .042, .014, '#fff0c4', { w, pat: 'gloss' }); for (const y of [.62, .56]) zacke([X + s * R(y), y, 0], [s, .5, .15], .034, .012, '#e9ae3a', { w, pat: 'goldk' }); }
    if (HO === 'koenigshose') { seite(0, .0085, '#f0bb3e', 'goldk', .16); seite(0, .0085, '#f0bb3e', 'goldk', -.16); if (!S.hoch) cuff(s, end + .014, .013, R(end) + .004, w, { x: X, col: '#f0bb3e', pat: 'goldk' }); }

    const f = wFoot(s), bw = wBoot(s);
    if (ST === 'gummistiefel') boot(s, .33, .066, '#53694b', '#3c3a2c', { cuff: '#c9b480' });
    if (ST === 'schnuerstiefel') { boot(s, .20, .062, '#a0683a', '#3a2a20', { pat: 'cloth' }); for (let i = 0; i < 3; i++) tube([[-.022, 0], [0, .005], [.022, 0]].map(q => [X + q[0], .118 + q[1] - i * .011, -.066 - i * .027]), .0042, { col: '#f3e3b8', w: f, n: 5, line: 0 }); }
    if (ST === 'regenstiefel') boot(s, .31, .069, '#3f7480', '#e8dcc0', { cuff: '#e8dcc0', flare: 1.12 });
    if (ST === 'winterstiefel') boot(s, .19, .060, '#6d4630', '#d9c39a', { cuff: '#efe0bf', pat: 'cloth' });
    if (ST === 'foersterstiefel') boot(s, .40, .068, '#5f3d28', '#33241c', { flare: 1.12, cuff: '#7d5438' });
    if (ST === 'sandalen') {
      const so = '#f0e4c8', le = '#8a5630';
      loft([[.05, 0, 0], [.06, .040, .044], [.105, .046, .050], [.130, .0465, .049], [.133, .0465, .049], [.150, .047, .048], [.153, .047, .048], [.22, .052, .052], [.225, 0, 0]], { x: X, n: 14, w: bw, vy: true, col: p => p[1] > .1315 && p[1] < .1515 ? '#c4553a' : so, pat: 'rib' });
      ball([X, .060, -.048], [.049, .046, .124], { e: .88, rows: 8, n: 16, w: f, pat: 'rib', col: p => p[2] < -.135 ? '#d3bd8c' : so, fn: p => { const k = ss(.04, -.12, p[2]); p[1] = p[1] > 0 ? p[1] * lerp(1.15, .80, k) : Math.max(p[1], -.034); p[0] *= 1 + .1 * k; } });
      loft([[0, 0, 0], [0, .027, .070], [0, .042, .110], [0, .053, .140], [.005, .060, .149], [.026, .060, .149], [.031, .052, .140], [.031, 0, 0]], { x: X, z: -.05, n: 18, e: .8, w: f, col: (p, i) => i < 5 ? '#4a3226' : '#b98553', pat: 'cloth', fn: p => { const k = ss(.04, -.12, p[2]); p[0] = X + (p[0] - X) * (1 + .1 * k); } });
      const riemen = (z, h, br, x = .058) => tube(Array.from({ length: 9 }, (_, i) => { const a = lerp(-1.62, 1.62, i / 8); return [X + Math.sin(a) * x, .030 + Math.max(0, Math.cos(a)) * h, z + (1 - Math.cos(a)) * .006]; }), br, { flat: .32, up: [0, 1, 0], n: 8, col: le, w: f, line: .7 });
      riemen(-.118, .070, .022, .061); riemen(-.062, .084, .017, .060); ball([X + s * .050, .078, -.118], [.007, .010, .010], { col: '#d9b45c', pat: 'gloss', rows: 4, n: 7, w: f, line: .5 });
      tube([-1.4, -.7, 0, .7, 1.4].map(a => [X + Math.sin(a) * .052, .095 - .02 * Math.abs(a), .005 + Math.cos(a) * .056]), .011, { flat: .35, up: [0, 0, 1], n: 7, col: le, w: bw, line: .7 });
    }
    if (ST === 'baerentatzen') {
      if (HO !== 'baerenhose') loft([[.05, 0, 0], [.055, .060, .062], [.10, .068, .070], [.15, .070, .070], [.19, .073, .073], [.205, .070, .070], [.204, .056, .056], [.17, .052, .052], [.16, 0, 0]], { x: X, n: 14, w: bw, col: (p, i) => i > 3 ? felldk : fell, pat: 'fur', vy: true });
      ball([X, .066, -.05], [.074, .070, .142], { e: .86, rows: 9, n: 16, col: fell, pat: 'fur', w: f, fn: p => { if (p[1] < 0) p[1] = Math.max(p[1], -.046); } }); loft([[0, 0, 0], [0, .029, .062], [0, .046, .098], [0, .058, .124], [.012, .066, .134], [.03, .06, .128], [.03, 0, 0]], { x: X, z: -.05, n: 16, e: .9, col: felldk, w: f });
      for (const i of [-1, 0, 1]) ball([X + i * .034, .064, -.182 + Math.abs(i) * .012], [.014, .013, .013], { col: fell2, rows: 5, n: 7, w: f, line: .5 });
    }
    if (ST === 'kapitaensstiefel') { boot(s, .37, .066, '#2c2f3b', '#17171c', { flare: 1.10, cuff: '#d9ab45' }); tube(Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU; return [X + Math.sin(a) * .066, .150 + .010 * Math.cos(a), -Math.cos(a) * .070 - .004]; }), .0085, { closed: true, n: 6, col: '#4a3a34', pat: 'gloss', w: bw, line: .6 }); ball([X + s * .064, .150, -.020], [.008, .016, .016], { col: '#e6bb55', pat: 'gloss', e: .6, rows: 5, n: 8, w: bw, line: .5 }); }
    if (ST === 'sternenstiefel') {
      boot(s, .30, .066, '#2c3180', '#e2ab3c', { pat: 'himmel', flare: 1.10 }); cuff(s, .292, .013, .0755, bw, { x: X, col: '#f0bf4c', pat: 'goldk' });
      tube([[X, .058, -.165], [X, .066, -.200], [X, .088, -.226], [X, .114, -.228], [X, .126, -.210]], t => .036 * (1 - .78 * t), { col: '#2c3180', pat: 'himmel', n: 9, w: f }); ball([X, .130, -.200], [.013, .013, .013], { col: '#ffdc72', pat: 'leucht', rows: 6, n: 8, w: f, line: .6 });
      stern(lage([X + s * .071, .215, 0], [s, 0, 0], .3), .030, '#ffdc72', { w: bw, pat: 'leucht' });
    }
    if (ST === 'drachenstiefel') {
      boot(s, .36, .067, '#17774b', '#0d3f2c', { pat: 'schupp', flare: 1.10 }); cuff(s, .350, .013, .0755, bw, { x: X, col: '#f0b43a', pat: 'goldk' });
      for (const i of [-1, 0, 1]) { ball([X + i * .034, .052, -.172 + Math.abs(i) * .014], [.019, .022, .024], { col: '#1c8a58', pat: 'schupp', rows: 6, n: 8, w: f, line: .6 }); tube([[X + i * .036, .056, -.186 + Math.abs(i) * .014], [X + i * .040, .050, -.210 + Math.abs(i) * .014], [X + i * .042, .026, -.226 + Math.abs(i) * .014]], t => .0125 * (1 - .78 * t), { col: '#f6c654', pat: 'goldk', n: 7, w: f, line: .7 }); }
      for (const [y, l] of [[.30, .046], [.235, .038], [.175, .030]]) zacke([X + s * .064, y, .022], [s, .75, .35], l, .012, '#f0b43a', { w: bw, pat: 'goldk' });
    }
    if (ST === 'koenigsstiefel') {
      boot(s, .34, .067, '#8d1430', '#e2a934', { pat: 'samt', flare: 1.08 }); cuff(s, .335, .026, .082, bw, { x: X, col: '#f6f0e4', pat: 'hermelin' });
      tube(Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU; return [X + Math.sin(a) * .066, .148 + .012 * Math.cos(a), -Math.cos(a) * .070 - .004]; }), .0085, { closed: true, n: 6, col: '#f0b83c', pat: 'goldk', w: bw, line: .6 }); juwel(lage([X, .108, -.098], [0, 1, -.8]), .021, '#e3123a', { w: f }); tube(Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU; return [X + Math.sin(a) * .024, .107 + Math.cos(a) * .014, -.098 + Math.cos(a) * .018]; }), .0052, { closed: true, n: 5, col: '#f0b83c', pat: 'goldk', w: f, line: .6 });
    }
  });

  /* Oberteile */
  const latz = d => { // Brustlatz der Wathose
    const lf = d, dk = '#565b34'; garment(.80, 1.085, lf, { col: H.col, pat: 'gloss' }); band(1.078, .013, lf, { col: dk, pat: 'gloss' }); };
  const wat = HO === 'wathose';
  if (OT === 'anglerweste') {
    const shirt = '#ecd9b2', vest = '#8b8349', dark = '#6f6839', vl = OB.lf;
    garment(.83, 1.27, .006, { col: shirt }); if (!kapuze) collar(0, shirt, 'cloth'); if (wat) { latz(y => .012); both(s => { tube([1.24, 1.2, 1.15, 1.09].map(y => surf(.014, s * .20, y).p), .0095, { col: '#4a3226', n: 6, w: wTorso, flat: .5, up: [0, 0, 1] }); patch(.020, s * .20, 1.075, [.013, .016, .008], { col: '#d9b45c', pat: 'gloss' }); }); }
    { const rows = [], g = .30, f = y => { const t = table(BODY, y); return [y, t[1] + vl(y), t[2] + vl(y)]; }; const r = [[.80, ...f(.80).slice(1).map(v => v - .012)], f(.796)]; for (const y of [.80, .84, .89, .95, 1.01, 1.07, 1.13, 1.175, 1.205, 1.232]) r.push(f(y)); r.push([1.236, ...f(1.236).slice(1).map(v => v - .012)]);
      loft(r, { n: 28, e: .88, arc: [-PI + g, PI - g], w: wTorso, col: vest, vy: true });
      loft(r.map(q => [q[0], q[1] - .010, q[2] - .010]), { n: 28, e: .88, arc: [-PI + g, PI - g], w: wTorso, col: dark, flip: true, line: 0 });
      both(s => strap(vl, [[s * .30, .80], [s * .30, .86], [s * .29, .93], [s * .29, 1.0], [s * .30, 1.07], [s * .32, 1.14], [s * .40, 1.20], [s * .55, 1.235]], .0085, { col: dark })); }
    both(s => {
      for (const [a, y, w, h] of [[.72, .875, .046, .044], [.70, 1.045, .038, .034]]) { patch(vl, s * a, y, [w, h, .017], { col: vest }); patch(y => vl(y) + .010, s * a, y + h * .62, [w * 1.06, h * .40, .013], { col: dark }); button(y => vl(y) + .021, s * a, y + h * .5, '#d9b45c', .007); }
      sleeve(s, [.064, .058, .056], .905, { col: shirt }); cuff(s, .912, .020, .061, wArm(s), { col: shirt }); armhaut(s);
    });
    patch(vl, -.62, 1.135, [.020, .015, .010], { col: '#f1e6cb', pat: 'fur' });
  }
  if (OT === 'karohemd') {
    const red = '#b8412e', lf = OB.lf, lb = y => lf(y) + (latzUeber ? .010 : 0);
    garment(.865, 1.265, lf, { col: red, pat: 'plaid' });
    if (latzUeber) { latz(y => .034); patch(.036, 0, .995, [.052, .036, .013], { col: H.col, pat: 'gloss' }); patch(.046, 0, 1.022, [.055, .012, .010], { col: '#565b34', pat: 'gloss' }); band(.862, .012, .034, { col: '#565b34', pat: 'gloss' }); }
    else { band(.868, .020, y => .026, { col: '#5b3a26', pat: 'gloss' }); patch(.03, 0, .868, [.022, .018, .010], { col: '#d9b45c', pat: 'gloss' }); }
    garment(1.17, 1.285, y => .012, { col: '#efe2c6' }); if (!kapuze) collar(.012, red, 'plaid', .055, .62);
    for (let i = 0; i < (latzUeber ? 1 : 3); i++) button(lf, .0, 1.12 - i * .075, '#f3e3b8');
    both(s => {
      const P = [[s * .62, .88], [s * .56, .96], [s * .56, 1.04], [s * .60, 1.12], [s * .72, 1.18], [s * 1.0, 1.225], [s * 1.6, 1.243], [s * 2.2, 1.225], [s * 2.55, 1.16], [s * 2.85, 1.07], [s * 3.12, .97], [s * 3.3, .88]];
      if (latzUeber) { strap(y => lerp(.036, lf(y), ss(1.08, 1.16, y)), [[s * .40, 1.055], [s * .44, 1.10], ...P.slice(3, 9), [s * 2.75, 1.10], [s * 2.85, 1.055]], .0125, { col: '#4a3226', n: 6 }); patch(.042, s * .40, 1.062, [.016, .020, .010], { col: '#d9b45c', pat: 'gloss' }); }
      else { strap(lf, P, .0125, { col: '#4a3226', n: 6, flat: 1 }); patch(lf, s * .60, .905, [.016, .020, .012], { col: '#d9b45c', pat: 'gloss' }); }
      sleeve(s, [.074, .067, .058], .775, { col: red, pat: 'plaid' }); cuff(s, .785, .022, .058, wArm(s), { col: '#96321f', pat: 'plaid' }); armhaut(s);
    });
  }
  if (OT === 'regenjacke') {
    const y1 = '#f1b52c', dk = '#d08f1c', lf = OB.lf;
    const T = y => { const t = glocke(y); return [y, t[1] + lf(y), t[2] + lf(y) * .95]; }, r = [[.64, ...T(.64).slice(1).map(v => v - .03)], [.572, ...T(.572).slice(1).map(v => v - .014)], [.566, ...T(.566).slice(1).map(v => v - .006)]];
    for (const y of [.572, .60, .64, .68, .72, .76, .80, .84, .88, .92, .96, 1.0, 1.05, 1.1, 1.14, 1.18, 1.21, 1.24, 1.262]) r.push(T(y)); r.push([1.262, .05, .05]);
    loft(r, { n: 30, e: .9, w: wCoat, col: y1, pat: 'gloss', vy: true });
    tube([1.25, 1.2, 1.13, 1.06, .98, .9, .82, .74, .66, .585].map(y => { const t = T(y); return [.026, y, -t[2] - .001]; }), .0075, { col: dk, pat: 'gloss', w: wCoat, n: 6 });
    for (const y of [1.13, 1.0, .87]) { const z = -T(y)[2] - .008; ball([0, y, z], [.036, .008, .007], { col: '#f6ead0', e: .7, rows: 5, n: 8, w: wCoat, pat: 'flat' }); ball([.026, y, z - .004], [.009, .014, .008], { col: '#5b3a26', rows: 5, n: 7, w: wCoat, pat: 'gloss' }); }
    both(s => { const t = T(.76), p = [s * .125, .765, -t[2] * .86]; ball([0, 0, 0], [.050, .043, .012], { m: face(p, [s * .42, .2, -1]), e: .5, rows: 6, n: 12, col: y1, pat: 'gloss', w: wCoat }); ball([0, .032, .008], [.055, .018, .010], { m: face(p, [s * .42, .2, -1]), e: .6, rows: 5, n: 12, col: dk, pat: 'gloss', w: wCoat });
      sleeve(s, [.074, .069, .068], .755, { col: y1, pat: 'gloss' }); cuff(s, .764, .013, .069, wArm(s), { col: dk, pat: 'gloss' }); armhaut(s); });
    loft([[1.245, .098, .095], [1.262, .108, .104], [1.31, .104, .100], [1.322, .096, .093], [1.31, .086, .083], [1.25, .078, .076]], { n: 22, col: dk, pat: 'gloss', w: p => [2, .7, 3, .3] });
  }
  if (OT === 'strickpulli') {
    const wo = '#3f7672', lf = OB.lf, hk = kapuze ? .030 : 0; // über der Kapuze liegt der Schal weiter
    garment(.80, 1.262, lf, { col: wo, pat: 'nordic' }); band(.812, .026, y => .024, { col: '#305c5a', pat: 'rib' });
    both(s => { sleeve(s, [.077, .072, .066], .762, { col: wo, pat: 'nordic' }); cuff(s, .770, .026, .058, wArm(s), { col: '#305c5a', pat: 'rib' }); armhaut(s); });
    const sc = '#c04a30', w = p => { const k = ss(1.27, 1.33, p[1]); return [2, 1 - k * .7, 3, k * .7]; }, q = [], q2 = [];
    for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; q.push([Math.sin(a) * (.108 + hk), 1.272 + .010 * Math.cos(a), -Math.cos(a) * (.104 + hk) - .004]); q2.push([Math.sin(a) * (.098 + hk), 1.318 + .016 * Math.sin(a + 1), -Math.cos(a) * (.096 + hk) - .002]); }
    tube(q, .036, { closed: true, col: sc, pat: 'knit', n: 9, w }); tube(q2, .031, { closed: true, col: sc, pat: 'knit', n: 9, w });
    ball([-.055, 1.262, -.128 - hk], [.036, .034, .028], { col: sc, pat: 'knit', w: 2, rows: 7, n: 10 });
    const end = (x, len, tilt, lift) => { const P = [], n = 9; for (let i = 0; i <= n; i++) { const y = 1.25 - len * i / n, t = table(BODY, Math.max(.80, y)); P.push([x + tilt * i / n, y, -(t[2] + lf(y) + .014 + lift + hk * .5 * (1 - i / n))]); }
      const o = { w: p => { const k = ss(1.25, 1.12, p[1]); return [2, 1 - k, BI.scarf, k]; } }; tube(P, .036, { ...o, flat: .30, up: [0, 0, 1], col: (p) => { const u = (1.25 - p[1]) / len; return u > .74 && u < .84 ? '#f0dcae' : sc; }, pat: 'knit', n: 10 });
      const e = P[n]; for (let i = -2; i <= 2; i++) tube([[e[0] + i * .014, e[1] - .004, e[2]], [e[0] + i * .015, e[1] - .024, e[2] - .002], [e[0] + i * .017, e[1] - .046, e[2]]], .0062, { ...o, col: '#f0dcae', n: 5 }); };
    end(-.078, .36, -.022, 0); end(-.030, .25, .012, .012);
  }
  if (OT === 'foersterjacke') {
    const gr = '#5a6d42', dk = '#414f31', br = '#5f3d28', lf = OB.lf;
    const T = y => { const t = glocke(y); return [y, t[1] + lf(y), t[2] + lf(y)]; }, r = [[.75, ...T(.75).slice(1).map(v => v - .025)], [.704, ...T(.704).slice(1).map(v => v - .012)], [.70, ...T(.70).slice(1).map(v => v - .005)]];
    for (const y of [.706, .74, .78, .82, .86, .90, .94, .98, 1.03, 1.08, 1.13, 1.17, 1.20, 1.23, 1.262]) r.push(T(y)); r.push([1.262, .05, .05]);
    loft(r, { n: 28, e: .88, w: wCoat, col: gr, vy: true });
    tube([1.17, 1.1, 1.02, .94, .86, .78, .715].map(y => [.012, y, -T(y)[2]]), .005, { col: dk, w: wCoat, n: 5, line: 0 }); for (const y of [1.12, 1.04, .82]) ball([-.012, y, -T(y)[2] - .002], [.009, .009, .006], { col: '#d9b45c', pat: 'gloss', rows: 4, n: 8, w: wCoat, line: .5 });
    band(.905, .019, lf, { col: br, pat: 'gloss' }); patch(y => lf(y) + .008, 0, .905, [.026, .021, .010], { col: '#d9b45c', pat: 'gloss' }); patch(y => lf(y) + .013, 0, .905, [.014, .010, .008], { col: br, pat: 'gloss', line: 0 });
    if (!kapuze) collar(.016, dk, 'cloth', .055, .5);
    tube(Array.from({ length: 18 }, (_, i) => { const a = i / 18 * TAU; return [Math.sin(a) * .083, 1.285 - .012 * Math.cos(a), -Math.cos(a) * .082]; }), .020, { closed: true, col: '#d0692d', n: 7, w: p => [2, .6, 3, .4] });
    ball([0, 1.250, -.112], [.020, .018, .016], { col: '#d0692d', w: 2, rows: 6, n: 8 }); both(s => tube([[s * .006, 1.245, -.118], [s * .02, 1.21, -.140], [s * .032, 1.175, -.147]], t => .010 + .008 * t, { col: '#d0692d', w: 2, n: 7, flat: .5, up: [0, 0, 1] }));
    patch(lf, -.62, 1.10, [.019, .023, .009], { col: '#e0b84e', e: .8, pat: 'gloss' }); patch(lf, .62, 1.085, [.036, .032, .013], { col: gr }); patch(y => lf(y) + .008, .62, 1.108, [.038, .012, .010], { col: dk });
    both(s => { sleeve(s, [.069, .063, .058], .765, { col: gr }); cuff(s, .780, .024, .060, wArm(s), { col: dk }); armhaut(s); ball([s * .165, 1.252, 0], [.050, .010, .026], { col: dk, e: .7, rows: 5, n: 10, m: new THREE.Matrix4().makeTranslation(s * .165, 1.252, 0).multiply(new THREE.Matrix4().makeRotationZ(-s * .42)).multiply(new THREE.Matrix4().makeTranslation(-s * .165, -1.252, 0)), w: 2 }); });
  }
  if (OT === 'daunenjacke') {
    const or = '#e2782a', dk = '#8f4320', cr = '#f3dcb0', H0 = .066, wulst = y => Math.pow(Math.abs(Math.sin(PI * (y - .795) / H0)), .55), lf = y => .030 + .024 * wulst(y);
    const at = (y, d = 0) => { const t = table(BODY, y); return [y, t[1] + lf(y) + d, t[2] + lf(y) + d]; }, r = [[.83, ...at(.795, -.02).slice(1)], [.797, ...at(.795, -.012).slice(1)]];
    for (let i = 0; i <= 42; i++) r.push(at(lerp(.795, 1.257, i / 42))); r.push([1.262, .06, .06]); loft(r, { n: 26, e: .9, w: wTorso, col: or, vy: true });
    band(.806, .016, .026, { col: dk, pat: 'rib' });
    sleevePuff(or, dk); both(armhaut);
    tube([1.24, 1.16, 1.08, 1.0, .92, .84, .80].map(y => [0, y, -table(BODY, y)[2] - .050]), .0085, { col: dk, w: wTorso, n: 6, line: .6 }); ball([0, 1.205, -.166], [.008, .017, .006], { col: '#f0c65a', pat: 'gloss', rows: 5, n: 7, w: wTorso, line: .5 });
    both(s => { const q = surf(.050, s * .72, .885); ball([0, 0, 0], [.006, .036, .007], { m: q.m.clone().multiply(new THREE.Matrix4().makeRotationZ(-s * .35)), col: dk, rows: 5, n: 8, w: wTorso, line: .5 }); });
    patch(.052, -.62, 1.11, [.024, .017, .007], { col: cr }); patch(.057, -.62, 1.11, [.011, .008, .006], { col: '#3f7480', line: 0 });
    if (!kapuze) { loft([[1.235, .100, .095], [1.262, .124, .118], [1.290, .126, .120], [1.299, .117, .111], [1.312, .124, .118], [1.336, .118, .112], [1.346, .108, .103], [1.338, .098, .094]], { n: 24, col: or, w: p => [2, .65, 3, .35] }); loft([[1.338, .098, .094], [1.30, .088, .086], [1.24, .080, .078]], { n: 24, col: cr, pat: 'fur', w: p => [2, .65, 3, .35], line: 0, flip: true }); }
  }
  function sleevePuff(col, dk) { // Ärmel mit Daunenwülsten
    both(s => { const ys = []; for (let i = 0; i <= 30; i++) ys.push(lerp(SY - .02, .800, i / 30)); sleeve(s, [.082, .078, .070], .790, { col, ys, form: (y, r) => r * (.86 + .16 * Math.pow(Math.abs(Math.sin(PI * (SY + .02 - y) / .068)), .55)) }); cuff(s, .784, .018, .060, wArm(s), { col: dk, pat: 'rib' }); });
  }
  if (OT === 'baerenfell') {
    const ganz = HO === 'baerenhose', lf = OB.lf, wob = p => { const k = .0035 * Math.sin(p[0] * 130 + p[1] * 90) * Math.sin(p[1] * 140 + p[2] * 110); p[0] *= 1 + k * 5; p[2] *= 1 + k * 5; };
    const at = (y, d = 0) => { const t = ganz ? table(BODY, y) : glocke(y); return [y, t[1] + lf(y) + d, t[2] + lf(y) + d]; }, q = ganz ? [[.66, 0, 0], [.665, .075, .075]] : [[.79, ...at(.79, -.03).slice(1)], [.742, ...at(.75, -.016).slice(1)], [.736, ...at(.75, -.004).slice(1)]]; for (const y of [.685, .715, .75, .79, .83, .88, .93, .98, 1.03, 1.08, 1.13, 1.17, 1.205, 1.235, 1.27, 1.30]) if (ganz || y > .74) q.push(at(y)); q.push([1.31, .07, .07]);
    loft(q, { n: 28, e: .92, w: wTorso, col: (p, i, j) => { const x = p[0] / .145, y = (p[1] - .905) / .195, k = p[2] < 0 ? ss(1.12, .92, Math.hypot(x, y)) : 0; return mixc(fell, fell2, k); }, pat: 'fur', vy: true, fn: wob });
    if (ganz) ball([0, .80, .215], [.052, .050, .046], { col: fell, pat: 'fur', w: BI.tail, rows: 8, n: 12 }); else tube(Array.from({ length: 30 }, (_, i) => { const t = at(.75), a = i / 30 * TAU; return [qe(Math.sin(a)) * t[1], .748, -qe(Math.cos(a)) * t[2]]; }), .015, { closed: true, n: 7, col: felldk, pat: 'fur', w: wTorso });
    for (const y of [1.20, 1.10]) ball([0, y, -table(BODY, y)[2] - lf(y) - .002], [.013, .013, .008], { col: '#5b3a26', pat: 'gloss', rows: 5, n: 8, w: wTorso });
    both(s => { sleeve(s, [.082, .078, .070], .755, { col: fell, pat: 'fur', fn: wob }); cuff(s, .765, .020, .070, wArm(s), { col: felldk, pat: 'fur' }); arm(s, fell); hand(s, fell, fell2); });
    if (!kapuze) { const w = p => { const k = ss(1.29, 1.35, p[1]); return [2, 1 - k * .6, 3, k * .6]; }; tube(Array.from({ length: 26 }, (_, i) => { const a = i / 26 * TAU; return [Math.sin(a) * .106, 1.302 + .012 * Math.cos(a) * -1, -Math.cos(a) * .102]; }), (t => .034), { closed: true, n: 9, col: felldk, pat: 'fur', w }); }
  }
  if (OT === 'kapitaensjacke') {
    const na = '#2c4163', gd = '#dcae48', we = '#f4ecdc', lf = OB.lf, T = mantel(OB.hem, lf, { col: na });
    reifen(T, OB.hem + .016, .0068, { col: gd, pat: 'gloss' }); garment(1.17, 1.290, y => .012, { col: we });
    const kante = [1.23, 1.17, 1.1, 1.02, .94, .86, .79, .735].map(y => um(T, .36 + .10 * ss(1.0, 1.23, y), y)); tube(kante, .0062, { col: '#1d2c47', w: wCoat, n: 6, line: 0 });
    both(s => { for (const y of [1.125, 1.05, .975, .90]) { const p = um(T, s * .24, y, .001), k = um(T, s * .24, y - .03); ball([0, 0, 0], [.0145, .0145, .008], { m: face(p, [p[0] * 1.2, .05, p[2]]), col: gd, pat: 'gloss', rows: 5, n: 10, w: wCoat, line: .6 }); }
      { const p = um(T, s * .72, .80, .001); ball([0, 0, 0], [.044, .012, .008], { m: face(p, [p[0], .15, p[2]]), e: .5, col: '#1d2c47', rows: 5, n: 10, w: wCoat, line: .6 }); }
      sleeve(s, [.071, .064, .062], .765, { col: na }); cuff(s, .785, .028, .062, wArm(s), { col: '#1d2c47' }); for (const y of [.778, .800]) cuff(s, y, .0048, .0655, wArm(s), { col: gd, pat: 'gloss', line: .3 }); armhaut(s);
      const m = new THREE.Matrix4().makeTranslation(s * .176, 1.254, 0).multiply(new THREE.Matrix4().makeRotationZ(-s * .40)), w = [2, .6, BI['arm' + side(s)], .4]; ball([0, 0, 0], [.056, .012, .044], { m, col: gd, pat: 'gloss', e: .75, rows: 6, n: 12, w: () => w });
      for (let i = 0; i < 9; i++) { const a = (i - 4) / 4 * 1.25, x = s * (.018 + Math.cos(a) * .040), z = Math.sin(a) * .044; tube([[x, -.002, z], [x + s * .008, -.020, z * 1.06], [x + s * .008, -.036, z * 1.06]], .0062, { m, col: i % 2 ? '#eec969' : gd, pat: 'gloss', n: 5, w: () => w, line: .5 }); } });
    if (!kapuze) collar(.018, na, 'cloth', .058, .72); ball([0, 1.246, -.118], [.024, .020, .018], { col: '#b5392f', w: 2, rows: 6, n: 10 }); both(s => tube([[s * .006, 1.240, -.124], [s * .020, 1.205, -.146], [s * .026, 1.172, -.152]], t => .011 + .009 * t, { col: '#b5392f', w: 2, n: 7, flat: .5, up: [0, 0, 1] }));
    { const p = um(T, -.66, 1.11, .002), m = face(p, [p[0], 0, p[2]]), o = { m, col: gd, pat: 'gloss', n: 5, w: wTorso, line: .4 }; tube([[0, .024, .002], [0, -.022, .004]], .0040, o); tube([[-.012, .012, .003], [.012, .012, .003]], .0036, o); tube([-1.2, -.6, 0, .6, 1.2].map(a => [Math.sin(a) * .019, -.004 - Math.cos(a) * .018, .003]), .0040, o); } // Anker
  }
  if (OT === 'sternenmantel') {
    const nacht = '#262c74', vio = '#5a3f9e', gd = '#f0bf4c', lf = OB.lf, T = mantel(OB.hem, lf, { col: p => mixc('#3b3a94', nacht, ss(.55, 1.0, p[1])), pat: 'himmel' });
    reifen(T, OB.hem + .010, .0110, { col: gd, pat: 'goldk' }); reifen(T, OB.hem + .040, .0045, { col: gd, pat: 'goldk' });
    for (const x of [-.030, .030]) tube([1.20, 1.12, 1.04, .96, .88, .80, .72, .64, .56, .505].map(y => [x, y, -T(y)[2] - .001]), .0062, { col: gd, pat: 'goldk', w: wCoat, n: 6, line: .5 });
    for (let i = 0; i < 9; i++) { const a = (i + .5) / 9 * TAU, y = .585 + .018 * (i % 2), p = um(T, a, y, .003), n = [p[0], .25 * .3, p[2]]; if (i % 3 === 1) mond(face(p, n, .5), .021, .0075, { w: wCoat, col: '#ffe08a', pat: 'leucht' }); else stern(lage(p, n, i), .026, '#ffdc72', { w: wCoat, pat: 'leucht' }); }
    loft([[.905, ...T(.905).slice(1).map(v => v - .004)], [.910, ...T(.91).slice(1).map(v => v + .008)], [.946, ...T(.946).slice(1).map(v => v + .008)], [.951, ...T(.951).slice(1).map(v => v - .004)]], { n: 30, e: .9, w: wCoat, col: vio, pat: 'samt' });
    { const p = um(T, 0, .928, .012); ball(p, [.034, .034, .010], { col: gd, pat: 'goldk', rows: 6, n: 14, w: wTorso }); mond(new THREE.Matrix4().makeTranslation(p[0] + .002, p[1], p[2] - .012).multiply(new THREE.Matrix4().makeRotationZ(-.5)), .019, .0072, { w: wTorso, col: '#fff2b8', pat: 'leucht' }); }
    schulter({ col: vio, pat: 'samt' }); schulterRand(.0085, { col: gd, pat: 'goldk' });
    ball([0, 1.222, -.150], [.020, .020, .012], { col: '#8fd0ff', pat: 'stein', rows: 6, n: 10, w: 2 }); tube(Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU; return [Math.sin(a) * .022, 1.222 + Math.cos(a) * .022, -.152]; }), .0055, { closed: true, n: 5, col: gd, pat: 'goldk', w: 2, line: .6 });
    if (!kapuze) { const hoch = p => { const l = Math.hypot(p[0], p[2]) || 1, v = ss(-.95, .2, p[2] / l); p[1] -= (1 - v) * Math.max(0, p[1] - 1.27) * .75; const k = 1 + .10 * v * ss(1.29, 1.36, p[1]); p[0] *= k; p[2] *= k; }, w = p => { const k = ss(1.28, 1.36, p[1]) * .6; return [2, 1 - k, 3, k]; }; loft([[1.25, .100, .096], [1.30, .110, .106], [1.345, .124, .118], [1.372, .130, .124], [1.376, .124, .118], [1.345, .114, .108], [1.28, .098, .094]], { n: 28, col: (p, i) => i > 3 ? vio : i > 2 ? gd : nacht, pat: 'himmel', w, fn: hoch }); }
    both(s => { sleeve(s, [.072, .068, .074], .770, { col: nacht, pat: 'himmel', ys: [.845, .815, .79], form: (y, r) => r + .026 * ss(.90, .77, y) }); cuff(s, .776, .010, .101, wArm(s), { col: gd, pat: 'goldk' }); armhaut(s); });
  }
  if (OT === 'drachenpanzer') {
    const gr = '#168554', dk = '#0d4a34', gd = '#f0b43a', lf = OB.lf, zack = (p, a) => { p[1] -= .030 * Math.abs(Math.cos(a * 4)) * ss(.80, .72, p[1]); };
    const T = mantel(OB.hem, lf, { col: p => mixc('#1fa368', gr, ss(.75, 1.05, p[1])), pat: 'schupp', fn: zack, n: 40 });
    tube(Array.from({ length: 48 }, (_, i) => { const a = i / 48 * TAU, p = um(T, a, OB.hem + .006, .002); p[1] -= .030 * Math.abs(Math.cos(a * 4)); return p; }), .0078, { closed: true, n: 6, w: wCoat, col: gd, pat: 'goldk', line: .6 });
    for (let i = 0; i < 6; i++) { const y = .965 + i * .040, b = [.060, .072, .084, .092, .094, .084][i], p = um(T, 0, y, 0); ball([0, 0, 0], [b, .026, .017], { m: face([0, y, p[2] - .001], [0, -.22, -1]), e: .8, rows: 6, n: 14, col: i % 2 ? '#f7ca62' : gd, pat: 'goldk', w: wTorso }); } // Bauchschuppen
    loft([[.878, ...T(.878).slice(1).map(v => v - .004)], [.884, ...T(.884).slice(1).map(v => v + .010)], [.924, ...T(.924).slice(1).map(v => v + .010)], [.930, ...T(.930).slice(1).map(v => v - .004)]], { n: 30, e: .9, w: wCoat, col: dk, pat: 'gloss' });
    { const p = um(T, 0, .905, .014); ball(p, [.040, .032, .012], { col: gd, pat: 'goldk', rows: 6, n: 14, w: wTorso }); ball([p[0], p[1], p[2] - .008], [.025, .021, .012], { col: '#ffc92e', pat: 'leucht', rows: 6, n: 12, w: wTorso, line: .5 }); ball([p[0], p[1], p[2] - .019], [.0055, .018, .004], { col: '#23110c', pat: 'flat', rows: 5, n: 7, w: wTorso, line: 0 }); } // Drachenauge
    for (const a of [.55, -.55, 1.1, -1.1, 2.2, -2.2]) { const p = um(T, a, .905, .012); juwel(lage(p, [p[0], 0, p[2]]), .013, '#2cf08f', { w: wCoat }); }
    loft([[1.225, .118, .110], [1.245, .140, .128], [1.262, .132, .122], [1.300, .108, .104], [1.330, .112, .108], [1.336, .104, .100], [1.30, .092, .090], [1.25, .084, .080]], { n: 26, col: gd, pat: 'goldk', w: p => [2, .75, 3, .25] }); juwel(lage([0, 1.262, -.124], [0, .1, -1]), .021, '#2cf08f', { w: 2 });
    if (KE === 'keiner') for (let i = 0; i < 6; i++) { const y = 1.185 - i * .058, z = T(y)[2]; zacke([0, y, z - .006], [0, .65, 1], .046 - i * .004, .016, gd, { w: wTorso, pat: 'goldk' }); }
    both(s => {
      sleeve(s, [.068, .063, .057], .80, { col: gr, pat: 'schupp' }); const w = wArm(s); loft([[.775, .050, .050], [.772, .062, .062], [.80, .063, .063], [.86, .070, .070], [.875, .074, .074], [.878, .062, .062]], { x: s * AX, n: 14, w, col: gd, pat: 'goldk' });
      for (const [y, l] of [[.855, .044], [.825, .034]]) zacke([s * (AX + .064), y, .012], [s, .7, .25], l, .012, '#fff0c4', { w, pat: 'gloss' }); juwel(lage([s * (AX + .065), .800, -.020], [s, 0, -.3]), .012, '#2cf08f', { w }); armhaut(s);
      const W = [BI['arm' + side(s)], .55, 2, .45], ww = () => W, m = (x, y, r) => new THREE.Matrix4().makeTranslation(s * x, y, 0).multiply(new THREE.Matrix4().makeRotationZ(-s * r)); // Schulterplatten
      ball([0, 0, 0], [.076, .034, .088], { m: m(.232, 1.178, .95), col: gr, pat: 'schupp', rows: 7, n: 14, w: ww }); ball([0, 0, 0], [.074, .034, .084], { m: m(.212, 1.224, .62), col: gd, pat: 'goldk', rows: 7, n: 14, w: ww });
      zacke([s * .232, 1.250, 0], [s * .75, 1, 0], .078, .020, '#fff0c4', { w: ww, pat: 'gloss' }); for (const z of [-.046, .046]) zacke([s * .226, 1.236, z], [s * .8, 1, z * 9], .052, .015, '#fff0c4', { w: ww, pat: 'gloss' });
    });
  }
  if (OT === 'koenigsmantel') {
    const rot = '#a8152f', gd = '#f0b83c', pelz = '#f7f1e6', lf = OB.lf, T = mantel(OB.hem, lf, { col: rot, pat: 'brokat' });
    const R = (y, d) => [y, ...T(y).slice(1).map(v => v + d)]; loft([R(.462, -.012), R(.456, .004), R(.468, .016), R(.500, .020), R(.532, .015), R(.545, .002), R(.543, -.006)], { n: 32, e: .9, w: wCoat, col: pelz, pat: 'hermelin' }); reifen(T, .553, .0068, { col: gd, pat: 'goldk' }, .003);
    { const P = [1.19, 1.12, 1.04, .96, .88, .80, .72, .64, .56, .49].map(y => [0, y, -T(y)[2] - .003]); tube(P, .036, { flat: .36, up: [0, 0, 1], n: 10, col: pelz, pat: 'hermelin', w: wCoat }); for (const x of [-.043, .043]) tube(P.map(p => [x, p[1], p[2] + .005]), .0062, { col: gd, pat: 'goldk', w: wCoat, n: 6, line: .5 }); }
    loft([[.900, ...T(.90).slice(1).map(v => v - .004)], [.905, ...T(.905).slice(1).map(v => v + .012)], [.940, ...T(.94).slice(1).map(v => v + .012)], [.945, ...T(.945).slice(1).map(v => v - .004)]], { n: 30, e: .9, w: wCoat, col: gd, pat: 'goldk' });
    { const p = um(T, 0, .922, .018); ball(p, [.040, .032, .012], { col: gd, pat: 'goldk', rows: 6, n: 14, e: .7, w: wTorso }); juwel(lage([p[0], p[1], p[2] - .008], [0, 0, -1]), .024, '#e3123a', { w: wTorso }); }
    schulter({ col: pelz, pat: 'hermelin' }, .082, 1.02); if (!kapuze) tube(Array.from({ length: 26 }, (_, i) => { const a = i / 26 * TAU; return [Math.sin(a) * .106, 1.306 - .012 * Math.cos(a), -Math.cos(a) * .102]; }), .027, { closed: true, n: 9, col: pelz, pat: 'hermelin', w: p => [2, .7, 3, .3] });
    for (let i = 0; i < 15; i++) { const a = lerp(-1.12, 1.12, i / 14), x = Math.sin(a) * .158, k = Math.cos(a); ball([x, 1.252 - .118 * Math.pow(k, 1.6), -.106 - .062 * Math.pow(k, .7)], i % 2 ? [.013, .013, .008] : [.010, .010, .010], { col: gd, pat: 'goldk', rows: 5, n: 8, w: 2, line: .6 }); } // Amtskette
    { const p = [0, 1.100, -.178]; loft([[-.006, 0, 0], [0, .036, .036], [.008, .034, .034], [.012, .026, .026], [.012, 0, 0]], { n: 16, m: lage(p, [0, .05, -1]), col: gd, pat: 'goldk', w: 2, fn: (q, a) => { const k = 1 + .10 * Math.cos(a * 8); q[0] *= k; q[2] *= k; } }); juwel(lage([p[0], p[1], p[2] - .012], [0, .05, -1]), .020, '#2f7ff0', { w: 2 }); }
    both(s => { sleeve(s, [.073, .069, .068], .775, { col: rot, pat: 'brokat', form: (y, r) => r + .010 * ss(.88, .78, y) }); cuff(s, .790, .026, .080, wArm(s), { col: pelz, pat: 'hermelin' }); cuff(s, .823, .0055, .078, wArm(s), { col: gd, pat: 'goldk', line: .4 }); armhaut(s); });
  }

  /* Hüte */
  const hutTeil = o => ({ w: BI.hat, ...o });
  if (HU === 'anglerhut') {
    const hc = '#c2ad72'; hat([[.050, .180], [.036, .205], [.002, .262], [-.002, .270], [.004, .276], [.042, .238], [.078, .196], [.10, .186], [.17, .176], [.215, .160], [.238, .125], [.246, .06], [.247, 0]], .10, { col: (p, i) => i < 3 ? '#8d7a47' : hc });
    const m = hat([[.078, .19], [.080, .203], [.112, .196], [.114, .183]], .10, { col: '#7c4a3a', line: .5 });
    for (const [a, c] of [[.55, '#d9603a'], [.95, '#f3e3b8'], [-.75, '#4f8583']]) { const p = [Math.sin(a) * .203, .105, -Math.cos(a) * .203]; ball(p, [.009, .012, .009], { m, col: c, w: BI.hat, rows: 5, n: 7 }); tube([[p[0], .11, p[2]], [p[0] * 1.09, .135, p[2] * 1.06], [p[0] * 1.10, .155, p[2] * 1.02]], t => .009 * (1 - t * .7), { m, col: c, w: BI.hat, n: 5, pat: 'fur' }); }
  }
  if (HU === 'wollmuetze') {
    const c = '#dd9c2f'; shell(36, 26, d => lerp(-.03, .032 + .02 * ss(.6, 1, d[1]), ss(.17, .32, d[1] + d[2] * .22)), { col: c, pat: 'rib' });
    const q = []; for (let i = 0; i < 30; i++) { const a = i / 30 * TAU, d = dirOf(a, 0); q.push([d[0] * .186, HC + .058 - d[2] * .05, d[2] * .186]); }
    tube(q, .025, { col: '#c98522', pat: 'rib', closed: true, n: 9, w: 4 });
    ball([0, HC + .262, .015], [.045, .042, .045], { col: '#f0dcae', pat: 'fur', w: BI.hat, rows: 8, n: 12 });
  }
  if (HU === 'suedwester') { // hinten lange Krempe
    const y1 = '#f1b52c', dk = '#d08f1c', m = new THREE.Matrix4().makeTranslation(0, HC, 0).multiply(new THREE.Matrix4().makeRotationX(.12)), q = [[.030, .17], [.034, .205], [.020, .262], [.012, .270], [.018, .274], [.050, .235], [.078, .200], [.10, .192], [.15, .184], [.195, .166], [.228, .13], [.243, .07], [.246, 0]];
    loft(q.map(r => [r[0], r[1], r[1]]), { n: 30, w: BI.hat, col: y1, pat: 'gloss', m, fn: p => { const l = Math.hypot(p[0], p[2]), k = ss(.196, .27, l), b = p[2] / (l || 1); p[2] += k * .075 * Math.max(0, b); p[1] -= k * (.085 * Math.max(0, b) ** 1.2 - .045 * Math.max(0, -b) ** 2); } });
    loft([[.076, .197, .197], [.080, .208, .208], [.102, .203, .203], [.106, .190, .190]], { n: 26, w: BI.hat, col: dk, pat: 'gloss', m, line: .5 });
    for (const a of [0, PI / 2, PI, -PI / 2]) tube([0, 1, 2, 3, 4].map(i => { const t = i / 4, r2 = table([[0, .194], [.3, .184], [.55, .166], [.8, .115], [1, .02]], t)[1], h = table([[0, .11], [.3, .152], [.55, .197], [.8, .234], [1, .247]], t)[1]; return [Math.sin(a) * r2, h, -Math.cos(a) * r2]; }), .005, { m, col: dk, n: 5, w: BI.hat, line: 0, pat: 'gloss' });
  }
  if (HU === 'foersterhut') {
    const br = '#5f3d28', hc = '#94714a'; hat([[.034, .14], [.036, .20], [.030, .310], [.036, .320], [.044, .320], [.050, .30], [.052, .22], [.066, .196], [.12, .184], [.17, .170], [.215, .135], [.240, .085], [.246, .04], [.244, 0]], .07, { col: hc, n: 32, fn: p => { const l = Math.hypot(p[0], p[2]), k = ss(.2, .32, l); p[1] += k * .030 * (p[0] / (l || 1)) ** 2 - k * .012; if (p[1] > .15) { const h = ss(.15, .24, p[1]); p[2] *= 1 + .16 * h; p[0] *= 1 - .22 * h; p[1] -= .03 * Math.exp(-((p[0] / .035) ** 2)) * h; } } });
    const m = hat([[.062, .19], [.064, .205], [.098, .196], [.100, .18]], .07, { col: br, line: .5, n: 26 });
    tube([[.196, .075, .03], [.206, .12, .045], [.212, .175, .075], [.206, .225, .115]], t => .022 * Math.sin(PI * clamp(t * .85 + .12, 0, 1)), { m, flat: .3, up: [1, 0, 0], col: '#d9793f', pat: 'hair', w: BI.hat, n: 7 });
  }
  if (HU === 'strohhut') {
    const m = hat([[.046, .165], [.044, .20], [.030, .30], [.026, .325], [.032, .328], [.046, .30], [.058, .22], [.072, .194], [.12, .186], [.17, .176], [.206, .150], [.226, .10], [.232, .05], [.233, 0]], .10, { col: (p, i) => i < 3 ? '#c49a4e' : i === 4 ? '#c99b48' : '#e8c878', pat: 'stroh', n: 36, fn: (p, a) => { const l = Math.hypot(p[0], p[2]), k = ss(.2, .32, l); p[1] += k * (.012 * Math.sin(a * 3 + .6) - .022 * Math.abs(p[2] / (l || 1))); } });
    hat([[.070, .185], [.072, .2005], [.108, .194], [.110, .18]], .10, { col: '#3f8a86', line: .5 });
    tube([[-.186, .09, .075], [-.206, .062, .12], [-.232, .046, .158]], t => .016 + .006 * t, { m, flat: .28, up: [0, 1, 0], col: '#3f8a86', w: BI.hat, n: 7 }); tube([[-.180, .09, .09], [-.180, .058, .155], [-.184, .044, .205]], t => .016 + .006 * t, { m, flat: .28, up: [0, 1, 0], col: '#3f8a86', w: BI.hat, n: 7 });
    for (const [a, h, r] of [[.72, .100, .034], [1.02, .088, .026]]) { const c = lage([Math.sin(a) * .200, h, -Math.cos(a) * .200], [Math.sin(a), .35, -Math.cos(a)], a), M = m.clone().multiply(c); loft([[-.1 * r, 0, 0], [0, .5 * r, .5 * r], [.22 * r, r, r], [.28 * r, .94 * r, .94 * r], [.10 * r, .4 * r, .4 * r], [.06 * r, 0, 0]], { n: 24, m: M, col: '#fff7e8', w: BI.hat, line: .5, fn: (p, b) => { const f = .66 + .34 * Math.abs(Math.cos(b * 3)); p[0] *= f; p[2] *= f; } }); ball([0, .15 * r, 0], [.34 * r, .20 * r, .34 * r], { m: M, col: '#f0b53a', rows: 5, n: 8, w: BI.hat, line: 0 }); }
  }
  if (HU === 'kochmuetze') {
    hat([[.040, .175], [.038, .190], [.040, .196], [.150, .200], [.155, .190]], .08, { col: '#f3ece0', pat: 'cloth' });
    hat([[.140, .180], [.150, .198], [.185, .228], [.235, .248], [.285, .244], [.320, .212], [.336, .150], [.330, .075], [.326, 0]], .08, { col: '#fffaf0', n: 48, fn: (p, a) => { const k = 1 + .055 * Math.cos(a * 12) * ss(.145, .22, p[1]) * ss(.0, .16, Math.hypot(p[0], p[2])) + .035 * Math.sin(a * 2 + 1) * ss(.18, .28, p[1]); p[0] *= k; p[2] *= k; p[1] += .014 * Math.sin(a * 3 + .5) * ss(.2, .3, p[1]); } });
    const m = hat([[.052, .194], [.053, .1985], [.066, .1988], [.067, .194]], .08, { col: '#c4553a', line: 0 }); { const p = [0, .110, -.199], o = { m, w: BI.hat, col: '#c4553a', rows: 5, n: 10, line: .4 }; ball([p[0], p[1], p[2]], [.030, .014, .006], o); ball([p[0] + .034, p[1], p[2] + .003], [.012, .016, .005], o); ball([p[0] - .018, p[1] + .004, p[2] - .006], [.0035, .0035, .002], { ...o, col: '#fffaf0', line: 0 }); } // Fisch gestickt
  }
  if (HU === 'kapitaensmuetze') {
    const na = '#2c4163', gd = '#dcae48', we = '#f7f1e4', m = hat([[.036, .175], [.034, .194], [.040, .199], [.104, .204], [.108, .190]], .08, { col: na });
    hat([[.098, .190], [.106, .206], [.150, .240], [.172, .252], [.184, .248], [.196, .215], [.204, .12], [.206, 0]], .08, { col: we, n: 32, fn: p => { p[1] += .030 * ss(.05, -.22, p[2]) * ss(.12, .17, p[1]); } });
    ball([0, 0, 0], [.150, .012, .082], { m: m.clone().multiply(new THREE.Matrix4().makeTranslation(0, .044, -.194)).multiply(new THREE.Matrix4().makeRotationX(-.24)), col: '#23232b', pat: 'gloss', rows: 7, n: 20, w: BI.hat, fn: p => { p[1] -= (p[0] / .150) ** 2 * .030; p[2] += (p[0] / .150) ** 2 * .050; } });
    tube(Array.from({ length: 11 }, (_, i) => { const a = lerp(-1.25, 1.25, i / 10); return [Math.sin(a) * .208, .060 - .008 * Math.cos(a), -Math.cos(a) * .208]; }), .0072, { m, col: gd, pat: 'gloss', n: 6, w: BI.hat, line: .6 }); both(s => ball([s * .200, .062, -.062], [.011, .011, .011], { m, col: '#eec969', pat: 'gloss', rows: 5, n: 8, w: BI.hat, line: .5 }));
    { const M = m.clone().multiply(new THREE.Matrix4().makeTranslation(0, .125, -.226)).multiply(new THREE.Matrix4().makeRotationX(.42)), o = { m: M, col: gd, pat: 'gloss', n: 6, w: BI.hat, line: .6 }; ball([0, 0, .004], [.040, .036, .009], { m: M, col: na, rows: 6, n: 14, w: BI.hat }); tube([[0, .024, -.008], [0, -.022, -.008]], .0048, o); tube([[-.013, .012, -.008], [.013, .012, -.008]], .0042, o); tube([-1.3, -.65, 0, .65, 1.3].map(a => [Math.sin(a) * .021, -.002 - Math.cos(a) * .020, -.008]), .0048, o); }
  }
  if (HU === 'tropenhelm') {
    const c = '#dcc594', dk = '#8a5c36', m = hat([[.040, .170], [.030, .205], [-.002, .262], [-.010, .275], [-.004, .280], [.030, .246], [.062, .208], [.10, .197], [.15, .186], [.20, .160], [.235, .118], [.253, .065], [.257, 0]], .10, { col: (p, i) => i < 3 ? '#a88d58' : c, n: 32, fn: p => { const l = Math.hypot(p[0], p[2]), k = ss(.2, .28, l), z = p[2] / (l || 1); p[2] += k * z * (z > 0 ? .036 : .012); p[1] -= k * .022 * z * z * (z > 0 ? 1 : -.7); } });
    hat([[.066, .198], [.068, .213], [.098, .206], [.100, .19]], .10, { col: dk, line: .5, pat: 'gloss' }); ball([0, .262, 0], [.024, .014, .024], { m, col: dk, rows: 5, n: 12, w: BI.hat });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + PI / 6; tube([[.11, .197], [.15, .187], [.20, .161], [.235, .119], [.254, .060]].map(([h, r]) => [Math.sin(a) * r, h, -Math.cos(a) * r]), .0042, { m, col: '#b89f69', n: 5, w: BI.hat, line: 0 }); }
    { // Schutzbrille auf dem Helm
      const M = m.clone().multiply(new THREE.Matrix4().makeTranslation(0, .122, -.196)).multiply(new THREE.Matrix4().makeRotationX(.20)); both(s => { const q = M.clone().multiply(new THREE.Matrix4().makeTranslation(s * .046, 0, .006 + .010)).multiply(new THREE.Matrix4().makeRotationY(-s * .24)); ball([0, 0, -.012], [.034, .032, .016], { m: q, col: '#9fd6dc', pat: 'gloss', rows: 7, n: 14, w: BI.hat, line: .5 }); tube(Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU; return [Math.sin(a) * .036, Math.cos(a) * .034, -.014]; }), .0095, { m: q, closed: true, col: '#c98f3c', pat: 'gloss', n: 6, w: BI.hat }); });
      tube([[-.014, .004, -.012], [0, .008, -.014], [.014, .004, -.012]], .0070, { m: M, col: '#c98f3c', pat: 'gloss', n: 6, w: BI.hat }); tube(Array.from({ length: 15 }, (_, i) => { const a = lerp(.40, TAU - .40, i / 14); return [Math.sin(a) * .200, .124, -Math.cos(a) * .200]; }), .013, { m, flat: .35, up: [1, 0, 0], col: '#4a3226', n: 6, w: BI.hat, line: .6 });
    }
  }
  if (HU === 'zylinder') {
    const c = '#37323f', m = hat([[.050, .165], [.046, .20], [.034, .262], [.036, .272], [.044, .274], [.054, .25], [.058, .21], [.074, .190], [.13, .181], [.22, .181], [.31, .190], [.352, .200], [.362, .196], [.364, .185], [.356, .10], [.354, 0]], .09, { col: (p, i) => i < 3 ? '#231f2a' : c, pat: 'gloss', n: 32, fn: p => { const l = Math.hypot(p[0], p[2]), k = ss(.2, .27, l) * (p[1] < .1 ? 1 : 0); p[1] += k * .036 * (p[0] / (l || 1)) ** 2 - k * .010; } });
    hat([[.070, .184], [.072, .1965], [.122, .190], [.124, .178]], .09, { col: '#a3333a', line: .5 }); ball([.150, .100, -.122], [.016, .022, .016], { m, col: '#dcae48', pat: 'gloss', rows: 5, n: 9, w: BI.hat });
    for (const [b, k, q] of [['#4f9a93', 0, .024], ['#f3e3b8', .03, .018]]) tube([[.150, .105, -.118 + k], [.176, .165, -.108 + k], [.190, .225, -.076 + k], [.186, .275, -.030 + k]], t => q * Math.sin(PI * clamp(t * .85 + .12, 0, 1)), { m, flat: .3, up: [.8, 0, -.6], col: b, pat: 'hair', w: BI.hat, n: 7 });
  }
  if (HU === 'sternenhut') {
    const nacht = '#262c74', gd = '#f0bf4c', knick = p => { const k = clamp((p[1] - .16) / .46, 0, 1); p[2] += .20 * k * k; p[0] += .045 * Math.sin(k * 3.4); p[1] -= .10 * k * k * k; }, krempe = (p, a) => { const l = Math.hypot(p[0], p[2]), k = ss(.2, .31, l); p[1] += k * (.016 * Math.sin(a * 3 + 1.1) + .012 * Math.sin(a * 2)); };
    const m = hat([[.046, .165], [.044, .20], [.032, .295], [.030, .318], [.040, .320], [.052, .29], [.062, .215], [.078, .194], [.12, .178], [.17, .158], [.22, .138], [.27, .120], [.32, .100], [.37, .083], [.42, .066], [.47, .050], [.52, .034], [.57, .019], [.605, .008], [.612, 0]], .08, { col: (p, i) => i < 3 ? '#4a3590' : i === 3 || i === 4 ? '#4a3590' : nacht, pat: 'himmel', n: 34, fn: (p, a) => { if (p[1] < .075) krempe(p, a); else { const k = 1 + .055 * Math.sin(p[1] * 60) * ss(.12, .2, p[1]); p[0] *= k; p[2] *= k; knick(p); } } });
    tube(Array.from({ length: 36 }, (_, i) => { const a = i / 36 * TAU, p = [Math.sin(a) * .322, .036, Math.cos(a) * .322]; krempe(p, a); return p; }), .0085, { m, closed: true, n: 6, col: gd, pat: 'goldk', w: BI.hat, line: .6 });
    hat([[.074, .186], [.076, .206], [.112, .194], [.114, .176]], .08, { col: '#6a46b0', pat: 'samt', line: .5 }); for (const [h, r] of [[.076, .206], [.112, .194]]) tube(Array.from({ length: 26 }, (_, i) => { const a = i / 26 * TAU; return [Math.sin(a) * r, h, Math.cos(a) * r]; }), .0055, { m, closed: true, n: 5, col: gd, pat: 'goldk', w: BI.hat, line: .4 });
    mond(m.clone().multiply(new THREE.Matrix4().makeTranslation(.004, .096, -.214)).multiply(new THREE.Matrix4().makeRotationZ(-.5)), .034, .0125, { w: BI.hat, col: '#ffe08a', pat: 'leucht' });
    const an = (h, a, r) => { const R0 = table([[.12, .178], [.17, .158], [.22, .138], [.27, .120], [.32, .100], [.42, .066]], h)[1], p = [Math.sin(a) * R0, h, -Math.cos(a) * R0]; knick(p); stern(m.clone().multiply(lage(p, [Math.sin(a), .35, -Math.cos(a)], a * 3)), r, '#ffdc72', { w: BI.hat, pat: 'leucht' }); };
    for (const q of [[.19, .75, .030], [.27, -.35, .026], [.17, -1.3, .024], [.20, 2.5, .034], [.29, 3.5, .026], [.17, 4.2, .024], [.36, .5, .018], [.25, 1.7, .024]]) an(...q);
    const e = [0, .612, 0]; knick(e); tube([e, [e[0], e[1] - .02, e[2] + .026], [e[0], e[1] - .052, e[2] + .032]], .0032, { m, col: gd, pat: 'goldk', n: 5, w: BI.hat, line: .5 }); stern(m.clone().multiply(lage([e[0], e[1] - .088, e[2] + .034], [.25, .1, 1], 0)), .042, '#ffe58c', { w: BI.hat, pat: 'leucht' });
  }
  if (HU === 'drachenhelm') {
    const gr = '#168554', hell = '#25a96c', gd = '#f0b43a', bein = '#ffe7b0', w = 4, id = new THREE.Matrix4();
    shell(36, 26, d => lerp(-.03, .036 + .012 * ss(.6, 1, d[1]), ss(.14, .30, d[1] + d[2] * .24 - .10 * ss(.55, .95, Math.abs(d[0])))), { col: p => mixc(gr, hell, ss(HC + .05, HC + .22, p[1])), pat: 'schupp' });
    tube(Array.from({ length: 34 }, (_, i) => { const a = i / 34 * TAU, d = dirOf(a, 0); return [d[0] * .191, HC + .050 - d[2] * .054 + .016 * Math.abs(d[0]) ** 4, d[2] * .189]; }), .0165, { col: gd, pat: 'goldk', closed: true, n: 8, w });
    { // Oberkiefer als Schirm über der Stirn
      const m = face(headPt(dirOf(0, .70), .030), [0, .16, -1]); ball([0, .004, .040], [.092, .046, .082], { m, col: hell, pat: 'schupp', rows: 9, n: 18, w, e: .92, fn: p => { p[0] *= 1 - .30 * ss(.02, .12, p[2]); if (p[1] < -.018) p[1] = -.018 + (p[1] + .018) * .3; } });
      tube(Array.from({ length: 13 }, (_, i) => { const a = lerp(-1.75, 1.75, i / 12); return [Math.sin(a) * .086 * (1 - .20 * Math.max(0, Math.cos(a))), -.014, .034 + Math.cos(a) * .086]; }), .0090, { m, col: gd, pat: 'goldk', n: 6, w, line: .6 });
      for (const a of [-1.15, -.75, -.36, 0, .36, .75, 1.15]) zacke([0, 0, 0], [0, 1, 0], a ? .024 : .018, .0082, '#fffaf0', { m: m.clone().multiply(lage([Math.sin(a) * .080 * (1 - .20 * Math.cos(a)), -.014, .030 + Math.cos(a) * .080], [0, -1, .1])), w, pat: 'flat', line: .5 });
      both(s => { ball([s * .024, .036, .106], [.013, .010, .013], { m, col: gr, rows: 6, n: 9, w, line: .6 }); ball([s * .025, .038, .116], [.0055, .0045, .005], { m, col: '#0b2f22', pat: 'flat', rows: 4, n: 7, w, line: 0 }); });
      for (let i = 0; i < 2; i++) zacke([0, 0, 0], [0, 1, 0], .034 + i * .008, .012, gd, { m: m.clone().multiply(lage([0, .040, .074 - i * .040], [0, 1, -.35])), w, pat: 'goldk' });
    }
    both(s => {
      const m = face(headPt(dirOf(s * .56, 1.0), .044), [s * .42, .35, -1]); ball([0, 0, 0], [.030, .028, .020], { m, col: gr, pat: 'schupp', rows: 7, n: 12, w }); ball([0, -.002, .010], [.021, .021, .016], { m, col: '#ffcf2e', pat: 'leucht', rows: 7, n: 12, w, line: .6 }); ball([0, -.002, .025], [.0050, .0165, .004], { m, col: '#23110c', pat: 'flat', rows: 6, n: 7, w, line: 0 });
      tube([[-s * .030, .010, .020], [0, .026, .020], [s * .034, .030, .004]], t => .0105 * (1 - .35 * t), { m, col: gd, pat: 'goldk', n: 7, w });
      const p = headPt(dirOf(s * 1.15, 1.02), .030), H1 = [p, [p[0] + s * .045, p[1] + .040, p[2] + .030], [p[0] + s * .072, p[1] + .098, p[2] + .070], [p[0] + s * .070, p[1] + .160, p[2] + .090], [p[0] + s * .048, p[1] + .215, p[2] + .080]], horn = new THREE.CatmullRomCurve3(H1.map(q => v3(...q))).getPoints(11).map(q => q.toArray()); tube(horn, t => .029 * (1 - .90 * Math.pow(t, 1.15)), { col: (q, i) => i % 4 > 1 ? '#f6d38a' : bein, pat: 'gloss', n: 9, w: BI.hat }); tube(Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU; return [p[0] + s * .010 + Math.sin(a) * .031, p[1] + .012 - s * Math.sin(a) * .018 * s, p[2] + .006 + Math.cos(a) * .031]; }), .0085, { closed: true, col: gd, pat: 'goldk', n: 6, w: BI.hat, line: .6 });
      const o = headPt(dirOf(s * 1.72, .34), .036); [[.55, .100], [.05, .088], [-.45, .066]].forEach(([u, l], i) => { const e = [o[0] + s * l * .72, o[1] + l * u, o[2] + l * .72]; tube([o, [(o[0] + e[0]) / 2 + s * .006, (o[1] + e[1]) / 2 + .004, (o[2] + e[2]) / 2], e], t => .0085 * (1 - .75 * t), { col: gd, pat: 'goldk', n: 6, w: BI['ear' + side(s)] }); if (i < 2) { const l2 = [.088, .066][i], u2 = [.05, -.45][i], f = [o[0] + s * l2 * .66, o[1] + l2 * u2 * .92, o[2] + l2 * .66], g = [o[0] + s * l * .66, o[1] + l * u * .92, o[2] + l * .66], k = [(f[0] + g[0]) / 2 - s * .014, (f[1] + g[1]) / 2, (f[2] + g[2]) / 2 - .014]; for (const flip of [false, true]) grid([[o, o, o], [g, k, f]].map(r => r.map(q => q.slice())), false, { col: '#58d794', pat: 'gloss', w: BI['ear' + side(s)], line: 0, flip }); } });
    });
    for (let i = 0; i < 6; i++) { const a = lerp(1.28, 2.62, i / 5), d = [0, Math.sin(a), -Math.cos(a)], p = headPt(d, .034); zacke(p, [0, d[1] + .25, d[2] + .35], [.052, .064, .066, .058, .046, .034][i], .019, gd, { w, pat: 'goldk' }); }
  }
  if (HU === 'krone') {
    const gd = '#f5bb34', hell = '#ffe08a', rot = '#e3123a', h0 = .092, n = 8, m = hat([[h0, .176], [h0 - .004, .186], [h0, .195], [h0 + .012, .198], [h0 + .020, .191], [h0 + .046, .193], [h0 + .054, .200], [h0 + .062, .195], [h0 + .098, .212], [h0 + .098, .204], [h0 + .060, .186], [h0, .176]], .09, { n: n * 8, col: gd, pat: 'goldk', fn: (p, a) => { if (p[1] > h0 + .08) p[1] += .046 * (Math.abs(((a / TAU * n) % 1 + 1) % 1 * 2 - 1) * 2 - 1); } });
    for (let i = 0; i < n; i++) { const a = PI + i / n * TAU, b = a + PI / n, u = Math.sin(a), v = Math.cos(a); ball([u * .214, h0 + .154, v * .214], [.0145, .0145, .0145], { m, col: '#fff3e2', pat: 'perlk', rows: 6, n: 9, w: BI.hat, line: .6 }); juwel(m.clone().multiply(lage([Math.sin(b) * .194, h0 + .034, Math.cos(b) * .194], [Math.sin(b), 0, Math.cos(b)])), .0155, i % 2 ? '#2f7ff0' : '#2fdc86', { w: BI.hat, line: .4 }); if (i) juwel(m.clone().multiply(lage([u * .203, h0 + .092, v * .203], [u, -.15, v])), .0165, rot, { w: BI.hat, line: .4 }); }
    juwel(m.clone().multiply(lage([0, h0 + .060, -.200], [0, .05, -1])), .034, rot, { w: BI.hat }); tube(Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU; return [Math.sin(a) * .037, h0 + .060 + Math.cos(a) * .037, -.203]; }), .0060, { m, closed: true, n: 6, col: hell, pat: 'goldk', w: BI.hat, line: .6 });
    both(s => lachs(m.clone().multiply(new THREE.Matrix4().makeTranslation(s * .083, h0 + .078, -.196)).multiply(new THREE.Matrix4().makeRotationY(-s * .42)).multiply(new THREE.Matrix4().makeRotationZ(-s * 1.02)), s > 0 ? -1 : 1, 1.12)); // zwei Lachse springen am Rubin hoch
  }
  function lachs(m, x, k) { // Kopf bei +x*... , oben +y
    const o = { w: BI.hat }, M = m.clone().multiply(new THREE.Matrix4().makeScale(x * k, k, k)), P = []; for (let i = 0; i <= 10; i++) { const t = i / 10; P.push([lerp(-.046, .048, t), .020 * Math.sin(PI * t) - .006, 0]); }
    tube(P, t => .0165 * Math.pow(Math.sin(PI * clamp(.10 + t * .82, 0, 1)), .75) * (t < .15 ? .75 : 1), { ...o, m: M, flat: .62, up: [0, 0, 1], n: 10, pat: 'gloss', col: (p, i, j) => mixc('#f0703a', '#ffc7a0', .5 + .5 * Math.sin(j / 10 * TAU + 3.1)) });
    for (const v of [-1, 1]) ball([0, 0, 0], [.018, .0075, .0038], { ...o, m: M.clone().multiply(new THREE.Matrix4().makeTranslation(-.057, -.004 + v * .010, 0)).multiply(new THREE.Matrix4().makeRotationZ(PI - v * .75)), col: '#e0562c', pat: 'gloss', rows: 5, n: 8, line: .6 });
    ball([.002, .033, 0], [.013, .010, .0038], { ...o, m: M, col: '#e0562c', pat: 'gloss', rows: 5, n: 8, line: .6 }); ball([.036, .007, -.0092], [.0042, .0042, .0026], { ...o, m: M, col: '#33110c', pat: 'flat', rows: 5, n: 7, line: 0 });
  }
  if (kapuze) { // mit Gesichtsöffnung, Ohren und Schnauze
    const hood = d => { const a = Math.acos(clamp(-d[2], -1, 1)), up = d[1] > 0 ? 1.08 : 1, r = Math.hypot(d[0], d[1] * up), k = d[2] < 0 ? ss(.84, .95, r + (d[1] < 0 ? .06 : 0)) : 1; return lerp(-.02, .040, k); };
    shell(36, 26, hood, { col: fell, pat: 'fur' });
    const ring = []; for (let i = 0; i < 34; i++) { const a = i / 34 * TAU, x = Math.sin(a), y = Math.cos(a), r = y > 0 ? .825 : .80, dy = y * r / (y > 0 ? 1.08 : 1), dx = x * r; ring.push(headPt([dx, dy, -Math.sqrt(Math.max(.02, 1 - dx * dx - dy * dy))], .024)); }
    tube(ring, .021, { closed: true, col: felldk, pat: 'fur', n: 8, w: 4 });
    loft([[1.24, .125, .118], [1.27, .135, .126], [1.32, .140, .130], [1.38, .130, .125], [1.40, .09, .09]], { n: 22, col: fell, pat: 'fur', w: p => { const k = ss(1.26, 1.38, p[1]); return [2, 1 - k, 4, k]; } });
    both(s => { const d = dirOf(s * .98, .84), p = headPt(d, .048), m = face(p, [s * .28, .1, -1], -s * .5); ball([0, 0, 0], [.060, .060, .032], { m, col: fell, pat: 'fur', w: BI['ear' + side(s)], rows: 9, n: 14 }); ball([0, -.002, .022], [.037, .038, .015], { m, col: fell2, pat: 'fur', w: BI['ear' + side(s)], rows: 7, n: 12, line: 0 }); });
    { const p = headPt(dirOf(0, 1.02), .052), m = face(p, [0, .55, -1]); ball([0, 0, 0], [.050, .036, .036], { m, col: fell2, pat: 'fur', w: 4, rows: 8, n: 12 }); ball([0, .014, .032], [.019, .013, .012], { m, col: ink, pat: 'gloss', w: 4, rows: 6, n: 10 }); both(s => { const q = headPt(dirOf(s * .55, 1.06), .043); ball(q, [.010, .013, .010], { col: ink, pat: 'gloss', w: 4, rows: 5, n: 8, line: 0 }); }); }
  }

  /* Taschen an der linken Hüfte */
  const gurtL = OT === 'foersterjacke' ? OB.lf : y => aussen(Math.max(y, OB.hem))[0] - table(BODY, y)[1] + (OB.gurt || 0);
  const folge = l => OT === 'foersterjacke' ? l : l.flatMap((q, i) => i ? [[(l[i - 1][0] + q[0]) / 2, (l[i - 1][1] + q[1]) / 2], q] : [q]); // Zwischenpunkte, damit der Gurt der Rundung folgt
  const gurt = (o, r, d) => { strap(y => gurtL(y) + .003 + (OT === 'anglerweste' ? .022 * Math.exp(-(((y - .880) / .045) ** 2)) : 0), folge([[.95, 1.225], [.70, 1.18], [.42, 1.11], [.10, 1.03], [-.25, .96], [-.62, .89], [-1.0 - d * .5, .82], [-1.25 - d, .77]]), r, o); strap(y => gurtL(y) + .003, folge([[.95, 1.225], [1.5, 1.245], [2.2, 1.22], [2.7, 1.13], [3.2, 1.03], [3.7, .93], [4.2 - d * .3, .84], [4.7 - d, .77]]), r, o); };
  const bagW = p => [BI.bag, .8, BI.legL, .2], bx = Math.max(aussen(.735)[0], aussen(.79)[0]);
  // Lage einer Tasche: etwas hinter der Hüfte, damit die Hand daran vorbeischwingt; x nach hinten, z nach außen
  const taschenLage = (tiefe, y = .735) => face([-.965 * (bx + tiefe), y, .26 * (aussen(.735)[1] + tiefe) + .030], [-1, 0, .30]);
  if (TA === 'umhaengetasche') {
    const alt = OT === 'foersterjacke'; gurt({ col: '#8a5a34' }, .0105, alt ? 0 : .22); const m = alt ? face([-.250, .735, .005], [-1, 0, -.05]) : taschenLage(.032), w = bagW;
    ball([0, 0, 0], [.085, .070, .034], { m, e: .5, col: '#9a683c', rows: 7, n: 14, w }); ball([0, .028, .010], [.090, .047, .032], { m, e: .5, col: '#7d5030', rows: 6, n: 14, w }); ball([0, -.012, .040], [.011, .015, .007], { m, col: '#e0b84e', pat: 'gloss', rows: 4, n: 8, w });
  }
  if (TA === 'angeltasche') {
    const w = bagW, ca = '#c2a86f', le = '#7a4d2c', m = taschenLage(.040); gurt({ col: '#6f6a45' }, .0115, .22);
    ball([0, 0, 0], [.098, .074, .040], { m, e: .45, col: ca, rows: 8, n: 16, w }); ball([0, .034, .010], [.103, .044, .038], { m, e: .45, col: '#a98e58', rows: 7, n: 16, w }); ball([0, -.036, .034], [.074, .030, .016], { m, e: .5, col: ca, rows: 6, n: 12, w });
    for (const x of [-.055, .055]) { tube([[x, .070, .030], [x, .030, .050], [x, -.010, .050]], .0082, { m, col: le, n: 6, flat: .5, up: [0, 0, 1], w, line: .6 }); ball([x, -.008, .053], [.010, .010, .005], { m, col: '#e0b84e', pat: 'gloss', rows: 4, n: 8, w, line: .5 }); }
    ball([0, .034, .046], [.034, .022, .008], { m, col: '#f4ead2', pat: 'fur', rows: 5, n: 12, w, line: .6 }); for (const [x, y, c] of [[-.018, .036, '#d9503a'], [.002, .030, '#3f8f8c'], [.019, .038, '#e6a92e']]) { ball([x, y, .055], [.0045, .0045, .0045], { m, col: '#3a2a22', rows: 4, n: 6, w, line: 0 }); tube([[x, y + .002, .056], [x - .004, y + .012, .060], [x + .002, y + .021, .058]], t => .0058 * (1 - .6 * t), { m, col: c, pat: 'fur', n: 5, w, line: .4 }); }
  }
  if (TA === 'fischkorb') {
    const w = bagW, we = '#cf9f58', dk = '#a87736', le = '#7a4a2a', m = taschenLage(.046); gurt({ col: le }, .0115, .22);
    ball([0, -.004, 0], [.094, .072, .046], { m, e: .62, col: we, pat: 'weide', rows: 9, n: 18, w, fn: p => { const k = 1 - .10 * ss(.0, -.07, p[1]); p[0] *= k; p[2] *= k; } }); ball([0, .066, 0], [.100, .016, .051], { m, e: .7, col: dk, pat: 'weide', rows: 6, n: 18, w });
    tube([[.004, .078, -.030], [.004, .084, .010], [.004, .078, .046], [.004, .050, .058], [.004, .010, .054]], .0110, { m, flat: .45, up: [1, 0, 0].reverse(), col: le, n: 6, w, line: .6 }); ball([.004, .022, .058], [.014, .012, .006], { m, col: '#e0b84e', pat: 'gloss', e: .7, rows: 5, n: 8, w, line: .5 });
    tube([[.062, .070, -.006], [.070, .098, -.004], [.078, .122, 0]], t => .017 - .008 * t, { m, col: '#7fa3a0', pat: 'gloss', n: 8, flat: .6, up: [0, 0, 1], w }); for (const v of [-1, 1]) ball([0, 0, 0], [.024, .0095, .005], { m: m.clone().multiply(new THREE.Matrix4().makeTranslation(.083 + v * .014, .140 - v * .003, 0)).multiply(new THREE.Matrix4().makeRotationZ(PI / 2 - .25 - v * .62)), col: '#5f8884', rows: 5, n: 8, w, line: .7 }); // Schwanzflosse schaut heraus
  }
  if (TA === 'kuehltasche') {
    const w = bagW, bl = '#86c5e4', dk = '#4d93ba', we = '#fbf7ec', m = taschenLage(.046); gurt({ col: dk }, .0115, .22);
    ball([0, -.006, 0], [.092, .066, .046], { m, e: .32, col: bl, pat: 'gloss', rows: 8, n: 20, w }); ball([0, .062, 0], [.097, .020, .051], { m, e: .36, col: we, pat: 'gloss', rows: 7, n: 20, w }); tube([[-.050, .076, 0], [-.044, .100, 0], [0, .106, 0], [.044, .100, 0], [.050, .076, 0]], .0085, { m, col: dk, n: 7, pat: 'gloss', w });
    loft([[-.004, 0, 0], [0, .037, .037], [.005, .034, .034], [.005, 0, 0]], { n: 18, m: m.clone().multiply(lage([0, -.012, .046], [0, 0, 1])), col: we, w, line: .5 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, p = (r, q = 0) => [Math.sin(a) * r + Math.cos(a) * q, -.012 + Math.cos(a) * r - Math.sin(a) * q, .053]; tube([p(0), p(.014), p(.027)], .0030, { m, col: dk, n: 4, w, line: 0 }); for (const v of [-1, 1]) tube([p(.015), p(.022, v * .008)], .0024, { m, col: dk, n: 4, w, line: 0 }); }
  }
  if (TA === 'drachentasche') {
    const w = bagW, gr = '#168554', hell = '#25a96c', gd = '#f0b43a', m = taschenLage(.044); gurt({ col: '#0f5a3c', pat: 'gloss' }, .0120, .22);
    ball([0, -.004, 0], [.094, .074, .044], { m, e: .55, col: gr, pat: 'schupp', rows: 9, n: 18, w }); ball([0, .036, .010], [.100, .046, .042], { m, e: .6, col: hell, pat: 'schupp', rows: 8, n: 18, w }); tube(Array.from({ length: 13 }, (_, i) => { const a = lerp(-1.6, 1.6, i / 12); return [Math.sin(a) * .097, .036 - Math.cos(a) * .046, .012 + Math.cos(a) * .034 + .006]; }), .0075, { m, col: gd, pat: 'goldk', n: 6, w, line: .6 });
    ball([0, .010, .050], [.030, .025, .012], { m, col: gd, pat: 'goldk', rows: 6, n: 14, w }); ball([0, .010, .057], [.021, .018, .011], { m, col: '#ffcf2e', pat: 'leucht', rows: 6, n: 12, w, line: .5 }); ball([0, .010, .068], [.0045, .0145, .003], { m, col: '#23110c', pat: 'flat', rows: 5, n: 7, w, line: 0 });
    for (const x of [-.060, -.030, 0, .030, .060]) zacke([0, 0, 0], [0, 1, 0], .036 - Math.abs(x) * .22, .012, gd, { m: m.clone().multiply(lage([x, .074, .006], [x * 5, 1, .15])), w, pat: 'goldk' }); for (const x of [-.045, -.015, .015, .045]) zacke([0, 0, 0], [0, 1, 0], .018, .0065, '#fffaf0', { m: m.clone().multiply(lage([x, -.008 + Math.abs(x) * .25, .046], [0, -1, .15])), w, pat: 'flat', line: .5 });
  }
  if (TA === 'schatztruhe') {
    const w = bagW, ho = '#8c4f2a', gd = '#f0b83c', m = taschenLage(.048, .728); gurt({ col: '#6e2a26', pat: 'gloss' }, .0120, .22);
    ball([0, -.026, 0], [.090, .042, .048], { m, e: .22, col: ho, pat: 'grain', rows: 7, n: 20, w }); ball([0, .032, -.002], [.092, .046, .050], { m, e: .30, col: '#9c5a30', pat: 'grain', rows: 9, n: 20, w, fn: p => { if (p[1] < -.008) p[1] = -.008; else p[1] *= Math.sqrt(Math.max(.25, 1 - .55 * (p[2] / .05) ** 2)); } });
    for (let i = 0; i < 9; i++) ball([-.068 + i * .017, .020 + .003 * (i % 2), .043], [.010, .010, .006], { m, col: i === 4 ? '#e3123a' : '#ffd458', pat: i === 4 ? 'stein' : 'goldk', rows: 5, n: 8, w, line: .4 }); // Münzen quellen heraus
    const reif = (x, y0, y1) => tube([[x, y0, -.046], [x, y0, .050], [x, (y0 + y1) / 2, .052], [x, y1 - .012, .050], [x, y1, .030], [x, y1, -.030]], .0085, { m, col: gd, pat: 'goldk', n: 6, w, line: .6 }); for (const x of [-.062, .062]) { reif(x, -.068, .010); tube([[x, .028, .052], [x, .056, .046], [x, .073, .022], [x, .077, -.010]], .0085, { m, col: gd, pat: 'goldk', n: 6, w, line: .6 }); }
    for (const y of [.010, .028]) tube([[-.092, y, -.030], [-.092, y, .030], [-.082, y, .050], [0, y, .052], [.082, y, .050], [.092, y, .030], [.092, y, -.030]], .0060, { m, col: gd, pat: 'goldk', n: 6, w, line: .6 }); ball([0, .004, .055], [.017, .021, .008], { m, col: gd, pat: 'goldk', e: .7, rows: 6, n: 12, w }); ball([0, .002, .063], [.004, .008, .002], { m, col: '#3a1c12', pat: 'flat', rows: 4, n: 6, w, line: 0 });
  }

  /* Kescher auf dem Rücken: hängt mit dem Netz nach unten */
  if (KE !== 'keiner') {
    const w = BI.net, hi = y => Math.max(.150, aussen(y)[1]), z0 = Math.max(hi(1.2), hi(1.12), OB.schal || 0, HS === 'lang' && !kapuze ? .222 : 0) + .026, z1 = Math.max(hi(.80), hi(.90), hi(.76)) + .030, kipp = Math.atan((z1 - z0) / .43);
    const m = new THREE.Matrix4().makeTranslation(.018, 1.222, z0).multiply(new THREE.Matrix4().makeRotationX(-kipp)).multiply(new THREE.Matrix4().makeRotationZ(-.10)), K = { holzkescher: { rahmen: '#a8703a', pat: 'grain', griff: '#8a5630', netz: '#f2e6c6', metall: '#d9b45c' }, alukescher: { rahmen: '#a9c0ce', pat: 'gloss', griff: '#3a6f9c', netz: '#3f4b52', metall: '#e8763a' }, korallenkescher: { rahmen: '#ff7a4e', pat: 'gloss', griff: '#22a3a6', netz: '#d8fff4', metall: '#fff0d8' }, sternenkescher: { rahmen: '#f0bf4c', pat: 'goldk', griff: '#2c3180', netz: '#cdbcff', metall: '#ffdc72' }, goldkescher: { rahmen: '#f5bb34', pat: 'goldk', griff: '#8d1230', netz: '#ffe39a', metall: '#f5bb34' } }[KE], o = { m, w };
    const rand = a => { const s = Math.sin(a), c = Math.cos(a); return [s * .114 * (1 - .13 * c), -.312 + c * .140, 0]; }, N = 26;
    tube(Array.from({ length: N }, (_, i) => rand(i / N * TAU)), KE === 'alukescher' ? .0088 : .0112, { ...o, closed: true, n: 7, col: K.rahmen, pat: K.pat });
    const sack = (a, u) => { const p = rand(a), v = 1 - Math.pow(1 - u, 1.25); return [p[0] * (1 - v) * (1 + .16 * Math.sin(PI * u)), lerp(p[1], -.375, v) - .030 * Math.sin(PI * u), .010 + .088 * Math.sin(u * PI / 2)]; };
    for (const d of [-1, 1]) for (let i = 0; i < 13; i++) { const a = i / 13 * TAU, p = []; for (let j = 0; j <= 6; j++) { const u = j / 6 * .97; p.push(sack(a + d * u * 1.05, u)); } tube(p, .0026, { ...o, n: 3, col: K.netz, pat: 'flat', line: 0 }); }
    ball(sack(0, 1), [.0085, .0085, .0085], { ...o, col: K.netz, rows: 5, n: 7, line: .5 });
    tube([[0, -.168, 0], [0, -.10, 0], [0, -.02, 0]], t => .0135 + .0035 * Math.sin(PI * t), { ...o, n: 9, col: K.griff, pat: { holzkescher: 'grain', sternenkescher: 'himmel', korallenkescher: 'gloss', goldkescher: 'samt' }[KE] || 'rib' });
    tube(Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU; return [Math.sin(a) * .014, .012 + Math.cos(a) * .014, 0]; }), .0040, { ...o, closed: true, n: 5, col: K.metall, pat: KE === 'goldkescher' || KE === 'sternenkescher' ? 'goldk' : 'gloss', line: .6 });
    tube([[.018, 1.232, z0], [.018, 1.246, z0 - .022], [.018, 1.236, Math.min(z0 - .03, .135)]], .0075, { col: '#5b3a26', n: 6, w: p => { const k = ss(z0 - .04, z0, p[2]); return [2, 1 - k, BI.net, k]; }, line: .6 }); // Schlaufe am Kragen
    const klammer = (y, r, col, pat) => tube(Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU; return [Math.sin(a) * r, y, Math.cos(a) * r]; }), .0045, { ...o, closed: true, n: 5, col, pat, line: .5 }); klammer(-.158, .0165, K.metall, KE === 'goldkescher' || KE === 'sternenkescher' ? 'goldk' : 'gloss'); klammer(-.030, .0165, K.metall, KE === 'goldkescher' || KE === 'sternenkescher' ? 'goldk' : 'gloss');
    const auf = (p, n, r = 0) => m.clone().multiply(lage(p, n, r));
    if (KE === 'holzkescher') tube([.30, .15, 0, -.15, -.30].map(a => { const p = rand(a); return [p[0], p[1], .004]; }), .0145, { ...o, n: 7, col: '#6b4024', pat: 'cloth', line: .6 });
    if (KE === 'korallenkescher') { // Korallenäste, Perlen, Muschel
      for (const [a, l] of [[.62, .044], [1.25, .050], [1.95, .038], [-.70, .048], [-1.35, .042], [-2.05, .046]]) { const p = rand(a), q = [Math.sin(a), Math.cos(a)], g = (r, t, z) => [p[0] + q[0] * r + q[1] * t, p[1] + q[1] * r - q[0] * t, z]; tube([g(0, 0, 0), g(l * .5, l * .12, .004), g(l, l * .34, .006)], t => .0082 * (1 - .3 * t), { ...o, n: 6, col: (x, i) => i > 3 ? '#ffd9b0' : '#ff7a4e', line: .7 }); tube([g(l * .38, l * .08, .003), g(l * .62, -l * .22, .008), g(l * .86, -l * .36, .010)], t => .0064 * (1 - .3 * t), { ...o, n: 6, col: (x, i) => i > 3 ? '#ffd9b0' : '#ff7a4e', line: .7 }); }
      for (const a of [.25, -.25, 2.7, -2.7, PI]) { const p = rand(a); ball([p[0], p[1], .011], [.0105, .0105, .0105], { ...o, col: '#fff4e6', pat: 'perlk', rows: 6, n: 8, line: .5 }); }
      loft([[-.004, 0, 0], [0, .026, .026], [.010, .017, .017], [.013, 0, 0]], { n: 20, m: auf([0, -.166, .014], [0, 0, 1], PI), w, pat: 'gloss', line: .6, col: (p, i, j) => j % 4 < 2 ? '#ffb27e' : '#fff1dd', fn: (p, a) => { const k = 1 + .08 * Math.cos(a * 10); p[0] *= k; p[2] *= k; if (p[2] < 0) p[0] *= 1 + p[2] / .026 * .6; } });
    }
    if (KE === 'sternenkescher') { mond(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, -.172, .012)).multiply(new THREE.Matrix4().makeRotationZ(PI / 2)), .025, .0095, { w, col: '#ffe08a', pat: 'leucht' }); for (const [a, r] of [[.8, .026], [1.7, .020], [2.6, .024], [-.9, .020], [-1.8, .026], [-2.7, .018]]) { const p = rand(a); stern(auf([p[0], p[1], .008], [0, 0, 1], a), r, '#ffdc72', { w, pat: 'leucht' }); } }
    if (KE === 'goldkescher') { juwel(auf([0, -.170, .016], [0, 0, 1]), .024, '#e3123a', { w }); for (const s of [-1, 1]) tube([[s * .010, -.175, .008], [s * .040, -.150, .012], [s * .062, -.166, .012], [s * .054, -.186, .010]], t => .0072 * (1 - .5 * t), { ...o, n: 6, col: '#ffe08a', pat: 'goldk', line: .6 }); for (let i = 1; i < 8; i++) { const a = i / 8 * TAU, p = rand(a); if (i % 2) ball([p[0], p[1], .009], [.0115, .0115, .0115], { ...o, col: '#fff3e2', pat: 'perlk', rows: 6, n: 8, line: .5 }); else juwel(auf([p[0], p[1], .010], [0, 0, 1]), .0145, i === 4 ? '#e3123a' : '#2f7ff0', { w, line: .5 }); }
      loft([[0, .012, .012], [.004, .017, .017], [.022, .021, .021], [.022, .016, .016], [.004, .010, .010]], { n: 20, m: auf([0, -.012, 0], [0, 1, 0]), w, col: '#f5bb34', pat: 'goldk', fn: (p, a) => { if (p[1] > .015) p[1] += .007 * Math.cos(a * 5); } }); }
  }
  return B.build(true);
}

/* Schmuckformen für die Prachtkleidung; m legt fest, wo und wohin (y zeigt weg von der Fläche) */
function zier(THREE, B) {
  const { loft, tube } = B, lage = (p, n, roll = 0) => { const Y = new THREE.Vector3(...n).normalize(), X = new THREE.Vector3(0, 1, 0).cross(Y); if (X.length() < .1) X.set(1, 0, 0).addScaledVector(Y, -Y.x); X.normalize(); return new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y)).setPosition(...p).multiply(new THREE.Matrix4().makeRotationY(roll)); };
  return { lage,
    stern: (m, r, col, o) => loft([[-.16 * r, 0, 0], [0, r, r], [.26 * r, 0, 0]], { n: 10, m, col, pat: 'goldk', line: .5, fn: (p, a) => { if (Math.round(a / TAU * 10) % 2) { p[0] *= .48; p[2] *= .48; } }, ...o }),
    zacke: (p, n, l, r, col, o) => loft([[-r * .4, r, r], [l * .4, r * .74, r * .74], [l, 0, 0]], { n: 6, col, line: .6, ...o, m: o.m ? o.m : lage(p, n) }),
    juwel: (m, r, col, o) => loft([[-.75 * r, 0, 0], [-.1 * r, r, r], [.12 * r, r, r], [.50 * r, .62 * r, .62 * r], [.54 * r, 0, 0]], { n: 8, m, col, pat: 'stein', line: .5, ...o }),
    mond: (m, R, r, o) => { const q = []; for (let i = 0; i <= 12; i++) { const a = lerp(-2.25, 2.25, i / 12); q.push([Math.sin(a) * R, -Math.cos(a) * R + R * .1, 0]); } tube(q, t => .0012 + r * Math.pow(Math.sin(PI * clamp(t, 0, 1)), 1.2), { m, n: 8, line: .7, ...o }); } };
}
/* Maße der Kleidungsstücke. Oberteil: hem Saumhöhe, lf Abstand zum Körper, lang = Mantel, gurt = Zuschlag für den Taschengurt, schal = Kragentiefe hinten */
const OBER = {
  anglerweste: { hem: .796, lf: y => .024 + .016 * ss(.95, .8, y) },
  karohemd: { hem: .865, lf: y => .022 + .012 * ss(.93, .86, y), gurt: .006 },
  regenjacke: { hem: .566, lang: 1, lf: y => .026 + .085 * Math.pow(ss(1.02, .56, y), 1.1) },
  strickpulli: { hem: .80, lf: y => .030 + .022 * Math.exp(-(((y - .87) / .07) ** 2)), schal: .145 },
  foersterjacke: { hem: .70, lang: 1, lf: y => .020 + .040 * ss(.90, .72, y) },
  daunenjacke: { hem: .795, lf: y => .054, gurt: .005 },
  baerenfell: { hem: .735, lf: y => .040 + .026 * Math.exp(-(((y - .88) / .13) ** 2)) },
  kapitaensjacke: { hem: .715, lang: 1, lf: y => .022 + .042 * ss(.92, .72, y) },
  sternenmantel: { hem: .49, lang: 1, lf: y => .024 + .105 * Math.pow(ss(1.02, .48, y), 1.15), gurt: .006, schal: .172 },
  drachenpanzer: { hem: .72, lang: 1, lf: y => .026 + .034 * ss(.93, .74, y), gurt: .008 },
  koenigsmantel: { hem: .47, lang: 1, lf: y => .026 + .110 * Math.pow(ss(1.02, .46, y), 1.15), gurt: .010, schal: .178 }
};
// Hose: r Radien an Hüfte, Knie, Knöchel; end Saum am eigenen Stiefel; bund Höhe und Zugabe am Bund
const HOSEN = {
  cordhose: { col: '#80664b', r: [.092, .074, .07], end: .27 }, jeans: { col: '#4f6c86', pat: 'rib', r: [.097, .082, .076], end: .15, bund: [.95, .006] }, regenhose: { col: '#5d5046', r: [.09, .074, .068], end: .25 },
  wollhose: { col: '#a0653c', pat: 'rib', r: [.093, .076, .064], end: .13 }, foersterhose: { col: '#b8a06c', r: [.108, .088, .066], end: .33 }, wathose: { col: '#757a48', pat: 'gloss', r: [.098, .087, .080], end: .15, bund: [.95, .006] },
  baerenhose: { col: '#94613a', pat: 'fur', r: [.105, .096, .088], end: .10, bund: [.93, .008] }, kapitaenshose: { col: '#f1ead9', r: [.092, .078, .074], end: .15 }, sternenhose: { col: '#3d3690', pat: 'himmel', r: [.094, .082, .070], end: .15 },
  drachenhose: { col: '#13694a', pat: 'schupp', r: [.095, .080, .068], end: .15 }, koenigshose: { col: '#31408f', pat: 'samt', r: [.098, .088, .070], end: .15 }
};
// Stiefel: hoch = Schafthöhe, die Hose steckt mit Radius innen darin; sonst fällt sie bis saum mit mindestens Radius weit darüber
const STIEFEL = {
  gummistiefel: { hoch: .33, innen: .058 }, schnuerstiefel: { saum: .15, weit: .078 }, regenstiefel: { hoch: .31, innen: .062 }, winterstiefel: { hoch: .19, innen: .052 }, foersterstiefel: { hoch: .40, innen: .062 }, sandalen: { saum: .165, weit: .068 },
  baerentatzen: { hoch: .205, innen: .050 }, kapitaensstiefel: { hoch: .37, innen: .060 }, sternenstiefel: { hoch: .30, innen: .060 }, drachenstiefel: { hoch: .36, innen: .060 }, koenigsstiefel: { hoch: .345, innen: .062 }
};
const STAMM = Object.fromEntries(TEILE.map(n => [n, Object.fromEntries(window.OUTFITS.map(o => [o.teile[n], o.id]).filter(q => !q[0].startsWith('kein')))]));

const pick = (list, v, d) => { let i = typeof v === 'number' ? v | 0 : list.findIndex(e => (e.id || e) === v); return list[i] ? i : d; };
const cleanLook = (l, vor) => { // vor: bisheriges Aussehen, gilt für alles nicht Genannte. Ein neues outfit zieht alle Teile um, genannte Teile gehen vor
  l = l || {}; const b = window.BODIES, hat = l.outfit !== undefined && l.outfit !== null, outfit = hat ? pick(window.OUTFITS, l.outfit, 0) : vor ? vor.outfit : 0, basis = hat || !vor ? window.OUTFITS[outfit].teile : vor, teile = {};
  for (const n of TEILE) { const K = window.KLEIDUNG[n], v = l[n]; teile[n] = v === undefined || v === null ? basis[n] : K[pick(K, v, Math.max(0, K.findIndex(e => e.id === window.OUTFITS[0].teile[n])))].id; }
  if (vor) l = { ...vor, ...l }; return { ...teile, outfit: Math.max(0, window.OUTFITS.findIndex(o => TEILE.every(n => o.teile[n] === teile[n]))) || (TEILE.every(n => window.OUTFITS[0].teile[n] === teile[n]) ? 0 : outfit), bart: !!l.bart, skin: pick(b.skin, l.skin, 1), hair: pick(b.hair, l.hair, 0), hairColor: pick(b.hairColor, l.hairColor, 1) }; };

/* ---------- Angelruten ---------- */
const ROD = {
  bambus: { blank: '#d8b160', grip: '#b98a56', gp: 'cork', wrap: '#7c4a2c', metal: '#c9a24a', reel: '#8a5a34', node: 1 },
  lack: { blank: '#b3261e', pat: 'gloss', grip: '#3a2420', gp: 'rib', wrap: '#e6b84a', metal: '#e6b84a', reel: '#7d1a17' },
  wald: { blank: '#3f5f43', pat: 'gloss', grip: '#d3a46a', gp: 'cork', wrap: '#e8d6a6', metal: '#b9b4a2', reel: '#2f4735' },
  carbon: { blank: '#2b2a2d', pat: 'gloss', grip: '#3a393c', gp: 'rib', wrap: '#f0752a', metal: '#f0752a', reel: '#3b3a3e' },
  treibholz: { blank: '#bfa98c', pat: 'grain', grip: '#d9c08e', gp: 'rope', wrap: '#6f8f8c', metal: '#8d8272', reel: '#8a7259', wild: 1 },
  regenbogen: { blank: '#ffffff', pat: 'rainbow', grip: '#fbf0e2', gp: 'cloth', wrap: '#f7d25c', metal: '#f7d25c', reel: '#e77fb0' }
};
const BUTT = .27, TIP = 1.83, TILT = .12, CR = [-.050, -.082, -.115];
function rodTemplate(THREE, d) {
  const B = Builder(THREE), { loft, ball, tube } = B, along = new THREE.Matrix4().makeRotationX(-PI / 2); // y -> -z
  const cx = s => d.wild ? .010 * Math.sin(s * 5.2 + .4) * ss(.2, .5, s) : 0, cy = s => d.wild ? .012 * Math.sin(s * 3.7) * ss(.2, .5, s) : 0;
  const rad = s => lerp(.0098, .0030, Math.pow(clamp((s - .25) / (TIP - .25), 0, 1), .85)) * (d.wild ? 1.25 + .15 * Math.sin(s * 23) : 1);
  // loft: y = Strecke s, z -> Höhe (rotX -90: z -> y)
  const q = [[.2, 0, 0]]; for (let i = 0; i <= 44; i++) { const s = lerp(.2, TIP, i / 44); let r = rad(s); q.push([s, r, r, cx(s), cy(s)]); if (d.node && i % 5 === 2) q.push([s + .006, r * 1.5, r * 1.5, 0, 0], [s + .012, r * 1.5, r * 1.5, 0, 0], [s + .017, r, r, 0, 0]); } q.push([TIP + .004, 0, 0, cx(TIP), cy(TIP)]);
  loft(q, { n: 7, m: along, col: d.node ? (p, i) => B.mixc(d.blank, '#a87b36', .5 + .5 * Math.sin(p[2] * 9)) : d.blank, pat: d.pat || 'cloth' });
  const g = d.gp === 'rope' ? { col: d.grip, pat: 'rib' } : { col: d.grip, pat: d.gp };
  loft([[-BUTT - .008, 0, 0], [-BUTT - .006, .013, .013], [-BUTT, .0185, .0185], [-BUTT + .03, .0185, .0185], [-BUTT + .045, .0145, .0145], [-.10, .013, .013], [0, .0135, .0135], [.06, .0135, .0135], [.066, .011, .011], [.17, .011, .011], [.176, .0135, .0135], [.26, .0145, .0145], [.30, .0125, .0125], [.312, .008, .008], [.312, 0, 0]], { n: 10, m: along, ...g });
  if (d.gp === 'rope') for (let i = 0; i < 9; i++) tube(Array.from({ length: 9 }, (_, j) => { const a = j / 9 * TAU, s = -.2 + i * .052 + j * .0012; return [Math.sin(a) * .0145, Math.cos(a) * .0145, -s]; }), .0052, { col: i % 2 ? '#c4a873' : d.grip, closed: true, n: 5 });
  const ringAt = (s, h, r, c, o) => loft([[s - h, r * .7, r * .7, cx(s), cy(s)], [s - h, r, r, cx(s), cy(s)], [s + h, r, r, cx(s), cy(s)], [s + h, r * .7, r * .7, cx(s), cy(s)]], { n: 8, m: along, col: c, pat: 'gloss', ...o });
  ringAt(.07, .006, .0155, d.metal); ringAt(.172, .006, .0155, d.metal); ringAt(-BUTT + .036, .005, .0195, d.metal); ringAt(.33, .014, .0118, d.wrap);
  [.52, .80, 1.06, 1.30, 1.50, 1.67, TIP].forEach((s, i) => { const R = [.021, .0165, .0135, .0115, .010, .009, .008][i], r = rad(s), x = cx(s), y = cy(s) - r - R * .95; ringAt(s, .013, r * 1.35, d.wrap, { line: .6 }); tube(Array.from({ length: 11 }, (_, j) => { const a = j / 11 * TAU; return [x + Math.sin(a) * R, y + Math.cos(a) * R, -s]; }), .0024, { closed: true, col: d.metal, n: 5, pat: 'gloss', line: .5 }); });
  if (d.wild) { tube([[cx(.62), cy(.62), -.62], [.022, .020, -.66], [.034, .028, -.70]], t => .0075 * (1 - .5 * t), { col: d.blank, pat: 'grain', n: 6 }); ball([.036, .034, -.712], [.011, .003, .016], { col: '#d08a3c', rows: 5, n: 7 }); }
  if (d.pat === 'rainbow') for (const [s, c] of [[.40, '#fff3c0'], [-.12, '#ffd6ea']]) ball([0, .017, -s], [.011, .011, .011], { col: c, rows: 5, n: 7, e: 1.7, pat: 'flat' });
  // Rolle unter der Rute
  tube([[0, -.010, -.118], [0, -.045, -.118]], .0062, { col: d.metal, n: 6, pat: 'gloss' }); ball([0, -.080, -.112], [.026, .034, .036], { col: d.reel, pat: 'gloss', rows: 8, n: 12, e: .85 });
  loft([[.142, .010, .010], [.146, .031, .031], [.153, .031, .031], [.156, .024, .024], [.182, .024, .024], [.185, .031, .031], [.193, .029, .029], [.197, 0, 0]], { n: 14, m: along.clone().setPosition(0, -.082, 0), col: (p) => p[2] < -.155 && p[2] > -.184 ? '#efe3c4' : d.metal, pat: 'gloss' });
  tube(Array.from({ length: 9 }, (_, j) => { const a = PI * j / 8; return [Math.cos(a) * .037, -.082 - Math.sin(a) * .037, -.168]; }), .0028, { col: d.metal, n: 5, pat: 'gloss' });
  const body = B.build(false), K = Builder(THREE);
  K.tube([[.026, 0, 0], [-.004, 0, 0]], .007, { col: d.metal, n: 6, pat: 'gloss' }); K.tube([[-.004, 0, 0], [-.008, .026, 0], [-.008, .050, 0]], .0055, { col: d.metal, n: 6, pat: 'gloss' }); K.ball([-.022, .050, 0], [.016, .011, .011], { col: d.grip, rows: 6, n: 8, e: .8, pat: d.gp === 'cork' ? 'cork' : 'cloth' });
  return { body, crank: K.build(false) };
}
/* ---------- Prachtruten: eigene Muster, eigene Formen und ein Punktnetz für Effekte ---------- */
Object.assign(PAT, { lackb: 20, koral: 21, eis: 22, lava: 23, nacht: 24, schuppe: 25, goldg: 26, metall: 27, gem: 28, glut: 29, perl: 30, bunt: 31 });
const PRACHT_FN = `
 float h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
 float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 o=vec2(0,1);
  return mix(mix(mix(h3(i),h3(i+o.yxx),f.x),mix(h3(i+o.xyx),h3(i+o.yyx),f.x),f.y),mix(mix(h3(i+o.xxy),h3(i+o.yxy),f.x),mix(h3(i+o.xyy),h3(i+1.),f.x),f.y),f.z);}
 float riss(vec3 p){vec3 i=floor(p),f=fract(p);float a=9.,b=9.;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){vec3 g=vec3(x,y,z),c=i+g;
  float d=length(g+vec3(h3(c),h3(c+17.),h3(c+31.))-f);if(d<a){b=a;a=d;}else if(d<b)b=d;}return b-a;}`;
// U: Meter auf der Fläche, R: Ort an der geraden Rute, s: Strecke ab Griff, e: Eigenleuchten
const PRACHT_MUSTER = `
 {int P=int(vPat+.5);if(P>19){vec2 U=vU;vec3 R=vR,B=max(vColor,vec3(.004)),c=B,e=vec3(0.),n=normalize(vNormal),w=normalize(vViewPosition);float s=-R.z,t=uT,fr=1.-abs(dot(n,w));
  vec3 fn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));float gl=dot(n,normalize(vec3(.35,.62,.62)));
  if(P==20){vec2 g=vec2(U.x/.045,U.y/.062);float r=floor(g.y);g.x+=r*.5;vec2 p=(fract(g)-.5)*vec2(.0315,.062);p.y+=.010*sin(r*2.4);float a=atan(p.y,p.x)+r,l=length(p),q=.0125*(.60+.40*sqrt(abs(cos(a*2.5))));
   vec3 b=mix(vec3(.80,.16,.30),vec3(1.,.90,.92),step(B.g,.62));c=mix(c,b,step(l,q));c=mix(c,vec3(.72,.08,.20),step(l,.0030)+step(abs(l-.0062),.0009)*step(.86,abs(cos(a*2.5))));
   c*=1.+.5*smoothstep(.955,.965,gl);}
  else if(P==21){float k=abs(n3(R*vec3(75.,75.,34.)+vec3(0.,0.,t*.25))-.5);c=mix(c,vec3(.62,.98,.90),(1.-smoothstep(.02,.06,k))*.75);c=mix(c,c*vec3(.45,.75,.95),smoothstep(.5,.8,n3(R*vec3(40.,40.,11.)+9.)));c*=1.+.5*smoothstep(.955,.965,gl);}
  else if(P==22){float k=.5+.5*dot(fn,normalize(vec3(.35,.72,.5)));k=floor(k*5.)/4.;c=mix(B*vec3(.30,.58,.86),mix(B,vec3(1.),.55),clamp(k,0.,1.));
   float v=abs(n3(R*vec3(95.,95.,42.))-.5);c=mix(c,vec3(1.),(1.-smoothstep(.0,.035,v))*.6);float in2=n3(R*vec3(60.,60.,24.)+w*1.6);c=mix(c,vec3(.30,.66,.90),smoothstep(.55,.75,in2)*.45);
   e=vec3(.45,.80,1.)*pow(fr,2.5)*.40+vec3(1.)*step(.985,h3(floor(R*260.)))*pow(.5+.5*sin(t*2.6+h3(floor(R*260.)+3.)*40.),10.);}
  else if(P==23){float d=riss(R*vec3(64.,64.,34.)),z=.60+.40*sin(t*2.1-s*6.)*(.6+.4*sin(t*.73+s*2.));float k=1.-smoothstep(.05,.17,d),h=1.-smoothstep(.0,.50,d);
   c*=.75+.6*n3(R*220.);e=mix(vec3(.95,.10,.01),vec3(1.,.62,.10),k*z)*k*(.55+.95*z)+vec3(.85,.13,.01)*h*h*.55*z;c*=1.-k*.9;}
  else if(P==24){float m=n3(R*vec3(26.,26.,7.)+vec3(0.,0.,t*.06));c=mix(vec3(.010,.022,.125),vec3(.060,.030,.30),smoothstep(.34,.70,m));c=mix(c,vec3(.20,.065,.47),smoothstep(.62,.84,m)*.8);
   for(int i=0;i<2;i++){vec3 q=R*(i==0?vec3(105.,105.,80.):vec3(62.,62.,44.))+vec3(0.,0.,t*(i==0?.35:.22)),j=floor(q);float h=h3(j+float(i)*7.);vec3 f=fract(q)-.5;
    float a=smoothstep(.36,.20,length(f))*step(i==0?.80:.84,h);e+=a*mix(vec3(1.,.80,.38),vec3(.85,.90,1.),step(.93,h))*(.35+.85*pow(.5+.5*sin(t*2.7+h*170.),3.));}
   e+=vec3(.08,.05,.30)*pow(fr,2.);c*=1.+.6*smoothstep(.95,.965,gl);}
  else if(P==25){vec2 g=vec2(U.x/.018,U.y/.0165);float r=floor(g.y);g.x+=.5*mod(r,2.);vec2 f=fract(g)-vec2(.5,.05);float fd=1.-smoothstep(.30,.75,max(fwidth(g.y),0.)),a=length(f*vec2(1.,.72));
   vec3 q=mix(B*.55,B*1.35,smoothstep(.0,.52,a));float k=smoothstep(.44,.50,a);q=mix(q,mix(vec3(.90,.52,.09),B*.35,smoothstep(.58,.64,a)),k);c=mix(B,q,fd);
   c=mix(c,vec3(1.,.74,.24),pow(fr,3.)*.55);c*=1.+.7*smoothstep(.93,.95,gl);e=B*(.10+.65*pow(.5+.5*sin(s*7.-t*1.5),10.));}
  else if(P==26||P==27){vec3 r=reflect(-w,n);float y=r.y*.75+r.x*.25;c=mix(B*vec3(.42,.30,.20),B,smoothstep(-.62,-.10,y));c=mix(c,B*.62,smoothstep(.10,.16,y)*(1.-smoothstep(.26,.34,y)));c=mix(c,mix(B,vec3(1.,.97,.80),.62),smoothstep(.50,.56,y));
   if(P==26){float fd=1.-smoothstep(.10,.30,fwidth(U.x)/.045*4.),v=U.y/.052,x=fract(U.x/.045+.0)-.5,k=abs(x-.24*sin(v*6.2832)),o=abs(length(vec2(x+.24*sin(floor(v*2.+.5)*3.1416+1.5708),(fract(v*2.+.5)-.5)*.62))-.13);
    float l=max(1.-smoothstep(.030,.055,k),1.-smoothstep(.022,.045,o));c=mix(c,B*vec3(.38,.24,.12),l*.75*fd);}
   float z=mod(t*.95,3.6)-.6,g=exp(-pow((s-z)/.085,2.));e=B*.10+vec3(1.,.82,.42)*g*(P==26?1.15:.45*step(.5,B.r));}
  else if(P==28){float k=.5+.5*dot(fn,normalize(vec3(.4,.7,.45)));k=floor(k*4.)/3.;c=mix(B*.35,B*1.1+.10,k);e=B*(.22+.25*k)+vec3(1.)*pow(max(0.,dot(fn,normalize(vec3(sin(t*.9)*.6,.6,.7)))),26.)*.7+B*pow(fr,2.)*.6;}
  else if(P==29){e=B*(.80+.22*sin(t*2.1-s*6.));c=B*.35;}
  else if(P==30){c=mix(B,vec3(1.,.70,.74),smoothstep(.25,.7,fr)*.55);c=mix(c,vec3(.62,.92,.90),smoothstep(.65,1.,fr)*.6);c*=1.+.6*smoothstep(.93,.95,gl);}
  else if(P==31)c*=1.+.45*smoothstep(.955,.965,gl);
  float m=P==22?.72:P==24?.8:P==21||P==20||P==31?.5:P==28||P==30?.35:0.;e+=c*m*.92;c*=1.-m; // kühle Farben sollen im warmen Licht nicht vergilben
  diffuseColor.rgb*=c/B;totalEmissiveRadiance+=e;}}`;
const prachtMat = (C, k) => k.pracht || (k.pracht = C.toon({}, { vert: 'attribute float pat;attribute vec3 rest;varying float vPat;varying vec2 vU;varying vec3 vR;', vertMain: 'vPat=pat;vU=uv;vR=rest;', frag: 'uniform float uT;varying float vPat;varying vec2 vU;varying vec3 vR;' + C.NOISE + PRACHT_FN, mapFrag: PATTERN + PRACHT_MUSTER, key: 'pracht' }));

// art: 0 Blütenblatt, 1 Blase, 2 Schneeflocke, 3 Nebel, 4 Glut, 5 Stern, 6 grüner Funke, 7 Goldglanz (alle lösen sich und bleiben in der Welt), 8 Schein, 9 Aufblitzen (sitzen fest), 10 Lichtlauf
// frei: s Bereich auf der Rute, leben und mass (Durchmesser in m) von..bis, pause Sekunden bis zum nächsten
const PRACHT = {
  kirsche: { dick: 1.12, metal: '#e2a08e', knauf: ['#fff0ee', 'perl'], frei: [{ art: 0, n: 5, s: [.35, 1.35], leben: [2.6, 3.6], mass: [.030, .040], pause: [1.5, 5], farben: ['#ffc4d4', '#ff9fba', '#fff0f2'] }] },
  koralle: { dick: 1.22, metal: '#f2dcae', knauf: ['#fff3e2', 'perl'], frei: [{ art: 1, n: 10, s: [.3, 1.5], leben: [1.6, 2.6], mass: [.016, .032], pause: [.4, 2.5], farben: ['#c9fff4', '#8ff0e4'] }] },
  eis: { dick: 1.30, metal: '#cfe6ff', knauf: ['#bfe9fb', 'eis'], frei: [{ art: 2, n: 18, s: [.3, 1.75], leben: [2, 3.2], mass: [.026, .046], pause: [.1, 1], farben: ['#ffffff', '#d8f4ff'] }, { art: 3, n: 12, s: [-.2, 1.5], leben: [2, 3], mass: [.16, .28], pause: [0, .3], farben: ['#dff4ff'] }] },
  lava: { dick: 1.52, metal: '#5b4038', knauf: ['#ff8a1e', 'glut'], frei: [{ art: 4, n: 38, s: [-.1, 1.75], leben: [1, 2.1], mass: [.016, .036], pause: [0, .4], farben: ['#ff9420', '#ff5a0c', '#ffb52e'] }] },
  sterne: { dick: 1.52, metal: '#f3c657', knauf: ['#ffe9a8', 'glut'], frei: [{ art: 5, n: 34, s: [.1, 1.83], leben: [1.6, 3], mass: [.026, .056], pause: [0, .6], farben: ['#ffe08a', '#ffffff', '#c9b2ff', '#ffc94a'] }] },
  drache: { dick: 1.74, metal: '#eab03c', knauf: ['#35e58c', 'gem'], frei: [{ art: 6, n: 56, s: [-.2, 1.8], leben: [1, 2.1], mass: [.030, .064], pause: [0, .35], farben: ['#5dffa6', '#b8ffc2', '#22d67c', '#ffe27a'] }] },
  gold: { dick: 1.92, metal: '#ffc53d', knauf: ['#ff2348', 'gem'], frei: [{ art: 7, n: 88, s: [-.25, 1.84], leben: [1.1, 2.4], mass: [.034, .092], pause: [0, .2], farben: ['#ffd75a', '#fff6cf', '#ffbd2e', '#ffe58c'] }] }
};
const RINGE = [.52, .80, 1.06, 1.30, 1.50, 1.67, TIP];
function prachtTemplate(THREE, key) {
  const d = PRACHT[key], B = Builder(THREE), { loft, ball, tube, mixc } = B, along = new THREE.Matrix4().makeRotationX(-PI / 2), fest = [], me = d.metal;
  const rad = s => lerp(.0098, .0032, Math.pow(clamp((s - .25) / (TIP - .25), 0, 1), .85)) * d.dick, at = (s, a, r) => [Math.sin(a) * r, Math.cos(a) * r, -s]; // a: 0 oben, + rechts
  const zufall = (z => () => (z = z * 16807 % 2147483647) / 2147483647)(4242);
  // Lage mit y entlang n
  const lage = (p, n, roll = 0) => { const Y = new THREE.Vector3(...n).normalize(), X = new THREE.Vector3(0, 0, 1).cross(Y); if (X.length() < .1) X.set(1, 0, 0); X.normalize(); return new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y)).setPosition(...p).multiply(new THREE.Matrix4().makeRotationY(roll)); };
  const ring = (s, h, r, c, o) => loft([[s - h, r * .7, r * .7], [s - h, r, r], [s + h, r, r], [s + h, r * .7, r * .7]], { n: 10, m: along, col: c, pat: 'metall', ...o });
  const reif = (p, m, R, r, c, o) => tube(Array.from({ length: 13 }, (_, j) => { const a = j / 13 * TAU; return [p[0] + Math.sin(a) * R, p[1] + Math.cos(a) * R, p[2]]; }), r, { closed: true, n: 5, col: c, pat: 'metall', line: .5, m, ...o });
  const stab = (col, pat, o = {}) => { const N = o.stufen || 44, q = [[.304, 0, 0]]; for (let i = 0; i <= N; i++) { const s = lerp(.304, TIP, i / N), r = rad(s) * (o.form ? o.form(s, i) : 1); q.push([s, r, r]); } q.push([TIP + .004, 0, 0]); loft(q, { n: 8, m: along, col, pat, ...o }); };
  const griff = (hinten, vorn = hinten, end = -BUTT) => { // hinter der Hand, unter der Hand und Vordergriff
    loft([[end, 0, 0], [end, .0165, .0165], [end + .03, .0185, .0185], [-.19, .0155, .0155], [-.10, .0135, .0135], [0, .0135, .0135], [.06, .0135, .0135], [.066, .011, .011], [.17, .011, .011]], { n: 12, m: along, ...hinten });
    loft([[.17, 0, 0], [.172, .0135, .0135], [.20, .0150, .0150], [.26, .0155, .0155], [.30, .0140, .0140], [.312, .010, .010], [.312, 0, 0]], { n: 12, m: along, ...vorn }); };
  const fuehrung = (c, wr, o = {}) => RINGE.forEach((s, i) => { const R = [.024, .019, .0155, .0135, .012, .0105, .009][i], r = rad(s), y = -r - R * .95; ring(s, .014, r * 1.3, wr, { line: .6, ...o.wickel }); reif([0, y, -s], null, R, o.r || .0028, c, o); if (o.doppelt && i < 5) reif([0, y, -s - .006], null, R * .72, .0020, c, o); });
  const rolle = (koerper, spule, o = {}) => {
    if (!o.fuss) tube([[0, -.010, -.118], [0, -.045, -.118]], .0066, { col: me, n: 6, pat: 'metall' });
    if (koerper) ball([0, -.080, -.110], [.028, .035, .038], { rows: 8, n: 12, e: .85, ...koerper });
    loft([[.142, .010, .010], [.146, .033, .033], [.153, .033, .033], [.156, .025, .025], [.182, .025, .025], [.185, .033, .033], [.193, .031, .031], [.197, 0, 0]], { n: o.n || 16, m: along.clone().setPosition(0, -.082, 0), col: p => p[2] < -.155 && p[2] > -.184 ? spule : me, pat: 'metall', ...o.sp });
    tube(Array.from({ length: 9 }, (_, j) => { const a = PI * j / 8; return [Math.cos(a) * .039, -.082 - Math.sin(a) * .039, -.168]; }), .0030, { col: me, n: 5, pat: 'metall' });
  };
  const bluete = (m, r, c0, c1) => { loft([[-.12 * r, 0, 0], [0, .5 * r, .5 * r], [.26 * r, r, r], [.31 * r, .95 * r, .95 * r], [.13 * r, .45 * r, .45 * r], [.08 * r, 0, 0]], { n: 20, m, pat: 'bunt', line: .5, col: (p, i) => i > 3 ? c1 : i < 2 ? c1 : c0, fn: (p, a) => { const f = .58 + .42 * Math.sqrt(Math.abs(Math.cos(a * 2.5))); p[0] *= f; p[2] *= f; } }); ball([0, .16 * r, 0], [.17 * r, .13 * r, .17 * r], { m, col: '#ffd873', rows: 4, n: 6, pat: 'flat', line: 0 }); };
  const stern = (m, r, c, o) => loft([[-.24 * r, 0, 0], [0, r, r], [.24 * r, 0, 0]], { n: 10, m, col: c, pat: 'metall', line: .5, fn: (p, a) => { if (Math.round(a / TAU * 10) % 2) { p[0] *= .46; p[2] *= .46; } }, ...o });
  const kristall = (p, n, l, r, c, o) => loft([[-r * .5, r * .5, r * .5], [l * .12, r, r], [l * .62, r * .92, r * .92], [l, 0, 0]], { n: 6, m: lage(p, n, zufall()), col: c, pat: 'eis', line: .5, ...o });
  const zacke = (p, n, l, r, c, o) => loft([[-r * .5, r, r], [l * .4, r * .72, r * .72], [l, 0, 0]], { n: 5, m: lage(p, n, zufall() * 3), col: c, line: .6, ...o });
  const juwel = (m, r, c, o) => loft([[-.75 * r, 0, 0], [-.1 * r, r, r], [.12 * r, r, r], [.52 * r, .62 * r, .62 * r], [.56 * r, 0, 0]], { n: 8, m, col: c, pat: 'gem', line: .5, ...o });
  // Krone: Reif mit Zacken, Achse y
  const krone = (m, r, h, zn, c, stein) => {
    const n = zn * 4; loft([[0, r * .84, r * .84], [0, r, r], [h * .30, r * 1.03, r * 1.03], [h * .55, r * 1.26, r * 1.26], [h * .55, r * 1.16, r * 1.16], [h * .30, r * .92, r * .92], [0, r * .84, r * .84]], { n, m, col: c, pat: 'metall', fn: (p, a) => { if (p[1] > h * .5) p[1] += h * .45 * (Math.abs(((a / TAU * zn) % 1) * 2 - 1) * 2 - 1); } });
    for (let i = 0; i < zn; i++) { const a = i / zn * TAU, b = a + PI / zn; ball([Math.sin(a) * r * 1.24, h * 1.04, Math.cos(a) * r * 1.24], [r * .15, r * .15, r * .15], { m, col: '#fff3d6', pat: 'perl', rows: 4, n: 6, line: .4 }); juwel(m.clone().multiply(lage([Math.sin(b) * r * 1.02, h * .22, Math.cos(b) * r * 1.02], [Math.sin(b), 0, Math.cos(b)])), r * .23, stein[i % stein.length], { n: 6, line: 0 }); }
  };
  const hinten = along.clone().multiply(new THREE.Matrix4().makeRotationX(PI)); // y zeigt zum Griffende (+z)

  if (key === 'kirsche') {
    const rosa = '#f3a2ba', weiss = '#fff1f0', rinde = '#543630', tief = '#c94a70';
    stab(p => mixc(weiss, rosa, ss(.25, .75, .5 + .5 * Math.sin(-p[2] * 9.5 - .6))), 'lackb'); const bark = { col: (p, i) => i % 2 ? rinde : '#3f2824', pat: 'grain', fn: (p, a) => { const k = 1 + .10 * Math.sin(a * 3 + p[1] * 60) * Math.sin(p[1] * 90); p[0] *= k; p[2] *= k; } }; griff(bark, bark);
    for (const s of [-.225, -.17, .23, .275]) ring(s, .0022, .0172, '#a67a68', { pat: 'grain', line: 0 });
    ball([0, 0, BUTT + .004], [.020, .020, .012], { col: rosa, pat: 'gloss' }); bluete(lage([0, 0, BUTT + .012], [0, .15, 1]), .025, weiss, tief);
    ring(.07, .005, .0155, me); ring(.172, .006, .0160, me); ring(.33, .016, .0140, tief, { pat: 'rib' }); fuehrung(me, tief, { wickel: { pat: 'rib' } });
    const zweig = []; for (let i = 0; i <= 16; i++) { const s = lerp(.345, .66, i / 16); zweig.push(at(s, i * .48 - .4, rad(s) + .0035 + .003 * (i % 3 === 0))); } tube(zweig, t => .0044 * (1 - .55 * t), { col: rinde, pat: 'grain', n: 5 });
    for (const [s, a, r, c] of [[.385, .5, .029, 0], [.43, -1.1, .021, 1], [.52, .3, .024, 1], [.60, -.6, .027, 0], [.80, .5, .023, 1], [.835, -.7, .016, 0], [1.06, -.3, .020, 0], [1.30, .5, .016, 1]]) { const p = at(s, a, rad(s) + .006); bluete(lage(p, [Math.sin(a), Math.cos(a), .25], s * 9), r, c ? rosa : weiss, c ? '#ffe3ea' : '#f27d9d'); }
    for (const [s, a] of [[.47, 1.2], [.635, .9], [.665, -.2]]) ball(at(s, a, rad(s) + .008), [.0062, .0062, .0075], { col: '#ef7f9f', pat: 'gloss', rows: 5, n: 7, line: .5 });
    rolle({ col: weiss, pat: 'bunt' }, rosa); bluete(lage([.026, -.080, -.106], [1, .1, .2]), .025, rosa, '#ffe9ee'); bluete(lage([0, -.080, -.074], [0, .1, 1]), .020, weiss, '#f27d9d');
  }
  if (key === 'koralle') {
    const tk = '#1fa5a8', or = '#ff7446', hell = '#ffd9b0', sand = '#ecd3a0';
    stab(p => mixc(tk, '#7fe0d0', ss(.3, 1.7, -p[2])), 'koral', { form: s => 1 + .05 * Math.sin(s * 60) }); griff({ col: sand, pat: 'cloth' }, { col: sand, pat: 'cloth' });
    for (const [a, b] of [[-.215, -.115], [.185, .295]]) for (let s = a; s < b; s += .0135) reif([0, 0, -s], null, .0142, .0052, Math.round((s - a) / .0135) % 3 ? sand : '#c9a872', { pat: 'cloth', n: 5 });
    const schnecke = []; for (let i = 0; i <= 14; i++) schnecke.push([i * .0062 - .004, .021 * (1 - i / 14.5) * (i % 2 ? 1.12 : .92), .021 * (1 - i / 14.5) * (i % 2 ? 1.12 : .92)]); loft([[-.005, 0, 0], ...schnecke, [.088, 0, 0]], { n: 12, m: hinten.clone().setPosition(0, 0, .235), col: (p, i) => i % 4 < 2 ? '#fff0dc' : '#f39a6a', pat: 'gloss' });
    ring(.07, .005, .0158, me); ring(.172, .006, .0165, me); ring(.33, .015, .0155, or, { pat: 'rib' }); fuehrung(me, or, { wickel: { pat: 'rib' } });
    const ast = (s, a, l, r) => { const o = [Math.sin(a), Math.cos(a)], p = (x, y, q = 0) => [o[0] * x + o[1] * q, o[1] * x - o[0] * q, -s - y], b = rad(s) * .6, T = c => (q, i) => i > 4 ? c : or; const dick = t => r * (1 - .28 * t);
      tube([p(b, 0), p(b + l * .32, l * .10), p(b + l * .62, l * .34, l * .06), p(b + l, l * .50, l * .10)], dick, { col: T(hell), n: 6, line: .7 }); tube([p(b + l * .30, l * .08), p(b + l * .52, -l * .16, -l * .12), p(b + l * .86, -l * .26, -l * .16)], t => dick(t) * .82, { col: (q, i) => i > 3 ? hell : or, n: 6, line: .7 }); tube([p(b + l * .56, l * .28, l * .05), p(b + l * .66, l * .56, -l * .12), p(b + l * .80, l * .78, -l * .16)], t => dick(t) * .68, { col: (q, i) => i > 3 ? hell : or, n: 5, line: .7 }); };
    for (const [s, a, l, r] of [[.375, .5, .070, .0072], [.40, -.9, .058, .0064], [.52, .15, .062, .0066], [.80, -.5, .055, .0058], [.82, .9, .042, .0048], [1.06, .4, .044, .0048], [1.30, -.4, .036, .0040], [1.50, .4, .026, .0032]]) ast(s, a, l, r);
    for (const [s, a, r] of [[-.11, 0, .0075], [-.125, 1.4, .0055], [-.125, -1.4, .0055], [.345, -.2, .0085], [.352, 1.6, .0065], [.352, -1.9, .0065], [.565, -.9, .0060]]) ball(at(s, a, s > .3 ? rad(s) + .003 : .0165), [r, r, r], { col: '#fff4e6', pat: 'perl', rows: 6, n: 8, line: .5 });
    const muschel = (m, r, c) => loft([[-.10 * r, 0, 0], [0, r, r], [.34 * r, .62 * r, .62 * r], [.44 * r, 0, 0]], { n: 24, m, pat: 'gloss', line: .6, col: (p, i, j) => j % 4 < 2 ? c : '#fff1dd', fn: (p, a) => { const k = 1 + .07 * Math.cos(a * 12); p[0] *= k; p[2] = p[2] * k; if (p[2] < 0) { p[0] *= 1 + p[2] / r * .62; } } });
    rolle({ col: tk, pat: 'koral' }, '#fff1dd'); muschel(lage([.024, -.082, -.108], [1, 0, 0], 0), .034, or); muschel(lage([0, .0145, .150], [0, 1, 0], PI), .019, or); ball([.041, -.082, -.108], [.0085, .0085, .0085], { col: '#fff4e6', pat: 'perl', rows: 6, n: 8, line: .5 });
  }
  if (key === 'eis') {
    const eb = '#a9e2f7', hell = '#e6f8ff', blau = '#4a86b4';
    stab(p => mixc('#7cc7ec', hell, ss(.3, 1.6, -p[2])), 'eis', { n: 6, stufen: 30, form: (s, i) => i % 3 ? 1 : 1.16 }); griff({ col: blau, pat: 'bunt' }, { col: blau, pat: 'bunt' }, -.235);
    for (const s of [-.226, -.17, -.115, .07, .172, .24, .305]) ring(s, .004, .0178 - (s > 0 && s < .1 ? .002 : 0), me);
    kristall([0, 0, .230], [0, 0, 1], .085, .0215, eb); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .3; kristall([Math.sin(a) * .012, Math.cos(a) * .012, .236], [Math.sin(a) * .75, Math.cos(a) * .75, 1], .042, .0085, hell); }
    fuehrung(me, '#cfeefb', { r: .0032 });
    const druse = (s, n, l, r) => { for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 1.05 + (zufall() - .5) * .4, k = lerp(.62, 1, zufall()) * (i === n >> 1 ? 1.2 : 1); kristall(at(s + (zufall() - .5) * .025, a, rad(s) * .5), [Math.sin(a), Math.cos(a), -.55 + (zufall() - .5) * .7], l * k, r * lerp(.8, 1.1, zufall()), i % 2 ? eb : hell); } };
    druse(.365, 5, .066, .0092); [[5, .064, .0085], [4, .055, .0074], [4, .047, .0062], [3, .040, .0054], [3, .032, .0045], [3, .024, .0036]].forEach((q, i) => druse(RINGE[i] + .012, ...q));
    rolle({ col: eb, pat: 'eis', n: 6, rows: 4, e: 1 }, '#8fd3f2', { n: 6, sp: { pat: 'eis' } }); // Schneestern auf der Rolle
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, p = (r, q = 0) => [.033, -.082 + Math.cos(a) * r - Math.sin(a) * q, -.112 + Math.sin(a) * r + Math.cos(a) * q]; tube([p(0), p(.020), p(.038)], .0028, { col: '#f4fcff', n: 4, pat: 'bunt', line: .5 }); for (const v of [-1, 1]) tube([p(.020), p(.030, v * .010)], .0022, { col: '#f4fcff', n: 4, pat: 'bunt', line: .5 }); }
    for (const s of [.40, .82, 1.07, 1.31, 1.51]) fest.push([9, at(s, .2, .05), .10, '#ffffff', 3.4]);
  }
  if (key === 'lava') {
    const fels = '#3a302e', glut = '#ff7a1c', eisen = '#4b3a36';
    stab(fels, 'lava', { n: 10, stufen: 70, form: (s, i) => 1 + .16 * Math.sin(i * 2.4) * Math.sin(i * .9 + 1) }); const leder = { col: '#33251f', pat: 'rib' }; griff(leder, leder, -.24);
    for (const s of [-.215, -.165, -.115, .07, .235, .29]) { ring(s, .0052, .0180 - (s > 0 && s < .1 ? .002 : 0), eisen); ring(s, .0022, .0194 - (s > 0 && s < .1 ? .002 : 0), glut, { pat: 'glut', line: 0 }); } ring(.172, .006, .0165, eisen);
    const brocken = (p, r, o) => ball(p, [r, r, r * 1.15], { col: fels, pat: 'lava', rows: 6, n: 9, fn: q => { const k = 1 + .16 * Math.sin(q[0] / r * 4.1 + p[2] * 50) * Math.cos(q[1] / r * 3.7 + q[2] / r * 2.3); q[0] *= k; q[1] *= k; q[2] *= k; }, ...o });
    brocken([0, 0, .262], .030); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; zacke([Math.sin(a) * .016, Math.cos(a) * .016, .268], [Math.sin(a), Math.cos(a), .75], .034, .0085, '#241c1c', { pat: 'gloss' }); }
    fuehrung(glut, eisen, { pat: 'glut', r: .0032 });
    const kranz = (s, n, l, r) => { for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * .85 + (zufall() - .5) * .3; zacke(at(s + (zufall() - .5) * .02, a, rad(s) * .5), [Math.sin(a), Math.cos(a), -.6], l * lerp(.7, 1.15, zufall()), r, '#2a2020', { pat: 'lava' }); } };
    kranz(.355, 7, .058, .0125); brocken([0, 0, -.345], .0225); [[5, .050, .0110], [5, .043, .0095], [4, .036, .0082], [3, .030, .0068], [3, .024, .0056]].forEach((q, i) => { brocken([0, 0, -RINGE[i]], rad(RINGE[i]) * 1.65); kranz(RINGE[i] + .008, ...q); });
    rolle(null, '#ffa02e', { sp: { col: p => p[2] < -.155 && p[2] > -.184 ? '#ff9226' : eisen, pat: 'metall' } }); brocken([0, -.080, -.108], .037); loft([[.1565, .0262, .0262], [.1815, .0262, .0262]], { n: 16, m: along.clone().setPosition(0, -.082, 0), col: '#ff8a1e', pat: 'glut', line: 0 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; zacke([Math.sin(a) * .022, -.080 + Math.cos(a) * .024, -.086], [Math.sin(a), Math.cos(a), .9], .034, .0085, '#241c1c', { pat: 'gloss' }); }
    for (const [p, r] of [[[0, -.082, -.168], .17], [[0, 0, .27], .16], [at(.36, 0, .01), .17], [at(.52, 0, .01), .15], [at(.80, 0, .01), .14], [at(1.06, 0, .01), .12], [at(1.30, 0, .01), .11]]) fest.push([8, p, r, '#ff6a14', 1]);
  }
  if (key === 'sterne') {
    const nacht = '#232a68', samt = '#43307e', gelb = '#ffd65e';
    stab(nacht, 'nacht', { n: 12 }); griff({ col: samt, pat: 'cloth' }, { col: samt, pat: 'cloth' }, -.235); for (const s of [-.226, -.16, -.11, .07, .172, .245, .305]) ring(s, .0042, .0178 - (s > 0 && s < .1 ? .002 : 0), me);
    for (const [s, a] of [[-.193, 0], [-.193, 2.1], [-.193, -2.1], [.21, 0], [.275, 1.2], [.275, -1.2]]) stern(lage(at(s, a, .0165), [Math.sin(a), Math.cos(a), 0], s * 7), .0095, gelb);
    ball([0, 0, .266], [.033, .033, .033], { col: nacht, pat: 'nacht', rows: 9, n: 14 }); { const m = new THREE.Matrix4().makeTranslation(0, 0, .266).multiply(new THREE.Matrix4().makeRotationX(1.15)).multiply(new THREE.Matrix4().makeRotationY(.35)); reif([0, 0, 0], m, .047, .0036, gelb, { flat: .5, line: .6 }); reif([0, 0, 0], m, .055, .0020, '#c9b2ff', { line: .5 }); } // Ringplanet
    fuehrung(me, me, { r: .0032 });
    const faden = []; for (let i = 0; i <= 60; i++) { const s = lerp(.35, 1.06, i / 60); faden.push(at(s, i * .62, rad(s) + .0065)); } tube(faden, .0022, { col: gelb, pat: 'metall', n: 4, line: .4 });
    for (const [s, a, r] of [[.37, .1, .040], [.42, -1.0, .022], [.45, 1.0, .020], [.52, .5, .030], [.66, -.6, .020], [.80, -.3, .034], [.93, .6, .018], [1.06, .4, .028], [1.18, -.5, .015], [1.30, 0, .024], [1.50, .5, .018], [1.67, -.3, .014]]) { const h = rad(s) + r * .72, p = at(s, a, h); stern(lage(p, [Math.cos(a) * .9, -Math.sin(a) * .9, .55], s * 5), r, gelb, { pat: 'metall' }); if (r > .02) tube([at(s, a, 0), at(s, a, h)], .0022, { col: me, n: 4, line: .4, pat: 'metall' }); }
    rolle({ col: nacht, pat: 'nacht' }, '#8f6fd8'); // Mond an der Rolle
    const mond = (m, R, r) => { const q = []; for (let i = 0; i <= 14; i++) { const a = lerp(-2.25, 2.25, i / 14); q.push([Math.sin(a) * R, -Math.cos(a) * R + R * .35, 0]); } tube(q, t => .0012 + r * Math.pow(Math.sin(PI * clamp(t, 0, 1)), 1.2), { m, col: '#ffe08a', pat: 'glut', n: 8, line: .7 }); };
    mond(new THREE.Matrix4().makeTranslation(.0255, -.086, -.078).multiply(new THREE.Matrix4().makeRotationY(.72)).multiply(new THREE.Matrix4().makeRotationZ(.9)), .030, .0135);
    fest.push([8, [.02, -.086, -.085], .22, '#ffd87a', 1], [8, [0, 0, .266], .17, '#8a62ff', 1]); for (const [s, a, r] of [[.37, .1, .034], [.52, .5, .028], [.80, -.3, .03], [1.06, .4, .025], [1.30, 0, .022], [1.50, .5, .018], [TIP, 0, .01]]) fest.push([8, at(s, a, r), .15 - s * .03, '#ffd873', 1], [9, at(s, a, r), .15, '#fff4c4', 2.4]);
  }
  if (key === 'drache') {
    const gr = '#0f8a55', tief = '#0b5a3c', au = '#f0b43a', bein = '#ffe3a0';
    stab(p => p[1] < -.003 ? au : mixc(gr, '#1fb26a', ss(.4, 1.7, -p[2])), 'schuppe', { n: 12 }); griff({ col: gr, pat: 'schuppe' }, { col: tief, pat: 'rib' }, -.19); loft([[-.10, .0142, .0142], [.06, .0142, .0142]], { n: 10, m: along, col: tief, pat: 'rib', line: 0 });
    for (const s of [-.10, .07, .172, .24, .305]) ring(s, .0048, .0176 - (s > 0 && s < .1 ? .002 : 0), au);
    { // Drachenkopf am Griffende, blickt nach hinten; eigenes System: z nach vorn, y oben
      const m = new THREE.Matrix4().makeTranslation(0, 0, .225).multiply(new THREE.Matrix4().makeRotationX(.10)), o = { m, col: gr, pat: 'schuppe' };
      tube([[0, -.004, -.060], [0, .002, -.02], [0, .008, .005]], t => .0222 + .004 * t, { ...o, n: 10 }); ring(-.160, .0060, .0265, au); ball([0, .010, .018], [.0300, .0260, .034], { ...o, rows: 8, n: 12 }); ball([0, .008, .058], [.0205, .0150, .034], { ...o, rows: 7, n: 12, e: .85 }); ball([0, -.014, .044], [.0175, .0075, .036], { ...o, col: au, rows: 6, n: 10 }); ball([0, -.004, .056], [.0165, .0060, .030], { m, col: '#8f1d2c', rows: 5, n: 8, pat: 'flat', line: 0 });
      for (const v of [-1, 1]) {
        ball([v * .0215, .021, .036], [.0072, .0085, .0100], { m, col: '#ffcf2e', pat: 'glut', rows: 6, n: 8, line: .6 }); ball([v * .0262, .021, .0385], [.0030, .0072, .0034], { m, col: '#23110c', pat: 'flat', rows: 5, n: 6, line: 0 }); tube([[v * .010, .034, .052], [v * .021, .033, .036], [v * .030, .030, .018]], .0048, { m, col: au, pat: 'metall', n: 6 }); ball([v * .0095, .021, .083], [.0058, .0050, .0065], { ...o, rows: 5, n: 7 });
        tube([[v * .016, .028, .010], [v * .027, .048, -.010], [v * .036, .060, -.040], [v * .036, .076, -.066]], t => .0082 * (1 - .86 * t), { m, col: (p, i) => i > 4 ? '#fff3c8' : bein, pat: 'gloss', n: 7 }); tube([[v * .026, .008, .008], [v * .044, .012, -.012], [v * .056, .022, -.034]], t => .0078 * (1 - .85 * t), { m, col: au, pat: 'metall', n: 6, flat: .5 }); tube([[v * .024, -.004, .012], [v * .038, -.010, -.010], [v * .044, -.012, -.030]], t => .0062 * (1 - .85 * t), { m, col: au, pat: 'metall', n: 6, flat: .5 });
        for (const z of [.054, .068, .080]) zacke([v * .0140, -.001, z], [0, -1, .1], .010, .0030, '#fff8e4', { m: m.clone().multiply(lage([v * .0140, .001, z], [0, -1, .1])), pat: 'flat', line: .3 });
      }
      for (let i = 0; i < 3; i++) zacke([0, 0, 0], [0, 1, 0], .024 - i * .004, .0070, au, { m: m.clone().multiply(lage([0, .030 - i * .004, .012 - i * .022], [0, 1, -.7])), pat: 'metall' });
      fest.push([8, [0, .028, .262], .12, '#ffc93a', 1]);
    }
    for (let i = 0; i < 26; i++) { const s = .345 + i * .047, l = lerp(.044, .012, i / 25) * (1 + .12 * (i % 2)); loft([[-.004, l * .26, l * .13], [l * .45, l * .19, l * .09], [l, 0, 0]], { n: 6, m: lage(at(s, 0, rad(s) * .8), [0, 1, .75]).multiply(new THREE.Matrix4().makeRotationY(PI / 2)), col: au, pat: 'metall', line: .6 }); } // Rückenkamm
    for (const v of [-1, 1]) { // kleine Schwingen
      const w = [.010 * v, .008, -.350], F = [[.034, .056, -.022], [.124, .134, .026], [.150, .070, .074], [.112, .022, .100], [.050, -.004, .090]].map(q => [q[0] * v, q[1], q[2] - .350]), k = [F[0]]; tube([w, F[0], F[1]], t => .0068 * (1 - .5 * t), { col: au, pat: 'metall', n: 6 }); for (const f of F.slice(2)) tube([F[0], [(F[0][0] + f[0]) / 2, (F[0][1] + f[1]) / 2 + .010, (F[0][2] + f[2]) / 2], f], t => .0044 * (1 - .7 * t), { col: au, pat: 'metall', n: 5, line: .6 });
      const P = F.slice(1), R = []; for (let i = 0; i <= 4; i++) { const row = []; for (let j = 0; j <= 9; j++) { const u = j / 9 * 3, a = Math.min(2, u | 0), f = u - a, z = i / 4, q = [0, 1, 2].map(x => lerp(P[a][x], P[a + 1][x], f)), sag = 1 - .20 * Math.sin(PI * f) * z; row.push([0, 1, 2].map(x => lerp(F[0][x], q[x], z * sag) + (x === 1 ? .010 * Math.sin(PI * z) - .004 * Math.sin(PI * f) : 0))); } R.push(row); }
      const haut = { col: (p, i) => mixc(gr, '#58e08e', i / 4), pat: 'gloss', line: 0 }; grid2(R, haut); }
    function grid2(R, o) { B.grid(R.map(r => r.map(p => p.slice())), false, o); B.grid(R.map(r => r.map(p => p.slice())), false, { ...o, flip: true }); }
    fuehrung(au, au, { r: .0036 }); for (let i = 1; i < 5; i++) { const s = RINGE[i]; for (const v of [-1, 1]) zacke(at(s, v * 1.35, rad(s) * .7), [v, .35, .7], .040 - i * .005, .0068 - i * .0006, au, { pat: 'metall' }); }
    // Kralle hält den Edelstein
    tube([[0, -.008, -.112], [0, -.026, -.112], [0, -.044, -.108]], t => .0105 + .003 * t, { col: gr, pat: 'schuppe', n: 8 }); rolle(null, '#c9ffd8', { fuss: 1 }); juwel(new THREE.Matrix4().makeTranslation(0, -.086, -.106).multiply(new THREE.Matrix4().makeRotationX(PI / 2)), .038, '#2cf08f', { n: 8 }); loft([[-.034, 0, 0], [-.020, .026, .026], [0, .036, .036], [.022, .026, .026], [.034, 0, 0]], { n: 8, m: new THREE.Matrix4().makeTranslation(0, -.084, -.106), col: '#24e085', pat: 'gem', line: .5 });
    for (const a of [.35, 1.45, 2.75, 3.9, 5.1]) { const u = Math.sin(a), v = Math.cos(a), q = (r, y) => [u * r, y, -.106 + v * r * .9]; tube([q(.004, -.042), q(.030, -.050), q(.043, -.076), q(.036, -.104)], t => .0082 - .0022 * t, { col: gr, pat: 'schuppe', n: 7 }); tube([q(.037, -.102), q(.029, -.118), q(.014, -.127)], t => .0062 * (1 - .8 * t), { col: au, pat: 'metall', n: 6 }); }
    fest.push([8, [0, -.086, -.10], .24, '#39ff9c', 1], [9, [.02, -.075, -.08], .15, '#d8ffe4', 2.1]); for (const s of [.40, .80, 1.06, 1.30, 1.50, TIP]) fest.push([8, at(s, 0, .012), .17, '#39e58a', 1], [9, at(s, 0, .03), .12, '#f0ffd0', 2.9]);
  }
  if (key === 'gold') {
    const au = '#ffbe34', hell = '#ffe08a', rot = '#e3123a', samt = '#8d1230', perle = '#fff3d6';
    stab(au, 'goldg', { n: 14, form: (s, i) => 1 + (i % 11 === 5 ? .22 : i % 11 === 4 || i % 11 === 6 ? .08 : 0) }); griff({ col: samt, pat: 'gloss' }, { col: samt, pat: 'gloss' }, -.225);
    for (const [a, b, n] of [[-.212, -.112, 4], [.182, .300, 4]]) for (const v of [-1, 1]) { const q = []; for (let i = 0; i <= 26; i++) q.push(at(lerp(a, b, i / 26), v * i / 26 * n * PI, .0166)); tube(q, .0019, { col: hell, pat: 'metall', n: 4, line: 0 }); } // Golddraht über Rubinleder
    for (const s of [-.218, -.106, .07, .172, .306]) { ring(s, .0062, .0188 - (s > 0 && s < .1 ? .0025 : 0), au); ring(s, .0022, .0206 - (s > 0 && s < .1 ? .0025 : 0), hell, { line: 0 }); }
    loft([[0, .0120, .0120], [.008, .0190, .0190], [.018, .0150, .0150], [.024, .0240, .0240], [.030, 0, 0]], { n: 14, m: hinten.clone().setPosition(0, 0, .222), col: au, pat: 'goldg' }); krone(hinten.clone().setPosition(0, 0, .243), .0270, .036, 6, au, [rot]); ball([0, 0, .262], [.021, .021, .024], { col: rot, pat: 'gem', rows: 5, n: 8, e: 1 }); // Knauf: Krone mit Rubin
    krone(along.clone().setPosition(0, 0, -.335), .0350, .074, 7, au, [rot, '#35c4ff', '#2fdc86']); ring(.335, .010, .0335, au, { pat: 'goldg', n: 14 });
    for (const v of [0, PI]) { const q = []; for (let i = 0; i <= 54; i++) { const s = lerp(.36, 1.06, i / 54); q.push(at(s, v + i * .42, rad(s) + .0100 * (1 - .4 * i / 54))); } tube(q, t => .0034 * (1 - .4 * t), { col: hell, pat: 'metall', n: 5, line: .5 }); } // Ranken
    fuehrung(au, au, { r: .0042, doppelt: 1, wickel: { pat: 'goldg' } });
    RINGE.slice(0, 6).forEach((s, i) => { const r = [.0200, .0182, .0162, .0140, .0116, .0092][i], h = rad(s); for (let j = 0; j < 8; j++) { const a = j / 8 * TAU; ball([Math.sin(a) * r * 1.02, h + r * .15, -s + Math.cos(a) * r * 1.02], [r * .24, r * .24, r * .24], { col: hell, pat: 'metall', rows: 4, n: 5, line: .4 }); } juwel(lage([0, h + r * .55, -s], [0, 1, 0]), r * 1.05, rot);
      for (const v of [-1, 1]) loft([[0, 0, 0], [r * .8, r * .62, r * .20], [r * 1.7, r * .52, r * .16], [r * 3.1, 0, 0]], { n: 6, m: lage(at(s, v * 1.25, h * .7), [v, .45, .85]), col: au, pat: 'metall', line: .6 }); fest.push([8, [0, h + r, -s], .15 - i * .012, '#ff3a54', 1], [9, [0, h + r * 1.4, -s], .17 - i * .012, '#fff6d8', 2.2 + i * .23]); });
    ball([0, 0, -TIP - .006], [.0085, .0085, .012], { col: rot, pat: 'gem', rows: 5, n: 6, e: 1, line: .5 });
    rolle({ col: au, pat: 'goldg' }, '#fff0c0'); krone(hinten.clone().setPosition(0, -.082, -.082), .0275, .036, 6, au, [rot]); ball([0, -.082, -.066], [.018, .018, .018], { col: rot, pat: 'gem', rows: 5, n: 8 });
    { // Springender Lachs rechts an der Rolle; x nach vorn, y oben
      const m = new THREE.Matrix4().makeTranslation(.043, -.078, -.112).multiply(new THREE.Matrix4().makeRotationY(PI / 2)).multiply(new THREE.Matrix4().makeRotationZ(.25)), P = []; for (let i = 0; i <= 10; i++) { const t = i / 10; P.push([lerp(-.046, .048, t), .022 * Math.sin(PI * t) - .006, 0]); }
      tube(P, t => .0160 * Math.pow(Math.sin(PI * clamp(.10 + t * .82, 0, 1)), .75) * (t < .15 ? .75 : 1), { m, flat: .62, up: [0, 0, 1], n: 10, pat: 'metall', col: (p, i, j) => mixc('#ff8a3c', hell, .5 + .5 * Math.sin(j / 10 * TAU + 3.1)) });
      for (const v of [-1, 1]) ball([0, 0, 0], [.017, .0068, .0035], { m: m.clone().multiply(new THREE.Matrix4().makeTranslation(-.056, -.004 + v * .010, 0)).multiply(new THREE.Matrix4().makeRotationZ(PI - v * .75)), col: '#ff9d3c', pat: 'metall', rows: 5, n: 8, line: .6 });
      ball([.004, .033, 0], [.012, .010, .0035], { m, col: '#ff9d3c', pat: 'metall', rows: 5, n: 8, line: .6 }); ball([.006, -.004, .008], [.010, .006, .003], { m, col: '#ff9d3c', pat: 'metall', rows: 5, n: 8, line: .6 }); ball([.036, .006, .0088], [.0036, .0036, .0022], { m, col: '#33110c', pat: 'flat', rows: 4, n: 6, line: 0 });
    }
    fest.push([8, [0, -.082, -.135], .27, '#ffb01e', 1], [8, [0, 0, .262], .16, '#ff4a5e', 1], [8, at(.37, 0, 0), .26, '#ffb01e', 1], [9, [0, .03, .27], .16, '#fff6d8', 1.9], [9, at(.39, .5, .04), .22, '#fffbe8', 1.7], [9, [.05, -.06, -.12], .18, '#fffbe8', 2.6], [9, [0, 0, -TIP], .16, '#fff6d8', 1.5], [10, [0, 0, 0], .32, '#ffdc6a', 1]);
  }
  const body = B.build(false), K = Builder(THREE);
  K.tube([[.026, 0, 0], [-.004, 0, 0]], .0072, { col: me, n: 6, pat: 'metall' }); K.tube([[-.004, 0, 0], [-.008, .026, 0], [-.008, .050, 0]], .0056, { col: me, n: 6, pat: 'metall' }); K.ball([-.022, .050, 0], [.016, .0115, .0115], { col: d.knauf[0], rows: 6, n: 8, e: .8, pat: d.knauf[1] });
  const crank = K.build(false); crank.setAttribute('rest', crank.attributes.position); return { body, crank, fest };
}
const FX_VERT = `attribute vec4 geb,dat;attribute vec3 farbe;uniform float uT,uH;varying vec3 vC;varying vec4 vF;varying float vA;
 void main(){float a=dat.z,z=dat.y,q=dat.w,al=1.,dr=0.,age=uT-geb.w,u=clamp(age/dat.x,0.,1.);vec3 w=geb.xyz;
  if(a>7.5){w=(modelMatrix*vec4(position,1.)).xyz;if(a>9.5){float f=mod(uT*.95,3.6)-.6;al=step(-.25,f)*step(f,1.86);dr=uT*1.3;}else if(a>8.5){float f=fract(uT/dat.x+q);f=max(0.,1.-abs(f-.14)/.14);z*=f;al=f;dr=uT*.8;}else z*=.92+.08*sin(uT*2.2+q*6.3);}
  else{float k=q*6.2832;vec2 o=vec2(cos(k),sin(k));al=smoothstep(0.,.10,u)*(1.-smoothstep(.72,1.,u));if(age<0.||u>=1.)al=0.;dr=k+age*(q-.5)*3.;
   if(a<.5){w.y-=.10*age+.055*age*age;w.x+=.07*(sin(age*2.3+k)-sin(k))+.05*age;w.z+=.05*(cos(age*1.9+k)-cos(k));dr=k+age*2.2;}
   else if(a<1.5){w.y+=.13*age;w.xz+=.018*o*sin(age*5.);z*=.6+.4*min(1.,u*3.);}
   else if(a<2.5){w.y-=.11*age;w.xz+=o*.03*age+.028*vec2(sin(age*2.+k),cos(age*1.7+k));}
   else if(a<3.5){w.y-=.05*age;w.xz+=o*.03*age;z*=.5+.9*u;al*=.8;}
   else if(a<4.5){w.y+=.15*age+.05*age*age;w.xz+=o*.025*age+.020*vec2(sin(age*5.+k),cos(age*4.3+k));z*=1.-.65*u;}
   else if(a<5.5){w+=vec3(o.x,.45+.5*o.y,o.y)*.055*age;z*=.55+.45*sin(uT*5.+k*3.);dr*=.35;}
   else if(a<6.5){w.y+=.10*age;w.xz+=.045*vec2(sin(age*3.4+k)-sin(k),cos(age*3.4+k)-cos(k));z*=(1.-.5*u)*(.75+.25*sin(uT*9.+k*4.));}
   else{w.y+=.05*age-.060*age*age;w.xz+=o*.045*age;z*=.35+.65*abs(sin(uT*3.2+k*3.));dr*=.25;}}
  vec4 m=viewMatrix*vec4(w,1.);if(a>7.5)m.z+=.035;else al*=smoothstep(.25,1.5,-m.z);vC=farbe;vF=vec4(a,u,cos(dr),sin(dr));vA=al;gl_Position=al>.004?projectionMatrix*m:vec4(2.,2.,2.,1.);gl_PointSize=clamp(z*uH*.5*projectionMatrix[1][1]/max(.05,-m.z),0.,220.);}`;
const FX_FRAG = `varying vec3 vC;varying vec4 vF;varying float vA;
 void main(){vec2 p=gl_PointCoord*2.-1.;p.y=-p.y;p=mat2(vF.z,vF.w,-vF.w,vF.z)*p;float a=vF.x,l=length(p),d=0.,add=0.;vec3 c=vC;
  if(a<.5){p.x/=.42+.38*abs(vF.w);float r=length(p*vec2(1.,1.+.25*p.y)),k=.93-.42*exp(-p.x*p.x*22.)*step(0.,p.y);d=1.-smoothstep(k-.06,k,r);c=mix(c*vec3(.95,.55,.66),c,smoothstep(-.9,.2,p.y));c*=1.-.45*smoothstep(k-.24,k-.14,r);}
  else if(a<1.5){d=.30+.70*smoothstep(.62,.74,l);d*=1.-smoothstep(.90,.99,l);vec2 g=p-vec2(-.3,.35);d=max(d,1.-smoothstep(.13,.2,length(g)));c=mix(c,c*vec3(.35,.75,.80),smoothstep(.80,.90,l));}
  else if(a<2.5){float n=atan(p.y,p.x),k=1.0471976;n=mod(n+k*.5,k)-k*.5;vec2 q=l*vec2(cos(n),abs(sin(n)));d=step(q.y,.085)*step(q.x,.95);d=max(d,step(abs(q.y-(q.x-.42)*.9),.10)*step(.42,q.x)*step(q.x,.74));d=max(d,step(l,.24));c*=.97;}
  else if(a<3.5){d=.30*(1.-smoothstep(.0,1.,l));}
  else if(a<4.5){d=1.-smoothstep(.55,.95,l);c=mix(vec3(1.,.93,.55),c,smoothstep(.0,.42,l+vF.y*.5));c=mix(c,vec3(.75,.07,.01),smoothstep(.35,.95,vF.y));add=.12;}
  else if(a<5.5){float n=atan(p.x,p.y),k=1.2566371;n=abs(mod(n+k*.5,k)-k*.5);float r=l*(cos(n)+sin(n)*1.35);d=1.-smoothstep(.74,.84,r);c=mix(vec3(1.),c,smoothstep(.0,.6,r));add=.25;}
  else if(a<6.5){d=1.-smoothstep(.40,.55,abs(p.x)+abs(p.y)*.62);d=max(d,.35*(1.-smoothstep(.2,1.,l)));c=mix(vec3(.95,1.,.85),c,smoothstep(.05,.40,l));add=.45;}
  else if(a>7.5&&a<8.5){d=pow(max(0.,1.-l),1.8)*.70;add=.25;}
  else{float r=sqrt(abs(p.x))+sqrt(abs(p.y));d=1.-smoothstep(.90,1.02,r);d=max(d,.30*pow(max(0.,1.-l),2.));c=mix(vec3(1.,1.,.94),c,smoothstep(.25,.95,r));add=.30;}
  d*=vA;if(d<.004)discard;gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  gl_FragColor=vec4(gl_FragColor.rgb*d,d*(1.-add));}`;
// Ein Punktnetz je Rute. Lose Teilchen entstehen auf der gebogenen Rute und bleiben dann in der Welt, so zieht eine bewegte Rute eine Spur.
const fxMat = (THREE, C, k) => k.fx || (k.fx = new THREE.ShaderMaterial({ uniforms: { uT: C.time, uH: { value: 800 } }, vertexShader: FX_VERT, fragmentShader: FX_FRAG, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
function prachtFx(THREE, C, k, key, fest, group, biege) {
  const mat = fxMat(THREE, C, k);
  const lose = PRACHT[key].frei.flatMap(f => Array.from({ length: f.n }, () => f)), L = lose.length, N = L + fest.length, F = (s) => new Float32Array(N * s), pos = F(3), geb = F(4), dat = F(4), farbe = F(3), cc = new THREE.Color(), rnd = (a) => lerp(a[0], a[1], Math.random());
  const faerbe = (i, c) => { cc.set(c); farbe[i * 3] = cc.r; farbe[i * 3 + 1] = cc.g; farbe[i * 3 + 2] = cc.b; };
  lose.forEach((f, i) => { faerbe(i, f.farben[i % f.farben.length]); dat.set([rnd(f.leben), rnd(f.mass), f.art, Math.random()], i * 4); geb[i * 4 + 3] = -1e4; }); fest.forEach(([art, , size, c, takt], i) => { faerbe(L + i, c); dat.set([takt, size, art, (i * .381966) % 1], (L + i) * 4); });
  const g = new THREE.BufferGeometry(), A = (n, a, s) => { const q = new THREE.BufferAttribute(a, s); g.setAttribute(n, q); return q; }, aP = A('position', pos, 3), aG = A('geb', geb, 4).setUsage(THREE.DynamicDrawUsage); A('dat', dat, 4); A('farbe', farbe, 3);
  const naechst = new Float32Array(L), pt = new THREE.Points(g, mat), v = new THREE.Vector3(), v4 = new THREE.Vector4(); let zuletzt = -1e9; const lauf = fest.findIndex(f => f[0] === 10); pt.frustumCulled = false; pt.renderOrder = 3; group.add(pt);
  const legen = () => { fest.forEach((f, i) => { const p = biege(...f[1]); pos.set(p, (L + i) * 3); }); aP.needsUpdate = true; };
  pt.onBeforeRender = r => {
    mat.uniforms.uH.value = r.getCurrentViewport(v4).w; mat.uniformsNeedUpdate = true; const t = C.time.value; if (t === zuletzt) return;
    if (t < zuletzt || t - zuletzt > .6) for (let i = 0; i < L; i++) { geb[i * 4 + 3] = -1e4; naechst[i] = t + Math.random() * (dat[i * 4] + lose[i].pause[1]); aG.needsUpdate = true; } // neu in der Hand: nicht alle auf einmal
    if (lauf >= 0) { pos.set(biege(0, .012, .6 - (t * .95) % 3.6), (L + lauf) * 3); aP.needsUpdate = true; } // wie im Muster
    zuletzt = t; for (let i = 0; i < L; i++) if (t >= naechst[i]) { const f = lose[i], a = Math.random() * TAU, s = rnd(f.s), q = .012 + .02 * Math.random(); v.set(...biege(Math.sin(a) * q, Math.cos(a) * q, -s)).applyMatrix4(group.matrixWorld); geb.set([v.x, v.y, v.z, t], i * 4); naechst[i] = t + dat[i * 4] + rnd(f.pause); aG.needsUpdate = true; }
  };
  legen(); return { legen, dispose() { g.dispose(); pt.removeFromParent(); } };
}
/* ---------- Prachtkleidung: eigene Muster und ein Punktnetz für Funken ---------- */
// U: Meter auf dem Stoff, R: Ort in Ruhelage. Kühle Farben leuchten anteilig selbst (m), damit sie im warmen Licht nicht vergilben.
const KLEID_MUSTER = `
 {int P=int(vPat+.5);if(P>39){vec2 U=vU;vec3 R=vR,B=max(vColor,vec3(.004)),c=B,e=vec3(0.),n=normalize(vNormal),w=normalize(vViewPosition);float t=uT,fr=1.-abs(dot(n,w)),gl=dot(n,normalize(vec3(.35,.62,.62))),m=0.,px=max(fwidth(U.x),fwidth(U.y));
  if(P==40||P==49){c=mix(B*.80,B*1.45+.02,pow(fr,1.6));c+=B*.30*smoothstep(.78,.97,gl);m=.22;
   if(P==49){vec2 g=U/vec2(.09,.104);float r=floor(g.y);g.x+=.5*mod(r,2.);vec2 f=(fract(g)-.5)*vec2(.09,.104);float a=atan(f.x,f.y),l=length(f),k=.0125*(.55+.45*abs(cos(a*2.)))*(1.+.35*step(0.,f.y)*step(abs(a),.5));
    float q=(1.-smoothstep(k-.0012,k+.0012,l))*(1.-(1.-smoothstep(.0015,.003,abs(l-.0065))));q=max(q,1.-smoothstep(.0022,.0034,length(vec2(abs(f.x)-.021,f.y))));q=max(q,1.-smoothstep(.0022,.0034,length(vec2(f.x,abs(f.y)-.024))));
    c=mix(c,vec3(.93,.60,.13)*(1.+.5*smoothstep(.86,.95,gl)),q*(1.-smoothstep(.006,.014,px))*.95);}}
  else if(P==41){float h=n3(R*vec3(9.,7.,9.)+vec3(0.,t*.03,0.));c=mix(B*.55,B*1.15,smoothstep(.25,.75,h));c=mix(c,vec3(.25,.10,.50),smoothstep(.55,.85,n3(R*6.+4.))*.55);
   float ab=1.-smoothstep(.005,.014,px);
   {vec2 g=U/.045,j=floor(g),f=fract(g)-.5;float k=h2(j+11.3);f-=(vec2(h2(j+5.1),h2(j+8.7))-.5)*.42;float q=sqrt(abs(f.x))+sqrt(abs(f.y)),s=step(.60,h2(j+3.7));float a=.5+.5*sin(t*(1.1+2.2*k)+k*40.);
    e+=mix(vec3(1.,.80,.36),vec3(.86,.90,1.),step(.6,k))*s*(1.-smoothstep(.40+.14*k,.50+.14*k,q))*(.30+.80*a*a)*ab;}
   {vec2 g=U/.0225,j=floor(g),f=fract(g)-.5;float k=h2(j+21.3);e+=vec3(.85,.88,1.)*step(.72,k)*(1.-smoothstep(.06,.13,length(f)))*(.25+.55*pow(.5+.5*sin(t*2.3+k*90.),2.))*ab;}
   e+=vec3(.10,.08,.34)*pow(fr,2.2);c*=1.+.35*smoothstep(.90,.97,gl);m=.62;}
  else if(P==42){vec2 g=vec2(U.x/.030,-U.y/.026);float r=floor(g.y);g.x+=.5*mod(r,2.);vec2 f=fract(g)-vec2(.5,.05);float fd=1.-smoothstep(.22,.60,px/.028),a=length(f*vec2(1.,.72));
   vec3 q=mix(B*.55,B*1.40,smoothstep(.0,.50,a));float k=smoothstep(.43,.49,a);q=mix(q,mix(vec3(.92,.58,.12),B*.32,smoothstep(.57,.64,a)),k);c=mix(B*.95,q,fd);
   c=mix(c,vec3(1.,.76,.28),pow(fr,3.)*.40);c*=1.+.55*smoothstep(.88,.93,gl);e=B*(.06+.45*pow(.5+.5*sin(R.y*6.-t*1.3),12.));m=.45;}
  else if(P==43){vec3 r=reflect(-w,n);float y=r.y*.75+r.x*.25;c=mix(B*vec3(.50,.36,.24),B,smoothstep(-.62,-.10,y));c=mix(c,B*.70,smoothstep(.10,.16,y)*(1.-smoothstep(.26,.34,y)));c=mix(c,mix(B,vec3(1.,.97,.80),.62),smoothstep(.50,.56,y));
   float z=mod(t*.8,5.5)-.8,g=exp(-pow((R.y+R.x*.35-z)/.07,2.));e=B*.10+vec3(1.,.84,.46)*g*.45;}
  else if(P==44){vec3 fn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));float k=.5+.5*dot(fn,normalize(vec3(.4,.7,.45)));k=floor(k*4.)/3.;c=mix(B*.35,B*1.1+.10,k);e=B*(.20+.22*k)+vec3(1.)*pow(max(0.,dot(fn,normalize(vec3(sin(t*.9)*.6,.6,.7)))),26.)*.6+B*pow(fr,2.)*.5;m=.35;}
  else if(P==45){e=B*(.50+.14*sin(t*2.1+R.y*30.+R.x*17.));c=B*.62;}
  else if(P==46){vec2 g=vec2(U.x/.018,U.y/.0115);float r=floor(g.y),fd=1.-smoothstep(.25,.7,px/.0115),a=abs(sin(3.14159*(g.x+.5*mod(r,2.)))),b=pow(abs(sin(3.14159*g.y)),.45);c=mix(B*.92,B*(.48+.42*b+.34*a*b),fd);}
  else if(P==47){float f=ns(U*vec2(150.,60.)+ns(U*20.)*3.);c=B*(.84+.26*f);vec2 g=U/vec2(.045,.050);float r=floor(g.y);g.x+=.5*mod(r,2.);vec2 j=floor(g),q=(fract(g)-.5)*vec2(.045,.050);q-=(vec2(h2(j+2.),h2(j+6.))-.5)*.012;
   float k=1.-smoothstep(.0,.0016,abs(q.x)-.0042*smoothstep(-.013,.010,-q.y+.002)*step(abs(q.y),.0115));c=mix(c,vec3(.05,.035,.035),k*step(abs(q.y),.0115)*(1.-smoothstep(.006,.014,px)));m=.12;}
  else if(P==48){vec2 g=vec2(U.x/.0112,U.y/.0135);float r=floor(g.y),y=fract(g.y),fd=1.-smoothstep(.25,.7,px/.012),s=mod(r,2.)*2.-1.;c=mix(B*.95,B*(.70+.34*smoothstep(.0,.25,y)*smoothstep(1.,.75,y)+.18*abs(sin(3.14159*(g.x+s*y*.9)))),fd);}
  else if(P==50){c=mix(B,vec3(1.,.70,.74),smoothstep(.25,.7,fr)*.55);c=mix(c,vec3(.62,.92,.90),smoothstep(.65,1.,fr)*.6);c*=1.+.6*smoothstep(.93,.95,gl);m=.3;}
  e+=c*m*.92;c*=1.-m;diffuseColor.rgb*=c/B;totalEmissiveRadiance+=e;}}`;
const kleidMat = (C, k) => k.kleid || (k.kleid = C.toon({}, { vert: 'attribute float pat;varying float vPat;varying vec2 vU;varying vec3 vR;', vertMain: 'vPat=pat;vU=uv;vR=position;', frag: 'uniform float uT;varying float vPat;varying vec2 vU;varying vec3 vR;' + C.NOISE + PRACHT_FN, mapFrag: PATTERN + KLEID_MUSTER, key: 'kleid' }));
// Funken der Prachtteile: art wie bei den Ruten (5 Stern, 6 grüner Funke, 7 Goldglanz). Teil -> [Sorte, Knochen, Mitte, Streuung]
const GLANZ = { stern: { art: 5, leben: [1.3, 2.4], mass: [.026, .050], farben: ['#ffe08a', '#ffffff', '#c9b2ff'] }, drache: { art: 6, leben: [1, 1.8], mass: [.026, .046], farben: ['#5dffa6', '#b8ffc2', '#ffe27a'] }, gold: { art: 7, leben: [.9, 1.8], mass: [.030, .058], farben: ['#ffd75a', '#fff6cf', '#ffbd2e'] } };
const FUNKEN = { sternenhut: ['stern', 'hat', [0, .30, .06], .20], drachenhelm: ['drache', 'head', [0, .32, 0], .20], krone: ['gold', 'hat', [0, .16, 0], .22], sternenmantel: ['stern', 'spine', [0, -.12, 0], .30], drachenpanzer: ['drache', 'chest', [0, 0, 0], .28], koenigsmantel: ['gold', 'spine', [0, .05, 0], .30],
  sternenhose: ['stern', 'hips', [0, -.30, 0], .20], drachenhose: ['drache', 'hips', [0, -.30, 0], .20], koenigshose: ['gold', 'hips', [0, -.30, 0], .20], sternenstiefel: ['stern', 'footR', [-.09, .05, -.05], .18], drachenstiefel: ['drache', 'footL', [.09, .05, -.05], .18], koenigsstiefel: ['gold', 'footR', [-.09, .08, -.05], .18],
  drachentasche: ['drache', 'bag', [-.05, -.08, .06], .12], schatztruhe: ['gold', 'bag', [-.05, -.06, .06], .13], sternenkescher: ['stern', 'net', [0, -.28, .08], .16], goldkescher: ['gold', 'net', [0, -.28, .08], .16] };
function kleidFx(THREE, C, k, look, group, b) { // höchstens 24 Punkte je Figur, eine Zeichnung
  const teile = TEILE.map(n => FUNKEN[look[n]]).filter(Boolean); if (!teile.length) return null;
  const L = Math.min(24, 3 + teile.length * 4), F = s => new Float32Array(L * s), geb = F(4), dat = F(4), farbe = F(3), next = F(1), wer = [], cc = new THREE.Color(), rnd = a => lerp(a[0], a[1], Math.random()), v = new THREE.Vector3(), v4 = new THREE.Vector4(), mat = fxMat(THREE, C, k);
  for (let i = 0; i < L; i++) { const q = wer[i] = teile[i % teile.length], g = GLANZ[q[0]]; cc.set(g.farben[(i / teile.length | 0) % g.farben.length]); farbe.set([cc.r, cc.g, cc.b], i * 3); dat.set([rnd(g.leben), rnd(g.mass), g.art, Math.random()], i * 4); geb[i * 4 + 3] = -1e4; }
  const g = new THREE.BufferGeometry(), A = (n, a, s) => { const q = new THREE.BufferAttribute(a, s); g.setAttribute(n, q); return q; }; A('position', F(3), 3); const aG = A('geb', geb, 4).setUsage(THREE.DynamicDrawUsage); A('dat', dat, 4); A('farbe', farbe, 3);
  const pt = new THREE.Points(g, mat); let zuletzt = -1e9; pt.frustumCulled = false; pt.castShadow = false; pt.renderOrder = 3; group.add(pt);
  pt.onBeforeRender = r => {
    mat.uniforms.uH.value = r.getCurrentViewport(v4).w; mat.uniformsNeedUpdate = true; const t = C.time.value; if (t === zuletzt) return;
    if (t < zuletzt || t - zuletzt > .6) for (let i = 0; i < L; i++) { geb[i * 4 + 3] = -1e4; next[i] = t + Math.random() * 3; aG.needsUpdate = true; }
    zuletzt = t; for (let i = 0; i < L; i++) if (t >= next[i]) { const [, bn, c, s] = wer[i], a = Math.random() * TAU; v.set(c[0] + Math.sin(a) * s, c[1] + (Math.random() - .5) * s * 1.3, c[2] + Math.cos(a) * s * .85).applyMatrix4(b[bn].matrixWorld); geb.set([v.x, v.y, v.z, t], i * 4); next[i] = t + dat[i * 4] + Math.random() * 2.2; aG.needsUpdate = true; }
  };
  return { dispose() { g.dispose(); pt.removeFromParent(); } };
}
window.makeRod = function ({ THREE, C, id }) {
  const k = kit(C), fein = PRACHT[id], key = fein || ROD[id] ? id : 'bambus', mat = fein ? prachtMat(C, k) : k.mat; if (!k.rods.has(key)) k.rods.set(key, fein ? prachtTemplate(THREE, key) : rodTemplate(THREE, ROD[key])); // Vorlagen bleiben im Speicher
  const T = k.rods.get(key), src = T.body, P0 = src.attributes.position.array, N0 = src.attributes.normal.array, H0 = src.attributes.hull.array, geo = new THREE.BufferGeometry();
  for (const a in src.attributes) geo.setAttribute(a, a === 'position' || a === 'normal' || a === 'hull' ? src.attributes[a].clone() : src.attributes[a]); geo.setIndex(src.index); if (fein) geo.setAttribute('rest', src.attributes.position); // Muster haften an der ungebogenen Form
  const group = new THREE.Group(), body = new THREE.Mesh(geo, mat), ol = new THREE.Mesh(geo, k.thin), crank = new THREE.Group(), cm = new THREE.Mesh(T.crank, mat), tip = new THREE.Object3D(), knob = new THREE.Object3D();
  body.castShadow = cm.castShadow = true; body.receiveShadow = true; crank.position.set(CR[0] + .02, CR[1] * Math.cos(TILT) + .115 * Math.sin(TILT), CR[2] * Math.cos(TILT) - .02 * Math.sin(TILT)); knob.position.set(-.024, .050, 0); crank.add(cm, new THREE.Mesh(T.crank, k.thin), knob); group.add(body, ol, crank, tip);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .05, -.8), 1.35);
  const M = 40, cur = new Float32Array((M + 1) * 6); let last = null, ls = 0, fx = null;
  function bend(a = 0, sd = 0) {
    a = clamp(a, -.7, 1); sd = clamp(sd, -1, 1); if (last !== null && a !== 0 && Math.abs(a - last) < .002 && Math.abs(sd - ls) < .004) return; last = a; ls = sd;
    let y = 0, z = 0, x = 0; const ds = (TIP + .01) / M; // Kurve: Winkel wächst zur Spitze
    for (let i = 0; i <= M; i++) { const t = ss(.10, 1, i / M) * (i / M), th = TILT - a * 1.75 * t * (1 - .35 * Math.abs(sd)), yw = sd * a * .9 * t; cur.set([x, y, z, th, yw], i * 6); y += Math.sin(th) * ds; z -= Math.cos(th) * Math.cos(yw) * ds; x += Math.sin(yw) * ds; }
    const p = geo.attributes.position.array, n = geo.attributes.normal.array, h = geo.attributes.hull.array;
    for (let i = 0; i < p.length; i += 3) {
      const s = -P0[i + 2]; let cx, cy, cz, th, yw;
      if (s <= 0) { th = TILT; yw = 0; cx = 0; cy = s * Math.sin(th); cz = -s * Math.cos(th); }
      else { const f = Math.min(M - .001, s / ds), j = (f | 0) * 6, t = f - (f | 0), l = q => lerp(cur[j + q], cur[j + 6 + q], t); cx = l(0); cy = l(1); cz = l(2); th = l(3); yw = l(4); }
      const c = Math.cos(th), q = Math.sin(th), v = P0[i + 1]; p[i] = cx + P0[i]; p[i + 1] = cy + v * c; p[i + 2] = cz + v * q;
      for (const [A, O] of [[N0, n], [H0, h]]) { O[i] = A[i]; O[i + 1] = A[i + 1] * c - A[i + 2] * q; O[i + 2] = A[i + 1] * q + A[i + 2] * c; }
    }
    if (fx) fx.legen();
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = geo.attributes.hull.needsUpdate = true;
    const e = M * 6; tip.position.set(cur[e], cur[e + 1], cur[e + 2]); tip.rotation.set(cur[e + 3], -cur[e + 4], 0, 'YXZ');
  }
  bend(0);
  const biege = (x, y, z) => { const s = -z, c = q => { const f = clamp(s / ((TIP + .01) / M), 0, M - .001), j = (f | 0) * 6; return lerp(cur[j + q], cur[j + 6 + q], f - (f | 0)); }, th = s > 0 ? c(3) : TILT, l = Math.min(0, s); return [x + c(0), c(1) + y * Math.cos(th) + l * Math.sin(th), c(2) + y * Math.sin(th) - l * Math.cos(th)]; }; // Punkt der geraden Rute auf die gebogene legen
  if (fein) fx = prachtFx(THREE, C, k, key, T.fest, group, biege);
  return { group, tip, bend, crank, knob, id: key, dispose() { group.removeFromParent(); geo.dispose(); if (fx) { fx.dispose(); fx = null; } } };
};

/* ---------- Kleine Requisiten ---------- */
function props(THREE, k) {
  if (k.props) return k.props; const S = Builder(THREE), F = Builder(THREE);
  S.tube([[0, 0, -.07], [0, 0, .10], [0, 0, .26]], .0078, { col: '#b98a56', n: 7, pat: 'grain' }); S.ball([0, 0, .30], [.030, .014, .044], { col: '#b98a56', rows: 7, n: 10, pat: 'grain' });
  F.tube([[0, 0, .09], [0, 0, -.10], [0, 0, -.27]], t => .0062 - .002 * t, { col: '#8a5f3c', n: 6, pat: 'grain' }); F.ball([0, 0, -.145], [.020, .036, .078], { col: p => p[1] > .012 ? '#a45a2a' : '#e2a357', rows: 9, n: 12, pat: 'grain' });
  F.ball([0, 0, -.052], [.007, .032, .022], { col: '#a45a2a', rows: 5, n: 8, e: 1.3 }); for (const s of [-1, 1]) F.ball([s * .015, .008, -.195], [.004, .005, .005], { col: '#2a1b17', rows: 4, n: 6, pat: 'flat', line: 0 });
  return k.props = { spoon: S.build(false), food: F.build(false) };
}

/* ---------- Figur ---------- */
let serial = 0;
// Gangtabelle je Tempo: [m/s, Anteil Bodenkontakt, Aufsetzpunkt vorn, Abdruckpunkt hinten, Wippen, Fußhub, Absenkung]
const GAIT = [[0, .64, .12, .16, .003, .035, .006], [1, .60, .23, .30, .010, .045, .018], [2, .53, .33, .44, .019, .055, .034], [2.8, .465, .36, .47, .025, .070, .042], [3.6, .39, .35, .49, .028, .11, .046], [4.5, .305, .29, .48, .034, .17, .048], [6, .235, .24, .47, .042, .23, .046], [7.5, .20, .23, .49, .044, .25, .050]];
const LMAX = L1 + L2, ACT = ['charge', 'cast', 'fish', 'hook', 'fight', 'reel'], STATES = ['idle', 'sit', 'cook', 'eat', 'catch', ...ACT];
// Haltung mit Rute als Zahlenreihe, damit sich alle Angelzustände ineinander überblenden lassen, ohne dass Hände abrutschen
const PK = ['x', 'y', 'z', 'el', 'yw', 'sx', 'sy', 'sr', 'px', 'py', 'pz', 'pw', 'hd', 'hw', 'two', 'pt', 'bn', 'bs', 'gp', 'bw', 'sm', 'hR', 'hL', 'aw', 'ck', 'ey'];
const REST = Object.fromEntries(PK.map(q => [q, 0])); REST.sm = 1; REST.ey = 1;
const P_CARRY = { ...REST, x: .235, y: -.165, z: -.155, el: .86, yw: -.05 }, P_FISH = { ...REST, x: .135, y: -.115, z: -.235, el: .52, yw: .02, sx: .04, sy: -.06, two: 1, aw: 1, hd: -.04, hw: .06 };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// Gedämpfte Feder o=[Ort,Tempo], in kleinen Schritten, damit sie auch bei wenig Bildern ruhig bleibt
const spring = (o, to, w, z, dt) => { const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) { o[1] += (w * w * (to - o[0]) - 2 * z * w * o[1]) * h; o[0] += o[1] * h; } return o[0]; };
const soft = (x, m) => x / (1 + Math.abs(x) / m), softMin = (a, b) => { const m = Math.min(a, b), d = Math.abs(a - b); return m - .009 * Math.log(1 + Math.exp(-d / .009)); };
// Abrollen: Knöchelhöhe und -versatz, wenn der Fuß über Ferse (a>0) oder Ballen (a<0) kippt
const BALL = .11, HEEL = .075, roll = a => { const c = Math.cos(a), s = Math.sin(a); return a > 0 ? [FY * c + HEEL * s, HEEL + FY * s - HEEL * c] : [FY * c - BALL * s, -BALL + FY * s + BALL * c]; };

window.makeCharacter = function ({ THREE, C, look }) {
  const k = kit(C), group = new THREE.Group(), bones = [], b = {}, rest = {}, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
  for (const [n, par, x, y, z] of DEF) { const o = new THREE.Bone(); o.name = n; rest[n] = V(x, y, z); o.position.copy(rest[n]); if (par) { o.position.sub(rest[par]); b[par].add(o); } b[n] = o; bones.push(o); }
  group.add(b.hips); group.updateMatrixWorld(true);
  const HS = 1.13, headY = b.head.position.y - .036;
  const skel = new THREE.Skeleton(bones), id = new THREE.Matrix4();
  b.head.scale.setScalar(HS); b.head.position.y = headY; // Kopf etwas größer, nach dem Binden
  let mesh = null, lineMesh = null, key = null, rod = null, funken = null, cur = cleanLook(look);
  const hand = new THREE.Object3D(), rodTip = new THREE.Object3D(), catchPoint = new THREE.Object3D(); hand.position.set(-.027, -.062, 0); b.handR.add(hand); hand.add(rodTip);
  catchPoint.rotation.y = PI / 2; catchPoint.position.set(0, .05, -.30); b.chest.add(catchPoint); // Fischkopf zeigt zur linken Hand
  const GT = .50; hand.rotation.x = -GT; // Griff liegt schräg in der Hand
  const pr = props(THREE, k), item = {}; for (const n in pr) { const g = item[n] = new THREE.Group(), m = new THREE.Mesh(pr[n], k.mat); m.castShadow = true; g.add(m, new THREE.Mesh(pr[n], k.thin)); g.rotation.x = GT; g.visible = false; hand.add(g); }

  function release(q) { const e = k.geos.get(q); if (e && --e.refs === 0) { e.geo.dispose(); k.geos.delete(q); } }
  function setLook(l) {
    cur = cleanLook(l, cur); const q = [...TEILE.map(n => cur[n]), cur.skin, cur.hair, cur.hairColor, cur.bart].join(); if (q === key) return;
    let e = k.geos.get(q); if (!e) k.geos.set(q, e = { geo: buildBody(THREE, cur), refs: 0 }); e.refs++;
    if (!mesh) {
      mesh = new THREE.SkinnedMesh(e.geo, k.mat); lineMesh = new THREE.SkinnedMesh(e.geo, k.line); mesh.castShadow = mesh.receiveShadow = true;
      for (const m of [mesh, lineMesh]) { m.bind(skel, id); m.boundingSphere = new THREE.Sphere(V(0, .8, 0), 1.6); group.add(m); }
    } else mesh.geometry = lineMesh.geometry = e.geo;
    mesh.material = e.geo.userData.fein ? kleidMat(C, k) : k.mat; if (funken) funken.dispose(); funken = kleidFx(THREE, C, k, cur, group, b);
    if (key) release(key); key = q;
  }
  function setRod(r) {
    if (rod && r === rod.id) return; const had = !!rod; if (rod) { rod.dispose(); rod = null; }
    if (r !== null && r !== undefined) { rod = window.makeRod({ THREE, C, id: typeof r === 'number' ? (window.RODS[r] || window.RODS[0]).id : r }); hand.add(rod.group); }
    bent = 0; if (had !== !!rod && lastP) snapshot(.25);
  }

  /* Bewegungszustand */
  const seed = ++serial * 1.37; let state = 'idle', asked = 'idle', st = 0, sit = false, seat = .45, t = seed * 3, sp = 0, psp = 0, cyc = 0, fade = 1, fadeT = .3, fadeLegs = false, lastY = null;
  let blink = 1.5, look0 = [0, 0], look1 = [0, 0], lookT = 0, crankA = 0, bent = 0, lead = 0, castP = .5, released = false, gest = null, gestT = 6; const snap = bones.map(() => Q()), snapP = V();
  let lastP = null, moving = false, still = 0, everReal = false, vx = 0, vz = 0, wvx = 0, wvz = 0, tr = 0, slope = 0, since = 9, chewed = 0;
  const par = { power: 0, side: 0, strain: 0, size: .5 }, now = { ...par }; // Wunsch und geglätteter Wert
  const off = [[0, 0], [0, 0]], leanF = [0, 0], leanS = [0, 0], rw = [[0, 0], [0, 0]], sec = [0, 0], secS = [0, 0], scarf = [0, 0], drop = [0, 0];
  const mkFoot = s => ({ s, x: s * .105, y: 0, z: .012 * s, yaw: -s * .2, down: true, u: 1, x0: 0, y0: 0, z0: 0, yaw0: 0, p0: 0, tx: 0, tz: 0, tyaw: 0, dur: .25, a: 0, h: 0, h0: 0, k: null, tp: 9, L: .04, lift: 0, toe: 0 }), feet = { R: mkFoot(1), L: mkFoot(-1) }, both = [feet.R, feet.L];
  const pv = { ...P_CARRY }, ps = { ...P_CARRY }, tg = { ...P_CARRY }; let vf = 1, vT = .3;
  const isVec = s => ACT.includes(s) || (s === 'idle' && !!rod);
  function snapshot(T, legs) { bones.forEach((x, i) => snap[i].copy(x.quaternion)); snapP.copy(b.hips.position); fade = 0; fadeT = T; fadeLegs = !!legs; }
  function enter(s, ns, T) {
    if (ns !== sit || !isVec(s) || !isVec(state)) snapshot(ns !== sit ? .45 : T, ns !== sit || ns);
    Object.assign(ps, pv); vf = 0; vT = T; state = s; sit = ns; st = 0; gest = null;
  }
  function play(s, o = {}) {
    if (s === 'walk' || s === 'run') s = 'idle'; if (!STATES.includes(s)) s = 'idle'; o = o || {};
    const ns = s === 'sit' || !!o.sit; if (o.seat) seat = o.seat;
    for (const n in par) if (Number.isFinite(o[n])) par[n] = n === 'side' ? clamp(o[n], -1, 1) : n === 'size' ? clamp(o[n], .1, 1.6) : clamp(o[n], 0, 1);
    const again = s === asked && ns === sit; asked = s; if (again) return; // jeden Bildschritt derselbe Aufruf startet nichts neu
    if (ns === sit && s === state) return;
    if (ns === sit && ((s === 'fish' && state === 'cast') || (s === 'fight' && state === 'hook'))) return; // läuft von selbst weiter
    if (s === 'cast') { lead = state === 'charge' ? 0 : .36; castP = state === 'charge' ? now.power : .55; released = false; }
    if (s === 'charge') now.power = par.power * .5; if (s === 'fight') { now.side = par.side; now.strain = par.strain * .5; } if (s === 'catch') now.size = par.size;
    enter(s, ns, { cast: .10, hook: .11, charge: .22, fight: .25, catch: .32 }[s] || .30);
  }

  /* Hilfen */
  const eu = new THREE.Euler(), E = (n, x, y = 0, z = 0) => b[n].quaternion.setFromEuler(eu.set(x, y, z, 'XYZ')), qx = (x, y = 0, z = 0) => Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
  const tq = Q(), hq0 = Q(), tv = V(), S0 = V(), D = V(), Z = V(), X = V(), Y = V(), EL = V(), bm = new THREE.Matrix4();
  const hipOf = s => tv.set(s * LX, HY - .80, 0).applyQuaternion(b.hips.quaternion); // Hüftgelenk relativ zur Hüfte
  function leg(q, x, y, z, pitch, yaw, toe = 0) { // Ziel: Knöchel im Raum der Gruppe
    hipOf(q === 'R' ? 1 : -1).add(b.hips.position); D.set(x, y, z).sub(tv); const d = clamp(D.length(), .16, (L1 + L2) * .9985); D.normalize();
    const ky = yaw * .55, be = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), ga = Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
    X.set(Math.cos(ky), 0, -Math.sin(ky)); X.addScaledVector(D, -X.dot(D)).normalize(); Y.copy(D).applyAxisAngle(X, be).negate(); Z.copy(X).cross(Y); bm.makeBasis(X, Y, Z);
    b['leg' + q].quaternion.setFromRotationMatrix(bm).premultiply(hq0.copy(b.hips.quaternion).invert()); E('shin' + q, ga - PI);
    tq.copy(b.hips.quaternion).multiply(b['leg' + q].quaternion).multiply(b['shin' + q].quaternion).invert(); b['foot' + q].quaternion.copy(tq).multiply(qx(pitch, yaw)); E('toe' + q, toe);
  }
  function armTo(q, T, pole, hq) { // T: Handgelenk im Brustraum, hq: Handdrehung im Brustraum
    const s = q === 'R' ? 1 : -1; S0.set(s * AX, SY - 1.05, 0); D.copy(T).sub(S0); const d = clamp(D.length(), .12, (A1 + A2) * .995); D.normalize();
    const a = (A1 * A1 + d * d - A2 * A2) / (2 * d), h = Math.sqrt(Math.max(0, A1 * A1 - a * a)); Z.copy(pole).addScaledVector(D, -pole.dot(D)).normalize();
    EL.copy(D).multiplyScalar(a).addScaledVector(Z, h); Y.copy(EL).normalize().negate(); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.copy(Y).cross(Z); bm.makeBasis(X, Y, Z);
    b['arm' + q].quaternion.setFromRotationMatrix(bm); const fl = PI - Math.acos(clamp((A1 * A1 + A2 * A2 - d * d) / (2 * A1 * A2), -1, 1)); b['fore' + q].quaternion.setFromEuler(eu.set(fl, 0, 0, 'XYZ'));
    if (hq) { tq.copy(b['arm' + q].quaternion).multiply(b['fore' + q].quaternion).invert(); b['hand' + q].quaternion.copy(tq).multiply(hq); } else b['hand' + q].quaternion.identity();
  }
  const aim = (q, fing, palm) => { const y = V(...fing).normalize().negate(), x = V(...palm).multiplyScalar(q === 'R' ? -1 : 1); x.addScaledVector(y, -x.dot(y)).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))); }; // Finger- und Handflächenrichtung im Brustraum
  const mixArm = (q, w, f) => { if (w <= 0) return; const ns = ['arm' + q, 'fore' + q, 'hand' + q], old = ns.map(n => b[n].quaternion.clone()); f(); if (w < 1) ns.forEach((n, i) => { tq.copy(b[n].quaternion); b[n].quaternion.copy(old[i]).slerp(tq, w); }); };
  function grip(q, c, th = c) { const s = q === 'R' ? -1 : 1; E('fa' + q, 0, 0, s * lerp(.22, 1.42, c)); E('fb' + q, 0, 0, s * lerp(.30, 1.72, c)); E('th' + q, 0, 0, s * lerp(.12, .62, th)); }
  const chestOf = (n, v) => { let o = b[n]; while (o !== b.chest) { v.applyQuaternion(o.quaternion).add(o.position); o = o.parent; } return v; }; // Punkt am Knochen -> Brustraum
  const POLE_R = V(.45, -.65, .6), POLE_L = V(-.45, -.65, .6);
  const holdRod = (x, y, z, el, yaw) => armTo('R', V(x, y, z), POLE_R, qx(el - TILT + GT, yaw, 0));

  /* ---------- Füße: jeder steht fest auf der Welt, bis er zum nächsten Schritt abhebt ---------- */
  function neutral(f) { const s = f.s; let z = .012 * s, x = .105, y = .20;
    if (state === 'fight' || state === 'hook') { z = s > 0 ? .17 : -.17; x = .15; y = s > 0 ? .5 : .06; } else if (ACT.includes(state)) { z = s > 0 ? .10 : -.10; x = .115; y = s > 0 ? .36 : .12; } else if (state === 'catch') { x = .14; y = .3; z = 0; } else if (state === 'cook') { z = s > 0 ? .03 : -.03; }
    return [s * x, z, -s * y]; }
  function liftOff(f, p, dur) { Object.assign(f, { down: false, u: 0, x0: f.x, y0: f.y, z0: f.z, yaw0: f.yaw, h0: f.h, p0: p, dur: dur || .25, tx: NaN }); }
  function land(f, a) { f.down = true; f.u = 1; f.tp = 0; f.a = f.h; f.lift = 0; since = 0; }
  function resetFeet() { for (const f of both) { const [x, z, y] = neutral(f); Object.assign(f, mkFoot(f.s), { x, z, yaw: y }); } moving = false; vx = vz = wvx = wvz = sp = psp = 0; }
  function walkFeet(dt, speed, ex) {
    const P = group.position, ry = group.rotation.y; let dx = 0, dz = 0, dr = 0, dh = 0, wx = 0, wz = 0;
    if (lastP) {
      wx = P.x - lastP[0]; wz = P.z - lastP[2]; dh = P.y - lastP[1]; dr = wrap(ry - lastP[3]); const l = Math.hypot(wx, wz);
      if (l > Math.max(.5, dt * 16) || Math.abs(dh) > .5) { resetFeet(); wx = wz = dh = dr = 0; } // versetzt, nicht gelaufen
      else if (l > 1e-5) { still = 0; everReal = true; } else still = speed > .3 ? still + dt : 0;
      if (l <= 1e-5 && speed > .02 && (!everReal || still > .45)) { wx = -Math.sin(ry) * speed * dt; wz = -Math.cos(ry) * speed * dt; } // Vorschau auf der Stelle
    }
    lastP = [P.x, P.y, P.z, ry]; if (!(dt > 0)) return;
    const c = Math.cos(ry), s = Math.sin(ry), loc = (x, z) => [x * c - z * s, x * s + z * c]; [dx, dz] = loc(wx, wz);
    // Trägheit: Änderung der Geschwindigkeit stößt Hüfte, Neigung und Kleidung an
    const nx = wx / dt, nz = wz / dt, [ax, az] = loc(nx - wvx, nz - wvz); wvx = nx; wvz = nz;
    off[0][1] -= ax * .42; off[1][1] -= az * .42; leanF[1] += az * .95; leanS[1] -= ax * .95; sec[1] += az * .9; secS[1] -= ax * .9; scarf[1] += az * .9; rw[0][1] += az * .22;
    const turn = ex && Number.isFinite(ex.turn) ? ex.turn : dr / dt; if (ex && ex.turn && Math.abs(dr) < 1e-6) leanS[1] += clamp(ex.turn, -6, 6) * sp * dt * .95;
    tr += (clamp(turn, -5, 5) - tr) * (1 - Math.exp(-dt * 9)); rw[1][0] = clamp(rw[1][0] - clamp(turn, -8, 8) * dt * .22, -.3, .3);
    const kv = 1 - Math.exp(-dt * 20); vx += (dx / dt - vx) * kv; vz += (dz / dt - vz) * kv; sp += (Math.hypot(dx, dz) / dt - sp) * (1 - Math.exp(-dt * 14)); if (sp < .005) sp = 0;
    const adv = Math.hypot(dx, dz), sl = ex && Number.isFinite(ex.slope) ? ex.slope : adv > .004 ? clamp(dh / adv, -.6, .6) : 0; slope += (clamp(sl, -.7, .7) - slope) * (1 - Math.exp(-dt * (adv > .004 || (ex && ex.slope) ? 7 : 5)));
    const cr = Math.cos(dr), sr = Math.sin(dr);
    const vl = Math.hypot(vx, vz), ux = vl > .15 ? vx / vl : 0, uz = vl > .15 ? vz / vl : -1, along = f => f.x * ux + f.z * uz, boden = ex && ex.ground, hoehe = (x, z) => clamp(boden(P.x + x * c + z * s, P.z - x * s + z * c) - P.y, -.38, .38), gy = boden ? hoehe : (x, z) => (x * ux + z * uz) * slope;
    for (const f of both) if (f.down) { const x = f.x, z = f.z; f.x = x * cr - z * sr - dx; f.z = x * sr + z * cr - dz; f.yaw = f.yaw - dr; f.y += -dh; f.y += (gy(f.x, f.z) - f.y) * (1 - Math.exp(-dt * 9)); f.tp += dt; } else { f.y0 -= dh; }
    const [, stn, fr, ba, , liftH] = table(GAIT, sp), tot = fr + ba, run = ss(3.3, 5.2, sp), mv = ss(.1, 1.1, sp), rate = sp * stn / tot, was = moving; moving = sp > (was ? .22 : .32); since += dt;
    const pOf = f => (cyc + (f.s > 0 ? 0 : .5)) % 1;
    if (moving && !was) { // Losgehen: der hintere Fuß beginnt
      const sw = both.find(f => !f.down) || (along(feet.R) - along(feet.L) > .02 ? feet.L : feet.R), o = sw === feet.R ? feet.L : feet.R, ps = clamp(stn * (fr - along(o)) / tot, Math.max(0, stn - .46), stn * .98), p = ps + .5;
      cyc = (sw.s > 0 ? p : ps) % 1; if (sw.down) liftOff(sw, p); else sw.p0 = Math.min((p - sw.u) / (1 - sw.u + 1e-6), .96);
      if (!o.down) o.p0 = -.2;
    }
    if (!moving && was) for (const f of both) if (!f.down) f.dur = clamp(.15 / (1.001 - f.u), .15, 2);
    if (moving) {
      let e = 0, n = 0; for (const f of both) if (f.down) { const p = pOf(f); if (p < stn + .1) { e += clamp(stn * (fr - along(f)) / tot - p, -.12, .12); n++; } }
      const old = both.map(pOf); cyc = (cyc + Math.max(.25 * rate * dt, rate * dt + (n ? e / n : 0) * Math.min(1, dt * 7))) % 1;
      both.forEach((f, i) => { const p = pOf(f), wrapped = p < old[i] - .5;
        if (!f.down) { f.u = clamp((p - f.p0) / (1 - f.p0), f.u, 1); if (wrapped) { f.u = 1; f.fin = 1; } }
        else if ((p >= stn && p < .97) || (along(f) < -ba - .05 && p > .12) || (f.over > .03 && along(f) < -.2 && p > .1)) liftOff(f, p); });
    } else {
      let wait = false; for (const f of both) if (!f.down) { wait = true; f.u = Math.min(1, f.u + dt / f.dur); if (f.u >= 1) f.fin = 1; }
      if (!wait && fade >= .4 && !(state === 'catch' && st < .62)) { let best = null, be = since < .4 ? .04 : .07; for (const f of both) { const [x, z, y] = neutral(f), e = Math.hypot(f.x - x, f.z - z) + .22 * Math.abs(wrap(f.yaw - y)); if (e > be) { be = e; best = f; } } if (best) liftOff(best, 0, .27 + .12 * Math.min(.5, be)); }
    }
    for (const f of both) {
      const s = f.s, a1 = lerp(.34, .07, run) * mv;
      if (!f.down) {
        let x, z, y; if (moving) { const lat = lerp(.078, .052, run); x = ux * fr + s * lat; z = uz * fr; y = -s * .07 + clamp(tr * .05, -.3, .3); if (s * x < .02 && Math.abs(ux) < .6) x = s * .02; } else [x, z, y] = neutral(f);
        const kt = Number.isNaN(f.tx) ? 1 : 1 - Math.exp(-dt * 20); if (kt === 1) f.tx = f.tz = f.tyaw = 0; f.tx += (x - f.tx) * kt; f.tz += (z - f.tz) * kt; f.tyaw += (y - f.tyaw) * kt;
        const u = f.u, u2 = u * u, u3 = u2 * u, T = Math.min(.55, moving ? (1 - f.p0) / Math.max(rate, .4) : f.dur) * lerp(.7, .34, run), h1 = 3 * u2 - 2 * u3, g0 = u3 - 2 * u2 + u, g1 = u3 - u2;
        f.x = lerp(f.x0, f.tx, h1) - vx * T * (g0 + g1); f.z = lerp(f.z0, f.tz, h1) - vz * T * (g0 + g1); f.y = lerp(f.y0, gy(f.tx, f.tz), h1); f.yaw = f.yaw0 + wrap(f.tyaw - f.yaw0) * h1;
        const Lh = moving ? liftH : .045; f.L = u < .02 ? Lh : f.L + (Lh - f.L) * (1 - Math.exp(-dt * 12));
        f.lift = f.L * lerp(Math.sin(PI * Math.pow(u, .72)), Math.pow(Math.sin(PI * Math.pow(u, .62)), 1.35), run);
        f.h = f.h0 * (1 - ss(.04, .62, u)) - lerp(.22 * mv, .62, run) * Math.pow(Math.sin(PI * Math.min(1, u / .72)), 1.5) + a1 * ss(.48, .94, u); f.toe = Math.max(0, -f.h0) * (1 - ss(0, .34, u));
        if (f.fin) { f.fin = 0; land(f); }
      }
      if (f.down) { const back = -along(f), hr = lerp(.90, 1.12, run) * mv * Math.pow(clamp((back - .03) / (ba - .03), 0, 1.1), lerp(1.3, 1.1, run)), ex2 = state === 'idle' ? 0 : s > 0 ? pv.hR : pv.hL; f.h = f.a * (1 - ss(0, lerp(.11, .05, run), f.tp)) - Math.max(hr, ex2) + (f.tap || 0); f.toe = Math.max(0, -f.h); }
      if (boden) { const sx = -Math.sin(f.yaw) * .1, sz = -Math.cos(f.yaw) * .1, d = hoehe(f.x + sx, f.z + sz) - hoehe(f.x - sx, f.z - sz); f.k = (f.k || 0) + ((Math.abs(d) > .17 ? 0 : Math.atan(d / .2)) - (f.k || 0)) * (1 - Math.exp(-dt * 12)); } else f.k = null; // Sohle liegt auf dem Boden, Stufenkanten zählen nicht
    }
  }
  // Hüfte so tief, dass jedes stehende Bein seinen Fuß erreicht; dann Beine lösen
  const ank = f => { const [h0, z0] = roll(f.h), ca = Math.cos(neig(f)), sa = Math.sin(neig(f)), h = h0 * ca - z0 * sa, z = h0 * sa + z0 * ca, c = Math.cos(f.yaw), s = Math.sin(f.yaw); return [f.x + z * s, f.y + h + f.lift, f.z + z * c]; };
  let tiltS = 0; const neig = f => f.k === null ? tiltS : f.k; // Sohle folgt dem Hang
  function solveLegs() {
    tiltS = Math.atan(slope) * lerp(.5, .9, ss(.1, 1, psp)); const A = both.map(ank), hy = b.hips.position; let y = hy.y; const LM = LMAX * lerp(.996, .988, ss(.1, 1, psp));
    both.forEach((f, i) => { hipOf(f.s); f.over = 0; const h = Math.hypot(A[i][0] - hy.x - tv.x, A[i][2] - hy.z - tv.z), free = f.down ? 0 : .4 * ss(0, .3, f.u) * (1 - ss(.7, 1, f.u)); const m = A[i][1] + Math.sqrt(Math.max(.09, LM * LM - h * h)) - tv.y; f.over = f.down ? hy.y - m : 0; y = softMin(y, m + free); });
    hy.y = Math.max(.45, y); 
    both.forEach((f, i) => leg(f.s > 0 ? 'R' : 'L', ...A[i], f.h + neig(f), f.yaw, f.toe));
  }

  /* ---------- Haltungen mit Rute ---------- */
  const set = (o, v) => Object.assign(tg, o, v);
  function chargePose(p) { const q = Math.sqrt(p); return { x: lerp(.16, .245, q), y: lerp(-.02, .20, q), z: lerp(-.24, -.05, q), el: lerp(1.15, 2.45, p), yw: .05 + .85 * ss(.15, .75, p), sx: lerp(.02, .15, p), sy: lerp(-.10, -.46, p), sr: -.05 * p, px: .012 * p, py: -.012 - .022 * p, pz: lerp(.015, .060, p), pw: -.16 * p, hd: .02 * p, hw: .04, two: 1 - ss(.12, .5, p), pt: ss(.25, .75, p), bw: -.004 * p, sm: 1 - .2 * p, aw: 1, hL: .22 * ss(.5, 1, p) }; }
  const FOLLOW = { ...REST, x: .10, y: .07, z: -.40, el: .14, yw: -.34, sx: -.20, sy: .20, sr: .03, py: -.045, pz: -.075, pw: .14, hd: .05, two: 0, pt: 0, gp: .45, bw: .007, aw: 1, hR: .55 };
  function rodPose(dt) {
    const o = now;
    if (state === 'idle') return set(P_CARRY);
    if (state === 'fish' || state === 'reel') { set(P_FISH); const d = Math.sin(t * .9), w = Math.sin(t * .37); tg.el += .018 * d; tg.y += .006 * Math.sin(t * 1.7); tg.px = .022 * w; tg.sr = -.02 * w; tg.pw = .03 * w;
      if (state === 'reel') { const p = Math.sin(t * 2.3); tg.y += .012 * p; tg.z += .012 * p; tg.el = .66 + .10 * p; tg.sx = .09 + .03 * p; tg.pz = .02; tg.bw = -.006; tg.ck = 1; } return; }
    if (state === 'charge') { set(REST, chargePose(o.power)); const j = o.power * o.power * .012; tg.el += j * Math.sin(t * 27); tg.y += j * .2 * Math.sin(t * 23); return; }
    if (state === 'cast') {
      const s = st - lead; if (s < 0) { set(REST, chargePose(castP * ss(-.05, 1, st / lead))); return; }
      const a = ss(0, .18, s), f = Math.pow(clamp((s - .14) / .42, 0, 1), 2.1), hip = ss(.06, .42, s); set(REST, chargePose(Math.min(1.12, castP + .12 * a)));
      for (const n of PK) { const g = n[0] === 'p' || n === 'sy' ? hip : n === 'sx' || n === 'hR' ? ss(.12, .52, s) : f; tg[n] = lerp(tg[n], FOLLOW[n], g); }
      if (s >= .5) released = true;
      tg.bn = -.62 * Math.pow(Math.sin(PI * clamp((s - .16) / .38, 0, 1)), 1.4) + (s > .54 ? .42 * Math.exp(-(s - .54) * 5) * Math.sin((s - .54) * 24) : 0);
      const r = ss(.74, 1.35, s); for (const n of PK) if (n !== 'bn') tg[n] = lerp(tg[n], P_FISH[n], r);
      if (s > 1.4) enter('fish', sit, .3); return;
    }
    if (state === 'hook') { const e = ss(0, .10, st), r = .9 + .1 * Math.cos(Math.min(st, .4) * 16); set(P_FISH, { x: .13, y: .06, z: -.225, el: 1.42 * r, yw: .02, sx: .17, sy: -.12, py: -.045, pz: .055, hd: .05, gp: .55 * e, bw: .008, bn: .80 * e * r, two: 1, hL: .0 }); if (st > .42) { now.side = par.side; now.strain = Math.max(.5, par.strain); enter('fight', sit, .30); } return; }
    if (state === 'fight') { const s = o.side, q = o.strain, p = Math.sin(t * 2.6) * (1 - .5 * q), j = q * q * Math.sin(t * 33) * .012, A = Math.abs(s);
      set(REST, { x: .115 + .085 * s, y: -.03 + .035 * q + .012 * p, z: -.245 + .012 * p, el: 1.02 + .24 * q - .20 * A + .07 * p + j, yw: .10 - .70 * s, sx: .11 + .15 * q + .02 * p, sy: -.06 - .30 * s, sr: -.10 * s, px: .035 * s, py: -.05 - .035 * q, pz: .045 + .05 * q, pw: -.12 * s, hd: .02, hw: .32 * s, two: 1, ck: 1, bn: .26 + .60 * q + .03 * p, bs: -.55 * s, gp: .22 * ss(.6, 1, q), bw: -.004 - .005 * q, sm: 1 - .35 * q, aw: 1, ey: 1 - .35 * ss(.5, 1, q), hL: 0 }); }
  }

  function update(dt, speed = 0, ex = null) {
    dt = clamp(dt || 0, 0, .1); t += dt; st += dt; speed = Number.isFinite(speed) ? Math.max(0, speed) : 0; const indoor = !!(ex && ex.indoor);
    for (const n in now) now[n] += (par[n] - now[n]) * (1 - Math.exp(-dt * (n === 'power' ? 14 : 9)));
    if (sit) { resetFeet(); lastP = [group.position.x, group.position.y, group.position.z, group.rotation.y]; tr *= .8; slope = 0; } else walkFeet(dt, speed, ex);
    psp += (sp - psp) * (1 - Math.exp(-dt * 9)); if (sit) psp = 0; // Oberkörper folgt etwas träger als die Füße
    const [, , , , bob, , low] = table(GAIT, psp), stn = table(GAIT, sp)[1], mv = ss(.1, 1.1, psp), run = ss(3.3, 5.2, psp), ph = cyc * TAU, br = Math.sin(t * 1.7), idle = 1 - mv;
    const vec = isVec(state); if (vec) rodPose(dt); if (vf < 1) vf = Math.min(1, vf + dt / vT); { const e = vf * vf * (3 - 2 * vf); for (const n of PK) pv[n] = vec ? lerp(ps[n], tg[n], e) : n === 'sm' || n === 'ey' ? 1 : 0; if (!vec) Object.assign(pv, { ...P_CARRY }); }
    const act = state !== 'idle' && state !== 'sit', aw = pv.aw;
    // Blick und Blinzeln
    lookT -= dt; if (lookT < 0) { lookT = 1.4 + Math.random() * 3.2; look1 = Math.random() < .35 ? [0, 0] : [(Math.random() - .5) * 1.3, (Math.random() - .45) * .34]; }
    const lk = 1 - Math.exp(-dt * 5.5), calm = act ? .12 : 1 - .75 * mv; look0[0] += (look1[0] * calm - look0[0]) * lk; look0[1] += (look1[1] * calm - look0[1]) * lk;
    blink -= dt; if (blink < -.15) blink = 1.6 + Math.random() * 3.6; let ey = blink < 0 ? Math.max(.07, Math.abs(blink + .075) / .075) : 1;
    // Kleine Gesten im Stand
    let gk = '', ge = 0, gt = 0; if (state === 'idle' && !sit && sp < .05) { gestT -= dt; if (gestT < 0 && !gest) { const L = rod ? ['hut', 'wippen', 'rute', 'strecken'] : ['hut', 'wippen', 'hueften', 'strecken']; gest = { k: L[Math.random() * L.length | 0], t: 0, d: 2.6 }; gestT = 8 + Math.random() * 8; } } else if (gest) gest.t = Math.max(gest.t, gest.d * .75);
    if (gest) { gest.t += dt; const u = gest.t / gest.d; gk = gest.k; gt = gest.t; ge = ss(0, .22, u) * (1 - ss(.75, 1, u)); if (u >= 1) gest = null; }
    feet.R.tap = gk === 'wippen' ? ge * .32 * Math.pow(Math.abs(Math.sin(gt * 5.2)), 1.5) : 0;

    /* Hüfte */
    const ox = soft(spring(off[0], 0, 13, .6, dt), .16), oz = soft(spring(off[1], 0, 13, .6, dt), .16), lf = soft(spring(leanF, 0, 8.5, .6, dt), .30), ls = soft(spring(leanS, 0, 8.5, .75, dt), .36);
    const sh = Math.tanh(2.4 * Math.sin(t * .42)) * idle * (act ? .25 : 1), mid = (stn / 2 + .02) * TAU, cs = Math.cos(ph - mid), top = lerp(.275, .5 * (.5 + stn), run) * TAU, bb = Math.cos(2 * (ph - top)), fyaw = clamp((feet.R.yaw + feet.L.yaw) * .5, -.7, .7);
    let hx = .034 * sh + mv * lerp(.032, .013, run) * cs + pv.px + ox, hy = .80 - .002 * idle - .006 * Math.abs(sh) - low * mv + bob * mv * bb + .003 * br * idle + pv.py, hz = -.010 * mv + pv.pz + oz;
    for (const f of both) if (!f.down && !moving) hx -= f.s * .030 * Math.sin(PI * f.u);
    let hp = -mv * lerp(.045, .17, run) + lf * .35 - .22 * slope * mv - .012 * mv * Math.sin(2 * (ph - top)), hyaw = mv * lerp(.17, .15, run) * Math.cos(ph) + pv.pw + (sit ? 0 : fyaw * .40), hr = .048 * sh + mv * lerp(.078, .055, run) * Math.cos(ph - mid + .25) + ls * .55;
    if (gk === 'strecken') hz -= .02 * ge; if (gk === 'hueften') hz -= .015 * ge;
    if (sit) { hx = .008 * sh; hy = .098; hz = .02; hp = .08; hyaw = 0; hr = -.012 * sh; }
    if (state === 'catch') { const w = ss(.35, 1.2, now.size), hop = st < .9 ? Math.sin(PI * clamp((st - .28) / .32, 0, 1)) : 0; hy += .028 * hop - .018 * w; hz -= .012 + .045 * w; hx += .018 * Math.sin(t * 1.5); hr += .03 * Math.sin(t * 1.5); hp += .05 * w; if (hop && feet.R.down && feet.L.down) for (const f of both) { f.h = Math.min(f.h, -hop * .5); f.toe = Math.max(0, -f.h); } }
    b.hips.position.set(hx, hy, hz); E('hips', hp, hyaw, hr);
    if (sit) for (const q of ['R', 'L']) { const s = q === 'R' ? 1 : -1; leg(q, s * .115, FY - seat, -.36 - (s > 0 ? .03 : -.02), 0, -s * .16); }

    /* Rumpf und Kopf: Schultern gegen die Hüfte, Kopf bleibt ruhig */
    const cw = -mv * lerp(.19, .22, run) * Math.cos(ph - .15) + clamp(tr * .05, -.22, .22) * (1 - aw), tw = cw - hyaw + pv.pw, up2 = Math.sin(2 * (ph - top) - .5) * mv;
    let sx = -mv * lerp(.02, .11, run) + .010 * br * idle + lf * .55 + .022 * up2 + pv.sx * .5, cx = -mv * lerp(.0, .05, run) + .016 * br * idle + lf * .35 + .018 * up2 + pv.sx * .5, sr = -hr * .95 + ls * .55 + pv.sr, look = look0[0] * (1 - .5 * aw), hyw = look + clamp(tr * .10, -.38, .38) + pv.hw, hpx = look0[1] + pv.hd;
    if (gk === 'strecken') { sx += .10 * ge; cx += .16 * ge; hpx += .22 * ge; hyw *= 1 - ge; } if (gk === 'hueften') { cx += .05 * ge; hyw += .5 * ge * Math.sin(gt * 2.2); } if (gk === 'rute') { hpx += .10 * ge; hyw = lerp(hyw, -.25, ge); } if (gk === 'wippen') hpx -= .10 * ge;
    let nx = -(hp + sx + cx) * .85; const cyaw = tw + pv.sy;
    if (sit) { sx = -.14 + .008 * br + pv.sx * .4; cx = -.12 + .012 * br + pv.sx * .4; nx = .16; sr = -hr + pv.sr; }
    E('spine', sx, cyaw * .5, sr * .5); E('chest', cx, cyaw * .5, sr * .5); const hy2 = -(hyaw + cyaw) * .5 * (sit ? 0 : 1) + (sit ? -pv.sy * .5 : 0), hz2 = -(hr + sr) * .32 + .05 * Math.sin(t * .6) * idle + (gk === 'hut' ? .07 * ge : 0) + look * -.05;
    E('neck', nx * .5 + hpx * .25, hyw * .35 + hy2, hz2); E('head', nx * .5 + hpx * .75 + .012 * up2, hyw * .65 + hy2, hz2);

    /* Arme */
    let gR = rod ? 1 : lerp(.22, .55, run), gL = lerp(.22, .55, run), gape = pv.gp, browY = pv.bw, smile = pv.sm, grin = 0, held = null; ey *= pv.ey; const inHand = state === 'cook' ? 'spoon' : state === 'eat' ? 'food' : null, away = !!inHand || state === 'catch';
    if (inHand) gR = 1; if (rod) rod.group.visible = !away; for (const n in item) item[n].visible = n === inHand;
    const wide = { regenjacke: .20, foersterjacke: .08, baerenfell: .08, strickpulli: .05, daunenjacke: .12, kapitaensjacke: .08, sternenmantel: .22, drachenpanzer: .12, koenigsmantel: .22 }[cur.oberteil] || 0, ab = { daunenjacke: .07, sternenmantel: .10, drachenpanzer: .07, koenigsmantel: .09, kapitaensjacke: .02 }[cur.oberteil] || 0, abL = cur.tasche === 'keine' || (cur.tasche === 'umhaengetasche' && cur.oberteil === 'foersterjacke') ? 0 : .07, tame = indoor ? .7 : 1, lean = hp + sx + cx; // Arme hängen lotrecht, Unterarm und Hand kommen verzögert nach
    const swing = q => {
      const s = q === 'R' ? 1 : -1, A = lerp(.44, .72, run) * tame, w = -s * Math.cos(ph - .12), w2 = -s * Math.cos(ph - .62), w3 = -s * Math.cos(ph - 1.05), sec1 = soft(leanF[0], .4);
      E('arm' + q, mv * (A * w + lerp(-.05, -.24, run)) - lean * lerp(.9, .6, run) * (sit ? 0 : 1) + .06 + .02 * br * idle - sec1 * .5, -s * .10 * run * w, s * (.150 + ab + (s < 0 ? abL : 0) + .03 * mv + (.03 + wide) * run + wide * .3 * mv + .006 * br) - hr * .4 + ls * -.3);
      E('fore' + q, lerp(.20, lerp(.34, 1.80, run), mv) + mv * lerp(.26, .30, run) * w2 + Math.max(0, sec1 * -.4), s * lerp(.12, .24 + .30 * w, run * mv), 0); E('hand' + q, .06 + mv * lerp(.24, .12, run) * w3, 0, -s * .06 * mv);
    };
    // Rutenspitze hinkt nach und zittert leicht aus
    const wobE = clamp(spring(rw[0], 0, 11, .16, dt), -.22, .22), wobY = clamp(spring(rw[1], 0, 9, .22, dt), -.3, .3); rw[0][1] += -bob * mv * Math.sin(2 * (ph - top)) * dt * 55 * (1 + run) * (1 - aw);
    let H = [pv.x, pv.y, pv.z, pv.el + wobE * (1 - .7 * aw), pv.yw + wobY * (1 - .7 * aw)];
    if (state === 'idle' || vf < 1) { const w = Math.cos(ph - .1) * mv * (1 - aw); H[0] += .012 * run * mv * (1 - aw); H[1] += (.010 * up2 + .045 * run * mv) * (1 - aw); H[2] += (.040 + .022 * run) * w * tame; H[3] += -.05 * w - .10 * run * mv * (1 - aw); }
    if (gk === 'rute') { H[0] = lerp(H[0], .15, ge); H[1] = lerp(H[1], .02, ge); H[2] = lerp(H[2], -.25, ge); H[3] = lerp(H[3], .95 + .12 * Math.sin(gt * 3), ge); H[4] = lerp(H[4], .18, ge); }
    if (sit && vec) H[1] += .03;
    if (state === 'sit') { armTo('L', V(-.155, -.196 + .003 * br, -.285), V(-.75, -.3, .5), qx(1.05, .25, .75)); gL = .30; if (rod) holdRod(.17, -.20, -.22, .75, .10); else { armTo('R', V(.155, -.196 + .003 * br, -.285), V(.75, -.3, .5), qx(1.05, -.25, -.75)); gR = .30; } }
    else if (state === 'cook') {
      const a = t * 3.6, c = Math.cos(a), s = Math.sin(a);
      E('spine', sx - .09, .03 * c + tw * .5, 0); E('chest', cx - .10, .06 * c, 0); E('neck', -.14, 0, 0); E('head', -.16 + hpx * .5 + .02 * s, hyw - .08 + .04 * c, .04);
      armTo('R', V(.075 + .052 * c, -.035 + .006 * s, -.285 + .050 * s), POLE_R, qx(1.86 + .10 * s, .30 + .10 * c, .10 * c)); armTo('L', V(-.232, -.225, -.028), V(-.95, .1, .35), qx(-.35, .5, 1.05)); gL = .35; browY = .004;
    } else if (state === 'eat') {
      const c = (st % 2.6) / 2.6, up = ss(0, .16, c) * (1 - ss(.30, .44, c)), chew = c > .30 ? 1 : 0; gape = up > .8 ? ss(.8, 1, up) : chew * .28 * Math.max(0, Math.sin(t * 13)) * (1 - ss(.85, 1, c)); smile = chew ? .85 : 1;
      E('spine', sx, tw * .5, 0); E('chest', cx, 0, 0); E('neck', nx * .4 - .05 * up, hyw * .3, 0); E('head', nx * .4 - .09 * up + chew * .025 * Math.sin(t * 13), hyw * .7 * (1 - up), .05 * chew * Math.sin(t * 2.2));
      armTo('R', V(lerp(.115, .062, up), lerp(.11, .205, up), lerp(-.29, -.262, up)), POLE_R, qx(1.42 + .10 * up, .30 + .2 * up, 0)); if (sit) armTo('L', V(-.155, -.196, -.285), V(-.75, -.3, .5), qx(1.05, .25, .75)); else swing('L'); browY = .006 * up;
    } else if (state === 'catch') { // Fisch quer vor der Brust, Kopf zur linken Hand
      const L = now.size, w = ss(.35, 1.2, L), half = clamp(L * .27, .062, .30), up = ss(.05, .45, st), pop = up * (1 + .10 * Math.exp(-Math.max(0, st - .4) * 4) * Math.sin(Math.max(0, st - .4) * 14)), tip = .05 * Math.sin(t * 1.5 + .5) + .05, y = lerp(-.24, lerp(.09, -.10, w), pop) + .006 * br, z = -.292 - .03 * w, lb = .05 + .11 * w;
      E('spine', sx + lb * .6, .10 * Math.sin(t * .75), sr); E('chest', cx + lb * .6, .10 * Math.sin(t * .75), 0); const at = ss(.6, .9, Math.sin(t * .9 + 1.2)); // mal zum Fisch, mal in die Runde
      E('neck', -lb * .5 - .12 * at, 0, .03); E('head', -lb * .4 - .20 * at + .05 * (1 - at), look0[0] * 1.5, .07 * Math.sin(t * 1.5));
      for (const q of ['R', 'L']) { const s = q === 'R' ? 1 : -1; armTo(q, V(s * half, y - s * tip * half * 2, z + .052), V(s * .8, -.75, .35), aim(q, [-s * .35, lerp(-.22, .10, ss(.2, .5, L)), -1], [-s * .18, 1, .05])); }
      gR = gL = lerp(.10, .30, ss(.2, .5, L)) - .16 * w; const c = ss(.06, .34, st); held = [.020 + L * .095, tip, Math.max(.001, c * (1 + .35 * Math.sin(PI * c)))]; browY = .008; grin = ss(.1, .4, st) * (1 - .35 * ss(1.8, 2.6, st)); smile = 1 + .45 * grin; ey *= lerp(1, .55, ss(.3, .6, st) * (1 - at));
    } else {
      swing('L'); if (rod || act) holdRod(...H); else swing('R');
      if (gk === 'hut') { mixArm('L', ge, () => armTo('L', V(-.215, .335 + .010 * Math.sin(gt * 7), -.165), V(-.9, -.1, -.25), aim('L', [.55, .72, .15], [.7, -.3, .6]))); gL = lerp(gL, .45, ge); }
      if (gk === 'strecken') { mixArm('L', ge, () => armTo('L', V(-.225, -.235, .10), V(-.9, .1, .6), aim('L', [.45, -.4, .6], [.8, 0, -.5]))); if (!rod) mixArm('R', ge, () => armTo('R', V(.225, -.235, .10), V(.9, .1, .6), aim('R', [-.45, -.4, .6], [-.8, 0, -.5]))); }
      if (gk === 'hueften') for (const q of ['L', 'R']) { const s = q === 'R' ? 1 : -1; mixArm(q, ge, () => armTo(q, V(s * .232, -.225, -.01), V(s * .95, .1, .35), aim(q, [-s * .55, -.55, -.6], [-s * .8, .1, .5]))); }
      if (pv.pt > .001) { mixArm('L', pv.pt, () => armTo('L', V(-.20, .075, -.385), V(-.7, -.6, .1), aim('L', [.10, .18, -1], [.25, -1, 0]))); gL = lerp(gL, .05, pv.pt); }
      if (act || pv.two > .001) {
        const g = rod || null, two = pv.two; if (g) g.crank.rotation.x = -crankA;
        const ck = pv.ck; crankA += dt * ck * (state === 'fight' ? lerp(10.5, 2.5, now.strain) : 9.5);
        if (g && two > .001) { g.knob.updateMatrix(); g.crank.updateMatrix(); const pa = V(0, .22 * Math.sin(TILT), -.22 * Math.cos(TILT)), pb = g.knob.position.clone().applyMatrix4(g.crank.matrix), tilt = H[3] - .52, hq = qx(H[3] - TILT + GT + .15, H[4] - .10, .25).slerp(qx(1.15 + tilt * .6, -.55 + (H[4] - .13), .35), ck);
          const pt = pa.lerp(pb, ck).applyQuaternion(hand.quaternion).add(hand.position); chestOf('handR', pt); pt.sub(V(.027, -.062, 0).applyQuaternion(hq)); mixArm('L', two, () => armTo('L', pt, POLE_L, hq)); gL = lerp(gL, .93, two); }
      }
    }
    grip('R', gR); grip('L', gL);
    if (rod) { const w = state === 'idle' ? clamp(wobE * -.9, -.10, .16) * mv : 0, bn = Math.round((pv.bn + w) * 90) / 90; if (bn || bent) rod.bend(bn, pv.bs); bent = bn; } // 0 nur einmal setzen: sonst gehört die Biegung dem Aufrufer

    /* Nachschwingen: Schal, Hut, Ohren, Schwanz, Tasche */
    const jolt = -bob * mv * Math.cos(2 * (ph - top)) * 60 * dt * lerp(1, 1.8, run); sec[1] += jolt; scarf[1] += jolt * .6;
    const s1 = soft(spring(sec, 0, 15, .22, dt), .35), s2 = soft(spring(secS, .10 * mv * Math.cos(ph), 12, .25, dt), .35), sf = soft(spring(scarf, -(.10 * mv + .38 * run) - (sit ? .16 : 0) - .02 * Math.sin(t * 1.3), 9, .32, dt), .8);
    E('scarf', sit ? Math.max(0, -sf) * -1 : -Math.min(.08, sf), 0, .05 * Math.sin(t * .9 + 1) + s2 * .4); E('hat', s1 * .13, 0, s2 * .12); const tw2 = Math.max(0, Math.sin(t * .83) - .93) * 9 * Math.sin(t * 30);
    E('earR', s1 * .7 - .05 * run, 0, s2 * .5 + .10 * tw2); E('earL', s1 * .7 - .05 * run, 0, s2 * .5); E('tail', -s1 * .8, .22 * Math.sin(ph) * mv + .12 * Math.sin(t * 5) * Math.max(0, Math.sin(t * .5)) * idle, 0); E('net', -.75 * Math.max(0, sx + cx) - .35 * Math.min(0, sx + cx) - (sit ? .10 : .03 * mv + .06 * run) - .16 * Math.abs(s1), 0, s2 * .18 - .4 * hr * mv); E('bag', s1 * .35 + .10 * mv * Math.cos(ph), 0, Math.min(0, s2 * .3 - .04 * mv));

    /* Überblenden aus der vorigen Haltung */
    if (lastY !== null && fade < 1 && Math.abs(lastY - group.position.y) > .12) snapP.y += lastY - group.position.y; lastY = group.position.y;
    const legs = i => { const n = bones[i].name; return n.startsWith('leg') || n.startsWith('shin') || n.startsWith('foot') || n.startsWith('toe'); }, mix = f => { const e = fade * fade * (3 - 2 * fade); bones.forEach((x, i) => { if (f(i)) { tq.copy(x.quaternion); x.quaternion.copy(snap[i]).slerp(tq, e); } }); return e; };
    if (fade < 1) { fade = Math.min(1, fade + dt / fadeT); const e = mix(i => !legs(i)); tv.copy(b.hips.position); b.hips.position.copy(snapP).lerp(tv, e); }
    if (held) { // Fisch sitzt immer genau zwischen den Händen
      const a = chestOf('handR', V(0, -.052, 0)), c = chestOf('handL', V(0, -.052, 0)); catchPoint.position.copy(a).add(c).multiplyScalar(.5); catchPoint.position.y += held[0]; catchPoint.position.z = Math.min(catchPoint.position.z, -.235); catchPoint.rotation.set(0, PI / 2, -held[1], 'ZYX'); catchPoint.scale.setScalar(held[2]); }
    if (!sit) solveLegs(); if (fade < 1 && fadeLegs) mix(legs);
    // Gesicht
    b.eyes.scale.y = ey; b.brows.position.y = rest.brows.y - rest.head.y + browY - (1 - ey) * .003; b.gape.scale.set(Math.max(.001, gape, grin * 1.55), Math.max(.001, gape, grin * .80), Math.max(.001, gape, grin)); const ms = gape > .2 ? .001 : smile; b.mouth.scale.set(ms, ms, 1);
    if (rod) rod.tip.getWorldPosition(rodTip.position), hand.worldToLocal(rodTip.position); else rodTip.position.set(0, .2, -1.8);
  }
  function dispose() { setRod(null); if (funken) { funken.dispose(); funken = null; } if (key) release(key); key = null; skel.dispose(); group.removeFromParent(); }
  setLook(cur); update(0, 0);
  return { group, setLook, setRod, play, update, dispose, hand, rodTip, catchPoint, feet, height: 1.75, get rod() { return rod; }, get look() { return { outfit: window.OUTFITS[cur.outfit].id, ...Object.fromEntries(TEILE.map(n => [n, cur[n]])), skin: cur.skin, hair: window.BODIES.hair[cur.hair].id, hairColor: cur.hairColor }; }, get state() { return state; }, get phase() { return cyc; }, get released() { return released; } };
};
})();
