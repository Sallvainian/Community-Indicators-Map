# Community Indicators Map

A map of the United States that shades states, counties, cities and neighborhoods by
crime, income, education, population, housing and health. Pick what to show from the
list, search for a place, and click an area to see all its numbers, how sure they are and
how they changed. Up to three places can be set side by side.

Live at https://community-indicators-map.sallvain.workers.dev/

## What is in here

| Folder               | What it holds                                                      |
| -------------------- | ------------------------------------------------------------------ |
| `site/`              | The whole website. Cloudflare serves this folder exactly as it is  |
| `site/data/`         | The numbers and map shapes, one file per state plus a few shared   |
| `worker/`            | The small program behind signing in and saved places               |
| `migrations/`        | Sets up the database that keeps accounts and saved places          |
| `pipeline/`          | The scripts that download the official numbers and make those files |
| `tests/`             | Checks that open the map at computer and phone size                |
| `.github/workflows/` | Runs the checks, and puts changes on `main` on the live site       |

## Running it

```bash
npm ci
npx playwright install chromium   # once, for the tests
fnox exec -- npm run dev          # http://localhost:8788
npm test
```

Open it as `localhost`, not `127.0.0.1`: Google and GitHub only send people back to the
address they were given. The tests use made-up people, so they need no keys.

To run the checks on the live site:

```bash
BASE_URL=https://community-indicators-map.sallvain.workers.dev npm test
```

This skips the sign-in and saved-places checks (`tests/e2e/account.spec.ts`), because the
live site does not have the made-up people they need. Plain `npm test` runs those too.

## Putting it online

A push to `main` runs the tests, then `npm run deploy`, then checks the live site
(`.github/workflows/deploy.yml`). None of that happens when every file in the push is on
that workflow's `paths-ignore` list, which covers `.md` files, `tests/`, `pipeline/` and some
settings files. So a push that only changes documentation, like this page, does not deploy.

To deploy by hand: `fnox exec -- npm run deploy`.
The Cloudflare key is in `fnox.toml`, encrypted. So are the sign-in keys, which the live
site reads from its own copy on Cloudflare (`wrangler secret put NAME`).

| GitHub setting          | Where                    | What it is for                       |
| ----------------------- | ------------------------ | ------------------------------------ |
| `CLOUDFLARE_API_TOKEN`  | `production` environment | Lets the workflow update the site    |
| `CLOUDFLARE_ACCOUNT_ID` | `production` environment | Which Cloudflare account it is in    |
| `SITE_URL`              | Repository variable      | The address the last check opens     |

## Where the numbers come from

U.S. Census Bureau (American Community Survey 2020 to 2024, and 2015 to 2019 for what came before), CDC (PLACES and injury
deaths 2022 to 2024), FBI (Crime in the United States 2025), and Minneapolis and St. Paul
police reports (2024 to 2026). The map's "i" button explains each one and its limits.
[DATA_SOURCES.md](DATA_SOURCES.md) has the full list, with the credit each source asks for.

## Taking part

- [CONTRIBUTING.md](CONTRIBUTING.md): how to suggest or make a change
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md): how people are expected to treat each other
- [SECURITY.md](SECURITY.md): how to report a security problem privately
- [Privacy policy](https://community-indicators-map.sallvain.workers.dev/privacy): what the site does with visitors' information

## License

The project's own code and writing are under the [MIT license](LICENSE). The data, map
outlines and typeface belong to others and keep
[their own terms](DATA_SOURCES.md#what-the-mit-license-covers).
