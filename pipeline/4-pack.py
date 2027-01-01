# Step 4: packs the numbers and shapes into the files the map loads, site/data/.
import json,sys,os,pandas as pd,numpy as np,geopandas as gpd,warnings,zipfile,io,subprocess,math
warnings.filterwarnings('ignore')
M=os.path.dirname(os.path.abspath(__file__)); B=M+'/build'; S=M+'/../site/data'; os.makedirs(S,exist_ok=True)
D=pd.read_pickle(B+'/values.pkl').sort_index(); F={tuple(k.split('|')):v for k,v in json.load(open(B+'/fbi.json')).items()}
mun=pd.read_csv(B+'/muni.csv',dtype={'st':str,'id':str,'county':str}); tr=pd.read_csv(B+'/tracts.csv',dtype={'st':str,'id':str,'NAME':str,'mu':str})
INT={'pop','income','rent','home'}; KEYS=[c for c in D.columns if c!='pop']
def rnd(k,v):
    if v is None or (isinstance(v,float) and math.isnan(v)): return None
    return int(round(v)) if k in INT or k=='dens' else (round(v,2) if k in('violent','property') else round(float(v),1))
def dump(o,p): 
    s=json.dumps(o,separators=(',',':'),ensure_ascii=False); open(p,'w').write(s); return len(s)
def col(df,k): return [None if pd.isna(x) else rnd(k,x) for x in df[k]]
def crime(key):
    v=F.get(key)
    if not v or not v[0]: return None
    c=lambda x:None if x is None or x!=x else int(x)
    return [c(x) for x in (v[0],v[1],v[2],v[3],v[4],v[5],v[6])]
def rates(c): 
    if not c or not c[0]: return (None,None)
    return tuple(None if x is None else round(1000*x/c[0],2) for x in (c[1],c[6]))
NM={}
st=gpd.read_file(M+'/raw/geo/cb_2024_us_state_5m.zip'); st=st[~st.STATEFP.isin(['60','66','69','72','78'])]
big=st.to_crs(5070).explode(index_parts=False); big['a']=big.area; big=big.sort_values('a').drop_duplicates('STATEFP',keep='last'); pt=big.representative_point().to_crs(4326); big['x']=pt.x.round(3); big['y']=pt.y.round(3); big=big.set_index('STATEFP')
AB=dict(zip(st.STATEFP,st.STUSPS)); SN=dict(zip(st.STATEFP,st.NAME)); SA=dict(zip(st.STATEFP,st.ALAND))
co=gpd.read_file(M+'/raw/geo/cb_2024_us_county_5m.zip'); co=co[~co.STATEFP.isin(['60','66','69','72','78'])]; cp=co.to_crs(5070).representative_point().to_crs(4326); co['x']=cp.x.round(3); co['y']=cp.y.round(3); co=co.set_index('GEOID')
SQ=2589988.11
Dd=D.copy(); al={('st',k):v for k,v in SA.items()}; al.update({('co',k):v for k,v in co.ALAND.items()}); al.update({('tr',k):v for k,v in zip(tr.id,tr.ALAND)}); al[('us','')]=sum(SA.values())
al=pd.Series(al); al.index=pd.MultiIndex.from_tuples(al.index); Dd['dens']=Dd['pop']/(al.reindex(Dd.index)/SQ); KEYS=['dens']+KEYS
# violent & property at state/town level
vt={k:rates(crime(k)) for k in F}
for i,n in enumerate(('violent','property')):
    s=pd.Series({( 'st' if k[0]=='st' else 'us' if k[0]=='us' else ('pl' if len(k[1])==7 else 'cs'),k[1]):v[i] for k,v in vt.items()},dtype=float); s.index=pd.MultiIndex.from_tuples(s.index); Dd[n]=s.reindex(Dd.index)
ALLK=['violent','property']+KEYS
def nice(v):
    if v<=0: return 0
    e=math.floor(math.log10(v)); f=v/10**e; c=[1,1.2,1.5,1.8,2,2.5,3,3.5,4,4.5,5,5.5,6,6.5,7,7.5,8,9,10] if e<5 else [1,1.25,1.5,2,2.5,3,4,5,6,7,8,9,10]
    r=min(c,key=lambda z:abs(z-f))*10**e; return round(r,3) if r<10 else int(round(r))
okm=set(mun[(mun['pop']>=2500)].id)
def sub(l):
    if l=='tr': return Dd.loc['tr']
    if l=='mu': 
        x=pd.concat([Dd.loc['pl'],Dd.loc['cs']]); return x[x.index.isin(okm)]
    return Dd.loc[l]
