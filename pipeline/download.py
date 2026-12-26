"""Download source files from nflverse.

Writes: files under data/raw/.
"""

import shutil
import urllib.request
from pathlib import Path

import pandas as pd

from pipeline.config import RAW_DIR, SCHEDULE_URL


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
