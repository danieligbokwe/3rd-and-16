"""Shared settings for the pipeline: where files come from and where they are kept."""

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"

SCHEDULE_URL = "https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv"
RELEASES_URL = "https://github.com/nflverse/nflverse-data/releases/download"

# Games called off for good. Without this, their week would never count as complete.
# Add the schedule's game_id, for example "2022_17_BUF_CIN".
CANCELLED_GAMES: frozenset[str] = frozenset()
