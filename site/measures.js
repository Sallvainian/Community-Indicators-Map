// What the map can show. f: p percent, d dollars, k per 1,000 people, h per 100,000 people a year, y years, n people per square mile
const MEASURES=[
 ['Crime and safety',[
  ['violent','Violent crime','Killings, rapes, robberies and serious assaults reported to police in 2025, per 1,000 people','k','fbi'],
  ['property','Property crime','Burglaries, thefts and car thefts reported to police in 2025, per 1,000 people','k','fbi'],
  ['hom','Killings','People killed by someone else each year, per 100,000 people (2022 to 2024 average)','h','inj'],
  ['gun','Killings with a gun','People shot and killed by someone else each year, per 100,000 people (2022 to 2024 average)','h','inj'],
  ['od','Drug overdose deaths','Deaths each year, per 100,000 people (2022 to 2024 average)','h','inj']]],
 ['Income and work',[
  ['income','Household income','The middle household: half earn more, half earn less','d','acs'],
  ['poverty','People in poverty','Percent of all people','p','acs'],
  ['childpov','Children in poverty','Percent of children under 18','p','acs'],
  ['unemp','Unemployment','Percent of people who want work and have none','p','acs'],
  ['snap','On food stamps','Percent of households getting SNAP','p','acs']]],
 ['Education',[
  ['nohs','No high school diploma','Percent of adults 25 and older','p','acs'],
  ['bach','College degree','Percent of adults 25 and older with a bachelor’s or higher','p','acs']]],
 ['People',[
  ['hisp','Hispanic or Latino','Percent of all people','p','acs'],
  ['black','Black','Percent of all people, not Hispanic','p','acs'],
  ['white','White','Percent of all people, not Hispanic','p','acs'],
  ['asian','Asian','Percent of all people, not Hispanic','p','acs'],
  ['native','Native American','Percent of all people, not Hispanic','p','acs'],
  ['foreign','Born outside the U.S.','Percent of all people','p','acs'],
  ['lang','Other language at home','Percent of people 5 and older who speak something besides English at home','p','acs'],
  ['spanish','Spanish at home','Percent of people 5 and older','p','acs'],
  ['lep','Still learning English','Percent of people 5 and older who speak English less than very well','p','acs'],
  ['kids','Children','Percent of people under 18','p','acs'],
  ['age','Typical age','Half the people are older, half are younger','y','acs'],
  ['dens','How crowded','People per square mile','n','acs']]],
 ['Housing',[
  ['rent','Rent','Typical monthly rent with utilities','d','acs'],
  ['home','Home value','Typical value of an owned home','d','acs'],
  ['renters','Renters','Percent of homes that are rented','p','acs'],
  ['burden','Rent takes 30% of income or more','Percent of renters','p','acs'],
  ['nocar','No car','Percent of households','p','acs']]],
 ['Health',[
  ['obesity','Obesity','Percent of adults','p','plc'],
  ['unins','No health insurance','Percent of all people','p','acs']]]
];
const SOURCES={
 fbi:'FBI, 2025',
 inj:'CDC, 2022 to 2024',
 acs:'U.S. Census Bureau, 2020 to 2024 survey',
 plc:'CDC PLACES, 2025 release'
};
// The Census Bureau table each number comes from
const TABLE={income:'B19013',poverty:'B17001',childpov:'B17020',unemp:'B23025',snap:'B22010',nohs:'B06009',bach:'B06009',hisp:'B03002',black:'B03002',white:'B03002',asian:'B03002',native:'B03002',
 foreign:'B05002',lang:'C16001',spanish:'C16001',lep:'B06007',kids:'B09001',age:'B01002',dens:'B01003',rent:'B25064',home:'B25077',renters:'B25003',burden:'B25070',nocar:'B08201',unins:'B27010'};