meta={'us':{k:rnd(k,Dd.loc[('us',''),k]) for k in ALLK},'usc':crime(('us','')),'b':{},'q':{}}
for l,qs in dict(st=[1/6,2/6,3/6,4/6,5/6],co=[.2,.4,.6,.8,.95],tr=[.2,.4,.6,.8,.95],mu=[.2,.4,.6,.8,.95]).items():
    X=sub(l); meta['b'][l]={}; meta['q'][l]={}
    for k in ALLK:
        v=X[k].dropna()
        if len(v)<20: continue
        Q=[float(x) for x in v.quantile(qs)]
        if Q[0]>0 and Q[-1]/Q[0]<8:
            d=(Q[-1]-Q[0])/10; e=10**math.floor(math.log10(d)); stp=min([1,2,2.5,5,10],key=lambda z:abs(z*e-d))*e
            b=sorted({round(round(x/stp)*stp,3) for x in Q}); b=[int(x) if float(x).is_integer() else x for x in b]
        else: b=sorted({nice(x) for x in Q}-{0})
        if l=='mu' and k=='violent': b=[1,2,4,8,16]
        if l=='mu' and k=='property': b=[5,10,20,40,80]
        meta['b'][l][k]=b; meta['q'][l][k]=[rnd(k,x) for x in v.quantile(np.linspace(0,1,51))]
usg=json.load(open(B+'/topo/us.json')); O=usg['objects']
def order(o): 
    ids=[g.get('id') for g in o['geometries']]
    for g in o['geometries']: g.pop('properties',None); g.pop('id',None)
    return ids
ci=order(O['c'])
sids=[g['properties'].get('st') if g.get('properties') else g.get('id') for g in O['s']['geometries']]; order(O['s'])
def block(l,ids,ks): 
    x=Dd.loc[l].reindex(ids); return {k:col(x,k) for k in ks if x[k].notna().any()}
top=mun[mun['pop']>=90000].sort_values('pop',ascending=False)
short=lambda n:n.replace('-Davidson metropolitan government (balance)','').replace('/Jefferson County metro government (balance)','').replace(' (balance)','').replace('Urban Honolulu','Honolulu').replace(' metropolitan government','').replace('-Fayette','').replace('Athens-Clarke County unified government','Athens').replace('Augusta-Richmond County consolidated government','Augusta').replace(' Town','') if True else n
us={'topo':usg,'s':{'id':sids,'n':[SN[i] for i in sids],'ab':[AB[i] for i in sids],'x':[float(big.x[i]) for i in sids],'y':[float(big.y[i]) for i in sids],'pop':[int(D.loc[('st',i),'pop']) for i in sids],'v':block('st',sids,ALLK),'c':[crime(('st',i)) for i in sids]},
 'c':{'id':ci,'n':[co.NAMELSAD[i] for i in ci],'x':[float(co.x[i]) for i in ci],'y':[float(co.y[i]) for i in ci],'pop':[int(D.loc[('co',i),'pop']) for i in ci],'v':block('co',ci,KEYS)},
 'top':[[short(r.name),AB[r.st],r.x,r.y,int(getattr(r,'pop'))] for r in top.itertuples(index=False)]}
print('us',dump(us,S+'/us.json')); print('meta',dump(meta,S+'/meta.json'))
TP=D.loc['tr']['pop']; print('tracts without census figures',len(set(tr.id)-set(TP.index))); mu=mun.set_index('id'); tt=tr.set_index('id'); tot=0
for s in sids:
    T=json.load(open(f'{B}/topo/{s}.json')); o=T['objects']; ti=order(o['t']); mi=order(o['m']) if 'm' in o else []
    ix={m:i for i,m in enumerate(mi)}; x=tt.loc[ti]; y=mu.loc[mi]
    lv='cs' if (len(mi) and len(mi[0])==10) else 'pl'
    out={'topo':T,'t':{'id':[i[2:] for i in ti],'n':x.NAME.tolist(),'m':[ix.get(m,-1) if isinstance(m,str) else -1 for m in x.mu],'pop':[int(v) for v in TP.reindex(ti).fillna(0)],'v':block('tr',ti,KEYS)},
     'm':{'n':[short(n) for n in y.name],'k':[l[len(n):].strip() if l.startswith(n) else '' for n,l in zip(y.name,y.lsad)],'x':y.x.tolist(),'y':y.y.tolist(),'pop':[int(v) for v in y['pop']],'v':block(lv,mi,[k for k in ALLK if k!='dens']) if mi else {},'c':[crime(('mu',i)) for i in mi]}}
    nbs=x.nb if 'nb' in x else None
    if s=='27': out['t']['nb']=[None if pd.isna(v) else v for v in x.nb]
    n=dump(out,f'{S}/{s}.json'); tot+=n
    if s in('27','34','06','48','12'): print(s,n)
