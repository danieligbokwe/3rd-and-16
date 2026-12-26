"""Data checks that must pass before anything is published."""

import duckdb
import pandas as pd

from pipeline.config import CANCELLED_GAMES, TEAMS
from pipeline.season import SeasonState


def find_problems(
    con: duckdb.DuckDBPyConnection, games: pd.DataFrame, state: SeasonState
) -> list[str]:
    """List missing games, duplicate plays and unknown team codes. An empty list means none.

    Unfinished weeks are not checked for missing games, since the site does not show them.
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
