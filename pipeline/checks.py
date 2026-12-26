"""Data checks that must pass before anything is published."""

import duckdb
import pandas as pd

from pipeline.config import CANCELLED_GAMES, ROOT, TEAMS
from pipeline.season import SeasonState
from pipeline.tables import run_sql

# What past seasons looked like after each week, saved by pipeline/expected_ranges.py
EXPECTED_RANGES = ROOT / "pipeline" / "expected_ranges.csv"
AVERAGES = ("plays_per_game", "epa_per_play", "yards_per_play", "completion_rate", "pressure_rate")
# Some game will be the shortest yet one day, so allow a little less than the record
SHORTEST_GAME_SHARE = 0.9
# The fewest in any quarter since 2018 is 27, kicks and penalties included
FEWEST_PLAYS_IN_A_QUARTER = 20
# Only one pass or run since 2018 has come without expected points
MOST_PLAYS_WITHOUT_EPA = 1
# A few games a season are never charted for pressure (D-018). With this many of a week's games
# blank, the counts are late instead. The lowest share so far is 69%, in week 12 of 2026.
LEAST_SHARE_CHARTED = 0.5


def find_problems(
    con: duckdb.DuckDBPyConnection, games: pd.DataFrame, state: SeasonState
) -> list[str]:
    """List games that are missing, incomplete or disagree with the schedule, and damaged plays.

    An empty list means there are none.

    Games in unfinished weeks are not checked, since the site does not count them.
    """
    problems = []

    expected = games[
        (games["season"] == state.season)
        & (games["week"] <= state.last_complete_week)
        & ~games["game_id"].isin(CANCELLED_GAMES)
    ]
    found = {row[0] for row in con.sql("select distinct game_id from plays").fetchall()}
    missing = sorted(set(expected["game_id"]) - found)
    if missing:
        problems.append(f"Finished games with no plays: {missing}")

    # The last row of a complete game says so. Every game since 2019 has one; six in 2018 do not.
    ended = con.sql("select distinct game_id from plays where \"desc\" = 'END GAME'").fetchall()
    cut_off = sorted((set(expected["game_id"]) & found) - {row[0] for row in ended})
    if cut_off:
        problems.append(f"Games that stop before the end: {cut_off}")

    finished = expected.loc[
        expected["game_id"].isin(found), ["game_id", "home_score", "away_score"]
    ]
    con.register("finished_games", finished)
    # The running score only ever goes up, so its highest value is the final score
    wrong_scores = con.sql(
        "select game_id from plays join finished_games using (game_id) "
        "group by game_id, home_score, away_score "
        "having max(total_home_score) is distinct from home_score "
        "or max(total_away_score) is distinct from away_score order by game_id"
    ).fetchall()
    if wrong_scores:
        games_found = [row[0] for row in wrong_scores]
        problems.append(f"Final scores that differ from the schedule: {games_found}")

    short_quarters = con.execute(
        "select game_id from plays join finished_games using (game_id) group by game_id "
        "having least(count(*) filter (qtr = 1), count(*) filter (qtr = 2), "
        "count(*) filter (qtr = 3), count(*) filter (qtr = 4)) < $1 order by game_id",
        [FEWEST_PLAYS_IN_A_QUARTER],
    ).fetchall()
    if short_quarters:
        problems.append(
            f"Games with part of a quarter missing: {[row[0] for row in short_quarters]}"
        )

    without_epa = con.sql(
        "select count(*) from plays join finished_games using (game_id) "
        "where play_type in ('pass', 'run') and epa is null"
    ).fetchall()[0][0]
    if without_epa > MOST_PLAYS_WITHOUT_EPA:
        problems.append(f"Passes and runs with no expected points: {without_epa}")

    duplicates = con.sql(
        "select count(*) - count(distinct (game_id, play_id)) from plays"
    ).fetchall()[0][0]
    if duplicates:
        problems.append(f"Duplicate plays: {duplicates}")

    teams = con.sql(
        "select home_team from plays union select away_team from plays "
        "union select posteam from plays where posteam is not null"
    ).fetchall()
    unknown = sorted({row[0] for row in teams} - TEAMS)
    if unknown:
        problems.append(f"Unknown team codes: {unknown}")

    return problems


def find_unusual_numbers(con: duckdb.DuckDBPyConnection) -> list[str]:
    """List half-loaded games, late pressure counts, and averages unlike any past season's.

    An average may pass the lowest or highest past season at the same week by the width of that
    range. Leaving out each season since 2018 in turn, that rule wrongly stopped 2 of 705 checks,
    both in week 18, which only five seasons have had. With no extra room it was 180.

    Args:
        con: Holds `plays`, and `team_games` for the finished weeks only.
    """
    now = run_sql(con, "season_averages").iloc[-1]
    past = pd.read_csv(EXPECTED_RANGES, index_col="through_week")
    # If a season ever runs longer, compare its extra weeks with the last one on record
    past = past.loc[min(now["week"], past.index.max())]
    problems = []

    fewest = SHORTEST_GAME_SHARE * past["fewest_plays_in_a_game"]
    short_games = con.execute(
        "select game_id, count(*) from plays where season_type = 'REG' and week <= $1 "
        "group by game_id having count(*) < $2 order by game_id",
        [int(now["week"]), float(fewest)],
    ).fetchall()
    if short_games:
        found = ", ".join(f"{game} has {plays}" for game, plays in short_games)
        problems.append(f"Games with fewer than {fewest:.0f} plays: {found}")

    late = con.execute(
        "select week from team_games group by week "
        "having avg(pass_charted) < $1 or avg(rush_charted) < $1 order by week",
        [LEAST_SHARE_CHARTED],
    ).fetchall()
    if late:
        problems.append(f"Weeks with most pressure counts missing: {[row[0] for row in late]}")

    for name in AVERAGES:
        low, high = past[f"{name}_low"], past[f"{name}_high"]
        width = high - low
        # Written so that a missing average counts as a problem too
        if not low - width <= now[name] <= high + width:
            problems.append(
                f"{name} is {now[name]:.3f}, outside {low - width:.3f} to {high + width:.3f}"
            )
    return problems
