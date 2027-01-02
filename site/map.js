'use strict';
const $=i=>document.getElementById(i), cv=$('map'), ctx=cv.getContext('2d');
const RAMP=['#fffbd9','#f8e6d4','#edcfd0','#dcb0ca','#bb88bd','#8d56a3'], NONE='#d9d8d3', LAND='#f3f1e8', WATER='#cfdde3', EDGE='#1a1a1a', LINE='#555', FONT='"Open Sans","Segoe UI",system-ui,sans-serif';
const M={}; for(const [g,l] of MEASURES) for(const a of l) M[a[0]]={k:a[0],name:a[1],unit:a[2],f:a[3],src:a[4],group:g};
const CRIME=new Set(['violent','property']);
const START={x:-93.2,y:44.965,z:11}, USA={x:-96.5,y:38.6,z:4.3};
const Zc=5.3, Zt=8.3;                       // zoom where counties, then neighborhoods, take over
let meta,US,NB,WA,RD,cur='violent',view={cx:0,cy:0,z:4},W=0,H=0,dpr=1,hover=null,dirty=false;
let sel=null,cmp=null,folded=false;           // the place in the details card; the two or three being compared; the card is put away
const ST=new Map(), busy=new Map(), failed=new Set();
let places=[],saveRow=null;                 // account.js fills these in once someone can sign in

/* ---------- numbers ---------- */
const nf=(v,d=0)=>v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
function fmt(k,v,short){
  if(v==null)return '–';
  const f=M[k].f;
  if(f==='p')return nf(v,short&&!(v%1)?0:1)+'%';
  if(f==='d'){const cap={income:250001,rent:3501,home:2000001}[k];return '$'+(v>=cap?nf(cap-1)+'+':nf(v));}
  if(f==='n')return nf(v);
  return short?nf(v,v%1?1:0):f==='k'&&v>0&&v<1?nf(v,2):nf(v,1);
}
const per={p:'',d:'',k:' per 1,000 people',h:' per 100,000 people a year',y:' years old',n:' people per square mile'};
const cls=(b,v)=>{if(v==null)return -1;let i=0;while(i<b.length&&v>=b[i])i++;return b.length?Math.round(i*(RAMP.length-1)/b.length):0;};
function level(){return view.z<Zc?'st':view.z<Zt?(CRIME.has(cur)?'st':'co'):(CRIME.has(cur)?'mu':'tr');}
const breaks=(l,k=cur)=>meta.b[l][k]||meta.b.tr[k]||[];
function pctile(l,k,v){const q=meta.q[l]&&meta.q[l][k];if(!q||v==null)return null;let lo=0,hi=0;for(const x of q){if(x<v)lo++;if(x<=v)hi++;}return Math.max(0,Math.min(99,Math.round((lo+hi)/2/q.length*100)));}

/* ---------- map math: web mercator, world is 256 units wide ---------- */
const PX=lon=>((lon>100?lon-360:lon)+180)/360*256;
const PY=lat=>{const s=Math.sin(lat*Math.PI/180);return (0.5-Math.log((1+s)/(1-s))/(4*Math.PI))*256;};
const LAT=y=>Math.atan(Math.sinh(Math.PI*(1-2*y/256)))*180/Math.PI;
const S=()=>2**view.z;
const sx=x=>(x-view.cx)*S()+W/2, sy=y=>(y-view.cy)*S()+H/2;
const ux=p=>(p-W/2)/S()+view.cx, uy=p=>(p-H/2)/S()+view.cy;

/* ---------- shapes ---------- */
function decode(t){
  const {scale:[a,b],translate:[c,d]}=t.transform;
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  const raw=t.arcs.map(r=>{let x=0,y=0;const o=new Float64Array(r.length*2);for(let i=0;i<r.length;i++){x+=r[i][0];y+=r[i][1];const X=PX(x*a+c),Y=PY(y*b+d);o[2*i]=X;o[2*i+1]=Y;if(X<x0)x0=X;if(X>x1)x1=X;if(Y<y0)y0=Y;if(Y>y1)y1=Y;}return o;});
  const arcs=raw.map(o=>{const f=new Float32Array(o.length);for(let i=0;i<o.length;i+=2){f[i]=o[i]-x0;f[i+1]=o[i+1]-y0;}return f;});
  return {ox:x0,oy:y0,bb:[x0,y0,x1,y1],arcs};
}
const ringsOf=g=>g.type==='Polygon'?g.arcs:g.type==='MultiPolygon'?g.arcs.flat():[];
function shapes(G,obj){                                   // list of shapes, each with rings and a box
  return obj.geometries.map(g=>{const r=ringsOf(g);let a=1e9,b=1e9,c=-1e9,d=-1e9;
    for(const q of r)for(const i of q){const p=G.arcs[i<0?~i:i];for(let j=0;j<p.length;j+=2){if(p[j]<a)a=p[j];if(p[j]>c)c=p[j];if(p[j+1]<b)b=p[j+1];if(p[j+1]>d)d=p[j+1];}}
    return {r,bb:[a,b,c,d]};});
}
function trace(P,G,rings){
  for(const q of rings){let first=true;
    for(const i of q){const p=G.arcs[i<0?~i:i],n=p.length;
      if(i>=0)for(let j=first?0:2;j<n;j+=2){first?P.moveTo(p[j],p[j+1]):P.lineTo(p[j],p[j+1]);first=false;}
      else for(let j=first?n-2:n-4;j>=0;j-=2){first?P.moveTo(p[j],p[j+1]):P.lineTo(p[j],p[j+1]);first=false;}}
    P.closePath();}
}
function inside(G,s,x,y){
  if(x<s.bb[0]||x>s.bb[2]||y<s.bb[1]||y>s.bb[3])return false;let c=false;
  for(const q of s.r){let px,py,h=false;const fx=[];
    const step=(X,Y)=>{if(h&&((Y>y)!==(py>y))&&x<(px-X)*(y-Y)/(py-Y)+X)c=!c;px=X;py=Y;h=true;};
    for(const i of q){const p=G.arcs[i<0?~i:i];if(i>=0)for(let j=0;j<p.length;j+=2)step(p[j],p[j+1]);else for(let j=p.length-2;j>=0;j-=2)step(p[j],p[j+1]);}}
  return c;
}
const grow=(a,b)=>{if(b[0]<a[0])a[0]=b[0];if(b[1]<a[1])a[1]=b[1];if(b[2]>a[2])a[2]=b[2];if(b[3]>a[3])a[3]=b[3];};
function fills(G,sh,colorOf,cell){                       // paths grouped by place and color so only what is on screen is drawn
  const m=new Map();
  sh.forEach((s,i)=>{if(!s.r.length)return;const c=colorOf(i);if(c==null)return;
    const key=(((s.bb[0]+s.bb[2])/2/cell)|0)+','+(((s.bb[1]+s.bb[3])/2/cell)|0);let t=m.get(key);if(!t)m.set(key,t={bb:[1e9,1e9,-1e9,-1e9],p:{}});
    grow(t.bb,s.bb);trace(t.p[c]||(t.p[c]=new Path2D()),G,s.r);});
  return [...m.values()];
}
function lines(G,ids,cell){
  const m=new Map();
  for(const i of ids){const p=G.arcs[i],key=((p[0]/cell)|0)+','+((p[1]/cell)|0);let t=m.get(key);if(!t)m.set(key,t={bb:[1e9,1e9,-1e9,-1e9],p:new Path2D()});
    for(let j=0;j<p.length;j+=2){j?t.p.lineTo(p[j],p[j+1]):t.p.moveTo(p[j],p[j+1]);grow(t.bb,[p[j],p[j+1],p[j],p[j+1]]);}}
  return [...m.values()];
}
const arcIds=sh=>{const s=new Set();for(const q of sh)for(const r of q.r)for(const i of r)s.add(i<0?~i:i);return s;};

