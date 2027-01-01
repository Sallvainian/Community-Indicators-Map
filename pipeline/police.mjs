// Counts Minneapolis and St. Paul police reports by neighborhood, year and kind
// of crime. Writes raw/crime.json.
import { writeFile } from 'node:fs/promises';

const YEARS = [2024, 2025, 2026];
const MPLS = 'https://services.arcgis.com/afSMGVsC7QlRK1kZ/arcgis/rest/services/Crime_Data/FeatureServer/0';
const STP = 'https://services1.arcgis.com/9meaaHE3uiba0zr8/arcgis/rest/services/Crime_Incident_Report_-_Dataset/FeatureServer/0';
// Both city servers stop at 2,000 rows without saying so. Asking Minneapolis for
// only the crimes the map uses keeps every year well under that.
const LIMIT = 2000;
const MPLS_CRIMES =
  "Type='Crime Offenses (NIBRS)' AND (Offense LIKE 'Aggravated Assault%' OR Offense LIKE 'Murder%' OR Offense_Category LIKE 'Robbery%' OR Offense_Category LIKE 'Burglary%' OR Offense_Category LIKE 'Larceny%' OR Offense_Category LIKE 'Motor Vehicle Theft%')";

const during = (field, y) =>
  `${field} >= TIMESTAMP '${y}-01-01 00:00:00' AND ${field} < TIMESTAMP '${y + 1}-01-01 00:00:00'`;

async function count(base, where, groups, idField) {
  const stats = [{ statisticType: 'count', onStatisticField: idField, outStatisticFieldName: 'n' }];
  const query = new URLSearchParams({
    where,
    groupByFieldsForStatistics: groups,
    outStatistics: JSON.stringify(stats),
    resultRecordCount: '5000',
    f: 'json',
  });
  const answer = await (await fetch(`${base}/query?${query}`)).json();
  if (!answer.features) throw new Error(JSON.stringify(answer).slice(0, 300));
  if (answer.features.length >= LIMIT) throw new Error(`${answer.features.length} rows: the answer was probably cut off`);
  return answer.features.map((f) => f.attributes);
}

function kind(offense) {
  const o = (offense || '').trim();
  if (/^Agg/.test(o)) return 'aslt';
  if (/^Murder|^Homicide/.test(o)) return 'hom';
  if (/^Robbery/.test(o)) return 'rob';
  if (/^Burglary/.test(o)) return 'burg';
  if (/^Auto Theft|^Motor Vehicle Theft/.test(o)) return 'mvt';
  return null;
}

function add(table, place, k, n) {
  if (!k) return;
  table[place] ??= {};
  table[place][k] = (table[place][k] || 0) + n;
}

const crime = { mpls: {}, stp: {} };
for (const y of YEARS) {
  const [mpls, stp] = await Promise.all([
    count(MPLS, `${during('Reported_Date', y)} AND ${MPLS_CRIMES}`, 'Neighborhood,Offense_Category,Offense', 'OBJECTID'),
    count(STP, during('DATE', y), 'NEIGHBORHOOD_NUMBER,NEIGHBORHOOD_NAME,INCIDENT', 'ObjectId'),
  ]);
  crime.mpls[y] = {};
  for (const r of mpls) add(crime.mpls[y], (r.Neighborhood || '').trim(), kind(r.Offense) || (/^Larceny/.test(r.Offense_Category) ? 'larc' : null), r.n);
  crime.stp[y] = {};
  for (const r of stp) add(crime.stp[y], String(r.NEIGHBORHOOD_NUMBER), kind(r.INCIDENT) || (/^Theft/.test(r.INCIDENT || '') ? 'larc' : null), r.n);
}
await writeFile(new URL('raw/crime.json', import.meta.url), JSON.stringify(crime));
console.log('ok   crime.json');
