# Step 2: every rate for every place, from the Census Bureau, CDC and FBI files.
# Writes build/values.pkl and build/fbi.json.

import pandas as pd, numpy as np, json, re, sys, os, glob, openpyxl, warnings
import geopandas as gpd
warnings.filterwarnings('ignore')
M=os.path.dirname(os.path.abspath(__file__)); R=M+'/raw'; B=M+'/build'; os.makedirs(B,exist_ok=True)
TERR={'60','66','69','72','78'}
LV={'0100000US':'us','0400000US':'st','0500000US':'co','0600000US':'cs','1400000US':'tr','1600000US':'pl'}
def acs(t,cols):
    d=pd.read_csv(f'{R}/acs/{t}.dat',sep='|',usecols=['GEO_ID']+[f'{t.upper()}_E{c:03d}' for c in cols],dtype={'GEO_ID':str})
    d=d[d.GEO_ID.str[:9].isin(LV)]
    d['lv']=d.GEO_ID.str[:9].map(LV); d['id']=d.GEO_ID.str[9:]
    d=d[~((d.lv!='us')&d.id.str[:2].isin(TERR))].set_index(['lv','id']).drop(columns='GEO_ID')
    d.columns=cols; return d.apply(pd.to_numeric,errors='coerce').where(lambda x:x>=0)
V={}
pop=acs('b01003',[1])[1]; V['pop']=pop
def pct(n,d): 
    return (100*n/d.where(d>0))
V['age']=acs('b01002',[1])[1]
x=acs('b03002',[1,3,4,5,6,12]); 
for k,c in dict(white=3,black=4,native=5,asian=6,hisp=12).items(): V[k]=pct(x[c],x[1])
x=acs('b05002',[1,13]); V['foreign']=pct(x[13],x[1])
lc=list(range(5,39,3)); x=acs('c16001',[1,2,3]+lc); V['lang']=pct(x[1]-x[2],x[1]); V['spanish']=pct(x[3],x[1]); V['lep']=pct(x[lc].sum(axis=1),x[1])
x=acs('b09001',[1]); V['kids']=pct(x[1],pop.reindex(x.index))
V['income']=acs('b19013',[1])[1]
x=acs('b17001',[1,2]); V['poverty']=pct(x[2],x[1])
x=acs('b17020',[3,4,5,11,12,13]); V['childpov']=pct(x[[3,4,5]].sum(axis=1),x.sum(axis=1))
x=acs('b23025',[3,5]); V['unemp']=pct(x[5],x[3])
x=acs('b22010',[1,2]); V['snap']=pct(x[2],x[1])
x=acs('b15003',list(range(1,26))); V['nohs']=pct(x[list(range(2,17))].sum(axis=1),x[1]); V['bach']=pct(x[[22,23,24,25]].sum(axis=1),x[1])
V['rent']=acs('b25064',[1])[1]; V['home']=acs('b25077',[1])[1]
x=acs('b25003',[1,3]); V['renters']=pct(x[3],x[1])
x=acs('b25070',list(range(1,12))); V['burden']=pct(x[[7,8,9,10]].sum(axis=1),x[1]-x[11])
x=acs('b08201',[1,2]); V['nocar']=pct(x[2],x[1])
x=acs('b27010',[1,17,33,50,66]); V['unins']=pct(x[[17,33,50,66]].sum(axis=1),x[1])
D=pd.DataFrame(V)
small=(D['pop']<100)
for c in D.columns:
    if c!='pop': D.loc[small&(D.index.get_level_values(0)!='us'),c]=np.nan
# --- CDC PLACES obesity
def put(lv,s,k):
    ix=pd.MultiIndex.from_product([[lv],s.index]); s=pd.Series(s.values,index=ix); D.loc[:,k]=D[k] if k in D else np.nan
    i=D.index.intersection(ix); D.loc[i,k]=s[i].values; return len(i),len(s)
