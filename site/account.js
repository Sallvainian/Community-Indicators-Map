'use strict';
/* Signing in and saved places. worker/index.ts answers the /api/ requests. The map works without any of this. */
(()=>{
const dlg=$('signin'),box=$('account'),err=dlg.querySelector('.err'),buttons=[...dlg.querySelectorAll('[data-provider]')];
let user=null,naming=null,typed=null,saving=false,trouble='',rolled=false;   // naming: the spot being given a name before it is saved; typed: the name so far; rolled: the list is rolled up

async function api(method,path,body){
  const r=await fetch('/api/'+path,{method,headers:body?{'content-type':'application/json'}:{},body:body&&JSON.stringify(body)});
  if(!r.ok)throw Object.assign(Error(r.status),{status:r.status});
  return r.json();
}
const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const button=(text,cls,onclick)=>{const b=make('button',text,cls);b.type='button';b.onclick=onclick;return b;};

/* ---------- the sign-in card ---------- */
function openCard(message){
  err.textContent=message||'';err.hidden=!message;
  for(const b of buttons)b.disabled=false;
  if(!dlg.open)dlg.showModal();
}
for(const b of buttons)b.onclick=async()=>{
  for(const o of buttons)o.disabled=true;
  try{location.href=(await api('POST','auth/sign-in/social',{provider:b.dataset.provider,callbackURL:'/',errorCallbackURL:'/?signin=failed'})).url;}
  catch(e){console.error(e);openCard('That did not work. Please try again.');}
};
addEventListener('pageshow',()=>{for(const b of buttons)b.disabled=false;});   // after the browser's back button
dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close();});

/* ---------- the list in the side panel ---------- */
function list(){
  box.textContent='';box.hidden=false;
  if(!user){box.append(button('Sign in','in',()=>openCard()),make('p','Save places and see them on all your devices.'));return;}
  const top=make('div',null,'top'),out=button('Sign out','link',signOut);out.title='Signed in as '+user.email;
  const h=make('h2'),fold=button('Your places'+(places.length?' ('+places.length+')':''),'tog',()=>{rolled=!rolled;list();box.querySelector('.tog').focus();});
  fold.setAttribute('aria-expanded',!rolled);h.append(fold);top.append(h,out);box.append(top);if(rolled)return;
  if(!places.length){box.append(make('p','Click a place on the map, then “Save”. Only you can see this list.'));return;}
  const rows=make('ul');for(const p of places){
    const row=make('li'),x=button('×','del',()=>remove(p).catch(e=>{console.error(e);toast('That did not work. Please try again.');}));
    x.setAttribute('aria-label','Remove '+p.name);x.title='Remove';const name=button(p.name,'name',()=>show(p));name.title=p.name;row.append(name,x);rows.append(row);
  }
  box.append(rows);
}
function refresh(){list();if(sel)card();redraw();}

/* ---------- removing, and taking it back ---------- */
let hide=0;
function toast(text,undo){
  const el=$('toast');clearTimeout(hide);el.textContent=text;el.hidden=false;
  if(undo){const b=button('Undo','',undo);el.append(b);b.focus({preventScroll:true});}
  hide=setTimeout(()=>{el.hidden=true;},8000);
}
async function remove(p){
  await api('DELETE','places/'+p.id);
  const at=places.indexOf(p);places=places.filter(q=>q!==p);refresh();
  toast('Removed “'+p.name+'”.',async()=>{
    $('toast').hidden=true;
    try{places.splice(at,0,await api('POST','places',{kind:p.kind,name:p.name,lng:p.lng,lat:p.lat}));refresh();}
    catch(e){console.error(e);toast('That did not work. Please try again.');}
  });
}
async function signOut(){
  try{await api('POST','auth/sign-out',{});user=null;places=[];naming=null;refresh();}
  catch(e){console.error(e);}
}
function show(p){
  if(!US)return;if(innerWidth<=760)showPanel(false);
  const X=PX(p.lng),Y=PY(p.lat),up=W<=760?.03:0;pendingPick=null;
  if(p.kind==='c'||p.kind==='s'){
    const county=p.kind==='c',at=county?US.c:US.s,i=at.x.findIndex((x,k)=>round(x)===p.lng&&round(at.y[k])===p.lat);
    if(i>=0)choose({kind:p.kind,i,G:US.G,s:(county?US.C:US.S)[i],X,Y});
    go(p.lng,p.lat,county?9.2:6.6,true);return;
  }
  choose(null);pendingPick={X,Y,label:p.kind==='t'?p.name:undefined,city:p.kind==='m'};
  go(p.lng,p.lat-up,p.kind==='m'?11.3:12.2,true);tryPick();
}

/* ---------- saving from the details card ---------- */
const round=v=>Math.round(v*1e6)/1e6;
function spot(h){                           // a city, county or state keeps its center; a small area keeps the exact point
  const at={m:h.o&&h.o.m,c:US.c,s:US.s}[h.kind];
  return at?{lng:round(at.x[h.i]),lat:round(at.y[h.i])}:{lng:round(h.X/256*360-180),lat:round(LAT(h.Y))};
}
saveRow=(h,title)=>{
  const at=spot(h),key=h.kind+at.lng+','+at.lat,saved=places.find(p=>p.kind===h.kind&&p.lng===at.lng&&p.lat===at.lat),row=make(naming===key?'form':'div',null,'save');
  const done=()=>{naming=typed=null;trouble='';refresh();};
  const failed=e=>{
    console.error(e);
    if(e.status===401){user=null;places=[];naming=null;refresh();openCard('You were signed out. Sign in again to save.');return;}
    trouble=e.status===409?'Your list is full. Remove a place first.':'That did not save. Please try again.';card();
  };
  const add=name=>{if(saving)return;saving=true;api('POST','places',{kind:h.kind,name,...at}).then(p=>{places.push(p);done();},failed).finally(()=>{saving=false;});};   // a second click must not save it twice
  if(saved){
    const b=button('★ Saved','',()=>{trouble='';remove(saved).catch(failed);});
    b.setAttribute('aria-pressed','true');b.title='Remove from your places';row.append(b);
  }else if(naming===key){
    const i=make('input'),ok=make('button','Save');i.value=typed??title;i.maxLength=100;i.oninput=()=>{typed=i.value;};i.setAttribute('aria-label','Name for this place');
    row.onsubmit=e=>{e.preventDefault();const name=i.value.trim();if(name)add(name);};
    i.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();naming=typed=null;card();}};
    row.append(i,ok);requestAnimationFrame(()=>{i.focus();if(typed===null)i.select();});
  }else row.append(button('☆ Save','',()=>{
    trouble='';if(!user){openCard();return;}
    if(h.kind!=='t'||h.label){add(title);return;}
    naming=key;typed=null;card();
  }));
  for(const e of row.querySelectorAll('button,input'))e.dataset.f='save';   // so card() puts the keyboard back here after a redraw
  const note=trouble&&make('span',trouble,'bad');
  return note?[row,note]:[row];
};
const hook=saveRow;saveRow=null;            // off until we know someone can sign in

/* ---------- start ---------- */
(async()=>{
  const back=new URLSearchParams(location.search).get('signin');
  if(back)history.replaceState(null,'',location.pathname);
  let me;try{me=await api('GET','me');}catch(e){console.error(e);return;}
  if(!me.providers.length)return;
  for(const b of buttons)b.hidden=!me.providers.includes(b.dataset.provider);
  user=me.user;places=me.places;saveRow=hook;refresh();
  if(back&&!user)openCard('You were not signed in. Please try again.');
})();
})();
