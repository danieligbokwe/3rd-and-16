"""Build the site's tables by running the files in sql/.

Reads:  downloaded nflverse files.
Writes: data/build/season=YYYY/plays.parquet.
"""

from pathlib import Path

import duckdb
import pandas as pd

from pipeline.config import BUILD_DIR, SQL_DIR
from pipeline.download import download_plays, download_pressure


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


def refuse_repeats(con: duckdb.DuckDBPyConnection, path: Path) -> None:
    """Stop if a weekly file lists a player twice in one game, which would double the counts.

    Raises:
        ValueError: The file has repeated rows.
    """
    repeats = con.execute(
        "select count(*) - count(distinct (game_id, team, pfr_player_id)) from read_parquet($1)",
        [path.as_posix()],
    ).fetchall()[0][0]
    if repeats:
        raise ValueError(f"{path.name} lists a player twice in one game, {repeats} times")


def load_team_games(season: int) -> pd.DataFrame:
    """Download one season and count what each offense did in each game."""
    passing, rushing = download_pressure(season)
    with connect(build_plays(download_plays(season), season)) as con:
        for path in (passing, rushing):
            refuse_repeats(con, path)
        return run_sql(
            con, "team_games", pass_path=passing.as_posix(), rush_path=rushing.as_posix()
        )


def _set_variables_and_read_sql(
    con: duckdb.DuckDBPyConnection, name: str, variables: dict[str, object]
) -> str:
    for key, value in variables.items():
        con.execute(f"set variable {key} = $1", [value])
    return (SQL_DIR / f"{name}.sql").read_text(encoding="utf-8")