/* ---------- loading ---------- */
async function getJ(n){const r=await fetch('data/'+n+'.json');if(!r.ok)throw Error(r.status);return r.json();}
function status(){
  const b=[...busy.values()],el=$('load');
  if(b.length){el.hidden=false;el.textContent='Loading '+(b.length>2?b.length+' states':b.join(' and '))+'…';}
  else if(failed.size){el.hidden=false;el.textContent='Part of the map did not load.';const r=document.createElement('button');r.textContent='Try again';r.onclick=()=>{failed.clear();status();redraw();};el.append(r);}
  else el.hidden=true;
}
async function needState(i){
  const id=US.s.id[i];if(ST.has(id)||busy.has(id)||failed.has(id))return;busy.set(id,US.s.n[i]);status();
  try{
    const d=await getJ(id),G=decode(d.topo),T=shapes(G,d.topo.objects.t),Mu=d.topo.objects.m?shapes(G,d.topo.objects.m):[];
    const own=new Map(),cty=new Set(),uses=new Map();
    T.forEach((s,k)=>{const c=d.t.id[k].slice(0,3);for(const r of s.r)for(const a of r){const j=a<0?~a:a;uses.set(j,(uses.get(j)||0)+1);if(!own.has(j))own.set(j,c);else if(own.get(j)!==c)cty.add(j);}});
    const o={id,i,G,t:d.t,m:d.m,T,Mu,land:fills(G,T,()=>0,1e6),ls:null,lt:lines(G,own.keys(),.35),lm:lines(G,arcIds(Mu),.35),lc:lines(G,cty,.7)};
    o.ls=lines(G,[...uses].filter(u=>u[1]===1).map(u=>u[0]),.7);
    o.m.X=o.m.x.map(PX);o.m.Y=o.m.y.map(PY);
    paint(o);ST.set(id,o);
  }catch(e){console.error(e);failed.add(id);}
  busy.delete(id);status();redraw();if(pendingPick)tryPick();
}
function paint(o){                                       // color one state for the current measure
  const cr=CRIME.has(cur),b=breaks(cr?'mu':'tr');
  const v=o.t.v[cur]||[],mv=o.m.v[cur]||[];
  o.ft=cr?null:fills(o.G,o.T,i=>cls(b,v[i]),.35);
  o.fm=cr?fills(o.G,o.Mu,i=>mv[i]==null?(o.m.k[i]==='CDP'?null:-1):cls(b,mv[i]),.35):null;
  o.key=cur;
}
function nbRate(r){if(r.pop<500)return null;const c=r.c['2025'];return Math.round(1000*(cur==='property'?c[3]:c[0]+c[1]+c[2])/r.pop*100)/100;}
const nbVal=(r,k)=>{if(r.pop<500)return null;const c=r.c['2025'];return Math.round(1000*(k==='property'?c[3]:c[0]+c[1]+c[2])/r.pop*100)/100;};
function paintUS(){
  US.fs=fills(US.G,US.S,i=>cls(breaks('st'),(US.s.v[cur]||[])[i]),1e6);
  US.fc=CRIME.has(cur)?null:fills(US.G,US.C,i=>cls(breaks('co'),(US.c.v[cur]||[])[i]),6);
  if(NB)NB.f=CRIME.has(cur)?fills(NB.G,NB.N,i=>cls(breaks('mu'),nbRate(NB.r[i])),1e6):null;
}
function setMeasure(k){
  cur=k;paintUS();for(const o of ST.values())o.key=null;
  for(const l of document.querySelectorAll('#list label'))l.classList.toggle('on',l.htmlFor==='m-'+k),l.firstChild.checked=l.htmlFor==='m-'+k;
  hover=null;$('tip').hidden=true;legend();if(sel)card();redraw();
}

