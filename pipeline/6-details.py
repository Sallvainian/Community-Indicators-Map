# Step 6: how sure each number is, and what it was before. Writes site/data/more/, which
# the page loads when someone opens a place.
#
# In every block: m = margin of error, b = the same number in 2015 to 2019 (money in 2024
# dollars), bm = its margin. A margin of 0 means the Census Bureau sets that number itself,
# and -1 means it could not work one out.
import glob, io, json, math, os, re, zipfile
import numpy as np, pandas as pd, openpyxl, fbi
import warnings; warnings.filterwarnings('ignore')

M = os.path.dirname(os.path.abspath(__file__)); R = M + '/raw'; B = M + '/build'; S = M + '/../site/data/more'
os.makedirs(S, exist_ok=True)
LV = {'0100000US': 'us', '0400000US': 'st', '0500000US': 'co', '0600000US': 'cs', '1400000US': 'tr', '1600000US': 'pl'}
MONEY = {'income', 'rent', 'home'}
# The Census Bureau's figure for turning 2019 dollars into 2024 dollars:
# https://www.census.gov/programs-surveys/acs/guidance/comparing-acs-data/2024.html
DOLLARS = 1.23070782
# The survey changed its questions on race and Hispanic origin in 2020, and is not meant for
# counting people, so these have no "before".
NO_BEFORE = {'white', 'black', 'asian', 'native', 'hisp', 'dens'}

# ---------- Census Bureau ----------
def table(folder, name, cols):
    """The estimates and the published margins of error of some columns of one table."""
    T = name.upper(); use = ['GEO_ID'] + [f'{T}_{x}{c:03d}' for c in cols for x in 'EM']
    d = pd.read_csv(f'{R}/{folder}/{name}.dat', sep='|', usecols=use, dtype={'GEO_ID': str})
    d = d[d.GEO_ID.str[:9].isin(LV)]
    d.index = pd.MultiIndex.from_arrays([d.GEO_ID.str[:9].map(LV), d.GEO_ID.str[9:]])
    d = d.drop(columns='GEO_ID').apply(pd.to_numeric, errors='coerce')
    e = d[[f'{T}_E{c:03d}' for c in cols]]; m = d[[f'{T}_M{c:03d}' for c in cols]]; e.columns = m.columns = cols
    e = e.where(e >= 0)
    return e, m.where(m >= 0).where(m != -555555555, 0)     # -555555555: a fixed number with no sampling error

def add(e, m, cols):
    """A sum and its margin. Of the cells that are 0, only the biggest margin counts, as the Census Bureau advises."""
    e, m = e[cols], m[cols]
    sq = (m ** 2).where(e > 0, 0).sum(axis=1) + (m ** 2).where(e == 0, 0).max(axis=1)
    return e.sum(axis=1, min_count=len(cols)), np.sqrt(sq).where(m.notna().all(axis=1))

def share(top, bottom):
    """A percentage and its margin, by the Census Bureau's formula for proportions."""
    (x, mx), (n, mn) = top, bottom
    n = n.where(n > 0); p = x / n; a = mx ** 2 - (p * mn) ** 2
    return 100 * p, 100 * np.sqrt(a.where(a > 0, mx ** 2 + (p * mn) ** 2)) / n

