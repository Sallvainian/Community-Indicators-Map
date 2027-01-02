# Where the data comes from, and who owns it

This lists every outside source behind the map: what it is, which years it covers, how it
is turned into the map's numbers, and what its owner asks of anyone who reuses it. It
describes the files on `main` on January 1, 2027. The terms were read at each source that day.

[`pipeline/README.md`](pipeline/README.md) has the steps for rebuilding the numbers.

## What the MIT license covers

The [MIT license](LICENSE) covers this project's own code and writing. It does not cover
other people's material, and it cannot change their terms. The files in `site/data/` are
built from the sources below, so each source's terms still apply to its part of them.

This page records what the sources say. It is not legal advice.

## The sources

| Source | What the map uses it for | Years | Terms the source gives |
| --- | --- | --- | --- |
| **U.S. Census Bureau**, [American Community Survey](https://www.census.gov/programs-surveys/acs) five-year estimates, 20 tables | Income, work, education, people, housing, health insurance, with their margins of error | 2020 to 2024, and 2015 to 2019 for what came before | No copyright. [Asks to be cited as the source](https://www2.census.gov/geo/pdfs/maps-data/data/tiger/tgrshp2024/TGRSHP2024_TechDoc_Ch1.pdf) (section 1.2) |
| **U.S. Census Bureau**, [map outlines](https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html), highways, lakes, ZIP code list, land areas, and the list matching 2010 and 2020 small areas | Borders, roads, water, search, and telling which places kept their borders | 2024, and 2019 for the older land areas | Free to use, but the Census Bureau **must be credited**. TIGER/Line is its registered trademark. The outline, road and water files say so themselves. The ZIP code, land area and matching lists have no notice of their own |
| **U.S. Census Bureau**, 2020 Census blocks for Minnesota | How many people live in each Minneapolis and St. Paul neighborhood | 2020 | Same as above |
| **CDC PLACES**, 2025 release: [small areas](https://data.cdc.gov/d/yjkw-uj5s), [counties](https://data.cdc.gov/d/i46a-9kgh), [cities](https://data.cdc.gov/d/eav7-hnsx) | Obesity, with the CDC's range for it | 2023 health survey, combined with Census figures | Marked "Public Domain". See [CDC's conditions](#cdc) |
| **CDC Mapping Injury, Overdose, and Violence**: [small areas](https://data.cdc.gov/d/4day-mt2f), [counties](https://data.cdc.gov/d/psx4-wq38), [states](https://data.cdc.gov/d/fpsi-y8tj), [country](https://data.cdc.gov/d/t6u2-f84c) | Killings, killings with a gun, overdose deaths | 2022 to 2024, averaged. Each year from 2019 (small areas: from 2022) for what came before. CDC last updated the files on December 7, 2026 | Marked as a U.S. government work. See [CDC's conditions](#cdc) |
| **FBI**, [Crime in the United States 2025](https://cde.ucr.cjis.gov/LATEST/webapp/#/pages/downloads), Tables 1, 5 and 8, the earlier Table 8s and the estimated crimes file | Violent and property crime for the country, states and cities | 2025. Earlier years: cities from 2020, states and the country from 2016 | The Justice Department says its websites are [public domain unless marked otherwise](https://www.justice.gov/legalpolicies), and likes to be cited. See [what is not settled](#not-settled) |
| **City of Minneapolis**: [crime reports](https://www.arcgis.com/home/item.html?id=68c6de8cf6a047e888ceb6f507010851), [neighborhood outlines](https://www.arcgis.com/home/item.html?id=ea0561bb00a94ba8b286a736464ee326) | Crime by neighborhood | 2024 to 2026 | The city has waived its copyright ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)). It does not promise the data is complete or correct |
| **City of Saint Paul**: [crime reports](https://www.arcgis.com/home/item.html?id=a2ef17136fe84735b469c04975dc3df1), [district outlines](https://www.arcgis.com/home/item.html?id=1228fa76fd4a4d9ca501f22a7178e302) | Crime by neighborhood | 2024 to 2026 | "Public Domain", but anyone who passes the data on **must include the city's disclaimer**. See [Saint Paul](#saint-paul) |
| **Open Sans typeface**, The Open Sans Project Authors | The lettering on the page. Google sends it to the visitor; no copy is kept here | | [SIL Open Font License 1.1](https://github.com/google/fonts/blob/main/ofl/opensans/OFL.txt) |

The tools listed in `package.json` and `pipeline/requirements.txt` have their own licenses.
Most only build and test the map. Two also run sign-in on the live site: Better Auth and jose.
They and the smaller packages they need are all under the MIT license. The Google, GitHub, Apple
and Cloudflare logos on the sign-in card belong to those companies and are not under this
project's license. The
[code of conduct](CODE_OF_CONDUCT.md) is adapted from the Contributor Covenant and is under
CC BY-SA 4.0, not MIT.

## Credits and notices to keep with the data

If you reuse `site/data/`, keep these with it.

### Census Bureau

> Source: U.S. Census Bureau, American Community Survey 5-Year Estimates, 2020 to 2024 and
> 2015 to 2019; 2024 Cartographic Boundary Files; 2024 TIGER/Line® Shapefiles; 2019 and 2024
> Gazetteer Files; 2020 Census, with its list matching 2010 and 2020 census tracts.

### CDC

[CDC's rules for reusing its material](https://www.cdc.gov/other/agencymaterials.html) ask
for credit and for a clear statement that CDC does not endorse the use.

> Source: Centers for Disease Control and Prevention, PLACES, 2025 release.
>
> Source: Centers for Disease Control and Prevention, National Center for Injury Prevention
> and Control, Mapping Injury, Overdose, and Violence Dashboard (data updated December 7,
> 2026). Available at: https://www.cdc.gov/injury-violence-data/data-vis/index.html
>
> Use of this material does not imply endorsement of this project by CDC, ATSDR, HHS or the
> United States Government. The original data is free on the CDC's website. The three-year
> averages and the state and U.S. obesity numbers were calculated by this project, not by CDC.

### FBI

> Source: Federal Bureau of Investigation, Crime in the United States, 2020 to 2025, and
> estimated crimes file, 1979 to 2025.

### Minneapolis

> Source: City of Minneapolis open data. For reference only. The city does not guarantee that
> the data is complete, current or accurate.

### Saint Paul

The city's own words:

> This data are provided to you "as is" and without any warranty as to their performance,
> merchantability, or fitness for any particular purpose. The City of Saint Paul does not
> represent or warrant that the data or the data documentation are error-free, complete,
> current, or accurate. You are responsible for any consequences resulting from your use of
> the data or your reliance on the data. If you transmit or provide the data (or any portion
> of it) to another user, the data must include this disclaimer.

None of these agencies made, checked or endorsed this map.

## How the numbers are made

- **Census measures** are the Census Bureau's estimates, or a percentage worked out from
  two of them. Places with fewer than 100 people show no Census measures except population
  and people per square mile.
- **Killings and overdose deaths** are the plain average of the yearly rates for 2022, 2023
  and 2024. If the CDC held one of those years back, the whole average is left out.
- **Obesity** is the CDC's number for small areas, counties and cities. State and U.S.
  numbers are averages of the county numbers, weighted by how many adults live in each.
- **Violent and property crime** are the FBI's counts divided by the FBI's own population
  for that place. Cities are matched to the Census Bureau's list by name. A match is dropped
  when the two populations are far apart (roughly double or half). The U.S. totals are typed
  in by hand from Table 1.
- **Neighborhood crime** is counted from the two cities' reports. Rapes are left out.
  Neighborhood populations add up the 2020 Census blocks inside each outline.
- **Margins of error** for dollar amounts and ages are the Census Bureau's own. For percentages
  they are worked out from its margins for the counts, with its formula.
- **Earlier years** are shown only where the source says they can be compared. Older dollars are
  turned into 2024 dollars with the Census Bureau's figure.
  [`pipeline/README.md`](pipeline/README.md) lists what is left out and why.
- **Borders, roads and lakes** are simplified so the files stay small.

## How sure the numbers are

- **Census numbers come from a survey.** Small areas can be off by several points. The small
  "i" beside each number gives its margin of error. The margins worked out for percentages have
  not been checked against the Census Bureau's own.
- **Some deaths are estimates.** Where an area had 1 to 9 deaths, the CDC calculates the rate
  with help from nearby areas. It also joins small areas together, so neighbors can share one
  number. 3,972 of the map's 84,094 small areas (4.7%) have no number for killings.
- **Obesity is modeled, not measured.** The CDC estimates it from a health survey and warns
  against using it to judge local programs. Kentucky and Pennsylvania have none.
- **Most places have no FBI number.** 8,582 of the 32,605 cities, towns and other named places
  in the files have one. The FBI counts only the most serious crime in each incident, fills in
  missing reports for its state and U.S. totals, and urges care when comparing years.
- **Neighborhood crime is not comparable with the FBI's.** The site says its counts run about
  11% (Minneapolis) and 22% (St. Paul) below the FBI's for the same crimes. Saint Paul says its
  numbers are not official totals and can change after an investigation.
- **Borders are approximate.** The Census Bureau made its outlines for viewing at a scale of
  1:500,000 and not for measuring. The map lets people zoom in much closer than that, so do
  not use it to decide which side of a line an address is on.

A missing number is shown as gray or "–", never as 0.

## Keeping it up to date

Nothing updates by itself. Someone runs the steps in
[`pipeline/README.md`](pipeline/README.md), about once a year.

| Source | How often the source changes |
| --- | --- |
| Census survey and outlines | Every year |
| CDC PLACES | Yearly releases |
| CDC injury deaths | Every month |
| FBI | Every year, usually late summer or fall |
| Minneapolis crime reports | Every day |
| Saint Paul crime reports | Twice a day |

After a refresh:

1. Run `5-check.py`, which compares the small areas with their state totals. On January 1,
   2027 it passed: the small areas held 99.6% to 100% of each state's people.
2. Read each source's terms again, and update the years, dates and credits on this page.
3. Update the "Where the numbers come from" text in `site/measures.js`.

## Not settled

These need a decision or could not be confirmed.

- **The data files carry no notices.** Saint Paul's disclaimer and CDC's statements are on this
  page and in the map's "i" panel, but not inside the files in `site/data/`.
- **FBI terms.** The FBI's own legal page could not be opened (it refused the request), and no
  terms came with the tables. The entry above rests on the Justice Department's policy.
- **Download dates.** The scripts do not record them. The files on the maintainer's computer
  are dated January 1, 2027.
- **The 11% and 22% figures** are from the site's own text and were not worked out again here.
