/* bauten.js - Stege und Brücken (Hütte: huette.js). buildHuts({THREE,map,C}) -> {group,decks}
 * decks: begehbare Flächen {x,z,s,c,len,w,y(t)} */
window.buildHuts=function({THREE,map:M,C:comic}){
const {prep,merge,mat4,toon,outline,tex,S}=comic,world=new THREE.Group(),decks=[];
function kit(){
  const parts={wood:[],roof:[],stone:[],plain:[]};
  const uvBox=(g,dx,dy,dz)=>{const p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv,D=[dx,dy,dz],P=[p,p,p];
    for(let i=0;i<p.count;i++){const a=[n.getX(i),n.getY(i),n.getZ(i)].map(Math.abs),k=a.indexOf(Math.max(...a)),ax=[0,1,2].filter(q=>q!==k).sort((q,r)=>D[r]-D[q]),c=[p.getX(i),p.getY(i),p.getZ(i)];u.setXY(i,c[ax[0]]*.33,c[ax[1]]*.33)}};
  return{parts,
    box(k,dx,dy,dz,m,c='#ffffff',flip=false){let g=new THREE.BoxGeometry(dx,dy,dz);uvBox(g,dx,dy,dz);if(flip){const u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setY(i,-u.getY(i))}parts[k].push(prep(g,c,m))},
    log(k,r,len,m,c='#ffffff',seg=7){const g=new THREE.CylinderGeometry(r,r,len,seg),u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getY(i)*len*.33,u.getX(i)*r*2);parts[k].push(prep(g,c,m))},
    geo(k,g,m,c='#ffffff'){parts[k].push(prep(g,c,m))},
    build(x,y,z,rot){const G=new THREE.Group();G.position.set(x,y,z);G.rotation.y=rot;
      for(const k in parts)if(parts[k].length){const g=merge(parts[k]),m=new THREE.Mesh(g,toon(k==='plain'?{}:{map:tex(k)},{nass:.55}));m.castShadow=m.receiveShadow=true;G.add(m,new THREE.Mesh(g,outline(.045)))}
      world.add(G);return G}};
}
function deck(x,z,rot,len,w,y){decks.push({x,z,s:Math.sin(rot),c:Math.cos(rot),len,w,y})}
function builds(){
  const C=S.colors;
  for(const p of M.piers){
    const k=kit(),y=M.level(p.x,p.z)+.75;
    for(let i=0;i*.42<p.len;i++)k.box('wood',2.1+Math.sin(i*7)*.08,.13,.36,mat4(0,0,i*.42+.2,0,Math.sin(i*3)*.02,0));
    for(const s of[-1,1]){k.box('wood',.14,.18,p.len,mat4(s*.75,-.16,p.len/2));for(let z=.6;z<=p.len;z+=(p.len-1)/2)k.log('wood',.13,3.6,mat4(s*1.08,-1.05,z))}
    k.box('wood',.7,.5,.5,mat4(-.6,.32,p.len-1.4));k.geo('plain',new THREE.CylinderGeometry(.24,.2,.42,9),mat4(.6,.28,p.len-1.1),C.flower[1]);
    // Ruderboot
    const bg=new THREE.SphereGeometry(1,12,6,0,Math.PI*2,Math.PI/2,Math.PI/2);k.geo('wood',bg,mat4(2.5,-.25,p.len*.62,0,0,0,.85,.65,2));k.geo('plain',new THREE.CylinderGeometry(.8,.8,.06,14),mat4(2.5,-.33,p.len*.62,0,0,0,1,1,2.3),C.trunk);
    k.box('wood',1.55,.09,.35,mat4(2.5,-.2,p.len*.62));
    k.build(p.x,y,p.z,p.rot);deck(p.x,p.z,p.rot,p.len,2.2,()=>y);
  }
  for(const p of M.bridges){
    const k=kit(),L=p.len,s=Math.sin(p.rot),c=Math.cos(p.rot),ya=M.height(p.x-s*L/2,p.z-c*L/2),yb=M.height(p.x+s*L/2,p.z+c*L/2);
    const f=t=>ya+(yb-ya)*t+Math.sin(t*Math.PI)*1.15+.12,n=Math.round(L/.45);
    for(let i=0;i<n;i++){const t=(i+.5)/n,a=-Math.atan2(f(t+.01)-f(t-.01),.02*L);k.box('wood',2.4,.14,.4,mat4(0,f(t),(t-.5)*L,a,0,0))}
    for(const q of[-1,1])for(let i=0;i<=5;i++){const t=i/5;k.log('wood',.1,1.3,mat4(q*1.15,f(t)+.5,(t-.5)*L));if(i<5){const u=t+.2,dy=f(u)-f(t);k.box('wood',.1,.1,Math.hypot(L/5,dy),mat4(q*1.15,(f(t)+f(u))/2+1.05,((t+u)/2-.5)*L,-Math.atan2(dy,L/5),0,0))}}
    k.build(p.x,0,p.z,p.rot);deck(p.x-s*L/2,p.z-c*L/2,p.rot,L,2.4,f);
  }
}

// Laternen und Wegweiser an der Fahrstraße; ihre Kollision steht in foliage.js
function roadside(){
  for(const [x,z,art] of M.road.posts){
    const k=kit(),p=M.road.parking,dunkel=S.colors.trunk;
    k.log('wood',.09,3,mat4(0,1.1,0),dunkel);
    if(art==='laterne'){
      k.box('wood',.1,.1,.85,mat4(0,2.45,.32));k.box('wood',.07,.07,.55,mat4(0,2.2,.2,-.8,0,0));
      k.geo('plain',new THREE.CylinderGeometry(.02,.02,.16,5),mat4(0,2.33,.66),'#4a4340');
      k.geo('plain',new THREE.CylinderGeometry(.05,.17,.12,6),mat4(0,2.22,.66),'#4a4340');k.geo('plain',new THREE.CylinderGeometry(.15,.13,.04,6),mat4(0,1.9,.66),'#4a4340');
      const G=k.build(x,M.height(x,z),z,Math.atan2(p.x-x,p.z-z)),l=new THREE.Mesh(new THREE.CylinderGeometry(.12,.1,.26,6),new THREE.MeshBasicMaterial({color:'#ffd98a'}));l.position.set(0,2.04,.66);G.add(l);G.updateMatrixWorld(true);const o=l.getWorldPosition(new THREE.Vector3());
      comic.welt.lampen.push({ort:v=>!!v.copy(o),farbe:'#ffb45e',staerke:9,weite:13,schein:1.15});
    }else{
      // Brett mit Spitze nach links zur Hütte, Vorderseite zur Zufahrt
      const s=new THREE.Shape([[.45,.17],[-.5,.17],[-.74,0],[-.5,-.17],[.45,-.17]].map(q=>new THREE.Vector2(...q)));
      k.geo('wood',new THREE.ExtrudeGeometry(s,{depth:.07,bevelEnabled:false}),mat4(0,2.05,.08),'#f4e6d4');
      k.geo('plain',new THREE.ConeGeometry(.16,.18,6),mat4(0,2.68,0),S.colors.flower[1]);
      k.build(x,M.height(x,z),z,-.2);
    }
  }
}

if(M.road)roadside();
builds();return {group:world,decks};
};