def survey(folder):
    t = lambda name, cols: table(folder, name, cols)
    V = {}
    pop = t('b01003', [1]); one = lambda q, c: (q[0][c], q[1][c]); V['pop'] = one(pop, 1)
    V['age'] = one(t('b01002', [1]), 1)
    q = t('b03002', [1, 3, 4, 5, 6, 12])
    for k, c in dict(white=3, black=4, native=5, asian=6, hisp=12).items(): V[k] = share(one(q, c), one(q, 1))
    q = t('b05002', [1, 13]); V['foreign'] = share(one(q, 13), one(q, 1))
    q = t('c16001', [1, 2, 3]); e, m = share(one(q, 2), one(q, 1)); V['lang'] = (100 - e, m); V['spanish'] = share(one(q, 3), one(q, 1))
    q = t('b06007', [1, 5, 8]); V['lep'] = share(add(*q, [5, 8]), one(q, 1))
    q = t('b09001', [1]); V['kids'] = share(one(q, 1), one(pop, 1))
    V['income'] = one(t('b19013', [1]), 1)
    q = t('b17001', [1, 2]); V['poverty'] = share(one(q, 2), one(q, 1))
    q = t('b17020', [3, 4, 5, 11, 12, 13]); V['childpov'] = share(add(*q, [3, 4, 5]), add(*q, [3, 4, 5, 11, 12, 13]))
    q = t('b23025', [3, 5]); V['unemp'] = share(one(q, 5), one(q, 3))
    q = t('b22010', [1, 2]); V['snap'] = share(one(q, 2), one(q, 1))
    q = t('b06009', [1, 2, 5, 6]); V['nohs'] = share(one(q, 2), one(q, 1)); V['bach'] = share(add(*q, [5, 6]), one(q, 1))
    V['rent'] = one(t('b25064', [1]), 1); V['home'] = one(t('b25077', [1]), 1)
    q = t('b25003', [1, 3]); V['renters'] = share(one(q, 3), one(q, 1))
    q = t('b25070', [1, 7, 8, 9, 10, 11]); known = (q[0][1] - q[0][11], np.sqrt(q[1][1] ** 2 + q[1][11] ** 2))
    V['burden'] = share(add(*q, [7, 8, 9, 10]), known)
    q = t('b08201', [1, 2]); V['nocar'] = share(one(q, 2), one(q, 1))
    q = t('b27010', [1, 17, 33, 50, 66]); V['unins'] = share(add(*q, [17, 33, 50, 66]), one(q, 1))
    E = pd.DataFrame({k: v[0] for k, v in V.items()}); W = pd.DataFrame({k: v[1] for k, v in V.items()}).reindex(E.index)
    tiny = (E['pop'] < 100) & (E.index.get_level_values(0) != 'us')
    return E.where(~tiny), W.where(~tiny)

NOW, MOE = survey('acs'); OLD, OMOE = survey('acs2019')
D = pd.read_pickle(B + '/values.pkl').sort_index()
KEYS = [k for k in NOW.columns if k != 'pop']
# The margins come from tables with fewer pieces than 2-rates.py adds up, so check they say the same
both = NOW.index.intersection(D.index)
for k in KEYS:
    gap = (NOW.loc[both, k] - D.loc[both, k]).abs().max(); assert gap < 0.01, (k, gap)
print('same estimates as the map:', len(both), 'places')

CAP = {'income': 250000, 'rent': 3500, 'home': 2000000}
for k in MONEY: OLD.loc[OLD[k] > CAP[k], k] = np.nan        # "or more": the real number is not published

# ---------- which places are still the same place ----------
t = pd.read_csv(f'{R}/geo/tract_2010_2020.txt', sep='|', dtype=str, encoding='utf-8-sig').dropna(subset=['GEOID_TRACT_10', 'GEOID_TRACT_20'])
part = t.AREALAND_PART.astype(float)
t['same'] = np.minimum(part / t.AREALAND_TRACT_20.astype(float), part / t.AREALAND_TRACT_10.astype(float))
t = t.sort_values('same').drop_duplicates('GEOID_TRACT_20', keep='last'); t = t[t.same >= 0.975]
OLDTRACT = dict(zip(t.GEOID_TRACT_20, t.GEOID_TRACT_10))
# Connecticut's tracts and towns kept their own numbers but got new county numbers in 2022
ct = pd.Series([i for i in t.GEOID_TRACT_20 if i[:2] == '09']); ct = ct[~ct.str[5:].duplicated(keep=False)]; CT = {i[5:]: i for i in ct}
def old_tract(i): return OLDTRACT.get(CT.get(i[5:], '') if i[:2] == '09' else i)
def land(kind, year):
    z = zipfile.ZipFile(f'{R}/geo2019/gaz_{kind}_{year}.zip'); d = pd.read_csv(z.open(z.namelist()[0]), sep='\t', dtype=str, encoding='latin1')
    d.columns = [c.strip() for c in d.columns]; return d.set_index('GEOID').ALAND.astype(float)
