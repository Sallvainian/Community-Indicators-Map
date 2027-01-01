# Step 5: adds the small areas up and compares them with the state totals. A source
# that changes how it writes "no number" (the CDC uses -999) shows up here.
import os, sys
import pandas as pd

D = pd.read_pickle(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build/values.pkl'))
small, states = D.loc['tr'], D.loc['st']
by_state = small.index.str[:2]
bad = []

if (D.drop(columns='pop').min() < 0).any():
    bad.append('a rate is below zero')

people = small['pop'].groupby(by_state).sum() / states['pop']
print('people in small areas / people in the state: %.3f to %.3f' % (people.min(), people.max()))
if people.min() < 0.99 or people.max() > 1.001:
    bad.append('the small areas do not add up to the state populations')

# The CDC estimates and leaves out small counts, so these never match exactly.
# They ran from 0.28 to 1.13 on the 2022 to 2024 numbers.
for key, name in {'hom': 'killings', 'gun': 'killings with a gun', 'od': 'overdose deaths'}.items():
    x = small[small[key].notna()]
    g = x.index.str[:2]
    rate = (x[key] * x['pop']).groupby(g).sum() / x['pop'].groupby(g).sum()
    r = (rate / states[key]).dropna()
    print('%s, small areas / state: %.2f (%s) to %.2f (%s)' % (name, r.min(), r.idxmin(), r.max(), r.idxmax()))
    if r.min() < 0.2 or r.max() > 1.3:
        bad.append(name + ' in the small areas are far from the state rate')

print('\n'.join('PROBLEM: ' + b for b in bad) or 'ok')
sys.exit(bool(bad))
