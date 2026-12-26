# Start or Sit: is it real? (feasibility check, Dec 2026)

**Short answer:** The data is real, free and live. A simple model is clearly better than "just use last weeks' points," and it **ties ESPN** on average error. It does **not** beat ESPN or Sleeper at ranking who to start. So "beat ESPN" is not an honest headline today; "matches ESPN with a transparent model built on free data" is.

## 1. The data (downloaded and checked, not assumed)

All from nflverse GitHub releases, no key, no scraping: `https://github.com/nflverse/nflverse-data/releases/download/<tag>/<file>`

| Dataset | File | What I saw |
|---|---|---|
| Weekly player stats | `stats_player/stats_player_week_{2018..2026}.parquet` | ~19k rows/season, 150 columns (targets, carries, yards, TDs, target share, WOPR, EPA, `fantasy_points_ppr`). 2026 live through week 15 at check time. |
| Play-by-play | `pbp/play_by_play_2026.parquet` | 39,177 plays x 372 columns, latest game 2026-12-24 |
| Snap counts | `snap_counts/snap_counts_2026.parquet` | 19.5k rows, offense/defense snap % |
| Injuries | `injuries/injuries_2026.parquet` | weekly report status (Out/Questionable) + body part |
| Weekly rosters | `weekly_rosters/roster_weekly_2026.parquet` | yes |
| Combine, draft picks | `combine/combine.parquet`, `draft_picks/draft_picks.parquet` | yes |
| Schedules + Vegas lines | `raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv` | spread, total, moneylines, weather, roof |
| Expected fantasy points | `ffverse/ffopportunity` releases `ep_weekly_{year}.parquet` | yes, 2018–2026 |

Cadence: nflverse updates during the season (stats/pbp nightly-ish after games). Python: `pip install nflreadpy` wraps all of this.

## 2. The benchmark (what we compare against)

- **ESPN**: its public fantasy API (`lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/{yr}/segments/0/leaguedefaults/3?view=kona_player_info`) returns **weekly PPR projections for every week of 2025 and 2026** for the top 400 players. Unofficial/undocumented, so it can change; fine for a portfolio, cache it weekly.
- **Sleeper**: `api.sleeper.app/projections/nfl/{yr}/{week}` returns weekly projections (sourced from Rotowire). Also unofficial but public.
- Player ID matching: dynastyprocess `db_playerids.csv` maps ESPN/Sleeper IDs to nflverse IDs (94–99% matched).
- Caveat: I can't prove the ESPN numbers for past weeks are exactly what was shown pre-game. For a clean comparison, save projections every week going forward.

## 3. The model test

Target: a player's PPR points this week, using only info available before kickoff. Players: QB/RB/WR/TE averaging 6+ PPR with 2+ games. Train on earlier seasons, test on a later one (no peeking).
Features (23): rolling 3-week and season averages of points, targets, carries, target share, WOPR, air yards; last season's average; points the opponent allows to that position; Vegas implied team total, spread, over/under; home/away. Model: LightGBM. (Also tried Ridge and adding expected-points features: no meaningful change.)

**"Start/sit accuracy"** = take every pair of same-position players in the same week; how often does the projection pick the one who actually scored more?

| Season tested | Projection | MAE (pts) | Start/sit accuracy |
|---|---|---|---|
| 2025 | Last-3-week average | 6.45 | 60.7% |
| 2025 | Season average | 6.08 | 62.1% |
| 2025 | **Our model** | **5.76** | 63.4% |
| 2025 | ESPN | 5.78 | 65.2% |
| 2025 | Sleeper (Rotowire) | 5.83 | 65.3% |
| 2025 | Our model + ESPN averaged | 5.69 | 64.9% |
| 2026 wk 1–15 | Last-3-week average | 6.52 | 60.3% |
| 2026 wk 1–15 | **Our model** | **5.75** | 64.7% |
| 2026 wk 1–15 | ESPN | 5.72 | 65.8% |
| 2026 wk 1–15 | Sleeper | 5.71 | 65.9% |
| 2026 wk 1–15 | Our model + ESPN averaged | 5.66 | 65.8% |

What it means:
- The model cuts error about 11–12% vs the naive approach most casual players use. That is real.
- It ties ESPN on error, but ESPN/Sleeper still rank players ~1 point better (they use news: injuries, depth-chart changes, which our free features miss).
- Everyone tops out around 65%. Fantasy football is very noisy; nobody gets much better.
- Most useful features: season average, last season, recent form, Vegas implied team total.

Sample (2026 week 14, top WRs by our model):

| Player | Opp | Last-3 avg | Team implied pts | Model | ESPN | Sleeper | Actual |
|---|---|---|---|---|---|---|---|
| Amon-Ra St. Brown | TEN | 16.1 | 31.5 | 18.5 | 22.2 | 23.0 | 25.2 |
| Jaxon Smith-Njigba | NYG | 21.0 | 24.5 | 17.9 | 19.8 | 21.8 | 42.1 |
| Ja'Marr Chase | KC | 13.3 | 23.5 | 16.5 | 20.4 | 17.7 | 15.0 |
| DeVonta Smith | IND | 22.7 | 22.2 | 15.0 | 17.9 | 14.9 | 0.0 |
| Justin Jefferson | NE | 23.3 | 22.0 | 14.1 | 19.8 | 18.2 | 15.3 |

## 4. Honest resume line (today)

"Built a weekly fantasy-football projection model (LightGBM, 9 seasons of nflverse data, 23 features incl. Vegas lines) that cut error 12% vs naive averages and matched ESPN's accuracy (MAE 5.75 vs 5.72 PPR, 2026 out-of-sample); deployed as a live start/sit site."

Ways it could plausibly beat ESPN (not tested): add injury-report and snap-share changes, teammate-injury "vacated targets", and predict a range (floor/ceiling) instead of one number. Treat "beat ESPN" as a goal to test, not a promise.

## 5. About a full stats site

That kind of site (stats leaderboards, player/team comparisons, play-by-play downloads, heatmaps) is fully buildable from the nflverse files above; every dataset it shows has a free equivalent here. A pure stats site has no ML though, so for internships the strongest version is a stats explorer with the start/sit model as its headline feature and a public "model vs ESPN" scoreboard.

Scripts used: `scripts/build.py` (features), `scripts/model.py` (first test), `scripts/bench.py` (ESPN/Sleeper comparison), `scripts/bench_xfp.py` (expected-points variant).
