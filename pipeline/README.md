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

zsh pipeline/download.sh                          # about 3 GB into pipeline/raw/
pipeline/.venv/bin/python pipeline/1-areas.py
pipeline/.venv/bin/python pipeline/2-rates.py
zsh pipeline/3-shapes.sh                          # needs pipeline/build/ from step 1
pipeline/.venv/bin/python pipeline/4-pack.py      # writes site/data/
pipeline/.venv/bin/python pipeline/5-check.py
pipeline/.venv/bin/python pipeline/6-details.py   # margins and earlier years, site/data/more/
npm test
```

## The FBI tables, by hand

These two are downloaded by hand. On https://cde.ucr.cjis.gov/LATEST/webapp/#/pages/downloads,
under "Crime in the United States Annual Reports", download these for the newest year:

- **Offenses Known to Law Enforcement:** save its Table 8 as `pipeline/raw/fbi/Table8.xlsx`.
- **CIUS Estimations:** unzip it into `pipeline/raw/fbi/est/`. Only Table 5 is read.

The U.S. totals come from Table 1 and are typed into `2-rates.py` (`us=[...]`): population,
violent crime, killings, rapes, robberies, serious assaults, property crime, burglary,
larceny and car theft.

## Margins of error and earlier years

`6-details.py` writes `site/data/more/`, which the page loads when someone opens a place.

- **Margins.** For dollar amounts and ages the margin is the Census Bureau's own. It
  publishes margins for counts, not for the percentages on the map, so those are worked
  out from its margins with its formula for proportions.
- **Before.** 2015 to 2019 next to 2020 to 2024, which the Census Bureau allows because the
  two do not overlap. Its page on
  [comparing 2024 data](https://www.census.gov/programs-surveys/acs/guidance/comparing-acs-data/2024.html)
  says which topics compare and how to turn 2019 dollars into 2024 dollars.
- **Left out on purpose:** race and Hispanic origin (the questions changed in 2020),
  population, obesity (the CDC says not to), small areas whose borders changed by more than
  2.5%, towns whose land changed by more than 5%, and Connecticut's counties.
- **Crime.** Years the FBI says cannot be compared are left out: 2021 for states and the
  country, any year it got limited data from a state, and the years before a city changed how
  it reports.

## Moving to a new year

Years are written in these places:

- `download.sh`: the Census years in the addresses
- `police.mjs`: `YEARS`
- `2-rates.py`: `YR` (the CDC years that are averaged) and the FBI U.S. totals
- `4-pack.py`: the police years and the year used for neighborhood rates
- `6-details.py`: `DOLLARS`, `Y6`, `CY`, `SY`, and the folders of the older Census tables, which
  have to be five years that do not overlap the new ones
- `site/map.js`, `site/details.js` and `site/measures.js`: the years the page shows people
- `tests/e2e/map.spec.ts` and `tests/e2e/details.spec.ts`: the Keewaydin numbers

Delete the old files from `pipeline/raw/` first, because `download.sh` keeps what is there.