/* ---------- drawing ---------- */
function redraw(){if(!dirty){dirty=true;requestAnimationFrame(draw);}}
function on(G,bb,pad=0){const s=S();return sx(bb[0]+G.ox)<W+pad&&sx(bb[2]+G.ox)>-pad&&sy(bb[1]+G.oy)<H+pad&&sy(bb[3]+G.oy)>-pad;}
function into(G){const s=S()*dpr;ctx.setTransform(s,0,0,s,sx(G.ox)*dpr,sy(G.oy)*dpr);}
function fillAll(G,list,seam){const s=S();into(G);for(const t of list)if(on(G,t.bb))for(const c in t.p){ctx.fillStyle=c<0?NONE:RAMP[c];ctx.fill(t.p[c],'evenodd');if(seam){ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=seam/s;ctx.stroke(t.p[c]);}}}
function strokeAll(G,list,w,c){into(G);ctx.lineWidth=w/S();ctx.strokeStyle=c;for(const t of list)if(on(G,t.bb,4))ctx.stroke(t.p);}
function visibleStates(){const r=[];US.S.forEach((s,i)=>{if(on(US.G,s.bb))r.push(i);});return r;}
function outline(h,w1,w2){if(!h||!h.s)return;const P=new Path2D();trace(P,h.G,h.s.r);into(h.G);ctx.lineJoin='round';ctx.lineWidth=w1/S();ctx.strokeStyle='#fff';ctx.stroke(P);ctx.lineWidth=w2/S();ctx.strokeStyle=EDGE;ctx.stroke(P);}
let dots=[];
function draw(){
  dirty=false;if(!US)return;const z=view.z,lv=level(),near=z>=Zt;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle=WATER;ctx.fillRect(0,0,W,H);ctx.lineJoin='round';
  const vis=visibleStates(),ready=[];
  if(near)for(const i of vis){needState(i);const o=ST.get(US.s.id[i]);if(o){if(o.key!==cur)paint(o);ready.push(o);}}
  if(lv==='st'){fillAll(US.G,US.fs);}
  else if(lv==='co'){fillAll(US.G,US.fc,.5);}
  else{
    into(US.G);ctx.fillStyle=LAND;for(const i of vis)if(!ST.has(US.s.id[i]))ctx.fill(US.land[i],'evenodd');
    if(lv==='mu')for(const o of ready){into(o.G);ctx.fillStyle=LAND;for(const t of o.land)ctx.fill(t.p[0],'evenodd');}
    if(lv==='tr'&&ready.length<vis.length&&US.fc)fillAll(US.G,US.fc,.5);
    for(const o of ready)fillAll(o.G,lv==='tr'?o.ft:o.fm,.5);
    if(lv==='mu'&&NB)fillAll(NB.G,NB.f,.5);
  }
  if(near&&WA){into(WA.G);ctx.fillStyle='#bcd3dfd0';for(const t of WA.f)if(on(WA.G,t.bb))for(const c in t.p)ctx.fill(t.p[c],'evenodd');}
  if(near&&lv==='tr'&&z>8.9)for(const o of ready)strokeAll(o.G,o.lt,z>11?1:.6,z>10?'#6b56785c':'#6b567838');
  if(RD&&z>6.2)strokeAll(RD.G,RD.l,z>10?2.2:z>8?1.4:.8,'#a9a3bcb0');
  if(near){
    for(const o of ready)strokeAll(o.G,o.lc,1.2,'#8b8794');
    if(z>9)for(const o of ready)strokeAll(o.G,o.lm,z>10.4?.9:.6,LINE);
    if(NB&&z>9.8){strokeAll(NB.G,NB.l,lv==='mu'?1:.0001,'#57406a80');if(lv==='mu'&&z>10)strokeAll(NB.G,NB.edge,.9,LINE);}
  }else if(z>=Zc)strokeAll(US.G,US.lc,.6,'#77718270');
  if(near)for(const o of ready)strokeAll(o.G,o.ls,1.8,'#6b6577');else strokeAll(US.G,US.ls,1.1,'#6b6577c0');
  outline(hover,4.5,2.4);for(const p of cmp||(sel?[sel]:[]))outline(p.shape,7,4.4);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  dots=[];if(near&&z>9)cityDots(ready,lv);
  labels(ready,near);scale();
  if(cmp)cmp.forEach((p,i)=>mark(sx(p.X),sy(p.Y),i));
  if(cv.matches(':focus-visible'))aim();
}
function mark(x,y,i){ctx.beginPath();ctx.arc(x,y,11,0,7);ctx.fillStyle=INK[i];ctx.fill();ctx.lineWidth=2;ctx.strokeStyle=EDGE;ctx.stroke();ctx.fillStyle='#111';ctx.font='700 13px '+FONT;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(i+1,x,y+.5);}
function aim(){                                         // from the keyboard: what Enter would open
  const x=mid(),y=H/2;for(const [w,c] of [[5,'#fff'],[2,'#1f6feb']]){ctx.beginPath();ctx.arc(x,y,9,0,7);for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){ctx.moveTo(x+a*13,y+b*13);ctx.lineTo(x+a*5,y+b*5);}ctx.lineWidth=w;ctx.strokeStyle=c;ctx.stroke();}
}
function cityDots(ready,lv){
  const z=view.z,min=z>11.3?150:z>10.3?1000:z>9.6?4000:12000,b=breaks(CRIME.has(cur)?'mu':'tr');
  for(const o of ready){const v=o.m.v[cur];if(!v)continue;
    for(let i=0;i<o.m.n.length;i++){const p=o.m.pop[i];if(p<min||v[i]==null)continue;const x=sx(o.m.X[i]),y=sy(o.m.Y[i]);if(x<-20||y<-20||x>W+20||y>H+20)continue;
      dots.push({o,i,x,y,r:p>2e5?13:p>5e4?9:6.5,c:RAMP[cls(b,v[i])],p});}}
  dots.sort((a,b)=>b.p-a.p);const keep=[];for(const d of dots)if(!keep.some(k=>(k.x-d.x)**2+(k.y-d.y)**2<(k.r+d.r+5)**2))keep.push(d);dots=keep;
  for(const d of dots){ctx.beginPath();ctx.arc(d.x,d.y,d.r,0,7);ctx.fillStyle=d.c;ctx.fill();ctx.lineWidth=2.6;ctx.strokeStyle='#fffefacc';ctx.stroke();ctx.lineWidth=1;ctx.strokeStyle='#3b2f45aa';ctx.stroke();}
}
function write(t,x,y,color){                             // a name on a thin, soft light border. The darkest color on the map is kept light enough for dark letters
  ctx.textBaseline='middle';ctx.textAlign='center';ctx.lineJoin='round';ctx.strokeStyle='#fffdf5';
  for(const [w,a] of [[3.6,.45],[2.2,.5]]){ctx.lineWidth=w;ctx.globalAlpha=a;ctx.strokeText(t,x,y);}
  ctx.globalAlpha=1;ctx.fillStyle=color;ctx.fillText(t,x,y);
}
function labels(ready,near){
  const z=view.z,box=[];for(const d of dots)box.push([d.x-d.r,d.y-d.r,d.x+d.r,d.y+d.r]);
  const ui=[];for(const id of ['legend','info','panel','bar','tools','infotab']){const e=$(id);if(e.hidden||e.classList.contains('off'))continue;const r=e.getBoundingClientRect();if(r.width)ui.push([r.left-4,r.top-4,r.right+4,r.bottom+4]);}
  const hitB=(a,l)=>l.some(b=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1]);
  function put(t,x,y,size,o={}){
    if(x<-60||y<-20||x>W+60||y>H+20)return false;
    ctx.font=(o.i?'italic ':'')+(o.w||400)+' '+size+'px '+FONT;if('letterSpacing' in ctx)ctx.letterSpacing=(o.ls||0)+'px';
    const ls=o.wrap&&t.length>12&&/[ -]/.test(t)?split(t):[t],w=Math.max(...ls.map(q=>ctx.measureText(q).width)),h=ls.length*size*1.12;
    let pos=[[x,y]];if(o.alt)pos=pos.concat(o.alt);if(o.dot)pos=[[x,y-o.dot-h/2-3],[x,y+o.dot+h/2+4]];
    for(const [X,Y] of pos){const a=[X-w/2-3,Y-h/2-1,X+w/2+3,Y+h/2+1];if(hitB(a,box)||hitB(a,ui))continue;box.push(a);
            ls.forEach((q,k)=>write(q,X,Y+(k-(ls.length-1)/2)*size*1.12,o.c||'#1c1924'));
      if('letterSpacing' in ctx)ctx.letterSpacing='0px';return true;}
    return false;
  }
  const split=t=>{const m=t.length/2;let b=-1,bd=99;for(let i=0;i<t.length;i++)if(t[i]===' '||t[i]==='-'){const d=Math.abs(i-m);if(d<bd){bd=d;b=i;}}return t[b]==='-'?[t.slice(0,b+1),t.slice(b+1)]:[t.slice(0,b),t.slice(b+1)];};
  if(z<Zc+.4)US.s.n.forEach((n,i)=>{const s=US.S[i].bb,w=(s[2]-s[0])*S();put(w>62?n:US.s.ab[i],sx(US.s.X[i]),sy(US.s.Y[i]),z<3.6?10:12,{w:500,wrap:true});});
  const dmap=new Map(dots.map(d=>[d.o.id+d.i,d.r]));
  const city=q=>put(q[1],q[2],q[3],q[0]>2e5?20:q[0]>6e4?15:13,{w:q[0]>2e5||q[0]<6e4?500:400,ls:q[0]>2e5?.8:.3,dot:q[4],wrap:q[0]<2e5});  if(!near){if(z>5)for(const c of US.top){if(z<6&&c[4]<4e5)continue;if(z<7&&c[4]<1.8e5)continue;put(c[0],sx(c[5]),sy(c[6]),12.5,{w:500});}}
  else{
    const min=z>12?0:z>11?700:z>10.3?2500:z>9.5?9000:3e4,L=[];
    for(const o of ready)for(let i=0;i<o.m.n.length;i++){const p=o.m.pop[i];if(p<min)continue;const x=sx(o.m.X[i]),y=sy(o.m.Y[i]);if(x>-60&&x<W+60&&y>-20&&y<H+20)L.push([p,o.m.n[i],x,y,dmap.get(o.id+i)||0]);}
    L.sort((a,b)=>b[0]-a[0]);
    const bigN=L.filter(q=>q[0]>2e5).length;L.slice(0,bigN).forEach(city);if(z>8.8)for(const p of places)if(p.kind==='t'||p.kind==='m')pin([p.name,p.lng,p.lat],box);L.slice(bigN,170).forEach(city);
  }
  if(NB&&z>11.4){                          // small names: bolder
    const size=z>12.6?13:11.5,o={w:600,wrap:true},blocked=[];
    NB.r.forEach((r,i)=>{if(!put(r.n,sx(r.X),sy(r.Y),size,o))blocked.push([r,NB.N[i]]);});
    for(const [r,s] of blocked){           // would touch another name: try higher or lower, but only inside its own area
      const x=sx(r.X),y=sy(r.Y),h=size*(/[ -]/.test(r.n)&&r.n.length>12?1.2:.7),top=sy(s.bb[1]+NB.G.oy)+h,end=sy(s.bb[3]+NB.G.oy)-h;
      put(r.n,x,y,size,{...o,alt:[12,-12,20,-20,28,-28].map(d=>y+d).filter(q=>q>top&&q<end&&inside(NB.G,s,r.X-NB.G.ox,uy(q)-NB.G.oy)).map(q=>[x,q])});
    }
  }
  if(WA&&z>9.6)for(const l of WA.l){if(l[3]<(z>11.5?1.2e6:z>10.5?4e6:1e7))continue;put(l[0].replace(/\bLk\b/,'Lake').replace(/\bRiv\b/,'River'),sx(l[4]),sy(l[5]),12,{i:1,c:'#2b566e',wrap:true});}
  if(z>=6.3&&z<10.6)US.c.n.forEach((n,i)=>{const s=US.C[i].bb;if((s[2]-s[0])*S()<(near?150:58))return;put(n.replace(/ (County|Parish|Borough|Census Area|Planning Region|Municipality)$/,'').toUpperCase(),sx(US.c.X[i]),sy(US.c.Y[i]),near?11.5:10,{c:'#453f50',ls:1.2});});
  function pin(s,box){const x=sx(PX(s[1])),y=sy(PY(s[2]));if(x<-20||y<-20||x>W+20||y>H+20)return;
    ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x-3,y-7,x-8,y-9,x-8,y-15);ctx.arc(x,y-15,8,Math.PI,0);ctx.bezierCurveTo(x+8,y-9,x+3,y-7,x,y);ctx.closePath();ctx.fillStyle='#1c6a4e';ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle='#fff';ctx.stroke();ctx.beginPath();ctx.arc(x,y-15,2.8,0,7);ctx.fillStyle='#fff';ctx.fill();
    box.push([x-9,y-24,x+9,y]);if(z>10.2){ctx.font='700 12.5px '+FONT;const w=ctx.measureText(s[0]).width/2+13;put(s[0],x,y-33,12.5,{w:700,c:'#0a3325',alt:[[x+w,y-15],[x-w,y-15],[x,y+10]]});}}
}
function scale(){
  const mpp=Math.cos(LAT(view.cy)*Math.PI/180)*24901.46/(256*S()),max=140*mpp;let n=[500,200,100,50,20,10,5,2,1,.5,.2,.1].find(q=>q<=max)||.1;
  const e=$('scale');e.style.width=Math.round(n/mpp)+'px';e.firstChild.textContent=n+' mi';
}
const fit=()=>{const e=$('legend'),n=e.querySelector('.n');e.classList.add('three');if(n&&n.offsetWidth>e.clientWidth-24)e.classList.remove('three');};   // three columns in the list panel, where they fit
function legend(){
  const lv=level(),b=breaks(lv),m=M[cur],el=$('legend');el.textContent='';
  const add=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;el.append(e);return e;};
  add('b','',m.name);add('div','u',m.unit);
  const row=(c,t,d)=>{const r=add('div','row');const i=document.createElement('i');i.style.background=c;if(d)i.className='dot';r.append(i,document.createTextNode(t));};
  const n=b.length,say=v=>m.f==='d'&&v>=1e4?'$'+(v<1e6?nf(v/1000,v%1000?1:0)+'K':nf(v/1e6,v%1e6?1:0)+'M'):fmt(cur,v,1);for(let i=n;i>=0;i--)row(RAMP[n?Math.round(i*(RAMP.length-1)/n):0],i===n?say(b[n-1])+' or more':i===0?'Under '+say(b[0]):say(b[i-1])+' to '+say(b[i]));
  row(NONE,lv==='mu'?'No FBI number':'No number');
  const where={st:'Each state is one color. Zoom in for '+(CRIME.has(cur)?'cities.':'counties, then neighborhoods.'),co:'Each county is one color. Zoom in for neighborhoods.',
    tr:(['hom','gun','od'].includes(cur)?'The CDC joins about four neighboring areas into one number.':'Each small area has its own color. A dot is the whole city.'),
    mu:'One color per city, because the FBI stops there. Only Minneapolis and St. Paul are split by neighborhood'+(cur==='violent'?' (without rapes).':'.')}[lv];
  add('div','n',where);el.dataset.lv=lv;fit();
}

