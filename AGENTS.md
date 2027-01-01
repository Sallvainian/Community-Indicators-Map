# AGENTS.md

Rules for AI agents working in this repo. The README says what each folder is.

Explain changes in plain language, for a reader who does not write code.

## How it works

- Plain HTML, CSS and JavaScript with no build step: `site/` is what Cloudflare serves. Do not add a framework or bundler unless asked.
- `site/map.js` draws everything on one canvas. `site/measures.js` holds the list of measures, their sources, the school pins and the "where the numbers come from" text.
- `site/data/{two digits}.json` is one state, loaded when it comes into view. `us.json` has states and counties, `meta.json` the color steps and U.S. figures, `nb.json` the Minneapolis and St. Paul neighborhoods.
- Shapes in those files carry no ids. They match the number lists by position, so never sort or filter one without the other.

## Rules

- Never edit `site/data/` by hand. Change `pipeline/` and rebuild.
- The Worker's name in `wrangler.jsonc` is part of the site's address. Do not rename it.
- Put text from the data on the page with `textContent`, never `innerHTML`.
- Check the map at phone width as well as on a computer. `npm test` runs both.
- The site is public. Nothing private belongs in `site/`.

## Mistakes to avoid with the numbers

- The CDC writes `-999` when it holds a rate back. It means "no number", not a rate. If one year is held back, the whole three-year average is left out.
- Killings and overdose deaths are counted where the person lived, and the CDC joins about four neighboring census areas into one number.
- The FBI stops at city level. Only Minneapolis and St. Paul are split by neighborhood, from police reports. Those leave out rapes and run lower than the FBI's count, so never compare the two directly.
- Violent and property crime are per 1,000 people. Killings and overdoses are per 100,000 people a year.
- A missing number is shown as gray or "–", never as 0.
- After a refresh, add the small areas up and compare them with the county and state totals before trusting them.

## Before saying it works

Run `npm test` and `npm run typecheck`, and look at the map in a browser. If something could not be checked, say so.
