'use strict';
/* The details card: one place, or two or three side by side. Each number has an "i" that says
   how sure it is, and the measure on the map also shows what it was before. */

/* ---------- site/data/more/: margins of error and earlier years, loaded when a place is opened ---------- */
const MORE=new Map();                       // null while loading, false if it failed
function more(h){
  const f=h.kind==='t'||h.kind==='m'?h.o.id:'us';
  if(!MORE.has(f)){MORE.set(f,null);getJ('more/'+f).then(d=>MORE.set(f,d),e=>{console.error(e);MORE.set(f,false);}).then(()=>{if(sel)card();});}
  const d=MORE.get(f);return d&&d[h.kind];
}
const US_={kind:'us',i:0};

/* ---------- one place ---------- */
function look(h){                           // its names and its numbers
  const {o,i}=h;
  if(h.kind==='us')return {h,short:'U.S.',v:k=>meta.us[k]};
  if(h.kind==='s')return {h,title:US.s.n[i],sub:nf(US.s.pop[i])+' people',short:US.s.n[i],ab:US.s.ab[i],what:'state',v:k=>(US.s.v[k]||[])[i]};
  if(h.kind==='c'){const s=US.s.id.indexOf(US.c.id[i].slice(0,2));return {h,s,title:US.c.n[i]+', '+US.s.ab[s],sub:nf(US.c.pop[i])+' people',short:US.c.n[i].replace(' County',' Co.'),what:'county',v:k=>(US.c.v[k]||[])[i]};}
  if(h.kind==='m')return {h,title:o.m.n[i]+', '+US.s.ab[o.i],sub:'Whole city · '+nf(o.m.pop[i])+' people',short:o.m.n[i],what:'whole city',v:k=>(o.m.v[k]||[])[i]};
  let n=nameT(o,i),q=h.nbi;if(q==null&&h.kept){q=nbAt(h.X,h.Y);if(q<0)q=null;}   // a saved spot: the neighborhood it lies in, not the one most of its census area is in
  if(q!=null){const r=NB.r[q];n={...n,nb:r,title:r.n+', '+r.city};}
  return {h,n,nb:n.nb,title:h.label||n.title,sub:(h.label?n.title+' · ':'')+n.sub+' · '+nf(o.t.pop[i])+' people',short:h.label||(n.nb?n.nb.n:n.title.replace(/, [A-Z]{2}$/,'')),what:'area '+o.t.n[i],
    v:k=>CRIME.has(k)?(n.nb?nbVal(n.nb,k):null):(o.t.v[k]||[])[i]};
}
function around(p){                         // what one place is set against, besides the country
  const {h,n}=p;if(h.kind==='s')return null;
  return look(h.kind==='c'?{kind:'s',i:p.s}:h.kind==='m'?{kind:'s',i:h.o.i}:n.m>=0?{kind:'m',o:h.o,i:n.m}:n.c!=null?{kind:'c',i:n.c}:{kind:'s',i:h.o.i});
}
const same=(a,b)=>a.kind===b.kind&&a.i===b.i&&a.o===b.o&&look(a).nb===look(b).nb;   // two neighborhoods can share a census area

let pendingPick=null;
function tryPick(){
  const p=pendingPick,t=p.city?cityAt(p.X,p.Y,p.name):tractAt(p.X,p.Y);if(!t)return;pendingPick=null;
  choose({kind:p.city?'m':'t',...t,G:t.o.G,s:(p.city?t.o.Mu:t.o.T)[t.i],X:p.X,Y:p.Y,label:p.label,kept:true});
}
function fold(v){                           // put the details card away, or bring it back with the same place in it
  folded=v;closePop();const tab=$('infotab');$('info').classList.toggle('off',v);$('app').classList.toggle('open',!!sel&&!v);$('app').classList.toggle('cmp',!!cmp);
  tab.hidden=!sel||!v;if(sel)tab.lastChild.textContent=$('info').querySelector('header b').textContent;
  redraw();
}
function choose(h){
  if(!h){if(cmp)return;sel=null;$('info').hidden=true;fold(false);return;}   // a comparison stays until it is closed
  if(h.kind==='n'){const t=tractAt(h.X,h.Y);if(!t)return;h={...h,kind:'t',...t,nbi:h.i};}
  for(const [f,d] of MORE)if(d===false)MORE.delete(f);                       // try again what did not load
  h={...h,shape:{G:h.G,s:h.s}};full=false;
  if(cmp){if(cmp.some(p=>same(p,h)))h=cmp.find(p=>same(p,h));else if(cmp.length===MOST)full=true;else cmp.push(h);}
  if(!full)sel=h;
  $('info').hidden=false;fresh=!full;card();fresh=false;if(innerWidth<=760)showPanel(false);fold(false);
  const p=look(sel),v=p.v(cur);$('say').textContent=(full?'Three places is the most.':p.title+'. '+M[cur].name+': '+(v==null?'no number':fmt(cur,v)+per[M[cur].f])+'.');
}

