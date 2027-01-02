# Finds the town each row of the FBI's Table 8 belongs to. Used by 2-rates.py for the
# newest year and by 6-details.py for the earlier ones.
import os, re
import numpy as np, pandas as pd, geopandas as gpd

M = os.path.dirname(os.path.abspath(__file__))
TERR = {'60', '66', '69', '72', '78'}
SN = {r.NAME: r.STATEFP for r in gpd.read_file(M + '/raw/geo/cb_2024_us_state_5m.zip').itertuples() if r.STATEFP not in TERR}
fips = {k.lower(): v for k, v in SN.items()}
state = lambda c: fips.get(re.sub(r'[\d, ]+$', '', str(c)).strip().lower())

def num(v):
    try: return float(str(v).replace(',', ''))
    except ValueError: return np.nan

def nk(s):
    s = s.lower().replace('saint ', 'st. ').replace('ste. ', 'sainte ').replace('’', "'")
    return re.sub(r'[^a-z0-9]', '', re.sub(r'\(.*?\)', '', s))

# Names the FBI and the Census Bureau write too differently to match
AL = {('32', 'Las Vegas Metropolitan Police Department'): 'Las Vegas', ('37', 'Charlotte-Mecklenburg'): 'Charlotte', ('15', 'Honolulu'): 'Urban Honolulu',
      ('47', 'Metropolitan Nashville Police Department'): 'Nashville-Davidson metropolitan government (balance)',
      ('21', 'Louisville Metro'): 'Louisville/Jefferson County metro government (balance)', ('21', 'Lexington'): 'Lexington-Fayette',
      ('13', 'Athens-Clarke County'): 'Athens-Clarke County unified government (balance)', ('06', 'Ventura'): 'San Buenaventura (Ventura)',
      ('34', 'Camden County Police Department'): 'Camden', ('25', 'Weymouth'): 'Weymouth Town', ('25', 'Barnstable'): 'Barnstable Town', ('25', 'Amherst'): 'Amherst Town'}

def towns():
    mun = pd.read_csv(M + '/build/muni.csv', dtype=str)
    K = {}
    for r in mun.itertuples():
        K.setdefault((r.st, nk(r.lsad)), []).append(r); K.setdefault((r.st, nk(r.name)), []).append(r)
    return mun, K

def match(rows, mun, K):
    """{town id: ([people, violent, killings, rapes, robberies, assaults, property, burglary, larceny, car theft], [footnote numbers])}"""
    out = {}; miss = []; tot = mp = 0; st = None
    for r in rows:
        if r[0]: st = state(r[0])
        if not st or not r[1] or np.isnan(num(r[2])): continue
        marks = re.search(r'(\d+(?:, ?\d+)*)$', str(r[1]).strip()); marks = re.findall(r'\d+', marks.group(1)) if marks else []
        c = re.sub(r'\d+(, ?\d+)*$', '', str(r[1]).strip()).strip(); cty = None
        m = re.match(r'(.+?), (.+?) County$', c)
        if m: c, cty = m.groups()
        P = num(r[2]); tot += P; al = AL.get((st, c))
        cand = K.get((st, nk(c)), []) if not al else [x for x in mun.itertuples() if x.st == st and (x.name == al or x.lsad == al or x.lsad.startswith(al) or nk(x.name) == nk(al))]
        if not cand and c.endswith(' Township'): cand = [x for x in K.get((st, nk(c[:-9])), []) if 'township' in x.lsad.lower()]
        if not cand:
            for suf in (' City', ' Town', ' Village', ' Borough'):
                if c.endswith(suf): cand = cand or K.get((st, nk(c[:-len(suf)])), [])
            if not cand: cand = K.get((st, nk(c + ' city')), [])
        cand = list({x.id: x for x in cand}.values())
        if cty and len(cand) > 1: cand = [x for x in cand if nk(str(x.county)) == nk(cty)] or cand
        if len(cand) > 1: cand = sorted(cand, key=lambda x: abs(float(x.pop or 0) - P))
        if cand and P > 0 and (al or 0.5 < (float(cand[0].pop or 0) + 50) / (P + 50) < 2) and cand[0].id not in out:
            out[cand[0].id] = ([P] + [num(z) for z in r[3:12]], marks); mp += P; continue
        miss.append((P, st, c, [(x.name, x.pop) for x in cand[:2]]))
    print('fbi cities matched', len(out), 'of', len(out) + len(miss), 'pop share', round(mp / tot, 4))
    return out, miss
