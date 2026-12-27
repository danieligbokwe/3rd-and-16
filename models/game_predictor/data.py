"""Load what the game predictor works from, as small tables.

Reads:  the nflverse schedule, play-by-play since 2010, and Pro Football Reference's weekly
        pressure files since 2018.
Writes: data/raw/, where the downloads are kept. Finished seasons are downloaded only once.
"""

from typing import NamedTuple

import duckdb
import pandas as pd

from pipeline.config import FIRST_PRESSURE_SEASON
from pipeline.download import download_once, download_plays, download_pressure
from pipeline.season import season_state
from pipeline.tables import connect, refuse_repeats, run_sql

# From here on the schedule has a betting line for every game, apart from one in 2017
FIRST_SEASON = 2010


class Tables(NamedTuple):
    """Everything the predictor works from. Each table is described in its SQL file."""

    games: pd.DataFrame  # predictor_games
    offense: pd.DataFrame  # predictor_offense
    passers: pd.DataFrame  # predictor_passers
    team_games: pd.DataFrame  # Behind the unit scores: regular season only, and since 2018


def load_tables(schedule: pd.DataFrame, today: str) -> Tables:
    """Build the tables for every season since 2010.

    Args:
        schedule: nflverse schedule, one row per game.
        today: Date as YYYY-MM-DD. Results from this day on are left blank.
    """
    current = season_state(schedule, today).season
    seasons = [
        season_tables(season, finished=season < current)
        for season in range(FIRST_SEASON, current + 1)
    ]
    offense, passers, team_games = (
        pd.concat([tables[name] for tables in seasons if name in tables], ignore_index=True)
        for name in ("predictor_offense", "predictor_passers", "team_games")
    )
    return Tables(load_games(schedule, today), offense, passers, team_games)


def load_games(schedule: pd.DataFrame, today: str) -> pd.DataFrame:
    """Every game since 2010: what was known before kickoff, the betting line and the result."""
    with duckdb.connect() as con:
        con.register("schedule", schedule)
        return run_sql(con, "predictor_games", first_season=FIRST_SEASON, today=today)


def season_tables(season: int, finished: bool) -> dict[str, pd.DataFrame]:
    """One season's tables by name. Only the columns they need are read from the big file."""
    if finished:
        plays = download_once(f"pbp/play_by_play_{season}.parquet")
    else:
        plays = download_plays(season)
    with connect(plays) as con:
        # Plenty for a few columns, and it leaves room for other work on a small computer
        con.execute("set memory_limit = '400MB'")
        tables = {name: run_sql(con, name) for name in ("predictor_offense", "predictor_passers")}
        if season >= FIRST_PRESSURE_SEASON:
            passing, rushing = download_pressure(season)
            for path in (passing, rushing):
                refuse_repeats(con, path)
            tables["team_games"] = run_sql(
                con, "team_games", pass_path=passing.as_posix(), rush_path=rushing.as_posix()
            )
    return tables