t=pd.read_csv(f'{R}/cdc/yjkw-uj5s.csv',usecols=['tractfips','obesity_crudeprev'],dtype=str).set_index('tractfips').obesity_crudeprev.astype(float)
print('obesity tracts',put('tr',t[~t.index.str[:2].isin(TERR)],'obesity'), 'missing vals',t.isna().sum())
c=pd.read_csv(f'{R}/cdc/i46a-9kgh.csv',usecols=['countyfips','stateabbr','totalpop18plus','obesity_crudeprev'],dtype=str); c['o']=c.obesity_crudeprev.astype(float); c['w']=c.totalpop18plus.str.replace(',','').astype(float)
print('obesity counties',put('co',c.set_index('countyfips').o,'obesity'),'states missing',sorted(c[c.o.isna()].stateabbr.unique()))
c=c[c.o.notna()&c.w.notna()&(c.countyfips.str.len()==5)]; c['s']=c.countyfips.str[:2]
put('st',c.groupby('s').apply(lambda g:(g.o*g.w).sum()/g.w.sum()),'obesity'); D.loc[('us',''),'obesity']=(c.o*c.w).sum()/c.w.sum()
p=pd.read_csv(f'{R}/cdc/place_ob.csv',dtype=str).dropna().drop_duplicates('locationid').set_index('locationid').data_value.astype(float); print('obesity places',put('pl',p,'obesity'))
# --- CDC injury deaths, mean of 2022-2024 yearly rates
IN={'All_Homicide':'hom','FA_Homicide':'gun','Drug_OD':'od'}; YR=['2022','2023','2024']
def inj(f,trs=False):
    d=pd.read_csv(f'{R}/cdc/{f}.csv',dtype=str); 
    if 'type' in d: d=d[d.type=='year']; d['period']=d.period.str[:4]
    d=d[d.intent.isin(IN)&d.period.isin(YR)]; d['rate']=d.rate.astype(float)
    k=d.geoid+d.intent; bad=set(k[d.rate<0]); print(f,'areas with a withheld year',len(bad)); d=d[~k.isin(bad)]   # -999 means CDC withheld the rate
    return d
s=inj('fpsi-y8tj').groupby(['intent','geoid']).rate.agg(['mean','count']); co=inj('psx4-wq38'); cg=co.groupby(['intent','geoid']).rate.agg(['mean','count'])
n=inj('t6u2-f84c').groupby('intent').rate.agg(['mean','count']); print(n)
tr=inj('4day-mt2f'); tr=tr.assign(t=tr.name.str.split(', ')); g=tr.groupby(['intent','geoid']).agg(rate=('rate','mean'),n=('rate','count'),t=('t','first')).reset_index()
print('groups',g.geoid.nunique(),'tracts per group',g[g.intent=='All_Homicide'].t.str.len().describe().to_dict())
for a,k in IN.items():
    print(k,'st',put('st',s.loc[a]['mean'],k),'co',put('co',cg.loc[a]['mean'],k)); D.loc[('us',''),k]=n.loc[a,'mean']
    e=g[g.intent==a].explode('t'); e['t']=e.t.str.strip(); print(k,'tr',put('tr',e.drop_duplicates('t').set_index('t').rate,k))
# --- FBI
SN={r.NAME:r.STATEFP for r in gpd.read_file(f'{R}/geo/cb_2024_us_state_5m.zip').itertuples() if r.STATEFP not in TERR}
fips={k.lower():v for k,v in SN.items()}
def num(v): 
    try: return float(str(v).replace(',',''))
    except: return np.nan
ws=openpyxl.load_workbook(glob.glob(f'{R}/fbi/est/CIUS_Table_5_*')[0],data_only=True).active
CR={}; cur=None
for r in ws.iter_rows(values_only=True):
    if r[0] and re.sub(r'[\d, ]+$','',str(r[0])).strip().lower() in fips: cur=fips[re.sub(r'[\d, ]+$','',str(r[0])).strip().lower()]
    if cur and any(str(c).strip().startswith('State Total') or (str(c).strip()=='Total' and cur=='11') for c in r if c is not None):
        v=[num(c) for c in r if c is not None and not np.isnan(num(c))]; CR.setdefault(('st',cur),v)
print('fbi states',len(CR),set(SN.values())-{k[1] for k in CR}, CR[('st','27')], CR.get(('st','11')))
mun=pd.read_csv(f'{B}/muni.csv',dtype=str)
def nk(s): 
    s=s.lower().replace('saint ','st. ').replace('ste. ','sainte ').replace('’',"'"); s=re.sub(r'\(.*?\)','',s); return re.sub(r"[^a-z0-9]","",s)
