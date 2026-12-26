"""Shared settings for the pipeline: where files come from and where they are kept."""

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SQL_DIR = ROOT / "sql"
RAW_DIR = ROOT / "data" / "raw"
BUILD_DIR = ROOT / "data" / "build"

SCHEDULE_URL = "https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv"
RELEASES_URL = "https://github.com/nflverse/nflverse-data/releases/download"

# Pro Football Reference's weekly pressure counts start here, so unit scores do too
FIRST_PRESSURE_SEASON = 2018

# Games called off for good. Without this, their week would never count as complete.
# Add the schedule's game_id, for example "2022_17_BUF_CIN".
CANCELLED_GAMES: frozenset[str] = frozenset()

# Current codes, as used in play-by-play. The schedule keeps OAK, SD and STL for older seasons.
TEAMS = frozenset(
    "ARI ATL BAL BUF CAR CHI CIN CLE DAL DEN DET GB HOU IND JAX KC "
    "LA LAC LV MIA MIN NE NO NYG NYJ PHI PIT SEA SF TB TEN WAS".split()
)
