#!/bin/zsh
# Step 3: turns the outlines of neighborhoods, towns, counties and states into small
# map files whose borders are shared. Writes build/topo/.
set -e
HERE=${0:A:h}; MS=$HERE/../node_modules/.bin/mapshaper
cd "$HERE/build"; mkdir -p topo
one() { s=$1; "$HERE/../node_modules/.bin/mapshaper-xl" 4gb -quiet -i shp/t$s.geojson shp/m$s.geojson combine-files snap snap-interval=$([ $s = 27 -o $s = 34 ] && echo 0.0001 || echo 0.0004) -rename-layers t,m -simplify weighted interval=$([ $s = 27 -o $s = 34 ] && echo 30 || echo 80) keep-shapes -clean allow-overlaps -o topo/$s.json format=topojson quantization=$([ $s = 27 -o $s = 34 ] && echo 60000 || echo 50000) id-field=id fix-geometry >/dev/null 2>topo/$s.err || echo "FAIL $s $(head -3 topo/$s.err)"; }
for s in $(ls shp | sed -n 's/^t\(..\)\.geojson$/\1/p'); do one $s & (( ++n % 6 == 0 )) && wait; done; wait
cd "$HERE/raw/geo"
"$MS" -quiet -i cb_2024_us_county_5m.zip name=c -filter '!["60","66","69","72","78"].includes(STATEFP)' -each 'st=STATEFP,id=GEOID,name=NAMELSAD' -filter-fields st,id,name -simplify weighted interval=1300 keep-shapes -innerlines + name=x -target c -dissolve st + name=s -drop target=x -o target=c,s "$HERE/build/topo/us.json" format=topojson quantization=20000 id-field=id
"$MS" -quiet -i roads.zip -filter-fields RTTYP -dissolve -simplify interval=220 -o "$HERE/build/topo/roads.json" format=topojson quantization=40000