K={}
for r in mun.itertuples():
    K.setdefault((r.st,nk(r.lsad)),[]).append(r); K.setdefault((r.st,nk(r.name)),[]).append(r)
AL={('32','Las Vegas Metropolitan Police Department'):'Las Vegas',('37','Charlotte-Mecklenburg'):'Charlotte',('15','Honolulu'):'Urban Honolulu',('47','Metropolitan Nashville Police Department'):'Nashville-Davidson metropolitan government (balance)',('21','Louisville Metro'):'Louisville/Jefferson County metro government (balance)',('21','Lexington'):'Lexington-Fayette',('13','Athens-Clarke County'):'Athens-Clarke County unified government (balance)',('06','Ventura'):'San Buenaventura (Ventura)',('34','Camden County Police Department'):'Camden',('25','Weymouth'):'Weymouth Town',('25','Barnstable'):'Barnstable Town',('25','Amherst'):'Amherst Town'}
WIDE={}
ws=openpyxl.load_workbook(f'{R}/fbi/Table8.xlsx',data_only=True).active; st=None; tot=mp=0; miss=[]; nm=0
for r in ws.iter_rows(min_row=5,values_only=True):
    if r[0]: st=fips.get(re.sub(r'[\d, ]+$','',str(r[0])).strip().lower(),None)
    if not st or not r[1] or np.isnan(num(r[2])): continue
    c=re.sub(r'\d+(, ?\d+)*$','',str(r[1])).strip(); cty=None
    m=re.match(r'(.+?), (.+?) County$',c); 
    if m: c,cty=m.groups()
    P=num(r[2]); tot+=P; al=AL.get((st,c)); cand=K.get((st,nk(c)),[]) if not al else [x for x in mun.itertuples() if x.st==st and (x.name==al or x.lsad==al or x.lsad.startswith(al) or nk(x.name)==nk(al))]
    if not cand and c.endswith(' Township'): cand=[x for x in K.get((st,nk(c[:-9])),[]) if 'township' in x.lsad.lower()]
    if not cand: 
        for suf in (' City',' Town',' Village',' Borough'):
            if c.endswith(suf): cand=cand or K.get((st,nk(c[:-len(suf)])),[])
        if not cand: cand=K.get((st,nk(c+' city')),[])
    cand=list({x.id:x for x in cand}.values())
    if cty and len(cand)>1: cand=[x for x in cand if nk(str(x.county))==nk(cty)] or cand
    if len(cand)>1:
        cand=sorted(cand,key=lambda x:abs(float(x.pop or 0)-P))
    if al: print('alias',c,'->',[(x.id,x.lsad,x.pop) for x in cand[:3]])
    if cand and P>0 and (al or 0.5<(float(cand[0].pop or 0)+50)/(P+50)<2):
        k=('mu',cand[0].id); v=[P]+[num(z) for z in r[3:12]]
        if k not in CR: CR[k]=v; mp+=P; nm+=1; continue
    miss.append((P,st,c,[(x.name,x.pop) for x in cand[:2]]))
print('fbi cities matched',nm,'of',nm+len(miss),'pop share',round(mp/tot,4)); print(sorted(miss,reverse=True,key=lambda z:z[0])[:40])
us=[341784857,1119768,14085,123332,168927,813424,5245768,661800,3910502,673466]; CR[('us','')]=us
json.dump({f'{a}|{b}':v for (a,b),v in CR.items()},open(f'{B}/fbi.json','w'))
assert (D.drop(columns=['pop']).min()>=0).all(), D.min()
pc=[c for c in D.columns if c not in('pop','age','income','rent','home','hom','gun','od')]; assert (D[pc].max()<=100.01).all(), D[pc].max()
D.to_pickle(f'{B}/values.pkl'); print(D.shape); print(D.loc[[('us',''),('st','27'),('co','27053'),('pl','2743000'),('tr','27053125800'),('tr','27053109000'),('tr','34039030600')]].T.round(1).to_string())
