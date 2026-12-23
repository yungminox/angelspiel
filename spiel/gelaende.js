/* gelaende.js - Boden mit gemalten Texturen. buildTerrain({THREE,map,C,seg}) -> Group */
window.buildTerrain=function({THREE,map:M,C:comic,seg:SEG=260}){
const {patch,grad,tex,S}=comic,HALF=110,world=new THREE.Group();
// Fahrstraße als kleine Textur (8 Punkte je Meter): R = Abstand zum Rand, G = Erde (>.5) oder Grasnarbe, B = Fahrspur
function roadMap(){
  const R=M.road,Q=8,all=[...R.lines.flat(),[R.stand.x,R.stand.z]],x0=Math.floor(Math.min(...all.map(p=>p[0]))-4),z0=Math.floor(Math.min(...all.map(p=>p[1]))-4);
  const w=(HALF-x0)*Q,h=(HALF-z0)*Q,h2=R.width/2,d=new Uint8Array(w*h*4),soil=new Float32Array(w*h).fill(-1),track=new Float32Array(w*h).fill(1),edge=new Float32Array(w*h).fill(2);
  const X=i=>x0+(i+.5)/Q,lim=(v,m)=>Math.max(0,Math.min(m,v));
  for(const L of R.lines){
    const near=new Float32Array(w*h).fill(9),r=h2+2;
    for(let s=1;s<L.length;s++){
      const a=L[s-1],b=L[s],dx=b[0]-a[0],dz=b[1]-a[1],q=dx*dx+dz*dz;
      const i1=lim(Math.ceil((Math.max(a[0],b[0])+r-x0)*Q),w),j1=lim(Math.ceil((Math.max(a[1],b[1])+r-z0)*Q),h);
      for(let j=lim(Math.floor((Math.min(a[1],b[1])-r-z0)*Q),h);j<j1;j++)for(let i=lim(Math.floor((Math.min(a[0],b[0])-r-x0)*Q),w);i<i1;i++){
        const px=X(i)-a[0],pz=z0+(j+.5)/Q-a[1],t=(px*dx+pz*dz)/q;if((s===1&&t<0)||(s===L.length-1&&t>1))continue;
        const u=lim(t,1),e=Math.hypot(px-dx*u,pz-dz*u),o=j*w+i;if(e<near[o])near[o]=e}
    }
    // hinter den Linienenden nichts malen, sonst entstehen dort runde Kappen
    for(const [a,b] of [[L[0],L[1]],[L[L.length-1],L[L.length-2]]])for(let j=lim(Math.floor((a[1]-4-z0)*Q),h);j<lim((a[1]+4-z0)*Q,h);j++)for(let i=lim(Math.floor((a[0]-4-x0)*Q),w);i<lim((a[0]+4-x0)*Q,w);i++)
      if((X(i)-a[0])*(b[0]-a[0])+(z0+(j+.5)/Q-a[1])*(b[1]-a[1])<0)near[j*w+i]=9;
    for(let o=0;o<near.length;o++){const e=near[o];if(e>8)continue;edge[o]=Math.min(edge[o],e-h2);track[o]=Math.min(track[o],Math.abs(e-.82));soil[o]=Math.max(soil[o],Math.min(e-.36,h2-e))}
  }
  for(let j=0,o=0;j<h;j++)for(let i=0;i<w;i++,o++){
    const e=R.padDist(X(i),z0+(j+.5)/Q)+.6;if(e<2){edge[o]=Math.min(edge[o],e);soil[o]=Math.max(soil[o],-e)}
    d[o*4]=lim((edge[o]+2)/4,1)*255;d[o*4+1]=lim((soil[o]+1)/2,1)*255;d[o*4+2]=lim(track[o],1)*255;d[o*4+3]=255}
  const t=new THREE.DataTexture(d,w,h);t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;
  return{tW:{value:t},rW:{value:new THREE.Vector4(x0,z0,w/Q,h/Q)}};
}
function terrain(){
  const strasse=M.road?roadMap():null,wegAbstand=(M.ohneStrasse||M).pathDist;
  const g=new THREE.PlaneGeometry(HALF*2,HALF*2,SEG,SEG).rotateX(-Math.PI/2),p=g.attributes.position,n=p.count;
  const wa=new Float32Array(n),pa=new Float32Array(n);
  for(let i=0;i<n;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,M.height(x,z));wa[i]=M.water(x,z);pa[i]=wegAbstand(x,z)}
  g.computeVertexNormals();
  g.setAttribute('aW',new THREE.BufferAttribute(wa,1));g.setAttribute('aP',new THREE.BufferAttribute(pa,1));
  const C=S.colors,mat=patch(new THREE.MeshToonMaterial({gradientMap:grad}),{key:strasse?'terrstr':'terr',
    uniforms:{...strasse,uOben:comic.welt.uOben,uUnten:comic.welt.uUnten,tG:{value:tex('grass')},tR:{value:tex('rock')},tP:{value:tex('path')},cI:{value:new THREE.Color(C.ink)},cS:{value:new THREE.Color(C.snow).multiply(new THREE.Color(S.shade===2?'#f0e6ea':'#d3e0f5'))}},
    vert:'attribute float aW,aP;varying vec3 wP,wN;varying float vW,vPa;',vertMain:'wP=position;wN=normal;vW=aW;vPa=aP;',
    frag:`${strasse?"uniform sampler2D tW;uniform vec4 rW;":""}uniform sampler2D tG,tR,tP;uniform vec3 cI,cS,uOben,uUnten;uniform float uNass;varying vec3 wP,wN;varying float vW,vPa;
      float ln(float v){float f=max(fwidth(v),1e-4);return (1.-smoothstep(f*.7,f*1.9,abs(v)))*(1.-smoothstep(.25,.7,f));}`,
    mapFrag:`
      vec3 N=normalize(wN);
      vec3 g1=texture2D(tG,wP.xz*.13).rgb,g2=texture2D(tG,wP.zx*.031+.37).rgb;
      vec3 cG=mix(g1,g2,.4);
      vec3 r1=mix(texture2D(tR,wP.xy*.085).rgb,texture2D(tR,wP.zy*.085).rgb,smoothstep(.4,.6,abs(N.x)/(abs(N.x)+abs(N.z)+.001)));
      vec3 cP=texture2D(tP,wP.xz*.22).rgb;
      float wob=sin(wP.x*.9+sin(wP.z*.7)*1.6)*.5+sin(wP.z*1.1+wP.x*.35)*.5;
      float eR=.74+wob*.035-N.y, eS=wP.y-43.-wob*2.5-(1.-N.y)*14., eP=1.15+wob*.28-vPa, eB=1.5+wob*.45-vW;
      vec3 col=cG; float ink=0.;
      float land=step(0.,vW),weg=step(0.,max(eP,eB));
      col=mix(col,cP,step(0.,max(eP,eB))); ink=max(ink,ln(max(eP,eB))*.55*land);
      ${strasse?`
      vec2 wu=(wP.xz-rW.xy)/rW.zw;vec3 wT=texture2D(tW,wu).rgb;
      if(min(wu.x,wu.y)>0.&&max(wu.x,wu.y)<1.){
        float w2=sin(wP.x*2.3+sin(wP.z*1.9)*1.4)*.5+sin(wP.z*2.9-wP.x*1.1)*.5;
        float eW=2.-wT.r*4.+wob*.16+w2*.07,eN=wT.g*2.-1.+wob*.05+w2*.07;
        vec3 cW=cP*mix(vec3(.84,.8,.78),vec3(1.04),smoothstep(.1,.5,wT.b));
        cW=mix(mix(cG,cP,.12),cW,step(0.,eN));
        float an=step(0.,eW);weg=max(weg,an*step(0.,eN));col=mix(col,cW,an);ink=max(ink*(1.-an),max(ln(eW)*.55,ln(eN)*.3*an));
        eR=mix(eR,min(eR,-.1),an);
      }`:''}
      col=mix(col,r1,step(0.,eR)); ink=mix(ink,ln(eR),step(-.03,eR));
      col=mix(col,cS,step(0.,eS)); ink=max(ink*step(eS,.0),ln(eS));
      if(uNass>.002){ // nasse Erde ist dunkler, in flachen Mulden der Wege steht Wasser
        float pf=sin(wP.x*.83+sin(wP.z*.61)*2.1)*sin(wP.z*.97+sin(wP.x*.47)*1.7)+wob*.22+(cP.g-.5)*.5,ps=mix(.98,.5,uNass),pk=weg*step(0.,vW-.4)*step(.985,N.y)*step(eR,0.);
        col*=mix(vec3(1.),mix(vec3(.74,.77,.82),vec3(.6,.6,.64),weg),uNass);
        col=mix(col,mix(uUnten,uOben,.55)*.62,smoothstep(ps,ps+.04,pf)*pk*.7*uNass);ink=max(ink,smoothstep(.05,.0,abs(pf-ps-.02))*pk*uNass*.5);
      }
      diffuseColor.rgb=mix(col,cI,ink*${S.shade===2?'.4':'.85'});`});
  const m=new THREE.Mesh(g,mat);m.receiveShadow=true;m.castShadow=true;world.add(m);
  // Sockel, damit die Map wie ein Diorama wirkt
  const pos=[],W=SEG+1,at=(ix,iz)=>[p.getX(iz*W+ix),p.getY(iz*W+ix),p.getZ(iz*W+ix)];
  const wall=(a,b)=>{const A=[a[0],-9,a[2]],B=[b[0],-9,b[2]];pos.push(...a,...A,...b,...b,...A,...B)};
  for(let i=0;i<SEG;i++){wall(at(i,SEG),at(i+1,SEG));wall(at(i+1,0),at(i,0));wall(at(SEG,i+1),at(SEG,i));wall(at(0,i),at(0,i+1))}
  const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));sg.computeVertexNormals();
  world.add(new THREE.Mesh(sg,new THREE.MeshToonMaterial({color:C.trunk,gradientMap:grad,side:THREE.DoubleSide})));
}


terrain();return world;
};