A19 = pd.concat([land('place', 2019), land('cousubs', 2019)]); A24 = pd.concat([land('place', 2024), land('cousubs', 2024)])
CT19 = {i[5:]: i for i in A19.index if len(i) == 10 and i[:2] == '09'}
def old_town(i):
    j = CT19.get(i[5:]) if len(i) == 10 and i[:2] == '09' else i
    a, b = A19.get(j), A24.get(i)
    return j if a and b and abs(b / a - 1) <= 0.05 else None

# ---------- packing ----------
def rnd(k, v, margin=False):
    if v is None or v != v: return None
    if k in MONEY or k == 'dens': return int(round(v))
    return round(float(v), 1 if not margin or v >= 0.1 or v == 0 else 2) or (0.01 if margin and v > 0 else 0)
def block(lv, ids, oldids, area=None):
    """The m, b and bm lists for a list of places."""
    now, moe = NOW.loc[lv].reindex(ids), MOE.loc[lv].reindex(ids); out = {'m': {}, 'b': {}, 'bm': {}}
    oldids = ['-' if j is None else j for j in oldids]; was, wm = OLD.loc[lv].reindex(oldids), OMOE.loc[lv].reindex(oldids)
    for k in KEYS:
        e, m = now[k].tolist(), moe[k].tolist()
        out['m'][k] = [None if x != x else -1 if w != w else rnd(k, w, True) for x, w in zip(e, m)]
        if k in NO_BEFORE: continue
        f = DOLLARS if k in MONEY else 1
        o, w = (was[k] * f).tolist(), (wm[k] * f).tolist()
        out['b'][k] = [None if x != x else rnd(k, y) for x, y in zip(e, o)]
        out['bm'][k] = [None if y is None else -1 if z != z else rnd(k, z, True) for y, z in zip(out['b'][k], w)]
    if area is not None: out['m']['dens'] = [None if p != p else -1 if w != w else rnd('dens', w / a) for p, w, a in zip(now['pop'], moe['pop'], area)]
    return out
def dump(name, o):
    s = json.dumps(o, separators=(',', ':'), ensure_ascii=False); open(f'{S}/{name}.json', 'w').write(s); return len(s)

# ---------- CDC: every year as published, [rate, deaths] or [rate, low, high] where the CDC worked out the rate ----------
IN = {'All_Homicide': 'hom', 'FA_Homicide': 'gun', 'Drug_OD': 'od'}
def deaths(f, years):
    d = pd.read_csv(f'{R}/cdc/{f}.csv', dtype=str)
    if 'type' in d: d = d[d.type == 'year']; d['period'] = d.period.str[:4]
    d = d[d.intent.isin(IN) & d.period.isin(years)]; out = {}
    for r in d.itertuples():
        v = float(r.rate); n = getattr(r, 'count_sup', None) or getattr(r, 'count', None); ci = getattr(r, 'rate_m_ci', None)
        if v < 0: e = None
        else:
            q = re.findall(r'[\d.]+', ci) if isinstance(ci, str) else []
            e = [v, float(q[0]), float(q[1])] if len(q) == 2 else [v, int(n)] if str(n).isdigit() else [v]
        out.setdefault((IN[r.intent], r.geoid), {})[r.period] = e
    return lambda k, i: [out.get((k, i), {}).get(y) for y in years]
Y6 = ['2019', '2020', '2021', '2022', '2023', '2024']; Y3 = Y6[3:]
ds, dc, du, dt = deaths('fpsi-y8tj', Y6), deaths('psx4-wq38', Y6), deaths('t6u2-f84c', Y6), deaths('4day-mt2f', Y3)
groups = pd.read_csv(f'{R}/cdc/4day-mt2f.csv', dtype=str, usecols=['geoid', 'name']).drop_duplicates('geoid')
GROUP = {x.strip(): g for g, n in zip(groups.geoid, groups.name) for x in n.split(',')}

# ---------- CDC PLACES: the 95% range ----------
pair = lambda a, b: [round(float(a), 1), round(float(b), 1)]
def ranges(f, i):
    d = pd.read_csv(f'{R}/cdc/{f}.csv', usecols=[i, 'obesity_crude95ci'], dtype=str).dropna(); return {a: pair(*re.findall(r'[\d.]+', b)) for a, b in zip(d[i], d.obesity_crude95ci)}
