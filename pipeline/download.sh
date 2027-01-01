#!/bin/zsh
# Downloads the official files into raw/ (about 1.7 GB). Files already there are
# kept, so it can be run again after a failure. The FBI tables have no direct
# link: see README.md.
HERE=${0:A:h}; mkdir -p "$HERE"/raw/{acs,geo,cdc,blk,water,fbi}; cd "$HERE/raw"
bad=0
grab() { [ -s "$1" ] && return; curl -fsSL --retry 3 -m 900 -o "$1.part" "$2" && mv "$1.part" "$1" && echo "ok   $1" || { echo "FAIL $1"; bad=1; }; }

# Census Bureau, American Community Survey five-year tables
for t in b01003 b01002 b03002 b05002 c16001 b09001 b19013 b17001 b17020 b23025 b22010 b15003 b25064 b25077 b25003 b25070 b08201 b27010; do
  grab acs/$t.dat https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/acsdt5y2024-$t.dat
done
# Census Bureau outlines, highways, ZIP codes, lakes, and 2020 city blocks
for g in cb_2024_us_tract_500k cb_2024_us_county_5m cb_2024_us_state_5m cb_2024_us_place_500k cb_2024_us_cousub_500k; do
  grab geo/$g.zip https://www2.census.gov/geo/tiger/GENZ2024/shp/$g.zip
done
grab geo/roads.zip https://www2.census.gov/geo/tiger/TIGER2024/PRIMARYROADS/tl_2024_us_primaryroads.zip
grab geo/zcta.zip https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_zcta_national.zip
grab blk/mnblk.zip https://www2.census.gov/geo/tiger/TIGER2020/TABBLOCK20/tl_2020_27_tabblock20.zip
for f in 27003 27019 27037 27053 27123 27139 27163; do
  grab water/$f.zip https://www2.census.gov/geo/tiger/TIGER2024/AREAWATER/tl_2024_${f}_areawater.zip
done
# CDC: PLACES (obesity) for small areas and counties, then injury deaths for
# counties, states, small areas and the country
for c in yjkw-uj5s i46a-9kgh psx4-wq38 fpsi-y8tj 4day-mt2f t6u2-f84c; do
  grab cdc/$c.csv "https://data.cdc.gov/resource/$c.csv?\$limit=2000000"
done
grab cdc/place_ob.csv "https://data.cdc.gov/resource/eav7-hnsx.csv?\$limit=100000&\$select=locationid,data_value&\$where=measureid='OBESITY'%20AND%20datavaluetypeid='CrdPrv'"
# Neighborhood outlines
grab mplsnb.geojson 'https://services.arcgis.com/afSMGVsC7QlRK1kZ/arcgis/rest/services/Minneapolis_Neighborhoods/FeatureServer/0/query?where=1%3D1&outFields=*&outSR=4326&f=geojson'
grab stpnb.geojson 'https://services1.arcgis.com/9meaaHE3uiba0zr8/arcgis/rest/services/District_Councils/FeatureServer/0/query?where=1%3D1&outFields=*&outSR=4326&f=geojson'
# Police reports
[ -s crime.json ] || node "$HERE/police.mjs" || bad=1

[ -s fbi/Table8.xlsx ] && ls fbi/est/CIUS_Table_5_*.xlsx >/dev/null 2>&1 || { echo "MISSING FBI tables: download them by hand, see README.md"; bad=1; }
exit $bad
