# 3rd and 16

NFL analytics with our own unit ratings and predictions, built by Daniel Igbokwe.

**Status:** in development. The first pages are built; the site is not live yet.

## What it will do

- Rate each part of a team, such as the offensive line and pass rush, adjusted for opponents.
- Open on the current season and update itself every week.
- Make predictions before kickoff and keep a public score of how they did.

## Run it

Needs [uv](https://docs.astral.sh/uv/).

- `uv sync` installs everything.
- `uv run python -m pipeline.season` prints the current season and week.
- `uv run pytest` downloads the data, builds the plays table and checks it.
- `uv run python -m pipeline.site_data` writes the data the site reads.
- `uv run python -m pipeline.update` is the whole weekly update: it downloads the newest files,
  checks them, rebuilds the data and the pages in `web/out`, and lists the new results and leaders.
  If a check or the build fails, it says why and the site stays as it was. Add `--data-only` to
  leave out the pages. Run it the day after the last game of a week. If a source does not have
  that week yet, it says so, and the next day is a good time to try again.
- `cd web`, `npm ci`, then `npm run dev` opens the site at http://localhost:3000 (needs Node 24).

To read the code, start with `pipeline/site_data.py`, which runs every data step in order, and
`web/app/page.tsx` for the site.

## Read more

- [Project brief](docs/PROJECT_BRIEF.md): features, data, models and build order
- [Unit scores](docs/UNIT_SCORES.md): how the ratings work, and how well they test
- [Season engine](docs/SEASON_ENGINE.md): how updates run without a year in the code
- [Decision log](docs/DECISIONS.md)

## Data and credit

Data from [nflverse](https://github.com/nflverse) (CC-BY 4.0), including its expected points, win
probability and completion probability models. Pressure figures from Pro Football Reference, through
nflverse. The code is under the MIT license; the data keeps its own licenses.

The player photos in `web/public/players` are not under the MIT license. Each has its own free
license, listed with the photographer in `web/content/photos.json` and shown under the photo.

This is an independent fan project, not affiliated with the NFL or its teams.