ob = ranges('yjkw-uj5s', 'tractfips'), ranges('i46a-9kgh', 'countyfips')
p = pd.read_csv(f'{R}/cdc/place_ob_range.csv', dtype=str).dropna(); obp = {a: pair(b, c) for a, b, c in zip(p.locationid, p.low_confidence_limit, p.high_confidence_limit)}

# ---------- FBI ----------
def rate(v): return None if not v or not v[0] else [None if x != x else round(1000 * x / v[0], 2) for x in (v[1], v[6])]
CY = list(range(2020, 2026)); mun, K = fbi.towns(); city = {}; broke = {}; limited = {}
for y in CY:
    if y == 2025: rows = list(openpyxl.load_workbook(f'{R}/fbi/Table8.xlsx', data_only=True).active.iter_rows(values_only=True))
    else:
        z = zipfile.ZipFile(f'{R}/fbi/years/known-{y}.zip'); n = [x for x in z.namelist() if 'Cuts' not in x and re.search(r'Table_8_.*State_by_City', x)]
        rows = list(openpyxl.load_workbook(io.BytesIO(z.read(n[0])), data_only=True).active.iter_rows(values_only=True))
    note = ' '.join(str(r[0]) for r in rows if r[0] and f'Limited data for {y}' in str(r[0])); limited[y] = [i for n, i in fbi.SN.items() if re.search(rf'(?<!West ){n}\b', note)]
    notes = {m.group(1) for r in rows if r[0] and (m := re.match(r'(\d+) ?[A-Z].*not comparable to previous years', str(r[0]), re.S))}
    found, _ = fbi.match(rows, mun, K); print(y, 'footnotes that break a series:', notes)
    for i, (v, marks) in found.items():
        city.setdefault(i, {})[y] = v
        if notes & set(marks): broke[i] = y
def town_years(i):
    """Violent and property crime per 1,000 people, year by year, without years that can't be compared with the newest."""
    c = city.get(i, {}); now = c.get(2025)
    ok = {y: rate(v) for y, v in c.items() if now and y >= broke.get(i, 0) and 0.8 < v[0] / now[0] < 1.25}
    return [[ok[y][j] if ok.get(y) else None for y in CY] for j in (0, 1)]
# States: not before 2016 (the FBI's file mixes two definitions of rape until then), not 2021
# (the FBI says that year cannot be compared with the others), and no year for which it says it
# got limited data from the state. The country comes from Table 1.
SY = list(range(2016, 2026)); st = {}
rows = list(openpyxl.load_workbook(f'{R}/fbi/states.xlsx', data_only=True).active.iter_rows(values_only=True)); h = {n: i for i, n in enumerate(rows[0])}
AB = {}
for r in rows[1:]:
    if r[h['state_name']] and r[0] in SY and r[0] != 2021:
        i = fbi.state(r[h['state_name']]); pop = r[h['population']]
        if i and i not in limited.get(r[0], []): st.setdefault(i, {})[r[0]] = [round(1000 * float(r[h[c]]) / pop, 2) for c in ('violent_crime', 'property_crime')]
us = {}
for r in openpyxl.load_workbook(glob.glob(f'{R}/fbi/est/CIUS_Table_1_*')[0], data_only=True).active.iter_rows(values_only=True):
    y = str(r[0] or '')[:4]
    if y.isdigit() and re.fullmatch(r'20\d\d\d?', str(r[0])) and int(y) in SY and int(y) != 2021: us[int(y)] = [round(r[3] / 100, 2), round(r[13] / 100, 2)]
years = lambda d: [[d[y][j] if y in d else None for y in SY] for j in (0, 1)]
# How much of each state's population the reporting police departments cover (Table 5)
cover = {}; cur = area = None
for r in openpyxl.load_workbook(glob.glob(f'{R}/fbi/est/CIUS_Table_5_*')[0], data_only=True).active.iter_rows(min_row=4, values_only=True):
    if r[0] and fbi.state(r[0]): cur = fbi.state(r[0])
    if not cur: continue
    if isinstance(r[3], (int, float)) and r[3] > 1000 and 'Total' not in str(r[1]): area = r[3]
    if 'actually reporting' in str(r[2]) and area and isinstance(r[3], (int, float)) and r[3] <= 1: cover.setdefault(cur, []).append((area, r[3])); area = None
