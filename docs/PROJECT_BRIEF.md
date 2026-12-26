# 3rd and 16: project brief

Status: proposal, 2026-12-26. Daniel approves or changes anything here; approved choices go in `DECISIONS.md`.

## 1. The product

A free, deep NFL analytics site that also makes **predictions**. It shows the stats, makes a call, and keeps a public score of how often the call was right.

Three things define it:

1. **Our own ratings.** Offensive line, pass rush, defensive front, secondary and overall defense, on every relevant page. See `UNIT_SCORES.md`.
2. **This season first.** Every page opens on the current season. Older seasons are an archive.
3. **It runs itself.** New games flow in automatically, and a new season takes over without code changes. See `SEASON_ENGINE.md`.

Name: **3rd and 16**, set in `site.config.json`. Check the web address, social handles and existing uses before buying a domain. Keep "NFL" out of the name and logo, since the league owns that trademark.

## 2. Proof that it can be done

Tested 2026-12-26 with the free nflverse files:

- One SQL query on the 2026 play-by-play reproduced a published top five for quarterback EPA per play exactly: Purdy 0.31, Jackson 0.30, Goff 0.18, Burrow 0.17, Prescott 0.15, with the same play counts (405, 102, 482, 541, 525) and CPOE. Filters: `qb_dropback = 1`, regular season, weeks 1 to 15, 100+ plays.
- A season trimmed to 81 columns is about 3.5 MB as zstd Parquet (the full file is about 22 MB). Seasons 2013 to 2026 should come to about 50 MB (estimated from 2023 to 2026).
- A first version of the unit scores runs on 2026 data and ranks the Rams offensive line first. See `UNIT_SCORES.md`.
- The rule that picks the current season was replayed on past dates and rolled over correctly each time.
- The Start or Sit model already matches ESPN on average error. See `prototypes/start_sit/feasibility-check.md`.

## 3. Feature map

"Data" names the nflverse release tag unless noted. Every file marked Yes was downloaded or confirmed reachable on 2026-12-26.

| # | Feature | What it does | Data | Free data? | Stage |
|---|---|---|---|---|---|
| 0 | **Unit scores** | Our ratings for each part of a team, with weekly trends | `pbp`, `pfr_advstats` | Yes, tested for 2026 | 1, then every stage |
| 1 | Explore | Query builder over every play: group, filter, sort, chart, CSV, shareable link | `pbp`, `ftn_charting` | Yes, pbp from 1999 | 1 |
| 2 | Core leaderboards | Passing, rushing, receiving, touches | `pbp`, `stats_player` | Yes | 1 |
| 3 | Search | Players, teams, games, seasons | `players`, `games.csv` | Yes | 1 |
| 4 | Player pages | Bio, season and career stats, game log, splits, percentiles, similar players | `players`, `stats_player`, `pbp` | Yes | 2 |
| 5 | Pass and target maps | Depth by side, colored by EPA | `pbp` (`air_yards`, `pass_location`) | Yes, as 12 zones; no exact x/y points | 2 |
| 6 | Team pages | Offense and defense ranks, splits, roster, depth chart, injuries | `stats_team`, `pbp`, `depth_charts`, `injuries` | Yes | 2 |
| 7 | Next Gen boards | Separation, time to throw, rush yards over expected | `nextgen_stats` | Yes, from 2016 | 2 |
| 8 | Usage and Movers | Snap share, risers and fallers | `snap_counts` | Yes; 2012 on | 2 |
| 9 | Week slate | Scores, lines, referee | `games.csv` | Yes | 3 |
| 10 | Game recap | Win probability chart, drives, biggest plays | `pbp` (`wp`, `wpa`, drives) | Yes | 3 |
| 11 | Matchup preview | Each offense's tendencies against that defense, weather, rest, line | `pbp`, `games.csv`; National Weather Service for forecasts | Yes; weather service not tested yet | 3 |
| 12 | **Start or Sit** | Pick two players, get a projection and a call | `prototypes/start_sit/` features | Yes, tested | 4 |
| 13 | **Game predictor** | Win chance for each game, next to the betting line | `games.csv`, `pbp` | Yes; model not built yet | 4 |
| 14 | **Scoreboard** | Every past call against the result, ESPN and Vegas | Saved predictions | Yes; ESPN endpoint is unofficial | 4 |
| 15 | Fantasy board | Expected points, target share, WOPR, touchdowns over expected | ffverse `ffopportunity`, `stats_player` | Yes | 5 |
| 16 | Compare | Two or more players or teams, with a share image | Same as 4 and 6 | Yes | 5 |
| 17 | Combine and draft | Drill percentiles, athletic score, draft results | `combine`, `draft_picks` | Yes, combine from 2000 | 5 |
| 18 | League overview | All 32 teams ranked by phase | `pbp`, `stats_team` | Yes; led by our unit scores | 6 |
| 19 | Seasons | How the game changed since 2013 | `pbp` | Yes | 6 |
| 20 | Defense and pass rush | Pressures, coverage allowed, missed tackles | `pfr_advstats` | Yes | 6 |
| 21 | Kicking, punting, penalties | Special teams and flags | `pbp` | Yes | 6 |
| 22 | Coaches and referees | Fourth-down and pass tendencies, flags per game | `pbp`, `games.csv`, `officials` | Yes | 6 |
| 23 | Insights | Auto-written notes on rare performances | `pbp` | Yes | 6 |
| 24 | Contracts and trades | Value against production | `contracts`, `trades` | Yes | 6 |
| 25 | Glossary and method | Every metric in plain English | Own writing | n/a | Every stage |

