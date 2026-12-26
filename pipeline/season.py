"""Work out the current season and week from the schedule, so no year is typed anywhere.

Decisions: D-003 (current season first), D-004 (automatic move to a new season).

Reads: the nflverse schedule.
Run:   uv run python -m pipeline.season [YYYY-MM-DD]
"""

import sys
from dataclasses import dataclass
from typing import Literal

import pandas as pd

from pipeline.config import CANCELLED_GAMES
from pipeline.download import load_schedule


@dataclass(frozen=True)
class SeasonState:
    """What the site should show on a given day."""

    season: int
    last_complete_week: int
    phase: Literal["in_season", "offseason"]


def season_state(
    games: pd.DataFrame, today: str, cancelled: frozenset[str] = CANCELLED_GAMES
) -> SeasonState:
    """Find the season to feature: the latest one with a finished game.

    Args:
        games: nflverse schedule, one row per game.
        today: Date as YYYY-MM-DD. Later results are ignored, so past days can be replayed.
        cancelled: game_ids that will never be played.

    Returns:
        The featured season, its last fully finished week, and the phase.
    """
    games = games[~games["game_id"].isin(cancelled)]
    # Today's games wait until tomorrow: a score can appear before the game is final
    final = games["home_score"].notna() & (games["gameday"] < today)
    if not final.any():
        raise ValueError(f"The schedule has no finished games before {today}")

    season = int(games.loc[final, "season"].max())
    this_season = games[games["season"] == season].assign(final=final)

    # Stop at the first unfinished week, even if a later week is done
    week_done = this_season.groupby("week")["final"].all()
    open_weeks = week_done.index[~week_done]
    last_week = int(open_weeks.min() - 1) if len(open_weeks) else int(week_done.index.max())

    super_bowl_played = this_season.loc[this_season["game_type"] == "SB", "final"].any()
    return SeasonState(season, last_week, "offseason" if super_bowl_played else "in_season")


def today_eastern() -> str:
    """Today's date where the NFL schedule is set, as YYYY-MM-DD."""
    return pd.Timestamp.now("America/New_York").strftime("%Y-%m-%d")


if __name__ == "__main__":
    day = sys.argv[1] if len(sys.argv) > 1 else today_eastern()
    print(day, season_state(load_schedule(), day))