pct = lambda v: round(100 * sum(a * b for a, b in v) / sum(a for a, _ in v), 1)
cover_us = pct([x for v in cover.values() for x in v]); cover = {k: pct(v) for k, v in cover.items()}
print('country', cover_us, 'limited data:', {y: len(v) for y, v in limited.items()})
print('reporting, lowest:', sorted(cover.items(), key=lambda z: z[1])[:6], 'states', len(cover))

# ---------- write ----------
U = json.load(open(M + '/../site/data/us.json')); SQ = 2589988.11
sid, cid = U['s']['id'], U['c']['id']
inj = lambda f, ids: {k: [f(k, i) for i in ids] for k in IN.values()}
sb, cb, ub = block('st', sid, sid), block('co', cid, cid), block('us', [''], [''])
sb.update(inj=inj(ds, sid), f=[[years(st.get(i, {}))[j] for i in sid] for j in (0, 1)], cov=[cover.get(i) for i in sid], lim=[[y for y in CY if y != 2021 and i in limited[y]] for i in sid])
cb.update(inj=inj(dc, cid), ob=[ob[1].get(i) for i in cid]); ub.update(inj=inj(du, ['USA']), f=[[years(us)[j]] for j in (0, 1)], cov=[cover_us])
print('us', dump('us', {'s': sb, 'c': cb, 'us': ub}))
tr = pd.read_csv(B + '/tracts.csv', dtype={'id': str}).set_index('id'); total = same = n = 0
for s in sid:
    T = json.load(open(f'{B}/topo/{s}.json'))['objects']; ti = [g['id'] for g in T['t']['geometries']]; mi = [g['id'] for g in T['m']['geometries']] if 'm' in T else []
    have = json.load(open(f'{M}/../site/data/{s}.json')); assert [i[2:] for i in ti] == have['t']['id'] and len(mi) == len(have['m']['n']), s    # same order as the map's file
    old = [old_tract(i) for i in ti]; a = block('tr', ti, old, [x / SQ for x in tr.ALAND.reindex(ti)])
    gs = sorted({GROUP[i] for i in ti if i in GROUP}); gx = {g: i for i, g in enumerate(gs)}
    a.update(same=[int(j is not None) for j in old], ob=[ob[0].get(i) for i in ti], g=[gx.get(GROUP.get(i), -1) for i in ti], inj=inj(dt, gs))
    o = {'t': a}; same += sum(a['same']); n += len(ti)
    if mi:
        old = [old_town(i) for i in mi]; b = block('cs' if len(mi[0]) == 10 else 'pl', mi, old); f = [town_years(i) for i in mi]
        b.update(same=[int(j is not None) for j in old], ob=[obp.get(i) for i in mi], f=[[x[j] if any(q is not None for q in x[j][:-1]) else None for x in f] for j in (0, 1)], cut=[broke.get(i, 0) for i in mi])
        o['m'] = b
    total += dump(s, o)
print('states', round(total / 1e6, 1), 'MB; small areas with unchanged boundaries: %.0f%%' % (100 * same / n))

# ---------- checks ----------
assert abs(ub['b']['income'][0] / DOLLARS - 62843) < 1, ub['b']['income']      # the 2015 to 2019 figure, in 2019 dollars
m = ub['m']; assert m['income'][0] == 166 and m['rent'][0] == 2 and m['home'][0] == 236, m      # as published in B19013, B25064 and B25077
for lv in ('st', 'co', 'tr'): print(lv, 'typical margin:', {k: round(float(MOE.loc[lv][k].median()), 2) for k in ('income', 'poverty', 'childpov', 'unemp', 'nohs', 'unins')})
assert (MOE.drop(columns='pop').min() >= 0).all()
print('cities with a crime history:', sum(1 for i in city if sum(x is not None for x in town_years(i)[0]) > 1), 'series cut short by the FBI:', len(broke))
print('ok')