print('states total',tot/1e6)
# neighborhoods
C=json.load(open(M+'/raw/crime.json')); nb=gpd.read_file(B+'/nb.geojson')
subprocess.run([M+'/../node_modules/.bin/mapshaper','-quiet','-i',B+'/nb.geojson','name=n','-simplify','weighted','interval=8','keep-shapes','-o',B+'/topo/nb.json','format=topojson','quantization=20000'],check=True)
N=json.load(open(B+'/topo/nb.json')); P=[g['properties'] for g in N['objects']['n']['geometries']]; order(N['objects']['n'])
PRET={'Bryn - Mawr':'Bryn Mawr','King Field':'Kingfield','Lind - Bohanon':'Lind-Bohanon','Near - North':'Near North','Sumner - Glenwood':'Sumner-Glenwood','Webber - Camden':'Webber-Camden','Willard - Hay':'Willard-Hay','Cedar - Isles - Dean':'Cedar-Isles-Dean','Mid - City Industrial':'Mid-City Industrial','Hamline - Midway':'Hamline-Midway','Macalester - Groveland':'Macalester-Groveland','Payne - Phalen':'Payne-Phalen','Summit - University':'Summit-University','Nicollet Island - East Bank':'Nicollet Island-East Bank','Prospect Park - East River Road':'Prospect Park','Battle Creek - Conway - Eastview - Highwood Hills':'Battle Creek-Highwood','West Seventh - Fort Road':'West Seventh',"Steven's Square - Loring Heights":"Steven's Square"}
rows=[]; miss=[]
for p in P:
    c=C['mpls' if p['city']=='Minneapolis' else 'stp']; yr={}
    for y in ('2024','2025','2026'):
        z=c[y].get(p['key'])
        if z is None: miss.append((p['name'],y)); z={}
        yr[y]=[z.get('hom',0),z.get('rob',0),z.get('aslt',0),z.get('burg',0)+z.get('larc',0)+z.get('mvt',0)]
    rows.append(dict(n=PRET.get(p['name'],p['name']),raw=p['name'],city=p['city'],pop=p['pop'],x=p['x'],y=p['y'],c=yr))
print('nb missing',miss); 
vr=[(r['n'],r['pop'],sum(r['c']['2025'][:3]),round(1000*sum(r['c']['2025'][:3])/r['pop'],1)) for r in rows if r['pop']>=500]; vr.sort(key=lambda z:-z[3]); print(vr[:8],vr[-4:]); print([v for v in vr if v[0] in('Midtown Phillips','Howe','Bryn Mawr','North End')])
print('nb',dump({'topo':N,'r':rows},S+'/nb.json'))
w=pd.concat([gpd.read_file(f'{M}/raw/water/{f}') for f in sorted(os.listdir(M+'/raw/water'))]); w=w[w.AWATER>60000][['FULLNAME','AWATER','geometry']]; w['n']=w.FULLNAME.fillna(''); d=w.dissolve('n',aggfunc='sum').reset_index(); d.loc[d.n=='','AWATER']=0; p=d.representative_point(); d['x']=p.x.round(4); d['y']=p.y.round(4); d['a']=d.AWATER
d[['n','x','y','a','geometry']].to_file(B+'/water.geojson',driver='GeoJSON')
subprocess.run([M+'/../node_modules/.bin/mapshaper','-quiet','-i',B+'/water.geojson','name=w','-simplify','weighted','interval=18','-o',B+'/topo/water.json','format=topojson','quantization=30000'],check=True)
W=json.load(open(B+'/topo/water.json')); g=W['objects']['w']['geometries']; L=[[q['properties']['n'],q['properties']['x'],q['properties']['y'],int(q['properties']['a'])] for q in g if q['properties']['n'] and q['properties']['a']>1.2e6]; order(W['objects']['w']); print('water',dump({'topo':W,'l':L},S+'/water.json'),sorted(L,key=lambda z:-z[3])[:8])
R=json.load(open(B+'/topo/roads.json')); print('roads',dump(R,S+'/roads.json'))
z=pd.read_csv(zipfile.ZipFile(M+'/raw/geo/zcta.zip').open('2024_Gaz_zcta_national.txt'),sep='\t',dtype=str); z.columns=[c.strip() for c in z.columns]
mm=mun.sort_values('pop',ascending=False)
sr={'p':[[short(r.name),AB[r.st],round(r.x,3),round(r.y,3),int(getattr(r,'pop')),(r.county if isinstance(r.county,str) else '')] for r in mm.itertuples(index=False)],'z':[[a,round(float(b),3),round(float(c),3)] for a,b,c in zip(z.GEOID,z.INTPTLONG,z.INTPTLAT)]}
print('search',dump(sr,S+'/search.json'))
print(json.dumps({l:{k:meta['b'][l].get(k) for k in ALLK} for l in meta['b']},indent=0)[:6000]); print(meta['us'])
