"""Download source files from nflverse.

Writes: files under data/raw/.
"""

import shutil
import urllib.request
from pathlib import Path
from typing import NamedTuple

import pandas as pd

from pipeline.config import (
    FIRST_SNAPS_SEASON,
    FIRST_STATS_SEASON,
    RAW_DIR,
    RELEASES_URL,
    SCHEDULE_URL,
)


def download(url: str, path: Path) -> Path:
    """Fetch a file, replacing the old copy only once the new one has fully arrived.

    Raises:
        OSError: The connection ended before the whole file was here.
    """
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_name(path.name + ".part")
    with urllib.request.urlopen(url, timeout=120) as response, partial.open("wb") as out:
        shutil.copyfileobj(response, out)
        # Python does not raise when a connection drops early
        promised = response.headers["Content-Length"]
        if promised and out.tell() != int(promised):
            raise OSError(f"Only {out.tell()} of {promised} bytes arrived from {url}")
    return partial.replace(path)


def load_schedule() -> pd.DataFrame:
    """Download the latest schedule: one row per game, every season since 1999."""
    return pd.read_csv(download(SCHEDULE_URL, RAW_DIR / "games.csv"), low_memory=False)


def download_plays(season: int) -> Path:
    """Download the full play-by-play file for one season."""
    name = f"play_by_play_{season}.parquet"
    return download(f"{RELEASES_URL}/pbp/{name}", RAW_DIR / name)


class PlayerFiles(NamedTuple):
    """Where one season's player files are kept."""

    stats: Path  # Box scores, one row per player and game
    snaps: Path  # How many plays each player was on the field for
    roster: Path
    players: Path  # Everyone who has ever played, with their ids


def download_player_files(season: int) -> PlayerFiles:
    """Download one season's weekly stats, snap counts and roster, and the list of all players."""
    names = (
        f"stats_player/stats_player_week_{season}.parquet",
        f"snap_counts/snap_counts_{season}.parquet",
        f"rosters/roster_{season}.parquet",
        "players/players.parquet",
    )
    return PlayerFiles(
        *(download(f"{RELEASES_URL}/{name}", RAW_DIR / Path(name).name) for name in names)
    )


class PastFiles(NamedTuple):
    """Files of finished seasons, one per season."""

    stats: list[Path]  # Season totals, one row per player
    snaps: list[Path]


def download_past_seasons(season: int) -> PastFiles:
    """Get season totals and snap counts of every season before this one.

    Finished seasons do not change, so each file is downloaded only once.
    """
    return PastFiles(
        stats=[
            download_once(f"stats_player/stats_player_reg_{year}.parquet")
            for year in range(FIRST_STATS_SEASON, season)
        ],
        snaps=[
            download_once(f"snap_counts/snap_counts_{year}.parquet")
            for year in range(FIRST_SNAPS_SEASON, season)
        ],
    )


def download_once(name: str) -> Path:
    """Get a finished season's file, for example pbp/play_by_play_2025.parquet, the first time only.

    It is kept apart from this season's files. Otherwise the copy of the snap counts made during a
    season would pass for the final one when the next season starts.
    """
    path = RAW_DIR / "past" / Path(name).name
    return path if path.exists() else download(f"{RELEASES_URL}/{name}", path)


def download_pressure(season: int) -> tuple[Path, Path]:
    """Download Pro Football Reference's weekly passing and rushing files for one season."""
    names = [f"advstats_week_{kind}_{season}.parquet" for kind in ("pass", "rush")]
    passing, rushing = (
        download(f"{RELEASES_URL}/pfr_advstats/{name}", RAW_DIR / name) for name in names
    )
    return passing, rushing
