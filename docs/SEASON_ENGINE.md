# Season engine: how the site updates itself

The current season is the site. Every page opens on it. Older seasons, back to 2013, sit behind a season picker as an archive.

**Built so far:** finding the season and week, downloading and trimming play-by-play, the checks marked "built" below, and writing the site's data files. The rest of this page is the plan.

## No year is ever typed in

`pipeline/season.py` reads the schedule and works out what to feature: **the latest season with a finished game.** Replayed on past dates, it gave:

| Day | Season shown | Weeks complete |
|---|---|---|
| 2025-09-03 | 2024, offseason | All |
| 2025-09-05, after the opener | 2025 | 0 |
| 2025-09-10 | 2025 | 1 |
| 2026-02-20 | 2025, offseason | All |
| 2026-09-20 | 2026 | 1 |
| 2026-12-26 | 2026 | 15 |

So after the first game of 2027, that season takes over and 2026 joins the archive, with no code change.

## The update

GitHub Actions, once a day in season and once a week in the offseason:

1. **Find the season and week** from the schedule.
2. **Download** only files that changed. Record each source's version in a manifest.
3. **Check** the data (below). If a check fails, stop, keep the last good site up, and alert Daniel.
4. **Build** tables with SQL, then unit scores and predictions.
5. **Publish** to a new versioned folder, then switch the site to it in one step.
6. **Write** a public "last updated" line and that week's insights.

Source timing: play-by-play and player stats refresh nightly; FTN charting and Pro Football Reference can lag a few days. Each table shows its own "through week N." League stat corrections arrive midweek, so always rebuild the full current season.

## Storage

```
season=2013/ ... season=2025/   frozen archive, rebuilt only on purpose
season=2026/                    rebuilt every run
scores/season=2026/week=15      weekly score history, never overwritten
predictions/season=2026/week=15 saved before kickoff, never edited
```

## Checks before publishing

- Every game in a complete week appears in play-by-play. **Built.**
- No duplicate plays. Every team code is one of the 32 (older Pro Football Reference files use OAK for the Raiders). **Built.**
- Row counts and key averages stay within the range of past seasons. **Built:**
  - Plays per game, expected points per play, yards per play and completion rate are compared with every season since 2018 at the same week. Each may pass the lowest or highest season by the width of that range.
  - So is the share of dropbacks with pressure, which catches a season's counts added twice.
  - Every game needs at least 90% as many plays as the shortest game on record.
- Every game has its end-of-game marker, which catches one that was cut off. Every regular-season game since 2019 has the marker; six from 2018 do not, so building that season will need an exception. **Built.**
- Each team's plays and its schedule cover the same games. **Built.**
- Final scores are the same in the plays and the schedule, as in all 2,452 games since 2018. **Built.**
- Every quarter has at least 20 plays. The fewest since 2018 is 27. **Built.**
- At most one pass or run has no expected points, the most in any season since 2018. **Built.**
- No player is listed twice in one game of the pressure files. **Built.**
- Pressure counts are in for every game, apart from the few that nobody charts (D-018). When more than half of a week is blank, the counts are only late and the update waits. **Built.**
- Unit scores average 100 in each season.
- Known answers still match, such as the QB leaderboard in section 2 of `PROJECT_BRIEF.md`.

## Reproducible

- `make build SEASON=2025 THROUGH_WEEK=9` rebuilds the site as it stood then. This is also how models get tested without seeing the future.
- Pinned packages, fixed random seeds, and the source manifest saved with each build. Sources can revise old files, so the manifest shows why a number moved.
- Model weights retrain once each summer and stay frozen in season, with a version number on every score.
- The ranges behind the checks are in `pipeline/expected_ranges.csv`. Rebuild them each summer too, with `uv run python -m pipeline.expected_ranges`.

## Season start, handled ahead of time

- **Weeks 1 to 5:** blend with last season and show a "small sample" label.
- **Missing sources:** a file that does not exist yet shows as "not available yet," never zero, and does not stop the rest.
- **New teams, codes or columns:** the checks stop the update and say what changed.
- **Cancelled games:** keep an exceptions list, or the week never counts as complete.
- **Quiet offseason:** GitHub turns off scheduled jobs in a public repo after 60 days without activity. Add a reminder for August to confirm the job is on.

## Proof it works

Before launch, replay 2025 as if live: run the full update for each week in order, then cross into 2026. It passes when no code changes and no manual steps are needed. Keep a short version of this as an automated test.
