"""Build the site's tables by running the files in sql/.

Reads:  downloaded nflverse files.
Writes: data/build/season=YYYY/plays.parquet.
"""

from pathlib import Path
from typing import NamedTuple

import duckdb
import pandas as pd

from pipeline.config import BUILD_DIR, SQL_DIR
from pipeline.download import PastFiles, PlayerFiles, download_plays, download_pressure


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
    con.execute((SQL_DIR / "box_score_rules.sql").read_text(encoding="utf-8"))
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


def add_player_games(con: duckdb.DuckDBPyConnection, files: PlayerFiles, through_week: int) -> None:
    """Add `roster`, `players`, `player_plays` and `player_games` to a database with `plays`."""
    con.read_parquet(files.roster.as_posix()).create_view("roster")
    con.read_parquet(files.players.as_posix()).create_view("players")
    con.register("player_plays", run_sql(con, "player_plays", through_week=through_week))
    paths = {"stats_path": files.stats.as_posix(), "snaps_path": files.snaps.as_posix()}
    con.register("player_games", run_sql(con, "player_games", through_week=through_week, **paths))


def player_stats(con: duckdb.DuckDBPyConnection, through_week: int, today: str) -> pd.DataFrame:
    """Add up each player's season, once `player_games` has passed the checks."""
    passers = run_sql(con, "qb_leaderboard", through_week=through_week, min_plays=1)
    con.register("qb_leaderboard", passers)
    stats = run_sql(con, "player_stats", today=today)
    con.register("player_stats", stats)
    return stats


class PageTables(NamedTuple):
    """What the player pages show beyond player_stats. Each table is described in its SQL file."""

    comparison: pd.DataFrame
    splits: pd.DataFrame
    zones: pd.DataFrame
    penalties: pd.DataFrame
    seasons: pd.DataFrame


def player_page_tables(
    con: duckdb.DuckDBPyConnection, past: PastFiles, season: int, through_week: int
) -> PageTables:
    """Make the tables for the player pages, once `player_stats` is there."""
    paths = {
        f"past_{kind}": [path.as_posix() for path in files]
        for kind, files in past._asdict().items()
    }
    return PageTables(
        comparison=run_sql(con, "player_comparison"),
        splits=run_sql(con, "player_splits"),
        zones=run_sql(con, "player_zones"),
        penalties=run_sql(con, "player_penalties", through_week=through_week),
        seasons=run_sql(con, "player_seasons", season=season, **paths),
    )


def _set_variables_and_read_sql(
    con: duckdb.DuckDBPyConnection, name: str, variables: dict[str, object]
) -> str:
    for key, value in variables.items():
        con.execute(f"set variable {key} = $1", [value])
    return (SQL_DIR / f"{name}.sql").read_text(encoding="utf-8")