/* ---------- finding what is under the pointer ---------- */
function at(px,py){
  const X=ux(px),Y=uy(py),lv=level();
  for(const d of dots)if((d.x-px)**2+(d.y-py)**2<=(d.r+3)**2)return {kind:'m',o:d.o,i:d.i,G:d.o.G,s:d.o.Mu[d.i],dot:true};
  if(lv==='st'||lv==='co'){const A=lv==='st'?US.S:US.C;for(let i=0;i<A.length;i++)if(inside(US.G,A[i],X-US.G.ox,Y-US.G.oy))return {kind:lv==='st'?'s':'c',i,G:US.G,s:A[i]};return null;}
  if(lv==='mu'){const n=nbAt(X,Y);if(n>=0)return {kind:'n',i:n,G:NB.G,s:NB.N[n]};}
  for(const o of ST.values()){const x=X-o.G.ox,y=Y-o.G.oy,b=o.G.bb;if(X<b[0]||X>b[2]||Y<b[1]||Y>b[3])continue;
    if(lv==='mu'){for(let i=0;i<o.Mu.length;i++)if(!(o.m.k[i]==='CDP'&&(o.m.v[cur]||[])[i]==null)&&inside(o.G,o.Mu[i],x,y))return {kind:'m',o,i,G:o.G,s:o.Mu[i]};}
    else for(let i=0;i<o.T.length;i++)if(inside(o.G,o.T[i],x,y))return {kind:'t',o,i,G:o.G,s:o.T[i]};}
  return null;
}
const nbAt=(X,Y)=>{if(!NB)return -1;for(let i=0;i<NB.N.length;i++)if(inside(NB.G,NB.N[i],X-NB.G.ox,Y-NB.G.oy))return i;return -1;};
function tractAt(X,Y){for(const o of ST.values()){const b=o.G.bb;if(X<b[0]||X>b[2]||Y<b[1]||Y>b[3])continue;for(let i=0;i<o.T.length;i++)if(inside(o.G,o.T[i],X-o.G.ox,Y-o.G.oy))return {o,i};}return null;}
function cityAt(X,Y,name){const d=name?1e-3:1e-6;for(const o of ST.values()){const i=o.m.X.findIndex((x,k)=>Math.abs(x-X)<d&&Math.abs(o.m.Y[k]-Y)<d&&(!name||o.m.n[k]===name));if(i>=0)return {o,i};}return null;}   // by its center, which is what a saved city keeps
const countyOf=id=>US.c.ix.get(id);
function nameT(o,i){const c=countyOf(o.id+o.t.id[i].slice(0,3)),m=o.t.m[i],nb=o.t.nb&&o.t.nb[i],r=nb&&NB&&NB.r.find(q=>q.raw===nb);
  const town=m>=0?o.m.n[m]:null,cn=c==null?US.s.n[o.i]:US.c.n[c];
  return {title:r?r.n+', '+r.city:town?town+', '+US.s.ab[o.i]:cn+', '+US.s.ab[o.i],sub:'Census area '+o.t.n[i]+(town?' · '+cn:''),nb:r,m,c};}
