# Building the map's numbers

These scripts download the official files and turn them into `site/data/`. They only
need to run when a source publishes new numbers, about once a year. The FBI is usually
the last one, in late summer or fall.

[DATA_SOURCES.md](../DATA_SOURCES.md) says what each source allows, how the numbers are made
and how sure they are. Update it after every rebuild.

```bash
npm ci
python3 -m venv pipeline/.venv
pipeline/.venv/bin/pip install -r pipeline/requirements.txt

zsh pipeline/download.sh                          # about 1.7 GB into pipeline/raw/
pipeline/.venv/bin/python pipeline/1-areas.py
pipeline/.venv/bin/python pipeline/2-rates.py
zsh pipeline/3-shapes.sh                          # needs pipeline/build/ from step 1
pipeline/.venv/bin/python pipeline/4-pack.py      # writes site/data/
pipeline/.venv/bin/python pipeline/5-check.py
npm test
```

## The FBI tables, by hand

The FBI has no direct link. On https://cde.ucr.cjis.gov/LATEST/webapp/#/pages/downloads,
under "Crime in the United States Annual Reports", download these for the newest year:

- **Offenses Known to Law Enforcement:** save its Table 8 as `pipeline/raw/fbi/Table8.xlsx`.
- **CIUS Estimations:** unzip it into `pipeline/raw/fbi/est/`. Only Table 5 is read.

The U.S. totals come from Table 1 and are typed into `2-rates.py` (`us=[...]`): population,
violent crime, killings, rapes, robberies, serious assaults, property crime, burglary,
larceny and car theft.

## Moving to a new year

Years are written in these places:

- `download.sh`: the Census years in the addresses
- `police.mjs`: `YEARS`
- `2-rates.py`: `YR` (the CDC years that are averaged) and the FBI U.S. totals
- `4-pack.py`: the police years and the year used for neighborhood rates
- `site/map.js` and `site/measures.js`: the years the page shows people
- `tests/e2e/map.spec.ts`: the Andersen numbers

Delete the old files from `pipeline/raw/` first, because `download.sh` keeps what is there.