/* ---------- side by side ---------- */
const MOST=3, INK=['#257de0','#f47230','#00b894'], GRAY='#8a8794';
let full=false,fresh=false;
function compare(){cmp=[sel];$('info').querySelector('.sc').scrollTop=0;card();fold(false);focusOn('end');}
function endCompare(keep){const p=cmp[0];cmp=null;full=false;if(keep){sel=null;choose(p);focusOn('compare');}else{choose(null);cv.focus({preventScroll:true});}}
function drop(p){cmp=cmp.filter(q=>q!==p);full=false;if(!cmp.length){cmp=null;choose(null);return;}sel=cmp[cmp.length-1];card();redraw();focusOn('end');}
const badge=n=>{const e=document.createElement('i');e.className='no';e.style.background=INK[n];e.textContent=n+1;return e;};

/* ---------- the card ---------- */
const list=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+' and '+l[l.length-1];
const mk=(t,x,c)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;if(c)e.className=c;return e;};
const btn=(x,c,f,key,label)=>{const b=mk('button',x,c);b.type='button';b.onclick=f;b.dataset.f=key;if(label){b.setAttribute('aria-label',label);b.title=label;}return b;};
const focusOn=key=>{const e=$('info').querySelector('[data-f="'+key+'"]');if(e)e.focus({preventScroll:true});};
let cols=[],trendOpen=true,shown=null;       // shown: the measure the card last drew
function crimeLine(c,who){if(!c||c[1]==null&&c[6]==null)return '';const p=(n,a,b)=>n==null?null:nf(n)+' '+(n===1?a:b);return who+': '+[p(c[2],'killing','killings'),p(c[3],'rape','rapes'),p(c[4],'robbery','robberies'),p(c[5],'serious assault','serious assaults'),p(c[6],'property crime','property crimes')].filter(Boolean).join(', ')+'.';}
function card(){
  const el=$('info'),had=el.contains(document.activeElement)?document.activeElement.dataset.f:null,old=el.querySelector('.sc'),top=old&&!fresh?old.scrollTop:0;
  el.textContent='';
  const here=look(sel),next=cmp?null:around(here),notes=cmp?[]:notesFor(here);
  cols=cmp?[...cmp.map(look),look(US_)]:[{...here,head:'Here'},next&&{...next,head:next.h.kind==='s'?next.ab:next.short},look(US_)].filter(Boolean);
  const hd=mk('header'),f=btn(null,'fold',()=>{fold(true);$('infotab').focus();},'fold','Put this panel away');
  f.append($('infotab').firstChild.cloneNode(true));f.firstChild.style.scale='-1 1';
  hd.append(mk('b',cmp?'Comparing '+(cmp.length>1?cmp.length+' places':here.title):here.title),mk('span',cmp?'':here.sub),f,btn('×','x',()=>cmp?endCompare():choose(null),'x','Close'));
  const acts=mk('div',null,'acts');
  if(cmp){
    hd.children[1].textContent=full?'Three is the most. Take one out to add another.':cmp.length<MOST?'Pick '+(cmp.length>1?'one more':'another')+' place on the map, or search for one.':'';
    hd.children[1].className=full?'bad':'';acts.append(btn('Done comparing','pill',()=>endCompare(true),'end'));
  }else{if(saveRow)acts.append(...saveRow(here.h,here.title));acts.append(btn('Compare','pill',compare,'compare','Compare with other places'));}
  hd.append(acts);el.append(hd);

  const sc=mk('div',null,'sc'),tb=mk('table',null,cmp?'n'+cols.length:''),th=mk('thead'),tr=mk('tr');tr.append(mk('th',''));
  cols.forEach((c,j)=>{const t=mk('th',c.head||c.short);t.scope='col';
    if(cmp&&j<cmp.length){t.textContent='';t.append(badge(j),btn('×','del',()=>drop(c.h),'drop'+j,'Take '+c.short+' out'),mk('b',c.short,/\S{11}/.test(c.short)?'long':/\S{9}/.test(c.short)?'mid':''),mk('small',c.what));}
    tr.append(t);});
  th.append(tr);tb.append(th);const bd=mk('tbody');let star=false,over=null;
  for(const [g,l] of MEASURES){const r=mk('tr'),q=mk('th',g);q.colSpan=cols.length+1;r.append(q);bd.append(r);
    for(const [k,n,u] of l){
      const r=mk('tr',null,k===cur?'on':''),q=mk('th'),b=btn(n,'',()=>setMeasure(k),'m-'+k);q.scope='row';b.title='Show '+n.toLowerCase()+' on the map. '+u;const d=mk('div');d.append(b,info(k,n));q.append(d);r.append(q);
      cols.forEach((c,j)=>{const s=cmp&&c.nb&&CRIME.has(k),v=c.v(k);if(s&&v!=null)star=true;const t=fmt(k,v)+(s&&v!=null?'*':'');r.append(mk('td',t,(cmp?(j<cmp.length?'h':''):j?'':'h')+(t.length>8?' long':'')));});bd.append(r);
      if(k===cur){const r=mk('tr',null,'over'),d=mk('td');d.colSpan=cols.length+1;r.append(d);bd.append(r);over=d;}
    }}
  tb.append(bd);sc.append(tb);
  if(star)notes.push('* From city police records, which leave out rapes and count fewer crimes than the FBI. Compare these with each other, not with the FBI’s numbers.');
  for(const n of notes)if(n)sc.append(mk('p',n));
  sc.append(mk('p','Crime is per 1,000 people. Killings and overdoses are per 100,000 people a year.'));
  el.append(sc);trend(over,cur);
  sc.scrollTop=top;const on=bd.querySelector('.on'),end=over.parentNode.offsetTop+over.parentNode.offsetHeight,head=th.offsetHeight;
  if(on.offsetTop-head<sc.scrollTop||end>sc.scrollTop+sc.clientHeight)if(fresh||cur!==shown)sc.scrollTop=on.offsetTop-head-30;
  shown=cur;
  if(had)focusOn(had);
  if(pop.k){const b=el.querySelector('[data-f="i-'+pop.k+'"]');if(b)openPop(b,pop.k,pop.pinned);}
}
function notesFor({h,nb}){
  const {o,i}=h;
  if(h.kind==='c')return ['The FBI does not publish one crime rate for a whole county.'];
  if(h.kind==='s')return [crimeLine(US.s.c[i],'FBI, 2025')];
  if(h.kind==='m')return [crimeLine(o.m.c[i],'FBI, 2025'),o.m.pop[i]<2500?'This is a small place, so one or two crimes can swing its rate.':''];
  if(!nb)return ['Crime reports are not published for areas this small. “Killings” just below is the closest thing that covers every neighborhood.'];
  const y=['2024','2025','2026'].map(q=>{const c=nb.c[q];return q+': '+nf(c[0]+c[1]+c[2]);}).join(', '),c=nb.c['2025'];
  return ['Crime here is for all of '+nb.n+' ('+nf(nb.pop)+' people), from city police reports in 2025: '+nf(c[0])+(c[0]===1?' killing, ':' killings, ')+nf(c[1])+(c[1]===1?' robbery, ':' robberies, ')+nf(c[2])+(c[2]===1?' serious assault.':' serious assaults.')+' Those three together by year: '+y+'.',
    o.id==='27'&&nb.city==='St. Paul'?'St. Paul’s 2026 file looks incomplete.':'','The city and U.S. crime numbers are the FBI’s. They include rapes and count more broadly, so they run higher.'];
}