const LV={s:['st','states'],c:['co','counties'],m:['mu','cities'],t:['tr','neighborhoods']};
function valueOf(h){
  if(h.kind==='s')return {t:US.s.n[h.i],sub:'',v:(US.s.v[cur]||[])[h.i]};
  if(h.kind==='c'){const id=US.c.id[h.i];return {t:US.c.n[h.i]+', '+US.s.ab[US.s.id.indexOf(id.slice(0,2))],sub:'',v:(US.c.v[cur]||[])[h.i]};}
  if(h.kind==='m')return {t:h.o.m.n[h.i]+', '+US.s.ab[h.o.i],sub:CRIME.has(cur)?'Whole city':'Whole city, '+nf(h.o.m.pop[h.i])+' people',v:(h.o.m.v[cur]||[])[h.i]};
  if(h.kind==='n'){const r=NB.r[h.i];return {t:r.n+', '+r.city,sub:'City police reports, 2025',v:nbVal(r,cur),small:r.pop<500};}
  const n=nameT(h.o,h.i);return {t:n.title,sub:n.sub,v:(h.o.t.v[cur]||[])[h.i]};
}
function tip(h,px,py){
  const e=$('tip');if(!h){e.hidden=true;return;}
  const q=valueOf(h),l=LV[h.kind]&&h.kind!=='n'?LV[h.kind]:null,p=l?pctile(l[0],cur,q.v):null;e.textContent='';
  const add=(t,x)=>{const k=document.createElement(t);k.textContent=x;e.append(k);};
  add('b',q.t);if(q.sub)add('span',q.sub);
  if(q.v==null)add('span',q.small?'Hardly anyone lives here, so there is no rate.':M[cur].src==='inj'?(h.kind==='m'?'The CDC does not give this by city. Point at a small area instead.':'The CDC withheld this one. There were too few deaths for a reliable rate.'):h.kind==='m'&&CRIME.has(cur)?'The FBI has no number here. That is common in small cities that use the county sheriff.':'No number published here.');
  else{add('strong',fmt(cur,q.v));add('span',M[cur].name+per[M[cur].f]);if(p!=null)add('span','Higher than '+p+'% of U.S. '+l[1]);}
  e.hidden=false;const w=e.offsetWidth,hh=e.offsetHeight;let x=px+16,y=py+16;if(x+w>W-8)x=px-w-14;if(y+hh>H-34)y=py-hh-14;e.style.left=Math.max(6,x)+'px';e.style.top=Math.max(6,y)+'px';
}

