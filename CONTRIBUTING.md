# Contributing

Thank you for helping. Corrections to the numbers are as welcome as code.

Everyone taking part is expected to follow the [code of conduct](CODE_OF_CONDUCT.md).

## Before you start

- **Something wrong, or an idea?** [Open an issue](https://github.com/Sallvainian/Community-Indicators-Map/issues/new/choose). For anything
  bigger than a small fix, do this first so nobody's work is wasted.
- **A security problem?** Do not open an issue. Follow [SECURITY.md](SECURITY.md).
- Issues and pull requests are public. Leave out home addresses, saved places and anything
  else private, including in screenshots.

## Setting up

You need Git and the version of Node.js in [`.node-version`](.node-version). Then follow
"Running it" in [README.md](README.md).

Rebuilding the numbers also needs Python 3, zsh and about 1.7 GB of downloads. Most changes do
not need it. The steps are in [`pipeline/README.md`](pipeline/README.md).

## Making a change

[AGENTS.md](AGENTS.md) has the full rules. They apply to people as well as AI tools. The ones
that matter most:

- The site is plain HTML, CSS and JavaScript. Please do not add a framework or a build step.
- Never edit `site/data/` by hand. Change `pipeline/` and rebuild.
- A missing number is shown as gray or "–", never as 0.
- Put text from the data on the page with `textContent`, never `innerHTML`.
- For a new source, or a new year of an old one, update [DATA_SOURCES.md](DATA_SOURCES.md) with
  its terms, years and credit. Free to download does not always mean free to reuse.
- If a change affects what the site stores or sends about visitors, update
  the privacy policy in `site/privacy.html` and its date too. Important changes also need a note in the project's
  [releases](https://github.com/Sallvainian/Community-Indicators-Map/releases).

## Checking it

```bash
npm test            # opens the map at computer and phone size
npm run typecheck   # checks the test code for mistakes
```

Then look at the map yourself in a browser, at both sizes. If you changed numbers, compare a
few with the original source. If there is something you could not check, say so in the pull
request.

## Sending a pull request

1. Work on a branch or your own fork. Changes to `main` go through a pull request.
2. Keep it to one subject, and fill in the form that appears.
3. The **Test** check has to pass before it can be merged.
4. Claude, an AI tool, also reviews pull requests and leaves one comment. This is advice and
   does not block merging. It may fail on a pull request from a fork, because GitHub does not
   give forks the key it needs.
5. The maintainer decides what is merged. Anything merged that affects the site goes live
   automatically once the tests pass again.

## Licensing

Under [GitHub's terms](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service#6-contributions-under-repository-license),
what you contribute is licensed the same way as the project, which is [MIT](LICENSE). Only send
work you have the right to share, and point out anything that came from somewhere else.