const PUBLISHED=new Set(['income','rent','home','age']);   // the margin is the Census Bureau's own; for the others it is worked out from its margins
const RACE='The Census Bureau changed its questions on race and Hispanic origin in 2020, so older numbers are not a fair comparison.';
const NO_TREND={hisp:RACE,black:RACE,white:RACE,asian:RACE,native:RACE,dens:'This survey isn’t meant for following how many people live somewhere.'};
const ABOUT='<h2>Where the numbers come from</h2>'
+'<p>No single source covers everything, so each measure uses one official source for the whole country.</p>'
+'<h3>Income, education, people and housing</h3><p><a href="https://www.census.gov/programs-surveys/acs">U.S. Census Bureau, American Community Survey</a>, 2020 to 2024. It is a survey, so a small area’s number can be off by several points. Treat close numbers as the same. The small “i” next to each number gives its margin of error.</p>'
+'<h3>How numbers changed</h3><p>A place’s details show earlier years for the measure on the map, but only where the source says they can be compared. Census numbers compare 2015 to 2019 with 2020 to 2024, in 2024 dollars, and the Census Bureau advises care because 2020 was a hard year to survey. Small areas whose borders changed, race and Hispanic origin, population and obesity have no history. The FBI’s state and U.S. numbers leave out 2021, when too few police departments reported.</p>'
+'<h3>Killings and overdose deaths</h3><p><a href="https://data.cdc.gov/d/4day-mt2f">CDC, from death certificates</a>, averaged over 2022 to 2024. The CDC joins about four neighboring areas into one number. Where there were 1 to 9 deaths in a year it publishes an estimate, and where even that was unreliable (about 5% of areas) the map says so instead of showing a number. Deaths are counted where the person lived, not where they died.</p>'
+'<h3>Violent and property crime</h3><p><a href="https://cde.ucr.cjis.gov/LATEST/webapp/#/pages/downloads">FBI, Crime in the United States 2025</a>. It stops at the city level: nobody publishes crime reports by neighborhood for the whole country. Cities that did not report a full year, or that use the county sheriff instead of their own police, are gray. In very small towns one or two crimes can swing the rate.</p>'
+'<h3>Crime inside Minneapolis and St. Paul</h3><p>Counted from the two police departments’ public records for 2025. Two limits: rapes are left out because Minneapolis does not list them separately, and the counts run about 11% (Minneapolis) and 22% (St. Paul) below the FBI’s for the same crimes. Use them to compare neighborhoods with each other. Busy areas such as downtowns look worse per resident because most people there are visitors. Populations are from the 2020 Census.</p>'
+'<h3>Obesity</h3><p><a href="https://www.cdc.gov/places/">CDC PLACES</a>. These are estimates built from a national health survey, not measurements of each area. Kentucky and Pennsylvania have none. State numbers are averaged from the CDC’s county numbers.</p>'
+'<h3>The small areas</h3><p>They are census tracts: zones the Census Bureau draws, usually with 1,200 to 8,000 people. The number in an area’s details is its census tract number.</p>'
+'<h3>Notices from the CDC and Saint Paul</h3><p>The CDC’s numbers are free on <a href="https://data.cdc.gov/">its own website</a>. Using them here does not mean that the CDC, ATSDR, the Department of Health and Human Services or the United States Government endorses this site. The three-year averages and the state and U.S. obesity numbers were worked out by this site, not by the CDC.</p>'
+'<p>The City of Saint Paul asks that this notice go with its data: This data are provided to you “as is” and without any warranty as to their performance, merchantability, or fitness for any particular purpose. The City of Saint Paul does not represent or warrant that the data or the data documentation are error-free, complete, current, or accurate. You are responsible for any consequences resulting from your use of the data or your reliance on the data. If you transmit or provide the data (or any portion of it) to another user, the data must include this disclaimer.</p>'
+'<h3>Privacy</h3><p><a href="/privacy">Privacy Policy</a>: what this site does with information about its visitors.</p>';