/* ---------- over time ---------- */
const THEN='2015 to 2019',NOW_='2020 to 2024';
const years=(a,l)=>l.map((e,i)=>e==null?null:{x:a+i,v:Array.isArray(e)?e[0]:e,lo:Array.isArray(e)?e[1]:null,hi:Array.isArray(e)&&e.length===3?e[2]:null}).filter(Boolean);
function past(p,k){                      // {p: points} or {why: there are none}
  const {h,nb}=p,i=h.i,src=M[k].src,now=p.v(k),crime=CRIME.has(k)?+(k==='property'):-1;
  if(src==='plc')return {why:'The CDC says these estimates can’t be used to follow change over time.',all:true};
  if(NO_TREND[k])return {why:NO_TREND[k],all:true};
  if(now==null)return {why:src==='inj'&&h.kind==='m'?'The CDC does not give this by city.':null};
  if(nb&&crime>=0)return {police:true,p:['2024','2025'].map(y=>{const c=nb.c[y];return {x:+y,v:Math.round(1e5*(crime?c[3]:c[0]+c[1]+c[2])/nb.pop)/100};})};
  const d=more(h);if(!d)return {why:d===false?'The earlier years did not load.':'Loading…',all:true};
  if(crime>=0){const l=d.f[crime][i];return l?{p:years(h.kind==='m'?2020:2016,l),gaps:l.includes(null),lim:d.lim&&d.lim[i]}:{why:d.cut&&d.cut[i]?'The FBI says the police changed how they report in '+d.cut[i]+', so earlier years can’t be compared.':'The FBI has no other year that can be compared.'};}
  if(src==='inj'){const t=h.kind==='t',l=d.inj[k][t?d.g[i]:i];return l?{p:years(t?2022:2019,l),gaps:l.includes(null)}:{why:null};}
  const a=d.b[k][i],ma=d.bm[k][i],mb=d.m[k][i],top=M[k].f==='p'?100:1e9,pt=(x,v,m)=>({x,v,m,lo:m>0?Math.max(0,v-m):null,hi:m>0?Math.min(top,v+m):null});
  if(a!=null)return {p:[pt(0,a,ma),pt(1,now,mb)]};
  return {why:h.kind==='t'&&!d.same[i]?'The Census Bureau redrew this area for 2020, so there is no older number for the same ground.':h.kind==='m'&&!d.same[i]?'This city is new or its border moved by more than 5% since 2019, so the older number is for a different area.':h.kind==='c'&&US.c.id[i].startsWith('09')?'Connecticut swapped its counties for planning regions in 2022, so there is no older number.':'There is no older number that can be compared.'};
}
function change(k,l){                       // in words, from the first point to the last
  const a=l[0],b=l[l.length-1],f=M[k].f,d=b.v-a.v;
  if(M[k].src!=='acs')return a===b?'Only '+a.x+' can be shown.':fmt(k,a.v)===fmt(k,b.v)?'About the same in '+a.x+' and '+b.x+' ('+fmt(k,b.v)+').':(d>0?'Up':'Down')+' from '+fmt(k,a.v)+' in '+a.x+' to '+fmt(k,b.v)+' in '+b.x+'.';
  const by=f==='d'?nf(100*Math.abs(d)/a.v)+'% after inflation':nf(Math.abs(d),1)+(f==='y'?' years':' points');
  if(a.m==null||b.m==null||a.m<0||b.m<0)return 'From '+fmt(k,a.v)+' to '+fmt(k,b.v)+', but one of them has no margin of error, so this may not be a real change.';
  return Math.abs(d)>Math.hypot(a.m,b.m)?(d>0?'Up ':'Down ')+by+' since '+THEN+'. That is more than the margin of error.':'No clear change since '+THEN+'. The difference is within the margin of error.';
}
function trend(box,k){
  box.append(btn('Over time','tog',()=>{trendOpen=!trendOpen;card();},'trend'));box.firstChild.setAttribute('aria-expanded',trendOpen);if(!trendOpen)return;
  const src=M[k].src,main=cmp?cols.slice(0,-1):[cols[0]];let got=main.map((p,j)=>({...past(p,k),name:cmp?p.short:cols[0].short,c:INK[j],no:cmp?j:null}));
  if(!cmp&&!got[0].p&&!got[0].all&&CRIME.has(k)&&cols[1]&&cols[1].h.kind==='m')got=[{...past(cols[1],k),name:cols[1].short,c:INK[0],no:null}];   // no crime numbers this small: show the city's
  if(got.some(g=>g.p&&g.police)&&got.some(g=>g.p&&!g.police))got=got.map(g=>g.police?{...g,p:null,why:'Counted by the city police, so it can’t share a chart with the FBI’s numbers.'}:g);
  const say=(t,c)=>box.append(mk('p',t,c)),lines=got.filter(g=>g.p&&g.p.length);
  if(!lines.length){const w=[...new Set(got.map(g=>g.why).filter(Boolean))];if(!w.length)say('No earlier numbers to show.');for(const t of w)say(w.length>1?list(got.filter(g=>g.why===t).map(g=>g.name))+': '+t:t);return;}
  const us=!lines[0].police&&past(look(US_),k),S=us&&us.p?[...lines,{...us,name:'U.S.',c:GRAY,no:null,us:true}]:lines;
  chart(box,S,k);
  const told=new Map();for(const g of got){const t=g.p&&g.p.length?change(k,g.p):g.why||'No number to show.';told.set(t,[...told.get(t)||[],g.name]);}
  for(const [t,who] of told)say((cmp?list(who)+': '+t:t));   // places with the same story share a line
  const n=[];
  if(M[k].f==='d')n.push('Older dollars are turned into 2024 dollars.');
  if(k==='home')n.push('The survey changed how it updates home values in 2022, so read this one with care.');
  if(src==='fbi')n.push(lines[0].police?'In a small area a few crimes move the rate a lot. 2026 is not final yet, so it is not shown.':lines.some(g=>g.p[0].x<2020)?'2021 is left out: too few police departments reported that year, and the FBI says not to compare it.':us&&us.p&&lines.some(g=>g.p[0].x<2022)?'The U.S. line skips 2021, when too few police departments reported.':lines.some(g=>g.gaps)?'Years without a full report are left out.':'');
  for(const g of lines)if(g.lim&&g.lim.length)n.push((g.lim.length>1?'So are ':'So is ')+list(g.lim)+' for '+g.name+': the FBI says it got limited data from that state.');
  if(src==='inj'){if(lines.some(g=>g.p.some(q=>q.hi!=null)))n.push('A hollow dot is the CDC’s own estimate, for a year with 1 to 9 deaths.');if(lines.some(g=>g.gaps))n.push('Years the CDC withheld are left out.');}
  if(n.some(Boolean))say(n.filter(Boolean).join(' '),'s');
}
const sv=(t,a,...c)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',t);for(const k in a)e.setAttribute(k,a[k]);e.append(...c);return e;};
const tick=(k,v)=>M[k].f==='d'?'$'+(v>=1e6?nf(v/1e6,v%1e6?1:0)+'M':v>=1000?nf(v/1000,v%1000?1:0)+'K':v):M[k].f==='p'?nf(v,v%1?1:0)+'%':nf(v,v%1?1:0);
function chart(box,S,k){
  const acs=M[k].src==='acs',own=S.filter(s=>!s.us).flatMap(s=>s.p),x0=acs?-.5:Math.min(...own.map(p=>p.x)),x1=acs?1.5:Math.max(...own.map(p=>p.x));
  S=S.map(s=>({...s,p:s.p.filter(p=>p.x>=x0&&p.x<=x1)}));
  const xs=[...new Set(S.flatMap(s=>s.p.map(p=>p.x)))].sort((a,b)=>a-b),all=S.flatMap(s=>s.p),peak=Math.max(...all.map(p=>p.hi!=null&&acs?p.hi:p.v),.01);
  const w=$('info').clientWidth-28,h=118,L=38,R=12,T=8,B=20,low=M[k].f==='y'?Math.max(0,Math.floor((Math.min(...all.map(p=>p.lo??p.v))-1)/5)*5):0;
  const e=10**Math.floor(Math.log10((peak-low)/2)),step=[1,2,2.5,5,10].map(q=>q*e).find(q=>low+q*3>=peak),n=Math.ceil((peak-low)/step-1e-9),hi=low+step*n;
  const X=x=>x1===x0?(L+w-R)/2:L+6+(x-x0)/(x1-x0)*(w-L-R-12),Y=v=>h-B-(v-low)/(hi-low)*(h-B-T);
  const key=mk('div',null,'key');for(const s of S){const q=mk('span');if(s.no!=null)q.append(badge(s.no));else{const i=mk('i');i.style.background=s.c;q.append(i);}q.append(s.name);key.append(q);}
  const name=x=>acs?(x?NOW_:THEN):''+x,val=p=>fmt(k,p.v)+(acs&&p.m>0?' '+margin(k,p.m):'');
  const g=sv('svg',{width:w,height:h,viewBox:'0 0 '+w+' '+h,tabindex:0,role:'img','data-f':'chart','aria-label':M[k].name+' over time. '+S.map(s=>s.name+': '+s.p.map(p=>name(p.x)+', '+val(p)).join('; ')).join('. ')+'. Left and right arrows step through it.'});
  for(let i=0;i<=n;i++){const v=low+step*i;g.append(sv('line',{x1:L,x2:w-R,y1:Y(v),y2:Y(v),class:i?'grid':'base'}),sv('text',{x:L-5,y:Y(v)+4,'text-anchor':'end'},tick(k,+v.toPrecision(6))));}
  const every=Math.ceil((x1-x0+1)/6);if(acs)for(const x of [0,1])g.append(sv('text',{x:X(x),y:h-5,'text-anchor':'middle'},name(x)));
  else for(let x=x1;x>=x0;x-=every)g.append(sv('text',{x:X(x),y:h-5,'text-anchor':x===x1&&x1>x0?'end':'middle'},x));
  const hair=sv('line',{y1:T,y2:h-B,class:'hair',visibility:'hidden'});g.append(hair);
  [...S].reverse().forEach(s=>{                                   // the places are drawn over the country
    const shift=acs&&S.length>1?(S.indexOf(s)-(S.length-1)/2)*7:0,runs=[];let run=null;
    for(const p of s.p){if(run&&p.x-run[run.length-1].x===1)run.push(p);else runs.push(run=[p]);}                                          // a missing year breaks the line
    for(const r of runs)if(r.length>1)g.append(sv('path',{d:r.map((p,i)=>(i?'L':'M')+(X(p.x)+shift).toFixed(1)+' '+Y(p.v).toFixed(1)).join(''),stroke:s.c,class:'line'}));
    for(const p of s.p){const x=X(p.x)+shift;
      if(acs&&p.hi!=null)g.append(sv('path',{d:'M'+x+' '+Y(p.lo)+'V'+Y(p.hi)+'M'+(x-3)+' '+Y(p.lo)+'h6M'+(x-3)+' '+Y(p.hi)+'h6',stroke:s.c,class:'whisk'}));
      const guess=!acs&&p.hi!=null;g.append(sv('circle',{cx:x,cy:Y(p.v),r:guess?3.2:4,fill:guess?'var(--card)':s.c,stroke:guess?s.c:'var(--card)','stroke-width':guess?2:1.5}));}
  });
  const wrap=mk('div',null,'plot'),read=mk('div',null,'read');read.hidden=true;wrap.append(g,read);let at=-1;
  const show=i=>{at=i;read.hidden=i<0;hair.setAttribute('visibility',i<0?'hidden':'visible');if(i<0)return;
    const x=X(xs[i]);hair.setAttribute('x1',x);hair.setAttribute('x2',x);read.textContent='';read.append(mk('b',name(xs[i])));
    S.forEach(s=>{const p=s.p.find(p=>p.x===xs[i]),r=mk('div'),c=mk('i');c.style.background=s.c;r.append(c,mk('strong',p?val(p):'–'),s.name);read.append(r);});
    read.style.left=x<w/2?Math.min(x+10,w-read.offsetWidth)+'px':Math.max(0,x-10-read.offsetWidth)+'px';};
  const near=q=>{const x=q.clientX-g.getBoundingClientRect().left;let b=0;xs.forEach((v,i)=>{if(Math.abs(X(v)-x)<Math.abs(X(xs[b])-x))b=i;});show(b);};
  g.addEventListener('pointermove',near);g.addEventListener('pointerdown',near);g.addEventListener('pointerleave',()=>show(-1));g.addEventListener('blur',()=>show(-1));
  g.addEventListener('keydown',q=>{const d={ArrowLeft:-1,ArrowRight:1}[q.key];if(!d)return;q.preventDefault();show(at<0?(d>0?0:xs.length-1):Math.max(0,Math.min(xs.length-1,at+d)));});
  box.append(key,wrap);
}

