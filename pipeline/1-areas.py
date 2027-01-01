# Step 1: which towns and small census areas exist, who lives in them, and which
# town or neighborhood each small area is in. Writes build/.

import geopandas as gpd, pandas as pd, sys, os, json, warnings
warnings.filterwarnings('ignore')
M=os.path.dirname(os.path.abspath(__file__)); R=M+'/raw/geo'; B=M+'/build'; os.makedirs(B,exist_ok=True)
TERR={'60','66','69','72','78'}; MCD={'09','23','25','33','34','42','44','50'}
pl=gpd.read_file(f'{R}/cb_2024_us_place_500k.zip'); cs=gpd.read_file(f'{R}/cb_2024_us_cousub_500k.zip')
print(pl.columns.tolist(),cs.columns.tolist()); print(pl.LSAD.value_counts().head(8).to_dict(), cs[cs.STATEFP.isin(MCD)].LSAD.value_counts().to_dict())
pl=pl[~pl.STATEFP.isin(TERR|MCD)]; cs=cs[cs.STATEFP.isin(MCD)&(cs.COUSUBFP!='00000')]
a=pl[['STATEFP','GEOID','NAME','NAMELSAD','LSAD','geometry']].rename(columns={'STATEFP':'st','GEOID':'id','NAME':'name','NAMELSAD':'lsad'}); a['county']=''; a['cdp']=(a.LSAD=='57').astype(int); a['lv']='pl'
b=cs[['STATEFP','GEOID','NAME','NAMELSAD','NAMELSADCO','geometry']].rename(columns={'STATEFP':'st','GEOID':'id','NAME':'name','NAMELSAD':'lsad','NAMELSADCO':'county'}); b['county']=b.county.str.replace(' County',''); b['cdp']=0; b['lv']='cs'
m=pd.concat([a.drop(columns='LSAD'),b],ignore_index=True)
def pops(t):
    d=pd.read_csv(f'{M}/raw/acs/b01003.dat',sep='|',dtype=str,usecols=['GEO_ID','B01003_E001']); d=d[d.GEO_ID.str[:9].isin(['1600000US','0600000US'])]; return pd.Series(d.B01003_E001.values,index=d.GEO_ID.str[9:])
P=pops(0); m['pop']=m.id.map(P).fillna(0).astype(int); m=m[m['pop']>0]
pt=m.geometry.representative_point(); m['x']=pt.x.round(4); m['y']=pt.y.round(4)
print(len(m), m[m.name.isin(['Minneapolis','St. Paul','Elizabeth','Howell'])&m.st.isin(['27','34'])][['id','name','lsad','pop','x','y']])
m.drop(columns='geometry').to_csv(f'{B}/muni.csv',index=False)
g=gpd.GeoDataFrame(m[['st','id','geometry']],geometry='geometry',crs=pl.crs)
t=gpd.read_file(f'{R}/cb_2024_us_tract_500k.zip'); t=t[~t.STATEFP.isin(TERR)&(t.ALAND>0)][['STATEFP','GEOID','NAME','ALAND','NAMELSADCO','geometry']].rename(columns={'STATEFP':'st','GEOID':'id'})
q=gpd.GeoDataFrame(t[['id','st']],geometry=t.geometry.representative_point(),crs=t.crs)
j=gpd.sjoin(q,g[['id','geometry']].rename(columns={'id':'mu'}),predicate='within',how='left').drop_duplicates('id_left' if 'id_left' in q else 'id')
t['mu']=t.id.map(j.set_index('id').mu)
t['x']=q.geometry.x.round(4); t['y']=q.geometry.y.round(4)
print('tracts',len(t),'in a town',t.mu.notna().mean())
# neighbourhoods
nb=gpd.read_file(f'{M}/raw/mplsnb.geojson')[['BDNAME','geometry']].rename(columns={'BDNAME':'name'}); nb['city']='Minneapolis'; nb['key']=nb.name
sp=gpd.read_file(f'{M}/raw/stpnb.geojson')[['planningdistrictname','districtnumber','geometry']].rename(columns={'planningdistrictname':'name','districtnumber':'key'}); sp['city']='St. Paul'; sp['key']=sp.key.astype(str)
nb=pd.concat([nb,sp],ignore_index=True).set_crs(4326,allow_override=True).to_crs(t.crs); nb['geometry']=nb.buffer(0)
bl=gpd.read_file(f'{M}/raw/blk/mnblk.zip',bbox=(-93.45,44.85,-92.95,45.10)); print('blocks',len(bl),bl.COUNTYFP20.value_counts().to_dict()); bp=gpd.GeoDataFrame(bl[['POP20']],geometry=bl.representative_point(),crs=bl.crs).to_crs(t.crs)
h=gpd.sjoin(bp,nb[['geometry']],predicate='within'); nb['pop']=h.groupby('index_right').POP20.sum(); nb['pop']=nb['pop'].fillna(0).astype(int)
print(nb.groupby('city')['pop'].agg(['sum','count'])); print(nb.sort_values('pop')[['name','pop']].head(12).to_string()); print(sorted(nb.name))
q2=q[q.st=='27']; j=gpd.sjoin(q2,nb[['name','geometry']],predicate='within'); t['nb']=t.id.map(j.drop_duplicates('id').set_index('id').name)
pt=nb.representative_point(); nb['x']=pt.x.round(5); nb['y']=pt.y.round(5)
os.makedirs(f'{B}/shp',exist_ok=True)
nb[['name','key','city','pop','x','y','geometry']].to_file(f'{B}/nb.geojson',driver='GeoJSON')
t.drop(columns='geometry').to_csv(f'{B}/tracts.csv',index=False)
for s,gg in t.groupby('st'):
    gg[['id','geometry']].to_file(f'{B}/shp/t{s}.geojson',driver='GeoJSON'); g[g.st==s][['id','geometry']].to_file(f'{B}/shp/m{s}.geojson',driver='GeoJSON')
print('done')