/* ---------- moving around ---------- */
function clamp(){view.z=Math.max(2.6,Math.min(14.5,view.z));view.cx=Math.max(0,Math.min(150,view.cx));view.cy=Math.max(20,Math.min(125,view.cy));}
function moved(){clamp();const k=level();if($('legend').dataset.lv!==k)legend();redraw();}
const covered=card=>W<=760?[0,0]:[card?cmp?W>1100?432:384:W>1100?356:332:0,$('panel').classList.contains('off')?0:296];   // how much of the left and right the panels hide, as in map.css
const mid=()=>{const [l,r]=covered(sel&&!folded);return (l+W-r)/2;};                                   // the middle of the open map
function zoomAt(dz,px=mid(),py=H/2){const X=ux(px),Y=uy(py);view.z=Math.max(2.6,Math.min(14.5,view.z+dz));view.cx=X-(px-W/2)/S();view.cy=Y-(py-H/2)/S();moved();}
let anim=0;
function fly(x,y,z,ms=700){
  hover=null;$('tip').hidden=true;
  cancelAnimationFrame(anim);if(matchMedia('(prefers-reduced-motion:reduce)').matches)ms=0;
  const a={...view},X=PX(x),Y=PY(y),d=Math.hypot((X-a.cx),(Y-a.cy))*2**Math.min(a.z,z)/Math.max(W,1),dip=Math.min(a.z,z)-Math.max(0,Math.log2(Math.max(d,1)));if(d>1)ms*=1.6;
  const t0=performance.now();(function f(t){const u=ms?Math.min(1,Math.max(0,(t-t0)/ms)):1,e=u*u*(3-2*u),arc=d>1?4*e*(1-e):0;
    view.z=(a.z+(z-a.z)*e)*(1-arc)+dip*arc;view.cx=a.cx+(X-a.cx)*e;view.cy=a.cy+(Y-a.cy)*e;moved();if(u<1)anim=requestAnimationFrame(f);})(t0);
}
const tweenZoom=(dz,px,py)=>{let n=0,k=matchMedia('(prefers-reduced-motion:reduce)').matches?1:9;cancelAnimationFrame(anim);(function f(){zoomAt(dz/k,px,py);if(++n<k)anim=requestAnimationFrame(f);})();};
const pts=new Map();let down=null,pinch=0,lastTap=0;
const loc=e=>{const r=cv.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];};
cv.addEventListener('pointerdown',e=>{cancelAnimationFrame(anim);cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,loc(e));down=pts.size===1?{p:loc(e),m:false}:null;pinch=0;if(innerWidth<=760&&!$('panel').classList.contains('off'))showPanel(false);});
cv.addEventListener('pointermove',e=>{
  const p=loc(e),o=pts.get(e.pointerId);
  if(!o){if(e.pointerType==='mouse')hoverAt(p);return;}
  if(pts.size===2){pts.set(e.pointerId,p);const [a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]),c=[(a[0]+b[0])/2,(a[1]+b[1])/2];if(pinch){view.cx-=(c[0]-pinch.c[0])/S();view.cy-=(c[1]-pinch.c[1])/S();zoomAt(Math.log2(d/pinch.d),c[0],c[1]);}pinch={d,c};return;}
  if(down&&(down.m||Math.hypot(p[0]-down.p[0],p[1]-down.p[1])>4)){down.m=true;cv.classList.add('drag');$('tip').hidden=true;hover=null;view.cx-=(p[0]-o[0])/S();view.cy-=(p[1]-o[1])/S();moved();}
  if(down&&!down.m)return;pts.set(e.pointerId,p);
});
function up(e){const p=loc(e),d=down;pts.delete(e.pointerId);cv.classList.remove('drag');pinch=0;
  if(d&&!d.m&&e.type==='pointerup'){const now=Date.now();if(now-lastTap<320){lastTap=0;tweenZoom(1,p[0],p[1]);}else{lastTap=now;const h=at(p[0],p[1]);pendingPick=null;choose(h&&{...h,X:ux(p[0]),Y:uy(p[1])});if(e.pointerType!=='mouse')$('tip').hidden=true;}}
  if(!pts.size)down=null;}
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
cv.addEventListener('pointerleave',()=>{if(!pts.size){hover=null;$('tip').hidden=true;redraw();}});
let hq=null;function hoverAt(p){if(hq){hq=p;return;}hq=p;requestAnimationFrame(()=>{const q=hq;hq=null;if(!US||pts.size)return;const h=at(q[0],q[1]),same=h&&hover&&h.s===hover.s&&h.dot===hover.dot;hover=h;cv.classList.toggle('hit',!!h);tip(h,q[0],q[1]);if(!same)redraw();});}
cv.addEventListener('wheel',e=>{e.preventDefault();cancelAnimationFrame(anim);const p=loc(e);zoomAt(-e.deltaY*(e.deltaMode?.06:e.ctrlKey?.012:.0026),p[0],p[1]);hoverAt(p);},{passive:false});
function keys(e){if(e.metaKey||e.ctrlKey||e.altKey)return;const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(d){cancelAnimationFrame(anim);view.cx+=d[0]*90/S();view.cy+=d[1]*90/S();moved();}else if(e.key==='+'||e.key==='=')tweenZoom(.7);else if(e.key==='-')tweenZoom(-.7);else if(e.key==='Enter'||e.key===' '){const x=mid(),h=at(x,H/2);pendingPick=null;choose(h&&{...h,X:ux(x),Y:view.cy});}else if(e.key==='Escape')choose(null);else return;e.preventDefault();}
cv.addEventListener('keydown',keys);cv.addEventListener('focus',redraw);cv.addEventListener('blur',redraw);
addEventListener('keydown',e=>{if(document.activeElement===document.body&&!document.querySelector('dialog[open]'))keys(e);});   // nothing else is selected, so the keys are for the map
$('zin').onclick=()=>tweenZoom(1);$('zout').onclick=()=>tweenZoom(-1);
$('home').onclick=()=>{choose(null);const wide=W>1000&&!$('panel').classList.contains('off'),z=Math.min(Math.log2((W-(wide?370:10))/42.5),Math.log2(H/30));fly(USA.x+(wide?165:0)/2**z*360/256,wide?34.6:37,z);};
const showPanel=v=>{if(v&&innerWidth<=760&&sel)fold(true);   // on a phone there is room for one of them
  (v?$('panel'):$('foot'))[v?'append':'prepend']($('legend'));fit();   // the color key goes wherever it can be seen
  $('app').classList.toggle('list',v);$('panel').classList.toggle('off',!v);$('blayers').setAttribute('aria-expanded',v);redraw();};
