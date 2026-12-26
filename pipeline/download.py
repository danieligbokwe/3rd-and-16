"""Download source files from nflverse.

Writes: files under data/raw/.
"""

import shutil
import urllib.request
from pathlib import Path

import pandas as pd

from pipeline.config import RAW_DIR, RELEASES_URL, SCHEDULE_URL


def download(url: str, path: Path) -> Path:
    """Fetch a file, replacing the old copy only once the new one has fully arrived."""
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_name(path.name + ".part")
    with urllib.request.urlopen(url, timeout=120) as response, partial.open("wb") as out:
        shutil.copyfileobj(response, out)
    return partial.replace(path)


def load_schedule() -> pd.DataFrame:
    """Download the latest schedule: one row per game, every season since 1999."""
    return pd.read_csv(download(SCHEDULE_URL, RAW_DIR / "games.csv"), low_memory=False)


def download_plays(season: int) -> Path:
    """Download the full play-by-play file for one season."""
    name = f"play_by_play_{season}.parquet"
    return download(f"{RELEASES_URL}/pbp/{name}", RAW_DIR / name)


def download_pressure(season: int) -> tuple[Path, Path]:
    """Download Pro Football Reference's weekly passing and rushing files for one season."""
    names = [f"advstats_week_{kind}_{season}.parquet" for kind in ("pass", "rush")]
    passing, rushing = (
        download(f"{RELEASES_URL}/pfr_advstats/{name}", RAW_DIR / name) for name in names
    )
    return passing, rushing