**Two features with a catch**

- **Routes, coverage and personnel** (`pbp_participation`): files exist for 2016 to 2025, none for 2026. Show past seasons and label the gap.
- **Madden ratings**: not in nflverse, and the ratings belong to EA. Leave out.

## 4. Models

| Model | Predicts | Method | BA 810 link | Must beat |
|---|---|---|---|---|
| Unit scores | How good each unit is, checked against later weeks | Ridge regression, opponent-adjusted | Labs 2, 4 to 7 | The plain stat |
| Start or Sit | PPR points this week | LightGBM regression, 23 features | Labs 2, 6, 7, 11 | Season average; compare to ESPN |
| Game predictor | Home win probability | Logistic regression first, then boosting | Labs 3, 4, 11 | Always picking the home team; compare to the betting line |
| Similar players | Closest statistical matches | Scaled features, nearest neighbors | Lab 7 | Judged by eye |

Where Start or Sit stands, 2026 weeks 1 to 15:

| | Average miss (PPR points) | Picks the higher scorer |
|---|---|---|
| Last-3-week average | 6.52 | 60.3% |
| Our model | 5.75 | 64.7% |
| ESPN | 5.72 | 65.8% |

Honest claim: "matches ESPN's average error." Do not write "beats ESPN." Expect the betting line to be very hard to beat too; the scoreboard is worth showing either way.

Rules: train on earlier seasons and test on later ones. Use only facts known before kickoff. Save each prediction with a timestamp before the game, and never edit it.

## 5. Proposed stack ($0 a month to start)

```
nflverse files -> Python + DuckDB SQL -> small Parquet tables -> Cloudflare R2 -> Next.js site
                  (GitHub Actions, nightly in season)                           DuckDB in the browser runs Explore
```

- **No database server.** At about 3.5 MB a season, Explore can query files in the visitor's browser with DuckDB-WASM. This keeps cost near zero and lets the site show the SQL behind every query, which shows recruiters the SQL directly. The size and SQL are tested; the browser part is not, so prove it first in stage 1.
- **R2 free tier:** 10 GB storage, 10 million reads a month, no download charges ([pricing](https://developers.cloudflare.com/r2/pricing/)).
- **Fallback:** Postgres plus FastAPI, if browser queries feel slow on phones.

## 6. Build order

Every stage ends with something live and adds analysis, not only pages.

| Stage | Pages | Analysis |
|---|---|---|
| 1. The engine goes live | Home, Explore, three leaderboards, search | **Offensive line and pass rush rankings**; automatic updates from day one |
| 2. Players and teams | Player and team pages, field maps, Next Gen boards, usage | Defensive front, secondary and overall defense scores; similar players |
| 3. Games | Slate, recap, matchup preview | Unit against unit matchups |
| 4. Predictions | Start or Sit, game predictor, scoreboard | Models tested against ESPN and the betting line |
| 5. Fantasy, compare, combine | Share images people post | Expected points; what combine results say about careers |
| 6. The rest | League, seasons, defense, special teams, coaches, referees, insights, contracts | Special teams score; value for money; fourth-down decisions |
| 7. Launch polish | Phone layout, speed, README, demo | Method pages; full replay of 2025 into 2026 |

Stage 1 is done when the QB board matches section 2, the line and pass rush rankings are live, and a scheduled update has published a new week by itself.

**Season timing:** fantasy leagues are nearly over for 2026, so Start or Sit gets few live weeks before September 2027. The game predictor can still run live in the playoffs if stage 4's predictor is pulled forward. Decision P-4 below.

## 7. Design direction

The design is our own: do not copy another site's code, wording, logo, colors or layouts.

- One idea per screen, with the answer in the headline.
- Color carries meaning: one color for good, one for bad, grey for the rest.
- Every number links to the plays behind it.
- Light and dark themes, and phone first.
- Team colors as accents. Team logos and player photos are owned by others, so start with colors and initials.

## 8. Data rules

- nflverse data: CC-BY 4.0. Credit nflverse in the footer.
- FTN charting: CC-BY-SA 4.0, credited as "FTN Data via nflverse." Seasons 2022 on.
- Next Gen Stats and Pro Football Reference figures: credit both by name.
- Footer: independent fan site, not affiliated with the NFL or its teams.
- Do not scrape other stats sites. The same data is free at the source.
- ESPN and Sleeper projections come from unofficial endpoints. Use them for scoring the model and keep a saved copy each week. Check their terms before republishing player-level numbers.

## 9. Decisions Daniel needs to make

| ID | Question | Recommendation |
|---|---|---|
| P-1 | Which web address? Not needed until launch; start on the free hosting address | Check what is available, then Daniel buys it |
| P-2 | How far back? | 2013; pbp files reach 1999 for later |
| P-3 | Browser queries or a database server? | Browser, after a phone speed test |
| P-4 | Pull the game predictor forward for the playoffs? | Yes, once stage 1 is live |
| P-6 | How to combine pass and run into one line score or front score? | Start with equal halves, then test |
| P-7 | Which unit scores get a "not a forecast" label? | Secondary, until it tests better |
| P-8 | Move Start or Sit up to right after stage 1? | Suggested in the project chat; Daniel's call |
| P-5 | How to handle routes and coverage with no 2026 data? | Show 2016 to 2025, labeled |

Source addresses: `https://github.com/nflverse/nflverse-data/releases/download/<tag>/<file>`, for example `pbp/play_by_play_2026.parquet`. Schedules: `https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv`.