$('blayers').onclick=()=>showPanel($('panel').classList.contains('off'));
$('infotab').onclick=()=>{if(innerWidth<=760)showPanel(false);fold(false);$('info').querySelector('.fold').focus();};
$('bsearch').onclick=()=>{showPanel(true);$('q').focus();};
const about=()=>$('about').showModal();$('babout').onclick=about;$('srcb').onclick=about;

/* ---------- search and list ---------- */
let SR=null,srP=null,waiting=false,enter=false,auto=0;   // enter: pressed before the list was there; auto: moving there once the typing stops
const loadSearch=()=>srP||(srP=getJ('search').then(d=>SR=d).catch(()=>{srP=null;}));
const norm=s=>s.toLowerCase().replace(/\bsaint\b/g,'st').replace(/[^a-z0-9 ]/g,'').replace(/ +/g,' ').trim();
function search(){
  hover=null;$('tip').hidden=true;clearTimeout(auto);
  const box=$('hits'),raw=$('q').value.trim();if(raw.length<2){box.hidden=true;return;}
  if(!SR){box.hidden=false;box.textContent='';const p=document.createElement('p');p.textContent='Loading places…';box.append(p);if(!waiting){waiting=true;loadSearch().then(()=>{waiting=false;if(SR)search();else{enter=false;box.textContent='The place list did not load. Type again to retry.';}});}return;}
  let out=[];
  if(/^\d+$/.test(raw))out=SR.z.filter(z=>z[0].startsWith(raw)).slice(0,8).map(z=>({t:z[0],s:'ZIP code',x:z[1],y:z[2],z:12.3,exact:z[0]===raw}));
  else{
    let [a,b]=raw.split(',').map(norm),ab=b?b.toUpperCase():null;if(!b){const m=a.match(/^(.+) ([a-z]{2})$/);if(m&&US.s.ab.includes(m[2].toUpperCase()))a=m[1],ab=m[2].toUpperCase();}
    if(!ab&&!SR.p.some(c=>norm(c[0]).startsWith(a))&&![...US.s.n,...US.c.n].some(n=>norm(n).startsWith(a))){   // "duluth minnesota"
      const s=US.s.n.map(norm).filter(n=>a.endsWith(' '+n)).sort((p,q)=>q.length-p.length)[0];
      if(s)ab=US.s.ab[US.s.n.findIndex(n=>norm(n)===s)],a=a.slice(0,-s.length-1);
    }
    const ok=s=>!ab||s===ab||norm(US.s.n[US.s.ab.indexOf(s)]||'').startsWith(ab.toLowerCase());
    const p=[];for(const c of SR.p){if(!ok(c[1]))continue;const n=norm(c[0]);if(n===a)p.push([0,c]);else if(n.startsWith(a))p.push([1,c]);else if(a.length>3&&n.includes(a))p.push([2,c]);}
    p.sort((q,r)=>q[0]-r[0]||r[1][4]-q[1][4]);
    US.s.n.forEach((n,i)=>{if(norm(n).startsWith(a)&&!ab)out.push({kind:'s',i,t:n,s:'State',x:US.s.x[i],y:US.s.y[i],z:6.6,exact:norm(n)===a});});
    out.push(...p.slice(0,7).map(([k,c])=>({kind:'m',n:c[0],exact:!k,t:c[0]+', '+c[1],s:(c[5]?c[5]+' County, ':'')+nf(c[4])+' people',x:c[2],y:c[3],z:c[4]>5e5?10.4:c[4]>5e4?11.3:12.2})));
    const counties=[];US.c.n.forEach((n,i)=>{const s=US.s.ab[US.s.id.indexOf(US.c.id[i].slice(0,2))];if(norm(n).startsWith(a)&&ok(s))counties.push([i,n,s]);});
    counties.sort((p,q)=>US.c.pop[q[0]]-US.c.pop[p[0]]);   // the biggest first, as with cities
    for(const [i,n,s] of counties.slice(0,Math.max(0,11-out.length)))out.push({kind:'c',i,t:n+', '+s,s:'County',x:US.c.x[i],y:US.c.y[i],z:9.2,exact:norm(n)===a});
  }
  box.textContent='';box.hidden=false;
  if(!out.length){const p=document.createElement('p');p.textContent='Nothing found. Try a city, county or ZIP code. Street addresses don’t work here.';box.append(p);return;}
  for(const r of out){const b=document.createElement('button'),s=document.createElement('small');b.type='button';b.setAttribute('role','option');b.textContent=r.t;s.textContent=r.s;b.append(s);b.onclick=()=>{clearTimeout(auto);box.hidden=true;$('q').value=r.t;if(innerWidth<=760)showPanel(false);choose(null);go(r.x,r.y,r.z,!!cmp);if(cmp)join(r);};box.append(b);}
  if(enter){enter=false;box.querySelector('button').click();}
  else if(out[0].exact)auto=setTimeout(()=>{choose(null);go(out[0].x,out[0].y,out[0].z,!!cmp);},700);   // the list stays open, in case another one was meant
}
function join(r){                                       // a place found by name goes next to the others
  const X=PX(r.x),Y=PY(r.y);if(r.kind==='m'){pendingPick={X,Y,city:true,name:r.n};tryPick();}
  else if(r.kind)choose({kind:r.kind,i:r.i,G:US.G,s:(r.kind==='c'?US.C:US.S)[r.i],X,Y});else if(innerWidth<=760)fold(false);
}
function go(x,y,z,card){const [l,r]=covered(card),px=(r-l)/2;fly(x+px/2**z*360/256,y,z);}   // keep the place clear of the cards
$('q').addEventListener('focus',loadSearch);$('q').addEventListener('input',()=>{enter=false;search();});
$('q').addEventListener('keydown',e=>{if(e.key==='Enter'){const b=$('hits').querySelector('button');if(b)b.click();else enter=!SR;}else if(e.key==='ArrowDown'){const b=$('hits').querySelector('button');if(b){b.focus();e.preventDefault();}}else if(e.key==='Escape')$('hits').hidden=true;});
$('hits').addEventListener('keydown',e=>{const n=document.activeElement;if(e.key==='ArrowDown'&&n.nextSibling)n.nextSibling.focus();else if(e.key==='ArrowUp')(n.previousSibling||$('q')).focus();else return;e.preventDefault();});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.srch'))$('hits').hidden=true;});
function buildList(){
  const q=norm($('f').value),el=$('list');el.textContent='';
  for(const [g,l] of MEASURES){const hit=l.filter(a=>!q||norm(a[1]+' '+a[2]+' '+g).includes(q));if(!hit.length)continue;const h=document.createElement('h3');h.textContent=g;el.append(h);
    for(const [k,n,u] of hit){const a=document.createElement('label'),i=document.createElement('input');i.type='radio';i.name='m';i.id='m-'+k;i.checked=k===cur;a.htmlFor=i.id;a.title=u;a.className=k===cur?'on':'';i.onchange=()=>{setMeasure(k);if(innerWidth<=760)showPanel(false);};a.append(i,document.createTextNode(n));el.append(a);}}
  if(!el.firstChild){const p=document.createElement('p');p.textContent='Nothing in the list matches.';el.append(p);}
}
$('f').addEventListener('input',buildList);

