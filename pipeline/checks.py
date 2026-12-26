"""Data checks that must pass before anything is published."""

import duckdb
import pandas as pd

from pipeline.config import CANCELLED_GAMES, ROOT, TEAMS
from pipeline.season import SeasonState
from pipeline.tables import run_sql

# What past seasons looked like after each week, saved by pipeline/expected_ranges.py
EXPECTED_RANGES = ROOT / "pipeline" / "expected_ranges.csv"
AVERAGES = ("plays_per_game", "epa_per_play", "yards_per_play", "completion_rate")
# Some game will be the shortest yet one day, so allow a little less than the record
SHORTEST_GAME_SHARE = 0.9
# Share of players or of their games that the roster or the snap counts may lack. Since 2018 it has
# been at most 0.04%, so more means that a file is damaged.
MISSING_SHARE = 0.01
# How many of the totals that do not match to print
GAPS_SHOWN = 5


def find_problems(
    con: duckdb.DuckDBPyConnection, games: pd.DataFrame, state: SeasonState
) -> list[str]:
    """List missing or cut-off games, duplicate plays and unknown team codes. Empty means none.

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
    """List half-loaded games and league averages unlike any past season's at the same week.

    An average may pass the lowest or highest past season by the width of that range. Leaving
    out each season since 2018 in turn, that rule wrongly stopped 1 of 628 checks. With no extra
    room it was 152.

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

    for name in AVERAGES:
        low, high = past[f"{name}_low"], past[f"{name}_high"]
        width = high - low
        # Written so that a missing average counts as a problem too
        if not low - width <= now[name] <= high + width:
            problems.append(
                f"{name} is {now[name]:.3f}, outside {low - width:.3f} to {high + width:.3f}"
            )
    return problems


def find_player_problems(con: duckdb.DuckDBPyConnection, through_week: int) -> list[str]:
    """List games without player numbers, repeated or unknown players, and totals that differ.

    A player file is often a day behind the plays, and this is what catches it.

    Args:
        con: Holds `plays` and `roster`, and `team_games` and `player_games` for the finished weeks.
        through_week: The last finished week.
    """
    problems = []

    for name, has_it in [
        ("player stats", "in_box_score"),
        ("snap counts", "snap_share is not null"),
    ]:
        missing = con.sql(
            "select distinct game_id from (select game_id, off as team from team_games except "
            f"select game_id, team from player_games where {has_it}) order by game_id"
        ).fetchall()
        if missing:
            games = [row[0] for row in missing]
            problems.append(f"Finished games with no {name} for one or both teams: {games}")

    repeats = con.sql(
        "select count(*) - count(distinct (player_id, game_id)) from player_games"
    ).fetchall()[0][0]
    if repeats:
        problems.append(f"Players listed twice in a game: {repeats}")

    lines, no_snaps, not_on_roster = con.sql(
        "select count(*), count(*) filter (snap_share is null), "
        "count(*) filter (player_id not in (select gsis_id from roster where gsis_id is not null)) "
        "from player_games where in_box_score"
    ).fetchall()[0]
    for number, what in [
        (no_snaps, "have no snap count"),
        (not_on_roster, "are not on the roster"),
    ]:
        if number > MISSING_SHARE * lines:
            problems.append(f"Player games that {what}: {number:,} of {lines:,}")

    # Totals are sure to differ when players are missing, so say that only when it is news
    gaps = [] if problems else run_sql(con, "box_score_gaps", through_week=through_week).values
    if len(gaps):
        shown = ", ".join(
            f"{game} {team} {stat} {players:g} and {plays:g}"
            for game, team, stat, players, plays in gaps[:GAPS_SHOWN]
        )
        problems.append(f"Totals that differ between players and plays: {len(gaps)}, first {shown}")
    return problems