/* ---------- how sure a number is ---------- */
const pop={k:null,pinned:false,by:null,y:0};let wait=0;
const ICON='M8 7.2v4M8 4.6v.5';
function info(k,n){
  const b=btn(null,'i',()=>{clearTimeout(wait);if(pop.k===k&&pop.pinned)closePop();else openPop(b,k,true);},'i-'+k,'How sure is this? '+n);b.title='';
  b.append(sv('svg',{viewBox:'0 0 16 16','aria-hidden':'true'},sv('circle',{cx:8,cy:8,r:6.6}),sv('path',{d:ICON})));b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls','pop');
  b.onpointerenter=e=>{if(e.pointerType!=='mouse'||pop.pinned)return;clearTimeout(wait);wait=setTimeout(()=>openPop(b,k,false),150);};
  b.onpointerleave=leave;b.onblur=e=>{if(pop.k===k&&e.relatedTarget&&!$('pop').contains(e.relatedTarget))closePop();};
  return b;
}
function leave(e){if(e.pointerType!=='mouse'||pop.pinned)return;clearTimeout(wait);wait=setTimeout(closePop,250);}   // time to move onto the details themselves
$('pop').onpointerenter=()=>clearTimeout(wait);$('pop').onpointerleave=leave;
function closePop(){clearTimeout(wait);if(pop.by)pop.by.setAttribute('aria-expanded','false');pop.k=pop.by=null;pop.pinned=false;$('pop').hidden=true;}
function openPop(b,k,pinned){
  if(pop.by&&pop.by!==b)pop.by.setAttribute('aria-expanded','false');
  pop.k=k;pop.by=b;pop.pinned=pinned;b.setAttribute('aria-expanded','true');
  const el=$('pop');el.textContent='';el.append(mk('b',M[k].name),...sure(k));el.hidden=false;
  const r=b.getBoundingClientRect();pop.y=r.top;const c=$('info').getBoundingClientRect(),w=el.offsetWidth,h=el.offsetHeight,side=c.right+8+w<W-8;   // next to the card, or over it where there is no room
  el.style.left=(side?c.right+8:Math.max(8,Math.min(W-w-8,r.left-20)))+'px';
  el.style.top=Math.max(8,side?Math.min(H-h-36,r.top-14):r.bottom+6+h<H-8?r.bottom+6:r.top-6-h>8?r.top-6-h:H-h-8)+'px';
}
addEventListener('keydown',e=>{if(e.key!=='Escape'||!pop.k)return;const b=pop.by;closePop();if(!$('info').contains(document.activeElement))b.focus({preventScroll:true});e.preventDefault();e.stopImmediatePropagation();},true);
addEventListener('pointerdown',e=>{if(pop.k&&!e.target.closest('#pop,.i'))closePop();},true);
$('info').addEventListener('scroll',()=>{if(pop.k&&Math.abs(pop.by.getBoundingClientRect().top-pop.y)>2)closePop();},true);   // redrawing the card also counts as scrolling, but moves nothing

