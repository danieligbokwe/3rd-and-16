"""Build the site's tables by running the files in sql/.

Reads:  downloaded nflverse files.
Writes: data/build/season=YYYY/plays.parquet.
"""

from pathlib import Path

import duckdb
import pandas as pd

from pipeline.config import BUILD_DIR, SQL_DIR
from pipeline.download import download_player_files, download_plays, download_pressure


def run_sql(con: duckdb.DuckDBPyConnection, name: str, **variables: object) -> pd.DataFrame:
    """Run sql/{name}.sql with the given variables and return the result."""
    return con.sql(_set_variables_and_read_sql(con, name, variables)).df()


def plays_path(season: int) -> Path:
    """Where a season's trimmed plays are kept."""
    return BUILD_DIR / f"season={season}" / "plays.parquet"


def build_plays(pbp_path: Path, season: int) -> Path:
    """Trim one season of play-by-play and save it as a small Parquet file."""
    out = plays_path(season)
    out.parent.mkdir(parents=True, exist_ok=True)
    with duckdb.connect() as con:
        query = _set_variables_and_read_sql(con, "plays", {"pbp_path": pbp_path.as_posix()})
        con.execute(f"copy ({query}) to '{out.as_posix()}' (format parquet, compression zstd)")
    return out


def connect(plays_path: Path) -> duckdb.DuckDBPyConnection:
    """Open a database where the trimmed plays can be queried as `plays`."""
    con = duckdb.connect()
    con.read_parquet(plays_path.as_posix()).create_view("plays")
    return con


def load_team_games(season: int) -> pd.DataFrame:
    """Download one season and count what each offense did in each game."""
    passing, rushing = download_pressure(season)
    with connect(build_plays(download_plays(season), season)) as con:
        return run_sql(
            con, "team_games", pass_path=passing.as_posix(), rush_path=rushing.as_posix()
        )


def add_player_games(con: duckdb.DuckDBPyConnection, season: int, through_week: int) -> None:
    """Download one season's player files and make them ready to query.

    Adds `roster`, `players`, `player_plays` and `player_games` to a database that has `plays`.
    """
    stats, snaps, roster, players = download_player_files(season)
    con.read_parquet(roster.as_posix()).create_view("roster")
    con.read_parquet(players.as_posix()).create_view("players")
    con.register("player_plays", run_sql(con, "player_plays", through_week=through_week))
    files = {"stats_path": stats.as_posix(), "snaps_path": snaps.as_posix()}
    con.register("player_games", run_sql(con, "player_games", through_week=through_week, **files))


def player_stats(con: duckdb.DuckDBPyConnection, through_week: int, today: str) -> pd.DataFrame:
    """Add up each player's season, once `player_games` has passed the checks."""
    passers = run_sql(con, "qb_leaderboard", through_week=through_week, min_plays=1)
    con.register("qb_leaderboard", passers)
    return run_sql(con, "player_stats", today=today)


def _set_variables_and_read_sql(
    con: duckdb.DuckDBPyConnection, name: str, variables: dict[str, object]
) -> str:
    for key, value in variables.items():
        con.execute(f"set variable {key} = $1", [value])
    return (SQL_DIR / f"{name}.sql").read_text(encoding="utf-8")
