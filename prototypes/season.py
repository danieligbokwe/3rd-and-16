"""Work out the current season and week from the schedule, so no year is typed anywhere.

Reads: nflverse games.csv. Run: python season.py games.csv [YYYY-MM-DD]
"""

import sys
from dataclasses import dataclass

import pandas as pd


@dataclass(frozen=True)
class SeasonState:
    """What the site should show on a given day."""

    season: int
    last_complete_week: int
    phase: str  # "in_season" or "offseason"


def season_state(games: pd.DataFrame, today: str) -> SeasonState:
    """Find the season to feature: the latest one with a finished game.

    Args:
        games: nflverse schedule, one row per game.
        today: Date as YYYY-MM-DD. Later results are ignored, so past days can be replayed.

    Returns:
        The featured season, its last fully finished week, and the phase.
    """
    done = games["home_score"].notna() & (games["gameday"] < today)
    season = int(games.loc[done, "season"].max())
    this_season = games["season"] == season
    # A week counts only when every game in it is final
    week_done = done[this_season].groupby(games.loc[this_season, "week"]).all()
    open_weeks = week_done.index[~week_done]
    last_week = int(open_weeks.min() - 1) if len(open_weeks) else int(week_done.index.max())
    over = done[this_season & (games["game_type"] == "SB")].any()
    return SeasonState(season, last_week, "offseason" if over else "in_season")


if __name__ == "__main__":
    schedule = pd.read_csv(sys.argv[1], low_memory=False)
    day = sys.argv[2] if len(sys.argv) > 2 else pd.Timestamp.now("America/New_York").strftime("%Y-%m-%d")
    print(day, season_state(schedule, day))