function margin(k,m){const f=M[k].f;return m==null?'–':m<0?'not given':'±'+(f==='d'?'$'+nf(m):f==='n'?nf(m):nf(m,m>0&&m<.1?2:1)+(f==='p'?' points':' years'));}
function sure(k){
  const m=M[k],main=cmp?cols.slice(0,-1):cols.slice(0,1),out=[],say=(t,c)=>out.push(mk('p',t,c)),who=p=>cmp||p.h.kind==='us'?p.short:p.head==='Here'?'Here':p.head;
  const grid=(head,rows)=>{const t=mk('table'),h=mk('tr');for(const x of head)h.append(mk('th',x));t.append(h);for(const r of rows){const q=mk('tr');r.forEach((x,j)=>{const c=mk(j?'td':'th');if(Array.isArray(x)){c.textContent=x[0];c.append(mk('small',x[1]));}else c.textContent=x;q.append(c);});t.append(q);}out.push(t);};
  const states=cols.map(p=>more(p.h)),late=states.some(d=>d===null),lost=states.some(d=>d===false);
  if(m.src!=='fbi'&&(late||lost)){say(lost?'These details did not load. Close this place and open it again.':'Loading…');return out;}
  if(m.src==='acs'){
    const rows=cols.map((p,j)=>({p,v:p.v(k),w:(states[j].m[k]||[])[p.h.i]}));
    grid(['','Estimate','Margin of error'],rows.map(r=>[who(r.p),fmt(k,r.v),r.v==null?'–':margin(k,r.w)]));
    const a=rows[0];
    if(!cmp&&a.v!=null&&a.w>0){say('The real number is probably between '+fmt(k,Math.max(0,a.v-a.w))+' and '+fmt(k,m.f==='p'?Math.min(100,a.v+a.w):a.v+a.w)+' (90% confidence).');
      if(a.w>a.v/2)say('The margin is large next to the number itself, so treat it as a rough idea.');}
    if(cmp)for(let i=0;i<main.length;i++)for(let j=i+1;j<main.length;j++){const a=rows[i],b=rows[j];if(a.v==null||b.v==null||!(a.w>=0&&b.w>=0))continue;
      say(list([main[i].short,main[j].short])+(Math.abs(a.v-b.v)>Math.hypot(a.w,b.w)?' differ by more than the margins of error.':' are too close to call: the gap is within the margins of error.'));}
    if(rows.some(r=>r.v!=null&&r.w===-1))say('“Not given” means the Census Bureau had too few answers, or the number is past the end of its scale.');
    if(rows.some(r=>r.v!=null&&r.w===0))say('±0 means the Census Bureau sets this number from its own population counts.');
    if(!PUBLISHED.has(k))say(k==='dens'?'The margin is for the number of people.':'The Census Bureau publishes margins for the counts behind this percentage. This margin is worked out from those with its own formula.');
    say('U.S. Census Bureau, American Community Survey, 2020 to 2024, table '+TABLE[k]+'.','src');
  }else if(m.src==='fbi'){
    say('These are police reports, not a survey, so there is no margin of error. What to keep in mind:');
    const ul=mk('ul'),li=t=>ul.append(mk('li',t)),from=new Set(),full12=[];li('Crimes nobody reported to the police are not counted.');
    cols.forEach((p,j)=>{const {h,nb}=p,d=states[j],v=p.v(k);
      if(nb){li(nb.n+': counted from '+nb.city+' police records, with 2020 Census populations.'+(k==='violent'?' Rapes are left out.':'')+' The counts run about '+(nb.city==='Minneapolis'?11:22)+'% below the FBI’s for the same crimes.');li('Areas with many visitors look worse than they are for the people who live there.');from.add(nb.city+' police, 2025');}
      else if(h.kind==='t'){li((cmp?p.short+': n':'N')+'obody publishes crime reports for areas this small.');}
      else if(h.kind==='c')li((cmp?p.short+': t':'T')+'he FBI does not publish one rate for a whole county.');
      else if(h.kind==='m'){from.add('FBI, Crime in the United States 2025, Table 8');
        if(v==null)li(p.short+': no full year of reports. The police did not report all 12 months, or the county sheriff covers the city.');
        else{full12.push(p.short);if(h.o.m.pop[h.i]<2500)li(p.short+' is small, so one or two crimes can swing its rate.');if(d&&d.cut&&d.cut[h.i]>2020)li(p.short+': the FBI says the police changed how they report in '+d.cut[h.i]+'.');}}
      else if(d){from.add('FBI, Crime in the United States 2025, Table '+(h.kind==='s'?5:1));const c=d.cov[h.i];li(p.short+': police covering '+nf(c,c%1?1:0)+'% of the people reported. The FBI estimated the rest.'+(d.lim&&d.lim[h.i].includes(2025)?' It says it got limited data from this state.':''));}
    });
    if(full12.length)li(list(full12)+': the police reported all 12 months of 2025.');
    out.push(ul);if(from.size)say([...from].join('. ')+'.','src');
  }else if(m.src==='inj'){
    const have=cols.map((p,j)=>{const d=states[j],h=p.h;return h.kind==='m'||!d.inj?null:{p,l:(d.inj[k][h.kind==='t'?d.g[h.i]:h.i]||[]).slice(-3)};}).filter(q=>q&&q.l.length);
    grid(['',...have.map(q=>who(q.p))],[...['2022','2023','2024'].map((y,i)=>[y,...have.map(q=>{const e=q.l[i];return !e?['–','withheld']:[nf(e[0],1),e.length===3?nf(e[1],1)+' to '+nf(e[2],1):nf(e[1])+(e[1]===1?' death':' deaths')];})])]);
    say('The map shows the average of these three years. There is no published margin for that average.');
    const any=f=>have.some(q=>q.l.some(f));
    if(any(e=>e&&e.length===3))say('A year with 1 to 9 deaths has no exact count. The CDC works out the rate, partly from nearby areas, and gives the range it probably falls in.');
    if(any(e=>!e))say('“Withheld” means there were too few deaths for a reliable rate.');
    if(cols.some(p=>p.h.kind==='t'))say('A small area shares one number with about three neighbors.');
    if(cols.some(p=>p.h.kind==='m'))say('The CDC does not give this by city.');
    say('CDC, Mapping Injury, Overdose, and Violence, from death certificates.','src');
  }else{
    grid(['','Estimate','CDC’s range'],cols.map((p,j)=>{const r=(states[j].ob||[])[p.h.i],v=p.v(k);return [who(p),fmt(k,v),v==null?'–':r?nf(r[0],1)+'% to '+nf(r[1],1)+'%':'not given'];}));
    say('The CDC is 95% confident in this range. It is worked out from a national health survey, not measured in each area.');
    if(cols.some(p=>p.h.kind==='s'||p.h.kind==='us'))say('State and U.S. numbers are averaged from the counties, so they have no published range.');
    say('CDC PLACES, 2025 release.','src');
  }
  return out;
}
