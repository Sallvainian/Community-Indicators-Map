# AGENTS.md

Rules for AI agents working in this repo. The README says what each folder is.

Explain changes in plain language, for a reader who does not write code.

## How it works

- Plain HTML, CSS and JavaScript with no build step: `site/` is what Cloudflare serves. Do not add a framework or bundler unless asked.
- `worker/index.ts` answers `/api/` only: signing in (Better Auth) and saved places, kept in a Cloudflare D1 database. Once a day it also clears sign-ins that have ended. `site/account.js` is its side of the page. The map works without either.
- `migrations/` builds that database. Never change a file there once it is live; add the next number.
- `npm test` uses `wrangler.test.jsonc`, where `worker/test-entry.ts` stands in for Google, GitHub and Apple.
- `site/map.js` draws everything on one canvas. `site/measures.js` holds the list of measures, their sources and the "where the numbers come from" text.
- `site/details.js` is the details card: one place or up to three side by side, the "i" with each number's margin of error, and the chart of earlier years. It loads `site/data/more/`.
- `site/data/{two digits}.json` is one state, loaded when it comes into view. `us.json` has states and counties, `meta.json` the color steps and U.S. figures, `nb.json` the Minneapolis and St. Paul neighborhoods.
- Shapes in those files carry no ids. They match the number lists by position, so never sort or filter one without the other.

## Rules

- Never edit `site/data/` by hand. Change `pipeline/` and rebuild.
- The Worker's name in `wrangler.jsonc` is part of the site's address. Do not rename it.
- Put text from the data on the page with `textContent`, never `innerHTML`.
- Check the map at phone width as well as on a computer. `npm test` runs both.
- The site is public. Nothing private belongs in `site/`.
- Saved places are private, and so is which places someone cares about. Never put them in the code, the tests or a pull request. Every query on `place` must be limited to the signed-in person's `userId`.
- Cloudflare's free plan allows 10 ms of computing per request, and finishing a sign-in is already close to it. Keep work out of the sign-in path.

## Mistakes to avoid with the numbers

- The CDC writes `-999` when it holds a rate back. It means "no number", not a rate. If one year is held back, the whole three-year average is left out.
- Killings and overdose deaths are counted where the person lived, and the CDC joins about four neighboring census areas into one number.
- The FBI stops at city level. Only Minneapolis and St. Paul are split by neighborhood, from police reports. Those leave out rapes and run lower than the FBI's count, so never compare the two directly.
- Violent and property crime are per 1,000 people. Killings and overdoses are per 100,000 people a year.
- A margin of error comes from the source or its formula, never from a guess. Police reports have none, so say what they leave out.
- Show earlier years only where the source says they compare. `pipeline/README.md` lists what is left out and why.
- A missing number is shown as gray or "–", never as 0.
- After a refresh, add the small areas up and compare them with the county and state totals before trusting them.

## Before saying it works

Run `npm test` and `npm run typecheck`, and look at the map in a browser. If something could not be checked, say so.