/* ---------- start ---------- */
function size(){const r=$('app').getBoundingClientRect();W=r.width;H=r.height;dpr=Math.min(devicePixelRatio||1,2);cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);redraw();}
new ResizeObserver(size).observe($('app'));
(async()=>{
  size();document.querySelector('#about .body').innerHTML=ABOUT;showPanel(innerWidth>760);buildList();
  view={cx:PX(START.x+(W>760?.13:0)),cy:PY(START.y),z:W<760?10:START.z-.35};
  busy.set('us','the map');status();
  try{
    const [m,u]=await Promise.all([getJ('meta'),getJ('us')]);meta=m;
    const G=decode(u.topo);US={...u,G,S:shapes(G,u.topo.objects.s),C:shapes(G,u.topo.objects.c)};
    US.s.X=US.s.x.map(PX);US.s.Y=US.s.y.map(PY);US.c.X=US.c.x.map(PX);US.c.Y=US.c.y.map(PY);US.c.ix=new Map(US.c.id.map((d,i)=>[d,i]));for(const c of US.top)c.push(PX(c[2]),PY(c[3]));
    US.land=US.S.map(s=>{const P=new Path2D();trace(P,G,s.r);return P;});const sa=arcIds(US.S);US.ls=lines(G,sa,20);US.lc=lines(G,[...arcIds(US.C)].filter(a=>!sa.has(a)),6);
    paintUS();legend();
  }catch(e){console.error(e);busy.delete('us');$('load').hidden=false;$('load').textContent='The map did not load. Reload the page to try again.';return;}
  busy.delete('us');status();redraw();
  getJ('nb').then(d=>{const G=decode(d.topo),N=shapes(G,d.topo.objects.n);NB={G,N,r:d.r};const n=new Map();N.forEach((s,i)=>{for(const r of s.r)for(const a of r){const j=a<0?~a:a;n.set(j,(n.get(j)||0)+1);}});NB.l=lines(G,n.keys(),1e6);NB.edge=lines(G,[...n].filter(x=>x[1]===1).map(x=>x[0]),1e6);NB.r.forEach(r=>{r.X=PX(r.x);r.Y=PY(r.y);});paintUS();if(sel)card();redraw();}).catch(e=>console.error(e));
  getJ('water').then(d=>{const G=decode(d.topo),w=shapes(G,d.topo.objects.w);WA={G,f:fills(G,w,()=>0,.35),l:d.l};for(const l of WA.l)l.push(PX(l[1]),PY(l[2]));redraw();}).catch(e=>console.error(e));
  getJ('roads').then(d=>{const G=decode(d),o=Object.values(d.objects)[0],ids=new Set();(function f(a){for(const x of a)Array.isArray(x)?f(x):ids.add(x<0?~x:x);})(o.type==='GeometryCollection'?o.geometries.map(g=>g.arcs||[]):[o.arcs]);RD={G,l:lines(G,ids,1)};redraw();}).catch(e=>console.error(e));
  if(document.fonts)document.fonts.ready.then(()=>Promise.all(['400 14px "Open Sans"','500 14px "Open Sans"','600 14px "Open Sans"','700 14px "Open Sans"','italic 400 14px "Open Sans"'].map(f=>document.fonts.load(f)))).then(()=>{fit();redraw();},()=>{});
})();
